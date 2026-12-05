# Vicem v1.4.1 — Multi-Budget Pareto & Soundness Evaluation

> Reproducible local evaluation (`npm run eval:pareto`) on Node `v25.9.0` (`darwin-arm64`), `0` dependencies, `0` network calls.

## 1. Multi-Budget Pareto Frontier (Compression · Fidelity · Latency)

Measured across Vicem's real `src/` modules + multi-hop TypeScript & Python fixtures (including 2-RPC typical rehydration cost):

| Token Budget | Raw Context | Baton Tokens | Net Savings (NTR) | Rehydration Fidelity (SHA-256) | Build Time | MCP p95 Latency | Peak RSS |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **1.0k** | 22.9k | 2.0k | **-89.1%** | **100%** | 55.02 ms | 15.14 ms | 72 MB |
| **2.0k** | 22.9k | 3.4k | **-83.2%** | **100%** | 27.23 ms | 24.81 ms | 73.9 MB |
| **4.0k** | 22.9k | 4.1k | **-79.9%** | **100%** | 27.09 ms | 13.29 ms | 75.1 MB |
| **8.0k** | 22.9k | 7.5k | **-65.1%** | **100%** | 28.01 ms | 13.82 ms | 84.4 MB |
| **16.0k** | 22.9k | 7.5k | **-65.1%** | **100%** | 26.45 ms | 13.77 ms | 83.8 MB |

```mermaid
xychart-beta
    title "Baton Tokens vs. Budget Ceiling (v1.4.1)"
    x-axis ["1.0k", "2.0k", "4.0k", "8.0k", "16.0k"]
    y-axis "Baton Tokens" 0 --> 12000
    bar [2022, 3369, 4130, 7530, 7530]
```

## 2. Side-Effect Soundness Audit (False-Pure Rate: **0%**)

Every directly impure, 3-hop transitively impure, or unresolved-external function must never be misclassified as `[pure]`:

| Symbol | Classified Purity | Propagated Effects | Status |
| :--- | :---: | :--- | :---: |
| `writeAuditRecord` | `impure` | `fs-write` | PASS |
| `relayAudit` | `impure` | `fs-write` | PASS |
| `handleCheckout` | `impure` | `fs-write` | PASS |
| `callUnknownExternal` | `unknown` | — | PASS |
| `run_job` | `impure` | `proc` | PASS |
