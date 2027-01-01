// Check the plaintext returned by PhiVault before replacing any live state.
// Only static field names and row numbers appear in errors.
(() => {
  'use strict';

  function check(ok, message) {
    if (!ok) throw new Error(message);
  }

  const forbidden = new Set(['__proto__', 'prototype', 'constructor']);
  const text = value => typeof value === 'string';
  const bool = value => typeof value === 'boolean';
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const filled = value => text(value) && value.trim() !== '';
  const id = value => filled(value) && !forbidden.has(value);
  const firstDate = '1901-01-01', lastDate = '2199-12-31';
  const date = (value, first = firstDate, last = lastDate) =>
    globalThis.PhiDate.isDate(value) && value >= first && value <= last;
  const clock = value => text(value) && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
  const due = value => text(value) && date(value.slice(0, 10)) &&
    value[10] === 'T' && clock(value.slice(11));
  const stamp = value => text(value) && date(value.slice(0, 10)) &&
    (value.length === 10 || /^T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?$/.test(value.slice(10)));
  const blankOr = test => value => value === '' || test(value);
  const oneOf = (...choices) => value => choices.includes(value);
  const scale = max => value => Number.isInteger(value) && value >= 0 && value <= max;
  const color = oneOf('', 'blue', 'pink', 'orange', 'purple', 'mint', 'none');

  // Unknown fields survive unchanged. Inspect their descriptors too, without
  // calling getters, toJSON or any other function supplied in the data.
  function checkData(value, path = new Set()) {
    if (value === null || text(value) || bool(value) || Number.isFinite(value)) return;
    check(typeof value === 'object', '资料含有无法保存的数据类型。');
    const array = Array.isArray(value);
    const proto = Object.getPrototypeOf(value);
    check(array ? proto === Array.prototype : proto === Object.prototype || proto === null,
      '资料含有非普通对象。');
    check(!path.has(value), '资料中有循环引用。');
    check(path.size < 128, '资料嵌套层数过多。');
    path.add(value);
    let index = 0;
    for (const key of Reflect.ownKeys(value)) {
      if (array && key === 'length') continue;
      check(text(key) && !forbidden.has(key), '资料含有不安全的字段名。');
      if (array) check(key === String(index++), '列表格式错误。');
      const field = Object.getOwnPropertyDescriptor(value, key);
      check(field.enumerable && Object.hasOwn(field, 'value'), '资料含有非数据字段。');
      checkData(field.value, path);
    }
    if (array) check(index === value.length, '列表中有缺失项。');
    path.delete(value);
  }

  function optional(row, fields, label) {
    for (const [key, valid] of Object.entries(fields)) {
      if (Object.hasOwn(row, key)) check(valid(row[key]), label + '的 ' + key + ' 字段无效。');
    }
  }

  const template = {
    start: blankOr(clock), end: blankOr(clock), project: blankOr(id),
    color, urgency: scale(3), mode: oneOf('', 'ai', 'mix', 'manual')
  };
  const minutes = scale(1440);
  // Missing days have unknown effort. A recorded zero is an explicit value.
  const workLog = values => record(values) && Object.entries(values).every(
    ([iso, value]) => date(iso) && minutes(value));
  const task = {
    ...template, due: blankOr(due), done: bool, follow: bool,
    followDate: blankOr(date), note: text, completedAt: blankOr(stamp),
    completedOn: blankOr(date), workLog, originalMark: oneOf('', '⭕', '❌')
  };
  const project = {name: text, color, description: text};
  const reference = {title: text, category: text, body: text, starred: bool, updated: blankOr(stamp)};
  const weekly = {rating: scale(5), extra: bool, note: text};
  const daily = {...weekly, wake: blankOr(clock), run: oneOf('', 'yes', 'no'), runGap: value => Number.isSafeInteger(value) && value>0 && value<1000000, recovery: bool};
  const settings = {
    counterNames: values => Array.isArray(values) && values.length === 3 && values.every(text),
    createdOn: date, sample: bool,
    legend: item => record(item) && Object.entries(item).every(([key,value]) =>
      ['blue','pink','orange','purple','mint','circle','cross'].includes(key) && text(value) && value.length <= 30)
  };

  function checkSettings(row) {
    check(record(row), '设置缺失或格式错误。');
    optional(row, settings, '设置');
    if (!Object.hasOwn(row, 'quickTemplate')) return;
    const values = row.quickTemplate;
    check(record(values), '自定义模板格式错误。');
    optional(values, template, '自定义模板');
    // Existing tasks can have only an end time. New templates must produce
    // an editable slot. An earlier end time indicates the following day.
    check(!values.end || (values.start && values.start !== values.end), '自定义模板的起止时间无效。');
    for (const key of ['id', 'title', 'date', 'due', 'done', 'follow', 'followDate', 'note',
      'completedAt', 'completedOn', 'workLog', 'originalMark', 'followLog', 'origin', 'origins', 'seriesId', 'seriesDate', 'seriesException']) {
      check(!Object.hasOwn(values, key), '自定义模板中不能包含事项内容或状态。');
    }
  }

  function reviews(rows, fields, label) {
    check(record(rows), label + '记录缺失或格式错误。');
    for (const [iso, row] of Object.entries(rows)) {
      // The week containing 1901-01-01 started on the previous Monday.
      check(date(iso, fields === weekly ? '1900-12-31' : firstDate), label + '日期无效或超出可用范围。');
      if (fields === weekly) {
        check(new Date(iso + 'T00:00:00Z').getUTCDay() === 1, '周评必须以周一的日期保存。');
      }
      check(record(row), label + '记录格式错误。');
      optional(row, fields, label);
      if (fields === daily && Object.hasOwn(row,'runGap')) check(row.run==='no','连续未跑天数必须对应未跑记录。');
    }
  }

  function checkRules(rules) {
    check(record(rules), '日历规则缺失或格式错误。');
    for (const key of ['term', 'project', 'phase']) {
      check(Array.isArray(rules[key]), key + ' 规则列表缺失或格式错误。');
      for (const row of rules[key]) {
        check(record(row) && date(row.from) && text(row.label) && Number.isSafeInteger(row.n),
          key + ' 规则的起始日期、名称或编号无效。');
      }
    }
    check(Array.isArray(rules.counts) && rules.counts.length === 3, '应包含三组计数规则。');
    for (const rows of rules.counts) {
      check(Array.isArray(rows), '计数规则列表无效。');
      for (const row of rows) {
        // The example countdowns can stop just after the last visible year.
        const last = row?.n === 0 && row.step === 0 ? '2200-12-31' : lastDate;
        check(record(row) && date(row.from, firstDate, last) && Number.isFinite(row.n) && Number.isFinite(row.step),
          '计数规则的起始日期、数值或步长无效。');
      }
    }
    if (!Object.hasOwn(rules, 'overrides')) return;
    check(record(rules.overrides), '单日设置格式错误。');
    const fields = {
      term: text, project: text, phase: text,
      counts: values => Array.isArray(values) && values.length === 3 &&
        values.every(n => n === null || Number.isFinite(n))
    };
    for (const [iso, row] of Object.entries(rules.overrides)) {
      check(date(iso) && record(row), '单日设置的日期或格式无效。');
      optional(row, fields, '单日设置');
    }
  }

  function validate(state) {
    checkData(state);
    check(record(state), '资料库格式错误。');
    check(state.version === 1, '资料库版本缺失或不支持。');
    const ids = new Set();
    for (const [rows, fields, label] of [
      [state.tasks, task, '日程'], [state.projects, project, '项目'], [state.refs, reference, '资料']
    ]) {
      check(Array.isArray(rows), label + '列表缺失或格式错误。');
      for (const [i, row] of rows.entries()) {
        const item = '第 ' + (i + 1) + ' 条' + label;
        check(record(row) && id(row.id), item + '的标识无效。');
        check(!ids.has(row.id), item + '的标识重复。');
        ids.add(row.id);
        if (fields === task) {
          check(filled(row.title), item + '的标题为空或格式有误。');
          check(date(row.date), item + '的日期无效或超出 1901 至 2199 年。');
          check(row.done === true || !row.completedOn, item + '尚未完成，不能保留完成日期。');
        }
        optional(row, fields, item);
      }
    }
    reviews(state.daily, daily, '日评');
    reviews(state.weekly, weekly, '周评');
    checkRules(state.rules);
    checkSettings(state.settings);
    for (const validator of ['PhiCatalog','PhiRepeat','PhiPlans','PhiLibrary3','PhiReflection','PhiFollow3','PhiFilesMeta','PhiOrigin4']){
      const module=globalThis[validator];
      if(module?.validate)module.validate(state);
    }
    return state;
  }

  globalThis.PhiSchema = Object.freeze({validate});
})();
