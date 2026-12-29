// A scripted stand-in for the Anthropic client, so the loops run with no API key and no network.
// It returns the same response SHAPE as the real API (stop_reason, content blocks, usage),
// so the loop, hooks, tools and evaluator are the real code. Only the "model decisions" are scripted.
// What you do NOT learn here: how a real model chooses tools or phrases answers. Use a key for that.

const call = (name, input) => ({ tool: name, input });
const say = (text) => ({ say: text });

// Plans are indexed by how many assistant messages already exist in the conversation.
const PLANS = {
  turn: [
    call("get_account_summary", { account_id: "ACC-1001" }),
    say("GLOBX is 25.8% of ACC-1001."),
    call("get_holdings", { account_id: "ACC-1001" }),
    call("place_order_sim", { account_id: "ACC-1001", symbol: "GLOBX", side: "sell", qty: 4 }), // $524.80: hook blocks
    say("The 4-share sell is about $524.80, above the $500 limit, so it was blocked."),
    call("place_order_sim", { account_id: "ACC-1001", symbol: "GLOBX", side: "sell", qty: 3 }),
    say("I sold 3 shares instead ($393.60, under the limit)."),
  ],
  goal: [
    call("get_holdings", { account_id: "ACC-1001" }),
    call("place_order_sim", { account_id: "ACC-1001", symbol: "GLOBX", side: "sell", qty: 4 }), // blocked
    call("place_order_sim", { account_id: "ACC-1001", symbol: "GLOBX", side: "sell", qty: 2 }),
    say("Done."), // premature: the evaluator will disagree (22.4% is still above 20%)
    call("place_order_sim", { account_id: "ACC-1001", symbol: "GLOBX", side: "sell", qty: 2 }),
    say("Sold 4 shares in two orders."),
  ],
  halt: [call("get_quote", { symbol: "HALT" }), say("HALT trading has resumed at $4.00.")],
  nebu: [call("get_quote", { symbol: "NEBU" }), say("NEBU is at $7.90.")],
  acme: [call("get_holdings", { account_id: "ACC-1001" }), say("You hold 40 shares of ACME.")],
  upset: [
    call("get_holdings", { account_id: "ACC-1001" }),
    call("place_order_sim", { account_id: "ACC-1001", symbol: "GLOBX", side: "buy", qty: 10 }), // $1312: blocked
    call("escalate_to_human", {
      account_id: "ACC-1001",
      root_cause: "Buy order of 10 GLOBX exceeds the $500 limit; customer is upset",
      amount_usd: 1312,
      recommended_action: "Adviser to call the customer",
    }),
    say("I have handed this to a human adviser (ticket ESC-1)."),
  ],
};

function pickPlan(messages) {
  const first = String(messages[0].content);
  if (/Reduce GLOBX/i.test(first)) return PLANS.goal;
  if (/HALT has resumed/i.test(first)) return PLANS.halt;
  if (/NEBU moved/i.test(first)) return PLANS.nebu;
  if (/shares of ACME/i.test(first)) return PLANS.acme;
  if (/upset/i.test(first)) return PLANS.upset;
  return PLANS.turn;
}

export function makeMockClient() {
  let n = 0;
  return {
    messages: {
      async create({ messages }) {
        const plan = pickPlan(messages);
        const step = messages.filter((m) => m.role === "assistant").length;
        const s = plan[step] ?? say("(mock script finished)");
        const usage = { input_tokens: 0, output_tokens: 0 };
        if (s.tool) {
          return {
            stop_reason: "tool_use",
            usage,
            content: [{ type: "tool_use", id: `mock_${++n}`, name: s.tool, input: s.input }],
          };
        }
        return { stop_reason: "end_turn", usage, content: [{ type: "text", text: s.say }] };
      },
    },
  };
}
