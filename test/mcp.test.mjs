import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';

test('MCP initializes, lists tools, and audits an experiment', async (t) => {
  const server = spawn(process.execPath, [new URL('../src/mcp.mjs', import.meta.url).pathname], { stdio: ['pipe', 'pipe', 'pipe'] });
  t.after(() => server.kill());
  const input = JSON.parse(await readFile(new URL('../docs/sample-rejected.json', import.meta.url)));
  const responses = new Map();
  let buffer = '';
  server.stdout.on('data', (chunk) => {
    buffer += chunk;
    while (buffer.includes('\n')) {
      const index = buffer.indexOf('\n');
      const line = buffer.slice(0, index);
      buffer = buffer.slice(index + 1);
      const message = JSON.parse(line);
      responses.get(message.id)?.(message);
    }
  });
  const call = (id, method, params) => new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('MCP timeout')), 3000);
    responses.set(id, (message) => { clearTimeout(timeout); resolve(message); });
    server.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
  const init = await call(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  assert.equal(init.result.serverInfo.name, 'fairmeasure');
  const listed = await call(2, 'tools/list', {});
  assert.deepEqual(listed.result.tools.map(({ name }) => name), ['assess_benchmark', 'audit_claim', 'stress_benchmark']);
  const assessed = await call(3, 'tools/call', { name: 'assess_benchmark', arguments: { experiment: input } });
  assert.equal(assessed.result.structuredContent.report.verdict, 'rejected');
  assert.match(assessed.result.structuredContent.receipt.value, /^[0-9a-f]{64}$/);
});
