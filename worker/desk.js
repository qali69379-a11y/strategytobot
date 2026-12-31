// The chat between visitors and Qadir. One Durable Object holds every conversation, file and connection.
import { DurableObject } from 'cloudflare:workers';
import { allowed, b64, newKeys, push } from './push.js';
import { once, tongueOf, translate } from './words.js';

const MIN = 6e4, DAY = 864e5, MB = 1048576;
export const MAX_FILE = 10 * MB;
const MAX_CONV = 60 * MB, MAX_ALL = 800 * MB, PART = MB, MAX_TEXT = 4000;
const KEEP = 365 * DAY;          // a conversation is deleted a year after its last message
const QUIET = 12 * 60 * MIN;     // the assistant stays silent this long after Qadir has written
const NAMES = /\.(png|jpe?g|gif|webp|heic|pdf|txt|csv|log|json|set|ini|md|pine|mq[45]|mqh|ex[45]|py|js|ts|rs|zip|rar|7z|docx?|xlsx?|mp4|webm)$/i;
// where a customer may be sent to pay; card details never pass through this site
const PAY = /^(?:[a-z0-9-]+\.)*(?:contra\.com|payoneer\.com|fiverr\.com|upwork\.com|mql5\.com)$/;
// an offer goes from sent to done; [who may do it, the act] -> from which state to which
const STEPS = {
  v: { accept: { sent: 'accepted' }, decline: { sent: 'declined' }, paid: { accepted: 'claimed', delivered: 'claimed2' }, ok: { delivered: 'done' } },
  q: { off: { sent: 'off', accepted: 'off', claimed: 'off' }, got: { accepted: 'paid', claimed: 'paid', delivered: 'done', claimed2: 'done' }, no: { claimed: 'accepted', claimed2: 'delivered' }, deliver: { paid: 'delivered' } },
};
const enc = new TextEncoder();

class Bad extends Error { constructor(code, status = 400) { super(code); this.status = status; } }

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {
  status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', ...headers },
});
const random = n => b64(crypto.getRandomValues(new Uint8Array(n)));
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha = async text => hex(await crypto.subtle.digest('SHA-256', enc.encode(text)));
const same = (a, b) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };
const cookie = (request, name) => (request.headers.get('cookie') || '').split(/;\s*/).find(c => c.startsWith(name + '='))?.slice(name.length + 1) || '';
const line = (v, max) => typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim().slice(0, max) : '';
const block = v => typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, MAX_TEXT) : '';
const payLink = v => {
  const t = line(v, 500);
  if (!t) return '';
  let u; try { u = new URL(t); } catch { throw new Bad('link'); }
  if (u.protocol !== 'https:' || u.username || u.port || !PAY.test(u.hostname)) throw new Bad('link');
  return u.href;
};
const mail = v => { const m = line(v, 120); return /^[^\s@<>",;]+@[^\s@<>",;]+\.[a-z]{2,}$/i.test(m) ? m : ''; };

async function hash(password, salt) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations: 20000 }, key, 256));
}

// only real pictures are ever shown in the page; everything else is a download
function picture(b) {
  const at = (i, ...v) => v.every((x, n) => b[i + n] === x);
  if (at(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (at(0, 0x47, 0x49, 0x46, 0x38)) return 'image/gif';
  if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';
  return '';
}

export class Desk extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS conv(id TEXT PRIMARY KEY, key TEXT UNIQUE, n INTEGER, name TEXT DEFAULT '', email TEXT DEFAULT '', lang TEXT, country TEXT, tz TEXT, page TEXT, created INTEGER,
        last INTEGER, snip TEXT DEFAULT '', snipw TEXT DEFAULT '', unread INTEGER DEFAULT 0, seenv INTEGER DEFAULT 0, seenq INTEGER DEFAULT 0, blocked INTEGER DEFAULT 0, ai INTEGER DEFAULT 1, mailed INTEGER DEFAULT 0, bytes INTEGER DEFAULT 0);
      CREATE TABLE IF NOT EXISTS msg(id INTEGER PRIMARY KEY AUTOINCREMENT, conv TEXT, who TEXT, text TEXT, file TEXT, k TEXT, t INTEGER);
      CREATE INDEX IF NOT EXISTS msgconv ON msg(conv, id);
      CREATE TABLE IF NOT EXISTS file(id TEXT PRIMARY KEY, conv TEXT, name TEXT, type TEXT, size INTEGER);
      CREATE TABLE IF NOT EXISTS part(file TEXT, i INTEGER, data BLOB, PRIMARY KEY(file, i));
      CREATE TABLE IF NOT EXISTS offer(id TEXT PRIMARY KEY, conv TEXT, title TEXT, price INTEGER, days INTEGER, half INTEGER, link TEXT, link2 TEXT, state TEXT, due INTEGER, t INTEGER);
      CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT);
      CREATE TABLE IF NOT EXISTS sess(h TEXT PRIMARY KEY, until INTEGER);
      CREATE TABLE IF NOT EXISTS push(endpoint TEXT PRIMARY KEY, conv TEXT, p256dh TEXT, auth TEXT);
      CREATE TABLE IF NOT EXISTS gate(k TEXT PRIMARY KEY, n INTEGER, until INTEGER);`);
    // msg.tr: what Qadir reads in Roman Urdu (NULL = not translated yet, '' = not needed); conv.tongue: the language the customer writes
    for (const add of ['msg ADD COLUMN tr TEXT', "conv ADD COLUMN tongue TEXT DEFAULT ''"]) try { this.sql.exec('ALTER TABLE ' + add); } catch {}
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => { if (await ctx.storage.getAlarm() === null) await ctx.storage.setAlarm(Date.now() + DAY); });
  }

  rows(q, ...v) { return this.sql.exec(q, ...v).toArray(); }
  row(q, ...v) { return this.rows(q, ...v)[0]; }
  kv(k) { return this.row('SELECT v FROM kv WHERE k=?', k)?.v; }
  put(k, v) { this.sql.exec('INSERT OR REPLACE INTO kv VALUES (?,?)', k, v); }
  async keys() {
    if (!this.kv('push')) this.put('push', JSON.stringify(await newKeys()));
    return JSON.parse(this.kv('push'));
  }
  gate(k, max, span) {
    const now = Date.now(), g = this.row('SELECT * FROM gate WHERE k=?', k);
    if (!g || g.until < now) this.sql.exec('INSERT OR REPLACE INTO gate VALUES (?,1,?)', k, now + span);
    else if (g.n >= max) throw new Bad('slow', 429);
    else this.sql.exec('UPDATE gate SET n=n+1 WHERE k=?', k);
  }
  // an address is only kept as a salted hash, and only until the limit that needs it has run out
  async anon(request) {
    if (!this.kv('salt')) this.put('salt', random(16));
    return (await sha(this.kv('salt') + (request.headers.get('x-ip') || ''))).slice(0, 24);
  }

  async alarm() {
    const now = Date.now();
    for (const c of this.rows('SELECT id FROM conv WHERE last<?', now - KEEP)) this.erase(c.id);
    this.sql.exec('DELETE FROM gate WHERE until<?', now);
    this.sql.exec('DELETE FROM sess WHERE until<?', now);
    await this.ctx.storage.setAlarm(now + DAY);
  }
  erase(id) {
    for (const f of this.rows('SELECT id FROM file WHERE conv=?', id)) this.sql.exec('DELETE FROM part WHERE file=?', f.id);
    for (const t of ['file', 'msg', 'push', 'offer']) this.sql.exec(`DELETE FROM ${t} WHERE conv=?`, id);
    this.sql.exec('DELETE FROM conv WHERE id=?', id);
    for (const ws of this.ctx.getWebSockets('c:' + id)) ws.close(4001, 'gone');
  }

  // ---- live connections ----
  tell(tag, data) { const text = JSON.stringify(data); for (const ws of this.ctx.getWebSockets(tag)) try { ws.send(text); } catch {} }
  here(tag, fresh) {
    return this.ctx.getWebSockets(tag).some(ws => { const a = ws.deserializeAttachment(); return a && a.here && Date.now() - a.t < fresh; });
  }
  online() { return this.here('desk', 2.5 * MIN); }
  socket(data, tags) {
    const [mine, theirs] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(theirs, tags);
    theirs.serializeAttachment({ ...data, here: false, t: Date.now() });
    return new Response(null, { status: 101, webSocket: mine });
  }
  status(before) { const now = this.online(); if (now !== before) this.tell('v', { online: now }); }

  async webSocketMessage(ws, text) {
    if (typeof text !== 'string' || text.length > 400) return;
    let d; try { d = JSON.parse(text); } catch { return; }
    const a = ws.deserializeAttachment();
    if (!a || !d || typeof d !== 'object') return;
    const id = a.r === 'v' ? a.c : line(d.c, 40);
    if (typeof d.here === 'boolean') {
      const before = this.online();
      ws.serializeAttachment({ ...a, here: d.here, t: Date.now() });
      if (a.r === 'q') this.status(before); else this.tell('desk', { c: id, here: this.here('c:' + id, DAY) });
    }
    if (d.typing && id) this.tell(a.r === 'v' ? 'desk' : 'c:' + id, { c: a.r === 'v' ? id : undefined, typing: 1 });
    if (Number.isSafeInteger(d.seen) && id) this.seen(a.r, id, d.seen);
  }
  seen(role, id, upto) {
    const top = this.row('SELECT max(id) m FROM msg WHERE conv=?', id)?.m;
    if (!top) return;
    upto = Math.min(upto, top);
    const col = role === 'v' ? 'seenv' : 'seenq';
    if (this.row(`SELECT ${col} s FROM conv WHERE id=?`, id).s >= upto) return;
    this.sql.exec(`UPDATE conv SET ${col}=?${role === 'q' ? ', unread=0' : ''} WHERE id=?`, upto, id);
    if (role === 'v') this.tell('desk', { c: id, seen: upto });
    else { this.tell('c:' + id, { seen: upto }); this.tell('desk', { c: id, unread: 0 }); }
  }
  async webSocketClose(ws, code) {
    const a = ws.deserializeAttachment();
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code, ''); } catch {}
    this.left(ws, a);
  }
  async webSocketError(ws) { this.left(ws, ws.deserializeAttachment()); }
  left(ws, a) {
    if (!a) return;
    const rest = tag => this.ctx.getWebSockets(tag).some(o => { const b = o !== ws && o.deserializeAttachment(); return b && b.here && Date.now() - b.t < (tag === 'desk' ? 2.5 * MIN : DAY); });
    if (a.r === 'q') { if (a.here && !rest('desk')) this.tell('v', { online: false }); }
    else this.tell('desk', { c: a.c, here: rest('c:' + a.c) });
  }

  // ---- messages ----
  shape(m) {
    const f = m.file ? JSON.parse(m.file) : undefined;
    return { i: m.id, w: m.who, x: m.text, f: f && !f.o ? f : undefined, o: f && f.o ? this.deal(f.o) : undefined, t: m.t, k: m.k || undefined, z: m.who === 'q' && m.tr ? 1 : undefined };
  }
  inner(m) { return { ...this.shape(m), u: m.tr || undefined }; }   // with the Roman Urdu text; only for Qadir
  deal(id) { const o = this.row('SELECT * FROM offer WHERE id=?', id); if (o) { delete o.conv; delete o.t; } return o; }
  list(id, own) { return this.rows('SELECT * FROM msg WHERE conv=? ORDER BY id DESC LIMIT 400', id).reverse().map(m => own ? this.inner(m) : this.shape(m)); }
  brief(c) {
    return { id: c.id, n: c.n, name: c.name, email: c.email, lang: c.lang, tongue: c.tongue, country: c.country, tz: c.tz, page: c.page, created: c.created, last: c.last, snip: c.snip, snipw: c.snipw, unread: c.unread,
      seen: c.seenv, blocked: c.blocked, ai: c.ai, here: this.here('c:' + c.id, DAY), bell: !!this.row('SELECT 1 y FROM push WHERE conv=? LIMIT 1', c.id) };
  }
  // the same message sent twice over a bad connection is stored once
  twice(id, k) { return k && this.rows('SELECT * FROM msg WHERE conv=? ORDER BY id DESC LIMIT 20', id).find(m => m.k === k); }
  save(c, who, text, file, k, mine) {
    const old = this.twice(c.id, k);
    if (old) return { m: this.shape(old), old: true };
    const t = Date.now(), tr = who === 'q' ? mine || '' : text ? null : '', snip = (mine || file && file.title || text || (file ? file.name : '')).slice(0, 120);
    const id = this.sql.exec('INSERT INTO msg(conv,who,text,file,k,t,tr) VALUES (?,?,?,?,?,?,?) RETURNING id', c.id, who, text, file ? JSON.stringify(file) : null, k || null, t, tr).one().id;
    this.sql.exec('UPDATE conv SET last=?, snip=?, snipw=?, unread=CASE ? WHEN \'v\' THEN unread+1 WHEN \'q\' THEN 0 ELSE unread END WHERE id=?', t, snip, who, who, c.id);
    if (who === 'q') this.sql.exec('UPDATE conv SET seenq=? WHERE id=?', id, c.id);
    if (who === 'v') this.sql.exec('UPDATE conv SET seenv=? WHERE id=?', id, c.id);
    const row = { id, who, text, file: file && JSON.stringify(file), t, k, tr }, m = this.shape(row);
    this.tell('c:' + c.id, { m });
    this.tell('desk', { m: this.inner(row), conv: this.brief(this.row('SELECT * FROM conv WHERE id=?', c.id)) });
    return { m };
  }
  // ---- translation ----
  // a message of the customer or the assistant, in Roman Urdu for Qadir; gives back the text he should read
  async explain(cid, id, text) {
    if (this.kv('tr') === '0' || !text) return text;
    const r = await translate(this.env, text, 'Roman Urdu', this.before(cid, id));
    const c = this.row('SELECT * FROM conv WHERE id=?', cid);
    if (!r || !c) return text;
    const own = /urdu|hindi/i.test(r.from) && !/[\u0600-\u06ff\u0900-\u097f]/.test(text) || r.text.trim() === text.trim(), who = this.row('SELECT who FROM msg WHERE id=?', id)?.who;
    this.sql.exec('UPDATE msg SET tr=? WHERE id=?', own ? '' : r.text, id);
    if (who === 'v' && (!c.tongue || text.trim().split(/\s+/).length > 2)) this.sql.exec('UPDATE conv SET tongue=? WHERE id=?', /^[\p{L} ()-]{2,40}$/u.test(r.from) ? r.from : c.tongue, cid);
    if (!own && this.row('SELECT max(id) m FROM msg WHERE conv=?', cid).m === id) this.sql.exec('UPDATE conv SET snip=? WHERE id=?', r.text.slice(0, 120), cid);
    this.tell('desk', { i: id, u: own ? undefined : r.text, conv: this.brief(this.row('SELECT * FROM conv WHERE id=?', cid)) });
    return own ? text : r.text;
  }
  before(cid, id) {
    return this.rows("SELECT who, text FROM msg WHERE conv=? AND id<? AND text<>'' ORDER BY id DESC LIMIT 4", cid, id).reverse().map(m => ({ v: 'Customer: ', q: 'Qadir: ', a: 'Assistant: ' })[m.who] + m.text.replace(/\s+/g, ' ').slice(0, 200)).join('\n');
  }
  // Qadir's words in the customer's language
  async words(c, text) {
    const to = c.tongue || tongueOf(c.lang);
    if (this.kv('tr') === '0' || /^roman urdu$/i.test(to)) return { text, sure: true };
    const r = await translate(this.env, text, to, this.before(c.id, Number.MAX_SAFE_INTEGER));
    if (!r) throw new Bad('words', 503);
    return { ...r, text: r.text.slice(0, MAX_TEXT) };
  }

  // one step of an offer; both sides see the card change at once
  step(role, c, b) {
    const o = this.row('SELECT * FROM offer WHERE id=? AND conv=?', line(b.id, 40), c.id);
    if (!o) throw new Bad('none', 404);
    const to = Object.hasOwn(STEPS[role], b.act) ? STEPS[role][b.act][o.state] : undefined;
    // half and half: the second payment ends the order. All at once: the customer's "everything is right" ends it.
    if (!to || (o.state === 'delivered' && (b.act === 'ok') === !!o.half)) throw new Bad('state', 409);
    if (b.act === 'paid' && !(o.state === 'accepted' ? o.link : o.link2)) throw new Bad('state', 409);
    this.sql.exec('UPDATE offer SET state=?, due=? WHERE id=?', to, to === 'paid' ? Date.now() + o.days * DAY : o.due, o.id);
    return this.changed(c, o.id, role === 'v');
  }
  changed(c, id, bell) {
    const o = this.deal(id);
    this.sql.exec('UPDATE conv SET last=?, snip=?, snipw=?, unread=unread+? WHERE id=?', Date.now(), 'Offer: ' + o.title, 'o', +bell, c.id);
    this.tell('c:' + c.id, { o });
    this.tell('desk', { o, conv: this.brief(this.row('SELECT * FROM conv WHERE id=?', c.id)) });
    return o;
  }
  async store(c, request, url) {
    const name = line(url.searchParams.get('n'), 200).replace(/[\\/:*?"<>|]+/g, '_').replace(/^\.+/, '').slice(-120);
    if (!NAMES.test(name)) throw new Bad('type', 415);
    const data = new Uint8Array(await request.arrayBuffer());
    if (!data.length || data.length > MAX_FILE) throw new Bad('big', 413);
    if (c.bytes + data.length > MAX_CONV || (this.row('SELECT sum(bytes) s FROM conv')?.s || 0) + data.length > MAX_ALL) throw new Bad('full', 413);
    const f = { id: random(18), name, size: data.length, type: picture(data) };
    this.ctx.storage.transactionSync(() => {
      this.sql.exec('INSERT INTO file VALUES (?,?,?,?,?)', f.id, c.id, name, f.type, f.size);
      for (let i = 0; i * PART < data.length; i++) this.sql.exec('INSERT INTO part VALUES (?,?,?)', f.id, i, data.slice(i * PART, (i + 1) * PART).buffer);
      this.sql.exec('UPDATE conv SET bytes=bytes+? WHERE id=?', f.size, c.id);
    });
    return f;
  }
  load(f) {
    if (!f) throw new Bad('none', 404);
    const out = new Uint8Array(f.size); let at = 0;
    for (const p of this.rows('SELECT data FROM part WHERE file=? ORDER BY i', f.id)) { out.set(new Uint8Array(p.data), at); at += p.data.byteLength; }
    return new Response(out, { headers: { 'content-type': f.type || 'application/octet-stream', 'content-disposition': (f.type ? 'inline' : 'attachment') + "; filename*=UTF-8''" + encodeURIComponent(f.name).replace(/['()*]/g, escape),
      'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox", 'cache-control': 'private, max-age=86400', 'x-robots-tag': 'noindex' } });
  }

  // ---- notifications ----
  async ring(subs, data) {
    const keys = await this.keys(); let ok = 0;
    await Promise.all(subs.map(async s => {
      try {
        const code = await push(s, data, keys, this.env.SITE || 'https://www.botrada.com');
        if (code === 404 || code === 410) this.sql.exec('DELETE FROM push WHERE endpoint=?', s.endpoint); else if (code < 300) ok++; else console.error('push', code);
      } catch (e) { console.error('push', e && e.message); }
    }));
    return ok;
  }
  async letter(subject, text, reply) {
    const to = this.kv('mail');
    if (!to || !this.env.EMAIL) return 'off';
    try {
      await this.env.EMAIL.send({ to, from: { email: 'chat@botrada.com', name: 'Botrada chat' }, ...(reply ? { replyTo: reply } : {}), subject: line(subject, 150), text });
      return 'ok';
    } catch (e) { console.error('mail', e && (e.code || e.message)); return String(e && (e.code || e.message) || 'error').slice(0, 120); }
  }
  title(c) { return c.name || 'Visitor ' + c.n; }
  async notify(c, text, always) {
    if (this.online() && !always) return;
    const from = this.title(c) + (c.country ? ' (' + c.country + ')' : '');
    await this.ring(this.rows('SELECT * FROM push WHERE conv IS NULL'), { t: from, b: text.slice(0, 200), u: '/inbox#c=' + c.id, g: c.id });
    const now = Date.now();
    if (this.kv('mail') && (always || now - (this.row('SELECT mailed m FROM conv WHERE id=?', c.id)?.m || 0) > 15 * MIN)) {
      this.sql.exec('UPDATE conv SET mailed=? WHERE id=?', now, c.id);
      await this.letter('Botrada chat: ' + from, text + '\n\n--\nJawab yahan do: https://www.botrada.com/inbox#c=' + c.id + (c.email ? '\nCustomer ka email: ' + c.email : ''), c.email);
    }
  }

  // ---- the visitor's side: /api/talk/... ----
  async visitor(token) { return token ? this.row('SELECT * FROM conv WHERE key=?', await sha(token)) : undefined; }
  async begin(request, b) {
    this.gate('new:' + await this.anon(request), 15, DAY); this.gate('new', 300, DAY);
    const token = random(32), id = random(12), now = Date.now(), key = await sha(token);
    this.sql.exec('INSERT INTO conv(id,key,n,lang,country,tz,page,created,last) VALUES (?,?,(SELECT coalesce(max(n),0)+1 FROM conv),?,?,?,?,?,?)', id, key, line(b.lang, 12), line(request.headers.get('x-country'), 4), line(b.tz, 40), line(b.page, 120), now, now);
    return [this.row('SELECT * FROM conv WHERE id=?', id), { 'set-cookie': 'bt=' + token + '; Path=/api/talk; HttpOnly; Secure; SameSite=Strict; Max-Age=31536000' }];
  }
  wantsAi(c) {
    if (this.kv('ai') === '0' || !c.ai || c.blocked || this.online()) return false;
    const q = this.row("SELECT t FROM msg WHERE conv=? AND who='q' ORDER BY id DESC LIMIT 1", c.id);
    return !q || Date.now() - q.t > QUIET;
  }
  async talk(request, url, action, id) {
    let c = await this.visitor(cookie(request, 'bt')), headers = {};
    if (request.method === 'GET') {
      if (action === 'live') { if (!c) throw new Bad('none', 404); return this.socket({ r: 'v', c: c.id }, ['v', 'c:' + c.id]); }
      if (action === 'file') return this.load(c && this.row('SELECT * FROM file WHERE id=? AND conv=?', id, c.id));
      if (action) throw new Bad('none', 404);
      return json({ online: this.online(), key: (await this.keys()).pub, conv: c ? { name: c.name, email: c.email, seen: c.seenq, read: c.seenv, bell: !!this.row('SELECT 1 y FROM push WHERE conv=? LIMIT 1', c.id) } : null, list: c ? this.list(c.id) : [] });
    }
    if (c && c.blocked) throw new Bad('blocked', 403);
    if (action === 'send' || action === 'file') {
      const b = action === 'send' ? await request.json() : { lang: url.searchParams.get('lang'), tz: url.searchParams.get('tz'), page: url.searchParams.get('page'), k: url.searchParams.get('k') };
      const text = action === 'send' ? block(b.text) : '';
      if (action === 'send' && !text) throw new Bad('empty');
      if (action === 'file' && !NAMES.test(line(url.searchParams.get('n'), 200))) throw new Bad('type', 415);
      if (!c) [c, headers] = await this.begin(request, b);
      const k = line(b.k, 24), old = this.twice(c.id, k);
      if (old) return json({ m: this.shape(old), online: this.online(), ai: false });
      this.gate('m:' + c.id, 40, 10 * MIN);
      if (action === 'file') this.gate('f:' + c.id, 15, 60 * MIN);
      const { m } = this.save(c, 'v', text, action === 'file' ? await this.store(c, request, url) : null, k);
      this.ctx.waitUntil(this.explain(c.id, m.i, m.x).then(own => this.notify(c, own || 'File: ' + m.f.name)));
      return json({ m, online: this.online(), ai: action === 'send' && this.wantsAi(c) }, 200, headers);
    }
    if (!c) throw new Bad('none', 404);
    const b = await request.json();
    if (action === 'who') {
      const name = line(b.name, 60), email = mail(b.email);
      if (b.email && !email) throw new Bad('email');
      this.sql.exec('UPDATE conv SET name=?, email=? WHERE id=?', name || c.name, email || c.email, c.id);
      this.tell('desk', { conv: this.brief(this.row('SELECT * FROM conv WHERE id=?', c.id)) });
      return json({ ok: 1 });
    }
    if (action === 'push') { this.subscribe(b, c.id); return json({ ok: 1 }); }
    if (action === 'offer') {
      this.gate('m:' + c.id, 40, 10 * MIN);
      const o = this.step('v', c, b);
      const say = { accepted: 'Offer ACCEPT ho gayi', declined: 'Offer se inkar kar diya', claimed: 'Customer kehta hai payment kar di. Apna account check karo', claimed2: 'Customer kehta hai baqi payment kar di. Apna account check karo', done: 'Customer ne kaam theek maan liya' }[o.state];
      this.ctx.waitUntil(this.notify(c, say + ': ' + o.title + ' ($' + o.price / 100 + ')', true));
      return json({ o });
    }
    throw new Bad('none', 404);
  }
  subscribe(b, conv) {
    const e = b && b.endpoint, k = b && b.keys || {};
    if (typeof e !== 'string' || !allowed(e) || !/^[\w-]{80,100}=*$/.test(k.p256dh) || !/^[\w-]{20,30}=*$/.test(k.auth)) throw new Bad('push');
    const old = this.rows('SELECT endpoint FROM push WHERE conv IS ?', conv);
    if (old.length >= 5) this.sql.exec('DELETE FROM push WHERE endpoint=?', old[0].endpoint);
    this.sql.exec('INSERT OR REPLACE INTO push VALUES (?,?,?,?)', e, conv, k.p256dh, k.auth);
  }
  // called by the worker, which runs the assistant outside this object
  async history(token) {
    const c = await this.visitor(token);
    if (!c || !this.wantsAi(c)) return null;
    this.gate('a:' + c.id, 30, DAY); this.gate('a', 600, DAY);
    return this.rows('SELECT * FROM msg WHERE conv=? ORDER BY id DESC LIMIT 10', c.id).reverse().map(m => ({ w: m.who, x: m.text || '[' + (JSON.parse(m.file).title || 'file: ' + JSON.parse(m.file).name) + ']' }));
  }
  async assistant(token, text) {
    const c = await this.visitor(token);
    if (!c || !this.wantsAi(c)) return null;      // Qadir has come online in the meantime
    const { m } = this.save(c, 'a', text, null, '');
    this.ctx.waitUntil(this.explain(c.id, m.i, m.x));
    return m;
  }

  // ---- Qadir's side: /api/inbox/... ----
  fresh() { return !!this.env.SETUP_HASH && this.kv('setup') !== this.env.SETUP_HASH; }
  async session() {
    const token = random(32), life = 180 * DAY;
    this.sql.exec('INSERT INTO sess VALUES (?,?)', await sha(token), Date.now() + life);
    return { 'set-cookie': 'bd=' + token + '; Path=/api/inbox; HttpOnly; Secure; SameSite=Strict; Max-Age=' + life / 1000 };
  }
  async inbox(request, url, action, id) {
    const token = cookie(request, 'bd'), h = token ? await sha(token) : '', post = request.method === 'POST';
    if (post && (action === 'setup' || action === 'login')) {
      this.gate('l:' + await this.anon(request), 10, 15 * MIN); this.gate('l', 100, 60 * MIN);
      const b = await request.json(), pass = typeof b.password === 'string' ? b.password.slice(0, 200) : '';
      if (action === 'setup') {
        if (!this.fresh() || !same(await sha(line(b.code, 80)), this.env.SETUP_HASH)) throw new Bad('code', 403);
        if (pass.length < 10) throw new Bad('short');
        const salt = random(16);
        this.put('pass', salt + ':' + await hash(pass, salt)); this.put('setup', this.env.SETUP_HASH);
        if (mail(b.mail)) this.put('mail', mail(b.mail));
        this.sql.exec('DELETE FROM sess');
        for (const ws of this.ctx.getWebSockets('desk')) ws.close(4003, 'login');
      } else {
        const [salt, want] = (this.kv('pass') || ':').split(':');
        if (!want || !same(await hash(pass, salt), want)) throw new Bad('wrong', 403);
      }
      return json({ ok: 1 }, 200, await this.session());
    }
    const s = h && this.row('SELECT * FROM sess WHERE h=? AND until>?', h, Date.now());
    if (!s) return json({ error: 'login', setup: this.fresh() }, 401);
    if (!post) {
      if (action === 'live') return this.socket({ r: 'q' }, ['desk', 's:' + h.slice(0, 40)]);
      if (action === 'file') return this.load(this.row('SELECT * FROM file WHERE id=?', id));
      if (action === 'c') {
        const c = this.row('SELECT * FROM conv WHERE id=?', id);
        if (!c) throw new Bad('none', 404);
        if (this.kv('tr') !== '0') this.ctx.waitUntil((async () => { for (const m of this.rows("SELECT id, text FROM msg WHERE conv=? AND tr IS NULL AND who<>'q' ORDER BY id DESC LIMIT 8", c.id)) await this.explain(c.id, m.id, m.text); })());
        return json({ conv: this.brief(c), list: this.list(c.id, true) });
      }
      if (action) throw new Bad('none', 404);
      return json({ list: this.rows('SELECT * FROM conv ORDER BY last DESC LIMIT 150').map(c => this.brief(c)), key: (await this.keys()).pub, ai: this.kv('ai') !== '0', tr: this.kv('tr') !== '0', mail: this.kv('mail') || '', bells: this.rows('SELECT 1 FROM push WHERE conv IS NULL').length,
        used: this.row('SELECT sum(bytes) s FROM conv')?.s || 0 });
    }
    if (action === 'file') {
      const c = this.row('SELECT * FROM conv WHERE id=?', url.searchParams.get('c') || '');
      if (!c) throw new Bad('none', 404);
      const k = line(url.searchParams.get('k'), 24), old = this.twice(c.id, k);
      return json({ m: old ? this.inner(old) : this.answered(c, '', await this.store(c, request, url), k) });
    }
    const b = await request.json();
    if (action === 'logout') {
      this.sql.exec('DELETE FROM sess WHERE h=?', h);
      for (const ws of this.ctx.getWebSockets('s:' + h.slice(0, 40))) ws.close(4003, 'login');
      return json({ ok: 1 }, 200, { 'set-cookie': 'bd=; Path=/api/inbox; HttpOnly; Secure; SameSite=Strict; Max-Age=0' });
    }
    if (action === 'set') {
      if (typeof b.ai === 'boolean') this.put('ai', b.ai ? '1' : '0');
      if (typeof b.tr === 'boolean') this.put('tr', b.tr ? '1' : '0');
      if (typeof b.mail === 'string') { if (b.mail.trim() && !mail(b.mail)) throw new Bad('email'); this.put('mail', mail(b.mail)); }
      return json({ ok: 1 });
    }
    if (action === 'push') { this.subscribe(b, null); return json({ ok: 1 }); }
    if (action === 'try') { const t0 = Date.now(); try { return json({ ...await once(this.env, line(b.model, 80), block(b.text), line(b.to, 40) || 'English'), ms: Date.now() - t0 }); } catch (e) { return json({ error: String(e && e.message).slice(0, 200), ms: Date.now() - t0 }); } }
    if (action === 'test') {
      const bells = await this.ring(this.rows('SELECT * FROM push WHERE conv IS NULL'), { t: 'Botrada inbox', b: 'Khabar sahi aa rahi hai.', u: '/inbox', g: 'test' });
      return json({ bells, mail: await this.letter('Botrada chat: test', 'Email ki khabar sahi aa rahi hai.\n\nInbox: https://www.botrada.com/inbox') });
    }
    const c = this.row('SELECT * FROM conv WHERE id=?', line(b.c, 40));
    if (!c) throw new Bad('none', 404);
    if (action === 'send') {
      const text = block(b.text);
      if (!text) throw new Bad('empty');
      const k = line(b.k, 24), old = this.twice(c.id, k);
      if (old) return json({ m: this.inner(old) });
      if (b.raw === true) return json({ m: this.answered(c, text, null, k, block(b.mine)) });   // seen and approved by Qadir
      const r = await this.words(c, text);
      if (!r.sure) return json({ check: { text: r.text, sense: r.sense, doubt: r.doubt, number: r.number } });     // not understood for certain: Qadir is asked first
      return json({ m: this.answered(c, r.text, null, k, r.text === text ? '' : text) });
    }
    if (action === 'offer') {
      if (b.id) {
        if (b.act !== 'link') { const o = this.step('q', c, b); this.poke(c, o.title); return json({ o }); }
        const o = this.row('SELECT * FROM offer WHERE id=? AND conv=?', line(b.id, 40), c.id);
        if (!o || ['declined', 'off', 'done'].includes(o.state)) throw new Bad('state', 409);
        const second = ['paid', 'delivered', 'claimed2'].includes(o.state);
        this.sql.exec(`UPDATE offer SET ${second ? 'link2' : 'link'}=? WHERE id=?`, payLink(b.link), o.id);
        this.poke(c, o.title);
        return json({ o: this.changed(c, o.id, false) });
      }
      const title = line(b.title, 120), price = Math.round(Number(b.price) * 100), days = Math.round(Number(b.days)), k = line(b.k, 24), old = this.twice(c.id, k);
      if (old) return json({ m: this.inner(old) });
      if (!title || !(price >= 500 && price <= 2000000) || !(days >= 1 && days <= 365)) throw new Bad('offer');
      const link = payLink(b.link), id = random(12), text = block(b.text), ok = b.raw === true, plain = v => ({ text: v, sure: true });
      const [t, x] = await Promise.all([ok ? plain(block(b.title2) || title) : this.words(c, title), ok ? plain(block(b.text2) || text) : text ? this.words(c, text) : plain('')]);
      if (!t.sure || !x.sure) return json({ check: { title2: t.text, text2: x.text, sense: [t.sense || title, x.sense || text].filter(Boolean).join('\n'), doubt: [t.doubt, x.doubt].filter(Boolean).join(', '), number: t.number || x.number } });
      const mine = t.text === title && x.text === text ? '' : title + (text ? '\n' + text : ''), name = line(t.text, 160);
      this.sql.exec('INSERT INTO offer VALUES (?,?,?,?,?,?,?,?,?,?,?)', id, c.id, name, price, days, b.half === true ? 1 : 0, link, '', 'sent', 0, Date.now());
      return json({ m: this.answered(c, x.text, { o: id, title: 'Offer: ' + name }, k, mine) });
    }
    if (action === 'conv') {
      if (b.erase === true) { this.erase(c.id); this.tell('desk', { c: c.id, gone: 1 }); return json({ ok: 1 }); }
      if (b.read === true) this.sql.exec('UPDATE conv SET unread=0 WHERE id=?', c.id);
      if (typeof b.blocked === 'boolean') this.sql.exec('UPDATE conv SET blocked=? WHERE id=?', +b.blocked, c.id);
      if (typeof b.ai === 'boolean') this.sql.exec('UPDATE conv SET ai=? WHERE id=?', +b.ai, c.id);
      if (typeof b.name === 'string') this.sql.exec('UPDATE conv SET name=? WHERE id=?', line(b.name, 60), c.id);
      return json({ conv: this.brief(this.row('SELECT * FROM conv WHERE id=?', c.id)) });
    }
    throw new Bad('none', 404);
  }
  answered(c, text, file, k, mine) {
    const { m, old } = this.save(c, 'q', text, file, k, mine);
    if (!old) this.poke(c, text || file.title || file.name);
    return { ...m, u: mine || undefined };
  }
  // tells the customer's browser, unless the chat is open in front of him
  poke(c, text) {
    if (this.here('c:' + c.id, DAY)) return;
    const subs = this.rows('SELECT * FROM push WHERE conv=?', c.id);
    if (subs.length) this.ctx.waitUntil(this.ring(subs, { t: 'Qadir Ali, Botrada', b: text.slice(0, 200), u: '/contact#chat', g: 'botrada-chat' }));
  }

  async fetch(request) {
    const url = new URL(request.url), [, , side, action = '', id = ''] = url.pathname.split('/');
    try { return await (side === 'talk' ? this.talk(request, url, action, id) : this.inbox(request, url, action, id)); }
    catch (e) {
      if (e instanceof Bad) return json({ error: e.message }, e.status);
      if (e instanceof SyntaxError) return json({ error: 'bad' }, 400);
      console.error('desk', side, action, e && e.stack);
      return json({ error: 'busy' }, 500);
    }
  }
}
