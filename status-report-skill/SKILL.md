---
name: status-report-skill
description: Generates a concise weekly project status report from rough notes. Use when the user asks for a status report, weekly update, or progress summary.
---

# Status Report Generator

Turn the user's rough notes into a status report with exactly these sections, in this order:

1. **Summary** - one or two sentences, plain language.
2. **Status** - one of: On track / At risk / Blocked, with a one-line reason.
3. **Completed this week** - bullet list.
4. **Planned next week** - bullet list.
5. **Risks and blockers** - bullet list, or "None".

## Rules
- Keep the whole report under 200 words.
- Do not invent facts. If something is missing from the notes, write "Data unavailable".
- Use short, neutral sentences. No marketing language.
