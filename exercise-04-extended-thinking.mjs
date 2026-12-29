import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

// Usage: EFFORT=low|medium|high|xhigh|max node --env-file=.env exercise-04-extended-thinking.mjs
// Model comes from ANTHROPIC_MODEL in .env (Haiku/Sonnet only).
const model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5";
const effort = process.env.EFFORT ?? "high";

const weatherTool = {
  name: "get_weather",
  description: "Get the current weather for a city.",
  input_schema: {
    type: "object",
    properties: { city: { type: "string", description: "City name" } },
    required: ["city"],
  },
};

// Mock tool so the exercise is deterministic and free of external deps.
const fakeWeather = {
  "Lake Tahoe": "58F, clear",
  "Yosemite": "64F, sunny",
  "Monterey": "61F, foggy",
  "Napa": "72F, sunny",
  "Santa Barbara": "70F, partly cloudy",
};
const runTool = (name, input) =>
  name === "get_weather"
    ? fakeWeather[input.city] ?? `70F, mild (mock data for ${input.city})`
    : `unknown tool ${name}`;

const messages = [
  {
    role: "user",
    content:
      "Plan a road trip out of San Francisco with two stops, weighing weather and drive time.",
  },
];

console.log(`model=${model} effort=${effort}`);

for (let turn = 1; turn <= 6; turn++) {
  const response = await client.messages.create({
    model,
    max_tokens: 16000,
    thinking: { type: "adaptive" },
    output_config: { effort },
    tools: [weatherTool],
    messages,
  });

  console.log(`\n--- turn ${turn} | stop_reason=${response.stop_reason} ---`);
  for (const block of response.content) {
    if (block.type === "thinking") {
      console.log(`[thinking] ${block.thinking || "(empty/omitted)"}`);
    } else if (block.type === "text") {
      console.log(`[text] ${block.text}`);
    } else if (block.type === "tool_use") {
      console.log(`[tool_use] ${block.name}(${JSON.stringify(block.input)})`);
    }
  }
  console.log("usage:", response.usage);

  if (response.stop_reason !== "tool_use") break;

  // Echo the full assistant content back (thinking blocks included, unmodified).
  messages.push({ role: "assistant", content: response.content });
  messages.push({
    role: "user",
    content: response.content
      .filter((b) => b.type === "tool_use")
      .map((b) => ({
        type: "tool_result",
        tool_use_id: b.id,
        content: runTool(b.name, b.input),
      })),
  });
}
