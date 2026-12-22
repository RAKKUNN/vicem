<p align="left">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/logo-dark-transparent.png" />
    <source media="(prefers-color-scheme: light)" srcset="./assets/logo-light-transparent.png" />
    <img src="./assets/logo.png" width="88" height="88" alt="Vicem Logo" />
  </picture>
</p>

# Vicem — Diet the Context, Pass the Baton

<p align="left">
  <a href="https://www.npmjs.com/package/vicem-cli"><img src="https://img.shields.io/npm/v/vicem-cli?color=CB3837&label=npm%20(vicem-cli)" alt="npm vicem-cli" /></a>
  <a href="https://github.com/RAKKUNN/vicem/releases/tag/v1.5.0"><img src="https://img.shields.io/badge/release-v1.5.0-10B981" alt="Release v1.5.0" /></a>
  <a href="https://github.com/RAKKUNN/vicem/actions/workflows/ci.yml"><img src="https://github.com/RAKKUNN/vicem/actions/workflows/ci.yml/badge.svg" alt="CI Status" /></a>
  <img src="https://img.shields.io/badge/dependencies-0-3B82F6" alt="Zero Dependencies" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-F59E0B" alt="MIT License" /></a>
</p>

<p align="left">
  <a href="https://hol.org/guard/extensions/mcp.vicem"><img src="https://img.shields.io/badge/HOL_Guard%20|%20Vicem_Context_Baton_MCP-2E5AAC?logo=shield&logoColor=white" alt="Reviewed by HOL Guard" /></a>
  <a href="https://glama.ai/mcp/servers/RAKKUNN/vicem"><img src="https://glama.ai/mcp/servers/RAKKUNN/vicem/badges/score.svg" alt="Vicem MCP server rated A on Glama" /></a>
  <a href="https://mcp.so/servers/vicem"><img src="https://img.shields.io/badge/MCP.so-Listed-0F172A?logo=modelcontextprotocol&logoColor=white" alt="Listed on MCP.so" /></a>
  <a href="https://mcpservers.org/servers/rakkunn/vicem"><img src="https://mcpservers.org/badge.svg" alt="Listed on mcpservers.org" /></a>
  <a href="https://www.tensorblock.co/mcp/servers/github-rakkunn-vicem-2aa76e9f"><img src="https://mcp-index.tensorblock.co/v1/servers/github-rakkunn-vicem-2aa76e9f/badge.svg" alt="Indexed on TensorBlock MCP Index" /></a>
</p>

<!-- vicem-i18n-switcher:start -->
<p align="left">
  🌐 <strong>English</strong> ·
  <a href="./docs/i18n/README.ko.md">한국어</a> ·
  <a href="./docs/i18n/README.ja.md">日本語</a> ·
  <a href="./docs/i18n/README.zh-CN.md">简体中文</a> ·
  <a href="./docs/i18n/README.zh-TW.md">繁體中文</a> ·
  <a href="./docs/i18n/README.es.md">Español</a> ·
  <a href="./docs/i18n/README.fr.md">Français</a> ·
  <a href="./docs/i18n/README.de.md">Deutsch</a> ·
  <a href="./docs/i18n/README.pt-BR.md">Português</a> ·
  <a href="./docs/i18n/README.ru.md">Русский</a> ·
  <a href="./docs/i18n/README.hi.md">हिन्दी</a>
</p>
<!-- vicem-i18n-switcher:end -->

> **Hit Claude Code's 5-hour quota mid-feature, or watching Cursor / Codex crawl after 150k tokens of context rot?**
>
> **Vicem** keeps your coding agent fast and portable with **`0` npm dependencies** and **`0` network calls**:
> - **84.4–92.2% Net Token Reduction** — Compacts active sessions via reversible AST skeletons and on-demand MCP rehydration ([Measured Eval](./docs/BENCHMARK.md)).
> - **Real-Time Observation Masking** — Slims noisy `Bash`/`Read` tool outputs on the fly (`PostToolUse`) while archiving 100% lossless raw logs.
> - **3-Second Agent Handoff** — Passes a hardened `.vicem/BATON.md` across Claude Code, Cursor, Codex CLI, Gemini CLI, Windsurf, Antigravity IDE, and Web AI.
>
> ⭐ **Tip:** Click **Star** (top-right) to bookmark this repo for your next quota limit or context-rot rescue.

<p align="center">
  <a href="https://rakkunn.github.io/vicem/assets/promo.mp4">
    <img src="./assets/promo.gif" width="100%" alt="Vicem saves Claude Code context to BATON.md so you can continue in Codex. Run npx -y vicem-cli codex." />
  </a>
  <br />
  <sub>🎬 <strong>Switch agents. Keep context. · 15s</strong> — <a href="https://rakkunn.github.io/vicem/assets/promo.mp4">Watch in 1080p60 with sound (MP4)</a> · <a href="https://rakkunn.github.io/vicem/docs/links.html">All Links &amp; Quick Copy</a></sub>
</p>

---

## ⚡ 10-Second Quick Start (`npx` — Zero Install)

### 1. Run the Local Handoff GUI or Pass a Baton Immediately
```bash
# Launch the local Handoff GUI (3-step guided handoff, preview confirmation & manual recovery)
npx -y vicem-cli gui

# Or pack a compressed baton from your current repo & hand off in 1 command
npx -y vicem-cli codex
npx -y vicem-cli claude
npx -y vicem-cli cursor

# Or auto-configure global `vicem` CLI + MCP servers across all installed agents
npx -y vicem-cli setup
```

### 2. Add as an Agent Skill & MCP Server in 1 Line (Claude Code / Codex / Cursor)
```bash
# Install the Agent Skill globally (Claude Code, Cursor, Codex, Antigravity, Windsurf)
npx skills add RAKKUNN/vicem -g

# Claude Code MCP Server
claude mcp add vicem -- npx -y vicem-cli mcp

# OpenAI Codex CLI MCP Server
codex mcp add vicem -- npx -y vicem-cli mcp
```

<details>
<summary><strong>Cursor / Windsurf / Claude Desktop (<code>mcp.json</code> config)</strong></summary>

Add to `~/.cursor/mcp.json`, `~/.codeium/windsurf/mcp_config.json`, or `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "vicem": {
      "command": "npx",
      "args": ["-y", "vicem-cli", "mcp"]
    }
  }
}
```
</details>

<p align="left">
  <a href="https://rakkunn.github.io/vicem/"><strong>🌐 Try Zero-Install Browser Sandbox (GitHub Pages)</strong></a> ·
  <a href="https://www.npmjs.com/package/vicem-cli"><strong>📦 npm (vicem-cli / @rakkunn/vicem)</strong></a> ·
  <a href="./docs/BENCHMARK.md"><strong>📊 Cache Hit Rate &amp; Break-Even Eval</strong></a> ·
  <a href="./SECURITY.md"><strong>🔒 Security &amp; Zero-Network Proof</strong></a>
</p>

---

## Visual Overview

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/gui-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="./assets/gui-light.png" />
    <img src="./assets/gui-dark.png" width="100%" alt="Vicem Guided Handoff GUI (Dark & Light Mode)" />
  </picture>
</p>

1. **Review your work (`01 · Source conversation`)**: Select the active project and source conversation, and inspect or edit the extracted handoff goal.
2. **Choose a destination (`02 · Choose a destination`)**: Pick the target agent (`Claude Code`, `OpenAI Codex`, `Cursor`, `Antigravity`, `Gemini CLI`, `Windsurf`, `VS Code`, `Web Chat`) and delivery action (`Open the app`, `Open in terminal`, or `Prepare handoff only`).
3. **Review and hand off (`03 · Review handoff`)**: Inspect the exact `.vicem/BATON.md` summary before anything is written or launched. If automatic launch is unavailable, copy the saved `BATON.md` path, shell continuation command, and start prompt directly from the recovery panel.

```text
$ npx -y vicem-cli codex

  ╭─ VICEM CONTEXT BATON & DIET RECEIPT ──────────────────────────────────╮
  │ Source Session : Claude Code (sess-9f3a2c · 42 turns harvested)       │
  │ Context Diet   : 184,200 tok ($2.76) ──► 14,800 tok ($0.22) [-91.9%]  │
  │ Code Skeletons : 18 files compressed (31 bodies indexed in ledger)    │
  │ Security Guard : 2 secrets redacted (OPENAI_KEY, AWS_ACCESS_KEY)      │
  │ Relay Target   : OpenAI Codex CLI (interactive TTY handoff ready)     │
  ╰───────────────────────────────────────────────────────────────────────╯
[OK] [Vicem] Baton written to .vicem/BATON.md (182ms). Launching codex...
```

---

## How Side-Effect-Tagged AST Skeletonization + MCP Rehydration Works

Instead of lossy LLM summarization that forgets exact type contracts or hides side effects, Vicem keeps all imports, types, and signatures intact inside `.vicem/BATON.md`, annotates every elided body with **deterministic AST purity & side-effect tags** (`[pure]` vs `[effects: fs-write, proc, net, state, fs-read, throws, async]` with multi-hop fixed-point cross-file propagation up to 8 hops, and conservative `[unknown]` tagging for unresolved external calls — `0%` false-pure rate), and indexes raw bodies in `.vicem/ledger.json`:

```ts
// What the receiving agent sees in .vicem/BATON.md (disk file untouched):
export interface JwtPayload { sub: string; exp: number; role: 'admin' | 'user'; }
export function normalizeBearerHeader(rawHeader: string): string { /* ... [pure] */ }
export async function verifySessionToken(rawToken: string, secret: string): Promise<JwtPayload> { /* ... [effects: fs-read, throws, async] */ }
```

When the receiving agent actually needs to edit `verifySessionToken`, it calls the MCP tool **`vicem_rehydrate("src/auth.ts", "verifySessionToken")`** (optionally with `include_callees: true`) for SHA-256-checked, secret-redacted AST rehydration on demand — while `.vicem/metrics.json` (`vicem stats`) tracks your live **Skeleton Cache Hit Rate (`CHR`)** and **Net Token Reduction (`NTR`)** ([see full benchmark & break-even curve](./docs/BENCHMARK.md)).

| Pipeline Stage | Before Vicem (Raw Session) | After Vicem Baton & Diet (v1.5.0) | Measured Impact |
| :--- | :--- | :--- | :--- |
| **1. Session Handoff** | 40+ turns of raw JSONL / SQLite history locked in one tool | Extracts `Goal`, `Done`, `Failed Attempts`, `Immediate NEXT` & `git diff` into `.vicem/BATON.md` | **< 3s handoff** across 12+ CLI, IDE & Web AI agents |
| **2. Side-Effect AST + PPR/Submodular Engine** | Full source files with unchanged function bodies (`~62,400 tok`) | Personalized PageRank + Submodular Greedy file selection; signatures + `[pure]` / `[effects: ...]` / `[unknown]` tags; bodies in `.vicem/ledger.json` | **90.3–100% cache hit rate**, **-84.4% to -92.2% net tokens**, **0% false-pure** ([eval](./docs/BENCHMARK.md)) |
| **3. Real-Time Observation Masker & Slimmer** | Verbose `Bash` test logs & huge `Read` outputs (`~45,000 tok`) | `PostToolUse` hook (`vicem hook observe` / `vicem mask`) archives raw to `.vicem/raw/` & returns slimmed errors/skeletons | **-95% log noise** (every turn) |
| **4. Data & Noise Gate** | Lockfiles, build bundles, and huge JSON / CSV / SQL dumps | Lockfiles dropped; data files reduced to inferred schema + 2 sample rows | **-98% data bloat** |
| **5. 4-Pillar Safety & Injection Guard** | Plaintext `.env` keys, skeleton stub writes, or indirect prompt-injection in logs | Regex + Shannon-entropy secret scrubbing, `BatonInjectionGuard` (Unicode Trojan / fence-escape / hijack defanging) & `SkeletonWriteGuard` | **4-layer defense** & **`0` npm dependencies** |

### Architectural Benchmark vs. Existing Context Packers

Measured on Apple M2 Pro (`darwin-arm64`, Node `v25.9.0`, `/usr/bin/time -l` median of 5 runs, OpenAI `o200k_base` BPE tokenizer) on a polyglot JS/TS/Python/JSON repository (`87,460` total tokens / `70,682` code-only tokens, containing an inline test secret and an untrusted prompt-injection comment):

| Tool (Anonymized) | Install Footprint (Deps) | Median Time | Peak RSS | Output (`o200k_base`) | Reduction | Reversible Bodies (`rehydrate`) | Secret / Injection Defense |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Vicem v1.5.0 (`diet` — Task Baton + Hot-Expand)** | **0.47 MB (`0`)** | **133 ms** | **55 MB** | **1,051 tok** | **-98.8%** | **Yes (active fn inline, 0 RPC)** | **Redacted / Defanged** |
| **Vicem v1.5.0 (`vicem map` — Whole-Repo Map)** | **0.47 MB (`0`)** | **161 ms** | **77 MB** | **8,678 tok** | **-90.1%** | **Yes (221 symbols via MCP)** | **Redacted / Defanged** |
| **Vicem v1.5.0 (`--compact-all` Full Baton)** | **0.47 MB (`0`)** | **219 ms** | **77 MB** | **9,721 tok** | **-88.9%** | **Yes (221 symbols via MCP)** | **Redacted / Defanged** |
| Tool A (AST Packer, `--compress` Full) | ~102 MB (`84`) | 333 ms | 208 MB | 18,587 tok | -78.7% | No (one-way deletion) | Secrets only / Injection leaked |
| Tool A (AST Packer, `--compress` Code-Only) | ~102 MB (`84`) | 331 ms | 207 MB | 9,844 tok | -86.1%* | No (one-way deletion) | Secrets only / Injection leaked |
| Tool B (Python Repo Ingestor) | ~25 MB | 419 ms | 145 MB | 79,650 tok | -8.9% | Full raw dump | Leaked / Leaked |
| Tool C (XML Repo Packer, Default) | ~102 MB (`84`) | 274 ms | 164 MB | 79,934 tok | -8.6% | Full raw dump | Leaked / Leaked |
| Baseline (Raw File Concatenator) | ~0.2 MB | 36 ms | 18 MB | 87,537 tok | 0% | Full raw dump | Leaked / Leaked |

<p align="center">
  <img src="./assets/benchmark-comparison.png" width="100%" alt="Vicem v1.5.0 vs. Context Packers — 87.5k-Token Polyglot Repo" />
</p>
<p align="center">
  <img src="./assets/benchmark-breakeven.png" width="100%" alt="Vicem v1.5.0 End-to-End Net Token Reduction & Break-Even Curve" />
</p>

<sub>*Code-only comparison (`70,682` raw code tokens, excluding JSON fixtures): `vicem map` produces **8,583 tok (-87.9%)** in **160 ms** while keeping all 221 elided functions restorable on demand via `vicem_rehydrate`. Multi-budget Pareto gate (`npm run eval:pareto`, `1,000–16,000` tok): **-66.0% to -89.4% NTR**, **100% SHA-256 rehydration fidelity**, and **0% false-pure rate** (`5/5` soundness checks). See [`docs/BENCHMARK.md`](./docs/BENCHMARK.md) for the reproducible `S0–S4` evaluation.</sub>

---

## Direct CLI Commands & Offline Source Setup

```bash
# 1. Launch the interactive Desktop Utility GUI
vicem gui

# 2. Compact current bloated session in-place (Context Rot Rescue)
vicem self

# 3. Pass baton to any CLI, IDE, or Web AI target
vicem codex | vicem claude | vicem gemini | vicem cursor | vicem windsurf | vicem vscode | vicem web

# 4. Return baton to previous agent & auto-unmount temporary rules
vicem back

# 5. Extract & smart-patch code blocks from a Web AI clipboard reply
vicem land

# 6. 5-sec AI-readiness X-Ray, reversible repo map, decision pinning & live Claude hooks
vicem xray
vicem map
vicem decide "Keep zero npm dependencies and preserve backward-compatible API"
vicem init --agent-hooks   # Installs PreCompact, Stop & PostToolUse (ObservationMasker)

# 7. Inspect Skeleton Cache Hit Rate (CHR), NTR, live Masked Obs & run diagnostics
vicem stats
vicem doctor
npm run bench
```

<details>
<summary><strong>Offline / Air-Gapped Source Clone Installer (No npm required)</strong></summary>

```bash
git clone https://github.com/RAKKUNN/vicem.git && cd vicem
./vicem.mjs setup   # or double-click scripts/setup.command (macOS/Linux) / scripts/setup.bat (Windows)
```
For browser-only air-gapped environments without Node.js, open **`index.html`** directly in Chrome, Edge, Brave, or Safari (enforced by `connect-src 'none'` CSP).
</details>

---

## Supply-Chain Verification & Minimal TCB

Verify zero third-party dependencies and cryptographic artifact integrity in one command:

```bash
# 1. Confirm zero npm dependencies
node -e "console.log(JSON.parse(fs.readFileSync('package.json')).dependencies ?? '0 dependencies')"

# 2. Verify SHA-256 checksums of all core artifacts
shasum -a 256 -c SHA256SUMS

# 3. Run the 783-test automated suite
node --test test/*.test.mjs
```


## Reviewed handoffs and safe recovery

Start the local interface with `node vicem.mjs gui`. Select the project and source conversation, edit the goal, choose the destination and launch mode, then review before delivery. Technical telemetry is available under details.

- `node vicem.mjs codex --preview`: preview without saving handoff artifacts or launching an app.
- `node vicem.mjs codex --preview --json`: structured preview for automation.
- `node vicem.mjs status --json` / `node vicem.mjs history --json`: inspect recorded outcomes.
- `node vicem.mjs undo <handoff-id>`: restore instruction changes for that handoff only. If those instructions have since changed, recovery refuses to overwrite them. This does not undo agent edits to source code.

The GUI rejects a reviewed handoff if its content changes before delivery. Delivery and application launch do not establish that an agent has read the context: reception remains unconfirmed. The preview token is a consistency check, not authentication. Legacy `--dry-run` still writes handoff artifacts; use `--preview` for a read-only preview.

Validation: automated unit/integration tests and local macOS browser checks. Windows/Linux real-agent launch and actual target-agent reception are not certified by these tests. GUI and CLI share preparation, rule mounting, outcome history and instruction recovery; platform launch adapters remain distinct.


See [compatibility verification](docs/COMPATIBILITY.md) for tested operating systems, actual agent read proofs, and limitations.


### Automatic launch and manual continuation

Windows CLI/package behavior is verified in native CI on Node 22 and 24. Windows desktop integration remains Preview; desktop auto-launch on every OS is best effort. [View the passing CI run](https://github.com/RAKKUNN/vicem/actions/runs/41040234570) and [the precise support scope](docs/COMPATIBILITY.md).

If automatic launch fails, the handoff stays saved. The GUI provides **Copy command**, **Copy start prompt**, and the saved file path. Open the destination manually, select your project, and paste the start prompt. CLI failures provide the same guide. Successful delivery does not confirm that an agent read it.
