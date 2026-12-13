import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { assessBenchmark } from '../src/core.mjs';

test('local runner emits complete evidence with checked ordered output', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, [new URL('../examples/real-runner.mjs', import.meta.url).pathname], { maxBuffer: 1_000_000 });
  const data = JSON.parse(stdout);
  assert.equal(data.points[0].checks[0].pass, true);
  assert.equal(data.points[0].checks[1].pass, true);
  assert.equal(data.points[0].baseline_samples.length, 7);
  assert.equal(data.points[0].candidate_samples.length, 7);
  assert.ok(data.noise_percent >= 3);
  assert.equal(assessBenchmark(data).missing_points.length, 0);
});
