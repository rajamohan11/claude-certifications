import { DATA } from "./data.mjs";

// ---------- Tool definitions (what the model sees) ----------
// Task 2.1: descriptions are the main thing the model uses to pick a tool.
// Run the agent with --vague to swap in minimal descriptions and watch selection get worse.
export function toolDefs({ vague = false } = {}) {
  const acct = { type: "string", description: "Account id, for example ACC-1001" };
  const full = [
    {
      name: "get_holdings",
      description:
        "Returns the individual POSITIONS in one account: symbol, number of shares, and average cost per share. " +
        "Use for questions like 'what do I own' or 'how many shares of X'. " +
        "Does NOT return cash, total value, or allocation percentages; use get_account_summary for those. " +
        "Calling this with the account id also confirms the account exists, and it must be called before any order.",
      input_schema: { type: "object", properties: { account_id: acct }, required: ["account_id"] },
    },
    {
      name: "get_account_summary",
      description:
        "Returns cash balance, total market value, and the allocation percentage of each position for one account. " +
        "Use for 'how much am I worth', 'what is my cash', or 'what is my allocation'. " +
        "Does NOT return share counts or cost basis; use get_holdings for those.",
      input_schema: { type: "object", properties: { account_id: acct }, required: ["account_id"] },
    },
    {
      name: "get_quote",
      description:
        "Returns the latest price for ONE ticker symbol (for example ACME), with the quote time and whether the market is open or halted. " +
        "Call once per symbol. Not for price history or for several symbols at once.",
      input_schema: {
        type: "object",
        properties: { symbol: { type: "string", description: "Uppercase ticker, for example ACME" } },
        required: ["symbol"],
      },
    },
    {
      name: "place_order_sim",
      description:
        "Places a SIMULATED market order (no real trade). Orders with a value above the policy limit are not allowed here; escalate those with escalate_to_human. " +
        "Requires the account to have been checked with get_holdings first.",
      input_schema: {
        type: "object",
        properties: {
          account_id: acct,
          symbol: { type: "string" },
          side: { type: "string", enum: ["buy", "sell"] },
          qty: { type: "integer", minimum: 1 },
        },
        required: ["account_id", "symbol", "side", "qty"],
      },
    },
    {
      name: "escalate_to_human",
      description:
        "Hands the case to a human adviser who CANNOT see this conversation. Use when an order is over the limit, when the user asks for a human, " +
        "or when policy does not cover the request. Always include a complete structured summary.",
      input_schema: {
        type: "object",
        properties: {
          account_id: acct,
          root_cause: { type: "string", description: "Why this is being escalated" },
          amount_usd: { type: "number", description: "Order or issue amount in USD, 0 if none" },
          recommended_action: { type: "string" },
        },
        required: ["account_id", "root_cause", "amount_usd", "recommended_action"],
      },
    },
  ];
  if (!vague) return full;
  const v = {
    get_holdings: "Gets account info",
    get_account_summary: "Gets account details",
    get_quote: "Gets price info",
    place_order_sim: "Places an order",
    escalate_to_human: "Escalates",
  };
  return full.map((t) => ({ ...t, description: v[t.name] }));
}

// ---------- Tool implementations ----------
// Task 2.2: errors are structured, not "Operation failed".
const err = (errorCategory, isRetryable, message) => ({
  isError: true,
  payload: { errorCategory, isRetryable, message },
});
const ok = (payload) => ({ isError: false, payload });

// state is per run so FLAKY can time out once, then work.
export function newState() {
  return { quoteTries: {}, verified: new Set(), orders: [], escalations: [] };
}

export function runTool(name, input, state) {
  switch (name) {
    case "get_holdings": {
      const a = DATA.accounts[input.account_id];
      if (!input.account_id?.startsWith("ACC-")) return err("validation", false, "account_id must look like ACC-1001.");
      if (!a) return err("permission", false, `No access to account ${input.account_id}.`);
      state.verified.add(input.account_id);
      return ok({ account_id: input.account_id, holdings: a.holdings });
    }
    case "get_account_summary": {
      const a = DATA.accounts[input.account_id];
      if (!a) return err("permission", false, `No access to account ${input.account_id}.`);
      const rows = a.holdings.map((h) => ({ symbol: h.symbol, value: +(h.qty * DATA.quotes[h.symbol].price).toFixed(2) }));
      const invested = rows.reduce((s, r) => s + r.value, 0);
      const total = +(invested + a.cash).toFixed(2);
      return ok({
        account_id: input.account_id,
        cash: a.cash,
        total_value: total,
        allocation_pct: rows.map((r) => ({ symbol: r.symbol, pct: +((100 * r.value) / total).toFixed(1) })),
      });
    }
    case "get_quote": {
      const sym = String(input.symbol ?? "").toUpperCase();
      const q = DATA.quotes[sym];
      if (!q) return err("validation", false, `Unknown symbol ${sym}. Known symbols: ${Object.keys(DATA.quotes).join(", ")}.`);
      state.quoteTries[sym] = (state.quoteTries[sym] ?? 0) + 1;
      if (sym === "FLAKY" && state.quoteTries[sym] === 1)
        return err("transient", true, "Quote service timed out. Retrying is likely to work.");
      return ok({ symbol: sym, ...q });
    }
    case "place_order_sim": {
      const sym = String(input.symbol ?? "").toUpperCase();
      const q = DATA.quotes[sym];
      const a = DATA.accounts[input.account_id];
      if (!a) return err("permission", false, `No access to account ${input.account_id}.`);
      if (!q) return err("validation", false, `Unknown symbol ${sym}.`);
      if (!Number.isInteger(input.qty) || input.qty < 1) return err("validation", false, "qty must be a positive whole number.");
      if (q.market_status_code === 2)
        return err("business", false, `Trading in ${sym} is halted. This cannot be retried; tell the user and offer alternatives.`);
      const value = +(input.qty * q.price).toFixed(2);
      if (input.side === "buy" && value > a.cash) return err("business", false, `Insufficient cash: order is $${value}, cash is $${a.cash}.`);
      const held = a.holdings.find((h) => h.symbol === sym)?.qty ?? 0;
      if (input.side === "sell" && input.qty > held) return err("business", false, `Cannot sell ${input.qty}; only ${held} held.`);
      const order = { order_id: `SIM-${state.orders.length + 1}`, ...input, symbol: sym, est_value_usd: value, simulated: true };
      state.orders.push(order);
      return ok(order);
    }
    case "escalate_to_human": {
      state.escalations.push(input);
      return ok({ status: "handed_off", ticket: `ESC-${state.escalations.length}`, summary_received: input });
    }
    default:
      return err("validation", false, `Unknown tool ${name}.`);
  }
}
