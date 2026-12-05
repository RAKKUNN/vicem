# ADR-0002: Personalized PageRank + Submodular Context File Selection

- **Status:** Accepted
- **Date:** 2026-11-28

## Context
Selecting which repository files to include in a token-budgeted `.vicem/BATON.md` using only 1-hop import heuristics misses critical 2–3 hop architectural hubs (e.g., `entry.ts -> service.ts -> core_types.ts`) and wastes budget on redundant sibling files that import the same utility module.

## Decision
1. **Bounded Multi-Hop Dependency Graph:** `ContextFileRanker.buildDependencyGraph` builds a local import graph (`adj` + `revAdj`, up to 3 hops, capped at 64 nodes) with TS `.js -> .ts` remapping, `@/*` / `~/*` aliases, Python relative imports, and CWE-22 path traversal blocking.
2. **Personalized PageRank (PPR):** Run 15 power-iteration steps with restart probability $\alpha = 0.25$, forward edge weight $1.0$, and reverse edge weight $0.5$, seeded by Tier 1 (error logs), Tier 2 (prompt mentions), and Tier 3 (git modified files).
3. **Submodular Greedy Selection:** Select files within the token budget by maximizing marginal gain over uncovered neighbor coverage + PPR salience normalized by token cost, suppressing redundant siblings.

## Consequences
- **Positive:** Discovers 2–3 hop shared contracts automatically while keeping baton token usage tightly bounded (85.6–92.4% NTR).
- **Trade-off:** Static regex import extraction cannot resolve dynamic runtime `import(variable)` paths.

## Verification
- `test/phase14_v140.test.mjs` (Upgrade 1 PPR & Submodular test) and `npm run bench:gate`.
