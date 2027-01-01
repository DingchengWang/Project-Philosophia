(() => {
  'use strict';
  const H = globalThis.Phi, O = globalThis.PhiOrigin4;
  const {S, $, e, I, key, button, iconBtn, currentMonth} = H;
  const pageSize = 160;
  let reader = null;

  function entry(month) {
    if (!Object.keys(S.data?.sources || {}).length) return '';
    return button('origin4-open', I('book', 16) + '原文', '浏览原文', 'o4-entry subtle', key('month', month || ''));
  }

  function link(row, label = '查看原文') {
    const places = O.locations(S.data, row);
    if (!places.length) return '';
    const count = places.length > 1 ? ' · ' + places.length + ' 处' : '';
    return button('origin4-open', I('book', 16) + e(label + count), '', 'o4-link text-button',
      key('places', JSON.stringify(places)));
  }

  // Keep only the identifiers needed to reopen the previous panel, never its DOM.
  function previousPanel() {
    if (S.overlay === 'origin4') return reader?.back;
    if (S.overlay === 'find3') return H.modules.find3?.originBack?.();
    if (S.overlay === 'ref-read') {
      const id = $('.l3r-root')?.dataset.id;
      if (id) return () => H.modules.library3.read(id);
    }
    if (S.overlay === 'task' || S.overlay === 'task-menu') {
      const id = $('#task-form')?.dataset.id || $('.actions-list [data-act="edit-task"]')?.dataset.id;
      if (id) return () => H.taskForm(id);
    }
    if (S.overlay === 'review') {
      const {kind, date} = $('#review-form').dataset;
      return () => H.review(kind, date);
    }
    return H.modules[S.overlay.split('-')[0]]?.originBack?.();
  }

  function home(month, line, back, places = []) {
    if (S.locked || !S.data) return;
    if ($('#overlay form[data-changed="1"]')) {
      const folded = $('#overlay .error')?.closest('details');
      if (folded) folded.open = true;
      return H.formError('请先保存或取消当前修改，再查看原文。');
    }
    const months = Object.keys(S.data.sources || {}).sort();
    if (!months.length) return;
    const current = S.date.slice(0, 7);
    if (!months.includes(month)) month = months.includes(current) ? current : months.at(-1);
    const phrase = line == null && $('#find3-search-form [name=q]')?.value;
    reader = {back: back || previousPanel(), places, query: '', results: [], total: 0};
    const choices = places.length > 1 ? `<select data-o4-place aria-label="关联的原文位置">
      <option disabled hidden value="">跳到关联位置</option>${H.options(
      places.map(({month, line, end}, i) => [i, currentMonth(month) + ' · 第 ' + (line + 1) +
        (end > line + 1 ? '–' + end : '') + ' 行']), 0)}</select>` : '';
    const html = `<div class="o4-reader" data-p3="origin4">
      <div class="o4-tools">
        <div class="o4-selects">${choices}<div class="o4-sections"></div></div>
        <form id="origin4-search" role="search" autocomplete="off">
          <input type="search" aria-label="逐字搜索所有月份的原文" name="phrase" placeholder="逐字搜索所有月份" spellcheck="false" autocapitalize="off">
          <button type="submit" class="subtle small" aria-label="搜索原文">${I('search', 17)}</button>
          <output class="o4-results" aria-live="polite"></output>
          ${iconBtn('origin4-prev', 'up', '上一处匹配', ' disabled')}
          ${iconBtn('origin4-next', 'down', '下一处匹配', ' disabled')}
        </form>
      </div>
      <article class="o4-pages" tabindex="0" aria-label="原文正文"></article>
      <div class="o4-pager">
        ${button('origin4-before', I('chevl', 14) + '上一页', '', 'text-button')}
        <span class="o4-range"></span>
        ${button('origin4-after', '下一页' + I('chevr', 14), '', 'text-button')}
      </div>
    </div>`;
    H.sheet('origin4', '原文', html, {cls: 'o4-sheet', back: reader.back ? 'origin4-back' : ''});
    if (phrase) {
      reader.line = 0;
      indexMonth(month);
      const form = $('#origin4-search');
      form.elements.phrase.value = phrase;
      return submit(form);
    }
    paint(month, line ?? 0, places[0] || (Number.isInteger(line) ? {month, line, end: line + 1} : null));
  }

  function byLine(items = []) {
    const index = new Map();
    for (const item of items) {
      const line = Array.isArray(item) ? item[0] : item.line;
      if (!index.has(line)) index.set(line, []);
      index.get(line).push(item);
    }
    return index;
  }

  // Index once per opened month. Only one page of the original is in the DOM.
  function indexMonth(month) {
    const source = S.data.sources[month];
    const sections = new Set(source.sections.map(section => section.line));
    Object.assign(reader, {month, source, sections, related: O.relations(S.data, month),
      runs: byLine(source.runs), tables: byLine(source.tables),
      links: byLine(source.links), calculations: byLine(source.calculations)});
    $('#sheet-title').textContent = source.title ? '原文 · ' + source.title : '原文 · ' + currentMonth(month);
  }

  function rowHTML(line) {
    const {source, runs, sections, tables, related, links, calculations, query, selection} = reader;
    const text = source.lines[line];
    const selected = selection && line >= selection.line && line < selection.end;
    const heading = sections.has(line) ? ' role="heading" aria-level="3"' : '';
    const positions = new Map();
    let html = O.rich(text, runs.get(line) || [], O.hits(text, query));
    // Resolve inline calculations separately from numbered attachments. All
    // positions still refer to the original, unmodified UTF-16 line.
    if (text.includes('\ufffc')) {
      const results = new Map((calculations.get(line) || []).map(item => [item.offset, item]));
      let i = -1;
      html = html.replaceAll('\ufffc', () => {
        i = text.indexOf('\ufffc', i + 1);
        if (results.has(i)) return O.calculation(text, results.get(i), query);
        const number = positions.size + 1;
        positions.set(i, number);
        return `<span class="o4-object" data-number="${number}" aria-label="嵌入对象 ${number}">\ufffc</span>`;
      });
    }
    const marker = offset => positions.has(offset) ? '〔' + positions.get(offset) + '〕' : '';
    const attachments = (related.get(line) || []).map(item => item.kind === 'file' && positions.has(item.offset)
      ? {...item, label: marker(item.offset) + item.label} : item);
    const grids = (tables.get(line) || []).map(({rows, offset}) =>
      O.table(rows, query, marker(offset))).join('');
    return `<div data-o4-row="${line}" class="o4-row${selected ? ' o4-selected' : ''}">
      <span class="o4-number" aria-hidden="true" data-number="${line + 1}"></span>
      <div class="o4-content"><div class="o4-line"${heading}>${html}</div>${grids}${O.links(text, links.get(line))}${O.related(attachments)}</div>
    </div>`;
  }

  function paint(month, line, selection, occurrence) {
    if (month !== reader.month) indexMonth(month);
    const {source} = reader;
    const length = source.lines.length;
    if (!Number.isInteger(line) || line < 0 || line >= length) line = 0;
    const start = line - line % pageSize, end = Math.min(start + pageSize, length);
    Object.assign(reader, {start, selection, line});
    $('.o4-sections').innerHTML = O.navigation(S.data.sources, month, line);
    const place = $('[data-o4-place]');
    if (place) place.selectedIndex = reader.places.indexOf(selection) + 1;
    const pages = $('.o4-pages');
    let content = '';
    for (let n = start; n < end; n++) content += rowHTML(n);
    pages.innerHTML = content;
    $('.o4-range').textContent = `${start + 1}–${end} / ${length} 行`;
    $('[data-act="origin4-before"]').disabled = !start;
    $('[data-act="origin4-after"]').disabled = end === length;
    const row = $(`[data-o4-row="${line}"]`, pages);
    const hit = occurrence == null ? null : row.querySelectorAll('.o4-hit')[occurrence];
    hit?.classList.add('o4-current');
    pages.scrollTop = 0;
    if (hit || line !== start) {
      const target = hit || row;
      pages.scrollTop = target.getBoundingClientRect().top - pages.getBoundingClientRect().top - pages.clientHeight * .27;
      if (hit?.closest('.o4-table')) hit.scrollIntoView({block: 'nearest', inline: 'center'});
    }
    updateSearch();
  }

  function updateSearch() {
    const {query, total, position} = reader;
    $('.o4-results').textContent = !query ? '' : !total ? '未找到' : `${position + 1}/${total}`;
    for (const a of ['prev', 'next']) $('[data-act="origin4-' + a + '"]').disabled = total < 2;
  }

  function move(step) {
    if (!reader.total) return;
    const r = reader;
    r.position = (r.position + step + r.total) % r.total;
    let local = r.position;
    for (const match of r.results) {
      if (local < match.count) return paint(match.month, match.line, null, local);
      local -= match.count;
    }
  }

  function submit(form) {
    if (!reader || S.locked || form.id !== 'origin4-search') return;
    const query = form.elements.phrase.value;
    if (query === reader.query && reader.total) return move(1);
    const results = O.search(S.data.sources, query);
    const total = results.reduce((count, item) => count + item.count, 0);
    Object.assign(reader, {query, results, total, position: 0});
    if (total) move(0);
    else paint(reader.month, reader.line, reader.selection);
  }

  function clearSearch() {
    $('#origin4-search input').value = '';
    Object.assign(reader, {query: '', results: [], total: 0});
  }

  function event({type, target}) {
    if (!reader || S.locked) return;
    if (type === 'input' && target.name === 'phrase' && reader.query && target.value !== reader.query) {
      Object.assign(reader, {query: '', results: [], total: 0});
      updateSearch();
      for (const mark of $('.o4-pages').querySelectorAll('.o4-hit')) mark.replaceWith(...mark.childNodes);
    }
    if (type !== 'change' || target.tagName !== 'SELECT') return;
    clearSearch();
    if (target.hasAttribute('data-o4-month')) paint(target.value, 0, null);
    if (target.hasAttribute('data-o4-line')) paint(reader.month, Number(target.value), null);
    if (target.hasAttribute('data-o4-place')) {
      const origin = reader.places[Number(target.value)];
      paint(origin.month, origin.line, origin);
    }
    $('.o4-pages').focus({preventScroll: true});
  }

  function action(a, b) {
    if (S.locked || !S.data) return;
    if (a === 'origin4-open') {
      const places = b.dataset.places ? JSON.parse(b.dataset.places) : [];
      return home(places[0]?.month || b.dataset.month, places[0]?.line, null, places);
    }
    if (!reader) return;
    switch (a) {
      case 'origin4-back': return reader.back?.();
      case 'origin4-link': {
        const {href} = b.dataset;
        if (!O.safeLink(href)) return H.formError('链接地址无效。');
        // The document never contains a live external link while browsing.
        const link = document.createElement('a');
        link.rel = 'noopener noreferrer';
        link.referrerPolicy = 'no-referrer';
        link.target = '_blank';
        link.href = href;
        return link.click();
      }
      case 'origin4-file': return H.modules.files.preview(b.dataset.id, {
        month: reader.month, line: Number(b.closest('[data-o4-row]').dataset.o4Row)
      });
      case 'origin4-prev': return move(-1);
      case 'origin4-next': return move(1);
      case 'origin4-before':
      case 'origin4-after': {
        const start = reader.start + (a === 'origin4-before' ? -pageSize : pageSize);
        paint(reader.month, start, reader.selection);
        $('.o4-pages').focus({preventScroll: true});
      }
    }
  }

  function reset() { reader = null; }
  H.modules.origin4 = {home, link, entry, action, submit, event, reset, onHide: reset};
})();
