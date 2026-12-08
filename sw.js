'use strict';

const cachePrefix = 'pixel-eaters-shell-';
const cacheName = cachePrefix + 'v20';
const scope = new URL(self.registration.scope);
const shell = [
  'index.html', 'manifest.webmanifest',
  'css/style.css', 'css/islands.css', 'css/game-art.css', 'css/app-shell.css',
  'js/engine.js', 'js/custom-level.js', 'js/custom-store.js', 'js/audio.js', 'js/artwork.js', 'js/levels.js', 'js/challenges.js', 'js/renderer.js', 'js/main.js', 'js/pwa.js',
  'assets/fonts/Cairo.ttf', 'assets/fonts/SpaceGrotesk.ttf',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
  'assets/icons/apple-touch-icon.png',
  ...[
    'home-reference.png', 'home-components.png', 'home-island.png', 'island-sky.webp',
    'island-mascot.webp', 'grass-flowers.webp', 'playfield-original.png', 'game-components.png',
    'character-frames.png', 'grass-dock.webp', 'stone-dock.webp', 'reference-settings.webp',
    'reference-pause.webp', 'outcome-win.webp', 'outcome-rescue.webp', 'outcome-loss.webp', 'challenge-island.webp',
  ].map(name => 'assets/interface/' + name),
  ...[
    '01-crystal-key', '02-sunflower', '03-sunset-balloon', '04-star-rocket', '05-woodland-owl',
    '06-coral-turtle', '07-deep-jellyfish', '08-emerald-dragon', '09-cloud-castle', '10-golden-phoenix',
  ].map(name => 'assets/challenges/' + name + '.png'),
];
const shellURLs = new Set(shell.map(path => new URL(path, scope).href));
const index = new URL('index.html', scope).href;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.addAll(shell.map(path => new Request(new URL(path, scope), { cache: 'reload' })))));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith(cachePrefix) && key !== cacheName).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== scope.origin) return;
  url.search = '';
  const isEntry = event.request.mode === 'navigate' && (url.href === scope.href || url.href === index);
  if (!isEntry && !shellURLs.has(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const key = isEntry ? index : url.href;
    try {
      const response = await fetch(event.request);
      if (response.ok) await cache.put(key, response.clone()).catch(() => {});
      return response;
    } catch {
      return (await cache.match(key)) || Response.error();
    }
  })());
});
