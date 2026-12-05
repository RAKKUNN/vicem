# ADR-0004: Four-Layer Indirect Prompt Injection & Skeleton-Write Defense

- **Status:** Accepted
- **Date:** 2026-11-13

## Context
Because Vicem harvests terminal logs, git diffs, and session transcripts and mounts `.vicem/BATON.md` into privileged agent rule files (`AGENTS.md`, `CLAUDE.md`, `.cursorrules`), untrusted repository content could attempt indirect prompt injection (e.g., BiDi Trojan Source, markdown fence breakouts, role/instruction hijacks) or trick an agent into committing skeleton stubs (`/* ... */`, `pass`) or redacted tokens (`‹REDACTED:...›`).

## Decision
Enforce four orthogonal local defense layers with zero external dependencies:
1. **SecretRedactor:** Provider-specific regexes + Shannon-entropy assignment scrubbing with deterministic 4-hex hashes (`‹REDACTED:PROVIDER:HASH4›`).
2. **BatonInjectionGuard (`src/security/injection.mjs`):** Strips invisible Unicode Tags / BiDi overrides, computes collision-free dynamic code fences (`computeSafeFence`), escapes rule-channel markers, and defangs instruction-hijack phrases (`‹DEFANGED:...›`).
3. **SkeletonWriteGuard & SecretCommitGuard:** Inspect both unstaged and staged git diffs (`vicem guard` / pre-commit hook) to block placeholder stub writes and leaked redaction/defang tokens while exempting documentation files (`.md`, `.txt`, `.rst`, `.adoc`).
4. **PreHandoffSnapshotStore:** Captures modified working-tree files before handoff so `SafetyGuardEngine` can auto-restore corrupted files atomically.

## Consequences
- **Positive:** Defense-in-depth across harvest, mount, land, and commit boundaries with zero runtime network exposure.
- **Trade-off:** Aggressive defanging on untrusted logs may alter literal strings that resemble prompt-injection directives inside diagnostic blocks.

## Verification
- `test/phase13_v130.test.mjs` (Pillar 3), `test/edge-security-redaction-matrix.test.mjs`, and `npm run guard`.
