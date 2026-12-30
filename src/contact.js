<script>
{
  // the number is stored backwards, so that programs collecting numbers from pages do not pick it up
  const wa = document.getElementById('wa');
  wa.href = 'https://wa.me/' + [...wa.dataset.n].reverse().join('') + '?text=' + encodeURIComponent('Hello, I have a question about a trading bot.');
}
document.getElementById('cp').addEventListener('click', async e => {
  const b = e.currentTarget, said = document.getElementById('said');
  try { await navigator.clipboard.writeText(b.dataset.a); said.textContent = b.dataset.ok; }
  catch { const r = document.createRange(); r.selectNodeContents(document.querySelector('.mailto a')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
});
</script>