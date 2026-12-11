// Service Worker - Consultorio Dental PWA
// La página y el código siempre se piden a la red: nunca más página vieja en caché.
const CACHE_NAME = 'consultorio-v2';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(['/manifest.json', '/icon-192.png', '/icon-512.png']);
    })
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  const esCodigo = event.request.mode === 'navigate'
    || url.pathname.endsWith('.js')
    || url.pathname.endsWith('.css');

  // Página y código: siempre a la red primero, caché solo si no hay internet
  if (esCodigo) {
    event.respondWith(
      fetch(event.request).then((res) => {
        const copia = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copia));
        return res;
      }).catch(() => caches.match(event.request))
    );
    return;
  }

  // Lo demás (iconos, manifiesto): caché primero, red si no está
  event.respondWith(
    caches.match(event.request).then((res) => res || fetch(event.request))
  );
});
