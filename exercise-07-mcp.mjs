import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic();

// Usage: node --env-file=.env exercise-07-mcp.mjs
// Needs LINEAR_MCP_TOKEN in .env. To try another remote MCP server, override:
//   MCP_URL=https://... MCP_NAME=myserver MCP_TOKEN_VAR=MY_TOKEN_VAR node --env-file=.env exercise-07-mcp.mjs
const model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5";
const url = process.env.MCP_URL ?? "https://mcp.linear.app/mcp";
const name = process.env.MCP_NAME ?? "linear";
// Token is required for the default Linear server; for an open server, set MCP_URL and leave MCP_TOKEN_VAR unset.
const tokenVar = process.env.MCP_TOKEN_VAR ?? (process.env.MCP_URL ? null : "LINEAR_MCP_TOKEN");
const token = tokenVar ? process.env[tokenVar] : undefined;

if (tokenVar && !token) {
  console.error(`${tokenVar} is not set. Add it to .env (never paste it in chat or commit it).`);
  process.exit(1);
}
console.log(`model=${model} mcp_server=${name} (${url})\n`);

const response = await client.beta.messages.create({
  model,
  max_tokens: 1000,
  betas: ["mcp-client-2025-11-20"],
  messages: [{ role: "user", content: "What tools do you have available?" }],
  mcp_servers: [{ type: "url", url, name, ...(token ? { authorization_token: token } : {}) }],
  tools: [{ type: "mcp_toolset", mcp_server_name: name }],
});

// Print a readable summary instead of the raw response object.
for (const block of response.content) {
  if (block.type === "mcp_tool_use") {
    console.log(`MCP tool call: ${block.server_name}/${block.name} -`, JSON.stringify(block.input));
  } else if (block.type === "mcp_tool_result") {
    console.log(`MCP tool result (error=${block.is_error ?? false})`);
  } else if (block.type === "text") {
    console.log(block.text);
  }
}
console.log("\nusage:", JSON.stringify(response.usage));
