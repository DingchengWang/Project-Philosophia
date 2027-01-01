(()=>{
  'use strict';
  const D = globalThis.PhiDate;
  // A recorded numeral is evidence, even if it starts halfway through a
  // calendar month. Without such an anchor, count only logged consecutive days.
  function days(state, date) {
    if (!D.isDate(date) || state?.daily?.[date]?.run !== 'no') return null;
    let sum = 0, cursor = date;
    while (cursor >= '1901-01-01') {
      const row = state.daily[cursor];
      if (row?.run !== 'no') break;
      if (Number.isSafeInteger(row.runGap) && row.runGap > 0) return sum + row.runGap;
      sum++;
      cursor = D.add(cursor, -1);
    }
    return sum || null;
  }
  function preview(state, date, run) {
    if (!D.isDate(date) || run !== 'no') return null;
    if (state?.daily?.[date]?.run === run) return days(state, date);
    return 1 + (days(state,D.add(date,-1)) || 0);
  }
  function set(row,run) {
    if (!['','yes','no'].includes(run)) throw new Error('跑步状态无效。');
    if (run !== 'no' || row.run !== run) delete row.runGap;
    row.run = run;
    return row;
  }
  globalThis.PhiRunGap = Object.freeze({days, preview, set});
})();
