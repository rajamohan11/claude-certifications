import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

// Offline tests for every loop scenario (mock model, no API key, no network).
//   node labs/portfolio-desk/test-loops.mjs
// Each case runs loops.mjs in its own process and checks the printed outcome.

const script = fileURLToPath(new URL("./loops.mjs", import.meta.url));
const env = { ...process.env };
delete env.ANTHROPIC_API_KEY; // prove no key is needed

const run = (...args) => {
  const r = spawnSync("node", [script, ...args, "--mock"], { env, encoding: "utf8", timeout: 30000 });
  return { out: r.stdout + r.stderr, code: r.status };
};
const count = (s, re) => (s.match(re) ?? []).length;

const cases = [
  // ---- turn-based ----
  ["turn: finishes with exit 0", () => run("turn"), (r) => r.code === 0],
  ["turn: 3 manual prompts", () => run("turn"), (r) => count(r.out, /YOU \(manual turn\)/g) === 3],
  ["turn: loop ends on end_turn each prompt", () => run("turn"), (r) => count(r.out, /stop_reason=end_turn/g) === 3],
  ["turn: over-limit sell blocked by hook", () => run("turn"), (r) => /ERROR .*Blocked by policy/.test(r.out)],
  ["turn: only the 3-share order goes through", () => run("turn"), (r) => /orders: 1\./.test(r.out)],
  ["turn: no automatic check (you verify)", () => run("turn"), (r) => /the check was you/.test(r.out)],

  // ---- goal-based ----
  ["goal: premature 'Done' is rejected by evaluator", () => run("goal"), (r) => /goal NOT met \(GLOBX=22\.4%/.test(r.out)],
  ["goal: Claude is sent back for round 2", () => run("goal"), (r) => /== goal round 2\/4/.test(r.out)],
  ["goal: goal met at 18.9% after 2 orders", () => run("goal"), (r) => /GOAL MET after 2 round\(s\): GLOBX=18\.9%, orders=2/.test(r.out)],
  ["goal: one big order was blocked first", () => run("goal"), (r) => /ERROR .*Blocked by policy/.test(r.out)],
  ["goal: --rounds 1 hits the turn cap (failure path)", () => run("goal", "--rounds", "1"), (r) => /TURN CAP hit/.test(r.out) && !/GOAL MET/.test(r.out)],
  ["goal: --rounds 2 is enough (boundary)", () => run("goal", "--rounds", "2"), (r) => /GOAL MET after 2/.test(r.out)],

  // ---- time-based ----
  ["time: halted on ticks 1-2", () => run("time"), (r) => /tick 1: HALT is halted/.test(r.out) && /tick 2: HALT is halted/.test(r.out)],
  ["time: opens on tick 3", () => run("time"), (r) => /tick 3: HALT is open/.test(r.out)],
  ["time: polling costs 0 model calls", () => run("time"), (r) => count(r.out, /checked with code, 0 model calls/g) === 3],
  ["time: exactly 1 model call, after the change", () => run("time"), (r) => /Model calls: 1 /.test(r.out) && /STOP: work completed at tick 3/.test(r.out)],
  ["time: --ticks 2 ends at the cap with no model call (cancel path)", () => run("time", "--ticks", "2"), (r) => /tick cap reached/.test(r.out) && /model calls: 0,/.test(r.out)],

  // ---- proactive ----
  ["proactive: routine events use Haiku", () => run("proactive"), (r) => count(r.out, /\[routine\] model=claude-haiku-5-5/g) === 2],
  ["proactive: judgment event uses Sonnet", () => run("proactive"), (r) => /\[judgment\] model=claude-sonnet/.test(r.out)],
  ["proactive: all 3 events meet their goal", () => run("proactive"), (r) => count(r.out, /GOAL MET \|/g) === 3 && !/GOAL NOT MET/.test(r.out)],
  ["proactive: over-limit buy is escalated, not placed", () => run("proactive"), (r) => /tool escalate_to_human/.test(r.out) && /ticket ESC-1/.test(r.out)],

  // ---- harness ----
  ["unknown loop type prints usage and exits 1", () => run("bogus"), (r) => r.code === 1 && /Usage:/.test(r.out)],
];

let failed = 0;
for (const [name, go, check] of cases) {
  let ok = false;
  try {
    ok = check(go());
  } catch {
    ok = false;
  }
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
  if (!ok) failed++;
}
console.log(`\n${cases.length - failed}/${cases.length} passed`);
process.exit(failed ? 1 : 0);
