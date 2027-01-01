(() => {
  'use strict';
  const H = globalThis.Phi, R = globalThis.PhiRepeat;
  const {D, S, e, I, $, key, idk, button, input, area, select, dateAttrs, wd} = H;
  const weekdays = '一二三四五六日';
  const kinds = [['weekly','按周选择星期'], ['weekdays','周一至周五'], ['daily','按天'], ['monthly','按月']];
  const months = [['clamp','缺少这一天时改到月末'], ['skip','跳过没有这一天的月份'], ['last','始终在月末']];
  const dayNumber = iso => D.diff(iso, D.monday(iso)) + 1;
  const upper = iso => iso < '2199-12-31' ? iso : '2199-12-31';
  const saved = id => Object.hasOwn(S.data.series || {}, id) ? S.data.series[id] : null;
  const byTask = id => H.find('tasks', id);
  const unit = kind => ({daily:'天', weekly:'周', monthly:'个月'})[kind];
  const lastInput = new WeakMap();
  let pendingStop = null;
  function reset() { pendingStop = null; }

  function describe(rule) {
    if (rule.kind === 'weekdays') return '每周一至周五';
    const every = '每' + (rule.interval > 1 ? ' ' + rule.interval + ' ' : '') + unit(rule.kind);
    if (rule.kind === 'weekly') {
      const days = [...rule.weekdays].sort().map(n => weekdays[n-1]).join('、周');
      return rule.interval === 1 ? '每周' + days : every + '的周' + days;
    }
    if (rule.kind === 'monthly') {
      if (rule.monthly === 'last') return every + '的最后一天';
      return every + ' ' + Number(rule.start.slice(-2)) + ' 日';
    }
    return every;
  }

  function card([id, rule], rows, today) {
    const upcoming = rows.filter(t => !t.done && t.date >= today).sort((a,b) => a.date.localeCompare(b.date));
    const until = rule.stopped ? rule.stopped + ' 起停止' : rule.end + ' 截止';
    const status = rule.stopped ? '已停止' : rule.end < today ? '已到期' : rule.start > today ? '未开始' : '进行中';
    const edit = rule.stopped ? '恢复并预览' : rule.end < today ? '续排或编辑' : '编辑或延长';
    const target = upcoming[0] || (rows.length === 1 ? rows[0] : null);
    return `<article class="repeat-card">
      <div class="repeat-card-head">
        <span class="repeat-pill">${status}${rows.length < 2 ? ' · 共 '+rows.length+' 次' : ''}</span>
        ${rows.length > 1 ? button('repeat-browse','共 '+rows.length+' 次 · 按月查看'+I('chevr',15),'','text-button',idk(id)) : ''}
      </div>
      <h3>${e(rule.template.title)}</h3>
      <p class="repeat-hint">${e(describe(rule))} · ${e(rule.start)} 起 · ${e(until)}</p>
      <div class="repeat-actions">
        ${button('repeat-edit',edit,'','subtle',idk(id))}
        ${target ? button('repeat-open',(upcoming.length ? '下一次 · ' : '查看 · ')+H.shortDate(target.date),'','text-button',idk(target.id)) : ''}
        ${!rule.stopped && rule.end >= today ? button('repeat-stop','停止后续','','text-button',idk(id)) : ''}
      </div>
    </article>`;
  }

  function monthNav(keys, month) {
    if (keys.length < 2) return '';
    const i = keys.indexOf(month);
    const arrow = (step,icon,label,neighbor) => H.iconBtn('repeat-'+step,icon,label,
      neighbor ? key('month',neighbor) : ' disabled');
    return `<div class="repeat-nav">
      ${arrow('prev','chevl','上一个有安排的月份',keys[i-1])}
      <select data-repeat-month aria-label="查看月份">${H.options(keys.map(m => [m,H.currentMonth(m+'-01')]),month)}</select>
      ${arrow('next','chevr','下一个有安排的月份',keys[i+1])}
    </div>`;
  }

  // Browse saved occurrences by their actual date, even if a single edit
  // moved one outside the rule's current range or into another month.
  function monthList(id, selected) {
    const rule = saved(id), today = D.today();
    const rows = S.data.tasks.filter(t => t.seriesId === id)
      .sort((a,b) => a.date.localeCompare(b.date) || H.sortTimed(a,b));
    if (!rule || !rows.length) return '';
    const keys = [...new Set(rows.map(t => t.date.slice(0,7)))];
    const month = keys.includes(selected) ? selected : keys.find(m => m >= today.slice(0,7)) || keys.at(-1);
    const inMonth = rows.filter(t => t.date.startsWith(month));
    const list = inMonth.map(t => {
      const labels = ['周'+wd(t.date)];
      if (t.start) labels.push(t.start);
      if (t.done) labels.push('已完成');
      if (t.date !== t.seriesDate) labels.push('原定 '+H.fullShort(t.seriesDate));
      else if (t.seriesException) labels.push('单独调整');
      const title = t.title !== rule.template.title ? `<strong>${e(t.title)}</strong>` : '';
      return button('repeat-open',`<b>${H.shortDate(t.date)}</b><span>${e(labels.join(' · '))}${title}</span>${I('chevr',16)}`,
        '', 'repeat-item', idk(t.id)+key('date',t.date)+(t.date===today?' aria-current="date"':''));
    }).join('');
    const done = inMonth.filter(t => t.done).length;
    return `${monthNav(keys,month)}
      <p class="repeat-summary" role="status">${keys.length === 1 ? H.currentMonth(month+'-01')+' · ' : ''}共 ${inMonth.length} 次${done ? ' · 已完成 '+done+' 次' : ''}</p>
      <div>${list}</div>`;
  }

  function browse(id) {
    const body = monthList(id,S.date.slice(0,7));
    if (!body) return home();
    H.sheet('repeat-browse',saved(id).template.title,
      `<div class="repeat-panel repeat-browser" data-p3="repeat"${idk(id)}>${body}</div>`,
      {back:'repeat-home',context:'重复安排 · 按月查看'});
  }

  function home() {
    const today = D.today(), records = Object.entries(S.data.series || {});
    const bySeries = new Map(records.map(([id]) => [id, []]));
    for (const t of S.data.tasks) bySeries.get(t.seriesId)?.push(t);
    const inactive = rule => Number(!!rule.stopped || rule.end < today);
    records.sort(([,a],[,b]) => inactive(a)-inactive(b) || a.end.localeCompare(b.end));
    const body = `<div class="repeat-panel">
      <div class="repeat-actions">${button('repeat-from-date',I('plus',16)+'新建重复事项','','primary',key('date',S.date < today ? today : S.date))}</div>
      <p class="repeat-hint">选择起止日，预览并跳过个别日期。每次都能在当天单独编辑或删除，已删除的日期不会在延长时补回。</p>
      ${records.length ? records.map(entry => card(entry,bySeries.get(entry[0]),today)).join('') : '<p class="repeat-summary">还没有重复安排。</p>'}
    </div>`;
    H.sheet('repeat-home','重复安排',body);
  }

  function optionsFor(values, current, fallback) {
    if (current && !values.some(([key]) => key === current)) values.push([current, fallback]);
    return values;
  }

  function details(t) {
    const projects = [['','不关联项目'], ...S.data.projects.map(p => [p.id,p.name])];
    const categories = [['','未指定'], ...Object.entries(S.data.categories || {}).map(([id,c]) => [id,c.name])];
    return `<details class="repeat-fold" data-repeat-details>
      <summary>项目、性质、截止时间与备注</summary>
      <div class="repeat-panel">
        <div class="repeat-row">
          ${select('所属项目','project',optionsFor(projects,t.project,'已移除的项目'),t.project)}
          ${select('事项性质','category',optionsFor(categories,t.category,'已移除的性质'),t.category)}
        </div>
        <div class="repeat-row">
          ${input('每次当天截止','dueTime',t.dueTime,'time')}
          ${select('执行方式','mode',Object.entries(H.modes).map(([k,[,name]]) => [k,name]),t.mode)}
        </div>
        <div class="repeat-row">
          ${select('优先色','color',Object.keys(H.colorNames).map(k => [k,H.legendName(k)]),t.color || 'none')}
          ${select('紧急程度','urgency',[['0','无'],['1','!'],['2','!!'],['3','!!!']],String(t.urgency))}
        </div>
        ${area('每次的备注','note',t.note,'maxlength="80000"',3)}
      </div>
    </details>`;
  }

  function editor({id = H.uid(), sourceId = '', iso = S.date, editing = false, month = ''} = {}) {
    const old = editing && saved(id);
    const source = sourceId && byTask(sourceId);
    if ((editing && !old) || (sourceId && !source)) return H.toast('安排已变化，请重新打开。');
    const today = D.today(), history = source && source.date < today;
    const start = history ? today : old?.start || source?.date || (H.allowedDate(iso) ? iso : today);
    const rule = old || {
      start, end:upper(D.month(start,3)), kind:'weekly', interval:1, weekdays:[dayNumber(source?.date || start)],
      monthly:'clamp', skip:{}, template:R.templateOf(source || {project:S.project})
    };
    const t = rule.template;
    const hint = editing ? '只调整今天及以后的安排。单独编辑过的事项，以及已有完成、跟进、用时记录或关联资料和附件的事项都会保留。' :
      history ? '从今天起排，默认沿用原来的星期。历史事项保持独立，完成、跟进和用时记录留在原处。' :
      source ? '原事项的日期入选时，保留原内容并纳入系列。完成、跟进和用时只保留在原事项上。' :
      '按所选范围生成，含起止日期。到期后可手动延长。';
    const body = `<div class="repeat-panel">
      <p class="repeat-hint">${hint}${source?.origin && source.note ? '原备注仅留在原事项上。' : ''}</p>
      ${area('事项名称','title',t.title,'required maxlength="4096" placeholder="要反复安排的事项"',1)}
      <div class="repeat-row">
        ${input('开始日期','from',rule.start,'date','required '+dateAttrs)}
        ${input('排至（含当天）','through',rule.end,'date','required '+dateAttrs)}
      </div>
      <div class="repeat-actions">
        ${button('repeat-extend','延长一个月','','subtle')}
        <span class="repeat-hint">每期最长 ${R.MAX_SPAN} 天</span>
      </div>
      <div class="repeat-row">
        ${select('重复方式','kind',kinds,rule.kind)}
        ${input('间隔','interval',rule.interval,'number','min="1" max="365" step="1" inputmode="numeric" required')}
      </div>
      <div data-repeat-week>
        <div class="repeat-days" role="group" aria-label="重复的星期">${Array.from(weekdays,(name,i) =>
          `<label><input type="checkbox" name="weekday${i+1}" aria-label="星期${name}"${rule.weekdays.includes(i+1)?' checked':''}><span>${name}</span></label>`
        ).join('')}</div>
        <p class="repeat-hint">按开始日期所在周计算，每周从周一开始。</p>
      </div>
      ${select('每月日期','monthly',months,rule.monthly)}
      <div class="repeat-row">${input('开始时间','start',t.start,'time')}${input('结束时间','end',t.end,'time')}</div>
      ${details(t)}
      <div class="repeat-preview" data-repeat-preview></div>
    </div>`;
    const title = old?.stopped ? '恢复重复安排' : editing ? '编辑重复安排' : '新建重复事项';
    H.sheet('repeat-rule',title,body,{
      form:'repeat-rule-form',save:editing?'保存安排':'生成事项',focus:!t.title?'[name=title]':'',
      data:' data-p3="repeat"' + idk(id) + key('source',sourceId) + key('editing',editing?'1':'') +
        key('skip',Object.keys(rule.skip).join(',')) + key('auto-day',editing?'':'1') + key('month',month)
    });
    refresh($('#repeat-rule-form'));
  }

  function fromTask(id) {
    const t = byTask(id);
    if (!t) return H.toast('这条事项已不存在。');
    if (!R.linked(t)) return editor({sourceId:id});
    if (!saved(t.seriesId)) return H.toast('找不到原重复安排，仍可单独编辑本次事项。');
    editor({id:t.seriesId,editing:true,month:t.seriesDate.slice(0,7)});
  }
  function fromDate(iso) { editor({iso}); }

  function skipMap(form) {
    return Object.fromEntries((form.dataset.skip || '').split(',').filter(Boolean).map(date => [date,true]));
  }

  function read(form) {
    const f = form.elements, {id, editing, source} = form.dataset;
    const old = editing && saved(id);
    if (editing && !old) throw new Error('重复安排已变化，请重新打开。');
    const template = R.templateOf({});
    for (const k of Object.keys(template)) template[k] = k === 'urgency' ? Number(f[k].value) : f[k].value;
    // Textareas normalize CRLF; keep original line endings on untouched fields.
    const prev = old?.template || (source && byTask(source));
    for (const k of ['title', 'note']) {
      if (prev?.[k]?.replace(/\r\n?/g,'\n') === template[k]) template[k] = prev[k];
    }
    const rule = {
      ...(old || {}), start:f.from.value, end:f.through.value, kind:f.kind.value,
      interval:f.kind.value === 'weekdays' ? 1 : Number(f.interval.value),
      weekdays:[1,2,3,4,5,6,7].filter(n => f['weekday'+n].checked),
      monthly:f.monthly.value, skip:skipMap(form), template
    };
    delete rule.stopped;
    return rule;
  }

  function draftPlan(form, rule) {
    return R.plan(S.data,form.dataset.id,rule,{sourceId:form.dataset.source});
  }
  function diffText(plan) {
    const changes = ['新增 '+plan.add.length+' 次'];
    if (plan.adopted) changes.push('纳入原事项 1 次');
    else if (plan.update.length) changes.push('更新 '+plan.update.length+' 次');
    if (plan.remove.length) changes.push('移除 '+plan.remove.length+' 次');
    if (plan.protectedDates.length) changes.push('保留例外 '+plan.protectedDates.length+' 次');
    return changes.join(' · ');
  }

  function preview(form, rule) {
    const today = D.today();
    const future = form.dataset.editing || form.dataset.source;
    const all = R.dates({...rule,skip:{}}).filter(date => !future || date >= today);
    const chosen = all.filter(date => !rule.skip[date]);
    let plan, warning = '';
    try {
      const previewRule = rule.template.title.trim() ? rule : {...rule,template:{...rule.template,title:'预览'}};
      plan = draftPlan(form,previewRule);
    } catch (err) { warning = err.message; }
    const protectedDates = new Set(plan?.protectedDates);
    const monthKeys = [...new Set(all.map(date => date.slice(0,7)))];
    const month = monthKeys.includes(form.dataset.month) ? form.dataset.month : monthKeys[0];
    const monthDates = all.filter(date => date.slice(0,7) === month);
    const summary = chosen.length ? describe(rule) + ' · 已选 ' + chosen.length + ' / ' + all.length + ' 次' :
      all.length ? '已跳过本期所有日期' : '范围内没有可安排的日期';
    const sourceInfo = form.dataset.source && byTask(form.dataset.source)?.date >= today && plan && !plan.adopted ?
      '<p class="repeat-hint">原日期未入选，原事项将独立保留。</p>' : '';
    const nav = monthNav(monthKeys,month);
    const chips = monthDates.map(iso => {
      const fixed = protectedDates.has(iso);
      const include = fixed || !rule.skip[iso];
      const label = H.dayText(iso,true) + ' 星期' + wd(iso) + (fixed ? '，保留单次记录' : include ? '，点按跳过' : '，点按恢复');
      return button('repeat-skip', H.shortDate(iso)+' '+wd(iso), label, '',
        key('date',iso) + ` aria-pressed="${include}"${fixed?' disabled':''}`);
    }).join('');
    const rolled = form.dataset.editing && !form.dataset.manualStart && saved(form.dataset.id)?.start < rule.start;
    return `<p class="repeat-summary" role="status">${e(summary)}</p>
      ${rolled ? '<p class="repeat-hint">本期起点已顺延，历史记录不变。</p>' : ''}
      ${plan ? `<p class="${plan.remove.length?'repeat-warn':'repeat-hint'}">${e(diffText(plan))}</p>` : ''}
      ${sourceInfo}
      ${warning ? `<p class="repeat-warn">${e(warning)}</p>` : ''}
      ${chips ? `${nav}<p class="repeat-hint">点日期跳过，再点恢复。${protectedDates.size?'变淡的日期保留单次记录。':''}</p>
      <div class="repeat-dates">${chips}</div>` : ''}`;
  }

  function refresh(form, resetScroll = false) {
    const f = form.elements, kind = f.kind.value;
    $('.error',form).hidden = true;
    form.dataset.previewDay = D.today();
    if (form.dataset.source) f.from.min = form.dataset.previewDay;
    const expired = form.dataset.editing && f.through.value < form.dataset.previewDay;
    $('[data-act="repeat-extend"]',form).textContent = expired ? '从今天续排一个月' : '延长一个月';
    $('[data-repeat-week]',form).hidden = kind !== 'weekly';
    f.monthly.closest('label').hidden = kind !== 'monthly';
    f.interval.disabled = f.interval.closest('label').hidden = kind === 'weekdays';
    $('span',f.interval.closest('label')).textContent = '重复间隔（' + (unit(kind) || '天') + '）';
    const body = $('[data-repeat-preview]',form);
    const scroll = resetScroll ? 0 : $('.repeat-dates',body)?.scrollTop || 0;
    try { body.innerHTML = preview(form,read(form)); }
    catch (err) { body.innerHTML = `<p class="repeat-warn" role="status">${e(err.message)}</p>`; }
    const dates = $('.repeat-dates',body);
    if (dates) dates.scrollTop = scroll;
  }
  function jump(control, month) {
    const browser = control.closest('.repeat-browser'), form = control.form;
    if (browser) {
      const body = monthList(browser.dataset.id,month);
      if (!body) return home();
      browser.innerHTML = body;
      browser.closest('.sheet-body').scrollTop = 0;
    } else {
      form.dataset.month = month;
      refresh(form,true);
    }
    const scope = browser || form, action = control.dataset.act;
    const arrow = action && $(`[data-act="${action}"]:not(:disabled)`,scope);
    (arrow || $('[data-repeat-month]',scope))?.focus({preventScroll:true});
  }
  function event(ev) {
    const input = ev.target, form = input.form;
    if (input.hasAttribute('data-repeat-month')) {
      if (ev.type === 'change') jump(input,input.value);
      return;
    }
    if (form?.id !== 'repeat-rule-form') return;
    // A blur can dispatch change between pointerdown and click. Keep the
    // preview buttons in place if input already rendered this same value.
    if (ev.type === 'input' && input.tagName === 'SELECT') return;
    const value = input.type === 'checkbox' ? input.checked : input.value;
    if (ev.type === 'input') lastInput.set(input,value);
    if (ev.type === 'change' && input.name === 'through' && form.dataset.editing && !form.dataset.manualStart &&
        H.allowedDate(input.value) && H.allowedDate(form.elements.from.value) &&
        D.diff(input.value,form.elements.from.value) >= R.MAX_SPAN) {
      lastInput.delete(input);
      return setRange(form,input.value);
    }
    if (ev.type === 'change' && lastInput.has(input)) {
      const same = lastInput.get(input) === value;
      lastInput.delete(input);
      if (same) return;
    }
    if (input.name.startsWith('weekday')) form.dataset.autoDay = '';
    if (input.name === 'from' && form.dataset.autoDay && H.allowedDate(input.value)) {
      for (let n=1;n<=7;n++) form.elements['weekday'+n].checked = n === dayNumber(input.value);
    }
    if (input.name === 'from') {
      form.dataset.month = '';
      if (form.dataset.editing) form.dataset.manualStart = input.value === saved(form.dataset.id)?.start ? '' : '1';
    }
    refresh(form);
  }

  function setRange(form, end) {
    const {from,through} = form.elements;
    if (form.dataset.editing && !form.dataset.manualStart) {
      try { from.value = R.extendRange(read(form),end).start; }
      catch (err) { return H.formError(err.message); }
    }
    through.value = end;
    form.dataset.changed = '1';
    form.dataset.month = end.slice(0,7);
    refresh(form,true);
  }

  function extend(form) {
    const {from,through} = form.elements;
    if (!H.allowedDate(through.value) || !H.allowedDate(from.value)) return H.formError('请先选择有效的起止日期。');
    const limit = form.dataset.editing && !form.dataset.manualStart ? '2199-12-31' : upper(D.add(from.value, R.MAX_SPAN-1));
    if (through.value >= limit) return H.formError('已到范围上限。要继续排期，可将开始日期移至新一期。');
    const anchor = form.dataset.editing && through.value < D.today() ? D.today() : through.value;
    const next = D.add(anchor,1);
    const later = next.endsWith('-01') ? D.add(D.month(next,1),-1) : D.month(anchor,1);
    if (anchor >= limit) return H.formError('请将开始日期移至新一期。');
    return setRange(form,later > limit ? limit : later);
  }

  function toggleSkip(form, iso) {
    if (!H.allowedDate(iso)) return;
    const skip = skipMap(form);
    if (skip[iso]) delete skip[iso]; else skip[iso] = true;
    form.dataset.skip = Object.keys(skip).join(',');
    form.dataset.changed = '1';
    refresh(form);
    $(`[data-act="repeat-skip"][data-date="${iso}"]`,form)?.focus({preventScroll:true});
  }

  function submit(form) {
    if (form.id !== 'repeat-rule-form') return;
    if ((form.dataset.editing || form.dataset.source) && form.dataset.previewDay !== D.today()) {
      refresh(form);
      return H.formError('已经跨日，请核对更新后的预览再保存。');
    }
    let plan;
    try { plan = draftPlan(form,read(form)); }
    catch (err) { return H.formError(err.message); }
    if (plan.remove.length && !confirm(`保存后将移除 ${plan.remove.length} 次未单独修改的安排。历史和例外保留。确认保存吗？`)) return;
    return H.change('已更新重复安排 · '+diffText(plan), data => R.apply(data,plan));
  }

  function stop(id, confirmStop) {
    const old = saved(id);
    if (!old || old.stopped) return home();
    const today = D.today();
    const plan = R.plan(S.data,id,{...old,stopped:today},{today});
    const ids = plan.remove.map(t => t.id);
    if (confirmStop && pendingStop?.id === id && pendingStop.today === today &&
        ids.length === pendingStop.ids.length && ids.every((key,i) => pendingStop.ids[i] === key)) {
      return H.change('已停止重复安排 · 移除 '+plan.remove.length+' 次',data => R.apply(data,plan));
    }
    pendingStop = {id,today,ids};
    H.sheet('repeat-stop','停止后续安排？',
      `<div class="repeat-panel">
        <p class="repeat-summary">${e(old.template.title)}</p>
        <p class="repeat-warn">从今天（${today}）起移除 ${plan.remove.length} 次安排。</p>
        <p class="repeat-hint">历史与单次例外保留，包括已完成、有标记、跟进、记过用时或关联了资料和附件的事项。之后可在重复安排中恢复。</p>
      </div>`, {cls:'dialog-compact',footer:button('repeat-home','取消','','secondary')+
        button('repeat-confirm-stop','停止后续','','danger',idk(id))});
    if (confirmStop) H.formError('日期或安排已经变化，请重新核对停止范围。');
  }

  function action(a,b) {
    const {id,date} = b.dataset;
    switch (a) {
      case 'repeat-home': return home();
      case 'repeat-from-date': return fromDate(date || S.date);
      case 'repeat-from-task': return fromTask(id);
      case 'repeat-edit': return editor({id,editing:true});
      case 'repeat-browse': return browse(id);
      case 'repeat-prev': case 'repeat-next': return jump(b,b.dataset.month);
      case 'repeat-open': return H.taskForm(id);
      case 'repeat-stop': return stop(id,false);
      case 'repeat-confirm-stop': return stop(id,true);
      case 'repeat-extend': return extend(b.form);
      case 'repeat-skip': return toggleSkip(b.form,date);
    }
  }

  function capture(form) {
    const {id,source,editing,skip,autoDay,month,manualStart} = form.dataset;
    return {id,sourceId:source,editing:!!editing,skip,autoDay,month:month || '',manualStart:manualStart || '',
      expanded:$('[data-repeat-details]',form).open,scroll:$('.repeat-dates',form)?.scrollTop || 0};
  }
  function restored(form,meta) {
    form.dataset.skip = meta.skip;
    form.dataset.autoDay = meta.autoDay;
    form.dataset.manualStart = meta.manualStart || '';
    form.dataset.month = meta.month;
    $('[data-repeat-details]',form).open = meta.expanded;
    refresh(form);
    const dates = $('.repeat-dates',form);
    if (dates) dates.scrollTop = meta.scroll || 0;
  }

  const {linked,unlinked,onEdit,onDelete,onProjectDelete,onCategoryDelete} = R;
  H.modules.repeat = {home,fromDate,fromTask,action,event,submit,capture,reopen:editor,restored,reset,onHide:reset,
    linked,unlinked,onEdit,onDelete,onProjectDelete,onCategoryDelete};
})();
