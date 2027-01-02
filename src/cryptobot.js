<script>
{
  const $ = id => document.getElementById(id);
  const t = (k, en) => (window.L && L[k]) || en;
  const T = {
    tri: ['{D100}', t('b_i1', 'Triangular arbitrage on one exchange, testnet mode, kill switch, full source code.')],
    cross: ['{D300}', t('b_i2', 'Two exchanges, automatic orders, daily loss limit, Telegram alerts, full source code.')],
    full: ['{D700}', t('b_i3', 'Up to three exchanges, cross-exchange and triangular, dashboard, risk controls, setup support.')],
    own: [t('b_q', 'Quote'), t('b_i4', 'Priced after I read your rules. You see the price before you order.')]
  };
  const EX = ['Binance', 'OKX', 'Bybit', 'Other'], on = new Set(['Binance']);
  $('ex').innerHTML = EX.map(e => `<button class="chip" type="button" data-e="${e}">${e === 'Other' ? t('b_oth', e) : e}</button>`).join('');
  const en = id => { const o = $(id).selectedOptions[0]; return o.dataset.en || o.textContent; };
  const text = () => {
    const rules = $('rules').value.trim(), pairs = $('pairs').value.trim();
    return ['I need a crypto trading bot.', '', 'Type: ' + en('type'), 'Exchanges: ' + ([...on].join(', ') || 'not decided'),
      'Pairs: ' + (pairs || 'not decided'), 'Runs on: ' + en('run'), '', 'My rules: ' + (rules || 'I will explain them in chat.'), '', 'Please tell me the scope, price and delivery time.'].join('\n');
  };
  const render = () => {
    const [p, inc] = T[$('type').value];
    const at = {tri: '$100', cross: '$300', full: '$700'}[$('type').value];
    $('price').textContent = p; $('inc').textContent = inc; $('msg').textContent = text();
    $('fp').textContent = at ? t('p_on', 'On {p}').replace('{p}', 'Fiverr') + ': ' + at : '';
    $('mail').href = 'mailto:{EMAIL}?subject=' + encodeURIComponent('Order: crypto trading bot') + '&body=' + encodeURIComponent(text() + (at ? '\n\nDirect price on the site: ' + p : ''));
    for (const b of $('ex').children) { const s = on.has(b.dataset.e); b.setAttribute('aria-pressed', s); b.style.cssText = s ? 'background:var(--co);border-color:var(--co);color:var(--bg)' : ''; }
    $('said').textContent = '';
  };
  $('ex').addEventListener('click', e => { const k = e.target.dataset.e; if (!k) return; on.has(k) ? on.delete(k) : on.add(k); render(); });
  $('f').addEventListener('submit', e => e.preventDefault());
  $('f').addEventListener('input', render);
  $('chat').addEventListener('click', () => {
    const p = $('fp').textContent ? '\n\nDirect price on the site: ' + $('price').textContent : '';
    if (window.BotradaChat) BotradaChat.open(text() + p); else location.href = $('mail').href;
  });
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(text()); $('said').textContent = t('b_ok', 'Copied. Paste it into an email or a Fiverr message.'); }
    catch { const r = document.createRange(); r.selectNodeContents($('msg')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); $('said').textContent = t('b_sel', 'Selected. Copy it, then paste it into an email or a Fiverr message.'); }
  });
  render();
}
</script>
