(() => {
  'use strict';
  const H = globalThis.Phi, {D,S,e,$,$$,button,key} = H;
  const W = globalThis.PhiWork, F = globalThis.PhiFind3;
  const pageSize = 60;
  const taskFields = ['dateField','project','category','color','urgency','originalMark','mode','done','follow','tag','timeFrom','timeTo'];
  const allFields = ['q','kind','originMonth','from','to',...taskFields];
  const select = (name,label,pairs,value='') => H.select(label,name,pairs,String(value));
  const byName = (a,b) => a[1].localeCompare(b[1],'zh-CN');
  const formNow = () => $('#find3-search-form');
  let selected = new Set(), rows = [], preview = null, limit = pageSize, lastFilter = '';
  function reset() {
    selected = new Set();
    rows = [];
    lastFilter = '';
    preview = null;
    limit = pageSize;
  }

  function choices(name) {
    switch (name) {
      case 'project': return S.data.projects.map(p => [p.id,p.name || '未命名项目']).sort(byName);
      case 'category': return Object.entries(S.data.categories || {}).map(([id,c]) => [id,c.name]).sort(byName);
      case 'color': return Object.keys(H.colorNames).filter(c => c !== 'none').map(c => [c,H.legendName(c)]);
      case 'urgency': return [['0','无'],['1','!'],['2','!!'],['3','!!!']];
      case 'originalMark': return [['⭕',H.legendName('circle')],['❌',H.legendName('cross')]];
      case 'mode': return Object.entries(H.modes).filter(([id]) => id).map(([id,[symbol,text]]) => [id,symbol + ' ' + text]);
      case 'done': return [['yes','已完成'],['no','未完成']];
      case 'follow': return [['yes','待跟进'],['no','不跟进']];
    }
  }

  function filterFields(o) {
    const any = ['', '不限'];
    const months = Object.keys(S.data.sources || {}).sort().reverse().map(id => [id,H.currentMonth(id)]);
    if (o.originMonth && !months.some(([id]) => id === o.originMonth)) months.push([o.originMonth,'原文月份不可用']);
    const pick = (name,label,empty) => {
      const opts = choices(name);
      const value = String(o[name] ?? '');
      // A deleted target should yield zero hits, never silently select the whole library.
      if (value && (value !== '-' || o[name + 'Exact']) && !opts.some(([id]) => id === value)) opts.push([value,'此选项已不可用']);
      let missing = '-';
      while (opts.some(([id]) => id === missing)) missing += '-';
      return select(name,label,[any,...(empty ? [[missing,empty]] : []),...opts],value);
    };
    return `<div class="find3-grid">
      ${select('kind','查找范围',[['','全部内容'],...Object.entries(F.kinds)],o.kind)}
      ${months.length ? select('originMonth','原文月份',[any,...months],o.originMonth) : '<input type="hidden" name="originMonth">'}
      ${H.input('起始日期','from',o.from,'date',H.dateAttrs)}
      ${H.input('结束日期','to',o.to,'date',H.dateAttrs)}
      <p class="help find3-wide">日期包含首尾两天。项目和回顾按覆盖日期，${months.length ? '有原文的资料按原文月份，其他' : ''}资料按更新日，附件按添加日筛选。${months.length ? '选择原文月份后，只显示来自该月的记录。' : ''}</p>
    </div>
    <div class="find3-grid" id="find3-task-fields">
      <p class="help find3-wide">以下条件只筛选事项。完成与跟进可同时选择。</p>
      ${select('dateField','事项日期依据',[['date','计划日'],['due','截止日'],['completedOn','完成日（含估算）'],['followDate','跟进日'],['workLog','用时记录日']],o.dateField)}
      ${H.input('开始时间从','timeFrom',o.timeFrom,'time')}
      ${H.input('开始时间至','timeTo',o.timeTo,'time')}
      ${pick('done','完成状态')}${pick('follow','跟进状态')}${pick('mode','执行方式','未指定')}
      ${pick('project','所属项目','无项目')}${pick('category','事项分类','未分类')}${H.input('标签全名','tag',o.tag)}
      ${pick('color','优先色','无高亮')}${pick('urgency','紧急程度')}${pick('originalMark','原始标记','无标记')}
    </div>`;
  }
  const bulkOptions = [['project', '项目'], ['category', '分类'], ['color', '颜色'], ['mode', '模式'], ['originalMark', '原始标记']];
  function bulkFields() {
    const keep = ['', '保持不变'];
    const day = (name,label) => H.input(label,'b_'+name,'','date',
      `min="${W.lower}" max="${name === 'completedOn' ? D.today() : W.upper}"`);
    return `<div class="find3-grid">
      ${day('date', '移至指定日期')}
      <label class="field"><span>或平移天数</span><input type="number" step="1" name="b_shift" placeholder="+ 推后，− 提前"></label>
      ${bulkOptions.map(([key, label]) => select('b_' + key, label, [keep, ['clear', '清空'],
        ...choices(key).map(([id, text]) => ['=' + id, text])])).join('')}
      ${select('b_urgency', '紧急程度', [keep, ...choices('urgency')])}
      ${select('b_done', '完成状态', [keep, ['true', '已完成'], ['false', '未完成']])}
      ${day('completedOn', '实际完成日期（选填）')}
      ${select('b_follow', '跟进状态', [keep, ['true', '需要跟进'], ['false', '取消跟进'], ['clearDate', '需要跟进，清空跟进日期']])}
      ${day('followDate', '跟进日期（选填）')}
    </div>`;
  }
  function bulkPatch(form) {
    const fields = new FormData(form), get = key => fields.get('b_' + key) || '', patch = {};
    for (const key of ['date', 'completedOn', 'followDate']) {
      const day = get(key);
      if (!day) continue;
      if (!D.isDate(day) || day < W.lower || day > W.upper) throw Error('请填写有效日期，年份限 1901 至 2199。');
      patch[key] = day;
    }
    const shift = get('shift');
    if (shift) {
      if (patch.date) throw Error('指定日期和平移天数只能选一项。');
      if (!/^[+-]?\d+$/.test(shift) || !Number.isSafeInteger(+shift) || !+shift) throw Error('平移天数须为非零整数。');
      if (Math.abs(+shift) > D.diff(W.upper,W.lower)) throw Error('平移天数超出了支持的日期范围。');
      patch.shift = +shift;
    }
    for (const [key, label] of bulkOptions) {
      const value = get(key);
      if (!value) continue;
      if (value === 'clear') patch[key] = '';
      else if (choices(key).some(([id]) => '=' + id === value)) patch[key] = value.slice(1);
      else throw Error('请重新选择' + label + '。');
    }
    const urgency = get('urgency');
    if (urgency) {
      if (!/^[0-3]$/.test(urgency)) throw Error('紧急程度须为 0 至 3。');
      patch.urgency = +urgency;
    }
    for (const key of ['done', 'follow']) {
      const value = get(key);
      if (!value) continue;
      if (key === 'follow' && value === 'clearDate') {
        if (patch.followDate) throw Error('清空跟进日期时，请留空跟进日期。');
        patch.follow = true;
        patch.followDate = '';
      } else if (value === 'true' || value === 'false') patch[key] = value === 'true';
      else throw Error('请重新选择完成或跟进状态。');
    }
    if (patch.completedOn && !patch.done) throw Error('填写实际完成日期时，请将完成状态设为“已完成”。');
    if (patch.followDate && !patch.follow) throw Error('填写跟进日期时，请选择“需要跟进”。');
    if (!Object.keys(patch).length) throw Error('请至少选择一项要修改的内容。');
    return patch;
  }

  function home(query='',opts={},resume) {
    const o = F.filters(opts);
    const body = `<div class="find3-panel">
      <div class="find3-tools">
        <input type="search" aria-label="搜索全部内容" name="q" autocomplete="off" value="${e(query)}" placeholder="搜索标题、正文或标签，空格分隔" enterkeyhint="search">
        ${button('find3-reset','重置','','secondary')}
        <button type="submit" hidden>查看结果或预览修改</button>
      </div>
      <details class="find3-filters"><summary>筛选条件</summary>${filterFields(o)}
        <div class="find3-bar">${button('find3-show','查看结果','','secondary')}</div>
      </details>
      <p class="find3-info" role="status" aria-live="polite"></p>
      <div class="find3-bar find3-origins" hidden></div>
      <div class="find3-bar">
        ${button('find3-all','全选匹配事项','','subtle')}
        ${button('find3-none','取消选择','','text-button')}
      </div>
      <details class="find3-bulk">
        <summary>批量修改</summary>
        <p class="help">改期保留截止时间和已记录的用时。重复事项只改所选日期，不改整组规则。</p>
        ${bulkFields()}
        <p class="help">新完成的事项默认记为今天。要补填缺失的完成日，请选择“已完成”并填写实际日期。已有实际完成日期或勾选时间的事项保留原记录。变更优先色和原始标记不会改变完成或跟进状态。</p>
        <div class="find3-bar">${button('find3-preview','预览修改','','primary')}${button('find3-cancel','清空修改','','text-button')}</div>
        <div class="find3-preview" tabindex="-1"></div>
      </details>
      <div class="find3-list"></div>
      ${button('find3-more','显示更多','','secondary')}
    </div>`;
    H.sheet('find3','高级搜索与批量修改',body,{form:'find3-search-form',cls:'finder-sheet',focus:'[name=q]',
      data:'data-p3="find3"',footer:`<span id="find3-selected" role="status"></span>
      ${button('find3-batch','批量修改','','primary')}`});
    reset();
    const form = formNow();
    // A transient IME spelling must not remove selected tasks. Some browsers
    // dispatch their last input before compositionend, so commit it here too.
    for (const field of [form.elements.q,form.elements.tag]) {
      field.addEventListener('compositionstart',() => { field.dataset.composing = '1'; });
      field.addEventListener('compositionend',() => {
        delete field.dataset.composing;
        if (form.isConnected) refresh(form,true);
      });
    }
    // Keep a validation message next to the edit controls, even in a long result list.
    $('.find3-preview',form).before($('.error',form));
    if (resume) {
      restored(form,resume);
      $('.sheet-body',form).scrollTop = resume.scroll;
    } else refresh(form);
  }

  function readFilters(form) {
    const kind = form.elements.kind.value;
    const tasks = !kind || kind === 'task';
    $('#find3-task-fields',form).hidden = !tasks;
    const values = {};
    for (const name of allFields) {
      const field = form.elements.namedItem(name);
      if (taskFields.includes(name)) field.disabled = !tasks;
      if (field.disabled || !field.value) continue;
      if (name === 'project' || name === 'category') {
        values[name] = field.selectedIndex === 1 ? '-' : field.value;
        if (field.selectedIndex > 1) values[name + 'Exact'] = true;
      } else values[name] = field.value;
    }
    return values;
  }
  function flag(form) {
    // A search or a selection alone never changes a saved record.
    form.dataset.changed = $$('[name^="b_"]',form).some(el => el.value || el.validity.badInput) ? '1' : '';
  }
  function invalidate(form) {
    preview = null;
    $('.find3-preview',form).replaceChildren();
    $('.error',form).hidden = true;
    flag(form);
  }
  function stats(form) {
    const count = selected.size;
    const tasks = rows.filter(row => row.kind === 'task').length;
    $('#find3-selected',form).textContent = count ? '已选 ' + count + ' 项' : '勾选事项后可批量修改';
    $('[data-act="find3-batch"]',form).disabled = !count;
    $('[data-act="find3-all"]',form).disabled = !tasks || tasks === count;
    $('[data-act="find3-all"]',form).textContent = '全选匹配的 ' + tasks + ' 项';
    $('[data-act="find3-none"]',form).disabled = !count;
    $('[data-act="find3-all"]',form).parentElement.hidden = !tasks;
    const bulk = $('.find3-bulk',form);
    bulk.hidden = !count && !form.dataset.changed;
    $('summary',bulk).textContent = '批量修改 · 已选 ' + count + ' 项';
    if (bulk.hidden) bulk.open = false;
  }
  function marked(text,ranges) {
    if (!ranges.length) return e(text);
    let html = '', cursor = 0;
    for (const [start,end] of ranges) {
      html += e(text.slice(cursor,start)) + '<mark>' + e(text.slice(start,end)) + '</mark>';
      cursor = end;
    }
    return html + e(text.slice(cursor));
  }
  function related(row,index,query,month) {
    const target = month && row.origins ? PhiLibrary3.preferSource(row,month) : row;
    const origin = H.modules.origin4?.link?.(target) || '';
    const matches = [], others = [];
    for (const [i,ref] of (row.refs || []).entries()) {
      const title = ref.title || '无标题', ranges = F.ranges(title,query);
      const body = '<small>关联资料</small><span>' + marked(title,ranges) + '</span>';
      const link = button('find3-ref',body,'','find3-ref text-button',key('index',index) + key('ref',i));
      (ranges.length ? matches : others).push(link);
    }
    const links = matches.concat(others);
    if (!origin && !links.length) return '';
    const rest = links.length > 2 ? `<details class="find3-more-refs"><summary>其他关联资料（${links.length-2} 份）</summary>${links.slice(2).join('')}</details>` : '';
    return `<div class="find3-context">${origin}${links.slice(0,2).join('')}${rest}</div>`;
  }
  function show(form) {
    const list = $('.find3-list',form), query = form.elements.q.value, month = form.elements.originMonth.value;
    const highlight = text => query ? marked(text,F.ranges(text,query)) : e(text);
    list.innerHTML = rows.slice(0,limit).map((row,index) => {
      const {kind,id,title,meta,snippet} = row;
      const pick = kind === 'task' ? `<label class="find3-check"><input type="checkbox" aria-label="选择 ${e(title)}" data-index="${index}"${selected.has(id)?' checked':''}></label>` : '';
      const body = `<strong>${highlight(title)}</strong><small>${highlight(meta)}</small>${snippet ? '<span class="find3-snippet">' + highlight(snippet) + '</span>' : ''}`;
      return `<div class="find3-row">${pick}<div class="find3-result">${button('find3-open',body,'','find3-open',key('index',index))}${related(row,index,query,month)}</div></div>`;
    }).join('');
    const more = $('[data-act="find3-more"]',form);
    more.hidden = limit >= rows.length;
    more.textContent = '再显示 ' + Math.max(0,Math.min(rows.length-limit,pageSize)) + ' 条';
    stats(form);
  }

  function refresh(form,fromEvent=false) {
    const o = readFilters(form);
    // The change on search-field blur must not remove a button just pressed.
    const invalid = allFields.some(k => {
      const control = form.elements.namedItem(k);
      return control.willValidate && !control.validity.valid;
    });
    const signature = JSON.stringify([o,invalid]);
    if (fromEvent && lastFilter === signature) {
      flag(form);
      return;
    }
    lastFilter = signature;
    if (fromEvent) limit = pageSize;
    invalidate(form);
    const badRange = invalid || (o.from && o.to && o.from > o.to);
    rows = badRange ? [] : F.search(S.data,o.q,o);
    const visible = new Set(rows.filter(r => r.kind === 'task').map(r => r.id));
    for (const id of selected) if (!visible.has(id)) selected.delete(id);
    const fields = allFields.filter(k => k !== 'q' && o[k] && !(k === 'dateField' && o[k] === 'date'));
    const active = fields.slice(0,3).map(name => {
      const el = form.elements.namedItem(name);
      const value = el.selectedOptions?.[0]?.textContent || el.value;
      if (name === 'originMonth') return '原文 ' + value;
      return value.length > 20 ? value.slice(0,20) + '…' : value;
    });
    if (fields.length > 3) active.push('等 ' + fields.length + ' 项');
    $('.find3-filters summary',form).textContent = ['筛选条件',...active].join(' · ');
    const count = visible.size && visible.size !== rows.length ? '，含 ' + visible.size + ' 项日程' : '';
    const results = rows.length ? '找到 ' + rows.length + ' 条结果' + count : '没有匹配的结果，请放宽筛选条件。';
    $('.find3-info',form).textContent = invalid ? '请检查筛选日期和时间。' : badRange ? '结束日期不能早于起始日期。' : results;
    const originals = $('.find3-origins',form);
    const entry = H.modules.origin4?.entry?.(o.originMonth);
    originals.hidden = !entry;
    originals.innerHTML = entry ? entry + (o.q ? '<span class="help">在所有月份的原文中逐字查找完整输入。</span>' : '') : '';
    show(form);
  }

  function event(ev) {
    const el = ev.target, form = el.form;
    if (form?.id !== 'find3-search-form' || ev.isComposing || el.dataset.composing) return;
    if (el.matches('.find3-check input')) {
      const row = rows[Number(el.dataset.index)];
      if (row?.kind !== 'task') return;
      if (el.checked) selected.add(row.id);
      else selected.delete(row.id);
      invalidate(form);
      stats(form);
    } else if (el.name.startsWith('b_')) {
      invalidate(form);
      stats(form);
    } else if (allFields.includes(el.name)) {
      refresh(form,true);
    }
  }
  function submit(form) {
    if (!selected.size) {
      if (form.dataset.changed && $('.find3-bulk',form).open) return H.formError('请先在结果中勾选需要修改的事项。');
      $('.find3-filters',form).open = false;
      $('.find3-open',form)?.focus();
      return;
    }
    const bulk = $('.find3-bulk',form);
    bulk.open = true;
    invalidate(form);
    try {
      const patch = bulkPatch(form), today = D.today();
      const list = F.plan(S.data,selected,patch,today);
      if (!list.length) return H.formError('所选事项已经符合这些设置，没有需要修改的内容。');
      preview = {patch,today,list,query:JSON.stringify(readFilters(form))};
      const panel = $('.find3-preview',form);
      panel.innerHTML = `<strong>将修改 ${list.length} 项，其余 ${selected.size-list.length} 项保持不变</strong>
        ${list.map(({before,changes}) => `<div class="find3-delta"><strong>${e(before.title)} · ${e(before.date)}</strong><small>${e(changes.join('\n'))}</small></div>`).join('')}
        <div class="find3-sticky">${button('find3-revise','返回调整','','secondary')}${button('find3-apply','确认修改 ' + list.length + ' 项','','primary')}</div>`;
      panel.focus({preventScroll:true});
      panel.scrollIntoView({block:'start'});
    } catch (error) {
      H.formError(error.message);
    }
  }
  function apply(form) {
    if (!preview) return H.formError('请先预览修改。');
    const stale = () => {
      refresh(form);
      H.formError('事项、日期或设置已有变化，请重新预览。');
    };
    const {patch,today,list,query} = preview;
    // Recheck the latest records, including changes from another device.
    // Completion timestamps record confirmation, rather than preview time.
    let final;
    try {
      const o = readFilters(form);
      if (D.today() !== today || JSON.stringify(o) !== query || JSON.stringify(patch) !== JSON.stringify(bulkPatch(form))) return stale();
      // A linked name can stop matching even when the task itself did not change.
      const matches = new Set(F.search(S.data,o.q,o).filter(r => r.kind === 'task').map(r => r.id));
      if ([...selected].some(id => !matches.has(id))) return stale();
      final = F.plan(S.data,selected,patch,today);
    } catch {
      return stale();
    }
    if (final.length !== list.length || final.some((row,i) =>
        JSON.stringify(row.before) !== JSON.stringify(list[i].before) ||
        JSON.stringify(row.changes) !== JSON.stringify(list[i].changes))) return stale();
    const changed = new Map(final.map(row => [row.before.id,row]));
    return H.change('已批量修改 ' + changed.size + ' 项',data => {
      for (const t of data.tasks) {
        const row = changed.get(t.id);
        if (!row) continue;
        Object.assign(t,row.after);
        H.modules.repeat?.onEdit(row.before,t);
      }
    });
  }
  function open(form,b,linked=false) {
    const row = rows[Number(b.dataset.index)];
    if (!row || (form.dataset.changed && !confirm('打开这条结果会放弃尚未应用的批量修改。继续吗？'))) return;
    if (linked) {
      const ref = row.refs?.[Number(b.dataset.ref)];
      if (ref) return H.modules.library3.read(ref.id,form.elements.originMonth.value);
      return;
    }
    const {kind,id} = row;
    switch (kind) {
      case 'task': return H.taskForm(id);
      case 'project': return H.go('projects',id);
      case 'ref': return H.modules.library3.read(id,form.elements.originMonth.value);
      case 'daily': case 'weekly': return H.review(kind === 'weekly' ? 'week' : 'day',W.clamp(id));
      case 'reflection': return H.modules.reflection.action('reflection-read',{dataset:{key:id}});
      case 'file': return H.modules.files.preview(id);
    }
  }
  function action(a,b) {
    if (a === 'find3-home') return home(b.dataset.query ?? $('#search-input')?.value ?? '',b.dataset);
    const form = formNow();
    if (!form) return;
    switch (a) {
      case 'find3-reset':
        for (const k of allFields) form.elements.namedItem(k).value = k === 'dateField' ? 'date' : '';
        selected.clear();
        limit = pageSize;
        refresh(form);
        form.elements.q.focus();
        break;
      case 'find3-show':
        $('.find3-filters',form).open = false;
        $('.find3-open',form)?.focus();
        break;
      case 'find3-all': case 'find3-none':
        selected = new Set(a === 'find3-all' ? rows.filter(r => r.kind === 'task').map(r => r.id) : []);
        invalidate(form);
        show(form);
        break;
      case 'find3-more': {
        const next = limit;
        limit += pageSize;
        show(form);
        $$('.find3-open',form)[next]?.focus();
        break;
      }
      case 'find3-batch': case 'find3-revise':
        $('.find3-filters',form).open = false;
        $('.find3-bulk',form).open = true;
        $('.find3-bulk summary',form).focus();
        $('.find3-bulk',form).scrollIntoView({block:'start'});
        break;
      case 'find3-preview': return form.requestSubmit();
      case 'find3-cancel':
        for (const field of $$('[name^="b_"]',form)) field.value = '';
        invalidate(form);
        stats(form);
        break;
      case 'find3-apply': return apply(form);
      case 'find3-open': return open(form,b);
      case 'find3-ref': return open(form,b,true);
    }
  }

  function capture(form) {
    // Preserve unavailable IDs across lock. A missing option would turn an
    // exact search into an unrestricted one when the named controls restore.
    const scope = {originMonth:form.elements.originMonth.value};
    for (const name of ['project','category']) {
      const field = form.elements.namedItem(name);
      scope[name] = field.selectedIndex === 1 ? null : field.value;
    }
    return {scope,selected:[...selected],limit,filters:$('.find3-filters',form).open,bulk:$('.find3-bulk',form).open};
  }
  function reopen(meta) {
    home('',{...meta.scope,projectExact:true,categoryExact:true});
  }
  function restored(form,meta) {
    for (const name of ['project','category']) {
      if (meta.scope?.[name] === null) form.elements.namedItem(name).selectedIndex = 1;
    }
    selected = new Set(meta.selected);
    limit = meta.limit;
    refresh(form);
    $('.find3-filters',form).open = meta.filters;
    $('.find3-bulk',form).open = meta.bulk;
  }
  function originBack() {
    const form = formNow();
    if (!form || form.dataset.changed) return;
    // Keep only search controls and selected IDs. Recompute hits on return.
    const meta = {...capture(form),scroll:$('.sheet-body',form).scrollTop};
    const values = Object.fromEntries(allFields.map(name => [name,form.elements.namedItem(name).value]));
    return () => home(values.q,{...values,...meta.scope,projectExact:true,categoryExact:true},meta);
  }
  H.modules.find3 = {home,action,event,submit,capture,reopen,restored,originBack,reset,onHide:reset};
})();
