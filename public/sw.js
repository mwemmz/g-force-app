// Shows alerts from G-Force. It does not cache anything.
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data.json(); } catch (e) { /* show the plain alert below */ }
  event.waitUntil(self.registration.showNotification('G-Force', {
    body: d.body || 'You have a new message.',
    icon: '/icons/icon-192.png',
    badge: '/icons/badge.png',
    tag: d.tag || 'gf',
    renotify: true,
    data: { url: d.url || '/client-dashboard/messages' },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // Only ever open a page of this site.
  const target = new URL(event.notification.data.url, self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of open) {
      if ('focus' in c) { await c.focus(); if ('navigate' in c) await c.navigate(target.href).catch(() => null); return; }
    }
    await self.clients.openWindow(target.href);
  })());
});
