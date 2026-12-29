import Anthropic from "@anthropic-ai/sdk";

// The SDK reads ANTHROPIC_API_KEY from the environment (loaded from .env via --env-file)
const client = new Anthropic();

const message = await client.messages.create({
  model: process.env.ANTHROPIC_MODEL,
  max_tokens: Number(process.env.MAX_TOKENS),
  messages: [{ role: "user", content: "Say hello in one short sentence." }],
});

console.log(message.content[0].text);
