<script src="assets/lot.js"></script>
<script>
{
  const $ = id => document.getElementById(id);
  const out = $('out');
  let mode = 'pct';
  const money = x => '$' + Number(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const setMode = m => { mode = m; $('m-pct').setAttribute('aria-pressed', m === 'pct'); $('m-usd').setAttribute('aria-pressed', m === 'usd'); render(); };
  $('m-pct').addEventListener('click', () => setMode('pct'));
  $('m-usd').addEventListener('click', () => setMode('usd'));
  $('f').addEventListener('submit', e => e.preventDefault());
  const render = () => {
    const o = { balance: $('bal').value, mode, risk: $('risk').value, entry: $('entry').value, sl: $('sl').value, contract: $('cs').value, step: 0.01, minLot: 0.01, rr: $('rr').value };
    const r = LotCalc.lotSize(o);
    if (!r) { out.innerHTML = '<div class="k">Lot size</div><div class="fig-num">&ndash;</div><p>Fill in balance, risk, entry and a stop loss different from the entry.</p>'; return; }
    const tbl = LotCalc.table(o, [1, 2, 3, 5, 8, 10, 15, 20]);
    const sideCol = r.dir === 'BUY' ? '#3fd99a' : '#ff8f9b';
    out.innerHTML = `
      <div><div class="k">Lot size</div><div class="fig-num">${r.tooSmall ? '0.00' : r.lots.toFixed(2)}<small>lots</small></div>
      <p style="margin:8px 0 0"><b style="color:${sideCol}">${r.dir === 'BUY' ? 'Buy' : 'Sell'}</b> &middot; you lose <b>${money(r.tooSmall ? 0 : r.actualRisk)}</b> if the stop is hit (planned ${money(r.riskUsd)})</p></div>
      ${r.tooSmall ? `<p style="margin:0;color:#ffb54a"><b>Too small for this stop.</b> Even 0.01 lot would risk ${money(r.minLotRisk)}. Use a closer stop, a bigger risk, or skip the trade.</p>` : ''}
      <div class="stats">
        <div class="stat"><b>${money(r.dist)}</b><span>Stop distance</span></div>
        <div class="stat"><b>${money(r.perMicro)}</b><span>Per $1 move, 0.01 lot</span></div>
        <div class="stat"><b>${r.tp != null ? r.tp.toFixed(2) : '&ndash;'}</b><span>Take profit</span></div>
        <div class="stat"><b>${r.reward != null && !r.tooSmall ? money(r.reward) : '&ndash;'}</b><span>Profit at TP</span></div>
      </div>
      <div><div class="k" style="margin-bottom:6px">Same risk, other stop sizes</div>
      <div class="scroll"><table style="color:#e9ecf6"><thead><tr><th style="color:#a9b3d6">Stop distance</th><th class="n" style="color:#a9b3d6">Lots</th></tr></thead><tbody>
      ${tbl.map(x => `<tr><td style="border-color:rgba(255,255,255,.1)">${money(x.dist)}</td><td class="n" style="border-color:rgba(255,255,255,.1)">${x.tooSmall ? 'too small' : x.lots.toFixed(2)}</td></tr>`).join('')}
      </tbody></table></div></div>`;
  };
  let t;
  ['bal', 'risk', 'entry', 'sl', 'rr', 'cs'].forEach(id => $(id).addEventListener('input', () => { clearTimeout(t); t = setTimeout(render, 120); }));
  render();
}
</script>
