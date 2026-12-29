import Anthropic, { toFile } from "@anthropic-ai/sdk";
import fs from "node:fs";
import path from "node:path";

const client = new Anthropic();

// Usage:
//   node --env-file=.env exercise-06-skills.mjs            -> upload skill + test it
//   SKILL_ID=skill_xxx node --env-file=.env exercise-06-skills.mjs   -> reuse an uploaded skill
const model = process.env.ANTHROPIC_MODEL ?? "claude-sonnet-5-5";
const BETAS = ["skills-2025-10-02"];
const dir = "status-report-skill";

// Step 1: upload the skill folder (must contain SKILL.md at its root).
// All files share the same top-level directory name, so keep the folder prefix.
let skillId = process.env.SKILL_ID;
if (!skillId) {
  const files = await Promise.all(
    fs.readdirSync(dir).map((name) =>
      toFile(fs.createReadStream(path.join(dir, name)), `${dir}/${name}`)
    )
  );
  const skill = await client.beta.skills.create({
    display_name: "Status Report Generator",
    files,
    betas: BETAS,
  });
  skillId = skill.id;
  console.log("Uploaded skill. Reuse with SKILL_ID =", skillId, "\n");
}

// Step 2: reference the skill in a request. Skills run inside the code execution container.
console.log(`model=${model} skill=${skillId}\n`);
const response = await client.beta.messages.create({
  model,
  max_tokens: 1024,
  betas: BETAS,
  container: { skills: [{ type: "custom", skill_id: skillId, version: "latest" }] },
  tools: [{ type: "code_execution_20260120", name: "code_execution" }],
  messages: [
    {
      role: "user",
      content:
        "Weekly Launch report by the PM on the keep the lights on project.",
    },
  ],
});

for (const block of response.content) {
  if (block.type === "text") console.log(block.text);
}
console.log("\nusage:", JSON.stringify(response.usage));
