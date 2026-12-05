# ADR-0003: Fixed-Point Cross-File Side-Effect Propagation & Conservative `[unknown]` Tagging

- **Status:** Accepted
- **Date:** 2026-11-29

## Context
When `CodeSkeletonizer` elides function bodies, receiving agents rely on inline purity annotations (`[pure]` vs `[effects: ...]`) to decide whether a symbol can be skipped without calling `vicem_rehydrate`. In v1.3.0, 1-hop propagation missed multi-hop cross-file side effects (`entry.ts -> mid.ts -> sink.ts` writing to disk) and could label functions calling unresolved external helpers as `[pure]` (a **false-pure** soundness bug).

## Decision
1. **Fixed-Point Propagation:** `SideEffectAnalyzer.propagateCrossFileEffects` iterates to a fixed point across intra-file and cross-file local imports so transitive effects (`fs-write`, `proc`, `net`, `state`, `fs-read`, `throws`) propagate across arbitrary hop depths in the indexed graph.
2. **Conservative `[unknown]` Fallback:** Any function invoking an unresolved external call (outside a strict allowlist of pure built-ins such as `Math.*`, `Array.isArray`, `JSON.stringify`) is tagged `[unknown]` rather than `[pure]`.
3. **Zero False-Pure Invariant:** A function with a real or potentially hidden side effect must never be emitted as `[pure]`.

## Consequences
- **Positive:** Eliminates false-pure hallucinations during security audits and targeted refactors while preserving ~60% RPC reduction on provably pure helpers.
- **Trade-off:** Some genuinely pure third-party library calls are conservatively marked `[unknown]`, prompting an extra `vicem_rehydrate` only when relevant.

## Verification
- `test/phase14_v140.test.mjs` (v1.4.1 Soundness Patch test) and `scripts/eval-pareto.mjs` (False-Pure Rate = 0.0% gate).
