# ClaudeCertifications

Exercises for the Anthropic Skilljar Claude Architect path (Claude Platform 101):
https://anthropic-partners.skilljar.com/path/claude-architect/claude-platform-101/486250
Started 2026-11-07; goal is to complete all exercises (~1 month).

## Conventions
- Use Haiku or Sonnet only (never Opus). Default model comes from `ANTHROPIC_MODEL` in `.env`.
- Run scripts with `node --env-file=.env <file>.mjs`.
- `.env` holds the API keys; never print or commit key values.
- Keep answers concise.

## Exercises
| # | File | Topic | Status |
|---|------|-------|--------|
| 02 | exercise-02-code-review.mjs | Code review | Done (per user, 2026-12-15) |
| 03 | exercise-03-model-tiers.mjs | Model tiers | Done (per user, 2026-12-15) |
| 04 | exercise-04-extended-thinking.mjs | Extended thinking | Done (per user, 2026-12-15) |
| 05 | exercise-05-builtin-tools.mjs | Built-in tools | Done (per user, 2026-12-15) |
| 06 | exercise-06-skills.mjs | Skills (see `status-report-skill/`) | Done (per user, 2026-12-15) |
| 07 | exercise-07-mcp.mjs | MCP | Done (per user, 2026-12-15) |
| 08 | exercise-08-context.mjs | Context (the "context project") | Done (per user, 2026-12-15) |
| 09 | exercise-09-caching.mjs | Prompt caching | Done (per user, 2026-12-15) |

## Resume here
- Last exercise file touched: exercise-09-caching.mjs (2026-11-09). Also see `applying-concepts-to-finance-project.md` (plan only, no finance code built).
- Next course step: check Skilljar for the first module not marked complete. Focus topic: Agentic Architecture & Orchestration (27% of the exam, per official guide v0.2, 2026-06-30).
- CCAR-F exam prep (target: finish before end of Jan 2027; 2 h/day for 14 days from 2026-12-17): dashboard at `ccar-f-dashboard/index.html` (open in a browser; progress saved in the browser, Export on the Progress tab to back up). Exam: 60 MCQ, 120 min, pass 720/1000, 4 of 6 scenarios. Built 2026-12-16: 7 tabs, 36 questions (domains 1-2 original, 12 official samples). TODO next: write domain 3-5 questions (tasks 3.1-5.6 missing, plus 3.x/4.x/5.x originals), then hands-on `.mjs` exercises per the guide's Exercises 1-4 (Haiku/Sonnet only), find official docs links for D4/D5 (marked unverified). Exercise 09 (caching) is out of scope on the exam beyond knowing it exists.
- Hands-on plan (2026-12-16): one synthetic "portfolio desk" use case across Labs A-D (= guide Exercises 1-4), in `labs/portfolio-desk/`, listed on the dashboard Labs tab. Lab A built (offline tests pass; live API run not verified, the Claude Code sandbox blocked network, so run `node --env-file=.env labs/portfolio-desk/agent.mjs 2` yourself). Build just in time: Lab B before Day 3, Lab C before Day 6, Lab D before Day 10. Synthetic data only; orders simulated.
- Security note: a file named `Claude Platform Key` sits in the project folder and is not covered by `.gitignore` (only `.env` is). Not read. Move or ignore it before any git init, and rotate the key if it was ever shared.
- Side project: local-only Python photo sorter (waste / best with people / best nature-only). Decisions: no photo data leaves the machine, Python 3.12 venv, dry-run by default, never auto-delete, golden-set eval. To live in `~/projects/photo-sorter`; start a new Claude Code session from that folder (VS Code). Not created yet as of 2026-12-15.

## Session habit
At the end of each session, update the Status column and "Resume here" before stopping.
CCAR-F notes: do NOT add a note after each answer (token and time cost). Only when the user asks to summarize a topic, add one short consolidated [question, answer] entry to `NOTES` in `ccar-f-dashboard/index.html` under the matching key (`general`, `d1`..`d5`, or a task id like `1.1`). Notes live on the Notes tab only, never on the Syllabus tab.
