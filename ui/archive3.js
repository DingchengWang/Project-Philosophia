(() => {
  'use strict';
  const H = globalThis.Phi;
  const {S, D, e, input, button} = H;
  const formats = [['html', 'HTML · 离线阅读'], ['json', 'JSON · 结构化数据']];
  const messages = new Map([
    ['AUTH', '备份口令不正确，或文件已损坏。'],
    ['UNAVAILABLE', '当前浏览器无法完成加密操作。请检查设备的可用内存和安全环境。'],
    ['archive_sample_only', '此版本只支持虚构测试日程。'],
    ['archive_unknown', '备份含不支持的字段或授权信息。请选择本应用生成的测试备份。'],
    ['archive_files_limit', '备份文件上限为 128 MiB，附件合计上限为 64 MiB。可先取消勾选附件，只备份日程和附件清单。'],
    ['archive_files_invalid', '附件清单或内容未通过验证。请保留原文件，换用另一份备份。'],
    ['archive_files_missing', '有附件暂时无法读取。请联网后重试，或取消勾选附件，只备份日程和附件清单。'],
    ['archive_files_conflict', '本机同编号附件未通过核验。已保留原文件，未替换日程。'],
    ['archive_files_store', '附件无法写入本机，未替换日程。请检查可用空间和浏览器存储权限。']
  ]);

  // Plaintext preview and file references belong only to the open sheet.
  // Nothing here is part of a draft, a saved snapshot or cloud metadata.
  let pending = null, operation = null;
  function reset() {
    pending = null;
    operation?.abort();
    operation = null;
  }
  const available = () => !S.locked && S.data?.settings?.sample === true;
  const check = (name, label, attrs = 'required') =>
    `<label class="archive3-check"><input type="checkbox" name="${name}" ${attrs}><span>${e(label)}</span></label>`;
  function show(name, title, content, options = {}) {
    // Navigating back within this module does not trigger the global onHide.
    // Discard any previous candidate, including when a new read follows it.
    reset();
    H.sheet('archive3-' + name, title,
      `<div class="archive3">${content}<p class="archive3-status" role="status"></p></div>`,
      {back:'archive3-open', ...options});
  }
  function home() {
    if (!available()) return;
    const count = Object.keys(S.data.files || {}).length;
    show('home', '备份与归档', `
      <p class="archive3-stat">${S.data.tasks.length} 条事项　${S.data.refs.length} 份资料　${count} 个附件</p>
      <div class="archive3-list">
        <section class="archive3-card"><h3>加密备份</h3>
          <p>保存日程、资料和设置，可一并保存附件。用备份口令即可离线核验，确认前不会替换记录。</p>
          <div class="archive3-actions">${button('archive3-backup','创建备份','','primary')}
          ${button('archive3-read','验证与恢复','','secondary')}</div>
        </section>
        <section class="archive3-card"><h3>明文归档</h3>
          <p>按月导出离线阅读版 HTML，或用 JSON 保存一个月或全部记录。文件未经加密，仅供阅读或分析。</p>
          <div class="archive3-actions">${button('archive3-month','按月导出','','secondary')}
          ${button('archive3-full','全部 JSON','','secondary')}</div>
        </section>
      </div>
      <p class="help">${S.memory ? '演示中的恢复只在当前页面有效。' : '已配对设备恢复后会自动同步。'}仅使用虚构测试资料。</p>`,
      {back:'settings'});
  }

  function create() {
    const files = Object.values(S.data.files || {});
    const bytes = files.reduce((n, meta) => n + meta.size, 0);
    const size = bytes < 1024 ? bytes + ' 字节' : bytes < 1048576 ?
      (bytes / 1024).toFixed(1) + ' KiB' : (bytes / 1048576).toFixed(2) + ' MiB';
    show('backup', '创建加密备份', `
      <p class="help">保存当前页面已提交的测试记录及设置，不含配对凭据、本机口令和草稿。请单独保管备份口令，遗失后无法找回。</p>
      ${files.length ? check('bundle', `同时保存 ${files.length} 个附件（共 ${size}）`, 'checked') +
        '<p class="help">附件合计上限 64 MiB。缺少本地副本时需联网读取。取消勾选仍会加密保存清单、关联和附件密钥，无法单独还原附件内容。</p>' : ''}
      ${input('备份口令','pass','','password','required minlength="8" placeholder="至少 8 个字符" autocomplete="new-password"')}
      ${input('重复备份口令','confirm','','password','required autocomplete="new-password"')}`,
      {form:'archive3-backup-form',save:'下载加密备份'});
  }

  function read() {
    show('read', '验证加密备份', `
      <p class="help">选择本应用的测试备份。此步只在本机解密、核验并预览差异，不写入日程或附件。支持旧版加密备份，文件上限 128 MiB。</p>
      ${input('加密备份文件','file','','file','required accept=".json,application/json"')}
      ${input('备份口令','pass','','password','required autocomplete="off"')}
      <p class="archive3-warn">只接受虚构测试资料。请勿选择配对文件、真实记录或明文归档。</p>`,
      {form:'archive3-read-form',save:'验证并预览'});
  }

  function plain(monthly) {
    const kind = monthly ? 'month' : 'full';
    const month = input('选择月份','month',S.date.slice(0,7),'month',
      'required min="1901-01" max="2199-12" placeholder="YYYY-MM" pattern="[0-9]{4}-(0[1-9]|1[0-2])"');
    show(kind, monthly ? '按月导出' : '全部记录 · JSON', `
      ${monthly ? month + H.select('文件格式','format',formats,'html') : ''}
      <p class="help">${monthly ?
        '包括本月计划事项、日期计数、日评、整周周评和月度回顾。仅列本月事项的当月跟进记录及附件名称和大小。其他月份事项在本月的投入只显示合计。' :
        '结构化数据包括日程、项目、资料正文、记录、日历规则及附件清单，供其他工具读取。'}</p>
      <p class="archive3-warn">文件未经加密，任何拿到文件的人都能阅读。文件不含附件内容，无法用于恢复。</p>`,
      {form:`archive3-${kind}-form`,save:'下载明文归档'});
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

  async function checkFiles(state, blobs, signal, restoring = false) {
    const current = S.data.files, memory = S.memory;
    let verified = 0;
    for (const item of Object.values(state.files || {})) {
      const existing = current?.[item.id];
      if (existing && ['hash','key','size'].some(k => existing[k] !== item[k])) {
        return {problem:'附件编号与当前资料冲突，无法安全替换。已保留原有记录。'};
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

  function preview(packet, local) {
    const {state, blobs, legacy, created} = packet;
    const {rows, range, identical} = PhiArchivePreview.compare(S.data, state);
    const files = Object.keys(state.files || {}).length;
    const bundled = files > 0 && blobs !== null;
    const stamp = H.restoreStamp();
    const offline = !S.memory && (navigator.onLine === false || !['synced','syncing','waiting'].includes(S.cloud?.code));
    const unavailable = S.memory ? '请先提交或清空未保存的草稿，再重新验证备份。' :
      '现在只能核验。请先保存草稿，联网并等设备显示已同步后重新验证。';
    const problem = local.problem ||
      (identical && !bundled ? '日程与当前记录一致，无需替换。' :
        local.overCapacity ? '日程超出当前版本的同步容量，仅能验证备份。' :
        stamp == null || (!identical && offline) ? unavailable : '');
    const origin = legacy ? '旧版加密备份' : '备份时间　' + new Date(created).toLocaleString('zh-CN');
    const report = !files ? '无附件' : bundled ? `已逐个核验 ${files} 个附件` :
      `仅含附件清单，本机已核验 ${local.verified || 0} / ${files} 个副本` +
      (!problem && local.verified < files ? '。确认后会检查其余原件，必要时联网读取。' : '');
    const targets = new Set();
    for (const kind of ['tasks','projects','refs']) for (const row of state[kind]) targets.add(kind + ':' + row.id);
    const missing = Object.values(state.files || {}).reduce((n, item) =>
      n + Object.keys(item.links).filter(link => !targets.has(link)).length, 0);
    const summary = `<p class="archive3-stat">${e(origin)}<br>事项与回顾日期　<span class="archive3-range">${e(range)}</span><br>${e(report)}</p>
      ${missing ? `<p class="archive3-warn">${missing} 处附件关联指向备份中不存在的记录。附件仍可在附件库中查看。</p>` : ''}
      <table class="archive3-table" aria-label="各类记录替换前后对照">
        <thead><tr><th scope="col">类别</th><th scope="col">当前 → 备份</th>
        <th scope="col">新增 / 改动</th><th scope="col">移除</th></tr></thead>
        <tbody>${rows.map(r => `<tr><th scope="row">${e(r.label)}</th>
          <td>${r.before} → ${r.after}</td><td>${r.added} / ${r.changed}</td><td>${r.removed}</td></tr>`).join('')}</tbody>
      </table>`;
    const cancel = button('dismiss','仅验证，不恢复','','secondary');
    if (problem) {
      show('preview', '备份已通过验证', `<p class="archive3-stat">${e(problem)}</p>` + summary,
        {back:'archive3-read',footer:cancel});
      return;
    }
    const warning = identical ? '日程与当前记录一致。可以补齐本机缺失的附件副本，保留已有文件。' :
      '恢复将替换当前测试日程、资料和日程设置。备份中没有的记录会被移除。' +
      (S.memory ? '本次演示只在当前页面有效。' : '本机口令和配对信息不变。恢复会同步到其他已配对设备。') +
      '恢复后可立即撤销。';
    show('preview', '备份已通过验证', summary +
      `<p class="archive3-warn">${e(warning)}</p>` +
      check('confirm', identical ? '确认补齐测试备份中的附件。' : '确认用测试备份替换当前记录。'),
      {back:'archive3-read', form:'archive3-apply-form', footer:
        `${cancel}<button type="submit" class="${identical ? 'primary' : 'danger'}">${identical ? '补齐附件' : '确认恢复'}</button>`});
    // sheet() discards the previous sheet's state. Retain only what this
    // specific confirmation requires, never the file or its password.
    pending = {state, blobs, stamp, identical, phase:S.phase, source:S.data};
  }

  function action(a) {
    if (!available()) return;
    switch (a) {
      case 'archive3-open': return home();
      case 'archive3-backup': return create();
      case 'archive3-read': return read();
      case 'archive3-month': return plain(true);
      case 'archive3-full': return plain(false);
    }
  }

  function stillCurrent(item) {
    return item && item === pending && S.phase === item.phase &&
      S.data === item.source && item.stamp != null && item.stamp === H.restoreStamp();
  }
  async function submit(form) {
    if (!available() || !form.isConnected || operation) return;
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
          if (fields.confirm.value !== password) return H.formError('两次输入的备份口令不同。');
          fields.pass.value = fields.confirm.value = '';
          const includeFiles = !!fields.bundle?.checked;
          status.textContent = includeFiles ? '正在核验附件并加密备份…' : '正在加密备份…';
          const packet = await PhiArchive3.seal(S.data, password, {
            signal, includeFiles, memory:S.memory, transport:S.memory ? null : () => H.filesTransport()
          });
          if (active()) download(JSON.stringify(packet), D.today() + (includeFiles ? '-with-files' : '-backup'));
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
          const packet = await PhiArchive3.open(PhiArchive3.parse(text), password, signal);
          if (!active()) return;
          const local = await checkFiles(packet.state, packet.blobs, signal);
          if (active() && PhiCloudBox.sizeOf(packet.state) > PhiCloudBox.limit) {
            local.overCapacity = !await PhiCloudBox.fits(packet.state, S.memory ? null : PhiVault.cloud());
          }
          if (active()) preview(packet, local);
          return;
        }
        case 'archive3-apply-form': {
          if (!fields.confirm.checked) return H.formError('请先核对并勾选恢复确认。');
          const item = pending;
          const stale = '资料或同步状态已变化，未替换日程。请重新验证备份。';
          if (!stillCurrent(item)) return H.formError(stale);
          let issue = '';
          const prepare = async () => {
            if (!active() || !stillCurrent(item)) throw new Error(stale);
            status.textContent = '正在核验附件…';
            const {problem} = await checkFiles(item.state, item.blobs, signal, true);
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
            if (err?.code === 'STALE') return H.formError(stale);
            H.formError(issue || messages.get(err?.code) || (err?.message?.includes('同步容量') ?
              '未替换日程。备份超过当前设备的同步容量。' :
              '未替换日程。请检查网络和同步状态，确认当前资料为最新版本后重新验证。'));
          }
        }
      }
    } catch (err) {
      if (active()) H.formError(messages.get(err?.code) ||
        (form.id === 'archive3-read-form' ? '无法验证备份。请使用本应用生成的加密测试备份并核对口令。' : '操作未完成。请核对测试资料和可用空间后重试。'));
    } finally {
      if (operation === controller) operation = null;
      if (status) status.textContent = '';
      if (form.isConnected) for (const el of inputs) el.disabled = false;
    }
  }

  H.modules.archive3 = Object.freeze({home, action, submit, reset, onHide:reset});
})();
