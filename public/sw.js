// Semua halaman, data, dan foto selalu diambil dari server.
// Yang disimpan di perangkat hanya halaman pemberitahuan saat tidak ada koneksi.
const SIMPAN = 'luring-1'
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(SIMPAN).then(c => c.add(new Request('/luring.html', { cache: 'reload' })))) })
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(n => Promise.all(n.filter(x => x !== SIMPAN).map(x => caches.delete(x)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match('/luring.html')))
})
