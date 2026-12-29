# Project notes (by sub-project)

One place to find what lives where and how to run it. Written 2026-12-28 from what was verified in sessions. Items marked **not verified** were not run or fully read. No secrets are recorded here; `.env` holds the keys and is never printed or committed.

## Quick start
| I want to... | Do this |
|---|---|
| Open all my local apps from one page | Double-click `Start Tools Hub.command` (this folder), then use http://127.0.0.1:8700 |
| Study for CCAR-F | Open `ccar-f-dashboard/index.html` in a browser |
| Take a domain quiz | Open `ccar-f-dashboard/qbank.html` (or the "Question banks" tab) |
| Run the stock-check app only | Double-click `~/projects/macro-sector-model/start-stock-check.command` (port 8787) |

---

## 1. Tools hub (the "turn on" page on port 8700)
- **Launcher:** `Start Tools Hub.command` in this folder. If the hub is already running it only opens the page. Finds Node on PATH or in the Homebrew locations.
- **Real files:** `~/projects/macro-sector-model/scripts/`
  - `hub.mjs`: the page and the start/stop logic. Listens on 127.0.0.1 only. Starts and stops only the commands in the JSON file, and only ones it started itself.
  - `hub.apps.json`: the app list and `hubPort: 8700`.
  - `tools-hub.plist`: optional macOS login item (runs the hub at login, restarts it). Not confirmed installed.
- **Apps it controls (ports):**
  - Macro sector model + Stock check: 8787
  - Finance: local model (Ollama): 11434. Start this first.
  - Finance: Budget: 8000
  - Finance: Actuals (Overview): 8100. Start Budget first.
- **Run by hand:** `node ~/projects/macro-sector-model/scripts/hub.mjs`, then open the URL. Ctrl+C stops it.
- **Bookmark:** http://127.0.0.1:8700 works only while the hub is running. For always-on, install the login item:
  1. `which node`; if not `/usr/local/bin/node`, edit that path in the plist.
  2. `cp ~/projects/macro-sector-model/scripts/tools-hub.plist ~/Library/LaunchAgents/local.tools-hub.plist`
  3. `launchctl load ~/Library/LaunchAgents/local.tools-hub.plist`
  - Undo: `launchctl unload ...` then delete the copied plist.
- **Error "refused to connect" (ERR_CONNECTION_REFUSED):** the hub is not running; start it.
- **Not verified:** the rest of `hub.mjs` beyond its first 60 lines; whether the login item is installed.

## 2. macro-sector-model (stock screener / macro lever tool)
- **Locations:** original `~/projects/macro-sector-model`; a copy for review in `./macro-sector-model`.
- **Launcher:** `start-stock-check.command` builds the web app, starts the API, opens http://127.0.0.1:8787. Needs Node and a `.env` file. Stops with Ctrl+C.
- **Design (from the code and docs read):**
  - `packages/core`: pure TypeScript `evaluate` and `badge`. `packages/stock-core`: `evaluateStock`.
  - `apps/api`: SEC EDGAR `computeMetrics`, Finnhub, Massive prices, LLM summary in `llm.ts` (OpenAI-compatible `/chat/completions`, prompt-and-parse, no tools).
  - `apps/web`: Vite + React. Vitest in all four workspaces; `npm test` runs them.
  - `model.json` is the single source of truth for levers and weights. `golden.json` holds the expected scores.
- **Review feedback:** `review/macro-sector-model-feedback.md` (9 prioritized findings; maturity about 3/5: design 4, operations 2). Copied docs are in `review/macro-sector-model/`.
- **Note:** the project's SEC User-Agent contact string is a personal email, so live SEC calls were not run from Claude sessions.

## 3. ccar-f-dashboard (exam prep, browser-only)
- **Open:** `ccar-f-dashboard/index.html`. Progress is saved in the browser. Use Export on the Progress tab to back up.
- **Tabs:** Today, Syllabus, Labs (includes Lab T and "Pending Labwork" P1), Snippets, Quiz, Mock exam, Scenarios, Notes, Bookmarks, Progress, Study order, Question banks.
- **Study order page:** `study-order.html` (foundations-first proposal, 14-day plan).
- **Question banks (by domain):** `qbank.html` plus one data file per domain.
  - `qbank-d3.js`: Domain 3, 24 questions (4 per task 3.1 to 3.6).
  - `qbank-d4.js`: Domain 4, 60 questions (10 per task 4.1 to 4.6).
  - Domains 1, 2 and 5 are not written yet.
  - Features: task filter, optional 2-minute timer, per-option explanations, results by task with "Read these first", retake missed only. History is stored separately in the browser (`ccarf-qbank-v1`).
  - These are original practice questions, not official exam items. Facts were written from memory of the docs and not all checked against them.
- **Plan:** cold test a domain, read only the tasks flagged, retake missed, then one full mixed mock. Exam: 60 questions, 120 minutes, pass 720/1000, domain weights 27/18/20/20/15.

## 4. labs/portfolio-desk (synthetic portfolio agent; Labs A and loops)
- **Folder:** `labs/portfolio-desk/`
- **Files:** `agent.mjs`, `tools.mjs`, `hooks.mjs` (blocks orders over $500; needs `get_holdings` first), `data.mjs`, `loops.mjs`, `mock-client.mjs`, `test-offline.mjs`, `test-loops.mjs`.
- **Loops lab (four loop types: turn, goal, time, proactive), no API key needed:**
  `node labs/portfolio-desk/loops.mjs <turn|goal|time|proactive> --mock`
- **Tests:** `node labs/portfolio-desk/test-loops.mjs` (22 cases passed when last run).
- **Real model run:** `node --env-file=.env labs/portfolio-desk/agent.mjs 2`. **Not verified** (no usable key in the managed environment).
- Data is synthetic and orders are simulated.

## 5. labs/financial-metrics-tool (`get_financial_metrics`, offline)
- **Folder:** `labs/financial-metrics-tool/`
- **Files:** `tool-definition.json`, `handler.ts`, `cli.ts`, `test.ts`, `freshness.ts`, `freshness.test.ts`.
- **Run tests (from this folder):**
  - `macro-sector-model/node_modules/.bin/tsx labs/financial-metrics-tool/test.ts` (30 cases passed)
  - the same runner with `freshness.test.ts` (11 cases passed)
- **Freshness rule:** same latest filing means use the cache; a new filing but facts still lag means a transient error and no caching; otherwise recompute; never cache errors.
- Purely synthetic and offline (no network, no env use).
- **Open item:** `--print-request` uses forced `tool_choice`, which newer models can reject with a 400. Consider `any` plus `strict`.

## 6. Course exercises (Skilljar Claude Architect path)
- Files in this folder: `exercise-02` to `exercise-09`, `hello*.mjs`, `status-report-skill/`. See `CLAUDE.md` for status.
- **Convention:** Haiku or Sonnet only (never Opus). Run with `node --env-file=.env <file>.mjs`.
- **Agent SDK quickstart:** `my-agent/` (Python 3.12 venv). Blocked here by the organization's managed sign-in policy (an API key is not accepted). Direct API use from Node is not affected. **Not resolved.**

## 7. Other projects under ~/projects (names only, not reviewed)
`actuals-agent`, `budget-agent` (both started by the hub), `actuals-data`, `photo-sorter` (has `1-Preview.command` and `2-Apply.command`), `pricing-war-room`, `Personal_Finance`, `Portfolio Spec`.

## 8. Security reminders
- A file named `Claude Platform Key` sits in this folder and is not covered by `.gitignore` (only `.env` is). It was never read. Move it out, ignore it, or rotate the key before any `git init`.
- Never print or commit `.env` values.

## 9. Open items
- Update `CLAUDE.md` "Resume here" with the Domain 3 and 4 banks, the hub notes and the launcher.
- Write the Domain 1 bank next (largest domain, 27%), then 2 and 5. Extend Domain 3 to 60 questions to match.
- Pending Labwork P1: apply skills, subagents, MCP and context memory to the portfolio manager.
