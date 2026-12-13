import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assessBenchmark, auditClaim, receipt, stressBenchmark } from '../src/core.mjs';

const sample = async (name) => JSON.parse(await readFile(new URL(`../docs/sample-${name}.json`, import.meta.url), 'utf8'));

test('verified repeats support a scoped gain', async () => {
  const input = await sample('pass');
  const report = assessBenchmark(input);
  assert.equal(report.verdict, 'supported');
  assert.equal(report.points[0].ratio, 1.2);
  assert.equal(auditClaim(input, 'The candidate is 20% faster.').verdict, 'supported');
  assert.equal(auditClaim(input, 'The candidate is 40% faster.').verdict, 'exaggerated');
  assert.equal(auditClaim(input, 'The candidate is 40 percent faster.').verdict, 'exaggerated');
  assert.equal(auditClaim(input, 'The candidate is twice as fast.').verdict, 'exaggerated');
});

test('correctness failure blocks tempting raw speedup and fit stays capacity only', async () => {
  const input = await sample('rejected');
  const report = assessBenchmark(input);
  assert.equal(report.verdict, 'rejected');
  assert.equal(report.points[0].status, 'check-failed');
  assert.equal(report.points[1].status, 'slower');
  assert.equal(report.points[2].status, 'capacity-only');
  assert.equal(report.points[2].ratio, null);
  assert.equal(auditClaim(input, 'The candidate is 27% faster across the sweep.').verdict, 'rejected');
  assert.equal(auditClaim(input, 'The 4K check failed, so no gain can be claimed.').verdict, 'not-performance-claim');
  assert.equal(auditClaim(input, 'The 4K check failed, despite a measured throughput increase.').verdict, 'rejected');
});

test('missing points and absent checks cannot support a gain', async () => {
  const input = await sample('pass');
  input.expected_points.push('batch 64');
  assert.equal(assessBenchmark(input).verdict, 'rejected');
  input.expected_points.pop();
  input.points[0].checks = [];
  assert.equal(assessBenchmark(input).points[0].status, 'unverified');
});

test('noise and sweep identity must be explicit', async () => {
  const input = await sample('pass');
  delete input.noise_percent;
  assert.throws(() => assessBenchmark(input), /noise_percent/);
  input.noise_percent = 3;
  input.points.push({ ...input.points[0] });
  assert.equal(assessBenchmark(input).verdict, 'rejected');
});

test('receipt is repeatable and changes when evidence changes', async () => {
  const input = await sample('pass');
  const first = await receipt(input, assessBenchmark(input));
  const again = await receipt(input, assessBenchmark(input));
  assert.equal(first.value, again.value);
  input.points[0].candidate_samples[0] += 1;
  const changed = await receipt(input, assessBenchmark(input));
  assert.notEqual(first.value, changed.value);
});

test('paired leave-one-out exposes a fragile near-noise gain', async () => {
  const stable = stressBenchmark(await sample('pass'));
  assert.equal(stable.points[0].verdict, 'stable');
  assert.equal(stable.points[0].trials.length, 5);

  const input = await sample('pass');
  input.noise_percent = 4;
  input.points[0].baseline_samples = [100, 100, 100, 100, 130];
  input.points[0].candidate_samples = [102, 102, 105, 120, 120];
  assert.equal(assessBenchmark(input).points[0].status, 'faster');
  const stressed = stressBenchmark(input);
  assert.equal(stressed.points[0].verdict, 'fragile');
  assert.ok(stressed.points[0].reversals.length > 0);
});
