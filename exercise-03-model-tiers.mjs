import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

const prompt =
  "Explain the difference between a process and a thread in simple terms, with one analogy.";

// Haiku and Sonnet by default. Opus is opt-in: run with INCLUDE_OPUS=1
const models = ["claude-haiku-5-5", "claude-sonnet-5-5"];
if (process.env.INCLUDE_OPUS === "1") models.push("claude-opus-5-5");

for (const model of models) {
  const start = performance.now();
  const response = await client.messages.create({
    model,
    max_tokens: 300,
    messages: [{ role: "user", content: prompt }],
  });
  const seconds = ((performance.now() - start) / 1000).toFixed(2);

  console.log(`\n=== ${model} ===`);
  console.log(`latency: ${seconds}s`);
  console.log("usage:", response.usage);
}
