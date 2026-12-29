// Offline tests for get_financial_metrics. No key, no network.
//   ../../macro-sector-model/node_modules/.bin/tsx test.ts
import { DEFAULT_METRICS, METRIC_IDS, getFinancialMetrics, toolDefinition, validateInput } from './handler.js';

const NOW = new Date('2026-12-23T00:00:00Z');
const get = (input: unknown, now = NOW) => getFinancialMetrics(input, { now });
const close = (a: unknown, b: number, tol = 0.01) => typeof a === 'number' && Math.abs(a - b) < tol;
const val = (r: any, id: string) => r.payload.metrics?.[id]?.value;

const cases: [string, () => boolean][] = [
  // ---- tool definition ----
  ['definition: enum matches METRIC_IDS in your code', () => {
    const e = toolDefinition.input_schema.properties.metric_ids.items.enum as string[];
    return e.length === METRIC_IDS.length && METRIC_IDS.every((id) => e.includes(id));
  }],
  ['definition: default metrics are all valid ids', () => DEFAULT_METRICS.every((id) => (METRIC_IDS as readonly string[]).includes(id))],
  ['definition: ticker is the only required field', () => JSON.stringify(toolDefinition.input_schema.required) === '["ticker"]'],

  // ---- schema validation (parameters) ----
  ['schema: valid minimal input passes', () => validateInput(toolDefinition.input_schema, { ticker: 'TEST' }).length === 0],
  ['schema: missing ticker is rejected', () => validateInput(toolDefinition.input_schema, {}).length > 0],
  ['schema: ticker with spaces/digits is rejected', () => validateInput(toolDefinition.input_schema, { ticker: 'AB 12' }).length > 0],
  ['schema: ticker longer than 10 is rejected', () => validateInput(toolDefinition.input_schema, { ticker: 'ABCDEFGHIJK' }).length > 0],
  ['schema: unknown metric id is rejected', () => validateInput(toolDefinition.input_schema, { ticker: 'TEST', metric_ids: ['bogus'] }).length > 0],
  ['schema: empty metric_ids is rejected', () => validateInput(toolDefinition.input_schema, { ticker: 'TEST', metric_ids: [] }).length > 0],
  ['schema: duplicate metric ids are rejected', () => validateInput(toolDefinition.input_schema, { ticker: 'TEST', metric_ids: ['roicPct', 'roicPct'] }).length > 0],
  ['schema: more than 12 metric ids is rejected', () => validateInput(toolDefinition.input_schema, { ticker: 'TEST', metric_ids: METRIC_IDS.slice(0, 13) }).length > 0],
  ['schema: non-numeric cik is rejected', () => validateInput(toolDefinition.input_schema, { ticker: 'TEST', cik: 'abc' }).length > 0],
  ['schema: extra field is rejected', () => validateInput(toolDefinition.input_schema, { ticker: 'TEST', profile: 'growth' }).length > 0],

  // ---- results, hand-checked against the fixture (revenue 100,120,150,200) ----
  ['result: default call returns the six headline metrics', () => {
    const r: any = get({ ticker: 'TEST' });
    return !r.isError && Object.keys(r.payload.metrics).join() === DEFAULT_METRICS.join();
  }],
  ['result: ticker is case-insensitive', () => !(get({ ticker: 'test' }) as any).isError],
  ['result: revenueGrowthYoY = 200/150 - 1 = 33.3', () => close(val(get({ ticker: 'TEST', metric_ids: ['revenueGrowthYoY'] }), 'revenueGrowthYoY'), 33.33)],
  ['result: operatingMarginPct = 50/200 = 25', () => close(val(get({ ticker: 'TEST', metric_ids: ['operatingMarginPct'] }), 'operatingMarginPct'), 25)],
  ['result: fcfMarginPct = (60-20)/200 = 20', () => close(val(get({ ticker: 'TEST', metric_ids: ['fcfMarginPct'] }), 'fcfMarginPct'), 20)],
  ['result: netDebtToEbitda = (120-20)/(50+10) = 1.67', () => close(val(get({ ticker: 'TEST', metric_ids: ['netDebtToEbitda'] }), 'netDebtToEbitda'), 1.6667)],
  ['result: only requested metrics come back', () => Object.keys((get({ ticker: 'TEST', metric_ids: ['roicPct', 'peRatio'] }) as any).payload.metrics).join() === 'roicPct,peRatio'],
  ['result: peRatio is null WITH a reason (not an error)', () => {
    const r: any = get({ ticker: 'TEST', metric_ids: ['peRatio'] });
    return !r.isError && r.payload.metrics.peRatio.value === null && /price provider/i.test(r.payload.metrics.peRatio.reason);
  }],
  ['result: evidence has formula, source, reference, periodEnd, retrievedAt, stale', () => {
    const e = (get({ ticker: 'TEST', metric_ids: ['revenueGrowthYoY'] }) as any).payload.metrics.revenueGrowthYoY.evidence;
    return ['formula', 'source', 'reference', 'periodEnd', 'retrievedAt', 'stale'].every((k) => k in e);
  }],
  ['result: fresh data is not stale (now 2026-12-23)', () => (get({ ticker: 'TEST', metric_ids: ['roicPct'] }) as any).payload.metrics.roicPct.evidence.stale === false],
  ['result: old data is flagged stale (now 2028-01-01)', () => (get({ ticker: 'TEST', metric_ids: ['revenueGrowthYoY'] }, new Date('2028-01-01T00:00:00Z')) as any).payload.metrics.revenueGrowthYoY.evidence.stale === true],

  // ---- error contract ----
  ['error: bad input -> validation, not retryable', () => {
    const r: any = get({ ticker: 'TEST', metric_ids: ['bogus'] });
    return r.isError && r.payload.errorCategory === 'validation' && r.payload.isRetryable === false;
  }],
  ['error: unknown ticker -> business, not retryable', () => {
    const r: any = get({ ticker: 'ZZZZ' });
    return r.isError && r.payload.errorCategory === 'business' && r.payload.isRetryable === false;
  }],
  ['error: SEC timeout -> transient, retryable', () => {
    const r: any = get({ ticker: 'SLOW' });
    return r.isError && r.payload.errorCategory === 'transient' && r.payload.isRetryable === true;
  }],
  ['error: no history -> business, message suggests the cik parameter', () => {
    const r: any = get({ ticker: 'REORG' });
    return r.isError && r.payload.errorCategory === 'business' && /cik/i.test(r.payload.message);
  }],
  ['cik override fixes the reorganized company', () => !(get({ ticker: 'REORG', cik: '1' }) as any).isError],
  ['error messages never contain a key or email-like text', () => {
    const msgs = [get({ ticker: 'ZZZZ' }), get({ ticker: 'SLOW' }), get({ ticker: 'REORG' }), get({})].map((r: any) => r.payload.message);
    return msgs.every((m: string) => !/@|api[_-]?key|bearer/i.test(m));
  }],
];

let failed = 0;
for (const [name, fn] of cases) {
  let ok = false;
  try {
    ok = fn();
  } catch (e) {
    console.log('   threw:', (e as Error).message);
  }
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed++;
}
console.log(`\n${cases.length - failed}/${cases.length} passed`);
process.exit(failed ? 1 : 0);
