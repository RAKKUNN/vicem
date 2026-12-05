#!/usr/bin/env node
/**
 * Vicem — Diet the Context, Pass the Baton
 * Public Entrypoint & Backward-Compatible Barrel Re-export (Zero-Dependency · Zero-Network)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Suppress ExperimentalWarning (e.g. node:sqlite) from polluting stdout/stderr
const originalEmitWarning = process.emitWarning;
process.emitWarning = function (warning, ...args) {
  const type = typeof args[0] === 'string' ? args[0] : args[0]?.type;
  const msg = typeof warning === 'string' ? warning : warning?.message || '';
  if (type === 'ExperimentalWarning' || msg.includes('SQLite is an experimental feature')) {
    return;
  }
  return originalEmitWarning.call(process, warning, ...args);
};

export * from './src/core/index.mjs';
export * from './src/ast/index.mjs';
export * from './src/diet/index.mjs';
export * from './src/harvesters/index.mjs';
export * from './src/security/index.mjs';
export * from './src/baton/index.mjs';
export * from './src/delivery/index.mjs';
export * from './src/mcp/index.mjs';
export * from './src/cli/index.mjs';

import { VicemApp } from './src/cli/index.mjs';

const isMainModule =
  process.argv[1] &&
  fs.existsSync(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url));

if (isMainModule) {
  const cliArgs = process.argv.slice(2);
  const effectiveArgs = cliArgs.length === 0 && !process.stdin.isTTY ? ['mcp-server'] : cliArgs;
  VicemApp.run(effectiveArgs).then((res) => {
    if (res && res.mode !== 'mcp' && typeof res.exitCode === 'number' && res.exitCode !== 0) {
      process.exitCode = res.exitCode;
    }
  });
}
