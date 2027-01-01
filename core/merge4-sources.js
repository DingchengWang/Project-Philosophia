// Months carry the original text together with its layout, positions and
// immutable attachments. Resolve a month once, before merging editable rows.
(() => {
  'use strict';

  function summary(source) {
    if (!source) return;
    return {行数: source.lines.length, 格式记录: source.runs.length,
      章节: source.sections.length, 附件: source.assets.length, 表格: source.tables?.length || 0};
  }

  function prepare(states, {equal, sameFile, forced, clash}) {
    const [base, left, right] = states;
    const months = new Set(states.flatMap(s => Object.keys(s.sources || {})));
    const sources = {}, required = new Map(), changes = new Map(), collisions = new Set();
    for (const month of months) {
      const path = ['sources', month];
      const entry = state => state.sources?.[month];
      const [b, l, r] = states.map(entry);
      // The digest covers only lines, not layout or attachments. Even for
      // text, verify the actual values before accepting a claimed match.
      function same(a, z) {
        const x = entry(a), y = entry(z);
        return !!(x && y && x.digest === y.digest && equal(x, y) &&
          x.assets.every(({file}) => sameFile(a.files[file], z.files[file])));
      }

      const bound = new Set(r?.assets.map(a => a.file));
      const reused = l?.assets.filter(({file}) =>
        bound.has(file) && !sameFile(left.files[file], right.files[file]));
      for (const asset of reused || []) collisions.add(asset.file);
      let owner;
      if (same(left, right)) owner = left;
      else if (!l && !r) owner = base;
      else if (!l && same(base, right)) owner = right;
      else if (!r && same(base, left)) owner = left;
      else if (!reused?.length && !forced(path) && !forced(['sources'])) {
        // Absence in a snapshot cannot erase a previously imported month.
        if (!r) owner = left;
        else if (!l) owner = right;
        else if (same(base, right)) owner = left;
        else if (same(base, left)) owner = right;
      }
      if (!owner) {
        const local = summary(l || b), remote = summary(r || b);
        const selected = clash(path, summary(b), local, remote, month + ' · 原文与附件');
        owner = selected === remote ? right : left;
      }
      if (!entry(owner) && b) owner = base;
      const source = entry(owner);
      if (source) {
        sources[month] = source;
        for (const {file} of source.assets) {
          const original = owner.files[file];
          if (required.has(file) && !sameFile(required.get(file), original)) return null;
          required.set(file, original);
        }
      }
      if ((b && (!l || !r)) || [b, l, r].some(s => s && !equal(s.lines, source?.lines))) {
        changes.set(month, {source, owner: states.indexOf(owner)});
      }
    }

    // Only fill an absent original. When a device unlinked then deleted a
    // file, its old editable links stay deleted. New links merge as usual.
    const normalized = states.map(s => ({...s, sources}));
    function setFile(i, id, value) {
      const state = normalized[i];
      if (state.files === states[i].files) state.files = {...state.files};
      state.files[id] = value;
    }
    for (const [id, file] of required) {
      // An ID bound to competing originals is part of the month decision.
      // Never offer an independent file choice that would cross the two.
      if (collisions.has(id)) {
        for (const i of [0, 1, 2]) setFile(i, id, file);
        continue;
      }
      const [old, a, z] = states.map(s => s.files?.[id]);
      if ([old, a, z].some(other => other && !sameFile(other, file))) return null;
      if (!old) continue;
      for (const i of [1, 2]) if (!states[i].files?.[id]) {
        setFile(i, id, {...old, links: {}});
      }
    }
    if (changes.size) align(normalized, states, changes);
    return normalized;
  }

  // A device that lacks a whole month cannot edit its ranges. Preserve
  // inherited coordinates on surviving rows. For competing texts never
  // redirect a range to different lines merely because its offsets fit.
  function align(normalized, states, changes) {
    const [base] = states;
    for (const kind of ['tasks', 'refs', 'daily', 'weekly']) {
      const list = Array.isArray(base[kind]);
      const index = list ? states.map(s => new Map(s[kind].map(row => [row.id, row]))) : null;
      for (const [i, state] of states.entries()) {
        function update(row, id) {
          const entry = which => list ? index[which].get(row.id) : states[which][kind][id];
          const before = entry(0);
          const inherited = origin => origin && changes.has(origin.month) &&
            !state.sources?.[origin.month] && changes.get(origin.month).source;
          const valid = origin => {
            if (!changes.has(origin.month)) return true;
            const chosen = changes.get(origin.month).source?.lines;
            if (!chosen || origin.end > chosen.length) return false;
            const lines = (state.sources?.[origin.month] || base.sources[origin.month]).lines;
            if (lines !== chosen) {
              for (let j = origin.line; j < origin.end; j++) if (lines[j] !== chosen[j]) return false;
            }
            return true;
          };
          const copy = {...row};
          if (!row.origin && inherited(before?.origin)) copy.origin = before.origin;
          if (copy.origin && !valid(copy.origin)) {
            const owner = entry(changes.get(copy.origin.month).owner);
            if (owner?.origin?.month === copy.origin.month) copy.origin = owner.origin;
            else delete copy.origin;
          }
          if (kind === 'refs') {
            const restored = before?.origins?.filter(inherited) || [];
            if (row.origins || restored.length) {
              const ranges = [...(row.origins || []), ...restored];
              const stale = new Set(ranges.filter(o => !valid(o)).map(o => o.month));
              copy.origins = ranges.filter(o => !stale.has(o.month));
              for (const month of stale) {
                const owner = entry(changes.get(month).owner);
                for (const o of owner?.origins || []) if (o.month === month) copy.origins.push(o);
              }
              if (!row.origins && !copy.origins.length) delete copy.origins;
            }
          }
          return copy;
        }
        normalized[i][kind] = list ? state[kind].map(update) :
          Object.fromEntries(Object.entries(state[kind]).map(([id, row]) => [id, update(row, id)]));
      }
    }
  }

  globalThis.PhiMergeSources = Object.freeze({prepare});
})();
