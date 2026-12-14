'use strict';

const root = self.registration.scope;
const prefix = 'pixel-eaters-flutter-' + new URL(root).pathname + '-';
const cacheName = prefix + (new URL(self.location.href).searchParams.get('v') || 'local');
const shell = ['index.html', 'flutter_bootstrap.js', 'main.dart.js', 'favicon.png', 'manifest.json',
  'assets/AssetManifest.bin.json', 'assets/FontManifest.json', 'assets/assets/data/levels.json'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(shell.slice(0, 2).map(path => new Request(new URL(path, root), {cache: 'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName)
      .map(key => caches.delete(key)));
  })());
});

// Media elements request byte ranges. Cache the complete, small WAV once.
async function audio(cache, key, cached, range) {
  const full = cached || await fetch(key, {cache: 'no-cache'});
  if (!full.ok) return full;
  if (!cached) await cache.put(key, full.clone()).catch(() => {});
  const match = /^bytes=(\d+)-(\d*)$/.exec(range);
  if (!match) return full;
  const bytes = await full.arrayBuffer();
  const start = Number(match[1]);
  const last = bytes.byteLength - 1;
  const end = match[2] ? Math.min(Number(match[2]), last) : last;
  if (start > end) return new Response(null, {status: 416, headers: {
    'Content-Range': 'bytes */' + bytes.byteLength
  }});
  return new Response(bytes.slice(start, end + 1), {status: 206, headers: {
    'Content-Type': 'audio/wav',
    'Accept-Ranges': 'bytes',
    'Content-Length': String(end - start + 1),
    'Content-Range': `bytes ${start}-${end}/${bytes.byteLength}`
  }});
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(root)) return;
  const path = req.url.slice(root.length).split('?')[0] || 'index.html';
  if (!shell.includes(path) && !path.startsWith('assets/') && !path.startsWith('canvaskit/')) return;
  const key = new URL(path, root).href;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(key);
    if (path.endsWith('.wav')) return audio(cache, key, cached, req.headers.get('range'));
    // Revalidate the launcher on navigation. Assets belong to this build only.
    if (cached && path !== 'index.html' && path !== 'flutter_bootstrap.js') return cached;
    try {
      const response = await fetch(req, {cache: 'no-cache'});
      if (response.ok && response.status === 200) {
        await cache.put(key, response.clone()).catch(() => {});
      }
      return response.ok || !cached ? response : cached;
    } catch (error) {
      if (cached) return cached;
      throw error;
    }
  })());
});
