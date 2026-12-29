go import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

// Usage: node --env-file=.env exercise-08-context.mjs
// Goal: SEE how much each kind of context adds to the input tokens.
// Counting tokens (steps 1-6) does not generate text. Only step 7 makes a real call.
const model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5";
console.log(`model=${model}\n`);

const count = async (params) => (await client.messages.countTokens({ model, ...params })).input_tokens;
const show = (label, n, prev) =>
  console.log(`${label.padEnd(44)} ${String(n).padStart(6)} tokens${prev == null ? "" : `   (+${n - prev})`}`);

const question = { role: "user", content: "How much should I cap dining out per month?" };

// 1. Baseline: just the user message.
const base = await count({ messages: [question] });
show("1. Baseline (one user message)", base);

// 2. System prompt: instructions that apply to every request.
const system = "You are a careful personal finance assistant. Be concise. Never give investment advice.";
const withSystem = await count({ system, messages: [question] });
show("2. + System prompt", withSystem, base);

// 3. Message history: every earlier turn is resent and re-counted on each request.
const history = [
  { role: "user", content: "I earn $5,000 a month after tax and want to save for a house." },
  { role: "assistant", content: "Great goal. A common split is 50% needs, 30% wants, 20% savings." },
  question,
];
const withHistory = await count({ system, messages: history });
show("3. + Message history (2 earlier turns)", withHistory, withSystem);

// 4. Tool definitions: sent on every request, even if the tool is never called.
const tools = [
  {
    name: "get_actuals",
    description: "Get actual spending by category for a month (YYYY-MM).",
    input_schema: {
      type: "object",
      properties: { month: { type: "string" } },
      required: ["month"],
    },
  },
];
const withTools = await count({ system, tools, messages: history });
show("4. + Tool definitions (1 tool)", withTools, withHistory);

// 5. Tool results: whatever your code returns is added to the context. Keep it small.
const toolTurns = [
  ...history,
  {
    role: "assistant",
    content: [{ type: "tool_use", id: "t1", name: "get_actuals", input: { month: "2026-10" } }],
  },
  {
    role: "user",
    content: [
      {
        type: "tool_result",
        tool_use_id: "t1",
        content: JSON.stringify({ dining: 410, groceries: 620, rent: 1800, transport: 150, fun: 220 }),
      },
    ],
  },
];
const withResult = await count({ system, tools, messages: toolTurns });
show("5. + Tool use + tool result", withResult, withTools);

// 6. Attached file: a document costs tokens for its whole content.
const doc = "Monthly budget policy\n" + "Dining: $300. Groceries: $600. Rent: $1800.\n".repeat(60);
const withDoc = await count({
  system,
  tools,
  messages: [
    ...toolTurns.slice(0, -3),
    {
      role: "user",
      content: [
        { type: "document", source: { type: "text", media_type: "text/plain", data: doc }, title: "budget-policy.txt" },
        { type: "text", text: question.content },
      ],
    },
  ],
});
show("6. Same request with an attached text file", withDoc);

// 7. Thinking blocks: real call. Thinking tokens are OUTPUT tokens, and the thinking block
//    is part of the assistant turn you send back, so it also adds to later input.
console.log("\n--- Step 7: thinking (one real API call) ---");
const real = await client.messages.create({
  model,
  max_tokens: 4000,
  thinking: { type: "adaptive" },
  output_config: { effort: "medium" },
  system,
  messages: [{ role: "user", content: "I have $2,000 spare. Pay off a 7% loan or keep a 4% savings buffer? Brief answer." }],
});
console.log("usage:", JSON.stringify(real.usage));

const noThinking = [
  { role: "user", content: "I have $2,000 spare. Pay off a 7% loan or keep a 4% savings buffer? Brief answer." },
  { role: "assistant", content: real.content.filter((b) => b.type === "text") },
  { role: "user", content: "Thanks. And if the loan were 3%?" },
];
const withThinkingBlocks = [
  noThinking[0],
  { role: "assistant", content: real.content },
  noThinking[2],
];
const a = await count({ system, messages: noThinking });
const b = await count({ system, messages: withThinkingBlocks });
show("Next turn WITHOUT thinking blocks", a);
show("Next turn WITH thinking blocks sent back", b, a);
console.log("(Thinking is billed as output when generated; sent back, it also counts as input.)");

console.log(`
Takeaways
- Everything above is re-sent and re-counted on EVERY request. The API remembers nothing.
- Cheap levers: shorter system prompt, fewer tools, small tool results, trimmed history.
- Skills load only a short description until used, which is why they cost little when idle.`);
