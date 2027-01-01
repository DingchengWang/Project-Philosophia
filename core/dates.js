(() => {
  'use strict';

  // Only today() reads local time. All arithmetic uses calendar days, even on
  // dates when the user's local clock skips or repeats an hour.
  const DAY = 86400000;
  const pad = n => String(n).padStart(2, '0');

  function today() {
    const now = new Date();
    return [String(now.getFullYear()).padStart(4, '0'), pad(now.getMonth() + 1), pad(now.getDate())].join('-');
  }

  function isDate(iso) {
    if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
    const date = new Date(iso + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso;
  }

  function day(iso) {
    if (!isDate(iso)) throw new RangeError('Expected a valid YYYY-MM-DD date');
    return Date.parse(iso + 'T00:00:00Z') / DAY;
  }

  function format(date) {
    const year = date.getUTCFullYear();
    if (!(year >= 0 && year <= 9999)) throw new RangeError('Date outside YYYY-MM-DD range');
    return date.toISOString().slice(0, 10);
  }

  function add(iso, n) {
    if (!Number.isSafeInteger(n)) throw new RangeError('Expected a whole number of days');
    return format(new Date((day(iso) + n) * DAY));
  }

  function diff(iso, anchor) {
    return day(iso) - day(anchor);
  }

  // The epoch was Thursday, three days after the start of its week.
  const week = d => Math.floor((d + 3) / 7);
  const weekStart = d => week(d) * 7 - 3;

  function monday(iso) {
    return format(new Date(weekStart(day(iso)) * DAY));
  }

  function month(iso, n) {
    if (!Number.isSafeInteger(n)) throw new RangeError('Expected a whole number of months');
    const date = new Date(day(iso) * DAY);
    const original = date.getUTCDate();
    date.setUTCMonth(date.getUTCMonth() + n + 1, 0);
    date.setUTCDate(Math.min(original, date.getUTCDate()));
    return format(date);
  }

  function grid(iso) {
    const first = day(iso) - Number(iso.slice(-2)) + 1;
    const start = weekStart(first);
    return Array.from({ length: 42 }, (_, i) => format(new Date((start + i) * DAY)));
  }

  const symbols = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']
  ];

  function roman(n) {
    if (!Number.isSafeInteger(n) || n <= 0) return '';
    if (n > 3999) return String(n);
    let result = '';
    for (const [value, symbol] of symbols) {
      result += symbol.repeat(Math.floor(n / value));
      n %= value;
    }
    return result;
  }

  // Imported rows need not be sorted. The last row wins ties in the editor
  // and on the calendar, without changing the order of the saved array.
  function activeRule(rows, iso) {
    if (!Array.isArray(rows) || !isDate(iso)) return null;
    let chosen = null;
    for (const row of rows) {
      if (!isDate(row?.from) || row.from > iso) continue;
      if (!chosen || row.from >= chosen.from) chosen = row;
    }
    return chosen;
  }

  // A newly entered rule can start mid-week. Earlier days keep their previous
  // rule, and the next Monday advances the new rule by one week.
  function labels(iso, rules) {
    const target = day(iso);
    const override = rules?.overrides?.[iso];

    function weekly(key) {
      if (typeof override?.[key] === 'string') return override[key];
      const row = activeRule(rules?.[key], iso);
      if (!row?.label || !Number.isSafeInteger(row.n)) return '';
      const number = row.n + week(target) - week(day(row.from));
      return row.label + (key === 'phase' ? ' ' + roman(number) : ' W' + pad(number));
    }

    const counts = [0, 1, 2].map(i => {
      const value = override?.counts?.[i];
      if (Number.isFinite(value)) return value;
      const row = activeRule(rules?.counts?.[i], iso);
      if (!Number.isFinite(row?.n) || !Number.isFinite(row.step)) return null;
      return row.n + (target - day(row.from)) * row.step;
    });
    return { term: weekly('term'), project: weekly('project'), phase: weekly('phase'), counts };
  }

  // A new personal calendar has no implied semester or running counter.
  function emptyRules() {
    return {term: [], project: [], phase: [], counts: [[], [], []], overrides: {}};
  }

  // Synthetic relative markers. New examples never depend on any calendar export.
  function defaultRules(nowIso = today()) {
    const current=monday(nowIso),clip=day=>day<'1901-01-01'?'1901-01-01':day;
    const first=clip(current),offset=diff(first,current);
    const weekly=(days,label)=>{
      const anchor=add(current,-days),from=clip(anchor);
      return [{from,label,n:1+diff(monday(from),anchor)/7}];
    };
    const countdown=n=>[{from:first,n:n-offset,step:-1},{from:add(current,n),n:0,step:0}];
    return {
      term:weekly(28,'冬季阅读'),
      project:weekly(14,'纸船计划'),
      phase:weekly(0,'校样'),
      counts:[countdown(28),countdown(42),[{from:first,n:1+offset,step:1}]],
      overrides:{}
    };
  }
  globalThis.PhiDate = Object.freeze({ today, add, diff, monday, month, grid, isDate, roman, labels, activeRule, emptyRules, defaultRules });
})();
