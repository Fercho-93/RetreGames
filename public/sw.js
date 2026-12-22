// Deja el juego disponible sin conexión. vite.config.ts rellena la caché y la lista al compilar.
const CACHE = '__CACHE__';
const ARCHIVOS = [/* __ARCHIVOS__ */];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(ARCHIVOS.map(a => new Request(a, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(claves => Promise.all(claves.filter(k => k.startsWith('retre-') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.endsWith('/version.json')) return;
  if (e.request.mode === 'navigate') {
    // Primero la red: abrir el juego siempre trae la última versión.
    e.respondWith(fetch(e.request.url, { cache: 'no-cache' }).catch(() => caches.match('./')));
  } else {
    e.respondWith(caches.match(e.request, { ignoreVary: true }).then(r => r ?? fetch(e.request)));
  }
});
