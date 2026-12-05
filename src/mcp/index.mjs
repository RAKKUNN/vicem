import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { performance } from 'node:perf_hooks';
import {
  VICEM_VERSION,
  AtomicFs,
  SecretRedactor,
} from '../core/index.mjs';
import {
  CodeSkeletonizer,
} from '../ast/index.mjs';
import {
  DietLedger,
} from '../diet/index.mjs';
import {
  GitCollector,
  DeterministicTaskExtractor,
  SmartInferenceEngine,
} from '../harvesters/index.mjs';
import {
  SkeletonWriteGuard,
  SecretCommitGuard,
  StalenessDriftGuard,
  SafetyGuardEngine,
} from '../security/index.mjs';
import {
  CacheTelemetryLedger,
  DecisionPinStore,
  BatonIaBuilder,
} from '../baton/index.mjs';
import {
  UxFormatter,
  SmartPatchApplier,
} from '../delivery/index.mjs';

// ============================================================================
// PHASE 6: DUAL-ERA MCP SERVER, PROACTIVE PTY WRAPPER & FULL CLI ROUTER
// ============================================================================

/**
 * Task 6.1: Dual-Era JSON-RPC 2.0 stdio MCP Server Adapter (SRS C-08 / UC-12..14, UC-20 / TC-GUARD-03)
 * Strictly writes ONLY valid newline-delimited JSON-RPC 2.0 frames to stdout.
 */
export class McpServerAdapter {
  constructor(projectRoot = process.cwd()) {
    this.projectRoot = path.resolve(projectRoot);
  }

  static getToolsList() {
    return [
      {
        name: 'vicem_create_baton',
        description:
          'Creates a compressed U-Shaped Context Baton (.vicem/BATON.md) and symbol ledger (.vicem/ledger.json) from the current project session and git state. Use at session end or before quota limits to hand off work; do not use to read an existing baton (vicem_read_baton), restore a skeletonized function (vicem_rehydrate), or validate edits (vicem_check_guard). Compresses context by skeletonizing unchanged functions >=12 lines into .vicem/ledger.json while keeping signatures intact. Idempotently overwrites .vicem/BATON.md, .vicem/baton.json, and .vicem/ledger.json after saving a rollback snapshot in .vicem/snapshots/, with secret redaction and zero source file mutations (no auth or rate limits). Parameter semantics: goal overrides auto-extracted session intent in Section 1; targetAgent tailors receiver rules (default "codex"); budgetTokens (500-128000, default 4000) controls skeletonization depth. Returns the generated Markdown baton (isError=false).',
        annotations: {
          title: 'Create Context Baton',
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
        inputSchema: {
          type: 'object',
          properties: {
            goal: {
              type: 'string',
              description:
                'Optional explicit engineering goal override for Section 1 (e.g., "Fix JWT refresh race in src/auth.ts"). If omitted, inferred from active session history and git diff.',
            },
            targetAgent: {
              type: 'string',
              enum: ['claude', 'codex', 'cursor', 'antigravity', 'gemini', 'windsurf', 'vscode', 'web', 'ide'],
              default: 'codex',
              description:
                'Destination AI coding agent identifier used to format receiver instructions (default: "codex").',
            },
            budgetTokens: {
              type: 'number',
              minimum: 500,
              maximum: 128000,
              default: 4000,
              description:
                'Maximum token budget governing how aggressively Tier 3/4 context files are skeletonized (default: 4000, range: 500-128000).',
            },
            decisions: {
              type: 'array',
              items: { type: 'string' },
              description:
                'Optional architectural decisions or hard constraints to persist in .vicem/decisions.json at 100% salience across sessions.',
            },
            compactAll: {
              type: 'boolean',
              default: false,
              description:
                'When true, packs the entire repository structurally (minLines=2, sampled JSON/CSV/SQL, stripped comments) while keeping 100% of elided functions restorable in .vicem/ledger.json.',
            },
          },
          additionalProperties: false,
        },
      },
      {
        name: 'vicem_read_baton',
        description:
          'Reads the current .vicem/BATON.md handoff document and checks whether git HEAD has drifted from .vicem/baton.json. Use first when starting a handed-off session to inspect the goal, next steps, and Section 6 Diet Ledger index; do not use to create a baton (vicem_create_baton), restore an individual function body (vicem_rehydrate), or validate code diffs (vicem_check_guard). Read-only local operation (no auth, rate limits, or file mutations). Returns the full BATON.md text with isError=false; if git HEAD moved ahead of the baton commit, the call still succeeds and prepends a "> ⚠️ [STALENESS DRIFT WARNING]" banner with both commit hashes so you can check git diff before editing. Returns isError=true if .vicem/BATON.md does not exist.',
        annotations: {
          title: 'Read Context Baton',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
        inputSchema: {
          type: 'object',
          properties: {},
          additionalProperties: false,
        },
      },
      {
        name: 'vicem_rehydrate',
        description:
          'Restores the exact, secret-redacted source code of a skeletonized function, method, or class from .vicem/ledger.json so you never write { ... } placeholders. Use after vicem_read_baton whenever you need to inspect or edit a symbol listed in .vicem/BATON.md Section 6 (Diet Ledger); do not use to read the full baton (vicem_read_baton), build a baton (vicem_create_baton), or check diff safety (vicem_check_guard). Parameter semantics: file_path (repo-relative POSIX path validated against path traversal) and symbol_name must match a ledger entry (camelCase filePath/symbolName aliases also accepted). Read-only lookup (no auth, rate limits, or disk writes): returns the redacted source code (isError=false), prepending a "// ⚠️ [STALENESS DRIFT WARNING]" comment if git HEAD or the on-disk file changed since snapshot. If the symbol is missing or was not skeletonized, returns isError=true with a not-found message so you can read the file directly.',
        annotations: {
          title: 'Rehydrate Skeletonized Symbol',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
        inputSchema: {
          type: 'object',
          properties: {
            file_path: {
              type: 'string',
              description:
                'Repository-relative POSIX file path as listed in .vicem/BATON.md Section 6 (e.g., "src/auth.ts" or "vicem.mjs").',
            },
            symbol_name: {
              type: 'string',
              description:
                'Exact function, method, or class name to restore from .vicem/ledger.json (or comma-separated names like "parseCFamily,classifyCBlockHeader" for batch rehydration).',
            },
            include_callees: {
              type: 'boolean',
              default: false,
              description:
                'When true, also restores 1-hop same-file functions called by symbol_name in a single round-trip.',
            },
          },
          required: ['file_path', 'symbol_name'],
          additionalProperties: false,
        },
      },
      {
        name: 'vicem_check_guard',
        description:
          'Verifies a code snippet or git diff against three safety checks: (1) SkeletonWriteGuard (blocks "{ ... }", "/* ... */", "⋮", or stub "pass" placeholders written into code files), (2) SecretCommitGuard (blocks raw API keys/credentials, leaked "‹REDACTED:...›" tokens, and baton markers), and (3) StalenessDriftGuard (flags git HEAD drift from .vicem/baton.json). Use before committing or finalizing edits to skeletonized files; do not use to read baton state (vicem_read_baton) or restore elided code (vicem_rehydrate). Parameter semantics: pass diff_text to inspect a specific unified diff or code snippet; omitting diff_text falls back to inspecting staged and unstaged working tree changes (git diff HEAD). Non-mutating read-only check (no auth, rate limits, or file overwrites): returns "OK: All 3 Safety Guards passed." (isError=false) when clean, or isError=true with per-violation findings and self-healing remediation prompts when a guard trips.',
        annotations: {
          title: 'Check Safety Guards',
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
        inputSchema: {
          type: 'object',
          properties: {
            diff_text: {
              type: 'string',
              description:
                'Optional unified git diff or raw code snippet to validate. When omitted, defaults to inspecting live working tree and staged changes against HEAD (git diff HEAD).',
            },
          },
          additionalProperties: false,
        },
      },
    ];
  }

  static getResourcesList() {
    return [
      {
        uri: 'vicem://baton/current',
        name: 'Current Context Baton (.vicem/BATON.md)',
        description: 'U-Shaped Context Baton with 0-100% salience percentiles, AST effect tags, failed attempts, and symbol index.',
        mimeType: 'text/markdown',
      },
      {
        uri: 'vicem://ledger/index',
        name: 'Diet Ledger & Call-Graph Index (.vicem/ledger.json)',
        description: 'Symbol metadata index including 0-100% salience percentiles, purity/effect tags, and 1-hop calls/calledBy edges.',
        mimeType: 'application/json',
      },
      {
        uri: 'vicem://salience/report',
        name: 'Context Salience Percentile Report (0-100%)',
        description: 'Ranked file, symbol, constraint, and failed-attempt salience scores from .vicem/baton.json.',
        mimeType: 'application/json',
      },
      {
        uri: 'vicem://metrics/cache',
        name: 'Skeleton Cache Hit Rate & Net Token Metrics (.vicem/metrics.json)',
        description: 'Live L1/L2 skeleton cache hit rate, rehydration RPC latency, and net effective token reduction.',
        mimeType: 'application/json',
      },
    ];
  }

  async handleRequest(req) {
    if (!req || typeof req !== 'object') return null;
    const { id, method, params } = req;

    // Notifications (no id) do not return a response frame
    if (id === undefined || id === null) {
      return null;
    }

    try {
      if (method === 'initialize') {
        const clientVersion = params?.protocolVersion || '2025-11-25';
        const supportedVersion =
          clientVersion === '2024-11-05' ? '2024-11-05' : '2025-11-25';
        return {
          jsonrpc: '2.0',
          id,
          result: {
            protocolVersion: supportedVersion,
            capabilities: {
              tools: { listChanged: false },
              resources: { subscribe: false, listChanged: false },
            },
            serverInfo: {
              name: 'vicem-mcp',
              version: VICEM_VERSION,
            },
          },
        };
      }

      if (method === 'ping') {
        return { jsonrpc: '2.0', id, result: {} };
      }

      if (method === 'resources/list') {
        return { jsonrpc: '2.0', id, result: { resources: McpServerAdapter.getResourcesList() } };
      }

      if (method === 'resources/read') {
        const uri = params?.uri;
        if (uri === 'vicem://baton/current') {
          const p = path.join(this.projectRoot, '.vicem', 'BATON.md');
          const text = fs.existsSync(p) ? SecretRedactor.redact(fs.readFileSync(p, 'utf8')).sanitized : 'No .vicem/BATON.md found.';
          return { jsonrpc: '2.0', id, result: { contents: [{ uri, mimeType: 'text/markdown', text }] } };
        }
        if (uri === 'vicem://ledger/index') {
          const ledger = DietLedger.load(this.projectRoot);
          const rawText = JSON.stringify({ batonId: ledger.batonId, symbols: ledger.entries.map(({ content, ...m }) => m) }, null, 2);
          const text = SecretRedactor.redact(rawText).sanitized;
          return { jsonrpc: '2.0', id, result: { contents: [{ uri, mimeType: 'application/json', text }] } };
        }
        if (uri === 'vicem://salience/report') {
          const p = path.join(this.projectRoot, '.vicem', 'baton.json');
          let raw = {};
          try { if (fs.existsSync(p)) raw = JSON.parse(fs.readFileSync(p, 'utf8')); } catch {}
          const rawText = JSON.stringify({
            id: raw.id || null,
            salience: raw.salience || { scale: 'percentile_0_100', files: [], symbols: [] },
            failedAttempts: raw.task?.failedAttempts || [],
            constraints: raw.task?.constraints || [],
          }, null, 2);
          const text = SecretRedactor.redact(rawText).sanitized;
          return { jsonrpc: '2.0', id, result: { contents: [{ uri, mimeType: 'application/json', text }] } };
        }
        if (uri === 'vicem://metrics/cache') {
          const loaded = CacheTelemetryLedger.load(this.projectRoot);
          const summary = CacheTelemetryLedger.computeStats(loaded);
          const rawText = JSON.stringify({ ...(loaded || { version: VICEM_VERSION, batonId: null }), summary }, null, 2);
          const text = SecretRedactor.redact(rawText).sanitized;
          return { jsonrpc: '2.0', id, result: { contents: [{ uri, mimeType: 'application/json', text }] } };
        }
        return { jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown resource URI: ${uri}` } };
      }

      if (method === 'tools/list') {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            tools: McpServerAdapter.getToolsList(),
          },
        };
      }

      if (method === 'tools/call') {
        const toolName = params?.name;
        const args = params?.arguments || {};

        if (toolName === 'vicem_create_baton') {
          const detected = await SmartInferenceEngine.autoDetectSource(this.projectRoot);
          const session = detected.harvester ? await detected.harvester.harvestSession() : null;
          const git = GitCollector.collect(this.projectRoot);
          const task = DeterministicTaskExtractor.extract(session?.rawEvents || [], git);
          if (args.goal) task.goal = args.goal;
          if (Array.isArray(args.decisions)) {
            for (const d of args.decisions) DecisionPinStore.pin(this.projectRoot, d);
          }

          const baton = BatonIaBuilder.build({
            projectRoot: this.projectRoot,
            sourceAgent: detected.agent,
            targetAgent: args.targetAgent || 'codex',
            taskContext: task,
            gitContext: git,
            budgetTokens: args.budgetTokens || (args.compactAll ? 64000 : 4000),
            compactAll: Boolean(args.compactAll),
            decisions: Array.isArray(args.decisions) ? args.decisions : [],
          });
          return {
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: baton.markdown }],
              isError: false,
            },
          };
        }

        if (toolName === 'vicem_read_baton') {
          const batonPath = path.join(this.projectRoot, '.vicem', 'BATON.md');
          if (!fs.existsSync(batonPath)) {
            return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'No .vicem/BATON.md found in project.' }], isError: true } };
          }
          const md = fs.readFileSync(batonPath, 'utf8');
          const drift = StalenessDriftGuard.check(this.projectRoot);
          const driftBanner = drift.drifted
            ? `> ⚠️ [STALENESS DRIFT WARNING]: Baton was created at commit ${drift.batonHead}, but current HEAD is ${drift.currentHead}.\n\n`
            : '';
          return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: driftBanner + md }], isError: false } };
        }

        if (toolName === 'vicem_rehydrate') {
          const t0 = performance.now();
          const filePath = args.file_path || args.filePath;
          const rawSymArg = String(args.symbol_name || args.symbolName || '');
          const requestedSymbols = rawSymArg
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          const includeCallees = Boolean(args.include_callees || args.includeCallees);
          const ledger = DietLedger.load(this.projectRoot);

          const targetEntries = [];
          const seenSyms = new Set();
          for (const sym of requestedSymbols) {
            const obj = ledger.getEntryObject(filePath, sym);
            if (obj && !seenSyms.has(obj.symbolName)) {
              seenSyms.add(obj.symbolName);
              targetEntries.push(obj);
              if (includeCallees && Array.isArray(obj.calls)) {
                for (const callee of obj.calls) {
                  const calleeObj = ledger.getEntryObject(filePath, callee);
                  if (calleeObj && !seenSyms.has(calleeObj.symbolName)) {
                    seenSyms.add(calleeObj.symbolName);
                    targetEntries.push(calleeObj);
                  }
                }
              }
            }
          }

          if (targetEntries.length === 0) {
            return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: `Symbol '${rawSymArg}' in '${filePath}' not found in .vicem/ledger.json.` }], isError: true } };
          }

          const combinedRaw = targetEntries.map((e) => e.content).join('\n\n');
          const { sanitized } = SecretRedactor.redact(combinedRaw);
          const drift = StalenessDriftGuard.check(this.projectRoot);
          let warn = drift.drifted ? `// ⚠️ [STALENESS DRIFT WARNING]: Baton commit ${drift.batonHead} != HEAD ${drift.currentHead}.\n` : '';
          let liveDiskAppendix = '';
          if (filePath && AtomicFs.isSafeRepoFilePath(this.projectRoot, filePath)) {
            const abs = path.resolve(this.projectRoot, filePath);
            if (fs.existsSync(abs)) {
              const diskSanitized = SecretRedactor.redact(fs.readFileSync(abs, 'utf8')).sanitized;
              if (!diskSanitized.includes(sanitized.trim())) {
                if (!warn) {
                  warn = `// ⚠️ [STALENESS DRIFT WARNING]: '${filePath}' modified on disk since ledger snapshot.\n`;
                }
                const { ledger: liveDiskLedger } = CodeSkeletonizer.skeletonize(filePath, diskSanitized, { minLines: 1 });
                const liveSnippets = [];
                for (const entry of targetEntries) {
                  const liveCode = liveDiskLedger.getEntry(filePath, entry.symbolName);
                  if (liveCode) {
                    liveSnippets.push(liveCode.trim());
                  } else {
                    const span = SmartPatchApplier.findUniqueSymbolSpanInFile(diskSanitized, entry.symbolName);
                    if (span) liveSnippets.push(diskSanitized.slice(span.startIdx, span.endIdx).trim());
                  }
                }
                if (liveSnippets.length > 0) {
                  liveDiskAppendix = `\n\n// --- [LIVE DISK IMPLEMENTATION (Updated Since Baton Snapshot)] ---\n${liveSnippets.join('\n\n')}`;
                }
              }
            }
          }
          const finalResponseText = warn + sanitized + liveDiskAppendix;
          CacheTelemetryLedger.recordRehydrate(this.projectRoot, {
            filePath,
            requestedSymbols,
            includeCallees,
            matchedEntries: targetEntries,
            responseText: finalResponseText,
            latencyMs: performance.now() - t0,
          });
          return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: finalResponseText }], isError: false } };
        }

        if (toolName === 'vicem_check_guard') {
          const res = SafetyGuardEngine.verifyAndProtect(this.projectRoot, args.diff_text || null, { autoRestore: false });
          if (!res.passed) {
            const selfHealPrompts = res.violations.map((v) => UxFormatter.renderAgentSelfHealPrompt(v));
            return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: selfHealPrompts.join('\n') }], isError: true } };
          }
          return { jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'OK: All 3 Safety Guards passed (+ Injection Guard clean).' }], isError: false } };
        }

        return { jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown tool: ${toolName}` } };
      }

      return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
    } catch (err) {
      return { jsonrpc: '2.0', id, error: { code: -32603, message: err.message || 'Internal MCP server error' } };
    }
  }

  startStdio(inputStream = process.stdin, outputStream = process.stdout) {
    const rl = readline.createInterface({ input: inputStream, terminal: false });
    this._queue = Promise.resolve();
    rl.on('line', (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      this._queue = this._queue.then(async () => {
        try {
          const req = JSON.parse(trimmed);
          const resp = await this.handleRequest(req);
          if (resp) {
            outputStream.write(JSON.stringify(resp) + '\n');
          }
        } catch {
          outputStream.write(
            JSON.stringify({
              jsonrpc: '2.0',
              id: null,
              error: { code: -32700, message: 'Parse error' },
            }) + '\n'
          );
        }
      });
    });
    return rl;
  }
}

/**
 * Task 6.2: Proactive Quota Radar, TTY Sanitizer & PTY Wrapper (`vicem wrap`)
 * (SRS C-09, UX-05 / UC-19 / TC-UX-07)
 */
