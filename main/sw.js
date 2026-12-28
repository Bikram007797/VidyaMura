// VidyaMura Service Worker
// Purpose: satisfies Chrome/Android's PWA installability requirement
// (a registered service worker with a fetch handler + a valid manifest).
const CACHE = 'vidyamura-v3';
const SHELL = ['./', './manifest.json', './icon-192.png', './icon-512.png'];
const CDN = ['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(SHELL.map(u => c.add(u)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('vidyamura-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Network first, saved copy when offline
self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || req.headers.has('range') || req.destination === 'audio' || (url.origin !== self.location.origin && !CDN.includes(url.hostname))) return;
  const fromNet = () => fetch(req).then(res => {
    if (res.status === 200 || res.type === 'opaque') {
      const copy = res.clone();
      event.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)));
    }
    return res;
  });
  // Libraries and fonts: saved copy first, refresh in the background
  if (CDN.includes(url.hostname)) {
    const net = fromNet();
    event.waitUntil(net.catch(() => {}));
    event.respondWith(caches.match(req).then(hit => hit || net));
    return;
  }
  event.respondWith(fromNet().catch(async () =>
    (await caches.match(req)) ||
    (req.mode === 'navigate' && (await caches.match('./'))) ||
    Response.error()
  ));
});

// ── Web Push: timer alarm delivered via Cloudflare Worker ──
self.addEventListener('push', (event) => {
  if (!event.data) return;
  const data = event.data.json();
  event.waitUntil(
    self.registration.showNotification(data.title || 'VidyaMura', {
      body: data.body || '',
      tag: data.tag || 'vidyamura-timer-alert',
      vibrate: [200, 100, 200],
      requireInteraction: true,
      renotify: true
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin) && 'focus' in client) return client.focus();
      }
      return self.clients.openWindow('./');
    })
  );
});
