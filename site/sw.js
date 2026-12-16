// Modo sin conexión: siempre se intenta la red primero (para tener los datos del día) y,
// si no hay conexión, se sirve la última copia. Los datos guardados siguen cifrados.
// La GitHub Action sustituye __VERSION__ en cada publicación, lo que limpia lo antiguo.
const CACHE = 'panel-__VERSION__';
// Los datos (cifrados) van en una caché que no se borra al publicar una versión nueva:
// así, si falla la red justo después de una publicación, sigue habiendo una copia.
const DATOS = 'panel-datos';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== DATOS).map((k) => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return;
  const datos = new URL(r.url).pathname.endsWith('/data.enc.json');
  const guardar = datos ? DATOS : CACHE;
  e.respondWith(fetch(r).then((res) => {
    if (res.ok) { const copia = res.clone(); caches.open(guardar).then((c) => c.put(datos ? 'data.enc.json' : r, copia)); }
    return res;
  }).catch(async () => {
    const m = datos ? await caches.open(DATOS).then((c) => c.match('data.enc.json')) : (await caches.match(r)) || (await caches.match(r, {ignoreSearch: true}));
    return m || Response.error();
  }));
});
