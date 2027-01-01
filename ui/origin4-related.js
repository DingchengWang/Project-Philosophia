(() => {
  'use strict';
  const H = globalThis.Phi;
  const targets = {
    task: ['edit-task', '事项'],
    ref: ['read-ref', '资料'],
    daily: ['day-result', ''],
    weekly: ['week-result', ''],
    file: ['origin4-file', '附件']
  };
  const fileTypes = {
    image: '图片', glyph: '自定义表情', 'glyph-data': '表情原件', table: '表格', original: '原始附件'
  };

  function related(items = []) {
    let links = '';
    for (const {kind, id, label, role} of items) {
      if (!Object.hasOwn(targets, kind)) continue;
      const [action, category] = targets[kind];
      const type = kind === 'file' && Object.hasOwn(fileTypes, role) ? fileTypes[role] : category;
      const name = type ? type + ' · ' + label : label;
      const body = H.I(kind === 'file' ? 'clip' : 'rightup', 14) + '<span>' + H.e(name) + '</span>';
      links += H.button(action, body, '打开' + name, 'o4-related-link', H.key('id', id));
    }
    return links ? '<span class="o4-related">' + links + '</span>' : '';
  }

  function links(text, items = []) {
    const O = globalThis.PhiOrigin4;
    let html = '';
    for (const {start, end, href} of items) {
      if (!O.safeLink(href)) continue;
      const title = text.slice(start, end);
      const label = title && title !== href ? '<bdi>' + H.e(title) + '</bdi>' : '';
      const open = H.button('origin4-link', H.I('rightup', 14) + '打开',
        '打开链接 ' + (label ? title + ' · ' : '') + href, 'o4-related-link', H.key('href', href));
      html += '<div class="o4-url"><span>' + label + '<bdi dir="ltr">' + H.e(href) +
        '</bdi></span>' + open + '</div>';
    }
    return html;
  }

  function table(rows = [], query = '', marker = '') {
    if (!rows.length) return '';
    const O = globalThis.PhiOrigin4;
    const body = rows.map(row => '<tr>' + row.map(cell =>
      '<td><span>' + (query ? O.rich(cell, [], O.hits(cell, query)) : H.e(cell)) + '</span></td>').join('') + '</tr>').join('');
    const caption = marker ? '<caption>表格' + H.e(marker) + '</caption>' : '';
    return '<div class="o4-table" tabindex="0" role="region" aria-label="原文表格">' +
      '<table>' + caption + '<tbody>' + body + '</tbody></table></div>';
  }

  Object.assign(globalThis.PhiOrigin4 ??= {}, {related, links, table});
})();
