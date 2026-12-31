/* Qadir's inbox (www.botrada.com/inbox): every conversation from the site's chat, answers, files and offers. Server: worker/desk.js */
(function () {
  const app = document.getElementById('app'), API = '/api/inbox', MAX = 10 * 1048576;
  const convs = new Map(), nodes = new Map(), offers = new Map();
  let settings = {}, current = '', ws = null, tries = 0, log, box, dots, dotTimer = 0, lastDay = '', typed = 0, seenBy = 0, install = null, sound = null;
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined && text !== '') n.textContent = text; return n; };
  const btn = (text, cls, go) => { const b = el('button', cls || 'btn', text); b.type = 'button'; if (go) b.onclick = () => go(b); return b; };
  const rnd = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(36)).join('').slice(0, 16);
  const usd = c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: c % 100 ? 2 : 0 });
  const clock = (t, tz) => { try { return new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz || undefined }); } catch { return ''; } };
  const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const when = t => new Date(t).toDateString() === new Date().toDateString() ? clock(t) : day(t);
  const land = c => { if (!c || !/^[A-Z]{2}$/.test(c) || c === 'XX') return ''; try { return String.fromCodePoint(...[...c].map(x => 127397 + x.charCodeAt(0))) + ' ' + new Intl.DisplayNames(['en'], { type: 'region' }).of(c); } catch { return c; } };
  const title = c => c.name || 'Visitor ' + c.n;
  const WHY = { login: 'Pehle login karo.', wrong: 'Password ghalat hai.', slow: 'Bohat baar koshish ho gayi. 15 minute baad dobara karo.', code: 'Ye link purana hai ya ek baar istemal ho chuka hai.', short: 'Password kam se kam 10 harf ka rakho.', email: 'Email theek nahi likhi.', big: 'File 10 MB se bari hai.', full: 'Jagah bhar gayi. Purani chat delete karo.', type: 'Is qism ki file nahi ja sakti.', none: 'Ye chat ab maujood nahi.', state: 'Offer ki halat badal chuki hai. Chat dobara kholo.', link: 'Payment link sirf Contra, Payoneer, Fiverr, Upwork ya MQL5 ka ho sakta hai, https ke saath.', offer: 'Kaam ka naam, qeemat ($5 se zyada) aur din likho.', push: 'Ye browser khabar nahi le sakta.', words: 'Tarjuma abhi nahi ho saka. Thori der baad dobara bhejo, ya "Tarjuma" band kar ke English mein likho.' };
  const why = e => WHY[e.message] || 'Net ka masla. Dobara karo.';

  function call(path, body, raw) {
    return fetch(API + path, body === undefined ? {} : { method: 'POST', body: raw ? body : JSON.stringify(body), headers: { 'content-type': raw ? 'application/octet-stream' : 'application/json' } })
      .then(r => r.json().then(d => { if (!r.ok) { if (r.status === 401) gate(d.setup); throw new Error(d.error || 'busy'); } return d; }));
  }

  // ---- password ----
  function gate(setup) {
    if (ws) { ws.onclose = null; ws.close(); ws = null; }
    const code = (/#s=([\w-]+)/.exec(location.hash) || [])[1], first = !!(setup && code), f = el('form', 'gate'), said = el('p', 'said');
    app.replaceChildren(f);
    f.append(el('h1', '', 'Botrada Inbox'), el('p', 'small', first ? 'Apna password khud chuno. Ye sirf aap ko pata ho; Claude ko bhi mat batana.' : setup ? 'Password abhi nahi rakha gaya. Woh link kholo jo Claude ne diya tha.' : 'Apna password likho.'));
    const field = (label, type, auto) => { const l = el('label', '', label), i = el('input'); i.type = type; i.autocomplete = auto; i.maxLength = 200; l.appendChild(i); f.appendChild(l); return i; };
    const user = el('input'); user.type = 'text'; user.autocomplete = 'username'; user.value = 'Botrada inbox'; user.hidden = true; f.appendChild(user);
    const a = field('Password', 'password', first ? 'new-password' : 'current-password'), b = first && field('Wahi password dobara', 'password', 'new-password');
    const m = first && field('Khabar kis Gmail par aaye? (wahi jis par orders@botrada.com ki mail aati hai)', 'email', 'email');
    const go = el('button', 'btn', first ? 'Password rakho' : 'Kholo'); go.type = 'submit'; f.append(go, said);
    f.onsubmit = e => {
      e.preventDefault();
      if (first && a.value !== b.value) { said.textContent = 'Dono password aik jaise nahi.'; return; }
      go.disabled = true; said.textContent = '';
      fetch(API + (first ? '/setup' : '/login'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(first ? { code, password: a.value, mail: m.value } : { password: a.value }) })
        .then(r => r.json().then(d => { if (!r.ok) throw new Error(d.error || 'busy'); }))
        .then(() => { if (first) history.replaceState(null, '', '/inbox#set'); start(); }).catch(x => { go.disabled = false; said.textContent = why(x); });
    };
    a.focus();
  }

  // ---- live connection ----
  const push = d => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(d)); };
  const shown = () => document.visibilityState === 'visible';
  // "online" means that Qadir is really there: the page is in front and was touched in the last three minutes
  let touched = Date.now(), told = null;
  const present = () => shown() && Date.now() - touched < 180000;
  const tellHere = () => { told = present(); push({ here: told }); };
  ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach(e => addEventListener(e, () => { touched = Date.now(); if (told === false && shown()) { tellHere(); seen(); } }, { passive: true, capture: true }));
  function live() {
    if (ws) return;
    const mine = ws = new WebSocket(location.origin.replace(/^http/, 'ws') + API + '/live'); let beat;
    mine.onopen = () => { if (tries) refresh(); tries = 0; tellHere(); beat = setInterval(() => present() || told ? tellHere() : mine.send('ping'), 30000); document.body.classList.remove('cut'); };
    mine.onmessage = e => {
      if (e.data === 'pong') return;
      const d = JSON.parse(e.data);
      if (d.conv) { convs.set(d.conv.id, d.conv); rows(); if (d.conv.id === current) head(); }
      const c = d.c && convs.get(d.c);
      if (d.m) { if (d.m.w === 'v') beep(); if (d.conv && d.conv.id === current && log) { if (d.m.w !== 'q') typing(false); draw(d.m); seen(); } }
      if (d.i && d.conv && d.conv.id === current && log) reword(d.i, d.u);
      if (d.o && log) { drawOffer(d.o); if (d.conv && d.conv.snipw === 'o' && d.conv.unread) beep(); seen(); }
      if (c && 'here' in d) { c.here = d.here; rows(); if (d.c === current) head(); }
      if (c && 'unread' in d) { c.unread = d.unread; rows(); }
      if (d.seen && d.c === current) { seenBy = d.seen; ticks(); }
      if (d.typing && d.c === current) typing(true);
      if (d.gone) { convs.delete(d.c); if (d.c === current) location.hash = ''; rows(); }
    };
    mine.onclose = e => { clearInterval(beat); ws = null; if (e.code === 4003) return refresh(); tries++; document.body.classList.toggle('cut', tries > 1); setTimeout(() => { if (shown()) live(); }, Math.min(30000, 1000 * 2 ** Math.min(tries, 5))); };
  }
  function beep() {
    if (!shown()) return;
    try { sound = sound || new AudioContext(); const o = sound.createOscillator(), g = sound.createGain(); o.frequency.value = 780; g.gain.setValueAtTime(.12, sound.currentTime); g.gain.exponentialRampToValueAtTime(.001, sound.currentTime + .25); o.connect(g).connect(sound.destination); o.start(); o.stop(sound.currentTime + .26); } catch {}
  }

  // ---- list ----
  let side, main;
  function frame() {
    side = el('aside', 'side'); main = el('section', 'main'); app.replaceChildren(side, main);
    const top = el('header', 'bar'); top.append(el('b', '', 'Inbox'), el('span', 'net', 'Net kat gaya'), btn('\u2699', 'ico', () => { location.hash = 'set'; }));
    top.lastChild.setAttribute('aria-label', 'Settings');
    side.append(top, el('div', 'items'));
  }
  function rows() {
    if (!side) return;
    const items = side.querySelector('.items'), all = [...convs.values()].sort((a, b) => b.last - a.last); let n = 0;
    items.replaceChildren(...all.map(c => {
      const a = el('a', 'item' + (c.unread ? ' new' : '') + (c.id === current ? ' at' : '') + (c.blocked ? ' off' : '')); a.href = '#c=' + c.id; n += c.unread ? 1 : 0;
      const p = el('i', 'face' + (c.here ? ' on' : ''), title(c).slice(0, 1).toUpperCase()), t = el('div'), l = el('div', 'l');
      l.append(el('b', '', title(c)), el('time', '', when(c.last)));
      const s = el('div', 's', (c.snipw === 'q' ? 'Aap: ' : c.snipw === 'a' ? 'AI: ' : '') + c.snip); s.dir = 'auto'; t.append(l, el('div', 'g', land(c.country)), s); a.append(p, t);
      if (c.unread) a.appendChild(el('span', 'n', String(c.unread)));
      return a;
    }));
    if (!all.length) items.appendChild(el('p', 'empty', 'Abhi koi message nahi. Jab koi customer website par chat karega, yahan aayega.'));
    document.title = (n ? '(' + n + ') ' : '') + 'Botrada Inbox';
    if (navigator.setAppBadge) (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
  }

  // ---- one conversation ----
  function put(node, text) {
    text.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'])/).forEach((part, i) => {
      if (i % 2) { const a = el('a', '', part); a.href = part; a.target = '_blank'; a.rel = 'noopener noreferrer nofollow'; node.appendChild(a); } else if (part) node.appendChild(document.createTextNode(part));
    });
  }
  const down = () => { if (log) log.scrollTop = log.scrollHeight; };
  function draw(m) {
    if (nodes.has(m.i)) return;
    const n = el('div', 'msg ' + ({ v: 'assistant', q: 'user', a: 'user ai' })[m.w]);
    if (m.w === 'a') n.appendChild(el('span', 'by', 'AI ne jawab diya'));
    if (m.x || m.u) { const t = el('div', 'txt'); n.appendChild(t); n.sent = m.x; speak(n, m.w, m.x, m.u); }
    if (m.f) {
      const a = el('a', m.f.type ? 'pic' : 'doc'); a.target = '_blank'; a.rel = 'noopener';
      if (m.f.id) a.href = API + '/file/' + m.f.id;
      if (m.f.type) { const i = el('img'); i.src = a.href; i.alt = m.f.name; i.onload = down; a.appendChild(i); }
      else { a.appendChild(el('b', '', m.f.name)); if (m.f.size) a.appendChild(el('span', '', m.f.size < 1048576 ? Math.max(1, Math.round(m.f.size / 1024)) + ' KB' : (m.f.size / 1048576).toFixed(1) + ' MB')); if (m.w === 'v' && /\.(ex[45]|zip|rar|7z|py|js|ts|docx?|xlsx?)$/i.test(m.f.name)) n.appendChild(el('span', 'warn', 'Anjaan file hai: khole ya chalaye baghair pehle soch lo.')); }
      n.appendChild(a);
    }
    if (m.o) { const d = deal(m.o); offers.set(m.o.id, d); n.appendChild(d); n.classList.add('wide'); }
    n.appendChild(el('time', '', clock(m.t)));
    const wait = m.k && nodes.get(m.k), d = new Date(m.t).toDateString();
    if (wait) { wait.replaceWith(n); nodes.delete(m.k); }
    else { if (d !== lastDay) { log.insertBefore(el('div', 'day', day(m.t)), dots); lastDay = d; } log.insertBefore(n, dots); }
    nodes.set(m.i, n); ticks(); down();
    return n;
  }
  // Roman Urdu on top, and small under it what the customer wrote or received
  function speak(n, w, x, u) {
    const t = n.querySelector('.txt'); n.w = w; t.replaceChildren(); const a = el('div'); a.dir = 'auto'; put(a, u || x); t.appendChild(a);
    if (u && x) { const o = el('div', 'orig'), b = el('div'); b.dir = 'auto'; put(b, x); o.append(el('span', '', w === 'v' ? 'Asal message' : 'Customer ko ye gaya'), b); t.appendChild(o); }
  }
  function reword(i, u) { const n = nodes.get(i); if (n && u && n.querySelector('.txt')) { speak(n, n.w, n.sent, u); down(); } }
  function ticks() {
    let last = 0; nodes.forEach((n, i) => { if (typeof i === 'number' && n.classList.contains('user')) last = Math.max(last, i); });
    log.querySelectorAll('.tick').forEach(t => t.remove());
    if (last) nodes.get(last).querySelector('time').after(el('span', 'tick', last <= seenBy ? 'Dekh liya' : 'Bheja'));
  }
  function typing(on) { if (!dots) return; dots.hidden = !on; clearTimeout(dotTimer); if (on) { down(); dotTimer = setTimeout(() => typing(false), 5000); } }
  function seen() { if (!current || !present()) return; let top = 0; nodes.forEach((n, i) => { if (typeof i === 'number') top = Math.max(top, i); }); const c = convs.get(current); if (top && c && c.unread) { push({ c: current, seen: top }); if (c.snipw === 'o') { c.unread = 0; rows(); call('/conv', { c: current, read: true }).catch(() => {}); } } }
  function note(text) { const n = el('div', 'msg assistant fail', text); log.insertBefore(n, dots); down(); setTimeout(() => n.remove(), 9000); }

  const STATE = { sent: 'Customer ke jawab ka intezar', accepted: 'Customer ne ACCEPT kar liya', claimed: 'Customer kehta hai payment kar di. Apne account mein dekh kar hi neeche dabao.', paid: 'Payment aa gayi. Kaam shuru karo.', delivered: 'Deliver ho gaya', claimed2: 'Customer kehta hai baqi payment kar di. Apne account mein dekh kar hi neeche dabao.', done: 'Mukammal', declined: 'Customer ne mana kar diya', off: 'Offer band' };
  function deal(o) {
    const n = el('div', 'deal'), first = o.half ? Math.ceil(o.price / 200) * 100 : o.price, row = (c, t) => { const p = el('p', c, t); n.appendChild(p); return p; };
    row('k', 'Offer'); row('t', o.title); row('p', usd(o.price)); row('s', 'Delivery: ' + o.days + ' din' + (o.half ? '. Aadha pehle (' + usd(first) + '), aadha delivery par (' + usd(o.price - first) + ')' : ''));
    if (o.state === 'paid') row('s', 'Aakhri tareekh: ' + day(o.due));
    row('m' + (['paid', 'done', 'accepted'].includes(o.state) ? ' ok' : ''), STATE[o.state]);
    const acts = el('div', 'acts'), act = (t, what, alt) => acts.appendChild(btn(t, 'btn' + (alt ? ' alt' : ''), b => { b.disabled = true; call('/offer', { c: current, id: o.id, act: what }).then(d => drawOffer(d.o)).catch(e => { b.disabled = false; note(why(e)); }); }));
    const link = (have, sum) => {
      const f = el('form', 'pay'), i = el('input'); i.type = 'url'; i.placeholder = 'Payment link (' + usd(sum) + ')'; i.value = have || ''; i.setAttribute('aria-label', i.placeholder);
      const s = el('button', 'btn' + (have ? ' alt' : ''), have ? 'Link badlo' : 'Link bhejo'); s.type = 'submit'; f.append(i, s); n.appendChild(f);
      f.onsubmit = e => { e.preventDefault(); s.disabled = true; call('/offer', { c: current, id: o.id, act: 'link', link: i.value }).then(d => drawOffer(d.o)).catch(x => { s.disabled = false; note(why(x)); }); };
      if (/payoneer/.test(have)) row('warn', PAYO);
    };
    if (['sent', 'accepted'].includes(o.state)) link(o.link, first);
    if (o.half && ['paid', 'delivered'].includes(o.state)) link(o.link2, o.price - first);
    if (o.state === 'accepted' || o.state === 'claimed') act('Payment aa gayi', 'got');
    if (o.state === 'claimed' || o.state === 'claimed2') act('Nahi aayi', 'no', true);
    if (o.state === 'paid') act('Kaam deliver kar diya', 'deliver');
    if (o.state === 'claimed2' || (o.state === 'delivered' && o.half)) act('Baqi payment aa gayi', 'got');
    if (['sent', 'accepted'].includes(o.state)) act('Offer band karo', 'off', true);
    if (acts.childNodes.length) n.appendChild(acts);
    return n;
  }
  const PAYO = 'Payoneer crypto ke kaam ki ijazat nahi deta aur sirf business customer se payment leta hai. Crypto bot ke liye Payoneer link mat lagao, account band ho sakta hai.';
  function drawOffer(o) { const old = offers.get(o.id); if (!old) return; const n = deal(o); old.replaceWith(n); offers.set(o.id, n); }

  function head() {
    const c = convs.get(current), h = main && main.querySelector('.bar'); if (!c || !h) return;
    const back = el('a', 'ico back', '\u2039'); back.href = '#'; back.setAttribute('aria-label', 'Wapas');
    const t = el('div', 'who'); t.append(el('b', '', title(c)), el('span', '', [c.here ? 'Abhi yahan hai' : 'Chala gaya', c.tz ? 'wahan ' + clock(Date.now(), c.tz) : '', land(c.country)].filter(Boolean).join(' \u00b7 ')));
    h.replaceChildren(back, t, btn('\u22ee', 'ico', () => { more.hidden = !more.hidden; })); h.lastChild.setAttribute('aria-label', 'Mazeed');
    const more = main.querySelector('.more'), was = more.hidden; more.replaceChildren(); more.hidden = was;
    const set = d => call('/conv', Object.assign({ c: c.id }, d)).then(r => { convs.set(c.id, r.conv); rows(); head(); }).catch(e => note(why(e)));
    more.append(el('p', 'small', ['Page: ' + (c.page || '/'), 'Zuban: ' + (c.tongue || c.lang || ''), 'Pehla message: ' + day(c.created) + ' ' + clock(c.created), c.email ? 'Email: ' + c.email : 'Email nahi di', c.bell ? 'Us ke browser mein khabar on hai' : ''].filter(Boolean).join('\n')));
    const acts = el('div', 'acts'); more.appendChild(acts);
    acts.append(btn(c.ai ? 'Is chat mein AI band karo' : 'Is chat mein AI chalao', 'btn alt', () => set({ ai: !c.ai })), btn(c.blocked ? 'Block hatao' : 'Block karo', 'btn alt', () => set({ blocked: !c.blocked })));
    acts.append(btn('Chat delete karo', 'btn alt red', b => { if (b.dataset.sure) call('/conv', { c: c.id, erase: true }).then(() => { convs.delete(c.id); location.hash = ''; rows(); }).catch(e => note(why(e))); else { b.dataset.sure = 1; b.textContent = 'Pakka? Wapas nahi aayegi'; } }));
    const away = main.querySelector('.away'); away.replaceChildren(); away.hidden = c.here || !c.email;
    if (!away.hidden) {
      const mine = [...nodes.entries()].filter(([i, n]) => typeof i === 'number' && n.classList.contains('user') && !n.classList.contains('ai')).pop(), said = mine ? mine[1].sent : '';
      const a = el('a', '', 'Customer chat par nahi. Yehi jawab email se bhi bhejo'); a.href = 'mailto:' + encodeURIComponent(c.email).replace('%40', '@') + '?subject=' + encodeURIComponent('Your question on Botrada') + '&body=' + encodeURIComponent((said ? said + '\n\n' : '') + 'You can answer here: https://www.botrada.com/contact#chat\n\nQadir Ali\nwww.botrada.com');
      away.appendChild(a); if (!mine) away.hidden = true;
    }
  }
  const QUICK = ['Hello, thank you for your message. Please send me your trading rules: when to buy, when to sell, stop loss, take profit and lot size.', 'Which broker or exchange do you use, and which pairs do you want to trade?', 'I have read your rules. I will send you the scope and the price as an offer here.', 'Your bot is ready. Please test it on a demo account first and tell me if anything is not clear.'];
  function talk(id) {
    current = id; nodes.clear(); offers.clear(); lastDay = ''; main.replaceChildren(el('header', 'bar'), el('div', 'more'), el('div', 'log'), el('p', 'away'));
    main.querySelector('.more').hidden = true; main.querySelector('.away').hidden = true;
    log = main.querySelector('.log'); dots = el('div', 'msg assistant'); dots.innerHTML = '<div class="wait"><i></i><i></i><i></i></div>'; dots.hidden = true; log.appendChild(dots);
    const quick = el('div', 'quick'); QUICK.forEach(q => quick.appendChild(btn(q, 'chip', () => { box.value = q; grow(); box.focus(); quick.hidden = true; }))); quick.hidden = true;
    const f = el('form', 'say'), pick = el('input'), s = el('button', 'btn', 'Bhejo'); s.type = 'submit'; pick.type = 'file'; pick.hidden = true;
    box = el('textarea'); box.rows = 1; box.maxLength = 4000; box.placeholder = 'Jawab likho'; box.setAttribute('aria-label', 'Jawab likho'); box.dir = 'auto';
    const grow = () => { box.style.height = 'auto'; box.style.height = Math.min(box.scrollHeight + 3, 150) + 'px'; };
    const tools = el('div', 'tools'); tools.append(btn('File', 'chip', () => pick.click()), btn('Tayyar jawab', 'chip', () => { quick.hidden = !quick.hidden; }), btn('Offer bhejo', 'chip', () => offer(id)), btn(settings.tr ? 'Tarjuma: on' : 'Tarjuma: band', 'chip', b => call('/set', { tr: !settings.tr }).then(() => { settings.tr = !settings.tr; b.textContent = settings.tr ? 'Tarjuma: on' : 'Tarjuma: band'; hint(); }).catch(e => note(why(e)))));
    const hint = () => { box.placeholder = settings.tr ? 'Roman Urdu mein likho' : 'Jawab likho'; }; hint();
    pick.onchange = () => { file(id, pick.files[0]); pick.value = ''; };
    f.append(pick, box, s); main.append(quick, tools, f);
    const go = () => { const v = box.value.trim(); if (!v) return; box.value = ''; grow(); text(id, v); };
    f.onsubmit = e => { e.preventDefault(); go(); };
    box.oninput = () => { grow(); if (Date.now() - typed > 3000) { typed = Date.now(); push({ c: id, typing: 1 }); } };
    box.onkeydown = e => { if (matchMedia('(hover:hover)').matches && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); } };
    box.onpaste = e => { const x = e.clipboardData && e.clipboardData.files[0]; if (x) { e.preventDefault(); file(id, x); } };
    head(); rows();
    call('/c/' + id).then(d => { if (current !== id) return; convs.set(id, d.conv); seenBy = d.conv.seen; d.list.forEach(draw); head(); seen(); down(); }).catch(e => { if (log) note(why(e)); });
  }
  function pending(k, m) { draw(Object.assign({ i: k, w: 'q', t: Date.now() }, m)).classList.add('going'); }
  function failed(k, e, value) { const n = nodes.get(k); if (n) n.remove(); nodes.delete(k); note(why(e)); if (value && !box.value) box.value = value; }
  function text(id, value, ready) {
    const k = rnd(); pending(k, { x: value });
    call('/send', ready ? { c: id, text: ready, mine: value, raw: true, k } : { c: id, text: value, k }).then(d => {
      if (current !== id) return;
      if (d.check) { const n = nodes.get(k); if (n) n.remove(); nodes.delete(k); return check(id, value, d.check); }
      draw(d.m); head();
    }).catch(e => failed(k, e, value));
  }
  // the translator did not understand something for certain: nothing has been sent, Qadir is asked first
  function question(k, ready) {
    const n = el('div', 'ask-him'); n.appendChild(el('b', '', 'Ruk gaya, abhi nahi bheja'));
    if (k.doubt) n.appendChild(el('p', '', 'Ye samajh nahi aaya: ' + k.doubt));
    if (k.number) n.appendChild(el('p', '', 'Number ya qeemat alag lag rahi hai, dekh lo.'));
    if (k.sense) { n.append(el('p', '', 'Main ye samjha hun:'), el('p', 'sense', k.sense), el('p', '', /\?\?\?/.test(k.sense) || !ready ? 'Is lafz ko dosri tarah likh do.' : 'Kya aap yahi keh rahe ho?')); }
    if (ready) { const o = el('div', 'orig'), b = el('div', '', ready); b.dir = 'auto'; o.append(el('span', '', 'Customer ko ye jayega'), b); n.appendChild(o); }
    return n;
  }
  function check(id, value, k) {
    const n = el('div', 'msg user ai wide'), acts = el('div', 'acts'), lost = /\?\?\?/.test(k.text);
    if (!lost) acts.appendChild(btn('Han, yahi bhejo', 'btn', () => { n.remove(); text(id, value, k.text); }));
    acts.appendChild(btn(lost ? 'Dobara likhta hun' : 'Nahi, theek karta hun', 'btn' + (lost ? '' : ' alt'), () => { n.remove(); if (!box.value) box.value = value; box.focus(); }));
    n.append(question(k, lost ? '' : k.text), acts); log.insertBefore(n, dots); down();
  }
  function file(id, f) { if (!f) return; if (f.size > MAX) return note(WHY.big); const k = rnd(); pending(k, { f: { name: f.name + ' ja rahi hai' } }); call('/file?' + new URLSearchParams({ c: id, n: f.name, k }), f, true).then(d => { if (current === id) draw(d.m); }).catch(e => failed(k, e)); }

  function offer(id) {
    const d = el('dialog', 'offer'), f = el('form'), said = el('div', 'said'); d.appendChild(f); document.body.appendChild(d); d.onclose = () => d.remove();
    const field = (label, tag, type, attrs) => { const l = el('label', '', label), i = el(tag); if (type) i.type = type; Object.assign(i, attrs || {}); l.appendChild(i); f.appendChild(l); return i; };
    f.appendChild(el('h2', '', 'Offer bhejo'));
    const t = field('Kaam ka naam (English)', 'input', 'text', { maxLength: 120, placeholder: 'MT5 bot from your rules' }), x = field('Is mein kya kya milega (English)', 'textarea', '', { rows: 4, maxLength: 2000 });
    const p = field('Qeemat (dollar)', 'input', 'number', { min: 5, max: 20000, step: 'any', inputMode: 'decimal' }), n = field('Kitne din mein', 'input', 'number', { min: 1, max: 365, value: 7, inputMode: 'numeric' });
    const h = field('Payment', 'select'); h.append(new Option('Poori pehle', ''), new Option('Aadhi pehle, aadhi delivery par', '1'));
    const l = field('Payment link (baad mein bhi de sakte ho)', 'input', 'url', { placeholder: 'https://contra.com/...' }), warn = el('p', 'warn', PAYO); warn.hidden = true; f.appendChild(warn);
    l.oninput = () => { warn.hidden = !/payoneer/i.test(l.value); };
    const c = el('a', '', 'Contra par payment link banao'); c.href = 'https://contra.com/payment-link/new'; c.target = '_blank'; c.rel = 'noopener'; f.append(c, el('p', 'small', 'Jo customer Fiverr ya Upwork se aaya ho, us ko yahan offer mat bhejna: un ke rules is ki ijazat nahi dete.'));
    const s = el('button', 'btn', 'Offer bhejo'); s.type = 'submit'; const acts = el('div', 'acts'); acts.append(s, btn('Rehne do', 'btn alt', () => d.close())); f.append(said, acts);
    const k = rnd(); let sure = {}; t.oninput = x.oninput = () => { sure = {}; s.textContent = 'Offer bhejo'; said.textContent = ''; };
    f.noValidate = true; f.onsubmit = e => { e.preventDefault(); s.disabled = true; call('/offer', { c: id, title: t.value, text: x.value, price: p.value, days: n.value, half: h.value === '1', link: l.value, k, ...sure }).then(r => {
      s.disabled = false;
      if (!r.check) { if (current === id) draw(r.m); d.close(); return; }
      const lost = /\?\?\?/.test(r.check.title2 + r.check.text2); said.replaceChildren(question(r.check, lost ? '' : r.check.title2 + '\n' + r.check.text2));
      if (!lost) { sure = { raw: true, title2: r.check.title2, text2: r.check.text2 }; s.textContent = 'Han, yahi bhejo'; }
    }).catch(er => { s.disabled = false; said.textContent = why(er); }); };
    d.showModal();
  }

  // ---- settings ----
  const standalone = () => matchMedia('(display-mode: standalone)').matches;
  function setup() {
    current = ''; log = null; dots = null; const bar = el('header', 'bar'), back = el('a', 'ico back', '\u2039'), b = el('div', 'sets'), said = el('p', 'said'); back.href = '#'; back.setAttribute('aria-label', 'Wapas'); bar.append(back, el('b', '', 'Settings')); main.replaceChildren(bar, b);
    const part = (h, p) => { const s = el('div', 'panel'); s.append(el('h2', '', h), el('p', 'small', p)); b.appendChild(s); return s; };
    const can = 'Notification' in window && 'PushManager' in window && 'serviceWorker' in navigator;
    const bell = part('Phone par khabar', !can ? 'Ye browser khabar nahi le sakta. Chrome mein kholo.' : Notification.permission === 'denied' ? 'Is site ki notifications band hain. Chrome mein address ke saath wale nishan se Notifications ko Allow karo.' : 'Naya message aate hi is phone par khabar aayegi, chahe Chrome band ho.');
    if (can && Notification.permission !== 'denied') bell.appendChild(btn(Notification.permission === 'granted' ? 'Is phone par dobara on karo' : 'Khabar on karo', 'btn', x => { x.disabled = true; ring().then(ok => { x.disabled = false; x.textContent = ok ? 'On ho gayi' : 'On nahi hui, dobara dabao'; }); }));
    if (install && !standalone()) part('App ki tarah lagao', 'Phone ki screen par Botrada ka nishan aa jayega.').appendChild(btn('Lagao', 'btn', () => { install.prompt(); install = null; }));
    const m = part('Email par khabar', 'Jab aap inbox mein na hon to naye message ki email bhi aayegi. Wahi Gmail likho jis par orders@botrada.com ki mail aati hai.'), i = el('input'); i.type = 'email'; i.value = settings.mail || ''; i.setAttribute('aria-label', 'Email');
    m.append(i, btn('Save', 'btn', x => call('/set', { mail: i.value }).then(() => { settings.mail = i.value.trim(); x.textContent = 'Save ho gaya'; }).catch(e => { said.textContent = why(e); })));
    part('Test', 'Phone aur email dono par test khabar bhejta hai.').appendChild(btn('Test khabar bhejo', 'btn alt', x => { x.disabled = true; call('/test', {}).then(r => { x.disabled = false; said.textContent = 'Phone: ' + (r.bells ? 'bhej di' : 'abhi on nahi') + '. Email: ' + ({ ok: 'bhej di', off: 'email nahi likhi' }[r.mail] || 'nahi gayi (' + r.mail + ')') + '.'; }).catch(e => { x.disabled = false; said.textContent = why(e); }); }));
    part('AI assistant', 'Jab aap inbox mein na hon to AI pehle jawab deta hai aur customer ko batata hai ke woh AI hai. Aap ke jawab ke baad woh 12 ghante chup rehta hai.').appendChild(btn(settings.ai ? 'AI band karo' : 'AI chalao', 'btn alt', x => call('/set', { ai: !settings.ai }).then(() => { settings.ai = !settings.ai; x.textContent = settings.ai ? 'AI band karo' : 'AI chalao'; }).catch(e => { said.textContent = why(e); })));
    part('Bahar niklo', 'Is phone par inbox band ho jayega. Dobara password lagega.').appendChild(btn('Logout', 'btn alt', () => call('/logout', {}).then(() => location.reload())));
    b.insertBefore(said, b.children[3] || null); rows();
  }
  async function ring() {
    try {
      if (await Notification.requestPermission() !== 'granted') return false;
      await navigator.serviceWorker.register('/sw.js');
      const reg = await navigator.serviceWorker.ready, old = await reg.pushManager.getSubscription(), raw = Uint8Array.from(atob(settings.key.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
      if (old) await old.unsubscribe();
      await call('/push', (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw })).toJSON());
      return true;
    } catch { return false; }
  }

  // ---- start ----
  function route() {
    if (!side) return;
    const id = (/^#c=([\w-]+)/.exec(location.hash) || [])[1];
    document.body.classList.toggle('one', !!id || location.hash === '#set');
    if (id) { if (id !== current) talk(id); } else if (location.hash === '#set') setup();
    else { current = ''; log = null; dots = null; main.replaceChildren(el('p', 'empty', 'Baayen taraf se chat kholo.')); rows(); }
  }
  function refresh() { return call('').then(d => { settings = d; convs.clear(); d.list.forEach(c => convs.set(c.id, c)); rows(); if (current) call('/c/' + current).then(x => { x.list.forEach(m => { draw(m); if (m.o) drawOffer(m.o); }); seenBy = x.conv.seen; ticks(); seen(); }).catch(() => {}); return d; }); }
  function start() { side = null; current = ''; call('').then(d => { settings = d; frame(); convs.clear(); d.list.forEach(c => convs.set(c.id, c)); rows(); route(); live(); }).catch(e => { if (e.message !== 'login') { app.replaceChildren(el('p', 'empty', why(e)), btn('Dobara', 'btn', start)); } }); }
  addEventListener('hashchange', route);
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); install = e; });
  document.addEventListener('visibilitychange', () => { if (shown()) touched = Date.now(); tellHere(); if (shown() && side) { if (!ws) live(); refresh().catch(() => {}); seen(); } });
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => { if (e.data && /^#c=/.test(e.data.go || '')) location.hash = e.data.go; });
  start();
})();
