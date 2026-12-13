# Submission draft

**Title:** FairMeasure — evidence before acceleration

**Track:** Tools & Toolkits for AI Agents

**Short description:** A zero-dependency MCP tool that stops AI agents from making unsupported benchmark claims. It checks repeat samples, correctness, noise, missing sweep points, and capacity-only cases, then returns a verdict, safe wording, and a SHA-256 evidence receipt.

**Problem:** Agent-written performance reports can sound convincing while concealing failed output checks, noise-level changes, missing data, or hardware fit differences. These errors matter when agents draft PRs, release notes, and benchmark posts.

**Solution:** FairMeasure is a deterministic claim gate. The agent sends its evidence and proposed claim to `audit_claim` before publishing. The companion `assess_benchmark` tool returns point-level and sweep-level judgments. A third tool tests whether a gain survives removing each paired repeat. An interactive stress test lets judges sabotage correctness, noise, fit, coverage, or the headline and watch the verdict change. A GitHub Actions gate can block an unsupported release claim.

**Technologies:** JavaScript ES modules, Node.js, Model Context Protocol over stdio, Web Crypto SHA-256, static HTML/CSS, optional Mistral Small agent example.

**Architecture:** A shared pure-JS core powers an MCP server, CLI, and browser demo. No hosted backend or API key is required.

**Agent loop:** An optional Mistral Small example drafts from the numbers, then calls the stdio MCP `audit_claim` tool to check the full evidence. The browser replays an actual recorded run in which a 27.5% claim is stopped by a failed correctness check and rewritten safely.

**Real run:** The repository includes a reproducible Node runner that compares map/filter with a fused loop, checks all output elements and a SHA-256 digest, and records seven paired timings with alternating order. Its local result appears in the browser alongside clearly labeled synthetic edge cases.

**Repository:** https://github.com/jefftrojan/fairmeasure

**Demo:** https://jefftrojan.github.io/fairmeasure/docs/

**Video:** https://github.com/jefftrojan/fairmeasure/blob/main/media/FairMeasure-live-demo.mp4

**Slides:** https://github.com/jefftrojan/fairmeasure/blob/main/media/FairMeasure-pitch.pdf

**Suggested 90-second walkthrough:** Open the live lab. Run Verified gain and show its 1.20× accepted point. Change the claim to 40% and show exaggeration flagged. Run Broken sweep; inspect the 4K correctness failure, 8K regression, and 16K capacity-only point. Mention the same core is available as two MCP tools.
