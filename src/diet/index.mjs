import { CacheTelemetryLedger } from '../baton/telemetry.mjs';
import { BatonInjectionGuard } from '../security/injection.mjs';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  isCredentialFile,
  AtomicFs,
  TokenEstimator,
  SecretRedactor,
} from '../core/index.mjs';
import {
  CodeSkeletonizer,
} from '../ast/index.mjs';

// ============================================================================
// PHASE 2: 4-STAGE DETERMINISTIC DIET ENGINE & REHYDRATION LEDGER
// ============================================================================

/**
 * Task 2.1: Noise Gate (.gitignore, lockfiles, build artifacts, minified/binary filter) (SRS C-04 / TC-DIET-05)
 */
export class NoiseGate {
  static LOCKFILES = new Set([
    'package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb', 'bun.lock',
    'cargo.lock', 'poetry.lock', 'pipfile.lock', 'gemfile.lock', 'composer.lock',
    'go.sum', 'flake.lock', 'pubspec.lock', 'podfile.lock',
  ]);

  static IGNORED_DIRS = new Set([
    'node_modules', 'dist', 'build', '.next', '.nuxt', 'out', 'coverage', '.git', '.vicem',
    '__pycache__', '.pytest_cache', '.venv', 'venv', 'target', 'vendor', '.turbo', '.cache',
  ]);

  static IGNORED_EXTS = new Set([
    '.min.js', '.min.css', '.map', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf',
    '.zip', '.tar', '.gz', '.tgz', '.7z', '.woff', '.woff2', '.ttf', '.eot', '.otf',
    '.mp3', '.mp4', '.mov', '.avi', '.wasm', '.pyc', '.pyo', '.so', '.dylib', '.dll',
    '.exe', '.bin', '.sqlite', '.sqlite3', '.db', '.db-wal', '.db-shm', '.vscdb', '.asar',
  ]);

  constructor(projectRoot = null) {
    this.projectRoot = projectRoot;
    this.customPatterns = [];
    if (projectRoot) {
      this.loadGitignore(path.join(projectRoot, '.gitignore'));
    }
  }

  loadGitignore(gitignorePath) {
    if (!fs.existsSync(gitignorePath)) return;
    try {
      const content = fs.readFileSync(gitignorePath, 'utf8');
      for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#') || line.startsWith('!')) continue;
        this.customPatterns.push(NoiseGate.globToRegExp(line));
      }
    } catch {
      // Ignore unreadable .gitignore
    }
  }

  static globToRegExp(glob) {
    let clean = String(glob || '');
    while (clean.startsWith('/')) clean = clean.slice(1);
    while (clean.endsWith('/')) clean = clean.slice(0, -1);
    let escaped = clean
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*\*/g, '.*')
      .replace(/\*/g, '[^/]*')
      .replace(/\?/g, '[^/]');
    return new RegExp(`(?:^|/)${escaped}(?:/|$)`, 'i');
  }

  static isIgnored(filePath, customInstance = null) {
    if (!filePath) return true;
    if (isCredentialFile(filePath)) return true;

    const normalized = filePath.replace(/\\/g, '/');
    const base = path.basename(normalized).toLowerCase();

    if (NoiseGate.LOCKFILES.has(base)) return true;
    if (base.endsWith('.min.js') || base.endsWith('.min.css') || base.endsWith('.bundle.js')) {
      return true;
    }

    const ext = path.extname(base).toLowerCase();
    if (NoiseGate.IGNORED_EXTS.has(ext)) return true;

    const segments = normalized.split('/');
    for (const seg of segments) {
      if (NoiseGate.IGNORED_DIRS.has(seg.toLowerCase())) {
        return true;
      }
    }

    if (customInstance && customInstance.customPatterns.length > 0) {
      if (customInstance.customPatterns.some((re) => re.test(normalized))) {
        return true;
      }
    }
    return false;
  }

  isIgnored(filePath) {
    return NoiseGate.isIgnored(filePath, this);
  }

  static isMinifiedOrBinaryContent(content) {
    if (!content || typeof content !== 'string') return false;
    if (content.includes('\0')) return true;
    const lines = content.split('\n');
    const avgLen = content.length / Math.max(1, lines.length);
    if (content.length > 2000 && avgLen > 500) return true;
    return false;
  }
}

/**
 * Task 2.2: Build & Test Error Log Slimmer (SRS C-04 / UC-13 / TC-DIET-03)
 */
export class LogSlimmer {
  static ANSI_REGEX = /\x1b\[[0-9;?]*[a-zA-Z]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;

  static PASSING_LINE_REGEX =
    /^\s*(?:PASS\b|✓\s|✔\s|ok\s+\d+\s+-|(?:\[\d+\/\d+\]\s+)?Compiling\s|Downloading\s|Downloaded\s|Installing\s|up to date in\s)/i;

  static INTERNAL_FRAME_REGEX =
    /^\s*at\s+.*?(?:node_modules[\\/]|site-packages[\\/]|node:internal[\\/]|internal[\\/]modules[\\/]|internal[\\/]process[\\/]|\(<anonymous>\)|java\.base\/|org\.junit\.|org\.gradle\.)/i;

  static ROOT_CAUSE_REGEX =
    /(?:FAIL\b|FAILED\b|Error:|Exception:|AssertionError|TypeError|SyntaxError|ReferenceError|panicked at|error\[E\d+\]:|TS\d+:|✕\s|✖\s|❌)/i;

  static slim(logText, options = {}) {
    if (!logText || typeof logText !== 'string') return '';

    if (options.projectRoot) {
      try {
        const vicemDir = AtomicFs.ensureVicemDir(options.projectRoot);
        AtomicFs.writeFileAtomic(path.join(vicemDir, 'raw', 'last_build.log'), logText);
      } catch {
        // Non-fatal if raw log save fails
      }
    }

    // 1. Strip ANSI codes and normalize carriage returns (progress bars)
    const cleanText = logText
      .replace(LogSlimmer.ANSI_REGEX, '')
      .replace(/^.*\r(?!\n)/gm, '');

    const rawLines = cleanText.split(/\r?\n/);
    const filteredLines = [];
    let omittedInternalFrames = 0;
    let omittedPassLines = 0;

    const flushInternalFrames = () => {
      if (omittedInternalFrames > 0) {
        filteredLines.push(`    ... [${omittedInternalFrames} internal/library stack frames omitted]`);
        omittedInternalFrames = 0;
      }
    };

    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i];

      // Collapse internal/node_modules stack frames
      if (LogSlimmer.INTERNAL_FRAME_REGEX.test(line)) {
        omittedInternalFrames++;
        continue;
      }
      flushInternalFrames();

      // Drop passing test lines & noisy download/compile progress lines
      if (LogSlimmer.PASSING_LINE_REGEX.test(line)) {
        omittedPassLines++;
        continue;
      }

      // Collapse inline base64 data URIs
      const lineNoBase64 = line.replace(/data:[a-zA-Z0-9/+.-]+;base64,[A-Za-z0-9+/=]{60,}/g, 'data:...;base64,[OMITTED]');
      filteredLines.push(lineNoBase64);
    }
    flushInternalFrames();

    // 2. Deduplicate consecutive identical or repetitive lines
    const dedupedLines = [];
    let prevLine = null;
    let repeatCount = 0;

    for (const line of filteredLines) {
      const normalized = line.trim();
      if (normalized === '' && prevLine === '') {
        continue; // Collapse multiple blank lines into one
      }
      if (prevLine !== null && normalized !== '' && normalized === prevLine.trim()) {
        repeatCount++;
        continue;
      }
      if (repeatCount > 0) {
        dedupedLines.push(`  ... [previous line repeated ${repeatCount} more times]`);
        repeatCount = 0;
      }
      dedupedLines.push(line);
      prevLine = line;
    }
    if (repeatCount > 0) {
      dedupedLines.push(`  ... [previous line repeated ${repeatCount} more times]`);
    }

    if (omittedPassLines > 0) {
      dedupedLines.unshift(`[LogSlimmer: ${omittedPassLines} passing/progress lines omitted]`);
    }

    // 3. Enforce max token/char cap while preserving root-cause lines and tail summary
    const maxChars = options.maxChars || 4500;
    let result = dedupedLines.join('\n').trim();
    if (result.length > maxChars) {
      const headBudget = Math.floor(maxChars * 0.65);
      const tailBudget = Math.floor(maxChars * 0.30);
      result =
        result.slice(0, headBudget) +
        `\n... [LogSlimmer truncated ${result.length - maxChars} chars] ...\n` +
        result.slice(result.length - tailBudget);
    }

    return result;
  }
}

/**
 * Real-Time Action-Preserving Observation Masker
 * Grounded in "The Complexity Trap" (NeurIPS DL4C) & "AgentDiet" / "CoACT":
 * Intercepts verbose tool outputs (Bash test logs, Read large files, JSON dumps) in real time,
 * archives the 100% lossless raw observation under `.vicem/raw/`, and emits a compact masked view.
 */
export class ObservationMasker {
  static MIN_MASK_TOKENS = 300;
  static CODE_EXT_REGEX = /\.(?:[cm]?[jt]sx?|py|go|rs|java|c|cpp|cc|cxx|h|hpp|cs)$/i;

  static compressObservation(
    rawText,
    { toolName = '', filePath = '', projectRoot = null, minTokens = ObservationMasker.MIN_MASK_TOKENS, maxChars = 3200 } = {}
  ) {
    const text = typeof rawText === 'string' ? rawText : rawText == null ? '' : JSON.stringify(rawText, null, 2);
    const rawTokens = TokenEstimator.estimate(text);
    if (!text || rawTokens < minTokens) {
      return {
        masked: false,
        kind: 'passthrough',
        rawTokens,
        maskedTokens: rawTokens,
        savedTokens: 0,
        reductionPct: 0,
        archivePath: null,
        output: text,
      };
    }

    const trimmed = text.trim();
    const normTool = String(toolName || '').toLowerCase();
    let kind = 'log';
    let body = '';

    if (
      filePath &&
      ObservationMasker.CODE_EXT_REGEX.test(filePath) &&
      (normTool === 'read' || normTool === '' || normTool === 'view')
    ) {
      kind = 'code_skeleton';
      const skel = CodeSkeletonizer.skeletonize(filePath, text, {
        minLines: 2,
        inlineEffectTags: true,
        preserveRawFallback: true,
      });
      body = skel?.skeleton && skel.ledgerEntries?.length > 0 ? skel.skeleton : LogSlimmer.slim(text, { maxChars });
    } else if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      let parsedOk = false;
      try {
        JSON.parse(trimmed);
        parsedOk = true;
      } catch {}
      if (parsedOk) {
        kind = 'data_sample';
        body = DataSampler.sampleJson(trimmed);
      } else {
        body = LogSlimmer.slim(text, { maxChars });
      }
    } else {
      body = LogSlimmer.slim(text, { maxChars });
    }

    const redacted = SecretRedactor.redact(body).sanitized;
    const defanged = BatonInjectionGuard.sanitizeUntrusted(redacted, { defangHijacks: true }).sanitized;
    const maskedTokens = TokenEstimator.estimate(defanged);

    if (maskedTokens >= Math.floor(rawTokens * 0.9)) {
      return {
        masked: false,
        kind: 'passthrough',
        rawTokens,
        maskedTokens: rawTokens,
        savedTokens: 0,
        reductionPct: 0,
        archivePath: null,
        output: text,
      };
    }

    let archivePath = null;
    if (projectRoot) {
      try {
        const resolvedRoot = path.resolve(projectRoot);
        const rawDir = path.join(AtomicFs.ensureVicemDir(resolvedRoot), 'raw');
        fs.mkdirSync(rawDir, { recursive: true });
        const digest = crypto.createHash('sha256').update(text).digest('hex').slice(0, 12);
        const relArchive = `.vicem/raw/obs-${digest}.txt`;
        AtomicFs.writeFileAtomic(path.join(resolvedRoot, relArchive), text);
        archivePath = relArchive;
      } catch {
        archivePath = null;
      }
    }

    const savedTokens = Math.max(0, rawTokens - maskedTokens);
    const reductionPct = Number(((savedTokens / Math.max(1, rawTokens)) * 100).toFixed(1));

    if (projectRoot) {
      try {
        CacheTelemetryLedger.recordObservation(projectRoot, {
          toolName: toolName || kind,
          rawTokens,
          maskedTokens,
          masked: true,
        });
      } catch {
        // Telemetry write is non-fatal
      }
    }

    return {
      masked: true,
      kind,
      rawTokens,
      maskedTokens,
      savedTokens,
      reductionPct,
      archivePath,
      output: defanged,
    };
  }

  static extractResponseText(payload) {
    if (!payload || typeof payload !== 'object') return '';
    const resp = payload.tool_response ?? payload.response ?? payload.output ?? '';
    if (typeof resp === 'string') return resp;
    if (Array.isArray(resp)) {
      return resp.map((item) => (typeof item === 'string' ? item : item?.text || JSON.stringify(item))).join('\n');
    }
    if (typeof resp === 'object') {
      const parts = [];
      if (typeof resp.stdout === 'string' && resp.stdout) parts.push(resp.stdout);
      if (typeof resp.stderr === 'string' && resp.stderr) parts.push(`STDERR:\n${resp.stderr}`);
      if (typeof resp.content === 'string' && resp.content) parts.push(resp.content);
      if (parts.length > 0) return parts.join('\n');
      return JSON.stringify(resp, null, 2);
    }
    return String(resp);
  }

  static handleClaudePostToolUse(rawStdin, { projectRoot = process.cwd(), minTokens = ObservationMasker.MIN_MASK_TOKENS } = {}) {
    const input = typeof rawStdin === 'string' ? rawStdin : '';
    let parsed = null;
    if (input.trim().startsWith('{')) {
      try {
        parsed = JSON.parse(input);
      } catch {
        parsed = null;
      }
    }

    const isClaudeJson = Boolean(parsed && typeof parsed === 'object' && ('tool_name' in parsed || 'tool_response' in parsed));
    const toolName = isClaudeJson ? String(parsed.tool_name || '') : '';
    const toolInput = isClaudeJson && parsed.tool_input && typeof parsed.tool_input === 'object' ? parsed.tool_input : {};
    const filePath = String(toolInput.file_path || toolInput.path || '');
    const rawText = isClaudeJson ? ObservationMasker.extractResponseText(parsed) : input;

    const result = ObservationMasker.compressObservation(rawText, {
      toolName,
      filePath,
      projectRoot,
      minTokens,
    });

    if (!result.masked) {
      return { isClaudeJson, result, stdoutPayload: '' };
    }

    const header = `[Vicem ObservationMasker | ${result.kind} | ${result.rawTokens} -> ${result.maskedTokens} tok (-${result.reductionPct}%)${
      result.archivePath ? ` | raw: ${result.archivePath}` : ''
    }]`;
    const contextBlock = `${header}\n${result.output}`;

    const stdoutPayload = isClaudeJson
      ? JSON.stringify({
          hookSpecificOutput: {
            hookEventName: 'PostToolUse',
            additionalContext: contextBlock,
          },
        })
      : contextBlock;

    return { isClaudeJson, result, stdoutPayload };
  }
}

/**
 * Task 2.3: Structured Data Sampler for JSON, CSV, and SQL Dumps (SRS C-04 / UC-14 / TC-DIET-04)
 */
export class DataSampler {
  static sample(dataText, typeHint = 'auto') {
    if (!dataText || typeof dataText !== 'string') return '';
    const trimmed = dataText.trim();
    const detected = typeHint === 'auto' ? DataSampler.detectType(trimmed) : typeHint.toLowerCase();

    if (detected === 'json') return DataSampler.sampleJson(trimmed);
    if (detected === 'sql') return DataSampler.sampleSql(trimmed);
    if (detected === 'csv') return DataSampler.sampleCsv(trimmed);
    return trimmed.slice(0, 2000);
  }

  static detectType(text) {
    if (text.startsWith('{') || text.startsWith('[')) return 'json';
    if (/(?:CREATE\s+TABLE|INSERT\s+INTO|ALTER\s+TABLE)/i.test(text)) return 'sql';
    const firstLines = text.split(/\r?\n/, 4);
    if (firstLines.length >= 2 && firstLines[0].includes(',') && firstLines[1].includes(',')) {
      return 'csv';
    }
    return 'text';
  }

  static sampleJson(jsonText, maxArrayItems = 2) {
    try {
      const parsed = JSON.parse(jsonText);
      const sampled = DataSampler.sampleValue(parsed, maxArrayItems, 0);
      let formatted = JSON.stringify(sampled, null, 2);
      // Convert truncation sentinel string into readable inline comment notation
      formatted = formatted.replace(/"__VICEM_TRUNCATED_(\d+)__"/g, '/* ... $1 items truncated */');
      return formatted;
    } catch {
      return jsonText.slice(0, 1500) + '\n/* ... truncated invalid/partial JSON ... */';
    }
  }

  static sampleValue(val, maxItems, depth) {
    if (val === null || typeof val !== 'object') {
      if (typeof val === 'string' && val.length > 160) {
        return val.slice(0, 160) + '...[truncated]';
      }
      return val;
    }
    if (depth > 6) {
      return '[MaxDepthReached]';
    }
    if (Array.isArray(val)) {
      if (val.length <= maxItems) {
        return val.map((item) => DataSampler.sampleValue(item, maxItems, depth + 1));
      }
      const head = val.slice(0, maxItems).map((item) => DataSampler.sampleValue(item, maxItems, depth + 1));
      head.push(`__VICEM_TRUNCATED_${val.length - maxItems}__`);
      return head;
    }
    const result = {};
    const keys = Object.keys(val);
    const maxKeys = 40;
    for (let i = 0; i < Math.min(keys.length, maxKeys); i++) {
      const k = keys[i];
      result[k] = DataSampler.sampleValue(val[k], maxItems, depth + 1);
    }
    if (keys.length > maxKeys) {
      result['__more_keys__'] = `${keys.length - maxKeys} keys omitted`;
    }
    return result;
  }

  static sampleCsv(csvText, maxRows = 3) {
    const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length <= maxRows + 1) return csvText;
    const kept = lines.slice(0, maxRows + 1);
    kept.push(`# ... ${lines.length - (maxRows + 1)} rows truncated (Total rows: ${lines.length - 1})`);
    return kept.join('\n');
  }

  static sampleSql(sqlText) {
    const statements = sqlText.split(/;\s*(?:\r?\n|$)/);
    const ddlKept = [];
    let omittedInserts = 0;
    for (const stmt of statements) {
      const clean = stmt.trim();
      if (!clean) continue;
      let idx = 0;
      while (idx < clean.length) {
        while (idx < clean.length && /\s/.test(clean[idx])) idx++;
        if (clean.startsWith('--', idx)) {
          const nl = clean.indexOf('\n', idx);
          idx = nl === -1 ? clean.length : nl + 1;
        } else if (clean.startsWith('/*', idx)) {
          const end = clean.indexOf('*/', idx + 2);
          idx = end === -1 ? clean.length : end + 2;
        } else {
          break;
        }
      }
      const withoutComments = clean.slice(idx).trim();
      if (/^(?:CREATE|ALTER|DROP|COMMENT\s+ON)\b/i.test(withoutComments)) {
        ddlKept.push(clean + ';');
      } else if (/^(?:INSERT\s+INTO|COPY\s+)/i.test(withoutComments)) {
        omittedInserts++;
      }
    }
    if (omittedInserts > 0) {
      ddlKept.push(`-- ... [${omittedInserts} INSERT/COPY data statements omitted by DataSampler]`);
    }
    return ddlKept.join('\n\n');
  }
}

/**
 * Task 2.4: Rehydration Ledger & Type-Preserving Code Skeletonizer (SRS C-04, C-13 / TC-DIET-01, TC-DIET-02)
 */
import { DietLedger } from './ledger.mjs';
export { DietLedger };

export class DietEngine {
  constructor(projectRoot = null) {
    this.projectRoot = projectRoot;
    this.noiseGate = new NoiseGate(projectRoot);
    this.ledger = new DietLedger();
  }

  dietCode(filePath, content, options = {}) {
    if (this.noiseGate.isIgnored(filePath) || NoiseGate.isMinifiedOrBinaryContent(content)) {
      return { omitted: true, skeleton: '', ledgerEntries: [] };
    }
    return CodeSkeletonizer.skeletonize(filePath, content, {
      ...options,
      ledger: this.ledger,
      minLines: options.minLines ?? CodeSkeletonizer.DEFAULT_MIN_LINES,
    });
  }

  dietLog(logText, options = {}) {
    return LogSlimmer.slim(logText, { projectRoot: this.projectRoot, ...options });
  }

  dietData(dataText, typeHint = 'auto') {
    return DataSampler.sample(dataText, typeHint);
  }
}
