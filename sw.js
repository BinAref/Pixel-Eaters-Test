'use strict';

const cachePrefix = 'pixel-eaters-shell-';
const cacheName = cachePrefix + 'v23';
const scope = new URL(self.registration.scope);
const shell = [
  'index.html', 'manifest.webmanifest',
  'css/style.css', 'css/islands.css', 'css/game-art.css', 'css/app-shell.css', 'css/album-theme.css',
  'js/engine.js', 'js/custom-level.js', 'js/custom-store.js', 'js/audio.js', 'js/artwork.js', 'js/levels.js', 'js/campaign.js', 'js/challenge-names.js', 'js/renderer.js', 'js/main.js', 'js/pwa.js',
  'assets/fonts/Cairo.ttf', 'assets/fonts/SpaceGrotesk.ttf',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
  'assets/icons/apple-touch-icon.png',
  ...[
    'home-reference.png', 'home-components.png', 'home-island.png', 'island-sky.webp',
    'island-mascot.webp', 'grass-flowers.webp', 'playfield-original.png', 'game-components.png',
    'character-frames.png', 'grass-dock.webp', 'stone-dock.webp', 'reference-settings.webp',
    'reference-pause.webp', 'outcome-win.webp', 'outcome-rescue.webp', 'outcome-loss.webp', 'challenge-island.webp', 'challenge-trophy.png',
  ].map(name => 'assets/interface/' + name),
  ...[
    '01-ice-chick', '02-sea-lighthouse', '03-garden-snail', '04-valley-train', '05-orchard-cat',
    '06-moon-sailboat', '07-desert-robot', '08-emerald-waterfall', '09-lantern-festival', '10-star-whale',
  ].map(name => 'assets/campaign/' + name + '.png'),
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
