<script src="assets/signal.js"></script>
<script>
{
  const PRESETS = [
    ['Gold buy zone', 'XAUUSD BUY NOW 4150 - 4147\nSL 4142\nTP1 4155\nTP2 4160\nTP3 OPEN'],
    ['Sell limit', 'GOLD SELL LIMIT @ 4168.5\nStop loss: 4176\nTake profit 1: 4160\nTake profit 2: 4152'],
    ['One-line forex', 'EURUSD long 1.0842 sl 1.0815 tp 1.0880 tp 1.0910'],
    ['Follow-up', 'Move SL to breakeven on XAUUSD, TP1 hit']
  ];
  const FIVERR = '{FIVERR_EA}', UPWORK = '{UPWORK}';
  const ta = document.getElementById('sig'), sfx = document.getElementById('suffix'), lots = document.getElementById('lots'), out = document.getElementById('out');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  document.getElementById('presets').innerHTML = PRESETS.map((p, i) => `<button class="chip" type="button" data-i="${i}">${esc(p[0])}</button>`).join('');
  document.getElementById('presets').addEventListener('click', e => { const i = e.target.dataset.i; if (i != null) { ta.value = PRESETS[i][1]; render(); } });
  let json = '';
  const render = () => {
    const s = SignalParse.parseSignal(ta.value, sfx.value.trim());
    if (!s) { out.innerHTML = '<div class="k">Copier verdict</div><div class="fig-num">&ndash;</div><p>Paste a signal on the left, or pick an example.</p>'; json = ''; return; }
    const verdict = s.manage ? 'Follow-up' : (s.ready ? 'Ready' : 'Unclear');
    const tag = s.manage ? '<span class="tag t-mid">Needs trade linking</span>' : (s.ready ? '<span class="tag t-ok">Most copiers can read this</span>' : '<span class="tag t-hard">Needs a custom parser</span>');
    const side = s.action ? `<b class="${s.action === 'BUY' ? 'buyc' : ''}" style="color:${s.action === 'BUY' ? '#3fd99a' : '#ff8f9b'}">${s.action}</b>` : '<b>?</b>';
    const entry = s.entry ? s.entry.join(' &ndash; ') : 'market';
    const lot = +lots.value || 0.01;
    const maxRR = Math.max(1, ...s.rr);
    const rrRows = s.tp.map((x, k) => `<li><b>TP${k + 1} &middot; ${x}</b><span class="to">${s.rr[k] != null ? s.rr[k] + 'R' : ''}</span>${s.rr[k] != null ? `<span class="note"><span class="meter" style="display:block"><i style="width:${Math.round(s.rr[k] / maxRR * 100)}%;background:#3fd99a"></i></span></span>` : ''}</li>`).join('') + (s.tpOpen ? '<li><b>Last TP left open</b><span class="to">runner</span></li>' : '');
    json = SignalParse.toJSON(s);
    out.innerHTML = `
      <div><div class="k">Copier verdict</div><div class="fig-num">${verdict}</div><div style="margin-top:8px">${tag}</div></div>
      ${s.manage ? '' : `<div class="stats">
        <div class="stat">${side}<span>${esc(s.brokerSymbol || 'no symbol')}</span></div>
        <div class="stat"><b>${esc(s.type || '?')}</b><span>Order type</span></div>
        <div class="stat"><b>${entry}</b><span>Entry</span></div>
        <div class="stat"><b>${s.sl != null ? s.sl : 'none'}</b><span>Stop loss${s.risk ? ' &middot; ' + s.risk + ' away' : ''}</span></div>
      </div>
      <ul class="finds">${rrRows || '<li><b>No take profit read</b></li>'}</ul>
      <p style="margin:0" class="k">${s.tp.length > 1 ? `With ${lot} lots per signal, a copier opens ${s.tp.length + (s.tpOpen ? 1 : 0)} positions of ${lot} or splits ${lot} between targets, as you choose.` : `Opens ${lot} lots per signal.`}</p>`}
      ${s.issues.length || s.notes.length ? `<ul class="finds">${s.issues.map(x => `<li><span class="note" style="color:#ffb4bd">${esc(x)}</span></li>`).join('')}${s.notes.map(x => `<li><span class="note">${esc(x)}</span></li>`).join('')}</ul>` : ''}
      ${s.manage ? '' : `<div><div class="k" style="margin-bottom:6px">What the EA receives</div><pre>${esc(json)}</pre></div>`}
      <div class="btns" style="margin-top:0">${s.manage ? '' : '<button class="btn" type="button" id="copy">Copy JSON</button>'}<a class="btn alt" href="${FIVERR}" rel="noopener">Build my copier on Fiverr</a><a class="btn alt" href="${UPWORK}" rel="noopener">Upwork</a></div>
      <p class="k" id="copied" style="margin:0"></p>`;
  };
  out.addEventListener('click', e => {
    if (e.target.id !== 'copy' || !json) return;
    const m = document.getElementById('copied');
    navigator.clipboard.writeText(json).then(() => { m.textContent = 'Copied.'; }, () => { m.textContent = 'Copy was blocked; select the text above instead.'; });
  });
  let t;
  [ta, sfx, lots].forEach(el => el.addEventListener('input', () => { clearTimeout(t); t = setTimeout(render, 200); }));
  ta.value = PRESETS[0][1];
  render();
}
</script>
