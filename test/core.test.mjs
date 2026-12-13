import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assessBenchmark, auditClaim, receipt } from '../src/core.mjs';

const sample = async (name) => JSON.parse(await readFile(new URL(`../docs/sample-${name}.json`, import.meta.url), 'utf8'));

test('verified repeats support a scoped gain', async () => {
  const input = await sample('pass');
  const report = assessBenchmark(input);
  assert.equal(report.verdict, 'supported');
  assert.equal(report.points[0].ratio, 1.2);
  assert.equal(auditClaim(input, 'The candidate is 20% faster.').verdict, 'supported');
  assert.equal(auditClaim(input, 'The candidate is 40% faster.').verdict, 'exaggerated');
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
});

test('missing points and absent checks cannot support a gain', async () => {
  const input = await sample('pass');
  input.expected_points.push('batch 64');
  assert.equal(assessBenchmark(input).verdict, 'rejected');
  input.expected_points.pop();
  input.points[0].checks = [];
  assert.equal(assessBenchmark(input).points[0].status, 'unverified');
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
