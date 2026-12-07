/* DayDash service worker — keeps the app working offline */
const VERSION = 'v1.2.0';
const CACHE = 'daydash-app-' + VERSION;        // app files: replaced on every new version
const FONTS = 'daydash-fonts-v1';              // fonts: kept across versions so Bangla text still works offline
const ASSETS = ['./', './index.html', './style.css', './i18n.js', './store.js', './planner.js', './habits.js', './forms3.js', './pages3.js', './notes.js', './pages4.js', './focus.js', './pages5.js', './native.js', './ui.js', './forms.js', './forms2.js', './pages.js', './pages2.js', './app.js', './manifest.json', './icon.svg', './brand-mark.png', './icon-192.png', './icon-512.png', './icon-maskable-512.png'];
const WAIT_MS = 4000;                            // slow network: use the saved copy after this long

self.addEventListener('install', e => {
  // cache:'reload' = ask the server, never the browser's 10-minute copy: otherwise old and new files could be saved together
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(ASSETS.map(u => fetch(new Request(u, { cache: 'reload' })).then(r => { if (!r.ok) throw new Error(u + ' ' + r.status); return c.put(u, r); })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  // remove only OLD DayDash app caches; never touch other caches on this address, nor the fonts
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('daydash-app-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(c => c.match(e.request).then(hit => hit || fetch(e.request).then(res => { if (res.ok || res.type === 'opaque') c.put(e.request, res.clone()); return res; }))));
    return;
  }
  if (url.origin !== location.origin) return;
  // App files: network first (updates arrive), but if the network is slow or off, use the saved copy
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = () => cache.match(e.request).then(hit => hit || (e.request.mode === 'navigate' ? cache.match('./index.html') : undefined));
    const net = fetch(e.request, { cache: 'no-cache' }).then(res => { if (res.ok) cache.put(e.request, res.clone()); return res; });
    const slow = new Promise(resolve => setTimeout(() => resolve(saved()), WAIT_MS));
    try {
      const first = await Promise.race([net, slow]);
      if (first) return first;
      return await net;                           // nothing saved yet: keep waiting for the network
    } catch (err) {
      return (await saved()) || Response.error();
    }
  })());
});
