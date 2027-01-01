// Optional task categories, project defaults and named templates. The existing
// quick template and reference categories have separate schemas.
(() => {
  'use strict';

  const record = x => x !== null && typeof x === 'object' && !Array.isArray(x) &&
    (Object.getPrototypeOf(x) === Object.prototype || Object.getPrototypeOf(x) === null);
  const own = (obj, key) => obj != null ? Object.getOwnPropertyDescriptor(obj, key)?.value : undefined;
  const text = x => typeof x === 'string';
  const id = x => text(x) && x.trim() !== '' && !['__proto__', 'prototype', 'constructor'].includes(x);
  const link = x => x === '' || id(x);
  const name = x => text(x) && x.length > 0 && x.length <= 80 && x === x.trim();
  const clock = x => text(x) && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x);
  const time = x => x === '' || clock(x);
  const shared = {
    start: time, end: time,
    color: x => ['', 'blue', 'pink', 'orange', 'purple', 'mint', 'none'].includes(x),
    urgency: x => Number.isInteger(x) && x >= 0 && x <= 3,
    mode: x => ['', 'ai', 'mix', 'manual'].includes(x)
  };
  const categoryDefaults = {...shared, project: link};
  const projectDefaults = {...shared, category: link};
  const attributes = {...shared, project: link, category: link};
  const fields = {
    ...attributes,
    title: x => text(x) && x.length <= 4096,
    note: x => text(x) && x.length <= 80000
  };
  const templateFields = {...fields, name, favorite: x => typeof x === 'boolean'};

  // Keep the two times together. An earlier end denotes the following day.
  function validSlot(row) {
    const start = own(row, 'start'), end = own(row, 'end');
    return (start === undefined || time(start)) &&
      (end === undefined || end === '' || (clock(end) && clock(start) && end !== start));
  }

  function check(ok, message) {
    if (!ok) throw new Error(message);
  }

  function checkFields(row, allowed, label) {
    check(record(row), label + '格式错误。');
    for (const key of Reflect.ownKeys(row)) {
      check(Object.hasOwn(allowed, key) && Object.prototype.propertyIsEnumerable.call(row, key) &&
        allowed[key](own(row, key)), label + '含有不支持的字段或字段值。');
    }
    check(validSlot(row), label + '的起止时间无效。');
    return true;
  }

  const categoryFields = {name, defaults: row => checkFields(row, categoryDefaults, '分类默认值')};

  function validate(data) {
    check(record(data), '资料库格式错误。');
    for (const [kind, allowed, label] of [
      ['categories', categoryFields, '事项分类'], ['templates', templateFields, '事项模板']
    ]) {
      if (!Object.hasOwn(data, kind)) continue;
      const map = own(data, kind);
      check(record(map), label + '列表格式错误。');
      for (const key of Reflect.ownKeys(map)) {
        check(id(key) && Object.prototype.propertyIsEnumerable.call(map, key), label + '标识无效。');
        const row = own(map, key);
        check(name(own(row, 'name')), label + '名称需填写 1 至 80 个字符，首尾不能有空格。');
        checkFields(row, allowed, label);
      }
    }
    // Only check the extensions on existing records. A concurrent deletion may
    // leave a well-formed link without a target, which is safe to retain.
    for (const key of ['tasks', 'projects']) {
      if (!Object.hasOwn(data, key)) continue;
      const rows = own(data, key);
      check(Array.isArray(rows), '日程或项目列表格式错误。');
      for (const row of rows) {
        check(record(row), '日程或项目格式错误。');
        if (key === 'tasks' && Object.hasOwn(row, 'category')) {
          check(link(own(row, 'category')), '事项分类标识无效。');
        }
        if (key === 'projects' && Object.hasOwn(row, 'defaults')) {
          checkFields(own(row, 'defaults'), projectDefaults, '项目默认值');
        }
      }
    }
    return data;
  }

  function lookup(data, kind, key) {
    const row = id(key) && own(own(data, kind), key);
    return record(row) ? row : undefined;
  }
  const category = (data, key) => lookup(data, 'categories', key);
  const template = (data, key) => lookup(data, 'templates', key);
  const hasSource = row => row != null && (Object.hasOwn(row, 'origin') || Object.hasOwn(row, 'origins'));

  function entries(data, kind) {
    if (kind !== 'categories' && kind !== 'templates') return [];
    return Object.entries(own(data, kind) || {}).sort(([, a], [, b]) =>
      Number(!!b.favorite) - Number(!!a.favorite) || a.name.localeCompare(b.name, 'zh-CN'));
  }

  // Apply only configured values. Blank text and stale links should leave
  // the draft intact, while urgency 0 and color 'none' are explicit choices.
  function presets(source, data) {
    const result = {};
    if (!record(source)) return result;
    // Imported text stays in the original item. Explicit template entries
    // (including the opt-in title and note controls) have no source pointer.
    const imported = hasSource(source);
    const slot = validSlot(source);
    for (const [key, valid] of Object.entries(imported ? attributes : fields)) {
      const value = own(source, key);
      if (!valid(value) || (text(value) && !value.trim())) continue;
      if ((key === 'start' || key === 'end') && !slot) continue;
      if (key === 'category' && !category(data, value)) continue;
      if (key === 'project') {
        const project = data?.projects?.find(p => p.id === value);
        if (!project || (imported && ['paused', 'archived'].includes(project.status))) continue;
      }
      result[key] = value;
    }
    return result;
  }

  function fromTask(task, data) {
    const title = hasSource(task) ? '' : own(task, 'title');
    const short = text(title) ? title.trim().replace(/[\r\n]+/g, ' ').slice(0, 80).replace(/[\uD800-\uDBFF]$/, '').trimEnd() : '';
    return {name: short || '新模板', ...presets(task, data)};
  }

  function unlinkProject(data, key) {
    if (!id(key)) return;
    for (const row of Object.values(data.categories || {})) {
      if (row.defaults?.project === key) delete row.defaults.project;
    }
    for (const row of Object.values(data.templates || {})) {
      if (row.project === key) delete row.project;
    }
  }

  globalThis.PhiCatalog = Object.freeze({
    validate, category, template, entries, presets, fromTask, unlinkProject
  });
})();
