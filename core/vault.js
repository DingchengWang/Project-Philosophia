/* Without a password, the same browser profile can decrypt the
 * data automatically. Storing a non-exportable CryptoKey separately only keeps
 * the bare record opaque. Neither mode protects an unlocked page from scripts
 * running in its origin. The caller owns and must clear its displayed state. */
(() => {
  'use strict';

  const DB = 'philosophia-personal-1';
  const LEGACY = 'philosophia-phase2-test-1';
  const STORAGE_TIMEOUT = 6000;
  const LOCAL = 'philosophia-vault';
  const ARCHIVE = 'philosophia-archive';
  const TEMPORARY = 'philosophia-parked';
  const CHANGED = 'philosophia-parked-after-change';
  const KDF = 'PBKDF2-HMAC-SHA256';
  const ROUNDS = 600000;
  const AES = {name: 'AES-GCM', length: 256};
  const USES = ['encrypt', 'decrypt'];
  const messages = {
    UNAVAILABLE: '当前环境无法使用所需的加密或本地存储功能。',
    MISSING_KEY: '已找到加密资料，但本机密钥缺失或不可用。请保留现有网站数据。',
    LOCKED: '本地资料已锁定，请先重新打开。',
    STALE: '其他页面已更改本地资料。请重新载入后再保存。',
    AUTH: '密码不正确，或加密数据未通过完整性验证。',
    INVALID: '数据格式、文件版本或密码参数不符合要求。'
  };
  class VaultError extends Error {
    constructor(code) {
      super(messages[code]);
      this.code = code;
    }
  }
  // Ordinary STALE writes may still have unsaved work to recover. Only a
  // guarded reader reports a security change to the UI.
  function securityChange(record) {
    return Object.assign(new VaultError('STALE'), {
      securityChanged: true, protected: record?.kdf === KDF, detached: record === undefined
    });
  }
  function requireThat(ok, code = 'INVALID') {
    if (!ok) throw new VaultError(code);
  }
  function checkCrypto() {
    requireThat(globalThis.crypto?.subtle && globalThis.crypto.getRandomValues, 'UNAVAILABLE');
  }
  function random(length) {
    return crypto.getRandomValues(new Uint8Array(length));
  }
  function encode(bytes) {
    let s = '';
    for (let offset = 0; offset < bytes.length; offset += 16384) {
      s += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
    }
    return btoa(s);
  }
  function decode(value, size) {
    requireThat(typeof value === 'string' && (!size || value.length === 4 * Math.ceil(size / 3)));
    let s;
    try { s = atob(value); } catch { throw new VaultError('INVALID'); }
    requireThat(btoa(s) === value && (!size || s.length === size));
    const decoded=new Uint8Array(s.length);
    for(let i=0;i<s.length;i++)decoded[i]=s.charCodeAt(i);
    return decoded;
  }
  function serialize(data) {
    let json;
    try { json = JSON.stringify(data); } catch { throw new VaultError('INVALID'); }
    requireThat(json !== undefined);
    return new TextEncoder().encode(json);
  }
  function parse(bytes, start) {
    if (start !== epoch) {
      bytes.fill(0);
      throw new VaultError('LOCKED');
    }
    try { return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes)); }
    catch { throw new VaultError('INVALID'); }
    finally { bytes.fill(0); }
  }

  // Version 1 accepts only fixed algorithms and work factors, including on import.
  function validate(record, format) {
    requireThat(record?.format === format && record.version === 1 && record.cipher === 'AES-256-GCM');
    if (record.kdf === KDF) {
      requireThat(record.iterations === ROUNDS);
      decode(record.salt, 16);
    } else {
      requireThat(format === LOCAL && record.kdf === 'device' && record.iterations === 0 && record.salt === '');
    }
    decode(record.iv, 12);
    requireThat(typeof record.ciphertext === 'string' && record.ciphertext.length >= 24);
  }
  function params(record) {
    const {format, version, cipher, kdf, iterations, salt, iv} = record;
    return {name: AES.name, tagLength: 128, iv: decode(iv, 12),
      additionalData: serialize([format, version, cipher, kdf, iterations, salt])};
  }
  async function derive(password, salt) {
    requireThat(typeof password === 'string' && password.length > 0, 'AUTH');
    const raw = new TextEncoder().encode(password);
    let material;
    try {
      material = await crypto.subtle.importKey('raw', raw, 'PBKDF2', false, ['deriveKey']);
    } finally { raw.fill(0); }
    return crypto.subtle.deriveKey({name: 'PBKDF2', hash: 'SHA-256', salt: decode(salt, 16),
      iterations: ROUNDS}, material, AES, false, USES);
  }
  async function makeKey(password) {
    requireThat(typeof password === 'string');
    const salt = password ? encode(random(16)) : '';
    const key = password ? await derive(password, salt) : await crypto.subtle.generateKey(AES, false, USES);
    return {key, salt};
  }
  function checkDeviceKey(deviceKey) {
    requireThat(deviceKey instanceof CryptoKey && !deviceKey.extractable &&
      deviceKey.algorithm.name === AES.name && deviceKey.algorithm.length === AES.length &&
      USES.every(use => deviceKey.usages.includes(use)), 'MISSING_KEY');
  }
  async function unlockKey(record, deviceKey, password) {
    if (record.kdf === KDF) return derive(password, record.salt);
    checkDeviceKey(deviceKey);
    requireThat(password === '', 'AUTH');
    return deviceKey;
  }
  async function encrypt(bytes, {key, salt}, format) {
    const record = {format, version: 1, cipher: 'AES-256-GCM', kdf: salt ? KDF : 'device',
      iterations: salt ? ROUNDS : 0, salt, iv: encode(random(12))};
    const encrypted = await crypto.subtle.encrypt(params(record), key, bytes);
    record.ciphertext = encode(new Uint8Array(encrypted));
    return record;
  }
  async function decrypt(record, key) {
    const options = params(record);
    const bytes = decode(record.ciphertext);
    try { return new Uint8Array(await crypto.subtle.decrypt(options, key, bytes)); }
    catch { throw new VaultError('AUTH'); }
  }

  // Only open() can establish that this page found an empty database.
  // Queue operations per page and invalidate pending work synchronously on lock.
  let session = null;
  let parked = null;
  let epoch = 0;
  let queue = Promise.resolve();
  let cancelStorage;
  function lock() {
    session = null;
    parked = null;
    epoch++;
    cancelStorage?.();
  }
  function checkEpoch(start) {
    requireThat(epoch === start, 'LOCKED');
  }
  function run(operation, {needsStorage = true, inspectOnly = false} = {}) {
    const start = epoch;
    // A write requested while the changed-password editor is locked must
    // not inherit a writable session from a preceding resume in this queue.
    const changedAtCall = !!parked?.temporaryKey;
    const result = queue.then(async () => {
      checkEpoch(start);
      try {
        checkCrypto();
        if (needsStorage) {
          requireThat(inspectOnly || (!parked && !changedAtCall), 'LOCKED');
          requireThat(globalThis.indexedDB?.open, 'UNAVAILABLE');
        }
        const value = await operation(start);
        checkEpoch(start);
        return value;
      } catch (error) {
        checkEpoch(start);
        if (error instanceof VaultError) throw error;
        throw new VaultError('UNAVAILABLE');
      }
    });
    queue = result.then(() => {}, () => {});
    return result;
  }

  // Bound the whole IndexedDB request, including opening the database. An
  // abandoned open can still fire upgrade/success much later. Never let that
  // handler create a store, start a transaction or publish a late result.
  function storage(change, {existingOnly = false, recordOnly = false, legacy = false, binding = false} = {}) {
    requireThat(!legacy || !change);
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(legacy ? LEGACY : DB, 1);
      let db, tx, done = false, applied = false;
      const timeout = setTimeout(() => {
        const error = new VaultError('UNAVAILABLE');
        if (applied) error.unconfirmed = true;
        finish(error);
      }, STORAGE_TIMEOUT);
      cancelStorage = () => finish(new VaultError('LOCKED'));
      function finish(error, result) {
        if (done) return;
        done = true;
        clearTimeout(timeout);
        cancelStorage = null;
        if (error && tx) {
          try { tx.abort(); } catch { /* It may already have committed. */ }
        }
        db?.close();
        if (error) reject(error);
        else resolve(result);
      }
      const unavailable = () => finish(new VaultError('UNAVAILABLE'));
      request.onupgradeneeded = () => {
        if (done || existingOnly || legacy) {
          // Never create a missing legacy store, or recreate a detached vault.
          request.transaction.abort();
          finish(securityChange());
          return;
        }
        request.result.createObjectStore('records');
        request.result.createObjectStore('keys');
      };
      request.onblocked = request.onerror = unavailable;
      request.onsuccess = () => {
        db = request.result;
        if (done) return db.close();
        try {
          if (change) checkEpoch(change.start);
          tx = db.transaction(['records', 'keys'], change ? 'readwrite' : 'readonly');
          tx.onabort = unavailable;
          const records = tx.objectStore('records');
          const keys = tx.objectStore('keys');
          const closed = binding || change?.legacy ? records.get('legacyClosed') : null;
          const current = records.get('current');
          const device = change || recordOnly ? null : keys.get('device');
          tx.oncomplete = () => {
            if (done) return;
            if (!change) finish(null, {record: current.result, deviceKey: device?.result, closed: closed?.result});
            else if (applied) finish();
            else unavailable(); // The read callback never scheduled the write.
          };
          // Compare and replace within one transaction. Only an explicitly
          // authenticated enrollment may populate a previously detached vault.
          if (change) current.onsuccess = () => {
            if (done) return;
            try {
              checkEpoch(change.start);
              const previous = current.result;
              if (previous !== undefined) validate(previous, LOCAL);
              requireThat(previous?.iv === change.expected && !closed?.result, 'STALE');
              if (change.detach) {
                records.delete('current');
                keys.delete('device');
                records.put(true, 'legacyClosed');
              } else {
                records.put(change.record, 'current');
                if (change.record.salt) keys.delete('device');
                else keys.put(change.key, 'device');
              }
              applied = true;
            } catch (error) { finish(error); }
          };
        } catch (error) { finish(error); }
      };
    });
  }

  async function inspect(legacy = false) {
    try {
      return await run(async start => {
        let {record, closed} = await storage(null, {recordOnly: true, binding: legacy});
        if (legacy) {
          checkEpoch(start);
          if (closed || record !== undefined) return {exists: false, protected: false, available: true};
          try { ({record} = await storage(null, {legacy: true, recordOnly: true})); }
          catch (error) { if (!error.detached) throw error; }
        }
        if (record !== undefined) validate(record, LOCAL);
        return {exists: record !== undefined, protected: record?.kdf === KDF, available: true};
      }, {inspectOnly: true});
    } catch (error) {
      if (error.code !== 'UNAVAILABLE') throw error;
      // available must be checked first. The record's presence is unknown here.
      return {exists: false, protected: false, available: false};
    }
  }
  function open(password = '') {
    return run(async start => {
      session = null;
      const {record, deviceKey, closed} = await storage(null, {binding: true});
      checkEpoch(start);
      if (record === undefined) {
        session = {closed};
        return null;
      }
      validate(record, LOCAL);
      const key = await unlockKey(record, deviceKey, password);
      const {data, cloud} = readLocal(await decrypt(record, key), start);
      session = {key, record, cloud};
      return data;
    });
  }
  // The old vault is never a live session. Only its authenticated access
  // and protection mode cross the boundary. Generate a distinct local key
  // (and fresh salt) for the new library, even when the password is unchanged.
  async function verifyLegacy(start, previous) {
    checkEpoch(start);
    const {record} = await storage(null, {legacy: true, recordOnly: true});
    checkEpoch(start);
    requireThat(sameRecord(record, previous), 'STALE');
  }
  function openLegacy(password = '') {
    return run(async start => {
      requireThat(session && !session.record && !session.closed, 'LOCKED');
      delete session.legacy;
      const {record, deviceKey} = await storage(null, {legacy: true});
      checkEpoch(start);
      requireThat(record, 'STALE');
      validate(record, LOCAL);
      const key = await unlockKey(record, deviceKey, password);
      const {data, cloud} = readLocal(await decrypt(record, key), start, true);
      const dirty = !!(cloud.intent || cloud.observed || cloud.review || !PhiCloud.equal(data, cloud.base));
      const credentials = await makeKey(password);
      await verifyLegacy(start, record);
      checkEpoch(start);
      // Another window may have finished the upgrade or detached while the
      // password was being checked. Do not return access from that old page.
      const current = await storage(null, {existingOnly: true, recordOnly: true, binding: true});
      checkEpoch(start);
      requireThat(!current.closed && current.record === undefined, 'STALE');
      session.legacy = {record, credentials, access: cloud.access};
      return {access: structuredClone(cloud.access), dirty};
    });
  }
  const privateFields = ['cloud', 'access', 'base', 'rev', 'sha', 'confirmedAt',
    'writer', 'receipts', 'intent', 'priorIntents', 'observed', 'nextAt', 'review'];
  function validateSchedule(data, secret, sample = false) {
    // Portable backups can represent either mode. A live record (including
    // all its nested sync snapshots) always belongs to one specific mode.
    try { globalThis.PhiCloudBox.validateState(data, secret); }
    catch { throw new VaultError('INVALID'); }
    requireThat(Object.hasOwn(data.settings, 'sample') && typeof data.settings.sample === 'boolean');
    if (sample !== null) requireThat(data.settings.sample === sample && !Object.hasOwn(data, 'archive3'));
    // PhiSchema preserves extensions. A misplaced private field must never
    // reach the visible library or a portable archive through that route.
    requireThat(!privateFields.some(key => Object.hasOwn(data, key)));
  }
  function fields(value) {
    requireThat(value !== null && typeof value === 'object' && !Array.isArray(value));
    const proto = Object.getPrototypeOf(value);
    requireThat(proto === Object.prototype || proto === null);
    const keys = Reflect.ownKeys(value);
    for (const key of keys) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      requireThat(typeof key === 'string' && descriptor.enumerable && Object.hasOwn(descriptor, 'value'));
    }
    return keys;
  }
  const identifier = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
  const timestamp = value => Number.isSafeInteger(value) && value >= 0;
  const hash = value => typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value);
  const revision = value => Number.isSafeInteger(value.rev) && value.rev > 0 && hash(value.sha);
  function validateCloud(meta, sample = false) {
    fields(meta);
    requireThat(revision(meta) && timestamp(meta.confirmedAt));
    try { globalThis.PhiCloudBox.validateAccess(meta.access); }
    catch { throw new VaultError('INVALID'); }
    validateSchedule(meta.base, meta.access.secret, sample);
    if (Object.hasOwn(meta, 'writer')) requireThat(identifier(meta.writer));
    if (Object.hasOwn(meta, 'receipts')) {
      const keys = fields(meta.receipts);
      requireThat(keys.length <= 512 && keys.every(key => identifier(key) && identifier(meta.receipts[key])));
    }
    if (Object.hasOwn(meta, 'intent')) {
      requireThat(Object.hasOwn(meta, 'writer') && fields(meta.intent).length === 2 && identifier(meta.intent.id));
      validateSchedule(meta.intent.snapshot, meta.access.secret, sample);
    }
    if (Object.hasOwn(meta,'priorIntents')) {
      requireThat(meta.intent&&Array.isArray(meta.priorIntents));
      const ids=new Set([meta.intent.id]);
      for(const entry of meta.priorIntents){
        requireThat(fields(entry).length===2&&identifier(entry.id)&&!ids.has(entry.id));
        validateSchedule(entry.snapshot, meta.access.secret, sample);
        ids.add(entry.id);
      }
    }
    if (Object.hasOwn(meta, 'observed')) {
      requireThat(fields(meta.observed).length === 2 && revision(meta.observed) && meta.observed.rev >= meta.rev);
    }
    if (Object.hasOwn(meta, 'review')) {
      const reviewed=fields(meta.review),paths=meta.review.paths;
      requireThat(hash(meta.review.sha)&&((reviewed.length===2&&paths===undefined)||
        (reviewed.length===3&&Array.isArray(paths)&&paths.length>0&&paths.every(path=>
          Array.isArray(path)&&path.length>0&&path.length<=128&&path.every(k=>typeof k==='string')))));
      validateSchedule(meta.review.state, meta.access.secret, sample);
    }
    if (Object.hasOwn(meta, 'nextAt')) requireThat(timestamp(meta.nextAt));
  }
  function readLocal(bytes, start, sample = false) {
    const value = parse(bytes, start);
    requireThat(value?.version === 1 && Object.keys(value).length === 3);
    validateCloud(value.cloud, sample);
    validateSchedule(value.data, value.cloud.access.secret, sample);
    return value;
  }
  function checkEdit(data) {
    // No copies of the encrypted library's baseline or pending snapshots
    // are needed just to measure the next edit.
    const size=globalThis.PhiCloudBox.checkEdit(data, session?.cloud);
    requireThat(Object.hasOwn(data.settings, 'sample') && data.settings.sample === false && !Object.hasOwn(data, 'archive3'));
    requireThat(!privateFields.some(key => Object.hasOwn(data, key)));
    return size;
  }
  function cloud() {
    return session?.cloud ? structuredClone(session.cloud) : null;
  }
  // A dirty editor may learn that a password changed or this device detached.
  // No key fetch, decryption, adoption of an IV or callback inside the queue.
  async function checkSecurity(guard) {
    const base = session;
    if (!base?.record || !guard()) return null;
    const current = () => session === base && queue === ticket && guard();
    const pending = run(async () => {
      if (!current()) return null;
      let stored;
      try { stored = await storage(null, {existingOnly: true, recordOnly: true}); }
      catch (error) {
        if (error.detached) return error;
        throw error;
      }
      if (!current()) return null;
      const {record} = stored;
      if (record === undefined) return securityChange();
      if (record.kdf !== KDF || record.salt === base.record.salt) return null;
      validate(record, LOCAL);
      return securityChange(record);
    });
    const ticket = queue;
    const change = await pending;
    return current() ? change : null;
  }
  // Refresh only an already unlocked, committed snapshot. Never call open()
  // here: it would adopt a new device key and move the editor's revision even
  // if local edits arrived while IndexedDB or Web Crypto was pending.
  async function refresh({guard, apply}) {
    const base = session, iv = base?.record?.iv;
    if (!iv || !guard()) return false;
    function current() {
      return session === base && session.record.iv === iv && queue === ticket && guard();
    }
    function compatible({record, deviceKey}) {
      if (record === undefined) throw securityChange();
      validate(record, LOCAL);
      if (record.kdf !== base.record.kdf || record.salt !== base.record.salt) throw securityChange(record);
      if (record.kdf === 'device') checkDeviceKey(deviceKey);
      return record;
    }
    const pending = run(async start => {
      if (!current()) return false;
      const stored = await storage(null, {existingOnly: true});
      if (!current()) return false;
      const record = compatible(stored);
      if (record.iv === iv) return false;
      let snapshot, deviceMismatch = false;
      try { snapshot = readLocal(await decrypt(record, base.key), start); }
      catch (error) {
        // Device records have no salt. A key rotation between polls and a
        // damaged new ciphertext can both fail authentication. Require a
        // fresh open in either case, without trying the stored device key.
        if (record.kdf !== 'device' || error.code !== 'AUTH') throw error;
        deviceMismatch = true;
      }
      if (!current()) return false;
      // Another tab may have committed again during decryption. Leave our IV
      // untouched in that case and let the next notification or poll retry.
      const latest = await storage(null, {existingOnly: true});
      if (!current() || compatible(latest).iv !== record.iv) return false;
      if (deviceMismatch) throw securityChange(record);
      // Publish the revision and plaintext together, without yielding to a
      // local editor, lock, or queued save in between.
      const next = {key: base.key, record, cloud: snapshot.cloud};
      session = next;
      try { apply(snapshot.data); }
      catch (error) {
        if (session === next) session = base;
        throw error;
      }
      return true;
    });
    // run() queues its operation in a microtask. Any later local operation,
    // including a save of the still-visible old snapshot, takes precedence.
    const ticket = queue;
    try { return await pending; }
    catch (error) {
      if (!current()) return false;
      throw error;
    }
  }
  function sameRecord(record, expected) {
    return !!record && ['format', 'version', 'cipher', 'kdf', 'iterations', 'salt', 'iv', 'ciphertext']
      .every(field => record[field] === expected[field]);
  }
  // IndexedDB can commit before delivering the completion event. Only accept
  // this exact envelope, never a different page's revision or its credentials.
  async function confirmed(start, candidate, previous) {
    const {record} = await storage(null, {existingOnly: true, recordOnly: true});
    checkEpoch(start);
    if (sameRecord(record, candidate)) return true;
    requireThat(previous ? sameRecord(record, previous) : record === undefined, 'STALE');
    return false;
  }
  // The confirmation read may itself time out. Preserve just the proposed
  // ciphertext on an ordinary edit, so a retry can recover its cloud receipt
  // without replacing any newer edits in the UI or learning a different key.
  async function reconcile(start, candidate) {
    if (await confirmed(start, candidate, session.record)) {
      checkEpoch(start);
      const {cloud} = readLocal(await decrypt(candidate, session.key), start);
      session = {key: session.key, record: candidate, cloud};
    } else {
      checkEpoch(start);
      delete session.unconfirmed;
    }
  }
  async function commit(start, {data, cloud}, credentials) {
    checkEpoch(start);
    const expected = session.record?.iv;
    const bytes = serialize({version: 1, data, cloud});
    let record;
    try { record = await encrypt(bytes, credentials, LOCAL); }
    finally { bytes.fill(0); }
    checkEpoch(start);
    const legacy = session.legacy;
    if (legacy) await verifyLegacy(start, legacy.record);
    checkEpoch(start);
    try {
      await storage({start, record, expected, key: credentials.key, legacy: !!legacy},
        {existingOnly: expected !== undefined || !!legacy});
    } catch (error) {
      checkEpoch(start);
      if (!error.unconfirmed) throw error;
      if (session.key === credentials.key) session.unconfirmed = record;
      if (!await confirmed(start, record, session.record)) {
        checkEpoch(start);
        delete session.unconfirmed;
        throw error;
      }
    }
    checkEpoch(start);
    session = {key: credentials.key, record, cloud};
  }
  async function write(data, meta, first, password) {
    // Snapshot both caller inputs now. Only an omitted cloud argument follows
    // earlier successful commits in this page's queue.
    const supplied = meta !== undefined;
    if (first || supplied) validateCloud(meta);
    const secret = supplied ? meta.access.secret : session?.cloud?.access.secret;
    validateSchedule(data, secret);
    const bytes = serialize({data, cloud: meta});
    try {
      await run(async start => {
        requireThat(session, 'LOCKED');
        if (first) requireThat(!session.record, 'STALE');
        else requireThat(session.record, 'LOCKED');
        if (session.unconfirmed) await reconcile(start, session.unconfirmed);
        const snapshot = parse(bytes, start);
        if (!supplied) snapshot.cloud = session.cloud;
        else validateCloud(snapshot.cloud);
        if (snapshot.cloud.access.secret !== secret) validateSchedule(snapshot.data, snapshot.cloud.access.secret);
        if (!first && supplied) requireThat(snapshot.cloud.rev >= session.cloud.rev, 'STALE');
        const legacy = session.legacy;
        if (legacy) {
          const {cloud, data} = snapshot;
          requireThat(first && PhiCloud.equal(cloud.access, legacy.access) && PhiCloud.equal(data, cloud.base) &&
            !cloud.intent && !cloud.observed && !cloud.review);
        }
        const credentials = first ? legacy?.credentials ?? await makeKey(password) :
          {key: session.key, salt: session.record.salt};
        await commit(start, snapshot, credentials);
      });
    } finally { bytes.fill(0); }
  }
  const enroll = (data, meta, password = '') => write(data, meta, true, password);
  const save = (data, meta) => write(data, meta, false);
  // A dirty editor cannot refresh, but must still check its local revision
  // before starting a remote write. Never adopt another tab's key or data.
  function assertCurrent() {
    const base = session;
    return run(async start => {
      requireThat(base?.record && session?.record, 'LOCKED');
      requireThat(session === base, 'STALE');
      const {record} = await storage(null, {existingOnly: true, recordOnly: true});
      checkEpoch(start);
      requireThat(record?.iv === base.record.iv, 'STALE');
      validate(record, LOCAL);
      return true;
    });
  }
  function detach() {
    // A clean-device confirmation applies only to the revision the user saw.
    const base = session;
    return run(async start => {
      requireThat(base?.record, 'LOCKED');
      requireThat(session === base, 'STALE');
      try { await storage({start, expected: base.record.iv, detach: true}, {existingOnly: true}); }
      catch (error) {
        checkEpoch(start);
        if (!error.unconfirmed) throw error;
        const {record, closed} = await storage(null, {existingOnly: true, recordOnly: true, binding: true});
        if (record || !closed) throw error;
      }
      checkEpoch(start);
      session = null;
    });
  }
  // Reauthenticate the last successfully opened or committed snapshot in this
  // tab. Reading the current database here could silently grant a stale editor
  // the newer revision. Never retain plaintext or replace the session key.
  function checkPassword(password) {
    return run(async start => {
      requireThat(session?.record, 'LOCKED');
      requireThat(session.record.kdf === KDF, 'AUTH');
      const candidate = await derive(password, session.record.salt);
      checkEpoch(start);
      const bytes = await decrypt(session.record, candidate);
      bytes.fill(0);
      return true;
    }, {needsStorage: false});
  }
  // A temporarily hidden editor can hold changes absent from IndexedDB. Keep
  // only ciphertext in the module, with a fresh IV and a distinct GCM domain.
  // A hard lock or reload discards this package, including any unsaved drafts.
  async function parkSnapshot(payload, changed) {
    requireThat(!parked?.temporaryKey, 'LOCKED');
    const bytes = serialize(payload);
    try {
      await run(async start => {
        requireThat(session?.record, 'LOCKED');
        if (!changed) requireThat(session.record.kdf === KDF, 'AUTH');
        // An editor predating a password change can be passwordless. Seal its
        // draft independently and retain neither its old key nor its record.
        const credentials = changed ? await makeKey('') : {key: session.key, salt: session.record.salt};
        checkEpoch(start);
        // The editor receives its original payload only. Credentials and the
        // baseline are sealed alongside it and never added to its state.
        const packed = serialize({payload: parse(bytes, start), cloud: session.cloud});
        let envelope;
        try { envelope = await encrypt(packed, credentials, changed ? CHANGED : TEMPORARY); }
        finally { packed.fill(0); }
        checkEpoch(start);
        parked = changed ? {temporaryKey: credentials.key, envelope} :
          {record: session.record, unconfirmed: session.unconfirmed, envelope};
        session = null;
      }, {needsStorage: false});
    } finally { bytes.fill(0); }
  }
  const park = payload => parkSnapshot(payload, false);
  const parkChanged = payload => parkSnapshot(payload, true);
  function resume(password) {
    return run(async start => {
      requireThat(parked?.record, 'LOCKED');
      const key = await derive(password, parked.record.salt);
      checkEpoch(start);
      const {payload, cloud} = parse(await decrypt(parked.envelope, key), start);
      validateCloud(cloud);
      // Keep the original record and its revision even if another tab saved.
      if (payload?.data !== undefined) validateSchedule(payload.data, cloud.access.secret);
      session = {key, record: parked.record, unconfirmed: parked.unconfirmed, cloud};
      parked = null;
      return payload;
    }, {needsStorage: false});
  }
  function resumeChanged(password) {
    return run(async start => {
      requireThat(parked?.temporaryKey, 'LOCKED');
      const options = {existingOnly: true, recordOnly: true};
      const {record} = await storage(null, options);
      checkEpoch(start);
      requireThat(record?.kdf === KDF, 'STALE');
      validate(record, LOCAL);
      const key = await derive(password, record.salt);
      checkEpoch(start);
      const {data: current, cloud} = readLocal(await decrypt(record, key), start);
      const {payload} = parse(await decrypt(parked.envelope, parked.temporaryKey), start);
      validateSchedule(payload?.data, cloud.access.secret);
      const writable = (payload.write === undefined || payload.write === 'saved') &&
        JSON.stringify(payload.data) === JSON.stringify(current);
      // Re-check the exact record after all asynchronous crypto. A concurrent
      // change requires a retry, even if the password itself was unchanged.
      const {record: latest} = await storage(null, options);
      checkEpoch(start);
      if (latest !== undefined) validate(latest, LOCAL);
      requireThat(latest?.iv === record.iv && latest.kdf === record.kdf &&
        latest.salt === record.salt && latest.ciphertext === record.ciphertext, 'STALE');
      if (writable) {
        session = {key, record, cloud};
        parked = null;
      }
      // A conflict remains parked. Only the old copy may be displayed and
      // exported. It can be hidden and reauthenticated without writing it.
      return {payload, current: writable ? current : null, writable};
    }, {inspectOnly: true});
  }
  function setPassword(oldPassword, newPassword) {
    return run(async start => {
      requireThat(session?.key, 'LOCKED');
      requireThat(typeof newPassword === 'string');
      const {record, deviceKey} = await storage(null, {existingOnly: true});
      checkEpoch(start);
      requireThat(record?.iv === session.record.iv, 'STALE');
      validate(record, LOCAL);
      const oldKey = await unlockKey(record, deviceKey, oldPassword);
      const snapshot = readLocal(await decrypt(record, oldKey), start);
      await commit(start, snapshot, await makeKey(newPassword));
    });
  }
  async function seal(data, password) {
    requireThat(typeof password === 'string' && password.length > 0);
    validateSchedule(data, session?.cloud?.access.secret, null);
    const bytes = serialize(data);
    try {
      return await run(async () => encrypt(bytes, await makeKey(password), ARCHIVE), {needsStorage: false});
    } finally { bytes.fill(0); }
  }
  function unseal(envelope, password) {
    return run(async start => {
      const record = {...envelope};
      validate(record, ARCHIVE);
      const data = parse(await decrypt(record, await derive(password, record.salt)), start);
      validateSchedule(data, session?.cloud?.access.secret, null);
      return data;
    }, {needsStorage: false});
  }

  globalThis.PhiVault = Object.freeze({
    inspect: () => inspect(), inspectLegacy: () => inspect(true), openLegacy, open, refresh, checkSecurity,
    enroll, cloud, checkEdit, save, assertCurrent, detach, setPassword, checkPassword,
    park, resume, parkChanged, resumeChanged, lock, seal, unseal
  });
})();
