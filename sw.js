const CACHE_NAME = 'ramtech-shell-v30';
const APP_SHELL = [
  './index.html',
  './product.html',
  './track-order.html',
  './manifest.webmanifest',
  './assets/ramtech-css-head-core.bundle.css',
  './assets/ramtech-css-head-premium-combined.bundle.css',
  './assets/ramtech-css-body-combined.bundle.css',
  './assets/ram-tech-logo.svg',
  './assets/ram-tech-app-icon.svg',
  './assets/ram-tech-hero.svg'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('ramtech-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (['/admin.html','/admin-insights.html','/backup.html','/customer-ops.html','/store-tools.html','/support-chat.html','/warranty.html'].some(path => url.pathname.endsWith(path))) return;
  if (url.pathname.includes('/rest/v1/') || url.pathname.includes('/functions/v1/')) return;
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cleanUrl = new URL(request.url);
      cleanUrl.search = '';
      // Always try the current network document first. Never paint stale HTML
      // and then replace it with the live page after first render.
      try {
        const response = await fetch(request, { cache: 'no-store' });
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => {
            cache.put(request, copy);
            cache.put(cleanUrl.href, copy);
          });
        }
        return response;
      } catch (_) {
        // Offline fallback only: use the last known page if network is unavailable.
        return (await caches.match(request)) ||
               (await caches.match(cleanUrl.href)) ||
               (await caches.match('./index.html')) ||
               Response.error();
      }
    })());
    return;
  }
  // HTML, CSS and JavaScript must be refreshed from the network first.
  // This prevents an old cached design or script from flashing before the new version.
  if (request.destination === 'style' || request.destination === 'script' || request.destination === 'document') {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      try {
        const response = await fetch(request, { cache: 'no-cache' });
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      } catch (_) {
        return cached || Response.error();
      }
    })());
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response && response.ok) {
      const copy = response.clone();
      caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
    }
    return response;
  })));
});
