#!/usr/bin/env node
/**
 * Deterministic Workspace -> release/ Synchronizer (Zero-Dependency)
 * Eliminates manual file copy drift between the working repo and release/.
 *
 * Usage:
 *   node ./scripts/sync-release.mjs --dry-run
 *   node ./scripts/sync-release.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const RELEASE_DIR = path.join(REPO_ROOT, 'release');

const SYNC_FILES = [
  'vicem.mjs',
  'vicem-gui.mjs',
  'index.html',
  'README.md',
  'SECURITY.md',
  'SHA256SUMS',
  'CHANGELOG.md',
  'CONTRIBUTING.md',
  '.gitattributes',
  'tsconfig.check.json',
  'LICENSE',
  'Dockerfile',
  '.agents/skills/vicem/SKILL.md',
];

const SYNC_DIRS = [
  '.github',
  'assets',
  'docs/adr',
  'docs/i18n',
  'schemas',
  'scripts',
  'src',
  'test',
];

const DOC_FILES = [
  'docs/AGENTS.snippet.md',
  'docs/BENCHMARK.md',
  'docs/COMPATIBILITY.md',
  'docs/EVALUATION.md',
  'docs/links.html',
];

function copyRecursive(src, dst, dryRun, copied) {
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    if (!dryRun) fs.mkdirSync(dst, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      if (entry === '.DS_Store') continue;
      copyRecursive(path.join(src, entry), path.join(dst, entry), dryRun, copied);
    }
    return;
  }
  if (!dryRun) {
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
  }
  copied.push(path.relative(REPO_ROOT, src));
}

const dryRun = process.argv.includes('--dry-run');
if (!fs.existsSync(RELEASE_DIR)) {
  process.stderr.write(`[FAIL] release/ directory not found at ${RELEASE_DIR}\n`);
  process.exit(1);
}

const copied = [];
for (const rel of [...SYNC_FILES, ...DOC_FILES]) {
  const src = path.join(REPO_ROOT, rel);
  if (fs.existsSync(src)) {
    copyRecursive(src, path.join(RELEASE_DIR, rel), dryRun, copied);
  }
}
for (const relDir of SYNC_DIRS) {
  const src = path.join(REPO_ROOT, relDir);
  if (fs.existsSync(src)) {
    copyRecursive(src, path.join(RELEASE_DIR, relDir), dryRun, copied);
  }
}

// Sync package.json while preserving scoped release package name (@rakkunn/vicem)
const rootPkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
const releasePkg = { ...rootPkg, name: '@rakkunn/vicem' };
if (!dryRun) {
  fs.writeFileSync(path.join(RELEASE_DIR, 'package.json'), JSON.stringify(releasePkg, null, 2) + '\n', 'utf8');
}
copied.push('package.json (name -> @rakkunn/vicem)');

process.stdout.write(
  `[OK] ${dryRun ? '[DRY-RUN] Would sync' : 'Synced'} ${copied.length} items to release/ (v${rootPkg.version}).\n`
);
