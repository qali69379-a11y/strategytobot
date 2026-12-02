<script>
{
  const $ = id => document.getElementById(id);
  const out = $('out');
  let cur = 'usd';
  const fmt = (x, d) => Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const show = usd => cur === 'usc' ? fmt(usd * 100, usd * 100 < 1 ? 3 : 2) + ' USC' : '$' + fmt(usd, usd < 1 ? 3 : 2);
  const setCur = c => { cur = c; $('a-usd').setAttribute('aria-pressed', c === 'usd'); $('a-usc').setAttribute('aria-pressed', c === 'usc'); render(); };
  $('a-usd').addEventListener('click', () => setCur('usd'));
  $('a-usc').addEventListener('click', () => setCur('usc'));
  $('f').addEventListener('submit', e => e.preventDefault());
  const render = () => {
    const cs = +$('cs').value, dg = +$('dg').value, lots = +$('lots').value;
    if (!(cs > 0) || !(lots > 0)) { out.innerHTML = '<div class="k">Value of a $1 move</div><div class="fig-num">&ndash;</div><p>Fill in the contract size and lot size.</p>'; return; }
    const point = Math.pow(10, -dg);
    const perDollar = cs * lots;
    const perPoint = perDollar * point;
    out.innerHTML = `
      <div><div class="k">Gold moves $1 on ${lots} lot</div><div class="fig-num">${show(perDollar)}</div>
      <p style="margin:8px 0 0">${fmt(lots * cs, 2)} ounces of gold. 1 point is ${point} in price.</p></div>
      <div class="stats">
        <div class="stat"><b>${show(perPoint)}</b><span>1 point</span></div>
        <div class="stat"><b>${show(perPoint * 100)}</b><span>100 points</span></div>
        <div class="stat"><b>${show(perPoint * 500)}</b><span>500 points</span></div>
        <div class="stat"><b>${show(perDollar * 10)}</b><span>$10 move</span></div>
      </div>
      <p class="k" style="margin:0">So a 500 point stop on this symbol is a ${fmt(500 * point, dg === 2 ? 2 : 2)} dollar move in the gold price.</p>`;
  };
  let t;
  ['cs', 'lots'].forEach(id => $(id).addEventListener('input', () => { clearTimeout(t); t = setTimeout(render, 120); }));
  $('dg').addEventListener('change', render);
  render();
}
</script>
