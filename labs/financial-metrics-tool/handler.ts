// Standalone handler for the get_financial_metrics tool. Offline: no network, no keys.
// It calls your real computeMetrics on your own test-fixture data (makeFacts).
// Synthetic data only. Not investment advice.
import { readFileSync } from 'node:fs';
import { computeMetrics, METRIC_IDS } from '../../macro-sector-model/apps/api/src/metrics.js';
import { makeFacts } from '../../macro-sector-model/apps/api/test/fixture.js';

export const toolDefinition = JSON.parse(
  readFileSync(new URL('./tool-definition.json', import.meta.url), 'utf8'),
);

export const DEFAULT_METRICS = [
  'revenueGrowthYoY',
  'operatingMarginPct',
  'fcfMarginPct',
  'cfoToNetIncome',
  'netDebtToEbitda',
  'roicPct',
];

// ---- Fake "SEC" world, so every error category can be tested offline ----
const TICKERS: Record<string, string> = {
  TEST: '0000000001', // works (fixture data)
  REORG: '0000000002', // has no history under its own CIK; pass cik "1" to fix it
  SLOW: 'TIMEOUT', // simulates an SEC timeout
};
const FACTS_BY_CIK = {
  '0000000001': makeFacts(),
  '0000000002': { cik: 2, entityName: 'Reorganized Co', facts: { dei: {}, 'us-gaap': {} } },
};

// ---- Tiny JSON-schema checker (only the keywords this tool's schema uses) ----
type Schema = Record<string, any>;
export function validateInput(schema: Schema, value: unknown, path = 'input'): string[] {
  const errs: string[] = [];
  const t = schema.type;
  if (t === 'object') {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return [`${path} must be an object`];
    const obj = value as Record<string, unknown>;
    for (const r of schema.required ?? []) if (!(r in obj)) errs.push(`${path}.${r} is required`);
    for (const k of Object.keys(obj)) {
      if (!(k in schema.properties)) {
        if (schema.additionalProperties === false) errs.push(`${path}.${k} is not allowed`);
      } else errs.push(...validateInput(schema.properties[k], obj[k], `${path}.${k}`));
    }
  } else if (t === 'string') {
    if (typeof value !== 'string') return [`${path} must be a string`];
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errs.push(`${path} has an invalid format`);
    if (schema.enum && !schema.enum.includes(value)) errs.push(`${path} "${value}" is not an allowed value`);
  } else if (t === 'array') {
    if (!Array.isArray(value)) return [`${path} must be an array`];
    if (schema.minItems !== undefined && value.length < schema.minItems) errs.push(`${path} needs at least ${schema.minItems} item(s)`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errs.push(`${path} allows at most ${schema.maxItems} items`);
    if (schema.uniqueItems && new Set(value).size !== value.length) errs.push(`${path} items must be unique`);
    value.forEach((v, i) => errs.push(...validateInput(schema.items, v, `${path}[${i}]`)));
  }
  return errs;
}

// ---- Results: same shape as Lab A tools (isError + payload) ----
const err = (errorCategory: string, isRetryable: boolean, message: string) => ({
  isError: true as const,
  payload: { errorCategory, isRetryable, message },
});

export interface HandlerDeps {
  now?: Date; // fixed in tests so "stale" is repeatable
}

export function getFinancialMetrics(input: unknown, deps: HandlerDeps = {}) {
  const problems = validateInput(toolDefinition.input_schema, input);
  if (problems.length)
    return err('validation', false, `Invalid input: ${problems.join('; ')}. Fix the input and call again.`);
  const { ticker, metric_ids, cik: cikIn } = input as { ticker: string; metric_ids?: string[]; cik?: string };

  const sym = ticker.toUpperCase();
  const cik = cikIn !== undefined ? cikIn.padStart(10, '0') : TICKERS[sym];
  if (cik === undefined) return err('business', false, `Ticker ${sym} was not found in the SEC company list.`);
  if (cik === 'TIMEOUT') return err('transient', true, 'The SEC service timed out. Retrying is likely to work.');

  const facts = (FACTS_BY_CIK as Record<string, any>)[cik];
  if (!facts) return err('business', false, `No data for CIK ${cik}.`);

  const now = deps.now ?? new Date();
  const computed = computeMetrics(facts, {
    retrievedAt: now.toISOString(),
    now,
    maxAgeDays: 456,
    referenceUrl: `https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`,
    priceReason: 'No price provider is configured.',
  });
  if (computed.periodEnd === null)
    return err(
      'business',
      false,
      `No financial history under CIK ${cik}. If the company reorganized, retry with the old CIK in the cik parameter.`,
    );

  const wanted = metric_ids ?? DEFAULT_METRICS;
  const metrics: Record<string, unknown> = {};
  for (const id of wanted) metrics[id] = computed.metrics[id] ?? { value: null, reason: 'Metric not produced.' };
  return {
    isError: false as const,
    payload: { ticker: sym, cik, entityName: facts.entityName, periodEnd: computed.periodEnd, metrics, notes: computed.notes },
  };
}

// Used by freshness.ts: does our (fake) company-facts data already contain this filing?
export function factsContainAccession(ticker: string, accession: string): boolean {
  const cik = TICKERS[ticker.toUpperCase()];
  const facts = cik ? (FACTS_BY_CIK as Record<string, unknown>)[cik] : undefined;
  return facts !== undefined && JSON.stringify(facts).includes(`"${accession}"`);
}

export { METRIC_IDS };
