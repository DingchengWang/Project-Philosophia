(() => {
  'use strict';

  const D = globalThis.PhiDate;
  const labels = {log: '更新进展', schedule: '安排下次跟进', pause: '暂不定期', finish: '结束跟进'};
  const date = value => D.isDate(value) && value >= '1901-01-01' && value <= '2199-12-31';
  const stamp = value => typeof value === 'string' && date(value.slice(0, 10)) &&
    /^T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{3})?Z$/.test(value.slice(10));
  const validId = value => typeof value === 'string' && value.trim() !== '' &&
    !['__proto__', 'prototype', 'constructor'].includes(value);
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
  const compare = (a, b) => a === b ? 0 : a < b ? -1 : 1;
  const planned = (a, b) => compare(a.date || '', b.date || '') ||
    compare(a.start || '24:00', b.start || '24:00') || compare(a.id, b.id);
  const byFollow = (a, b) => compare(a.followDate || '', b.followDate || '') || planned(a, b);

  function check(ok, message) {
    if (!ok) throw new Error(message);
  }

  // A historic plan, deadline and follow-up can be rescheduled independently.
  // Never suppress a date beyond the source month or one due on the day itself.
  function isHistorical(t, day, field) {
    if (!t.origin) return false;
    if (field === 'followDate') {
      if (t.followLog && Object.keys(t.followLog).length) return false;
      if (!t.followDate) return !!t.follow;
    }
    const value = t[field]?.slice(0, 10);
    return !!value && value < day && value.slice(0, 7) <= t.origin.month;
  }

  // A deadline is stored as local YYYY-MM-DDTHH:mm. Compare its calendar
  // date without shifting time zones or excluding the rest of today.
  const deadline = (t, day) => !t.done && t.due && t.due.slice(0, 10) <= day && !isHistorical(t, day, 'due');
  const past = (t, day) => !t.done && t.date && t.date < day && !isHistorical(t, day, 'date');

  function groups(state, day = D.today()) {
    check(date(day), '请选择有效的查看日期。');
    const result = {late: [], today: [], upcoming: [], undated: [], deadlines: [], past: [], imported: []};
    for (const t of state.tasks) {
      // Finishing a task and ending its follow-up are separate decisions.
      if (t.follow && !isHistorical(t, day, 'followDate')) {
        const key = !t.followDate ? 'undated' :
          t.followDate < day ? 'late' : t.followDate === day ? 'today' : 'upcoming';
        result[key].push(t);
      } else if (t.follow || (!t.done && isHistorical(t, day, 'date') &&
          (!t.due || isHistorical(t, day, 'due')))) {
        result.imported.push(t);
      }
      if (deadline(t, day)) result.deadlines.push(t);
      if (past(t, day)) result.past.push(t);
    }
    for (const key of ['late', 'today', 'upcoming', 'undated']) {
      result[key].sort(byFollow);
    }
    result.deadlines.sort((a, b) => compare(a.due, b.due) || planned(a, b));
    result.past.sort(planned);
    result.imported.sort((a, b) => Number(!!b.follow) - Number(!!a.follow) || planned(b, a));
    return result;
  }

  function counts({late, today, upcoming, undated, deadlines, past}) {
    const follow = new Set([...late, ...today, ...upcoming, ...undated].map(t => t.id));
    const reminders = new Set([...deadlines, ...past].map(t => t.id));
    return {follow: follow.size, reminders: reminders.size, total: new Set([...follow, ...reminders]).size};
  }

  function matching(state, day, include) {
    check(date(day), '请选择有效的查看日期。');
    const rows = new Map();
    for (const t of state.tasks) {
      if (include(t)) rows.set(t.id, t);
    }
    return [...rows.values()];
  }

  function due(state, day = D.today()) {
    return matching(state, day, t => t.follow && t.followDate && t.followDate <= day &&
      !isHistorical(t, day, 'followDate')).sort(byFollow);
  }

  function reminders(state, day = D.today()) {
    return matching(state, day, t => deadline(t, day) || past(t, day));
  }

  function history(t) {
    return Object.entries(t.followLog || {}).map(([id, row]) => ({id, ...row}))
      .sort((a, b) => compare(b.date, a.date) || Date.parse(b.at) - Date.parse(a.at) || compare(a.id, b.id));
  }

  function field(row, key) {
    const property = Object.getOwnPropertyDescriptor(row, key);
    return property?.enumerable ? property.value : undefined;
  }

  function checkEntry(row) {
    check(record(row) && Reflect.ownKeys(row).length === 4, '跟进记录格式无效。');
    const note = field(row, 'note'), next = field(row, 'next');
    check(date(field(row, 'date')), '请选择有效的跟进日期。');
    check(stamp(field(row, 'at')), '跟进记录的保存时间无效。');
    check(typeof note === 'string' && note.length <= 2000 && note.trim(), '跟进记录需填写 1 至 2000 个字符。');
    check(next === '' || date(next), '请选择有效的下次跟进日期。');
  }

  function checkTask(t) {
    check(record(t), '跟进事项格式无效。');
    if (!Object.hasOwn(t, 'followLog')) return;
    const log = field(t, 'followLog');
    check(record(log), '跟进记录列表格式无效。');
    for (const key of Reflect.ownKeys(log)) {
      check(validId(key), '跟进记录标识无效。');
      checkEntry(field(log, key));
    }
  }

  function validate(state) {
    check(Array.isArray(state?.tasks), '日程列表格式无效。');
    for (const t of state.tasks) checkTask(t);
    return state;
  }

  function apply(t, input, at = new Date().toISOString(), id = globalThis.crypto.randomUUID()) {
    checkTask(t);
    check(record(input) && typeof input.action === 'string' && Object.hasOwn(labels, input.action),
      '请选择有效的跟进操作。');
    const {action, date, note = '', next = ''} = input;
    check(validId(id) && !Object.hasOwn(t.followLog || {}, id), '跟进记录标识无效或已存在。');
    check(typeof note === 'string' && note.length <= 2000, '跟进记录限 2000 个字符。');
    const followDate = action === 'log' || action === 'schedule' ? next : '';
    const entry = {date, note: note.trim() ? note : labels[action], at, next: followDate};
    checkEntry(entry);
    check(action !== 'schedule' || next !== '', '请填写下次跟进日期。');
    t.followLog ??= {};
    t.followLog[id] = entry;
    t.follow = action !== 'finish';
    t.followDate = followDate;
    return t;
  }

  globalThis.PhiFollow3 = Object.freeze({groups, counts, due, reminders, history, apply, validate, isHistorical});
})();
