import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { auditViaMcp } from '../src/mcp-client.mjs';

test('agent-side client receives a structured MCP audit verdict', async () => {
  const input = JSON.parse(await readFile(new URL('../docs/sample-rejected.json', import.meta.url)));
  const result = await auditViaMcp(input, 'The candidate is 27% faster across the sweep.');
  assert.equal(result.verdict, 'rejected');
  assert.match(result.reason, /loss_mean/);
});
