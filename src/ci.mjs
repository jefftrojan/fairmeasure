import { readFile } from 'node:fs/promises';
import { auditClaim } from './core.mjs';

const [evidenceFile, claimFile] = process.argv.slice(2);
if (!evidenceFile || !claimFile) {
  console.error('Usage: node src/ci.mjs evidence.json claim.txt');
  process.exit(2);
}
const experiment = JSON.parse(await readFile(evidenceFile, 'utf8'));
const claim = (await readFile(claimFile, 'utf8')).trim();
const audit = auditClaim(experiment, claim);
console.log(`${audit.verdict.toUpperCase()}: ${audit.reason}`);
console.log(`Safe wording: ${audit.safe_wording}`);
if (audit.verdict !== 'supported') {
  if (process.env.GITHUB_ACTIONS) console.log(`::error title=Unsupported benchmark claim::${audit.reason.replaceAll('\n', ' ')}`);
  process.exitCode = 1;
}
