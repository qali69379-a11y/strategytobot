/* Offers the page in the visitor's own language. It never redirects: search engines and visitors can always read every version. */
(function () {
  var box = document.getElementById('langs');
  if (!box) return;
  var KEY = 'stb-lang', cur = document.documentElement.lang, links = box.querySelectorAll('a[data-lang]');
  function save(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  function saved() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  box.addEventListener('click', function (e) { var a = e.target.closest('a[data-lang]'); if (a) save(a.dataset.lang); });
  if (box.hasAttribute('data-off')) return;
  function link(code) { for (var i = 0; i < links.length; i++) if (links[i].dataset.lang === code) return links[i]; return null; }
  var want = saved();
  if (!want) {
    var prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en'];
    for (var i = 0; i < prefs.length && !want; i++) {
      var code = String(prefs[i]).toLowerCase().split('-')[0];
      if (code === 'in') code = 'id';
      if (link(code)) want = code;
    }
  }
  if (!want || want === cur || !link(want)) return;
  var a = link(want), bar = document.createElement('div'), text = document.createElement('span'), go = document.createElement('a'), no = document.createElement('button');
  bar.className = 'langbar'; bar.lang = want; bar.dir = a.dir;
  text.textContent = a.dataset.bar;
  go.href = a.getAttribute('href'); go.textContent = a.dataset.go; go.addEventListener('click', function () { save(want); });
  no.type = 'button'; no.textContent = '\u00d7'; no.setAttribute('aria-label', 'Close');
  no.addEventListener('click', function () { save(cur); bar.remove(); });
  bar.append(text, go, no);
  document.body.insertBefore(bar, document.body.firstChild);
})();
