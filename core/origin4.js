// PhiSchema checks the plain JSON tree and attachment metadata first.
(() => {
  'use strict';

  const colors = new Set(['none', 'blue', 'purple', 'pink', 'orange', 'mint']);
  const roles = new Set(['image', 'glyph', 'glyph-data', 'table', 'original']);
  const kinds = new Set(['source', 'computed', 'unavailable']);
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
    [null, Object.prototype].includes(Object.getPrototypeOf(value));
  const text = value => typeof value === 'string';
  const index = (n, length) => Number.isInteger(n) && n >= 0 && n < length;
  const span = (start, end, length) => index(start, length) && Number.isInteger(end) &&
    start < end && end <= length;

  function check(ok, message) {
    if (!ok) throw new Error(message);
  }

  // The renderer slices UTF-16 strings. A style change cannot split a surrogate pair.
  function boundary(line, at) {
    const left = line.charCodeAt(at - 1), right = line.charCodeAt(at);
    return !(left >= 0xd800 && left <= 0xdbff && right >= 0xdc00 && right <= 0xdfff);
  }

  function inlineSpan(lines, line, start, end) {
    return index(line, lines.length) && span(start, end, lines[line].length) &&
      boundary(lines[line], start) && boundary(lines[line], end);
  }

  function safeLink(href) {
    // Check the spelling before URL can normalize slashes, whitespace or a missing host.
    if (!text(href) || /[\s\\]/.test(href) || !/^(?:https?:\/\/|mailto:|tel:)[^/?#]/i.test(href)) return false;
    try {
      if (/[\p{Cc}\p{Cf}]/u.test(decodeURI(href))) return false;
      const url = new URL(href);
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        return !!url.hostname && !url.username && !url.password && !/^https?:\/\/[^/?#]*@/i.test(href);
      }
      const target = decodeURIComponent(url.pathname);
      if (url.protocol === 'mailto:') {
        return target.split(',').every(address => /^[^@\s:/]+@[^@\s:/]+$/.test(address));
      }
      return url.protocol === 'tel:' && /^\+?[\d(][\d(). *-]*(?:;.*)?$/.test(target) && /\d/.test(target);
    } catch {
      return false;
    }
  }

  function checkRuns(lines, runs) {
    check(Array.isArray(runs), '原文的格式列表无效。');
    let lastLine = -1, lastEnd = 0;
    for (const run of runs) {
      check(Array.isArray(run) && run.length === 5, '原文的格式记录无效。');
      const [line, start, end, color, flags] = run;
      check(inlineSpan(lines, line, start, end), '原文的格式范围无效。');
      check(line > lastLine || (line === lastLine && start >= lastEnd), '原文的格式范围重叠或顺序有误。');
      check(colors.has(color) && index(flags, 32) && (color !== 'none' || flags !== 0),
        '原文的颜色或样式标记无效。');
      lastLine = line;
      lastEnd = end;
    }
  }

  function positioned(item, lines) {
    if (!record(item) || !index(item.line, lines.length)) return false;
    if (!Object.hasOwn(item, 'offset')) return true;
    const line = lines[item.line];
    return index(item.offset, line.length) && line[item.offset] === '\ufffc';
  }

  function checkSource(month, source, files) {
    check(/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month) && record(source) && text(source.title),
      '原文的月份或标题无效。');
    const {first, last, lines, runs, sections, assets, digest} = source;
    check(PhiDate.isDate(first) && PhiDate.isDate(last) && first <= last, '原文的起止日期无效。');
    check(Array.isArray(lines) && lines.length > 0, '原文行列表无效。');
    for (const line of lines) check(text(line) && !/[\r\n]/.test(line), '原文行包含换行符或格式有误。');
    check(text(digest) && /^[a-f0-9]{64}$/i.test(digest), '原文的校验值格式无效。');
    checkRuns(lines, runs);
    check(Array.isArray(sections), '原文的章节列表无效。');
    for (const section of sections) {
      check(record(section) && text(section.label) && index(section.line, lines.length),
        '原文的章节名称或行号无效。');
    }
    check(Array.isArray(assets), '原文的附件列表无效。');
    for (const asset of assets) {
      check(positioned(asset, lines) && text(asset.file) &&
        /^[a-f0-9]{32}$/.test(asset.file) && record(files) && Object.hasOwn(files, asset.file),
        '原文的附件位置无效或附件不存在。');
      check((!Object.hasOwn(asset, 'role') || roles.has(asset.role)) &&
        (!Object.hasOwn(asset, 'label') || text(asset.label)), '原文的附件用途或名称无效。');
    }
    if (Object.hasOwn(source, 'tables')) {
      check(Array.isArray(source.tables), '原文的表格列表无效。');
      for (const table of source.tables) {
        check(positioned(table, lines) && Array.isArray(table.rows) &&
          table.rows.every(row => Array.isArray(row) && row.every(text)), '原文的表格位置或内容无效。');
      }
    }
    if (Object.hasOwn(source, 'calculations')) {
      check(Array.isArray(source.calculations), '原文的计算结果列表无效。');
      const occupied = new Set();
      for (const item of source.calculations) {
        check(positioned(item, lines) && Object.hasOwn(item, 'offset') &&
          text(item.value) && kinds.has(item.kind), '原文的计算位置或结果无效。');
        const key = item.line + ':' + item.offset;
        check(!occupied.has(key), '原文的计算结果位置重复。');
        occupied.add(key);
      }
    }
    if (Object.hasOwn(source, 'links')) {
      check(Array.isArray(source.links), '原文的链接列表无效。');
      for (const link of source.links) {
        check(record(link) && inlineSpan(lines, link.line, link.start, link.end) &&
          safeLink(link.href), '原文的链接范围或地址无效。');
      }
    }
  }

  function checkOrigin(origin, sources) {
    check(record(origin) && text(origin.month) && Object.hasOwn(sources, origin.month) &&
      span(origin.line, origin.end, sources[origin.month].lines.length), '记录关联的原文月份或行号无效。');
  }

  function validate(state) {
    check(record(state), '原文资料格式无效。');
    const sources = Object.hasOwn(state, 'sources') ? state.sources : {};
    check(record(sources), '原文月份列表无效。');
    for (const [month, source] of Object.entries(sources)) checkSource(month, source, state.files);
    // Editable records may be removed or rescheduled without changing the source.
    for (const kind of ['tasks', 'refs', 'daily', 'weekly']) {
      if (!Object.hasOwn(state, kind)) continue;
      const rows = state[kind];
      const list = kind === 'tasks' || kind === 'refs';
      check(list ? Array.isArray(rows) : record(rows), '原文关联列表无效。');
      for (const row of list ? rows : Object.values(rows)) {
        check(record(row), '原文关联记录无效。');
        if (Object.hasOwn(row, 'origin')) checkOrigin(row.origin, sources);
        if (Object.hasOwn(row, 'origins')) {
          check(kind === 'refs' && Array.isArray(row.origins), '资料关联的原文列表无效。');
          for (const origin of row.origins) checkOrigin(origin, sources);
        }
      }
    }
    return state;
  }

  // Verify the original text once per month without normalizing whitespace or Unicode.
  async function verifyDigests(state) {
    check(record(state), '原文资料格式无效。');
    if (!Object.hasOwn(state, 'sources')) return state;
    check(record(state.sources), '原文月份列表无效。');
    for (const source of Object.values(state.sources)) {
      check(record(source) && Array.isArray(source.lines) && source.lines.every(text) &&
        text(source.digest), '原文或校验值格式无效。');
      let hash;
      try {
        const bytes = new TextEncoder().encode(source.lines.join('\n'));
        hash = await crypto.subtle.digest('SHA-256', bytes);
      } catch {
        throw new Error('无法计算原文的校验值。');
      }
      const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
      check(hex === source.digest.toLowerCase(), '原文与保存的校验值不符。');
    }
    return state;
  }

  globalThis.PhiOrigin4 = {validate, verifyDigests, safeLink};
})();
