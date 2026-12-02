<script src="assets/alert.js"></script>
<script>
{
  const $ = id => document.getElementById(id);
  const st = { symbolMode: 'chart', actionMode: 'strategy', volMode: 'lots' };
  const render = () => {
    const am = st.actionMode;
    $('json').textContent = AlertBuild.buildAlert({
      pass: $('pass').value.trim(), symbolMode: st.symbolMode, symbol: $('sym').value.trim().toUpperCase(), suffix: $('suffix').value.trim(),
      actionMode: am === 'strategy' ? 'strategy' : 'fixed', action: am, volMode: st.volMode, vol: $('vol').value,
      sl: $('slp').value, tp: $('tpp').value, comment: $('comment').value.trim()
    });
    $('sym').disabled = st.symbolMode !== 'fixed';
    $('vol').disabled = st.volMode === 'strategy';
  };
  document.querySelectorAll('.seg[data-k]').forEach(seg => seg.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    st[seg.dataset.k] = b.dataset.v;
    seg.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    if (seg.dataset.k === 'volMode') $('vol').value = b.dataset.v === 'risk' ? 1 : 0.01;
    render();
  }));
  $('f').addEventListener('input', render);
  $('f').addEventListener('submit', e => e.preventDefault());
  $('copy').addEventListener('click', () => {
    navigator.clipboard.writeText($('json').textContent).then(() => { $('copied').textContent = 'Copied.'; }, () => { $('copied').textContent = 'Copy was blocked; select the text above instead.'; });
  });
  render();
}
</script>
