(() => {
  'use strict';
  const H = globalThis.Phi;
  const {S, D, e, input, button} = H;
  const formats = [['html', 'HTML · 离线阅读'], ['json', 'JSON · 结构化数据']];
  const messages = new Map([
    ['AUTH', '备份口令不正确，或文件已损坏。'],
    ['UNAVAILABLE', '当前浏览器无法完成加密操作。请检查设备的可用内存和安全环境。'],
    ['archive_mode', '正式日程与演示日程的备份不能互相恢复。请选择与当前日程类型一致的备份。'],
    ['archive_unknown', '记录或文件包含不支持的字段或本机私有信息，无法继续。'],
    ['archive_source_invalid', '月度原文与校验值不一致，无法验证原文完整性。请保留原文件。'],
    ['archive_files_limit', '备份文件上限为 128 MiB，附件合计上限为 64 MiB。创建备份时可取消勾选附件原件。'],
    ['archive_files_invalid', '附件清单或内容未通过验证。请保留原文件，换用另一份备份。'],
    ['archive_files_missing', '有附件暂时无法读取。请联网后重试，或取消勾选附件原件。'],
    ['archive_files_conflict', '本机同编号附件未通过核验。已保留原文件，未替换日程。'],
    ['archive_files_store', '附件无法写入本机，未替换日程。请检查可用空间和浏览器存储权限。']
  ]);

  // Plaintext preview and file references belong only to the open sheet.
  // Nothing here is part of a draft, a saved snapshot or cloud metadata.
  let pending = null, operation = null, versions = null;
  function reset() {
    pending = null;
    versions = null;
    operation?.abort();
    operation = null;
  }
  function modeOf(state) {
    const settings = state?.settings;
    return settings && Object.hasOwn(settings, 'sample') && typeof settings.sample === 'boolean' ?
      settings.sample : null;
  }
  const available = () => !S.locked && modeOf(S.data) !== null;
  const cloudAvailable = () => !S.locked && S.memory === false && modeOf(S.data) === false &&
    typeof H.cloudHistory === 'function' && typeof H.readHistory === 'function';
  function requireMode(candidate, sample) {
    if (sample === null || modeOf(S.data) !== sample || modeOf(candidate) !== sample) {
      throw Object.assign(new Error(messages.get('archive_mode')), {code:'archive_mode'});
    }
  }
  function sourceSummary(state, month = null) {
    const sources = state.sources || {};
    const records = month === null ? Object.values(sources) :
      Object.hasOwn(sources, month) ? [sources[month]] : [];
    if (!records.length) return month === null ? '' : '本月没有导入的原文。';
    const files = new Set();
    let lines = 0;
    for (const record of records) {
      lines += record.lines.length;
      for (const asset of record.assets) files.add(asset.file);
    }
    const label = month === null ? `原文覆盖 ${records.length} 个月，` : '本月原文';
    return `${label}共 ${lines} 行，原文附件 ${files.size} 个`;
  }
  function show(name, title, content, options = {}) {
    // Navigating back within this module does not trigger the global onHide.
    // Discard any previous candidate, including when a new read follows it.
    reset();
    H.sheet('archive3-' + name, title,
      `<div class="archive3">${content}<p class="archive3-status" role="status"></p></div>`,
      {context:modeOf(S.data) ? '演示日程' : '正式日程', back:'archive3-open', ...options});
  }
  function home() {
    if (!available()) return;
    const count = Object.keys(S.data.files || {}).length;
    const sources = sourceSummary(S.data);
    show('home', '备份与归档', `
      <div class="archive3-stat">
        <div class="archive3-counts"><span>${S.data.tasks.length} 条事项</span><span>${S.data.refs.length} 份资料</span><span>${count} 个附件</span></div>
        ${sources ? `<p>${e(sources)}</p>` : ''}
      </div>
      <div class="archive3-list">
        <section class="archive3-card"><h3>加密备份</h3>
          <p>保存日程、资料、原文和设置，可一并保存附件原件。恢复前可在本机验证备份、查看差异。</p>
          <div class="archive3-actions">${button('archive3-backup','创建备份','','primary')}
          ${button('archive3-read','验证与恢复','','secondary')}</div>
        </section>
        ${cloudAvailable() ? `<section class="archive3-card"><h3>云端历史版本</h3>
          <p>按保存时间查找版本，比较差异后可恢复日程。</p>
          <div class="archive3-actions">${button('archive3-history','查看历史版本','','secondary')}</div>
        </section>` : ''}
        <section class="archive3-card"><h3>明文归档</h3>
          <p>按月导出 HTML，方便离线阅读。也可导出单月或全部记录的 JSON 文件，供其他工具读取。</p>
          <div class="archive3-actions">${button('archive3-month','按月导出','','secondary')}
          ${button('archive3-full','全部 JSON','','secondary')}</div>
        </section>
      </div>
      <p class="help">${S.memory ? '演示日程只在当前页面有效。' : '恢复后的记录会同步到其他已配对设备。'}</p>`,
      {back:'settings'});
  }

  const historyTitle = '云端历史版本';
  const historyStale = '版本列表已过期。请等待同步完成后重新载入。';
  const localTime = at => new Date(at).toLocaleString('zh-CN', {
    year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:false
  });
  function historyError(code, list) {
    const expired = ['missing','STALE','aborted'].includes(code);
    if (expired) list = null;
    const message =
      code === 'rate' ? '云端暂时限制了访问频率，请稍后再试。' :
      code === 'offline' ? '无法连接云端。请检查网络后重试。' :
      expired ? historyStale :
      ['denied','identity','public','config'].includes(code) ? '无法访问云端历史版本。请检查配对和同步状态。' :
      code === 'archive_mode' ? '这个版本不属于正式日程，无法恢复。' :
      ['integrity','INVALID','archive_unknown','archive_source_invalid'].includes(code) ?
        '无法验证这个版本，请选择其他版本。' : '无法读取云端历史版本，请稍后重试。';
    show('history', historyTitle, `<p role="alert" class="archive3-warn">${e(message)}未更改日程。</p>
      <div class="archive3-actions">${button('archive3-history','重新载入','','secondary')}</div>`,
      {back:list ? 'archive3-history-back' : 'archive3-open'});
    versions = list;
  }
  function historyList(list) {
    if (!list || !cloudAvailable()) return;
    if (list.phase !== S.phase || list.source !== S.data) return historyError('STALE');
    const {items, page, more} = list;
    const rows = items.map(({at}, index) => {
      const current = page === 1 && index === 0;
      const label = current ? '当前云端' : `${(page - 1) * 12 + index} 次保存前`;
      const time = localTime(at);
      return `<li><div><small>${label}</small><time>${e(time)}</time></div>
        ${button('archive3-history-view','比较',`比较${label} ${time}`,'secondary',` data-index="${index}"`)}</li>`;
    }).join('');
    const nav = page > 1 || more ? `<div class="archive3-actions">
      ${page > 1 ? button('archive3-history-prev','上一页','','secondary') : ''}
      ${more ? button('archive3-history-next','下一页','','secondary') : ''}</div>` : '';
    show('history', historyTitle, `<p class="help">按本地时间从新到旧排列。比较版本不会更改记录。</p>
      ${rows ? `<ol class="archive3-history">${rows}</ol>` : '<p class="archive3-stat">没有更多历史版本。</p>'}
      ${nav}`);
    versions = list;
  }

  // The picker keeps opaque commit IDs in memory only. Each row button carries
  // a page-local index; the saved revision is display text, never a write target.
  async function historyRead(page, selected) {
    if (!cloudAvailable() || operation) return;
    const prior = (selected || page > 1) ? versions : null;
    const phase = S.phase, source = S.data;
    if (prior && (prior.phase !== phase || prior.source !== source)) return historyError('STALE');
    const status = selected ? '正在本机解密并比较所选版本…' : '正在读取云端历史版本…';
    show('history', historyTitle, `<p class="archive3-stat" role="status">${status}</p>`,
      {back:prior ? 'archive3-history-back' : 'archive3-open'});
    versions = prior;
    const controller = operation = new AbortController(), {signal} = controller;
    const active = () => operation === controller && !signal.aborted && phase === S.phase && cloudAvailable();
    try {
      if (!selected) {
        const {items, more} = await H.cloudHistory(page, signal);
        if (!active()) return;
        historyList({items:items.map(({sha,at}) => ({sha,at})), more, page, phase, source});
        return;
      }
      const {state, rev} = await H.readHistory(selected.sha, signal);
      if (!active()) return;
      if (source !== S.data) return historyError('STALE');
      requireMode(state, false);
      if (!Number.isSafeInteger(rev) || rev < 1) return historyError('INVALID', prior);
      const packet = {state, blobs:null, history:{rev, at:selected.at}};
      const local = await inspect(packet, signal, active);
      if (!active()) return;
      if (source !== S.data) return historyError('STALE');
      preview(packet, local, false);
      versions = prior;
    } catch (error) {
      if (active()) historyError(error?.code, prior);
    } finally {
      if (operation === controller) operation = null;
    }
  }

  function create() {
    const files = Object.values(S.data.files || {});
    const sources = sourceSummary(S.data);
    const bytes = files.reduce((n, meta) => n + meta.size, 0);
    const size = bytes < 1024 ? bytes + ' 字节' : bytes < 1048576 ?
      (bytes / 1024).toFixed(1) + ' KiB' : (bytes / 1048576).toFixed(2) + ' MiB';
    show('backup', '创建加密备份', `
      <p class="help">备份已保存的记录和设置，不含配对凭据、本机口令和草稿。</p>
      ${sources ? `<p class="archive3-stat">${e(sources)}</p>` : ''}
      ${files.length ? `<label class="archive3-check"><input type="checkbox" name="bundle" checked>
        <span>同时保存 ${files.length} 个附件原件（共 ${size}）</span></label>
        <p class="help">附件原件合计上限 64 MiB。缺少本机副本时需联网读取。取消勾选后仍会加密保存附件清单、关联和密钥，但仅凭这份备份无法还原附件原件。</p>` : ''}
      ${input('备份口令','pass','','password','required minlength="8" placeholder="至少 8 个字符" autocomplete="new-password"')}
      <p class="help">请单独保管备份口令。遗失后将无法解密这份备份。</p>`,
      {form:'archive3-backup-form',save:'下载加密备份'});
  }

  function read() {
    show('read', '验证加密备份', `
      <p class="help">在本机解密并预览差异，不会改动日程或附件。支持本应用的旧版加密备份，文件上限 128 MiB。</p>
      ${input('加密备份文件','file','','file','required accept=".json,application/json"')}
      ${input('备份口令','pass','','password','required autocomplete="off"')}
      <p class="help">请选择${modeOf(S.data) ? '演示' : '正式'}日程的加密备份。配对文件和明文归档不能用于恢复。</p>`,
      {form:'archive3-read-form',save:'验证并预览'});
  }

  function plain(monthly) {
    const kind = monthly ? 'month' : 'full';
    const month = S.date.slice(0,7);
    const sources = sourceSummary(S.data, monthly ? month : null);
    show(kind, monthly ? '按月导出' : '全部记录 · JSON', `
      ${monthly ? input('选择月份','month',month,'month',
        'required min="1901-01" max="2199-12" placeholder="YYYY-MM" pattern="[0-9]{4}-(0[1-9]|1[0-2])"') +
        H.select('文件格式','format',formats,'html') : ''}
      ${sources ? `<p class="archive3-stat archive3-sources" aria-live="polite">${e(sources)}</p>` : ''}
      <p class="help">${monthly ?
        '包括当月原文、计划事项及其当月跟进、日期计数、日评、整周周评和月度回顾。其他月份事项在本月的投入只显示合计。附件列出名称和大小，原文附件可带用途和说明。' :
        '包括日程、项目、资料正文、回顾、日历规则、全部原文、原文与记录的对应关系以及附件清单。'}</p>
      ${Object.keys(S.data.sources || {}).length ? '<p class="help">原文保留表格、计算结果和链接地址。带有已识别授权参数的链接只保留原文标题。阅读版会标明复算结果，地址可复制。</p>' : ''}
      <p class="archive3-warn">文件未经加密，任何拿到文件的人都能阅读。归档不含附件原件，无法用于恢复。</p>`,
      {form:`archive3-${kind}-form`,save:'下载明文归档'});
  }

  function event({target}) {
    if (!available() || target.form?.id !== 'archive3-month-form' || target.name !== 'month') return;
    const label = target.form.querySelector('.archive3-sources');
    label.textContent = H.allowedDate(target.value + '-01') ? sourceSummary(S.data, target.value) : '请选择有效月份。';
  }

  function download(content, name, html = false) {
    H.download(content, html ? 'text/html;charset=utf-8' : 'application/json;charset=utf-8',
      'Philosophia-' + name + (html ? '.html' : '.json'));
    H.hide();
    H.toast('已发起下载，请检查保存位置');
  }
  function exportPlain(form, monthly) {
    const kind = monthly ? form.elements.format.value : 'json';
    const month = monthly ? form.elements.month.value : '';
    const iso = month + '-01';
    if (monthly && !H.allowedDate(iso)) return H.formError('请选择 1901 至 2199 年间的有效月份。');
    if (kind === 'html') return download(PhiArchive.month(S.data, iso), month, true);
    const data = monthly ? PhiArchiveData.month(S.data, iso) : PhiArchiveData.full(S.data);
    download(JSON.stringify(data, null, 2), monthly ? month : D.today() + '-all');
  }

  // Only authenticated cloud history may retrieve a removed attachment by ID.
  // Never replace a conflicting local object or fabricate an absent original.
  async function historyOriginal(meta, signal) {
    try { await PhiFiles.cipher(meta, null, signal, {memory:false}); }
    catch (err) {
      if (err?.code !== 'file_missing' || signal.aborted) throw err;
      const bytes = await H.filesTransport().readMedia({id:meta.id, signal});
      if (!bytes || signal.aborted) throw err;
      await PhiFiles.restore(meta, bytes, {signal, preserve:true});
    }
  }
  async function checkFiles(state, blobs, signal, restoring = false, history = false) {
    const current = S.data.files, memory = S.memory;
    let verified = 0;
    for (const item of Object.values(state.files || {})) {
      const existing = current?.[item.id];
      if (existing && ['hash','key','size'].some(k => existing[k] !== item[k])) {
        return {problem:'附件编号与当前资料冲突，无法安全替换。已保留原有记录。'};
      }
      if (history) {
        if (restoring) {
          try { await historyOriginal(item, signal); }
          catch { return {problem:'未能取得并验证该版本的全部附件原件，未替换日程。请检查网络、附件及本机空间。'}; }
        }
        continue;
      }
      // A schedule-only backup can relink a previously removed file if this
      // device still holds a verifiable encrypted copy. Never fetch on preview.
      if (!blobs && (restoring || !existing || memory)) {
        try {
          const transport = restoring && existing && !memory ? () => H.filesTransport() : null;
          await PhiFiles.cipher(item, transport, signal, {memory});
          verified++;
        } catch {
          return {problem:'备份只有附件清单，缺少可验证的附件。请改用包含附件的备份。'};
        }
      }
    }
    return {verified};
  }
  async function inspect(packet, signal, active) {
    const local = await checkFiles(packet.state, packet.blobs, signal, false, !!packet.history);
    if (active() && PhiCloudBox.sizeOf(packet.state) > PhiCloudBox.limit) {
      local.overCapacity = !await PhiCloudBox.fits(packet.state, S.memory ? null : PhiVault.cloud());
    }
    return local;
  }

  function preview(packet, local, sample) {
    const {state, blobs, legacy, created, history} = packet;
    requireMode(state, sample);
    const {rows, range, identical} = PhiArchivePreview.compare(S.data, state);
    const sources = sourceSummary(state);
    const files = Object.keys(state.files || {}).length;
    const bundled = files > 0 && blobs !== null;
    const stamp = H.restoreStamp();
    const offline = !S.memory && (navigator.onLine === false || !['synced','syncing','waiting'].includes(S.cloud?.code));
    const unavailable = history ? '暂时只能比较。请先保存草稿，联网并等设备显示已同步后再比较。' :
      S.memory ? '请先提交或清空未保存的草稿，再重新验证备份。' :
        '现在只能核验。请先保存草稿，联网并等设备显示已同步后重新验证。';
    const problem = local.problem ||
      (identical && !bundled ? '日程与当前记录一致，无需替换。' :
        local.overCapacity ? '日程超出同步容量，暂时无法恢复。' :
        stamp == null || (!identical && offline) ? unavailable : '');
    const origin = history ? `云端版本 ${history.rev}　${localTime(history.at)}` :
      legacy ? '旧版加密备份' : '备份时间　' + new Date(created).toLocaleString('zh-CN');
    const report = !files ? '无附件' : history ? `共 ${files} 个附件。恢复时会逐个核验原件，缺失时停止恢复。` :
      bundled ? `已逐个核验 ${files} 个附件` :
      `仅含附件清单，本机已核验 ${local.verified || 0} / ${files} 个副本` +
      (!problem && local.verified < files ? '。恢复时会检查其余原件，必要时联网读取。' : '');
    const targets = new Set();
    for (const kind of ['tasks','projects','refs']) for (const row of state[kind]) targets.add(kind + ':' + row.id);
    const missing = Object.values(state.files || {}).reduce((n, item) =>
      n + Object.keys(item.links).filter(link => !targets.has(link)).length, 0);
    const summary = `<p class="archive3-stat">${e(origin)}<br>记录覆盖日期　<span class="archive3-range">${e(range)}</span>
      ${sources ? `<br>${e(sources)}` : ''}<br>${e(report)}</p>
      ${missing ? `<p class="archive3-warn">${missing} 处附件关联指向该版本中不存在的记录。附件仍可在附件库中查看。</p>` : ''}
      <table class="archive3-table" aria-label="各类记录替换前后对照">
        <thead><tr><th scope="col">类别</th><th scope="col">当前 → ${history ? '所选' : '备份'}</th>
        <th scope="col">新增 / 改动</th><th scope="col">移除</th></tr></thead>
        <tbody>${rows.map(r => `<tr><th scope="row">${e(r.label)}</th>
          <td>${r.before} → ${r.after}</td><td>${r.added} / ${r.changed}</td><td>${r.removed}</td></tr>`).join('')}</tbody>
      </table>`;
    const back = history ? 'archive3-history-back' : 'archive3-read';
    const title = history ? '比较云端版本' : '备份已通过验证';
    const cancel = history ? button(back,'返回版本列表','','secondary') : button('dismiss','仅验证，不恢复','','secondary');
    if (problem) {
      show('preview', title, `<p class="archive3-stat">${e(problem)}</p>` + summary, {back,footer:cancel});
      return;
    }
    const warning = history ? '恢复会用所选版本替换当前记录，移除该版本中没有的内容。同步后会生成新版本，保留原有历史。恢复后可立即撤销。' :
      identical ? '记录一致。仅补齐本机缺少的附件副本，保留已有文件。' :
      '恢复将替换日程、资料、原文和设置，移除备份中没有的记录。' +
      (S.memory ? '本次演示只在当前页面有效。' : '本机口令和配对信息不变。恢复后的记录会同步到其他已配对设备。') +
      '恢复后可立即撤销。';
    show('preview', title, `<p class="${identical ? 'help' : 'archive3-warn'}">${e(warning)}</p>` + summary,
      {back, form:'archive3-apply-form', footer:
        `${cancel}<button type="submit" class="${identical ? 'primary' : 'danger'}">${history ? '恢复此版本' : identical ? '补齐附件' : '替换当前记录'}</button>`});
    // Remember the mode separately in case the current state changes in place.
    pending = {state, blobs, stamp, identical, sample, fromCloud:!!history, phase:S.phase, source:S.data};
  }

  function action(a, target) {
    if (!available()) return;
    switch (a) {
      case 'archive3-open': return home();
      case 'archive3-backup': return create();
      case 'archive3-read': return read();
      case 'archive3-history': return historyRead(1);
      case 'archive3-history-next': if (versions?.more) return historyRead(versions.page + 1); break;
      case 'archive3-history-prev': if (versions?.page > 1) return historyRead(versions.page - 1); break;
      case 'archive3-history-back': return historyList(versions);
      case 'archive3-history-view': {
        const index = Number(target?.dataset?.index);
        if (Number.isInteger(index) && versions?.items[index]) return historyRead(versions.page, versions.items[index]);
        break;
      }
      case 'archive3-month': return plain(true);
      case 'archive3-full': return plain(false);
    }
  }

  function stillCurrent(item) {
    if (!item || item !== pending || S.phase !== item.phase || (item.fromCloud && !cloudAvailable())) return false;
    requireMode(item.state, item.sample);
    return S.data === item.source && item.stamp != null && item.stamp === H.restoreStamp();
  }
  async function submit(form) {
    if (S.locked || !form.isConnected || operation) return;
    const sample = modeOf(S.data);
    if (sample === null) return H.formError(messages.get('archive_mode'));
    const controller = operation = new AbortController();
    const {signal} = controller, phase = S.phase;
    const active = () => !signal.aborted && form.isConnected && available() && S.phase === phase;
    const status = form.querySelector('.archive3-status');
    const error = form.querySelector('.error');
    if (error) error.hidden = true;
    const fields = form.elements;
    const inputs = [...fields].filter(el => !el.disabled && el.tagName !== 'BUTTON');
    for (const el of inputs) el.disabled = true;
    try {
      switch (form.id) {
        case 'archive3-month-form': return exportPlain(form, true);
        case 'archive3-full-form': return exportPlain(form, false);
        case 'archive3-backup-form': {
          const password = fields.pass.value;
          if (password.trim().length < 8) return H.formError('请设置至少 8 个字符的备份口令。');
          fields.pass.value = '';
          const includeFiles = !!fields.bundle?.checked;
          status.textContent = includeFiles ? '正在核验附件并加密备份…' : '正在加密备份…';
          const packet = await PhiArchive3.seal(S.data, password, {
            signal, includeFiles, memory:S.memory, transport:S.memory ? null : () => H.filesTransport()
          });
          if (!active()) return;
          requireMode(S.data, sample);
          download(JSON.stringify(packet), D.today() + (includeFiles ? '-with-files' : '-backup'));
          return;
        }
        case 'archive3-read-form': {
          const file = fields.file.files[0];
          if (!file || !file.size || file.size > PhiArchive3.maxBytes) return H.formError('请选择不超过 128 MiB 的加密备份文件。');
          const password = fields.pass.value;
          fields.pass.value = '';
          if (!password) return H.formError('请输入备份口令。');
          status.textContent = '正在本机验证日程和随附文件…';
          const text = await file.text();
          if (!active()) return;
          const packet = await PhiArchive3.open(PhiArchive3.parse(text), password, signal, sample);
          if (!active()) return;
          requireMode(packet.state, sample);
          const local = await inspect(packet, signal, active);
          if (active()) preview(packet, local, sample);
          return;
        }
        case 'archive3-apply-form': {
          const item = pending;
          const stale = '资料或同步状态已变化，未替换日程。请重新验证备份。';
          const expired = () => item?.fromCloud ? historyError('STALE') : H.formError(stale);
          if (!stillCurrent(item)) return expired();
          let issue = '';
          const prepare = async () => {
            if (!active() || !stillCurrent(item)) throw new Error(stale);
            status.textContent = '正在核验附件…';
            const {problem} = await checkFiles(item.state, item.blobs, signal, true, item.fromCloud);
            if (problem) {
              issue = problem;
              throw new Error(problem);
            }
            if (!active() || !stillCurrent(item)) throw new Error(stale);
            if (item.blobs) {
              status.textContent = '正在保存已核验的附件…';
              await PhiArchiveFiles.stage(item.state, item.blobs, signal, {memory:S.memory});
            }
            if (!active() || !stillCurrent(item)) throw new Error(stale);
            status.textContent = S.memory ? '正在恢复演示日程…' : '正在复核同步版本…';
          };
          if (item.identical) {
            await prepare();
            if (!active()) return;
            H.hide();
            H.toast('已核验并补齐本机附件，未更改日程');
            return;
          }
          status.textContent = S.memory ? '正在恢复演示日程…' : '正在核对最新同步版本…';
          // The app checks the remote head and local revision immediately
          // before applying one undoable change. Only this path writes state.
          try {
            const hasFiles = Object.keys(item.state.files || {}).length > 0;
            await H.restoreTest(item.state, item.stamp, hasFiles ? prepare : undefined);
          }
          catch (err) {
            if (!active()) return;
            if (err?.code === 'UNAVAILABLE') return H.formError('本机未能保存，未替换日程。请检查可用空间和存储权限后重试。');
            if (err?.code === 'STALE') return expired();
            H.formError(issue || messages.get(err?.code) || (err?.message?.includes('同步容量') ?
              '未替换日程。所选记录超过当前设备的同步容量。' :
              '未替换日程。请检查网络和同步状态，确认当前资料为最新版本后重新比较。'));
          }
        }
      }
    } catch (err) {
      if (active()) H.formError(messages.get(err?.code) ||
        (form.id === 'archive3-read-form' ? '无法验证备份。请核对备份口令及文件是否完整。' : '操作未完成。请检查资料和可用空间后重试。'));
    } finally {
      if (operation === controller) operation = null;
      if (status) status.textContent = '';
      if (form.isConnected) for (const el of inputs) el.disabled = false;
    }
  }

  H.modules.archive3 = Object.freeze({home, action, event, submit, reset, onHide:reset});
})();
