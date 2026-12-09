// Offline support. Pages, scripts and styles: network first (so a new deploy shows up at once), cache as fallback.
// Images and fonts: cache first. Other sites (Supabase, Open Food Facts) are never cached.
const CACHE = 'form-v2';
const SHELL = ['./', 'index.html', 'exercises.html', 'style.css', 'anatomy.css', 'diary.css', 'ui.css',
  'cloud.js', 'app.js', 'diary.js', 'model.js', 'realmodel.js', 'maintenance.js', 'extras.js', 'exercises.js', 'food-library.js',
  'anatomy-two-views.jpg', 'assets/anatomy.jpg', 'icons/icon-192.png', 'manifest.webmanifest'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  const font = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (req.method !== 'GET' || (url.origin !== location.origin && !font)) return;
  const asset = font || /\.(png|jpe?g|webp|svg|glb|woff2?)$/i.test(url.pathname);
  if (asset) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; })));
    return;
  }
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: req.mode === 'navigate' }).then(hit => hit || caches.match('index.html'))));
});
