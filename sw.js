
const CACHE_NAME = 'Timegrid-studio-v10.2.6';

const APP_FILES = [
  './',
  './index.html',
  './styles.css',
  './script.js',
  './manifest.json',
  './logo.png',
  './shared/design-system.css',
  './modules/canvas/',
  './modules/canvas/index.html',
  './modules/canvas/styles.css',
  './modules/canvas/script.js',
  './modules/canvas/logo2.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_FILES))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key.startsWith('timegrid-studio-') &&
                         key !== CACHE_NAME)
          .map(key => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);

  // No interceptar servicios externos.
  if (url.origin !== self.location.origin) return;

  // Las navegaciones priorizan la versión del servidor.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME)
              .then(cache => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;

          const base = self.registration.scope;
          const isCanvas = url.pathname.includes('/modules/canvas');
          return caches.match(
            isCanvas
              ? new URL('modules/canvas/index.html', base).href
              : new URL('index.html', base).href
          );
        })
    );
    return;
  }

  // Los recursos locales utilizan primero la caché.
  event.respondWith(
    caches.match(request).then(cached => {
      if (cached) return cached;

      return fetch(request).then(response => {
        if (response.ok && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME)
            .then(cache => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});
