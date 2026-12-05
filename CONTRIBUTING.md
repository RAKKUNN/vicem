# Contributing to Vicem

Thank you for contributing to **Vicem**! To keep Vicem enterprise-grade, auditable, and safe for air-gapped developer environments, please follow these engineering standards.

## Non-Negotiable Core Principles

1. **Zero Runtime Dependencies (`0` npm packages):** Do not add any entry to `dependencies` in `package.json`. Use Node.js built-in modules (`node:fs`, `node:crypto`, `node:sqlite`, etc.) only.
2. **Zero Network Calls:** Core CLI, MCP server, and Diet Engine must never issue outbound HTTP/DNS requests.
3. **Deterministic & Reversible:** Code skeletonization must preserve 100% lossless rehydration via `.vicem/ledger.json` and `vicem_rehydrate`.
4. **Single Version Source of Truth:** Never hardcode version numbers in runtime code—import `VICEM_VERSION` from `vicem.mjs`.

## Local Verification Checklist

Before opening a pull request, run:

```bash
npm run build        # Syntax verification
npm run guard        # 4-pillar safety guards (0 violations)
npm run check:i18n   # Verify 11-language README parity & relative links
npm run bench:gate   # Verify NTR/CHR benchmark regression thresholds
npm test             # Full automated test suite
```

If you modified any file tracked in `SHA256SUMS`, regenerate checksums before committing:

```bash
shasum -a 256 vicem.mjs vicem-gui.mjs src/core/index.mjs src/ast/index.mjs src/diet/ledger.mjs src/diet/index.mjs src/harvesters/index.mjs src/security/injection.mjs src/security/index.mjs src/baton/telemetry.mjs src/baton/index.mjs src/delivery/index.mjs src/mcp/index.mjs src/cli/index.mjs src/gui/template.mjs index.html README.md SECURITY.md .agents/skills/vicem/SKILL.md scripts/setup.command scripts/setup.bat > SHA256SUMS
shasum -a 256 -c SHA256SUMS
```

## Updating Multi-Language READMEs (`docs/i18n/`)

- `README.md` (English) is the canonical source of truth.
- All 10 translated READMEs live in `docs/i18n/README.<lang>.md` and carry a version header:
  `<!-- vicem-i18n: lang=<lang> source=README.md version=<X.Y.Z> -->`
- Keep CLI commands, flags, file paths, and benchmark figures verbatim across all translations.
- Always run `npm run check:i18n` to verify link integrity and version parity.

## Security Reports

Please do **not** open public GitHub issues for security vulnerabilities. Follow the disclosure process in [SECURITY.md](./SECURITY.md).
