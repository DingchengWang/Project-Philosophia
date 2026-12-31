'use strict';

importScripts('./cache-list.js');

const { version, files } = self.PHI_CACHE;
const scope = self.registration.scope;
const index = new URL('./index.html', scope).href;
const prefix = 'philosophia-shell:' + scope + ':';
const cacheName = prefix + version;
const entries = new Map();

for (const [path, integrity] of Object.entries(files)) {
  if (!/^\.\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:html|css|js|svg|png|webmanifest|woff2)$/.test(path)
      || !/^sha256-[A-Za-z0-9+/]{43}=$/.test(integrity)) {
    throw new Error('Invalid application cache entry');
  }
  entries.set(new URL(path, scope).href, integrity);
}
if (!entries.has(index) || !/^[a-f0-9]{64}$/.test(version)
    || new URL(self.location.href).searchParams.get('v') !== version) {
  throw new Error('Invalid application cache version');
}

function publicRequest(url) {
  return new Request(url, {
    cache: 'no-store', credentials: 'omit', mode: 'same-origin',
    redirect: 'error', integrity: entries.get(url)
  });
}

// addAll only commits the batch when every fetch and integrity check succeeds.
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const existed = await caches.has(cacheName);
    const cache = await caches.open(cacheName);
    try {
      await cache.addAll(Array.from(entries.keys(), publicRequest));
    } catch (error) {
      if (!existed) await caches.delete(cacheName);
      throw error;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(prefix)
      && name !== cacheName && /^[a-f0-9]{64}$/.test(name.slice(prefix.length)))
      .map(name => caches.delete(name)));
    // Take control without refreshing any open editor or touching its data.
    await self.clients.claim();
  })());
});

async function verified(cache, url) {
  const response = await cache.match(url, { ignoreVary: true });
  if (!response || response.status !== 200 || response.url !== url) return null;
  const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
  const actual = 'sha256-' + btoa(String.fromCharCode(...new Uint8Array(digest)));
  return actual === entries.get(url) ? response : null;
}

async function checkCache() {
  const cache = await caches.open(cacheName);
  const missing = [];
  await Promise.all(Array.from(entries.keys(), async url => {
    if (!await verified(cache, url)) missing.push(publicRequest(url));
  }));
  if (missing.length) await cache.addAll(missing);
}

self.addEventListener('message', event => {
  const port = event.ports[0];
  if (event.data !== 'phi-check-cache' || !port || !event.source?.url?.startsWith(scope)) return;
  event.waitUntil(checkCache().then(
    () => port.postMessage({ ready: true, version }),
    () => port.postMessage({ ready: false, version })
  ));
});

async function load(request, url) {
  // Online previews always see the current files. Only the installation and
  // explicit integrity repair can write to Cache Storage, never page traffic.
  try {
    return await fetch(request, { cache: 'no-store' });
  } catch {
    const cache = await caches.open(cacheName);
    return await verified(cache, url) || Response.error();
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('Range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  let key = url.href;
  if (request.mode === 'navigate') {
    url.search = '';
    url.hash = '';
    if (url.href === scope || url.href === index) key = index;
  }
  if (entries.has(key)) event.respondWith(load(request, key));
});
