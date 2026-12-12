// Flex Navigator offline helper: keeps the app itself (page, map library, fonts, screenshot reader)
// so it still opens with a weak signal. Address lookups, routes and map tiles are never stored here.
const CACHE = 'flexnav-v2';
const SHELL = ['./', './index.html', './icon.png', './manifest.json'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
const LIBS = /^(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/;
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin === self.location.origin) {
    // the app: newest version when online, saved copy when the signal is weak (gives up on the network after 4 s)
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      try {
        // always ask GitHub for the newest copy (never the browser's 10-minute copy), so updates show up right away
        const fresh = req.mode === 'navigate' ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(req, { cache: 'no-cache' });
        const r = await Promise.race([fresh, new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), 4000))]);
        if (r.ok) c.put(req, r.clone());
        return r;
      } catch (err) {
        return (await c.match(req, { ignoreSearch: true })) || (await c.match('./index.html')) || Response.error();
      }
    })());
  } else if (LIBS.test(u.hostname)) {
    // pinned library versions never change: saved copy first
    e.respondWith((async () => {
      const c = await caches.open(CACHE), hit = await c.match(req);
      if (hit) return hit;
      const r = await fetch(req); if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r;
    })());
  }
  // address lookups (nominatim), routes (osrm) and map tiles go straight to the network
});
