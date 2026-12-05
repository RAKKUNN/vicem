#!/usr/bin/env node
/**
 * Vicem Benchmark Regression Gate (Zero-Dependency)
 * Runs the reproducible local benchmark suite and fails non-zero if
 * Net Token Reduction (NTR) or Symbol Cache Hit Rate (CHR) drops below thresholds.
 */
import { runAllBenchmarks } from './bench.mjs';

const THRESHOLDS = {
  'S0-HotFix': { minNtrPct: 88.0, minChrPct: 98.0 },
  'S1-Bugfix': { minNtrPct: 88.0, minChrPct: 95.0 },
  'S2-Refactor': { minNtrPct: 82.0, minChrPct: 88.0 },
  'S3-Audit': { minNtrPct: 88.0, minChrPct: 94.0 },
};

const report = await runAllBenchmarks();
const failures = [];

for (const [scenarioId, limits] of Object.entries(THRESHOLDS)) {
  const s = report.scenarios.find((x) => x.id === scenarioId);
  if (!s) {
    failures.push(`Missing scenario: ${scenarioId}`);
    continue;
  }
  if (s.netEffectiveSavingsPct < limits.minNtrPct) {
    failures.push(`${scenarioId}: NTR ${s.netEffectiveSavingsPct}% < ${limits.minNtrPct}%`);
  }
  if (s.symbolCacheHitRatePct < limits.minChrPct) {
    failures.push(`${scenarioId}: CHR ${s.symbolCacheHitRatePct}% < ${limits.minChrPct}%`);
  }
}

if (report.auditComparison.rpcReductionPct < 50) {
  failures.push(`S3-Audit RPC reduction ${report.auditComparison.rpcReductionPct}% < 50%`);
}

if (failures.length > 0) {
  process.stderr.write(`[FAIL] Vicem Benchmark Regression Gate (${failures.length} violations):\n`);
  for (const f of failures) process.stderr.write(`  - ${f}\n`);
  process.exit(1);
}

process.stdout.write(
  `[OK] Vicem Benchmark Gate passed (v${report.version}, ${report.scenarios.length} scenarios within NTR/CHR thresholds).\n`
);
