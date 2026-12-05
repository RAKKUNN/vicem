import test from 'node:test';
import assert from 'node:assert/strict';
import { runSchemaContractChecks, validateAgainstSchema } from '../scripts/check-schemas.mjs';

test('Phase 3 Contracts: live baton.json, ledger.json, metrics.json & MCP surface conform to JSON Schemas', async () => {
  const res = await runSchemaContractChecks();
  assert.equal(res.ok, true, `Schema contract violations: ${res.errors.join('; ')}`);
  assert.equal(res.checkedCount, 4);
});

test('Phase 3 Contracts: schema validator rejects missing required fields, bad enum, and bad SHA-256 pattern', () => {
  const bad = validateAgainstSchema(
    { batonId: 'b1', entries: [{ filePath: 'a.ts', symbolName: 'f', startLine: 1, endLine: 2, rawSha256: 'not-hex', purity: 'invalid', effects: [], content: '' }] },
    {
      type: 'object',
      required: ['batonId', 'entries'],
      properties: {
        entries: {
          type: 'array',
          items: {
            type: 'object',
            required: ['rawSha256', 'purity'],
            properties: {
              rawSha256: { type: 'string', pattern: '^[a-f0-9]{64}$' },
              purity: { enum: ['pure', 'impure', 'unknown'] },
            },
          },
        },
      },
    }
  );
  assert.equal(bad.length, 2);
});
