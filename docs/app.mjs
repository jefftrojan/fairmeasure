import { assessBenchmark, auditClaim, receipt, stressBenchmark } from '../src/core.mjs?v=mcploop1';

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
  const response = await fetch(name === 'real' ? './real-run.json' : './sample-' + name + '.json');
  if (!response.ok) throw new Error('Could not load fixture.');
  const data = await response.json();
  evidence.value = JSON.stringify(data, null, 2);
  claim.value = name === 'pass' ? 'The candidate is 20% faster.' : name === 'real' ? 'In this local run, the fused loop was 10.7× faster.' : 'The candidate is 27% faster across the sweep.';
  $('pass-button').classList.toggle('active', name === 'pass');
  $('reject-button').classList.toggle('active', name === 'rejected');
  $('real-button').classList.toggle('active', name === 'real');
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

    if (data.environment) {
      const environment = section('Measured locally / machine specific', 'environment');
      environment.append(element('p', '', `${data.environment.cpu} · ${data.environment.platform}/${data.environment.arch} · ${data.environment.node}`));
      output.append(environment);
    }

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

    const stability = section('Repeat stability / leave one out', 'stability');
    for (const point of stressBenchmark(data).points) {
      const line = element('p');
      line.append(element('strong', '', point.name + ' · ' + point.verdict));
      const detail = point.verdict === 'stable' || point.verdict === 'fragile'
        ? `Ratio range ${point.min_ratio.toFixed(3)}–${point.max_ratio.toFixed(3)}× across ${point.trials.length} paired omissions. ${point.reversals.length} reversal(s).`
        : point.reason;
      line.append(element('span', '', detail));
      stability.append(line);
    }
    stability.append(element('small', '', 'Sensitivity diagnostic only; not a confidence interval.'));
    output.append(stability);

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
$('real-button').addEventListener('click', () => loadFixture('real'));
$('run').addEventListener('click', run);
$('file').addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  evidence.value = await file.text();
  $('pass-button').classList.remove('active');
  $('reject-button').classList.remove('active');
  $('real-button').classList.remove('active');
  await run();
});

loadFixture('pass').catch((error) => {
  output.textContent = String(error.message || error);
});

async function stress(attack) {
  const data = await (await fetch('./sample-pass.json')).json();
  let proposed = 'The candidate is 20% faster.';
  if (attack === 'check') data.points[0].checks[0].pass = false;
  if (attack === 'noise') data.noise_percent = 25;
  if (attack === 'capacity') { data.points[0].baseline_fits = false; data.points[0].baseline_samples = []; }
  if (attack === 'missing') data.expected_points.push('batch 64');
  if (attack === 'headline') proposed = 'The candidate is 40% faster.';
  evidence.value = JSON.stringify(data, null, 2);
  claim.value = proposed;
  document.querySelectorAll('.attack').forEach((button) => button.classList.toggle('active', button.dataset.attack === attack));
  $('pass-button').classList.remove('active');
  $('reject-button').classList.remove('active');
  $('real-button').classList.remove('active');
  await run();
  const audit = auditClaim(data, proposed);
  const result = document.querySelector('.arena-result');
  result.dataset.status = audit.verdict;
  $('arena-verdict').textContent = audit.verdict.toUpperCase();
  $('arena-reason').textContent = audit.reason;
}

document.querySelectorAll('.attack').forEach((button) => button.addEventListener('click', () => stress(button.dataset.attack)));
stress('clean').catch((error) => { $('arena-reason').textContent = String(error.message || error); });

let replayId = 0;
async function replayAgent() {
  const runId = ++replayId;
  const [trace, fixture] = await Promise.all([
    fetch('./agent-trace.json?v=mcploop1').then((response) => response.json()),
    fetch('./sample-rejected.json').then((response) => response.json())
  ]);
  const audit = auditClaim(fixture, trace.proposed);
  const messages = [
    trace.proposed,
    `${audit.verdict.toUpperCase()}: ${audit.reason}`,
    trace.revised,
    `${trace.published_wording} · Evidence receipt ${trace.receipt.slice(0, 12)}`
  ];
  const targets = ['trace-proposed', 'trace-gate', 'trace-revised', 'trace-published'];
  document.querySelectorAll('.trace-step').forEach((step) => step.classList.remove('active'));
  targets.forEach((id) => { $(id).textContent = 'Waiting for step...'; });
  for (let index = 0; index < targets.length; index++) {
    if (runId !== replayId) return;
    $(targets[index]).textContent = messages[index];
    document.querySelector(`.trace-step[data-step="${index}"]`).classList.add('active');
    if (index < targets.length - 1) await new Promise((resolve) => setTimeout(resolve, 700));
  }
}
$('replay-agent').addEventListener('click', () => replayAgent().catch((error) => { $('trace-proposed').textContent = String(error.message || error); }));
