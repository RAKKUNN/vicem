#!/usr/bin/env node
/**
 * Vicem Module DAG & Circular Dependency Checker (Zero-Dependency)
 * Verifies that all ES modules under src/ form a strict Directed Acyclic Graph (DAG).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SRC_DIR = path.join(REPO_ROOT, 'src');

function collectMjsFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collectMjsFiles(full, out);
    else if (entry.isFile() && entry.name.endsWith('.mjs')) out.push(full);
  }
  return out;
}

function extractRelativeImports(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const deps = [];
  const re = /(?:import|export)\s+(?:[\s\S]*?\s+from\s+)?['"](\.[^'"]+)['"]/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    deps.push(path.resolve(path.dirname(filePath), m[1]));
  }
  return deps;
}

const files = collectMjsFiles(SRC_DIR);
const adj = new Map();
for (const f of files) {
  adj.set(f, extractRelativeImports(f).filter((d) => adj.has(d) || fs.existsSync(d)));
}

const WHITE = 0;
const GRAY = 1;
const BLACK = 2;
const color = new Map(files.map((f) => [f, WHITE]));
const cycles = [];

function dfs(node, stack) {
  color.set(node, GRAY);
  stack.push(node);
  for (const next of adj.get(node) || []) {
    const c = color.get(next) ?? WHITE;
    if (c === GRAY) {
      const idx = stack.indexOf(next);
      cycles.push(stack.slice(idx).concat(next).map((p) => path.relative(REPO_ROOT, p)));
    } else if (c === WHITE) {
      dfs(next, stack);
    }
  }
  stack.pop();
  color.set(node, BLACK);
}

for (const f of files) {
  if (color.get(f) === WHITE) dfs(f, []);
}

if (cycles.length > 0) {
  process.stderr.write(`[FAIL] Circular dependencies detected (${cycles.length}):\n`);
  for (const cyc of cycles) process.stderr.write(`  - ${cyc.join(' -> ')}\n`);
  process.exit(1);
}

process.stdout.write(`[OK] Vicem DAG check passed (${files.length} modules under src/, 0 circular dependencies).\n`);
