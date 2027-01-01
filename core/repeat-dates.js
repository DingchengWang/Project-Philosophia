(() => {
  'use strict';

  const D = globalThis.PhiDate;
  const MAX_SPAN = 731;
  const validDate = iso => D.isDate(iso) && iso >= '1901-01-01' && iso <= '2199-12-31';
  const record = value => Object.prototype.toString.call(value) === '[object Object]';

  // Task fields in template are validated separately by the repeat module.
  function validateFields(rule) {
    if (!record(rule)) throw new Error('重复规则格式无效。');
    const { start, end, kind, interval, weekdays, monthly, skip } = rule;
    if (!validDate(start) || !validDate(end)) throw new Error('请选择 1901 至 2199 年内有效的起止日期。');
    if (end < start) throw new Error('结束日期不能早于开始日期。');
    if (!['daily', 'weekdays', 'weekly', 'monthly'].includes(kind)) throw new Error('请选择有效的重复方式。');
    if (!Number.isInteger(interval) || interval < 1 || interval > 365) {
      throw new Error('重复间隔必须是 1 至 365 之间的整数。');
    }
    if (!Array.isArray(weekdays) || weekdays.length > 7 || new Set(weekdays).size !== weekdays.length ||
        ![...weekdays].every(n => Number.isInteger(n) && n >= 1 && n <= 7)) {
      throw new Error('星期选项无效或重复。');
    }
    if (kind === 'weekly' && !weekdays.length) throw new Error('请至少选择一周中的一天。');
    if (!['clamp', 'skip', 'last'].includes(monthly)) throw new Error('请选择有效的月末处理方式。');
    // Editing the range can leave earlier exclusions outside the current window.
    if (!record(skip) || !Object.keys(skip).every(iso => validDate(iso) && skip[iso] === true)) {
      throw new Error('跳过日期的记录无效。');
    }
    if (Object.hasOwn(rule, 'stopped') && !validDate(rule.stopped)) throw new Error('停止日期无效。');
    return rule;
  }

  function validateRule(rule) {
    const {start, end} = validateFields(rule);
    if (D.diff(end, start) + 1 > MAX_SPAN) throw new Error('重复范围含起止日期最多为 731 天。');
    return rule;
  }

  // Only an existing series can roll its scheduling window. Pick the earliest
  // compatible anchor without dropping any part of today or the future.
  function extendRange(rule, end, today = D.today()) {
    const {start, kind, interval, monthly} = validateFields({...rule, end});
    if (!validDate(today)) throw new Error('当前日期无效。');
    if (D.diff(end, start) < MAX_SPAN) return {start, end};
    const first = D.add(end, 1 - MAX_SPAN);
    const monthIndex = iso => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7));
    const aligned = iso => {
      if (kind === 'weekdays') return true;
      if (kind === 'daily') return D.diff(iso, start) % interval === 0;
      if (kind === 'weekly') return D.diff(D.monday(iso), D.monday(start)) % (7 * interval) === 0;
      // A clamped February date cannot stand in for the original 29th–31st.
      return (monthly === 'last' || iso.slice(-2) === start.slice(-2)) &&
        (monthIndex(iso) - monthIndex(start)) % interval === 0;
    };
    for (let iso = first; iso <= today && iso <= end; iso = D.add(iso, 1)) {
      if (aligned(iso)) return {start: iso, end};
    }
    throw new Error('无法在 731 天内保留原有周期。请缩短排期，或另建重复安排。');
  }

  function dates(rule) {
    const { start, end, kind, interval, weekdays, monthly, skip, stopped } = validateRule(rule);
    const result = [];
    const include = iso => {
      if (!Object.hasOwn(skip, iso)) result.push(iso);
    };
    const limit = stopped && stopped <= end ? D.add(stopped, -1) : end;
    if (limit < start) return result;

    if (kind === 'monthly') {
      // Always count from the original month so a shorter month never shifts the next one.
      const first = start.slice(0, 8) + '01';
      for (let n = 0; ; n += interval) {
        const iso = monthly === 'last' ? D.add(D.month(first, n + 1), -1) : D.month(start, n);
        if (iso > limit) break;
        if (monthly !== 'skip' || iso.slice(-2) === start.slice(-2)) include(iso);
      }
    } else if (kind === 'daily') {
      const span = D.diff(limit, start);
      for (let i = 0; i <= span; i += interval) include(D.add(start, i));
    } else {
      const anchor = D.monday(start);
      const first = D.diff(start, anchor), last = D.diff(limit, anchor);
      const step = kind === 'weekly' ? interval * 7 : 7;
      const days = kind === 'weekly' ? [...weekdays].sort((a, b) => a - b) : [1, 2, 3, 4, 5];
      for (let week = 0; week <= last; week += step) {
        for (const day of days) {
          const offset = week + day - 1;
          if (offset >= first && offset <= last) include(D.add(anchor, offset));
        }
      }
    }
    return result;
  }

  globalThis.PhiRepeatDates = Object.freeze({ dates, validateRule, extendRange, MAX_SPAN });
})();
