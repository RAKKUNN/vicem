## Summary

<!-- Describe what changed and why. -->

## Verification Checklist

- [ ] `npm run build` passes
- [ ] `npm run guard` passes with 0 violations
- [ ] `npm test` passes (all tests green)
- [ ] `npm run bench:gate` passes (no NTR/CHR regression)
- [ ] `npm run check:i18n` passes (if README or version changed)
- [ ] `SHA256SUMS` updated and verified via `shasum -a 256 -c SHA256SUMS` (if core artifacts changed)
- [ ] Zero external `dependencies` added to `package.json`
