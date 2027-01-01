(() => {
  'use strict';

  const fold = (value = '') => value.normalize('NFKC').toLowerCase();
  const titles = new Intl.Collator('zh-CN', {numeric: true, sensitivity: 'base'});
  const reserved = new Set(['__proto__', 'prototype', 'constructor']);
  const text = value => typeof value === 'string';
  const id = value => text(value) && value.trim() !== '' && !reserved.has(value);
  const link = (row, key) => !Object.hasOwn(row, key) || row[key] === '' || id(row[key]);
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

  function check(ok) {
    if (!ok) throw new Error('资料的标签、关联、归档状态、预览设置或清单格式无效。');
  }

  function validate(state) {
    check(Array.isArray(state?.refs));
    for (const r of state.refs) {
      check(record(r) && link(r, 'project'));
      if (Object.hasOwn(r, 'tags')) check(Array.isArray(r.tags) && r.tags.every(text));
      if (Object.hasOwn(r, 'tasks')) check(Array.isArray(r.tasks) && r.tasks.every(id));
      if (Object.hasOwn(r, 'archived')) check(typeof r.archived === 'boolean');
      if (Object.hasOwn(r, 'hidePreview')) check(typeof r.hidePreview === 'boolean');
      if (!Object.hasOwn(r, 'checklist')) continue;
      check(record(r.checklist));
      for (const [key, row] of Object.entries(r.checklist)) {
        check(id(key) && record(row) && text(row.text) && row.text.trim() &&
          typeof row.done === 'boolean' && Number.isSafeInteger(row.order) && row.order >= 0 &&
          link(row, 'task'));
      }
    }
    return state;
  }

  // Readers display the first ten characters as the local day of the edit.
  function updated(now = new Date()) {
    const minutes = -now.getTimezoneOffset(), offset = Math.abs(minutes);
    const pad = n => String(n).padStart(2, '0');
    const local = new Date(now.getTime() + minutes * 60000).toISOString().slice(0, -1);
    return local + (minutes < 0 ? '-' : '+') + pad(Math.floor(offset / 60)) + ':' + pad(offset % 60);
  }

  function items(r) {
    return Object.entries(r.checklist || {}).map(([id, row]) => ({...row, id}))
      .sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }

  function counts(r) {
    let done = 0, total = 0;
    for (const row of Object.values(r.checklist || {})) {
      total++;
      if (row.done) done++;
    }
    return {done, total};
  }

  function tags(input = '') {
    const result = new Map();
    for (const part of input.split(/[,，\r\n]/)) {
      const tag = part.trim(), key = fold(tag);
      if (key && !result.has(key)) result.set(key, tag);
    }
    return [...result.values()];
  }

  // A reference may recur in several months or at distinct places in one
  // month. Keep the stored primary range and import order untouched.
  function origins(r) {
    const ranges = new Map();
    for (const origin of [r.origin, ...(r.origins || [])]) {
      if (!origin) continue;
      const {month, line, end} = origin;
      ranges.set(month + ':' + line + ':' + end, {month, line, end});
    }
    return [...ranges.values()].sort((a, b) =>
      a.month.localeCompare(b.month) || a.line - b.line || a.end - b.end);
  }

  // Editing a reference changes updated, never the months it came from.
  function months(r) {
    if (!r.origins) return r.origin ? [r.origin.month] : [];
    return [...new Set(origins(r).map(origin => origin.month))];
  }

  // Open a recurring reference at the selected month, keeping the other
  // locations available without changing the stored primary location.
  function preferSource(row, month) {
    if (!month || row.origin?.month === month) return row;
    const origin = row.origins?.find(place => place.month === month);
    if (!origin) return row;
    const others = [row.origin, ...row.origins].filter(place => place && place !== origin);
    return {...row, origin, origins: others};
  }

  // Slice between heading lines so indentation, code blocks and line endings survive.
  function sections(body = '') {
    const result = [];
    let level = 0, title = '', start = 0, fence = 0;
    const lines = /^(?:(#{1,6}) | {0,3}(`{3,}))([^\r\n]*)(?:\r\n?|\n|$)/gm;
    for (const line of body.matchAll(lines)) {
      const [, hashes, ticks, rest] = line;
      if (ticks) {
        if (!fence && !rest.includes('`')) fence = ticks.length;
        else if (ticks.length >= fence && !rest.trim()) fence = 0;
      } else if (!fence && rest.trim()) {
        if (level || start < line.index) result.push({level, title, text: body.slice(start, line.index)});
        level = hashes.length;
        title = rest.trim();
        start = line.index + line[0].length;
      }
    }
    result.push({level, title, text: body.slice(start)});
    return result;
  }

  // Index linked names once per search. Nothing is retained between snapshots.
  function matcher(query, data = {}) {
    const terms = fold(query).split(/\s+/).filter(Boolean);
    if (!terms.length) return () => true;
    let projects, tasks;
    function taskName(id) {
      tasks ??= new Map((data.tasks || []).map(t => [t.id, t.title]));
      return tasks.get(id);
    }
    return r => {
      const fields = [r.title, r.category, r.body, ...(r.tags || [])];
      for (const month of months(r)) fields.push(month, data.sources?.[month]?.title);
      if (r.project) {
        projects ??= new Map((data.projects || []).map(p => [p.id, p.name]));
        fields.push(projects.get(r.project));
      }
      for (const id of r.tasks || []) fields.push(taskName(id));
      for (const row of Object.values(r.checklist || {})) {
        fields.push(row.text);
        if (row.task) fields.push(taskName(row.task));
      }
      const text = fold(fields.join('\n'));
      return terms.every(term => text.includes(term));
    };
  }

  function match(r, query, data = {}) {
    return matcher(query, data)(r);
  }

  function list(data, {category = null, archived = false, query, tag, project, month, pinned, unfinished, sort} = {}) {
    const hit = matcher(query, data), key = fold(tag).trim();
    const rows = (data.refs || []).filter(r =>
      !!r.archived === archived && (category === null || (r.category || '') === category) &&
      (!project || r.project === project) && (!pinned || r.starred) &&
      (!month || months(r).includes(month)) &&
      (!key || r.tags?.some(t => fold(t.trim()) === key)) &&
      (!unfinished || Object.values(r.checklist || {}).some(row => !row.done)) && hit(r));

    // Older records use a local calendar day. New timestamps may include an offset.
    const times = new Map();
    if (sort !== 'title') {
      for (const r of rows) {
        const stamp = r.updated?.length === 10 ? r.updated + 'T00:00:00' : r.updated;
        times.set(r, stamp ? Date.parse(stamp) : Number.MIN_SAFE_INTEGER);
      }
    }
    return rows.sort((a, b) => Number(!!b.starred) - Number(!!a.starred) ||
      (sort === 'title' ? titles.compare(a.title || '', b.title || '') : times.get(b) - times.get(a)));
  }

  globalThis.PhiLibrary3 = Object.freeze({validate, updated, items, counts, tags, origins, months, preferSource, sections, match, matcher, list});
})();
