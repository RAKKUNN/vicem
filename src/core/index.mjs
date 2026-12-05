import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const VICEM_VERSION = (() => {
  try {
    const pkg = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
    if (pkg && typeof pkg.version === 'string' && pkg.version.trim()) return pkg.version.trim();
  } catch {}
  return '1.4.1';
})();

// Suppress ExperimentalWarning (e.g. node:sqlite) from polluting stdout/stderr
const originalEmitWarning = process.emitWarning;
process.emitWarning = function (warning, ...args) {
  const type = typeof args[0] === 'string' ? args[0] : args[0]?.type;
  const msg = typeof warning === 'string' ? warning : warning?.message || '';
  if (type === 'ExperimentalWarning' || msg.includes('SQLite is an experimental feature')) {
    return;
  }
  return originalEmitWarning.call(process, warning, ...args);
};

// ============================================================================
// PHASE 1: FOUNDATION, CALIBRATED TOKEN ESTIMATOR & SECRET REDACTOR
// ============================================================================

/**
 * Hardcoded blacklist of credential/secret files that Vicem must NEVER read or harvest.
 * (SRS §6.1 Zero-Secret-Access & SAD §6 Credential Blindness)
 */
export const CREDENTIAL_BLACKLIST_PATTERNS = [
  /^\.env(?:\..+|rc)?$/i,
  /^auth\.json$/i,
  /^\.?credentials\.json$/i,
  /^client_secret.*\.(?:json|txt|key)$/i,
  /^secrets?\.(?:json|ya?ml|toml|ini)$/i,
  /^service[_-]?account.*\.(?:json|key)$/i,
  /^oauth[_-]?.*\.(?:json|txt|key)$/i,
  /^id_(?:rsa|ed25519|ecdsa|dsa)(?:\.pub)?(?:\.key)?$/i,
  /^\.(?:npmrc|pypirc|netrc|docker|htpasswd)$/i,
  /\.(?:pem|key|p12|pfx|keystore|jks|crt|cer|der)$/i,
  /^token[s]?\.(?:json|txt)$/i,
];

export function isCredentialFile(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  const normalized = filePath.replace(/\\/g, '/').trim();
  if (!normalized) return false;
  const base = path.posix.basename(normalized);
  if (/^\.env\.(?:example|sample|template)$/i.test(base)) {
    return false;
  }
  if (CREDENTIAL_BLACKLIST_PATTERNS.some((re) => re.test(base))) {
    return true;
  }
  if (/(?:^|\/)\.(?:ssh|aws|gnupg|kube|gcloud|docker)\//i.test(normalized)) {
    return true;
  }
  return false;
}

export function matchesProjectPathBoundary(haystack, projectRoot) {
  if (!haystack || !projectRoot || typeof haystack !== 'string' || typeof projectRoot !== 'string') {
    return false;
  }
  let normRoot = projectRoot.replace(/[\\/]+/g, '/');
  while (normRoot.endsWith('/')) normRoot = normRoot.slice(0, -1);
  if (!normRoot) return false;
  const normHay = haystack.replace(/[\\/]+/g, '/');
  const needle = process.platform === 'win32' ? normRoot.toLowerCase() : normRoot;
  const target = process.platform === 'win32' ? normHay.toLowerCase() : normHay;
  let pos = 0;
  while ((pos = target.indexOf(needle, pos)) !== -1) {
    const nextCh = target[pos + needle.length];
    if (!nextCh || !/[A-Za-z0-9_.-]/.test(nextCh)) return true;
    pos += 1;
  }
  return false;
}

/**
 * Task 1.1: Atomic FileSystem & Git-Clean Local Exclude Protector
 */
export class AtomicFs {
  static ensureDir(dirPath) {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  }

  /**
   * Ensures .vicem directory structure exists and registers ephemeral patterns in .git/info/exclude
   * so the repository's tracked .gitignore is never dirtied (SRS C-07 / SAD §5).
   */
  static ensureVicemDir(projectRoot) {
    const vicemDir = path.join(projectRoot, '.vicem');
    AtomicFs.ensureDir(vicemDir);
    AtomicFs.ensureDir(path.join(vicemDir, 'raw'));
    AtomicFs.ensureDir(path.join(vicemDir, 'snapshots'));
    AtomicFs.ensureGitInfoExclude(projectRoot);
    return vicemDir;
  }

  static isSafeRepoFilePath(projectRoot, targetPath) {
    if (!projectRoot || !targetPath || typeof projectRoot !== 'string' || typeof targetPath !== 'string') {
      return false;
    }
    const trimmed = targetPath.trim();
    if (!trimmed || trimmed.includes('\0') || trimmed.startsWith('\\') || /^[A-Za-z]:[\\/]/.test(trimmed)) {
      return false;
    }
    const root = path.resolve(projectRoot);
    const dest = path.resolve(root, trimmed);
    const rel = path.relative(root, dest);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return false;
    const norm = rel.replace(/\\/g, '/');
    if (norm === '.git' || norm.startsWith('.git/')) return false;
    try {
      const realRoot = fs.existsSync(root) ? fs.realpathSync(root) : root;
      let checkPath = dest;
      while (checkPath && checkPath !== path.dirname(checkPath)) {
        if (fs.existsSync(checkPath)) {
          const realCheck = fs.realpathSync(checkPath);
          const realRel = path.relative(realRoot, realCheck);
          if (realRel.startsWith('..') || path.isAbsolute(realRel)) {
            return false;
          }
          break;
        }
        checkPath = path.dirname(checkPath);
      }
    } catch {
      return false;
    }
    return true;
  }

  static resolveGitDir(projectRoot) {
    const dotGit = path.join(projectRoot, '.git');
    if (!fs.existsSync(dotGit)) return null;
    try {
      const stat = fs.statSync(dotGit);
      if (stat.isDirectory()) return dotGit;
      if (stat.isFile()) {
        const text = fs.readFileSync(dotGit, 'utf8').trim();
        const m = text.match(/^gitdir:\s*(.+)$/i);
        if (m) {
          const gitDir = path.resolve(projectRoot, m[1].trim());
          if (fs.existsSync(gitDir)) return gitDir;
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  static ensureGitInfoExclude(projectRoot) {
    const gitDir = AtomicFs.resolveGitDir(projectRoot);
    if (!gitDir) {
      return false;
    }
    let gitInfoDir = path.join(gitDir, 'info');
    if (!fs.existsSync(gitInfoDir)) {
      const commondirFile = path.join(gitDir, 'commondir');
      if (fs.existsSync(commondirFile)) {
        try {
          const commonRel = fs.readFileSync(commondirFile, 'utf8').trim();
          gitInfoDir = path.join(path.resolve(gitDir, commonRel), 'info');
        } catch {
          // Fall through
        }
      }
      AtomicFs.ensureDir(gitInfoDir);
    }
    const excludePath = path.join(gitInfoDir, 'exclude');
    let existing = '';
    if (fs.existsSync(excludePath)) {
      try {
        existing = fs.readFileSync(excludePath, 'utf8');
      } catch {
        return false;
      }
    }
    const entriesToEnsure = [
      '.vicem/',
      'CLAUDE.local.md',
      '.cursor/rules/_vicem_baton.mdc',
    ];
    const lines = existing.split(/\r?\n/);
    const missing = entriesToEnsure.filter((entry) => !lines.includes(entry));
    if (missing.length > 0) {
      const prefix = existing.length > 0 && !existing.endsWith('\n') ? '\n' : '';
      const addition = `${prefix}# Vicem ephemeral context files (auto-managed)\n${missing.join('\n')}\n`;
      AtomicFs.writeFileAtomic(excludePath, existing + addition);
    }
    return true;
  }

  /**
   * Writes content to a temporary sibling file then atomically renames it over targetPath (SRS §6.3).
   */
  static writeFileAtomic(targetPath, content) {
    const dir = path.dirname(targetPath);
    AtomicFs.ensureDir(dir);
    const rand = crypto.randomBytes(6).toString('hex');
    const tempPath = path.join(dir, `.${path.basename(targetPath)}.tmp.${process.pid}.${rand}`);
    fs.writeFileSync(tempPath, content, 'utf8');
    fs.renameSync(tempPath, targetPath);
  }

  /**
   * Acquires a process lock in .vicem/lock to prevent concurrent CLI collisions (UC-01).
   */
  static acquireLock(projectRoot, staleMs = 10 * 60 * 1000) {
    const vicemDir = AtomicFs.ensureVicemDir(projectRoot);
    const lockPath = path.join(vicemDir, 'lock');
    if (fs.existsSync(lockPath)) {
      try {
        const lockData = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
        const age = Date.now() - (lockData.timestamp || 0);
        let processAlive = false;
        if (lockData.pid && lockData.pid !== process.pid) {
          try {
            process.kill(lockData.pid, 0);
            processAlive = true;
          } catch {
            processAlive = false;
          }
        }
        if (processAlive && age < staleMs) {
          throw new Error(`Vicem lock held by active PID ${lockData.pid}`);
        }
      } catch (err) {
        if (err.message.startsWith('Vicem lock held')) throw err;
      }
    }
    AtomicFs.writeFileAtomic(
      lockPath,
      JSON.stringify({ pid: process.pid, timestamp: Date.now() }, null, 2)
    );
    return lockPath;
  }

  static releaseLock(projectRoot) {
    const lockPath = path.join(projectRoot, '.vicem', 'lock');
    if (fs.existsSync(lockPath)) {
      try {
        fs.unlinkSync(lockPath);
      } catch {
        // Ignore if already removed
      }
    }
  }
}

/**
 * Task 1.2: Calibrated Token Estimator (SRS C-05) & CJK Display Width Calculator (SRS UX-06)
 * Verified 10.9% Mean Absolute Error against o200k_base / cl100k_base blend [V-RUN].
 */
export class TokenEstimator {
  static estimate(text) {
    if (!text || typeof text !== 'string' || text.length === 0) {
      return 0;
    }
    const koreanMatches = text.match(/[\uac00-\ud7a3\u1100-\u11ff\u3130-\u318f\u3000-\u9fff\uf900-\ufaff]/g);
    const punctMatches = text.match(/[{}[\],:;"'()=><_./\\-]/g);
    const lineMatches = text.match(/\n/g);

    const korean = koreanMatches ? koreanMatches.length : 0;
    const punct = punctMatches ? punctMatches.length : 0;
    const lines = lineMatches ? lineMatches.length : 0;
    const other = Math.max(0, text.length - korean - punct);

    const tokens = (other * 0.245) + (punct * 0.45) + (korean * 0.76) + (lines * 0.15);
    return Math.max(1, Math.round(tokens));
  }

  static formatCount(tokens) {
    if (!tokens || tokens <= 0) return '0';
    if (tokens >= 1000000) {
      return `${(tokens / 1000000).toFixed(1)}M`;
    }
    if (tokens >= 1000) {
      return `${(tokens / 1000).toFixed(1)}k`;
    }
    return `${tokens}`;
  }
}

/**
 * CJK / Full-width aware terminal display width calculator (SRS UX-06).
 */
export function stripAnsi(str) {
  if (!str) return '';
  return String(str).replace(/\x1b\[[0-9;?]*[a-zA-Z]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '');
}

export function isFullWidthCodePoint(code) {
  if (typeof code !== 'number' || Number.isNaN(code)) return false;
  return (
    code >= 0x1100 &&
    (code <= 0x115f || // Hangul Jamo
      code === 0x2329 ||
      code === 0x232a ||
      (code >= 0x2e80 && code <= 0xa4cf && code !== 0x303f) || // CJK Radicals..Yi
      (code >= 0xac00 && code <= 0xd7a3) || // Hangul Syllables
      (code >= 0xf900 && code <= 0xfaff) || // CJK Compatibility Ideographs
      (code >= 0xfe10 && code <= 0xfe19) ||
      (code >= 0xfe30 && code <= 0xfe6f) ||
      (code >= 0xff00 && code <= 0xff60) || // Fullwidth Forms
      (code >= 0xffe0 && code <= 0xffe6) ||
      (code >= 0x1f300 && code <= 0x1faff)) // Emojis
  );
}

export function getDisplayWidth(str) {
  const clean = stripAnsi(String(str ?? ''));
  let width = 0;
  for (const ch of clean) {
    const code = ch.codePointAt(0);
    if (code < 0x20 || (code >= 0x7f && code < 0xa0)) {
      continue;
    }
    width += isFullWidthCodePoint(code) ? 2 : 1;
  }
  return width;
}

export function padDisplayColumn(str, targetWidth) {
  const currentWidth = getDisplayWidth(str);
  if (currentWidth >= targetWidth) return String(str);
  return String(str) + ' '.repeat(targetWidth - currentWidth);
}

/**
 * Task 1.3: Multi-Provider Secret Redactor (SRS C-06 / UC-15)
 * Always executed as the final stage before sealing any baton.
 * Never stores reversible keys (No-Unredaction Principle).
 */
export class SecretRedactor {
  static RULES = [
    {
      provider: 'PRIVATE_KEY',
      regex: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/g,
    },
    {
      provider: 'AWS',
      regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,
    },
    {
      provider: 'GITHUB',
      regex: /\b(?:ghp_[a-zA-Z0-9]{36}|gho_[a-zA-Z0-9]{36}|ghu_[a-zA-Z0-9]{36}|ghs_[a-zA-Z0-9]{36}|github_pat_[a-zA-Z0-9_]{82})\b/g,
    },
    {
      provider: 'ANTHROPIC',
      regex: /\bsk-ant-[a-zA-Z0-9\-_]{20,}\b/g,
    },
    {
      provider: 'OPENAI',
      regex: /\bsk-(?:proj-|svcacct-)?[a-zA-Z0-9\-_]{20,}\b/g,
    },
    {
      provider: 'GOOGLE',
      regex: /\bAIza[0-9A-Za-z\-_]{35}\b/g,
    },
    {
      provider: 'SLACK',
      regex: /\bxox[baprs]-[0-9A-Za-z\-]{10,}\b/g,
    },
    {
      provider: 'STRIPE',
      regex: /\b(?:sk|rk)_(?:live|test)_[0-9a-zA-Z]{24,}\b/g,
    },
    {
      provider: 'JWT',
      regex: /\beyJ[a-zA-Z0-9_-]{10,}\.eyJ[a-zA-Z0-9_-]{10,}\.[a-zA-Z0-9_-]{10,}\b/g,
    },
  ];

  static shannonEntropy(str) {
    if (!str || str.length === 0) return 0;
    const freq = new Map();
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      freq.set(ch, (freq.get(ch) || 0) + 1);
    }
    let entropy = 0;
    const len = str.length;
    for (const count of freq.values()) {
      const p = count / len;
      entropy -= p * Math.log2(p);
    }
    return entropy;
  }

  static hasMixedCharClasses(str) {
    let classes = 0;
    if (/[a-z]/.test(str)) classes++;
    if (/[A-Z]/.test(str)) classes++;
    if (/[0-9]/.test(str)) classes++;
    if (/[^a-zA-Z0-9]/.test(str)) classes++;
    return classes >= 3 || (classes >= 2 && /[0-9]/.test(str) && str.length >= 28);
  }

  static maskToken(provider, rawSecret) {
    const shortHash = crypto.createHash('sha256').update(String(rawSecret)).digest('hex').slice(0, 4);
    return `‹REDACTED:${provider}:${shortHash}›`;
  }

  static redact(inputText) {
    if (!inputText || typeof inputText !== 'string') {
      return { sanitized: '', redactedCount: 0, providers: [] };
    }
    let sanitized = inputText;
    let redactedCount = 0;
    const providers = [];

    // 1. Deterministic provider regex rules
    for (const rule of SecretRedactor.RULES) {
      sanitized = sanitized.replace(rule.regex, (match) => {
        redactedCount++;
        providers.push(rule.provider);
        return SecretRedactor.maskToken(rule.provider, match);
      });
    }

    // 2. High-entropy secret assignment rules (e.g. API_KEY = "...", secret: "...")
    const assignmentRegex =
      /\b(secret|token|password|passwd|api_?key|auth_?token|private_?key|access_?key|client_?secret)\b(\s*[:=]\s*["']?)([A-Za-z0-9+/=_\-!@#$%^&*().~]{20,})(["']?)/gi;
    sanitized = sanitized.replace(assignmentRegex, (full, keyName, sep, candidate, quote) => {
      if (candidate.startsWith('‹REDACTED:')) return full;
      const entropy = SecretRedactor.shannonEntropy(candidate);
      if (entropy >= 4.0 && SecretRedactor.hasMixedCharClasses(candidate)) {
        redactedCount++;
        providers.push('HIGH_ENTROPY');
        return `${keyName}${sep}${SecretRedactor.maskToken('KEY', candidate)}${quote}`;
      }
      return full;
    });

    // 3. Standalone high-entropy tokens (>= 28 chars, Shannon entropy >= 4.5, no path slashes)
    const standaloneRegex = /(?<![A-Za-z0-9/_.-])\b([A-Za-z0-9+/_-]{28,})\b(?![A-Za-z0-9/_.-])/g;
    sanitized = sanitized.replace(standaloneRegex, (match) => {
      if (match.startsWith('‹REDACTED:') || match.includes('/') || match.includes('_')) {
        // Avoid masking file paths or long snake_case identifiers unless entropy is very high without underscores
        if (match.includes('/')) return match;
      }
      const entropy = SecretRedactor.shannonEntropy(match);
      if (entropy >= 4.5 && SecretRedactor.hasMixedCharClasses(match) && !/^[A-Za-z_]+$/.test(match)) {
        redactedCount++;
        providers.push('ENTROPY');
        return SecretRedactor.maskToken('SECRET', match);
      }
      return match;
    });

    return { sanitized, redactedCount, providers };
  }
}
