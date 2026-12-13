import { spawn } from 'node:child_process';

export async function auditViaMcp(experiment, claim) {
  const server = spawn(process.execPath, [new URL('./mcp.mjs', import.meta.url).pathname], { stdio: ['pipe', 'pipe', 'pipe'] });
  return await new Promise((resolve, reject) => {
    let buffer = '';
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      server.kill();
      if (error) reject(error); else resolve(value);
    };
    const timeout = setTimeout(() => finish(new Error('MCP audit timed out.')), 5000);
    server.on('error', (error) => finish(error));
    server.on('exit', (code) => { if (!settled) finish(new Error(`MCP server exited with ${code}.`)); });
    server.stdout.setEncoding('utf8');
    server.stdout.on('data', (chunk) => {
      buffer += chunk;
      while (buffer.includes('\n')) {
        const end = buffer.indexOf('\n');
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 1);
        let message;
        try { message = JSON.parse(line); } catch { finish(new Error('MCP returned invalid JSON.')); return; }
        if (message.id === 1) {
          if (message.error) { finish(new Error(message.error.message)); return; }
          server.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'audit_claim', arguments: { experiment, claim } } }) + '\n');
        } else if (message.id === 2) {
          if (message.error || message.result?.isError) {
            finish(new Error(message.error?.message || message.result?.content?.[0]?.text || 'MCP audit failed.'));
          } else {
            finish(null, message.result.structuredContent);
          }
        }
      }
    });
    server.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'fairmeasure-agent', version: '1.0.0' } } }) + '\n');
  });
}
