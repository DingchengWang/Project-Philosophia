// Three validated plaintext snapshots with a known common ancestor. No I/O.
// A result with unresolved conflicts is a preview. Re-run with the same three
// inputs and choices keyed by conflict id before committing any merged data.
(() => {
  'use strict';

  const collections = ['tasks', 'projects', 'refs'];
  const taskGroups = [['date', 'start', 'end'], ['done', 'completedOn', 'completedAt'], ['follow', 'followDate'],
    ['seriesId', 'seriesDate', 'seriesException']];
  const schedule = ['start', 'end', 'kind', 'interval', 'weekdays', 'monthly', 'stopped'];
  const timeline = ['startDate', 'endDate', 'stages', 'milestones'];
  const maps = new Set(['categories', 'templates', 'files', 'series', 'reflections']);
  function keyedMap(path) {
    const [kind, , name] = path;
    return path.length === 1 ? maps.has(kind) : path.length === 3 && (
      (kind === 'tasks' && name === 'followLog') || (kind === 'refs' && name === 'checklist') ||
      (kind === 'projects' && ['stages', 'milestones'].includes(name)));
  }
  function groupsFor(path) {
    const [section, key, field] = path;
    if (path.length === 2) {
      if (section === 'tasks') return taskGroups;
      if (section === 'daily') return [['run', 'runGap']];
      if (section === 'series') return [schedule];
      if (section === 'templates' || (section === 'settings' && key === 'quickTemplate')) return [['start', 'end']];
    }
    if (path.length === 3 && ((['projects', 'categories'].includes(section) && field === 'defaults') ||
        (section === 'series' && field === 'template'))) return [['start', 'end']];
    return [];
  }
  const templateDefaults = {start: '', end: '', project: '', mode: '', urgency: 0, color: 'none'};
  const weeklyDefaults = {rating: 0, extra: false, note: ''};
  const rowDefaults = {
    tasks: {...templateDefaults, done: false, completedOn: '', completedAt: '',
      follow: false, followDate: '', due: '', note: '', category: ''},
    projects: {description: '', color: 'mint', goal: '', status: 'active', startDate: '', endDate: ''},
    refs: {starred: false, body: '', category: '随手记', archived: false, project: ''},
    reflections: {note: '', goals: ''},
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
    start: '时段', counterNames: '计数名称', counts: '计数', term: '学期', phase: '阶段', overrides: '单日设置',
    templates: '事项模板', categories: '事项分类', files: '附件', series: '重复安排', seriesId: '重复安排关联',
    reflections: '回顾', goals: '后续目标', goal: '目标', status: '状态', stages: '阶段', milestones: '里程碑',
    startDate: '开始日期', endDate: '结束日期', checklist: '清单', tags: '标签', archived: '归档',
    defaults: '默认值', followLog: '跟进记录', template: '模板', favorite: '收藏'
  };

  // PhiSchema rejects undefined, accessors and unsafe keys. Use undefined
  // exclusively for absence, distinct from null, '', false and zero.
  const get = (obj, key) => obj && Object.hasOwn(obj, key) ? obj[key] : undefined;
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const keys = (...objects) => new Set(objects.flatMap(o => Object.keys(o || {})));
  const pick = (row, fields) => Object.fromEntries(fields.filter(k => get(row, k) !== undefined).map(k => [k, row[k]]));
  const sameFile = (a, z) => ['id', 'key', 'hash', 'size'].every(key => a[key] === z[key]);
  function equal(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
    // PhiSchema has already ruled out sparse arrays and extra properties.
    // Large source lines and style runs need no temporary key arrays.
    if (Array.isArray(a)) {
      if (a.length !== b.length) return false;
      for (let i = 0; i < a.length; i++) if (!equal(a[i], b[i])) return false;
      return true;
    }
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
    if (section === 'series' && field === 'start') return '重复安排 · 日期与频率';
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
  // Walk only real foreign keys. A reference's free-text category and
  // calendar labels may happen to match IDs but have independent meanings.
  function visitLinks(state, visit) {
    for (const row of state.tasks) visit('tasks', row.id, row, ['project', 'category']);
    for (const row of state.refs) visit('refs', row.id, row, ['project']);
    for (const row of state.projects) visit('projects', row.id, row, ['category'], 'defaults');
    if (state.settings.quickTemplate) visit('settings', 'quickTemplate', state.settings.quickTemplate, ['project']);
    for (const [id, row] of Object.entries(state.templates || {})) visit('templates', id, row, ['project', 'category']);
    for (const [id, row] of Object.entries(state.categories || {})) visit('categories', id, row, ['project'], 'defaults');
    for (const [id, row] of Object.entries(state.series || {})) visit('series', id, row, ['project', 'category'], 'template');
  }
  function source(state, rows, kind, id, sub) {
    const entry = rows.get(id);
    const row = collections.includes(kind) ? (entry?.kind === kind ? entry.row : undefined) : get(state[kind], id);
    return sub ? row?.[sub] : row;
  }
  function newLinks(base, prior, state, rows) {
    const ids = new Set();
    visitLinks(state, (kind, id, row, fields, sub) => {
      const old = source(base, prior, kind, id, sub);
      for (const field of fields) {
        const value = (sub ? row[sub] : row)?.[field];
        if (value && old?.[field] !== value) ids.add((field === 'project' ? 'projects:' : 'categories:') + value);
      }
    });
    for (const [id, file] of Object.entries(state.files || {})) {
      const old = get(base.files, id);
      const before = old && sameFile(old, file) ? old.links : undefined;
      for (const key of Object.keys(file.links)) if (!get(before, key)) ids.add(key);
    }
    // A series revision removes generated tasks automatically. Treat a new
    // reference or checklist link as protection, just as PhiRepeat.plan does.
    // Ordinary manual deletion still leaves historical reference IDs visible.
    const recurring = id => prior.get(id)?.row.seriesId || rows.get(id)?.row.seriesId;
    for (const ref of state.refs) {
      const old = source(base, prior, 'refs', ref.id);
      const previous = new Set(old?.tasks);
      for (const id of ref.tasks || []) {
        if (!previous.has(id) && recurring(id)) ids.add('tasks:' + id);
      }
      for (const [key, item] of Object.entries(ref.checklist || {})) {
        if (item.task && item.task !== get(old?.checklist, key)?.task && recurring(item.task)) ids.add('tasks:' + item.task);
      }
    }
    return ids;
  }

  function merge(base, local, remote, choices = {}, disputedPaths = []) {
    const {validate} = globalThis.PhiSchema;
    const originals = [base, local, remote];
    let states = originals;
    for (const state of states) validate(state);
    if (states.some(state => state.settings.sample !== base.settings.sample)) {
      throw new Error('正式日程与示例日程不能合并。');
    }
    const conflicts = [];
    // A newer head can revert a disputed value to the ancestor. Re-read each
    // disputed path instead of treating that reversion as an untouched side.
    // Only the exact value needs consent, not its unaffected siblings.
    const disputed = new Set(), branches = new Set();
    function remember(path) {
      if (!Array.isArray(path) || !path.length || !path.every(k => typeof k === 'string')) {
        throw new Error('待核对的字段路径无效。');
      }
      disputed.add(JSON.stringify(path));
      for (let i = 1; i <= path.length; i++) branches.add(JSON.stringify(path.slice(0, i)));
    }
    for (const path of disputedPaths) remember(path);
    // Files are immutable blobs. A reused ID must be resolved as a whole,
    // even if just one side changed its hash/key while retaining the name.
    for (const [id, file] of Object.entries(local.files || {})) {
      const other = get(remote.files, id);
      if (other && !sameFile(file, other)) remember(['files', id]);
    }
    const forced = path => disputed.size > 0 && disputed.has(JSON.stringify(path));
    const tracked = path => branches.size > 0 && branches.has(JSON.stringify(path));
    const answered = path => ['local', 'remote'].includes(choices &&
      Object.getOwnPropertyDescriptor(choices, JSON.stringify(path))?.value);
    function compare(path, b, l, r) {
      return tracked(path) && !equal(l, r) ? divergent : simple(b, l, r);
    }
    // Only the safe projection leaves this module in the conflict list. The
    // selected value below still comes from the original, validated snapshot.
    const snapshotPath = ['version', 'snapshot'];
    function clash(path, b, l, r, description = label(path)) {
      const id = JSON.stringify(path);
      const choice = choices && Object.getOwnPropertyDescriptor(choices, id)?.value;
      if (choice === 'remote') return r;
      function display(value) {
        if (value == null) return null;
        if (path === snapshotPath) return {事项: value.tasks.length, 项目: value.projects.length, 资料: value.refs.length,
          附件: Object.keys(value.files || {}).length};
        if (path[0] === 'daily' && path[2] === 'run' && path.length === 3) {
          if (value.run === 'yes') return '已跑步';
          if (value.run === 'no') return value.runGap ? '连续 ' + value.runGap + ' 天未跑步' : '未跑步';
          return '未记录';
        }
        if ((path[2] === 'origin' && ['tasks', 'refs', 'daily', 'weekly'].includes(path[0])) ||
            (path[0] === 'refs' && path[2] === 'origins')) {
          const range = ({month, line, end}) => month + ' · 第 ' + (line + 1 === end ? end : (line + 1) + '–' + end) + ' 行';
          return Array.isArray(value) ? value.map(range) : range(value);
        }
        if (path[0] === 'files') {
          if (path.length === 2) return {name: value.name, size: value.size, linkCount: Object.keys(value.links).length};
          if (path.length !== 3 || !['name', 'type', 'added'].includes(path[2])) return '附件信息有变动';
        }
        return value;
      }
      if (choice !== 'local') conflicts.push({id, path, label: description,
        base: display(b), local: display(l), remote: display(r),
        baseMissing: b === undefined, localMissing: l === undefined, remoteMissing: r === undefined});
      return l;
    }
    function snapshotChoice() {
      conflicts.length = 0;
      const [b, l, r] = originals;
      const chosen = equal(l, r) ? l :
        clash(snapshotPath, b, l, r, '无法合并这两份资料，请选择完整保留哪一版');
      return {data: structuredClone(chosen), conflicts};
    }
    if (forced(snapshotPath)) return snapshotChoice();
    if (states.some(state => state.sources)) {
      states = globalThis.PhiMergeSources.prepare(states, {equal, sameFile, clash, forced});
      if (!states) return snapshotChoice();
      [base, local, remote] = states;
    }
    // A one-sided change needs no reconstruction. Keep the validated
    // snapshot's exact key order as well as all unknown data.
    const complete = disputed.size ? divergent : simple(base, local, remote);
    if (complete !== divergent) return {data: structuredClone(complete), conflicts};
    const indexes = states.map(index);
    const [prior, left, right] = indexes;
    const leftLinks = newLinks(base, prior, local, left), rightLinks = newLinks(base, prior, remote, right);
    const disputedCategories = new Set();
    for (const id of Object.keys(base.categories || {})) {
      const a = get(local.categories, id), z = get(remote.categories, id);
      if (!!a !== !!z && (a ? leftLinks : rightLinks).has('categories:' + id)) {
        disputedCategories.add(id);
        remember(['categories', id]);
      }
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

    // Only dates and the presence of dated rows depend on project bounds.
    // Keep merged progress, week numbers, titles and notes even when the
    // dates must be chosen together. Compare both unresolved previews so
    // swapping devices never changes the scope of a date decision.
    function resolveDates(path, b, l, r, merged, offset) {
      const plans = globalThis.PhiPlans;
      if (!plans) return;
      const group = [...path, 'startDate', 'timeline'];
      const dateKeys = {stages: ['from', 'to'], milestones: ['date']};
      const structural = ({path: [, , key, , field]}) => timeline.includes(key) &&
        (field === undefined || get(dateKeys, key)?.includes(field));
      const open = conflicts.slice(offset);
      const dates = open.filter(structural);
      const valid = plan => {
        try { plans.validate({projects: [plan]}); return true; } catch { return false; }
      };
      const alternate = dates.length && structuredClone(pick(merged, timeline));
      for (const c of dates) {
        const fields = c.path.slice(2);
        const key = fields.pop();
        let row = alternate;
        for (const name of fields) row = row[name] ??= {};
        if (c.remoteMissing) delete row[key];
        else row[key] = c.remote;
      }
      const invalid = !valid(merged) || (alternate && !valid(alternate));
      if (!invalid && !forced(group) && !answered(group)) return;
      const alternatives = [l, r].map(side => {
        const result = structuredClone(pick(side, timeline));
        for (const [key, fields] of Object.entries(dateKeys)) {
          for (const [id, row] of Object.entries(result[key] || {})) {
            const common = get(merged[key], id);
            if (common && get(b?.[key], id) && get(l[key], id) && get(r[key], id)) {
              result[key][id] = {...common, ...pick(row, fields)};
            }
          }
        }
        return result;
      });
      // Carry independent additions/removals and date edits across both
      // choices whenever they fit. A prior disputed plan that now looks
      // valid still needs consent, even after the other side reverts.
      if (invalid) {
        const held = new Set(dates.map(c => JSON.stringify(c.path.slice(2, 4))));
        for (const plan of alternatives) {
          for (const key of timeline) {
            if (!Object.hasOwn(dateKeys, key)) {
              if (held.has(JSON.stringify([key])) || plan[key] === merged[key]) continue;
              const before = plan[key];
              const set = v => v === undefined ? delete plan[key] : (plan[key] = v);
              set(merged[key]);
              if (!valid(plan)) set(before);
              continue;
            }
            for (const id of keys(plan[key], merged[key])) {
              const next = get(merged[key], id), before = get(plan[key], id);
              if (equal(before, next) || held.has(JSON.stringify([key, id]))) continue;
              const set = row => {
                if (row !== undefined) (plan[key] ??= {})[id] = row;
                else if (plan[key]) {
                  delete plan[key][id];
                  if (!Object.keys(plan[key]).length && !merged[key]) delete plan[key];
                }
              };
              const present = !!plan[key];
              set(next);
              if (!valid(plan)) {
                set(before);
                if (!present) delete plan[key];
              }
            }
          }
        }
      }
      conflicts.length = offset;
      conflicts.push(...open.filter(c => !structural(c)));
      const [a, z] = alternatives;
      const value = equal(a, z) ? a : clash(group, pick(b, timeline), a, z, '项目 · 期限、阶段与里程碑');
      for (const key of timeline) delete merged[key];
      Object.assign(merged, value);
    }

    function field(path, b, l, r) {
      const result = compare(path, b, l, r);
      if (result !== divergent) return result;
      const [section, key, name, sub] = path;
      if (section === 'files' && path.length === 2 && l && r && !sameFile(l, r)) {
        return clash(path, b, l, r, '附件 · 同一标识的文件内容不一致');
      }
      if (section === 'categories' && path.length === 2 && disputedCategories.has(key)) {
        return clash(path, b, l, r, '事项分类及新增关联');
      }
      if ((path.length === 2 || path.length === 4) && keyedMap(path.slice(0, -1))) {
        // A missing required row can't be reconstructed from a subset of
        // its fields. The only natural key here shared across devices is a
        // review period, where note and goals can originate independently.
        if (!l || !r || (!b && section !== 'reflections')) return clash(path, b, l, r);
      }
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
      if (section === 'refs' && name === 'tasks' && path.length === 3 && Array.isArray(l) && Array.isArray(r)) {
        // Keep the existing order. Concurrent appends contribute each new
        // link once, independent of which device submitted the merge.
        const prior = b || [];
        if (prior.every((id, i) => l[i] === id && r[i] === id)) {
          const extra = new Set([...l.slice(prior.length), ...r.slice(prior.length)]);
          for (const id of prior) extra.delete(id);
          return [...prior, ...[...extra].sort()];
        }
      }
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
      if (log || keyedMap(path) || ((map || newMap) && tracked(path))) {
        const values = object(path, b, l, r);
        return Object.keys(values).length || (l && r) ? values : undefined;
      }
      if ((b === undefined || record(b)) && record(l) && record(r)) {
        const offset = conflicts.length;
        const merged = object(path, b, l, r);
        if (section === 'projects' && path.length === 2) resolveDates(path, b, l, r, merged, offset);
        // The two separate clears together would silently erase a review.
        if (section === 'reflections' && path.length === 2 && !merged.note?.trim() && !merged.goals?.trim()) {
          conflicts.length = offset;
          return clash(path, b, l, r);
        }
        return merged;
      }
      return clash(path, b, l, r);
    }

    function object(path, b, l, r) {
      const [section, key] = path;
      const task = section === 'tasks' && path.length === 2;
      const template = section === 'settings' && key === 'quickTemplate' && path.length === 2;
      const defaults = path.length !== 2 ? {} : template && b ? templateDefaults : get(rowDefaults, section) || {};
      const groups = groupsFor(path);
      const out = {};
      const fields = keys(b, l, r);
      if (!path.length) for (const kind of collections) fields.delete(kind);
      if (path.length === 2 && ['tasks', 'refs', 'daily', 'weekly'].includes(section) &&
          (fields.has('origin') || (section === 'refs' && fields.has('origins')))) {
        fields.delete('origin');
        if (section === 'refs') fields.delete('origins');
        Object.assign(out, globalThis.PhiMergeProvenance.merge(path, b, l, r, {equal, clash, forced}));
      }
      for (const group of groups) {
        for (const k of group) fields.delete(k);
        const [before, left, right] = [b, l, r].map(row => pick(row, group));
        const p = [...path, group[0]];
        let chosen = compare(p, before, left, right);
        if (chosen === divergent && (task || section === 'daily' || (template && b))) {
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
    const byKind = {tasks: new Map(), projects: new Map(), refs: new Map()};
    const retired = new Set(), restored = new Map(), regenerated = new Set();
    // A rule edit can create, remove or rename hundreds of generated tasks.
    // Apply the rule decision once, only to exact generator output already
    // present in a snapshot. Never generate past dates from today's clock.
    // A manual edit, work log, status, existing dispute or new attachment
    // instead goes through the ordinary task merge.
    function generated(path, b, l, r) {
      const repeat = globalThis.PhiRepeat;
      const {seriesId: id, seriesDate: iso} = (l || r)?.row || {};
      const rule = get(data.series, id);
      if (!repeat || !id || !rule || tracked(path) || equal(l, r)) return undefined;
      const rules = states.map(s => get(s.series, id));
      const entries = [b, l, r];
      if (!entries.every((entry, i) => !entry || (entry.kind === 'tasks' && rules[i] &&
          equal(entry.row, repeat.makeTask(id, iso, rules[i].template))))) return undefined;
      if (!l || !r) {
        if ((l ? leftLinks : rightLinks).has('tasks:' + path[1])) return undefined;
        const kept = rules[l ? 1 : 2], absent = rules[l ? 2 : 1];
        const selected = pick(rule, schedule);
        if (rule.skip[iso] || !equal(pick(kept, schedule), selected)) return null;
        if (b && absent && equal(pick(absent, schedule), selected)) return null;
      }
      regenerated.add(path[1]);
      return {kind: 'tasks', row: repeat.makeTask(id, iso, rule.template)};
    }
    // When both devices extend a series, a date marked as skipped by the
    // other side is evidence of a deletion even without an ancestor row.
    function skippedEdit(l, r) {
      if (!!l === !!r) return false;
      const row = (l || r).row;
      const {seriesId: key, seriesDate: day} = row;
      if (!key || get(base.series, key)?.skip[day] ||
          !get((l ? remote : local).series, key)?.skip[day]) return false;
      const kept = get((l ? local : remote).series, key);
      return kept && !kept.skip[day] && ((l ? leftLinks : rightLinks).has('tasks:' + row.id) ||
        !equal(row, globalThis.PhiRepeat?.makeTask(key, day, kept.template)));
    }
    for (const id of new Set([...prior.keys(), ...left.keys(), ...right.keys()])) {
      const b = prior.get(id), l = left.get(id), r = right.get(id);
      // A cross-list creation dispute has a canonical path even if a later
      // head withdraws one of the two creations.
      const kind = b?.kind || (disputed.size && collections.find(k => forced([k, id]))) ||
        collections.find(k => l?.kind === k || r?.kind === k);
      const path = [kind, id];
      const disputedLink = b && (l?.kind === kind) !== (r?.kind === kind) &&
        (l?.kind === kind ? leftLinks : rightLinks).has(kind + ':' + id);
      const linkedLabel = names[kind] + '及新增关联';
      let chosen;
      if ([b, l, r].some(e => e && e.kind !== kind)) {
        chosen = disputedLink ? clash(path, b, l, r, linkedLabel) : atomic(path, b, l, r);
      } else if (disputedLink) {
        chosen = clash(path, b.row, l?.row, r?.row, linkedLabel) ? l || r : undefined;
      } else if (!b && kind === 'tasks' && skippedEdit(l, r)) {
        chosen = clash(path, undefined, l?.row, r?.row, '重复安排 · 删除或保留本次事项') ? l || r : undefined;
      } else {
        if (kind === 'tasks') chosen = generated(path, b, l, r);
        // null is an explicit removal by the selected recurrence schedule.
        if (chosen === undefined) {
          const row = l && r && (b || forced(path)) ? field(path, b?.row, l.row, r.row) : atomic(path, b?.row, l?.row, r?.row);
          if (row) chosen = {kind, row};
        }
      }
      if (l?.kind !== r?.kind || b?.kind !== chosen?.kind) {
        for (const entry of [b, l, r]) {
          if (entry && entry.kind !== chosen?.kind) retired.add(entry.kind + ':' + id);
        }
        if (b && b.kind === chosen?.kind) restored.set(kind + ':' + id, l?.kind === kind);
      }
      if (chosen) byKind[chosen.kind].set(id, chosen.row);
    }
    // The original occurrence date, not a rescheduled date or a generated
    // row ID, identifies a slot. Two independently created rows cannot both
    // occupy it. Replay any previous decision if the latest head withdrew one.
    const occurrence = task => ['occurrences', task.seriesId, task.seriesDate];
    const slots = new Map();
    for (const row of byKind.tasks.values()) {
      if (!row.seriesId || prior.has(row.id)) continue;
      const path = occurrence(row), key = JSON.stringify(path);
      if (!slots.has(key)) slots.set(key, []);
      slots.get(key).push(row);
    }
    for (const rows of slots.values()) {
      const path = occurrence(rows[0]);
      if (rows.length < 2 && !forced(path)) continue;
      const [a, z] = [left, right].map(index => rows.find(t => index.get(t.id)?.kind === 'tasks'));
      if (a === z) continue;
      const chosen = clash(path, undefined, a, z, '重复安排 · 同一次事项');
      for (const row of rows) if (row !== chosen) {
        byKind.tasks.delete(row.id);
        retired.add('tasks:' + row.id);
      }
    }
    for (const kind of collections) data[kind] = ordered(kind, byKind[kind]);

    for (const id of keys(base.categories, local.categories, remote.categories)) {
      const target = 'categories:' + id;
      if (!get(data.categories, id)) retired.add(target);
      else if (get(base.categories, id) && (!get(local.categories, id) || !get(remote.categories, id))) {
        restored.set(target, !!get(local.categories, id));
      }
    }

    // All values so far can still be shared with inputs. Mutate only the
    // private clone. Remove links to discarded targets, keeping source rows
    // and any still-valid previous assignment. Restore an automatic unlink
    // only when the side keeping the target also kept the original link.
    const output = structuredClone(data);
    // Deleting a single occurrence also marks its date as skipped. When
    // the user elects to keep the other side's edited occurrence, undo only
    // the automatic exclusion introduced by the rejected deletion.
    if (output.series) for (const row of output.tasks) {
      const {id, seriesId: key, seriesDate: day} = row;
      const rule = get(output.series, key);
      if (!key || !rule?.skip[day] || (prior.has(id) && prior.get(id).row.seriesId !== key) ||
          get(base.series, key)?.skip[day] || left.has(id) === right.has(id)) continue;
      const kept = get((left.has(id) ? local : remote).series, key);
      if (kept && !kept.skip[day]) delete rule.skip[day];
    }
    if (retired.size || restored.size) {
      visitLinks(output, (kind, id, row, fields, sub) => {
        const [old, a, z] = states.map((state, i) => source(state, indexes[i], kind, id, sub));
        for (const field of fields) {
          const prefix = field === 'project' ? 'projects:' : 'categories:';
          const location = sub ? row[sub] : row;
          const value = location?.[field], previous = old?.[field];
          if (value && retired.has(prefix + value)) {
            const alternative = (a?.[field] === value ? z : a)?.[field];
            if (alternative !== undefined && !retired.has(prefix + alternative)) location[field] = alternative;
            else if (kind === 'series') location[field] = '';
            else delete location[field];
          } else if (!value && previous && restored.has(prefix + previous) &&
              !answered(sub ? [kind, id, sub, field] : [kind, id, field]) &&
              ((restored.get(prefix + previous) ? a : z)?.[field] === previous ||
               (restored.has(kind + ':' + id) && restored.get(kind + ':' + id) !== restored.get(prefix + previous)))) {
            const target = sub ? (row[sub] ??= {}) : row;
            target[field] = previous;
          }
        }
      });
      // Reapply only the automatic rows' links after the template's own
      // project/category has been restored. New dates have no old task row.
      for (const task of output.tasks) if (regenerated.has(task.id)) {
        const template = get(output.series, task.seriesId).template;
        for (const field of ['project', 'category']) {
          if (template[field]) task[field] = template[field];
          else delete task[field];
        }
      }
      const removedOccurrence = id => retired.has('tasks:' + id) && indexes.some(rows => rows.get(id)?.row.seriesId);
      for (const ref of output.refs) {
        const old = source(base, prior, 'refs', ref.id);
        if (ref.tasks?.length) {
          const previous = new Set(old?.tasks);
          ref.tasks = ref.tasks.filter(id => !removedOccurrence(id) || previous.has(id));
          if (!ref.tasks.length && !old?.tasks) delete ref.tasks;
        }
        for (const [key, item] of Object.entries(ref.checklist || {})) {
          if (!removedOccurrence(item.task)) continue;
          const previous = get(old?.checklist, key)?.task;
          if (previous === item.task) continue;
          if (previous !== undefined && !removedOccurrence(previous)) item.task = previous;
          else delete item.task;
        }
      }
      for (const [id, file] of Object.entries(output.files || {})) {
        for (const key of Object.keys(file.links)) if (retired.has(key)) delete file.links[key];
        const old = get(base.files, id);
        for (const key of Object.keys(old?.links || {})) {
          if (!restored.has(key)) continue;
          const kept = get((restored.get(key) ? local : remote).files, id);
          if (kept?.links[key] && sameFile(kept, file)) file.links[key] = true;
        }
      }
    }
    // A new validation rule may couple otherwise independent records.
    // Never publish an invalid preview or silently discard one side.
    try { validate(output); } catch { return snapshotChoice(); }
    return {data: output, conflicts: structuredClone(conflicts)};
  }
  globalThis.PhiCloudMerge = Object.freeze({merge});
})();
