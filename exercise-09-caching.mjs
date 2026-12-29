import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

// Usage: node --env-file=.env exercise-09-caching.mjs
// Sends the SAME large stable prefix twice. Request 1 writes the cache, request 2 should read it.
// Watch cache_creation_input_tokens (request 1) and cache_read_input_tokens (request 2).
const model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5";
console.log(`model=${model}\n`);

// Caching only applies above a minimum prompt size (it varies by model), so make the stable part large.
const policy = Array.from(
  { length: 400 },
  (_, i) => `Rule ${i + 1}: Categorize spending consistently. Dining, groceries and rent are tracked separately; one-off annual costs are excluded from monthly variance alerts.`
).join("\n");

const system = [
  { type: "text", text: "You are a careful personal finance assistant. Be concise. Never give investment advice." },
  // Everything up to and including this block is cached.
  { type: "text", text: policy, cache_control: { type: "ephemeral" } },
];

async function ask(label, question) {
  const t0 = Date.now();
  const res = await client.messages.create({
    model,
    max_tokens: 200,
    system,
    messages: [{ role: "user", content: question }],
  });
  const u = res.usage;
  console.log(`${label}  (${Date.now() - t0} ms)`);
  console.log(`  input_tokens (not cached):      ${u.input_tokens}`);
  console.log(`  cache_creation_input_tokens:    ${u.cache_creation_input_tokens}`);
  console.log(`  cache_read_input_tokens:        ${u.cache_read_input_tokens}`);
  console.log(`  output_tokens:                  ${u.output_tokens}\n`);
}

await ask("Request 1 (writes the cache)", "Is a $410 dining total high if my cap is $300?");
await ask("Request 2 (should read the cache)", "How should I treat my annual insurance bill?");

console.log(`Expected: request 1 shows a large cache_creation number; request 2 shows a similar number
under cache_read_input_tokens and a small input_tokens. Cache reads are billed at a reduced rate.
If both are 0, the prefix is below the minimum cacheable size for this model; increase the policy text.
The cache lasts only a few minutes by default, so run both requests close together.`);
