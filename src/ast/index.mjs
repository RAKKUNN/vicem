import { DietLedger } from '../diet/ledger.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import childProcess from 'node:child_process';

/**
 * v1.3.0 Pillar 1: Deterministic AST Side-Effect & Purity Analyzer
 * Strips comments/string-literal interiors (preserving template `${...}` & Python mode flags),
 * classifies 7 canonical effect categories, and propagates impure effects across 1-hop intra-file calls.
 */
export class SideEffectAnalyzer {
  static EFFECT_ORDER = ['fs-write', 'proc', 'net', 'state', 'fs-read', 'throws', 'async'];
  static PROPAGATABLE_EFFECTS = new Set(['fs-write', 'proc', 'net', 'state', 'fs-read', 'throws']);

  static stripLexicalNoise(source, ext = '.js') {
    if (!source || typeof source !== 'string') return '';
    const isPy = ext === '.py';
    const len = source.length;
    let out = '';
    let i = 0;

    if (isPy) {
      while (i < len) {
        const ch = source[i];
        if (ch === '#') {
          while (i < len && source[i] !== '\n') i++;
          continue;
        }
        const triple = source.slice(i, i + 3);
        if (triple === '"""' || triple === "'''") {
          out += '""';
          i += 3;
          while (i < len && source.slice(i, i + 3) !== triple) {
            if (source[i] === '\\') {
              i += 2;
              continue;
            }
            if (source[i] === '\n') out += '\n';
            i++;
          }
          i += 3;
          continue;
        }
        if (ch === '"' || ch === "'") {
          const quote = ch;
          const isFString = i > 0 && (source[i - 1] === 'f' || source[i - 1] === 'F');
          let rawLit = '';
          let fExprOut = '';
          i++;
          while (i < len && source[i] !== quote && source[i] !== '\n') {
            if (source[i] === '\\') {
              rawLit += source.slice(i, i + 2);
              i += 2;
              continue;
            }
            if (isFString && source[i] === '{' && source[i + 1] !== '{') {
              let depth = 1;
              i++;
              let expr = '';
              while (i < len && depth > 0) {
                if (source[i] === '{') depth++;
                else if (source[i] === '}') depth--;
                if (depth > 0) expr += source[i];
                i++;
              }
              fExprOut += ' ' + expr + ' ';
              continue;
            }
            rawLit += source[i];
            i++;
          }
          if (i < len && source[i] === quote) i++;
          // Preserve short file-open mode flags ('w', 'wb', 'a', 'r+', etc.) for open(path, 'w') detection
          if (/^[rwa+bt]{1,4}$/.test(rawLit)) {
            out += `${quote}${rawLit}${quote}`;
          } else {
            out += `${quote}${quote}${fExprOut}`;
          }
          continue;
        }
        out += ch;
        i++;
      }
      return out;
    }

    // C-Family (JS/TS/Go/Rust/Java/C/C++/C#)
    const stripCFamilyChunk = (chunk) => {
      let res = '';
      let k = 0;
      const n = chunk.length;
      while (k < n) {
        const c = chunk[k];
        const next = chunk[k + 1];
        if (c === '/' && next === '/') {
          k += 2;
          while (k < n && chunk[k] !== '\n') k++;
          continue;
        }
        if (c === '/' && next === '*') {
          k += 2;
          while (k < n && !(chunk[k] === '*' && chunk[k + 1] === '/')) {
            if (chunk[k] === '\n') res += '\n';
            k++;
          }
          k += 2;
          continue;
        }
        if (c === '"' || c === "'") {
          const q = c;
          res += q;
          k++;
          while (k < n && chunk[k] !== q && chunk[k] !== '\n') {
            if (chunk[k] === '\\') {
              k += 2;
              continue;
            }
            k++;
          }
          if (k < n && chunk[k] === q) k++;
          res += q;
          continue;
        }
        if (c === '`') {
          res += '`';
          k++;
          while (k < n && chunk[k] !== '`') {
            if (chunk[k] === '\\') {
              k += 2;
              continue;
            }
            if (chunk[k] === '$' && chunk[k + 1] === '{') {
              k += 2;
              let depth = 1;
              let inner = '';
              while (k < n && depth > 0) {
                if (chunk[k] === '/' && chunk[k + 1] === '*') {
                  k += 2;
                  while (k < n && !(chunk[k] === '*' && chunk[k + 1] === '/')) k++;
                  k += 2;
                  continue;
                }
                if (chunk[k] === '/' && chunk[k + 1] === '/') {
                  while (k < n && chunk[k] !== '\n') k++;
                  continue;
                }
                if (chunk[k] === '{') depth++;
                else if (chunk[k] === '}') depth--;
                if (depth > 0) inner += chunk[k];
                k++;
              }
              res += '${' + stripCFamilyChunk(inner) + '}';
              continue;
            }
            if (chunk[k] === '\n') res += '\n';
            k++;
          }
          if (k < n && chunk[k] === '`') k++;
          res += '`';
          continue;
        }
        res += c;
        k++;
      }
      return res;
    };

    return stripCFamilyChunk(source);
  }

  /**
   * Linear O(N) block comment (`/* ... *\/`) replacer to avoid polynomial ReDoS on unclosed `/*` inputs.
   */
  static replaceBlockCommentsLinear(text, replacer = () => '') {
    if (!text || typeof text !== 'string') return '';
    let out = '';
    let pos = 0;
    while (pos < text.length) {
      const start = text.indexOf('/*', pos);
      if (start === -1) {
        out += text.slice(pos);
        break;
      }
      out += text.slice(pos, start);
      const end = text.indexOf('*/', start + 2);
      if (end === -1) {
        out += text.slice(start);
        break;
      }
      out += replacer(text.slice(start, end + 2));
      pos = end + 2;
    }
    return out;
  }

  static extractDirectEffects(rawContent, ext = '.js') {
    if (!rawContent || typeof rawContent !== 'string') return [];
    const cleaned = SideEffectAnalyzer.stripLexicalNoise(rawContent, ext);
    const effects = new Set();

    // Check SQL write statements in raw (comment-stripped) before string interior stripping
    const sqlMutateRegex = /\.\s*(?:prepare|exec|execute|run|query)\s*\(\s*["'`]\s*(?:INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE)\b/i;

    // 1. fs-write
    if (
      /\bfs\s*\.\s*(?:promises\s*\.\s*)?(?:writeFile|writeFileSync|appendFile|appendFileSync|unlink|unlinkSync|rm|rmSync|rmdir|rmdirSync|mkdir|mkdirSync|rename|renameSync|copyFile|copyFileSync|chmod|chmodSync|chown|chownSync|truncate|truncateSync|createWriteStream)\b/.test(cleaned) ||
      /\b(?:writeFileAtomic|ensureVicemDir)\s*\(/.test(cleaned) ||
      /\b(?:os\s*\.\s*(?:remove|unlink|rmdir|makedirs|mkdir|rename|replace|chmod)|shutil\s*\.\s*(?:rmtree|copy|copy2|copytree|move))\s*\(/.test(cleaned) ||
      /\.\s*write_(?:text|bytes)\s*\(/.test(cleaned) ||
      /\bopen\s*\([^)]*,\s*['"][rbt]*[wa+][rwa+bt]*['"]/.test(cleaned) ||
      /\b(?:os\.WriteFile|os\.Remove|os\.RemoveAll|os\.MkdirAll|os\.Rename|ioutil\.WriteFile|fs::write|fs::remove_file|fs::remove_dir_all|fs::create_dir_all|Files\.write|Files\.delete)\b/.test(cleaned)
    ) {
      effects.add('fs-write');
    }

    // 2. proc (subprocess / shell execution)
    if (
      /\b(?:childProcess|child_process)\s*\.\s*(?:spawn|spawnSync|exec|execSync|execFile|execFileSync|fork)\b/.test(cleaned) ||
      /(?<!\.)\b(?:spawn|spawnSync|execSync|execFile|execFileSync|execGit)\s*\(/.test(cleaned) ||
      /\b(?:subprocess\s*\.\s*(?:run|Popen|call|check_output|check_call)|os\s*\.\s*(?:system|popen|execv|execvp))\s*\(/.test(cleaned) ||
      /\b(?:exec\.Command|Command::new)\s*\(/.test(cleaned)
    ) {
      effects.add('proc');
    }

    // 3. net (network / HTTP / sockets)
    if (
      /(?<!\.)\bfetch\s*\(/.test(cleaned) ||
      /\b(?:http|https|http2)\s*\.\s*(?:request|get|createServer)\b/.test(cleaned) ||
      /\bnew\s+WebSocket\s*\(/.test(cleaned) ||
      /\bnet\s*\.\s*(?:connect|createConnection|createServer)\b/.test(cleaned) ||
      /\baxios\s*\.\s*(?:get|post|put|delete|patch|request)\b/.test(cleaned) ||
      /\b(?:urllib\.request\.urlopen|requests\.(?:get|post|put|delete|patch|request)|httpx\.(?:get|post|AsyncClient|Client)|aiohttp\.ClientSession|socket\.socket)\b/.test(cleaned) ||
      /\b(?:http\.Get|http\.Post|http\.NewRequest|reqwest::get|TcpStream::connect)\b/.test(cleaned)
    ) {
      effects.add('net');
    }

    // 4. state (instance/global/env/DB state mutation)
    const commentFreeRaw = SideEffectAnalyzer.replaceBlockCommentsLinear(rawContent).replace(/\/\/[^\n]*|#[^\n]*/g, '');
    const hasRealSqlCallInCode = /\.\s*(?:prepare|exec|execute|run|query)\s*\(\s*["'`]/.test(cleaned);
    if (
      /\b(?:this|self|globalThis|window|global)\s*\.\s*[A-Za-z_$][A-Za-z0-9_$]*\s*(?:=|\+=|-=|\*=|\|\|=|&&=|\?\?=)(?!=)/.test(cleaned) ||
      /\b(?:process\.env|os\.environ)\s*(?:\.\s*[A-Za-z0-9_]+|\[[^\]]+\])\s*=(?!=)/.test(cleaned) ||
      /\bdelete\s+(?:this|self|globalThis|process\.env)\b/.test(cleaned) ||
      /\b(?:localStorage|sessionStorage)\s*\.\s*(?:setItem|removeItem|clear)\b/.test(cleaned) ||
      (hasRealSqlCallInCode && sqlMutateRegex.test(commentFreeRaw))
    ) {
      effects.add('state');
    }

    // 5. fs-read
    const hasPyReadOpen =
      ext === '.py' &&
      /(?<!\.)\bopen\s*\(/.test(cleaned) &&
      !/\bopen\s*\([^)]*,\s*['"][rbt]*[wa+][rwa+bt]*['"]/.test(cleaned);
    if (
      /\bfs\s*\.\s*(?:promises\s*\.\s*)?(?:readFile|readFileSync|existsSync|stat|statSync|lstat|lstatSync|readdir|readdirSync|realpath|realpathSync|access|accessSync|openSync|readSync|createReadStream)\b/.test(cleaned) ||
      /\b(?:os\.path\.(?:exists|isfile|isdir|getsize)|os\.(?:listdir|walk|scandir))\s*\(/.test(cleaned) ||
      /\.\s*read_(?:text|bytes)\s*\(/.test(cleaned) ||
      hasPyReadOpen ||
      /\b(?:os\.ReadFile|os\.Stat|os\.ReadDir|ioutil\.ReadFile|fs::read_to_string|fs::read|fs::metadata)\b/.test(cleaned)
    ) {
      effects.add('fs-read');
    }

    // 6. throws (explicit exceptions / abrupt process exit)
    if (
      /\bthrow\b/.test(cleaned) ||
      /\b(?:process|sys)\.exit\s*\(/.test(cleaned) ||
      (ext === '.py' && /\braise\b/.test(cleaned)) ||
      /\bpanic!?\s*\(/.test(cleaned)
    ) {
      effects.add('throws');
    }

    // 7. async (asynchronous execution boundary)
    if (/\basync\b/.test(cleaned) || /\bawait\b/.test(cleaned) || /\bnew\s+Promise\s*\(/.test(cleaned)) {
      effects.add('async');
    }

    return SideEffectAnalyzer.EFFECT_ORDER.filter((e) => effects.has(e));
  }

  static SAFE_BUILTIN_CALLS = new Set([
    'Array', 'Boolean', 'Date', 'Error', 'JSON', 'Map', 'Math', 'Number', 'Object', 'Promise',
    'RegExp', 'Set', 'String', 'Symbol', 'BigInt', 'Buffer', 'parseInt', 'parseFloat', 'isNaN',
    'isFinite', 'encodeURIComponent', 'decodeURIComponent', 'encodeURI', 'decodeURI',
    'len', 'str', 'int', 'float', 'bool', 'list', 'dict', 'set', 'tuple', 'range', 'enumerate',
    'zip', 'min', 'max', 'sum', 'abs', 'round', 'sorted', 'isinstance', 'hasattr', 'getattr',
    'print', 'type', 'super', 'make', 'append', 'copy', 'close',
  ]);

  static findUnresolvedFreeCalls(content, ext, knownSymbols) {
    const cleaned = SideEffectAnalyzer.stripLexicalNoise(content || '', ext);
    const bodyStart = cleaned.search(/\{|:\s*(?:\r?\n|$)/);
    const body = bodyStart >= 0 ? cleaned.slice(bodyStart + 1) : cleaned;
    const unresolved = [];
    const callRe = /(?<![.\w$])([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/g;
    let m;
    while ((m = callRe.exec(body)) !== null) {
      const name = m[1];
      if (
        CodeSkeletonizer.CALL_SKIP_WORDS.has(name) ||
        SideEffectAnalyzer.SAFE_BUILTIN_CALLS.has(name) ||
        knownSymbols.has(name)
      ) {
        continue;
      }
      if (!unresolved.includes(name)) unresolved.push(name);
    }
    return unresolved;
  }

  static analyzeAndPropagate(fileEntries, ext = '.js') {
    if (!Array.isArray(fileEntries) || fileEntries.length === 0) return;
    const byName = new Map();
    const sameFileNames = new Set();
    for (const entry of fileEntries) {
      const direct = SideEffectAnalyzer.extractDirectEffects(entry.content || '', ext);
      entry.directEffects = direct;
      entry._effSet = new Set(direct);
      sameFileNames.add(entry.symbolName);
      if (!byName.has(entry.symbolName)) byName.set(entry.symbolName, []);
      byName.get(entry.symbolName).push(entry);
    }

    for (const entry of fileEntries) {
      const unresolved = SideEffectAnalyzer.findUnresolvedFreeCalls(entry.content || '', ext, sameFileNames);
      entry.unresolvedCalls = unresolved;
      entry.hasUnresolvedCalls = unresolved.length > 0;
    }

    // Fixed-point intra-file call-graph propagation so callers of mutating/unknown functions are never mislabeled `pure`
    let changed = true;
    for (let pass = 0; pass < 6 && changed; pass++) {
      changed = false;
      for (const entry of fileEntries) {
        for (const calleeName of entry.calls || []) {
          const targets = byName.get(calleeName) || [];
          for (const target of targets) {
            for (const eff of target._effSet) {
              if (SideEffectAnalyzer.PROPAGATABLE_EFFECTS.has(eff) && !entry._effSet.has(eff)) {
                entry._effSet.add(eff);
                changed = true;
              }
            }
            if (target.hasUnresolvedCalls && !entry.hasUnresolvedCalls) {
              entry.hasUnresolvedCalls = true;
              changed = true;
            }
          }
        }
      }
    }

    for (const entry of fileEntries) {
      const ordered = SideEffectAnalyzer.EFFECT_ORDER.filter((e) => entry._effSet.has(e));
      delete entry._effSet;
      entry.effects = ordered;
      entry.purity = ordered.length > 0 ? 'impure' : entry.hasUnresolvedCalls ? 'unknown' : 'pure';
    }
  }

  static formatTag(entry, maxEffects = 3) {
    if (!entry) return 'pure';
    if (Array.isArray(entry.effects) && entry.effects.length > 0) {
      return `effects: ${entry.effects.slice(0, maxEffects).join(', ')}`;
    }
    if (entry.purity === 'unknown' || entry.hasUnresolvedCalls) {
      return 'unknown';
    }
    return 'pure';
  }

  /**
   * Multi-hop fixed-point transitive side-effect & unknown-call propagation across local file imports (`A -> B -> C`).
   * Ensures multi-hop wrappers and unresolved external calls are never optimistically mislabeled `[pure]`.
   */
  static propagateCrossFileEffects(allEntries, fileImportsMap) {
    if (!Array.isArray(allEntries) || allEntries.length === 0 || !(fileImportsMap instanceof Map)) return;
    const byFile = new Map();
    for (const entry of allEntries) {
      if (!byFile.has(entry.filePath)) byFile.set(entry.filePath, []);
      byFile.get(entry.filePath).push(entry);
    }

    // Re-evaluate unresolved calls per entry against BOTH same-file and resolved imported symbols
    for (const entry of allEntries) {
      const known = new Set();
      for (const same of byFile.get(entry.filePath) || []) known.add(same.symbolName);
      for (const impFile of fileImportsMap.get(entry.filePath) || []) {
        for (const extEntry of byFile.get(impFile) || []) {
          known.add(extEntry.symbolName);
        }
      }
      const ext = path.extname(entry.filePath || '').toLowerCase();
      const unresolved = SideEffectAnalyzer.findUnresolvedFreeCalls(entry.content || '', ext, known);
      entry.unresolvedCalls = unresolved;
      entry.hasUnresolvedCalls = unresolved.length > 0;
    }

    // Fixed-point propagation across cross-file imports + intra-file calls (up to 8 hops)
    let changed = true;
    for (let pass = 0; pass < 8 && changed; pass++) {
      changed = false;
      for (const entry of allEntries) {
        const effSet = new Set(entry.effects || []);
        const ext = path.extname(entry.filePath || '').toLowerCase();
        const sameFileEntries = byFile.get(entry.filePath) || [];
        const sameMap = new Map(sameFileEntries.map((e) => [e.symbolName, e]));

        // Intra-file propagation
        for (const calleeName of entry.calls || []) {
          const sameTarget = sameMap.get(calleeName);
          if (sameTarget) {
            for (const eff of sameTarget.effects || []) {
              if (SideEffectAnalyzer.PROPAGATABLE_EFFECTS.has(eff) && !effSet.has(eff)) {
                effSet.add(eff);
                changed = true;
              }
            }
            if (sameTarget.hasUnresolvedCalls && !entry.hasUnresolvedCalls) {
              entry.hasUnresolvedCalls = true;
              changed = true;
            }
          }
        }

        // Cross-file propagation
        const importedFiles = fileImportsMap.get(entry.filePath);
        if (importedFiles && importedFiles.length > 0) {
          const candidateMap = new Map();
          for (const impFile of importedFiles) {
            for (const target of byFile.get(impFile) || []) {
              candidateMap.set(target.symbolName, target);
            }
          }
          if (candidateMap.size > 0) {
            const cleaned = SideEffectAnalyzer.stripLexicalNoise(entry.content || '', ext);
            const callRe = /\b([A-Za-z0-9_$]+)\s*\(/g;
            let m;
            while ((m = callRe.exec(cleaned)) !== null) {
              const calleeName = m[1];
              if (calleeName === entry.symbolName || CodeSkeletonizer.CALL_SKIP_WORDS.has(calleeName)) continue;
              const extTarget = candidateMap.get(calleeName);
              if (extTarget) {
                for (const eff of extTarget.effects || []) {
                  if (SideEffectAnalyzer.PROPAGATABLE_EFFECTS.has(eff) && !effSet.has(eff)) {
                    effSet.add(eff);
                    changed = true;
                  }
                }
                if (extTarget.hasUnresolvedCalls && !entry.hasUnresolvedCalls) {
                  entry.hasUnresolvedCalls = true;
                  changed = true;
                }
              }
            }
          }
        }

        entry.effects = SideEffectAnalyzer.EFFECT_ORDER.filter((e) => effSet.has(e));
        entry.purity = entry.effects.length > 0 ? 'impure' : entry.hasUnresolvedCalls ? 'unknown' : 'pure';
      }
    }
  }
}

export class CodeSkeletonizer {
  static DEFAULT_MIN_LINES = 12;

  static CALL_SKIP_WORDS = new Set([
    'if', 'for', 'while', 'switch', 'catch', 'return', 'else', 'do', 'try', 'finally',
    'new', 'delete', 'sizeof', 'typeof', 'function', 'def', 'class', 'super', 'import', 'require',
    'match', 'replace', 'slice', 'split', 'join', 'map', 'filter', 'reduce', 'find', 'some',
    'includes', 'push', 'pop', 'shift', 'unshift', 'trim', 'exec', 'test', 'sort', 'resolve',
  ]);

  static extractHotLineRanges(filePath, diffText = '', errorLog = '') {
    const ranges = [];
    if (!filePath) return ranges;
    const normPath = String(filePath).replace(/\\/g, '/').replace(/^\.\//, '');
    const baseName = path.basename(normPath);

    if (diffText && typeof diffText === 'string') {
      let curFile = '';
      for (const line of diffText.split(/\r?\n/)) {
        if (line.startsWith('+++ b/')) {
          curFile = line.slice(6).trim().replace(/\\/g, '/').replace(/^\.\//, '');
          continue;
        }
        if (curFile === normPath && line.startsWith('@@ ')) {
          const m = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/);
          if (m) {
            const s = parseInt(m[1], 10);
            const c = m[2] !== undefined ? parseInt(m[2], 10) : 1;
            if (s > 0) ranges.push([s, s + Math.max(1, c) - 1]);
          }
        }
      }
    }

    if (errorLog && typeof errorLog === 'string') {
      const escBase = baseName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re1 = new RegExp(`${escBase}:(\\d+)`, 'g');
      let m;
      while ((m = re1.exec(errorLog)) !== null) {
        const ln = parseInt(m[1], 10);
        if (ln > 0) ranges.push([ln, ln]);
      }
      const re2 = new RegExp(`File "[^"]*${escBase}",\\s*line\\s+(\\d+)`, 'g');
      while ((m = re2.exec(errorLog)) !== null) {
        const ln = parseInt(m[1], 10);
        if (ln > 0) ranges.push([ln, ln]);
      }
    }
    return ranges;
  }

  static overlapsRanges(startLine, endLine, ranges) {
    if (!Array.isArray(ranges) || ranges.length === 0) return false;
    return ranges.some(([rs, re]) => startLine <= re && endLine >= rs);
  }

  static skeletonize(filePath, content, options = {}) {
    if (!content || typeof content !== 'string') {
      return { skeleton: '', ledgerEntries: [] };
    }
    const ledger = options.ledger || new DietLedger();
    const minLines = options.minLines ?? CodeSkeletonizer.DEFAULT_MIN_LINES;
    const inlineEffectTags = Boolean(options.inlineEffectTags);
    const hotRanges = options.autoExpandHotSymbols
      ? CodeSkeletonizer.extractHotLineRanges(filePath, options.diffText || '', options.errorLog || '')
      : [];
    const ext = path.extname(filePath || '').toLowerCase();

    let skeleton =
      ext === '.py'
        ? CodeSkeletonizer.parsePython(filePath, content, ledger, minLines, inlineEffectTags, hotRanges)
        : CodeSkeletonizer.parseCFamily(filePath, content, ledger, minLines, inlineEffectTags, hotRanges);

    const ledgerEntries = ledger.entries.filter((e) => e.filePath === filePath);
    CodeSkeletonizer.annotateSymbolGraphAndSalience(ledgerEntries, { ...options, ext });

    if (inlineEffectTags && !options.deferTagReplacement && ledgerEntries.length > 0) {
      skeleton = CodeSkeletonizer.finalizeEffectPlaceholders(filePath, skeleton, ledgerEntries);
    }

    return {
      skeleton,
      ledgerEntries,
      ledger,
    };
  }

  static finalizeEffectPlaceholders(filePath, skeleton, fileEntries) {
    if (!skeleton || !Array.isArray(fileEntries) || fileEntries.length === 0) return skeleton;
    const ext = path.extname(filePath || '').toLowerCase();
    let out = skeleton;
    for (const entry of fileEntries) {
      const key = `${entry.symbolName}@${entry.startLine}`;
      const tag = SideEffectAnalyzer.formatTag(entry);
      if (ext === '.py') {
        out = out
          .replace(`# __VICEM_HOT:${key}__`, `# [HOT-EXPANDED | ${tag}]`)
          .replace(`# __VICEM_EFF:${key}__`, `# [${tag}]`);
      } else {
        out = out
          .replace(`/* __VICEM_HOT:${key}__ */`, `/* [HOT-EXPANDED | ${tag}] */`)
          .replace(`/* __VICEM_EFF:${key}__ */`, `/* ... [${tag}] */`);
      }
    }
    return out;
  }

  static annotateSymbolGraphAndSalience(fileEntries, options = {}) {
    if (!Array.isArray(fileEntries) || fileEntries.length === 0) return;
    const symbolMap = new Map(fileEntries.map((e) => [e.symbolName, e]));
    for (const entry of fileEntries) {
      entry.calls = [];
      entry.calledBy = [];
    }
    for (const entry of fileEntries) {
      const seenCalls = new Set();
      const callRegex = /\b([A-Za-z0-9_$]+)\s*\(/g;
      let m;
      while ((m = callRegex.exec(entry.content || '')) !== null) {
        const callee = m[1];
        if (
          callee !== entry.symbolName &&
          !CodeSkeletonizer.CALL_SKIP_WORDS.has(callee) &&
          symbolMap.has(callee) &&
          !seenCalls.has(callee)
        ) {
          seenCalls.add(callee);
          entry.calls.push(callee);
          const target = symbolMap.get(callee);
          if (target && !target.calledBy.includes(entry.symbolName)) {
            target.calledBy.push(entry.symbolName);
          }
        }
      }
    }

    const ext = options.ext || path.extname(fileEntries[0]?.filePath || '').toLowerCase() || '.js';
    SideEffectAnalyzer.analyzeAndPropagate(fileEntries, ext);

    const baseScore = (typeof options.fileSalienceScore === 'number' ? options.fileSalienceScore : 0.6) * 0.45;
    const diffText = String(options.diffText || '');
    const errorLog = String(options.errorLog || '');
    const promptCorpus = String(options.promptCorpus || '');

    for (const entry of fileEntries) {
      let raw = baseScore;
      const sym = entry.symbolName;
      if (errorLog && errorLog.includes(sym)) raw += 0.25;
      if (diffText && diffText.includes(sym)) raw += 0.20;
      if (promptCorpus && promptCorpus.includes(sym)) raw += 0.15;
      const graphBoost = Math.min(0.15, entry.calls.length * 0.05 + entry.calledBy.length * 0.07);
      raw += graphBoost;
      // High-impact side-effect risk boost for mutating/process/network symbols
      const hasHighRiskEffect = (entry.effects || []).some((eff) =>
        eff === 'fs-write' || eff === 'proc' || eff === 'net'
      );
      if (hasHighRiskEffect && ((diffText && diffText.includes(sym)) || (errorLog && errorLog.includes(sym)))) {
        raw += 0.05;
      }
      const lineSpan = Math.max(1, (entry.endLine || 12) - (entry.startLine || 1) + 1);
      const densityPenalty = Math.min(0.08, Math.max(0, Math.log2(lineSpan) - 4) * 0.015);
      const finalScore = Math.max(0.05, Math.min(1, Number((raw - densityPenalty).toFixed(2))));
      entry.salienceScore = finalScore;
      entry.saliencePercentile = Math.max(5, Math.min(100, Math.round(finalScore * 100)));
    }
  }

  /**
   * Scan C-Family source (TS/JS/Go/Rust/Java/C/C++/C#) and return balanced brace pairs `{ openIdx, closeIdx }`
   * while strictly ignoring braces inside strings, template literals, comments, and regex literals.
   */
  static findBalancedBraces(content) {
    const pairs = [];
    const stack = [];
    const len = content.length;
    let i = 0;
    let lastNonSpaceChar = '';

    while (i < len) {
      const ch = content[i];
      const next = content[i + 1];

      // 1. Line comment
      if (ch === '/' && next === '/') {
        i += 2;
        while (i < len && content[i] !== '\n') i++;
        continue;
      }
      // 2. Block comment
      if (ch === '/' && next === '*') {
        i += 2;
        while (i < len && !(content[i] === '*' && content[i + 1] === '/')) i++;
        i += 2;
        continue;
      }
      // 3. Single or double quoted string
      if (ch === "'" || ch === '"') {
        const quote = ch;
        i++;
        while (i < len && content[i] !== quote) {
          if (content[i] === '\\') i++;
          i++;
        }
        i++;
        lastNonSpaceChar = quote;
        continue;
      }
      // 4. Template literal (`...`) with recursive nested ${ ... } expression depth tracking (BUG-02 & BUG-CS-01 Fix)
      if (ch === '`') {
        const skipTpl = (startIdx) => {
          let k = startIdx + 1;
          while (k < len) {
            if (content[k] === '\\') {
              k += 2;
              continue;
            }
            if (content[k] === '`') {
              return k + 1;
            }
            if (content[k] === '$' && content[k + 1] === '{') {
              k += 2;
              let exprDepth = 1;
              while (k < len && exprDepth > 0) {
                const c = content[k];
                const nx = content[k + 1];
                if (c === '\\') {
                  k += 2;
                  continue;
                }
                if (c === '/' && nx === '/') {
                  k += 2;
                  while (k < len && content[k] !== '\n') k++;
                  continue;
                }
                if (c === '/' && nx === '*') {
                  k += 2;
                  while (k < len && !(content[k] === '*' && content[k + 1] === '/')) k++;
                  k += 2;
                  continue;
                }
                if (c === "'" || c === '"') {
                  const q = c;
                  k++;
                  while (k < len && content[k] !== q) {
                    if (content[k] === '\\') k++;
                    k++;
                  }
                  k++;
                  continue;
                }
                if (c === '`') {
                  k = skipTpl(k);
                  continue;
                }
                if (c === '{') exprDepth++;
                else if (c === '}') exprDepth--;
                k++;
              }
              continue;
            }
            k++;
          }
          return k;
        };
        i = skipTpl(i);
        lastNonSpaceChar = '`';
        continue;
      }
      // 5. Regex literal (/.../flags) including after keywords like `return`, `case`, `throw`, `await` (CRIT-05 Fix)
      if (ch === '/' && next !== '/' && next !== '*') {
        const beforeSlice = content.slice(Math.max(0, i - 24), i).trimEnd();
        const kwRegex = /(?:^|[^A-Za-z0-9_$])(?:return|case|throw|typeof|void|delete|await|yield)$/;
        const canStartRegex =
          lastNonSpaceChar === '' ||
          '=(,[!:;&|?+-%*{<>~^'.includes(lastNonSpaceChar) ||
          kwRegex.test(beforeSlice);
        if (canStartRegex) {
          let j = i + 1;
          let inCharClass = false;
          let validRegex = false;
          while (j < len && content[j] !== '\n') {
            if (content[j] === '\\') {
              j += 2;
              continue;
            }
            if (content[j] === '[') inCharClass = true;
            else if (content[j] === ']') inCharClass = false;
            else if (content[j] === '/' && !inCharClass) {
              validRegex = true;
              break;
            }
            j++;
          }
          if (validRegex) {
            i = j + 1;
            while (i < len && /[a-z]/i.test(content[i])) i++;
            lastNonSpaceChar = '/';
            continue;
          }
        }
      }

      if (ch === '{') {
        stack.push({ openIdx: i, depth: stack.length });
        lastNonSpaceChar = '{';
      } else if (ch === '}') {
        if (stack.length > 0) {
          const popped = stack.pop();
          pairs.push({ openIdx: popped.openIdx, closeIdx: i, depth: popped.depth });
        }
        lastNonSpaceChar = '}';
      } else if (!/\s/.test(ch)) {
        lastNonSpaceChar = ch;
      }
      i++;
    }
    return pairs.sort((a, b) => a.openIdx - b.openIdx);
  }

  static stripNestedParens(str) {
    let out = '';
    let parenDepth = 0;
    let inQuote = null;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (inQuote) {
        if (ch === '\\') {
          i++;
          continue;
        }
        if (ch === inQuote || (ch === '\n' && inQuote !== '`')) inQuote = null;
        if (parenDepth === 0) out += ch;
        continue;
      }
      if (ch === "'" || ch === '"' || ch === '`') {
        inQuote = ch;
        if (parenDepth === 0) out += ch;
        continue;
      }
      if (ch === '(') {
        if (parenDepth === 0) out += ch;
        parenDepth++;
      } else if (ch === ')') {
        parenDepth = Math.max(0, parenDepth - 1);
        if (parenDepth === 0) out += ch;
      } else if (parenDepth === 0) {
        out += ch;
      }
    }
    return out;
  }

  static extractTrailingStatement(cleanHeader) {
    let parenDepth = 0;
    let braceDepth = 0;
    let inQuote = null;
    for (let i = cleanHeader.length - 1; i >= 0; i--) {
      const ch = cleanHeader[i];
      const prev = i > 0 ? cleanHeader[i - 1] : '';
      if (inQuote) {
        if (ch === inQuote && prev !== '\\') inQuote = null;
        else if (ch === '\n' && inQuote !== '`') inQuote = null;
        continue;
      }
      if (ch === "'" || ch === '"' || ch === '`') {
        inQuote = ch;
        continue;
      }
      if (ch === ')') parenDepth++;
      else if (ch === '(') parenDepth = Math.max(0, parenDepth - 1);
      else if (ch === '}') braceDepth++;
      else if (ch === '{') {
        if (braceDepth > 0) braceDepth--;
        else if (parenDepth === 0) return cleanHeader.slice(i + 1);
      } else if (ch === ';' && parenDepth === 0 && braceDepth === 0) {
        return cleanHeader.slice(i + 1);
      }
      if (ch === '}' && braceDepth === 1 && parenDepth === 0) {
        // Could be end of a return-type object literal `: { a: number }` OR end of a preceding method `foo() { ... }\n bar()`!
        // Peek before matching `{`: if preceded by `:` or `=>` or `<` or `|`, it's a TS type; otherwise it's the previous block!
        let d = 1;
        let k = i - 1;
        while (k >= 0 && d > 0) {
          if (cleanHeader[k] === '}') d++;
          else if (cleanHeader[k] === '{') d--;
          k--;
        }
        const beforeBrace = cleanHeader.slice(Math.max(0, k - 20), k + 1).trimEnd();
        if (!/[:=|&<,]\s*$/.test(beforeBrace)) {
          return cleanHeader.slice(i + 1);
        }
      }
    }
    return cleanHeader;
  }

  static classifyCBlockHeader(headerText) {
    const clean = SideEffectAnalyzer.replaceBlockCommentsLinear(headerText)
      .split('\n')
      .map((ln) => {
        const idx = ln.indexOf('//');
        return idx >= 0 ? ln.slice(0, idx) : ln;
      })
      .join('\n')
      .trim();
    const stmtOnly = CodeSkeletonizer.extractTrailingStatement(clean);
    const collapsed = CodeSkeletonizer.stripNestedParens(stmtOnly)
      .replace(/:\s*\{[^{}]*\}\s*=>/g, ' =>')
      .replace(/\)\s*:\s*\{[^{}]*\}/g, ')');
    const lastSegment = collapsed.split(/[;{}]/).pop().trim();

    // Type / Contract definitions MUST be 100% preserved
    if (/^(?:export\s+)?(?:declare\s+)?(?:interface|type|enum|struct|trait)\b/m.test(lastSegment)) {
      return { kind: 'type', symbol: null };
    }
    // Container definitions (class, namespace, module, impl) should keep their body open so methods inside are checked
    if (/^(?:export\s+)?(?:default\s+)?(?:abstract\s+)?(?:class|namespace|module|impl)\b/m.test(lastSegment)) {
      return { kind: 'container', symbol: null };
    }
    // Control flow blocks inside functions (if, for, while, switch, try, catch)
    if (/^(?:if|else|for|while|switch|try|catch|finally|do)\b/.test(lastSegment)) {
      return { kind: 'control', symbol: null };
    }

    // Function or Method declaration detection (supports arrow return types, generic arrows, generator methods, Go receivers, Rust fn, Java/C++/C# typed functions)
    const fnMatch =
      lastSegment.match(/\b(?:function\s*\*?\s*|fn\s+|func\s+(?:\(\)\s*)?)([A-Za-z0-9_$]+)/) ||
      lastSegment.match(
        /\b(?:const|let|var)\s+([A-Za-z0-9_$]+)\s*=\s*(?:async\s*)?(?:<[\s\S]*?>\s*)?(?:\([\s\S]*?\)|[A-Za-z0-9_$]+)\s*(?::\s*[\s\S]*?)?=>/
      ) ||
      lastSegment.match(
        /(?:^|\n)\s*(?:(?:public|private|protected|internal|static|async|synchronized|virtual|final|inline|constexpr|override|readonly|get|set|export)\b\s+)*(?:[A-Za-z0-9_$:<>[\],?*&\s]+\s+)?\*?\s*([A-Za-z0-9_$]+)\s*(?:<[^>]*>)?\s*\([^;]*\)\s*(?:(?:const|noexcept|throws\s+[A-Za-z0-9_.,\s]+|(?::|->)\s*[\s\S]+))?$/
      );

    const reservedControl = new Set([
      'if', 'for', 'while', 'switch', 'catch', 'return', 'else', 'do', 'try', 'finally', 'new', 'delete', 'sizeof', 'typeof',
    ]);
    if (fnMatch && fnMatch[1] && !reservedControl.has(fnMatch[1])) {
      return { kind: 'function', symbol: fnMatch[1] };
    }
    return { kind: 'other', symbol: null };
  }

  static findSignatureStartIdx(content, openBraceIdx, symbol) {
    const lookbackStart = Math.max(0, openBraceIdx - 600);
    const slice = content.slice(lookbackStart, openBraceIdx);
    const symRegex = new RegExp(`\\b${symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'g');
    let lastMatchIdx = -1;
    let m;
    while ((m = symRegex.exec(slice)) !== null) {
      lastMatchIdx = m.index;
    }
    if (lastMatchIdx >= 0) {
      const absSymIdx = lookbackStart + lastMatchIdx;
      return content.lastIndexOf('\n', absSymIdx) + 1;
    }
    return content.lastIndexOf('\n', openBraceIdx - 1) + 1;
  }

  static parseCFamily(
    filePath,
    content,
    ledger,
    minLines = CodeSkeletonizer.DEFAULT_MIN_LINES,
    inlineEffectTags = false,
    hotRanges = []
  ) {
    const pairs = CodeSkeletonizer.findBalancedBraces(content);
    if (pairs.length === 0) return content;

    // Build line number lookup
    const lineStarts = [0];
    for (let i = 0; i < content.length; i++) {
      if (content[i] === '\n') lineStarts.push(i + 1);
    }
    const getLineNumber = (idx) => {
      let low = 0;
      let high = lineStarts.length - 1;
      while (low <= high) {
        const mid = (low + high) >> 1;
        if (lineStarts[mid] <= idx) low = mid + 1;
        else high = mid - 1;
      }
      return low; // 1-based line number
    };

    const replacements = [];
    let skipUntilIdx = -1;
    let hotExpandedCount = 0;

    for (const pair of pairs) {
      if (pair.openIdx < skipUntilIdx) continue;

      const lookbackStart = Math.max(0, pair.openIdx - 500);
      const headerSlice = content.slice(lookbackStart, pair.openIdx);
      const { kind, symbol } = CodeSkeletonizer.classifyCBlockHeader(headerSlice);

      if (kind === 'type') {
        // Preserve entire interface/type/enum/struct block including nested braces
        skipUntilIdx = pair.closeIdx;
        continue;
      }

      if (kind === 'function' && symbol) {
        const sigStart = CodeSkeletonizer.findSignatureStartIdx(content, pair.openIdx, symbol);
        const startLine = getLineNumber(sigStart);
        const endLine = getLineNumber(pair.closeIdx);
        const lineSpan = endLine - startLine + 1;

        if (lineSpan >= minLines) {
          const isHot =
            hotExpandedCount < 2 &&
            lineSpan <= 55 &&
            CodeSkeletonizer.overlapsRanges(startLine, endLine, hotRanges);
          if (isHot) hotExpandedCount++;

          // Record full function (entire multiline signature + body) in Ledger (BUG-03 Fix)
          const fullFnContent = content.slice(sigStart, pair.closeIdx + 1);
          ledger.addEntry({
            filePath,
            symbolName: symbol,
            startLine,
            endLine,
            autoExpanded: isHot,
            content: fullFnContent,
          });

          if (isHot) {
            if (inlineEffectTags) {
              replacements.push({
                start: pair.openIdx + 1,
                end: pair.openIdx + 1,
                text: ` /* __VICEM_HOT:${symbol}@${startLine}__ */`,
              });
            }
          } else {
            replacements.push({
              start: pair.openIdx + 1,
              end: pair.closeIdx,
              text: inlineEffectTags ? ` /* __VICEM_EFF:${symbol}@${startLine}__ */ ` : ` /* ... */ `,
            });
          }
          skipUntilIdx = pair.closeIdx;
        }
      }
    }

    if (replacements.length === 0) return content;

    let result = '';
    let cursor = 0;
    for (const rep of replacements) {
      result += content.slice(cursor, rep.start) + rep.text;
      cursor = rep.end;
    }
    result += content.slice(cursor);
    return result;
  }

  static parsePython(
    filePath,
    content,
    ledger,
    minLines = CodeSkeletonizer.DEFAULT_MIN_LINES,
    inlineEffectTags = false,
    hotRanges = []
  ) {
    const lines = content.split(/\r?\n/);
    const out = [];
    let i = 0;
    let hotExpandedCount = 0;

    while (i < lines.length) {
      const line = lines[i];
      const defMatch = line.match(/^(\s*)(?:async\s+)?def\s+([A-Za-z0-9_]+)\s*\(/);
      if (!defMatch) {
        out.push(line);
        i++;
        continue;
      }

      const defIndent = defMatch[1].length;
      const symbol = defMatch[2];
      const defStartLine = i;

      // Advance until balanced parentheses close AND colon appears at end of line (outside comments)
      let sigEndLine = i;
      let parenBalance = 0;
      while (sigEndLine < lines.length) {
        const rawLine = lines[sigEndLine];
        const hashIdx = rawLine.indexOf('#');
        const lineNoComment = hashIdx === -1 ? rawLine : rawLine.slice(0, hashIdx);
        for (const ch of lineNoComment) {
          if (ch === '(') parenBalance++;
          else if (ch === ')') parenBalance = Math.max(0, parenBalance - 1);
        }
        if (parenBalance === 0 && lineNoComment.trimEnd().endsWith(':')) {
          break;
        }
        sigEndLine++;
      }
      if (sigEndLine >= lines.length) {
        out.push(line);
        i++;
        continue;
      }

      // Find the end of the indented block (tracking triple-quoted strings anywhere in statements)
      let bodyEndLine = sigEndLine;
      let j = sigEndLine + 1;
      let inDocstring = false;
      let docDelim = null;

      const countUnescapedDelim = (str, delim) => {
        let count = 0;
        let idx = 0;
        while ((idx = str.indexOf(delim, idx)) !== -1) {
          if (idx === 0 || str[idx - 1] !== '\\') count++;
          idx += 3;
        }
        return count;
      };

      while (j < lines.length) {
        const cur = lines[j];
        const trimmed = cur.trim();

        if (inDocstring) {
          bodyEndLine = j;
          if (countUnescapedDelim(trimmed, docDelim) % 2 === 1) {
            inDocstring = false;
          }
          j++;
          continue;
        }

        if (trimmed === '' || trimmed.startsWith('#')) {
          j++;
          continue;
        }

        const curIndent = cur.match(/^(\s*)/)[1].length;
        if (curIndent <= defIndent) {
          break;
        }

        const hashIdx = trimmed.indexOf('#');
        const noComment = hashIdx === -1 ? trimmed : trimmed.slice(0, hashIdx);
        for (const d of ['"""', "'''"]) {
          if (countUnescapedDelim(noComment, d) % 2 === 1) {
            docDelim = d;
            inDocstring = true;
            break;
          }
        }
        bodyEndLine = j;
        j++;
      }

      const totalBlockLines = bodyEndLine - defStartLine + 1;
      if (totalBlockLines >= minLines) {
        const startLn = defStartLine + 1;
        const endLn = bodyEndLine + 1;
        const isHot =
          hotExpandedCount < 2 &&
          totalBlockLines <= 55 &&
          CodeSkeletonizer.overlapsRanges(startLn, endLn, hotRanges);
        if (isHot) hotExpandedCount++;
        const fullBlockContent = lines.slice(defStartLine, bodyEndLine + 1).join('\n');
        ledger.addEntry({
          filePath,
          symbolName: symbol,
          startLine: startLn,
          endLine: endLn,
          autoExpanded: isHot,
          content: fullBlockContent,
        });

        for (let k = defStartLine; k <= sigEndLine; k++) {
          out.push(lines[k]);
        }
        const passIndent = ' '.repeat(defIndent + 4);
        if (isHot) {
          if (inlineEffectTags) out.push(`${passIndent}# __VICEM_HOT:${symbol}@${startLn}__`);
          for (let k = sigEndLine + 1; k <= bodyEndLine; k++) out.push(lines[k]);
        } else {
          out.push(
            inlineEffectTags
              ? `${passIndent}pass  # __VICEM_EFF:${symbol}@${startLn}__`
              : `${passIndent}pass`
          );
        }
        i = bodyEndLine + 1;
      } else {
        for (let k = defStartLine; k <= bodyEndLine; k++) {
          out.push(lines[k]);
        }
        i = bodyEndLine + 1;
      }
    }

    return out.join('\n');
  }
}

/**
 * DietEngine: Unified orchestrator for CodeSkeletonizer, LogSlimmer, DataSampler, and NoiseGate
 */
