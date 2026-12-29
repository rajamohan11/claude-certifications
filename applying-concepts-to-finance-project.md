# Applying Today's Concepts to the Personal Finance Project

Scope: a personal finance app that handles **budget definition** (planned amounts per category) and **actuals** (real spending). Concepts come from exercises 04-09 (2026-11-09).

Assumptions (not confirmed, adjust as needed):
- Budget = per-category monthly caps. Actuals = transactions grouped by category and month.
- Data lives in your own store (file, DB or API). Its exact shape is Data unavailable.

## At a glance

| Concept | Exercise | Use in the finance project |
|---|---|---|
| Extended thinking | 04 | Hard trade-offs: set a budget, pay debt vs. save |
| Built-in tools | 05 | Exact math (code execution), current rates (web search) |
| Skills | 06 | Reusable "monthly budget review" format |
| MCP | 07 | Connect the model to your budget and actuals data |
| Context | 08 | Keep token cost low by sending only what is needed |
| Prompt caching | 09 | Cache the stable rules and budget, vary the question |

## 1. Extended thinking (04)
**Idea:** `thinking: { type: "adaptive" }` plus `output_config.effort` lets the model reason before answering. Higher effort costs more output tokens.

**Apply:**
- Use `low`/`medium` for simple lookups ("Is $410 dining over my $300 cap?").
- Use `high` for planning ("Build next quarter's budget from these 3 months of actuals").
- When a tool loop is involved, send the full assistant content (thinking blocks included) back unmodified, as the exercise does.

## 2. Built-in tools (05)
**Idea:** Anthropic runs `web_search` and `code_execution` server-side. No code on your side.

**Apply:**
- **Code execution:** variance, averages, percent over budget, savings-rate and projection math. Models can slip on arithmetic; running Python is exact.
- **Web search:** current savings or loan rates when deciding "pay off loan vs. keep buffer". Treat results as inputs to verify, not facts.

## 3. Skills (06)
**Idea:** A folder with `SKILL.md` uploaded once, then referenced by id. Only a short description loads until it is used.

**Apply:** Create a `monthly-budget-review` skill that fixes the output format:
1. Summary line: total budget vs. total actual.
2. Table: category, budget, actual, variance, status.
3. Top 3 overspends, with a one-line suggestion each.
4. Items excluded from variance (one-off annual costs).

Same structure every month, near-zero cost when idle. Follow the pattern in `exercise-06-skills.mjs` and `status-report-skill/`.

## 4. MCP (07)
**Idea:** A remote MCP server exposes tools the model can call, via `mcp_servers` + `mcp_toolset`.

**Apply:** Build a small MCP server for your data with tools like:
- `get_budget(month)` returns planned amounts per category.
- `get_actuals(month)` returns spending per category.
- `add_transaction(...)` or `set_budget(...)` (write tools; add a confirmation step).

Then any client (this script, Claude Code, Claude apps) can reuse the same tools. Keep tokens in `.env`, never in chat or git.

## 5. Context (08)
**Idea:** The API remembers nothing. System prompt, history, tool definitions, tool results and documents are re-sent and re-counted on every request. Thinking tokens are billed as output and add to input if sent back.

**Apply:**
- Return **summaries**, not raw transactions, from `get_actuals` (category totals, not 2,000 rows).
- Expose only the tools a task needs.
- Trim old turns; keep a short running summary instead.
- Use `client.messages.countTokens` (as in exercise 08) to measure before you optimize.

## 6. Prompt caching (09)
**Idea:** Mark a large, stable prefix with `cache_control: { type: "ephemeral" }`. Later requests read it at a reduced rate. The cache lasts only a few minutes by default, and the prefix must exceed a model-specific minimum size.

**Apply:** Put stable content first and cache it:
1. Categorization rules and budget policy (changes rarely).
2. The current month's budget definition.
3. **Then** the changing part: the user's question or the latest actuals.

Check `cache_creation_input_tokens` on the first call and `cache_read_input_tokens` on the next. If both are 0, the prefix is too small to cache.

## Suggested architecture

```
User question
   |
   v
Claude (Sonnet/Haiku, adaptive thinking, effort by task)
   |-- cached prefix: system prompt + categorization rules + budget
   |-- skill: monthly-budget-review (output format)
   |-- MCP tools: get_budget, get_actuals (summaries only)
   |-- code execution: variance and projection math
   v
Short, structured answer
```

## Suggested build order
1. Define the data shape for budget and actuals. (Data unavailable: confirm yours.)
2. Write the MCP server with `get_budget` and `get_actuals` returning summaries.
3. Add the `monthly-budget-review` skill.
4. Add code execution for the math.
5. Add prompt caching for the stable prefix.
6. Tune effort per task and measure tokens with `countTokens`.

## Safety notes
- Financial data is sensitive. Do not paste account numbers or full transaction exports into prompts; send aggregates.
- Never print or commit API keys or MCP tokens.
- The assistant gives budgeting help, not investment advice (matches the system prompt used in exercises 08 and 09).
- Use Haiku or Sonnet for development and testing.
