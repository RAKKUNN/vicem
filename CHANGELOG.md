# Changelog

All notable changes to **Vicem** are documented in this file.
This project adheres to [Semantic Versioning](https://semver.org/) and [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [1.5.0] - 2026-12-05

### Added
- Acyclic 13-module `src/` architecture with DAG cycle checker (`scripts/check-cycles.mjs`) and JSDoc `checkJs` config (`tsconfig.check.json`).
- Formal JSON Schema 2020-12 data contracts (`schemas/`) for `baton.json`, `ledger.json`, `metrics.json`, and MCP tools/resources with zero-dependency validator (`scripts/check-schemas.mjs`).
- Architecture Decision Records (`docs/adr/0001`–`0004`) documenting zero-dependency DAG boundaries, PPR+Submodular selection, fixed-point effect propagation, and 4-layer prompt-injection defense.
- Multi-budget Pareto & soundness evaluation suite (`scripts/eval-pareto.mjs`, `docs/EVALUATION.md`) verifying 100% SHA-256 rehydration fidelity and 0% false-pure rate.
- CLI `--version` / `-v` flag (including `--version --json`) powered by unified `VICEM_VERSION` single source of truth.
- Multi-language README support (`README.md` default English + 10 concise translations in `docs/i18n/`) with automated CI drift validator (`scripts/check-i18n.mjs`).
- Benchmark regression gate (`scripts/bench-gate.mjs`), tag-driven release workflow (`.github/workflows/release.yml`), `.gitattributes` (`eol=lf`), and deterministic release sync script (`scripts/sync-release.mjs`).
- Repository governance documents (`CHANGELOG.md`, `CONTRIBUTING.md`, Issue & PR templates).

### Changed
- Unified hardcoded `1.3.0` / `1.4.0` version literals across `vicem.mjs`, `vicem-gui.mjs`, and `scripts/bench.mjs` to `VICEM_VERSION`.
- Expanded `.github/workflows/ci.yml` to enforce OS × Node (`22.x`, `24.x`) test matrix, DAG cycle check, i18n parity, JSON Schema contract check, NTR/CHR benchmark gate, and Pareto soundness gate.
- Organized repository root by moving logos/screenshots/media into `assets/`, `AGENTS.snippet.md` & `links.html` into `docs/`, and 1-click setup launchers into `scripts/`.

### Fixed
- Resolved all 19 CodeQL security alerts (`#51`–`#70`): eliminated shell-mediated command execution (`cmd /c start`) and hardened `GitCollector.execGit` argument validation, plus replaced 9 polynomial-ReDoS patterns with linear-time ($O(n)$) scanners.
- Resolved all Windows CI cross-platform path, `node --permission` sandbox, and LF/CRLF checksum compatibility issues across Node 22.x and 24.x.

## [1.4.1] - 2026-11-29

### Fixed
- Multi-hop fixed-point cross-file side-effect propagation and conservative `[unknown]` tagging for unresolved external calls (`vicem.mjs`).
- Resolved all CodeQL polynomial-ReDoS alerts (`#42`–`#49`) and alert `#50` with regex-free line-comment stripping.

### Documentation
- Anonymized external tool comparison table and added Mermaid token comparison chart in `README.md` and `docs/BENCHMARK.md`.

## [1.4.0] - 2026-11-28

### Added
- Real-time Observation Masking (`PostToolUse` hook via `vicem hook observe` and `vicem mask`).
- Personalized PageRank (PPR) + Submodular Greedy context file selection.
- `vicem xray` 5-second AI-readiness, token waste, and security/injection scorecard.
- Desktop GUI polish and telemetry upgrades.

## [1.3.0] - 2026-11-13

### Added
- Deterministic AST side-effect & purity tags (`[pure]`, `[effects: ...]`).
- Local Skeleton Cache Hit Rate (CHR) & Net Token Reduction (NTR) telemetry (`vicem stats`, `.vicem/metrics.json`).
- 4-layer indirect prompt injection guard (`BatonInjectionGuard`) and reversible whole-repo map (`vicem map`, `--compact-all`).
- Persistent architectural decision pin store (`vicem decide`) and Claude lifecycle hook installer (`vicem init --agent-hooks`).

## [1.2.0] - 2026-11-01

### Added
- Context Salience Engine (`percentile_0_100`), HOL Guard verification badge, and hardened multi-language live disk rehydration.
