// The vault authenticates a v1 schedule. Its temporary archive3 field belongs
// only to the encrypted backup, never to the restored schedule or sync state.
(() => {
  'use strict';

  const roots = new Set(['version', 'tasks', 'projects', 'refs', 'daily', 'weekly', 'rules', 'settings',
    'files', 'categories', 'templates', 'series', 'reflections']);
  const envelopeFields = ['format', 'version', 'cipher', 'kdf', 'iterations', 'salt', 'iv', 'ciphertext'];
  const format = 'philosophia-backup';
  const maxBytes = 128 * 1024 * 1024;
  const messages = {
    archive_sample_only: '本阶段仅支持示例资料库。',
    archive_unknown: '备份包含不支持的字段、版本或本机私有信息。',
    archive_files_limit: '加密备份文件不能超过 128 MiB。',
    INVALID: '备份内容或格式无效。',
    aborted: '备份操作已取消。'
  };
  function fail(code = 'archive_unknown') {
    throw Object.assign(new Error(messages[code]), {code});
  }
  function active(signal) {
    if (signal?.aborted) fail('aborted');
  }
  function exact(value, fields) {
    if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value)) ||
        Reflect.ownKeys(value).length !== fields.length) fail();
    for (const key of fields) {
      const field = Object.getOwnPropertyDescriptor(value, key);
      if (!field?.enumerable || !Object.hasOwn(field, 'value')) fail();
    }
  }
  function checkEnvelope(value) {
    exact(value, envelopeFields);
    // A valid v1 envelope is entirely ASCII. Measure the small header without
    // creating another full copy of the ciphertext on mobile devices.
    const {ciphertext, ...header} = value;
    if (typeof ciphertext !== 'string' || Object.values(header).some(field =>
      !(typeof field === 'string' && field.length <= 64) && !Number.isFinite(field))) fail('INVALID');
    if (ciphertext.length + JSON.stringify({...header, ciphertext: ''}).length > maxBytes) fail('archive_files_limit');
  }
  function parse(text) {
    if (typeof text !== 'string') fail('INVALID');
    if (text.length > maxBytes) fail('archive_files_limit');
    // All eight v1 values are scalars and none contains a colon. Count before
    // JSON.parse, which silently drops earlier occurrences of duplicate keys.
    let index = -1;
    for (let n = 0; n < envelopeFields.length; n++) {
      index = text.indexOf(':', index + 1);
      if (index < 0) fail();
    }
    if (text.indexOf(':', index + 1) >= 0 || /[^\x00-\x7f]/.test(text)) fail();
    let envelope;
    try { envelope = JSON.parse(text); }
    catch { fail('INVALID'); }
    checkEnvelope(envelope);
    return envelope;
  }

  // v1 deliberately preserves nested extension fields. Reject misplaced local
  // and pairing data there too. File records have their own exact schema with
  // the only permitted key field, files[id].key.
  const privateFields = new Set([
    'cloud', 'access', 'base', 'rev', 'sha', 'etag', 'confirmedat', 'writer', 'receipts', 'intent', 'priorintents',
    'observed', 'nextat', 'review', 'pair', 'pairing', 'pairfile', 'paircode', 'pairingfile', 'pairingcode',
    'auth', 'authorization', 'pass', 'passwd', 'passphrase', 'key', 'apikey', 'device', 'devicekey',
    'boardkey', 'cloudkey', 'sync', 'synckey', 'deviceid', 'sessionid', 'vault', 'parked', 'draft', 'drafts',
    'iv', 'salt', 'kdf', 'ciphertext', 'archive3'
  ]);
  // A field such as refs[i].checklist.review is a user record with an ID,
  // not the similarly named local sync field. Only the direct keys of these
  // schema-validated maps are IDs. Still check the entire nested record.
  function idMaps(state) {
    const maps = new Set([state.categories, state.templates, state.series, state.reflections]);
    for (const row of state.refs) maps.add(row.checklist);
    for (const row of state.tasks) maps.add(row.followLog);
    for (const row of state.projects) {
      maps.add(row.stages);
      maps.add(row.milestones);
    }
    return maps;
  }
  function checkExtensions(value, maps) {
    if (typeof value === 'string' && /github_pat_|gh[pousr]_[A-Za-z0-9]{36}/i.test(value)) fail();
    if (!value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      const name = key.toLowerCase().replace(/[\s_.-]/g, '');
      const recordId = maps.has(value) && child && typeof child === 'object' && !Array.isArray(child);
      if (!recordId && (privateFields.has(name) || /(?:token|secret|password|credentials?|privatekey|session)$/.test(name) ||
          /^(?:cloud|session|pairing|vault|sync)(?:meta|metadata|access|data|state|key)$/.test(name))) fail();
      checkExtensions(child, maps);
    }
  }
  function validate(state) {
    // Validate plain JSON data before walking it or taking a snapshot.
    try { PhiSchema.validate(state); }
    catch { fail('INVALID'); }
    if (!Object.hasOwn(state.settings, 'sample') || state.settings.sample !== true) fail('archive_sample_only');
    const maps = idMaps(state);
    for (const [key, value] of Object.entries(state)) {
      if (!roots.has(key)) fail();
      if (key === 'files') {
        try { PhiFilesMeta.validate(state); }
        catch { fail('INVALID'); }
      } else checkExtensions(value, maps);
    }
  }

  async function seal(state, password, {includeFiles = false, transport, signal, memory = false} = {}) {
    active(signal);
    if (typeof password !== 'string' || !password || typeof includeFiles !== 'boolean') fail('INVALID');
    validate(state);
    // Collect against a single revision even if the editor changes during I/O.
    const snapshot = structuredClone(state);
    const created = new Date().toISOString();
    const blobs = includeFiles ? await PhiArchiveFiles.collect(snapshot, transport, signal, {memory}) : null;
    active(signal);
    snapshot.archive3 = {format, version: 1, created, blobs};
    const envelope = await PhiVault.seal(snapshot, password);
    active(signal);
    checkEnvelope(envelope);
    return envelope;
  }

  async function open(envelope, password, signal) {
    active(signal);
    checkEnvelope(envelope);
    const payload = await PhiVault.unseal({...envelope}, password);
    active(signal);
    const legacy = !Object.hasOwn(payload, 'archive3');
    const {archive3, ...state} = payload;
    validate(state);
    if (legacy) return {state, blobs: null, legacy, created: ''};
    exact(archive3, ['format', 'version', 'created', 'blobs']);
    const {created, blobs} = archive3;
    if (archive3.format !== format || archive3.version !== 1 || typeof created !== 'string' ||
        !Number.isFinite(Date.parse(created)) || new Date(created).toISOString() !== created) fail();
    if (blobs !== null) await PhiArchiveFiles.verify(state, blobs, signal);
    active(signal);
    return {state, blobs, legacy, created};
  }

  globalThis.PhiArchive3 = Object.freeze({seal, open, parse, maxBytes});
})();
