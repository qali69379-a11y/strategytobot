/* The chat with Qadir in the corner of every page. The button is a plain link to the contact page, so it also works without this script.
   Messages are kept by worker/desk.js. Other parts of a page open the chat with BotradaChat.open('text for the box'). */
(function () {
  const T = window.BC, btn = document.getElementById('ask');
  if (!T || !btn || !window.fetch) return;
  const lang = document.documentElement.lang || 'en', mouse = window.matchMedia && matchMedia('(hover:hover)').matches;
  const API = '/api/talk', MAX = 10 * 1048576;
  let box, list, input, send, stat, dots, tail, note, conv = null, online = false, key = '', loaded = null, ws = null, tries = 0, poll = 0, lastDay = '', seenBy = 0, top = 0, typed = 0, read = 0, thinking = false;
  const nodes = new Map(), offers = new Map();
  const mem = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const say = (t, v) => t.replace(/\{(\w)\}/g, (m, k) => k in v ? v[k] : m);
  const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(36)).join('').slice(0, 16);
  const usd = c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 });
  const clock = t => new Date(t).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
  const count = p => { if (window.goatcounter && goatcounter.count) goatcounter.count({ path: p, title: 'Chat', event: true }); };
  const visible = () => box && !box.hidden && document.visibilityState === 'visible';

  function call(path, body, raw) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), raw ? 120000 : 45000);
    return fetch(API + path, body === undefined ? { signal: stop.signal } : { method: 'POST', signal: stop.signal, body: raw ? body : JSON.stringify(body), headers: { 'content-type': raw ? 'application/octet-stream' : 'application/json' } })
      .then(r => r.json().then(d => { if (!r.ok) throw Object.assign(new Error(d.error || 'busy'), { status: r.status }); return d; }))
      .finally(() => clearTimeout(timer));
  }
  const why = e => ({ slow: T.slow, big: T.big, full: T.big, type: T.type, email: T.bad })[e.message] || T.err;

  // text only; web addresses become links
  function put(node, text) {
    text.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'])/).forEach((part, i) => {
      if (i % 2) { const a = el('a', '', part.replace(/^https?:\/\/(www\.)?/, '')); a.href = part; a.dir = 'ltr'; a.rel = 'noopener nofollow ugc'; if (!/^https:\/\/www\.botrada\.com/.test(part)) a.target = '_blank'; node.appendChild(a); }
      else if (part) node.appendChild(document.createTextNode(part));
    });
  }
  const size = n => n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  function fileView(f) {
    const a = el('a', f.type ? 'pic' : 'doc'); a.href = API + '/file/' + f.id; a.target = '_blank'; a.rel = 'noopener';
    if (f.type) { const i = el('img'); i.src = a.href; i.alt = f.name; i.loading = 'lazy'; i.onload = down; a.appendChild(i); }
    else { a.appendChild(el('b', '', f.name)); a.appendChild(el('span', '', size(f.size))); a.dir = 'ltr'; }
    return a;
  }

  // ---- the offer card ----
  function offerView(o) {
    const n = el('div', 'deal'), first = o.half ? Math.ceil(o.price / 200) * 100 : o.price, rest = o.price - first;
    const row = (cls, t) => { const p = el('p', cls, t); n.appendChild(p); return p; };
    row('k', T.o); row('t', o.title).dir = 'auto'; row('p', usd(o.price)).dir = 'ltr';
    row('s', say(T.o_d, { n: o.days })); if (o.half) row('s', say(T.o_h, { a: usd(first), b: usd(rest) }));
    const acts = el('div', 'acts');
    const act = (text, what, alt) => { const b = el('button', 'btn' + (alt ? ' alt' : ''), text); b.type = 'button'; b.onclick = () => { b.disabled = true; call('/offer', { id: o.id, act: what }).then(d => { drawOffer(d.o); count('offer-' + what); }).catch(e => { b.disabled = false; tell(why(e)); sync(); }); }; acts.appendChild(b); };
    const pay = (link, sum) => {
      if (!link) return row('s', T.o_w);
      const a = el('a', 'btn', say(T.o_p, { p: usd(sum) })); a.href = link; a.target = '_blank'; a.rel = 'noopener nofollow'; a.onclick = () => count('offer-pay'); acts.appendChild(a); act(T.o_i, 'paid', true);
      row('s', say(T.o_s, { s: new URL(link).hostname.replace(/^www\./, '') }));
    };
    if (o.state === 'sent') { act(T.o_a, 'accept'); act(T.o_n, 'decline', true); }
    else if (o.state === 'accepted') pay(o.link, first);
    else if (o.state === 'claimed' || o.state === 'claimed2') row('m', T.o_c);
    else if (o.state === 'paid') row('m ok', say(T.o_g, { d: new Date(o.due).toLocaleDateString(lang, { day: 'numeric', month: 'long' }) }));
    else if (o.state === 'delivered') { row('m ok', T.o_v); if (o.half) pay(o.link2, rest); else act(T.o_y, 'ok'); }
    else row(o.state === 'done' ? 'm ok' : 'm', o.state === 'done' ? T.o_e : T.o_x);
    if (acts.childNodes.length) n.appendChild(acts);
    return n;
  }
  function drawOffer(o) { const old = offers.get(o.id); if (!old) return; const n = offerView(o); old.replaceWith(n); offers.set(o.id, n); down(); }

  // ---- messages ----
  const down = () => { if (list) list.scrollTop = list.scrollHeight; };
  function bubble(m) {
    const n = el('div', 'msg ' + ({ v: 'user', q: 'assistant', a: 'assistant' })[m.w]);
    if (m.w === 'a') n.appendChild(el('span', 'by', T.bot));
    if (m.x) { const t = el('div'); t.dir = 'auto'; put(t, m.x); n.appendChild(t); }
    if (m.f) n.appendChild(m.f.id ? fileView(m.f) : el('div', '', m.f.name));
    if (m.o) { const d = offerView(m.o); offers.set(m.o.id, d); n.appendChild(d); n.classList.add('wide'); }
    n.appendChild(el('time', '', clock(m.t))); if (m.z) n.appendChild(el('span', 'tick', T.tr));
    return n;
  }
  function draw(m) {
    if (nodes.has(m.i)) return;
    const n = bubble(m), day = new Date(m.t).toDateString(), waiting = m.k && nodes.get(m.k);
    if (waiting) { waiting.replaceWith(n); nodes.delete(m.k); }
    else {
      if (day !== lastDay) { if (lastDay || day !== new Date().toDateString()) list.insertBefore(el('div', 'day', new Date(m.t).toLocaleDateString(lang, { day: 'numeric', month: 'long' })), tail); lastDay = day; }
      list.insertBefore(n, tail);
    }
    nodes.set(m.i, n); top = Math.max(top, m.i); ticks(); down();
  }
  function ticks() {   // "Seen" or "Sent" under the visitor's last message
    let last = 0; nodes.forEach((n, i) => { if (typeof i === 'number' && n.classList.contains('user')) last = Math.max(last, i); });
    list.querySelectorAll('.user .tick').forEach(t => t.remove());
    if (last && nodes.get(last)) nodes.get(last).querySelector('time').after(el('span', 'tick', last <= seenBy ? T.seen : T.sent));
  }
  function tell(text, retry) { const n = el('div', 'msg assistant fail', text); if (retry) { n.tabIndex = 0; n.setAttribute('role', 'button'); n.onclick = () => { n.remove(); retry(); }; } list.insertBefore(n, tail); down(); return n; }
  function busy(kind) {
    if (dots) dots.remove(); dots = null;
    if (!kind) return;
    dots = el('div', 'msg assistant'); dots.appendChild(el('span', 'by', kind === 'ai' ? T.bot : T.typ)); const w = el('div', 'wait'); w.innerHTML = '<i></i><i></i><i></i>'; dots.appendChild(w); list.insertBefore(dots, tail); down();
  }
  let typingTimer = 0;
  function qadirTypes() { if (!box || thinking) return; busy('q'); clearTimeout(typingTimer); typingTimer = setTimeout(() => busy(), 5000); }

  function face() {
    if (!stat) return;
    stat.textContent = online ? T.on : say(T.off, { t: new Date().toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Karachi' }) });
    box.classList.toggle('on', online);
  }
  function badge() {
    let n = 0; if (!visible()) unread.forEach(i => { if (i > read) n++; });
    btn.classList.toggle('new', n > 0); btn.dataset.n = n || '';
    if (n) btn.setAttribute('aria-label', T.fresh); else btn.removeAttribute('aria-label');
  }
  const unread = new Set();

  function got(m) {
    if (m.w !== 'v') { unread.add(m.i); if (box && !thinking) busy(); }
    if (box) draw(m); else top = Math.max(top, m.i);
    looked(); badge();
  }
  function looked() { if (visible() && top > read) { read = top; push({ seen: top }); } }
  const push = d => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(d)); };

  function sync() {
    return call('').then(d => {
      online = d.online; key = d.key; conv = d.conv;
      if (conv) { mem.set('bt', '1'); seenBy = conv.seen; read = Math.max(read, conv.read); } else mem.set('bt', '');
      d.list.forEach(m => { got(m); if (m.o) drawOffer(m.o); });
      if (box) { face(); ticks(); card(); if (conv) greetOff(); }
      if (conv) live();
      return d;
    });
  }
  const load = () => loaded || (loaded = sync().catch(e => { loaded = null; throw e; }));

  function live() {
    if (ws || !window.WebSocket) return;
    ws = new WebSocket(location.origin.replace(/^http/, 'ws') + API + '/live');
    const mine = ws; let beat = 0, opened = false;
    mine.onopen = () => { opened = true; if (tries) sync().catch(() => {}); tries = 0; clearInterval(poll); poll = 0; beat = setInterval(() => mine.send('ping'), 45000); here(); if (visible() && top) push({ seen: top }); };
    mine.onmessage = e => {
      if (e.data === 'pong') return;
      const d = JSON.parse(e.data);
      if (d.m) got(d.m);
      if (d.o) { drawOffer(d.o); if (!visible()) { btn.classList.add('new'); btn.dataset.n = '1'; } }
      if ('online' in d) { online = d.online; if (box) face(); }
      if (d.seen) { seenBy = d.seen; if (box) ticks(); }
      if (d.typing) qadirTypes();
    };
    mine.onclose = e => {
      clearInterval(beat); ws = null;
      if (e.code === 4001) { conv = null; mem.set('bt', ''); return; }
      tries++;
      if (!opened && tries > 1 && !poll) poll = setInterval(() => { if (visible()) sync().catch(() => {}); }, 10000);   // a network that cuts live connections
      setTimeout(() => { if (conv && document.visibilityState === 'visible') live(); }, Math.min(60000, 1500 * 2 ** Math.min(tries, 6)));
    };
  }
  const here = () => push({ here: !!visible() });

  // ---- sending ----
  const about = () => ({ page: (location.pathname + location.search).slice(0, 120), lang, tz: (Intl.DateTimeFormat().resolvedOptions().timeZone || '').slice(0, 40) });
  function sent(d) {
    const isNew = !conv; conv = conv || { name: '', email: '', seen: 0, read: 0 }; online = d.online; mem.set('bt', '1');
    got(d.m); read = Math.max(read, d.m.i); face(); live(); card(); if (isNew) count('chat-start');
    if (d.ai) {
      thinking = true; busy('ai');
      call('/answer', {}).catch(() => ({})).then(r => { thinking = false; busy(); if (r.m) got(r.m); count(r.m ? 'chat-answer' : 'chat-failed'); });
    }
  }
  function pending(k, m) { const n = bubble(Object.assign({ w: 'v', t: Date.now() }, m)); n.classList.add('going'); list.insertBefore(n, tail); nodes.set(k, n); greetOff(); down(); return n; }
  function failed(k, e, again, value) {
    const n = nodes.get(k), retry = e.message === 'busy' || !e.status; if (n) { n.remove(); nodes.delete(k); }
    tell(why(e), retry ? again : null);
    if (!retry && value && !input.value) { input.value = value; box.grow(); }   // nothing that was typed gets lost
  }
  function text(value, k) {
    value = value.trim().slice(0, 4000);
    if (!value) return;
    k = k || rnd(); pending(k, { x: value });
    call('/send', Object.assign({ text: value, k }, about())).then(sent).catch(e => failed(k, e, () => text(value, k), value));
  }
  function file(f) {
    if (!f) return;
    if (f.size > MAX) return tell(T.big);
    const k = rnd(), q = new URLSearchParams(Object.assign({ n: f.name, k }, about()));
    const go = () => { pending(k, { f: { name: f.name + ' …' } }); call('/file?' + q, f, true).then(sent).catch(e => failed(k, e, go)); };
    go();
  }

  // ---- name, email and notification, asked once after the first message ----
  function card() {
    const bell = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window && Notification.permission === 'default' && key;
    if (!conv || note || mem.get('bt-card') === '1' || (conv.email && !bell)) return;
    note = el('form', 'who'); if (!conv.email) note.appendChild(el('p', '', T.card)); else note.classList.add('bell');
    const x = el('button', 'x', '\u00d7'); x.type = 'button'; x.setAttribute('aria-label', T.close);
    const shut = () => { mem.set('bt-card', '1'); note.remove(); }; x.onclick = shut; note.appendChild(x);
    if (!conv.email) {
      const field = (id, label, type, auto) => { const i = el('input'); i.type = type; i.placeholder = label; i.setAttribute('aria-label', label); i.autocomplete = auto; i.maxLength = 120; i.dir = 'auto'; note.appendChild(i); return i; };
      const n = field('n', T.name, 'text', 'name'), m = field('m', T.mail, 'email', 'email'), b = el('button', 'btn', T.save); b.type = 'submit'; note.appendChild(b); note.noValidate = true;
      note.onsubmit = e => { e.preventDefault(); if (!n.value.trim() && !m.value.trim()) return m.focus(); call('/who', { name: n.value, email: m.value }).then(() => { conv.email = m.value; [n, m, b].forEach(z => z.remove()); note.firstChild.textContent = T.ok; if (!bell) setTimeout(shut, 2500); }).catch(er => { note.firstChild.textContent = why(er); }); };
    }
    if (bell) {
      const b = el('button', 'btn alt', T.bell); b.type = 'button';
      b.onclick = () => ring().then(ok => { b.replaceWith(el('p', '', ok ? T.belled : T.err)); if (conv.email) setTimeout(shut, 2500); });
      note.appendChild(b);
    }
    tail.appendChild(note); down();
  }
  async function ring() {
    try {
      if (await Notification.requestPermission() !== 'granted') return false;
      await navigator.serviceWorker.register('/sw.js');
      const reg = await navigator.serviceWorker.ready, raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
      await call('/push', (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw })).toJSON());
      return true;
    } catch { return false; }
  }

  // ---- the window ----
  const greetOff = () => { const c = box && box.querySelector('.chips'); if (c) c.remove(); };
  function build() {
    box = el('section', 'chat'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', T.h);
    const head = el('header'), name = el('div'); head.appendChild(el('i', 'face', 'Q')); name.appendChild(el('b', '', T.h)); stat = el('span'); name.appendChild(stat);
    const x = el('button', 'x', '\u00d7'); x.type = 'button'; x.setAttribute('aria-label', T.close); x.onclick = close; head.appendChild(name); head.appendChild(x);
    list = el('div', 'log'); list.setAttribute('role', 'log'); list.setAttribute('aria-live', 'polite'); list.tabIndex = 0;
    const hi = el('div', 'msg assistant', T.hi); hi.dir = 'auto'; list.appendChild(hi);
    tail = el('div', 'tail'); list.appendChild(tail);
    const form = el('form'), clip = el('button', 'clip'), pick = el('input'); clip.type = 'button'; clip.setAttribute('aria-label', T.att); clip.title = T.att;
    clip.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5l-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.9-8.9a3.7 3.7 0 0 1 5.2 5.2l-8.8 8.8a1.8 1.8 0 0 1-2.6-2.6l8-8"/></svg>';
    pick.type = 'file'; pick.hidden = true; clip.onclick = () => pick.click(); pick.onchange = () => { file(pick.files[0]); pick.value = ''; };
    input = el('textarea'); input.rows = 1; input.maxLength = 4000; input.placeholder = T.ph; input.setAttribute('aria-label', T.ph); input.dir = 'auto';
    send = el('button', 'btn', T.send); send.type = 'submit';
    const grow = () => { input.style.height = 'auto'; input.style.height = Math.min(input.scrollHeight + 3, 130) + 'px'; };
    const go = () => { const v = input.value; if (!v.trim()) return; input.value = ''; grow(); text(v); if (mouse) input.focus(); };
    form.append(clip, pick, input, send); form.onsubmit = e => { e.preventDefault(); go(); };
    input.oninput = () => { grow(); const now = Date.now(); if (now - typed > 3000) { typed = now; push({ typing: 1 }); } };
    input.onkeydown = e => { if (mouse && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); } };
    input.onpaste = e => { const f = e.clipboardData && e.clipboardData.files[0]; if (f) { e.preventDefault(); file(f); } };
    box.ondragover = e => e.preventDefault(); box.ondrop = e => { e.preventDefault(); file(e.dataTransfer.files[0]); };
    const foot = el('footer'), p = el('p', '', T.priv + ' '), more = el('a', '', T.more); more.href = btn.getAttribute('href'); p.appendChild(more); foot.appendChild(p);
    box.append(head, list, form, foot); document.body.appendChild(box); box.grow = grow;
    if (!mem.get('bt')) { const chips = el('div', 'chips'); [T.q1, T.q2, T.q3].forEach(q => { const c = el('button', '', q); c.type = 'button'; c.onclick = () => text(q); chips.appendChild(c); }); tail.appendChild(chips); }
    box.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    face();
  }
  function open(fill) {
    const first = !box; if (first) build();
    box.hidden = false; btn.setAttribute('aria-expanded', 'true'); btn.classList.add('off');
    (first ? sync() : load()).then(() => { looked(); here(); }).catch(() => { face(); });
    loaded = loaded || Promise.resolve();
    if (typeof fill === 'string' && fill) { input.value = fill; box.grow(); }
    down(); looked(); here(); badge();
    if (mouse || fill) input.focus({ preventScroll: true }); else box.querySelector('.x').focus({ preventScroll: true });   // on a phone the keyboard would cover the chat
  }
  function close() { box.hidden = true; btn.setAttribute('aria-expanded', 'false'); btn.classList.remove('off'); btn.focus({ preventScroll: true }); here(); badge(); }

  btn.setAttribute('role', 'button'); btn.setAttribute('aria-expanded', 'false');
  btn.addEventListener('click', e => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); open(); });
  btn.addEventListener('keydown', e => { if (e.key === ' ') { e.preventDefault(); open(); } });
  document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-chat]'); if (b) { e.preventDefault(); open(b.dataset.chat); } });
  document.addEventListener('visibilitychange', () => { here(); if (document.visibilityState === 'visible') { if (conv && !ws) { live(); sync().catch(() => {}); } looked(); badge(); } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.go === '#chat') open(); });
  window.BotradaChat = { open };
  if (location.hash === '#chat') open(); else if (mem.get('bt')) load().catch(() => {});
})();
