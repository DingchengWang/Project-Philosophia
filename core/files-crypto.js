// The encrypted board holds the per-file key. Blob format: IV | ciphertext | GCM tag.
(() => {
  'use strict';

  const maxBytes = 20 * 1024 * 1024;
  const ivBytes = 12, tagBytes = 16;
  const encoder = new TextEncoder();
  const random = length => crypto.getRandomValues(new Uint8Array(length));
  const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');

  function integrity() {
    return Object.assign(new Error('附件或密钥未通过验证。'), {code: 'integrity'});
  }
  function check(ok) {
    if (!ok) throw integrity();
  }
  function id() {
    try { return hex(random(16)); }
    catch { throw integrity(); }
  }
  function key() {
    let bytes;
    try {
      bytes = random(32);
      return btoa(String.fromCharCode(...bytes));
    } catch { throw integrity(); }
    finally { bytes?.fill(0); }
  }
  async function hash(bytes) {
    try {
      check(bytes instanceof Uint8Array && bytes.byteLength <= maxBytes);
      return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
    } catch { throw integrity(); }
  }
  async function importKey(text, usage) {
    check(typeof text === 'string' && text.length === 44);
    const binary = atob(text);
    check(binary.length === 32 && btoa(binary) === text);
    const raw = Uint8Array.from(binary, ch => ch.charCodeAt(0));
    try { return await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [usage]); }
    finally { raw.fill(0); }
  }

  // Capture immutable fields before yielding. Names and links can change on the board.
  function context({id, key, hash, size}, bytes, overhead) {
    check(typeof id === 'string' && /^[0-9a-f]{32}$/.test(id));
    check(typeof hash === 'string' && /^[0-9a-f]{64}$/.test(hash));
    check(Number.isSafeInteger(size) && size >= 0 && size <= maxBytes);
    check(bytes instanceof Uint8Array && bytes.byteLength === size + overhead);
    const additionalData = encoder.encode(`Philosophia|file|1|${id}|${hash}|${size}`);
    return {key, hash, size, additionalData};
  }

  async function seal(meta, bytes) {
    let plain;
    try {
      const info = context(meta, bytes, 0);
      plain = new Uint8Array(bytes);
      const aes = await importKey(info.key, 'encrypt');
      check(await hash(plain) === info.hash);
      const iv = random(ivBytes);
      const params = {name: 'AES-GCM', iv, additionalData: info.additionalData, tagLength: tagBytes * 8};
      const body = await crypto.subtle.encrypt(params, aes, plain);
      const blob = new Uint8Array(ivBytes + body.byteLength);
      blob.set(iv);
      blob.set(new Uint8Array(body), ivBytes);
      return blob;
    } catch { throw integrity(); }
    finally { plain?.fill(0); }
  }

  async function open(meta, cipher) {
    let plain;
    try {
      const info = context(meta, cipher, ivBytes + tagBytes);
      const blob = new Uint8Array(cipher);
      const aes = await importKey(info.key, 'decrypt');
      const iv = blob.subarray(0, ivBytes);
      const params = {name: 'AES-GCM', iv, additionalData: info.additionalData, tagLength: tagBytes * 8};
      plain = new Uint8Array(await crypto.subtle.decrypt(params, aes, blob.subarray(ivBytes)));
      check(plain.byteLength === info.size && await hash(plain) === info.hash);
      return plain;
    } catch {
      plain?.fill(0);
      throw integrity();
    }
  }

  globalThis.PhiFilesCrypto = Object.freeze({id, key, hash, seal, open});
})();
