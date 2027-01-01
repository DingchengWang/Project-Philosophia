// Callers seal files before writing. The only stored pair is an opaque ID and its ciphertext.
(() => {
  'use strict';

  const DB = 'philosophia-personal-media-1';
  const STORE = 'ciphertext';
  const IV_BYTES = 12;
  const OVERHEAD = 28;
  const MAX_BYTES = 20 * 1024 * 1024 + OVERHEAD;

  function failure(code = 'file_storage') {
    const message = code === 'integrity' ? '本机附件数据损坏。' :
      code === 'aborted' ? '已取消附件写入。' : '无法读写本机附件。';
    return Object.assign(new Error(message), {code});
  }

  function validateId(id) {
    if (typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id)) throw failure();
  }

  function validCipher(bytes) {
    return ArrayBuffer.isView(bytes) && bytes instanceof Uint8Array &&
      bytes.byteLength >= OVERHEAD && bytes.byteLength <= MAX_BYTES;
  }

  // Overlapping operations share one open, never a transaction or cancellation signal.
  let current;
  function openBatch() {
    const batch = {users: 0};
    batch.ready = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB, 1);
      let blocked = false;
      request.onblocked = () => { blocked = true; reject(); };
      request.onerror = () => reject();
      request.onupgradeneeded = () => {
        if (blocked) request.transaction.abort();
        else request.result.createObjectStore(STORE);
      };
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) return db.close();
        db.onclose = db.onversionchange = () => {
          if (current === batch) current = null;
          db.close();
        };
        resolve(db);
      };
    });
    return batch;
  }

  async function transact(mode, issue, signal) {
    const batch = current ??= openBatch();
    batch.users++;
    let db, cancel;
    try {
      db = await batch.ready;
      if (signal?.aborted) throw failure('aborted');
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        tx.onabort = () => reject();
        if (signal) {
          cancel = () => {
            try { tx.abort(); }
            catch (error) {
              // Commit may already be irreversible. Let the terminal event report its result.
              if (error.name !== 'InvalidStateError') throw error;
            }
          };
          signal.addEventListener('abort', cancel, {once: true});
        }
        try {
          const request = issue(tx.objectStore(STORE));
          // Even a successful request can still be rolled back before commit.
          tx.oncomplete = () => resolve(request.result);
        } catch {
          tx.abort();
        }
      });
    } catch {
      throw failure(signal?.aborted ? 'aborted' : 'file_storage');
    } finally {
      if (cancel) signal.removeEventListener('abort', cancel);
      if (--batch.users === 0) {
        if (current === batch) current = null;
        db?.close();
      }
    }
  }

  function snapshot(id, cipher, signal) {
    if (signal?.aborted) throw failure('aborted');
    validateId(id);
    if (!validCipher(cipher)) throw failure();
    // Snapshot just this view before opening the DB. Its backing buffer may hold unrelated bytes.
    return new Uint8Array(cipher);
  }

  async function put(id, cipher, signal) {
    const copy = snapshot(id, cipher, signal);
    await transact('readwrite', store => store.put(copy, id), signal);
  }

  async function add(id, cipher, signal) {
    const copy = snapshot(id, cipher, signal);
    const key = await transact('readwrite', store => {
      // Native add checks uniqueness in this write transaction, even across tabs.
      const request = store.add(copy, id);
      request.onerror = event => {
        if (request.error.name === 'ConstraintError') event.preventDefault();
      };
      return request;
    }, signal);
    return key === id;
  }

  async function discard(id, iv) {
    validateId(id);
    if (!ArrayBuffer.isView(iv) || !(iv instanceof Uint8Array) || iv.byteLength !== IV_BYTES) throw failure();
    const expected = new Uint8Array(iv);
    let discarded = false;
    await transact('readwrite', store => {
      // Keep comparison and deletion in one transaction so a newer write always survives.
      const request = store.get(id);
      request.onsuccess = () => {
        const bytes = request.result;
        if (!validCipher(bytes) || !expected.every((byte, index) => bytes[index] === byte)) return;
        try {
          store.delete(id);
          discarded = true;
        } catch {
          store.transaction.abort();
        }
      };
      return request;
    });
    return discarded;
  }

  async function get(id) {
    validateId(id);
    // getAll distinguishes a missing key from a malformed stored undefined.
    const rows = await transact('readonly', store => store.getAll(id, 1));
    if (!rows.length) return null;
    if (!validCipher(rows[0])) throw failure('integrity');
    return rows[0];
  }

  async function has(id) {
    validateId(id);
    return (await transact('readonly', store => store.count(id))) > 0;
  }

  async function list() {
    const ids = await transact('readonly', store => store.getAllKeys());
    ids.forEach(validateId);
    return ids;
  }

  globalThis.PhiFilesStore = Object.freeze({get, put, add, discard, has, list});
})();
