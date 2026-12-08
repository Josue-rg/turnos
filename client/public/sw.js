/* ─────────────────────────────────────────────────────────────────────────────
 * Service worker de Turnos.
 *
 * Estrategia deliberadamente conservadora para que NUNCA rompa el despliegue:
 *   - El cascarón de la app se sirve de red y, si falla, de caché.
 *   - Los assets con hash se cachean (son inmutables).
 *   - /api/ NUNCA se cachea: los datos de citas siempre deben ser frescos.
 * ──────────────────────────────────────────────────────────────────────────── */
const CACHE = 'turnos-v1';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return; // datos: siempre red

  // Navegación: red primero, caché como respaldo (modo offline).
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => (await caches.match('/index.html')) || Response.error()),
    );
    return;
  }

  // Estáticos: caché primero, luego red.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined);
        }
        return response;
      });
    }),
  );
});
