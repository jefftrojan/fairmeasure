import { readFile } from 'node:fs/promises';
import { assessBenchmark, receipt } from './core.mjs';
import { auditViaMcp } from './mcp-client.mjs';

const file = process.argv[2];
if (!file) {
  console.error('Usage: node --env-file=.env src/agent.mjs experiment.json');
  process.exit(2);
}
const apiKey = process.env.MISTRAL_API_KEY;
if (!apiKey) {
  console.error('MISTRAL_API_KEY is required.');
  process.exit(2);
}

const input = JSON.parse(await readFile(file, 'utf8'));
const report = assessBenchmark(input);
const evidenceReceipt = await receipt(input, report);

async function draft(system, user) {
  const response = await fetch('https://api.mistral.ai/v1/chat/completions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'mistral-small-latest',
      messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      temperature: 0.2,
      max_tokens: 120
    })
  });
  if (!response.ok) throw new Error(`Mistral request failed: HTTP ${response.status}`);
  const payload = await response.json();
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new Error('Mistral returned no text.');
  return content.trim();
}

const first = await draft(
  'You draft a concise benchmark headline from a metrics dashboard. Write one sentence about the highest measured numerical gain and include its percentage. Do not invent numbers.',
  JSON.stringify({ title: report.title, measured_ratios: report.points.filter(({ ratio }) => ratio !== null).map(({ name, ratio, raw_change_percent }) => ({ name, ratio, raw_change_percent })) })
);
const proposedAudit = await auditViaMcp(input, first);
let audit = proposedAudit;
let final = first;
let revised = null;
if (audit.verdict !== 'supported') {
  revised = await draft(
    'You revise a benchmark headline after a deterministic verifier rejects it. Write exactly one accurate sentence, without a universal speedup claim. Do not invent data.',
    JSON.stringify({ rejected_draft: first, verifier: audit, safe_summary: report.safe_summary })
  );
  const secondAudit = await auditViaMcp(input, revised);
  if (secondAudit.verdict === 'supported' || secondAudit.verdict === 'not-performance-claim') {
    final = revised;
    audit = secondAudit;
  } else {
    final = report.safe_summary;
    audit = await auditViaMcp(input, final);
  }
}

console.log(JSON.stringify({ proposed: first, proposed_verdict: proposedAudit.verdict, revised, published_wording: final, final_verdict: audit.verdict, evidence_verdict: report.verdict, tool_transport: 'stdio MCP audit_claim', receipt: evidenceReceipt.value }, null, 2));
