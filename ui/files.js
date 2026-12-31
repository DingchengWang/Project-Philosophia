// The sheet owns any in-flight read, the verified download and all preview URLs.
// Only opaque identities and board metadata cross the boundary into H.change.
(() => {
  'use strict';

  const H = globalThis.Phi, {S, e, I, key, button, $} = H;
  const F = PhiFiles, M = PhiFilesMeta, P = PhiFilesPreview;
  const kinds = {refs: '资料', projects: '项目', tasks: '事项'};
  const items = (data = S.data) => Object.values(data?.files || {});
  const owner = (kind, id) => Object.hasOwn(kinds, kind) && S.data?.[kind]?.find(row => row.id === id);
  const title = row => row.title || row.name || '无标题';
  const file = id => S.data?.files && Object.hasOwn(S.data.files, id) ? S.data.files[id] : null;
  const label = (kind, row) => [kinds[kind], row.date, title(row)].filter(Boolean).join(' · ');
  const normalize = value => String(value || '').normalize('NFKC').trim().toLocaleLowerCase();
  const attrs = (kind, id) => key('kind', kind) + key('id', id);
  const size = n => n < 1024 ? n + ' 字节' : n < 1048576 ? +(n / 1024).toFixed(1) + ' KiB' :
    +(n / 1048576).toFixed(2) + ' MiB';
  const short = name => name.length > 60 ? name.slice(0, 57) + '…' : name;
  const count = (kind, id) => kind ? items().filter(meta => M.linked(meta, kind, id)).length : items().length;
  const options = () => ({memory: !!S.memory});
  const attached = (meta, scope) => M.linked(meta, scope.kind, scope.id);
  let current = null;

  function buttons(kind, id) {
    if (kind && !owner(kind, id)) return '';
    const n = count(kind, id), name = kind ? '附件' : '附件库';
    return button(kind ? 'files-open' : 'files-home', I('note', 15) + name + (n ? ' · ' + n : ''),
      '', 'secondary small files-entry', kind ? attrs(kind, id) : '');
  }
  // Called in the same undoable transaction as deleting an owning record.
  function unlink(kind, id, data) {
    if (!data?.files) return;
    for (const meta of items(data)) M.unlink(meta, kind, id);
  }
  function onHide() {
    if (!current) return;
    current.controller.abort();
    current.bytes?.fill(0);
    current = null;
    P.clear();
  }
  function reset() {
    onHide();
    F.reset();
  }
  function active(view) {
    return !!view && view === current && !S.locked && S.write !== 'stale' &&
      view.phase === S.phase && !view.controller.signal.aborted;
  }
  function enter(name, body, config, scope, id = '') {
    onHide();
    H.sheet('files', name, '<div class="files-panel" data-p3="files">' + body + '</div>',
      {cls: 'files-sheet', ...config});
    const panel = $('.files-panel');
    current = {scope, panel, id, phase: S.phase, controller: new AbortController()};
    return current;
  }
  function feedback(view, message, error = false) {
    if (!active(view)) return;
    const el = $('.files-status', view.panel);
    el.classList.toggle('is-error', error);
    el.textContent = message;
  }
  function problem(error) {
    switch (error?.code) {
      case 'file_size': return '单个附件不能超过 20 MiB。';
      case 'file_read': return '无法读取所选文件，请重新选择。';
      case 'file_storage': return '无法读写本机附件，请检查可用空间和浏览器存储权限。';
      case 'file_local_invalid': return '本机副本未通过校验，暂时无法连接云端。请联网后重试，或重新选择相同原件。';
      case 'file_missing': return '未找到原件。请在导入设备上确认同步已完成。重新选择相同文件可恢复本机副本。';
      case 'integrity': return '附件未通过完整性校验，已停止打开。请检查原件或加密备份。';
      case 'denied': return '无法访问附件，请在「同步与设备」检查授权。';
      case 'identity': case 'public': case 'config': return '仓库身份或访问范围有变化，已停止读取。';
      case 'rate': return error.retryAfterMs > 0 ?
        '访问频率暂受限制，请在约 ' + Math.ceil(error.retryAfterMs / 60000) + ' 分钟后重试。' :
        '访问频率暂受限制，请稍后重试。';
      case 'offline': return '无法连接云端，请在联网后重试。';
      default: return '未能完成，请重试或检查同步状态。';
    }
  }
  const status = '<p class="files-status" role="status" aria-live="polite"></p>';
  function links(meta) {
    return Object.keys(meta.links).map(token => {
      const colon = token.indexOf(':'), kind = token.slice(0, colon), id = token.slice(colon + 1);
      const row = owner(kind, id);
      return {kind, id, label: row ? label(kind, row) : '已移除的' + kinds[kind]};
    });
  }
  function allowed(fromResults = false) {
    if (S.locked || !S.data) return false;
    if (S.write === 'stale') { H.toast('本页已过期，请重新打开后查看附件。'); return false; }
    // Advanced search confirms unsaved bulk edits before calling preview().
    if (fromResults && S.overlay === 'find3') return true;
    if ($('#overlay form[data-changed="1"]')) {
      H.formError('请先保存本次修改，再打开附件。');
      return false;
    }
    return true;
  }
  function home() { open(); }
  function open(kind = '', id = '') {
    if (!allowed()) return;
    if (kind && !owner(kind, id)) return H.toast('请先保存这条记录，再添加附件。');
    showList({kind, id, query: '', select: false, from: S.overlay});
  }
  function showList(scope) {
    const {kind, id, query, select, from} = scope;
    const record = kind && owner(kind, id);
    if (kind && !record) return home();
    const heading = kind ? kinds[kind] + '附件' : '附件库';
    const canReturn = kind && ['task', 'task-menu', 'ref', 'project', 'ref-read'].includes(from);
    const add = button('files-choose', I('upload', 16) + '添加文件', '', 'primary');
    const pick = kind ? button('files-switch', select ? '查看已关联' : '从附件库选择', '', 'secondary') : '';
    const body = `
      ${record ? '<p class="files-owner">' + e(title(record)) + '</p>' : ''}
      <div class="files-tools">${add}${pick}<input type="file" multiple hidden aria-label="选择附件"></div>
      <p class="files-hint">每份最多 20 MiB，重复内容会复用已有原件。${S.memory ?
        '临时示例只保留在本页，不会上传。' : '只用虚构文件。原件单独加密，联网后随日程同步。'}</p>
      ${status}
      <input type="search" class="files-search" value="${e(query)}" placeholder="搜索文件名或关联记录" aria-label="搜索附件" autocomplete="off">
      <div class="files-summary"></div><div class="files-list"></div>
      ${S.memory ? '' : '<div class="files-sync"><p>其他设备首次打开原件时需要联网。</p>' +
        button('files-retry', I('sync', 14) + '检查同步', '', 'text-button') + '</div>'}`;
    const view = enter(heading, body, {back: canReturn ? 'files-owner' : ''}, scope);
    paintList(view);
    F.list(options()).then(ids => {
      if (!active(view)) return;
      view.stored = new Set(ids);
      paintLocations(view);
    }).catch(() => {
      if (active(view) && !view.busy) feedback(view, '暂时无法检查本机附件缓存。', true);
    });
  }
  function paintLocations(view) {
    if (!view.stored) return;
    for (const tag of view.panel.querySelectorAll('[data-file-location]')) {
      tag.textContent = S.memory ? ' · 临时示例' :
        view.stored.has(tag.dataset.fileLocation) ? ' · 有本机副本' : ' · 需联网下载';
    }
  }
  function paintList(view) {
    const {kind, id, select, query} = view.scope;
    const term = normalize(query);
    const rows = items().filter(meta => !kind || attached(meta, view.scope) !== select)
      .filter(meta => !term || normalize(meta.name).includes(term) ||
        links(meta).some(x => normalize(x.label).includes(term)))
      .sort((a, b) => b.added - a.added || a.name.localeCompare(b.name));
    const group = !kind ? '全部附件' : select ? '可选附件' : '已关联';
    $('.files-summary', view.panel).textContent = group + ' · ' + rows.length;
    const list = $('.files-list', view.panel);
    const empty = term ? '没有符合搜索条件的附件。' :
      select ? '附件库中没有其他文件。' : kind ? '这条记录暂时没有附件。' : '添加原件后，可以关联到资料、事项或项目。';
    list.innerHTML = rows.map(meta => {
      const n = Object.keys(meta.links).length, attr = key('file', meta.id);
      const content = `<span class="files-icon">${I('note', 21)}</span>
        <span class="files-about"><strong>${e(meta.name)}</strong>
        <small>${size(meta.size)} · ${n ? n + ' 处关联' : '未关联'}<span data-file-location="${e(meta.id)}"></span></small></span>`;
      const choice = kind ? button(select ? 'files-link' : 'files-unlink', select ? '关联' : '解除关联',
        (select ? '关联 ' : '解除关联 ') + meta.name, select ? 'subtle small' : 'text-button', attr + attrs(kind, id)) : '';
      return '<div class="files-row">' + button('files-preview', content, '查看 ' + meta.name, 'files-main', attr) + choice + '</div>';
    }).join('') || '<p class="files-empty">' + e(empty) + '</p>';
    paintLocations(view);
  }
  function busy(view, value) {
    view.busy = value;
    view.panel.setAttribute('aria-busy', String(value));
    for (const el of view.panel.querySelectorAll('button,input')) el.disabled = value;
  }
  async function add(view, files) {
    if (!files.length || !active(view) || view.busy) return;
    const scope = view.scope, state = S.data;
    const prepared = {...state.files}, signal = view.controller.signal;
    const pending = new Map(), batch = {...options(), onFresh: (id, iv) => pending.set(id, iv)};
    let fresh = 0, reused = 0, changed = false, failures = [];
    busy(view, true);
    try {
      for (const [index, item] of files.entries()) {
        feedback(view, '正在加密并核对原件 ' + (index + 1) + ' / ' + files.length + '，关闭会取消导入。');
        try {
          const {meta, duplicate} = await F.prepare(item, {files: prepared}, signal, batch);
          if (!active(view)) return;
          if (duplicate) reused++;
          else { fresh++; changed = true; }
          view.stored?.add(meta.id);
          if (scope.kind && M.link(meta, scope.kind, scope.id)) changed = true;
          prepared[meta.id] = meta;
        } catch (error) {
          if (!active(view)) return;
          failures.push(short(M.name(item.name)) + '：' + problem(error));
        }
      }
      if (!active(view)) return;
      if (state !== S.data || (scope.kind && !owner(scope.kind, scope.id))) {
        feedback(view, '记录已有变化，请重新选择文件。', true);
        return;
      }
      if (changed) {
        if (!H.change('已更新附件', data => { data.files = prepared; }, {keepSheet: true})) {
          feedback(view, '未能更新附件记录，请检查文件名和日程。', true);
          return;
        }
        // H.change now owns these objects, even if the subsequent vault save
        // fails. They must survive retry, undo and an encrypted recovery export.
        pending.clear();
        feedback(view, '附件已添加，正在保存本机记录。');
        scope.query = '';
        scope.select = false;
        $('.files-search', view.panel).value = '';
        const mode = $('[data-act="files-switch"]', view.panel);
        if (mode) mode.textContent = '从附件库选择';
      }
      paintList(view);
      if (changed) await H.waitSave?.();
      else if (reused && !S.memory && S.cloud?.code === 'candidate') H.checkCloud();
      if (!active(view)) return;
      const note = [fresh && '新增 ' + fresh + ' 份', reused && '复用 ' + reused + ' 份',
        failures.length && failures.length + ' 份未添加'].filter(Boolean).join('，');
      feedback(view, [note, ...failures.slice(0, 3)].join('\n'), !!failures.length);
    } catch {
      feedback(view, '本机记录尚未保存，请保留页面并检查存储状态。', true);
    } finally {
      // Never sweep the database. Only discard this batch's uncommitted creates,
      // with the original IV checked atomically in case a repair replaced one.
      for (const [id, iv] of pending) {
        if (S.data?.files?.[id]) continue;
        try { await F.discard(id, iv, batch); }
        catch { feedback(view, '未添加的附件可能仍占用本机存储空间。', true); }
      }
      if (active(view)) busy(view, false);
    }
  }

  function preview(id, scope = {kind: '', id: '', query: '', select: false}) {
    if (!allowed(true)) return;
    const meta = file(id);
    if (!meta) return H.toast('未找到这份附件。');
    const body = `
      <p class="files-info">${e(meta.type)} · ${size(meta.size)}</p>
      <div class="files-preview" aria-label="文件预览"></div>
      ${status}
      <div class="files-tools">${button('files-download', I('download', 16) + '下载原件', '', 'primary', ' disabled')}
        ${button('files-reload', '重试', '', 'secondary small', ' hidden')}
        ${button('files-repair', '重新上传原件', '', 'secondary small', ' hidden')}</div>
      <p class="files-hint">下载的原件未加密，请留意保存位置。</p>
      <p class="files-status files-link-status" role="status" aria-live="polite"></p>
      <div class="files-links"></div>
      <details class="files-picker"><summary>关联到其他记录</summary>
        <input type="search" class="files-query" placeholder="搜索资料、事项或项目" aria-label="搜索关联记录" autocomplete="off">
        <div class="files-targets"></div>
      </details>
      ${button('files-remove', '从附件库移除', '', 'text-button destructive', key('file', id) + ' hidden')}`;
    const view = enter(meta.name, body, {context: '附件详情', back: 'files-back'}, scope, id);
    paintLinks(view);
    $('.files-picker', view.panel).addEventListener('toggle', () => {
      if (active(view) && $('.files-picker', view.panel).open) paintTargets(view);
    });
    return load(view, false);
  }
  async function load(view, refresh) {
    if (!active(view) || view.busy) return;
    view.busy = true;
    const meta = file(view.id), panel = view.panel;
    const retry = $('[data-act="files-reload"]', panel);
    const repair = $('[data-act="files-repair"]', panel);
    const original = $('[data-act="files-download"]', panel);
    repair.hidden = retry.hidden = true;
    feedback(view, refresh ? '正在重新下载并核对原件…' : '正在核对原件…');
    try {
      const result = await F.obtain(meta, S.memory ? null : () => H.filesTransport?.(),
        view.controller.signal, {...options(), refresh});
      if (!active(view)) { result.bytes.fill(0); return; }
      view.bytes?.fill(0);
      view.bytes = result.bytes;
      P.show($('.files-preview', panel), meta, result.bytes);
      original.disabled = false;
      retry.hidden = !!S.memory;
      retry.textContent = '重新从云端下载';
      feedback(view, !result.cached ? '原件已验证，本机空间不足或无法缓存。' :
        result.remote ? '云端原件已验证并缓存在本机。' : '原件已通过完整性校验。');
    } catch (error) {
      if (!active(view)) return;
      const missing = !S.memory && refresh && error?.code === 'file_missing' && !!view.bytes;
      repair.hidden = !missing;
      feedback(view, missing ? '云端未找到原件。可用已通过校验的本机副本重新上传。' :
        problem(error) + (view.bytes ? ' 已保留核验过的副本。' : ''), true);
      retry.hidden = false;
      retry.textContent = '重试';
    } finally {
      if (active(view)) view.busy = false;
    }
  }
  async function repair(view) {
    // Reuse the ordinary staged board write. The old path is immutable, and
    // even a late response from another device must not overwrite anything.
    const meta = file(view.id), state = S.data;
    if (view.busy || S.memory || !meta || !view.bytes || $('[data-act="files-repair"]', view.panel).hidden) return;
    if (S.write !== 'saved' || S.cloud?.code !== 'synced') {
      return feedback(view, '请先等日程显示「已同步」，再重新上传原件。', true);
    }
    if (!confirm('用本机副本重新上传「' + meta.name + '」？将生成新的附件编号，保留原有关联。')) return;
    busy(view, true);
    feedback(view, '正在核对本机副本…');
    let created = null, target = view;
    try {
      const source = new File([view.bytes], meta.name, {type: meta.type});
      const {meta: fresh} = await F.prepare(source, {}, view.controller.signal,
        {onFresh: (id, iv) => { created = {id, iv}; }});
      if (!active(view)) return;
      if (S.data !== state || file(fresh.id) || fresh.hash !== meta.hash || fresh.size !== meta.size) {
        return feedback(view, '附件记录已有变化，请重新打开后核对。', true);
      }
      if (!H.change('原件已加入同步队列', data => {
        data.files[fresh.id] = {...fresh, added: meta.added, links: {...meta.links}};
        delete data.files[meta.id];
      }, {keepSheet: true})) return feedback(view, '未能更新附件，请检查日程。', true);
      created = null;
      const shown = preview(fresh.id, view.scope);
      target = current;
      await shown;
      await H.waitSave();
    } catch (error) {
      feedback(target, S.write === 'error' ? '本机记录尚未保存，请保留页面并检查存储状态。' : problem(error), true);
    } finally {
      if (created && !file(created.id)) {
        try { await F.discard(created.id, created.iv); }
        catch { feedback(view, '未提交的密文可能仍占用本机空间。', true); }
      }
      if (active(view)) busy(view, false);
    }
  }
  function paintLinks(view) {
    const meta = file(view.id), rows = links(meta);
    $('.files-links', view.panel).innerHTML = '<h3>关联记录 · ' + rows.length + '</h3>' +
      rows.map(row => '<div class="files-row"><span>' + e(row.label) + '</span>' +
        button('files-unlink', '解除关联', '解除关联 ' + row.label, 'text-button',
          key('file', view.id) + attrs(row.kind, row.id)) + '</div>').join('');
    $('[data-act="files-remove"]', view.panel).hidden = !!rows.length;
    if ($('.files-picker', view.panel).open) paintTargets(view);
  }
  function paintTargets(view) {
    const term = normalize($('.files-query', view.panel).value), meta = file(view.id);
    const limit = view.targetLimit || 40;
    const matches = [];
    for (const kind of Object.keys(kinds)) {
      for (const row of S.data[kind] || []) {
        if (M.linked(meta, kind, row.id)) continue;
        const name = label(kind, row);
        if (term && !normalize(name).includes(term)) continue;
        matches.push(button('files-link', '<span>' + e(name) + '</span>' + I('plus', 15), '关联 ' + name,
          'files-target', key('file', view.id) + attrs(kind, row.id)));
        if (matches.length > limit) break;
      }
      if (matches.length > limit) break;
    }
    $('.files-targets', view.panel).innerHTML = matches.slice(0, limit).join('') +
      (matches.length > limit ? button('files-more', '显示更多记录', '', 'text-button') :
        !matches.length ? '<p class="files-hint">没有可关联的记录。</p>' : '');
  }
  async function changeLink(view, {kind, id, file: fileId}, adding) {
    const info = file(fileId);
    if (!info || (adding && !owner(kind, id)) || M.linked(info, kind, id) === adding) return;
    const message = adding ? '已关联附件' : '已解除关联，原件保留在附件库中';
    if (!H.change(message, data => {
      (adding ? M.link : M.unlink)(data.files[fileId], kind, id);
    }, {keepSheet: true})) return;
    const output = $(view.id ? '.files-link-status' : '.files-status', view.panel);
    const focus = document.activeElement;
    if (view.id) paintLinks(view);
    else paintList(view);
    if (focus && !focus.isConnected) {
      const next = view.id ? (adding ? '.files-query' : '.files-picker summary') : '.files-search';
      $(next, view.panel)?.focus({preventScroll: true});
    }
    output.classList.remove('is-error');
    output.textContent = '正在保存关联…';
    try {
      await H.waitSave?.();
      if (active(view)) output.textContent = message;
    } catch {
      if (!active(view)) return;
      output.classList.add('is-error');
      output.textContent = '本机记录尚未保存，请保留页面并检查存储状态。';
    }
  }
  function remove(view) {
    const meta = file(view.id);
    if (!meta || Object.keys(meta.links).length) return;
    const note = S.memory ? '本次修改仅影响当前临时示例。' : '同步后其他设备也会移除这条记录。加密原件仍保留在本机和云端，移除记录不会释放存储空间。';
    if (!confirm('从附件库移除「' + meta.name + '」？' + note)) return;
    if (H.change('已从附件库移除', data => { delete data.files[view.id]; }, {keepSheet: true})) showList(view.scope);
  }
  function action(a, b) {
    if (S.write === 'stale' && current) { onHide(); H.hide(); return H.toast('本页已过期，请重新打开后查看附件。'); }
    if (a === 'files-home') return home();
    if (a === 'files-open') return open(b.dataset.kind, b.dataset.id);
    const view = current;
    if (!view || !active(view)) return;
    const {scope, panel} = view;
    switch (a) {
      case 'files-owner': {
        const editors = {'ref-read': H.modules.library3?.read || H.refRead, task: H.taskForm,
          'task-menu': id => H.taskAction('task-menu', {dataset: {id}}),
          ref: H.modules.library3?.form || H.refForm, project: H.projectForm};
        if (editors[scope.from] && owner(scope.kind, scope.id)) editors[scope.from](scope.id);
        else H.hide();
        return;
      }
      case 'files-back': return showList(scope);
      case 'files-more':
        view.targetLimit = (view.targetLimit || 40) + 40;
        paintTargets(view);
        return panel.querySelectorAll('.files-target')[view.targetLimit - 40]?.focus();
      case 'files-choose': return $('input[type=file]', panel).click();
      case 'files-switch': return showList({...scope, query: '', select: !scope.select});
      case 'files-preview': return preview(b.dataset.file, scope);
      case 'files-reload': return load(view, !!view.bytes);
      case 'files-repair': return repair(view);
      case 'files-download':
        if (!view.bytes || !file(view.id)) return;
        try { P.download(file(view.id), view.bytes); }
        catch { feedback(view, '浏览器无法下载，请检查下载权限后重试。', true); }
        return;
      case 'files-link': case 'files-unlink': return changeLink(view, b.dataset, a === 'files-link');
      case 'files-remove': return remove(view);
      case 'files-retry':
        H.checkCloud();
        feedback(view, '已请求检查同步，完成情况请查看「同步与设备」。');
    }
  }
  function event(ev) {
    const view = current, el = ev.target;
    if (!view || !active(view) || !view.panel.contains(el)) return;
    if (ev.type === 'change' && el.type === 'file') {
      const incoming = [...el.files];
      el.value = '';
      return add(view, incoming);
    }
    // A search field also fires change on blur, between pointer down and up.
    // Replacing the focused result at that point would swallow the first click.
    if (ev.type !== 'input') return;
    if (el.classList.contains('files-search')) {
      view.scope.query = el.value;
      paintList(view);
    }
    if (el.classList.contains('files-query')) {
      view.targetLimit = 40;
      paintTargets(view);
    }
  }
  H.modules.files = Object.freeze({open, home, preview, count, buttons, unlink, action, event, onHide, reset,
    validate: M.validate});
})();
