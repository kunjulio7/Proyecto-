// Modo sin conexión: siempre se intenta la red primero (para tener los datos del día) y,
// si no hay conexión, se sirve la última copia. Los datos guardados siguen cifrados.
// La GitHub Action sustituye __VERSION__ en cada publicación, lo que limpia lo antiguo.
const CACHE = 'panel-__VERSION__';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
  e.respondWith(fetch(r).then((res) => {
    if (res.ok) { const copia = res.clone(); caches.open(CACHE).then((c) => c.put(r, copia)); }
    return res;
  }).catch(() => caches.match(r).then((m) => m || caches.match(r, {ignoreSearch: true}))));
});
