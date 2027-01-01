// Main schedule only. A signal carries no data or revision. Every read goes
// back through the unlocked vault, including retries after an editor closes.
(() => {
  'use strict';

  function start({guard, apply, onBlocked, guardSecurity, onSecurity}) {
    let channel, pending, again = false, stopped = false;
    const canRead = () => !stopped && !document.hidden && guard();
    const canProbe = () => !stopped && !!onSecurity && guardSecurity?.() && !canRead();
    async function probe() {
      let change;
      try { change = await PhiVault.checkSecurity(canProbe); }
      catch (error) {
        // A failed probe is not evidence of a new password. Leave the draft
        // intact and retry on the next signal or foreground poll.
        if (['LOCKED', 'UNAVAILABLE', 'INVALID', 'STALE'].includes(error.code)) return;
        throw error;
      }
      if (change && canProbe()) await onSecurity(change);
    }
    async function read() {
      do {
        again = false;
        if (canRead()) {
          try { await PhiVault.refresh({guard: canRead, apply}); }
          catch (error) {
            if (error.code !== 'LOCKED' && error.code !== 'UNAVAILABLE' && canRead()) onBlocked(error);
          }
        }
        // A user may also have begun editing during a clean refresh.
        if (canProbe()) await probe();
      } while (again && (canRead() || canProbe()));
    }
    function check() {
      if (!canRead() && !canProbe()) return Promise.resolve();
      if (pending) again = true;
      else pending = read().finally(() => { pending = null; });
      return pending;
    }
    if (typeof BroadcastChannel === 'function') {
      try { channel = new BroadcastChannel('philosophia-personal-1:main'); }
      catch (error) {
        if (error.name !== 'SecurityError') throw error;
      }
      if (channel) channel.onmessage = event => {
        if (event.data === 'updated') check();
      };
    }
    function notify() {
      if (!stopped) channel?.postMessage('updated');
    }
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    window.addEventListener('online', check);
    window.addEventListener('focus', check);
    // A slow vault must not keep check() pending forever. Only real signals
    // and explicit requests need a follow-up read while one is in flight.
    const timer = setInterval(() => { if (!pending && !document.hidden) check(); }, 5000);
    function stop() {
      if (stopped) return;
      stopped = true;
      channel?.close();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('pageshow', check);
      window.removeEventListener('online', check);
      window.removeEventListener('focus', check);
    }
    check();
    return Object.freeze({notify, check, stop});
  }
  globalThis.PhiWatch = Object.freeze({start});
})();
