// Service worker Li-Fi: simpan tampilan supaya cepat dibuka. Data (/api) selalu langsung ke server.
const VERSI = 'lifi-v98';
const CANGKANG = ['/', '/app.css', '/app.js', '/dikte.js', '/popover.js', '/geser-lembar.js', '/rumah-poster.js', '/rumah.js', '/halaman.js', '/maskot.js', '/manifest.webmanifest',
  '/fonts/kalcer-regular.woff2', '/fonts/archivo-latin-400-normal.woff2',
  '/fonts/archivo-latin-500-normal.woff2', '/fonts/archivo-latin-600-normal.woff2',
  '/fonts/archivo-latin-700-normal.woff2', '/fonts/special-elite-latin-400-normal.woff2',
  '/fonts/archivo-latin-800-normal.woff2', '/fonts/archivo-latin-800-italic.woff2', '/fonts/archivo-latin-900-italic.woff2', '/fonts/jetbrains-mono-latin-500-normal.woff2'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSI).then((c) => c.addAll(CANGKANG)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== VERSI).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  // Utamakan versi terbaru dari server; pakai simpanan hanya kalau offline.
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) { const salin = res.clone(); caches.open(VERSI).then((c) => c.put(e.request, salin)); }
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('/'))),
  );
});

// ------------------------------------------------------------------ notifikasi
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { judul: 'Li-Fi', pesan: e.data ? e.data.text() : '' }; }
  const judul = d.judul || 'Li-Fi';
  // Tombol hanya bisa dipakai di dalam Li-Fi; sebutkan pilihannya secara singkat
  const pilihan = Array.isArray(d.tombol) ? d.tombol.filter(Boolean) : [];
  const isi = (d.pesan || '') + (pilihan.length ? `\nKetuk untuk: ${pilihan.join(' · ')}` : '');
  e.waitUntil(self.registration.showNotification(judul, {
    body: isi,
    icon: '/ikon/ikon-192.png?v=4',
    badge: '/ikon/ikon-192.png?v=4',
    tag: d.id || undefined,
    data: { id: d.id || '' },
  }).then(() => (self.navigator && self.navigator.setAppBadge ? self.navigator.setAppBadge().catch(() => {}) : null)));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const tujuan = '/?notif=' + encodeURIComponent((e.notification.data && e.notification.data.id) || '');
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((daftar) => {
    for (const c of daftar) {
      if (new URL(c.url).origin === location.origin) {
        c.postMessage({ t: 'buka-notif', id: (e.notification.data && e.notification.data.id) || '' });
        return c.focus();
      }
    }
    return self.clients.openWindow(tujuan);
  }));
});
