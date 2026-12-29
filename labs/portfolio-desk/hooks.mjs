import { DATA, ORDER_LIMIT_USD } from "./data.mjs";

// Tasks 1.4 and 1.5: deterministic enforcement. A system prompt asks; a hook guarantees.
// These mirror the Agent SDK hook ideas (PreToolUse / PostToolUse) in plain functions,
// so you can see exactly where they sit in the loop.

const blocked = (message) => ({
  allow: false,
  result: { isError: true, payload: { errorCategory: "business", isRetryable: false, message } },
});

// Runs BEFORE the tool executes. Return { allow: true } or a blocked result.
export function preToolUse(name, input, state) {
  if (name !== "place_order_sim") return { allow: true };

  // 1. Prerequisite gate: no order until the account was verified with get_holdings.
  if (!state.verified.has(input.account_id)) {
    return blocked(
      `Blocked by policy: call get_holdings for ${input.account_id} first to verify the account, then retry the order.`,
    );
  }
  // 2. Threshold rule: orders above the limit never run; redirect to a human.
  const price = DATA.quotes[String(input.symbol).toUpperCase()]?.price;
  if (price !== undefined) {
    const value = input.qty * price;
    if (value > ORDER_LIMIT_USD) {
      return blocked(
        `Blocked by policy: this order is about $${value.toFixed(2)}, above the $${ORDER_LIMIT_USD} limit. ` +
          `Do not retry. Call escalate_to_human with account_id, root_cause, amount_usd, and recommended_action.`,
      );
    }
  }
  return { allow: true };
}

// Runs AFTER the tool, BEFORE the model sees the result. Normalizes messy formats.
export function postToolUse(name, result) {
  if (name !== "get_quote" || result.isError) return result;
  const p = { ...result.payload };
  if (p.as_of_unix !== undefined) {
    p.as_of = new Date(p.as_of_unix * 1000).toISOString(); // Unix -> ISO 8601
    delete p.as_of_unix;
  }
  if (p.market_status_code !== undefined) {
    p.market_status = { 1: "open", 2: "halted" }[p.market_status_code] ?? "unknown"; // numeric -> text
    delete p.market_status_code;
  }
  return { ...result, payload: p };
}
