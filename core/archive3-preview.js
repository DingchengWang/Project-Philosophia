// Compare two validated snapshots locally. Only counts, fixed labels and
// the candidate's calendar span may leave this module.
(() => {
  'use strict';

  const lists = {tasks: '事项', projects: '项目', refs: '资料'};
  const maps = {
    daily: '日评', weekly: '周评', series: '重复规则', categories: '分类',
    templates: '模板', reflections: '回顾', sources: '月度原文', files: '附件', settings: '设置'
  };
  const known = new Set(['version', 'rules', ...Object.keys(lists), ...Object.keys(maps)]);

  function equal(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && equal(a[k], b[k]));
  }

  function delta(label, a, b, ordered = false) {
    // Compare positions only among surviving IDs. An insertion at the front
    // does not move every existing record in the change summary.
    const common = ordered && [...a.keys()].filter(id => b.has(id));
    let kept = 0, changed = 0;
    for (const [id, value] of b) {
      if (!a.has(id)) continue;
      if ((ordered && common[kept] !== id) || !equal(a.get(id), value)) changed++;
      kept++;
    }
    return {label, before: a.size, after: b.size, added: b.size - kept, changed, removed: a.size - kept};
  }

  function rulesIndex({term, project, phase, counts, overrides = {}, ...extensions}) {
    const index = new Map();
    // Equal start dates can occur in one series. Their saved order decides
    // which rule takes precedence, so retain each occurrence separately.
    [term, project, phase, ...counts].forEach((series, i) => {
      const seen = new Map();
      for (const row of series) {
        const n = seen.get(row.from) || 0;
        index.set(i + ':' + row.from + ':' + n, row);
        seen.set(row.from, n + 1);
      }
    });
    for (const day of Object.keys(overrides).sort()) index.set('day:' + day, overrides[day]);
    for (const key of Object.keys(extensions).sort()) index.set('extra:' + key, extensions[key]);
    return index;
  }

  function rangeOf(state) {
    let first = '', last = '';
    function include(iso) {
      if (!globalThis.PhiDate.isDate(iso)) return;
      if (!first || iso < first) first = iso;
      if (iso > last) last = iso;
    }
    for (const task of state.tasks) {
      include(task.date);
      include(task.due?.slice(0, 10));
      include(task.followDate);
      include(task.completedOn);
      for (const day of Object.keys(task.workLog || {})) include(day);
      for (const entry of Object.values(task.followLog || {})) {
        include(entry.date);
        include(entry.next);
      }
    }
    for (const day of Object.keys(state.daily)) include(day);
    for (const monday of Object.keys(state.weekly)) {
      include(monday);
      include(globalThis.PhiDate.add(monday, 6));
    }
    for (const review of Object.values(state.reflections || {})) {
      include(review.start);
      include(review.end);
    }
    for (const source of Object.values(state.sources || {})) {
      include(source.first);
      include(source.last);
    }
    if (!first) return '无日期记录';
    // Weeks at the calendar boundaries can start in 1900 or end in 2200.
    if (first < '1901-01-01') first = '1901-01-01';
    if (last > '2199-12-31') last = '2199-12-31';
    return first === last ? first : first + ' 至 ' + last;
  }

  function compare(current, candidate) {
    const rows = [];
    function group(label, index, ordered) {
      const row = delta(label, index(current), index(candidate), ordered);
      if (row.before || row.after) rows.push(row);
    }
    for (const [key, label] of Object.entries(lists)) {
      group(label, s => new Map(s[key].map(item => [item.id, item])), true);
    }
    for (const [key, label] of Object.entries(maps)) {
      group(label, s => new Map(Object.entries(s[key] || {})));
    }
    group('日历规则', s => rulesIndex(s.rules), true);
    group('其他资料', s => new Map(Object.entries(s).filter(([key]) => !known.has(key))));
    // Absent and empty optional collections both contain zero records.
    const identical = rows.every(row => !row.added && !row.changed && !row.removed);
    return {rows, range: rangeOf(candidate), identical};
  }

  globalThis.PhiArchivePreview = Object.freeze({compare});
})();
