# Macro-sector model + Stock check: design feedback

Date: 2026-12-23
Scope: document review only. Read: `CLAUDE.md`, `docs/stock-check-spec.md`, `docs/decisions.md` (copies in `review/macro-sector-model/`).
Not read: any code, `rubric.json`, `golden.json`, `model.json`, `.env`. Claims about what the code does come from the docs and are unverified.

## Already strong
- Fixed question bank (`stock-questions.xlsx` -> `rubric.json`) scored by rules; the model does not invent questions.
- Deterministic, pure `stock-core` with hand-computed golden tests; network access only in `apps/api`.
- Missing data is "Data unavailable", excluded and never estimated, with a plain-words reason per answer.
- Evidence record on every answer (value, formula, source, period, retrieved-at, stale flag).
- Red flags use a deterministic regex scan with quoted evidence, not the AI. An unreadable filing is "unavailable", never "clean".
- AI summary has weight 0 and every quote must match the source word for word.

## Findings, highest priority first

1. **Coverage rule weakens the "Insufficient evidence" guard.**
   Source: decisions.md, "MVP: style-driven top-20 scorecard". Unbuilt and unanswered manual questions are excluded from the coverage denominator, so a growth verdict can rest on 7 of 20 data questions.
   Fix: add an "evidence strength" number measured against all 20 questions. Cap the lean at Neutral or show "Insufficient evidence" below a threshold you choose. Show both numbers beside the verdict.

2. **AI summary is only half-verified.**
   Source: decisions.md, "filing text, red flags, AI summary". Quotes are verified; the summary sentences are not.
   Fix: tie each claim to a quote ID and drop any claim with no verified quote.

3. **Docs contradict each other on the AI provider.**
   Spec "Decisions so far" says Anthropic API and `ANTHROPIC_API_KEY`. Phase 3 status and decisions.md say an OpenAI-compatible gateway with `OPENAI_*` variables. The spec table is also marked stale.
   Fix: update the spec to one current truth and record the decision.

4. **Red-flag scan has no real-world test.**
   Source: spec, Phase 3 status. Tested only on synthetic text; none of four live filings had a flag.
   Fix: add recorded excerpts from filings that really contained going-concern or restatement language, plus negated and hypothetical cases. This rule caps the verdict, so it needs real positives.

5. **Reproducibility is not stated.**
   A verdict depends on the rubric, the local overrides, the data date and the AI model.
   Fix: stamp `rubricVersion`, an overrides hash, data-as-of dates and the AI model name on every output. Add a CI check that `rubric.json` equals what `scripts/export_rubric.py` generates from the xlsx.

6. **Thresholds are flat across sectors.**
   Source: decisions.md. Bands are rule-of-thumb and not sector-adjusted, so results will be biased by sector.
   Fix: move sector-relative bands up in priority, or label scores "unadjusted" in the UI.

7. **Stale data is easy to miss.**
   Financials use the latest annual report and can lag by up to a year; TTM is not built.
   Fix: show the data age in the verdict header, not only on evidence rows.

8. **UI not yet seen in a browser.**
   Source: spec, Phase 4 status. Do a manual run-through before relying on it.

9. **Wording and disclaimer.**
   "Lean positive / Lean negative" is still directional. Confirm the stock check and its report export carry the same "not investment advice" footer as the macro tab (not stated in the docs).

## Where agentic loops would fit
- Keep scoring deterministic. A pipeline is the right base.
- Time-based loop: poll the EDGAR submissions list with code on an interval; call the model only when a new 10-K or 10-Q appears. Fits the 5-requests-per-minute price limit.
- Goal-based loop: the planned news and catalyst search could run with a code evaluator (for example "every claim has an allow-listed source") plus a turn cap.
- Coordinator and subagents: multi-ticker comparison, one subagent per ticker with clean context.
- Peer selection (weak Finnhub peer lists): a model step with evidence checks, informational only.

## Maturity rating (reviewer's judgment, documents only)
See the chat reply for the scale and reasoning. Summary: strong design maturity, early operational maturity.

| Dimension | Rating (1-5) | Why |
|---|---|---|
| Architecture and separation of concerns | 4 | Pure core, network only in the API, config in files |
| Determinism and testing of the engine | 4 | Hand-computed goldens; frozen fixture rubric |
| Data provenance and honesty about gaps | 4 | Evidence record, reasons for unavailable data |
| AI use and guardrails | 3 | Weight 0 and verified quotes, but summaries unverified |
| Verdict reliability | 2.5 | Coverage rule, flat thresholds, stale annual data |
| Reproducibility and versioning | 2.5 | Not stated in the docs |
| Operational hardening (CI, contract tests, backtest) | 2 | Listed as phase 5, not built |
| Documentation consistency | 3 | Stale spec table and AI provider contradiction |

Overall: about 3 of 5.
