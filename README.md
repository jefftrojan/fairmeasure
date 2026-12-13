# FairMeasure

**An evidence gate for AI agents that write benchmark claims.**

Agents are good at drafting persuasive summaries. A benchmark headline needs a stricter contract. FairMeasure accepts raw repeat samples, fit flags, output checks, and a noise margin, then returns a deterministic verdict and safe wording. A failed correctness check blocks a gain even when the measured rate looks faster. A fit-only point is reported as capacity, never speedup.

## Try it

Live browser lab: [jefftrojan.github.io/fairmeasure/docs/](https://jefftrojan.github.io/fairmeasure/docs/)

Start with the six-card **claim stress test**. Break correctness, raise the noise floor, remove baseline fit, hide a sweep point, or inflate the headline. Each button edits the underlying experiment and reruns the same verifier used by MCP and CI.

The lab also includes one **real local run**. `examples/real-runner.mjs` executes a map/filter baseline and a fused loop on two million ordered integers, checks every output element and its SHA-256 digest, alternates run order across seven repeat pairs, and emits `docs/real-run.json`. Its timings and result apply only to the recorded machine. Reproduce them with `node examples/real-runner.mjs > your-run.json`.

[30-second agent and MCP demonstration](media/FairMeasure-live-demo.mp4) · [six-slide pitch PDF](media/FairMeasure-pitch.pdf)

```sh
node src/cli.mjs docs/sample-pass.json "The candidate is 20% faster."
node src/cli.mjs docs/sample-rejected.json "The candidate is 27% faster across the sweep."
npm test
```

No dependencies, accounts, API keys, or model calls. Requires Node 20+.

An optional live agent example uses Mistral Small to draft a headline, sends it through the actual stdio MCP `audit_claim` tool, asks for a revision if needed, and falls back to safe wording when the claim still fails:

```sh
MISTRAL_API_KEY=... node src/agent.mjs docs/sample-rejected.json
```

The API key stays in the process environment. The browser lab and MCP server do not send data to Mistral.

The browser also replays a [recorded Mistral Small run](docs/agent-trace.json): a ratio-only draft claims a 27.5% 4K gain; the verifier sees a failed correctness check and rejects it; the agent revises to a safe statement. The replay is labeled recorded and makes no API call from the browser.

For an automated release gate, run `node src/ci.mjs evidence.json claim.txt`. It exits nonzero on unsupported claims and emits a GitHub Actions error annotation. The repository includes a dispatchable [claim gate workflow](.github/workflows/claim-gate.yml).

## Agent integration

```sh
node src/mcp.mjs
```

The stdio MCP server exposes two tools:

- `assess_benchmark`: classify each point and the full sweep.
- `audit_claim`: compare an agent's proposed words with the evidence. Multi-point claims require point-by-point scoping.
- `stress_benchmark`: omit each paired repeat in turn and show whether a validated gain survives. This is a sensitivity check, not a confidence interval.

Both tools accept an experiment object. `audit_claim` also accepts a `claim` string. The CLI and web lab use the exact same `src/core.mjs` logic.

## Evidence format

```json
{
  "title": "Run name",
  "metric": { "name": "throughput", "unit": "items/s", "direction": "higher" },
  "noise_percent": 3,
  "expected_points": ["batch 32"],
  "points": [{
    "name": "batch 32",
    "baseline_fits": true,
    "candidate_fits": true,
    "baseline_samples": [990, 1000, 1010],
    "candidate_samples": [1180, 1200, 1220],
    "checks": [{ "name": "ordered_output", "pass": true }]
  }]
}
```

`direction` may be `higher` or `lower`. At least two finite, positive samples per fitting side are required. Repeat counts must match. Median ratios are compared with a declared percentage noise threshold. The input names expected points explicitly, so an absent point is visible. Non-fitting sides may omit samples. A SHA-256 receipt fingerprints the exact input and computed report. This is a comparison digest, **not** a cryptographic signature or proof that hardware ran.

## Architecture

```text
Benchmark runner / agent
       │ raw JSON + proposed claim
       ▼
FairMeasure core (pure JS) ── median, noise, correctness, fit, scope
       ├── stdio MCP tools → agent gets verdict and safe wording
       ├── CLI → JSON report
       └── browser lab → interactive evidence review
```

## Why this belongs in an agent stack

An agent can call the MCP tool immediately before publishing a report, PR description, or release note. The output is structured enough to gate an automated workflow and readable enough for a human review. The deterministic core leaves the model in charge of writing while withholding unsupported performance language.

## Scope and limitations

The pass and rejected fixtures are **synthetic UI test data**. The third fixture is a real, machine-specific local run whose source is included. FairMeasure's core trusts the supplied check flags and noise margin; the separate runner computes those checks for its own task. It does not certify external submissions or estimate confidence intervals. The claim parser catches common speedup wording but is intentionally conservative for multi-point claims; a human should review final publication.

Built during the Agent Stack 48 hackathon for the **Tools & Toolkits for AI Agents** track. It uses standard JavaScript and Web Crypto; no third-party or team code was copied. The optional agent calls the [Mistral Chat API](https://docs.mistral.ai/api/endpoint/chat).
