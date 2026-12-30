/* The assistant in the corner. The button is a plain link to the contact page, so it also works without this script. */
(function () {
  var T = window.BC, btn = document.getElementById('ask');
  if (!T || !btn || !window.fetch) return;
  var KEY = 'botrada-chat', log = [], box, list, input, send, busy = false;
  try { log = JSON.parse(sessionStorage.getItem(KEY)) || []; } catch (e) {}
  function keep() { try { sessionStorage.setItem(KEY, JSON.stringify(log.slice(-20))); } catch (e) {} }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; }
  function whatsapp() {
    var last = log.filter(function (m) { return m.role === 'user'; }).slice(-1)[0];
    return 'https://wa.me/' + T.n.split('').reverse().join('') + '?text=' + encodeURIComponent(last ? last.content.slice(0, 300) : 'Hello, I have a question about a trading bot.');
  }
  // text only; addresses on this site become links
  function put(node, text) {
    text.split(/(https:\/\/(?:www\.)?(?:botrada\.com|mql5\.com|fiverr\.com)[^\s,;)]*[^\s,;).!?])/).forEach(function (part, i) {
      if (i % 2) { var a = el('a', '', part.replace(/^https:\/\/(www\.)?/, '')); a.href = part; a.dir = 'ltr'; node.appendChild(a); }
      else if (part) node.appendChild(document.createTextNode(part));
    });
  }
  function add(role, text) {
    var n = el('div', 'msg ' + role); n.dir = 'auto'; put(n, text); list.appendChild(n); list.scrollTop = list.scrollHeight; return n;
  }
  function ask(text) {
    text = text.trim().slice(0, 600);
    if (!text || busy) return;
    busy = true; send.disabled = true; input.value = '';
    var chips = box.querySelector('.chips'); if (chips) chips.remove();
    log.push({ role: 'user', content: text }); keep(); add('user', text); wa.href = whatsapp();
    var wait = el('div', 'msg assistant wait'); wait.setAttribute('aria-label', T.wait); wait.innerHTML = '<i></i><i></i><i></i>'; list.appendChild(wait); list.scrollTop = list.scrollHeight;
    var stop = window.AbortController ? new AbortController() : null, timer = setTimeout(function () { if (stop) stop.abort(); }, 40000);
    fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: log.slice(-8) }), signal: stop ? stop.signal : undefined })
      .then(function (r) { return r.json().then(function (d) { return d.text ? d : { fail: r.status === 429 ? T.slow : T.err }; }); })
      .catch(function () { return { fail: T.err }; })
      .then(function (d) {
        clearTimeout(timer); wait.remove(); busy = false; send.disabled = false;
        if (d.text) { log.push({ role: 'assistant', content: d.text }); keep(); add('assistant', d.text); }
        else { log.pop(); keep(); add('assistant fail', d.fail); }
        if (window.goatcounter && goatcounter.count) goatcounter.count({ path: d.text ? 'chat-answer' : 'chat-failed', title: 'Assistant', event: true });
        ready();
      });
  }
  var wa, mouse = window.matchMedia && matchMedia('(hover:hover)').matches;
  function ready() { if (mouse) input.focus({ preventScroll: true }); }   // on a phone the keyboard would cover the chat
  function build() {
    box = el('section', 'chat'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', T.h);
    var top = el('header'), name = el('div'); name.appendChild(el('b', '', T.h)); name.appendChild(el('span', '', T.ai));
    var x = el('button', 'x', '\u00d7'); x.type = 'button'; x.setAttribute('aria-label', T.close); x.onclick = close;
    top.appendChild(name); top.appendChild(x);
    list = el('div', 'log'); list.setAttribute('role', 'log'); list.setAttribute('aria-live', 'polite'); list.tabIndex = 0;
    var form = el('form'); input = el('textarea'); input.rows = 1; input.maxLength = 600; input.placeholder = T.ph; input.setAttribute('aria-label', T.ph); input.dir = 'auto';
    send = el('button', 'btn', T.send); send.type = 'submit';
    form.appendChild(input); form.appendChild(send);
    form.onsubmit = function (e) { e.preventDefault(); ask(input.value); };
    input.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(input.value); } };
    var foot = el('footer'); wa = el('a', 'btn wa', T.wa); wa.href = whatsapp(); wa.target = '_blank'; wa.rel = 'noopener nofollow';
    var more = el('a', '', T.more); more.href = btn.getAttribute('href');
    foot.appendChild(wa); foot.appendChild(more); foot.appendChild(el('p', '', T.priv));
    box.appendChild(top); box.appendChild(list); box.appendChild(form); box.appendChild(foot); document.body.appendChild(box);
    add('assistant', T.hi);
    log.forEach(function (m) { add(m.role, m.content); });
    if (!log.length) {
      var chips = el('div', 'chips');
      [T.q1, T.q2, T.q3].forEach(function (q) { var c = el('button', '', q); c.type = 'button'; c.onclick = function () { ask(q); }; chips.appendChild(c); });
      list.appendChild(chips);
    }
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  }
  function open() { if (!box) build(); box.hidden = false; btn.setAttribute('aria-expanded', 'true'); btn.classList.add('off'); list.scrollTop = list.scrollHeight; if (mouse) input.focus({ preventScroll: true }); else box.querySelector('.x').focus({ preventScroll: true }); }
  function close() { box.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.classList.remove('off'); btn.focus({ preventScroll: true }); }
  btn.setAttribute('role', 'button'); btn.setAttribute('aria-expanded', 'false');
  btn.addEventListener('click', function (e) { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); open(); });
  btn.addEventListener('keydown', function (e) { if (e.key === ' ') { e.preventDefault(); open(); } });
})();
