// Matrex Panel Scan — app-shell cache only. Network-first so the once-daily
// reload always picks up the latest deploy; cache is just the offline fallback.
// Never intercepts cross-origin requests — those are the receiver-server
// upload/health calls to whatever LAN URL is set in Settings, and must always
// go straight to the network untouched.
// 2026-12-14 (blank white page on every phone): the 4 s limit used to ABORT the download, so on slow Wi-Fi the
// ~900 KB page was cut off half-way and the phone showed a blank page. Now the 4 s only decides when to open the
// saved copy instead of waiting; a download that has started is never cut off, and only a complete page is saved.
const CACHE = 'matrex-v1';
const ASSETS = ['./', './index.html', './manifest.json', './icon.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // Save only a page that downloaded in full (reading the copy to the end proves it), then keep it for offline.
  const net = fetch(req).then(res => {
    if (res.ok) {
      const copy = res.clone();
      e.waitUntil(copy.blob().then(b => caches.open(CACHE).then(c => c.put(req, new Response(b, { status: res.status, statusText: res.statusText, headers: res.headers })))).catch(() => {}));
    }
    return res;
  });
  // No answer from the network within 4 s: open the saved copy if there is one, otherwise keep waiting.
  const late = new Promise(ok => setTimeout(ok, 4000)).then(() => caches.match(req)).then(c => c || net);
  e.respondWith(Promise.race([net, late]).catch(() => caches.match(req).then(c => c || Response.error())));
});
