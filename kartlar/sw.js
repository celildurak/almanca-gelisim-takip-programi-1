// Ağ varsa güncel dosya, yoksa kayıtlı kopya.
const C = 'kartlarim-v2';
const FILES = ['./', 'index.html', 'srs.js', 'app.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'vendor/jszip.min.js', 'vendor/sql-wasm.js', 'vendor/sql-wasm.wasm', 'vendor/fzstd.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('kartlarim-') && n !== C).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(C), hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (!hit) return net;
    // Yavaş bağlantıda bekletme.
    return Promise.race([net.catch(() => hit), new Promise(ok => setTimeout(ok, 2500, hit))]);
  })());
});
