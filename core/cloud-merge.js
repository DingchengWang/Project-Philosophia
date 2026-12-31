// Three validated plaintext snapshots with a known common ancestor. No I/O.
// A result with unresolved conflicts is a preview. Re-run with the same three
// inputs and choices keyed by conflict id before committing any merged data.
(() => {
  'use strict';

  const collections = ['tasks', 'projects', 'refs'];
  const taskGroups = [['date', 'start', 'end'], ['done', 'completedOn', 'completedAt'], ['follow', 'followDate']];
  const templateDefaults = {start: '', end: '', project: '', mode: '', urgency: 0, color: 'none'};
  const weeklyDefaults = {rating: 0, extra: false, note: ''};
  const rowDefaults = {
    tasks: {...templateDefaults, done: false, completedOn: '', completedAt: '',
      follow: false, followDate: '', due: '', note: ''},
    projects: {description: '', color: 'mint'},
    refs: {starred: false, body: '', category: '随手记'},
    daily: {...weeklyDefaults, wake: '', run: '', recovery: false},
    weekly: weeklyDefaults
  };
  const names = {
    tasks: '事项', projects: '项目', refs: '资料', daily: '日评', weekly: '周评', rules: '日历规则',
    settings: '设置', title: '标题', date: '计划日期和时段', done: '完成状态和日期', follow: '跟进状态和日期',
    due: '截止时间', project: '项目', color: '颜色', urgency: '紧急程度', mode: '执行方式',
    note: '正文', workLog: '本人用时', originalMark: '原标记', name: '名称', description: '说明',
    category: '分类', body: '正文', starred: '置顶', updated: '更新日期', rating: '评分', extra: '额外星',
    wake: '起床时间', run: '跑步', recovery: '恢复日', legend: '图例', quickTemplate: '自定义模板',
    start: '时段', counterNames: '计数名称', counts: '计数', term: '学期', phase: '阶段', overrides: '单日设置'
  };

  // PhiSchema rejects undefined, accessors and unsafe keys. Use undefined
  // exclusively for absence, distinct from null, '', false and zero.
  const get = (obj, key) => obj && Object.hasOwn(obj, key) ? obj[key] : undefined;
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const keys = (...objects) => new Set(objects.flatMap(o => Object.keys(o || {})));
  function equal(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    const fields = Object.keys(a);
    return fields.length === Object.keys(b).length && fields.every(k => Object.hasOwn(b, k) && equal(a[k], b[k]));
  }
  const divergent = Symbol('divergent');
  function simple(b, l, r) {
    if (equal(l, r) || equal(b, r)) return l;
    if (equal(b, l)) return r;
    return divergent;
  }
  // Reference edits automatically stamp the day. Legacy timestamps can also
  // carry offsets. Treat unzoned stamps as UTC so every device agrees on ties.
  function latestUpdate(l, r) {
    if (!l || !r) return l || r || (l ?? r);
    const time = value => Date.parse(value.length === 10 || /(?:Z|[+-]\d\d:\d\d)$/.test(value) ? value : value + 'Z');
    const delta = time(l) - time(r);
    return delta ? (delta > 0 ? l : r) : (l > r ? l : r);
  }
  function label([section, key, field]) {
    const title = get(names, section) || '其他资料';
    const detail = get(names, section === 'settings' || section === 'rules' ? key : field);
    return detail ? title + ' · ' + detail : title;
  }

  // IDs share a namespace across all three lists. Keep the collection with the
  // row so a cross-list collision cannot materialize as two records.
  function index(state) {
    const rows = new Map();
    for (const kind of collections) for (const row of state[kind]) rows.set(row.id, {kind, row});
    return rows;
  }
  function newLinks(base, state) {
    const ids = new Set();
    const project = state.settings.quickTemplate?.project;
    if (project && project !== base.settings.quickTemplate?.project) ids.add(project);
    const prior = new Map(base.tasks.map(row => [row.id, row.project]));
    for (const row of state.tasks) if (row.project && prior.get(row.id) !== row.project) ids.add(row.project);
    return ids;
  }

  function merge(base, local, remote, choices = {}, disputedPaths = []) {
    const {validate} = globalThis.PhiSchema;
    for (const state of [base, local, remote]) validate(state);
    const conflicts = [];
    // A newer head can revert a disputed value to the ancestor. Re-read each
    // disputed path instead of treating that reversion as an untouched side.
    // Only the exact value needs consent, not its unaffected siblings.
    const disputed = new Set(), branches = new Set();
    for (const path of disputedPaths) {
      if (!Array.isArray(path) || !path.length || !path.every(k => typeof k === 'string')) {
        throw new Error('待核对的字段路径无效。');
      }
      disputed.add(JSON.stringify(path));
      for (let i = 1; i <= path.length; i++) branches.add(JSON.stringify(path.slice(0, i)));
    }
    const forced = path => disputed.size > 0 && disputed.has(JSON.stringify(path));
    const tracked = path => branches.size > 0 && branches.has(JSON.stringify(path));
    function compare(path, b, l, r) {
      return tracked(path) && !equal(l, r) ? divergent : simple(b, l, r);
    }
    // A one-sided change needs no reconstruction. Keep the validated
    // snapshot's exact key order as well as all unknown data.
    const complete = disputed.size ? divergent : simple(base, local, remote);
    if (complete !== divergent) return {data: structuredClone(complete), conflicts};
    function clash(path, b, l, r, description = label(path)) {
      const id = JSON.stringify(path);
      const choice = choices && Object.getOwnPropertyDescriptor(choices, id)?.value;
      if (choice === 'remote') return r;
      if (choice !== 'local') conflicts.push({id, path, label: description,
        base: b ?? null, local: l ?? null, remote: r ?? null,
        baseMissing: b === undefined, localMissing: l === undefined, remoteMissing: r === undefined});
      return l;
    }
    function atomic(path, b, l, r) {
      const result = compare(path, b, l, r);
      return result === divergent ? clash(path, b, l, r) : result;
    }

    // Later rows with the same effective date take precedence. Keep the entire
    // same-date run (including duplicates and extension fields) as one value.
    function series(path, b, l, r) {
      const result = compare(path, b, l, r);
      if (result !== divergent) return result;
      const buckets = [b, l, r].map(rows => {
        const byDate = {};
        for (const row of rows) (byDate[row.from] ??= []).push(row);
        return byDate;
      });
      return [...keys(...buckets)].sort().flatMap(day =>
        atomic([...path, day], ...buckets.map(map => map[day])) || []);
    }

    function field(path, b, l, r) {
      const result = compare(path, b, l, r);
      if (result !== divergent) return result;
      const [section, key, name, sub] = path;
      if (forced(path)) {
        // A previously deleted row can return with the same meaning but
        // explicit form defaults. Preserve the materialized optional keys.
        const defaults = path.length === 2 && get(rowDefaults, section);
        if (defaults && record(l) && record(r) && [...keys(l, r)].every(k =>
          equal(get(l, k), get(r, k)) || (get(b, k) === undefined && Object.hasOwn(defaults, k) &&
            (get(l, k) ?? defaults[k]) === (get(r, k) ?? defaults[k])))) return {...l, ...r};
        return clash(path, b, l, r);
      }
      if (section === 'refs' && name === 'updated' && path.length === 3) return latestUpdate(l, r);
      if (section === 'rules' && path.length === 2) {
        if (['term', 'project', 'phase'].includes(key)) return series(path, b, l, r);
        if (key === 'counts') return b.map((rows, i) => series([...path, String(i)], rows, l[i], r[i]));
      }
      const counters = section === 'settings' && key === 'counterNames' && path.length === 2;
      const override = section === 'rules' && key === 'overrides' && sub === 'counts' && path.length === 4;
      if ((counters || override) && ((l && r) || tracked(path))) {
        const defaults = counters ? ['计数 A', '计数 B', '计数 C'] : [null, null, null];
        const values = (b || defaults).map((v, i) => {
          const p = [...path, String(i)];
          const item = compare(p, v, (l || defaults)[i], (r || defaults)[i]);
          return item === divergent ? clash(p, b?.[i], l?.[i], r?.[i]) ?? defaults[i] : item;
        });
        return (!l || !r) && equal(values, defaults) ? undefined : values;
      }
      // Clearing an optional map removes its keys independently. A previously
      // disputed child may still require a decision even if a map disappeared.
      const log = section === 'tasks' && name === 'workLog' && path.length === 3;
      const map = (section === 'rules' && key === 'overrides' && path.length <= 3) ||
        (section === 'settings' && key === 'legend' && path.length === 2);
      const newMap = b === undefined && ((l === undefined && record(r)) || (r === undefined && record(l)));
      if (log || ((map || newMap) && tracked(path))) {
        const values = object(path, b, l, r);
        return Object.keys(values).length || (l && r) ? values : undefined;
      }
      if ((b === undefined || record(b)) && record(l) && record(r)) return object(path, b, l, r);
      return clash(path, b, l, r);
    }

    function object(path, b, l, r) {
      const [section, key] = path;
      const task = section === 'tasks' && path.length === 2;
      const template = section === 'settings' && key === 'quickTemplate' && path.length === 2;
      const defaults = path.length !== 2 ? {} : template && b ? templateDefaults : get(rowDefaults, section) || {};
      const groups = task ? taskGroups : template ? [['start', 'end']] : [];
      const out = {};
      const fields = keys(b, l, r);
      if (!path.length) for (const kind of collections) fields.delete(kind);
      for (const group of groups) {
        for (const k of group) fields.delete(k);
        const [before, left, right] = [b, l, r].map(row =>
          Object.fromEntries(group.filter(k => get(row, k) !== undefined).map(k => [k, row[k]])));
        const p = [...path, group[0]];
        let chosen = compare(p, before, left, right);
        if (chosen === divergent && (task || (template && b))) {
          // Editing a sparse legacy row in the full form also writes defaults.
          const value = (row, k) => before[k] === undefined ? row[k] ?? defaults[k] : row[k];
          const equivalent = (a, z) => group.every(k => value(a, k) === value(z, k));
          if (equivalent(left, right)) chosen = {...left, ...right};
          else if (!forced(p) && equivalent(before, left)) chosen = right;
          else if (!forced(p) && equivalent(before, right)) chosen = left;
        }
        Object.assign(out, chosen === divergent ? clash(p, before, left, right) : chosen);
      }
      for (const k of fields) {
        const [before, left, right] = [b, l, r].map(o => get(o, k));
        const fallback = get(defaults, k);
        const p = [...path, k];
        let value;
        if (before === undefined && fallback !== undefined && (left === fallback || right === fallback) &&
            (left === undefined || right === undefined)) value = fallback;
        else if (before === undefined && fallback !== undefined && !forced(p) &&
            (left === fallback || right === fallback)) value = left === fallback ? right : left;
        else value = field(p, before, left, right);
        if (value !== undefined) out[k] = value;
      }
      return out;
    }

    // Match common rows first. Keep each side's inserted runs intact in their
    // original gap. Same-gap concurrent inserts tie-break by first ID,
    // independent of which participant is local.
    function ordered(kind, rows) {
      const [b, l, r] = [base, local, remote].map(s => s[kind].map(t => t.id).filter(id => rows.has(id)));
      const left = new Set(l), right = new Set(r);
      const common = id => left.has(id) && right.has(id);
      const [before, first, second] = [b, l, r].map(ids => ids.filter(common));
      let spine = forced([kind]) && !equal(first, second) ? divergent : simple(before, first, second);
      const positions = new Map((spine === divergent ? first : spine).map((id, i) => [id, i]));
      let crossed = false;
      function runs(ids) {
        const map = new Map();
        let count = 0, last = -1;
        for (const id of ids) {
          if (common(id)) {
            count++;
            last = Math.max(last, positions.get(id));
          } else {
            // A reorder moved a row across this gap. Neither insertion
            // position is authoritative until the user chooses the order.
            if (last >= count) crossed = true;
            if (!map.has(count)) map.set(count, []);
            map.get(count).push(id);
          }
        }
        return map;
      }
      const a = runs(l), z = runs(r), out = [];
      if (spine === divergent || crossed) spine = clash([kind], before, first, second, names[kind] + ' · 排列顺序');
      for (let i = 0; i <= spine.length; i++) {
        const chunks = [a.get(i), z.get(i)].filter(Boolean);
        if (chunks.length === 2 && chunks[0][0] > chunks[1][0]) chunks.reverse();
        for (const chunk of chunks) for (const inserted of chunk) out.push(rows.get(inserted));
        if (i < spine.length) out.push(rows.get(spine[i]));
      }
      return out;
    }

    const data = object([], base, local, remote);
    const [prior, left, right] = [base, local, remote].map(index);
    const byKind = {tasks: new Map(), projects: new Map(), refs: new Map()};
    const leftLinks = newLinks(base, local), rightLinks = newLinks(base, remote);
    const isProject = e => e?.kind === 'projects';
    const retired = new Set(), restored = new Set();
    for (const id of new Set([...prior.keys(), ...left.keys(), ...right.keys()])) {
      const b = prior.get(id), l = left.get(id), r = right.get(id);
      // A cross-list creation dispute has a canonical path even if a later
      // head withdraws one of the two creations.
      const kind = b?.kind || (disputed.size && collections.find(k => forced([k, id]))) ||
        collections.find(k => l?.kind === k || r?.kind === k);
      const path = [kind, id];
      const disputedLink = isProject(b) && isProject(l) !== isProject(r) &&
        (isProject(l) ? leftLinks : rightLinks).has(id);
      let chosen;
      if ([b, l, r].some(e => e && e.kind !== kind)) {
        chosen = disputedLink ? clash(path, b, l, r, '项目及新增关联') : atomic(path, b, l, r);
      } else if (disputedLink) {
        chosen = clash(path, b.row, l?.row, r?.row, '项目及新增关联') ? l || r : undefined;
      } else {
        const row = l && r && (b || forced(path)) ? field(path, b?.row, l.row, r.row) : atomic(path, b?.row, l?.row, r?.row);
        if (row) chosen = {kind, row};
      }
      if (isProject(l) !== isProject(r)) {
        if (!isProject(chosen)) retired.add(id);
        else if (isProject(b)) restored.add(id);
      }
      if (chosen) byKind[chosen.kind].set(id, chosen.row);
    }
    for (const kind of collections) data[kind] = ordered(kind, byKind[kind]);

    // Project deletion versus a new link is an explicit decision. Keep new
    // tasks either way and do not alter unrelated historical dangling links.
    if (retired.size || restored.size) {
      function relink(row, old, a, z) {
        const id = row.project;
        if (retired.has(id)) {
          if ((a?.project === id && !isProject(left.get(id))) ||
              (z?.project === id && !isProject(right.get(id)))) return row;
          const other = a?.project === id ? z : a;
          const next = {...row};
          if (other?.project !== undefined && !retired.has(other.project)) next.project = other.project;
          else delete next.project;
          return next;
        }
        if (!id && restored.has(old?.project) &&
            (isProject(left.get(old.project)) ? a : z)?.project === old.project) return {...row, project: old.project};
        return row;
      }
      const task = entry => entry?.kind === 'tasks' ? entry.row : undefined;
      data.tasks = data.tasks.map(row => relink(row, task(prior.get(row.id)), task(left.get(row.id)), task(right.get(row.id))));
      const t = data.settings.quickTemplate;
      if (t) data.settings = {...data.settings, quickTemplate:
        relink(t, base.settings.quickTemplate, local.settings.quickTemplate, remote.settings.quickTemplate)};
    }
    validate(data);
    return {data: structuredClone(data), conflicts: structuredClone(conflicts)};
  }
  globalThis.PhiCloudMerge = Object.freeze({merge});
})();
