(() => {
  'use strict';

  // PhiSchema checks that the full snapshot contains only plain JSON data.
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);
  const filled = value => typeof value === 'string' && value.trim() !== '';
  const id = value => filled(value) && !['__proto__', 'prototype', 'constructor'].includes(value);
  const link = value => value === '' || id(value);
  const time = value => value === '' || (typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value));
  const date = value => globalThis.PhiDate.isDate(value) && value >= '1901-01-01' && value <= '2199-12-31';
  const fields = ['title', 'start', 'end', 'project', 'category', 'color', 'urgency', 'mode', 'note', 'dueTime'];

  function check(ok, message) {
    if (!ok) throw new Error(message);
  }

  function validateTemplate(t) {
    // Never copy an occurrence's ID, completion state or work log into every new task.
    check(record(t) && Object.keys(t).length === fields.length && fields.every(key => Object.hasOwn(t, key)),
      '重复事项模板的字段缺失或包含多余内容。');
    check(filled(t.title) && t.title.length <= 4096, '重复事项名称不能为空或超过 4096 个字符。');
    check(typeof t.note === 'string' && t.note.length <= 80000, '重复事项备注格式有误或超过 80000 个字符。');
    check(time(t.start) && time(t.end) && (!t.end || (t.start && t.start !== t.end)),
      '请检查重复事项的起止时间。结束时间必须有对应的开始时间，且两者不能相同。');
    check(time(t.dueTime), '重复事项的截止时间无效。');
    check(link(t.project) && link(t.category), '重复事项的项目或分类标识无效。');
    check(['', 'blue', 'pink', 'orange', 'purple', 'mint', 'none'].includes(t.color), '重复事项的颜色无效。');
    check(Number.isInteger(t.urgency) && t.urgency >= 0 && t.urgency <= 3, '重复事项的紧急程度无效。');
    check(['', 'ai', 'mix', 'manual'].includes(t.mode), '重复事项的执行方式无效。');
    return t;
  }

  function validateSeries(series) {
    check(record(series), '重复安排格式无效。');
    globalThis.PhiRepeatDates.validateRule(series);
    validateTemplate(series.template);
    return series;
  }

  function validate(state) {
    check(record(state) && Array.isArray(state.tasks), '重复安排缺少有效的事项列表。');
    if (Object.hasOwn(state, 'series')) {
      check(record(state.series), '重复安排列表格式无效。');
      for (const [key, series] of Object.entries(state.series)) {
        check(id(key), '重复安排的标识无效。');
        validateSeries(series);
      }
    }

    // A moved task retains its original occurrence date. Sync can retain a
    // task after the rule was removed or shortened on another device.
    const seen = new Set();
    for (const task of state.tasks) {
      check(record(task), '重复事项格式无效。');
      if (!Object.hasOwn(task, 'seriesId') && !Object.hasOwn(task, 'seriesDate') &&
          !Object.hasOwn(task, 'seriesException')) continue;
      check(id(task.seriesId) && date(task.seriesDate), '重复事项的关联标识或原始日期无效。');
      check(!Object.hasOwn(task, 'seriesException') || task.seriesException === true, '重复事项的例外标记无效。');
      const key = JSON.stringify([task.seriesId, task.seriesDate]);
      check(!seen.has(key), '同一重复安排在同一原始日期存在多条事项。');
      seen.add(key);
    }
    return state;
  }

  globalThis.PhiRepeatSchema = Object.freeze({validate, validateTemplate, validateSeries});
})();
