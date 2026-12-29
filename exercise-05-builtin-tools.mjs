import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

// Usage: node --env-file=.env exercise-05-builtin-tools.mjs
// Model comes from ANTHROPIC_MODEL in .env (defaults to Sonnet).
const model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5";
console.log(`model=${model}\n`);

function printBlocks(response) {
  for (const block of response.content) {
    if (block.type === "server_tool_use") {
      console.log(`Tool call: ${block.name} -`, JSON.stringify(block.input));
    } else if (block.type === "web_search_tool_result") {
      const n = Array.isArray(block.content) ? block.content.length : 0;
      console.log(`Search results returned: ${n}`);
    } else if (block.type === "bash_code_execution_tool_result") {
      console.log(`stdout: ${block.content?.stdout}`);
    } else if (block.type === "text") {
      console.log(block.text);
    }
  }
  console.log("usage:", JSON.stringify(response.usage), "\n");
}

// Call 1: web search - Anthropic runs the search server-side
console.log("=== Call 1: web search ===");
const searchResponse = await client.messages.create({
  model,
  max_tokens: 1024,
  tools: [{ type: "web_search_20260209", name: "web_search" }],
  messages: [
    {
      role: "user",
      content: "What is Anthropic's latest model release? Answer in one sentence.",
    },
  ],
});
printBlocks(searchResponse);

// Call 2: code execution - Claude writes and runs Python in a sandbox
console.log("=== Call 2: code execution ===");
const codeResponse = await client.messages.create({
  model,
  max_tokens: 1024,
  tools: [{ type: "code_execution_20260120", name: "code_execution" }],
  messages: [
    {
      role: "user",
      content: "Calculate the mean and standard deviation of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]",
    },
  ],
});
printBlocks(codeResponse);
