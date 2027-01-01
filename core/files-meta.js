// File metadata lives in the encrypted snapshot. No storage or network access.
(() => {
  'use strict';

  const limit = 20 * 1024 * 1024;
  const fields = ['id', 'key', 'hash', 'size', 'name', 'type', 'added', 'links'];
  const kinds = new Set(['tasks', 'refs', 'projects']);
  const forbidden = new Set(['__proto__', 'prototype', 'constructor']);
  const plain = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
    [null, Object.prototype].includes(Object.getPrototypeOf(value));
  const text = value => typeof value === 'string';

  function requireValid(ok) {
    if (!ok) throw new Error('附件信息格式无效。');
  }

  function field(object, key) {
    const descriptor = Object.getOwnPropertyDescriptor(object, key);
    requireValid(descriptor?.enumerable && Object.hasOwn(descriptor, 'value'));
    return descriptor.value;
  }

  function utf8Size(char) {
    const code = char.codePointAt(0);
    return code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4;
  }

  function name(raw) {
    if (!text(raw)) return '附件';
    let base = raw.slice(Math.max(raw.lastIndexOf('/'), raw.lastIndexOf('\\')) + 1)
      .replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u2028-\u202e\u2060\u2066-\u2069\ud800-\udfff]/gu, '')
      .replace(/[<>:"|?*]/g, '_').replace(/^[.\s]+/, '');
    let end = base.length;
    while (end && /[.\s]/.test(base[end - 1])) end--;
    base = base.slice(0, end);
    if (!base) return '附件';

    // Keep ordinary extensions and whole Unicode characters within 120 UTF-16
    // units and 240 UTF-8 bytes, including the extension.
    const suffix = base.match(/\.[^.\s]{1,16}$/u)?.[0] || '';
    let stem = '', bytes = 0;
    for (const char of suffix) bytes += utf8Size(char);
    for (const char of base.slice(0, base.length - suffix.length)) {
      bytes += utf8Size(char);
      if (stem.length + char.length + suffix.length > 120 || bytes > 240) break;
      stem += char;
    }
    // Truncation itself can expose a reserved device name. The prefix makes
    // the second pass safe and counts towards the same filename limits.
    const result = (stem + suffix).replace(/[.\s]+$/, '');
    return /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])\s*(?:\.|$)/i.test(result)
      ? name('_' + result) : result;
  }

  function type(raw) {
    const value = text(raw) && !/[\r\n\0]/.test(raw) ? raw.split(';', 1)[0].trim().toLowerCase() : '';
    return /^[a-z0-9][a-z0-9!#$&^_.+-]{0,126}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,126}$/.test(value)
      ? value : 'application/octet-stream';
  }

  function validTarget(kind, id) {
    return kinds.has(kind) && text(id) && id.trim() !== '' && !forbidden.has(id);
  }

  function check(meta) {
    requireValid(plain(meta) && Reflect.ownKeys(meta).length === fields.length);
    for (const key of fields) field(meta, key);
    requireValid(text(meta.id) && /^[a-f0-9]{32}$/.test(meta.id));
    // Exactly 32 bytes in standard Base64. The last sextet has two zero pad bits.
    requireValid(text(meta.key) && /^[A-Za-z0-9+/]{42}[AEIMQUYcgkosw048]=$/.test(meta.key));
    requireValid(text(meta.hash) && /^[a-f0-9]{64}$/.test(meta.hash));
    requireValid(Number.isSafeInteger(meta.size) && meta.size >= 0 && meta.size <= limit);
    requireValid(Number.isSafeInteger(meta.added) && meta.added >= 0);
    requireValid(text(meta.name) && meta.name.length <= 120 && name(meta.name) === meta.name);
    requireValid(text(meta.type) && meta.type.length <= 255 && type(meta.type) === meta.type);
    requireValid(plain(meta.links));
    // Existing IDs can contain colons. Deleting an item need not delete its files.
    for (const key of Reflect.ownKeys(meta.links)) {
      requireValid(text(key) && field(meta.links, key) === true);
      const split = key.indexOf(':');
      requireValid(split > 0 && validTarget(key.slice(0, split), key.slice(split + 1)));
    }
    return meta;
  }

  function validate(state) {
    requireValid(plain(state));
    if (Object.hasOwn(state, 'files')) {
      const files = field(state, 'files');
      requireValid(plain(files));
      for (const id of Reflect.ownKeys(files)) {
        requireValid(text(id) && check(field(files, id)).id === id);
      }
    }
    return state;
  }

  function linked(meta, kind, id) {
    if (!validTarget(kind, id) || !plain(meta)) return false;
    const links = Object.getOwnPropertyDescriptor(meta, 'links')?.value;
    return plain(links) && Object.getOwnPropertyDescriptor(links, kind + ':' + id)?.value === true;
  }

  function link(meta, kind, id) {
    if (!validTarget(kind, id) || linked(meta, kind, id)) return false;
    requireValid(plain(meta));
    const links = field(meta, 'links'), key = kind + ':' + id;
    requireValid(plain(links) && !Object.hasOwn(links, key));
    links[key] = true;
    return true;
  }

  function unlink(meta, kind, id) {
    if (!linked(meta, kind, id)) return false;
    return delete meta.links[kind + ':' + id];
  }

  // Keep source offsets zero-based for navigation. Only the label displays
  // one-based line numbers, without reading or copying source text.
  function origins(state, id) {
    const rows = [];
    for (const [month, source] of Object.entries(state.sources || {})) {
      for (const {file, line, label: assetLabel} of source.assets) {
        if (file !== id) continue;
        let section;
        for (const item of source.sections) {
          if (item.line <= line && (!section || item.line >= section.line)) section = item;
        }
        const label = [month, '第 ' + (line + 1) + ' 行', section?.label, assetLabel].filter(Boolean).join(' · ');
        rows.push({month, line, label});
      }
    }
    return rows.sort((a, b) => a.month.localeCompare(b.month) || a.line - b.line);
  }

  // Companion data belongs with the original line. A single ordinary use or
  // an explicit record link makes the same file visible in the library.
  function sourceOnly(state, id) {
    if (Object.keys(state.files?.[id]?.links || {}).length) return false;
    let matched = false;
    for (const source of Object.values(state.sources || {})) {
      for (const asset of source.assets) {
        if (asset.file !== id) continue;
        if (asset.role !== 'glyph-data' && asset.role !== 'original') return false;
        matched = true;
      }
    }
    return matched;
  }

  function removable(state, id) {
    if (!state.files || !Object.hasOwn(state.files, id)) return false;
    return !Object.keys(state.files[id].links).length && !origins(state, id).length;
  }

  globalThis.PhiFilesMeta = Object.freeze({validate, check, linked, link, unlink, origins, sourceOnly, removable, name, type, limit});
})();
