<script src="assets/pine-check.js"></script>
<script>
{
  const EX = {
    strategy: `//@version=5
strategy("EMA trend + RSI filter", overlay=true)
fastLen = input.int(50, "Fast EMA")
slowLen = input.int(200, "Slow EMA")
rsiLen  = input.int(14, "RSI length")
atrMult = input.float(1.5, "ATR stop x")
sess    = input.session("0800-1700", "Trading hours")

fast = ta.ema(close, fastLen)
slow = ta.ema(close, slowLen)
rsi  = ta.rsi(close, rsiLen)
atr  = ta.atr(14)
htf  = request.security(syminfo.tickerid, "240", ta.ema(close, 50))
inSess = not na(time(timeframe.period, sess))

longOk  = ta.crossover(fast, slow) and rsi > 50 and close > htf and inSess
shortOk = ta.crossunder(fast, slow) and rsi < 50 and close < htf and inSess

if longOk
    strategy.entry("L", strategy.long)
    strategy.exit("XL", "L", stop=close - atr*atrMult, limit=close + atr*atrMult*2)
if shortOk
    strategy.entry("S", strategy.short)
    strategy.exit("XS", "S", stop=close + atr*atrMult, limit=close - atr*atrMult*2)

alertcondition(longOk, "Long", "EMA cross long")`,
    indicator: `//@version=5
indicator("Pivot breakout signals", overlay=true)
len = input.int(5, "Pivot length")
var float lastHigh = na
ph = ta.pivothigh(high, len, len)
if not na(ph)
    lastHigh := ph
st = ta.supertrend(3, 10)
buy = ta.crossover(close, lastHigh) and close > ta.vwap
plotshape(buy, style=shape.triangleup, location=location.belowbar)
label.new(bar_index, high, "BO")
alertcondition(buy, "Breakout", "Price broke the last pivot high")`
  };
  const FIVERR = '{FIVERR_EA}', UPWORK = '{UPWORK}';
  const ta = document.getElementById('pine'), out = document.getElementById('out');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const tagFor = w => w >= 2 ? '<span class="tag t-hard">Needs care</span>' : (w === 1 ? '<span class="tag t-mid">Hand-coded</span>' : '<span class="tag t-ok">Direct</span>');
  let last = null;
  const render = () => {
    const r = PineCheck.checkPine(ta.value);
    last = r;
    if (!r) {
      out.innerHTML = '<div class="k">Conversion size</div><div class="fig-num">&ndash;</div><p>Paste a Pine Script on the left, or load an example, to see the check.</p>';
      return;
    }
    const pct = Math.min(100, Math.round(r.score / 14 * 100));
    const pk = r.pack;
    const price = pk.to ? `$${pk.price}&ndash;$${pk.to}` : `$${pk.price}${pk.plus ? '+' : ''}`;
    out.innerHTML = `
      <div><div class="k">Conversion size</div><div class="fig-num">${r.level}<small>score ${r.score}</small></div></div>
      <div class="meter" role="img" aria-label="Complexity ${pct} percent"><i style="width:${Math.max(6, pct)}%"></i></div>
      <div class="stats">
        <div class="stat"><b>${r.ver ? 'v' + r.ver : '?'}</b><span>Pine version</span></div>
        <div class="stat"><b>${esc(r.kind)}</b><span>Script type</span></div>
        <div class="stat"><b>${r.lines}</b><span>Code lines</span></div>
        <div class="stat"><b>${r.inputs}</b><span>Inputs</span></div>
      </div>
      <ul class="finds">${r.found.map(f => `<li><b>${esc(f.label)}</b>${tagFor(f.w)}<span class="to">MT5: ${esc(f.mt5)}</span>${f.note ? `<span class="note">${esc(f.note)}</span>` : ''}</li>`).join('') || '<li><b>Only basic logic found</b><span class="tag t-ok">Direct</span></li>'}</ul>
      <p style="margin:0">Usual package: <b>${esc(pk.name)}</b>, from <b>${price}</b> on Fiverr. Final price after the script is reviewed.</p>
      <div class="btns" style="margin-top:0"><button class="btn" type="button" id="copy">Copy summary for your message</button><a class="btn alt" href="${FIVERR}" rel="noopener">Order on Fiverr</a><a class="btn alt" href="${UPWORK}" rel="noopener">Upwork</a></div>
      <p class="k" id="copied" style="margin:0"></p>`;
  };
  out.addEventListener('click', e => {
    if (e.target.id !== 'copy' || !last) return;
    const msg = document.getElementById('copied');
    navigator.clipboard.writeText(PineCheck.summary(last)).then(() => { msg.textContent = 'Copied. Paste it in your Fiverr or Upwork message with the script.'; }, () => { msg.textContent = PineCheck.summary(last); });
  });
  document.querySelectorAll('[data-ex]').forEach(b => b.addEventListener('click', () => { ta.value = EX[b.dataset.ex]; render(); }));
  document.getElementById('clear').addEventListener('click', () => { ta.value = ''; render(); ta.focus(); });
  let t;
  ta.addEventListener('input', () => { clearTimeout(t); t = setTimeout(render, 250); });
  ta.value = EX.strategy;
  render();
}
</script>
