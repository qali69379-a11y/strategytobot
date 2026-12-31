<script>
{
  const $ = id => document.getElementById(id);
  const t = (k, en) => (window.L && L[k]) || en;
  const usd = n => '$' + n.toLocaleString('en-US');
  const want = new URLSearchParams(location.search).get('i');
  if (want && [...$('item').options].some(o => o.value === want)) $('item').value = want;
  const text = o => ['I want to order: ' + o.dataset.en, '', $('det').value.trim() || 'I will send the details in the next message.', '', 'Please confirm the scope, price and delivery time.'].join('\n');
  const render = () => {
    const o = $('item').selectedOptions[0], d = o.dataset, list = +d.list, direct = +d.direct;
    $('dp').textContent = list ? usd(direct) : t('b_q', 'Quote');
    $('mp').textContent = list ? usd(list) : t('b_q', 'Quote');
    $('save').textContent = list ? t('d_save', 'You save {p}').replace('{p}', usd(list - direct)) : '';
    $('mk').textContent = t('p_on', 'On {p}').replace('{p}', d.at);
    $('rent').innerHTML = d.rent ? t('s_mo', '{r} a month').replace('{r}', d.rent) : '';
    $('go').textContent = t('d_buy', 'Open {p}').replace('{p}', d.at); $('go').href = d.url;
    $('msg').textContent = text(o);
    const body = text(o) + (list ? '\n\nDirect price on the site: ' + usd(direct) : '');
    $('mail').href = 'mailto:{EMAIL}?subject=' + encodeURIComponent('Order: ' + d.en) + '&body=' + encodeURIComponent(body);
    $('said').textContent = '';
  };
  $('f').addEventListener('submit', e => e.preventDefault());
  $('f').addEventListener('input', render);
  $('chat').addEventListener('click', () => {
    const o = $('item').selectedOptions[0], full = text(o) + (+o.dataset.list ? '\n\nDirect price on the site: ' + usd(+o.dataset.direct) : '');
    if (window.BotradaChat) BotradaChat.open(full); else location.href = $('mail').href;
  });
  $('copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('msg').textContent); $('said').textContent = t('b_ok', 'Copied. Paste it into an email or a Fiverr message.'); }
    catch { const r = document.createRange(); r.selectNodeContents($('msg')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); $('said').textContent = t('b_sel', 'Selected. Copy it, then paste it into an email or a Fiverr message.'); }
  });
  render();
}
</script>
