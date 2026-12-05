import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { AtomicFs, isCredentialFile } from '../core/index.mjs';
import {
  GitCollector,
} from '../harvesters/index.mjs';

import { BatonInjectionGuard } from './injection.mjs';
export { BatonInjectionGuard };

export class SkeletonWriteGuard {
  static DOC_EXEMPT_EXTS = new Set(['.md', '.markdown', '.txt', '.rst', '.adoc']);

  static isDocFile(filePath) {
    if (!filePath || filePath === 'unknown') return false;
    const ext = path.extname(filePath).toLowerCase();
    return SkeletonWriteGuard.DOC_EXEMPT_EXTS.has(ext);
  }

  static PLACEHOLDER_PATTERNS = [
    { name: 'C_BLOCK_ELLIPSIS', regex: /\/\*\s*(?:\.\.\.|…)(?:\s*\[(?:pure|effects:[^\]]+)\])?\s*\*\// },
    { name: 'BRACE_ELLIPSIS', regex: /\{\s*(?:\.\.\.|…)\s*\}/ },
    { name: 'VERTICAL_ELLIPSIS', regex: /⋮/ },
    {
      name: 'COMMENT_OMITTED',
      regex: /\/\/\s*(?:\.\.\.|…)\s*(?:rest of|existing code|omitted|implementation)/i,
    },
    {
      name: 'PYTHON_STUB_PASS',
      regex: /^\s*(?:def\s+[A-Za-z0-9_]+\([^)]*\)\s*:\s*pass(?:\s*#\s*\[(?:pure|effects:[^\]]+)\])?|pass\s*#\s*(?:\.\.\.|\[(?:pure|effects:[^\]]+)\]))\s*$/,
    },
  ];

  static check(diffOrText, defaultFilePath = 'unknown') {
    if (!diffOrText || typeof diffOrText !== 'string') return [];
    const violations = [];
    const lines = diffOrText.split(/\r?\n/);
    let currentFile = defaultFilePath;
    let currentLineNum = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('+++ b/')) {
        currentFile = line.slice(6).trim();
        continue;
      }
      const hunkMatch = line.match(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (hunkMatch) {
        currentLineNum = parseInt(hunkMatch[1], 10) - 1;
        continue;
      }

      // Exempt pure documentation files (.md, .txt, .rst) from code skeleton placeholder false positives (BUG-08 Fix)
      if (SkeletonWriteGuard.isDocFile(currentFile)) {
        continue;
      }

      const isDiffFormat = diffOrText.includes('@@ ') || diffOrText.startsWith('diff ') || line.startsWith('+');
      if (isDiffFormat) {
        if (line.startsWith('+') && !line.startsWith('+++')) {
          currentLineNum++;
          const addedContent = line.slice(1);
          for (const rule of SkeletonWriteGuard.PLACEHOLDER_PATTERNS) {
            if (rule.regex.test(addedContent)) {
              violations.push({
                type: 'SKELETON_PLACEHOLDER',
                rule: rule.name,
                filePath: currentFile,
                line: currentLineNum || i + 1,
                snippet: addedContent.trim(),
              });
              break;
            }
          }
        } else if (!line.startsWith('-')) {
          currentLineNum++;
        }
      } else {
        for (const rule of SkeletonWriteGuard.PLACEHOLDER_PATTERNS) {
          if (rule.regex.test(line)) {
            violations.push({
              type: 'SKELETON_PLACEHOLDER',
              rule: rule.name,
              filePath: currentFile,
              line: i + 1,
              snippet: line.trim(),
            });
            break;
          }
        }
      }
    }

    return violations;
  }
}

export class SecretCommitGuard {
  static REDACTED_TOKEN_REGEX = /‹REDACTED:[A-Z0-9_]+:[0-9a-f]{4}›/;
  static MOUNT_MARKER_REGEX = /<!--\s*VICEM-BATON-(?:START|END)\s*-->/;

  static check(diffOrText, defaultFilePath = 'unknown') {
    if (!diffOrText || typeof diffOrText !== 'string') return [];
    const violations = [];
    const lines = diffOrText.split(/\r?\n/);
    let currentFile = defaultFilePath;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line.startsWith('+++ b/')) {
        currentFile = line.slice(6).trim();
        continue;
      }
      if (line.startsWith('-')) continue;

      if (SecretCommitGuard.REDACTED_TOKEN_REGEX.test(line)) {
        violations.push({
          type: 'REDACTED_TOKEN_LEAK',
          filePath: currentFile,
          line: i + 1,
          snippet: line.replace(/^\+/, '').trim(),
        });
      }
      if (SecretCommitGuard.MOUNT_MARKER_REGEX.test(line)) {
        violations.push({
          type: 'MOUNT_MARKER_LEAK',
          filePath: currentFile,
          line: i + 1,
          snippet: line.replace(/^\+/, '').trim(),
        });
      }
    }
    return violations;
  }
}

export class StalenessDriftGuard {
  static check(projectRoot) {
    const batonPath = path.join(projectRoot, '.vicem', 'baton.json');
    if (!fs.existsSync(batonPath)) {
      return { drifted: false, batonHead: null, currentHead: null, driftedFiles: [] };
    }
    try {
      const baton = JSON.parse(fs.readFileSync(batonPath, 'utf8'));
      const batonHead = baton?.git?.headCommit || null;
      const git = GitCollector.collect(projectRoot);
      const currentHead = git.headCommit || null;
      const driftedFiles = Array.isArray(git.modifiedFiles) ? git.modifiedFiles : [];
      if (
        batonHead &&
        currentHead &&
        batonHead !== 'unknown' &&
        batonHead !== 'none' &&
        currentHead !== 'unknown' &&
        !currentHead.startsWith(batonHead) &&
        !batonHead.startsWith(currentHead)
      ) {
        return { drifted: true, batonHead, currentHead, driftedFiles };
      }
      return { drifted: false, batonHead, currentHead, driftedFiles };
    } catch {
      return { drifted: false, batonHead: null, currentHead: null, driftedFiles: [] };
    }
  }
}

export class SafetyGuardEngine {
  static collectCombinedGitDiff(resolvedRoot) {
    // Inspect BOTH staged (--staged) and unstaged changes so `git add . && vicem guard` never bypasses protection (BUG-01 Fix)
    const staged = GitCollector.execGit(['diff', '--staged', '-U0'], resolvedRoot) || '';
    const unstaged = GitCollector.execGit(['diff', '-U0'], resolvedRoot) || '';
    return [staged, unstaged].filter(Boolean).join('\n');
  }

  static verifyAndProtect(projectRoot, diffText = null, options = { autoRestore: true }) {
    const resolvedRoot = path.resolve(projectRoot || process.cwd());
    const textToInspect =
      diffText !== null ? diffText : SafetyGuardEngine.collectCombinedGitDiff(resolvedRoot);

    const skeletonViolations = SkeletonWriteGuard.check(textToInspect);
    const secretViolations = SecretCommitGuard.check(textToInspect);
    const injectionViolations = BatonInjectionGuard.check(textToInspect);
    const driftStatus = StalenessDriftGuard.check(resolvedRoot);
    const allViolations = [...skeletonViolations, ...secretViolations, ...injectionViolations];

    const restoredFiles = [];
    if (allViolations.length > 0 && options.autoRestore) {
      const latestSnapId = options.batonId || PreHandoffSnapshotStore.getLatestSnapshotId(resolvedRoot);
      if (latestSnapId) {
        const affectedFiles = [...new Set(allViolations.map((v) => v.filePath).filter((f) => f && f !== 'unknown'))];
        for (const relFile of affectedFiles) {
          const res = PreHandoffSnapshotStore.restoreSnapshot(resolvedRoot, latestSnapId, relFile);
          if (res.restored) {
            restoredFiles.push(...res.restoredFiles);
          }
        }
      }
    }

    return {
      passed: allViolations.length === 0,
      violations: allViolations,
      drift: driftStatus,
      restoredFiles,
    };
  }
}

export class PreHandoffSnapshotStore {
  static getSnapshotDir(projectRoot, batonId) {
    return path.join(projectRoot, '.vicem', 'snapshots', batonId);
  }

  static saveSnapshot(projectRoot, batonId, relFilePaths = []) {
    const resolvedRoot = path.resolve(projectRoot);
    const snapDir = PreHandoffSnapshotStore.getSnapshotDir(resolvedRoot, batonId);
    AtomicFs.ensureDir(snapDir);

    const savedFiles = [];
    for (const relPath of relFilePaths) {
      if (!relPath || isCredentialFile(relPath)) continue;
      if (!AtomicFs.isSafeRepoFilePath(resolvedRoot, relPath)) continue;
      const absSrc = path.resolve(resolvedRoot, relPath);
      if (!fs.existsSync(absSrc)) continue;
      try {
        const stat = fs.statSync(absSrc);
        if (!stat.isFile() || stat.size > 2 * 1024 * 1024) continue;
        const absDest = path.join(snapDir, relPath);
        AtomicFs.ensureDir(path.dirname(absDest));
        fs.copyFileSync(absSrc, absDest);
        savedFiles.push(relPath);
      } catch {
        // Ignore unreadable file
      }
    }

    AtomicFs.writeFileAtomic(
      path.join(snapDir, '_manifest.json'),
      JSON.stringify({ batonId, createdAt: new Date().toISOString(), files: savedFiles }, null, 2)
    );
    PreHandoffSnapshotStore.pruneOldSnapshots(resolvedRoot, 5);
    return { batonId, snapDir, savedFiles };
  }

  static restoreSnapshot(projectRoot, batonId, relFilePath = null) {
    const resolvedRoot = path.resolve(projectRoot);
    const snapDir = PreHandoffSnapshotStore.getSnapshotDir(resolvedRoot, batonId);
    const manifestPath = path.join(snapDir, '_manifest.json');
    if (!fs.existsSync(manifestPath)) {
      return { restored: false, restoredFiles: [] };
    }

    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const targets = relFilePath ? [relFilePath] : manifest.files || [];
    const restoredFiles = [];

    for (const rel of targets) {
      if (!AtomicFs.isSafeRepoFilePath(resolvedRoot, rel)) continue;
      const snapFile = path.join(snapDir, rel);
      const destFile = path.resolve(resolvedRoot, rel);
      if (fs.existsSync(snapFile)) {
        const content = fs.readFileSync(snapFile, 'utf8');
        AtomicFs.writeFileAtomic(destFile, content);
        restoredFiles.push(rel);
      }
    }

    return { restored: restoredFiles.length > 0, restoredFiles };
  }

  static getLatestSnapshotId(projectRoot) {
    const batonJsonPath = path.join(projectRoot, '.vicem', 'baton.json');
    if (fs.existsSync(batonJsonPath)) {
      try {
        const baton = JSON.parse(fs.readFileSync(batonJsonPath, 'utf8'));
        if (baton?.id) return baton.id;
      } catch {
        // Fall through
      }
    }
    const baseDir = path.join(projectRoot, '.vicem', 'snapshots');
    if (!fs.existsSync(baseDir)) return null;
    try {
      const dirs = fs
        .readdirSync(baseDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => ({ name: d.name, mtime: fs.statSync(path.join(baseDir, d.name)).mtimeMs }))
        .sort((a, b) => b.mtime - a.mtime || b.name.localeCompare(a.name));
      return dirs.length > 0 ? dirs[0].name : null;
    } catch {
      return null;
    }
  }

  static pruneOldSnapshots(projectRoot, keepCount = 5) {
    const baseDir = path.join(projectRoot, '.vicem', 'snapshots');
    if (!fs.existsSync(baseDir)) return;
    try {
      const dirs = fs
        .readdirSync(baseDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => {
          const full = path.join(baseDir, d.name);
          return { name: d.name, full, mtime: fs.statSync(full).mtimeMs };
        })
        .sort((a, b) => b.mtime - a.mtime || b.name.localeCompare(a.name));
      for (let i = keepCount; i < dirs.length; i++) {
        fs.rmSync(dirs[i].full, { recursive: true, force: true });
      }
    } catch {
      // Non-fatal
    }
  }
}
