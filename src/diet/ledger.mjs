import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { AtomicFs, SecretRedactor } from '../core/index.mjs';

export class DietLedger {
  constructor(batonId = `baton-${Date.now()}`) {
    this.batonId = batonId;
    this.entries = [];
    this.redactedCount = 0;
  }

  addEntry({
    filePath,
    symbolName,
    startLine,
    endLine,
    content,
    calls = [],
    calledBy = [],
    effects = [],
    directEffects = [],
    purity = 'pure',
    salienceScore = 0.5,
    saliencePercentile = 50,
    autoExpanded = false,
  }) {
    // Enforce UC-15 Zero-Leakage & No-Unredaction: never store raw secrets in ledger.json
    const { sanitized, redactedCount } = SecretRedactor.redact(String(content));
    this.redactedCount += redactedCount;
    const rawSha256 = crypto.createHash('sha256').update(sanitized).digest('hex');
    const normScore = Math.max(0, Math.min(1, Number(Number(salienceScore || 0.5).toFixed(2))));
    const normPct = Math.max(0, Math.min(100, Math.round(saliencePercentile ?? normScore * 100)));
    const existingIdx = this.entries.findIndex(
      (e) => e.filePath === filePath && e.symbolName === symbolName && e.startLine === startLine
    );
    const normEffects = Array.isArray(effects) ? effects : [];
    const entry = {
      filePath,
      symbolName,
      startLine,
      endLine,
      rawSha256,
      salienceScore: normScore,
      saliencePercentile: normPct,
      purity: purity === 'impure' || normEffects.length > 0 ? 'impure' : 'pure',
      effects: normEffects,
      directEffects: Array.isArray(directEffects) ? directEffects : [],
      calls: Array.isArray(calls) ? calls : [],
      calledBy: Array.isArray(calledBy) ? calledBy : [],
      autoExpanded: Boolean(autoExpanded),
      content: sanitized,
    };
    if (existingIdx >= 0) {
      this.entries[existingIdx] = entry;
    } else {
      this.entries.push(entry);
    }
    return entry;
  }

  getEntryMatches(filePath) {
    if (!filePath || typeof filePath !== 'string') return [];
    const normReq = filePath.replace(/\\/g, '/').trim();
    if (!normReq) return [];
    return this.entries.filter((e) => {
      const normEntry = String(e.filePath || '').replace(/\\/g, '/');
      return normEntry === normReq || normEntry.endsWith('/' + normReq) || normReq.endsWith('/' + normEntry);
    });
  }

  getEntryObject(filePath, symbolName = null) {
    const matches = this.getEntryMatches(filePath);
    if (matches.length === 0) return null;
    if (!symbolName) return matches[0];
    return (
      matches.find((m) => m.symbolName === symbolName) ||
      matches.find((m) => m.symbolName.toLowerCase().includes(String(symbolName).toLowerCase())) ||
      null
    );
  }

  getEntry(filePath, symbolName = null) {
    const matches = this.getEntryMatches(filePath);
    if (matches.length === 0) return null;
    if (!symbolName) return matches.map((m) => m.content).join('\n\n');
    const found = this.getEntryObject(filePath, symbolName);
    return found ? found.content : null;
  }

  save(projectRoot) {
    const vicemDir = AtomicFs.ensureVicemDir(projectRoot);
    const ledgerPath = path.join(vicemDir, 'ledger.json');
    AtomicFs.writeFileAtomic(
      ledgerPath,
      JSON.stringify({ batonId: this.batonId, entries: this.entries }, null, 2)
    );
    return ledgerPath;
  }

  static load(projectRoot) {
    const ledgerPath = path.join(projectRoot, '.vicem', 'ledger.json');
    if (!fs.existsSync(ledgerPath)) {
      return new DietLedger();
    }
    try {
      const data = JSON.parse(fs.readFileSync(ledgerPath, 'utf8'));
      const ledger = new DietLedger(data.batonId);
      ledger.entries = Array.isArray(data.entries) ? data.entries : [];
      return ledger;
    } catch {
      return new DietLedger();
    }
  }
}
