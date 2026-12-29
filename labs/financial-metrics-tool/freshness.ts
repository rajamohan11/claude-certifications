// Simple "only fetch when something new was published" policy around get_financial_metrics.
// Offline: the SEC submissions list is faked. Synthetic data only.
//
// The rule, in four lines:
//   1. Cheap check: what is the latest filing (accession) for this company?
//   2. Same as the stored one -> return the stored result (no heavy call).
//   3. New one, but the facts data does not contain it yet -> transient error, do not store.
//   4. New one and facts contain it -> recompute, store, return.
import { factsContainAccession, getFinancialMetrics } from './handler.js';

export interface Filing {
  accession: string;
  filed: string;
}
type Result = { isError: boolean; payload: any };

export interface Deps {
  latestFiling: (ticker: string) => Filing | undefined; // cheap check (fake submissions list)
  factsContain: (ticker: string, accession: string) => boolean; // has the heavy data caught up?
  compute: (input: unknown) => Result; // the heavy call
}

// Fake world for the CLI: TEST's latest 10-K is acc-2026, and the facts already contain it.
export const defaultDeps: Deps = {
  latestFiling: (t) => (t === 'TEST' ? { accession: 'acc-2026', filed: '2026-02-15' } : undefined),
  factsContain: factsContainAccession,
  compute: (input) => getFinancialMetrics(input) as Result,
};

export function createFreshnessCache(deps: Deps = defaultDeps) {
  const store = new Map<string, { accession: string; result: Result }>();
  const stats = { filingChecks: 0, computes: 0, cacheHits: 0 };

  function get(input: any): Result {
    const ticker = String(input?.ticker ?? '').toUpperCase();
    if (!ticker) return deps.compute(input); // let the handler report the validation error

    stats.filingChecks++;
    const latest = deps.latestFiling(ticker);
    if (!latest) return deps.compute(input); // unknown company: errors are never cached

    const key = [ticker, input.cik ?? '', [...(input.metric_ids ?? [])].sort().join(',')].join('|');
    const stored = store.get(key);
    if (stored && stored.accession === latest.accession) {
      stats.cacheHits++;
      return withFreshness(stored.result, latest, true);
    }

    if (!deps.factsContain(ticker, latest.accession)) {
      return {
        isError: true,
        payload: {
          errorCategory: 'transient',
          isRetryable: true,
          message: `Filing ${latest.accession} was published but is not in the company facts data yet. Retry later.`,
        },
      };
    }

    stats.computes++;
    const result = deps.compute(input);
    if (result.isError) return result; // never store errors
    store.set(key, { accession: latest.accession, result });
    return withFreshness(result, latest, false);
  }

  return { get, stats };
}

function withFreshness(r: Result, f: Filing, fromCache: boolean): Result {
  return {
    ...r,
    payload: { ...r.payload, freshness: { fromCache, basedOnFiling: f.accession, filed: f.filed } },
  };
}
