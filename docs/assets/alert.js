/* TradingView webhook alert message builder. */
(function (root) {
  function buildAlert(o) {
    var msg = {};
    msg.passphrase = o.pass || 'change-me';
    if (o.symbolMode === 'fixed') msg.symbol = (o.symbol || 'XAUUSD') + (o.suffix || '');
    else { msg.symbol = '{{ticker}}'; if (o.suffix) msg.suffix = o.suffix; }
    msg.action = o.actionMode === 'fixed' ? (o.action || 'buy') : '{{strategy.order.action}}';
    if (o.volMode === 'strategy') msg.volume = '{{strategy.order.contracts}}';
    else if (o.volMode === 'risk') msg.risk_percent = +o.vol || 1;
    else msg.lots = +o.vol || 0.01;
    if (+o.sl > 0) msg.sl_points = +o.sl;
    if (+o.tp > 0) msg.tp_points = +o.tp;
    msg.price = '{{close}}';
    msg.comment = o.comment || 'tv-alert';
    msg.time = '{{timenow}}';
    return JSON.stringify(msg, null, 2)
      .replace('"{{strategy.order.contracts}}"', '{{strategy.order.contracts}}')
      .replace('"{{close}}"', '{{close}}');
  }
  var api = { buildAlert: buildAlert };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.AlertBuild = api;
})(this);
