// Personal snapshots use their own derived key and context. Pairing stays compatible.
(() => {
  'use strict';

  const limit = 950000;
  const maxPlain = 10 * 1024 * 1024;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true});
  const pairAAD = encoder.encode('Philosophia|pair|1519929841|1');
  const salt = encoder.encode('Philosophia|1519929841|personal|1');
  const info = encoder.encode('Philosophia|personal|state/personal.json|AES-256-GCM');
  const boardAAD = encoder.encode('Philosophia|personal|1519929841|personal|state/personal.json|1');
  const gzipAAD = encoder.encode('Philosophia|personal|1519929841|personal|state/personal.json|2|gzip');
  const pairFormat = 'philosophia-pair';
  const boardFormat = 'philosophia-personal-board';
  // Both versions have the same ASCII header size, IV length and 16-byte GCM tag.
  const header = JSON.stringify({format: boardFormat, version: 1, iv: '0'.repeat(16), ciphertext: ''}).length;
  const capacity = Math.floor((limit - header) / 4) * 3 - 16;
  const packetSize = n => header + 4 * Math.ceil((n + 16) / 3);
  const aes = {name: 'AES-GCM', length: 256};
  const messages = {
    pair: '配对文件无效或密码不正确。',
    integrity: '日程或密钥未通过验证。',
    too_large: '日程超出同步容量。'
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
  function checkSize(bytes, maximum = limit) {
    if (bytes > maximum) throw new BoxError('too_large');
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
    const decoded=new Uint8Array(binary.length);
    for(let i=0;i<binary.length;i++)decoded[i]=binary.charCodeAt(i);
    return decoded;
  }
  function envelope(text, format) {
    check(typeof text === 'string');
    checkSize(text.length);
    checkSize(encoder.encode(text).byteLength);
    const fields = ['format', 'version', 'iv', 'ciphertext'];
    if (format === pairFormat) fields.push('salt');
    const box = parse(text, fields);
    check(box.format === format && (box.version === 1 || (format === boardFormat && box.version === 2)));
    const ciphertext = decode(box.ciphertext);
    check(ciphertext.length > 16);
    return {version: box.version, ciphertext, iv: decode(box.iv, 12),
      salt: format === pairFormat ? decode(box.salt, 16) : null};
  }
  function params(iv, additionalData) {
    return {name: aes.name, tagLength: 128, iv, additionalData};
  }
  async function importKey(bytes, algorithm, usage) {
    try {
      return await crypto.subtle.importKey('raw', bytes, algorithm, false, [usage]);
    } finally { bytes.fill(0); }
  }
  // Feed small inputs under backpressure, and never collect more than the
  // allowed output. Even after the last bytes, wait for gzip's CRC check.
  async function gzip(bytes, inflate) {
    const codec = inflate ? new DecompressionStream('gzip') : new CompressionStream('gzip');
    const output = new Uint8Array(inflate ? maxPlain : capacity);
    let offset = 0, length = 0;
    const reader = new ReadableStream({
      pull(controller) {
        if (offset === bytes.length) return controller.close();
        const chunk = bytes.subarray(offset, offset + (inflate ? 4096 : 65536));
        offset += chunk.length;
        controller.enqueue(chunk);
      }
    }).pipeThrough(codec).getReader();
    try {
      while (true) {
        const {value, done} = await reader.read();
        if (done) return output.subarray(0, length);
        checkSize(length + value.length, output.length);
        output.set(value, length);
        length += value.length;
      }
    } catch (error) {
      output.fill(0, 0, length);
      await reader.cancel().catch(() => {});
      throw error;
    } finally { reader.releaseLock(); }
  }
  async function decrypt(key, box, aad, fields, optional) {
    const raw = new Uint8Array(await crypto.subtle.decrypt(params(box.iv, aad), key, box.ciphertext));
    try {
      const plain = box.version === 2 ? await gzip(raw, true) : raw;
      try { return parse(decoder.decode(plain), fields, optional); }
      finally { if (plain !== raw) plain.fill(0); }
    }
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
  function receiptCount(receipts) {
    const writers = Reflect.ownKeys(receipts);
    check(writers.length <= 512);
    exact(receipts, writers);
    for (const writer of writers) check(receiptId(writer) && receiptId(receipts[writer]));
    return writers.length;
  }
  function boardJSON({state, rev, receipts = {}}, secret) {
    check(Number.isSafeInteger(rev) && rev > 0);
    const count = receiptCount(receipts);
    globalThis.PhiSchema.validate(state);
    return verifiedText(state,rev,receipts,count,secret);
  }
  function verifiedText(state,rev,receipts,count,secret) {
    check(Object.hasOwn(state, 'settings') && Object.hasOwn(state.settings, 'sample') && typeof state.settings.sample === 'boolean');
    // PhiSchema preserves arbitrary extension fields. Keep access data out
    // of those fields and out of free-form notes, on both read and write.
    const json = JSON.stringify(count ? {state, rev, receipts} : {state, rev});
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
  // The historical library benefits from compression before encryption.
  // Keep the v1 path for small packets and uncompressed call sites.
  async function prepare(data, secret, allowGzip) {
    const json = boardJSON(data, secret);
    const maximum = allowGzip ? maxPlain : capacity;
    checkSize(json.length, maximum);
    const raw = encoder.encode(json);
    const canCompress=typeof CompressionStream==='function'&&typeof DecompressionStream==='function';
    if (raw.length <= capacity && (!allowGzip || !canCompress || raw.length < 131072))return {version:1,raw};
    try {
      checkSize(raw.length, maximum);
      if (!canCompress) {
        throw new BoxError('too_large');
      }
      const packed=await gzip(raw,false);
      if(raw.length<=capacity&&packed.length>=raw.length){
        packed.fill(0);
        return {version:1,raw:raw.slice()};
      }
      return {version:2,raw:packed};
    } finally { raw.fill(0); }
  }
  async function personalKey(secret,usage) {
    const root=await importKey(decode(secret,32),'HKDF','deriveKey');
    return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt,info},root,aes,false,[usage]);
  }
  async function sealBoard(secret, data, allowGzip) {
    try {
      check(typeof secret === 'string' && secret.length === 44);
      check(data.state?.settings?.sample === false);
      const {version, raw} = await prepare(data, secret, allowGzip);
      try {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const box = {format: boardFormat, version, iv: encode(iv), ciphertext: ''};
        const key = await personalKey(secret,'encrypt');
        const encrypted = await crypto.subtle.encrypt(params(iv, version === 2 ? gzipAAD : boardAAD), key, raw);
        box.ciphertext = encode(new Uint8Array(encrypted));
        const text = JSON.stringify(box);
        checkSize(text.length);
        return text;
      } finally { raw.fill(0); }
    } catch (error) { throw failure(error, 'integrity'); }
  }
  function seal(secret, state, rev, receipts = {}) {
    return sealBoard(secret, {state, rev, receipts}, false);
  }
  function sealForSync(secret, state, rev, receipts = {}) {
    return sealBoard(secret, {state, rev, receipts}, true);
  }
  async function open(secret, text) {
    try {
      const box = envelope(text, boardFormat);
      const key = await personalKey(secret,'decrypt');
      const data = await decrypt(key, box, box.version === 2 ? gzipAAD : boardAAD, ['state', 'rev'], 'receipts');
      check(data.state?.settings?.sample === false);
      boardJSON(data, secret);
      await globalThis.PhiOrigin4?.verifyDigests(data.state);
      return data;
    } catch (error) { throw failure(error, 'integrity'); }
  }

  function sizeOfPlain(state) {
    const bytes = encoder.encode(JSON.stringify(state));
    bytes.fill(0);
    return bytes.length;
  }
  // Each 32-hex writer/operation pair adds 69 bytes, plus a comma between pairs.
  const wrapper = JSON.stringify({state: null, rev: Number.MAX_SAFE_INTEGER, receipts: {}}).length - 'null'.length;
  // Include the next receipt even on a device with a writer ID but no entry
  // in the remote snapshot. This is the v1 upper bound, before optional gzip.
  function futurePlainSize(n, cloud) {
    const receipts = cloud?.receipts || {};
    const count = Object.keys(receipts).length + (cloud?.writer && Object.hasOwn(receipts, cloud.writer) ? 0 : 1);
    return n + wrapper + count * 70 - 1;
  }
  function sizeOf(state, cloud) {
    return packetSize(futurePlainSize(sizeOfPlain(state), cloud));
  }
  // The synchronous edit path preserves field-specific errors but walks the
  // schedule only once. Runtime writes and the persisted vault revalidate it.
  const editWrapper = JSON.stringify({state:null,rev:1}).length - 'null'.length;
  function checkEdit(state, cloud) {
    globalThis.PhiSchema.validate(state);
    let encoded;
    try {
      const secret=cloud?.access?.secret;
      if(secret!==undefined)decode(secret,32).fill(0);
      encoded=encoder.encode(verifiedText(state,1,{},0,secret));
      const plain=futurePlainSize(encoded.length-editWrapper,cloud);
      return {plain,packet:packetSize(plain)};
    } catch { throw new BoxError('integrity'); }
    finally { encoded?.fill(0); }
  }
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
    b => b.toString(16).padStart(2, '0')).join('');
  async function fits(state, cloud) {
    try {
      // Match the next sync, including any pending receipt. IDs allocated
      // later may change gzip size slightly, so sealing always rechecks it.
      if (cloud?.receipts !== undefined) receiptCount(cloud.receipts);
      const writer = cloud?.writer ?? newId();
      const receipts = {...cloud?.receipts, [writer]: cloud?.intent?.id ?? newId()};
      const rev = (cloud?.rev ?? 0) + 1;
      const {raw} = await prepare({state, rev, receipts}, cloud?.access?.secret, true);
      raw.fill(0);
      return true;
    } catch { return false; }
  }
  globalThis.PhiCloudBox = Object.freeze({readPair, seal, sealForSync, open, validateAccess, validateState,
    sizeOf, sizeOfPlain, checkEdit, fits, limit, maxPlain});
})();
