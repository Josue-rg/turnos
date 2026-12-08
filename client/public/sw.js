/* ─────────────────────────────────────────────────────────────────────────────
 * Service worker de Turnos.
 *
 * La app vive bajo un subpath (/pro-3/ o /pro-3-test/), así que el cascarón y
 * el fallback se calculan a partir del scope real del service worker.
 *
 * Estrategia deliberadamente conservadora para que NUNCA rompa el despliegue:
 *   - El cascarón de la app se sirve de red y, si falla, de caché.
 *   - Los assets con hash se cachean (son inmutables).
 *   - La API NUNCA se cachea: los datos de citas siempre deben ser frescos.
 * ──────────────────────────────────────────────────────────────────────────── */
const BASE = new URL(self.registration.scope).pathname; // ej. "/pro-3/"
const CACHE = 'turnos-v2';
const SHELL = [
  BASE,
  `${BASE}index.html`,
  `${BASE}manifest.webmanifest`,
  `${BASE}icons/icon-192.png`,
];
const API_PATH = /\/api(\/|$)/;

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
  // Datos: siempre red, aunque el prefijo del proxy no sea exactamente "/api".
  if (API_PATH.test(url.pathname)) return;

  // Navegación: red primero, caché como respaldo (modo offline).
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => (await caches.match(`${BASE}index.html`)) || Response.error()),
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
