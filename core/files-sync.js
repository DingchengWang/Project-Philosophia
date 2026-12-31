// Publish immutable encrypted objects before the board can reference them.
(() => {
  'use strict';

  const transportCodes = new Set([
    'config', 'denied', 'public', 'identity', 'conflict', 'rate', 'offline',
    'aborted', 'too_large', 'invalid_response', 'http', 'integrity',
    // writeMedia also rechecks the vault after the HTTP preflight.
    'UNAVAILABLE', 'LOCKED', 'STALE'
  ]);

  function fail(code, cause) {
    const error = Object.assign(new Error(code), {code});
    if (Number.isInteger(cause?.status) && cause.status >= 100 && cause.status <= 599) {
      error.status = cause.status;
    }
    if (code === 'rate' && Number.isFinite(cause?.retryAfterMs) && cause.retryAfterMs >= 0) {
      error.retryAfterMs = cause.retryAfterMs;
    }
    throw error;
  }

  function check(signal) {
    if (signal?.aborted) fail('aborted');
  }

  function metadata(state, code) {
    try {
      PhiFilesMeta.validate(state);
      return Object.hasOwn(state, 'files') ? state.files : {};
    } catch { fail(code); }
  }

  async function request(transport, method, params) {
    check(params.signal);
    let result;
    try { result = await transport[method](params); }
    catch (cause) {
      check(params.signal);
      if (cause?.name === 'AbortError') fail('aborted');
      fail(transportCodes.has(cause?.code) ? cause.code : 'offline', cause);
    }
    check(params.signal);
    return result;
  }

  async function verify(meta, cipher, code, signal) {
    check(signal);
    try {
      const plain = await PhiFilesCrypto.open(meta, cipher);
      plain.fill(0);
    } catch {
      check(signal);
      fail(code);
    }
    check(signal);
  }

  async function publish(state, remoteState, transport, signal, beforeCreate) {
    check(signal);
    const local = metadata(state, 'candidate');
    const remote = metadata(remoteState ?? {}, 'integrity');
    const pending = [];
    // Check every immutable field before the first upload. Renames, link edits
    // and removals are board-only changes and never overwrite an object.
    for (const {id, key, hash, size} of Object.values(local)) {
      if (!Object.hasOwn(remote, id)) pending.push({id, key, hash, size});
      else {
        const other = remote[id];
        if (other.key !== key || other.hash !== hash || other.size !== size) fail('integrity');
      }
    }

    for (const meta of pending) {
      const {id} = meta;
      const read = () => request(transport, 'readMedia', {id, signal});
      // Also covers an earlier create whose response or board update was lost.
      let remoteBytes = await read();
      if (remoteBytes === null) {
        check(signal);
        let bytes;
        try { bytes = await PhiFilesStore.get(id); }
        catch { check(signal); fail('UNAVAILABLE'); }
        check(signal);
        if (bytes === null) fail('candidate');
        await verify(meta, bytes, 'candidate', signal);
        // A different window can change the vault while the media is being read.
        if (beforeCreate !== undefined) {
          check(signal);
          let allowed;
          try { allowed = await beforeCreate(); }
          catch (cause) {
            check(signal);
            if (cause?.name === 'AbortError') fail('aborted');
            fail(['UNAVAILABLE', 'LOCKED', 'aborted'].includes(cause?.code) ? cause.code : 'STALE');
          }
          check(signal);
          if (allowed === false) fail('STALE');
        }
        let conflict;
        try { await request(transport, 'writeMedia', {id, bytes, signal}); }
        catch (error) {
          // A competing create is safe only if we can authenticate its result.
          if (error.code !== 'conflict') throw error;
          conflict = error;
        }
        remoteBytes = await read();
        if (remoteBytes === null) {
          if (conflict) throw conflict;
          fail('offline');
        }
      }
      await verify(meta, remoteBytes, 'integrity', signal);
    }
    check(signal);
  }

  globalThis.PhiFilesSync = Object.freeze({publish});
})();
