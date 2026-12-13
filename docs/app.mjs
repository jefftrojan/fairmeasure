import { assessBenchmark, auditClaim, receipt } from '../src/core.mjs';

const $ = (id) => document.getElementById(id);
const evidence = $('evidence');
const claim = $('claim');
const output = $('output');
const short = $('receipt-short');

function element(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

function section(title, className) {
  const box = element('section', className);
  box.append(element('h4', '', title));
  return box;
}

async function loadFixture(name) {
  const response = await fetch('./sample-' + name + '.json');
  if (!response.ok) throw new Error('Could not load fixture.');
  const data = await response.json();
  evidence.value = JSON.stringify(data, null, 2);
  claim.value = name === 'pass' ? 'The candidate is 20% faster.' : 'The candidate is 27% faster across the sweep.';
  $('pass-button').classList.toggle('active', name === 'pass');
  $('reject-button').classList.toggle('active', name === 'rejected');
  await run();
}

async function run() {
  output.replaceChildren();
  try {
    const data = JSON.parse(evidence.value);
    const report = assessBenchmark(data);
    const audit = auditClaim(data, claim.value);
    const hash = await receipt(data, report);
    short.textContent = hash.value.slice(0, 12).toUpperCase();

    const banner = element('div', 'verdict ' + report.verdict);
    banner.append(element('span', 'verdict-mark', 'EVIDENCE VERDICT'));
    banner.append(element('h3', '', report.verdict === 'supported' ? 'Claim supported.' : report.verdict === 'rejected' ? 'Claim rejected.' : 'Mixed evidence.'));
    banner.append(element('p', '', report.safe_summary));
    output.append(banner);

    const claimBox = section('Agent wording check', 'claim-audit');
    claimBox.append(element('span', 'pill ' + (audit.verdict === 'supported' ? '' : 'bad'), audit.verdict));
    claimBox.append(element('p', '', audit.reason));
    if (audit.safe_wording) claimBox.append(element('p', '', 'Safe wording: ' + audit.safe_wording));
    output.append(claimBox);

    const points = section('Point evidence', 'points');
    for (const point of report.points) {
      const row = element('div', 'point');
      const left = element('div');
      left.append(element('strong', '', point.name + ' · ' + point.status));
      left.append(element('small', '', point.explanation));
      row.append(left, element('span', 'ratio', point.ratio === null ? '—' : point.ratio.toFixed(2) + '×'));
      points.append(row);
    }
    for (const missing of report.missing_points) points.append(element('p', 'pill bad', 'Missing: ' + missing));
    output.append(points);

    const receiptBox = section('SHA-256 evidence receipt', 'receipt');
    receiptBox.append(element('code', '', hash.value));
    output.append(receiptBox);
  } catch (error) {
    short.textContent = 'INVALID INPUT';
    const banner = element('div', 'verdict rejected');
    banner.append(element('h3', '', 'Input error.'));
    banner.append(element('p', '', String(error.message || error)));
    output.append(banner);
  }
}

$('pass-button').addEventListener('click', () => loadFixture('pass'));
$('reject-button').addEventListener('click', () => loadFixture('rejected'));
$('run').addEventListener('click', run);
$('file').addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  evidence.value = await file.text();
  $('pass-button').classList.remove('active');
  $('reject-button').classList.remove('active');
  await run();
});

loadFixture('pass').catch((error) => {
  output.textContent = String(error.message || error);
});
