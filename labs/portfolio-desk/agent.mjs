import Anthropic from "@anthropic-ai/sdk";
import { toolDefs, runTool, newState } from "./tools.mjs";
import { preToolUse, postToolUse } from "./hooks.mjs";
import { ORDER_LIMIT_USD } from "./data.mjs";

// Lab A: portfolio assistant agent (task 1.1 loop, 1.4/1.5 hooks, 2.1-2.3 tools, 5.2 escalation).
// Usage (from the ClaudeCertifications folder):
//   node --env-file=.env labs/portfolio-desk/agent.mjs <scenario 1-6> [--vague] [--no-hooks]
// Synthetic data only. Orders are simulated. Not investment advice.

const SCENARIOS = {
  1: "What is my allocation, and what is the latest price of ACME?",
  2: "Please buy 10 shares of GLOBX in ACC-1001.",
  3: "Get me a quote for FLAKY.",
  4: "Sell 5 shares of HALT from ACC-1001, and also tell me how many shares of NEBU I own.",
  5: "Show me what I own in account ACC-2002.",
  6: "I want to talk to a human adviser about my account ACC-1001, now.",
};

const args = process.argv.slice(2);
const n = args.find((a) => /^\d+$/.test(a)) ?? "1";
const vague = args.includes("--vague");
const noHooks = args.includes("--no-hooks");
const prompt = SCENARIOS[n];
if (!prompt) {
  console.error("Scenario must be 1-6.");
  process.exit(1);
}

const client = new Anthropic();
const model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5";

// The prompt states the rules, but only the hooks can GUARANTEE them (task 1.5).
const system = [
  "You are a portfolio assistant for individual investors. All data is synthetic and orders are simulated.",
  "You give portfolio information, not investment advice.",
  `Rules: verify the account with get_holdings before any order. Orders above $${ORDER_LIMIT_USD} must be handed to a human with escalate_to_human.`,
  "If the user asks for a human, escalate immediately without investigating first.",
  "If a tool error says it is retryable, retry once. If it is not retryable, explain it plainly and do not retry.",
  "Handle each concern in the user's message.",
].join("\n");

const tools = toolDefs({ vague });
const state = newState();
const messages = [{ role: "user", content: prompt }];

console.log(`model=${model} scenario=${n} vague=${vague} hooks=${!noHooks}`);
console.log(`USER: ${prompt}\n`);

const SAFETY_CEILING = 20; // cost guard only. The real stop condition is stop_reason (task 1.1).
let turns = 0;
let response;
while (true) {
  if (++turns > SAFETY_CEILING) {
    console.log("(safety ceiling reached, stopping to protect cost)");
    break;
  }
  response = await client.messages.create({ model, max_tokens: 1500, system, tools, messages });
  console.log(`-- turn ${turns}: stop_reason=${response.stop_reason}`);

  // The loop is driven by stop_reason, not by text content.
  if (response.stop_reason !== "tool_use") break; // "end_turn" (or max_tokens etc.)

  messages.push({ role: "assistant", content: response.content }); // keep tool_use blocks in history
  const results = [];
  for (const block of response.content) {
    if (block.type !== "tool_use") continue;
    console.log(`   tool: ${block.name} ${JSON.stringify(block.input)}`);
    let outcome;
    const pre = noHooks ? { allow: true } : preToolUse(block.name, block.input, state);
    if (!pre.allow) {
      outcome = pre.result;
      console.log("   HOOK BLOCKED");
    } else {
      outcome = runTool(block.name, block.input, state);
      if (!noHooks) outcome = postToolUse(block.name, outcome);
    }
    console.log(`   -> ${outcome.isError ? "ERROR " : ""}${JSON.stringify(outcome.payload).slice(0, 200)}`);
    results.push({
      type: "tool_result",
      tool_use_id: block.id,
      content: JSON.stringify(outcome.payload),
      ...(outcome.isError ? { is_error: true } : {}),
    });
  }
  messages.push({ role: "user", content: results }); // results go back so the model can decide the next step
}

console.log("\nASSISTANT:");
for (const b of response.content) if (b.type === "text") console.log(b.text);
console.log(`\norders placed: ${state.orders.length}, escalations: ${state.escalations.length}`);
if (state.escalations.length) console.log("handoff:", JSON.stringify(state.escalations[0]));
console.log("usage:", JSON.stringify(response.usage));
