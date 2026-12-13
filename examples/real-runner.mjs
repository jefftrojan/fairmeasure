import { performance } from 'node:perf_hooks';
import { cpus, platform, arch } from 'node:os';
import { createHash } from 'node:crypto';

// A reproducible local workload: fuse map and filter without changing order.
const size = 2_000_000;
const data = Int32Array.from({ length: size }, (_, i) => (i * 17) % 1000);
const baseline = () => Array.from(data, (value) => value * 3 + 1).filter((value) => value % 7 === 0);
const candidate = () => {
  const output = [];
  for (let i = 0; i < data.length; i++) {
    const value = data[i] * 3 + 1;
    if (value % 7 === 0) output.push(value);
  }
  return output;
};
const digest = (values) => createHash('sha256').update(JSON.stringify(values)).digest('hex');
const timed = (fn) => {
  const start = performance.now();
  const output = fn();
  return { milliseconds: performance.now() - start, output };
};
const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};
const mad = (values) => median(values.map((value) => Math.abs(value - median(values))));

for (let i = 0; i < 3; i++) { baseline(); candidate(); }
const baselineSamples = [];
const candidateSamples = [];
let orderedMatch = true;
let baselineDigest = '';
let candidateDigest = '';
for (let i = 0; i < 7; i++) {
  const first = i % 2 ? timed(candidate) : timed(baseline);
  const second = i % 2 ? timed(baseline) : timed(candidate);
  const b = i % 2 ? second : first;
  const c = i % 2 ? first : second;
  baselineSamples.push(Number(b.milliseconds.toFixed(3)));
  candidateSamples.push(Number(c.milliseconds.toFixed(3)));
  if (b.output.length !== c.output.length || b.output.some((value, index) => value !== c.output[index])) orderedMatch = false;
  baselineDigest = digest(b.output);
  candidateDigest = digest(c.output);
}

const baseMedian = median(baselineSamples);
const candidateMedian = median(candidateSamples);
const margin = Math.max(3, 2 * (mad(baselineSamples) / baseMedian + mad(candidateSamples) / candidateMedian) * 100);
const experiment = {
  title: 'Local map-filter fusion run (real timings; machine-specific)',
  metric: { name: 'elapsed time', unit: 'ms', direction: 'lower' },
  noise_percent: Number(margin.toFixed(2)),
  expected_points: ['2 million ordered integers'],
  environment: { platform: platform(), arch: arch(), cpu: cpus()[0]?.model || 'unknown', node: process.version },
  points: [{
    name: '2 million ordered integers',
    baseline_fits: true,
    candidate_fits: true,
    baseline_samples: baselineSamples,
    candidate_samples: candidateSamples,
    checks: [
      { name: 'ordered_output', pass: orderedMatch },
      { name: 'sha256_output_digest', pass: baselineDigest === candidateDigest }
    ],
    output_digest: candidateDigest
  }]
};
console.log(JSON.stringify(experiment, null, 2));
