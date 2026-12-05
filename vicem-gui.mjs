#!/usr/bin/env node
/**
 * Vicem Desktop Command Center (v17 - Gamified Tactical Context Relay & Diet Cockpit)
 * - Default Auto-Open ON: clicking "Hand off ->" actually launches the target agent on macOS:
 *   - Claude Code / OpenAI Codex: generates an executable `.vicem/launch-<agent>.command` with full
 *     binary path (`~/.local/bin/claude` or `~/.local/bin/codex`), `cd`s into the workspace, passes
 *     the initial Baton prompt, and opens it natively in Terminal.app (`open -a Terminal ...`).
 *   - Antigravity / VS Code: opens the project directory directly in `/Applications/Antigravity.app`
 *     or `/Applications/Visual Studio Code.app`.
 *   - Web Chat: copies Baton to clipboard and opens `https://chatgpt.com/?q=...`.
 * - Live 5-Step Handoff Verification Panel: proves every background step (file size on disk,
 *   mounted rule file verification, real `pbpaste` clipboard byte check, and process launch status)
 *   with a live collapsible preview of the actual `.vicem/BATON.md` content.
 */

import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  VICEM_VERSION,
  AtomicFs,
  HandoffService,
  NoiseGate,
  matchesProjectPathBoundary,
  DoctorDiagnostics,
  SmartInferenceEngine,
  GitCollector,
  DeterministicTaskExtractor,
  BatonIaBuilder,
  RuleMountAdapter,
  ClipboardAdapter,
  DietLedger,
  CodeSkeletonizer,
  SecretRedactor,
  StalenessDriftGuard,
  TokenEstimator,
  VicemApp,
} from './vicem.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_PROJECT_ROOT =
  process.env.VICEM_PROJECT_ROOT && fs.existsSync(process.env.VICEM_PROJECT_ROOT)
    ? path.resolve(process.env.VICEM_PROJECT_ROOT)
    : fs.existsSync(path.join(process.cwd(), '.git'))
    ? process.cwd()
    : path.basename(__dirname) === 'prototype'
    ? path.resolve(__dirname, '..')
    : __dirname;

const LOGO_DARK_PATH =
  [
    path.resolve(__dirname, 'assets', 'logo-dark-transparent.png'),
    path.resolve(__dirname, 'release', 'assets', 'logo-dark-transparent.png'),
    path.resolve(__dirname, 'logo-dark-transparent.png'),
    path.resolve(__dirname, '..', 'assets', 'logo-dark-transparent.png'),
  ].find((p) => fs.existsSync(p)) || path.resolve(__dirname, 'assets', 'logo-dark-transparent.png');

const LOGO_LIGHT_PATH =
  [
    path.resolve(__dirname, 'assets', 'logo-light-transparent.png'),
    path.resolve(__dirname, 'release', 'assets', 'logo-light-transparent.png'),
    path.resolve(__dirname, 'logo-light-transparent.png'),
    path.resolve(__dirname, '..', 'assets', 'logo-light-transparent.png'),
  ].find((p) => fs.existsSync(p)) || path.resolve(__dirname, 'assets', 'logo-light-transparent.png');

export function shortenHome(fullPath, home) {
  if (!fullPath) return '-';
  if (home && fullPath.startsWith(home)) {
    return '~' + fullPath.slice(home.length);
  }
  return fullPath;
}

export function formatAgo(mtimeMs) {
  if (!mtimeMs) return '-';
  const diffSec = Math.max(1, Math.floor((Date.now() - mtimeMs) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}

export function formatResetShort(resetEpochSec) {
  if (!resetEpochSec) return '';
  const diffSec = Math.max(0, Math.floor(resetEpochSec - Date.now() / 1000));
  if (diffSec <= 0) return 'Resets now';
  const d = Math.floor(diffSec / 86400);
  const h = Math.floor((diffSec % 86400) / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  if (d > 0) return `Resets in ${d}d ${h}h`;
  if (h > 0) return `Resets in ${h}h ${m}m`;
  return `Resets in ${m}m`;
}

export function shellQuote(value) {
  return "'" + String(value ?? '').replaceAll("'", "'\"'\"'") + "'";
}

export function readHeadAndTailUtf8(filePath, headBytes = 24576, tailBytes = 98304) {
  try {
    const st = fs.statSync(filePath);
    if (st.size <= headBytes + tailBytes) {
      return fs.readFileSync(filePath, 'utf8');
    }
    const fd = fs.openSync(filePath, 'r');
    try {
      const headBuf = Buffer.alloc(headBytes);
      const tailBuf = Buffer.alloc(tailBytes);
      fs.readSync(fd, headBuf, 0, headBytes, 0);
      fs.readSync(fd, tailBuf, 0, tailBytes, st.size - tailBytes);
      return headBuf.toString('utf8') + '\n' + tailBuf.toString('utf8');
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return '';
  }
}

export function getIdeUserDir(ideName, home) {
  if (process.platform === 'darwin') {
    return path.join(home, 'Library', 'Application Support', ideName, 'User');
  }
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    return path.join(appData, ideName, 'User');
  }
  const configHome = process.env.XDG_CONFIG_HOME || path.join(home, '.config');
  return path.join(configHome, ideName, 'User');
}

function readClipboardCrossPlatform() {
  try {
    if (process.platform === 'darwin') {
      return execSync('pbpaste', { encoding: 'utf8', timeout: 1200 });
    }
    if (process.platform === 'win32') {
      return execSync('powershell -NoProfile -Command Get-Clipboard', {
        encoding: 'utf8',
        timeout: 1500,
      });
    }
    for (const cmd of ['wl-paste -n', 'xclip -o -selection clipboard', 'xsel -ob']) {
      try {
        return execSync(cmd, { encoding: 'utf8', timeout: 1000, stdio: ['ignore', 'pipe', 'ignore'] });
      } catch {}
    }
  } catch {}
  return '';
}

function openExternalCrossPlatform(urlOrPath, macAppPath = null) {
  if (process.platform === 'darwin') {
    const args = macAppPath ? ['-a', macAppPath, urlOrPath] : [urlOrPath];
    return spawnSync('open', args, { encoding: 'utf8' });
  }
  if (process.platform === 'win32') {
    return spawnSync('cmd', ['/c', 'start', '""', urlOrPath], {
      encoding: 'utf8',
      windowsHide: true,
    });
  }
  return spawnSync('xdg-open', [urlOrPath], { encoding: 'utf8' });
}

const binaryCache = new Map();

export function resolveAgentBinary(agentId, home) {
  if (binaryCache.has(agentId)) return binaryCache.get(agentId);
  const found = resolveAgentBinaryUncached(agentId, home);
  binaryCache.set(agentId, found);
  return found;
}

export function resolveAgentBinaryUncached(agentId, home) {
  const isWin = process.platform === 'win32';
  const exts = isWin ? ['.exe', '.cmd', '.bat', ''] : [''];

  for (const ext of exts) {
    const localBin = path.join(home, '.local', 'bin', agentId + ext);
    if (fs.existsSync(localBin)) return localBin;
  }

  if (process.platform === 'darwin') {
    if (agentId === 'claude') {
      const appSupport = path.join(home, 'Library', 'Application Support', 'Claude', 'claude-code');
      if (fs.existsSync(appSupport)) {
        for (const ver of fs.readdirSync(appSupport)) {
          const p = path.join(appSupport, ver);
          if (fs.statSync(p).isDirectory()) {
            for (const sub of fs.readdirSync(p)) {
              const bin = path.join(p, sub, 'claude.app', 'Contents', 'MacOS', 'claude');
              if (fs.existsSync(bin)) return bin;
            }
          }
        }
      }
    }
    if (agentId === 'codex') {
      const codexAppBin = '/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex';
      if (fs.existsSync(codexAppBin)) return codexAppBin;
    }
    if (agentId === 'cursor') {
      const p = '/Applications/Cursor.app/Contents/Resources/app/bin/cursor';
      if (fs.existsSync(p)) return p;
    }
    if (agentId === 'windsurf') {
      const p = '/Applications/Windsurf.app/Contents/Resources/app/bin/windsurf';
      if (fs.existsSync(p)) return p;
    }
    if (agentId === 'vscode') {
      const p = '/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code';
      if (fs.existsSync(p)) return p;
    }
  }

  if (isWin) {
    const binName = agentId === 'vscode' ? 'code' : agentId;
    try {
      const found = execSync(`where ${binName}`, {
        encoding: 'utf8',
        timeout: 2500,
        stdio: ['ignore', 'pipe', 'ignore'],
      })
        .trim()
        .split(/\r?\n/)[0];
      if (found && fs.existsSync(found)) return found;
    } catch {}
    return null;
  }

  // Fast zero-spawn Unix/macOS PATH + standard bin lookup
  const binName = agentId === 'vscode' ? 'code' : agentId === 'antigravity' ? 'agy' : agentId;
  const searchDirs = [
    path.join(home, '.local', 'bin'),
    '/opt/homebrew/bin',
    '/usr/local/bin',
    '/usr/bin',
    ...(process.env.PATH || '').split(path.delimiter),
  ];
  for (const dir of searchDirs) {
    if (!dir) continue;
    const candidate = path.join(dir, binName);
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
    } catch {}
  }
  return null;
}

export function isPidAlive(pid) {
  if (!pid || typeof pid !== 'number' || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (e) {
    return e.code === 'EPERM';
  }
}

/**
 * Polls the status file written by the launcher script until the agent reports in or we time out.
 */
async function waitForLaunchStatus(statusPath, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (fs.existsSync(statusPath)) {
      try {
        const status = JSON.parse(fs.readFileSync(statusPath, 'utf8'));
        if (status.state === 'started') {
          await new Promise((r) => setTimeout(r, 1500));
          return { ...status, alive: isPidAlive(status.pid) };
        }
        return status;
      } catch {}
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return { state: 'timeout' };
}

function detectRunningProcesses() {
  const result = {
    antigravity: false,
    claude: false,
    codex: false,
    cursor: false,
    vscode: false,
    gemini: false,
    windsurf: false,
    cline: false,
    opencode: false,
    aider: false,
    goose: false,
  };
  try {
    if (process.platform === 'win32') {
      const out = execSync('tasklist /FO CSV /NH', { encoding: 'utf8', timeout: 1500 });
      if (/Antigravity/i.test(out)) result.antigravity = true;
      if (/claude\.exe/i.test(out)) result.claude = true;
      if (/codex\.exe/i.test(out)) result.codex = true;
      if (/Cursor\.exe/i.test(out)) result.cursor = true;
      if (/Windsurf\.exe/i.test(out)) result.windsurf = true;
      if (/opencode/i.test(out)) result.opencode = true;
      if (/aider/i.test(out)) result.aider = true;
      if (/goose/i.test(out)) result.goose = true;
      return result;
    }
    const out = execSync('ps -Ao pcpu,comm,args', { encoding: 'utf8', timeout: 1500 });
    for (const line of out.split('\n')) {
      if (!line || line.includes('vicem-gui')) continue;
      if (/language_server_macos|Antigravity\.app|antigravity/i.test(line)) {
        const cpu = parseFloat(line.trim().split(/\s+/)[0] || '0');
        if (cpu > 0.5) result.antigravity = true;
      }
      if (/(?:^|\s|\/)claude(?:\s|$)/i.test(line) && !/Claude\.app\/Contents\/MacOS\/Claude/i.test(line)) {
        result.claude = true;
      }
      if (/(?:^|\s|\/)codex(?:\s|$)/i.test(line) && !/app-server/i.test(line)) {
        result.codex = true;
      }
      if (/(?:^|\s|\/)gemini(?:\s|$)/i.test(line)) result.gemini = true;
      if (/(?:^|\s|\/)opencode(?:\s|$)/i.test(line)) result.opencode = true;
      if (/(?:^|\s|\/)aider(?:\s|$)/i.test(line)) result.aider = true;
      if (/(?:^|\s|\/)goose(?:\s|$)/i.test(line)) result.goose = true;
    }
  } catch {}
  return result;
}

function collectRealAgentTelemetry(home) {
  const now = Date.now();
  const fiveHoursAgo = now - 5 * 3600 * 1000;
  const sevenDaysAgo = now - 7 * 86400 * 1000;
  const discoveredWorkspaces = new Map();

  const addWorkspace = (dirPath, agentName, mtimeMs, lastPrompt = '') => {
    if (!dirPath || typeof dirPath !== 'string') return;
    const cleaned = dirPath.replace(/^file:\/\//, '').trim();
    if (!cleaned.startsWith('/') || !fs.existsSync(cleaned)) return;
    const prev = discoveredWorkspaces.get(cleaned);
    if (!prev || mtimeMs > prev.mtimeMs) {
      discoveredWorkspaces.set(cleaned, {
        path: cleaned,
        name: path.basename(cleaned),
        shortPath: shortenHome(cleaned, home),
        lastAgent: agentName,
        mtimeMs,
        lastPrompt: lastPrompt || prev?.lastPrompt || '',
      });
    }
  };

  addWorkspace(DEFAULT_PROJECT_ROOT, 'Antigravity', now, '');

  // 1. Antigravity IDE
  let agyLatestMtime = 0;
  let agyLatestPrompt = '';
  let agyLatestWorkspace = DEFAULT_PROJECT_ROOT;
  let agyActiveBytes5h = 0;
  let agyTotalSessions = 0;
  const brainDir = path.join(home, '.gemini', 'antigravity', 'brain');
  try {
    if (fs.existsSync(brainDir)) {
      const entries = fs.readdirSync(brainDir);
      agyTotalSessions = entries.length;
      const recentFiles = [];
      for (const d of entries) {
        const tp = path.join(brainDir, d, '.system_generated', 'logs', 'transcript.jsonl');
        try {
          if (fs.existsSync(tp)) {
            const st = fs.statSync(tp);
            if (st.mtimeMs >= fiveHoursAgo) agyActiveBytes5h += st.size;
            recentFiles.push({ path: tp, mtimeMs: st.mtimeMs, size: st.size });
          }
        } catch {}
      }
      recentFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);
      if (recentFiles[0]) {
        agyLatestMtime = recentFiles[0].mtimeMs;
        const raw = readHeadAndTailUtf8(recentFiles[0].path);
        const wsMatch = raw.match(/Command Working Directory:\s*(\/[^\n\\<"]+)/);
        if (wsMatch && wsMatch[1] && fs.existsSync(wsMatch[1].trim())) {
          agyLatestWorkspace = wsMatch[1].trim();
        }
        const lines = raw.trim().split('\n');
        for (let i = lines.length - 1; i >= 0; i--) {
          if (!lines[i].includes('"USER_INPUT"')) continue;
          try {
            const step = JSON.parse(lines[i]);
            if (step.type === 'USER_INPUT' && typeof step.content === 'string') {
              const m = step.content.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/);
              const text = (m ? m[1] : step.content).replace(/\s+/g, ' ').trim();
              if (
                text &&
                text.length >= 6 &&
                !/^(ok|okay|yes|yep|sure|go|k|y|thx|thanks)$/i.test(text)
              ) {
                agyLatestPrompt = text.slice(0, 120);
                break;
              }
            }
          } catch {}
        }
        addWorkspace(agyLatestWorkspace, 'Antigravity', agyLatestMtime, agyLatestPrompt);
      }
    }
  } catch {}

  const agyEstTokens5h = Math.round(agyActiveBytes5h / 4);
  const agyUsedPct = Math.min(95, Math.round((agyActiveBytes5h / (12 * 1024 * 1024)) * 100));
  const agyRemainPct = Math.max(5, 100 - agyUsedPct);

  // 2. Claude Code
  let claudeCost5h = 0;
  let claudeCost7d = 0;
  let claudeOldestIn5h = 0;
  let claudeLatestMtime = 0;
  let claudeLatestWorkspace = '';
  let claudeLatestModel = 'claude-opus-4-8';
  let claudeLatestPrompt = '';
  let claudeSessionCount = 0;
  const claudeDir = path.join(home, '.claude', 'projects');
  try {
    if (fs.existsSync(claudeDir)) {
      const allFiles = [];
      for (const d of fs.readdirSync(claudeDir)) {
        const p = path.join(claudeDir, d);
        if (!fs.statSync(p).isDirectory()) continue;
        for (const f of fs.readdirSync(p)) {
          if (!f.endsWith('.jsonl')) continue;
          claudeSessionCount++;
          const full = path.join(p, f);
          const st = fs.statSync(full);
          allFiles.push({ path: full, mtimeMs: st.mtimeMs });
          if (st.mtimeMs < sevenDaysAgo) continue;
          const lines = fs.readFileSync(full, 'utf8').split('\n');
          for (const l of lines) {
            if (!l.includes('"usage"')) continue;
            try {
              const obj = JSON.parse(l);
              const ts = obj.timestamp ? Date.parse(obj.timestamp) : st.mtimeMs;
              const u = obj.message?.usage;
              if (!u) continue;
              const inp = Number(u.input_tokens || 0);
              const cw = Number(u.cache_creation_input_tokens || 0);
              const cr = Number(u.cache_read_input_tokens || 0);
              const out = Number(u.output_tokens || 0);
              const isOpus = (obj.message?.model || '').includes('opus');
              const cost = isOpus
                ? (inp * 15 + cw * 18.75 + cr * 1.5 + out * 75) / 1e6
                : (inp * 3 + cw * 3.75 + cr * 0.3 + out * 15) / 1e6;
              if (ts >= sevenDaysAgo) claudeCost7d += cost;
              if (ts >= fiveHoursAgo) {
                claudeCost5h += cost;
                if (!claudeOldestIn5h || ts < claudeOldestIn5h) claudeOldestIn5h = ts;
              }
            } catch {}
          }
        }
      }
      allFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);
      for (const item of allFiles.slice(0, 5)) {
        try {
          const lines = fs.readFileSync(item.path, 'utf8').trim().split('\n');
          let cwd = '';
          let model = '';
          let prompt = '';
          for (const l of lines) {
            try {
              const o = JSON.parse(l);
              if (o.cwd) cwd = o.cwd;
              if (o.message?.model) model = o.message.model;
              if (o.type === 'user' && typeof o.message?.content === 'string') {
                prompt = o.message.content.trim().split('\n')[0].slice(0, 120);
              }
            } catch {}
          }
          if (cwd) addWorkspace(cwd, 'Claude Code', item.mtimeMs, prompt);
          if (item === allFiles[0]) {
            claudeLatestMtime = item.mtimeMs;
            claudeLatestWorkspace = cwd;
            if (model) claudeLatestModel = model;
            claudeLatestPrompt = prompt;
          }
        } catch {}
      }
    }
  } catch {}

  const claudeUsedPct5h = Math.min(100, Math.round((claudeCost5h / 45) * 100));
  const claudeRemainPct = Math.max(0, 100 - claudeUsedPct5h);
  const claudeResetNote =
    claudeOldestIn5h > 0
      ? `${formatResetShort(Math.floor((claudeOldestIn5h + 5 * 3600 * 1000) / 1000))} · $${claudeCost5h.toFixed(1)}/5h`
      : `5h window · $${claudeCost7d.toFixed(0)} / 7d`;

  // 3. OpenAI Codex
  let codexRemainPct = 100;
  let codexPlan = 'Pro';
  let codexResetNote = 'Weekly window';
  let codexLatestMtime = 0;
  let codexLatestWorkspace = '';
  let codexLatestModel = 'gpt-6-astra';
  let codexLatestPrompt = '';
  let codexSessionCount = 0;
  const codexDir = path.join(home, '.codex', 'sessions');
  try {
    const codexFiles = [];
    const scan = (dir) => {
      if (!fs.existsSync(dir)) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) scan(full);
        else if (e.name.endsWith('.jsonl')) {
          codexSessionCount++;
          const st = fs.statSync(full);
          codexFiles.push({ path: full, mtimeMs: st.mtimeMs });
        }
      }
    };
    scan(codexDir);
    codexFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);
    for (const item of codexFiles.slice(0, 5)) {
      try {
        const lines = fs.readFileSync(item.path, 'utf8').trim().split('\n');
        let cwd = '';
        let model = '';
        let prompt = '';
        for (const l of lines) {
          try {
            const obj = JSON.parse(l);
            if (obj.type === 'session_meta' && obj.payload?.cwd) cwd = obj.payload.cwd;
            if (obj.type === 'turn_context' && obj.payload?.model) model = obj.payload.model;
            if (obj.payload?.role === 'user' && Array.isArray(obj.payload?.content)) {
              const txt = obj.payload.content.find((c) => c.text)?.text || '';
              if (txt && !txt.startsWith('<')) prompt = txt.trim().split('\n')[0].slice(0, 120);
            }
          } catch {}
        }
        if (cwd) addWorkspace(cwd, 'OpenAI Codex', item.mtimeMs, prompt);
        if (item === codexFiles[0]) {
          codexLatestMtime = item.mtimeMs;
          codexLatestWorkspace = cwd;
          if (model) codexLatestModel = model;
          codexLatestPrompt = prompt;
          for (let i = lines.length - 1; i >= 0; i--) {
            try {
              const obj = JSON.parse(lines[i]);
              if (obj.payload && obj.payload.rate_limits) {
                const rl = obj.payload.rate_limits;
                const used = Number(rl.primary?.used_percent || 0);
                codexRemainPct = Math.max(0, Math.min(100, 100 - used));
                codexPlan = rl.plan_type
                  ? rl.plan_type[0].toUpperCase() + rl.plan_type.slice(1)
                  : 'Pro';
                if (rl.primary?.resets_at) {
                  codexResetNote = formatResetShort(rl.primary.resets_at);
                }
                break;
              }
            } catch {}
          }
        }
      } catch {}
    }
  } catch {}

  // Helper for VS Code / Cursor / Windsurf workspaceStorage scanning across macOS / Windows / Linux
  const scanIdeWorkspaces = (ideName, label) => {
    let latestMtime = 0;
    let latestWorkspace = '';
    let count = 0;
    const dir = path.join(getIdeUserDir(ideName, home), 'workspaceStorage');
    try {
      if (fs.existsSync(dir)) {
        const entries = fs.readdirSync(dir);
        count = entries.length;
        for (const d of entries) {
          const wj = path.join(dir, d, 'workspace.json');
          if (!fs.existsSync(wj)) continue;
          try {
            const st = fs.statSync(wj);
            const data = JSON.parse(fs.readFileSync(wj, 'utf8'));
            const folder = decodeURIComponent(String(data.folder || '').replace(/^file:\/\//, ''));
            if (folder) addWorkspace(folder, label, st.mtimeMs, '');
            if (st.mtimeMs > latestMtime && folder) {
              latestMtime = st.mtimeMs;
              latestWorkspace = folder;
            }
          } catch {}
        }
      }
    } catch {}
    return { latestMtime, latestWorkspace, count };
  };

  // 4. VS Code Copilot, 5. Cursor, 6. Windsurf
  const vscInfo = scanIdeWorkspaces('Code', 'VS Code Copilot');
  const curInfo = scanIdeWorkspaces('Cursor', 'Cursor');
  const wsInfo = scanIdeWorkspaces('Windsurf', 'Windsurf');

  // 7. Google Gemini CLI (~/.gemini/tmp/<hash>/chats)
  let geminiLatestMtime = 0;
  let geminiChatCount = 0;
  const geminiTmpDir = path.join(home, '.gemini', 'tmp');
  try {
    if (fs.existsSync(geminiTmpDir)) {
      for (const h of fs.readdirSync(geminiTmpDir)) {
        const chatsDir = path.join(geminiTmpDir, h, 'chats');
        if (!fs.existsSync(chatsDir)) continue;
        for (const f of fs.readdirSync(chatsDir)) {
          if (!f.endsWith('.json') && !f.endsWith('.jsonl')) continue;
          geminiChatCount++;
          const st = fs.statSync(path.join(chatsDir, f));
          if (st.mtimeMs > geminiLatestMtime) geminiLatestMtime = st.mtimeMs;
        }
      }
    }
  } catch {}

  // 8. Cline / Roo Code (globalStorage/saoudrizwan.claude-dev/tasks)
  let clineLatestMtime = 0;
  let clineTaskCount = 0;
  for (const ide of ['Code', 'Cursor', 'Windsurf']) {
    for (const extId of ['saoudrizwan.claude-dev', 'rooveterinaryinc.roo-cline']) {
      const tasksDir = path.join(getIdeUserDir(ide, home), 'globalStorage', extId, 'tasks');
      try {
        if (fs.existsSync(tasksDir)) {
          for (const t of fs.readdirSync(tasksDir)) {
            const uiMsg = path.join(tasksDir, t, 'ui_messages.json');
            if (fs.existsSync(uiMsg)) {
              clineTaskCount++;
              const st = fs.statSync(uiMsg);
              if (st.mtimeMs > clineLatestMtime) clineLatestMtime = st.mtimeMs;
            }
          }
        }
      } catch {}
    }
  }

  // 9. OpenCode (~/.local/share/opencode/opencode.db)
  let opencodeLatestMtime = 0;
  const opencodeDb = path.join(
    process.env.OPENCODE_DATA_DIR || path.join(home, '.local', 'share', 'opencode'),
    'opencode.db'
  );
  try {
    if (fs.existsSync(opencodeDb)) {
      opencodeLatestMtime = fs.statSync(opencodeDb).mtimeMs;
    }
  } catch {}

  // 10. Aider (.aider.chat.history.md in active workspace or ~/.aider*)
  let aiderLatestMtime = 0;
  try {
    const aiderHist = path.join(DEFAULT_PROJECT_ROOT, '.aider.chat.history.md');
    if (fs.existsSync(aiderHist)) aiderLatestMtime = fs.statSync(aiderHist).mtimeMs;
  } catch {}

  // 11. Block Goose (~/.local/share/goose/sessions)
  let gooseLatestMtime = 0;
  const gooseDir = path.join(home, '.local', 'share', 'goose', 'sessions');
  try {
    if (fs.existsSync(gooseDir)) {
      gooseLatestMtime = fs.statSync(gooseDir).mtimeMs;
    }
  } catch {}

  return {
    workspaces: [...discoveredWorkspaces.values()].sort((a, b) => b.mtimeMs - a.mtimeMs),
    agents: {
      antigravity: {
        mtimeMs: agyLatestMtime,
        workspace: shortenHome(agyLatestWorkspace, home),
        rawWorkspace: agyLatestWorkspace,
        model: 'Antigravity IDE',
        lastPrompt: agyLatestPrompt,
        quota: {
          hasBar: true,
          remainPct: agyRemainPct,
          label: `${agyRemainPct}%`,
          detail: `~${(agyEstTokens5h / 1000).toFixed(0)}k tok / 5h · ${agyTotalSessions} sessions`,
        },
      },
      claude: {
        mtimeMs: claudeLatestMtime,
        workspace: shortenHome(claudeLatestWorkspace, home),
        rawWorkspace: claudeLatestWorkspace,
        model: claudeLatestModel,
        lastPrompt: claudeLatestPrompt,
        quota: {
          hasBar: true,
          remainPct: claudeRemainPct,
          label: `${claudeRemainPct}%`,
          detail: claudeResetNote,
        },
      },
      codex: {
        mtimeMs: codexLatestMtime,
        workspace: shortenHome(codexLatestWorkspace, home),
        rawWorkspace: codexLatestWorkspace,
        model: codexLatestModel,
        lastPrompt: codexLatestPrompt,
        quota: {
          hasBar: true,
          remainPct: codexRemainPct,
          label: `${codexRemainPct}%`,
          detail: `${codexPlan} · ${codexResetNote}`,
        },
      },
      cursor: {
        mtimeMs: curInfo.latestMtime,
        workspace: shortenHome(curInfo.latestWorkspace, home),
        rawWorkspace: curInfo.latestWorkspace,
        model: 'Cursor Agent',
        lastPrompt: '',
        quota: {
          hasBar: false,
          remainPct: null,
          label: curInfo.count > 0 ? 'Local IDE' : 'Rule Mount (.cursorrules)',
          detail: curInfo.count > 0 ? `${curInfo.count} workspaces indexed` : 'Ready on install',
        },
      },
      vscode: {
        mtimeMs: vscInfo.latestMtime,
        workspace: shortenHome(vscInfo.latestWorkspace, home),
        rawWorkspace: vscInfo.latestWorkspace,
        model: 'Copilot Chat',
        lastPrompt: '',
        quota: {
          hasBar: false,
          remainPct: null,
          label: 'Local IDE',
          detail: `${vscInfo.count} workspaces indexed`,
        },
      },
      gemini: {
        mtimeMs: geminiLatestMtime,
        workspace: geminiChatCount > 0 ? '~/.gemini/tmp' : 'GEMINI.md mount',
        rawWorkspace: '',
        model: 'gemini-2.5-pro',
        lastPrompt: '',
        quota: {
          hasBar: false,
          remainPct: null,
          label: 'CLI / GEMINI.md',
          detail: geminiChatCount > 0 ? `${geminiChatCount} chat sessions` : 'Ready on install',
        },
      },
      windsurf: {
        mtimeMs: wsInfo.latestMtime,
        workspace: shortenHome(wsInfo.latestWorkspace, home),
        rawWorkspace: wsInfo.latestWorkspace,
        model: 'Cascade',
        lastPrompt: '',
        quota: {
          hasBar: false,
          remainPct: null,
          label: wsInfo.count > 0 ? 'Local IDE' : 'Rule Mount (.windsurfrules)',
          detail: wsInfo.count > 0 ? `${wsInfo.count} workspaces indexed` : 'Ready on install',
        },
      },
      cline: {
        mtimeMs: clineLatestMtime,
        workspace: clineTaskCount > 0 ? 'VS Code / Cursor' : '.clinerules mount',
        rawWorkspace: '',
        model: 'Autonomous Ext',
        lastPrompt: '',
        quota: {
          hasBar: false,
          remainPct: null,
          label: 'Extension Bridge',
          detail: clineTaskCount > 0 ? `${clineTaskCount} tasks indexed` : 'Mounts .clinerules',
        },
      },
      opencode: {
        mtimeMs: opencodeLatestMtime,
        workspace: opencodeLatestMtime ? '~/.local/share/opencode' : 'AGENTS.md mount',
        rawWorkspace: '',
        model: 'opencode v2',
        lastPrompt: '',
        quota: {
          hasBar: false,
          remainPct: null,
          label: 'SQLite / CLI',
          detail: opencodeLatestMtime ? 'opencode.db detected' : 'Ready on install',
        },
      },
      aider: {
        mtimeMs: aiderLatestMtime,
        workspace: '.aider.chat.history.md',
        rawWorkspace: '',
        model: 'Architect / Diff',
        lastPrompt: '',
        quota: {
          hasBar: false,
          remainPct: null,
          label: 'CLI (--read)',
          detail: 'aider --read .vicem/BATON.md',
        },
      },
      goose: {
        mtimeMs: gooseLatestMtime,
        workspace: '~/.local/share/goose',
        rawWorkspace: '',
        model: 'MCP CLI',
        lastPrompt: '',
        quota: {
          hasBar: false,
          remainPct: null,
          label: 'CLI / MCP',
          detail: 'goose session + AGENTS.md',
        },
      },
      web: {
        mtimeMs: 0,
        workspace: 'Clipboard / Browser',
        rawWorkspace: '',
        model: 'ChatGPT · Claude · Gemini',
        lastPrompt: '',
        quota: {
          hasBar: false,
          remainPct: null,
          label: 'Zero-net bridge',
          detail: 'Clipboard + URL prefill',
        },
      },
    },
  };
}

let selectedProjectRoot = DEFAULT_PROJECT_ROOT;
let customGoalOverride = '';
let manualActiveAgent = null;
let selectedSourceSessionId = null;
let lastHandedOffFrom = null;
let lastHandoffReceipt = null;
let cachedTelemetry = null;
let cachedTelemetryAt = 0;
const customWorkspacePaths = new Set();

/**
 * Discovers all real sessions belonging to `projectRoot` across Antigravity, Claude Code,
 * OpenAI Codex, Cursor/VS Code/Windsurf, plus the live Git Working Tree.
 */
export function discoverProjectSessions(projectRoot, home, git) {
  const sessions = [];
  const pathRegex = new RegExp(
    projectRoot.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\/([A-Za-z0-9_./-]+\\.[A-Za-z0-9]+)',
    'g'
  );

  // 1. Antigravity Brain Transcripts for this projectRoot
  const brainDir = path.join(home, '.gemini', 'antigravity', 'brain');
  try {
    if (fs.existsSync(brainDir)) {
      const candidates = [];
      for (const d of fs.readdirSync(brainDir)) {
        const tp = path.join(brainDir, d, '.system_generated', 'logs', 'transcript.jsonl');
        try {
          if (fs.existsSync(tp)) {
            const st = fs.statSync(tp);
            candidates.push({ id: d, path: tp, mtimeMs: st.mtimeMs, size: st.size });
          }
        } catch {}
      }
      candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
      for (const c of candidates.slice(0, 14)) {
        try {
          const raw = readHeadAndTailUtf8(c.path);
          if (!matchesProjectPathBoundary(raw, projectRoot)) continue;
          const prompts = [];
          const assistantDigest = [];
          const touched = new Set();
          const lines = raw.trim().split('\n');
          for (const line of lines.slice(-160)) {
            for (const pm of line.matchAll(pathRegex)) {
              const rel = pm[1];
              if (rel && !rel.startsWith('.vicem') && !['AGENTS.md', 'CLAUDE.md', 'GEMINI.md'].includes(rel)) {
                touched.add(rel);
              }
            }
            try {
              const step = JSON.parse(line);
              if (step.type === 'USER_INPUT' && typeof step.content === 'string') {
                const m = step.content.match(/<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/);
                const text = (m ? m[1] : step.content).replace(/\s+/g, ' ').trim();
                if (text && text.length > 2 && !text.startsWith('<')) {
                  prompts.push(text.slice(0, 180));
                }
              } else if (step.type === 'PLANNER_RESPONSE') {
                if (typeof step.content === 'string' && step.content.trim()) {
                  const firstPara = step.content
                    .trim()
                    .split(/\n\n+/)[0]
                    .replace(/\s+/g, ' ')
                    .slice(0, 220);
                  if (firstPara) assistantDigest.push(firstPara);
                }
                if (Array.isArray(step.tool_calls)) {
                  for (const tc of step.tool_calls) {
                    const args = tc.arguments || tc.input || {};
                    const p = args.Path || args.path || args.file_path || args.TargetFile;
                    if (typeof p === 'string' && p.startsWith(projectRoot)) {
                      const rel = path.relative(projectRoot, p).replace(/\\/g, '/');
                      if (rel && !rel.startsWith('..') && !['AGENTS.md', 'CLAUDE.md', 'GEMINI.md'].includes(rel)) {
                        touched.add(rel);
                      }
                    }
                  }
                }
              }
            } catch {}
          }
          const substantive = prompts.filter(
            (u) => u.length >= 6 && !/^(ok|okay|yes|yep|sure|go|k|y|thx|thanks)$/i.test(u.trim())
          );
          const title = substantive[substantive.length - 1] || prompts[prompts.length - 1] || `Session ${c.id.slice(0, 8)}`;
          sessions.push({
            id: `agy:${c.id}`,
            rawId: c.id,
            agentId: 'antigravity',
            agentName: 'Antigravity',
            model: 'Antigravity IDE',
            title,
            prompts: prompts.slice(-6),
            assistantDigest: assistantDigest.slice(-3),
            touchedFiles: [...touched],
            mtimeMs: c.mtimeMs,
            ago: formatAgo(c.mtimeMs),
            rawBytes: c.size,
            sourceFile: shortenHome(c.path, home),
          });
        } catch {}
      }
    }
  } catch {}

  // 2. Claude Code Sessions for this projectRoot
  const encoded = projectRoot.replace(/[^a-zA-Z0-9]/g, '-');
  const claudeProjDir = path.join(home, '.claude', 'projects', encoded);
  try {
    if (fs.existsSync(claudeProjDir)) {
      const files = fs
        .readdirSync(claudeProjDir)
        .filter((f) => f.endsWith('.jsonl'))
        .map((f) => {
          const full = path.join(claudeProjDir, f);
          const st = fs.statSync(full);
          return { full, id: path.basename(f, '.jsonl'), mtimeMs: st.mtimeMs, size: st.size };
        })
        .sort((a, b) => b.mtimeMs - a.mtimeMs);
      for (const f of files.slice(0, 5)) {
        const prompts = [];
        const assistantDigest = [];
        let model = 'claude-opus-4-8';
        const lines = readHeadAndTailUtf8(f.full).trim().split('\n');
        for (const l of lines.slice(-120)) {
          try {
            const o = JSON.parse(l);
            if (o.message?.model) model = o.message.model;
            if (o.type === 'user' && typeof o.message?.content === 'string') {
              const txt = o.message.content.replace(/\s+/g, ' ').trim();
              if (txt && !txt.startsWith('<')) prompts.push(txt.slice(0, 180));
            } else if (o.type === 'assistant' && Array.isArray(o.message?.content)) {
              const tBlock = o.message.content.find((b) => b.type === 'text' && b.text);
              if (tBlock) assistantDigest.push(tBlock.text.replace(/\s+/g, ' ').trim().slice(0, 200));
            }
          } catch {}
        }
        if (prompts.length > 0 || f.size > 200) {
          sessions.push({
            id: `claude:${f.id}`,
            rawId: f.id,
            agentId: 'claude',
            agentName: 'Claude Code',
            model,
            title: prompts[prompts.length - 1] || `Claude session ${f.id.slice(0, 8)}`,
            prompts: prompts.slice(-6),
            assistantDigest: assistantDigest.slice(-3),
            touchedFiles: [],
            mtimeMs: f.mtimeMs,
            ago: formatAgo(f.mtimeMs),
            rawBytes: f.size,
            sourceFile: shortenHome(f.full, home),
          });
        }
      }
    }
  } catch {}

  // 3. OpenAI Codex Sessions for this projectRoot
  const codexDir = path.join(home, '.codex', 'sessions');
  try {
    const codexFiles = [];
    const scan = (dir) => {
      if (!fs.existsSync(dir)) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, e.name);
        if (e.isDirectory()) scan(full);
        else if (e.name.endsWith('.jsonl')) {
          const st = fs.statSync(full);
          codexFiles.push({ path: full, id: path.basename(full, '.jsonl'), mtimeMs: st.mtimeMs, size: st.size });
        }
      }
    };
    scan(codexDir);
    codexFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);
    for (const item of codexFiles.slice(0, 15)) {
      try {
        const raw = readHeadAndTailUtf8(item.path);
        const lines = raw.trim().split('\n');
        const belongsToProject = lines.slice(0, 10).some(line => {
          try { const event = JSON.parse(line); const cwd = event.payload?.cwd || event.cwd || event.projectRoot; return typeof cwd === 'string' && path.resolve(cwd) === path.resolve(projectRoot); } catch { return false; }
        });
        if (!belongsToProject) continue;
        const prompts = [];
        let model = 'gpt-6-astra';
        for (const l of lines) {
          try {
            const obj = JSON.parse(l);
            if (obj.type === 'turn_context' && obj.payload?.model) model = obj.payload.model;
            const uRole = obj.payload?.role || obj.role;
            const uContent = obj.payload?.content ?? obj.content;
            if (uRole === 'user') {
              const txt = Array.isArray(uContent)
                ? uContent.find((c) => c.text)?.text || ''
                : typeof uContent === 'string'
                  ? uContent
                  : '';
              if (txt && !txt.startsWith('<')) prompts.push(txt.replace(/\s+/g, ' ').trim().slice(0, 180));
            }
          } catch {}
        }
        sessions.push({
          id: `codex:${item.id}`,
          rawId: item.id,
          agentId: 'codex',
          agentName: 'OpenAI Codex',
          model,
          title: prompts[prompts.length - 1] || `Codex session ${item.id.slice(0, 8)}`,
          prompts: prompts.slice(-6),
          assistantDigest: [],
          touchedFiles: [],
          mtimeMs: item.mtimeMs,
          ago: formatAgo(item.mtimeMs),
          rawBytes: item.size,
          sourceFile: shortenHome(item.path, home),
        });
      } catch {}
    }
  } catch {}

  // 4. Always provide a deterministic Git Working Tree session card so any repo can be handed off cleanly
  const gitCommits = (git.recentCommits || []).slice(0, 4);
  const gitModified = [...(git.modifiedFiles || []), ...(git.untrackedFiles || [])];
  sessions.push({
    id: `git:${path.basename(projectRoot)}`,
    rawId: `git-${git.headShort || 'head'}`,
    agentId: manualActiveAgent || 'antigravity',
    agentName: 'Git Working Tree',
    model: `${git.branch || 'main'} @ ${git.headShort || 'HEAD'}`,
    title: gitCommits[0]
      ? `Git HEAD: ${gitCommits[0]}`
      : `Working tree in ${path.basename(projectRoot)} (${gitModified.length} modified files)`,
    prompts: gitCommits.length > 0 ? gitCommits.map((c) => `Commit: ${c}`) : [`Branch ${git.branch || 'main'} active`],
    assistantDigest: [],
    touchedFiles: gitModified.slice(0, 8),
    mtimeMs: Date.now() - 3600 * 1000,
    ago: 'Live tree',
    rawBytes: Math.max(4096, gitModified.length * 6400),
    sourceFile: `${shortenHome(projectRoot, home)}/.git`,
  });

  sessions.sort((a, b) => {
    if (a.id.startsWith('git:')) return 1;
    if (b.id.startsWith('git:')) return -1;
    return b.mtimeMs - a.mtimeMs;
  });

  return sessions;
}

/**
 * Runs CodeSkeletonizer over the project's active/modified code files (or top code files)
 * and inspects `.vicem/ledger.json` + `.vicem/BATON.md` on disk so the user can see and test
 * the exact AST skeletonization & symbol rehydration in real time.
 */
export function collectLiveSkeletonLedger(projectRoot, activeFiles, persistToDisk = false) {
  const codeCandidates = [...(activeFiles || [])].filter((f) =>
    /\.(mjs|js|ts|tsx|jsx|py|go|rs|java|c|cpp|h)$/i.test(f)
  );
  if (codeCandidates.length === 0) {
    const scanFallbackCode = (dir, relPrefix = '', depth = 0) => {
      if (depth > 2 || codeCandidates.length >= 4) return;
      try {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          if (codeCandidates.length >= 4) break;
          if (entry.name.startsWith('.')) continue;
          const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
          if (NoiseGate.isIgnored(rel)) continue;
          if (entry.isFile() && /\.(mjs|js|ts|tsx|jsx|py|go|rs|java|c|cpp|h)$/i.test(entry.name)) {
            codeCandidates.push(rel);
          } else if (entry.isDirectory() && depth < 2) {
            scanFallbackCode(path.join(dir, entry.name), rel, depth + 1);
          }
        }
      } catch {}
    };
    scanFallbackCode(projectRoot, '', 0);
  }

  const liveLedger = new DietLedger(`baton-${Date.now()}`);
  const fileBreakdowns = [];
  let totalRawTok = 0;
  let totalSkelTok = 0;

  for (const rel of codeCandidates.slice(0, 5)) {
    const full = path.join(projectRoot, rel);
    try {
      if (!fs.existsSync(full) || !fs.statSync(full).isFile()) continue;
      const rawContent = fs.readFileSync(full, 'utf8');
      if (rawContent.length > 350000) continue;
      const rawTok = TokenEstimator.estimate(rawContent);
      const { skeleton, ledgerEntries } = CodeSkeletonizer.skeletonize(rel, rawContent, {
        ledger: liveLedger,
        minLines: 10,
      });
      const skelTok = TokenEstimator.estimate(skeleton);
      totalRawTok += rawTok;
      totalSkelTok += skelTok;
      const savedPct = rawTok > skelTok ? Math.round((1 - skelTok / rawTok) * 1000) / 10 : 0;
      fileBreakdowns.push({
        filePath: rel,
        rawTokens: rawTok,
        skeletonTokens: skelTok,
        savedPct,
        symbolCount: ledgerEntries.length,
        skeletonPreview: skeleton.slice(0, 900),
        symbols: ledgerEntries.slice(0, 18).map((e) => ({
          filePath: e.filePath,
          symbolName: e.symbolName,
          startLine: e.startLine,
          endLine: e.endLine,
          lines: Math.max(1, e.endLine - e.startLine + 1),
          tokens: TokenEstimator.estimate(e.content),
          salienceScore: e.salienceScore ?? 0.5,
          saliencePercentile: e.saliencePercentile ?? 50,
          calls: e.calls || [],
          calledBy: e.calledBy || [],
        })),
      });
    } catch {}
  }

  if (persistToDisk && liveLedger.entries.length > 0) {
    try {
      liveLedger.save(projectRoot);
    } catch {}
  }

  const batonDiskPath = path.join(projectRoot, '.vicem', 'BATON.md');
  const ledgerDiskPath = path.join(projectRoot, '.vicem', 'ledger.json');
  const batonOnDisk = fs.existsSync(batonDiskPath);
  const ledgerOnDisk = fs.existsSync(ledgerDiskPath);
  const batonDiskBytes = batonOnDisk ? fs.statSync(batonDiskPath).size : 0;
  const ledgerDiskBytes = ledgerOnDisk ? fs.statSync(ledgerDiskPath).size : 0;
  const batonMtimeMs = batonOnDisk ? fs.statSync(batonDiskPath).mtimeMs : 0;

  let diskLedgerSymbols = 0;
  if (ledgerOnDisk) {
    try {
      const parsed = JSON.parse(fs.readFileSync(ledgerDiskPath, 'utf8'));
      diskLedgerSymbols = Array.isArray(parsed.entries) ? parsed.entries.length : 0;
    } catch {}
  }

  let driftStatus = { drifted: false, driftedFiles: [] };
  try {
    driftStatus = StalenessDriftGuard.check(projectRoot);
  } catch {}

  return {
    files: fileBreakdowns,
    totalSymbols: Math.max(liveLedger.entries.length, diskLedgerSymbols),
    liveSymbolsCount: liveLedger.entries.length,
    diskSymbolsCount: diskLedgerSymbols,
    totalCodeRawTokens: totalRawTok,
    totalCodeSkeletonTokens: totalSkelTok,
    codeSavedPct:
      totalRawTok > totalSkelTok ? Math.round((1 - totalSkelTok / totalRawTok) * 1000) / 10 : 0,
    batonOnDisk,
    ledgerOnDisk,
    batonDiskBytes,
    ledgerDiskBytes,
    batonDiskAgo: batonMtimeMs ? formatAgo(batonMtimeMs) : 'Not written yet',
    drifted: Boolean(driftStatus?.drifted),
    driftedFiles: driftStatus?.driftedFiles || [],
    liveLedger,
  };
}

/**
 * Harvests rich, multi-turn conversation history, tool actions, and active files
 * from the selected or most recent session of `projectRoot`.
 */
export function harvestRichProjectContext(projectRoot, home, git, projectSessions = null) {
  const sessions = projectSessions || discoverProjectSessions(projectRoot, home, git);
  let chosen = null;
  if (selectedSourceSessionId) {
    chosen = sessions.find((s) => s.id === selectedSourceSessionId) || null;
  }
  if (!chosen && manualActiveAgent) {
    chosen = sessions.find((s) => s.agentId === manualActiveAgent && !s.id.startsWith('git:')) || null;
  }
  if (!chosen) {
    chosen = sessions[0] || null;
  }

  const userTimeline = chosen ? [...chosen.prompts] : [];
  const assistantDigest = chosen ? [...(chosen.assistantDigest || [])] : [];
  const touchedFiles = new Set(chosen ? chosen.touchedFiles || [] : []);
  const rawSessionBytes = chosen ? chosen.rawBytes || 0 : 0;
  const sessionId = chosen ? chosen.rawId || chosen.id : 'live-session';

  // Combine session-touched files FIRST, then Git modified + untracked files sorted by code priority & mtime
  const candidateMap = new Map();
  const skipDocsAndMeta = new Set([
    'AGENTS.md',
    'CLAUDE.md',
    'GEMINI.md',
    'LICENSE',
    'SHA256SUMS',
    '.gitignore',
    'AGENTS.snippet.md',
    'README.md',
    'REQUIREMENTS.md',
    'SECURITY.md',
  ]);
  const addCandidate = (rel, isTouched, depth = 0) => {
    if (!rel || depth > 3 || skipDocsAndMeta.has(rel) || rel.startsWith('.vicem') || rel.startsWith('docs/')) return;
    if (NoiseGate.isIgnored(rel)) return;
    if (/\.(png|jpg|jpeg|gif|webp|svg|ico|pdf|zip|db|sqlite)$/i.test(rel)) return;
    const full = path.join(projectRoot, rel);
    try {
      const st = fs.statSync(full);
      if (st.isFile()) {
        const isCode = /\.(mjs|js|ts|tsx|jsx|py|go|rs|java|c|cpp|h|css|html)$/i.test(rel);
        const score = (isTouched ? 1e13 : 0) + (isCode ? 5e12 : 0) + st.mtimeMs;
        if (!candidateMap.has(rel) || candidateMap.get(rel) < score) {
          candidateMap.set(rel, score);
        }
      } else if (st.isDirectory() && depth < 3) {
        for (const sub of fs.readdirSync(full).slice(0, 40)) {
          addCandidate(path.join(rel, sub).replace(/\\/g, '/'), isTouched, depth + 1);
        }
      }
    } catch {}
  };

  for (const f of touchedFiles) addCandidate(f, true, 0);
  for (const f of [...(git.modifiedFiles || []), ...(git.untrackedFiles || [])]) addCandidate(f, false, 0);

  const activeFileList = [...candidateMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([rel]) => rel);
  const recentUsers = userTimeline.slice(-6);
  const recentAssistant = assistantDigest.slice(-3);

  return {
    chosenSession: chosen,
    sessionId,
    rawSessionBytes,
    recentUsers,
    recentAssistant,
    activeFileList,
  };
}

export async function collectState() {
  const home = os.homedir();
  if (!cachedTelemetry || Date.now() - cachedTelemetryAt > 2500) {
    cachedTelemetry = collectRealAgentTelemetry(home);
    cachedTelemetryAt = Date.now();
  }

  const projectRoot = fs.existsSync(selectedProjectRoot)
    ? selectedProjectRoot
    : DEFAULT_PROJECT_ROOT;

  const runningProcs = detectRunningProcesses();
  const diag = DoctorDiagnostics.runDiagnostics(projectRoot, process.env);
  const detected = await SmartInferenceEngine.autoDetectSource(projectRoot, process.env);
  const git = GitCollector.collect(projectRoot);
  const projectSessions = discoverProjectSessions(projectRoot, home, git);
  const rich = harvestRichProjectContext(projectRoot, home, git, projectSessions);

  const effectiveGit = {
    ...git,
    modifiedFiles: rich.activeFileList.length > 0 ? rich.activeFileList : git.modifiedFiles,
  };

  const tel = cachedTelemetry.agents;
  const substantiveUsers = rich.recentUsers.filter(
    (u) => u.length >= 6 && !/^(ok|okay|yes|yep|sure|go|k|y|thx|thanks)$/i.test(u.trim())
  );
  const livePromptForProject =
    customGoalOverride ||
    substantiveUsers[substantiveUsers.length - 1] ||
    rich.recentUsers[rich.recentUsers.length - 1] ||
    `Active branch '${git.branch || 'main'}' (${git.headShort || 'HEAD'})`;

  const doneList = [];
  if (rich.recentUsers.length > 1) {
    for (const u of rich.recentUsers.slice(0, -1)) {
      doneList.push(`Previous request (completion unverified): "${u}"`);
    }
  }
  for (const a of rich.recentAssistant) {
    doneList.push(`Agent report (unverified): ${a}`);
  }
  for (const f of rich.activeFileList) {
    doneList.push(`Session file reference: \`${f}\``);
  }
  for (const c of (git.recentCommits || []).slice(0, 3)) {
    doneList.push(`Git commit: ${c}`);
  }

  const effectiveTask = {
    goal: livePromptForProject,
    immediateNext: [
      `Fulfill latest request in ${path.basename(projectRoot)} (${git.branch || 'master'}): "${livePromptForProject}"`,
      ...(rich.activeFileList.length > 0
        ? [`Inspect and continue working on active session files: ${rich.activeFileList.map((f) => `\`${f}\``).join(', ')}`]
        : []),
    ],
    done: doneList,
    userPrompts: rich.recentUsers,
  };

  const activeSourceAgentId =
    (rich.chosenSession && !rich.chosenSession.id.startsWith('git:')
      ? rich.chosenSession.agentId
      : null) ||
    manualActiveAgent ||
    detected.agent ||
    'antigravity';

  const baton = BatonIaBuilder.build({
    projectRoot,
    sourceAgent: activeSourceAgentId,
    targetAgent: 'codex',
    sessionId: rich.sessionId,
    persist: false,
    taskContext: effectiveTask,
    gitContext: effectiveGit,
    budgetTokens: 4000,
  });

  const skelSummary = collectLiveSkeletonLedger(projectRoot, rich.activeFileList, false);

  const trueRawTokens = Math.max(
    baton.rawTokens,
    Math.round(rich.rawSessionBytes / 4),
    skelSummary.totalCodeRawTokens + baton.dietTokens
  );

  const ALL_PLATFORMS = [
    { id: 'antigravity', name: 'Antigravity', primary: true },
    { id: 'claude', name: 'Claude Code', primary: true },
    { id: 'codex', name: 'OpenAI Codex', primary: true },
    { id: 'cursor', name: 'Cursor', primary: false },
    { id: 'vscode', name: 'VS Code Copilot', primary: true },
    { id: 'gemini', name: 'Gemini CLI', primary: false },
    { id: 'windsurf', name: 'Windsurf', primary: false },
    { id: 'cline', name: 'Cline / Roo', primary: false },
    { id: 'opencode', name: 'OpenCode', primary: false },
    { id: 'aider', name: 'Aider', primary: false },
    { id: 'goose', name: 'Block Goose', primary: false },
    { id: 'web', name: 'Web Chat', primary: true },
  ];

  let autoWorkingId = activeSourceAgentId;
  if (!autoWorkingId) {
    for (const a of ALL_PLATFORMS.map((p) => p.id)) {
      if (a === 'web') continue;
      const ageSec = (Date.now() - (tel[a]?.mtimeMs || 0)) / 1000;
      if (runningProcs[a] || ageSec < 120) {
        autoWorkingId = a;
        break;
      }
    }
    if (!autoWorkingId) autoWorkingId = 'antigravity';
  }

  // Map project-specific sessions by agentId so each row knows if it belongs to the selected project!
  const projectSessionByAgent = new Map();
  for (const s of projectSessions) {
    if (s.id.startsWith('git:')) continue;
    if (!projectSessionByAgent.has(s.agentId)) {
      projectSessionByAgent.set(s.agentId, s);
    }
  }

  const nodes = ALL_PLATFORMS.map((item) => {
    const t = tel[item.id];
    const projSess = projectSessionByAgent.get(item.id) || null;
    const matchesRawWorkspace =
      Boolean(t?.rawWorkspace && path.resolve(t.rawWorkspace) === path.resolve(projectRoot));
    const inProject = Boolean(projSess || matchesRawWorkspace);

    const check = diag.agentChecks.find((c) => c.id === item.id);
    const binFound = Boolean(check?.binFound || resolveAgentBinary(item.id, home));
    const hasStorage = Boolean(check?.hasStorage || (t?.mtimeMs || 0) > 0);
    const installed = item.id === 'web' ? true : binFound || hasStorage;
    const mtimeMs = projSess ? projSess.mtimeMs : t?.mtimeMs || 0;
    const ageSec = mtimeMs ? (Date.now() - mtimeMs) / 1000 : Infinity;
    const isSource = item.id === autoWorkingId;

    let status = 'Idle';
    if (isSource) {
      status = 'Working';
    } else if (inProject || item.id === lastHandedOffFrom || ageSec < 3600 * 12) {
      status = 'Done';
    }

    const displayWorkspace = inProject
      ? shortenHome(projectRoot, home)
      : t?.workspace || 'Ready';
    const displayPrompt = projSess?.title || (matchesRawWorkspace ? t?.lastPrompt : '') || '';

    return {
      id: item.id,
      name: item.name,
      primary: item.primary || installed,
      model: projSess?.model || t?.model || '',
      workspace: displayWorkspace,
      globalWorkspace: t?.workspace || 'Ready',
      inProject,
      isSource,
      projectSessionId: projSess?.id || null,
      lastPrompt: displayPrompt,
      installed,
      status,
      lastSeen: item.id === 'web' ? 'On demand' : formatAgo(mtimeMs),
      quota: t?.quota || { hasBar: false, label: 'Ready', detail: '' },
    };
  });

  const mountedFiles = [];
  const allRuleTargets = [
    { rel: 'AGENTS.md', label: 'AGENTS.md (Codex / OpenCode / Antigravity)' },
    { rel: 'CLAUDE.md', label: 'CLAUDE.md (Claude Code)' },
    { rel: 'GEMINI.md', label: 'GEMINI.md (Gemini CLI)' },
    { rel: '.cursorrules', label: '.cursorrules (Cursor)' },
    { rel: '.windsurfrules', label: '.windsurfrules (Windsurf)' },
    { rel: '.clinerules', label: '.clinerules (Cline / Roo)' },
    { rel: '.github/copilot-instructions.md', label: 'copilot-instructions.md (VS Code)' },
  ];
  const ruleMountStatus = allRuleTargets.map((rt) => {
    const fp = path.join(projectRoot, rt.rel);
    let mounted = false;
    try {
      if (fs.existsSync(fp) && fs.readFileSync(fp, 'utf8').includes('<!-- VICEM-BATON-START -->')) {
        mounted = true;
        mountedFiles.push(rt.rel);
      }
    } catch {}
    return { ...rt, mounted };
  });

  const savedTokens = Math.max(0, trueRawTokens - baton.dietTokens);
  const savedPct =
    trueRawTokens > baton.dietTokens
      ? Math.round((1 - baton.dietTokens / trueRawTokens) * 1000) / 10
      : 0;

  // Enrich discovered + custom workspaces with git branch & baton/ledger status
  const workspaceMap = new Map();
  for (const ws of cachedTelemetry.workspaces || []) {
    workspaceMap.set(ws.path, ws);
  }
  for (const customPath of customWorkspacePaths) {
    if (fs.existsSync(customPath) && !workspaceMap.has(customPath)) {
      workspaceMap.set(customPath, {
        path: customPath,
        name: path.basename(customPath),
        shortPath: shortenHome(customPath, home),
        lastAgent: 'Custom',
        mtimeMs: Date.now(),
        lastPrompt: '',
      });
    }
  }
  if (!workspaceMap.has(projectRoot)) {
    workspaceMap.set(projectRoot, {
      path: projectRoot,
      name: path.basename(projectRoot),
      shortPath: shortenHome(projectRoot, home),
      lastAgent: 'Active',
      mtimeMs: Date.now(),
      lastPrompt: '',
    });
  }

  const enrichedWorkspaces = [...workspaceMap.values()].slice(0, 10).map((ws) => {
    const hasBaton = fs.existsSync(path.join(ws.path, '.vicem', 'BATON.md'));
    const hasLedger = fs.existsSync(path.join(ws.path, '.vicem', 'ledger.json'));
    let wsBranch = 'main';
    try {
      const headFile = path.join(ws.path, '.git', 'HEAD');
      if (fs.existsSync(headFile)) {
        const ref = fs.readFileSync(headFile, 'utf8').trim();
        const m = ref.match(/ref: refs\/heads\/(.+)/);
        if (m) wsBranch = m[1];
      }
    } catch {}
    return {
      ...ws,
      branch: wsBranch,
      hasBaton,
      hasLedger,
    };
  });

  return {
    guiVersion: 'v18',
    osPlatform: process.platform,
    projectRoot,
    project: path.basename(projectRoot),
    shortProject: shortenHome(projectRoot, home),
    branch: git.branch || 'main',
    headShort: git.headShort || 'HEAD',
    modifiedFiles: effectiveGit.modifiedFiles,
    recentCommits: (git.recentCommits || []).slice(0, 4),
    mountedFiles,
    ruleMountStatus,
    workspaces: enrichedWorkspaces,
    projectSessions: projectSessions.map((s) => ({
      ...s,
      isSelected: Boolean(rich.chosenSession && rich.chosenSession.id === s.id),
    })),
    selectedSessionId: rich.chosenSession ? rich.chosenSession.id : null,
    workingAgentId: autoWorkingId,
    lastHandedOffFrom,
    taskTitle: livePromptForProject,
    customGoalOverride,
    stats: {
      rawTokens: trueRawTokens,
      dietTokens: baton.dietTokens,
      savedTokens,
      savedPct,
      secretsMasked: baton.redactedCount,
    },
    skeletonSummary: {
      files: skelSummary.files,
      totalSymbols: skelSummary.totalSymbols,
      liveSymbolsCount: skelSummary.liveSymbolsCount,
      diskSymbolsCount: skelSummary.diskSymbolsCount,
      totalCodeRawTokens: skelSummary.totalCodeRawTokens,
      totalCodeSkeletonTokens: skelSummary.totalCodeSkeletonTokens,
      codeSavedPct: skelSummary.codeSavedPct,
      batonOnDisk: skelSummary.batonOnDisk,
      ledgerOnDisk: skelSummary.ledgerOnDisk,
      batonDiskBytes: skelSummary.batonDiskBytes,
      ledgerDiskBytes: skelSummary.ledgerDiskBytes,
      batonDiskAgo: skelSummary.batonDiskAgo,
      drifted: skelSummary.drifted,
      driftedFiles: skelSummary.driftedFiles,
    },
    lastHandoffReceipt,
    batonMarkdown: baton.markdown,
    nodes,
  };
}

/**
 * Cross-OS (macOS / Windows / Linux) Target Agent Launcher supporting all 12 platforms:
 * - launchMode === 'app' (default): Opens the native Desktop GUI App / Deep Link (`claude://`, `codex://`, `cursor://`, `windsurf://`, `vscode://`, or IDE app).
 * - launchMode === 'cli': Opens the OS native terminal (`Terminal.app` on macOS, `wt.exe`/`cmd.exe` on Windows, `x-terminal-emulator`/`gnome-terminal` on Linux) running the CLI binary.
 */
async function launchTargetAgentCrossPlatform(targetId, projectRoot, batonMarkdown, launchMode = 'app') {
  const home = os.homedir();
  const isMac = process.platform === 'darwin';
  const isWin = process.platform === 'win32';
  const vicemDir = path.join(projectRoot, '.vicem');
  fs.mkdirSync(vicemDir, { recursive: true });
  const initialPrompt = `Read .vicem/BATON.md in ${projectRoot} and continue immediately from Section 2 (Immediate NEXT #1).`;

  // 1. Desktop GUI Deep Links for Claude Code & OpenAI Codex (`launchMode === 'app'`)
  if (targetId === 'claude' && launchMode === 'app') {
    const hasDesktop =
      (isMac && fs.existsSync('/Applications/Claude.app')) ||
      (isWin && fs.existsSync(path.join(process.env.LOCALAPPDATA || '', 'AnthropicClaude')));
    if (hasDesktop || !isMac) {
      const deepLink = `claude://code/new?folder=${encodeURIComponent(projectRoot)}&q=${encodeURIComponent(initialPrompt)}&source=vicem`;
      const res = openExternalCrossPlatform(deepLink);
      if (res.status === 0) {
        return {
          ok: true,
          method: `claude://code/new?folder=${shortenHome(projectRoot, home)}&q=...`,
          detail: `Opened Claude Desktop GUI in ${path.basename(projectRoot)} with Baton prompt prefilled`,
        };
      }
    }
  }

  if (targetId === 'codex' && launchMode === 'app') {
    const hasDesktop = !isMac || fs.existsSync('/Applications/ChatGPT.app');
    if (hasDesktop) {
      const deepLink = `codex://threads/new?prompt=${encodeURIComponent(initialPrompt)}`;
      const res = openExternalCrossPlatform(deepLink);
      if (res.status === 0) {
        return {
          ok: true,
          method: `codex://threads/new?prompt=...`,
          detail: `Opened Codex Desktop GUI with Baton prompt prefilled`,
        };
      }
    }
  }

  // 2. IDE Targets (`antigravity`, `cursor`, `windsurf`, `vscode`, `cline`)
  const ideSpecs = {
    antigravity: {
      macApps: ['/Applications/Antigravity.app', '/Applications/Antigravity IDE.app'],
      cli: 'agy',
      scheme: `antigravity://file${projectRoot}`,
      rule: 'AGENTS.md',
    },
    cursor: {
      macApps: ['/Applications/Cursor.app'],
      cli: 'cursor',
      scheme: `cursor://file${projectRoot}`,
      rule: '.cursorrules',
    },
    windsurf: {
      macApps: ['/Applications/Windsurf.app'],
      cli: 'windsurf',
      scheme: `windsurf://file${projectRoot}`,
      rule: '.windsurfrules',
    },
    vscode: {
      macApps: ['/Applications/Visual Studio Code.app'],
      cli: 'code',
      scheme: `vscode://file${projectRoot}`,
      rule: '.github/copilot-instructions.md',
    },
    cline: {
      macApps: ['/Applications/Cursor.app', '/Applications/Visual Studio Code.app'],
      cli: 'code',
      scheme: `vscode://file${projectRoot}`,
      rule: '.clinerules',
    },
  };

  if (ideSpecs[targetId]) {
    const spec = ideSpecs[targetId];
    if (isMac) {
      const foundApp = spec.macApps.find((p) => fs.existsSync(p));
      if (foundApp) {
        const res = openExternalCrossPlatform(projectRoot, foundApp);
        return {
          ok: res.status === 0,
          method: `open -a "${path.basename(foundApp)}" ${shortenHome(projectRoot, home)}`,
          detail: `Opened ${path.basename(foundApp)} at ${path.basename(projectRoot)} (${spec.rule} mounted)`,
        };
      }
    }
    const bin = resolveAgentBinary(targetId, home);
    if (bin) {
      const res = spawnSync(bin, [projectRoot], { encoding: 'utf8', windowsHide: true });
      return {
        ok: res.status === 0,
        method: `${path.basename(bin)} ${shortenHome(projectRoot, home)}`,
        detail: `Opened ${targetId} at ${path.basename(projectRoot)} (${spec.rule} mounted)`,
      };
    }
    const res = openExternalCrossPlatform(spec.scheme);
    return {
      ok: res.status === 0,
      method: spec.scheme,
      detail: `Triggered ${targetId} URI scheme (${spec.rule} mounted + clipboard ready)`,
    };
  }

  // 3. Web Chat (`web`)
  if (targetId === 'web') {
    const shortQuery = encodeURIComponent(batonMarkdown.slice(0, 1800));
    const webUrl = `https://chatgpt.com/?q=${shortQuery}`;
    const res = openExternalCrossPlatform(webUrl);
    return {
      ok: res.status === 0,
      method: 'https://chatgpt.com/?q=...',
      detail: 'Opened browser tab with prefilled Baton + full Baton on clipboard',
    };
  }

  // 4. CLI Agents (`claude`, `codex`, `gemini`, `opencode`, `aider`, `goose`) across macOS / Windows / Linux
  const binPath = resolveAgentBinary(targetId, home);
  if (!binPath) {
    return {
      ok: false,
      method: 'Rule Mount + Clipboard (CLI binary not installed)',
      detail: `${targetId} CLI not installed locally; Baton mounted & copied to clipboard`,
    };
  }

  const buildCliCommandLine = (bin) => {
    const qBin = isWin ? `"${bin}"` : shellQuote(bin);
    if (targetId === 'gemini') return `${qBin} -i ${isWin ? `"${initialPrompt}"` : shellQuote(initialPrompt)}`;
    if (targetId === 'opencode') return `${qBin} --prompt ${isWin ? `"${initialPrompt}"` : shellQuote(initialPrompt)}`;
    if (targetId === 'aider') return `${qBin} --read .vicem/BATON.md`;
    if (targetId === 'goose') return `${qBin} session`;
    return `${qBin} ${isWin ? `"${initialPrompt}"` : shellQuote(initialPrompt)}`;
  };

  if (isWin) {
    const cmdPath = path.join(vicemDir, `launch-${targetId}.cmd`);
    const cmdContent = [
      '@echo off',
      `cd /d "${projectRoot}"`,
      `echo [Vicem Relay] Loaded .vicem/BATON.md in ${path.basename(projectRoot)}`,
      buildCliCommandLine(binPath),
    ].join('\r\n');
    fs.writeFileSync(cmdPath, cmdContent);
    const res = spawnSync('cmd', ['/c', 'start', `"Vicem - ${targetId}"`, 'cmd', '/k', cmdPath], {
      encoding: 'utf8',
    });
    return {
      ok: res.status === 0,
      method: `start cmd /k ${path.basename(cmdPath)}`,
      detail: `Launched ${targetId} in Windows Terminal / Command Prompt`,
    };
  }

  const launcherScriptPath = path.join(vicemDir, isMac ? `launch-${targetId}.command` : `launch-${targetId}.sh`);
  const statusPath = path.join(vicemDir, `launch-${targetId}.status.json`);
  fs.rmSync(statusPath, { force: true });
  const scriptContent = [
    isMac ? '#!/bin/zsh' : '#!/bin/sh',
    'export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"',
    `STATUS=${shellQuote(statusPath)}`,
    `cd ${shellQuote(projectRoot)} || { echo '{"state":"cd_failed"}' > "$STATUS"; exit 1; }`,
    'clear',
    `echo "=================================================================="`,
    `printf '%s\\n' ${shellQuote(` ✓ [Vicem Relay] Loaded .vicem/BATON.md in ${path.basename(projectRoot)}`)}`,
    `printf '%s\\n' ${shellQuote(` ✓ Target Agent: ${targetId} (${binPath})`)}`,
    `echo "=================================================================="`,
    `echo ""`,
    `echo "{\\"state\\":\\"started\\",\\"pid\\":$$,\\"at\\":\\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\\"}" > "$STATUS"`,
    `exec ${buildCliCommandLine(binPath)}`,
    '',
  ].join('\n');

  fs.writeFileSync(launcherScriptPath, scriptContent, { mode: 0o755 });
  fs.chmodSync(launcherScriptPath, 0o755);

  if (isMac) {
    const res = spawnSync('open', ['-a', 'Terminal', launcherScriptPath], { encoding: 'utf8' });
    if (res.status !== 0) {
      return { ok: false, method: 'open -a Terminal', detail: `Terminal failed to open` };
    }
  } else {
    // Linux terminal emulators
    const terms = [
      ['x-terminal-emulator', ['-e', launcherScriptPath]],
      ['gnome-terminal', ['--', launcherScriptPath]],
      ['konsole', ['-e', launcherScriptPath]],
      ['xfce4-terminal', ['-e', launcherScriptPath]],
      ['kitty', [launcherScriptPath]],
      ['alacritty', ['-e', launcherScriptPath]],
    ];
    let launched = false;
    for (const [tBin, tArgs] of terms) {
      const r = spawnSync(tBin, tArgs, { encoding: 'utf8', stdio: 'ignore' });
      if (r.status === 0) {
        launched = true;
        break;
      }
    }
    if (!launched) {
      return {
        ok: false,
        method: 'Clipboard + Rule Mount',
        detail: `Prepared ${shortenHome(launcherScriptPath, home)} (run in terminal)`,
      };
    }
  }

  const status = await waitForLaunchStatus(statusPath);
  const name = path.basename(binPath);
  if (status.state === 'started' && status.alive) {
    return { ok: true, method: `Terminal (${name})`, detail: `${name} running in Terminal (pid ${status.pid})` };
  }
  return { ok: false, method: `Terminal (${name})`, detail: `Launcher opened but running agent could not be verified. Check the terminal and retry.` };
}

/**
 * Performs a REAL handoff and records a 5-step verified receipt so the user can see concrete proof.
 */
export async function executeRealHandoff(targetId, launchMode = 'app', options = {}) {
  if (!['app', 'cli', 'off'].includes(launchMode)) throw new Error('Invalid launch mode');
  const home = os.homedir();
  const state = await collectState();
  const projectRoot = state.projectRoot;
  const sourceAgent = state.workingAgentId || 'antigravity';

  const git = GitCollector.collect(projectRoot);
  const rich = harvestRichProjectContext(projectRoot, home, git);
  const effectiveGit = {
    ...git,
    modifiedFiles: rich.activeFileList.length > 0 ? rich.activeFileList : git.modifiedFiles,
  };

  const doneList = [];
  if (rich.recentUsers.length > 1) {
    for (const u of rich.recentUsers.slice(0, -1)) {
      doneList.push(`Previous request (completion unverified): "${u}"`);
    }
  }
  for (const a of rich.recentAssistant) {
    doneList.push(`Agent report (unverified): ${a}`);
  }
  for (const f of rich.activeFileList) {
    doneList.push(`Session file reference: \`${f}\``);
  }
  for (const c of (git.recentCommits || []).slice(0, 3)) {
    doneList.push(`Git commit: ${c}`);
  }

  const substantiveGoal = customGoalOverride || [...rich.recentUsers].reverse().find(text => !/handoff|핸드오프|인계|세션.*넘겨/i.test(text)) || 'Review project state and identify the next unfinished task';
  const task = {
    goal: /handoff|핸드오프|인계/i.test(state.taskTitle) ? substantiveGoal : state.taskTitle,
    immediateNext: [
      `Fulfill latest request in ${state.project} (${state.branch}): "${substantiveGoal}"`,
      ...(rich.activeFileList.length > 0
        ? [`Inspect and continue working on active session files: ${rich.activeFileList.map((f) => `\`${f}\``).join(', ')}`]
        : []),
    ],
    done: doneList,
    userPrompts: rich.recentUsers,
  };

  // Step 1 & 2 & 3: Build Baton & write `.vicem/BATON.md` + `.vicem/ledger.json`
  const buildOptions = {
    projectRoot,
    sourceAgent,
    targetAgent: targetId,
    sessionId: rich.sessionId,
    taskContext: task,
    gitContext: effectiveGit,
    budgetTokens: options.budgetTokens ?? 4000,
    persist: false,
  };
  let baton = HandoffService.prepare(buildOptions);
  const previewToken = crypto.createHash('sha256').update(baton.markdown + launchMode).digest('hex');
  if (options.preview) return { status: 'preview', previewToken, markdown: baton.markdown, id: baton.id, goal: task.goal, next: task.immediateNext, receptionConfirmed: false };
  if (options.previewToken && options.previewToken !== previewToken) { const error = new Error('Project or conversation changed. Review the updated handoff before sending.'); error.statusCode = 409; throw error; }
  baton = HandoffService.prepare({ ...buildOptions, persist: true });
  const skelSaved = collectLiveSkeletonLedger(projectRoot, rich.activeFileList, true);

  const batonFilePath = path.join(projectRoot, '.vicem', 'BATON.md');
  const batonStat = fs.existsSync(batonFilePath) ? fs.statSync(batonFilePath) : null;

  // Step 4A: Mount target rule file (`CLAUDE.md` / `AGENTS.md` / `.cursorrules` / `.windsurfrules` / `.clinerules` / `GEMINI.md` / `.github/copilot-instructions.md`)
  let mountedRel = '.vicem/BATON.md';
  let mountVerified = false;
  let mountError = null;
  try {
    const mountRes = HandoffService.mount(projectRoot, targetId, baton);
    mountedRel = mountRes.relPath;
    const checkPath = path.join(projectRoot, mountRes.relPath);
    mountVerified =
      fs.existsSync(checkPath) &&
      fs.readFileSync(checkPath, 'utf8').includes('<!-- VICEM-BATON-START -->');
  } catch (error) { mountError = error.message; }

  // Step 4B: Copy to OS Clipboard (`pbcopy` / `Set-Clipboard` / `wl-copy` / `xclip`) and verify
  ClipboardAdapter.copyNative(baton.markdown);
  let clipboardChars = 0;
  try {
    const pasted = readClipboardCrossPlatform();
    if (pasted.includes('VICEM-BATON') || pasted.includes('# BATON:')) {
      clipboardChars = pasted.length;
    }
  } catch {}

  // Step 5: Launch target application across macOS / Windows / Linux according to launchMode ('app' | 'cli' | 'off')
  let launchResult = {
    ok: true,
    method: 'Skipped (Launch: Off)',
    detail: 'Clipboard + Rule mount only',
  };
  if (launchMode && launchMode !== 'off') {
    try { launchResult = await (options.launcher || launchTargetAgentCrossPlatform)(targetId, projectRoot, baton.markdown, launchMode); }
    catch (error) { launchResult = { ok: false, method: 'Launch failed', detail: error.message }; }
  }

  if (launchMode !== 'off' && mountVerified && launchResult.ok && targetId && targetId !== sourceAgent) {
    lastHandedOffFrom = sourceAgent;
    manualActiveAgent = targetId;
  }

  const nowStr = new Date().toLocaleTimeString('en-US', { hour12: false });
  lastHandoffReceipt = {
    timestamp: nowStr,
    sourceAgent,
    targetId,
    project: state.project,
    steps: [
      {
        ok: true,
        title: 'Harvest Session & Git State',
        detail: `Extracted ${rich.recentUsers.length} prompts & ${rich.activeFileList.length} active files from ${sourceAgent} in ${state.project} (${state.branch})`,
      },
      {
        ok: true,
        title: 'Skeletonize AST & 4-Stage Diet',
        detail: `${state.stats.rawTokens.toLocaleString()} -> ${baton.dietTokens.toLocaleString()} tok (-${state.stats.savedPct}%) · ${skelSaved.totalSymbols} symbols indexed · ${baton.redactedCount} secrets masked`,
      },
      {
        ok: Boolean(batonStat && batonStat.size > 0),
        title: 'Persist Baton & Ledger on Disk',
        detail: `${shortenHome(batonFilePath, home)} (${batonStat ? batonStat.size.toLocaleString() : 0}B) + .vicem/ledger.json (${skelSaved.ledgerDiskBytes.toLocaleString()}B)`,
      },
      {
        ok: mountVerified && clipboardChars > 0,
        title: 'Mount Rules & Verify Clipboard',
        detail: mountError || `Mounted ${mountedRel} · Clipboard verified (${clipboardChars.toLocaleString()} chars)`,
      },
      {
        ok: launchResult.ok,
        title: 'Launch Target Agent',
        detail: `${launchResult.detail} [${launchResult.method}]`,
      },
    ],
    batonPreview: baton.markdown,
  };

  HandoffService.record(projectRoot, baton, mountVerified && launchResult.ok ? 'delivered' : 'partial', launchResult.detail);
  cachedTelemetryAt = 0;
  const updated = await collectState();
  return {
    ...updated,
    manualContinuation: HandoffService.manualGuide(projectRoot, targetId),
    support: HandoffService.supportInfo(),
    launchSucceeded: launchMode !== 'off' && launchResult.ok,
    handoffId: baton.id,
    handoffStatus: mountVerified && launchResult.ok ? 'delivered' : 'partial',
    receptionConfirmed: false,
    actionReceipt: `${nowStr} · ${mountVerified && launchResult.ok ? 'Delivered' : 'Partially delivered'} ${sourceAgent} -> ${targetId}; reception unconfirmed (${launchResult.detail})`,
  };
}

import { HTML_PAGE } from './src/gui/template.mjs';
export { HTML_PAGE };

const PORT = Number(process.env.VICEM_GUI_PORT || 4310);

export function readJsonBody(req, maxBytes = 256 * 1024) {
  return new Promise((resolve, reject) => {
    let body = '';
    let received = 0;
    let aborted = false;
    req.on('data', (chunk) => {
      if (aborted) return;
      received += chunk.length;
      if (received > maxBytes) {
        aborted = true;
        const err = new Error('Payload Too Large');
        err.statusCode = 413;
        reject(err);
        return;
      }
      body += chunk;
    });
    req.on('end', () => {
      if (aborted) return;
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        const err = new Error('Invalid JSON payload');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', (err) => {
      if (!aborted) reject(err);
    });
  });
}

export const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);

  if (url.pathname === '/') {
    const initData = await collectState();
    const safeJson = JSON.stringify(initData)
      .replace(/</g, '\\u003c')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
    const hydratedHtml = HTML_PAGE.replace(
      '<script>',
      () => `<script>window.__INITIAL_STATE__ = ${safeJson};\n`
    );
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(hydratedHtml);
    return;
  }

  if (url.pathname === '/logo-dark.png' && fs.existsSync(LOGO_DARK_PATH)) {
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' });
    fs.createReadStream(LOGO_DARK_PATH).pipe(res);
    return;
  }

  if (url.pathname === '/logo-light.png' && fs.existsSync(LOGO_LIGHT_PATH)) {
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' });
    fs.createReadStream(LOGO_LIGHT_PATH).pipe(res);
    return;
  }

  if (url.pathname === '/api/state') {
    const data = await collectState();
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(data));
    return;
  }

  if (url.pathname === '/api/workspace' && req.method === 'POST') {
    try {
      const { projectRoot } = await readJsonBody(req);
      if (projectRoot && typeof projectRoot === 'string' && fs.existsSync(projectRoot) && fs.statSync(projectRoot).isDirectory()) {
        selectedProjectRoot = path.resolve(projectRoot);
        selectedSourceSessionId = null;
        manualActiveAgent = null;
        customGoalOverride = '';
      }
      const updated = await collectState();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(updated));
    } catch (e) {
      res.writeHead(e.statusCode || 500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: typeof e?.message === 'string' ? e.message.split('\n')[0] : 'Request failed' }));
    }
    return;
  }

  if (url.pathname === '/api/add-workspace' && req.method === 'POST') {
    try {
      const { rawPath } = await readJsonBody(req);
      const home = os.homedir();
      let cleaned = String(rawPath || '').trim();
      if (!cleaned) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: `Directory not found: ${rawPath}` }));
        return;
      }
      if (cleaned.startsWith('~/')) {
        cleaned = path.join(home, cleaned.slice(2));
      } else if (cleaned === '~') {
        cleaned = home;
      }
      cleaned = path.resolve(cleaned);
      if (!cleaned || !fs.existsSync(cleaned) || !fs.statSync(cleaned).isDirectory()) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: `Directory not found: ${rawPath}` }));
        return;
      }
      customWorkspacePaths.add(cleaned);
      selectedProjectRoot = cleaned;
      selectedSourceSessionId = null;
      manualActiveAgent = null;
      customGoalOverride = '';
      const updated = await collectState();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(updated));
    } catch (e) {
      res.writeHead(e.statusCode || 500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: typeof e?.message === 'string' ? e.message.split('\n')[0] : 'Request failed' }));
    }
    return;
  }

  if (url.pathname === '/api/source' && req.method === 'POST') {
    try {
      const { agentId, sessionId } = await readJsonBody(req);
      if (agentId) manualActiveAgent = String(agentId);
      if (sessionId !== undefined) selectedSourceSessionId = sessionId ? String(sessionId) : null;
      customGoalOverride = '';
      const updated = await collectState();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(updated));
    } catch (e) {
      res.writeHead(e.statusCode || 500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: typeof e?.message === 'string' ? e.message.split('\n')[0] : 'Request failed' }));
    }
    return;
  }

  if (url.pathname === '/api/sync-diet' && req.method === 'POST') {
    try {
      const home = os.homedir();
      const state = await collectState();
      const projectRoot = state.projectRoot;
      const sourceAgent = state.workingAgentId || 'antigravity';
      const git = GitCollector.collect(projectRoot);
      const rich = harvestRichProjectContext(projectRoot, home, git);
      const effectiveGit = {
        ...git,
        modifiedFiles: rich.activeFileList.length > 0 ? rich.activeFileList : git.modifiedFiles,
      };
      const doneList = [];
      for (const u of rich.recentUsers.slice(0, -1)) doneList.push(`Previous request (completion unverified): "${u}"`);
      for (const a of rich.recentAssistant) doneList.push(`Agent report (unverified): ${a}`);
      for (const f of rich.activeFileList) doneList.push(`Session file reference: \`${f}\``);
      const task = {
        goal: state.taskTitle,
        immediateNext: [
          `Fulfill latest request in ${state.project} (${state.branch}): "${state.taskTitle}"`,
        ],
        done: doneList,
        userPrompts: rich.recentUsers,
      };
      const baton = BatonIaBuilder.build({
        projectRoot,
        sourceAgent,
        targetAgent: 'codex',
        sessionId: rich.sessionId,
        persist: true,
        taskContext: task,
        gitContext: effectiveGit,
        budgetTokens: 4000,
      });
      const skelSaved = collectLiveSkeletonLedger(projectRoot, rich.activeFileList, true);
      ClipboardAdapter.copyNative(baton.markdown);
      const updated = await collectState();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ...updated,
          actionReceipt: `Synced .vicem/BATON.md (${updated.skeletonSummary.batonDiskBytes}B) & .vicem/ledger.json (${skelSaved.totalSymbols} AST symbols)`,
        })
      );
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: typeof e?.message === 'string' ? e.message.split('\n')[0] : 'Sync failed' }));
    }
    return;
  }

  if (url.pathname === '/api/rehydrate' && req.method === 'POST') {
    try {
      const { filePath, symbolName } = await readJsonBody(req);
      const projectRoot = fs.existsSync(selectedProjectRoot) ? selectedProjectRoot : DEFAULT_PROJECT_ROOT;
      const git = GitCollector.collect(projectRoot);
      const rich = harvestRichProjectContext(projectRoot, os.homedir(), git);
      const skel = collectLiveSkeletonLedger(projectRoot, rich.activeFileList, false);
      const diskLedger = DietLedger.load(projectRoot);
      const rawCode =
        diskLedger.getEntry(String(filePath || ''), symbolName ? String(symbolName) : null) ||
        skel.liveLedger.getEntry(String(filePath || ''), symbolName ? String(symbolName) : null) ||
        '// Symbol not found in ledger';
      const code = SecretRedactor.redact(rawCode).sanitized;
      let driftBanner = '';
      try {
        const drift = StalenessDriftGuard.check(projectRoot);
        if (drift.drifted) {
          const driftedList = Array.isArray(drift.driftedFiles) && drift.driftedFiles.length > 0
            ? drift.driftedFiles.join(', ')
            : `${drift.batonHead || 'old'} -> ${drift.currentHead || 'new'}`;
          driftBanner = `// [STALENESS DRIFT WARNING]: Branch/commits changed since Baton snapshot (${driftedList})\n`;
        }
      } catch {}
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          ok: true,
          filePath,
          symbolName,
          rehydratedCode: driftBanner + code,
        })
      );
    } catch (e) {
      res.writeHead(e.statusCode || 500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: typeof e?.message === 'string' ? e.message.split('\n')[0] : 'Request failed' }));
    }
    return;
  }

  if (url.pathname === '/api/toggle-rule' && req.method === 'POST') {
    try {
      const { relPath } = await readJsonBody(req);
      const projectRoot = fs.existsSync(selectedProjectRoot)
        ? selectedProjectRoot
        : DEFAULT_PROJECT_ROOT;
      const targetRel = String(relPath || 'AGENTS.md');
      const allowedRules = new Set([
        'AGENTS.md',
        'CLAUDE.md',
        'GEMINI.md',
        '.cursorrules',
        '.windsurfrules',
        '.clinerules',
        '.github/copilot-instructions.md',
      ]);
      if (!allowedRules.has(targetRel) || !AtomicFs.isSafeRepoFilePath(projectRoot, targetRel)) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ error: `Unsafe rule file path rejected: ${targetRel}` }));
        return;
      }
      const state = await collectState();
      const fp = path.join(projectRoot, targetRel);
      const isMounted =
        fs.existsSync(fp) && fs.readFileSync(fp, 'utf8').includes('<!-- VICEM-BATON-START -->');
      if (isMounted) {
        const cur = fs.readFileSync(fp, 'utf8');
        const stripped = cur
          .replace(/<!-- VICEM-BATON-START -->[\s\S]*<!-- VICEM-BATON-END -->\n?/g, '')
          .trim();
        if (stripped) {
          fs.writeFileSync(fp, stripped + '\n', 'utf8');
        } else {
          fs.rmSync(fp, { force: true });
        }
      } else {
        fs.mkdirSync(path.dirname(fp), { recursive: true });
        const block = `<!-- VICEM-BATON-START -->\n${state.batonMarkdown.trim()}\n<!-- VICEM-BATON-END -->\n`;
        if (fs.existsSync(fp)) {
          const cur = fs.readFileSync(fp, 'utf8');
          fs.writeFileSync(fp, block + '\n' + cur, 'utf8');
        } else {
          fs.writeFileSync(fp, block, 'utf8');
        }
      }
      const updated = await collectState();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(updated));
    } catch (e) {
      res.writeHead(e.statusCode || 500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: typeof e?.message === 'string' ? e.message.split('\n')[0] : 'Request failed' }));
    }
    return;
  }

  if (url.pathname === '/api/goal' && req.method === 'POST') {
    try {
      const { goal } = await readJsonBody(req);
      customGoalOverride = String(goal || '').trim();
      const updated = await collectState();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(updated));
    } catch (e) {
      res.writeHead(e.statusCode || 500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: typeof e?.message === 'string' ? e.message.split('\n')[0] : 'Request failed' }));
    }
    return;
  }

  if (url.pathname === '/api/undo' && req.method === 'POST') {
    try { const {id} = await readJsonBody(req); const result = HandoffService.undo(selectedProjectRoot, id); res.writeHead(200, {'Content-Type':'application/json'}); res.end(JSON.stringify(result)); }
    catch (error) { res.writeHead(409, {'Content-Type':'application/json'}); res.end(JSON.stringify({error:error.message})); }
    return;
  }

  if (url.pathname === '/api/support' && req.method === 'GET') {
    res.writeHead(200, {'Content-Type':'application/json'}); res.end(JSON.stringify(HandoffService.supportInfo())); return;
  }

  if (url.pathname === '/api/history' && req.method === 'GET') {
    try { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(HandoffService.history(selectedProjectRoot))); }
    catch (error) { res.end(JSON.stringify({ error: error.message })); }
    return;
  }

  if (url.pathname === '/api/handoff' && req.method === 'POST') {
    try {
      const { targetId, launchMode, preview, budgetTokens, previewToken } = await readJsonBody(req);
      const updated = await executeRealHandoff(targetId || 'codex', launchMode || 'app', { preview: preview === true, budgetTokens, previewToken });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(updated));
    } catch (e) {
      res.writeHead(e.statusCode || 500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: typeof e?.message === 'string' ? e.message.split('\n')[0] : 'Request failed' }));
    }
    return;
  }

  if (url.pathname === '/api/unmount' && req.method === 'POST') {
    try {
      RuleMountAdapter.unmount(selectedProjectRoot);
      lastHandoffReceipt = null;
      const updated = await collectState();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(updated));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: typeof e?.message === 'string' ? e.message.split('\n')[0] : 'Unmount failed' }));
    }
    return;
  }

  if (url.pathname === '/api/clip' && req.method === 'POST') {
    try {
      await VicemApp.run(['clip'], { projectRoot: selectedProjectRoot, skipLaunch: true });
      const updated = await collectState();
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(updated));
    } catch (e) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: typeof e?.message === 'string' ? e.message.split('\n')[0] : 'Clip failed' }));
    }
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

const isMainGuiModule =
  process.argv[1] &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));

if (isMainGuiModule) {
  server.on('error', (err) => {
    const url = `http://127.0.0.1:${PORT}`;
    if (err && err.code === 'EADDRINUSE') {
      console.log(`[Vicem Utility GUI] Already running at ${url}`);
      if (process.env.VICEM_AUTO_OPEN === '1') {
        openExternalCrossPlatform(url);
      }
      process.exit(0);
    }
    console.error('[Vicem Utility GUI] Server error:', err);
    process.exit(1);
  });

  server.listen(PORT, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${PORT}`;
    console.log(`[Vicem Utility GUI] Running at ${url}`);
    if (process.env.VICEM_AUTO_OPEN === '1') {
      openExternalCrossPlatform(url);
    }
  });
}
