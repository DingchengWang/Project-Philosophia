// Plaintext reading copies of a validated schedule. Only explicitly selected
// fields pass through. User-entered names, notes and symbols are verbatim.
// Both scopes: {format, version, scope, tasks, projects, daily, weekly, settings}
// with optional categories and reflections. Dates are local calendar dates.
// Full adds refs and rules, plus optional series, templates and file metadata.
// IDs and rule order are preserved. No device data, file keys or file contents.
// Both scopes retain available source text and formatting. Only origins in
// exported sources survive. Month replaces source file IDs with name and size.
// Month adds month (YYYY-MM), weekLabels[monday], totals and days[{date, monday, labels, minutes,
// otherMinutes, noRunDays?}]. Only tasks planned this month appear, with optional direct
// attachments[{name,size}]. Weekly reviews use all Mondays touching the month.
// Generated occurrence IDs are replaced with unique IDs local to this export.
// Each day's minutes includes anonymous otherMinutes from outside plans.
// A null duration means no entry. An explicit zero counts as a recorded day.
(() => {
  'use strict';

  const D = globalThis.PhiDate;
  const header = scope => ({format: 'philosophia.archive', version: 1, scope});
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const list = value => Array.isArray(value) ? value : [];
  const own = (row, key) => row == null ? undefined : Object.getOwnPropertyDescriptor(row, key)?.value;
  const slots = ['start', 'end', 'color', 'urgency', 'mode'];
  const content = [...slots, 'title', 'note', 'project', 'category'];
  const fields = ['id', 'date', ...content, 'due', 'done', 'completedOn', 'completedAt',
    'follow', 'followDate', 'originalMark', 'seriesException'];
  const weekly = ['rating', 'extra', 'note'];
  const daily = [...weekly, 'wake', 'run', 'runGap', 'recovery'];
  const stages = ['term', 'project', 'phase'];
  const legend = ['blue', 'pink', 'orange', 'purple', 'mint', 'circle', 'cross'];
  const reflection = ['kind', 'start', 'end', 'label', 'note', 'goals'];

  // Never copy a nested value into a scalar slot or call user-defined toJSON.
  function pick(row, keys) {
    const out = {};
    for (const key of keys) {
      const value = own(row, key);
      if (typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)) out[key] = value;
    }
    return out;
  }

  function keyed(rows, project) {
    const out = {};
    if (!record(rows)) return out;
    for (const key of Object.keys(rows)) {
      if (['__proto__', 'constructor', 'prototype'].includes(key)) continue;
      const value = project(own(rows, key), key);
      if (value !== undefined) out[key] = value;
    }
    return out;
  }

  const colors = new Set(['none', 'blue', 'purple', 'pink', 'orange', 'mint']);
  const assetRoles = new Set(['image', 'glyph', 'glyph-data', 'table', 'original']);
  const calculationKinds = new Set(['source', 'computed', 'unavailable']);
  const credentialParams = new Set([
    'token', 'accesstoken', 'refreshtoken', 'idtoken', 'authtoken', 'oauthtoken', 'sessiontoken',
    'apikey', 'password', 'passwd', 'pwd', 'auth', 'authorization', 'bearer', 'sessionid',
    'signature', 'sig', 'secret', 'clientsecret', 'apisecret', 'privatekey', 'credential', 'credentials',
    'xamzcredential', 'xamzsignature', 'xamzsecuritytoken', 'xgoogcredential', 'xgoogsignature'
  ]);
  const strings = values => Array.isArray(values) && values.every(value => typeof value === 'string');

  function position(item) {
    const line = own(item, 'line'), offset = own(item, 'offset');
    if (!Number.isSafeInteger(line) || line < 0) return;
    return Number.isSafeInteger(offset) && offset >= 0 ? {line, offset} : {line};
  }

  function exportableLink(href) {
    if (!globalThis.PhiOrigin4?.safeLink?.(href)) return false;
    const url = new URL(href);
    // Fragments may contain parameters after a route. Match decoded field
    // names only; ordinary identifiers like "id" and "code" are retained.
    const fragment = new URLSearchParams(url.hash.slice(1).replace(/\?/g, '&'));
    for (const params of [url.searchParams, fragment]) {
      for (const key of params.keys()) {
        if (credentialParams.has(key.toLowerCase().replace(/[\s_.-]/g, ''))) return false;
      }
    }
    return true;
  }

  function inlineContent(row, out) {
    const calculations = own(row, 'calculations');
    if (Array.isArray(calculations)) {
      out.calculations = [];
      for (const item of calculations) {
        const place = position(item), {value, kind} = pick(item, ['value', 'kind']);
        if (place && out.lines[place.line]?.[place.offset] === '\ufffc' &&
            typeof value === 'string' && calculationKinds.has(kind)) {
          out.calculations.push({...place, value, kind});
        }
      }
    }
    const links = own(row, 'links');
    if (Array.isArray(links)) {
      out.links = [];
      for (const item of links) {
        const {line, start, end, href} = pick(item, ['line', 'start', 'end', 'href']);
        if (![line, start, end].every(Number.isSafeInteger) || line < 0 || line >= out.lines.length ||
            start < 0 || start >= end || end > out.lines[line].length) continue;
        // Retain the exact address as data. Parsing must not normalize it.
        if (exportableLink(href)) out.links.push({line, start, end, href});
      }
    }
  }

  function source(row, key, monthlyFiles) {
    if (!D.isDate(key + '-01') || !record(row)) return;
    const out = pick(row, ['title', 'first', 'last', 'digest']);
    // Line positions and UTF-16 offsets refer to the original, untrimmed text.
    const lines = own(row, 'lines');
    if (!strings(lines)) return;
    out.lines = lines.slice();
    out.runs = [];
    for (const run of list(own(row, 'runs'))) {
      if (!Array.isArray(run)) continue;
      const [line, start, end, color, flags] = run;
      if ([line, start, end, flags].every(Number.isSafeInteger) && colors.has(color)) {
        out.runs.push([line, start, end, color, flags]);
      }
    }
    out.sections = list(own(row, 'sections')).map(item => pick(item, ['label', 'line']));
    inlineContent(row, out);
    const tables = own(row, 'tables');
    if (Array.isArray(tables)) {
      out.tables = [];
      for (const table of tables) {
        const place = position(table), rows = own(table, 'rows');
        if (place && Array.isArray(rows) && rows.every(strings)) {
          out.tables.push({...place, rows: rows.map(cells => cells.slice())});
        }
      }
    }
    // Keep every placement, including repeated uses of a single file.
    out.assets = [];
    for (const asset of list(own(row, 'assets'))) {
      const place = position(asset), {file, role, label} = pick(asset, ['file', 'role', 'label']);
      if (!place || typeof file !== 'string' || !/^[a-f0-9]{32}$/.test(file)) continue;
      if (assetRoles.has(role)) place.role = role;
      if (typeof label === 'string') place.label = label;
      if (monthlyFiles) {
        const meta = own(monthlyFiles, file);
        if (record(meta)) out.assets.push({...place, ...pick(meta, ['name', 'size'])});
      } else out.assets.push({...place, file});
    }
    return out;
  }

  function projectOrigin(value, sources) {
    if (!sources || !record(value)) return;
    const {month, line, end} = pick(value, ['month', 'line', 'end']);
    const entry = typeof month === 'string' && own(sources, month);
    if (entry && Number.isSafeInteger(line) && Number.isSafeInteger(end) &&
        line >= 0 && line < end && end <= entry.lines.length) return {month, line, end};
  }

  function sourced(row, keys, sources) {
    const out = pick(row, keys);
    const origin = projectOrigin(own(row, 'origin'), sources);
    if (origin) out.origin = origin;
    return out;
  }

  function reviews(rows, keys, sources, selected) {
    return keyed(rows, (row, date) => {
      if (!D.isDate(date) || (selected && !selected.has(date))) return;
      const item = sourced(row, keys, sources);
      if (keys === daily && !(Number.isSafeInteger(item.runGap) && item.runGap > 0)) delete item.runGap;
      return item;
    });
  }

  function rules(input) {
    const out = {};
    for (const key of stages) out[key] = list(input?.[key]).map(row => pick(row, ['from', 'label', 'n', 'boundary']));
    out.counts = [0, 1, 2].map(i => list(input?.counts?.[i]).map(row => pick(row, ['from', 'n', 'step'])));
    if (record(input?.overrides)) out.overrides = keyed(input.overrides, (row, date) => {
      if (!D.isDate(date)) return;
      const item = pick(row, stages);
      if (Array.isArray(row.counts)) item.counts = [0, 1, 2].map(i => Number.isFinite(row.counts[i]) ? row.counts[i] : null);
      return item;
    });
    return out;
  }

  function settings(source, seen, showCounts = true) {
    const out = seen ? {} : pick(source, ['createdOn', 'sample']);
    if (showCounts && Array.isArray(source?.counterNames)) {
      out.counterNames = [0, 1, 2].map(i => typeof source.counterNames[i] === 'string' ? source.counterNames[i] : '');
    }
    if (record(source?.legend)) out.legend = pick(source.legend, legend.filter(k => !seen || seen.has(k)));
    if (!seen && record(source?.quickTemplate)) out.quickTemplate = pick(source.quickTemplate, [...slots, 'project']);
    return out;
  }

  function workLog(log, days, planned = true) {
    return keyed(log, (value, date) => {
      if (!D.isDate(date) || !Number.isInteger(value) || value < 0 || value > 1440) return;
      if (days) {
        const day = days.get(date);
        if (!day) return;
        day.minutes = (day.minutes ?? 0) + value;
        if (!planned) {
          day.otherMinutes = (day.otherMinutes ?? 0) + value;
          return;
        }
      }
      return value;
    });
  }

  function followLog(log, days) {
    return keyed(log, row => {
      if (D.isDate(row?.date) && (!days || days.has(row.date))) {
        return pick(row, ['date', 'note', 'at', 'next']);
      }
    });
  }

  function project(row) {
    const out = pick(row, ['id', 'name', 'color', 'description', 'goal', 'status', 'startDate', 'endDate']);
    if (record(row.defaults)) out.defaults = pick(row.defaults, [...slots, 'category']);
    if (record(row.stages)) out.stages = keyed(row.stages, s => pick(s, ['name', 'from', 'to', 'n', 'note']));
    if (record(row.milestones)) out.milestones = keyed(row.milestones, m => pick(m, ['title', 'date', 'done', 'note']));
    return out;
  }

  function reference(row, sources) {
    const out = sourced(row, ['id', 'title', 'category', 'body', 'starred', 'updated', 'project', 'archived', 'hidePreview'], sources);
    const origins = own(row, 'origins');
    if (Array.isArray(origins)) out.origins = origins.map(item => projectOrigin(item, sources)).filter(Boolean);
    for (const key of ['tags', 'tasks']) {
      if (Array.isArray(row[key])) out[key] = row[key].filter(value => typeof value === 'string');
    }
    if (record(row.checklist)) out.checklist = keyed(row.checklist, item => pick(item, ['text', 'done', 'order', 'task']));
    return out;
  }

  function series(row) {
    const out = pick(row, ['start', 'end', 'kind', 'interval', 'monthly', 'stopped']);
    out.weekdays = list(row.weekdays).filter(n => Number.isInteger(n) && n >= 1 && n <= 7);
    out.skip = keyed(row.skip, (v, date) => v === true && D.isDate(date) ? true : undefined);
    out.template = pick(row.template, [...content, 'dueTime']);
    return out;
  }

  function file(row, id) {
    if (!/^[a-f0-9]{32}$/.test(id) || row?.id !== id) return;
    const out = pick(row, ['id', 'name', 'size', 'type', 'added']);
    out.links = keyed(row.links, (v, key) => v === true && /^(tasks|projects|refs):.+$/s.test(key) ? true : undefined);
    return out;
  }

  function full(state) {
    const rows = own(state, 'sources');
    const sources = record(rows) ? keyed(rows, source) : undefined;
    const out = {
      ...header('full'),
      tasks: list(state.tasks).map(row => {
        const task = sourced(row, [...fields, 'seriesId', 'seriesDate'], sources);
        if (record(row.workLog)) task.workLog = workLog(row.workLog);
        if (record(row.followLog)) task.followLog = followLog(row.followLog);
        return task;
      }),
      projects: list(state.projects).map(project),
      refs: list(state.refs).map(row => reference(row, sources)),
      daily: reviews(state.daily, daily, sources), weekly: reviews(state.weekly, weekly, sources),
      rules: rules(state.rules), settings: settings(state.settings)
    };
    if (record(state.categories)) out.categories = keyed(state.categories, row => {
      const item = pick(row, ['name']);
      if (record(row.defaults)) item.defaults = pick(row.defaults, [...slots, 'project']);
      return item;
    });
    if (record(state.templates)) out.templates = keyed(state.templates, row => pick(row, ['name', 'favorite', ...content]));
    if (record(state.series)) out.series = keyed(state.series, series);
    if (record(state.reflections)) out.reflections = keyed(state.reflections, row => pick(row, reflection));
    if (record(state.files)) out.files = keyed(state.files, file);
    if (sources) out.sources = sources;
    globalThis.PhiArchive3?.portable?.(out);
    return out;
  }

  function month(state, iso) {
    if (!D.isDate(iso) || iso < '1901-01-01' || iso > '2199-12-31') {
      throw new RangeError('请选择 1901 年至 2199 年之间的有效日期。');
    }
    const prefix = iso.slice(0, 7);
    const selected = source(own(own(state, 'sources'), prefix), prefix, state.files || {});
    const sources = selected ? {[prefix]: selected} : undefined;
    const safeRules = rules(state.rules);
    const ordinary = {...safeRules, overrides: undefined}, weekLabels = {};
    const dates = D.grid(iso).filter(date => date.startsWith(prefix));
    const days = dates.map(date => {
      const monday = D.monday(date), labels = D.labels(date, safeRules);
      // The HTML heading uses the first visible day's ordinary labels. That
      // day may be the only visible day of its week and have its own override.
      if (!Object.hasOwn(weekLabels, monday)) {
        weekLabels[monday] = pick(safeRules.overrides?.[date] ? D.labels(date, ordinary) : labels, stages);
      }
      // Very large finite steps can overflow when multiplied by elapsed days.
      labels.counts = labels.counts.map(n => Number.isFinite(n) ? n : null);
      const day = {date, monday, labels, minutes: null, otherMinutes: null};
      // The streak may start before this month. Never save it as a daily anchor.
      const gap = globalThis.PhiRunGap?.days?.(state, date);
      if (gap !== undefined) day.noRunDays = Number.isSafeInteger(gap) && gap > 0 ? gap : null;
      return day;
    });
    const byDate = new Map(days.map(day => [day.date, day]));
    const mondays = new Set(days.map(day => day.monday));
    const tasks = [], links = new Map(), projects = new Set(), categories = new Set(), seen = new Set();
    const totals = {tasks: 0, done: 0, follow: 0, minutes: null, recordedDays: 0};
    for (const row of list(state.tasks)) {
      if (!D.isDate(row.date)) continue;
      if (!byDate.has(row.date)) {
        workLog(row.workLog, byDate, false);
        continue;
      }
      const task = sourced(row, fields, sources);
      if (typeof row.seriesId === 'string' && row.seriesId && D.isDate(row.seriesDate)) task.recurring = true;
      if (task.done) totals.done++;
      else { delete task.completedOn; delete task.completedAt; }
      if (task.follow) totals.follow++;
      else delete task.followDate;
      if (record(row.workLog)) {
        const log = workLog(row.workLog, byDate);
        if (Object.keys(log).length) task.workLog = log;
      }
      if (record(row.followLog)) {
        const log = followLog(row.followLog, byDate);
        if (Object.keys(log).length) task.followLog = log;
      }
      if (task.project) projects.add(task.project);
      if (task.category) categories.add(task.category);
      seen.add(task.color);
      if (task.originalMark === '⭕') seen.add('circle');
      if (task.originalMark === '❌') seen.add('cross');
      tasks.push(task);
      links.set('tasks:' + task.id, task);
    }
    totals.tasks = tasks.length;
    for (const day of days) {
      if (day.minutes === null) continue;
      totals.recordedDays++;
      totals.minutes = (totals.minutes ?? 0) + day.minutes;
    }
    // No global file index, opaque IDs, non-task associations or file bytes.
    for (const row of Object.values(state.files || {})) {
      for (const key of Object.keys(row.links || {})) {
        const task = links.get(key);
        if (task && row.links[key] === true) (task.attachments ??= []).push(pick(row, ['name', 'size']));
      }
    }
    // A generated ID retains the series and original date even if its task
    // later moves or is detached. Alias only after resolving file links.
    let serial = 0;
    for (const task of tasks) {
      if (!/^r-.+-\d{4}-\d{2}-\d{2}$/s.test(task.id)) continue;
      let id;
      do { id = 'month-task-' + (++serial); }
      while (links.has('tasks:' + id) || projects.has(id) || categories.has(id));
      task.id = id;
    }
    const out = {
      ...header('month'), month: prefix, days, weekLabels, totals, tasks,
      projects: list(state.projects).filter(p => projects.has(p.id)).map(p => pick(p, ['id', 'name', 'color'])),
      daily: reviews(state.daily, daily, sources, byDate), weekly: reviews(state.weekly, weekly, sources, mondays),
      settings: settings(state.settings, seen, days.some(day => day.labels.counts.some(Number.isFinite)))
    };
    if (categories.size) out.categories = keyed(state.categories, (row, id) => {
      if (categories.has(id)) return pick(row, ['name']);
    });
    const key = 'month-' + prefix, review = own(state.reflections, key);
    if (review?.kind === 'month' && review.start === dates[0] && review.end === dates.at(-1)) {
      out.reflections = {[key]: pick(review, reflection)};
    }
    if (sources) out.sources = sources;
    globalThis.PhiArchive3?.portable?.(out);
    return out;
  }

  globalThis.PhiArchiveData = Object.freeze({full, month});
})();
