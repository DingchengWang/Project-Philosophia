(() => {
  'use strict';
  const D = globalThis.PhiDate;
  const reserved = new Set(['__proto__', 'prototype', 'constructor']);
  const day = value => D.isDate(value) && value >= '1901-01-01' && value <= '2199-12-31';
  const text = (value, limit) => typeof value === 'string' && value.length <= limit;
  const named = (value, limit) => text(value, limit) && value.trim() !== '';
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === null || Object.getPrototypeOf(value) === Object.prototype);
  const byStart = (a, b) => a.from.localeCompare(b.from);

  function check(ok, message) {
    if (!ok) throw new Error(message);
  }

  function entries(project, key) {
    if (!Object.hasOwn(project, key)) return [];
    check(record(project[key]), '阶段或里程碑列表格式错误。');
    const rows = Object.entries(project[key]);
    for (const [id, row] of rows) {
      check(id.trim() && !reserved.has(id) && record(row), '阶段或里程碑的标识或内容无效。');
      check(!Object.hasOwn(row, 'note') || text(row.note, 4096), '阶段或里程碑备注最多可填写 4096 个字符。');
    }
    return rows;
  }

  function validate(state) {
    check(Array.isArray(state?.projects), '项目列表格式错误。');
    for (const p of state.projects) {
      check(record(p), '项目格式错误。');
      check(!Object.hasOwn(p, 'goal') || text(p.goal, 4096), '项目目标最多可填写 4096 个字符。');
      check(!Object.hasOwn(p, 'status') || ['active', 'paused', 'archived'].includes(p.status), '项目状态无效。');
      for (const key of ['startDate', 'endDate']) {
        check(!Object.hasOwn(p, key) || p[key] === '' || day(p[key]), '项目日期无效，请选择 1901 至 2199 年间的日期。');
      }
      check(!p.startDate || !p.endDate || p.startDate <= p.endDate, '项目结束日期不能早于开始日期。');
      const within = date => (!p.startDate || date >= p.startDate) && (!p.endDate || date <= p.endDate);
      const stages = entries(p, 'stages').map(([, row]) => row);
      for (const s of stages) {
        check(named(s.name, 120), '请填写阶段名称，最多 120 个字符。');
        check(day(s.from) && day(s.to), '阶段日期无效，请选择 1901 至 2199 年间的日期。');
        check(s.from <= s.to, '阶段结束日期不能早于开始日期。');
        check(within(s.from) && within(s.to), '阶段的起止日期须在项目期限内。');
        check(Number.isInteger(s.n) && s.n >= 1 && s.n <= 9999, '阶段起始周数须为 1 至 9999 的整数。');
      }
      stages.sort(byStart);
      for (let i = 1; i < stages.length; i++) {
        check(stages[i - 1].to < stages[i].from, '阶段日期不能重叠，起止当天均计入阶段。');
      }
      for (const [, m] of entries(p, 'milestones')) {
        check(named(m.title, 160), '请填写里程碑名称，最多 160 个字符。');
        check(day(m.date), '里程碑日期无效，请选择 1901 至 2199 年间的日期。');
        check(within(m.date), '里程碑日期须在项目期限内。');
        check(typeof m.done === 'boolean', '里程碑的完成状态无效。');
      }
    }
    return state;
  }

  const rows = map => Object.entries(map || {}).map(([id, row]) => ({...row, id}));
  const byDay = (a, b) => a.date.localeCompare(b.date);
  const weeksSince = (start, date) => D.diff(D.monday(date), D.monday(start)) / 7;

  function summary(state, id, date = D.today()) {
    const project = state.projects.find(p => p.id === id);
    if (!project) return null;
    check(day(date), '查看项目的日期无效。');
    const {startDate, endDate, status = 'active'} = project;
    const period = startDate && date < startDate ? 'before' : endDate && date > endDate ? 'after' : 'during';
    const week = startDate && period === 'during' ? 1 + weeksSince(startDate, date) : null;
    const tasks = state.tasks.filter(t => t.project === id)
      .sort((a, b) => byDay(a, b) || (a.start || '99').localeCompare(b.start || '99'));
    const refs = state.refs.filter(r => r.project === id);

    // Non-overlapping stages let us count each task once by its planned day.
    // Tasks in the gaps still contribute to the project totals.
    const stages = rows(project.stages).sort(byStart);
    let i = 0;
    for (const s of stages) {
      s.done = s.total = 0;
      while (i < tasks.length && tasks[i].date < s.from) i++;
      while (i < tasks.length && tasks[i].date <= s.to) {
        if (tasks[i].done) s.done++;
        s.total++;
        i++;
      }
    }
    const stage = stages.find(s => s.from <= date && date <= s.to) || null;
    const stageWeek = stage ? stage.n + weeksSince(stage.from, date) : null;
    // Synced maps may arrive in different key orders. Use a locale-independent tie break.
    const milestones = rows(project.milestones).sort((a, b) =>
      byDay(a, b) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const next = milestones.find(m => !m.done) || null;
    const overdue = milestones.filter(m => !m.done && m.date < date).length;
    const milestoneDone = milestones.filter(m => m.done).length;
    const done = tasks.filter(t => t.done).length;
    return {project, status, period, week, stage, stageWeek, stages, milestones, next, overdue,
      tasks, refs, done, total: tasks.length, milestoneDone};
  }

  globalThis.PhiPlans = Object.freeze({validate, summary});
})();
