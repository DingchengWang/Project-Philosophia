(() => {
  'use strict';
  const PhiOrigin4 = globalThis.PhiOrigin4 ??= {};

  // Only collect UTF-16 ranges for a line being displayed.
  function scan(text, query, ranges) {
    let count = 0, end = 0;
    while (end < text.length) {
      const start = text.indexOf(query, end);
      if (start < 0) break;
      end = start + query.length;
      if (ranges) ranges.push([start, end]);
      count++;
    }
    return count;
  }

  function hits(text, query) {
    const ranges = [];
    if (query?.length) scan(text, query, ranges);
    return ranges;
  }

  // Some exports store the equals sign in the expression, others in its result.
  function resultText(text, {kind, value, offset}) {
    if (kind === 'unavailable' || !value.trim()) return '';
    return /[=＝]\s*$/.test(text.slice(0, offset)) ? value.replace(/^\s*[=＝]\s*/, '') : value;
  }

  function search(sources, query) {
    const results = [];
    if (!query?.length) return results;
    for (const month of Object.keys(sources ?? {}).sort()) {
      const {lines, tables = [], calculations = []} = sources[month];
      const extra = new Map();
      for (const {line, rows} of tables) {
        let count = extra.get(line) || 0;
        for (const row of rows) for (const cell of row) count += scan(cell, query);
        if (count) extra.set(line, count);
      }
      for (const item of calculations) {
        const count = scan(resultText(lines[item.line], item), query);
        if (count) extra.set(item.line, (extra.get(item.line) || 0) + count);
      }
      for (let line = 0; line < lines.length; line++) {
        const count = scan(lines[line], query) + (extra.get(line) || 0);
        if (count) results.push({month, line, count});
      }
    }
    return results;
  }

  Object.assign(PhiOrigin4, {search, hits, resultText});
})();
