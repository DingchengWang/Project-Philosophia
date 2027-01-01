// Cross-record search. Only display fields are indexed, never whole records.
(() => {
  'use strict';
  const D = globalThis.PhiDate, W = globalThis.PhiWork;
  const colors = {none:'无高亮', blue:'蓝色', pink:'粉色', orange:'橙色', purple:'紫色', mint:'薄荷绿'};
  const modes = {'':'未指定', ai:'完全由 AI 辅助', mix:'人机协作', manual:'全人工'};
  const kinds = {task:'事项', project:'项目', ref:'资料', daily:'日评', weekly:'周评', reflection:'阶段回顾', file:'附件'};
  const taskKeys = ['project','category','color','mode','originalMark','tag','timeFrom','timeTo','urgency','done','follow'];
  const active = v => v != null && v !== '';
  const norm = v => String(v ?? '').normalize('NFKC').replace(/[\ufe0e\ufe0f]/g,'').toLocaleLowerCase();
  const terms = q => [...new Set(norm(q).split(/\s+/).filter(Boolean))];
  const tags = row => Array.isArray(row.tags) ? row.tags.filter(tag => typeof tag === 'string') : [];
  const print = fields => fields.filter(active).join(' · ');
  const location = ({month,line,end}) => ({month,line,end});

  function linkedTasks(ref) {
    const ids = new Set(ref.tasks || []);
    for (const item of Object.values(ref.checklist || {})) if (item.task) ids.add(item.task);
    return ids;
  }

  // Highlight the displayed text in its original UTF-16 coordinates. Only the
  // visible fields need a grapheme map, never a complete reference body.
  let segmenter;
  function ranges(value,query) {
    const parts = terms(query);
    if (!value || !parts.length) return [];
    const text = norm(value), hits = [];
    for (const part of parts) {
      for (let start = text.indexOf(part); start >= 0; start = text.indexOf(part,start+1))
        hits.push([start,start+part.length]);
    }
    if (!hits.length) return [];
    hits.sort((a,b) => a[0]-b[0]);
    const result = [];
    function merge(start,end) {
      const last = result.at(-1);
      if (last && start <= last[1]) last[1] = Math.max(last[1],end);
      else result.push([start,end]);
    }
    if (text === value || /^[\x00-\x7f]*$/.test(value)) {
      for (const [a,b] of hits) merge(a,b);
    } else {
      segmenter ??= new Intl.Segmenter('zh',{granularity:'grapheme'});
      let offset = 0, i = 0;
      for (const {segment,index} of segmenter.segment(value)) {
        offset += norm(segment).length;
        if (hits[i][0] < offset) merge(index,index+segment.length);
        while (i < hits.length && hits[i][1] <= offset) i++;
        if (i === hits.length) break;
      }
    }
    return result;
  }

  function filters(input = {}) {
    const o = {...input};
    if (D.isDate(o.date)) o.from = o.to = o.date;
    else if (D.isDate(o.week)) {
      o.from = D.monday(o.week);
      o.to = D.add(o.from,6);
    } else if (o.month && D.isDate(o.month.slice(0,7) + '-01')) {
      o.from = o.month.slice(0,7) + '-01';
      o.to = D.add(D.month(o.from,1),-1);
    }
    if (o.from && D.isDate(o.from)) o.from = W.clamp(o.from);
    if (o.to && D.isDate(o.to)) o.to = W.clamp(o.to);
    for (const k of ['done','follow']) if (typeof o[k] === 'boolean') o[k] = o[k] ? 'yes' : 'no';
    if (o.color === 'none') o.color = '-';
    return o;
  }

  function originalOffset(body,offset) {
    let low = 0, high = body.length;
    while (low < high) {
      const mid = low + Math.floor((high-low)/2);
      if (norm(body.slice(0,mid)).length <= offset) low = mid+1;
      else high = mid;
    }
    return Math.max(0,low-1);
  }

  function excerpt(body,{offset=0,term=''}={}) {
    // Remap even when a second copy happens to occupy the folded offset.
    const shifted = term && (norm(body.slice(0,offset)).length !== offset ||
      !norm(body.slice(offset,offset+term.length)).startsWith(term));
    const pos = shifted ? originalOffset(body,offset) : offset;
    let start = Math.max(0,pos-22);
    if (start && /[\udc00-\udfff]/.test(body.charAt(start))) start--;
    let end = Math.min(body.length,start+108);
    // Keep a long pasted phrase intact so the result can highlight the hit.
    if (end < body.length && term && !norm(body.slice(start,end)).includes(term)) {
      const stop = shifted ? originalOffset(body,offset+term.length) : pos+term.length;
      end = Math.min(body.length,stop+22);
    }
    if (/[\udc00-\udfff]/.test(body.charAt(end))) end--;
    return (start ? '…' : '') + body.slice(start,end).trim() + (end < body.length ? '…' : '');
  }

  function search(state, query = '', opts = {}) {
    const o = filters(opts), results = [];
    const parts = terms(query);
    const onlyTasks = taskKeys.some(k => active(o[k])) || (o.dateField && o.dateField !== 'date');
    const wants = kind => (!o.kind || o.kind === kind) && (kind === 'task' || !onlyTasks);
    const range = !!(o.from || o.to);
    const inRange = day => !!day && (!o.from || day >= o.from) && (!o.to || day <= o.to);
    const overlaps = (start,end) => (!o.to || !start || start <= o.to) && (!o.from || !end || end >= o.from);
    const projects = new Map(state.projects.map(p => [p.id,p.name]));
    const categories = new Map(Object.entries(state.categories || {}).map(([id,v]) => [id,v.name]));
    const legend = state.settings?.legend || {};
    function collect(kind,id,title,details,body='',extra='',row,refs) {
      const months = [...new Set([row?.origin,...(row?.origins || [])].filter(Boolean).map(p => p.month))];
      if (o.originMonth && !months.includes(o.originMonth)) return;
      // A source month has no implied day. Local references retain their edit date.
      if (range && kind === 'ref') {
        if (months.length ? !months.some(m => (!o.originMonth || m === o.originMonth) &&
          (!o.from || m >= o.from.slice(0,7)) && (!o.to || m <= o.to.slice(0,7))) :
          !inRange(row.updated?.slice(0,10))) return;
      }
      const meta = print([kinds[kind],...details,months.length ? '来源 ' + months.join('、') : '']);
      let match;
      if (parts.length) {
        const labels = months.map(m => m.slice(0,4) + '年' + +m.slice(5) + '月');
        const head = norm([title,meta,extra,...labels].join(' ')), text = norm(body);
        for (const part of parts) {
          const offset = text.indexOf(part), inHead = head.includes(part);
          if (offset < 0) {
            if (!inHead) return;
            continue;
          }
          // Prefer body-only hits, then the earliest hit in the document.
          if (!match || (inHead === match.inHead ? offset < match.offset : !inHead))
            match = {offset,term:part,inHead};
        }
      }
      // Match the whole reference, including checklist text, but never copy
      // hidden previews into the result returned to a list or its renderer.
      const snippet = kind === 'ref' && row.hidePreview ? '' : excerpt(body,match);
      const hit = {kind,id,title,meta,snippet};
      if (row?.origin) hit.origin = location(row.origin);
      if (row?.origins?.length) hit.origins = row.origins.map(location);
      if (refs?.length) hit.refs = refs;
      results.push(hit);
    }

    if (wants('task')) {
      const linked = new Map();
      for (const ref of state.refs) for (const id of linkedTasks(ref)) {
        if (!linked.has(id)) linked.set(id,[]);
        linked.get(id).push({id:ref.id,title:ref.title || '无标题'});
      }
      const match = (key,value) => !active(o[key]) ||
        (o[key] === '-' && !o[key + 'Exact'] ? !value : value === o[key]);
      const from = o.timeFrom || '00:00', to = o.timeTo || '23:59';
      const tag = norm(o.tag).trim();
      for (const t of state.tasks) {
        if (!match('project',projects.has(t.project) ? t.project : '') ||
            !match('category',categories.has(t.category) ? t.category : '') ||
            !match('mode',t.mode) || !match('originalMark',t.originalMark) ||
            !match('color',t.color === 'none' ? '' : t.color)) continue;
        if (active(o.urgency) && String(t.urgency || 0) !== String(o.urgency)) continue;
        if (active(o.done) && (t.done ? 'yes' : 'no') !== o.done) continue;
        if (active(o.follow) && (t.follow ? 'yes' : 'no') !== o.follow) continue;
        if (tag && !tags(t).some(name => norm(name).trim() === tag)) continue;
        if ((o.timeFrom || o.timeTo) && (!t.start || (from <= to
          ? t.start < from || t.start > to : t.start < from && t.start > to))) continue;
        const completed = W.completion(t);
        const days = Object.keys(t.workLog || {});
        const dates = {date:[t.date],due:[t.due?.slice(0,10)],followDate:[t.follow && t.followDate],
          completedOn:[completed.date],workLog:days};
        if ((range || (o.dateField && o.dateField !== 'date')) &&
            !dates[o.dateField || 'date']?.some(inRange)) continue;
        const clock = t.end ? (t.start ? t.start + '–' : '至 ') + (t.start && t.end < t.start ? '次日 ' : '') + t.end : t.start;
        const status = completed.source === 'unknown' ? '已完成（完成日未记录）' :
          '已完成 ' + completed.date + (completed.source === 'planned' ? '（估算）' : '');
        const color = t.color && t.color !== 'none' ? print([colors[t.color],legend[t.color]]) : '';
        const mark = t.originalMark && print([t.originalMark,legend[t.originalMark === '⭕' ? 'circle' : 'cross']]);
        const hours = days.filter(day => o.dateField !== 'workLog' || inRange(day))
          .map(day => day + ' ' + W.span(t.workLog[day]));
        const log = Object.values(t.followLog || {}).map(item => print([item.date,item.note,item.next]));
        const info = [t.date,clock,projects.get(t.project),categories.get(t.category),...tags(t),
          t.done ? status : '未完成', t.follow ? '待跟进 ' + (t.followDate || '') : '',
          t.due && '截止 ' + t.due.replace('T',' '),color,mark,t.urgency ? '紧急 ' + '!'.repeat(t.urgency) : '',
          t.mode && modes[t.mode],o.dateField === 'workLog' ? hours.slice(0,3).join('，') : ''];
        const refs = linked.get(t.id);
        const extra = [t.due,t.color,t.mode,t.done ? '✅' : '',t.follow ? '↩' : '',
          completed.source === 'unknown' ? '完成日期未知' : '',color ? '' : colors.none,t.mode ? '' : modes[''],
          {ai:'√',mix:'√/',manual:'/'}[t.mode],t.urgency ? '❗'.repeat(t.urgency) : '',
          +t.date.slice(5,7) + '/' + +t.date.slice(8),...hours,...(refs || []).map(r => '关联资料 ' + r.title)].join(' ');
        collect('task',t.id,t.title,info,print([t.note,...log]),extra,t,refs);
      }
      // Sorting a derived list keeps saved task order, including ties, intact.
      const order = new Map(state.tasks.map(t => [t.id,t.date + (t.start || '99')]));
      results.sort((a,b) => order.get(b.id).slice(0,10).localeCompare(order.get(a.id).slice(0,10)) ||
        order.get(a.id).localeCompare(order.get(b.id)));
    }
    if (wants('project')) for (const p of state.projects) {
      const stages = Object.values(p.stages || {}), milestones = Object.values(p.milestones || {});
      if (range && !((p.startDate || p.endDate) && overlaps(p.startDate,p.endDate)) &&
          !stages.some(s => overlaps(s.from,s.to)) && !milestones.some(m => inRange(m.date))) continue;
      const status = {active:'进行中',paused:'已暂停',archived:'已归档'}[p.status || 'active'];
      collect('project',p.id,p.name || '未命名项目',[status,p.startDate,p.endDate],print([p.description,p.goal,
        ...stages.map(s => print(['阶段',s.name,s.from,s.to,s.note])),
        ...milestones.map(m => print(['里程碑',m.title,m.date,m.done ? '已完成' : '未完成',m.note]))]));
    }
    let taskTitles;
    if (wants('ref')) for (const r of state.refs) {
      const updated = r.updated?.slice(0,10);
      const links = linkedTasks(r);
      const items = Object.values(r.checklist || {}).sort((a,b) => a.order-b.order)
        .map(x => (x.done ? '已勾选 ' : '待办 ') + x.text);
      if (links.size) {
        taskTitles ??= new Map(state.tasks.map(t => [t.id,t.title]));
        for (const id of links) if (taskTitles.has(id)) items.push('关联事项 ' + taskTitles.get(id));
      }
      collect('ref',r.id,r.title || '无标题',[r.category,projects.get(r.project),...tags(r),updated && '更新 ' + updated,
        r.starred ? '置顶' : '',r.archived ? '已归档' : ''],print([r.body,...items]),'',r);
    }
    for (const kind of ['daily','weekly']) if (wants(kind)) {
      for (const date of Object.keys(state[kind]).sort().reverse()) {
        if (range && !overlaps(date,kind === 'weekly' ? D.add(date,6) : date)) continue;
        const r = state[kind][date];
        collect(kind,date,date + (kind === 'weekly' ? ' 周记' : ' 每日记录'),
          [r.rating ? '★'.repeat(r.rating) : '',r.extra ? '额外星' : '',r.wake && '起床 ' + r.wake,
            r.recovery ? '恢复日' : '', r.run ? (r.run === 'yes' ? '已跑步' : '未跑步'+(globalThis.PhiRunGap?.days(state,date)?' 第 '+PhiRunGap.days(state,date)+' 天':'')) : ''],r.note || '','',r);
      }
    }
    if (wants('reflection')) for (const [id,r] of Object.entries(state.reflections || {})) {
      if (range && !overlaps(r.start,r.end)) continue;
      const type = {month:'月度回顾',year:'年度回顾',term:'学期回顾'}[r.kind];
      collect('reflection',id,r.label || type,[type,r.start,r.end],print([r.note,r.goals]));
    }
    if (wants('file')) for (const [id,file] of Object.entries(state.files || {})) {
      if (globalThis.PhiFilesMeta?.sourceOnly?.(state,id)) continue;
      const added = new Date(file.added);
      const day = Number.isFinite(+added) ? [added.getFullYear(),String(added.getMonth()+1).padStart(2,'0'),
        String(added.getDate()).padStart(2,'0')].join('-') : '';
      if (range && !inRange(day)) continue;
      collect('file',id,file.name,[file.type,file.size + ' B',day]);
    }
    return results;
  }

  // Preview only. Both snapshots are detached so a later apply cannot modify the preview.
  function plan(state,ids,patch,today=D.today(),now=new Date().toISOString()){
    const check=(ok,msg)=>{if(!ok)throw new Error(msg);};
    const day=v=>D.isDate(v)&&v>=W.lower&&v<=W.upper;
    const fields={project:'项目',category:'分类',color:'优先色',mode:'执行方式',originalMark:'原始标记',urgency:'紧急程度'};
    const known=new Set([...Object.keys(fields),'date','shift','done','completedOn','follow','followDate']);
    check(Array.isArray(state?.tasks)&&(Array.isArray(ids)||ids instanceof Set),'请重新选择事项。');
    check(patch&&typeof patch==='object'&&!Array.isArray(patch)&&Reflect.ownKeys(patch).every(k=>known.has(k)),'批量修改字段无效。');
    const has=k=>Object.hasOwn(patch,k);
    const projects=new Map((state.projects||[]).map(p=>[p.id,p.name]));
    const categories=state.categories||{};
    if(has('date'))check(!has('shift')&&day(patch.date),'请选择一种改期方式，并填写有效的计划日期。');
    if(has('shift'))check(Number.isSafeInteger(patch.shift)&&Math.abs(patch.shift)<=D.diff(W.upper,W.lower),'请填写有效的整数天数。');
    for(const k of ['project','category','color','mode','originalMark'])if(has(k))check(typeof patch[k]==='string','批量修改值无效。');
    if(has('project'))check(!patch.project||projects.has(patch.project),'项目已不存在，请重新选择。');
    if(has('category'))check(!patch.category||Object.hasOwn(categories,patch.category),'分类已不存在，请重新选择。');
    if(has('color'))check(!patch.color||Object.hasOwn(colors,patch.color),'请选择有效的优先色。');
    if(has('mode'))check(Object.hasOwn(modes,patch.mode),'请选择有效的执行方式。');
    if(has('originalMark'))check(['','⭕','❌'].includes(patch.originalMark),'请选择有效的原始标记。');
    if(has('urgency'))check([0,1,2,3].includes(patch.urgency),'紧急程度应为 0 至 3。');
    if(has('done'))check(typeof patch.done==='boolean','请选择有效的完成状态。');
    if(has('completedOn'))check(has('done')&&patch.done&&day(patch.completedOn)&&patch.completedOn<=today,'请标为已完成，并选择今天或更早的实际完成日。');
    if(has('follow'))check(typeof patch.follow==='boolean','请选择有效的跟进状态。');
    if(has('followDate'))check(has('follow')&&patch.follow&&(patch.followDate===''||day(patch.followDate)),'请开启跟进，并填写有效的跟进日期或留空。');
    const label={
      project:v=>v?projects.get(v)||'原项目不可用':'无项目',
      category:v=>!v?'未分类':Object.hasOwn(categories,v)?categories[v].name:'原分类不可用',
      color:v=>colors[v||'none'],mode:v=>modes[v],originalMark:v=>v||'无',
      urgency:v=>v?'!'.repeat(v):'无'
    };
    function finished(t){
      if(!t.done)return '未完成';
      const c=W.completion(t);
      if(c.source==='unknown')return '已完成（完成日未记录）';
      return '已完成（'+(c.source==='planned'?'按计划日估算 ':c.source==='timestamp'?'勾选于 ':'')+c.date+'）';
    }
    const follow=t=>t.follow?'待跟进（'+(t.followDate||'日期待定')+'）':'不跟进';
    const tasks=new Map(state.tasks.map(t=>[t.id,t]));
    const rows=[];
    for(const id of new Set(ids)){
      const before=tasks.get(id);
      check(before,'有事项已不存在，请重新选择。');
      const after={...before},changes=[];
      const describe=(title,a,b)=>changes.push(title+' '+a+' → '+b);
      if(has('date')||has('shift')){
        const date=has('date')?patch.date:D.add(before.date,patch.shift);
        check(day(date),'改期后有日期超出 1901 至 2199 年。');
        if(date!==before.date){
          after.date=date;
          describe('计划日期',before.date,date);
        }
      }
      for(const [k,title] of Object.entries(fields)){
        if(!has(k))continue;
        const a=before[k]??(k==='urgency'?0:''),b=patch[k];
        if(a===b||k==='color'&&(a||'none')===(b||'none'))continue;
        after[k]=b;
        describe(title,label[k](a),label[k](b));
      }
      if(has('done')&&patch.done!==!!before.done){
        after.done=patch.done;
        if(patch.done){
          check(day(today)&&typeof now==='string'&&day(now.slice(0,10))&&/^T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?$/.test(now.slice(10)),'请检查当前日期和时间。');
          after.completedOn=has('completedOn')?patch.completedOn:today;
          after.completedAt=now;
        }else{
          after.completedOn='';
          after.completedAt='';
        }
        describe('完成状态',finished(before),finished(after));
      }else if(before.done){
        const source=W.completion(before).source;
        // Moving the only date would silently move the estimate in the statistics.
        if(has('completedOn')&&(source==='planned'||source==='unknown')){
          after.completedOn=patch.completedOn;
          describe('完成日期',finished(before),finished(after));
        }else if(source==='planned')check(before.date===after.date,'有旧事项仅按计划日估算完成日期。请先补填实际完成日，或取消完成后再改期。');
      }
      if(has('follow')){
        if(patch.follow!==!!before.follow)after.follow=patch.follow;
        if(patch.follow&&has('followDate')||!patch.follow&&before.follow){
          const date=patch.follow?patch.followDate:'';
          if(date!==(before.followDate||''))after.followDate=date;
        }
        if(follow(before)!==follow(after))describe('跟进',follow(before),follow(after));
      }
      if(changes.length)rows.push({before:structuredClone(before),after:structuredClone(after),changes});
    }
    return rows;
  }
  globalThis.PhiFind3 = Object.freeze({search, plan, filters, ranges, kinds:Object.freeze(kinds)});
})();
