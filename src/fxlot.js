<script src="assets/fx.js"></script>
<script>
{
  const $ = id => document.getElementById(id);
  const out = $('out');
  let mode = 'pct';
  const money = x => '$' + Number(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  $('pair').innerHTML = FX.PAIRS.map(p => `<option value="${p.s}">${p.s}</option>`).join('');
  const setRateBox = () => {
    const n = FX.needs($('pair').value);
    $('rate-box').hidden = !n;
    if (n) {
      $('rate-label').textContent = (n.self ? 'Current ' : '') + n.pair + ' price';
      $('rate').value = n.eg;
      $('rate-note').textContent = n.self ? 'Needed because the pip is worth a different amount in dollars at each price. Example value; type today\'s price.' : 'Needed to turn the pip value into dollars. Example value; type today\'s ' + n.pair + ' price.';
    }
  };
  const setMode = m => { mode = m; $('m-pct').setAttribute('aria-pressed', m === 'pct'); $('m-usd').setAttribute('aria-pressed', m === 'usd'); render(); };
  $('m-pct').addEventListener('click', () => setMode('pct'));
  $('m-usd').addEventListener('click', () => setMode('usd'));
  $('f').addEventListener('submit', e => e.preventDefault());
  const render = () => {
    const sym = $('pair').value;
    const o = { sym, rate: $('rate').value, mode, balance: $('bal').value, risk: $('risk').value, slPips: $('sl').value };
    const r = FX.lotSize(o);
    if (!r) { out.innerHTML = '<div class="k">Lot size</div><div class="fig-num">&ndash;</div><p>Fill in balance, risk, stop loss and, if shown, the price.</p>'; return; }
    const rows = [5, 10, 15, 20, 30, 50, 80, 100].map(p => {
      const x = FX.lotSize(Object.assign({}, o, { slPips: p }));
      return `<tr><td style="border-color:rgba(255,255,255,.1)">${p} pips</td><td class="n" style="border-color:rgba(255,255,255,.1)">${x && !x.tooSmall ? x.lots.toFixed(2) : 'too small'}</td></tr>`;
    }).join('');
    out.innerHTML = `
      <div><div class="k">Lot size for ${sym}</div><div class="fig-num">${r.tooSmall ? '0.00' : r.lots.toFixed(2)}<small>lots</small></div>
      <p style="margin:8px 0 0">You lose <b>${money(r.tooSmall ? 0 : r.actual)}</b> if the stop is hit (planned ${money(r.riskUsd)})</p></div>
      ${r.tooSmall ? `<p style="margin:0;color:#ffb54a"><b>Too small for this stop.</b> Even 0.01 lot would risk ${money(r.minRisk)}. Use a closer stop, a bigger risk, or skip the trade.</p>` : ''}
      <div class="stats">
        <div class="stat"><b>${money(r.pv)}</b><span>Pip value, 1.00 lot</span></div>
        <div class="stat"><b>${money(r.pv / 100)}</b><span>Pip value, 0.01 lot</span></div>
        <div class="stat"><b>${r.tooSmall ? '&ndash;' : money(r.perPipAtLot)}</b><span>Per pip at your lot</span></div>
      </div>
      <div><div class="k" style="margin-bottom:6px">Same risk, other stop sizes</div>
      <div class="scroll"><table style="color:#e9ecf6"><thead><tr><th style="color:#a9b3d6">Stop loss</th><th class="n" style="color:#a9b3d6">Lots</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  };
  $('pair').addEventListener('change', () => { setRateBox(); render(); });
  let t;
  ['bal', 'risk', 'sl', 'rate'].forEach(id => $(id).addEventListener('input', () => { clearTimeout(t); t = setTimeout(render, 120); }));
  setRateBox();
  render();
}
</script>
