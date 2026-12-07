const CACHE_NAME = 'ramtech-shell-v22';
const APP_SHELL = [
  './index.html',
  './assets/css/ramtech-main.css',
  './product.html',
  './track-order.html',
  './manifest.webmanifest',
  './iran-locations.json',
  './assets/ram-tech-logo.svg',
  './assets/ram-tech-hero.svg',
  './assets/ram-tech-app-icon.svg',
  './assets/ramtech-royal-luxury.css',
  './assets/ramtech-purchase-advisor.js',
  './assets/ramtech-royal-stage2.css',
  './assets/ramtech-storefront-experience.js',
  './assets/ramtech-royal-stage3.css',
  './assets/ramtech-storefront-stage3.js',
  './assets/ramtech-royal-stage4.css',
  './assets/ramtech-install-banner.css',
  './assets/ramtech-install-banner.js',
  './assets/ramtech-storefront-stage4.js',
  './assets/products/cable-typec.svg',
  './assets/products/charger-usb.svg',
  './assets/products/earphones-wired.svg',
  './assets/products/flash-32gb.svg',
  './assets/products/keyboard-usb.svg',
  './assets/products/memory-card-64gb.svg',
  './assets/products/mouse-usb.svg',
  './assets/products/phone-holder.svg',
  './assets/products/powerbank-10000.svg',
  './assets/products/speaker-bluetooth.svg'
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
      const cached = await caches.match(request) || await caches.match(cleanUrl.href);
      const refresh = fetch(request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
        }
        return response;
      });
      if (cached) {
        event.waitUntil(refresh.catch(() => {}));
        return cached;
      }
      try { return await refresh; }
      catch (_) { return (await caches.match('./index.html')) || Response.error(); }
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
