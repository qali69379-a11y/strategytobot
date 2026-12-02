/* Pine Script to MT5 conversion check. Runs in the browser; nothing is uploaded. */
(function (root) {
  var RULES = [
    { re: /\b(?:ta\.)?ema\s*\(/, label: 'EMA', mt5: 'iMA with MODE_EMA', w: 0 },
    { re: /\b(?:ta\.)?sma\s*\(/, label: 'SMA', mt5: 'iMA with MODE_SMA', w: 0 },
    { re: /\b(?:ta\.)?wma\s*\(/, label: 'WMA', mt5: 'iMA with MODE_LWMA', w: 0 },
    { re: /\b(?:ta\.)?rma\s*\(/, label: 'RMA (Wilder average)', mt5: 'Coded by hand', w: 1, note: 'MT5 has no built-in RMA. It is short to write, but values must be checked against TradingView.' },
    { re: /\b(?:ta\.)?rsi\s*\(/, label: 'RSI', mt5: 'iRSI', w: 0 },
    { re: /\b(?:ta\.)?macd\s*\(/, label: 'MACD', mt5: 'iMACD + own signal line', w: 1, note: 'The MT5 built-in MACD uses an SMA signal line; TradingView uses an EMA. The signal line is coded by hand so crosses match.' },
    { re: /\b(?:ta\.)?atr\s*\(/, label: 'ATR', mt5: 'ATR coded with RMA', w: 1, note: 'MT5 iATR averages true range with an SMA; TradingView uses RMA. ATR stops are coded by hand so distances match.' },
    { re: /\b(?:ta\.)?bb\s*\(/, label: 'Bollinger Bands', mt5: 'iBands', w: 0 },
    { re: /\b(?:ta\.)?stoch\s*\(/, label: 'Stochastic', mt5: 'iStochastic', w: 1, note: 'Smoothing inputs differ between platforms and are matched by hand.' },
    { re: /\b(?:ta\.)?cci\s*\(/, label: 'CCI', mt5: 'iCCI', w: 0 },
    { re: /\b(?:ta\.)?(?:dmi|adx)\s*\(/, label: 'DMI / ADX', mt5: 'iADXWilder', w: 1, note: 'The Wilder version is the one that matches TradingView.' },
    { re: /\b(?:ta\.)?vwap\b/, label: 'VWAP', mt5: 'Coded by hand', w: 2, note: 'MT5 has no built-in VWAP, and forex brokers only give tick volume, so values differ from TradingView.' },
    { re: /\b(?:ta\.)?supertrend\s*\(/, label: 'Supertrend', mt5: 'Coded by hand from ATR', w: 2 },
    { re: /\b(?:ta\.)?pivot(?:high|low)\s*\(/, label: 'Pivot high / low', mt5: 'Coded by hand', w: 2, note: 'A pivot is only confirmed some bars later, so live entries come later than the arrow you see on the chart.' },
    { re: /\b(?:ta\.)?(?:highest|lowest)\s*\(/, label: 'Highest / lowest', mt5: 'iHighest / iLowest', w: 0 },
    { re: /\b(?:ta\.)?cross(?:over|under)?\s*\(/, label: 'Crossover', mt5: 'Compare the last two closed bars', w: 0 },
    { re: /\b(?:ta\.)?(?:barssince|valuewhen|change)\s*\(/, label: 'Bar memory (barssince, valuewhen, change)', mt5: 'Coded with buffers', w: 1 },
    { re: /\brequest\.security\s*\(|\bsecurity\s*\(/, label: 'Higher-timeframe data (request.security)', mt5: 'Second timeframe handle + CopyBuffer', w: 2, note: 'The EA must read closed higher-timeframe bars only, or live trades will not match the backtest.' },
    { re: /lookahead\s*=\s*barmerge\.lookahead_on/, label: 'lookahead_on', mt5: 'Cannot be copied', w: 3, note: 'This peeks at future bars in the TradingView backtest. The MT5 EA cannot do that, so expect different results.' },
    { re: /\bheikinashi\b/, label: 'Heikin Ashi candles', mt5: 'Calculated from normal candles', w: 2, note: 'Strategies run on Heikin Ashi candles fill at fake prices in TradingView backtests.' },
    { re: /\b(?:array|matrix|map)\.\w+/, label: 'Arrays, matrices or maps', mt5: 'MQL5 arrays or structs', w: 2 },
    { re: /\bvarip\b/, label: 'varip (changes inside a bar)', mt5: 'Tick-level logic', w: 2 },
    { re: /\bvar\b/, label: 'var (value kept between bars)', mt5: 'Global or static variables', w: 1 },
    { re: /\bstrategy\.(?:entry|order|close|close_all)\s*\(/, label: 'Strategy orders', mt5: 'CTrade Buy / Sell / PositionClose', w: 0 },
    { re: /\bstrategy\.exit\s*\(/, label: 'strategy.exit (SL / TP)', mt5: 'SL/TP on the order or PositionModify', w: 0 },
    { re: /\btrail_(?:points|offset|price)\b/, label: 'Trailing stop', mt5: 'Trailing logic in OnTick', w: 1 },
    { re: /\bpyramiding\s*=\s*[1-9]/, label: 'Pyramiding', mt5: 'Count open positions per symbol', w: 1 },
    { re: /\bstrategy\.risk\./, label: 'strategy.risk rules', mt5: 'Equity and drawdown guards', w: 1 },
    { re: /\balert(?:condition)?\s*\(/, label: 'Alerts', mt5: 'Alert(), push notification or Telegram', w: 0 },
    { re: /\b(?:label|line|box|table)\.new\s*\(|\bplot(?:shape|char)\s*\(/, label: 'Chart drawings', mt5: 'Chart objects (optional in an EA)', w: 1, note: 'An EA trades without them. They are rebuilt only if you want the same look on MT5.' },
    { re: /\bbarstate\.is(?:realtime|new|confirmed)\b|calc_on_every_tick\s*=\s*true/, label: 'Tick vs bar-close timing', mt5: 'New-bar check in OnTick', w: 1 },
    { re: /\binput\.session\b|\bsession\.\w+|\btime\s*\(\s*timeframe\.period\s*,|\bdayofweek\b|\bhour\b/, label: 'Session / time filter', mt5: 'Filter on broker server time', w: 1, note: 'Broker server time is usually not the same time zone as your TradingView chart.' },
    { re: /^\s*import\s+[\w-]+\/[\w-]+/m, label: 'Imported library', mt5: 'The library code is needed too', w: 3, note: 'Send the library source with your script, or its logic has to be rebuilt from scratch.' }
  ];

  var PACKS = {
    Simple: { name: 'Custom EA', price: 120 },
    Medium: { name: 'Custom EA or Advanced EA', price: 120, to: 250 },
    Complex: { name: 'Advanced EA', price: 250, plus: true }
  };

  function strip(src) {
    return src
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map(function (l) { return l.replace(/\/\/.*$/, ''); })
      .join('\n');
  }

  function checkPine(src) {
    var text = String(src || '');
    if (!text.trim()) return null;
    var vm = text.match(/\/\/\s*@version\s*=\s*(\d+)/);
    var ver = vm ? +vm[1] : null;
    var code = strip(text);
    var kind = /\bstrategy\s*\(/.test(code) ? 'strategy' : (/\b(?:indicator|study)\s*\(/.test(code) ? 'indicator' : 'unknown');
    var lines = code.split('\n').filter(function (l) { return l.trim(); }).length;
    var inputs = (code.match(/\binput(?:\.\w+)?\s*\(/g) || []).length;
    var found = [];
    var score = 0;
    RULES.forEach(function (r) {
      if (r.re.test(code)) {
        var g = new RegExp(r.re.source, r.re.flags.indexOf('g') < 0 ? r.re.flags + 'g' : r.re.flags);
        found.push({ label: r.label, mt5: r.mt5, w: r.w, note: r.note || '', count: (code.match(g) || []).length });
        score += r.w;
      }
    });
    if (kind === 'indicator') {
      found.unshift({ label: 'Indicator, not a strategy', mt5: 'Entry and exit rules to agree', w: 2, note: 'An indicator only draws signals. Before it becomes an EA we write down exactly when to buy, sell and close.', count: 1 });
      score += 2;
    }
    if (ver !== null && ver < 4) {
      found.push({ label: 'Old Pine version v' + ver, mt5: 'Read with care', w: 1, note: 'Older syntax still converts, but some functions behave differently.', count: 1 });
      score += 1;
    }
    score += Math.floor(lines / 80);
    var level = score <= 3 ? 'Simple' : (score <= 8 ? 'Medium' : 'Complex');
    return { ver: ver, kind: kind, lines: lines, inputs: inputs, found: found, score: score, level: level, pack: PACKS[level] };
  }

  function summary(r) {
    if (!r) return '';
    var names = r.found.map(function (f) { return f.label; }).join(', ');
    return 'Pine Script check: ' + (r.ver ? 'v' + r.ver + ' ' : '') + r.kind + ', ' + r.lines + ' lines, ' + r.inputs + ' inputs. ' +
      'Uses: ' + (names || 'basic logic') + '. Level: ' + r.level + '. ' +
      'I would like a quote to convert it into an MT5 EA.';
  }

  var api = { checkPine: checkPine, summary: summary, RULES: RULES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PineCheck = api;
})(this);
