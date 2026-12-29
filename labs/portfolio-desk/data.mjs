// Synthetic data only. Fictional tickers, fake account. Nothing here is real or investment advice.
export const DATA = {
  accounts: {
    "ACC-1001": {
      owner: "Demo User",
      cash: 2400.0,
      holdings: [
        { symbol: "ACME", qty: 40, avg_cost: 52.1 },
        { symbol: "GLOBX", qty: 15, avg_cost: 120.0 },
        { symbol: "NEBU", qty: 100, avg_cost: 8.4 },
      ],
    },
  },
  // Deliberately messy formats, like different upstream systems:
  //  - as_of_unix: Unix timestamp (the post-hook converts it to ISO 8601)
  //  - market_status_code: numeric (1 = open, 2 = halted); the post-hook turns it into text
  quotes: {
    ACME: { price: 61.5, as_of_unix: 1797400000, market_status_code: 1 },
    GLOBX: { price: 131.2, as_of_unix: 1797400000, market_status_code: 1 },
    NEBU: { price: 7.9, as_of_unix: 1797400000, market_status_code: 1 },
    FLAKY: { price: 10.0, as_of_unix: 1797400000, market_status_code: 1 }, // first lookup times out
    HALT: { price: 4.0, as_of_unix: 1797400000, market_status_code: 2 }, // trading halted
  },
};

export const ORDER_LIMIT_USD = 500; // orders above this must go to a human
