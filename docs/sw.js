// Shows a notification when there is a new message in the chat. It does nothing else: no page is stored or changed.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.t || 'Botrada', { body: d.b || '', tag: d.g || 'botrada', renotify: true, icon: '/assets/icon-192.png', badge: '/assets/badge.png', data: { u: d.u || '/' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const to = new URL(e.notification.data && e.notification.data.u || '/', self.location.origin);
  if (to.origin !== self.location.origin) return;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(all => {
    const inbox = to.pathname === '/inbox', open = all.find(c => (new URL(c.url).pathname === '/inbox') === inbox);
    if (!open) return self.clients.openWindow(to.href);
    open.postMessage({ go: to.hash });
    return open.focus();
  }));
});
