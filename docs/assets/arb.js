/* Crypto arbitrage maths. Fees and slippage are percentages, money is in USDT. */
(function (root) {
  function ok() { for (var i = 0; i < arguments.length; i++) if (!(arguments[i] >= 0) || !isFinite(arguments[i])) return false; return true; }

  // Buy on exchange A, sell on exchange B. xfer = fixed cost per round (withdrawal / network), 0 when funds sit on both sides.
  function cross(o) {
    var size = +o.size, buy = +o.buy, sell = +o.sell, fa = o.feeA / 100, fb = o.feeB / 100, s = o.slip / 100, x = +o.xfer || 0;
    if (!ok(size, buy, sell, fa, fb, s, x) || !(size > 0) || !(buy > 0) || !(sell > 0) || fa >= 1 || fb >= 1 || s >= 1) return null;
    var keep = (1 - fa) * (1 - fb) * (1 - s) / (1 + s);
    var gross = size * (sell / buy - 1);
    var net = size * (sell / buy) * keep - size - x;
    return { gapPct: (sell / buy - 1) * 100, gross: gross, net: net, costs: gross - net, netPct: net / size * 100,
      breakEvenPct: ((1 + x / size) / keep - 1) * 100 };
  }

  // USDT -> coin A -> coin B -> USDT and the reverse. p1 = A/USDT, p2 = B/A, p3 = B/USDT.
  function tri(o) {
    var size = +o.size, a = +o.p1, b = +o.p2, c = +o.p3, f = o.fee / 100, s = o.slip / 100;
    if (!ok(size, a, b, c, f, s) || !(size > 0) || !(a > 0) || !(b > 0) || !(c > 0) || f >= 1 || s >= 1) return null;
    var keep = Math.pow((1 - f) * (1 - s), 3), fwd = c / (a * b), rev = 1 / fwd;
    function leg(r) { return { gapPct: (r - 1) * 100, gross: size * (r - 1), net: size * (r * keep - 1), netPct: (r * keep - 1) * 100, costs: size * r * (1 - keep) }; }
    return { fwd: leg(fwd), rev: leg(rev), best: fwd >= rev ? 'fwd' : 'rev', breakEvenPct: (1 / keep - 1) * 100 };
  }
  root.Arb = { cross: cross, tri: tri };
})(typeof module !== 'undefined' ? module.exports : window);
