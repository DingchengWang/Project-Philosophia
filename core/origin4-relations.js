(() => {
  'use strict';
  const PhiOrigin4 = globalThis.PhiOrigin4 ??= {};

  function source(state, month) {
    if (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return;
    const entry = state?.sources?.[month];
    if (Array.isArray(entry?.lines)) return entry;
  }

  function locations(state, row) {
    const result = [], seen = new Set();
    const others = Array.isArray(row?.origins) ? row.origins : [];
    for (const origin of [row?.origin, ...others]) {
      if (!origin) continue;
      const {month, line, end} = origin;
      const entry = source(state, month);
      if (!entry || !Number.isInteger(line) || !Number.isInteger(end) ||
          line < 0 || end <= line || end > entry.lines.length) continue;
      const key = month + ':' + line + ':' + end;
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({month, line, end});
    }
    return result;
  }

  function relations(state, month) {
    const entry = source(state, month), byLine = new Map();
    if (!entry) return byLine;
    const seen = new Set();
    function add(line, relation) {
      if (!byLine.has(line)) byLine.set(line, []);
      byLine.get(line).push(relation);
    }
    // Use the original range's first line even after rescheduling or archiving.
    function attach(row, kind, id, label) {
      for (const origin of locations(state, row)) {
        if (origin.month !== month) continue;
        const key = origin.line + ':' + kind + ':' + id;
        if (seen.has(key)) continue;
        seen.add(key);
        add(origin.line, {kind, id, label});
      }
    }
    for (const row of state.tasks || []) attach(row, 'task', row.id, row.title);
    for (const row of state.refs || []) attach(row, 'ref', row.id, row.title || '无标题资料');
    for (const kind of ['daily', 'weekly']) {
      for (const [date, row] of Object.entries(state[kind] || {})) {
        attach(row, kind, date, date + (kind === 'daily' ? ' 日评' : ' 周评'));
      }
    }
    // Multiple placements may share one file, even within the same line.
    for (const {line, file, label, role, offset} of entry.assets || []) {
      if (!Number.isInteger(line) || line < 0 || line >= entry.lines.length) continue;
      if (!state.files || !Object.hasOwn(state.files, file)) continue;
      add(line, {kind: 'file', id: file, label: label || state.files[file].name, role, offset});
    }
    return byLine;
  }

  Object.assign(PhiOrigin4, {locations, relations});
})();
