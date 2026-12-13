const finitePositive = (values) =>
  Array.isArray(values) && values.length >= 2 &&
  values.every((value) => typeof value === "number" && Number.isFinite(value) && value > 0);

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

const round = (value, digits = 2) => Number(value.toFixed(digits));
const percent = (value) => round((value - 1) * 100);
const pointName = (point) => String(point.name || point.id || "unnamed point");

function assessPoint(point, direction, defaultNoise) {
  const name = pointName(point);
  const baselineFits = point.baseline_fits !== false;
  const candidateFits = point.candidate_fits !== false;
  const checks = Array.isArray(point.checks) ? point.checks : [];
  const failedChecks = checks.filter((check) => check.pass !== true).map((check) => String(check.name || "unnamed check"));
  const noise = point.noise_percent ?? defaultNoise;
  const base = point.baseline_samples;
  const candidate = point.candidate_samples;
  const errors = [];

  if (!Number.isFinite(noise) || noise < 0 || noise > 100) errors.push("noise_percent must be between 0 and 100");
  if (baselineFits && !finitePositive(base)) errors.push("baseline_samples needs at least two finite positive values");
  if (candidateFits && !finitePositive(candidate)) errors.push("candidate_samples needs at least two finite positive values");
  if (baselineFits && candidateFits && finitePositive(base) && finitePositive(candidate) && base.length !== candidate.length) {
    errors.push("baseline and candidate repeat counts differ");
  }

  const baselineMedian = baselineFits && finitePositive(base) ? median(base) : null;
  const candidateMedian = candidateFits && finitePositive(candidate) ? median(candidate) : null;
  const ratio = baselineMedian && candidateMedian
    ? direction === "lower" ? baselineMedian / candidateMedian : candidateMedian / baselineMedian
    : null;

  let status;
  let explanation;
  if (errors.length) {
    status = "invalid-input";
    explanation = errors.join("; ");
  } else if (!baselineFits && !candidateFits) {
    status = "no-fit";
    explanation = "Neither side fit. No performance comparison exists.";
  } else if (!baselineFits) {
    status = "capacity-only";
    explanation = "Only the candidate fit. This is a capacity result, not a speedup.";
  } else if (!candidateFits) {
    status = "regression";
    explanation = "The candidate did not fit. No speedup can be claimed.";
  } else if (failedChecks.length) {
    status = "check-failed";
    explanation = "Correctness failed: " + failedChecks.join(", ") + ". Measured rates cannot support a gain.";
  } else if (checks.length === 0) {
    status = "unverified";
    explanation = "No correctness checks were supplied. A performance claim needs verified output.";
  } else if (Math.abs((ratio - 1) * 100) <= noise) {
    status = "within-noise";
    explanation = "The difference is inside the declared noise margin.";
  } else if (ratio > 1) {
    status = "faster";
    explanation = "Correctness passed and the gain clears the declared noise margin.";
  } else {
    status = "slower";
    explanation = "The candidate is slower outside the declared noise margin.";
  }

  const claim = status === "faster"
    ? name + ": " + round(ratio, 3) + "× (" + (percent(ratio) >= 0 ? "+" : "") + percent(ratio) + "%) " + (direction === "lower" ? "lower-time improvement" : "higher-throughput improvement") + ", outside " + noise + "% noise; correctness checks passed."
    : status === "capacity-only"
      ? name + ": candidate fits where baseline does not; no speedup is available."
      : status === "within-noise"
        ? name + ": difference is within " + noise + "% noise; no reliable gain."
        : null;
  return {
    name,
    status,
    baseline_median: baselineMedian,
    candidate_median: candidateMedian,
    ratio: ratio === null ? null : round(ratio, 6),
    raw_change_percent: ratio === null ? null : percent(ratio),
    noise_percent: noise,
    failed_checks: failedChecks,
    explanation,
    allowed_claim: claim
  };
}

export function assessBenchmark(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Expected an experiment object.");
  const metric = input.metric || {};
  const direction = metric.direction;
  if (direction !== "higher" && direction !== "lower") throw new Error("metric.direction must be higher or lower.");
  if (!Array.isArray(input.points) || input.points.length === 0) throw new Error("points must be a nonempty array.");
  if (input.noise_percent === undefined && input.points.some((point) => point?.noise_percent === undefined)) {
    throw new Error('A declared noise_percent is required for every point or the experiment.');
  }
  const points = input.points.map((point) => assessPoint(point, direction, input.noise_percent ?? 0));
  const expected = Array.isArray(input.expected_points) ? input.expected_points.map(String) : [];
  const actual = new Set(points.map((point) => point.name));
  const missing = expected.filter((name) => !actual.has(name));
  const duplicateNames = points.map((point) => point.name).filter((name, index, names) => names.indexOf(name) !== index);
  const invalid = missing.length > 0 || duplicateNames.length > 0 || points.some((point) => ["invalid-input", "check-failed", "unverified"].includes(point.status));
  const verdict = invalid ? "rejected" : points.every((point) => point.status === "faster") ? "supported" : "mixed";
  const reasons = [];
  if (missing.length) reasons.push("Missing expected points: " + missing.join(", "));
  if (duplicateNames.length) reasons.push('Duplicate point names: ' + [...new Set(duplicateNames)].join(', '));
  for (const point of points) {
    if (["invalid-input", "check-failed", "unverified"].includes(point.status)) reasons.push(point.name + ": " + point.explanation);
  }
  if (!reasons.length && verdict === "mixed") reasons.push("At least one point is not a validated gain.");
  return {
    schema: "fairmeasure/v1",
    title: String(input.title || "Untitled experiment"),
    metric: { name: String(metric.name || "metric"), unit: String(metric.unit || ""), direction },
    verdict,
    points,
    missing_points: missing,
    reasons,
    safe_summary: verdict === "supported"
      ? "All recorded points show a correctness-checked gain outside noise."
      : verdict === "rejected"
        ? "The claimed sweep cannot be accepted. Inspect the failed or missing evidence."
        : "The sweep has mixed outcomes. Do not summarize it as a universal speedup."
  };
}

export function auditClaim(input, claim) {
  const report = assessBenchmark(input);
  const text = String(claim || "").trim();
  if (!text) throw new Error("claim must be nonempty.");
  const withoutExplicitNegations = text.replace(/\b(?:no|not|cannot|can't|without)\s+(?:\w+\s+){0,2}(?:gain|speedup|improvement|faster)\b/gi, '');
  const performance = /(?:\bfaster\b|\bspeedup\b|\bgain\b|\bimprov(?:e|ed|ement)\b|\bincreas(?:e|ed)\b|\bdecreas(?:e|ed)\b|\bhigher\b|\blower\b|\d+(?:\.\d+)?\s*(?:%|percent|[×x]|times|fold)|\b(?:twice|double|triple)\b)/i.test(withoutExplicitNegations);
  const single = report.points.length === 1 ? report.points[0] : null;
  let verdict = "needs-scope";
  let reason = "A claim about multiple points must name the point and scope; inspect each point verdict.";
  if (!performance) {
    verdict = "not-performance-claim";
    reason = "No numeric performance assertion was detected. Review the wording manually.";
  } else if (report.verdict === "rejected") {
    verdict = "rejected";
    reason = report.reasons.join(" ");
  } else if (!single) {
    verdict = "needs-scope";
  } else if (single.status !== "faster") {
    verdict = "rejected";
    reason = single.explanation;
  } else {
    const percentages = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|percent\b)/gi)].map((match) => Number(match[1]));
    const ratios = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(?:[×x]|times\b|fold\b)/gi)].map((match) => Number(match[1]));
    if (/\b(?:twice|double)\b/i.test(text)) ratios.push(2);
    if (/\btriple\b/i.test(text)) ratios.push(3);
    const tooHigh = percentages.some((value) => value > single.raw_change_percent + 0.6) ||
      ratios.some((value) => value > single.ratio + 0.006);
    verdict = tooHigh ? "exaggerated" : "supported";
    reason = tooHigh ? "The stated gain exceeds the measured ratio." : "The stated gain does not exceed the measured result; checks and noise support it.";
  }
  return { verdict, reason, safe_wording: single?.allowed_claim || report.safe_summary, report };
}

export function stressBenchmark(input) {
  const report = assessBenchmark(input);
  const direction = report.metric.direction;
  const defaultNoise = input.noise_percent ?? 0;
  const points = report.points.map((point, index) => {
    const source = input.points[index];
    if (point.status !== 'faster') {
      return { name: point.name, verdict: 'not-applicable', reason: 'Only validated gains can receive a repeat stability check.' };
    }
    const baseline = source.baseline_samples;
    const candidate = source.candidate_samples;
    if (!finitePositive(baseline) || !finitePositive(candidate) || baseline.length < 3 || baseline.length !== candidate.length) {
      return { name: point.name, verdict: 'insufficient-repeats', reason: 'At least three paired repeats are needed to leave one out.' };
    }
    const trials = baseline.map((_, omittedIndex) => {
      const alternate = {
        ...source,
        baseline_samples: baseline.filter((_, i) => i !== omittedIndex),
        candidate_samples: candidate.filter((_, i) => i !== omittedIndex)
      };
      const assessed = assessPoint(alternate, direction, defaultNoise);
      return { omitted_repeat: omittedIndex + 1, verdict: assessed.status, ratio: assessed.ratio };
    });
    const stable = trials.every((trial) => trial.verdict === 'faster');
    return {
      name: point.name,
      verdict: stable ? 'stable' : 'fragile',
      min_ratio: Math.min(...trials.map((trial) => trial.ratio)),
      max_ratio: Math.max(...trials.map((trial) => trial.ratio)),
      reversals: trials.filter((trial) => trial.verdict !== 'faster'),
      trials
    };
  });
  return {
    schema: 'fairmeasure/stress-v1',
    method: 'paired leave-one-out diagnostic',
    caveat: 'This probes repeat sensitivity; it is not a confidence interval or independent verification.',
    points
  };
}

export async function receipt(input, report) {
  const canonical = JSON.stringify({ input, report });
  const bytes = new TextEncoder().encode(canonical);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return {
    algorithm: "SHA-256",
    value: [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join(""),
    scope: "input + computed report, canonical JSON serialization"
  };
}
