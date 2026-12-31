// Web Push (RFC 8291 and 8292) with nothing but WebCrypto: sends one encrypted notification to one browser.
const enc = new TextEncoder();
const HOSTS = /^(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)$/;   // the push services of Chrome, Firefox, Safari and Edge

export const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64 = text => Uint8Array.from(atob(String(text).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };

export function allowed(endpoint) {
  try { const u = new URL(endpoint); return u.protocol === 'https:' && !u.port && HOSTS.test(u.hostname) && endpoint.length < 1000; } catch { return false; }
}

export async function newKeys() {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  return { pub: b64(await crypto.subtle.exportKey('raw', pair.publicKey)), jwk: await crypto.subtle.exportKey('jwk', pair.privateKey) };
}

async function hkdf(salt, secret, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

export async function encrypt(text, p256dh, auth) {
  const theirs = unb64(p256dh), secret = unb64(auth);
  const mine = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', mine.publicKey));
  const key = await crypto.subtle.importKey('raw', theirs, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: key }, mine.privateKey, 256));
  const ikm = await hkdf(secret, shared, join(enc.encode('WebPush: info\0'), theirs, pub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await crypto.subtle.importKey('raw', await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['encrypt']);
  const iv = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cek, join(enc.encode(text), new Uint8Array([2]))));
  return join(salt, new Uint8Array([0, 0, 16, 0, pub.length]), pub, body);   // record size 4096
}

export async function token(endpoint, keys, site) {
  const part = o => b64(enc.encode(JSON.stringify(o)));
  const text = part({ typ: 'JWT', alg: 'ES256' }) + '.' + part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: site });
  const key = await crypto.subtle.importKey('jwk', keys.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return text + '.' + b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(text)));
}

// the HTTP status of the push service; 404 and 410 mean that the browser no longer wants messages
export async function push(sub, data, keys, site) {
  if (!allowed(sub.endpoint)) return 410;
  const r = await fetch(sub.endpoint, {
    method: 'POST', body: await encrypt(JSON.stringify(data), sub.p256dh, sub.auth),
    headers: { authorization: 'vapid t=' + await token(sub.endpoint, keys, site) + ', k=' + keys.pub, 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '172800', urgency: 'high' },
  });
  return r.status;
}
