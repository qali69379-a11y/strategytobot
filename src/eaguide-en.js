<script>
{
  const $ = id => document.getElementById(id);
  const ids = ['sym', 'tf', 'buy', 'sell', 'sl', 'tp', 'lot', 'hours', 'extra'];
  const render = () => {
    const v = {};
    ids.forEach(id => { v[id] = $(id).value.trim(); });
    $('msg').textContent =
`I need a custom MT5 Expert Advisor with these rules:

Symbol: ${v.sym || '-'}
Timeframe: ${v.tf}
Buy when: ${v.buy || '-'}
Sell when: ${v.sell || '-'}
Stop loss: ${v.sl || '-'}
Take profit: ${v.tp || '-'}
Lot size: ${v.lot || '-'}
Trading hours: ${v.hours || '-'}
Extra: ${v.extra || '-'}

Please confirm the scope, price and delivery time. I need the full .mq5 source code.`;
  };
  $('f').addEventListener('input', render);
  $('f').addEventListener('submit', e => e.preventDefault());
  $('copy').addEventListener('click', () => {
    navigator.clipboard.writeText($('msg').textContent).then(() => { $('copied').textContent = 'Copied. Paste it in your Fiverr or Upwork message.'; }, () => { $('copied').textContent = 'Copy failed. Select the text above and copy it.'; });
  });
  render();
}
</script>
