/* Forex pip value and lot size maths for a USD account. Standard lot = 100,000 units. */
(function (root) {
  // quote currency -> how to turn 1 unit of it into USD, using which pair's price
  var CONV = {
    USD: null,
    JPY: { pair: 'USDJPY', inv: true, eg: 150 },
    GBP: { pair: 'GBPUSD', inv: false, eg: 1.27 },
    CHF: { pair: 'USDCHF', inv: true, eg: 0.88 },
    CAD: { pair: 'USDCAD', inv: true, eg: 1.37 },
    AUD: { pair: 'AUDUSD', inv: false, eg: 0.66 },
    NZD: { pair: 'NZDUSD', inv: false, eg: 0.60 },
    EUR: { pair: 'EURUSD', inv: false, eg: 1.08 }
  };
  var PAIRS = [
    { s: 'EURUSD', b: 'EUR', q: 'USD', eg: 1.08 },
    { s: 'GBPUSD', b: 'GBP', q: 'USD', eg: 1.27 },
    { s: 'AUDUSD', b: 'AUD', q: 'USD', eg: 0.66 },
    { s: 'NZDUSD', b: 'NZD', q: 'USD', eg: 0.60 },
    { s: 'USDJPY', b: 'USD', q: 'JPY', eg: 150 },
    { s: 'USDCAD', b: 'USD', q: 'CAD', eg: 1.37 },
    { s: 'USDCHF', b: 'USD', q: 'CHF', eg: 0.88 },
    { s: 'EURJPY', b: 'EUR', q: 'JPY', eg: 162 },
    { s: 'GBPJPY', b: 'GBP', q: 'JPY', eg: 190 },
    { s: 'AUDJPY', b: 'AUD', q: 'JPY', eg: 99 },
    { s: 'EURGBP', b: 'EUR', q: 'GBP', eg: 0.85 },
    { s: 'EURAUD', b: 'EUR', q: 'AUD', eg: 1.64 },
    { s: 'GBPAUD', b: 'GBP', q: 'AUD', eg: 1.93 },
    { s: 'EURCHF', b: 'EUR', q: 'CHF', eg: 0.95 },
    { s: 'GBPCAD', b: 'GBP', q: 'CAD', eg: 1.74 }
  ];
  var LOT = 100000;

  function find(sym) { for (var i = 0; i < PAIRS.length; i++) if (PAIRS[i].s === sym) return PAIRS[i]; return null; }
  function pipSize(p) { return p.q === 'JPY' ? 0.01 : 0.0001; }

  // what the user must type to convert to USD: null, or {pair, eg}
  function needs(sym) {
    var p = find(sym);
    if (!p || p.q === 'USD') return null;
    if (p.b === 'USD') return { pair: p.s, eg: p.eg, self: true };
    var c = CONV[p.q];
    return { pair: c.pair, eg: c.eg, self: false };
  }

  // pip value in USD for 1.00 standard lot. rate = price of the pair named by needs(), when needed.
  function pipValue(sym, rate) {
    var p = find(sym);
    if (!p) return null;
    var inQuote = LOT * pipSize(p);
    if (p.q === 'USD') return inQuote;
    var r = +rate;
    if (!(r > 0)) return null;
    if (p.b === 'USD') return inQuote / r;
    var c = CONV[p.q];
    return c.inv ? inQuote / r : inQuote * r;
  }

  function round(x, d) { var f = Math.pow(10, d); return Math.round(x * f) / f; }

  function lotSize(o) {
    var pv = pipValue(o.sym, o.rate);
    var riskUsd = o.mode === 'usd' ? +o.risk : +o.balance * +o.risk / 100;
    var sl = +o.slPips;
    if (!pv || !(riskUsd > 0) || !(sl > 0)) return null;
    var raw = riskUsd / (sl * pv);
    var lots = round(Math.floor(raw / 0.01 + 1e-9) * 0.01, 2);
    return { pv: pv, riskUsd: round(riskUsd, 2), raw: raw, lots: lots, tooSmall: lots < 0.01,
      actual: round(lots * sl * pv, 2), minRisk: round(0.01 * sl * pv, 2), perPipAtLot: round(lots * pv, 4) };
  }

  var api = { PAIRS: PAIRS, needs: needs, pipValue: pipValue, pipSize: pipSize, find: find, lotSize: lotSize, round: round };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FX = api;
})(this);
