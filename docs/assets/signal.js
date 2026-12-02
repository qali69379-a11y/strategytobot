/* Telegram signal format tester. Reads a signal the way a copier would. Runs in the browser. */
(function (root) {
  var ALIAS = { GOLD: 'XAUUSD', XAU: 'XAUUSD', SILVER: 'XAGUSD', XAG: 'XAGUSD', BTC: 'BTCUSD', BITCOIN: 'BTCUSD', ETH: 'ETHUSD', DOW: 'US30', US30: 'US30', NASDAQ: 'NAS100', NAS100: 'NAS100', US100: 'NAS100', US500: 'SPX500', SPX500: 'SPX500', SP500: 'SPX500', DAX: 'GER40', GER40: 'GER40', OIL: 'USOIL', WTI: 'USOIL', USOIL: 'USOIL' };
  var PAIR = /\b(XAUUSD|XAGUSD|BTCUSD|ETHUSD|(?:EUR|GBP|USD|JPY|AUD|NZD|CAD|CHF){2})[A-Z.]{0,2}\b/;
  var NUM = '(\\d+(?:\\.\\d+)?)';
  var SEP = '\\s*[:=@\\-]?\\s*';
  var RANGE = '(?:\\s*(?:-|\\u2013|\\/|TO)\\s*' + NUM + ')?';

  function n(s) { return s == null ? null : parseFloat(s); }
  function dp(x) { var s = String(x); var i = s.indexOf('.'); return i < 0 ? 0 : s.length - i - 1; }

  function parseSignal(raw, suffix) {
    var text = String(raw || '');
    if (!text.trim()) return null;
    var t = text.toUpperCase().replace(/(\d),(\d{3})(?!\d)/g, '$1$2');
    var out = { action: null, symbol: null, brokerSymbol: null, type: null, entry: null, sl: null, tp: [], tpOpen: false, issues: [], notes: [], manage: false };

    var d = t.match(/\b(BUY|SELL|LONG|SHORT)\b/);
    if (d) out.action = (d[1] === 'LONG' || d[1] === 'BUY') ? 'BUY' : 'SELL';

    var p = t.match(PAIR);
    if (p) out.symbol = p[1];
    else {
      var words = t.match(/[A-Z0-9]+/g) || [];
      for (var i = 0; i < words.length; i++) if (ALIAS[words[i]]) { out.symbol = ALIAS[words[i]]; break; }
    }
    if (out.symbol) out.brokerSymbol = out.symbol + (suffix || '');

    var sl = t.match(new RegExp('(?:\\bSL\\b|\\bS\\/L\\b|STOP\\s*LOSS|STOPLOSS)' + SEP + NUM));
    if (sl) out.sl = n(sl[1]);

    var tpRe = new RegExp('(?:\\bTP|\\bT\\/P|TAKE\\s*PROFIT|\\bTARGET)(?:\\s*\\d(?=\\s*[:=@\\-\\s]))?' + SEP + '(\\d+(?:\\.\\d+)?|OPEN)', 'g');
    var m;
    while ((m = tpRe.exec(t))) {
      if (m[1] === 'OPEN') out.tpOpen = true; else out.tp.push(n(m[1]));
    }

    var e = t.match(new RegExp('(?:ENTRY(?:\\s*ZONE)?|ENTER|\\bAT\\b|@|\\bPRICE\\b|\\bZONE\\b)' + SEP + NUM + RANGE));
    if (!e) e = t.match(new RegExp('\\b(?:BUY|SELL|LONG|SHORT)(?:\\s+(?:LIMIT|STOP|NOW|MARKET))?\\s+(?:[A-Z]{3,7}[A-Z.]{0,2}\\s+)?(?:NOW\\s+)?' + NUM + RANGE));
    if (!e) e = t.match(new RegExp('\\b(?:[A-Z]{6}|GOLD)\\s+(?:BUY|SELL|LONG|SHORT)(?:\\s+(?:LIMIT|STOP|NOW|MARKET))?\\s+' + NUM + RANGE));
    if (e) {
      var a = n(e[1]), b = n(e[2]);
      out.entry = b != null ? [Math.min(a, b), Math.max(a, b)] : [a];
    }

    var ty = t.match(/\b(?:BUY|SELL)\s*(LIMIT|STOP)\b/);
    if (ty) out.type = ty[1];
    else if (/\b(NOW|MARKET|CMP|INSTANT)\b/.test(t)) out.type = 'MARKET';
    else if (out.entry) { out.type = 'MARKET'; out.notes.push('No LIMIT or STOP word, so most copiers open it at market.'); }

    if (/\b(CLOSE|HIT|BREAK\s*EVEN|BREAKEVEN|MOVE\s*SL|CANCEL|SECURE|PARTIAL)\b/.test(t) && (!out.entry || out.sl == null)) {
      out.manage = true;
    }

    if (out.manage) { out.tp = []; out.tpOpen = false; }
    var mid = out.entry ? out.entry.reduce(function (s, x) { return s + x; }, 0) / out.entry.length : null;
    out.mid = mid;
    if (out.manage) {
      out.issues.push('This is a management message (close, move SL, TP hit). The copier has to link it to the trade it opened earlier.');
    } else {
      if (!out.action) out.issues.push('No BUY or SELL found.');
      if (!out.symbol) out.issues.push('No symbol found. Add a pair like XAUUSD or EURUSD.');
      if (out.sl == null) out.issues.push('No stop loss. A copier should refuse or apply your own default SL.');
      if (!out.tp.length && !out.tpOpen) out.issues.push('No take profit found.');
      if (!out.entry && out.type !== 'MARKET') out.issues.push('No entry price. Fine for "buy now" signals, needed for limit or stop orders.');
      if (mid != null && out.sl != null && out.action) {
        var bad = out.action === 'BUY' ? out.sl >= mid : out.sl <= mid;
        if (bad) out.issues.push('Stop loss is on the wrong side of the entry for a ' + out.action + '.');
        out.tp.forEach(function (x, k) {
          var wrong = out.action === 'BUY' ? x <= mid : x >= mid;
          if (wrong) out.issues.push('TP' + (k + 1) + ' is on the wrong side of the entry.');
        });
      }
    }

    out.rr = [];
    if (mid != null && out.sl != null && Math.abs(mid - out.sl) > 0) {
      var risk = Math.abs(mid - out.sl);
      out.risk = +risk.toFixed(Math.max(dp(out.sl), 2));
      out.rr = out.tp.map(function (x) { return +(Math.abs(x - mid) / risk).toFixed(2); });
    }
    out.ready = !out.manage && out.issues.length === 0;
    return out;
  }

  function toJSON(s) {
    if (!s) return '';
    return JSON.stringify({ action: s.action, symbol: s.brokerSymbol, type: s.type, entry: s.entry, sl: s.sl, tp: s.tp, tp_open: s.tpOpen || undefined }, null, 2);
  }

  var api = { parseSignal: parseSignal, toJSON: toJSON };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SignalParse = api;
})(this);
