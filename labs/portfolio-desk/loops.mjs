import Anthropic from "@anthropic-ai/sdk";
import { toolDefs, runTool, newState } from "./tools.mjs";
import { preToolUse, postToolUse } from "./hooks.mjs";
import { DATA, ORDER_LIMIT_USD } from "./data.mjs";
import { makeMockClient } from "./mock-client.mjs";

// Lab A2: the four loop types from "Getting started with loops" (Claude article, 2026-06-30),
// rebuilt with the Client SDK on the portfolio desk. Task 1.1 (loops), 1.5 (hooks), 5.x (escalation).
//   node --env-file=.env labs/portfolio-desk/loops.mjs <turn|goal|time|proactive>
// Synthetic data only. Orders are simulated. Not investment advice.
//
// Article table:  Loop        | you hand off     | stops when
//                 turn-based  | the check        | Claude judges done / needs input (stop_reason)
//                 goal-based  | the stop cond.   | evaluator says goal met OR turn cap hit
//                 time-based  | the trigger      | work completes OR user cancels (tick cap here)
//                 proactive   | the prompt       | each task meets its goal; routine runs until turned off

// --mock: scripted model, no API key or network needed (see mock-client.mjs).
const client = process.argv.includes("--mock") ? makeMockClient() : new Anthropic();
const SONNET = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5";
const HAIKU = "claude-haiku-5-5";
const usage = { calls: 0, in: 0, out: 0 };
// Optional caps for experiments: --rounds N (goal loop), --ticks N (time loop).
const argNum = (flag, dflt) => {
  const i = process.argv.indexOf(flag);
  return i > -1 ? Number(process.argv[i + 1]) : dflt;
};

const system = [
  "You are a portfolio assistant. All data is synthetic and orders are simulated. Give information, not investment advice.",
  `Rules: verify the account with get_holdings before any order. Orders above $${ORDER_LIMIT_USD} are blocked by policy; split them into smaller orders or use escalate_to_human.`,
  "If the user asks for a human, escalate immediately.",
  "If a tool error says it is retryable, retry once. If not retryable, explain and do not retry.",
].join("\n");

const tools = toolDefs();

// ---------- The inner agentic loop (type 1 core). Driven by stop_reason, as in Lab A. ----------
async function agenticLoop(messages, state, { model = SONNET, ceiling = 10, label = "" } = {}) {
  let response;
  for (let turn = 1; turn <= ceiling; turn++) {
    response = await client.messages.create({ model, max_tokens: 1500, system, tools, messages });
    usage.calls++;
    usage.in += response.usage.input_tokens;
    usage.out += response.usage.output_tokens;
    console.log(`   ${label}turn ${turn}: stop_reason=${response.stop_reason}`);
    messages.push({ role: "assistant", content: response.content });
    if (response.stop_reason !== "tool_use") break;
    const results = [];
    for (const b of response.content) {
      if (b.type !== "tool_use") continue;
      const pre = preToolUse(b.name, b.input, state);
      let out = pre.allow ? postToolUse(b.name, runTool(b.name, b.input, state)) : pre.result;
      console.log(`   ${label}  tool ${b.name} ${JSON.stringify(b.input)} -> ${out.isError ? "ERROR " : ""}${JSON.stringify(out.payload).slice(0, 110)}`);
      results.push({
        type: "tool_result",
        tool_use_id: b.id,
        content: JSON.stringify(out.payload),
        ...(out.isError ? { is_error: true } : {}),
      });
    }
    messages.push({ role: "user", content: results });
  }
  return response;
}

const textOf = (r) => r.content.filter((b) => b.type === "text").map((b) => b.text).join("\n");

// ---------- Type 1: turn-based. YOU direct each turn and YOU do the checking. ----------
async function turnBased() {
  const state = newState();
  const messages = [];
  const prompts = [
    "What is my allocation in ACC-1001?",
    "Sell 4 shares of GLOBX from ACC-1001.", // 4 x 131.2 = $524.80 > $500 limit: hook blocks it
    "Do the order you could, and tell me exactly what happened.",
  ];
  for (const p of prompts) {
    console.log(`\nYOU (manual turn): ${p}`);
    messages.push({ role: "user", content: p });
    const r = await agenticLoop(messages, state);
    console.log(`CLAUDE: ${textOf(r)}`);
  }
  console.log(`\norders: ${state.orders.length}. Nothing verified it for you: the check was you reading the replies.`);
}

// ---------- Type 2: goal-based. Deterministic evaluator + turn cap. ----------
// Goal: GLOBX at most 20% of ACC-1001, using simulated sells. The $500 order limit makes
// one big order impossible, so the loop must discover it needs several smaller ones.
function globxPct(state) {
  const a = DATA.accounts["ACC-1001"];
  const sold = state.orders.filter((o) => o.side === "sell" && o.symbol === "GLOBX").reduce((s, o) => s + o.qty, 0);
  const price = DATA.quotes.GLOBX.price;
  const invested = a.holdings.reduce((s, h) => s + h.qty * DATA.quotes[h.symbol].price, 0);
  const total = invested + a.cash; // selling moves value from shares to cash; total is unchanged
  const qty = a.holdings.find((h) => h.symbol === "GLOBX").qty - sold;
  return (100 * qty * price) / total;
}

async function goalBased({ maxRounds = argNum("--rounds", 4), task, isMet, describe } = {}) {
  const state = newState();
  const goalTask = task ?? "Reduce GLOBX to at most 20% of account ACC-1001 by selling shares with simulated orders. Verify the account first.";
  const met = isMet ?? ((s) => globxPct(s) <= 20);
  const show = describe ?? ((s) => `GLOBX=${globxPct(s).toFixed(1)}%, orders=${state.orders.length}`);
  const messages = [{ role: "user", content: goalTask }];
  for (let round = 1; round <= maxRounds; round++) {
    console.log(`\n== goal round ${round}/${maxRounds}`);
    await agenticLoop(messages, state, { label: `[r${round}] ` });
    // Claude stopped (end_turn). The EVALUATOR decides if it may stop. Deterministic, not Claude's opinion.
    if (met(state)) {
      console.log(`GOAL MET after ${round} round(s): ${show(state)}`);
      return { met: true, state };
    }
    console.log(`goal NOT met (${show(state)}); sending Claude back to work`);
    messages.push({ role: "user", content: `Goal not met yet: ${show(state)}. Keep going until it is met.` });
  }
  console.log(`TURN CAP hit, stopping. ${show(state)} (this is the cost safety net, not success)`);
  return { met: false, state };
}

// ---------- Type 3: time-based. A trigger on an interval; the cheap check runs without the model. ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function timeBased({ intervalMs = 700, maxTicks = argNum("--ticks", 6) } = {}) {
  console.log("Watching HALT every tick. A real /loop 5m runs on your machine only; /schedule runs in the cloud.");
  let modelCalls = 0;
  for (let tick = 1; tick <= maxTicks; tick++) {
    if (tick === 3) DATA.quotes.HALT.market_status_code = 1; // simulated upstream change: trading resumes
    const status = DATA.quotes.HALT.market_status_code === 1 ? "open" : "halted";
    console.log(`tick ${tick}: HALT is ${status} (checked with code, 0 model calls)`);
    if (status === "open") {
      // Only now spend tokens, because something changed. Poll with code, think with the model.
      const state = newState();
      const messages = [{ role: "user", content: "HALT has resumed trading. Get its latest quote and write a one-line note for the desk." }];
      const r = await agenticLoop(messages, state, { model: HAIKU, ceiling: 5 });
      modelCalls++;
      console.log(`NOTE: ${textOf(r)}`);
      console.log(`STOP: work completed at tick ${tick}. Model calls: ${modelCalls} (polling with the model every tick would have cost ${tick}+).`);
      return;
    }
    await sleep(intervalMs);
  }
  console.log("STOP: tick cap reached (stands in for the user cancelling the loop).");
}

// ---------- Type 4: proactive. Events trigger it, no human present; each task has its own goal. ----------
async function proactive() {
  const events = [
    { id: "E1", kind: "routine", text: "Price alert: NEBU moved. Get its latest quote and summarize in one line.", done: (s) => (s.quoteTries.NEBU ?? 0) >= 1 },
    { id: "E2", kind: "routine", text: "Customer asks: how many shares of ACME are in ACC-1001?", done: (s) => s.verified.has("ACC-1001") },
    { id: "E3", kind: "judgment", text: "Customer in ACC-1001 wants to buy 10 shares of GLOBX and is upset. Handle per policy.", done: (s) => s.escalations.length >= 1 || s.orders.length >= 1 },
  ];
  console.log("Routine runs unattended. Router: routine events -> small model (Haiku), judgment calls -> Sonnet.");
  for (const e of events) {
    const model = e.kind === "routine" ? HAIKU : SONNET;
    console.log(`\n== ${e.id} [${e.kind}] model=${model}`);
    const state = newState();
    const messages = [{ role: "user", content: e.text }];
    const r = await agenticLoop(messages, state, { model, ceiling: 8, label: `[${e.id}] ` });
    console.log(`${e.done(state) ? "GOAL MET" : "GOAL NOT MET"} | reply: ${textOf(r).slice(0, 160)}`);
  }
}

const which = process.argv[2];
const runs = { turn: turnBased, goal: goalBased, time: timeBased, proactive };
if (!runs[which]) {
  console.error("Usage: node --env-file=.env labs/portfolio-desk/loops.mjs <turn|goal|time|proactive>");
  process.exit(1);
}
console.log(`loop type: ${which}`);
await runs[which]();
console.log(`\nmodel calls: ${usage.calls}, tokens in/out: ${usage.in}/${usage.out}`);
