// VidyaMura Service Worker
// Purpose: satisfies Chrome/Android's PWA installability requirement
// (a registered service worker with a fetch handler + a valid manifest).
const CACHE = 'vidyamura-v1';
const SHELL = ['./', './manifest.json', './icon-192.png', './icon-512.png'];
const CDN = ['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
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
  if (req.method !== 'GET' || (url.origin !== self.location.origin && !CDN.includes(url.hostname))) return;
  event.respondWith(
    fetch(req).then(res => {
      if (res.ok || res.type === 'opaque') {
        const copy = res.clone();
        event.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)));
      }
      return res;
    }).catch(async () =>
      (await caches.match(req)) ||
      (req.mode === 'navigate' && (await caches.match('./'))) ||
      Response.error()
    )
  );
});

// ── Web Push: timer alarm delivered via Cloudflare Worker ──
self.addEventListener('push', (event) => {
  if (!event.data) return;
  const data = event.data.json();
  event.waitUntil(
    self.registration.showNotification(data.title || 'VidyaMura', {
      body: data.body || '',
      tag: data.tag,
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
      return self.clients.openWindow('/');
    })
  );
});
