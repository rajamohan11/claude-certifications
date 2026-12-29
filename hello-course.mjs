import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

const msg = await client.messages.create({
  model: process.env.ANTHROPIC_MODEL, // from .env (Sonnet by default; use claude-haiku-5-5 for cheaper tests)
  max_tokens: 1024,
  messages: [
    {
      role: "user",
      content: "Hello, Claude",
    },
  ],
});

console.log(msg.content[0].text);
