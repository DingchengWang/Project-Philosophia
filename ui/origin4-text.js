(() => {
  'use strict';
  const {e} = globalThis.Phi;
  const colors = new Set(['blue','purple','pink','orange','mint']);

  function styled(value, [, , , color, flags]) {
    const classes = [];
    if (colors.has(color)) classes.push('o4-tint', 'c-' + color);
    if (flags & 1) classes.push('o4-strike');
    if (flags & 2) classes.push('o4-underline');
    if (flags & 4) classes.push('o4-bold');
    if (flags & 8) classes.push('o4-italic');
    return classes.length ? `<span class="${classes.join(' ')}">${value}</span>` : value;
  }

  function rich(text, runs, hits = []) {
    if (!runs.length && !hits.length) return e(text);
    let at = 0, index = 0, html = '';
    // Both ranges index the untouched UTF-16 string. Keep one mark per match,
    // splitting only the enclosed formatting when a match crosses runs.
    function writeTo(end) {
      while (at < end) {
        const run = runs[index];
        if (!run || at < run[1]) {
          const next = run ? Math.min(run[1], end) : end;
          html += e(text.slice(at, next));
          at = next;
        } else {
          const next = Math.min(run[2], end);
          html += styled(e(text.slice(at, next)), run);
          at = next;
          if (at === run[2]) index++;
        }
      }
    }
    for (const [start, end] of hits) {
      writeTo(start);
      html += '<mark class="o4-hit">';
      writeTo(end);
      html += '</mark>';
    }
    writeTo(text.length);
    return runs.some(run => run[4] & 16) ? `<span class="o4-list">${html}</span>` : html;
  }

  function calculation(text, item, query) {
    const O = globalThis.PhiOrigin4;
    const value = O.resultText(text, item);
    const raw = '<span hidden>\ufffc</span>';
    if (!value) return raw + '<span class="o4-pending">原结果待核</span>';
    const before = text.slice(0, item.offset).trimEnd();
    const separator = before && !/[=＝]$/.test(before) && !/^\s*[=＝]/.test(value) ? ' = ' : '';
    const label = item.kind === 'computed' ? '<small class="o4-computed">复算</small>' : '';
    return raw + '<span class="o4-result">' + separator + rich(value, [], O.hits(value, query)) + label + '</span>';
  }

  Object.assign(globalThis.PhiOrigin4 ??= {}, {rich, calculation});
})();
