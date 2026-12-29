// Try the tool by hand with parameters. Offline, no key.
//   M=../../macro-sector-model/node_modules/.bin/tsx   (see README lines in the chat)
//   tsx cli.ts --ticker TEST
//   tsx cli.ts --ticker TEST --metrics revenueGrowthYoY,peRatio
//   tsx cli.ts --ticker REORG            (business error: no history)
//   tsx cli.ts --ticker REORG --cik 1    (works: cik override)
//   tsx cli.ts --ticker SLOW             (transient error, retryable)
//   tsx cli.ts --input '{"ticker":"TEST","metric_ids":["bogus"]}'   (validation error)
//   tsx cli.ts --print-request           (forced tool_choice request body)
import { getFinancialMetrics, toolDefinition } from './handler.js';

const args = process.argv.slice(2);
const get = (f: string) => {
  const i = args.indexOf(f);
  return i > -1 ? args[i + 1] : undefined;
};

if (args.includes('--print-request')) {
  console.log(
    JSON.stringify(
      {
        model: 'claude-haiku-5-5',
        max_tokens: 1024,
        system: 'You answer questions about company financials. Use tools for all numbers. Never estimate a number that a tool did not return.',
        tools: [toolDefinition],
        tool_choice: { type: 'tool', name: toolDefinition.name },
        messages: [{ role: 'user', content: 'How fast is Test Co growing, and how much debt does it carry?' }],
      },
      null,
      2,
    ),
  );
  process.exit(0);
}

let input: unknown;
const raw = get('--input');
if (raw !== undefined) {
  try {
    input = JSON.parse(raw);
  } catch {
    console.error('--input is not valid JSON');
    process.exit(1);
  }
} else {
  const metrics = get('--metrics');
  input = {
    ...(get('--ticker') !== undefined ? { ticker: get('--ticker') } : {}),
    ...(metrics ? { metric_ids: metrics.split(',') } : {}),
    ...(get('--cik') !== undefined ? { cik: get('--cik') } : {}),
  };
}

console.log('INPUT :', JSON.stringify(input));
const r = getFinancialMetrics(input);
console.log(r.isError ? 'RESULT: ERROR (is_error: true)' : 'RESULT: ok');
console.log(JSON.stringify(r.payload, null, 2));
