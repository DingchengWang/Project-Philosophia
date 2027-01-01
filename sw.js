'use strict';

importScripts('./cache-list.js');

const { version, files } = self.PHI_CACHE;
const scope = self.registration.scope;
const index = new URL('./index.html', scope).href;
const prefix = 'philosophia-shell:' + scope + ':';
const cacheName = prefix + version;
const entries = new Map();
const sri = /^sha256-[A-Za-z0-9+/]{43}=$/;

for (const [path, integrity] of Object.entries(files)) {
  if (!/^\.\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+\.(?:html|css|js|svg|png|webmanifest|woff2)$/.test(path)
      || path === './sw.js' || path === './cache-list.js'
      || !sri.test(integrity)) {
    throw new Error('Invalid application cache entry');
  }
  entries.set(new URL(path, scope).href, integrity);
}
if (!entries.has(index) || !/^[a-f0-9]{64}$/.test(version)
    || new URL(self.location.href).searchParams.get('v') !== version) {
  throw new Error('Invalid application cache version');
}

function publicRequest(url, integrity = entries.get(url)) {
  return new Request(url, {
    cache: 'no-store', credentials: 'omit', mode: 'same-origin',
    redirect: 'error', referrerPolicy: 'no-referrer', integrity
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

async function verified(response, url, integrity = entries.get(url)) {
  if (!response || response.status !== 200 || response.redirected || response.url !== url) return null;
  const digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
  const actual = 'sha256-' + btoa(String.fromCharCode(...new Uint8Array(digest)));
  return actual === integrity ? response : null;
}

async function cached(cache, url) {
  return verified(await cache.match(url, { ignoreVary: true }), url);
}

async function checkCache() {
  const cache = await caches.open(cacheName);
  const missing = [];
  await Promise.all(Array.from(entries.keys(), async url => {
    if (!await cached(cache, url)) missing.push(publicRequest(url));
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

async function network(url, integrity) {
  try {
    const response = await fetch(publicRequest(url, integrity));
    return await verified(response, url, integrity);
  } catch {
    return null;
  }
}

async function load(url, request) {
  // Serve one installed release, even while a deployment is in progress.
  // Discovery (cache-list.js) stays on the network. Only install and repair
  // can write to Cache Storage. Never forward page queries or credentials.
  // An entry restored from a newer manifest brings its own script/style SRI.
  if (url !== index && sri.test(request.integrity) && request.integrity !== entries.get(url)) {
    return await network(url, request.integrity) || Response.error();
  }
  try {
    const response = await cached(await caches.open(cacheName), url);
    if (response) return response;
  } catch {
    // Cache storage can be evicted or unavailable during navigation.
  }
  const installed = await network(url, entries.get(url));
  if (installed) return installed;
  if (url !== index || request.mode !== 'navigate') return Response.error();
  // If the OS evicted the shell after the server changed releases, the old
  // index no longer exists. Bootstrap only from the new verified entry so it
  // can register its worker. No page traffic can populate the old cache.
  try {
    const listing = await fetch(publicRequest(new URL('./cache-list.js', scope).href));
    const next = listing.ok && /"\.\/index\.html"\s*:\s*"(sha256-[A-Za-z0-9+/]{43}=)"/.exec(await listing.text());
    if (next && next[1] !== entries.get(index)) return await network(index, next[1]) || Response.error();
  } catch {
    // No usable release is available.
  }
  return Response.error();
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('Range') || request.headers.has('Authorization')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  let key = url.href;
  if (request.mode === 'navigate') {
    url.search = '';
    url.hash = '';
    if (url.href === scope || url.href === index) key = index;
  }
  if (entries.has(key)) event.respondWith(load(key, request));
});
