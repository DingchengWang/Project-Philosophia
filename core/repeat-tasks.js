(() => {
  'use strict';

  // Only schedule/content fields travel between an occurrence and its series.
  // The full editor writes defaults even when a sparse occurrence is unchanged.
  const defaults = {
    title: '', start: '', end: '', project: '', category: '', color: 'none',
    urgency: 0, mode: '', note: ''
  };
  const fields = Object.keys(defaults);
  const taskKeys = new Set([
    ...fields, 'id', 'date', 'due', 'seriesId', 'seriesDate', 'seriesException',
    'done', 'completedOn', 'completedAt', 'follow', 'followDate', 'workLog', 'originalMark'
  ]);
  const value = (row, key) => row[key] || defaults[key];
  const linked = t => typeof t?.seriesId === 'string' && !!t.seriesId.trim() &&
    globalThis.PhiDate.isDate(t.seriesDate);

  function unlinked(t) {
    const {seriesId, seriesDate, seriesException, ...copy} = t;
    return copy;
  }

  function templateOf(t) {
    const template = {};
    for (const key of fields) template[key] = value(t, key);
    // Imported notes may quote the original record. Only repeat a newly entered note.
    if (t.origin) template.note = '';
    // A deadline on a different day belongs to the original task alone.
    template.dueTime = t.due && t.due.slice(0, 10) === t.date ? t.due.slice(11) : '';
    return template;
  }

  function makeTask(seriesId, iso, template) {
    // Independent devices materializing this occurrence must agree on one ID.
    const t = {id: `r-${seriesId}-${iso}`, date: iso, seriesId, seriesDate: iso};
    for (const key of fields) {
      const v = value(template, key);
      if (v !== defaults[key]) t[key] = v;
    }
    if (template.dueTime) t.due = iso + 'T' + template.dueTime;
    return t;
  }

  function onEdit(before, after) {
    if (!linked(before)) return;
    after.seriesId = before.seriesId;
    after.seriesDate = before.seriesDate;
    if (before.seriesException || before.date !== after.date ||
        (before.due || '') !== (after.due || '') ||
        (before.originalMark || '') !== (after.originalMark || '') ||
        fields.some(key => value(before, key) !== value(after, key))) {
      after.seriesException = true;
    }
  }

  function onDelete(data, t) {
    if (!linked(t) || !data.series || !Object.hasOwn(data.series, t.seriesId)) return;
    const series = data.series[t.seriesId];
    (series.skip ??= {})[t.seriesDate] = true;
  }

  function protectedTask(t) {
    // Status is reversible. Preserve an explicit zero-minute log and any
    // extension data that cannot be recreated from the template.
    return !!(t.seriesException || t.done || t.completedOn || t.completedAt ||
      t.follow || t.followDate || t.originalMark || Object.keys(t.workLog || {}).length ||
      (t.seriesDate && t.date !== t.seriesDate) || (t.due && t.due.slice(0, 10) !== t.date) ||
      Object.keys(t).some(key => !taskKeys.has(key)));
  }

  globalThis.PhiRepeatTasks = Object.freeze({
    linked, unlinked, onEdit, onDelete, protectedTask, makeTask, templateOf
  });
})();
