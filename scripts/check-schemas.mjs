#!/usr/bin/env node
/**
 * Vicem Zero-Dependency JSON Schema 2020-12 Contract Validator
 * Validates schemas/*.schema.json and verifies live artifacts produced by
 * BatonIaBuilder, DietLedger, CacheTelemetryLedger, and McpServerAdapter.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BatonIaBuilder,
  CacheTelemetryLedger,
  McpServerAdapter,
} from '../vicem.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SCHEMAS_DIR = path.join(REPO_ROOT, 'schemas');

function matchesType(value, expected) {
  if (Array.isArray(expected)) return expected.some((t) => matchesType(value, t));
  if (expected === 'null') return value === null;
  if (expected === 'array') return Array.isArray(value);
  if (expected === 'object') return value !== null && typeof value === 'object' && !Array.isArray(value);
  if (expected === 'integer') return typeof value === 'number' && Number.isInteger(value);
  return typeof value === expected;
}

export function validateAgainstSchema(data, schema, loc = '$', errors = []) {
  if (!schema || typeof schema !== 'object') return errors;

  if (schema.const !== undefined && data !== schema.const) {
    errors.push(`${loc}: expected const ${JSON.stringify(schema.const)}, got ${JSON.stringify(data)}`);
    return errors;
  }

  if (schema.enum && !schema.enum.includes(data)) {
    errors.push(`${loc}: value ${JSON.stringify(data)} not in enum ${JSON.stringify(schema.enum)}`);
    return errors;
  }

  if (schema.type && !matchesType(data, schema.type)) {
    errors.push(`${loc}: expected type ${JSON.stringify(schema.type)}, got ${data === null ? 'null' : Array.isArray(data) ? 'array' : typeof data}`);
    return errors;
  }

  if (typeof data === 'number') {
    if (schema.minimum !== undefined && data < schema.minimum) {
      errors.push(`${loc}: ${data} < minimum ${schema.minimum}`);
    }
    if (schema.maximum !== undefined && data > schema.maximum) {
      errors.push(`${loc}: ${data} > maximum ${schema.maximum}`);
    }
  }

  if (typeof data === 'string' && schema.pattern) {
    const re = new RegExp(schema.pattern);
    if (!re.test(data)) {
      errors.push(`${loc}: "${data}" does not match pattern ${schema.pattern}`);
    }
  }

  if (Array.isArray(data) && schema.items) {
    for (let i = 0; i < data.length; i++) {
      validateAgainstSchema(data[i], schema.items, `${loc}[${i}]`, errors);
    }
  }

  if (data !== null && typeof data === 'object' && !Array.isArray(data)) {
    if (Array.isArray(schema.required)) {
      for (const reqKey of schema.required) {
        if (!(reqKey in data)) {
          errors.push(`${loc}: missing required property "${reqKey}"`);
        }
      }
    }
    if (schema.properties) {
      for (const [k, propSchema] of Object.entries(schema.properties)) {
        if (k in data) {
          validateAgainstSchema(data[k], propSchema, `${loc}.${k}`, errors);
        }
      }
    }
  }

  return errors;
}

export async function runSchemaContractChecks(repoRoot = REPO_ROOT) {
  const schemasDir = path.join(repoRoot, 'schemas');
  const requiredSchemas = [
    'baton.schema.json',
    'ledger.schema.json',
    'metrics.schema.json',
    'mcp-tools.schema.json',
  ];
  const loaded = {};
  const errors = [];

  for (const name of requiredSchemas) {
    const p = path.join(schemasDir, name);
    if (!fs.existsSync(p)) {
      errors.push(`Missing schema file: schemas/${name}`);
      continue;
    }
    const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (!parsed.$schema || !parsed.$id || !parsed.title) {
      errors.push(`schemas/${name}: missing $schema, $id, or title metadata`);
    }
    loaded[name] = parsed;
  }
  if (errors.length > 0) return { ok: false, errors, checkedCount: 0 };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vicem-schema-check-'));
  try {
    fs.mkdirSync(path.join(tmpDir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, 'src/service.ts'),
      [
        `import fs from 'node:fs';`,
        `export function computeChecksum(input: string): number {`,
        ...Array.from({ length: 14 }, (_, i) => `  const v${i} = input.length + ${i};`),
        `  return v13;`,
        `}`,
        `export function persistState(filePath: string, data: string): void {`,
        ...Array.from({ length: 14 }, (_, i) => `  const s${i} = data.trim() + '${i}';`),
        `  fs.writeFileSync(filePath, s13);`,
        `}`,
      ].join('\n'),
      'utf8'
    );

    const built = BatonIaBuilder.build({
      projectRoot: tmpDir,
      sourceAgent: 'claude',
      targetAgent: 'codex',
      persist: true,
      gitContext: {
        isGitRepo: true,
        branch: 'main',
        headCommit: 'abcdef123456',
        modifiedFiles: ['src/service.ts'],
        untrackedFiles: [],
        diffPatch: '',
        diffSummary: '',
        recentCommits: [],
      },
    });

    const batonJson = JSON.parse(fs.readFileSync(built.batonJsonPath, 'utf8'));
    const ledgerJson = JSON.parse(fs.readFileSync(path.join(tmpDir, '.vicem', 'ledger.json'), 'utf8'));
    const metricsJson = CacheTelemetryLedger.load(tmpDir);
    const mcpSurface = {
      protocolVersions: ['2024-11-05', '2025-11-25'],
      tools: McpServerAdapter.getToolsList(),
      resources: McpServerAdapter.getResourcesList(),
    };

    for (const [label, data, schema] of [
      ['baton.json', batonJson, loaded['baton.schema.json']],
      ['ledger.json', ledgerJson, loaded['ledger.schema.json']],
      ['metrics.json', metricsJson, loaded['metrics.schema.json']],
      ['mcp-tools', mcpSurface, loaded['mcp-tools.schema.json']],
    ]) {
      const errs = validateAgainstSchema(data, schema, label);
      errors.push(...errs);
    }

    return { ok: errors.length === 0, errors, checkedCount: 4 };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = await runSchemaContractChecks();
  if (!res.ok) {
    process.stderr.write(`[FAIL] Vicem Schema Contract Check failed (${res.errors.length} violations):\n`);
    for (const e of res.errors) process.stderr.write(`  - ${e}\n`);
    process.exit(1);
  }
  process.stdout.write(`[OK] Vicem Schema Contract Check passed (${res.checkedCount} contracts verified against live artifacts).\n`);
}
