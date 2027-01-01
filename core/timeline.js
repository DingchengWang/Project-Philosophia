(() => {
  'use strict';
  const D = globalThis.PhiDate;
  const labels = ['term', 'project', 'phase'];
  const counters = ['c0', 'c1', 'c2'];
  const visible = iso => iso >= '1901-01-01' && iso <= '2199-12-31';

  function rows(rules, lane) {
    const i = counters.indexOf(lane);
    const items = i >= 0 ? rules?.counts?.[i] : labels.includes(lane) && rules?.[lane];
    if (!Array.isArray(items)) throw Error('请选择有效的周次或计数规则。');
    return items;
  }

  // Sort a separate index. The saved order breaks ties in PhiDate.activeRule.
  function list(rules, lane) {
    const order = rows(rules, lane).map((row, index) => ({index, row}));
    order.sort((a, b) => a.row.from.localeCompare(b.row.from) || a.index - b.index);
    return order.map(({index, row}, i) => {
      const next = order[i + 1]?.row.from;
      return {index, row, until: next ? D.add(next, -1) : '', shadowed: row.from === next};
    });
  }

  // A sync may reorder object keys. Compare values, including unknown fields.
  function same(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' ||
        Array.isArray(a) !== Array.isArray(b)) return false;
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length &&
      keys.every(k => Object.hasOwn(b, k) && same(a[k], b[k]));
  }

  function integer(value, old, min, max) {
    // Legacy counters may contain fractions or nonstandard daily steps.
    if (Number.isFinite(old) && (value === undefined || value === old || value === String(old))) return old;
    const n = typeof value === 'string' && value.trim() ? Number(value) : value;
    if (!Number.isSafeInteger(n) || n < min || n > max)
      throw Error(`请填写 ${min} 到 ${max} 之间的整数。`);
    return n;
  }

  function update(items, op, old) {
    const from = op.from === undefined ? old?.from : op.from;
    if (!D.isDate(from) || !visible(from)) throw Error('请选择 1901 至 2199 年间的有效日期。');
    if (from !== old?.from && items.some(row => row.from === from))
      throw Error('这一天已有同组规则，请编辑已有规则或改选日期。');
    const row = {...old, from};
    if (counters.includes(op.lane)) {
      row.n = integer(op.n, old?.n, -9999999, 9999999);
      row.step = integer(op.step, old?.step, -1, 1);
    } else {
      row.n = integer(op.n, old?.n, 1, 9999);
      const label = op.label === undefined ? old?.label : op.label;
      if (typeof label !== 'string') throw Error('请填写名称，留空可隐藏。');
      if (label !== old?.label) {
        if (label.length > 42) throw Error('名称最多可填写 42 个字符。');
        row.label = label.trim();
      }
    }
    return row;
  }

  function build(rules, op) {
    const {lane, index, original, remove = false} = op || {};
    const source = rows(rules, lane);
    if (!Number.isInteger(index) || index < -1 || index >= source.length ||
        typeof remove !== 'boolean' || (index === -1 && remove))
      throw Error('请选择有效的规则。');
    if (index !== -1) {
      // A same-day insertion can change which row wins without changing the
      // selected row or its index. A restored draft must not silently edit a loser.
      if (!same(source[index], original) ||
          (op.sameDay && !same(source.filter(row => row.from === original.from), op.sameDay)))
        throw Error('规则已更改，请重新打开后再编辑。');
    }

    const before = index === -1 ? null : list(rules, lane).find(r => r.index === index);
    const copy = structuredClone(rules);
    // Keep lanes independent even if a caller initialized several with one array.
    const items = rows(copy, lane).slice();
    const i = counters.indexOf(lane);
    if (i < 0) copy[lane] = items;
    else copy.counts[i] = items;
    const target = index === -1 ? items.length : index;
    if (remove) items.splice(index, 1);
    else items[target] = update(items, op, items[target]);
    const after = remove ? null : list(copy, lane).find(r => r.index === target);

    // A move can cross independent rules. Keep the full preview range, but
    // only report overrides inside the old or new effective interval.
    const spans = [before, after].filter(r => r && !r.shadowed);
    const first = spans[0] || before;
    let from = first.row.from, until = first.until;
    for (const span of spans) {
      if (span.row.from < from) from = span.row.from;
      if (!span.until || (until && span.until > until)) until = span.until;
    }
    const overrides = Object.keys(rules.overrides || {}).filter(date => {
      const row = rules.overrides[date];
      const custom = i < 0 ? typeof row[lane] === 'string' : Number.isFinite(row.counts?.[i]);
      return custom && spans.some(s => date >= s.row.from && (!s.until || date <= s.until));
    }).sort();
    return {rules: copy, from, until, overrides};
  }

  function samples(rules, from, until = '') {
    // A stored counter can stop in 2200. An earlier same-day rule can have
    // an empty interval ending on the day before the first visible date.
    if (!D.isDate(from) || from < '1901-01-01' || from > '2200-12-31' ||
        (until !== '' && (!D.isDate(until) || until < '1900-12-31' || until > '2200-12-31')))
      throw Error('预览日期无效。');
    const days = [D.add(from, -1), from, D.add(from, 1)];
    const monday = D.monday(from);
    for (let i = 1; i <= 4; i++) days.push(D.add(monday, i * 7));
    // A short phase can begin and end between two Monday samples.
    const horizon = days.at(-1);
    for (const lane of [...labels, ...counters]) {
      for (const row of rows(rules, lane)) {
        if (row.from > from && row.from < horizon) days.push(row.from);
      }
    }
    if (until) days.push(until, D.add(until, 1));
    return [...new Set(days.filter(visible))].sort();
  }

  globalThis.PhiTimeline = Object.freeze({rows, list, build, samples});
})();
