// Only authenticated ciphertext travels here. Keys stay in the encrypted board.
(() => {
  'use strict';

  const limit = 64 * 1024 * 1024;
  const overhead = 12 + 16; // IV and GCM tag
  const messages = {
    aborted: '附件操作已取消。',
    archive_files_invalid: '附件清单与内容不符，或附件未通过验证。',
    archive_files_limit: '附件原始大小合计超过 64 MiB，无法处理此备份。',
    archive_files_missing: '未能读齐全部附件。请检查连接和附件可用性后重试。',
    archive_files_conflict: '本机已有同一标识的附件，内容无法核对，已保留原文件。请检查备份来源。',
    archive_files_store: '附件未能全部保存到本机。请检查剩余空间后重试。'
  };

  function fail(code = 'archive_files_invalid') {
    throw Object.assign(new Error(messages[code]), {code});
  }
  function active(signal) {
    if (signal?.aborted) fail('aborted');
  }
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
    [null, Object.prototype].includes(Object.getPrototypeOf(value));

  // Capture all metadata before yielding so each operation sees one manifest.
  function manifest(state) {
    if (!record(state)) fail();
    if (!Object.hasOwn(state, 'files')) return [];
    try { PhiFilesMeta.validate(state); }
    catch { fail(); }
    const files = Object.values(state.files);
    if (files.reduce((sum, file) => sum + file.size, 0) > limit) fail('archive_files_limit');
    return files.map(file => ({...file, links: {...file.links}}));
  }

  // Use full Base64 quanta so only the last chunk can contain padding.
  const chunk = 3 * 4096, encodedChunk = 4 * 4096;
  function encode(bytes) {
    const parts = [];
    for (let i = 0; i < bytes.length; i += chunk) {
      parts.push(btoa(String.fromCharCode(...bytes.subarray(i, i + chunk))));
    }
    return parts.join('');
  }
  function decode({meta, text}) {
    const bytes = new Uint8Array(meta.size + overhead);
    for (let i = 0, j = 0; i < text.length; i += encodedChunk, j += chunk) {
      const part = text.slice(i, i + encodedChunk);
      let raw;
      try { raw = atob(part); }
      catch { fail(); }
      if (raw.length !== Math.min(chunk, bytes.length - j) || btoa(raw) !== part) fail();
      for (let k = 0; k < raw.length; k++) bytes[j + k] = raw.charCodeAt(k);
    }
    return bytes;
  }

  async function collect(state, transport, signal, {memory = false} = {}) {
    active(signal);
    const blobs = {};
    for (const meta of manifest(state)) {
      let bytes;
      try {
        // cipher authenticates both local and remotely fetched files.
        bytes = await PhiFiles.cipher(meta, transport, signal, {memory});
      } catch (error) {
        active(signal);
        if (error?.code === 'integrity') fail();
        fail('archive_files_missing');
      }
      active(signal);
      if (bytes == null) fail('archive_files_missing');
      if (!(bytes instanceof Uint8Array) || bytes.length !== meta.size + overhead) fail();
      blobs[meta.id] = encode(bytes);
    }
    return blobs;
  }

  async function checked(state, blobs, signal) {
    active(signal);
    const files = manifest(state);
    if (!record(blobs) || Reflect.ownKeys(blobs).length !== files.length) fail();
    const entries = files.map(meta => {
      const field = Object.getOwnPropertyDescriptor(blobs, meta.id);
      if (!field?.enumerable || typeof field.value !== 'string' ||
          field.value.length !== 4 * Math.ceil((meta.size + overhead) / 3)) fail();
      return {meta, text: field.value};
    });
    for (const entry of entries) {
      const bytes = decode(entry);
      let ok;
      try { ok = await PhiFiles.verify(entry.meta, bytes); }
      catch { active(signal); fail(); }
      active(signal);
      if (ok !== true) fail();
    }
    return entries;
  }

  async function verify(state, blobs, signal) {
    await checked(state, blobs, signal);
    active(signal);
    return true;
  }

  async function checkLocal(entries, signal, memory) {
    // Check only the requested IDs, including cached files absent from the live
    // board. No transport means a local miss cannot fetch or cache anything.
    for (const {meta} of entries) {
      try { await PhiFiles.cipher(meta, null, signal, {memory}); }
      catch (error) {
        active(signal);
        if (error?.code === 'integrity') fail('archive_files_conflict');
        if (error?.code !== 'file_missing') fail('archive_files_store');
      }
      active(signal);
    }
  }

  async function stage(state, blobs, signal, {memory = false} = {}) {
    // Authenticate the entire set before writing anything. Decode again one at
    // a time to avoid retaining a second copy of the whole archive in memory.
    const entries = await checked(state, blobs, signal);
    active(signal);
    if (entries.length > 1) await checkLocal(entries, signal, memory);
    // Atomic add is still needed if another tab writes after the preflight.
    for (const entry of entries) {
      active(signal);
      const bytes = decode(entry);
      try { await PhiFiles.restore(entry.meta, bytes, {memory, signal, preserve: true}); }
      catch (error) {
        active(signal);
        if (error?.code === 'file_conflict') fail('archive_files_conflict');
        fail('archive_files_store');
      }
      active(signal);
    }
    return true;
  }

  globalThis.PhiArchiveFiles = Object.freeze({collect, verify, stage});
})();
