# ADR-0001: Zero-Dependency Runtime & Acyclic `src/` Module DAG

- **Status:** Accepted
- **Date:** 2026-12-05

## Context
Vicem runs inside developer machines, air-gapped enterprise environments, and privileged AI coding sessions with read access to source trees and local agent stores. Third-party npm dependency trees (often 50–100+ transitive packages) enlarge the Trusted Computing Base (TCB), complicate supply-chain auditing, and increase install latency. At the same time, keeping 8,700+ lines in a single monolithic `vicem.mjs` file degraded maintainability and reviewability.

## Decision
1. **Strict Zero Runtime Dependencies:** `package.json` `dependencies` must remain empty (`0` packages). Only Node.js built-in modules (`node:fs`, `node:crypto`, `node:sqlite`, etc.) are allowed, and core CLI/MCP/Diet modules must never import `node:http`, `node:https`, `node:net`, `node:dns`, or `node:tls`.
2. **Acyclic Domain Modules (`src/`):** Split core logic into 13 domain modules under `src/` (`core`, `ast`, `diet`, `harvesters`, `security`, `baton`, `delivery`, `mcp`, `cli`, `gui`) while keeping `vicem.mjs` and `vicem-gui.mjs` as backward-compatible barrel entrypoints.
3. **Cryptographic & DAG Enforcement:** Every module under `src/` is tracked in `SHA256SUMS` (with `.gitattributes` enforcing `eol=lf` across OSes), and `scripts/check-cycles.mjs` fails CI if any circular import is introduced.

## Consequences
- **Positive:** Sub-200ms cold start, zero supply-chain CVEs from transitive packages, clean domain boundaries, and 100% backward-compatible imports for existing callers.
- **Trade-off:** Custom deterministic parsers (AST skeletonizer, JSON Schema validator) must be maintained in-repo instead of pulling heavy WASM/native parsers.

## Verification
- CI `integrity` job: zero-dep check, `shasum -a 256 -c SHA256SUMS`, `npm run check:cycles`, and `test/phase1.test.mjs` zero-network assertion across all `src/` modules.
