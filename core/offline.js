(() => {
  'use strict';

  // This script runs before any stylesheet or application module. A previous
  // network-first worker can still answer part of the first upgrade from its
  // old cache. SRI rejects those bytes; block startup before opening storage.
  let failed = false;
  if (globalThis.document?.currentScript) {
    const scope = new URL('./', location.href).href;
    function onError(event) {
      const target = event.target;
      if (target?.tagName === 'SCRIPT' || (target?.tagName === 'LINK' && target.rel === 'stylesheet') ||
          (target === globalThis && event.filename?.startsWith(scope))) failed = true;
    }
    globalThis.addEventListener('error', onError, true);
    document.addEventListener('DOMContentLoaded', () => {
      globalThis.removeEventListener('error', onError, true);
      if (!failed) return;
      const host = document.getElementById('app');
      if (!host) return;
      host.innerHTML = '<main class="lockpage"><section class="unlock"><h1>程序未完整载入</h1>' +
        '<p>请联网后重新载入。本机记录已保留。</p><button class="primary" type="button">重新载入</button></section></main>';
      host.querySelector('button').onclick = () => location.reload();
      start();
    }, { once: true });
  }

  // The callback receives {status, online, ready, updated, version}.
  // "online" is a browser hint. Only a verified cache can set "ready".
  // "updated" means the next user-initiated navigation can load the new version.
  function start(onState = () => {}) {
    const lifetime = new AbortController();
    const { signal } = lifetime;
    const stop = () => lifetime.abort();
    let state = { status: 'checking', ready: false, updated: false, version: null };

    function publish(status, changes) {
      if (signal.aborted) return;
      state = { ...state, ...changes, status, online: navigator.onLine !== false };
      onState({ ...state });
    }

    if (!globalThis.isSecureContext || !['http:', 'https:'].includes(location.protocol)
        || !('serviceWorker' in navigator)) {
      publish('unavailable');
      return stop;
    }

    let workers;
    try {
      workers = navigator.serviceWorker;
    } catch {
      publish('unavailable');
      return stop;
    }

    const base = new URL('./', location.href);
    let original = workers.controller;
    let requestNumber = 0;
    let pending = null;
    const observed = new WeakSet();

    function check() {
      const worker = workers.controller;
      if (!worker || signal.aborted) return;
      if (!original) original = worker;
      const number = ++requestNumber;
      const { port1, port2 } = new MessageChannel();
      const timeout = setTimeout(() => finish({}), 10000);
      function finish({ ready, version }) {
        clearTimeout(timeout);
        port1.close();
        if (number !== requestNumber || worker !== workers.controller) return;
        if (!ready || !/^[0-9a-f]{64}$/.test(version) ||
            new URL(worker.scriptURL).searchParams.get('v') !== version) {
          publish('error', { ready: false, updated: false, version: null });
          return;
        }
        const updated = worker !== original;
        publish(updated ? 'updated' : 'ready', { ready, version, updated });
      }
      port1.onmessage = event => finish(event.data);
      try {
        worker.postMessage('phi-check-cache', [port2]);
      } catch {
        finish({});
      }
    }

    function installing(worker) {
      if (!worker || observed.has(worker)) return;
      observed.add(worker);
      publish('installing');
      worker.addEventListener('statechange', () => {
        if (worker.state === 'redundant') {
          if (workers.controller) check();
          else publish('error');
        }
      }, { signal });
    }

    // A distinct worker URL for each build avoids waiting for the browser's
    // periodic check of imported scripts. Never evaluate the manifest in a page.
    async function register() {
      const attempt = new AbortController();
      const cancel = () => attempt.abort();
      signal.addEventListener('abort', cancel, { once: true });
      const timeout = setTimeout(cancel, 15000);
      let revision;
      try {
        const response = await fetch(new URL('./cache-list.js', base), {
          cache: 'no-store', credentials: 'omit', mode: 'same-origin', redirect: 'error', signal: attempt.signal
        });
        revision = response.ok && /"version"\s*:\s*"([a-f0-9]{64})"/.exec(await response.text());
      } finally {
        clearTimeout(timeout);
        signal.removeEventListener('abort', cancel);
      }
      if (!revision) throw new Error('Application cache list unavailable');
      const script = new URL('./sw.js', base);
      script.searchParams.set('v', revision[1]);
      if (signal.aborted || script.href === workers.controller?.scriptURL) return;
      const registration = await workers.register(script, {
        scope: base.href, updateViaCache: 'none'
      });
      if (signal.aborted) return;
      installing(registration.installing);
      registration.addEventListener('updatefound', () => installing(registration.installing),
        { signal, once: true });
    }

    function refresh() {
      if (signal.aborted || pending) return;
      if (!state.ready) check();
      if (navigator.onLine === false) {
        if (!workers.controller) publish('error');
        return;
      }
      pending = register().catch(() => {
        // An unavailable server does not invalidate the last offline copy.
        if (!workers.controller) publish('error');
      }).finally(() => { pending = null; });
    }

    workers.addEventListener('controllerchange', check, { signal });
    globalThis.addEventListener('offline', () => publish(state.status), { signal });
    globalThis.addEventListener('online', () => {
      publish(state.status);
      refresh();
    }, { signal });
    const foreground = () => { if (!document.hidden) refresh(); };
    document.addEventListener('visibilitychange', foreground, { signal });
    globalThis.addEventListener('pageshow', event => { if (event.persisted) foreground(); }, { signal });
    const timer = setInterval(foreground, 20 * 60 * 1000);
    signal.addEventListener('abort', () => clearInterval(timer), { once: true });

    publish('checking');
    refresh();
    return stop;
  }

  globalThis.PhiOffline = Object.freeze({ start, incomplete: () => failed });
})();
