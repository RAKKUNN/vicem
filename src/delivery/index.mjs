import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import childProcess from 'node:child_process';
import readline from 'node:readline';
import {
  isCredentialFile,
  AtomicFs,
  TokenEstimator,
  SecretRedactor,
} from '../core/index.mjs';
import {
  CodeSkeletonizer,
} from '../ast/index.mjs';
import {
  FuzzyTargetMatcher,
  SmartInferenceEngine,
} from '../harvesters/index.mjs';
import {
  BatonInjectionGuard,
  SkeletonWriteGuard,
  SecretCommitGuard,
  PreHandoffSnapshotStore,
} from '../security/index.mjs';
import {
  BatonIaBuilder,
} from '../baton/index.mjs';

// ============================================================================
// PHASE 5: MULTI-CHANNEL DELIVERY ADAPTERS & ZERO-TOUCH CLI UX LAYER
// ============================================================================

/**
 * Task 5.4: UxFormatter — 1-Line Terminal Receipt, Guard Recovery, Self-Heal Prompt & NO_COLOR Accessibility
 * (SRS C-15, UX-01, UX-04, UX-06 / TC-UX-02, TC-UX-03, TC-UX-05)
 */
export class UxFormatter {
  static isNoColor(env = process.env) {
    return Boolean(env.NO_COLOR || env.TERM === 'dumb');
  }

  static color(text, ansiCode, env = process.env) {
    if (UxFormatter.isNoColor(env)) return String(text);
    return `\x1b[${ansiCode}m${text}\x1b[0m`;
  }

  static capitalizeAgent(name) {
    const map = {
      claude: 'Claude',
      codex: 'Codex',
      gemini: 'Gemini',
      antigravity: 'Antigravity IDE',
      vscode: 'VS Code',
      cursor: 'Cursor',
      windsurf: 'Windsurf',
      cline: 'Cline',
      aider: 'Aider',
      opencode: 'OpenCode',
      goose: 'Goose',
      web: 'Web AI',
      self: 'Self-Pass',
      git: 'Git',
    };
    return map[String(name).toLowerCase()] || String(name);
  }

  /**
   * Renders a strictly single-line glanceable terminal receipt (UX-01 / TC-UX-02).
   */
  static renderReceipt(
    {
      sourceAgent = 'claude',
      targetAgent = 'codex',
      rawTokens = 0,
      dietTokens = 0,
      redactedCount = 0,
      undoCommand = 'vicem back',
      extraNote = '',
      fuzzyCorrectedFrom = null,
    },
    env = process.env
  ) {
    const noColor = UxFormatter.isNoColor(env);
    const badge = noColor ? '[OK]' : UxFormatter.color('✓', '32;1', env);
    const lockIcon = noColor ? 'Redacted:' : '🔒';
    const undoIcon = noColor ? 'Undo:' : '↩ Undo:';

    const srcLabel = UxFormatter.capitalizeAgent(sourceAgent);
    const tgtLabel = UxFormatter.capitalizeAgent(targetAgent);
    const rawStr = TokenEstimator.formatCount(rawTokens);
    const dietStr = TokenEstimator.formatCount(dietTokens);
    const ratio =
      rawTokens > dietTokens ? Math.round(((rawTokens - dietTokens) / rawTokens) * 100) : 0;

    const parts = [
      `${badge} [Vicem] ${srcLabel} → ${tgtLabel}`,
      `Diet: ${rawStr} → ${dietStr} (-${ratio}%)`,
      `${lockIcon} ${redactedCount} secrets`,
    ];
    if (fuzzyCorrectedFrom && fuzzyCorrectedFrom !== targetAgent) {
      parts.push(`Auto-corrected '${fuzzyCorrectedFrom}' → '${targetAgent}'`);
    }
    if (extraNote) {
      parts.push(extraNote);
    }
    parts.push(`${undoIcon} ${undoCommand}`);

    return parts.join(' | ').replace(/\r?\n/g, ' ');
  }

  /**
   * Renders actionable recovery instructions for human developers when a guard blocks an operation (UX-04 / TC-UX-05).
   */
  static renderGuardRecovery(violation, env = process.env) {
    const noColor = UxFormatter.isNoColor(env);
    const prefix = noColor ? '[ERR] [Vicem Guard]' : '🚨 \x1b[31;1m[Vicem Guard]\x1b[0m';
    const fileLoc = `${violation.filePath || 'unknown'}:${violation.line || 1}`;
    if (violation.type === 'SKELETON_PLACEHOLDER') {
      return `${prefix} Blocked skeleton placeholder '${violation.snippet}' in ${fileLoc} | Fix: Run 'vicem rollback' or restore from .vicem/snapshots/`;
    }
    if (violation.type === 'REDACTED_TOKEN_LEAK') {
      return `${prefix} Blocked leaked redaction token '${violation.snippet}' in ${fileLoc} | Fix: Replace placeholder with environment variable reference`;
    }
    if (violation.type === 'MOUNT_MARKER_LEAK') {
      return `${prefix} Blocked temporary mount marker in ${fileLoc} | Fix: Run 'vicem unmount' before committing`;
    }
    if (violation.type === 'PROMPT_INJECTION_ARTIFACT') {
      return `${prefix} Blocked defanged prompt-injection artifact '${violation.snippet}' in ${fileLoc} | Fix: Remove untrusted injection text before committing`;
    }
    if (violation.type === 'UNICODE_TROJAN_SOURCE') {
      return `${prefix} Blocked invisible Unicode BiDi/Tag Trojan character in ${fileLoc} | Fix: Strip hidden control characters from source file`;
    }
    return `${prefix} Guard violation in ${fileLoc} | Fix: Run 'vicem rollback'`;
  }

  /**
   * Renders a self-healing system prompt for an AI agent that attempted to write a skeleton placeholder or unsafe token (UX-04 / TC-UX-05).
   */
  static renderAgentSelfHealPrompt(violation, symbolHint = 'targetSymbol') {
    const filePath = violation.filePath || 'unknown';
    const line = violation.line || 1;
    if (violation.type === 'PROMPT_INJECTION_ARTIFACT' || violation.type === 'UNICODE_TROJAN_SOURCE') {
      return `[VICEM SELF-HEAL]: Security violation (${violation.type}: '${violation.snippet}') detected in ${filePath}:${line}. Strip all defanged prompt-injection markers and hidden Unicode BiDi/Tag control characters before writing.`;
    }
    return `[VICEM SELF-HEAL]: Writing skeleton placeholder '${violation.snippet}' in ${filePath}:${line} is strictly forbidden. Call MCP tool vicem_rehydrate("${filePath}", "${symbolHint}") first to retrieve the omitted raw implementation, then write the complete code without placeholders.`;
  }
}

/**
 * Task 5.1: Session History Stack & CLI Launcher Adapter (SRS C-07 / UC-01, UC-07, UC-08)
 */
export class SessionHistoryStack {
  static getHistoryPath(projectRoot) {
    const vicemDir = AtomicFs.ensureVicemDir(projectRoot);
    return path.join(vicemDir, 'session_history.json');
  }

  static pushSession(projectRoot, entry) {
    const histPath = SessionHistoryStack.getHistoryPath(projectRoot);
    const stack = SessionHistoryStack.loadStack(projectRoot);
    stack.push({
      ...entry,
      pushedAt: new Date().toISOString(),
    });
    AtomicFs.writeFileAtomic(histPath, JSON.stringify(stack.slice(-20), null, 2));
    return stack;
  }

  static popSession(projectRoot) {
    const histPath = SessionHistoryStack.getHistoryPath(projectRoot);
    const stack = SessionHistoryStack.loadStack(projectRoot);
    if (stack.length === 0) return null;
    const popped = stack.pop();
    AtomicFs.writeFileAtomic(histPath, JSON.stringify(stack, null, 2));
    return popped;
  }

  static loadStack(projectRoot) {
    const histPath = path.join(projectRoot, '.vicem', 'session_history.json');
    if (!fs.existsSync(histPath)) return [];
    try {
      const data = JSON.parse(fs.readFileSync(histPath, 'utf8'));
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }
}

export class CliLauncherAdapter {
  /**
   * Builds the launch specification for a CLI agent.
   * - Interactive Mode (default): Preserves TTY keyboard control (`stdio: 'inherit'`) and passes short Boot Prompt as positional arg.
   * - Headless Mode (`options.headless === true`): Uses `codex exec -` or `claude -p` with stdin pipe.
   * - Resume Mode (`options.resumeSessionId`): Resumes exact session ID (`claude --resume <id>`).
   */
  static buildLaunchSpec(targetAgent, baton, options = {}) {
    const agent = String(targetAgent).toLowerCase();
    const bootPrompt = options.bootPrompt || BatonIaBuilder.BOOT_PROMPT;
    const headless = Boolean(options.headless);
    const resumeId = options.resumeSessionId || null;
    const env = { ...process.env, ...(options.envVars || {}) };

    if (agent === 'claude') {
      if (resumeId) {
        return {
          command: 'claude',
          args: resumeId === 'last' ? ['-c'] : ['--resume', resumeId],
          stdio: 'inherit',
          input: undefined,
          env,
          mode: 'resume',
        };
      }
      if (headless) {
        return {
          command: 'claude',
          args: ['-p', bootPrompt],
          stdio: ['pipe', 'inherit', 'inherit'],
          input: baton?.markdown || bootPrompt,
          env,
          mode: 'headless',
        };
      }
      return {
        command: 'claude',
        args: [bootPrompt],
        stdio: 'inherit',
        input: undefined,
        env,
        mode: 'interactive',
      };
    }

    if (agent === 'codex') {
      if (resumeId) {
        return {
          command: 'codex',
          args: ['resume', '--last'],
          stdio: 'inherit',
          input: undefined,
          env,
          mode: 'resume',
        };
      }
      if (headless) {
        return {
          command: 'codex',
          args: ['exec', '-'],
          stdio: ['pipe', 'inherit', 'inherit'],
          input: baton?.markdown || bootPrompt,
          env,
          mode: 'headless',
        };
      }
      return {
        command: 'codex',
        args: [bootPrompt],
        stdio: 'inherit',
        input: undefined,
        env,
        mode: 'interactive',
      };
    }

    if (agent === 'gemini') {
      if (resumeId) {
        return {
          command: 'gemini',
          args: ['--resume', resumeId],
          stdio: 'inherit',
          input: undefined,
          env,
          mode: 'resume',
        };
      }
      return {
        command: 'gemini',
        args: [bootPrompt],
        stdio: 'inherit',
        input: undefined,
        env,
        mode: 'interactive',
      };
    }

    if (agent === 'aider') {
      return {
        command: 'aider',
        args: ['--message', bootPrompt],
        stdio: 'inherit',
        input: undefined,
        env,
        mode: 'interactive',
      };
    }

    if (agent === 'opencode') {
      return {
        command: 'opencode',
        args: [bootPrompt],
        stdio: 'inherit',
        input: undefined,
        env,
        mode: 'interactive',
      };
    }

    if (agent === 'goose') {
      return {
        command: 'goose',
        args: ['run', '--text', bootPrompt],
        stdio: 'inherit',
        input: undefined,
        env,
        mode: 'interactive',
      };
    }

    return {
      command: agent,
      args: [bootPrompt],
      stdio: 'inherit',
      input: undefined,
      env,
      mode: 'interactive',
    };
  }

  static deliver(targetAgent, baton, options = {}) {
    const spec = CliLauncherAdapter.buildLaunchSpec(targetAgent, baton, options);
    if (options.dryRun) {
      return { launched: false, dryRun: true, spec };
    }
    const res = childProcess.spawnSync(spec.command, spec.args, {
      cwd: options.projectRoot || process.cwd(),
      stdio: spec.stdio,
      input: spec.input,
      env: spec.env,
      encoding: 'utf8',
      timeout: options.timeoutMs ?? (options.headless ? 120000 : undefined),
    });
    return {
      launched: res.error == null && res.status === 0,
      status: res.status ?? 1,
      error: res.error
        ? res.error.code === 'ENOENT'
          ? `'${spec.command}' not found on PATH`
          : res.error.message
        : res.status !== 0 ? `Process exited ${res.status === null ? "with signal " + res.signal : "with code " + res.status}` : null,
      spec,
    };
  }
}

/**
 * Task 5.2: Atomic Rule-File Mount & Byte-Exact Unmount Adapter (SRS C-07 / TC-DELIV-01)
 */
export class HandoffService {
  static supportInfo(platform = process.platform) {
    const windows = platform === 'win32';
    return {
      platform,
      label: windows ? 'Windows Preview' : platform === 'darwin' ? 'macOS' : platform === 'linux' ? 'Linux' : platform,
      cli: ['win32', 'darwin', 'linux'].includes(platform) ? 'CLI and package checks passed in native CI on Node 22 and 24.' : 'This operating system has not been verified.',
      ciEvidence: 'https://github.com/RAKKUNN/vicem/actions/runs/41040234570',
      desktop: 'Desktop auto-launch is best effort; manual continuation is available.',
      reception: 'Delivery does not confirm that the destination has read the handoff.',
    };
  }
  static manualGuide(projectRoot, targetAgent, platform = process.platform) {
    const windows = platform === 'win32';
    const quote = value => windows ? "'" + String(value).replaceAll("'", "''") + "'" : "'" + String(value).replaceAll("'", "'\"'\"'") + "'";
    const prompt = targetAgent === 'web' ? 'Use the BATON.md I attach or paste in this conversation. Continue from Section 2 (Immediate NEXT), and report any missing context before making changes.' : `Read .vicem/BATON.md in ${projectRoot}. Continue from Section 2 (Immediate NEXT), and report any missing context before making changes.`;
    const commands = {codex:'codex', claude:'claude', gemini:'gemini', aider:'aider', cursor:'cursor', vscode:'code', windsurf:'windsurf', antigravity:'agy'};
    const executable = commands[targetAgent];
    const folderCommand = windows ? `Set-Location -LiteralPath ${quote(projectRoot)} -ErrorAction Stop` : `cd ${quote(projectRoot)}`;
    const ide = ['cursor','vscode','windsurf','antigravity'].includes(targetAgent);
    const args = targetAgent === 'aider' ? '--read .vicem/BATON.md' : ide ? '.' : quote(prompt);
    return {
      targetAgent, shell: windows ? 'PowerShell' : 'Terminal', projectRoot,
      batonPath: (windows ? path.win32 : path).join(projectRoot, '.vicem', 'BATON.md'),
      prompt, command: executable ? (windows ? `& { ${folderCommand}\n${executable} ${args}\n}` : `${folderCommand} && ${executable} ${args}`) : folderCommand,
      instructions: targetAgent === 'web' ? 'Open your web chat manually and attach or paste the saved BATON.md, then paste the start prompt. Web chats cannot read local files directly.' : executable ? 'Run the command if the destination is installed, or open it manually and paste the start prompt.' : 'Open your destination manually, select this project, and paste the start prompt.',
      receptionConfirmed: false,
    };
  }

  static mount(root, target, baton) {
    if (!/^baton-[a-zA-Z0-9-]+$/.test(baton.id)) throw new Error('Invalid handoff ID');
    const { relPath, absPath } = RuleMountAdapter.getRuleFilePath(root, target);
    if (!AtomicFs.isSafeRepoFilePath(root, relPath)) throw new Error('Unsafe rule path');
    AtomicFs.ensureVicemDir(root);
    AtomicFs.acquireLock(root);
    try {
      const before = fs.existsSync(absPath) ? fs.readFileSync(absPath, 'utf8') : null;
      const priorBackup = RuleMountAdapter.loadBackups(root)[relPath] || null;
      const mounted = RuleMountAdapter.mount(root, target, baton.markdown);
      const after = fs.readFileSync(absPath, 'utf8');
      AtomicFs.writeFileAtomic(path.join(root, '.vicem', 'undo-' + baton.id + '.json'), JSON.stringify({
        id: baton.id, relPath, before, priorBackup, afterHash: crypto.createHash('sha256').update(after).digest('hex'), undone: false
      }));
      return mounted;
    } finally { AtomicFs.releaseLock(root); }
  }
  static undo(root, id) {
    if (!/^baton-[a-zA-Z0-9-]+$/.test(id || '')) throw new Error('Specify a valid handoff ID from history');
    const journal = path.join(root, '.vicem', 'undo-' + id + '.json');
    if (!fs.existsSync(journal)) throw new Error('No reversible instruction changes for this handoff');
    AtomicFs.acquireLock(root);
    try {
      const entry = JSON.parse(fs.readFileSync(journal, 'utf8'));
      if (entry.undone) return { status: 'already_undone', id };
      if (!Object.values(RuleMountAdapter.TARGET_RULE_FILES).includes(entry.relPath) || !AtomicFs.isSafeRepoFilePath(root, entry.relPath)) throw new Error('Unsafe undo path');
      const file = path.join(root, entry.relPath);
      const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
      if (current === null || crypto.createHash('sha256').update(current).digest('hex') !== entry.afterHash) throw new Error('Instructions changed since this handoff. Nothing was overwritten; review the file before undoing.');
      if (entry.before === null) fs.unlinkSync(file);
      else AtomicFs.writeFileAtomic(file, entry.before);
      const backups = RuleMountAdapter.loadBackups(root);
      if (entry.priorBackup) backups[entry.relPath] = entry.priorBackup; else delete backups[entry.relPath];
      AtomicFs.writeFileAtomic(RuleMountAdapter.getBackupRegistryPath(root), JSON.stringify(backups));
      const history = HandoffService.history(root).map(record => record.id === id ? { ...record, status: 'undone' } : record);
      AtomicFs.writeFileAtomic(path.join(root, '.vicem', 'handoffs.json'), JSON.stringify(history, null, 2));
      entry.undone = true;
      AtomicFs.writeFileAtomic(journal, JSON.stringify(entry));
      return { status: 'undone', id, restoredFile: entry.relPath, scope: 'handoff instructions only' };
    } finally { AtomicFs.releaseLock(root); }
  }

  static prepare(options) {
    const match = SmartInferenceEngine.resolveTarget(options.targetAgent || 'codex');
    if (!match.matched || match.via === 'fuzzy') throw new Error('Choose an exact supported target');
    const budget = Number(options.budgetTokens ?? 4000);
    if (!Number.isInteger(budget) || budget < 256 || budget > 64000) throw new Error('Budget must be an integer between 256 and 64000');
    return BatonIaBuilder.build({ ...options, targetAgent: match.matched, budgetTokens: budget });
  }
  static history(root) {
    const file = path.join(root, '.vicem', 'handoffs.json');
    if (!fs.existsSync(file)) return [];
    const records = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (!Array.isArray(records)) throw new Error('Invalid handoff history');
    return records;
  }
  static record(root, baton, status, detail = '') {
    AtomicFs.ensureVicemDir(root);
    AtomicFs.acquireLock(root);
    try {
      const records = HandoffService.history(root);
      const record = { id: baton.id, timestamp: new Date().toISOString(), status,
        receptionConfirmed: false, detail: SecretRedactor.redact(String(detail)).sanitized };
      records.push(record);
      AtomicFs.writeFileAtomic(path.join(root, '.vicem', 'handoffs.json'), JSON.stringify(records.slice(-100), null, 2) + '\n');
      return record;
    } finally { AtomicFs.releaseLock(root); }
  }
}

export class RuleMountAdapter {
  static START_MARKER = '<!-- VICEM-BATON-START -->';
  static END_MARKER = '<!-- VICEM-BATON-END -->';

  static TARGET_RULE_FILES = {
    antigravity: 'AGENTS.md',
    claude: 'CLAUDE.md',
    codex: 'AGENTS.md',
    opencode: 'AGENTS.md',
    cursor: '.cursorrules',
    windsurf: '.windsurfrules',
    vscode: '.github/copilot-instructions.md',
    cline: '.clinerules',
    gemini: 'GEMINI.md',
  };

  static getRuleFilePath(projectRoot, targetAgent = 'antigravity') {
    const rel =
      RuleMountAdapter.TARGET_RULE_FILES[String(targetAgent).toLowerCase()] || 'AGENTS.md';
    return { relPath: rel, absPath: path.join(projectRoot, rel) };
  }

  static getBackupRegistryPath(projectRoot) {
    const vicemDir = AtomicFs.ensureVicemDir(projectRoot);
    return path.join(vicemDir, 'mount_backups.json');
  }

  static loadBackups(projectRoot) {
    const p = path.join(projectRoot, '.vicem', 'mount_backups.json');
    if (!fs.existsSync(p)) return {};
    try {
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch {
      return {};
    }
  }

  static stripMountBlocks(content) {
    const markers = /<!-- VICEM-BATON-(START|END) -->/g;
    let depth = 0, start = 0, cursor = 0, result = '';
    for (const match of content.matchAll(markers)) {
      if (match[1] === 'START') {
        if (depth++ === 0) start = match.index;
        continue;
      }
      if (depth === 0) throw new Error('Incomplete Vicem rule block; repair it before changing instructions');
      if (--depth !== 0) continue;
      // Remove the separator added by mount, but keep a newline between user notes.
      if (content.slice(0, start).endsWith('\r\n\r\n')) start -= 2;
      else if (content.slice(0, start).endsWith('\n\n')) start--;
      let end = match.index + match[0].length;
      if (content.slice(end, end + 2) === '\r\n') end += 2;
      else if (content[end] === '\n') end++;
      result += content.slice(cursor, Math.max(cursor, start));
      cursor = end;
    }
    if (depth !== 0) throw new Error('Incomplete Vicem rule block; repair it before changing instructions');
    return result + content.slice(cursor);
  }

  static mount(projectRoot, targetAgent, batonMarkdown) {
    const resolvedRoot = path.resolve(projectRoot);
    AtomicFs.ensureVicemDir(resolvedRoot);
    const { relPath, absPath } = RuleMountAdapter.getRuleFilePath(resolvedRoot, targetAgent);

    if (!AtomicFs.isSafeRepoFilePath(resolvedRoot, relPath)) throw new Error('Unsafe rule path');
    const backups = RuleMountAdapter.loadBackups(resolvedRoot);
    const existed = fs.existsSync(absPath);
    const currentContent = existed ? fs.readFileSync(absPath, 'utf8') : '';

    // Save pristine backup only if not already mounted
    if (!currentContent.includes(RuleMountAdapter.START_MARKER)) {
      backups[relPath] = {
        existed,
        originalContent: currentContent,
        mountedAt: new Date().toISOString(),
      };
      AtomicFs.writeFileAtomic(
        RuleMountAdapter.getBackupRegistryPath(resolvedRoot),
        JSON.stringify(backups, null, 2)
      );
    }

    const baseContent = RuleMountAdapter.stripMountBlocks(currentContent);
    const mountBlock = `${RuleMountAdapter.START_MARKER}\n${batonMarkdown.trim()}\n${RuleMountAdapter.END_MARKER}`;
    const separator = baseContent.length > 0 && !baseContent.endsWith('\n') ? '\n\n' : baseContent.length > 0 ? '\n' : '';
    const updatedContent = baseContent + separator + mountBlock + '\n';

    AtomicFs.writeFileAtomic(absPath, updatedContent);
    return { mounted: true, relPath, absPath };
  }

  static unmount(projectRoot, targetAgent = null) {
    const resolvedRoot = path.resolve(projectRoot);
    const backups = RuleMountAdapter.loadBackups(resolvedRoot);
    const targetsToRestore = targetAgent
      ? [RuleMountAdapter.getRuleFilePath(resolvedRoot, targetAgent).relPath]
      : [
          ...new Set([
            ...Object.keys(backups),
            ...Object.values(RuleMountAdapter.TARGET_RULE_FILES),
            'CLAUDE.md',
          ]),
        ];

    const unmountedFiles = [];
    for (const relPath of targetsToRestore) {
      if (!AtomicFs.isSafeRepoFilePath(resolvedRoot, relPath)) throw new Error('Unsafe rule path');
      const absPath = path.join(resolvedRoot, relPath);
      const record = backups[relPath];

      if (record) {
        if (!record.existed) {
          if (fs.existsSync(absPath)) {
            const current = fs.readFileSync(absPath, 'utf8');
            const stripped = RuleMountAdapter.stripMountBlocks(current).trim();
            if (!stripped) {
              fs.unlinkSync(absPath);
            } else {
              // User added content to the newly created rule file while mounted — preserve user content! (BUG-05 Fix)
              AtomicFs.writeFileAtomic(absPath, stripped + '\n');
            }
          }
        } else if (fs.existsSync(absPath)) {
          const current = fs.readFileSync(absPath, 'utf8');
          const stripped = RuleMountAdapter.stripMountBlocks(current);
          if (stripped.trim() === (record.originalContent || '').trim()) {
            // Byte-exact restoration when user made no external edits outside markers (TC-DELIV-01)
            AtomicFs.writeFileAtomic(absPath, record.originalContent);
          } else {
            // Preserve user's external edits outside the mount markers (BUG-05 Fix)
            const trail = record.originalContent.endsWith('\n') && !stripped.endsWith('\n') ? '\n' : '';
            AtomicFs.writeFileAtomic(absPath, stripped + trail);
          }
        }
        delete backups[relPath];
        unmountedFiles.push(relPath);
      } else if (fs.existsSync(absPath)) {
        // Fallback regex strip if backup record was missing
        const content = fs.readFileSync(absPath, 'utf8');
        if (content.includes(RuleMountAdapter.START_MARKER)) {
          const stripped = RuleMountAdapter.stripMountBlocks(content);
          if (!stripped.trim()) {
            fs.unlinkSync(absPath);
          } else {
            AtomicFs.writeFileAtomic(absPath, stripped);
          }
          unmountedFiles.push(relPath);
        }
      }
    }

    if (fs.existsSync(path.join(resolvedRoot, '.vicem'))) {
      AtomicFs.writeFileAtomic(
        RuleMountAdapter.getBackupRegistryPath(resolvedRoot),
        JSON.stringify(backups, null, 2)
      );
    }
    return { unmounted: unmountedFiles.length > 0, unmountedFiles };
  }
}

/**
 * Task 5.3: Clipboard & OSC 52 Adapter (512 KiB Safe Chunking + tmux DCS Passthrough)
 * (SRS C-07, §5.3 / UC-17 / TC-DELIV-02)
 */
export class ClipboardAdapter {
  static MAX_OSC52_CHUNK_BYTES = 512 * 1024; // 512 KiB safe limit for tmux 1 MiB INPUT_BUF_DEFAULT_SIZE [V-SRC]

  static encodeOsc52Chunks(text, env = process.env) {
    const buf = Buffer.from(String(text ?? ''), 'utf8');
    // 3 raw bytes produce 4 base64 bytes; max raw bytes per 512 KiB base64 chunk = 384 KiB (393,216 bytes)
    const maxRawChunkSize = Math.floor((ClipboardAdapter.MAX_OSC52_CHUNK_BYTES * 3) / 4);
    const chunks = [];
    const isTmux = Boolean(env.TMUX);

    if (buf.length === 0) {
      const seq = isTmux ? `\x1bPtmux;\x1b\x1b]52;c;\x07\x1b\\` : `\x1b]52;c;\x07`;
      return [seq];
    }

    for (let offset = 0; offset < buf.length; offset += maxRawChunkSize) {
      const slice = buf.subarray(offset, Math.min(buf.length, offset + maxRawChunkSize));
      const b64 = slice.toString('base64');
      assertChunkSize: if (b64.length > ClipboardAdapter.MAX_OSC52_CHUNK_BYTES) {
        break assertChunkSize;
      }
      const seq = isTmux
        ? `\x1bPtmux;\x1b\x1b]52;c;${b64}\x07\x1b\\`
        : `\x1b]52;c;${b64}\x07`;
      chunks.push(seq);
    }
    return chunks;
  }

  static writeOsc52(text, env = process.env, stream = process.stdout) {
    const chunks = ClipboardAdapter.encodeOsc52Chunks(text, env);
    for (const seq of chunks) {
      stream.write(seq);
    }
    return { chunksCount: chunks.length, chunks };
  }

  static copyNative(text) {
    const platform = process.platform;
    const commands =
      platform === 'darwin'
        ? [['pbcopy', []]]
        : platform === 'win32'
          ? [
              [
                'powershell',
                [
                  '-NoProfile',
                  '-Command',
                  '[Console]::InputEncoding = [System.Text.Encoding]::UTF8; Set-Clipboard -Value ([Console]::In.ReadToEnd())',
                ],
              ],
              ['clip', []],
            ]
          : [
              ['wl-copy', []],
              ['xclip', ['-selection', 'clipboard']],
              ['xsel', ['--clipboard', '--input']],
            ];

    for (const [cmd, args] of commands) {
      try {
        const res = childProcess.spawnSync(cmd, args, {
          input: String(text),
          encoding: 'utf8',
          env: { ...process.env, LANG: process.env.LANG || 'en_US.UTF-8' },
          timeout: 2000,
        });
        if (res.status === 0 && !res.error) {
          return { copied: true, method: cmd };
        }
      } catch {
        // Try next clipboard utility
      }
    }
    return { copied: false, method: 'none' };
  }

  static pasteNative() {
    const platform = process.platform;
    const commands =
      platform === 'darwin'
        ? [['pbpaste', []]]
        : platform === 'win32'
          ? [['powershell', ['-NoProfile', '-Command', 'Get-Clipboard']]]
          : [
              ['wl-paste', []],
              ['xclip', ['-selection', 'clipboard', '-o']],
              ['xsel', ['--clipboard', '--output']],
            ];

    for (const [cmd, args] of commands) {
      try {
        const res = childProcess.spawnSync(cmd, args, {
          encoding: 'utf8',
          env: { ...process.env, LANG: process.env.LANG || 'en_US.UTF-8' },
          timeout: 2000,
        });
        if (res.status === 0 && typeof res.stdout === 'string') {
          return res.stdout;
        }
      } catch {
        // Try next
      }
    }
    return '';
  }
}

/**
 * Task 5.3b: Web AI URL Prefill (2,000-char Safe Threshold) & IDE Deep-Link Adapter
 * (SRS C-07, §5.4 / UC-02, UC-05 / TC-DELIV-03)
 */
export class UrlPrefillAdapter {
  static SAFE_URL_CHAR_LIMIT = 2000; // Above 2,000 chars, auto-fallback to Clipboard + Base URL [V-RUN]

  static WEB_PROVIDERS = {
    chatgpt: {
      baseUrl: 'https://chatgpt.com/',
      prefillTemplate: (q) => `https://chatgpt.com/?q=${encodeURIComponent(q)}`,
    },
    claude: {
      baseUrl: 'https://claude.ai/new',
      prefillTemplate: (q) => `https://claude.ai/new?q=${encodeURIComponent(q)}`,
    },
    aistudio: {
      baseUrl: 'https://aistudio.google.com/prompts/new_chat',
      prefillTemplate: (q) => `https://aistudio.google.com/prompts/new_chat?prompt=${encodeURIComponent(q)}`,
    },
  };

  static deliverWeb(batonMarkdown, providerName = 'chatgpt', options = {}) {
    const provider =
      UrlPrefillAdapter.WEB_PROVIDERS[String(providerName).toLowerCase()] ||
      UrlPrefillAdapter.WEB_PROVIDERS.chatgpt;

    const text = String(batonMarkdown ?? '');
    if (text.length <= UrlPrefillAdapter.SAFE_URL_CHAR_LIMIT) {
      const url = provider.prefillTemplate(text);
      if (!options.dryRun) {
        UrlPrefillAdapter.openExternal(url);
      }
      return {
        mode: 'url_prefill',
        url,
        copiedToClipboard: false,
        charLength: text.length,
      };
    }

    // Fallback for > 2,000 chars: copy full baton to clipboard and open base URL cleanly
    if (!options.dryRun) {
      ClipboardAdapter.copyNative(text);
      UrlPrefillAdapter.openExternal(provider.baseUrl);
    }
    return {
      mode: 'clipboard_fallback',
      url: provider.baseUrl,
      copiedToClipboard: true,
      charLength: text.length,
    };
  }

  static buildIdeDeepLink(targetIde, projectRoot) {
    const resolved = path.resolve(projectRoot);
    const batonPath = path.join(resolved, '.vicem', 'BATON.md');
    const normPath = '/' + batonPath.replace(/\\/g, '/').replace(/^\/+/, '');
    const ide = String(targetIde).toLowerCase();
    if (ide === 'antigravity') return `antigravity-ide://file${normPath}`;
    if (ide === 'cursor') return `cursor://file${normPath}`;
    if (ide === 'windsurf') return `windsurf://file${normPath}`;
    if (ide === 'vscode') return `vscode://file${normPath}`;
    return `antigravity-ide://file${normPath}`;
  }

  static openExternal(urlOrUri) {
    if (typeof urlOrUri !== 'string') return false;
    const cleaned = urlOrUri.trim();
    if (!cleaned || /[\r\n\0]/.test(cleaned)) return false;
    const isAllowedScheme = /^(?:https?:|antigravity-ide:|cursor:|windsurf:|vscode:|file:)/i.test(cleaned);
    const isLocalFile = !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned) || /^[A-Za-z]:[\\/]/.test(cleaned);
    if (!isAllowedScheme && !isLocalFile) return false;
    try {
      if (process.platform === 'darwin') {
        childProcess.spawnSync('open', [cleaned], { stdio: 'ignore', timeout: 3000, shell: false });
      } else if (process.platform === 'win32') {
        childProcess.spawnSync('rundll32.exe', ['url.dll,FileProtocolHandler', cleaned], {
          stdio: 'ignore',
          timeout: 3000,
          shell: false,
        });
      } else {
        childProcess.spawnSync('xdg-open', [cleaned], { stdio: 'ignore', timeout: 3000, shell: false });
      }
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Task 10.1 (Fix 10-B): SmartPatchApplier & 2-Phase Atomic Web Answer Landing Adapter (`vicem land` — UC-06)
 * - Phase 1 (All-or-Nothing Guard Validation): Inspects ALL extracted code blocks before touching disk.
 *   If even 1 block contains a skeleton placeholder (`{ … }`) or `‹REDACTED›` token, 0 files are modified.
 * - Phase 2 (Snapshot + Multi-Strategy Patch Apply):
 *   1. `<<<<<<< SEARCH ... ======= ... >>>>>>> REPLACE` block replacement (CRLF-normalized)
 *   2. Unified Diff (`@@ -a,b +c,d @@`) hunk patching
 *   3. Unique-Symbol Partial Function Splice (replaces only the matching function if unique in target file)
 *   4. Full file write (when creating new file or replacing full module)
 */
export class SmartPatchApplier {
  static normalizeLf(str) {
    return String(str ?? '').replace(/\r\n/g, '\n');
  }

  static applySearchReplaceBlocks(existingContent, blockCode) {
    const normExisting = SmartPatchApplier.normalizeLf(existingContent);
    const normPatch = SmartPatchApplier.normalizeLf(blockCode);
    const srRegex = /<<<<<<<\s*SEARCH\n([\s\S]*?)\n=======\n([\s\S]*?)\n>>>>>>>\s*REPLACE/g;
    let updated = normExisting;
    let matchedAny = false;
    let m;

    while ((m = srRegex.exec(normPatch)) !== null) {
      const searchPart = m[1];
      const replacePart = m[2];
      if (updated.includes(searchPart)) {
        updated = updated.replace(searchPart, () => replacePart);
        matchedAny = true;
      } else {
        const searchTrimmed = searchPart.trim();
        const replaceTrimmed = replacePart.trim();
        if (searchTrimmed && updated.includes(searchTrimmed)) {
          updated = updated.replace(searchTrimmed, () => replaceTrimmed);
          matchedAny = true;
        } else {
          return { applied: false, content: existingContent, strategy: 'search_replace_failed' };
        }
      }
    }
    return matchedAny
      ? { applied: true, content: updated, strategy: 'search_replace' }
      : { applied: false, content: existingContent, strategy: 'none' };
  }

  static applyUnifiedDiff(existingContent, diffText) {
    const lines = SmartPatchApplier.normalizeLf(existingContent).split('\n');
    const diffLines = SmartPatchApplier.normalizeLf(diffText).split('\n');
    const hunks = [];
    let currentHunk = null;

    for (const line of diffLines) {
      if (line.startsWith('--- ') || line.startsWith('+++ ') || line.startsWith('diff ')) continue;
      const hm = line.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
      if (hm) {
        currentHunk = { oldStart: parseInt(hm[1], 10), ops: [] };
        hunks.push(currentHunk);
        continue;
      }
      if (currentHunk && (line.startsWith('+') || line.startsWith('-') || line.startsWith(' '))) {
        currentHunk.ops.push({ type: line[0], text: line.slice(1) });
      }
    }

    if (hunks.length === 0) {
      return { applied: false, content: existingContent, strategy: 'none' };
    }

    let offsetDelta = 0;
    for (const hunk of hunks) {
      const removeAndContext = hunk.ops.filter((op) => op.type === '-' || op.type === ' ').map((op) => op.text);
      const replacementLines = hunk.ops.filter((op) => op.type === '+' || op.type === ' ').map((op) => op.text);
      let targetIdx = Math.max(0, hunk.oldStart - 1 + offsetDelta);

      // Search nearby window if line numbers shifted slightly
      let foundIdx = -1;
      for (let delta = 0; delta <= 10; delta++) {
        for (const sign of [0, -1, 1]) {
          const cand = targetIdx + delta * sign;
          if (cand < 0 || cand + removeAndContext.length > lines.length) continue;
          const matches = removeAndContext.every((rc, k) => lines[cand + k].trim() === rc.trim());
          if (matches) {
            foundIdx = cand;
            break;
          }
        }
        if (foundIdx >= 0) break;
      }

      if (foundIdx < 0) {
        return { applied: false, content: existingContent, strategy: 'unified_diff_failed' };
      }

      lines.splice(foundIdx, removeAndContext.length, ...replacementLines);
      offsetDelta += replacementLines.length - removeAndContext.length;
    }

    return { applied: true, content: lines.join('\n'), strategy: 'unified_diff' };
  }

  static extractSingleFunctionSymbol(codeText) {
    const pairs = CodeSkeletonizer.findBalancedBraces(codeText);
    if (pairs.length === 0) return null;
    const outer = pairs[0];
    const headerSlice = codeText.slice(0, outer.openIdx);
    const { kind, symbol } = CodeSkeletonizer.classifyCBlockHeader(headerSlice);
    if (kind === 'function' && symbol) {
      return { symbol, fullSnippet: codeText.trim() };
    }
    return null;
  }

  static findUniqueSymbolSpanInFile(fileContent, targetSymbol) {
    const pairs = CodeSkeletonizer.findBalancedBraces(fileContent);
    const matches = [];
    let skipUntil = -1;

    for (const pair of pairs) {
      if (pair.openIdx < skipUntil) continue;
      const lookbackStart = Math.max(0, pair.openIdx - 500);
      const headerSlice = fileContent.slice(lookbackStart, pair.openIdx);
      const { kind, symbol } = CodeSkeletonizer.classifyCBlockHeader(headerSlice);
      if (kind === 'type') {
        skipUntil = pair.closeIdx;
        continue;
      }
      if (kind === 'function' && symbol === targetSymbol) {
        const sigStart = CodeSkeletonizer.findSignatureStartIdx(fileContent, pair.openIdx, symbol);
        matches.push({ startIdx: sigStart, endIdx: pair.closeIdx + 1 });
        skipUntil = pair.closeIdx;
      }
    }

    // Fix 10-B: Only splice if the symbol appears EXACTLY ONCE (unique match) in the file
    if (matches.length === 1) {
      return matches[0];
    }
    return null;
  }

  static applySmart(existingContent, blockCode, lang = '') {
    if (!existingContent) {
      return { applied: true, content: blockCode, strategy: 'full_write' };
    }

    // 1. SEARCH / REPLACE blocks
    if (blockCode.includes('<<<<<<< SEARCH') && blockCode.includes('>>>>>>> REPLACE')) {
      return SmartPatchApplier.applySearchReplaceBlocks(existingContent, blockCode);
    }

    // 2. Unified Diff hunks
    if (lang === 'diff' || lang === 'patch' || /^@@ -\d+/m.test(blockCode)) {
      return SmartPatchApplier.applyUnifiedDiff(existingContent, blockCode);
    }

    // 3. Unique Symbol Partial Function Splice (when snippet is a single function smaller than existing multi-symbol file)
    const existingLinesCount = existingContent.split(/\r?\n/).length;
    const snippetLinesCount = blockCode.split(/\r?\n/).length;
    if (existingLinesCount >= 10 && snippetLinesCount < existingLinesCount * 0.75) {
      const singleFn = SmartPatchApplier.extractSingleFunctionSymbol(blockCode);
      if (singleFn) {
        const uniqueSpan = SmartPatchApplier.findUniqueSymbolSpanInFile(existingContent, singleFn.symbol);
        if (uniqueSpan) {
          const spliced =
            existingContent.slice(0, uniqueSpan.startIdx) +
            singleFn.fullSnippet +
            existingContent.slice(uniqueSpan.endIdx);
          return { applied: true, content: spliced, strategy: 'unique_symbol_splice', symbol: singleFn.symbol };
        }
      }
    }

    // 4. Full file replacement
    return { applied: true, content: blockCode, strategy: 'full_write' };
  }
}

export class WebLandAdapter {
  static extractCodeBlocks(markdownText) {
    const blocks = [];
    const text = String(markdownText ?? '');
    let pos = 0;
    while (pos < text.length) {
      const openIdx = text.indexOf('```', pos);
      if (openIdx === -1) break;
      const lineEnd = text.indexOf('\n', openIdx + 3);
      if (lineEnd === -1) break;
      const header = text.slice(openIdx + 3, lineEnd).replace(/\r$/, '');
      if (header.includes('`')) {
        pos = openIdx + 3;
        continue;
      }
      const closeIdx = text.indexOf('```', lineEnd + 1);
      if (closeIdx === -1) break;
      const code = text.slice(lineEnd + 1, closeIdx);
      pos = closeIdx + 3;

      const headerMatch = header.match(/^([A-Za-z0-9_+-]*)(?:[ \t]+(.+))?$/);
      const lang = (headerMatch ? headerMatch[1] || '' : '').trim();
      let fileHint = headerMatch && headerMatch[2] ? headerMatch[2].trim() || null : null;
      if (!fileHint) {
        // Also detect `// File: path/to/file.ts` or `+++ b/path/to/file.ts` inside the first 2 lines
        const firstLines = code.split(/\r?\n/).slice(0, 3).join('\n');
        const commentFileMatch =
          firstLines.match(/^(?:\/\/|#|--)\s*(?:File|filepath|path):\s*([^\s\n]+)/im) ||
          firstLines.match(/^\+\+\+\s+b\/([^\s\n]+)/m);
        if (commentFileMatch) {
          fileHint = commentFileMatch[1].trim();
        }
      }
      blocks.push({
        lang,
        fileHint,
        code,
      });
    }
    return blocks;
  }

  static land(projectRoot, answerText, options = { applyFiles: true }) {
    const resolvedRoot = path.resolve(projectRoot);
    const blocks = WebLandAdapter.extractCodeBlocks(answerText);
    const violations = [];

    // PHASE 1 (Fix 10-B): Validate ALL blocks against Safety Guards BEFORE touching any file on disk (All-or-Nothing)
    for (const block of blocks) {
      const skelViolations = SkeletonWriteGuard.check(block.code, block.fileHint || 'clipboard');
      const secViolations = SecretCommitGuard.check(block.code, block.fileHint || 'clipboard');
      const injViolations = BatonInjectionGuard.check(block.code, block.fileHint || 'clipboard');
      violations.push(...skelViolations, ...secViolations, ...injViolations);
    }

    if (violations.length > 0) {
      return {
        blocksCount: blocks.length,
        blocks,
        appliedFiles: [],
        strategies: [],
        guardPassed: false,
        violations,
      };
    }

    // PHASE 2: Snapshot target files first, then apply patches via SmartPatchApplier
    const targetRelFiles = blocks
      .map((b) => b.fileHint)
      .filter((f) => f && !isCredentialFile(f) && AtomicFs.isSafeRepoFilePath(resolvedRoot, f));
    if (options.applyFiles && targetRelFiles.length > 0) {
      PreHandoffSnapshotStore.saveSnapshot(
        resolvedRoot,
        `land-${Date.now()}`,
        targetRelFiles
      );
    }

    const appliedFiles = [];
    const strategies = [];

    for (const block of blocks) {
      if (
        options.applyFiles &&
        block.fileHint &&
        !isCredentialFile(block.fileHint) &&
        AtomicFs.isSafeRepoFilePath(resolvedRoot, block.fileHint)
      ) {
        const dest = path.resolve(resolvedRoot, block.fileHint);
        const existing = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8') : '';
        const patchRes = SmartPatchApplier.applySmart(existing, block.code, block.lang);
        if (patchRes.applied) {
          AtomicFs.writeFileAtomic(dest, patchRes.content);
          appliedFiles.push(block.fileHint);
          strategies.push({ file: block.fileHint, strategy: patchRes.strategy });
        }
      }
    }

    return {
      blocksCount: blocks.length,
      blocks,
      appliedFiles,
      strategies,
      guardPassed: true,
      violations: [],
    };
  }
}

/**
 * Task 5.4b: Zero-Arg Micro-TUI Selector (SRS UX-02 / SD-01)
 */
export class MicroTuiSelector {
  static async selectTarget({
    sourceAgent = 'claude',
    recommended = 'codex',
    candidates = ['codex', 'antigravity', 'web', 'self'],
    isTTY = process.stdin.isTTY && process.stdout.isTTY,
  }) {
    if (!isTTY) {
      return recommended;
    }

    const ordered = [recommended, ...candidates.filter((c) => c !== recommended)];
    const menuLine = ordered
      .map((c, idx) => (idx === 0 ? `[❯ ${c} (Recommended)]` : `${idx + 1}:${c}`))
      .join(' / ');

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stderr,
    });

    return new Promise((resolve) => {
      rl.question(
        `? [Vicem] Pass baton from ${UxFormatter.capitalizeAgent(sourceAgent)} to ${menuLine} (Enter = ${recommended}, q = cancel): `,
        (answer) => {
          rl.close();
          const trimmed = (answer || '').trim().toLowerCase();
          if (trimmed === '' || trimmed === '1') {
            resolve(recommended);
            return;
          }
          if (trimmed === 'q' || trimmed === 'esc' || trimmed === 'cancel') {
            resolve(null);
            return;
          }
          const num = parseInt(trimmed, 10);
          if (!Number.isNaN(num) && num >= 1 && num <= ordered.length) {
            resolve(ordered[num - 1]);
            return;
          }
          const matched = FuzzyTargetMatcher.match(trimmed, ordered);
          resolve(matched.matched || recommended);
        }
      );
    });
  }
}
