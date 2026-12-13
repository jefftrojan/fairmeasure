import { readFile } from "node:fs/promises";
import { assessBenchmark, auditClaim, receipt, stressBenchmark } from "./core.mjs";

const file = process.argv[2];
if (!file) {
  process.stderr.write("Usage: node src/cli.mjs experiment.json [claim]\n");
  process.exitCode = 2;
} else {
  try {
    const input = JSON.parse(await readFile(file, "utf8"));
    const report = assessBenchmark(input);
    const output = { report, stress: stressBenchmark(input), receipt: await receipt(input, report) };
    if (process.argv[3]) output.claim_audit = auditClaim(input, process.argv[3]);
    process.stdout.write(JSON.stringify(output, null, 2) + "\n");
  } catch (error) {
    process.stderr.write((error instanceof Error ? error.message : String(error)) + "\n");
    process.exitCode = 1;
  }
}
