import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import childProcess from 'node:child_process';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import {
  VICEM_VERSION,
  AtomicFs,
  TokenEstimator,
  padDisplayColumn,
  SecretRedactor,
} from '../core/index.mjs';
import {
  NoiseGate,
  ObservationMasker,
  DataSampler,
  DietLedger,
} from '../diet/index.mjs';
import {
  GitCollector,
  DeterministicTaskExtractor,
  CursorHarvester,
  VSCodeCopilotHarvester,
  OpenCodeHarvester,
  SmartInferenceEngine,
} from '../harvesters/index.mjs';
import {
  SafetyGuardEngine,
  PreHandoffSnapshotStore,
} from '../security/index.mjs';
import {
  ContextFileRanker,
  CacheTelemetryLedger,
  DecisionPinStore,
  RepoMapCompressor,
  RepoXrayAnalyzer,
  BatonIaBuilder,
} from '../baton/index.mjs';
import {
  UxFormatter,
  SessionHistoryStack,
  CliLauncherAdapter,
  HandoffService,
  RuleMountAdapter,
  ClipboardAdapter,
  UrlPrefillAdapter,
  WebLandAdapter,
  MicroTuiSelector,
} from '../delivery/index.mjs';
import {
  McpServerAdapter,
} from '../mcp/index.mjs';

export class QuotaRadar {
  /**
   * High-specificity vendor rate-limit / quota / context-limit terminal banners [V-SRC].
   * Does NOT match generic "429" numbers inside user unit tests or HTTP logs.
   */
  static VENDOR_LIMIT_BANNERS = [
    {
      vendor: 'claude',
      reason: 'Claude usage limit reached',
      regex: /You've hit your limit\b|Prompt is too long\b|Claude usage limit reached/i,
    },
    {
      vendor: 'codex',
      reason: 'OpenAI Codex usage/rate limit reached',
      regex: /You've hit your usage limit\b|exceeded your current quota, please check your plan/i,
    },
    {
      vendor: 'gemini',
      reason: 'Gemini RESOURCE_EXHAUSTED quota limit',
      regex: /RESOURCE_EXHAUSTED:.*(?:quota|rate limit)|Quota exceeded for quota metric/i,
    },
    {
      vendor: 'copilot',
      reason: 'Copilot rate limit reached',
      regex: /Sorry, you have exceeded your Copilot token quota/i,
    },
  ];

  static MIN_IDLE_MS = 500;

  /**
   * Evaluates terminal output chunk + output idle time to avoid false positives on test logs
   * and user prompt echoes (Fix 10-A / TC-UX-07 / TC-ADV-04).
   */
  static detectVendorLimit(chunkText, idleMs = 500) {
    if (!chunkText || typeof chunkText !== 'string') {
      return { triggered: false, vendor: null, reason: null };
    }
    if (idleMs < QuotaRadar.MIN_IDLE_MS) {
      return { triggered: false, vendor: null, reason: 'Output stream still active (< 500ms idle)' };
    }

    // Strip ANSI codes and exclude user prompt input/echo lines (`> ...`, `? ...`, `$ ...`) (Fix 10-A)
    const cleanLines = chunkText
      .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')
      .split(/\r?\n/)
      .filter((line) => !/^\s*(?:[>?$❯]|User:|Human:)\s+/.test(line));
    const clean = cleanLines.join('\n');

    for (const rule of QuotaRadar.VENDOR_LIMIT_BANNERS) {
      if (rule.regex.test(clean)) {
        return {
          triggered: true,
          vendor: rule.vendor,
          reason: rule.reason,
        };
      }
    }
    return { triggered: false, vendor: null, reason: null };
  }
}

export class TtySanitizer {
  // Exit alternate screen (?1049l), disable bracketed paste (?2004l), disable mouse tracking (?1000l, ?1006l), show cursor (?25h), reset style (0m)
  static RESET_SEQUENCE = '\x1b[?1049l\x1b[?2004l\x1b[?1000l\x1b[?1006l\x1b[?25h\x1b[0m';

  static getResetSequence() {
    return TtySanitizer.RESET_SEQUENCE;
  }

  static sanitizeTerminal(outputStream = process.stdout, runStty = false) {
    try {
      outputStream.write(TtySanitizer.RESET_SEQUENCE);
      if (runStty && process.stdin.isTTY) {
        childProcess.spawnSync('stty', ['sane'], { stdio: 'inherit', timeout: 1000 });
      }
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Task 10.2 (Fix 10-A): PtyStreamInspector — Stateful Ring-Buffer & 500ms Idle Debounced Quota Watcher
 * Decouples stream chunk inspection from child_process so it can be deterministically tested and wired to async PTY streams.
 */
export class PtyStreamInspector {
  constructor({
    idleMs = QuotaRadar.MIN_IDLE_MS,
    onLimitDetected = null,
    outputStream = null,
  } = {}) {
    this.idleMs = idleMs;
    this.onLimitDetected = onLimitDetected;
    this.outputStream = outputStream;
    this.ringBuffer = '';
    this.timer = null;
    this.triggeredResult = null;
  }

  pushChunk(chunk) {
    const str = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk ?? '');
    if (this.outputStream) {
      this.outputStream.write(str);
    }
    this.ringBuffer = (this.ringBuffer + str).slice(-4096);

    if (this.timer) {
      clearTimeout(this.timer);
    }
    this.timer = setTimeout(() => {
      this.evaluateIdle(Math.max(this.idleMs, QuotaRadar.MIN_IDLE_MS));
    }, this.idleMs);
  }

  evaluateIdle(elapsedIdleMs = Math.max(this.idleMs, QuotaRadar.MIN_IDLE_MS)) {
    if (this.triggeredResult) return this.triggeredResult;
    const check = QuotaRadar.detectVendorLimit(this.ringBuffer, elapsedIdleMs);
    if (check.triggered) {
      this.triggeredResult = check;
      if (typeof this.onLimitDetected === 'function') {
        this.onLimitDetected(check);
      }
    }
    return check;
  }

  dispose() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}

export class PtyWrapController {
  static renderCountdownPrompt(reason, targetAgent = 'codex', seconds = 3, env = process.env) {
    const noColor = UxFormatter.isNoColor(env);
    const icon = noColor ? '[WARN]' : '⏳';
    return `${icon} [Vicem Wrap] ${reason} detected! Auto-passing baton to ${UxFormatter.capitalizeAgent(targetAgent)} in ${seconds}s... (Enter: Now / Esc: Cancel)`;
  }

  static wrapCommand(agentCmd, agentArgs = [], options = {}) {
    const projectRoot = path.resolve(options.projectRoot || process.cwd());
    const fallbackTarget =
      options.fallbackTarget || SmartInferenceEngine.recommendNextTarget(agentCmd);

    if (options.dryRun) {
      return {
        wrapped: true,
        command: agentCmd,
        args: agentArgs,
        fallbackTarget,
        resetSequence: TtySanitizer.getResetSequence(),
      };
    }

    const useScript = process.platform === 'darwin' || process.platform === 'linux';
    const spawnCmd = useScript ? 'script' : agentCmd;
    const spawnArgs = useScript
      ? process.platform === 'darwin'
        ? ['-q', '/dev/null', agentCmd, ...agentArgs]
        : ['-q', '-c', [agentCmd, ...agentArgs].join(' '), '/dev/null']
      : agentArgs;

    const res = childProcess.spawnSync(spawnCmd, spawnArgs, {
      cwd: projectRoot,
      stdio: 'inherit',
      env: process.env,
    });

    TtySanitizer.sanitizeTerminal(process.stdout, true);
    return {
      wrapped: true,
      exitCode: res.status ?? 0,
      fallbackTarget,
    };
  }

  /**
   * Fix 10-A: Async Stream-Monitoring PTY Wrapper with Clean Child Termination BEFORE Stdin Countdown
   */
  static async wrapCommandAsync(agentCmd, agentArgs = [], options = {}) {
    const projectRoot = path.resolve(options.projectRoot || process.cwd());
    const fallbackTarget =
      options.fallbackTarget || SmartInferenceEngine.recommendNextTarget(agentCmd);
    const outStream = options.stdout || process.stdout;
    const env = options.env || process.env;

    if (options.dryRun) {
      return PtyWrapController.wrapCommand(agentCmd, agentArgs, options);
    }

    return new Promise((resolve) => {
      const child = childProcess.spawn(agentCmd, agentArgs, {
        cwd: projectRoot,
        stdio: ['inherit', 'pipe', 'pipe'],
        env,
      });

      let intercepted = null;
      const inspector = new PtyStreamInspector({
        idleMs: options.idleMs ?? 500,
        outputStream: outStream,
        onLimitDetected: (limitInfo) => {
          intercepted = limitInfo;
          // Fix 10-A: Terminate child FIRST and sanitize TTY BEFORE taking over stdin/countdown
          try {
            child.kill('SIGTERM');
          } catch {}
        },
      });

      child.once('error', error => {
        inspector.dispose();
        resolve({ wrapped: false, exitCode: error.code === 'ENOENT' ? 127 : 1, error: error.message, fallbackTarget });
      });
      child.stdout?.on('data', (chunk) => inspector.pushChunk(chunk));
      child.stderr?.on('data', (chunk) => inspector.pushChunk(chunk));

      child.on('close', (code) => {
        inspector.dispose();
        if (!intercepted) {
          // Final check on buffered output if process exited right after printing limit banner
          const finalCheck = inspector.evaluateIdle(QuotaRadar.MIN_IDLE_MS);
          if (finalCheck.triggered) {
            intercepted = finalCheck;
          }
        }
        TtySanitizer.sanitizeTerminal(outStream, false);
        if (intercepted) {
          outStream.write(
            '\n' +
              PtyWrapController.renderCountdownPrompt(
                intercepted.reason,
                fallbackTarget,
                3,
                env
              ) +
              '\n'
          );
        }
        resolve({
          wrapped: true,
          exitCode: code ?? 0,
          intercepted,
          fallbackTarget,
        });
      });
    });
  }
}

export function safeJsonForHtmlScript(data) {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export class StudioHydrationAdapter {
  static discoverSourceFilesFallback(root, maxFiles = 8) {
    const noiseGate = new NoiseGate(root);
    const found = [];
    const walk = (dir, relBase = '') => {
      if (found.length >= maxFiles) return;
      let entries;
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
      for (const entry of entries) {
        if (found.length >= maxFiles) return;
        const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
        if (noiseGate.isIgnored(rel)) continue;
        if (entry.isDirectory()) walk(path.join(dir, entry.name), rel);
        else if (/\.(?:ts|tsx|js|jsx|mjs|py|go|rs)$/.test(entry.name)) found.push(rel);
      }
    };
    walk(root);
    return found;
  }

  static buildHydrationPayload(projectRoot, options = {}) {
    const root = path.resolve(projectRoot || process.cwd());
    const git = options.gitContext || GitCollector.collect(root);
    const task = options.taskContext || DeterministicTaskExtractor.extract([], git);
    const ranked = ContextFileRanker.rankFiles({
      projectRoot: root,
      modifiedFiles: [...(git.modifiedFiles || []), ...(git.untrackedFiles || [])],
      errorLog: options.errorLog || '',
      taskContext: task,
      maxFiles: 8,
    });
    const rankedFiles = ranked.length > 0 ? ranked : StudioHydrationAdapter.discoverSourceFilesFallback(root, 8);
    const sourceChunks = [];
    for (const rel of rankedFiles) {
      const abs = path.join(root, rel);
      try {
        if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue;
        const { sanitized } = SecretRedactor.redact(fs.readFileSync(abs, 'utf8'));
        sourceChunks.push(`// File: ${rel}\n${sanitized.slice(0, 6000)}`);
      } catch {}
    }
    return {
      projectName: path.basename(root),
      goal: SecretRedactor.redact(task.goal || 'Active Project Handoff').sanitized,
      nextSteps: (task.immediateNext || []).map((s) => SecretRedactor.redact(s).sanitized),
      rawSource: sourceChunks.join('\n\n') || SecretRedactor.redact(git.diffStat || '// No modified files detected').sanitized,
      targetAgent: options.targetAgent || 'codex',
      fileCount: Math.max(1, sourceChunks.length),
      generatedAt: new Date().toISOString(),
    };
  }

  static generateLiveStudioHtml(projectRoot, studioTemplatePath, options = {}) {
    const root = path.resolve(projectRoot || process.cwd());
    const vicemDir = AtomicFs.ensureVicemDir(root);
    const payload = options.payload || StudioHydrationAdapter.buildHydrationPayload(root, options);
    const escapedJson = safeJsonForHtmlScript(payload);
    const scriptTag = `  <script id="vicem-hydration-data" type="application/json">${escapedJson}</script>\n`;
    const templateHtml = fs.readFileSync(studioTemplatePath, 'utf8');
    const targetIdx = templateHtml.indexOf('<script>');
    const liveHtml = targetIdx !== -1
      ? templateHtml.slice(0, targetIdx) + scriptTag + templateHtml.slice(targetIdx)
      : templateHtml.replace('</body>', `${scriptTag}</body>`);
    const liveHtmlPath = path.join(vicemDir, 'studio.live.html');
    AtomicFs.writeFileAtomic(liveHtmlPath, liveHtml);
    return { liveHtmlPath, payload, escapedJson };
  }
}

export class GitHookInstaller {
  static HOOK_START = '# --- VICEM-GUARD-HOOK-START ---';
  static HOOK_END = '# --- VICEM-GUARD-HOOK-END ---';

  static buildHookBlock() {
    return [
      GitHookInstaller.HOOK_START,
      '# Auto-installed by `vicem init` (Zero-Dependency 3-Pillar Safety Guard)',
      'if command -v vicem >/dev/null 2>&1; then',
      '  vicem guard || exit 1',
      'elif [ -f "./vicem.mjs" ]; then',
      '  node ./vicem.mjs guard || exit 1',
      'fi',
      GitHookInstaller.HOOK_END,
    ].join('\n');
  }

  static resolveHooksDir(projectRoot) {
    const gitDir = AtomicFs.resolveGitDir(projectRoot);
    if (!gitDir) return null;
    const commonDirFile = path.join(gitDir, 'commondir');
    if (fs.existsSync(commonDirFile)) {
      try {
        const resolvedCommon = path.resolve(gitDir, fs.readFileSync(commonDirFile, 'utf8').trim());
        if (fs.existsSync(resolvedCommon)) return path.join(resolvedCommon, 'hooks');
      } catch {}
    }
    return path.join(gitDir, 'hooks');
  }

  static install(projectRoot) {
    const hooksDir = GitHookInstaller.resolveHooksDir(projectRoot);
    if (!hooksDir) return { installed: false, reason: 'not_a_git_repo', hookPath: null };
    fs.mkdirSync(hooksDir, { recursive: true });
    const hookPath = path.join(hooksDir, 'pre-commit');
    const block = GitHookInstaller.buildHookBlock();
    const existing = fs.existsSync(hookPath) ? fs.readFileSync(hookPath, 'utf8') : '';
    const startIdx = existing.indexOf(GitHookInstaller.HOOK_START);
    const endIdx = existing.indexOf(GitHookInstaller.HOOK_END);
    let updated;
    if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
      updated = existing.slice(0, startIdx) + block + existing.slice(endIdx + GitHookInstaller.HOOK_END.length);
    } else if (!existing.trim()) {
      updated = `#!/bin/sh\n${block}\n`;
    } else {
      updated = `${existing}${existing.endsWith('\n') ? '\n' : '\n\n'}${block}\n`;
    }
    AtomicFs.writeFileAtomic(hookPath, updated);
    try { fs.chmodSync(hookPath, 0o755); } catch {}
    return { installed: true, hookPath, hooksDir };
  }

  static uninstall(projectRoot) {
    const hooksDir = GitHookInstaller.resolveHooksDir(projectRoot);
    if (!hooksDir) return { uninstalled: false, reason: 'not_a_git_repo', hookPath: null };
    const hookPath = path.join(hooksDir, 'pre-commit');
    if (!fs.existsSync(hookPath)) return { uninstalled: false, reason: 'no_hook_file', hookPath };
    const existing = fs.readFileSync(hookPath, 'utf8');
    const startIdx = existing.indexOf(GitHookInstaller.HOOK_START);
    const endIdx = existing.indexOf(GitHookInstaller.HOOK_END);
    if (startIdx === -1 || endIdx === -1) return { uninstalled: false, reason: 'marker_not_found', hookPath };
    let before = existing.slice(0, startIdx);
    let after = existing.slice(endIdx + GitHookInstaller.HOOK_END.length);
    if (before.endsWith('\n\n')) before = before.slice(0, -1);
    if (after.startsWith('\n')) after = after.slice(1);
    const remaining = before + after;
    if (remaining.trim() === '#!/bin/sh' || remaining.trim() === '') {
      fs.unlinkSync(hookPath);
      return { uninstalled: true, removedFile: true, hookPath };
    }
    AtomicFs.writeFileAtomic(hookPath, remaining);
    try { fs.chmodSync(hookPath, 0o755); } catch {}
    return { uninstalled: true, removedFile: false, hookPath };
  }

  static isInstalled(projectRoot) {
    const hooksDir = GitHookInstaller.resolveHooksDir(projectRoot);
    if (!hooksDir) return false;
    const hookPath = path.join(hooksDir, 'pre-commit');
    try { return fs.existsSync(hookPath) && fs.readFileSync(hookPath, 'utf8').includes(GitHookInstaller.HOOK_START); } catch { return false; }
  }

  static installOneClickBundle(projectRoot, env = process.env) {
    const vicemPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'vicem.mjs');
    const home = env.HOME || env.USERPROFILE || os.homedir();
    const hookRes = GitHookInstaller.install(projectRoot);
    const localBin = path.join(home, '.local', 'bin');
    let binWrapperPath = null;
    try {
      fs.mkdirSync(localBin, { recursive: true });
      if (process.platform === 'win32') {
        binWrapperPath = path.join(localBin, 'vicem.cmd');
        AtomicFs.writeFileAtomic(binWrapperPath, `@echo off\r\nnode "${vicemPath}" %*\r\n`);
      } else {
        binWrapperPath = path.join(localBin, 'vicem');
        AtomicFs.writeFileAtomic(binWrapperPath, `#!/bin/sh\nexec node "${vicemPath}" "$@"\n`);
        fs.chmodSync(binWrapperPath, 0o755);
      }
    } catch {}
    const mcpEntry = { command: 'node', args: [vicemPath, 'mcp'] };
    const mcpTargets = [
      { dir: path.join(home, '.cursor'), file: path.join(home, '.cursor', 'mcp.json') },
      { dir: path.join(home, '.gemini', 'antigravity'), file: path.join(home, '.gemini', 'antigravity', 'mcp_config.json') },
    ];
    const registeredMcp = [];
    for (const t of mcpTargets) {
      if (!fs.existsSync(t.dir)) continue;
      try {
        const cur = fs.existsSync(t.file) ? JSON.parse(fs.readFileSync(t.file, 'utf8')) : {};
        cur.mcpServers = cur.mcpServers || {};
        cur.mcpServers.vicem = mcpEntry;
        AtomicFs.writeFileAtomic(t.file, JSON.stringify(cur, null, 2) + '\n');
        registeredMcp.push(t.file);
      } catch {}
    }
    return { hookRes, binWrapperPath, registeredMcp };
  }
}

export class DoctorDiagnostics {
  static findExecutableInPath(binName, env = process.env) {
    const dirs = (env.PATH || '').split(path.delimiter).filter(Boolean);
    const exts = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : [''];
    for (const dir of dirs) {
      for (const ext of exts) {
        const candidate = path.join(dir, binName + ext);
        try {
          fs.accessSync(candidate, fs.constants.X_OK);
          if (fs.statSync(candidate).isFile()) return candidate;
        } catch {}
      }
    }
    return null;
  }

  static runDiagnostics(projectRoot = process.cwd(), env = process.env) {
    const startMs = performance.now();
    const home = env.HOME || os.homedir();
    const agents = [
      { id: 'claude', label: 'Claude Code', bin: 'claude', sessionDir: path.join(env.CLAUDE_CONFIG_DIR || path.join(home, '.claude'), 'projects') },
      { id: 'codex', label: 'OpenAI Codex', bin: 'codex', sessionDir: path.join(env.CODEX_HOME || path.join(home, '.codex'), 'sessions') },
      { id: 'gemini', label: 'Gemini CLI', bin: 'gemini', sessionDir: path.join(env.GEMINI_CLI_HOME || path.join(home, '.gemini'), 'tmp') },
      { id: 'antigravity', label: 'Antigravity IDE', bin: 'agy', sessionDir: path.join(home, '.gemini', 'antigravity', 'brain') },
      { id: 'cursor', label: 'Cursor IDE', bin: 'cursor', sessionDir: new CursorHarvester(projectRoot, env).getWorkspaceStorageDir() },
      { id: 'vscode', label: 'VS Code Copilot', bin: 'code', sessionDir: new VSCodeCopilotHarvester(projectRoot, env).getWorkspaceStorageDir() },
      { id: 'opencode', label: 'OpenCode CLI', bin: 'opencode', sessionDir: new OpenCodeHarvester(projectRoot, env).getDbPath() },
      { id: 'aider', label: 'Aider CLI', bin: 'aider', sessionDir: path.join(projectRoot, '.aider.chat.history.md') },
    ];
    const agentChecks = agents.map((a) => {
      const binPath = DoctorDiagnostics.findExecutableInPath(a.bin, env);
      return { ...a, binFound: Boolean(binPath), binPath, hasStorage: fs.existsSync(a.sessionDir) };
    });
    return {
      elapsedMs: Number((performance.now() - startMs).toFixed(2)),
      sqliteSupported: Boolean(process.getBuiltinModule?.('node:sqlite')),
      hookInstalled: GitHookInstaller.isInstalled(projectRoot),
      agentChecks,
    };
  }

  static formatReport(diag, env = process.env) {
    const noColor = UxFormatter.isNoColor(env);
    const ok = noColor ? '[OK]' : '✓';
    const miss = noColor ? '[--]' : '·';
    const lines = [
      `=== Vicem Doctor Diagnostics (${diag.elapsedMs}ms, Zero-Spawn) ===`,
      `${padDisplayColumn('Agent / Tool', 20)} | ${padDisplayColumn('CLI Binary', 16)} | ${padDisplayColumn('Session Store', 15)}`,
      `${'-'.repeat(20)}-+-${'-'.repeat(16)}-+-${'-'.repeat(15)}`,
    ];

    for (const a of diag.agentChecks) {
      const col1 = padDisplayColumn(a.label, 20);
      const col2 = padDisplayColumn(a.binFound ? `${ok} Found` : `${miss} Not in PATH`, 16);
      const col3 = padDisplayColumn(a.hasStorage ? `${ok} Ready` : `${miss} None`, 15);
      lines.push(`${col1} | ${col2} | ${col3}`);
    }

    lines.push(`${'-'.repeat(20)}-+-${'-'.repeat(16)}-+-${'-'.repeat(15)}`);
    lines.push(
      `SQLite (node:sqlite): ${diag.sqliteSupported ? `${ok} Supported` : `${miss} Unavailable`} | Pre-Commit Guard Hook: ${
        diag.hookInstalled ? `${ok} Active` : `${miss} Not installed (run: vicem init)`
      }`
    );
    return lines.join('\n');
  }
}

/**
 * v1.3.0 Competitive Upgrade D: Claude Code Lifecycle Hook Installer (.claude/settings.local.json)
 * Automatically snapshots `.vicem/BATON.md` before `/compact` (`PreCompact`) and on session exit (`Stop`).
 */
export class AgentHookInstaller {
  static HOOK_EVENTS = ['PreCompact', 'Stop', 'PostToolUse'];

  static getSettingsPath(projectRoot) {
    return path.join(path.resolve(projectRoot || process.cwd()), '.claude', 'settings.local.json');
  }

  static isVicemHookCmd(cmd) {
    return typeof cmd === 'string' && cmd.includes('vicem') && (cmd.includes('diet --dry-run') || cmd.includes('hook observe'));
  }

  static install(projectRoot) {
    const resolvedRoot = path.resolve(projectRoot || process.cwd());
    const vicemPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'vicem.mjs');
    const settingsPath = AgentHookInstaller.getSettingsPath(resolvedRoot);
    fs.mkdirSync(path.dirname(settingsPath), { recursive: true });

    let cfg = {};
    if (fs.existsSync(settingsPath)) {
      try { cfg = JSON.parse(fs.readFileSync(settingsPath, 'utf8')); } catch { cfg = {}; }
    }
    cfg.hooks = cfg.hooks && typeof cfg.hooks === 'object' ? cfg.hooks : {};
    const snapshotCmd = `node "${vicemPath}" diet --dry-run >/dev/null 2>&1 || true`;
    const observeCmd = `node "${vicemPath}" hook observe || true`;

    for (const ev of AgentHookInstaller.HOOK_EVENTS) {
      const list = Array.isArray(cfg.hooks[ev]) ? cfg.hooks[ev] : [];
      const cleaned = list.filter(
        (item) => !(Array.isArray(item?.hooks) && item.hooks.some((h) => AgentHookInstaller.isVicemHookCmd(h?.command)))
      );
      cleaned.push({
        matcher: ev === 'PostToolUse' ? 'Bash|Read|Grep' : '',
        hooks: [{ type: 'command', command: ev === 'PostToolUse' ? observeCmd : snapshotCmd }],
      });
      cfg.hooks[ev] = cleaned;
    }

    AtomicFs.writeFileAtomic(settingsPath, JSON.stringify(cfg, null, 2) + '\n');
    return { installed: true, settingsPath, events: AgentHookInstaller.HOOK_EVENTS };
  }

  static uninstall(projectRoot) {
    const settingsPath = AgentHookInstaller.getSettingsPath(projectRoot);
    if (!fs.existsSync(settingsPath)) return { uninstalled: false, reason: 'no_settings_file', settingsPath };
    let cfg;
    try { cfg = JSON.parse(fs.readFileSync(settingsPath, 'utf8')); } catch { return { uninstalled: false, reason: 'invalid_json', settingsPath }; }
    if (!cfg?.hooks || typeof cfg.hooks !== 'object') return { uninstalled: false, reason: 'no_hooks', settingsPath };

    let removed = 0;
    for (const ev of AgentHookInstaller.HOOK_EVENTS) {
      if (!Array.isArray(cfg.hooks[ev])) continue;
      const before = cfg.hooks[ev].length;
      cfg.hooks[ev] = cfg.hooks[ev].filter(
        (item) => !(Array.isArray(item?.hooks) && item.hooks.some((h) => AgentHookInstaller.isVicemHookCmd(h?.command)))
      );
      removed += before - cfg.hooks[ev].length;
      if (cfg.hooks[ev].length === 0) delete cfg.hooks[ev];
    }
    if (Object.keys(cfg.hooks).length === 0) delete cfg.hooks;
    AtomicFs.writeFileAtomic(settingsPath, JSON.stringify(cfg, null, 2) + '\n');
    return { uninstalled: removed > 0, removedCount: removed, settingsPath };
  }
}

export class VicemApp {
  static VERSION = VICEM_VERSION;

  static HELP_TEXT = `Vicem (v${VICEM_VERSION}) — Zero-Dependency AI Agent Context Baton & Diet Suite

Usage (Tier 1 — Daily Zero-Config Commands):
  vicem                   Auto-detect active session & pass baton to recommended target
  vicem <target>          Pass baton to <target> (codex, claude, ide, cursor, web, self)
  vicem back              Return baton to previous agent & auto-unmount temporary rules
  vicem rollback          Restore working tree from pre-handoff snapshot or resume old session

Workflow & Studio Commands (Tier 2):
  vicem gui               Launch the interactive Desktop Utility GUI (12 platforms, live telemetry)
  vicem self              Compact current agent context (Context Rot Rescue)
  vicem map               Build reversible whole-repo structural map (.vicem/REPO_MAP.md + ledger.json)
  vicem xray              5-sec AI-readiness, token waste & security/injection scorecard (--json)
  vicem decide "<note>"   Pin architectural decision at 100% salience (.vicem/decisions.json)
  vicem build <target>    Hand off architectural plan with BUILDER role framing
  vicem review <target>   Hand off implementation diff with REVIEWER role framing
  vicem studio            Open hydrated zero-network Web Studio (.vicem/studio.live.html)
  vicem land              Extract & guard-verify code blocks from Web AI clipboard reply
  vicem stats             Show Skeleton Cache Hit Rate (CHR), NTR & live Observation Masking savings
  vicem init              Install Git pre-commit guard hook (--agent-hooks for Claude PreCompact/Stop/PostToolUse)
  vicem hook observe      Claude Code PostToolUse stdin hook: mask large tool outputs & save raw to .vicem/raw/
  vicem mask [file]       Compress noisy logs/files via ObservationMasker (stdin or file)
  vicem doctor            Run <50ms zero-spawn environment & agent storage diagnostics

Plumbing & Automation Commands (Tier 3):
  vicem diet [path]       Run 4-Stage Context Diet Engine and print token budget summary
  vicem guard             Run 4-Pillar Safety Guards (SkeletonWrite / SecretCommit / Injection / Drift)
  vicem mount [target]    Mount .vicem/BATON.md into target rule file (AGENTS.md, etc.)
  vicem unmount           Unmount baton from rule files with 0-byte diff restoration
  vicem clip              Copy .vicem/BATON.md to clipboard (native + OSC 52 chunks)
  vicem wrap <cmd>        Run CLI agent inside proactive Quota-Radar PTY wrapper
  vicem mcp               Start Dual-Era JSON-RPC 2.0 stdio MCP server
  vicem export-team       Export sanitized .vicem/TEAM_BATON.md for Git PR/branch handoff
  vicem fan-out <targets> Generate parallel batons for comma-separated targets
  vicem fan-in            Merge parallel fan-out batons into a unified review baton

Options:
  --budget <tokens>       Token budget target (default: 4000)
  --compact-all           Pack whole repo structurally (minLines=2 + DataSampler, 100% reversible)
  --agent-hooks           With 'vicem init', register PreCompact/Stop hooks in .claude/settings.local.json
  --headless              Pipe baton to target CLI in non-interactive headless mode
  --dry-run               Build baton and print receipt without launching external binary
  --uninstall             Remove Vicem pre-commit / agent hooks cleanly when used with 'vicem init'
  --profile <dir>         Custom profile directory for multi-account relay (UC-08)
  --goal <text>          Set the goal for preview and delivery
  --preview              Preview target baton without writes or launch
  --json                 Structured result output
  status / history       Inspect recent handoff outcomes
  undo <handoff-id>      Undo instruction changes if the file is unchanged
  --version, -v           Show Vicem CLI version
  --help, -h              Show this help message`;

  static parseCliArgs(argv = process.argv.slice(2)) {
    const positional = [];
    const flags = {
      budgetTokens: 4000,
      headless: false,
      dryRun: false,
      uninstall: false,
      help: false,
      profile: null,
      role: null,
    };

    for (let i = 0; i < argv.length; i++) {
      const arg = argv[i];
      if (positional[0] === 'wrap' && positional.length >= 2) {
        if (arg === '--') { positional.push(...argv.slice(i + 1)); break; }
        if (arg === '--dry-run') flags.dryRun = true; else positional.push(arg);
        continue;
      }
      if (arg === '--goal' && argv[i + 1] && !argv[i + 1].startsWith('--')) {
        flags.goal = argv[++i];
      } else if (arg.startsWith('--goal=')) {
        flags.goal = arg.slice(7);
      } else if (arg === '--preview') {
        flags.preview = true;
      } else if (arg === '--json') {
        flags.json = true;
      } else if (arg === '--help' || arg === '-h') {
        flags.help = true;
      } else if (arg === '--version' || arg === '-v') {
        flags.version = true;
      } else if (arg === '--headless') {
        flags.headless = true;
      } else if (arg === '--dry-run') {
        flags.dryRun = true;
      } else if (arg === '--uninstall') {
        flags.uninstall = true;
      } else if (arg === '--compact-all') {
        flags.compactAll = true;
      } else if (arg === '--agent-hooks') {
        flags.agentHooks = true;
      } else if (arg === '--clear') {
        flags.clear = true;
      } else if (arg === '--list') {
        flags.list = true;
      } else if (arg === '--budget' && argv[i + 1]) {
        const parsed = parseInt(argv[++i], 10);
        flags.budgetTokens = Number.isFinite(parsed) && parsed > 0 ? parsed : 4000;
      } else if (arg.startsWith('--budget=')) {
        const parsed = parseInt(arg.slice('--budget='.length), 10);
        flags.budgetTokens = Number.isFinite(parsed) && parsed > 0 ? parsed : 4000;
      } else if (arg === '--profile' && argv[i + 1]) {
        flags.profile = argv[++i];
      } else if (arg.startsWith('--profile=')) {
        flags.profile = arg.slice('--profile='.length) || null;
      } else if (arg === '--role' && argv[i + 1]) {
        flags.role = argv[++i];
      } else if (arg.startsWith('--role=')) {
        flags.role = arg.slice('--role='.length) || null;
      } else if (arg === '--mcp') {
        positional.unshift('mcp');
      } else if (!arg.startsWith('-')) {
        positional.push(arg);
      } else {
        (flags.errors ||= []).push('Unknown or incomplete option: ' + arg);
      }
    }

    return { positional, flags };
  }

  static async run(argv = process.argv.slice(2), options = {}) {
    const projectRoot = path.resolve(options.projectRoot || process.cwd());
    const env = options.env || process.env;
    const outStream = options.stdout || process.stdout;
    const { positional, flags } = VicemApp.parseCliArgs(argv);

    if (flags.errors?.length) {
      outStream.write(JSON.stringify({ error: flags.errors.join('; '), exitCode: 2 }) + '\n');
      return { exitCode: 2, mode: 'invalid_arguments' };
    }
    if (positional[0] === 'undo') {
      try { const result = HandoffService.undo(projectRoot, positional[1]); outStream.write(JSON.stringify(result) + '\n'); return {exitCode: 0, result}; }
      catch (error) { outStream.write(JSON.stringify({error:error.message}) + '\n'); return {exitCode: 1}; }
    }
    if (['history', 'status'].includes(positional[0])) {
      const records = HandoffService.history(projectRoot);
      const result = positional[0] === 'status' ? (records.at(-1) || { status: 'no_handoffs' }) : records;
      outStream.write(JSON.stringify(result, null, flags.json ? 0 : 2) + '\n');
      return { exitCode: 0, mode: positional[0], result };
    }
    if (flags.preview) {
      const match = SmartInferenceEngine.resolveTarget(positional[0] || 'codex');
      if (!match.matched) { outStream.write('Unknown target\n'); return { exitCode: 2 }; }
      const detected = await SmartInferenceEngine.autoDetectSource(projectRoot, env);
      const session = detected.harvester ? await detected.harvester.harvestSession() : null;
      const git = GitCollector.collect(projectRoot);
      const task = DeterministicTaskExtractor.extract(session?.rawEvents || [], git);
      if (flags.goal) { task.goal = flags.goal; task.immediateNext = [flags.goal]; }
      const baton = HandoffService.prepare({ projectRoot, sourceAgent: detected.agent || 'git', targetAgent: match.matched, taskContext: task, gitContext: git, budgetTokens: flags.budgetTokens, persist: false });
      outStream.write(flags.json ? JSON.stringify({ status: 'preview', receptionConfirmed: false, ...baton.json, markdown: baton.markdown }) + '\n' : baton.markdown + '\n');
      return { exitCode: 0, mode: 'preview', baton };
    }
    if (flags.json) {
      const result = await VicemApp.run(argv.filter(arg => arg !== '--json'), { ...options, stdout: { write() {} } });
      outStream.write(JSON.stringify(result) + '\n');
      return result;
    }
    if (flags.version) {
      outStream.write(`vicem v${VicemApp.VERSION}\n`);
      return { exitCode: 0, mode: 'version', version: VicemApp.VERSION };
    }
    if (flags.help) {
      outStream.write(VicemApp.HELP_TEXT + '\n');
      return { exitCode: 0, mode: 'help' };
    }

    const subcmd = (positional[0] || '').toLowerCase();

    // 1. MCP Server Mode (`vicem mcp` / `vicem mcp-server` / `vicem --mcp`)
    if (subcmd === 'mcp' || subcmd === 'mcp-server') {
      const server = new McpServerAdapter(projectRoot);
      server.startStdio(options.stdin || process.stdin, outStream);
      return { exitCode: 0, mode: 'mcp', server };
    }

    // 2. Safety Guard Check (`vicem guard`)
    if (subcmd === 'guard') {
      const res = SafetyGuardEngine.verifyAndProtect(projectRoot, null, { autoRestore: true });
      if (!res.passed) {
        for (const v of res.violations) {
          outStream.write(UxFormatter.renderGuardRecovery(v, env) + '\n');
        }
        return { exitCode: 1, mode: 'guard', result: res };
      }
      const okBadge = UxFormatter.isNoColor(env) ? '[OK]' : '✓';
      outStream.write(`${okBadge} [Vicem Guard] All 3 safety guards passed (0 violations).\n`);
      return { exitCode: 0, mode: 'guard', result: res };
    }

    // 3. Unmount Rule Files (`vicem unmount`)
    if (subcmd === 'unmount') {
      const res = RuleMountAdapter.unmount(projectRoot, positional[1] || null);
      const okBadge = UxFormatter.isNoColor(env) ? '[OK]' : '✓';
      outStream.write(
        `${okBadge} [Vicem] Unmounted baton from: ${res.unmountedFiles.join(', ') || 'none'}\n`
      );
      return { exitCode: 0, mode: 'unmount', result: res };
    }

    // 4. Mount Rule File (`vicem mount [target]`)
    if (subcmd === 'mount') {
      const target = positional[1] || 'antigravity';
      const batonMdPath = path.join(projectRoot, '.vicem', 'BATON.md');
      const md = fs.existsSync(batonMdPath)
        ? fs.readFileSync(batonMdPath, 'utf8')
        : BatonIaBuilder.build({ projectRoot, targetAgent: target }).markdown;
      const res = RuleMountAdapter.mount(projectRoot, target, md);
      const okBadge = UxFormatter.isNoColor(env) ? '[OK]' : '✓';
      outStream.write(`${okBadge} [Vicem] Mounted baton into ${res.relPath} | Undo: vicem unmount\n`);
      return { exitCode: 0, mode: 'mount', result: res };
    }

    // 5. Return Pass (`vicem back`)
    if (subcmd === 'back') {
      // Auto-unmount any temporary rule mounts first (SRS FR-02-R1)
      RuleMountAdapter.unmount(projectRoot);
      const prev = SmartInferenceEngine.getPreviousSource(projectRoot);
      const detected = await SmartInferenceEngine.autoDetectSource(projectRoot, env);
      const returnTarget = prev?.agent && prev.agent !== 'auto' ? prev.agent : 'claude';
      const sourceAgent = prev?.previousTarget || detected.agent || 'codex';

      const session = detected.harvester ? await detected.harvester.harvestSession() : null;
      const git = GitCollector.collect(projectRoot);
      const task = DeterministicTaskExtractor.extract(session?.rawEvents || [], git);
    if (flags.goal) { task.goal = flags.goal; task.immediateNext = [flags.goal]; }

      const baton = BatonIaBuilder.build({
        projectRoot,
        sourceAgent,
        targetAgent: returnTarget,
        sessionId: session?.sessionId || 'return-pass',
        taskContext: task,
        gitContext: git,
        budgetTokens: flags.budgetTokens,
      });

      const receipt = UxFormatter.renderReceipt(
        {
          sourceAgent,
          targetAgent: returnTarget,
          rawTokens: baton.rawTokens,
          dietTokens: baton.dietTokens,
          redactedCount: baton.redactedCount,
          undoCommand: 'vicem rollback',
          extraNote: 'Unmounted temporary rules',
        },
        env
      );
      outStream.write(receipt + '\n');

      if (!flags.dryRun && !options.skipLaunch) {
        CliLauncherAdapter.deliver(returnTarget, baton, {
          projectRoot,
          headless: flags.headless,
          dryRun: flags.dryRun,
        });
      }
      return { exitCode: 0, mode: 'back', baton, receipt };
    }

    // 6. Rollback (`vicem rollback`) & Resume (`vicem resume`) — BUG-09 Fix
    if (subcmd === 'rollback' || subcmd === 'resume') {
      RuleMountAdapter.unmount(projectRoot);
      const latestSnapId = PreHandoffSnapshotStore.getLatestSnapshotId(projectRoot);
      const snapRes =
        subcmd === 'rollback' && latestSnapId
          ? PreHandoffSnapshotStore.restoreSnapshot(projectRoot, latestSnapId)
          : { restored: false, restoredFiles: [] };
      const poppedSession = SessionHistoryStack.popSession(projectRoot);
      const resumeAgent = positional[1] || poppedSession?.agent || 'claude';
      const resumeSessionId = positional[2] || poppedSession?.sessionId || 'last';

      const okBadge = UxFormatter.isNoColor(env) ? '[OK]' : '✓';
      outStream.write(
        `${okBadge} [Vicem ${subcmd === 'resume' ? 'Resume' : 'Rollback'}] Restored ${snapRes.restoredFiles.length} snapshot file(s)${
          poppedSession ? ` | Resuming ${resumeAgent} session (${resumeSessionId})` : ''
        }\n`
      );

      let launchRes = null;
      if ((poppedSession || subcmd === 'resume') && !flags.dryRun && !options.skipLaunch) {
        launchRes = CliLauncherAdapter.deliver(resumeAgent, null, {
          projectRoot,
          resumeSessionId,
          dryRun: flags.dryRun || options.skipLaunch,
        });
      }
      return { exitCode: 0, mode: subcmd, snapRes, poppedSession, launchRes };
    }

    // 6b. Harvest inspection (`vicem harvest [source]`) — BUG-09 Fix
    if (subcmd === 'harvest') {
      const detected = await SmartInferenceEngine.autoDetectSource(projectRoot, env);
      const session = detected.harvester ? await detected.harvester.harvestSession() : null;
      const git = GitCollector.collect(projectRoot);
      const task = DeterministicTaskExtractor.extract(session?.rawEvents || [], git);
    if (flags.goal) { task.goal = flags.goal; task.immediateNext = [flags.goal]; }
      const okBadge = UxFormatter.isNoColor(env) ? '[OK]' : '✓';
      outStream.write(
        `${okBadge} [Vicem Harvest] Source: ${detected.agent} | Goal: ${task.goal} | Done: ${task.done.length} | Next: ${task.immediateNext.length}\n`
      );
      return { exitCode: 0, mode: 'harvest', sourceAgent: detected.agent, session, git, task };
    }

    // 7. Web Reply Land (`vicem land`)
    if (subcmd === 'land') {
      const answerText = options.clipboardText || ClipboardAdapter.pasteNative();
      const res = WebLandAdapter.land(projectRoot, answerText, { applyFiles: !flags.dryRun });
      if (!res.guardPassed) {
        for (const v of res.violations) {
          outStream.write(UxFormatter.renderGuardRecovery(v, env) + '\n');
        }
        return { exitCode: 1, mode: 'land', result: res };
      }
      const okBadge = UxFormatter.isNoColor(env) ? '[OK]' : '✓';
      outStream.write(
        `${okBadge} [Vicem Land] Verified ${res.blocksCount} code block(s) from Web AI (${res.appliedFiles.length} file(s) applied).\n`
      );
      return { exitCode: 0, mode: 'land', result: res };
    }

    // 8. Clipboard Copy (`vicem clip`)
    if (subcmd === 'clip') {
      const batonMdPath = path.join(projectRoot, '.vicem', 'BATON.md');
      const md = fs.existsSync(batonMdPath)
        ? fs.readFileSync(batonMdPath, 'utf8')
        : BatonIaBuilder.build({ projectRoot }).markdown;
      const nativeRes = ClipboardAdapter.copyNative(md);
      const oscRes = ClipboardAdapter.writeOsc52(md, env, outStream);
      const okBadge = UxFormatter.isNoColor(env) ? '[OK]' : '✓';
      outStream.write(
        `\n${okBadge} [Vicem Clip] Copied baton (${md.length} chars, ${oscRes.chunksCount} OSC 52 chunk(s), native: ${nativeRes.method}).\n`
      );
      return { exitCode: 0, mode: 'clip', nativeRes, oscRes };
    }

    // 9. PTY Wrapper (`vicem wrap <cmd>` — CRIT-03 Fix: uses async stream inspector)
    if (subcmd === 'wrap') {
      const targetCmd = positional[1] || 'claude';
      const targetArgs = positional.slice(2);
      const res = await PtyWrapController.wrapCommandAsync(targetCmd, targetArgs, {
        projectRoot,
        env,
        stdout: outStream,
        dryRun: flags.dryRun || options.skipLaunch,
      });
      return { exitCode: res.intercepted ? 0 : (res.exitCode ?? 0), mode: 'wrap', result: res };
    }

    // 10. Web Studio (`vicem studio` — Fix 11-A & CRIT-04: harvests active session for hydration)
    if (subcmd === 'gui' || subcmd === 'app') {
      const guiScriptPath = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), 'vicem-gui.mjs');
      outStream.write(`${UxFormatter.isNoColor(env) ? '[OK]' : '✓'} [Vicem GUI] http://127.0.0.1:4310\n`);
      if (!flags.dryRun && !options.skipLaunch && fs.existsSync(guiScriptPath)) {
        childProcess.spawnSync(process.execPath, [guiScriptPath], {
          cwd: projectRoot,
          stdio: 'inherit',
          env: { ...env, VICEM_PROJECT_ROOT: projectRoot, VICEM_AUTO_OPEN: '1' },
        });
      }
      return { exitCode: 0, mode: 'gui', guiScriptPath };
    }

    if (subcmd === 'studio') {
      const studioHtmlPath = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), 'index.html');
      let liveHtmlPath = studioHtmlPath;
      let payload = null;
      if (fs.existsSync(studioHtmlPath)) {
        const detected = await SmartInferenceEngine.autoDetectSource(projectRoot, env);
        const session = detected.harvester ? await detected.harvester.harvestSession() : null;
        const git = GitCollector.collect(projectRoot);
        const task = DeterministicTaskExtractor.extract(session?.rawEvents || [], git);
    if (flags.goal) { task.goal = flags.goal; task.immediateNext = [flags.goal]; }
        const hydrated = StudioHydrationAdapter.generateLiveStudioHtml(projectRoot, studioHtmlPath, {
          targetAgent: positional[1] || 'codex',
          gitContext: git,
          taskContext: task,
        });
        liveHtmlPath = hydrated.liveHtmlPath;
        payload = hydrated.payload;
      }
      if (!flags.dryRun && !options.skipLaunch && fs.existsSync(liveHtmlPath)) {
        UrlPrefillAdapter.openExternal(liveHtmlPath);
      }
      const okBadge = UxFormatter.isNoColor(env) ? '[OK]' : '✓';
      outStream.write(`${okBadge} [Vicem Studio] Opened hydrated studio at ${liveHtmlPath}\n`);
      return { exitCode: 0, mode: 'studio', studioHtmlPath, liveHtmlPath, payload };
    }

    // 10b. Git Pre-Commit Hook, Agent Lifecycle Hooks & 1-Click Installer (`vicem init` / `vicem setup`)
    if (subcmd === 'init' || subcmd === 'setup') {
      const okBadge = UxFormatter.isNoColor(env) ? '[OK]' : '✓';
      if (flags.uninstall || positional[1] === '--uninstall' || positional[1] === 'uninstall') {
        const agentRes = flags.agentHooks ? AgentHookInstaller.uninstall(projectRoot) : null;
        const res = GitHookInstaller.uninstall(projectRoot);
        outStream.write(
          `${okBadge} [Vicem Init] Uninstalled hooks (git: ${res.hookPath || 'none'}${
            agentRes ? `, claude: ${agentRes.uninstalled ? 'removed' : 'none'}` : ''
          }).\n`
        );
        return { exitCode: 0, mode: 'init-uninstall', result: res, agentRes };
      }
      if (subcmd === 'setup') {
        const bundle = GitHookInstaller.installOneClickBundle(projectRoot, env);
        const agentRes = AgentHookInstaller.install(projectRoot);
        const diag = DoctorDiagnostics.runDiagnostics(projectRoot, env);
        outStream.write(DoctorDiagnostics.formatReport(diag, env) + '\n');
        outStream.write(
          `${okBadge} [Vicem 1-Click Setup] CLI wrapper: ${bundle.binWrapperPath || 'ready'} | MCP configs updated: ${bundle.registeredMcp.length} | Git Hook: ${bundle.hookRes.installed ? 'active' : 'skipped'} | Claude Hooks: active\n`
        );
        return { exitCode: 0, mode: 'setup', bundle, agentRes, diagnostics: diag };
      }
      const agentRes = flags.agentHooks ? AgentHookInstaller.install(projectRoot) : null;
      const res = GitHookInstaller.install(projectRoot);
      if (!res.installed && !agentRes) {
        outStream.write(`[ERR] [Vicem Init] Could not install git hook (${res.reason}).\n`);
        return { exitCode: 1, mode: 'init', result: res };
      }
      outStream.write(
        `${okBadge} [Vicem Init] Installed${res.installed ? ` pre-commit guard hook at ${res.hookPath}` : ''}${
          agentRes ? ` Claude PreCompact/Stop/PostToolUse hooks at ${agentRes.settingsPath}` : ''
        }\n`
      );
      return { exitCode: 0, mode: 'init', result: res, agentRes };
    }

    // 10b2. Reversible Whole-Repo Structural Map (`vicem map`) & Decision Pinning (`vicem decide`)
    if (subcmd === 'map') {
      const mapRes = RepoMapCompressor.buildMap(projectRoot);
      const okBadge = UxFormatter.isNoColor(env) ? '[OK]' : UxFormatter.color('✓', '32;1', env);
      const rawStr = TokenEstimator.formatCount(mapRes.rawTokens);
      const mapStr = TokenEstimator.formatCount(mapRes.mapTokens);
      const line = `${okBadge} [Vicem Map] ${mapRes.filesCount} files | ${rawStr} → ${mapStr} tok (-${mapRes.compressionRatio}%) | ${mapRes.symbolsCount} symbols indexed in .vicem/ledger.json (${mapRes.buildDurationMs}ms)`;
      outStream.write(line + '\n');
      return { exitCode: 0, mode: 'map', mapRes, receipt: line };
    }

    if (subcmd === 'xray') {
      const xrayRes = RepoXrayAnalyzer.scan(projectRoot);
      if (flags.json) {
        outStream.write(JSON.stringify(xrayRes, null, 2) + '\n');
      } else {
        outStream.write(RepoXrayAnalyzer.formatReport(xrayRes, env) + '\n');
      }
      return { exitCode: 0, mode: 'xray', ...xrayRes };
    }

    if (subcmd === 'decide' || subcmd === 'pin') {
      const okBadge = UxFormatter.isNoColor(env) ? '[OK]' : '✓';
      if (flags.clear) {
        DecisionPinStore.clear(projectRoot);
        outStream.write(`${okBadge} [Vicem Decide] Cleared pinned decisions.\n`);
        return { exitCode: 0, mode: 'decide-clear', decisions: [] };
      }
      const note = positional.slice(1).join(' ').trim();
      if (!note || flags.list) {
        const list = DecisionPinStore.load(projectRoot);
        outStream.write(
          list.length > 0
            ? list.map((d, idx) => `${idx + 1}. [100%] ${d.text}`).join('\n') + '\n'
            : `${okBadge} [Vicem Decide] 0 pinned decisions.\n`
        );
        return { exitCode: 0, mode: 'decide-list', decisions: list };
      }
      const updated = DecisionPinStore.pin(projectRoot, note);
      outStream.write(`${okBadge} [Vicem Decide] Pinned decision #${updated.length} at 100% salience.\n`);
      return { exitCode: 0, mode: 'decide', decisions: updated };
    }

    // 10c. Zero-Spawn Environment Diagnostics (`vicem doctor` — Fix 12-B)
    if (subcmd === 'doctor') {
      const diag = DoctorDiagnostics.runDiagnostics(projectRoot, env);
      const report = DoctorDiagnostics.formatReport(diag, env);
      outStream.write(report + '\n');
      return { exitCode: 0, mode: 'doctor', diagnostics: diag, report };
    }

    // 10d. Skeleton Cache Hit Rate & Net Token Savings Telemetry (`vicem stats` — v1.3.0)
    if (subcmd === 'stats') {
      let metrics = CacheTelemetryLedger.load(projectRoot);
      if (!metrics) {
        const batonJsonPath = path.join(projectRoot, '.vicem', 'baton.json');
        if (fs.existsSync(batonJsonPath)) {
          try {
            const b = JSON.parse(fs.readFileSync(batonJsonPath, 'utf8'));
            const ledger = DietLedger.load(projectRoot);
            metrics = CacheTelemetryLedger.initBatonSession(projectRoot, {
              batonId: b.id || ledger.batonId || 'active',
              rawTokens: b.diet?.rawTokens || 0,
              batonTokens: b.diet?.dietTokens || 0,
              ledgerEntries: ledger.entries || [],
              buildDurationMs: b.diet?.buildDurationMs || 0,
            });
          } catch {}
        }
      }
      const stats = CacheTelemetryLedger.computeStats(metrics);
      const okBadge = UxFormatter.isNoColor(env) ? '[OK]' : UxFormatter.color('✓', '32;1', env);
      const obs = stats.observationMasking || {};
      if (!metrics && (obs.maskedCalls || 0) === 0) {
        const emptyLine = `${okBadge} [Vicem Stats] No active baton or masked observations yet. Run 'vicem xray' to scan this repo or 'vicem init --agent-hooks' to enable automatic token masking.`;
        outStream.write(emptyLine + '\n');
        return { exitCode: 0, mode: 'stats', metrics: null, stats, receipt: emptyLine };
      }
      const rawStr = TokenEstimator.formatCount(stats.rawTokens || 0);
      const consumedStr = TokenEstimator.formatCount(stats.totalConsumedTokens || 0);
      const obsSuffix =
        obs.maskedCalls > 0
          ? ` | Masked Obs: ${obs.maskedCalls} calls (-${TokenEstimator.formatCount(obs.savedTokens)} tok, -${obs.savingsPct}%)`
          : '';
      const line = `${okBadge} [Vicem Stats] Baton: ${rawStr} → ${consumedStr} tok | Rehydrated: ${stats.rehydratedCount}/${stats.skeletonizedCount} syms (Cache Hit: ${stats.symbolCacheHitRatePct}%) | Net Savings: -${stats.netEffectiveSavingsPct}% | Avg RPC: ${stats.avgLatencyMs}ms${obsSuffix}`;
      outStream.write(line + '\n');
      return { exitCode: 0, mode: 'stats', metrics, stats, receipt: line };
    }

    // 10e. Real-Time Observation Masking Hook (`vicem hook observe` / `vicem mask`)
    if (subcmd === 'hook' || subcmd === 'mask') {
      const hookAction = subcmd === 'hook' ? (positional[1] || 'observe') : 'mask';
      if (hookAction !== 'observe' && hookAction !== 'mask') {
        outStream.write(`[ERR] [Vicem Hook] Unknown hook action: ${hookAction}. Use 'vicem hook observe'.\n`);
        return { exitCode: 1, mode: 'hook', error: 'unknown_hook_action' };
      }
      let rawInput = typeof options.stdinText === 'string' ? options.stdinText : '';
      const targetArg = subcmd === 'mask' ? positional[1] : positional[2];
      if (!rawInput && targetArg) {
        const absFile = path.resolve(projectRoot, targetArg);
        if (fs.existsSync(absFile) && fs.statSync(absFile).isFile()) {
          rawInput = fs.readFileSync(absFile, 'utf8');
        }
      } else if (!rawInput && !process.stdin.isTTY) {
        try {
          rawInput = fs.readFileSync(0, 'utf8');
        } catch {
          rawInput = '';
        }
      }
      if (!rawInput) {
        return { exitCode: 0, mode: 'hook-observe', masked: false, stdoutPayload: '' };
      }
      if (subcmd === 'mask') {
        const res = ObservationMasker.compressObservation(rawInput, {
          filePath: targetArg || '',
          projectRoot,
        });
        const outText = res.masked ? res.output : rawInput;
        outStream.write(outText + (outText.endsWith('\n') ? '' : '\n'));
        return { exitCode: 0, mode: 'mask', ...res };
      }
      const handled = ObservationMasker.handleClaudePostToolUse(rawInput, { projectRoot });
      if (handled.stdoutPayload) {
        outStream.write(handled.stdoutPayload + '\n');
      }
      return {
        exitCode: 0,
        mode: 'hook-observe',
        isClaudeJson: handled.isClaudeJson,
        ...handled.result,
        stdoutPayload: handled.stdoutPayload,
      };
    }

    // 11. Team Baton Export (`vicem export-team` — UC-11)
    if (subcmd === 'export-team') {
      const detected = await SmartInferenceEngine.autoDetectSource(projectRoot, env);
      const session = detected.harvester ? await detected.harvester.harvestSession() : null;
      const git = GitCollector.collect(projectRoot);
      const task = DeterministicTaskExtractor.extract(session?.rawEvents || [], git);
    if (flags.goal) { task.goal = flags.goal; task.immediateNext = [flags.goal]; }
      const baton = BatonIaBuilder.build({
        projectRoot,
        sourceAgent: detected.agent,
        targetAgent: 'team',
        taskContext: task,
        gitContext: git,
        budgetTokens: flags.budgetTokens,
      });
      const teamPath = path.join(projectRoot, '.vicem', 'TEAM_BATON.md');
      AtomicFs.writeFileAtomic(teamPath, baton.markdown + '\n');
      const okBadge = UxFormatter.isNoColor(env) ? '[OK]' : '✓';
      outStream.write(`${okBadge} [Vicem Team] Exported sanitized team baton to .vicem/TEAM_BATON.md\n`);
      return { exitCode: 0, mode: 'export-team', teamPath, baton };
    }

    // 12. Parallel Fan-Out (`vicem fan-out <t1,t2>` — UC-10) & Fan-In (`vicem fan-in`)
    if (subcmd === 'fan-out') {
      const targets = (positional[1] || 'codex,claude')
        .split(',')
        .map((s) => s.trim().replace(/[^a-zA-Z0-9_-]/g, ''))
        .filter(Boolean);
      const detected = await SmartInferenceEngine.autoDetectSource(projectRoot, env);
      const git = GitCollector.collect(projectRoot);
      const task = DeterministicTaskExtractor.extract([], git);
      const results = [];
      for (const t of targets) {
        const b = BatonIaBuilder.build({
          projectRoot,
          sourceAgent: detected.agent,
          targetAgent: t,
          taskContext: task,
          gitContext: git,
          budgetTokens: flags.budgetTokens,
        });
        const outFile = path.join(projectRoot, '.vicem', `BATON.${t}.md`);
        AtomicFs.writeFileAtomic(outFile, b.markdown + '\n');
        results.push({ target: t, file: outFile });
      }
      const okBadge = UxFormatter.isNoColor(env) ? '[OK]' : '✓';
      outStream.write(
        `${okBadge} [Vicem Fan-Out] Generated ${results.length} parallel batons (${targets.join(', ')}).\n`
      );
      return { exitCode: 0, mode: 'fan-out', results };
    }

    if (subcmd === 'fan-in') {
      const vicemDir = AtomicFs.ensureVicemDir(projectRoot);
      const files = fs
        .readdirSync(vicemDir)
        .filter((f) => f !== 'BATON.md' && f.startsWith('BATON.') && f.endsWith('.md'));
      const combined = files
        .map((f) => `<!-- SOURCE: ${f} -->\n` + fs.readFileSync(path.join(vicemDir, f), 'utf8'))
        .join('\n\n---\n\n');
      const mergedPath = path.join(vicemDir, 'BATON.md');
      if (combined) {
        AtomicFs.writeFileAtomic(mergedPath, combined);
      }
      const okBadge = UxFormatter.isNoColor(env) ? '[OK]' : '✓';
      outStream.write(`${okBadge} [Vicem Fan-In] Merged ${files.length} fan-out batons into .vicem/BATON.md.\n`);
      return { exitCode: 0, mode: 'fan-in', mergedCount: files.length };
    }

    // 13. Diet inspection (`vicem diet`)
    if (subcmd === 'diet') {
      const detected = await SmartInferenceEngine.autoDetectSource(projectRoot, env);
      const session = detected.harvester ? await detected.harvester.harvestSession() : null;
      const git = GitCollector.collect(projectRoot);
      const task = DeterministicTaskExtractor.extract(session?.rawEvents || [], git);
    if (flags.goal) { task.goal = flags.goal; task.immediateNext = [flags.goal]; }
      const baton = BatonIaBuilder.build({
        projectRoot,
        sourceAgent: detected.agent,
        targetAgent: 'self',
        taskContext: task,
        gitContext: git,
        budgetTokens: flags.compactAll && !argv.some((a) => a === '--budget' || a.startsWith('--budget=')) ? 64000 : flags.budgetTokens,
        compactAll: Boolean(flags.compactAll),
      });
      const receipt = UxFormatter.renderReceipt(
        {
          sourceAgent: detected.agent,
          targetAgent: 'self',
          rawTokens: baton.rawTokens,
          dietTokens: baton.dietTokens,
          redactedCount: baton.redactedCount,
          undoCommand: 'vicem rollback',
        },
        env
      );
      outStream.write(receipt + '\n');
      return { exitCode: 0, mode: 'diet', baton, receipt };
    }

    // 14. Role Shortcuts (`vicem build <target>`, `vicem review <target>`) or Direct Target (`vicem [target]`)
    let role = flags.role;
    let rawTarget = positional[0] || null;
    if (subcmd === 'build' || subcmd === 'review') {
      role = subcmd === 'build' ? 'builder' : 'reviewer';
      rawTarget = positional[1] || null;
    }

    const detected = await SmartInferenceEngine.autoDetectSource(projectRoot, env);
    const sourceAgent = detected.agent || 'git';
    let targetAgent = null;
    let fuzzyCorrectedFrom = null;

    if (!rawTarget) {
      const recommended = SmartInferenceEngine.recommendNextTarget(sourceAgent);
      targetAgent = await MicroTuiSelector.selectTarget({
        sourceAgent,
        recommended,
        isTTY: Boolean(options.isTTY ?? false),
      });
      if (!targetAgent) {
        outStream.write('Canceled.\n');
        return { exitCode: 0, mode: 'canceled' };
      }
    } else {
      const matchRes = SmartInferenceEngine.resolveTarget(rawTarget);
      if (!matchRes.matched) {
        const errPrefix = UxFormatter.isNoColor(env) ? '[ERR]' : '✗';
        outStream.write(
          `${errPrefix} [Vicem] Unknown target '${rawTarget}'. Supported targets: codex, claude, ide, cursor, windsurf, vscode, gemini, aider, web, self.\n`
        );
        return { exitCode: 1, mode: 'unknown_target', rawTarget };
      }
      targetAgent = matchRes.matched;
      if (matchRes.via === 'fuzzy') {
        fuzzyCorrectedFrom = rawTarget;
      }
    }

    // Harvest source session & build U-Shaped Baton
    const session = detected.harvester ? await detected.harvester.harvestSession() : null;
    const git = GitCollector.collect(projectRoot);
    const task = DeterministicTaskExtractor.extract(session?.rawEvents || [], git);
    if (flags.goal) { task.goal = flags.goal; task.immediateNext = [flags.goal]; }

    if (session?.sessionId) {
      SessionHistoryStack.pushSession(projectRoot, {
        agent: sourceAgent,
        sessionId: session.sessionId,
      });
    }

    const baton = HandoffService.prepare({
      projectRoot,
      sourceAgent,
      targetAgent,
      sessionId: session?.sessionId || 'auto',
      taskContext: task,
      gitContext: git,
      budgetTokens: flags.compactAll && !flags.budgetExplicit ? 64000 : flags.budgetTokens,
      compactAll: flags.compactAll,
      role,
      fuzzyMatchedFrom: rawTarget || targetAgent,
    });

    // Deliver according to target category:
    // - IDE targets (antigravity, cursor, windsurf, vscode, cline): Mount rule file + Copy clipboard + Open deep link
    // - Web target (web): URL prefill (<=2000 chars) or Clipboard fallback (>2000 chars)
    // - Self target (self): Fresh compact session
    // - CLI target (codex, claude, gemini, aider, opencode, goose): Interactive spawn (or headless pipe)
    const ideTargets = new Set(['antigravity', 'cursor', 'windsurf', 'vscode', 'cline']);
    let deliveryInfo = {};

    if (ideTargets.has(targetAgent)) {
      const mountRes = HandoffService.mount(projectRoot, targetAgent, baton);
      baton.json.target.mountedRuleFile = mountRes.relPath;
      AtomicFs.writeFileAtomic(baton.batonJsonPath, JSON.stringify(baton.json, null, 2) + '\n');
      if (!flags.dryRun && !options.skipLaunch) {
        ClipboardAdapter.copyNative(baton.markdown);
        UrlPrefillAdapter.openExternal(UrlPrefillAdapter.buildIdeDeepLink(targetAgent, projectRoot));
      }
      deliveryInfo = { channel: 'ide_mount', mountedFile: mountRes.relPath };
    } else if (targetAgent === 'web') {
      deliveryInfo = UrlPrefillAdapter.deliverWeb(baton.markdown, 'chatgpt', {
        dryRun: flags.dryRun || options.skipLaunch,
      });
    }

    const receipt = UxFormatter.renderReceipt(
      {
        sourceAgent,
        targetAgent,
        rawTokens: baton.rawTokens,
        dietTokens: baton.dietTokens,
        redactedCount: baton.redactedCount,
        undoCommand: targetAgent === 'self' ? 'vicem rollback' : 'vicem back',
        fuzzyCorrectedFrom,
      },
      env
    );
    outStream.write(receipt + '\n');

    // CLI targets block until the agent exits, so the receipt must be printed before launching.
    if (!ideTargets.has(targetAgent) && targetAgent !== 'web') {
      const effectiveCli = targetAgent === 'self' ? (sourceAgent === 'git' ? 'claude' : sourceAgent) : targetAgent;
      const envVars = {};
      if (flags.profile) {
        if (effectiveCli === 'claude') envVars.CLAUDE_CONFIG_DIR = flags.profile;
        if (effectiveCli === 'codex') envVars.CODEX_HOME = flags.profile;
      }
      deliveryInfo = CliLauncherAdapter.deliver(effectiveCli, baton, {
        projectRoot,
        headless: flags.headless,
        dryRun: flags.dryRun || options.skipLaunch,
        envVars,
      });
      if (deliveryInfo.error) {
        outStream.write(`[ERR] [Vicem] Failed to launch '${effectiveCli}': ${deliveryInfo.error}.\n`);
        const manualContinuation = HandoffService.manualGuide(projectRoot, effectiveCli);
        outStream.write(`Handoff saved: ${manualContinuation.batonPath}\nContinue manually (${manualContinuation.shell}):\n${manualContinuation.command}\nStart prompt: ${manualContinuation.prompt}\n`);
        HandoffService.record(projectRoot, baton, 'partial', deliveryInfo.error);
        return { exitCode: 1, mode: 'launch_failed', sourceAgent, targetAgent, baton, deliveryInfo, receipt, manualContinuation };
      }
    }

    HandoffService.record(projectRoot, baton, flags.dryRun || options.skipLaunch ? 'prepared' : 'delivered', 'Reception unconfirmed');
    return {
      exitCode: 0,
      mode: 'handoff',
      sourceAgent,
      targetAgent,
      baton,
      deliveryInfo,
      receipt,
    };
  }
}
