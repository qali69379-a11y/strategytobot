<script src="assets/fx.js"></script>
<script>
{
  const $ = id => document.getElementById(id);
  const out = $('out');
  const money = (x, d = 2) => '$' + Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  $('pair').innerHTML = FX.PAIRS.map(p => `<option value="${p.s}">${p.s}</option>`).join('');
  const setRateBox = () => {
    const n = FX.needs($('pair').value);
    $('rate-box').hidden = !n;
    if (n) { $('rate-label').textContent = n.pair + ' price (today)'; $('rate').value = n.eg; }
  };
  $('f').addEventListener('submit', e => e.preventDefault());
  const render = () => {
    const sym = $('pair').value, lots = +$('lots').value, pips = +$('pips').value;
    const pv = FX.pipValue(sym, $('rate').value);
    if (!pv || !(lots > 0)) { out.innerHTML = '<div class="k">Pip value</div><div class="fig-num">&ndash;</div><p>Fill in the lot size and, if shown, today\'s price.</p>'; return; }
    const one = pv * lots;
    const sizes = [[1, 'Standard lot (1.00)'], [0.1, 'Mini lot (0.10)'], [0.01, 'Micro lot (0.01)']];
    out.innerHTML = `
      <div><div class="k">1 pip on ${lots} lot ${sym}</div><div class="fig-num">${money(one, one < 1 ? 3 : 2)}</div>
      <p style="margin:8px 0 0">${pips > 0 ? `A ${pips} pip move is worth <b>${money(one * pips)}</b>.` : ''} Pip size on this pair: ${FX.pipSize(FX.find(sym))}</p></div>
      <div class="scroll"><table style="color:#e9ecf6"><thead><tr><th style="color:#a9b3d6">Lot</th><th class="n" style="color:#a9b3d6">1 pip</th><th class="n" style="color:#a9b3d6">${pips > 0 ? pips : 10} pips</th></tr></thead><tbody>
      ${sizes.map(s => `<tr><td style="border-color:rgba(255,255,255,.1)">${s[1]}</td><td class="n" style="border-color:rgba(255,255,255,.1)">${money(pv * s[0], s[0] < 0.1 ? 3 : 2)}</td><td class="n" style="border-color:rgba(255,255,255,.1)">${money(pv * s[0] * (pips > 0 ? pips : 10))}</td></tr>`).join('')}
      </tbody></table></div>`;
  };
  $('pair').addEventListener('change', () => { setRateBox(); render(); });
  let t;
  ['lots', 'pips', 'rate'].forEach(id => $(id).addEventListener('input', () => { clearTimeout(t); t = setTimeout(render, 120); }));
  setRateBox();
  render();
}
</script>
