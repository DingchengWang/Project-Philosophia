// Source coordinates refer to immutable lines. Never merge their fields separately.
(() => {
  'use strict';

  const labels = {tasks: '事项', refs: '资料', daily: '日评', weekly: '周评'};
  const disputed = Symbol('disputed');
  function group(rows, key) {
    const groups = new Map();
    for (const row of rows || []) {
      const id = key(row);
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(row);
    }
    return groups;
  }
  const keys = maps => [...new Set(maps.flatMap(map => [...map.keys()]))].sort();
  const byLine = (a, b) => a.line - b.line || a.end - b.end;

  function merge(path, b, l, r, {equal, clash, forced}) {
    function choose(before, left, right, force) {
      if (equal(left, right)) return left;
      if (!force && equal(before, right)) return left;
      if (!force && equal(before, left)) return right;
      return disputed;
    }

    // A range has no stable ID after an edit. If both devices removed the
    // same range but supplied different replacements, ask about this month.
    // Otherwise concurrent additions and independent removals can coexist.
    function ranges(rows) {
      const maps = rows.map(list => group(list, row => row.line + ':' + row.end));
      const [before, left, right] = maps, ids = keys(maps);
      const removed = ids.some(id => before.has(id) && !left.has(id) && !right.has(id));
      if (removed && ids.some(id => !before.has(id) && left.has(id) !== right.has(id))) return disputed;
      const out = [];
      for (const id of ids) {
        const selected = choose(...maps.map(map => map.get(id)));
        if (selected === disputed) return disputed;
        if (selected) out.push(...selected);
      }
      return out;
    }

    function multiple(lists) {
      const p = [...path, 'origins'];
      if (equal(lists[1], lists[2])) return lists[1];
      if (forced(p)) return clash(p, ...lists, '资料 · 原文位置');
      const maps = lists.map(list => group(list, row => row.month));
      const months = keys(maps);
      // Keep the exact order of a one-sided change unless a prior decision
      // is pending inside it, even if one side reverted to the ancestor.
      const direct = choose(...lists, months.some(month => forced([...p, month])));
      if (direct !== disputed) return direct;
      const out = [];
      for (const month of months) {
        const key = [...p, month], locked = forced(key);
        const rows = maps.map(map => map.get(month));
        let selected = choose(...rows, locked);
        if (selected === disputed && !locked) selected = ranges(rows);
        if (selected === disputed) selected = clash(key, ...rows, '资料 · ' + month + ' 原文位置');
        if (selected) out.push(...selected.slice().sort(byLine));
      }
      return out.length || (lists[1] && lists[2]) ? out : undefined;
    }

    const out = {}, key = [...path, 'origin'];
    const coordinates = [b?.origin, l?.origin, r?.origin];
    const single = choose(...coordinates, forced(key));
    const origin = single === disputed ? clash(key, ...coordinates, labels[path[0]] + ' · 原文位置') : single;
    if (origin !== undefined) out.origin = origin;
    if (path[0] === 'refs') {
      const origins = multiple([b?.origins, l?.origins, r?.origins]);
      if (origins !== undefined) out.origins = origins;
    }
    return out;
  }

  globalThis.PhiMergeProvenance = Object.freeze({merge});
})();
