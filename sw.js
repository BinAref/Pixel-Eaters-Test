'use strict';

const cachePrefix = 'pixel-eaters-shell-';
const cacheName = cachePrefix + 'v33';
const scope = new URL(self.registration.scope);
const shell = [
  'index.html', 'manifest.webmanifest',
  'css/base.css', 'css/title.css', 'css/map.css', 'css/gallery.css', 'css/play.css',
  'js/engine.js', 'js/custom-level.js', 'js/custom-store.js', 'js/audio.js', 'js/artwork.js', 'js/levels.js', 'js/campaign.js', 'js/challenge-names.js', 'js/renderer.js', 'js/main.js', 'js/pwa.js',
  'assets/fonts/Cairo.ttf', 'assets/fonts/SpaceGrotesk.ttf',
  'assets/icons/icon-192.png', 'assets/icons/icon-512.png',
  'assets/icons/apple-touch-icon.png',
  'assets/interface/character-frames.png',
  'assets/interface/ui/aid-boost.svg',
  'assets/interface/ui/aid-hint.webp',
  'assets/interface/ui/aid-shuffle.svg',
  'assets/interface/ui/aid-slot.webp',
  'assets/interface/ui/avatar.webp',
  'assets/interface/ui/chest-gold.webp',
  'assets/interface/ui/chest-violet.webp',
  'assets/interface/ui/coin.webp',
  'assets/interface/ui/coins-l.webp',
  'assets/interface/ui/coins-m.webp',
  'assets/interface/ui/coins-pot.webp',
  'assets/interface/ui/coins-s.webp',
  'assets/interface/ui/community.webp',
  'assets/interface/ui/cup.svg',
  'assets/interface/ui/dock-locked-dark.svg',
  'assets/interface/ui/dock-locked-light.svg',
  'assets/interface/ui/gear.webp',
  'assets/interface/ui/globe.webp',
  'assets/interface/ui/logo.webp',
  'assets/interface/ui/mascot-cheer.webp',
  'assets/interface/ui/mascot-happy.webp',
  'assets/interface/ui/music.webp',
  'assets/interface/ui/palette.webp',
  'assets/interface/ui/peek.webp',
  'assets/interface/ui/pencil.webp',
  'assets/interface/ui/speaker.webp',
  'assets/interface/ui/store.webp',
  'assets/interface/ui/theme-dark.webp',
  'assets/interface/ui/theme-light.webp',
  'assets/interface/ui/vibrate.webp',
  'assets/campaign/catalog.json',
];
const shellURLs = new Set(shell.map(path => new URL(path, scope).href));
const index = new URL('index.html', scope).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const reload = path => new Request(new URL(path, scope), { cache: 'reload' });
    await cache.addAll(shell.map(reload));
    const catalog = await (await cache.match(new URL('assets/campaign/catalog.json', scope))).json();
    await cache.addAll(catalog.map(stage => reload('assets/campaign/' + stage.code + '.png')));
  })());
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
  const campaignArt = url.href.startsWith(new URL('assets/campaign/', scope).href) && url.pathname.endsWith('.png');
  if (!isEntry && !campaignArt && !shellURLs.has(url.href)) return;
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
