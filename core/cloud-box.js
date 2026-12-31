// Version 1 of the synthetic board pilot. No storage, transport or key cache.
(() => {
  'use strict';

  const limit = 950000;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true});
  const pairAAD = encoder.encode('Philosophia|pair|1519929841|1');
  const boardAAD = encoder.encode('Philosophia|test|1519929841|state/board.json|1');
  const pairFormat = 'philosophia-pair';
  const boardFormat = 'philosophia-test-board';
  const aes = {name: 'AES-GCM', length: 256};
  const messages = {
    pair: '配对文件无效或密码不正确。',
    integrity: '测试看板或密钥未通过验证。',
    too_large: '文件超出测试同步的大小限制。'
  };
  class BoxError extends Error {
    constructor(code) {
      super(messages[code]);
      this.code = code;
    }
  }
  function check(ok) {
    if (!ok) throw new Error();
  }
  function checkSize(bytes) {
    if (bytes > limit) throw new BoxError('too_large');
  }
  // Discard parser, schema and WebCrypto details, which may include input text.
  function failure(error, code) {
    return new BoxError(error instanceof BoxError && error.code === 'too_large' ? 'too_large' : code);
  }

  function exact(value, fields) {
    check(value !== null && typeof value === 'object' && !Array.isArray(value));
    const proto = Object.getPrototypeOf(value);
    check((proto === Object.prototype || proto === null) && Reflect.ownKeys(value).length === fields.length);
    for (const name of fields) {
      const field = Object.getOwnPropertyDescriptor(value, name);
      check(field?.enumerable && Object.hasOwn(field, 'value'));
    }
  }
  function parse(text, fields, optional) {
    const value = JSON.parse(text);
    if (optional && Object.hasOwn(value, optional)) fields = [...fields, optional];
    exact(value, fields);
    // JSON.parse keeps only the last duplicate. Count names in the wrapper
    // and its direct child objects so a repeated writer cannot hide a receipt.
    let expected = fields.length;
    for (const child of Object.values(value)) {
      if (child && typeof child === 'object' && !Array.isArray(child)) expected += Object.keys(child).length;
    }
    let quoted = false, depth = 0, names = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted && c === '\\') i++;
      else if (c === '"') quoted = !quoted;
      else if (!quoted) {
        if (c === '{' || c === '[') depth++;
        if (c === '}' || c === ']') depth--;
        if (c === ':' && depth <= 2) names++;
      }
    }
    check(names === expected);
    return value;
  }
  function encode(bytes) {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 16384) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
    }
    return btoa(binary);
  }
  function decode(text, size) {
    check(typeof text === 'string' && (!size || text.length === 4 * Math.ceil(size / 3)));
    const binary = atob(text);
    check(btoa(binary) === text && (!size || binary.length === size));
    return Uint8Array.from(binary, ch => ch.charCodeAt(0));
  }
  function envelope(text, format) {
    check(typeof text === 'string');
    checkSize(text.length);
    checkSize(encoder.encode(text).byteLength);
    const fields = ['format', 'version', 'iv', 'ciphertext'];
    if (format === pairFormat) fields.push('salt');
    const box = parse(text, fields);
    check(box.format === format && box.version === 1);
    const ciphertext = decode(box.ciphertext);
    check(ciphertext.length > 16);
    return {ciphertext, iv: decode(box.iv, 12), salt: format === pairFormat ? decode(box.salt, 16) : null};
  }
  function params(iv, additionalData) {
    return {name: aes.name, tagLength: 128, iv, additionalData};
  }
  async function importKey(bytes, algorithm, usage) {
    try {
      return await crypto.subtle.importKey('raw', bytes, algorithm, false, [usage]);
    } finally { bytes.fill(0); }
  }
  async function decrypt(key, box, aad, fields, optional) {
    const raw = new Uint8Array(await crypto.subtle.decrypt(params(box.iv, aad), key, box.ciphertext));
    try { return parse(decoder.decode(raw), fields, optional); }
    finally { raw.fill(0); }
  }

  function validateAccess(access) {
    try {
      exact(access, ['token', 'secret']);
      check(typeof access.token === 'string' && /^github_pat_[A-Za-z0-9_]{40,220}$/.test(access.token));
      decode(access.secret, 32).fill(0);
      return access;
    } catch { throw new BoxError('pair'); }
  }
  async function readPair(text, password) {
    try {
      const box = envelope(text, pairFormat);
      check(typeof password === 'string' && password.length > 0);
      const raw = encoder.encode(password);
      check(decoder.decode(raw) === password);
      const material = await importKey(raw, 'PBKDF2', 'deriveKey');
      const key = await crypto.subtle.deriveKey({
        name: 'PBKDF2', hash: 'SHA-256', salt: box.salt, iterations: 600000
      }, material, aes, false, ['decrypt']);
      return validateAccess(await decrypt(key, box, pairAAD, ['token', 'secret']));
    } catch (error) { throw failure(error, 'pair'); }
  }

  const receiptId = value => typeof value === 'string' && /^[0-9a-f]{32}$/.test(value);
  function boardJSON({state, rev, receipts = {}}, secret) {
    check(Number.isSafeInteger(rev) && rev > 0);
    const writers = Reflect.ownKeys(receipts);
    check(writers.length <= 512);
    exact(receipts, writers);
    for (const writer of writers) check(receiptId(writer) && receiptId(receipts[writer]));
    globalThis.PhiSchema.validate(state);
    check(Object.hasOwn(state, 'settings') && Object.hasOwn(state.settings, 'sample') && state.settings.sample === true);
    // PhiSchema preserves arbitrary extension fields. Keep access data out
    // of those fields and out of free-form notes, on both read and write.
    const json = JSON.stringify(writers.length ? {state, rev, receipts} : {state, rev});
    check(!/"(?:token|secret)":|github_pat_/i.test(json));
    if (secret !== undefined) check(!json.includes(secret));
    return json;
  }
  // Unpaired local backups can enforce the sample and token rules before
  // a board key is available. Paired writes also check the actual key.
  function validateState(state, secret) {
    try {
      if (secret !== undefined) decode(secret, 32).fill(0);
      boardJSON({state, rev: 1}, secret);
      return state;
    } catch { throw new BoxError('integrity'); }
  }
  async function seal(secret, state, rev, receipts = {}) {
    try {
      check(typeof secret === 'string' && secret.length === 44);
      // Capture the checked snapshot before yielding to any async operation.
      const json = boardJSON({state, rev, receipts}, secret);
      checkSize(json.length);
      const raw = encoder.encode(json);
      try {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const box = {format: boardFormat, version: 1, iv: encode(iv), ciphertext: ''};
        // ASCII envelope plus padded Base64 of the plaintext and GCM tag.
        checkSize(JSON.stringify(box).length + 4 * Math.ceil((raw.length + 16) / 3));
        const key = await importKey(decode(secret, 32), aes, 'encrypt');
        const encrypted = await crypto.subtle.encrypt(params(iv, boardAAD), key, raw);
        box.ciphertext = encode(new Uint8Array(encrypted));
        return JSON.stringify(box);
      } finally { raw.fill(0); }
    } catch (error) { throw failure(error, 'integrity'); }
  }
  async function open(secret, text) {
    try {
      const box = envelope(text, boardFormat);
      const key = await importKey(decode(secret, 32), aes, 'decrypt');
      const data = await decrypt(key, box, boardAAD, ['state', 'rev'], 'receipts');
      boardJSON(data, secret);
      return data;
    } catch (error) { throw failure(error, 'integrity'); }
  }

  globalThis.PhiCloudBox = Object.freeze({readPair, seal, open, validateAccess, validateState});
})();
