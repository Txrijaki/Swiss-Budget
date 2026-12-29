const CACHE_NAME = 'sbo-pwa-v34';
const APP_SHELL = [
  './',
  './index.html',
  './app.css',
  './arctic.css',
  './premium.css',
  './mobile.css',
  './js/app.mjs',
  './js/core/index.mjs',
  './js/core/payroll-tax.mjs',
  './js/core/payroll.mjs',
  './js/core/finance.mjs',
  './js/core/months.mjs',
  './js/core/dashboard.mjs',
  './js/core/state.mjs',
  './js/core/backup.mjs',
  './js/core/operations.mjs',
  './js/core/memory-store.mjs',
  './js/modules/expense-labels.mjs',
  './js/modules/icons.mjs',
  './js/modules/expenses.mjs',
  './js/modules/finance.mjs',
  './js/modules/i18n.mjs',
  './js/modules/state.mjs',
  './js/modules/storage.mjs',
  './js/modules/months.mjs',
  './js/modules/dashboard.mjs',
  './js/modules/dashboard-view.mjs',
  './js/modules/month-view.mjs',
  './js/modules/payroll.mjs',
  './js/modules/payroll-tax.mjs',
  './js/modules/payroll-view.mjs',
  './js/modules/arctic-view.mjs',
  './js/modules/mobile-shell.mjs',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
];
const urls = new Set(
  APP_SHELL.map((path) => new URL(path, self.registration.scope).href),
);
let retiredOnNavigation = false;

async function retireOldCaches() {
  const keys = await caches.keys();
  await Promise.all(
    keys.filter((key) => key.startsWith('sbo-pwa-') && key !== CACHE_NAME)
      .map((key) => caches.delete(key)),
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(
        APP_SHELL.map((path) => new Request(path, { cache: 'reload' })),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Stop routing new requests through the old worker before retiring
      // its cache. The previous fetch handler calls caches.open on misses.
      await self.clients.claim();
      await retireOldCaches();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const appHome = url.origin + url.pathname;
  const key =
    request.mode === 'navigate' && urls.has(appHome) ? appHome : url.href;
  if (!urls.has(key)) return;
  if (request.mode === 'navigate' && !retiredOnNavigation) {
    retiredOnNavigation = true;
    event.waitUntil(retireOldCaches());
  }
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(key)) ?? fetch(request);
    })(),
  );
});
