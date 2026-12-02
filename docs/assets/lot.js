/* Gold (XAUUSD) lot size maths. Lot = risk in $ / (stop distance in $ x ounces per lot). */
(function (root) {
  function round(x, d) { var f = Math.pow(10, d); return Math.round(x * f) / f; }
  function stepDp(step) { var s = String(step); var i = s.indexOf('.'); return i < 0 ? 0 : s.length - i - 1; }

  function lotSize(o) {
    var balance = +o.balance, risk = +o.risk, contract = +o.contract || 100, step = +o.step || 0.01, minLot = +o.minLot || 0.01, rr = +o.rr || 0;
    var riskUsd = o.mode === 'usd' ? risk : balance * risk / 100;
    var dist = o.slDist > 0 ? +o.slDist : Math.abs(+o.entry - +o.sl);
    if (!(riskUsd > 0) || !(dist > 0) || !(contract > 0)) return null;
    var lossPerLot = dist * contract;
    var raw = riskUsd / lossPerLot;
    var d = stepDp(step);
    var lots = round(Math.floor(raw / step + 1e-9) * step, d);
    var dir = o.entry && o.sl ? (+o.sl < +o.entry ? 'BUY' : 'SELL') : null;
    var tp = null;
    if (dir && rr > 0) tp = round(dir === 'BUY' ? +o.entry + dist * rr : +o.entry - dist * rr, 2);
    return {
      riskUsd: round(riskUsd, 2),
      dist: round(dist, 2),
      raw: raw,
      lots: lots,
      tooSmall: lots < minLot,
      actualRisk: round(lots * lossPerLot, 2),
      minLotRisk: round(minLot * lossPerLot, 2),
      perMicro: round(0.01 * contract, 2),
      lossPerLot: round(lossPerLot, 2),
      dir: dir,
      tp: tp,
      reward: tp != null ? round(lots * dist * rr * contract, 2) : null
    };
  }

  function table(o, dists) {
    return dists.map(function (x) {
      var r = lotSize({ balance: o.balance, mode: o.mode, risk: o.risk, slDist: x, contract: o.contract, step: o.step, minLot: o.minLot });
      return { dist: x, lots: r ? r.lots : 0, tooSmall: r ? r.tooSmall : true };
    });
  }

  var api = { lotSize: lotSize, table: table };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.LotCalc = api;
})(this);
