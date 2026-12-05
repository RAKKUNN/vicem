# Architecture Decision Records (ADR)

This directory documents key architectural, algorithmic, and security decisions in **Vicem** using the [MADR](https://adr.github.io/madr/) format.

| ID | Title | Status |
| :--- | :--- | :--- |
| [ADR-0001](./0001-zero-dependency-acyclic-dag.md) | Zero-Dependency Runtime & Acyclic `src/` Module DAG | Accepted |
| [ADR-0002](./0002-ppr-submodular-context-selection.md) | Personalized PageRank + Submodular Context File Selection | Accepted |
| [ADR-0003](./0003-fixed-point-effect-propagation.md) | Fixed-Point Cross-File Side-Effect Propagation & Conservative `[unknown]` Tagging | Accepted |
| [ADR-0004](./0004-four-layer-prompt-injection-guard.md) | Four-Layer Indirect Prompt Injection & Skeleton-Write Defense | Accepted |

## Adding a New ADR
1. Copy the structure of an existing ADR as `NNNN-short-title.md`.
2. Record Context, Decision, Consequences, and Verification Gate.
3. Add an entry to the index table above.
