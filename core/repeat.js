(() => {
  'use strict';

  const D = globalThis.PhiDate;
  const calendar = globalThis.PhiRepeatDates;
  const tasks = globalThis.PhiRepeatTasks;
  const schema = globalThis.PhiRepeatSchema;

  function sameContent(t, template) {
    const current = tasks.templateOf(t);
    return Object.keys(current).every(k => current[k] === (k === 'color' ? template[k] || 'none' : template[k]));
  }

  function checkId(id) {
    if (typeof id !== 'string' || !id.trim() || ['__proto__', 'prototype', 'constructor'].includes(id)) {
      throw new Error('重复安排的标识无效。');
    }
  }

  // These links are stored on their source records, outside the task itself.
  // A bulk change must not silently orphan a file, reference or checklist link.
  function referencedTasks(data) {
    const ids = new Set();
    for (const file of Object.values(data.files || {})) {
      for (const link of Object.keys(file.links || {})) {
        if (link.startsWith('tasks:')) ids.add(link.slice(6));
      }
    }
    for (const ref of data.refs || []) {
      for (const id of ref.tasks || []) ids.add(id);
      for (const item of Object.values(ref.checklist || {})) if (item.task) ids.add(item.task);
    }
    return ids;
  }

  // Build a read-only preview. Original dates own the slots even when a single
  // task moves. Starting from a past task uses it as a template only. An
  // explicitly selected calendar range can still create a historical series.
  function plan(data, id, rule, {today = D.today(), sourceId = ''} = {}) {
    checkId(id);
    schema.validateSeries(rule);
    if (!D.isDate(today)) throw new Error('当前日期无效。');
    const old = Object.hasOwn(data.series || {}, id) ? data.series[id] : null;
    const source = sourceId && data.tasks.find(t => t.id === sourceId);
    if (sourceId && (!source || tasks.linked(source) || old)) {
      throw new Error('原事项已改变，请重新打开。');
    }
    const dates = calendar.dates(rule).filter(iso => (!old && !source) || iso >= today);
    if (source && !dates.length) throw new Error('请至少保留一个今天或以后的日期。');
    if (!old && !dates.length) throw new Error('请至少保留一个符合规则的日期。');
    const pending = new Set(dates);
    const add = [], update = [], remove = [], keep = [], protectedDates = [];
    const usedIds = new Set([...data.tasks, ...(data.projects || []), ...(data.refs || [])].map(t => t.id));
    const referenced = old && referencedTasks(data);
    let adopted = false;
    for (const t of data.tasks) {
      if (source && t.id === source.id && pending.delete(t.date)) {
        // Keep its existing id, note, deadline, status and effort. Changes to
        // the template while converting only affect the other occurrences.
        const linked = {...t, seriesId: id, seriesDate: t.date};
        if (!sameContent(t, rule.template) || (t.due && t.due.slice(0, 10) !== t.date)) linked.seriesException = true;
        update.push(linked);
        adopted = true;
        continue;
      }
      if (t.seriesId !== id) continue;
      if (!old) throw new Error('重复安排标识已被使用，请重新打开。');
      const wanted = pending.delete(t.seriesDate);
      if (t.seriesDate < today) {
        keep.push(t);
      } else if (t.date < today || referenced.has(t.id) || tasks.protectedTask(t) || !sameContent(t, old.template)) {
        // Also protect an independent edit received from another client that
        // did not yet know how to mark a single-occurrence exception.
        keep.push(t);
        protectedDates.push(t.seriesDate);
      } else if (!wanted) {
        remove.push(t);
      } else if (sameContent(t, rule.template)) {
        keep.push(t);
      } else {
        update.push({...tasks.makeTask(id, t.seriesDate, rule.template), id: t.id});
      }
    }
    for (const iso of pending) {
      const t = tasks.makeTask(id, iso, rule.template);
      if (usedIds.has(t.id)) throw new Error('日期对应的事项标识已被使用。请检查原事项。');
      add.push(t);
    }

    // Bound a single expansion before materializing hundreds of copies.
    // A note shared across many dates is best kept in the library.
    const generated = add.length + update.length - Number(adopted);
    if (generated) {
      const encoded = new TextEncoder().encode(JSON.stringify(tasks.makeTask(id, rule.start, rule.template)));
      if (encoded.length * generated > (globalThis.PhiCloudBox?.maxPlain || 10*1024*1024)) {
        throw new Error('生成的事项超出同步容量。请缩短日期范围、名称或备注。');
      }
    }
    return {id, rule, dates, add, update, remove, keep, protectedDates, adopted};
  }

  // H.change supplies an isolated snapshot. Apply the rule and its rows together
  // so a single undo restores both, without reordering untouched tasks.
  function apply(data, change) {
    const replace = new Map(change.update.map(t => [t.id, t]));
    const drop = new Set(change.remove.map(t => t.id));
    const rows = data.tasks.filter(t => !drop.has(t.id)).map(t => replace.get(t.id) || t);
    const ids = new Set(rows.map(t => t.id));
    data.tasks = rows.concat(change.add.filter(t => !ids.has(t.id)));
    (data.series ??= {})[change.id] = change.rule;
  }

  function clearLink(data, field, value) {
    for (const rule of Object.values(data.series || {})) {
      if (rule.template[field] === value) rule.template[field] = '';
    }
  }

  globalThis.PhiRepeat = Object.freeze({
    ...tasks, ...calendar, ...schema, plan, apply,
    onProjectDelete: (data, id) => clearLink(data, 'project', id),
    onCategoryDelete: (data, id) => clearLink(data, 'category', id)
  });
})();
