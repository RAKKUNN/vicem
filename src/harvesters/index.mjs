import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import childProcess from 'node:child_process';
import {
  matchesProjectPathBoundary,
} from '../core/index.mjs';
import {
  NoiseGate,
} from '../diet/index.mjs';

// ============================================================================
// PHASE 3: SESSION HARVESTERS, DETERMINISTIC TASK EXTRACTOR & SMART INFERENCE
// ============================================================================

/**
 * Task 3.1: Git Context Collector with Graceful Non-Git Fallback (SRS C-03)
 */
export class GitCollector {
  static ALLOWED_SUBCOMMANDS = new Set(['status', 'diff', 'log', 'rev-parse']);

  static execGit(args, cwd) {
    if (!Array.isArray(args) || args.length === 0) return null;
    const subcmd = String(args[0] || '');
    if (!GitCollector.ALLOWED_SUBCOMMANDS.has(subcmd)) return null;
    const safeArgs = [];
    for (const a of args) {
      const s = String(a ?? '');
      if (/[\r\n\0]/.test(s) || /^--upload-pack|^--exec|^--receive-pack/i.test(s)) return null;
      safeArgs.push(s);
    }
    try {
      const res = childProcess.spawnSync('git', safeArgs, {
        cwd,
        encoding: 'utf8',
        timeout: 4000,
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      if (res.status !== 0) return null;
      return (res.stdout || '').trimEnd();
    } catch {
      return null;
    }
  }

  static collect(projectRoot) {
    const resolvedRoot = path.resolve(projectRoot);
    const statusOut = GitCollector.execGit(['status', '--porcelain=v2', '--branch'], resolvedRoot);

    if (statusOut === null) {
      return GitCollector.collectNonGitFallback(resolvedRoot);
    }

    let branch = 'HEAD';
    let headCommit = 'unknown';
    const modifiedFiles = [];
    const untrackedFiles = [];
    const noiseGate = new NoiseGate(resolvedRoot);

    for (const line of statusOut.split(/\r?\n/)) {
      if (!line) continue;
      if (line.startsWith('# branch.head ')) {
        branch = line.slice('# branch.head '.length).trim();
      } else if (line.startsWith('# branch.oid ')) {
        headCommit = line.slice('# branch.oid '.length).trim().slice(0, 12);
      } else if (line.startsWith('1 ') || line.startsWith('u ')) {
        // Porcelain v2 format:
        // 1 <XY> <sub> <mH> <mI> <mW> <hH> <hI> <path> (8 space-separated fields before <path>)
        // u <XY> <sub> <m1> <m2> <m3> <mW> <h1> <h2> <h3> <path> (10 space-separated fields before <path>)
        const fieldCount = line.startsWith('u ') ? 10 : 8;
        const m = line.match(new RegExp(`^(?:\\S+\\s+){${fieldCount}}(.+)$`));
        const filePath = m ? m[1].replace(/^"|"$/g, '').trim() : '';
        if (filePath && !noiseGate.isIgnored(filePath)) {
          modifiedFiles.push(filePath);
        }
      } else if (line.startsWith('2 ')) {
        // Rename/Copy: 2 <XY> <sub> <mH> <mI> <mW> <hH> <hI> <X><score> <path>\t<origPath>
        const m = line.match(/^(?:\S+\s+){9}(.+)$/);
        const rawPaths = m ? m[1] : '';
        const newPath = rawPaths.split('\t')[0].replace(/^"|"$/g, '').trim();
        if (newPath && !noiseGate.isIgnored(newPath)) {
          modifiedFiles.push(newPath);
        }
      } else if (line.startsWith('? ')) {
        const filePath = line.slice(2).replace(/^"|"$/g, '').trim();
        if (filePath && !noiseGate.isIgnored(filePath)) {
          untrackedFiles.push(filePath);
        }
      }
    }

    if (headCommit === 'unknown' || headCommit === '(initial)') {
      const rev = GitCollector.execGit(['rev-parse', '--short', 'HEAD'], resolvedRoot);
      if (rev) headCommit = rev.trim();
    }

    const diffStat = GitCollector.execGit(['diff', '--stat'], resolvedRoot) || '';
    const unstagedDiff = GitCollector.execGit(['diff', '-U2'], resolvedRoot) || '';
    const stagedDiff = GitCollector.execGit(['diff', '--staged', '-U2'], resolvedRoot) || '';
    const combinedDiff = [stagedDiff, unstagedDiff].filter(Boolean).join('\n');
    const logOut = GitCollector.execGit(['log', '-n', '3', '--oneline'], resolvedRoot) || '';
    const recentCommits = logOut
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    return {
      isGitRepo: true,
      branch,
      headCommit,
      modifiedFiles,
      untrackedFiles,
      diffSummary: diffStat,
      diffPatch: combinedDiff.slice(0, 12000),
      recentCommits,
    };
  }

  static collectNonGitFallback(projectRoot) {
    const noiseGate = new NoiseGate(projectRoot);
    const recentFiles = [];

    const walk = (dir, depth = 0) => {
      if (depth > 3) return;
      let entries = [];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const fullPath = path.join(dir, entry.name);
        const relPath = path.relative(projectRoot, fullPath);
        if (noiseGate.isIgnored(relPath)) continue;
        if (entry.isDirectory()) {
          walk(fullPath, depth + 1);
        } else if (entry.isFile()) {
          try {
            const stat = fs.statSync(fullPath);
            recentFiles.push({ relPath, mtimeMs: stat.mtimeMs });
          } catch {
            // Skip unreadable file
          }
        }
      }
    };

    walk(projectRoot, 0);
    recentFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);

    return {
      isGitRepo: false,
      branch: 'no-git',
      headCommit: 'none',
      modifiedFiles: recentFiles.slice(0, 10).map((f) => f.relPath),
      untrackedFiles: [],
      diffSummary: 'Non-Git directory (sorted by file modification time)',
      diffPatch: '',
      recentCommits: [],
    };
  }
}

/**
 * Task 3.2: SQLite WAL Live Database Snapshot Reader [V-RUN] & Reverse JSONL Reader (SRS C-02 / TC-HARV-02)
 */
export async function readWalDatabaseSnapshot(dbPath, queryFn) {
  if (!dbPath || !fs.existsSync(dbPath)) {
    return null;
  }
  const sqlite = await import('node:sqlite');
  const { DatabaseSync, backup } = sqlite;
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vicem-wal-'));
  const tempDb = path.join(tempDir, 'snap.db');

  try {
    let snapshotReady = false;
    if (typeof backup === 'function') {
      let srcDb = null;
      try {
        srcDb = new DatabaseSync(dbPath, { readOnly: true });
        await backup(srcDb, tempDb);
        snapshotReady = true;
      } catch {
        snapshotReady = false;
      } finally {
        if (srcDb) {
          try {
            srcDb.close();
          } catch {
            // Ignore close error
          }
        }
      }
    }

    // Fallback: copy .db, .db-wal, and .db-shm to tempDir if backup() failed (e.g. read-only directory without -shm)
    if (!snapshotReady) {
      fs.copyFileSync(dbPath, tempDb);
      for (const suffix of ['-wal', '-shm']) {
        if (fs.existsSync(dbPath + suffix)) {
          try {
            fs.copyFileSync(dbPath + suffix, tempDb + suffix);
          } catch {
            // Ignore if WAL disappeared mid-checkpoint
          }
        }
      }
    }

    const snapDb = new DatabaseSync(tempDb, { readOnly: true });
    try {
      return await queryFn(snapDb);
    } finally {
      snapDb.close();
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

export function readJsonlHead(filePath, maxLines = 15, maxBytes = 64 * 1024) {
  if (!filePath || !fs.existsSync(filePath)) return [];
  let fd = null;
  try {
    const stat = fs.statSync(filePath);
    const readSize = Math.min(stat.size, maxBytes);
    if (readSize === 0) return [];
    fd = fs.openSync(filePath, 'r');
    const buf = Buffer.allocUnsafe(readSize);
    fs.readSync(fd, buf, 0, readSize, 0);
    const content = buf.toString('utf8');
    const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const events = [];
    for (const line of lines) {
      if (events.length >= maxLines) break;
      try {
        events.push(JSON.parse(line));
      } catch {
        // Ignore truncated boundary line
      }
    }
    return events;
  } catch {
    return [];
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {}
    }
  }
}

export function readJsonlTail(filePath, maxLines = 200, maxBytes = 512 * 1024) {
  if (!filePath || !fs.existsSync(filePath)) return [];
  let fd = null;
  try {
    const stat = fs.statSync(filePath);
    const readSize = Math.min(stat.size, maxBytes);
    if (readSize === 0) return [];
    const offset = Math.max(0, stat.size - readSize);
    fd = fs.openSync(filePath, 'r');
    const buf = Buffer.allocUnsafe(readSize);
    fs.readSync(fd, buf, 0, readSize, offset);
    const content = buf.toString('utf8');
    const rawLines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
    // If we started mid-file, skip the first partial line
    const lines = offset > 0 && rawLines.length > 1 ? rawLines.slice(1) : rawLines;
    const slice = lines.slice(-maxLines);
    const events = [];
    for (const line of slice) {
      try {
        events.push(JSON.parse(line));
      } catch {
        // Ignore truncated/corrupted JSONL line
      }
    }
    return events;
  } catch {
    return [];
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {}
    }
  }
}

/**
 * Gemini CLI verified project hash function (SRS §11 Appendix A / U-8 / TC-HARV-03) [V-SRC]
 */
export function getGeminiProjectHash(projectRoot) {
  const resolved = path.resolve(projectRoot);
  return crypto.createHash('sha256').update(resolved).digest('hex');
}

/**
 * Claude Code project directory encoding rule (SRS U-1 / TC-HARV-01) [V-SRC]
 */
export function encodeClaudeProjectDir(projectRoot) {
  const resolved = path.resolve(projectRoot);
  return resolved.replace(/[^a-zA-Z0-9]/g, '-');
}

/**
 * Task 3.4: Zero-LLM 4-Source Deterministic Task Extractor (SRS C-02 / TC-INFER-03)
 */
export class DeterministicTaskExtractor {
  static TRIVIAL_PROMPTS = new Set([
    'y', 'yes', 'ok', 'okay', 'continue', 'go', 'go ahead', 'proceed', 'lgtm', 'sure',
  ]);

  static CONSTRAINT_REGEX =
    /\b(?:never|do\s+not|don't|must\s+not|avoid|zero[- ]dependenc(?:y|ies)|without\s+modifying|must\s+(?:keep|remain|preserve)|backward[- ]compatible)\b|절대|건드리지\s*마|하지\s*마|쓰지\s*마|금지|반드시\s*유지|하위\s*호환|깨지면\s*안/i;
  static REJECTION_REGEX =
    /\b(?:revert|rollback|rolled\s+back|didn't\s+work|did\s+not\s+work|still\s+failing|broke|broken)\b|안\s*돼|안돼|돌려놔|원복|실패했/i;
  static PIVOT_REGEX =
    /(?:^\s*(?:actually|wait,?\s*no|scratch\s+that|forget\s+that|change\s+of\s+plan|on\s+second\s+thought)\b|\b(?:pivot\s+to|switch\s+(?:from\s+\S+\s+)?to|instead\s+of\s+\S+[^.\n]{0,40}\b(?:use|let'?s|switch|build|implement))\b|^\s*(?:아니다|아니야|잠깐,?\s*그거\s*말고|방향을?\s*바꿔|계획\s*변경)|(?:대신|말고)\s+[^\n.]{2,60}(?:로\s*(?:가자|바꾸자|전환|교체|구현)|쓰자|사용하자)|갈아엎|전면\s*교체)/i;
  static USER_DECISION_REGEX =
    /\b(?:let'?s\s+go\s+with|decided\s+to\s+use|we(?:'ll|\s+will)\s+use\s+\S+\s+(?:instead\s+of|over|because)|choose\s+option\s+[A-Z0-9])\b|(?:(?<![A-Za-z0-9가-힣])[A-Za-z0-9가-힣]+\s*안(?:으로)?\s*(?:가자|선택|결정|채택)|(?:결정|합의|방침)\s*[:：]|[^\n]{2,35}\s*대신\s*[^\n]{2,45}(?:채택|선택|유지|사용|구현))/i;
  static ASSISTANT_DECISION_LINE_REGEX =
    /^\s*(?:[-*•>]\s*)?(?:\*\*)?(?:Decision|Architectural\s+Decision|Chosen\s+Approach|Selected\s+Option|Rationale|결정\s*사항|선택한?\s*방식|설계\s*결정|채택\s*이유)(?:\*\*)?\s*[:：]\s*(.{12,220})$/gim;

  static extract(rawEvents = [], gitContext = null) {
    const userPrompts = [];
    const assistantMessages = [];
    const editedFiles = new Set();
    const todoCompleted = [];
    const todoPending = [];
    const constraints = [];
    const decisions = [];
    const failedAttemptsRaw = [];
    let lastFailedCommand = null;
    let lastEditedFile = null;
    let editsSinceLastFailure = 0;
    let lastEventWasUnansweredUser = false;

    const recordFailure = (cmd, exitCode, errorText) => {
      const cleanErr = String(errorText || '')
        .split(/\r?\n/)
        .map((l) => l.trim())
        .find((l) => l.length > 3) || '';
      const entry = {
        command: String(cmd || 'shell command').trim().slice(0, 120),
        exitCode: exitCode || 1,
        error: cleanErr.slice(0, 140),
        file: lastEditedFile,
        revertedOrEditedAfter: false,
        resolved: false,
      };
      lastFailedCommand = entry;
      editsSinceLastFailure = 0;
      if (!failedAttemptsRaw.some((f) => f.command === entry.command && f.file === entry.file)) {
        failedAttemptsRaw.push(entry);
      }
    };

    for (const ev of rawEvents) {
      if (!ev || typeof ev !== 'object') continue;

      // 1. Extract User Prompts (Claude Code, Codex, Gemini, VS Code, Export formats)
      const role = ev.role || ev.payload?.role || ev.type || ev.payload?.type || ev.message?.role || ev.sender;
      const textContent = DeterministicTaskExtractor.extractTextFromEvent(ev);

      if (role === 'user' || role === 'human' || ev.type === 'user_message' || ev.payload?.type === 'user_message') {
        if (textContent && !/^(?:현재\s*세션.*handoff|.*(?:로|에게)\s*(?:handoff|인계)(?:해|해줘|해주세요)?[.! ]*|handoff (?:this|the current) session.*)$/i.test(textContent.trim())) {
          const trimmed = textContent.trim();
          userPrompts.push(trimmed);
          lastEventWasUnansweredUser = true;
          const cleanLine = trimmed.replace(/\s+/g, ' ');
          const isSystemInjection =
            trimmed.length > 600 ||
            trimmed.startsWith('Base directory for this skill:') ||
            trimmed.includes('VICEM-BATON');
          if (!isSystemInjection && DeterministicTaskExtractor.CONSTRAINT_REGEX.test(cleanLine) && constraints.length < 8) {
            const snippet = cleanLine.slice(0, 180);
            if (!constraints.some((c) => c.text === snippet)) {
              constraints.push({ text: snippet, score: 1.0, percentile: 100 });
            }
          }
          if (
            !isSystemInjection &&
            (DeterministicTaskExtractor.USER_DECISION_REGEX.test(cleanLine) ||
              DeterministicTaskExtractor.PIVOT_REGEX.test(cleanLine)) &&
            decisions.length < 5
          ) {
            const snippet = cleanLine.slice(0, 200);
            if (!decisions.some((d) => d.text === snippet)) {
              decisions.push({ text: snippet, source: 'user', score: 0.92, percentile: 92 });
            }
          }
          if (!isSystemInjection && DeterministicTaskExtractor.REJECTION_REGEX.test(cleanLine) && failedAttemptsRaw.length < 6) {
            failedAttemptsRaw.push({
              command: `User rejection${lastEditedFile ? ` on ${lastEditedFile}` : ''}`,
              exitCode: 1,
              error: cleanLine.slice(0, 140),
              file: lastEditedFile,
              revertedOrEditedAfter: true,
              resolved: false,
            });
          }
        }
      } else if (role === 'assistant' || role === 'model' || ev.type === 'agent_message' || ev.payload?.type === 'agent_message') {
        if (textContent) {
          const trimmedAssistant = textContent.trim();
          assistantMessages.push(trimmedAssistant);
          if (decisions.length < 5) {
            DeterministicTaskExtractor.ASSISTANT_DECISION_LINE_REGEX.lastIndex = 0;
            let dm;
            while ((dm = DeterministicTaskExtractor.ASSISTANT_DECISION_LINE_REGEX.exec(trimmedAssistant)) !== null) {
              const decLine = dm[1].replace(/\s+/g, ' ').trim().slice(0, 200);
              if (decLine && !decisions.some((d) => d.text === decLine) && decisions.length < 5) {
                decisions.push({ text: decLine, source: 'assistant', score: 0.92, percentile: 92 });
              }
            }
          }
        }
        lastEventWasUnansweredUser = false;
      }

      // 2. Inspect Tool Calls (TodoWrite, update_plan, Edit/Write, Bash failures)
      const toolCalls = DeterministicTaskExtractor.extractToolCalls(ev);
      for (const tc of toolCalls) {
        lastEventWasUnansweredUser = false;
        const name = (tc.name || '').toLowerCase();
        const input = tc.input || tc.arguments || {};

        // Source 1: Structured TodoWrite / update_plan extraction
        if (name === 'todowrite' || name === 'todo_write' || name === 'update_plan') {
          const todos = Array.isArray(input.todos)
            ? input.todos
            : Array.isArray(input.plan)
              ? input.plan
              : [];
          if (todos.length > 0) {
            todoCompleted.length = 0;
            todoPending.length = 0;
            for (const item of todos) {
              const label = item.content || item.step || item.title || item.description;
              if (!label) continue;
              const status = (item.status || '').toLowerCase();
              if (status === 'completed' || status === 'done') {
                todoCompleted.push(label);
              } else if (status === 'in_progress' || status === 'in-progress') {
                todoPending.unshift(`[IN PROGRESS] ${label}`);
              } else {
                todoPending.push(label);
              }
            }
          }
        }

        // Source 3a: File edit trail
        if (
          ['edit', 'write', 'multiedit', 'Write_file', 'edit_file', 'replace_in_file', 'create_file'].includes(name) ||
          name.includes('edit') ||
          name.includes('write')
        ) {
          const targetFile = input.file_path || input.filePath || input.path || input.TargetFile;
          if (targetFile && typeof targetFile === 'string') {
            editedFiles.add(targetFile);
            lastEditedFile = targetFile;
            if (lastFailedCommand) {
              lastFailedCommand.revertedOrEditedAfter = true;
              editsSinceLastFailure++;
            }
          }
        }

        // Source 3b: Bash / Command execution status
        if (name === 'bash' || name === 'run_command' || name === 'shell' || name === 'exec_command') {
          const cmd = input.command || input.CommandLine || input.cmd || '';
          if (/\bgit\s+(?:checkout|restore|reset|revert)\b/.test(cmd) && lastFailedCommand) {
            lastFailedCommand.revertedOrEditedAfter = true;
          }
          if (tc.exitCode && tc.exitCode !== 0) {
            recordFailure(cmd || 'shell command', tc.exitCode, tc.output || '');
          } else if (tc.exitCode === 0) {
            if (lastFailedCommand) {
              lastFailedCommand.resolved = true;
              if (editsSinceLastFailure > 0) {
                lastFailedCommand.revertedOrEditedAfter = true;
              }
            }
            lastFailedCommand = null;
          }
        }
      }

      // Check tool_result error events
      if (ev.type === 'tool_result' || ev.role === 'tool') {
        if (ev.is_error || (typeof ev.exit_code === 'number' && ev.exit_code !== 0)) {
          recordFailure(
            ev.command || ev.tool_name || 'last command',
            ev.exit_code || 1,
            typeof ev.content === 'string' ? ev.content.slice(0, 300) : ''
          );
        }
      }
    }

    // Build salience-scored Failed Attempts (Dead Ends & Unresolved Blockers)
    // Keep unresolved failures (95%) and failures that required subsequent code edits/reverts (88%), drop transient 0-edit retries
    const failedAttempts = [];
    for (const f of failedAttemptsRaw) {
      const isUnresolved = lastFailedCommand && lastFailedCommand.command === f.command;
      if (!isUnresolved && f.resolved && !f.revertedOrEditedAfter) continue;
      const score = isUnresolved ? 0.95 : 0.88;
      const percentile = Math.round(score * 100);
      const filePart = f.file ? ` on ${f.file}` : '';
      const errPart = f.error ? ` — ${f.error}` : '';
      const statusTag = isUnresolved ? 'UNRESOLVED' : 'REVERTED/AVOIDED';
      failedAttempts.push({
        text: `[${percentile}% | ${statusTag}] '${f.command}' (exit ${f.exitCode})${filePart}${errPart}`,
        command: f.command,
        file: f.file,
        score,
        percentile,
        unresolved: Boolean(isUnresolved),
      });
    }

    // Source 2: Prompt Boundary + Mid-Session Pivot Heuristics for Goal
    let initialGoal = '';
    let pivotedGoal = '';
    for (const p of userPrompts) {
      const clean = p.replace(/\s+/g, ' ').trim();
      if (clean.length < 15 || DeterministicTaskExtractor.TRIVIAL_PROMPTS.has(clean.toLowerCase())) {
        continue;
      }
      if (!initialGoal) {
        initialGoal = clean.slice(0, 350);
      } else if (
        clean.length <= 500 &&
        !clean.includes('VICEM-BATON') &&
        DeterministicTaskExtractor.PIVOT_REGEX.test(clean)
      ) {
        pivotedGoal = clean.slice(0, 260);
      }
    }
    let goal = pivotedGoal
      ? `${pivotedGoal} (Pivoted from: ${initialGoal.slice(0, 85)})`
      : initialGoal;
    if (!goal && userPrompts.length > 0) {
      goal = userPrompts[userPrompts.length - 1].slice(0, 350);
    }
    if (!goal && gitContext) {
      goal = `Continue development on branch '${gitContext.branch || 'main'}' (${(gitContext.recentCommits || [])[0] || 'working tree'})`;
    }
    if (!goal) {
      goal = 'Continue project implementation and resolve pending tasks';
    }

    // Assemble Done list
    const doneItems = [...todoCompleted];
    for (const f of editedFiles) {
      const item = `Modified file: ${f}`;
      if (!doneItems.some((d) => d.includes(f))) {
        doneItems.push(item);
      }
    }
    if (doneItems.length === 0 && gitContext) {
      for (const c of (gitContext.recentCommits || []).slice(0, 2)) {
        doneItems.push(`Recent commit: ${c}`);
      }
      for (const f of (gitContext.modifiedFiles || []).slice(0, 5)) {
        doneItems.push(`Working tree modified: ${f}`);
      }
    }

    // Assemble Immediate NEXT list
    const immediateNext = [];
    if (lastFailedCommand) {
      immediateNext.push(
        `Fix failing command '${lastFailedCommand.command}' (exit code ${lastFailedCommand.exitCode})`
      );
    }
    if (lastEventWasUnansweredUser && userPrompts.length > 0) {
      const lastPrompt = userPrompts[userPrompts.length - 1].replace(/\s+/g, ' ').trim();
      if (!DeterministicTaskExtractor.TRIVIAL_PROMPTS.has(lastPrompt.toLowerCase())) {
        immediateNext.push(`Fulfill interrupted user request: "${lastPrompt.slice(0, 240)}"`);
      }
    }
    for (const item of todoPending) {
      if (!immediateNext.includes(item)) {
        immediateNext.push(item);
      }
    }
    if (immediateNext.length === 0) {
      if (gitContext && gitContext.modifiedFiles?.length > 0) {
        immediateNext.push(
          `Verify and complete uncommitted changes in: ${gitContext.modifiedFiles.slice(0, 4).join(', ')}`
        );
      } else {
        immediateNext.push('Review .vicem/BATON.md context and proceed with the next implementation step');
      }
    }

    return {
      goal,
      done: doneItems,
      immediateNext,
      failedAttempts,
      constraints,
      decisions,
      userPrompts,
      assistantMessages,
    };
  }

  static extractTextFromEvent(ev) {
    if (typeof ev.content === 'string') return ev.content;
    if (typeof ev.text === 'string') return ev.text;
    if (typeof ev.payload?.message === 'string') return ev.payload.message;
    if (typeof ev.payload?.text === 'string') return ev.payload.text;
    const msgContent = ev.message?.content || ev.payload?.content || ev.content;
    if (typeof msgContent === 'string') return msgContent;
    if (Array.isArray(msgContent)) {
      return msgContent
        .filter((part) => part && (part.type === 'text' || part.type === 'input_text' || part.type === 'output_text' || typeof part.text === 'string'))
        .map((part) => part.text || '')
        .join('\n');
    }
    return '';
  }

  static extractToolCalls(ev) {
    const calls = [];
    if (Array.isArray(ev.tool_calls)) {
      for (const tc of ev.tool_calls) {
        let parsedArgs = tc.function?.arguments ?? tc.arguments ?? tc.input ?? {};
        if (typeof parsedArgs === 'string') {
          try {
            parsedArgs = JSON.parse(parsedArgs);
          } catch {
            parsedArgs = {};
          }
        }
        calls.push({
          name: tc.function?.name || tc.name || '',
          input: parsedArgs,
          exitCode: tc.exit_code ?? tc.exitCode,
          output: tc.output,
        });
      }
    }
    const msgContent = ev.message?.content || ev.payload?.content || ev.content;
    if (Array.isArray(msgContent)) {
      for (const block of msgContent) {
        if (block && block.type === 'tool_use') {
          calls.push({
            name: block.name || '',
            input: block.input || {},
            exitCode: block.exit_code,
          });
        }
      }
    }
    if (ev.type === 'tool_use' || ev.type === 'function_call') {
      let input = ev.input || ev.arguments || {};
      if (typeof input === 'string') {
        try {
          input = JSON.parse(input);
        } catch {
          input = {};
        }
      }
      calls.push({
        name: ev.name || '',
        input,
        exitCode: ev.exit_code ?? ev.exitCode,
        output: ev.output,
      });
    }
    if (ev.payload?.type === 'function_call' || ev.payload?.type === 'tool_use') {
      let input = ev.payload.input || ev.payload.arguments || {};
      if (typeof input === 'string') {
        try {
          input = JSON.parse(input);
        } catch {
          input = {};
        }
      }
      calls.push({
        name: ev.payload.name || '',
        input,
        exitCode: ev.payload.exit_code ?? ev.payload.exitCode,
        output: ev.payload.output,
      });
    }
    return calls;
  }
}

/**
 * Task 3.3: Project-Scoped Session Harvesters (SRS C-02 / TC-HARV-01, TC-HARV-03)
 */
export class SessionHarvester {
  constructor(projectRoot, env = process.env) {
    this.projectRoot = path.resolve(projectRoot);
    this.env = env;
    this.homeDir = env.HOME || env.USERPROFILE || os.homedir();
  }

  getAgentName() {
    return 'unknown';
  }

  /**
   * Returns the latest modification timestamp (ms) ONLY for sessions bound to `this.projectRoot`.
   * Returns 0 if no session for this project exists.
   */
  async getProjectScopedLatestMtime() {
    return 0;
  }

  async harvestSession() {
    return null;
  }
}

export class ClaudeHarvester extends SessionHarvester {
  getAgentName() {
    return 'claude';
  }

  getProjectSessionDir() {
    const configBase = this.env.CLAUDE_CONFIG_DIR || path.join(this.homeDir, '.claude');
    const encoded = encodeClaudeProjectDir(this.projectRoot);
    return path.join(configBase, 'projects', encoded);
  }

  findSessionFiles() {
    const dir = this.getProjectSessionDir();
    if (!fs.existsSync(dir)) return [];
    try {
      return fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.jsonl'))
        .map((f) => {
          const full = path.join(dir, f);
          const stat = fs.statSync(full);
          return { filePath: full, sessionId: path.basename(f, '.jsonl'), mtimeMs: stat.mtimeMs };
        })
        .sort((a, b) => b.mtimeMs - a.mtimeMs);
    } catch {
      return [];
    }
  }

  async getProjectScopedLatestMtime() {
    const files = this.findSessionFiles();
    return files.length > 0 ? files[0].mtimeMs : 0;
  }

  async harvestSession() {
    const files = this.findSessionFiles();
    if (files.length === 0) return null;
    const latest = files[0];
    const rawEvents = readJsonlTail(latest.filePath, 200);
    return {
      agent: 'claude',
      sessionId: latest.sessionId,
      mtimeMs: latest.mtimeMs,
      rawEvents,
    };
  }
}

export class CodexHarvester extends SessionHarvester {
  getAgentName() {
    return 'codex';
  }

  getCodexHome() {
    return this.env.CODEX_HOME || path.join(this.homeDir, '.codex');
  }

  findMatchingJsonlSessions() {
    const sessionsDir = path.join(this.getCodexHome(), 'sessions');
    if (!fs.existsSync(sessionsDir)) return [];
    const results = [];

    const walk = (dir, depth = 0) => {
      if (depth > 4) return;
      let entries = [];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const e of entries) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) {
          walk(full, depth + 1);
        } else if (e.isFile() && e.name.endsWith('.jsonl')) {
          try {
            const stat = fs.statSync(full);
            const headEvents = readJsonlHead(full, 10);
            // Project-scoped check: verify session belongs to this.projectRoot using fast 64KB head read
            const matchesCwd = headEvents.some(
              (ev) =>
                ev.cwd === this.projectRoot ||
                ev.payload?.cwd === this.projectRoot ||
                ev.projectRoot === this.projectRoot
            );
            if (matchesCwd) {
              results.push({
                filePath: full,
                sessionId: path.basename(full, '.jsonl'),
                mtimeMs: stat.mtimeMs,
              });
            }
          } catch {
            // Skip unreadable
          }
        }
      }
    };

    walk(sessionsDir, 0);
    return results.sort((a, b) => b.mtimeMs - a.mtimeMs);
  }

  async getProjectScopedLatestMtime() {
    const jsonlMatches = this.findMatchingJsonlSessions();
    if (jsonlMatches.length > 0) return jsonlMatches[0].mtimeMs;

    const sqlitePath = path.join(this.getCodexHome(), 'state_5.sqlite');
    if (fs.existsSync(sqlitePath)) {
      const mtime = await readWalDatabaseSnapshot(sqlitePath, (db) => {
        try {
          const row = db
            .prepare(`SELECT updated_at FROM threads WHERE cwd = ? ORDER BY updated_at DESC LIMIT 1`)
            .get(this.projectRoot);
          if (row && row.updated_at) {
            return typeof row.updated_at === 'number'
              ? row.updated_at < 1e12
                ? row.updated_at * 1000
                : row.updated_at
              : new Date(row.updated_at).getTime();
          }
        } catch {
          // Table schema may differ
        }
        return 0;
      });
      if (mtime) return mtime;
    }
    return 0;
  }

  async harvestSession() {
    const jsonlMatches = this.findMatchingJsonlSessions();
    if (jsonlMatches.length > 0) {
      const latest = jsonlMatches[0];
      return {
        agent: 'codex',
        sessionId: latest.sessionId,
        mtimeMs: latest.mtimeMs,
        rawEvents: readJsonlTail(latest.filePath, 200),
      };
    }
    const sqlitePath = path.join(this.getCodexHome(), 'state_5.sqlite');
    if (fs.existsSync(sqlitePath)) {
      const sqliteSession = await readWalDatabaseSnapshot(sqlitePath, (db) => {
        try {
          const row = db
            .prepare(`SELECT id, title, updated_at FROM threads WHERE cwd = ? ORDER BY updated_at DESC LIMIT 1`)
            .get(this.projectRoot);
          if (row) {
            const mtimeMs =
              typeof row.updated_at === 'number'
                ? row.updated_at < 1e12
                  ? row.updated_at * 1000
                  : row.updated_at
                : new Date(row.updated_at || Date.now()).getTime();
            return {
              agent: 'codex',
              sessionId: String(row.id || 'codex-sqlite'),
              mtimeMs,
              rawEvents: row.title ? [{ role: 'user', content: String(row.title) }] : [],
            };
          }
        } catch {
          // Table schema may differ
        }
        return null;
      });
      if (sqliteSession) return sqliteSession;
    }
    return null;
  }
}

export class GeminiHarvester extends SessionHarvester {
  getAgentName() {
    return 'gemini';
  }

  getChatsDir() {
    const geminiHome = this.env.GEMINI_CLI_HOME || path.join(this.homeDir, '.gemini');
    const hash = getGeminiProjectHash(this.projectRoot);
    return path.join(geminiHome, 'tmp', hash, 'chats');
  }

  findSessionFiles() {
    const dir = this.getChatsDir();
    if (!fs.existsSync(dir)) return [];
    try {
      return fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.jsonl') || f.endsWith('.json'))
        .map((f) => {
          const full = path.join(dir, f);
          const stat = fs.statSync(full);
          return { filePath: full, sessionId: path.basename(f, path.extname(f)), mtimeMs: stat.mtimeMs };
        })
        .sort((a, b) => b.mtimeMs - a.mtimeMs);
    } catch {
      return [];
    }
  }

  async getProjectScopedLatestMtime() {
    const files = this.findSessionFiles();
    return files.length > 0 ? files[0].mtimeMs : 0;
  }

  async harvestSession() {
    const files = this.findSessionFiles();
    if (files.length === 0) return null;
    const latest = files[0];
    let rawEvents = [];
    if (latest.filePath.endsWith('.jsonl')) {
      rawEvents = readJsonlTail(latest.filePath, 200);
    } else {
      try {
        const parsed = JSON.parse(fs.readFileSync(latest.filePath, 'utf8'));
        rawEvents = Array.isArray(parsed?.messages) ? parsed.messages : Array.isArray(parsed) ? parsed : [];
      } catch {
        rawEvents = [];
      }
    }
    return {
      agent: 'gemini',
      sessionId: latest.sessionId,
      mtimeMs: latest.mtimeMs,
      rawEvents,
    };
  }
}

export class AiderHarvester extends SessionHarvester {
  getAgentName() {
    return 'aider';
  }

  getHistoryPath() {
    return path.join(this.projectRoot, '.aider.chat.history.md');
  }

  async getProjectScopedLatestMtime() {
    const p = this.getHistoryPath();
    if (!fs.existsSync(p)) return 0;
    try {
      return fs.statSync(p).mtimeMs;
    } catch {
      return 0;
    }
  }

  async harvestSession() {
    const p = this.getHistoryPath();
    if (!fs.existsSync(p)) return null;
    const text = fs.readFileSync(p, 'utf8');
    const stat = fs.statSync(p);
    const userPrompts = [];
    for (const m of text.matchAll(/^####\s+(.+)$/gm)) {
      userPrompts.push({ role: 'user', content: m[1].trim() });
    }
    return {
      agent: 'aider',
      sessionId: 'aider-history',
      mtimeMs: stat.mtimeMs,
      rawEvents: userPrompts,
    };
  }
}

export class AntigravityHarvester extends SessionHarvester {
  getAgentName() {
    return 'antigravity';
  }

  getBrainDir() {
    return this.env.ANTIGRAVITY_BRAIN_DIR || path.join(this.homeDir, '.gemini', 'antigravity', 'brain');
  }

  findMatchingTranscripts() {
    const brainDir = this.getBrainDir();
    if (!fs.existsSync(brainDir)) return [];
    const matches = [];
    const targetUri = `file://${this.projectRoot}`;

    try {
      const entries = fs.readdirSync(brainDir, { withFileTypes: true }).slice(0, 60);
      for (const e of entries) {
        if (!e.isDirectory()) continue;
        const transcriptPath = path.join(brainDir, e.name, '.system_generated', 'logs', 'transcript.jsonl');
        if (!fs.existsSync(transcriptPath)) continue;
        try {
          const stat = fs.statSync(transcriptPath);
          const headEvents = readJsonlHead(transcriptPath, 15, 48 * 1024);
          const headRaw = JSON.stringify(headEvents);
          if (matchesProjectPathBoundary(headRaw, this.projectRoot)) {
            matches.push({
              filePath: transcriptPath,
              sessionId: e.name,
              mtimeMs: stat.mtimeMs,
            });
          }
        } catch {
          // Ignore unreadable
        }
      }
    } catch {
      return [];
    }
    return matches.sort((a, b) => b.mtimeMs - a.mtimeMs);
  }

  async getProjectScopedLatestMtime() {
    const matches = this.findMatchingTranscripts();
    return matches.length > 0 ? matches[0].mtimeMs : 0;
  }

  async harvestSession() {
    const matches = this.findMatchingTranscripts();
    if (matches.length === 0) return null;
    const latest = matches[0];
    const tailEvents = readJsonlTail(latest.filePath, 120);
    const normalized = [];
    for (const ev of tailEvents) {
      if (ev.type === 'USER_INPUT' && ev.content) {
        normalized.push({ role: 'user', content: String(ev.content) });
      } else if (ev.type === 'PLANNER_RESPONSE' && ev.content) {
        normalized.push({ role: 'assistant', content: String(ev.content) });
      } else if (ev.role) {
        normalized.push(ev);
      }
    }
    return {
      agent: 'antigravity',
      sessionId: latest.sessionId,
      mtimeMs: latest.mtimeMs,
      rawEvents: normalized,
    };
  }
}

export class CursorHarvester extends SessionHarvester {
  getAgentName() {
    return 'cursor';
  }

  getWorkspaceStorageDir() {
    if (this.env.CURSOR_WORKSPACE_STORAGE_DIR) return this.env.CURSOR_WORKSPACE_STORAGE_DIR;
    if (process.platform === 'darwin') {
      return path.join(this.homeDir, 'Library', 'Application Support', 'Cursor', 'User', 'workspaceStorage');
    }
    if (process.platform === 'win32') {
      const appData = this.env.APPDATA || path.join(this.homeDir, 'AppData', 'Roaming');
      return path.join(appData, 'Cursor', 'User', 'workspaceStorage');
    }
    return path.join(this.homeDir, '.config', 'Cursor', 'User', 'workspaceStorage');
  }

  findMatchingWorkspaceDb() {
    const baseDir = this.getWorkspaceStorageDir();
    const targetUri = `file://${this.projectRoot}`;

    try {
      if (!fs.existsSync(baseDir)) return null;
      const dirs = fs.readdirSync(baseDir, { withFileTypes: true }).slice(0, 80);
      for (const d of dirs) {
        if (!d.isDirectory()) continue;
        const wsJsonPath = path.join(baseDir, d.name, 'workspace.json');
        if (!fs.existsSync(wsJsonPath)) continue;
        try {
          const wsData = JSON.parse(fs.readFileSync(wsJsonPath, 'utf8'));
          const folder = String(wsData.folder || '');
          const decodedFolder = decodeURIComponent(folder);
          if (
            folder === targetUri ||
            decodedFolder === targetUri ||
            matchesProjectPathBoundary(decodedFolder, this.projectRoot)
          ) {
            const dbPath = path.join(baseDir, d.name, 'state.vscdb');
            if (fs.existsSync(dbPath)) {
              const stat = fs.statSync(dbPath);
              return { dbPath, workspaceId: d.name, mtimeMs: stat.mtimeMs, size: stat.size };
            }
          }
        } catch {
          // Ignore malformed workspace.json
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  /**
   * Fix 9-A: Two-Phase Metadata Pre-Check (< 2ms). NEVER copies or opens SQLite during autoDetectSource!
   */
  async getProjectScopedLatestMtime() {
    const match = this.findMatchingWorkspaceDb();
    return match ? match.mtimeMs : 0;
  }

  async harvestSession() {
    const match = this.findMatchingWorkspaceDb();
    if (!match) return null;

    const queryPrompts = (db) => {
      const events = [];
      try {
        const rows = db
          .prepare(
            `SELECT key, value FROM ItemTable WHERE key IN ('aiService.prompts', 'workbench.panel.aichat.view.aichat.chatdata') LIMIT 5`
          )
          .all();
        for (const r of rows) {
          try {
            const parsed = JSON.parse(r.value);
            if (Array.isArray(parsed)) {
              for (const item of parsed.slice(-30)) {
                const text = item?.text || item?.prompt || item?.content;
                if (typeof text === 'string' && text.trim()) {
                  events.push({ role: 'user', content: text.trim() });
                }
              }
            } else if (parsed?.tabs && Array.isArray(parsed.tabs)) {
              for (const tab of parsed.tabs.slice(-2)) {
                for (const bubble of tab.bubbles || []) {
                  const role = bubble.type === 'user' ? 'user' : 'assistant';
                  const text = bubble.text || bubble.rawText || '';
                  if (text) events.push({ role, content: String(text) });
                }
              }
            }
          } catch {
            // Ignore malformed JSON value
          }
        }
      } catch {
        // Table schema may differ
      }
      return events;
    };

    let rawEvents = [];
    // Fix 9-A: Only snapshot if DB <= 32MB; for > 32MB DBs, query read-only in-place with 0-byte copy
    if (match.size <= 32 * 1024 * 1024) {
      rawEvents = (await readWalDatabaseSnapshot(match.dbPath, queryPrompts)) || [];
    } else {
      try {
        const { DatabaseSync } = await import('node:sqlite');
        const db = new DatabaseSync(match.dbPath, { readOnly: true });
        try {
          rawEvents = queryPrompts(db);
        } finally {
          db.close();
        }
      } catch {
        rawEvents = [];
      }
    }

    return {
      agent: 'cursor',
      sessionId: `cursor-${match.workspaceId}`,
      mtimeMs: match.mtimeMs,
      rawEvents,
    };
  }
}

export class VSCodeCopilotHarvester extends SessionHarvester {
  getAgentName() {
    return 'vscode';
  }

  getWorkspaceStorageDir() {
    if (this.env.VSCODE_WORKSPACE_STORAGE_DIR) return this.env.VSCODE_WORKSPACE_STORAGE_DIR;
    if (process.platform === 'darwin') {
      return path.join(this.homeDir, 'Library', 'Application Support', 'Code', 'User', 'workspaceStorage');
    }
    if (process.platform === 'win32') {
      const appData = this.env.APPDATA || path.join(this.homeDir, 'AppData', 'Roaming');
      return path.join(appData, 'Code', 'User', 'workspaceStorage');
    }
    return path.join(this.homeDir, '.config', 'Code', 'User', 'workspaceStorage');
  }

  findLatestChatSessionFile() {
    const baseDir = this.getWorkspaceStorageDir();
    const targetUri = `file://${this.projectRoot}`;

    try {
      if (!fs.existsSync(baseDir)) return null;
      const dirs = fs.readdirSync(baseDir, { withFileTypes: true }).slice(0, 80);
      for (const d of dirs) {
        if (!d.isDirectory()) continue;
        const wsJsonPath = path.join(baseDir, d.name, 'workspace.json');
        if (!fs.existsSync(wsJsonPath)) continue;
        try {
          const wsData = JSON.parse(fs.readFileSync(wsJsonPath, 'utf8'));
          const decodedFolder = decodeURIComponent(String(wsData.folder || ''));
          if (decodedFolder === targetUri || matchesProjectPathBoundary(decodedFolder, this.projectRoot)) {
            const chatDir = path.join(baseDir, d.name, 'chatSessions');
            if (!fs.existsSync(chatDir)) continue;
            const files = fs
              .readdirSync(chatDir)
              .filter((f) => f.endsWith('.json') || f.endsWith('.jsonl'))
              .map((f) => {
                const full = path.join(chatDir, f);
                return { filePath: full, sessionId: path.basename(f, path.extname(f)), mtimeMs: fs.statSync(full).mtimeMs };
              })
              .sort((a, b) => b.mtimeMs - a.mtimeMs);
            if (files.length > 0) return files[0];
          }
        } catch {
          // Ignore
        }
      }
    } catch {
      return null;
    }
    return null;
  }

  async getProjectScopedLatestMtime() {
    const match = this.findLatestChatSessionFile();
    return match ? match.mtimeMs : 0;
  }

  async harvestSession() {
    const match = this.findLatestChatSessionFile();
    if (!match) return null;
    const events = [];
    try {
      if (match.filePath.endsWith('.jsonl')) {
        const lines = readJsonlTail(match.filePath, 100);
        for (const row of lines) {
          const msg = row?.message?.text || row?.message || row?.content || row?.prompt;
          if (typeof msg === 'string' && msg.trim()) {
            events.push({ role: row?.role || 'user', content: msg.trim() });
          }
        }
      } else {
        const raw = JSON.parse(fs.readFileSync(match.filePath, 'utf8'));
        const requests = raw.requests || [];
        for (const req of requests.slice(-30)) {
          const msg = req?.message?.text || req?.message;
          if (typeof msg === 'string' && msg.trim()) {
            events.push({ role: 'user', content: msg.trim() });
          }
        }
      }
    } catch {
      // Ignore
    }
    return {
      agent: 'vscode',
      sessionId: match.sessionId,
      mtimeMs: match.mtimeMs,
      rawEvents: events,
    };
  }
}

export class ClineHarvester extends SessionHarvester {
  getAgentName() {
    return 'cline';
  }

  getTasksDir() {
    if (this.env.CLINE_TASKS_DIR) return this.env.CLINE_TASKS_DIR;
    if (process.platform === 'darwin') {
      return path.join(
        this.homeDir,
        'Library',
        'Application Support',
        'Code',
        'User',
        'globalStorage',
        'saoudrizwan.claude-dev',
        'tasks'
      );
    }
    if (process.platform === 'win32') {
      const appData = this.env.APPDATA || path.join(this.homeDir, 'AppData', 'Roaming');
      return path.join(appData, 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'tasks');
    }
    return path.join(this.homeDir, '.config', 'Code', 'User', 'globalStorage', 'saoudrizwan.claude-dev', 'tasks');
  }

  findMatchingTask() {
    const tasksDir = this.getTasksDir();
    const matches = [];
    try {
      if (!fs.existsSync(tasksDir)) return null;
      const dirs = fs.readdirSync(tasksDir, { withFileTypes: true }).slice(0, 50);
      for (const d of dirs) {
        if (!d.isDirectory()) continue;
        const uiMsgPath = path.join(tasksDir, d.name, 'ui_messages.json');
        if (!fs.existsSync(uiMsgPath)) continue;
        try {
          const stat = fs.statSync(uiMsgPath);
          const headSlice = fs.readFileSync(uiMsgPath, 'utf8').slice(0, 16384);
          if (matchesProjectPathBoundary(headSlice, this.projectRoot)) {
            matches.push({ filePath: uiMsgPath, sessionId: d.name, mtimeMs: stat.mtimeMs });
          }
        } catch {
          // Ignore
        }
      }
    } catch {
      return null;
    }
    matches.sort((a, b) => b.mtimeMs - a.mtimeMs);
    return matches[0] || null;
  }

  async getProjectScopedLatestMtime() {
    const match = this.findMatchingTask();
    return match ? match.mtimeMs : 0;
  }

  async harvestSession() {
    const match = this.findMatchingTask();
    if (!match) return null;
    const events = [];
    try {
      const arr = JSON.parse(fs.readFileSync(match.filePath, 'utf8'));
      if (Array.isArray(arr)) {
        for (const item of arr.slice(-40)) {
          if (item.say === 'user_feedback' || item.say === 'text') {
            events.push({ role: 'user', content: String(item.text || '') });
          }
        }
      }
    } catch {
      // Ignore
    }
    return {
      agent: 'cline',
      sessionId: match.sessionId,
      mtimeMs: match.mtimeMs,
      rawEvents: events,
    };
  }
}

export class OpenCodeHarvester extends SessionHarvester {
  getAgentName() {
    return 'opencode';
  }

  getDbPath() {
    const dataDir =
      this.env.OPENCODE_DATA_DIR || path.join(this.homeDir, '.local', 'share', 'opencode');
    return path.join(dataDir, 'opencode.db');
  }

  async getProjectScopedLatestMtime() {
    const dbPath = this.getDbPath();
    if (!fs.existsSync(dbPath)) return 0;
    try {
      const stat = fs.statSync(dbPath);
      if (stat.size > 32 * 1024 * 1024) return 0;
      const mtime = await readWalDatabaseSnapshot(dbPath, (db) => {
        try {
          const row = db
            .prepare(`SELECT updated_at FROM session WHERE directory = ? ORDER BY updated_at DESC LIMIT 1`)
            .get(this.projectRoot);
          if (row && row.updated_at) {
            return typeof row.updated_at === 'number'
              ? row.updated_at < 1e12
                ? row.updated_at * 1000
                : row.updated_at
              : new Date(row.updated_at).getTime();
          }
        } catch {
          return 0;
        }
        return 0;
      });
      return mtime || 0;
    } catch {
      return 0;
    }
  }

  async harvestSession() {
    const dbPath = this.getDbPath();
    if (!fs.existsSync(dbPath)) return null;
    const res = await readWalDatabaseSnapshot(dbPath, (db) => {
      try {
        const sess = db
          .prepare(`SELECT id, title, updated_at FROM session WHERE directory = ? ORDER BY updated_at DESC LIMIT 1`)
          .get(this.projectRoot);
        if (!sess) return null;
        const events = [{ role: 'user', content: String(sess.title || '') }];
        return {
          agent: 'opencode',
          sessionId: String(sess.id),
          mtimeMs: Date.now(),
          rawEvents: events,
        };
      } catch {
        return null;
      }
    });
    return res;
  }
}

export class WebExportHarvester {
  static parseExportJson(jsonText) {
    if (jsonText == null) return [];
    let data;
    try {
      data = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
    } catch {
      return [];
    }
    if (!data || typeof data !== 'object') return [];
    const events = [];

    // 1. ChatGPT conversations.json export format (mapping tree)
    const conv = Array.isArray(data) ? data[0] : data;
    if (conv && conv.mapping && typeof conv.mapping === 'object') {
      const nodes = Object.values(conv.mapping);
      for (const node of nodes) {
        const msg = node?.message;
        if (!msg || !msg.author) continue;
        const role = msg.author.role;
        const parts = msg.content?.parts || [];
        const text = parts.filter((p) => typeof p === 'string').join('\n');
        if (text && (role === 'user' || role === 'assistant')) {
          events.push({ role, content: text });
        }
      }
      return events;
    }

    // 2. Claude.ai export format (chat_messages array)
    if (conv && Array.isArray(conv.chat_messages)) {
      for (const msg of conv.chat_messages) {
        const role = msg.sender === 'human' ? 'user' : 'assistant';
        const text =
          typeof msg.text === 'string'
            ? msg.text
            : Array.isArray(msg.content)
              ? msg.content.map((c) => c.text || '').join('\n')
              : '';
        if (text) events.push({ role, content: text });
      }
      return events;
    }

    // 3. Generic messages array
    if (Array.isArray(conv?.messages)) {
      return conv.messages;
    }
    return events;
  }
}

/**
 * Task 3.5: Length-Adaptive Fuzzy Target Matcher (SRS C-14, UX-03 / TC-UX-01)
 */
export class FuzzyTargetMatcher {
  static CANONICAL_TARGETS = [
    'codex', 'claude', 'gemini', 'antigravity', 'vscode', 'cursor',
    'windsurf', 'cline', 'aider', 'opencode', 'goose', 'web', 'self',
  ];

  static ALIAS_MAP = new Map([
    ['cdx', 'codex'], ['cx', 'codex'], ['openai', 'codex'],
    ['cld', 'claude'], ['cc', 'claude'], ['anthropic', 'claude'],
    ['agy', 'antigravity'], ['anti', 'antigravity'], ['ide', 'antigravity'], ['gui', 'antigravity'],
    ['vsc', 'vscode'], ['code', 'vscode'], ['copilot', 'vscode'],
    ['cur', 'cursor'], ['ws', 'windsurf'], ['wind', 'windsurf'],
    ['gem', 'gemini'], ['chat', 'web'], ['chatgpt', 'web'], ['browser', 'web'],
  ]);

  static levenshtein(a, b) {
    const s = String(a).toLowerCase();
    const t = String(b).toLowerCase();
    const m = s.length;
    const n = t.length;
    const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
    for (let i = 0; i <= m; i++) dp[i][0] = i;
    for (let j = 0; j <= n; j++) dp[0][j] = j;

    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        const cost = s[i - 1] === t[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      }
    }
    return dp[m][n];
  }

  /**
   * Matches raw input to a canonical target name using length-adaptive edit distance:
   * - Input length <= 4: Only exact match, explicit ALIAS_MAP, or edit distance <= 1 (against targets >= 4 chars) is allowed.
   *   Prevents 3-letter words like 'cat', 'git', 'foo' from falsely matching 'web'.
   * - Input length >= 5: Edit distance <= 2 is allowed (e.g. 'claud' -> 'claude', 'codexx' -> 'codex', 'windsrff' -> 'windsurf').
   */
  static match(rawInput, candidates = FuzzyTargetMatcher.CANONICAL_TARGETS) {
    if (!rawInput || typeof rawInput !== 'string') {
      return { matched: null, distance: Infinity, via: 'none' };
    }
    const clean = rawInput.trim().toLowerCase();
    if (!clean) {
      return { matched: null, distance: Infinity, via: 'none' };
    }

    // 1. Exact match
    if (candidates.includes(clean)) {
      return { matched: clean, distance: 0, via: 'exact' };
    }

    // 2. Explicit Alias Map
    if (FuzzyTargetMatcher.ALIAS_MAP.has(clean)) {
      const aliasTarget = FuzzyTargetMatcher.ALIAS_MAP.get(clean);
      if (candidates.includes(aliasTarget)) {
        return { matched: aliasTarget, distance: 0, via: 'alias' };
      }
    }

    // 3. Length-adaptive Levenshtein fuzzy match
    const maxAllowedDistance = clean.length <= 4 ? 1 : 2;
    let bestTarget = null;
    let bestDist = Infinity;

    for (const candidate of candidates) {
      // Do not fuzzy-match short 3-4 letter inputs against 3-letter targets like 'web'
      if (clean.length <= 4 && candidate.length <= 3) continue;
      const dist = FuzzyTargetMatcher.levenshtein(clean, candidate);
      if (dist <= maxAllowedDistance && dist < bestDist) {
        bestDist = dist;
        bestTarget = candidate;
      }
    }

    if (bestTarget) {
      return { matched: bestTarget, distance: bestDist, via: 'fuzzy' };
    }
    return { matched: null, distance: Infinity, via: 'none' };
  }
}

/**
 * Task 3.5: SmartInferenceEngine with Project-Scoped cwd Isolation (SRS C-14 / TC-INFER-01, TC-INFER-02)
 */
export class SmartInferenceEngine {
  static createHarvesters(projectRoot, env = process.env) {
    return [
      new ClaudeHarvester(projectRoot, env),
      new CodexHarvester(projectRoot, env),
      new GeminiHarvester(projectRoot, env),
      new AiderHarvester(projectRoot, env),
      new AntigravityHarvester(projectRoot, env),
      new CursorHarvester(projectRoot, env),
      new VSCodeCopilotHarvester(projectRoot, env),
      new ClineHarvester(projectRoot, env),
      new OpenCodeHarvester(projectRoot, env),
    ];
  }

  /**
   * Auto-detects the most recently active source agent strictly scoped to `projectRoot` (cwd).
   * Prevents cross-project session bleed from other open terminals or background IDEs.
   */
  static async autoDetectSource(projectRoot, env = process.env) {
    const harvesters = SmartInferenceEngine.createHarvesters(projectRoot, env);
    let bestAgent = null;
    let bestMtime = 0;
    let bestHarvester = null;

    for (const h of harvesters) {
      let mtime = 0;
      try {
        mtime = await h.getProjectScopedLatestMtime();
      } catch {
        continue;
      }
      if (mtime > bestMtime) {
        bestMtime = mtime;
        bestAgent = h.getAgentName();
        bestHarvester = h;
      }
    }

    return {
      agent: bestAgent || 'git',
      mtimeMs: bestMtime,
      harvester: bestHarvester,
    };
  }

  static resolveTarget(rawTargetArg, installedAgents = FuzzyTargetMatcher.CANONICAL_TARGETS) {
    return FuzzyTargetMatcher.match(rawTargetArg, installedAgents);
  }

  static getPreviousSource(projectRoot) {
    const batonJsonPath = path.join(projectRoot, '.vicem', 'baton.json');
    if (fs.existsSync(batonJsonPath)) {
      try {
        const data = JSON.parse(fs.readFileSync(batonJsonPath, 'utf8'));
        if (data?.source?.agent) {
          return {
            agent: data.source.agent,
            sessionId: data.source.sessionId || null,
            previousTarget: data.target?.agent || null,
            mountedRuleFile: data.target?.mountedRuleFile || null,
          };
        }
      } catch {
        // Ignore malformed baton.json
      }
    }
    return null;
  }

  static recommendNextTarget(sourceAgent, installedAgents = ['codex', 'claude', 'antigravity', 'web', 'self']) {
    const fallbackOrder = ['codex', 'claude', 'antigravity', 'gemini', 'web', 'self'];
    for (const candidate of fallbackOrder) {
      if (candidate !== sourceAgent && installedAgents.includes(candidate)) {
        return candidate;
      }
    }
    return 'codex';
  }
}
