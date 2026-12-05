import fs from 'node:fs';
import path from 'node:path';
import { VICEM_VERSION, AtomicFs, TokenEstimator } from '../core/index.mjs';
import { DietLedger } from '../diet/ledger.mjs';

export class CacheTelemetryLedger {
  static getMetricsPath(projectRoot) {
    return path.join(path.resolve(projectRoot || process.cwd()), '.vicem', 'metrics.json');
  }

  static initBatonSession(
    projectRoot,
    { batonId, rawTokens = 0, batonTokens = 0, ledgerEntries = [], buildDurationMs = 0 }
  ) {
    const resolvedRoot = path.resolve(projectRoot || process.cwd());
    AtomicFs.ensureVicemDir(resolvedRoot);
    const elidedOnly = (ledgerEntries || []).filter((e) => !e.autoExpanded);
    const autoExpandedCount = (ledgerEntries || []).length - elidedOnly.length;
    const elidedTokens = elidedOnly.reduce(
      (sum, e) => sum + TokenEstimator.estimate(e.content || ''),
      0
    );
    const symbolKeys = elidedOnly.map(
      (e) => `${e.filePath}::${e.symbolName}@${e.startLine || 1}`
    );
    const metrics = {
      version: VICEM_VERSION,
      batonId,
      createdAt: new Date().toISOString(),
      buildDurationMs: Number(Number(buildDurationMs || 0).toFixed(2)),
      rawTokens,
      batonTokens,
      elidedTokens,
      autoExpandedCount,
      skeletonizedSymbolsCount: symbolKeys.length,
      skeletonizedSymbols: symbolKeys,
      rehydratedSymbols: [],
      rehydratedUniqueTokens: 0,
      rehydrateCallsCount: 0,
      rehydrateResponseTokensTotal: 0,
      rehydrateLatenciesMs: [],
      events: [],
    };
    const stats = CacheTelemetryLedger.computeStats(metrics);
    const payload = { ...metrics, summary: stats };
    AtomicFs.writeFileAtomic(
      CacheTelemetryLedger.getMetricsPath(resolvedRoot),
      JSON.stringify(payload, null, 2) + '\n'
    );
    return payload;
  }

  static load(projectRoot) {
    const p = CacheTelemetryLedger.getMetricsPath(projectRoot);
    if (!fs.existsSync(p)) return null;
    try {
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch {
      return null;
    }
  }

  static recordRehydrate(
    projectRoot,
    { filePath, requestedSymbols = [], includeCallees = false, matchedEntries = [], responseText = '', latencyMs = 0 }
  ) {
    const resolvedRoot = path.resolve(projectRoot || process.cwd());
    let metrics = CacheTelemetryLedger.load(resolvedRoot);
    if (!metrics) {
      const ledger = DietLedger.load(resolvedRoot);
      metrics = CacheTelemetryLedger.initBatonSession(resolvedRoot, {
        batonId: ledger.batonId || 'adhoc-session',
        rawTokens: 0,
        batonTokens: 0,
        ledgerEntries: ledger.entries || [],
        buildDurationMs: 0,
      });
    }

    const respTokens = TokenEstimator.estimate(responseText || '');
    const roundedLatency = Number(Number(latencyMs || 0).toFixed(2));
    metrics.rehydrateCallsCount = (metrics.rehydrateCallsCount || 0) + 1;
    metrics.rehydrateResponseTokensTotal = (metrics.rehydrateResponseTokensTotal || 0) + respTokens;
    metrics.rehydrateLatenciesMs = [...(metrics.rehydrateLatenciesMs || []), roundedLatency].slice(-200);

    const seenSet = new Set(metrics.rehydratedSymbols || []);
    for (const entry of matchedEntries || []) {
      const key = `${entry.filePath}::${entry.symbolName}@${entry.startLine || 1}`;
      if (!seenSet.has(key)) {
        seenSet.add(key);
        metrics.rehydratedSymbols.push(key);
        metrics.rehydratedUniqueTokens =
          (metrics.rehydratedUniqueTokens || 0) + TokenEstimator.estimate(entry.content || '');
      }
    }

    metrics.events = [
      ...(metrics.events || []),
      {
        at: new Date().toISOString(),
        filePath,
        symbols: requestedSymbols,
        includeCallees: Boolean(includeCallees),
        returnedSymbolsCount: (matchedEntries || []).length,
        responseTokens: respTokens,
        latencyMs: roundedLatency,
      },
    ].slice(-100);

    metrics.summary = CacheTelemetryLedger.computeStats(metrics);
    if (fs.existsSync(path.join(resolvedRoot, '.vicem'))) {
      AtomicFs.writeFileAtomic(
        CacheTelemetryLedger.getMetricsPath(resolvedRoot),
        JSON.stringify(metrics, null, 2) + '\n'
      );
    }
    return metrics;
  }

  static recordObservation(
    projectRoot,
    { toolName = '', rawTokens = 0, maskedTokens = 0, masked = false }
  ) {
    const resolvedRoot = path.resolve(projectRoot || process.cwd());
    AtomicFs.ensureVicemDir(resolvedRoot);
    let metrics = CacheTelemetryLedger.load(resolvedRoot);
    if (!metrics) {
      metrics = CacheTelemetryLedger.initBatonSession(resolvedRoot, {
        batonId: 'live-hooks',
        rawTokens: 0,
        batonTokens: 0,
        ledgerEntries: [],
        buildDurationMs: 0,
      });
    }
    const obs = metrics.observationMasking || {
      totalCalls: 0,
      maskedCalls: 0,
      rawTokens: 0,
      maskedTokens: 0,
      savedTokens: 0,
    };
    obs.totalCalls += 1;
    if (masked) {
      obs.maskedCalls += 1;
      obs.rawTokens += rawTokens;
      obs.maskedTokens += maskedTokens;
      obs.savedTokens += Math.max(0, rawTokens - maskedTokens);
    }
    obs.lastTool = toolName || obs.lastTool || '';
    obs.updatedAt = new Date().toISOString();
    metrics.observationMasking = obs;
    metrics.summary = CacheTelemetryLedger.computeStats(metrics);
    AtomicFs.writeFileAtomic(
      CacheTelemetryLedger.getMetricsPath(resolvedRoot),
      JSON.stringify(metrics, null, 2) + '\n'
    );
    return metrics;
  }

  static computeStats(metrics) {
    if (!metrics || typeof metrics !== 'object') {
      return {
        symbolCacheHitRatePct: 100,
        tokenCacheHitRatePct: 100,
        initialCompressionPct: 0,
        netEffectiveSavingsPct: 0,
        rehydratedCount: 0,
        skeletonizedCount: 0,
        rehydrateCallsCount: 0,
        avgLatencyMs: 0,
        p95LatencyMs: 0,
        observationMasking: { maskedCalls: 0, rawTokens: 0, maskedTokens: 0, savedTokens: 0, savingsPct: 0 },
      };
    }
    const skelCount = Number(metrics.skeletonizedSymbolsCount || 0);
    const rehydCount = Array.isArray(metrics.rehydratedSymbols) ? metrics.rehydratedSymbols.length : 0;
    const elidedTok = Number(metrics.elidedTokens || 0);
    const rehydUniqueTok = Number(metrics.rehydratedUniqueTokens || 0);
    const rawTok = Number(metrics.rawTokens || 0);
    const batonTok = Number(metrics.batonTokens || 0);
    const rpcTotalTok = Number(metrics.rehydrateResponseTokensTotal || 0);

    const symbolCacheHitRatePct =
      skelCount > 0
        ? Number((Math.max(0, 1 - rehydCount / skelCount) * 100).toFixed(1))
        : 100;
    const tokenCacheHitRatePct =
      elidedTok > 0
        ? Number((Math.max(0, 1 - rehydUniqueTok / elidedTok) * 100).toFixed(1))
        : 100;
    const initialCompressionPct =
      rawTok > 0 ? Number((((rawTok - batonTok) / rawTok) * 100).toFixed(1)) : 0;
    const netEffectiveSavingsPct =
      rawTok > 0
        ? Number((((rawTok - (batonTok + rpcTotalTok)) / rawTok) * 100).toFixed(1))
        : 0;

    const lats = Array.isArray(metrics.rehydrateLatenciesMs)
      ? [...metrics.rehydrateLatenciesMs].sort((a, b) => a - b)
      : [];
    const avgLatencyMs =
      lats.length > 0
        ? Number((lats.reduce((s, v) => s + v, 0) / lats.length).toFixed(2))
        : 0;
    const p95LatencyMs =
      lats.length > 0
        ? Number(lats[Math.min(lats.length - 1, Math.floor(lats.length * 0.95))].toFixed(2))
        : 0;

    const obs = metrics.observationMasking || {};
    const obsRaw = Number(obs.rawTokens || 0);
    const obsMasked = Number(obs.maskedTokens || 0);
    const obsSaved = Number(obs.savedTokens || 0);

    return {
      symbolCacheHitRatePct,
      tokenCacheHitRatePct,
      initialCompressionPct,
      netEffectiveSavingsPct,
      rehydratedCount: rehydCount,
      skeletonizedCount: skelCount,
      rehydrateCallsCount: Number(metrics.rehydrateCallsCount || 0),
      totalConsumedTokens: batonTok + rpcTotalTok,
      rawTokens: rawTok,
      avgLatencyMs,
      p95LatencyMs,
      observationMasking: {
        maskedCalls: Number(obs.maskedCalls || 0),
        rawTokens: obsRaw,
        maskedTokens: obsMasked,
        savedTokens: obsSaved,
        savingsPct: obsRaw > 0 ? Number(((obsSaved / obsRaw) * 100).toFixed(1)) : 0,
      },
    };
  }
}

/**
 * v1.3.0 Competitive Upgrade C: Zero-LLM Persistent Architectural Decision Pin Store (.vicem/decisions.json)
 */
