<script>
document.getElementById('cp').addEventListener('click', async e => {
  const b = e.currentTarget, said = document.getElementById('said');
  try { await navigator.clipboard.writeText(b.dataset.a); said.textContent = b.dataset.ok; }
  catch { const r = document.createRange(); r.selectNodeContents(document.querySelector('.mailto a')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
});
</script>