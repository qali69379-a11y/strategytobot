<script src="assets/arb.js"></script>
<script>
{
  const $ = id => document.getElementById(id), out = $('out');
  let mode = 'cross';
  const t = (k, en) => (window.L && L[k]) || en;
  const usd = x => (x < 0 ? '\u2212' : '') + '$' + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = (x, d = 3) => (x < 0 ? '\u2212' : '') + Math.abs(x).toFixed(d) + '%';
  const stat = (v, l) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`;
  const val = ids => Object.fromEntries(ids.map(i => [i, $(i).value === '' ? NaN : +$(i).value]));
  const tag = n => n > 0 ? `<span class="tag t-ok">${t('j_win', 'Profit after costs')}</span>` : `<span class="tag t-hard">${t('j_loss', 'Loss after costs')}</span>`;
  const cost = (gross, costs) => gross > 0 ? `<div><div class="k" style="margin-bottom:6px">${costs >= gross ? t('j_all', 'Costs take the whole gap and more') : t('j_costs', 'Costs take {n}% of the gap').replace('{n}', Math.round(costs / gross * 100))}</div><div class="meter"><i style="width:${Math.min(100, costs / gross * 100)}%"></i></div></div>` : '';
  const sizes = fn => `<div class="scroll"><table style="color:#e9ecf6"><thead><tr><th style="color:#a9b3d6">${t('j_size', 'Trade size')}</th><th class="n" style="color:#a9b3d6">${t('j_after', 'Left after costs')}</th></tr></thead><tbody>${[100, 1000, 5000, 20000].map(s => `<tr><td>$${s.toLocaleString('en-US')}</td><td class="n">${usd(fn(s))}</td></tr>`).join('')}</tbody></table></div>`;
  const empty = `<div class="k">${t('j_after', 'Left after costs')}</div><div class="fig-num">&ndash;</div><p>${t('j_fill', 'Fill in every box with a number to see the result.')}</p>`;
  const render = () => {
    if (mode === 'cross') {
      const v = val(['size', 'buy', 'sell', 'feeA', 'feeB', 'slip', 'xfer']), r = Arb.cross(v);
      if (!r) { out.innerHTML = empty; return; }
      out.innerHTML = `<div class="k">${t('j_left', 'Left after costs, per round')}</div><div class="fig-num">${usd(r.net)}</div><div>${tag(r.net)}</div>
        <div class="stats">${stat(pct(r.gapPct), t('j_gap', 'gap on the screen'))}${stat(pct(r.breakEvenPct), t('j_be', 'gap needed to break even'))}${stat(usd(r.gross), t('j_gross', 'before costs'))}</div>
        ${cost(r.gross, r.costs)}${sizes(s => Arb.cross({ ...v, size: s }).net)}`;
    } else {
      const v = val(['size', 'p1', 'p2', 'p3', 'fee', 'slip3']), q = { ...v, slip: v.slip3 }, r = Arb.tri(q);
      if (!r) { out.innerHTML = empty; return; }
      const b = r[r.best], way = { fwd: 'USDT \u2192 BTC \u2192 ETH \u2192 USDT', rev: 'USDT \u2192 ETH \u2192 BTC \u2192 USDT' }, other = r.best === 'fwd' ? 'rev' : 'fwd';
      out.innerHTML = `<div class="k">${t('j_left3', 'Left after three trades, better direction')}</div><div class="fig-num">${usd(b.net)}</div><div>${tag(b.net)}</div>
        <p style="margin:0" dir="ltr">${way[r.best]}</p>
        <div class="stats">${stat(pct(b.gapPct), t('j_tgap', 'gap in the triangle'))}${stat(pct(r.breakEvenPct), t('j_be', 'gap needed to break even'))}${stat(usd(r[other].net), t('j_other', 'the other way round'))}</div>
        ${cost(b.gross, b.costs)}${sizes(s => Arb.tri({ ...q, size: s })[r.best].net)}`;
    }
  };
  const HINT = { cross: t('j_h1', 'Example prices are filled in; type your own. Keep the transfer cost at 0 if you hold funds on both exchanges and rebalance later.'), tri: t('j_h2', 'Example prices are filled in; type your own. Any three pairs work, as long as the two coins trade against each other.') };
  const set = m => { mode = m; for (const k of ['cross', 'tri']) { $('m-' + k).setAttribute('aria-pressed', k === m); $('box-' + k).hidden = k !== m; } $('hint').textContent = HINT[m]; render(); };
  $('m-cross').addEventListener('click', () => set('cross'));
  $('m-tri').addEventListener('click', () => set('tri'));
  $('f').addEventListener('submit', e => e.preventDefault());
  $('f').addEventListener('input', render);
  set('cross');
}
</script>
