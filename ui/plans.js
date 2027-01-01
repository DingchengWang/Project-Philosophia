(() => {
  'use strict';
  const H = globalThis.Phi, P = globalThis.PhiPlans;
  const {S,D,I,button,key,idk,e,iconBtn,head,input,area,select,check,dateAttrs,uidLabel,proj,fullShort} = H;
  const statuses = [['active','进行中'],['paused','已暂停'],['archived','已归档']];
  const summary = (id, date = S.date) => P.summary(S.data, id, date);
  const week = n => 'W' + String(n).padStart(2,'0');
  const projectName = p => p.name || '未命名项目';
  const recordAttrs = (id, item = '') => idk(id) + key('item',item);
  const period = p => p.startDate && p.endDate ? fullShort(p.startDate) + ' – ' + fullShort(p.endDate) :
    p.startDate ? fullShort(p.startDate) + ' 起' : p.endDate ? '至 ' + fullShort(p.endDate) : '';
  const range = s => s.period === 'before' ? '尚未开始' : s.period === 'after' ? '计划期已结束' :
    s.week ? '项目 ' + week(s.week) : '';
  const stageLabel = s => s.stage ? s.stage.name + ' · ' + week(s.stageWeek) : '';
  const metadata = items => items.filter(Boolean).map(v => `<span>${e(v)}</span>`).join('');
  const linkDay = (date, text) => button('select-day', I('calendar',15)+text,
    '查看 ' + fullShort(date) + ' 的日程', 'text-button', key('date',date));
  const jump = (target, text) => button('plans-jump',e(text),'','secondary small',key('section',target));
  const add = (kind, title, id) => button('plans-'+kind,I('plus',16)+title,'','secondary small',recordAttrs(id));
  const note = row => row.note ? `<p>${e(row.note)}</p>` : '';
  const edit = (kind, id, row) => iconBtn('plans-'+kind,'edit','编辑'+(kind==='stage'?'阶段 · '+row.name:'里程碑 · '+row.title),
    recordAttrs(id,row.id));
  const toggle = (p, m) => button('plans-toggle',m.done ? I('check',15) : '',
    '里程碑完成状态 · '+projectName(p)+' · '+m.title+' · '+fullShort(m.date), 'plans-toggle',
    recordAttrs(p.id,m.id) + ` aria-pressed="${m.done}"`);

  function progress(s) {
    if (!s.total) return '<span class="plans-muted">尚无项目事项</span>';
    const label = `事项完成 ${s.done} / ${s.total}`;
    return `<span class="plans-progress"><progress value="${s.done}" max="${s.total}" aria-label="${label}"></progress><span>${label}</span></span>`;
  }

  function tile(p) {
    const s = summary(p.id);
    const info = [range(s), stageLabel(s), s.next && (s.overdue?'已逾期 · ':'里程碑 · ')+fullShort(s.next.date)+' '+s.next.title];
    return button('project', `<span class="tile-top"><span class="tile-ic c-${e(p.color||'none')}">${I('folder',22)}</span>${I('chevr',18)}</span>
      <strong>${e(projectName(p))}</strong>
      <span class="plans-desc">${e(p.goal || p.description || '尚未设置目标')}</span>
      <span class="plans-meta">${metadata(info)}</span>${progress(s)}
      <span class="tile-foot"><span>里程碑 ${s.milestoneDone} / ${s.milestones.length}</span><span>跟进 ${s.tasks.filter(t=>t.follow).length}</span>${s.refs.length ? `<span>资料 ${s.refs.length}</span>` : ''}</span>`,
      '', 'tile plans-tile',idk(p.id));
  }

  function list() {
    const groups = statuses.map(([status, label]) => {
      const items = S.data.projects.filter(p => (p.status || 'active') === status);
      if (!items.length) return '';
      return `<section class="plans-section"><div class="plans-heading"><h2>${status==='active'?'当前项目':label} · ${items.length}</h2></div>
        <div class="tile-grid">${items.map(tile).join('')}</div></section>`;
    }).join('');
    return `<div class="wide-page plans">
      ${head('项目','按 '+fullShort(S.date)+' 查看阶段，进度统计所有关联事项。',button('new-project',I('plus',17)+'新建项目','','primary'))}
      ${groups || H.empty('projects','创建第一个项目')}
      <div class="rule-link">${I('calendar',21)}<span><strong>日历上的长期计划</strong><small>学期周、项目周、阶段与每日计数</small></span>${button('rules','调整规则','','secondary small')}</div>
    </div>`;
  }

  function overview(s) {
    const p = s.project;
    const status = s.status === 'active' ? '' : statuses.find(([key])=>key===s.status)[1];
    const next = s.next;
    const label = next && (next.date < S.date ? '逾期里程碑' : next.date === S.date ? '当日里程碑' : '下个里程碑');
    return `<section class="plans-hero">
      <div class="plans-top"><h2>目标与周期</h2>${button('plans-goal',I('edit',15)+'编辑计划','','secondary small',recordAttrs(p.id))}</div>
      <p class="plans-goal">${e(p.goal || '还没有写下项目目标。')}</p>
      <div class="plans-meta">${metadata([status,period(p),range(s),stageLabel(s)])}</div>
      ${progress(s)}
      <div class="plans-meta">${metadata(['里程碑完成 '+s.milestoneDone+' / '+s.milestones.length,s.overdue && '已逾期 '+s.overdue+' 项','按 '+fullShort(S.date)+' 查看'])}
        ${S.date!==D.today()?button('plans-now','回到今天','','text-button'):''}</div>
      ${next ? button('plans-milestone',I('flag',16)+`<span><small>${label} · ${e(fullShort(next.date))}</small><b>${e(next.title)}</b></span>`+I('chevr',15),
        '', 'plans-next',recordAttrs(p.id,next.id)) : ''}
    </section>`;
  }

  function stages(s) {
    return s.stages.map(row => {
      const current = s.stage?.id === row.id;
      const when = current ? '当前 · '+week(s.stageWeek) : row.from > S.date ? '未开始' : '阶段已结束';
      const dates = fullShort(row.from) + (row.from===row.to ? '' : ' – '+fullShort(row.to));
      return `<article class="plans-row${current?' is-current':''}">
        <div class="plans-main"><b>${e(row.name)}</b>
          <small>${e(dates)} · ${week(row.n)} 起</small>
          <small>${when} · 计划事项完成 ${row.done} / ${row.total}</small>${note(row)}</div>
        <div class="plans-actions">${linkDay(row.from,'开始日')}${edit('stage',s.project.id,row)}</div>
      </article>`;
    }).join('');
  }

  function milestones(s) {
    return s.milestones.map(m => {
      const late = !m.done && m.date < S.date;
      const label = m.done ? '已完成' : late ? '已逾期' : m.date===S.date ? '当日到期' : '待完成';
      return `<article class="plans-row${late?' is-late':''}">${toggle(s.project,m)}
        <div class="plans-main"><b>${e(m.title)}</b><small>${e(fullShort(m.date))} · ${label}</small>${note(m)}</div>
        <div class="plans-actions">${linkDay(m.date,'看日程')}${edit('milestone',s.project.id,m)}</div>
      </article>`;
    }).join('');
  }

  function section(id, title, action, rows, hint) {
    return `<section class="plans-section" id="plans-${id}" tabindex="-1">
      <div class="plans-heading"><h2>${e(title)}</h2>${action}</div>
      ${rows ? (id === 'tasks' ? rows : `<div class="plans-list">${rows}</div>`) : `<p class="plans-muted">${e(hint)}</p>`}
    </section>`;
  }

  function references(refs) {
    const limit = S.visibleGroups['project-refs'] || 60;
    const rows = refs.slice(0,limit).map(r => {
      const source = H.modules.origin4?.link(r);
      const info = `<span class="plans-main"><b>${e(r.title || '无标题')}</b><small>${e(r.category || '未分类')}${r.archived?' · 已归档':''}</small></span>`;
      return `<div class="plans-row plans-ref">
        ${button('read-ref',info+I('chevr',15),'','plans-link',idk(r.id))}
        ${source ? `<div class="plans-actions">${source}</div>` : ''}
      </div>`;
    }).join('');
    const more = refs.length > limit ? button('more-rows','继续显示 '+Math.min(refs.length-limit,60)+' 条资料'+I('down',15),
      '', 'text-button more-rows', key('group','project-refs')) : '';
    return rows + more;
  }

  function detail(s) {
    const p = s.project;
    const tasks = H.group('需处理','list',s.tasks.filter(t=>!t.done || t.follow),'project') +
      H.group('已完成，无需跟进','done',s.tasks.filter(t=>t.done && !t.follow),'project');
    const defaults = H.modules.catalog ? button('catalog-edit-project','事项默认值','','secondary small',idk(p.id)) : '';
    return `<div class="wide-page plans">
      ${button('nav',I('back',16)+'全部项目','','crumb',key('nav','projects'))}
      ${head(projectName(p),p.description||'',button('edit-project',I('edit',16)+'编辑项目','','secondary',idk(p.id)))}
      ${overview(s)}
      <nav class="plans-jumps" aria-label="项目快捷操作">
        ${button('new-task',I('plus',16)+'项目事项','','primary',key('project',p.id))}
        ${jump('stages','阶段 '+s.stages.length)}${jump('milestones','里程碑 '+s.milestones.length)}
        ${jump('tasks','事项 '+s.total)}${jump('refs','资料 '+s.refs.length)}
        ${H.modules.files?.buttons('projects',p.id) || ''}
      </nav>
      ${section('stages','项目阶段',add('stage','新建阶段',p.id),stages(s),'可为各阶段单独设置起始周数。阶段进度按事项计划日期统计。')}
      ${section('milestones','里程碑',add('milestone','新建里程碑',p.id),milestones(s),'设置目标日期后，进行中的项目会在当天提醒。')}
      ${section('refs','关联资料',add('ref','新建资料',p.id),references(s.refs),'可在资料库编辑已有资料，选择所属项目。')}
      ${section('tasks','项目事项',defaults,tasks,'还没有项目事项。')}
    </div>`;
  }

  function view() {
    const s = S.project && summary(S.project);
    return s ? detail(s) : list();
  }

  // Only today's view carries missed checkpoints forward. Historical and
  // future days show the checkpoints actually scheduled on the selected day.
  function day(date = S.date) {
    if (S.filter==='done') return '';
    const reminders = [], today = D.today();
    for (const p of S.data.projects) {
      if (p.status && p.status !== 'active') continue;
      for (const [id, m] of Object.entries(p.milestones || {})) {
        if (!m.done && (m.date===date || (date===today && m.date<date))) reminders.push({p,m:{...m,id}});
      }
    }
    if (!reminders.length) return '';
    // Keep the same three rows above the disclosure on every device.
    const compare = (a,b) => a < b ? -1 : a > b ? 1 : 0;
    reminders.sort((a,b)=>compare(a.m.date,b.m.date) || compare(a.p.id,b.p.id) || compare(a.m.id,b.m.id));
    const rows = reminders.map(({p,m}) => {
      const late = m.date < date;
      return `<div class="plans-row${late?' is-late':''}">${toggle(p,m)}
        ${button('project',`<span class="plans-main"><b>${e(m.title)}</b><small>${late?'已逾期 · '+e(fullShort(m.date))+' · ':''}${e(projectName(p))}</small></span>`+I('chevr',15),'','plans-link',idk(p.id))}</div>`;
    });
    return `<section class="plans-day"><div class="plans-heading"><h2>项目里程碑</h2><small>${rows.length} 项待完成</small></div>
      ${rows.slice(0,3).join('')}${rows.length>3?`<details><summary>另有 ${rows.length-3} 项</summary>${rows.slice(3).join('')}</details>`:''}</section>`;
  }

  const mapName = kind => kind==='stage' ? 'stages' : 'milestones';
  const capture = form => {
    const {kind,id,item=''} = form.dataset;
    return {kind,id,item};
  };
  function openForm({kind,id,item=''}) {
    if (!['goal','stage','milestone'].includes(kind)) return false;
    const p = S.data && proj(id), goal = kind==='goal', stage = kind==='stage';
    const records = goal ? null : p?.[mapName(kind)];
    const row = item ? records && Object.hasOwn(records,item) && records[item] : {};
    if (!p || !row) { H.toast('记录已不存在，请重新打开项目。'); return false; }
    const data = key('kind',kind)+recordAttrs(id,item);
    const label = goal ? '项目目标与周期' : stage ? '阶段' : '里程碑';
    const min = p.startDate || '1901-01-01', max = p.endDate || '2199-12-31';
    const date = S.date < min ? min : S.date > max ? max : S.date;
    const limits = goal ? dateAttrs : `required min="${e(min)}" max="${e(max)}"`;
    const field = (title,name,value) => input(title,name,value,'date',limits);
    const pair = (a,b) => `<div class="plans-pair">${field('开始日期',a,goal?p[a]:row[a]||date)}${field('结束日期',b,goal?p[b]:row[b]||date)}</div>`;
    let body;
    if (goal) {
      body = area('项目目标','goal',p.goal,'maxlength="4096"',4) +
        select('项目状态','status',statuses,p.status || 'active') +
        '<p class="help">暂停和归档会停止里程碑提醒，已有事项和资料仍可查看。</p>' +
        pair('startDate','endDate') +
        '<p class="help">日期可留空。开始日所在周为项目 W01，每周一加 1。阶段和里程碑须在项目起止日期内，含首尾两天。</p>';
    } else {
      body = stage ?
        input('阶段名称','name',row.name,'text','required maxlength="120"') +
        pair('from','to') + '<p class="help">起止日均计入阶段，各阶段的日期不能重叠。</p>' +
        input('起始周数','n',row.n??1,'number','required min="1" max="9999" step="1" inputmode="numeric"') +
        '<p class="help">从阶段开始当天按此周数起算，每周一加 1。不会改变日历上的周次。</p>' :
        input('里程碑名称','title',row.title,'text','required maxlength="160"') +
        field('目标日期','date',row.date || date) + check('已完成','done',row.done);
      body += area('备注','note',row.note,'maxlength="4096"',3);
    }
    // Confirm in place so cancelling a deletion keeps the unsaved fields.
    if (item) body += `<div class="plans-confirm" hidden><p>删除这个${label}及其备注？项目事项和资料会保留。</p>
      ${button('plans-cancel-remove','取消删除','','secondary')}${button('plans-confirm-remove','确认删除','','danger',data)}</div>`;
    H.sheet('plans-'+kind,goal?label:(item?'编辑':'新建')+label,`<div class="plans-form">${body}</div>`,{
      form:'plans-'+kind+'-form',cls:'plans-sheet',context:projectName(p),data:data+key('p3','plans'),
      focus:goal?'[name=goal]':stage?'[name=name]':'[name=title]',
      extra:item?iconBtn('plans-remove','trash','删除'+label,data,'destructive'):''
    });
    return true;
  }

  function submit(form) {
    const {kind,id,item} = capture(form), p = proj(id);
    if (!p || !['goal','stage','milestone'].includes(kind) || form.id!=='plans-'+kind+'-form') return H.formError('请重新打开项目。');
    const f = new FormData(form), value = name => String(f.get(name) ?? '');
    let patch, message;
    if (kind==='goal') {
      patch = {};
      for (const name of ['goal','status','startDate','endDate']) {
        if (value(name) !== (p[name] ?? (name==='status'?'active':''))) patch[name] = value(name);
      }
      if (!Object.keys(patch).length) return H.hide();
      message = '已保存项目计划';
    } else {
      const map = mapName(kind), rows = p[map] || {};
      if (item && !Object.hasOwn(rows,item)) return H.formError('该记录已移除，请重新打开项目。');
      const itemId = item || uidLabel(kind);
      const fields = kind==='stage' ?
        {name:value('name').trim(),from:value('from'),to:value('to'),n:Number(value('n'))} :
        {title:value('title').trim(),date:value('date'),done:f.has('done')};
      if (value('note') || (item && Object.hasOwn(rows[item],'note'))) fields.note = value('note');
      patch = {[map]:{...rows,[itemId]:{...rows[itemId],...fields}}};
      message = kind==='stage' ? '已保存项目阶段' : '已保存里程碑';
    }
    try { P.validate({projects:[{...p,...patch}]}); }
    catch (err) { return H.formError(err.message); }
    return H.change(message,d => Object.assign(d.projects.find(row=>row.id===id),patch));
  }

  function toggleMilestone(b) {
    const {id,item} = b.dataset;
    const milestones = proj(id)?.milestones;
    if (!Object.hasOwn(milestones || {},item)) return H.toast('该里程碑已移除。');
    // H.change recreates the view. In the day list a completed row disappears,
    // so keep focus in the same position, or the preceding row at the end.
    const host = b.closest?.('.plans-day, #plans-milestones');
    const position = host ? H.$$('.plans-toggle',host).indexOf(b) : -1;
    const expanded = host?.querySelector('details')?.open;
    const changed = H.change(milestones[item].done?'里程碑已重新打开':'已完成里程碑',d => {
      const m = d.projects.find(p=>p.id===id).milestones[item];
      m.done = !m.done;
    });
    if (changed && position>=0) {
      const next = H.$('.plans-day, #plans-milestones');
      const details = next?.querySelector('details');
      if (details && expanded) details.open = true;
      const controls = next ? H.$$('.plans-toggle',next) : [];
      (controls[Math.min(position,controls.length-1)] || H.$('#main'))?.focus({preventScroll:true});
    }
    return changed;
  }

  function action(a,b) {
    const {id,item,kind,section} = b.dataset;
    switch (a) {
      case 'plans-goal': case 'plans-stage': case 'plans-milestone':
        return openForm({kind:a.slice(6),id,item});
      case 'plans-ref': return H.modules.library3.form('',{project:id});
      case 'plans-jump': {
        const target = document.getElementById('plans-'+section);
        target?.focus({preventScroll:true});
        target?.scrollIntoView({block:'start'});
        break;
      }
      case 'plans-now': if (H.setDate(D.today())) H.render(); break;
      case 'plans-remove': case 'plans-cancel-remove': {
        const panel = b.form.querySelector('.plans-confirm');
        panel.hidden = a==='plans-cancel-remove';
        if (panel.hidden) b.form.querySelector('[data-act="plans-remove"]').focus();
        else { panel.querySelector('button').focus(); panel.scrollIntoView({block:'nearest'}); }
        break;
      }
      case 'plans-confirm-remove': {
        if (!['stage','milestone'].includes(kind)) return;
        const map = mapName(kind);
        if (!Object.hasOwn(proj(id)?.[map] || {},item)) return H.formError('该记录已移除。');
        return H.change(kind==='stage'?'已删除阶段':'已删除里程碑',d => {
          delete d.projects.find(p=>p.id===id)[map][item];
        });
      }
      case 'plans-toggle': return toggleMilestone(b);
    }
  }

  H.modules.plans = {view,summary,day,action,submit,capture,reopen:openForm,validate:P.validate};
})();
