// Offline tests for the freshness policy. Fake filings, counters instead of real calls.
//   macro-sector-model/node_modules/.bin/tsx labs/financial-metrics-tool/freshness.test.ts
import { createFreshnessCache, type Deps, type Filing } from './freshness.js';

function setup(opts: { latest?: Filing | undefined; factsHave?: boolean } = {}) {
  const world = {
    latest: ('latest' in opts ? opts.latest : { accession: 'acc-1', filed: '2026-02-15' }) as Filing | undefined,
    factsHave: opts.factsHave ?? true,
    computeCalls: 0,
    failNext: false,
  };
  const deps: Deps = {
    latestFiling: () => world.latest,
    factsContain: () => world.factsHave,
    compute: (input) => {
      world.computeCalls++;
      if (world.failNext) return { isError: true, payload: { errorCategory: 'transient', isRetryable: true, message: 'boom' } };
      return { isError: false, payload: { ticker: 'TEST', metrics: { x: { value: 1 } }, input } };
    },
  };
  return { world, cache: createFreshnessCache(deps) };
}
const call = (c: any, extra = {}) => c.get({ ticker: 'TEST', ...extra });

const cases: [string, () => boolean][] = [
  ['first call computes and is marked fromCache=false', () => {
    const { cache, world } = setup();
    const r = call(cache);
    return world.computeCalls === 1 && r.payload.freshness.fromCache === false && r.payload.freshness.basedOnFiling === 'acc-1';
  }],
  ['second identical call is served from cache (no new compute)', () => {
    const { cache, world } = setup();
    call(cache);
    const r = call(cache);
    return world.computeCalls === 1 && r.payload.freshness.fromCache === true && cache.stats.cacheHits === 1;
  }],
  ['every call still does the cheap filing check', () => {
    const { cache } = setup();
    call(cache); call(cache); call(cache);
    return cache.stats.filingChecks === 3 && cache.stats.computes === 1;
  }],
  ['different metric_ids are cached separately', () => {
    const { cache, world } = setup();
    call(cache, { metric_ids: ['roicPct'] });
    call(cache, { metric_ids: ['peRatio'] });
    return world.computeCalls === 2;
  }],
  ['metric_ids order does not matter for the cache key', () => {
    const { cache, world } = setup();
    call(cache, { metric_ids: ['roicPct', 'peRatio'] });
    call(cache, { metric_ids: ['peRatio', 'roicPct'] });
    return world.computeCalls === 1;
  }],
  ['new filing + facts caught up: recomputes and reports the new accession', () => {
    const { cache, world } = setup();
    call(cache);
    world.latest = { accession: 'acc-2', filed: '2027-02-15' };
    const r = call(cache);
    return world.computeCalls === 2 && r.payload.freshness.basedOnFiling === 'acc-2' && r.payload.freshness.fromCache === false;
  }],
  ['new filing but facts lag: transient retryable error, no compute', () => {
    const { cache, world } = setup();
    call(cache);
    world.latest = { accession: 'acc-2', filed: '2027-02-15' };
    world.factsHave = false;
    const r = call(cache);
    return r.isError && r.payload.errorCategory === 'transient' && r.payload.isRetryable === true && world.computeCalls === 1;
  }],
  ['after facts catch up, the next call recomputes (lag did not poison the cache)', () => {
    const { cache, world } = setup();
    call(cache);
    world.latest = { accession: 'acc-2', filed: '2027-02-15' };
    world.factsHave = false;
    call(cache);
    world.factsHave = true;
    const r = call(cache);
    return !r.isError && r.payload.freshness.basedOnFiling === 'acc-2' && world.computeCalls === 2;
  }],
  ['unknown company (no filing): passes through, never cached', () => {
    const { cache, world } = setup({ latest: undefined });
    call(cache); call(cache);
    return world.computeCalls === 2 && cache.stats.cacheHits === 0;
  }],
  ['missing ticker: passes through to the handler, no filing check', () => {
    const { cache, world } = setup();
    cache.get({});
    return world.computeCalls === 1 && cache.stats.filingChecks === 0;
  }],
  ['an error from the heavy call is never stored', () => {
    const { cache, world } = setup();
    world.failNext = true;
    const r1 = call(cache);
    world.failNext = false;
    const r2 = call(cache);
    return r1.isError && !r2.isError && world.computeCalls === 2 && r2.payload.freshness.fromCache === false;
  }],
];

let failed = 0;
for (const [name, fn] of cases) {
  let ok = false;
  try { ok = fn(); } catch (e) { console.log('   threw:', (e as Error).message); }
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`);
  if (!ok) failed++;
}
console.log(`\n${cases.length - failed}/${cases.length} passed`);
process.exit(failed ? 1 : 0);
