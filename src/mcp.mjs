import { assessBenchmark, auditClaim, receipt, stressBenchmark } from "./core.mjs";

const tools = [
  {
    name: "assess_benchmark",
    description: "Inspect repeat samples, correctness checks, noise, fit and missing sweep points. Returns allowed claims and a SHA-256 receipt.",
    inputSchema: {
      type: "object",
      required: ["experiment"],
      properties: { experiment: { type: "object", description: "FairMeasure experiment object (schema documented in README)." } },
      additionalProperties: false
    }
  },
  {
    name: "audit_claim",
    description: "Check whether a natural-language speedup claim is supported by the supplied experiment. Fails closed for invalid or unscoped claims.",
    inputSchema: {
      type: "object",
      required: ["experiment", "claim"],
      properties: {
        experiment: { type: "object" },
        claim: { type: "string" }
      },
      additionalProperties: false
    }
  },
  {
    name: "stress_benchmark",
    description: "For each validated gain, omit each paired repeat in turn and report whether the gain still clears noise. A sensitivity diagnostic, not a confidence interval.",
    inputSchema: {
      type: "object",
      required: ["experiment"],
      properties: { experiment: { type: "object" } },
      additionalProperties: false
    }
  }
];

const send = (message) => process.stdout.write(JSON.stringify(message) + "\n");
const result = (id, value) => send({ jsonrpc: "2.0", id, result: value });
const error = (id, code, message) => send({ jsonrpc: "2.0", id, error: { code, message } });

async function handle(message) {
  if (!message || message.jsonrpc !== "2.0") return;
  const { id, method, params = {} } = message;
  if (id === undefined || id === null) return;
  try {
    if (method === "initialize") {
      result(id, {
        protocolVersion: "2025-06-18",
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "fairmeasure", version: "1.0.0" }
      });
    } else if (method === "ping") {
      result(id, {});
    } else if (method === "tools/list") {
      result(id, { tools });
    } else if (method === "tools/call") {
      const args = params.arguments || {};
      let output;
      if (params.name === "assess_benchmark") {
        const report = assessBenchmark(args.experiment);
        output = { report, receipt: await receipt(args.experiment, report) };
      } else if (params.name === "audit_claim") {
        output = auditClaim(args.experiment, args.claim);
      } else if (params.name === "stress_benchmark") {
        output = stressBenchmark(args.experiment);
      } else {
        error(id, -32601, "Unknown tool: " + String(params.name));
        return;
      }
      result(id, {
        content: [{ type: "text", text: JSON.stringify(output, null, 2) }],
        structuredContent: output
      });
    } else {
      error(id, -32601, "Unknown method: " + method);
    }
  } catch (cause) {
    result(id, {
      isError: true,
      content: [{ type: "text", text: cause instanceof Error ? cause.message : String(cause) }]
    });
  }
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let end;
  while ((end = buffer.indexOf("\n")) !== -1) {
    const line = buffer.slice(0, end).trim();
    buffer = buffer.slice(end + 1);
    if (!line) continue;
    try {
      void handle(JSON.parse(line));
    } catch {
      error(null, -32700, "Parse error");
    }
  }
});
