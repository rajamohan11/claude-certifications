// Offline checks for tools and hooks. No API key or network needed.
// Run: node labs/portfolio-desk/test-offline.mjs
import assert from "node:assert/strict";
import { runTool, newState, toolDefs } from "./tools.mjs";
import { preToolUse, postToolUse } from "./hooks.mjs";

let s = newState();
const T = (name, fn) => { fn(); console.log("ok -", name); };

T("account must be verified before an order", () => {
  const r = preToolUse("place_order_sim", { account_id: "ACC-1001", symbol: "NEBU", side: "buy", qty: 1 }, s);
  assert.equal(r.allow, false);
  runTool("get_holdings", { account_id: "ACC-1001" }, s);
  assert.equal(preToolUse("place_order_sim", { account_id: "ACC-1001", symbol: "NEBU", side: "buy", qty: 1 }, s).allow, true);
});
T("orders over $500 are blocked (10 x GLOBX = $1312)", () => {
  const r = preToolUse("place_order_sim", { account_id: "ACC-1001", symbol: "GLOBX", side: "buy", qty: 10 }, s);
  assert.equal(r.allow, false);
  assert.match(r.result.payload.message, /escalate_to_human/);
});
T("small orders pass the hook and run", () => {
  const input = { account_id: "ACC-1001", symbol: "NEBU", side: "buy", qty: 10 };
  assert.equal(preToolUse("place_order_sim", input, s).allow, true);
  assert.equal(runTool("place_order_sim", input, s).isError, false);
});
T("FLAKY: transient error first, then success", () => {
  const a = runTool("get_quote", { symbol: "FLAKY" }, s);
  assert.equal(a.payload.errorCategory, "transient");
  assert.equal(a.payload.isRetryable, true);
  assert.equal(runTool("get_quote", { symbol: "FLAKY" }, s).isError, false);
});
T("HALT: business error, not retryable", () => {
  const r = runTool("place_order_sim", { account_id: "ACC-1001", symbol: "HALT", side: "sell", qty: 1 }, s);
  assert.equal(r.payload.errorCategory, "business");
  assert.equal(r.payload.isRetryable, false);
});
T("other account: permission error; bad symbol: validation error", () => {
  assert.equal(runTool("get_holdings", { account_id: "ACC-2002" }, s).payload.errorCategory, "permission");
  assert.equal(runTool("get_quote", { symbol: "ZZZZ" }, s).payload.errorCategory, "validation");
});
T("post-hook normalizes Unix time and numeric status", () => {
  const out = postToolUse("get_quote", runTool("get_quote", { symbol: "ACME" }, s));
  assert.match(out.payload.as_of, /^\d{4}-\d{2}-\d{2}T/);
  assert.equal(out.payload.market_status, "open");
  assert.equal(out.payload.as_of_unix, undefined);
});
T("--vague swaps in minimal descriptions", () => {
  assert.ok(toolDefs().every((t) => t.description.length > 60));
  assert.ok(toolDefs({ vague: true }).every((t) => t.description.length < 25));
});
console.log("\nAll offline checks passed.");
