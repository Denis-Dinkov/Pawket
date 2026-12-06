// Offline support for the installed PWA. The page itself is fetched from the network first, so a new
// deploy shows up on the next open; the bundle, fonts and images have hashed names and are served from cache.
const CACHE = 'pawket-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Payments from the inbox must never come from a cache
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const hashed = url.pathname.startsWith('/_expo/') || url.pathname.startsWith('/assets/');
  e.respondWith(
    hashed
      ? caches.match(e.request).then((hit) => hit || fetchAndKeep(e.request))
      : fetchAndKeep(e.request).catch(() => caches.match(e.request).then((hit) => hit || caches.match('/')))
  );
});

async function fetchAndKeep(request) {
  const res = await fetch(request);
  if (res.ok) {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(request, copy));
  }
  return res;
}
