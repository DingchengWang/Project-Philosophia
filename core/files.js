// Opaque media objects have independent per-file keys inside the encrypted board.
// A local index is never evidence of integrity. Authenticate on every read.
(() => {
  'use strict';

  const demo = new Map();
  const temporary = {
    async get(id) { return demo.get(id)?.slice() ?? null; },
    async put(id, bytes) { demo.set(id, new Uint8Array(bytes)); },
    async add(id, bytes) {
      if (demo.has(id)) return false;
      demo.set(id, new Uint8Array(bytes));
      return true;
    },
    async discard(id, iv) {
      const bytes = demo.get(id);
      return !!bytes && iv.length === 12 && iv.every((b, i) => b === bytes[i]) && demo.delete(id);
    },
    async list() { return [...demo.keys()]; }
  };
  const store = memory => memory ? temporary : globalThis.PhiFilesStore;
  const transportErrors = new Set(['offline', 'denied', 'identity', 'config', 'public', 'aborted',
    'rate', 'integrity', 'invalid_response', 'too_large']);
  function fail(code, source) {
    const error = Object.assign(new Error('未能读取或验证附件。'), {code});
    if (code === 'rate') {
      if ([403, 429, 503].includes(source?.status)) error.status = source.status;
      if (Number.isFinite(source?.retryAfterMs) && source.retryAfterMs >= 0) error.retryAfterMs = source.retryAfterMs;
    }
    throw error;
  }
  function check(signal) {
    if (signal?.aborted) fail('aborted');
  }
  function snapshot(meta) {
    try { return {...PhiFilesMeta.check(meta)}; }
    catch { fail('integrity'); }
  }
  async function verify(meta, bytes) {
    const plain = await PhiFilesCrypto.open(snapshot(meta), bytes);
    plain.fill(0);
    return true;
  }
  async function restore(meta, bytes, {memory = false, signal, preserve = true} = {}) {
    check(signal);
    const info = snapshot(meta);
    if (!(bytes instanceof Uint8Array) || bytes.length !== info.size + 28) fail('integrity');
    const encrypted = new Uint8Array(bytes);
    await verify(info, encrypted);
    check(signal);
    const db = store(memory);
    if (!preserve) await db.put(info.id, encrypted, signal);
    else if (!await db.add(info.id, encrypted, signal)) {
      // A racing import or another archive may own this ID. Reuse only if its
      // original authenticates with the incoming immutable identity.
      check(signal);
      try {
        const existing = await db.get(info.id);
        await verify(info, existing);
      } catch (error) {
        check(signal);
        if (error?.code === 'integrity') fail('file_conflict');
        throw error;
      }
    }
    check(signal);
  }
  async function fetchObject(transport, id, signal) {
    try {
      // The unlocked app can supply a factory. Do not read credentials on a cache hit.
      const api = typeof transport === 'function' ? transport() : transport;
      if (!api) fail('offline');
      return await api.readMedia({id, signal});
    } catch (error) {
      check(signal);
      fail(transportErrors.has(error?.code) ? error.code : 'offline', error);
    }
  }
  async function obtain(meta, transport, signal, {memory = false, refresh = false} = {}, sealed = false) {
    check(signal);
    const info = snapshot(meta), db = store(memory);
    let plain, localIssue = 'file_missing';
    try {
      if (!refresh || memory) {
        try {
          const encrypted = await db.get(info.id);
          check(signal);
          if (encrypted !== null) {
            plain = await PhiFilesCrypto.open(info, encrypted);
            check(signal);
            return {bytes: sealed ? encrypted : plain, cached: true, remote: false};
          }
        } catch (error) {
          check(signal);
          if (!['integrity', 'file_storage'].includes(error?.code)) throw error;
          localIssue = error.code;
        }
      }
      if (memory || !transport) fail(localIssue);
      let raw;
      try { raw = await fetchObject(transport, info.id, signal); }
      catch (error) {
        if (localIssue === 'integrity' && error.code === 'offline') fail('file_local_invalid');
        throw error;
      }
      check(signal);
      if (raw === null) fail(localIssue);
      if (!(raw instanceof Uint8Array) || raw.byteLength !== info.size + 28) fail('integrity');
      const encrypted = new Uint8Array(raw);
      plain = await PhiFilesCrypto.open(info, encrypted);
      check(signal);
      let cached = true;
      const wipe = () => plain.fill(0);
      signal?.addEventListener('abort', wipe, {once: true});
      try { await db.put(info.id, encrypted, signal); }
      catch (error) {
        // A full device must not prevent downloading a verified remote original.
        if (error?.code !== 'file_storage') { wipe(); throw error; }
        cached = false;
      } finally { signal?.removeEventListener('abort', wipe); }
      check(signal);
      return {bytes: sealed ? encrypted : plain, cached, remote: true};
    } finally {
      if (sealed || signal?.aborted) plain?.fill(0);
    }
  }
  const read = async (meta, transport, signal, options) => (await obtain(meta, transport, signal, options)).bytes;
  const cipher = async (meta, transport, signal, options) => (await obtain(meta, transport, signal, options, true)).bytes;
  const prepare = (file, state, signal, {memory = false, onFresh} = {}) =>
    PhiFilesImport.prepare(file, state, signal, store(memory), onFresh);
  const discard = (id, iv, {memory = false} = {}) => store(memory).discard(id, iv);
  const list = ({memory = false} = {}) => store(memory).list();
  const publish = (state, remoteState, transport, signal, beforeCreate) =>
    PhiFilesSync.publish(state, remoteState, transport, signal, beforeCreate);
  globalThis.PhiFiles = Object.freeze({
    prepare, obtain, read, cipher, restore, verify, list, discard, publish,
    reset() { demo.clear(); }
  });
})();
