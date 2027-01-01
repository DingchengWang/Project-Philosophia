(function(){
  'use strict';
  const H=Phi, W=PhiWork;
  const {D,I,S,e,cx,$,$$,key,button,iconBtn,tab,shortDate,fullShort,dayText,wd,stars,starText,idk,allowedDate,mark,sortTimed}=H;
  const imgs={planned:'calendar',completed:'done',scheduled:'clock',effort:'hour'};
  const seg=(name,text,icon,active)=>button('week-layout',I(icon,16)+text,text,active?'active':'',key('value',name)+` aria-pressed="${active}"`);
  const time=x=>W.span(x);
  const metricString=(k,n)=>W.text(k,n);
  const isoLabel=d=>`${shortDate(d)} 周${wd(d)}`;
  const byPlan=s=>s.completionBasis==='checked';
  const metricName=(k,s)=>k==='completed'&&byPlan(s)?'计划日勾选':W.titles[k];
  const missingDate=(k,s)=>k==='completed'&&s.completed===0&&s.unknownCompletion>0;
  const amount=(k,s)=>missingDate(k,s)?'日期未记':metricString(k,s[k]);
  const labelOf=(k,s)=>`${k==='scheduled'?'排定':k==='effort'?'实记':metricName(k,s)} ${s.hasData?amount(k,s):'未记录'}`;
  const openDate=(iso,html,action='select-day',label='',css='')=>button(action,html,label||dayText(iso,true),css,key('date',iso)+(allowedDate(iso)?'':' disabled'));
  function firstDay(p){return W.clamp(p.start)}
  function heading(period,stats=false){
    const monthly=period.kind==='month',unit=monthly?'月':'周';
    const arrow=(delta)=>iconBtn('period-page',delta<0?'chevl':'chevr',(delta<0?'上一':'下一')+unit,
      key('by',delta)+(W.period(period.start,period.kind,delta).valid?'':' disabled'),'month-step',16);
    return `<div class="period-line"><div class="period-intro"><h1>${stats?'工作量统计':'周记'}</h1>
      ${button('period-pick',`${e(period.label)} ${I('down',16)}`,`选择${unit}，当前${period.label}`,'period-dates')}</div>
      <div class="period-controls"><div class="period-pager">${arrow(-1)}${button('period-now','本'+unit,'回到本'+unit,'p-now')}${arrow(1)}</div>
      ${stats?tab('stats-mode',[['week','按周'],['month','按月']],period.kind,'mode-switch'):
        `<div class="seg mode-switch">${seg('list','清单','list',S.weekStyle==='list')}${seg('board','分栏','board',S.weekStyle==='board')}</div>`}
      </div></div>`;
  }
  function weeklyStrip(s){
    const peak=Math.max(1,...s.days.map(d=>d.planned));
    return `<div class="week-sketch" aria-label="跳至周内日期">${s.days.map(d=>{
      const date=d.date,now=date===D.today(),chosen=date===S.date;
      const checked=d.entries.planned.filter(r=>r.task.done).length;
      return openDate(date,`<span class="sketch-title"><b>${now?'今天':'周'+wd(date)}</b><span>${shortDate(date)}</span></span>
        <span class="sketch-number">${d.planned}<small> 项</small></span>
        <span class="sketch-track" aria-hidden="true"><span style="width:${100*d.planned/peak}%"><i style="width:${d.planned?100*checked/d.planned:0}%"></i></span></span>`,
      'week-jump',`${isoLabel(date)}，${d.planned} 项，已勾选 ${checked} 项`,cx('sketch-day',chosen&&'picked',now&&'is-now'));
    }).join('')}</div>`;
  }
  function weekNote(p){
    const note=S.data.weekly[p.start]||{};
    const body=note.note?
      `<div class="wk-note-full">${e(note.note)}</div>`:
      `<p class="wk-placeholder">写下这周的进展、遇到的问题，或下周要继续的事。</p>`;
    return `<section class="card wk-journal">
      <div class="wk-title"><h2>${I('week',19)}一周回顾</h2>
       <div class="wk-note-actions">${H.modules.origin4?.link(note,'周记原文')||''}
       ${button('review',I('edit',15)+(note.note?'编辑':'写周记'),'编辑周记','week-shortcut',key('where','week'))}</div></div>
      ${body}
      <div class="wk-stars"><span>周评</span>${stars('week',note.rating,note.extra)}</div>
    </section>`;
  }
  function weekOverview(s){
    return `<section class="card wk-overview">
      <div class="wk-title"><h2>${I('stats',18)}当周工作量</h2></div>
      <div class="wk-metrics">${W.keys.map(k=>button('view-stats',`<span>${W.titles[k]}</span><b>${e(amount(k,s))}</b>${I('chevr',14)}`,'查看'+W.titles[k]+'趋势','',key('kind','week')+key('metric',k))).join('')}</div>
      ${button('view-stats','比较各周 '+I('arrow',15),'比较各周工作量','wk-compare',key('kind','week'))}
    </section>`;
  }
  function compactDayRow(t,clash){
    const undated=W.completion(t).source==='unknown';
    const editLabel=`编辑 ${t.title}${undated?'，已完成，完成日期未知':''}`;
    return `<div class="${cx('task','board-task',t.done&&'done')}" data-task="${e(t.id)}">
      ${button('toggle',t.done?I('check',14):'',(t.done?'标为未完成 · ':'完成 · ')+t.title,'tick',idk(t.id)+` aria-pressed="${!!t.done}"`)}
      ${t.origin?`<span class="wk-board-origin">${H.modules.origin4?.link(t,'原文')||''}</span>`:''}
      ${button('edit-task',`${t.start?`<small class="board-time">${e(H.timeSpan(t))}</small>`:''}<span>${mark(t.title,t.color,t)}${H.modeSymbol(t)}${H.modules.catalog.badge(t)}</span>${undated?'<small class="row-meta">完成日期未知</small>':''}${clash?'<small class="urgent">时段重叠</small>':''}`,editLabel,'board-main',idk(t.id))}
      ${iconBtn('task-menu','more',`更多 · ${t.title}`,idk(t.id),'task-more',16)}
    </div>`;
  }
  function remindersFor(iso) {
    const links=[];
    for(const t of S.data.tasks){
      if(t.date===iso)continue;
      const hints=[];
      if(t.start&&t.end&&t.end<t.start&&t.end!=='00:00'&&D.add(t.date,1)===iso)hints.push('跨日到 '+t.end);
      if(t.follow&&t.followDate===iso)hints.push('跟进');
      if(t.due&&t.due.slice(0,10)===iso)hints.push(t.due.slice(11)+' 截止');
      if(!hints.length)continue;
      if(S.weekFilter==='active'&&t.done&&!t.follow||S.weekFilter==='done'&&!t.done)continue;
      links.push(button('edit-task',I('rightup',13)+'<span>'+e(hints.join(' · '))+'　'+e(t.title)+'</span>','查看关联事项 '+t.title,'linked-other',idk(t.id)));
    }
    return links.length?'<div class="wk-links"><small>相关事项 · 不重复计数</small>'+links.join('')+'</div>':'';
  }
  function weeklyDay(d,board,clashes){
    const iso=d.date, allowed=allowedDate(iso), note=S.data.daily[iso]||{}, today=iso===D.today();
    const entries=d.entries.planned.map(x=>x.task).sort(sortTimed);
    const list=entries.filter(t=>S.weekFilter==='active'?!t.done||t.follow:S.weekFilter==='done'?t.done:true);
    const rating=starText(note);
    const checked=entries.filter(t=>t.done).length;
    const gap=PhiRunGap.days(S.data,iso);
    const run=gap!==null?`<strong class="wk-run-gap">未跑第 ${e(gap)} 天</strong>`:note.run==='yes'?'已跑步':'';
    const meta=[note.wake&&`${e(note.wake)} 起床`,note.recovery&&'恢复日',run,e(rating),d.effort===null?'':`实记 ${e(time(d.effort))}`].filter(Boolean);
    const body=list.map(t=>board?compactDayRow(t,clashes.has(t.id)):H.row(t,'',clashes.has(t.id))).join('');
    const countText=entries.length?`已勾选 ${checked} / ${entries.length}`:'';
    const source=H.modules.origin4?.link(note,'当日原文')||'';
    const diary=meta.length||note.note?openDate(iso,`<span>${meta.join('　·　')}</span>${note.note?`<span class="day-aside">${e(note.note)}</span>`:''}`,'week-diary',`编辑${shortDate(iso)}日评`,'day-review-link'):'';
    return `<article id="week-${iso}" data-iso="${iso}" class="${cx('wk-day',today&&'is-now',iso===S.date&&'focused')}">
      <div class="wk-day-head">
        ${openDate(iso,`<strong>周${wd(iso)}</strong><span>${shortDate(iso)}</span>${today?'<em>今天</em>':''}`,'select-day','打开'+dayText(iso,true),'wk-day-label')}
        <span class="wk-filled">${countText}</span>
        ${openDate(iso,I('plus',17),'week-add','在'+dayText(iso)+'添加事项','ib day-plus')}
      </div>
      ${source?`<div class="wk-day-review">${diary}${source}</div>`:diary}
      ${body||(!allowed?'<small class="wk-vacant">日期超出范围</small>':entries.length?'<small class="wk-vacant">筛选后无事项</small>':openDate(iso,'暂无安排','week-add','为'+dayText(iso)+'新建事项','wk-vacant'))}
      ${allowed?remindersFor(iso):''}
      ${!board&&allowed?`<div class="wk-day-foot">${openDate(iso,I('edit',14)+' 日评与小记','week-diary',`编辑 ${dayText(iso)} 的每日记录`,'text-button')}
      ${d.scheduled===null?'':`<small>已排时段 ${W.span(d.scheduled)}</small>`}</div>`:''}
    </article>`;
  }
  function weekView(){
    const p=W.period(S.date), full=W.summarize(W.index(S.data),p);
    const offset=D.diff(p.start,D.monday(D.today()))/7;
    const when=offset===0?'本周':offset===-1?'上周':offset===1?'下周':Math.abs(offset)+(offset<0?' 周前的':' 周后的');
    const imported=full.entries.planned.filter(({task})=>task.origin).length;
    const board=S.weekStyle==='board';
    const from=D.add(p.start,-1),through=D.add(p.end,1);
    const clashes=H.overlaps(S.data.tasks.filter(t=>t.date>=from&&t.date<=through));
    const labels=D.labels(S.date,S.data.rules);
    const weekLabel=[labels.term,labels.project,labels.phase].filter(Boolean).join(' · ');
    const weekMini='<div class="wk-sticky">'+p.dates.map(d=>openDate(d,'<span>'+wd(d)+'</span> <b>'+d.slice(-2)+'</b>','week-jump','跳至 '+dayText(d,true),'jump-date'+(d===S.date?' picked':''))).join('')+button('week-top',I('up',16),'回到周记顶部','up-week')+'</div>';
    return `<div class="period-page week-page ${board?'is-board':''}">
      ${heading(p)}
      <div class="week-hero"><div class="wk-hero-row">
        <div class="wk-baseline"><span>${when}安排</span><strong>${full.planned}</strong><span>项</span><i></i><span>已勾选 ${full.doneInPlan}</span><span>需跟进 ${full.needsFollow}</span></div>
        ${button('rules',e(weekLabel||'周次与阶段')+' '+I('edit',13),`查看 ${shortDate(S.date)} 对应的周次和计数`,'week-rule-link')}
      </div>${weeklyStrip(full)}
      ${imported?`<div class="wk-source-info"><span>有 ${imported} 项来自导入记录</span>
        ${full.unknownCompletion?`<span>其中 ${full.unknownCompletion} 项已勾选但缺少完成日期，未计入「完成事项」。</span>`:''}</div>`:''}</div>
      ${weekMini}
      <div class="week-toolbar"><h2>七日安排</h2>
        ${button('find3-home',I('list',15)+'批量','批量修改所选周的事项','week-shortcut',key('week',S.date)+key('kind','task'))}
        ${tab('week-filter',[['all','全部'],['active','需处理'],['done','已完成']],S.weekFilter,'filters')}
        ${button('view-stats',I('stats',16)+'查看统计','查看所选周统计','week-shortcut week-to-stats',key('kind','week'))}
      </div>
      <div class="wk-layout">
        <div class="wk-flow">${full.days.map(d=>weeklyDay(d,board,clashes)).join('')}</div>
        <div class="wk-notes">${weekNote(p)}${weekOverview(full)}</div>
      </div>
    </div>`;
  }
  const grouping={project:'项目',category:'分类',mode:'执行方式'};
  const scopeKeys={project:'statsProject',category:'statsCategory',mode:'statsMode'};
  function resetStatsScope(){
    S.statsProject=S.statsCategory=S.statsMode='';
    S.statsGroup='project';
    S.completionBasis='actual';
  }
  function statsData(){
    const data=S.statsSource==='demo'?PhiSample.create(D.today()):S.data;
    if(S.statsCategory.startsWith('c:')&&!Object.hasOwn(data.categories||{},S.statsCategory.slice(2)))S.statsCategory='';
    if(S.statsProject.startsWith('p:')&&!data.projects.some(x=>'p:'+x.id===S.statsProject))S.statsProject='';
    if(!S.statsCategory&&!S.statsMode)return data;
    // Filter tasks before merging time intervals across the remaining categories.
    const tasks=data.tasks.filter(t=>
      (!S.statsCategory||S.statsCategory===(t.category?'c:'+t.category:'unassigned'))&&
      (!S.statsMode||S.statsMode===(t.mode||'unassigned')));
    return {...data,tasks};
  }
  function scope(data){
    return S.statsProject===''?'':S.statsProject==='unassigned'?null:
      data.projects.some(t=>'p:'+t.id===S.statsProject)?S.statsProject.slice(2):'';
  }
  function canChooseBasis(data){
    return S.metric==='completed'&&S.statsSource!=='demo'&&Object.keys(data.sources||{}).length>0;
  }
  function statsIndex(data){
    const checked=canChooseBasis(data)&&S.completionBasis==='checked';
    return W.index(data,scope(data),checked?'checked':'actual');
  }
  function completionControls(data,report){
    if(!canChooseBasis(data))return '';
    const tabs=tab('stats-basis',[['actual','按实际完成日'],['checked','按计划日看勾选']],report.completionBasis,'basis-tabs');
    const hint=byPlan(report)?'已勾选事项按计划日归入各期，不推定完成日期。':
      '跨期完成的事项计入完成当期。缺少完成日期时，可按计划日查看勾选趋势。';
    return `<div class="completion-basis" role="group" aria-label="完成事项的统计口径">${tabs}<p>${hint}</p></div>`;
  }
  function undatedSheet(){
    const data=statsData(),report=W.summarize(statsIndex(data),W.period(S.date,S.periodKind)),readOnly=S.statsSource==='demo';
    const rows=report.entries.planned.filter(r=>W.completion(r.task).source==='unknown')
      .sort((a,b)=>a.date.localeCompare(b.date)||sortTimed(a.task,b.task));
    const list=rows.map(({task:t,date})=>{
      const info=`<span class="stat-item-day">计划 ${shortDate(date)}</span><span class="stat-item-title">${mark(t.title,t.color,t)}${H.modeSymbol(t)}</span>`;
      return `<div class="stat-row">${readOnly?`<div class="stat-info">${info}</div>`:
        button('edit-task',info+I('chevr',15),`计划于${dayText(date)}，编辑 ${t.title}`,'stat-info',idk(t.id))}</div>`;
    }).join('');
    H.sheet('stats-undated',`完成日期不详 · ${rows.length} 项`,
      `<p class="period-hint">这些事项已勾选，只计入计划日的勾选量。${readOnly?'':'点开事项可补填实际完成日。'}</p>
       <div class="undated-list">${list}</div>`,
      {context:report.label+' · '+scopeTitle(data),footer:button('dismiss','返回统计','','primary')});
  }
  function compareText(report,index){
    const k=S.metric, label=S.periodKind==='week'?'上周':'上月';
    const cmp=W.comparison(index,report,k);
    if(!cmp){
      const msg=report.start===D.today()?'本期还没有完整的一天可供比较。':report.start>D.today()?'未来日期暂不比较实际记录。':'暂无可比时段。';
      return `<div class="compare-note">${msg}</div>`;
    }
    const {a,b,matched,delta}=cmp, change=delta===0?'持平':(delta>0?'增加 ':'减少 ')+metricString(k,Math.abs(delta));
    const desc=`${shortDate(a.start)}–${shortDate(a.through)} 与 ${shortDate(b.start)}–${shortDate(b.through)}`;
    const caption=matched?`同进度 · 各取前 ${cmp.days} 个完整日`:'完整周期';
    const unavailable=missingDate(k,a)||missingDate(k,b);
    const left=unavailable?'<span>完成日期未记，无法比较。</span>':delta===null?'<span>对照期或本期缺少记录</span>':`<strong>比${label}${e(change)}</strong>`;
    const vals=delta===null?'':`<span>${e(metricString(k,a[k]))} / ${e(metricString(k,b[k]))}</span>`;
    const excluded=k==='completed'&&!byPlan(report)&&(a.unknownCompletion||b.unknownCompletion)?
      `<small>比较时段内，完成日期不详的安排未计入（本期 ${a.unknownCompletion} 项，${label} ${b.unknownCompletion} 项）。</small>`:'';
    return `<div class="compare-note" data-match="${matched?'elapsed':'full'}">${left}${vals}<small>${caption}　${e(desc)}</small>${excluded}</div>`;
  }
  function statCard(report,k){
    const active=S.metric===k;
    const value=report.hasData?amount(k,report):'未记录';
    const sub=!report.hasData?'本期无匹配事项':{
      planned:report.planned?`已勾选 ${report.doneInPlan} 项`:'按计划日期',
      completed:byPlan(report)?'按计划日看勾选':missingDate(k,report)?`已勾选 ${report.doneInPlan} 项`:report.estimated?`${report.estimated} 项按计划日推定`:'按完成日期',
      scheduled:report.overlap?`去重 ${report.overlap} 分钟`:`${new Set(report.entries.scheduled.map(r=>r.task.id)).size} 项含时段`,
      effort:report.effort==null?'尚未填写':`${report.loggedDays} 天 · ${report.timeRows} 笔记录`
    }[k];
    return button('metric',`<span class="metric-key">${I(imgs[k],16)}${W.titles[k]}</span>
      <b>${e(value)}</b><small>${e(sub)}</small>`,
      `查看${W.titles[k]}，${value}${k==='completed'?'，'+sub:''}`,cx('metric',active&&'on'),key('metric',k)+` aria-pressed="${active}"`);
  }
  const chartN=()=>S.periodKind==='month'?6:8;
  function chart(index,current){
    let end=S.graphEnd?W.period(S.graphEnd,S.periodKind):current;
    if(end.start<current.start||W.period(end.start,S.periodKind,1-chartN()).start>current.start)end=current;
    const series=W.history(index,end,chartN()), k=S.metric;
    const top=Math.max(1,...series.map(x=>x[k]||0));
    const day=D.today(),isMon=S.periodKind==='month';
    const title=isMon?'月度变化':'每周变化';
    const columns=series.map(p=>{
      const raw=p[k],undated=missingDate(k,p),missing=undated||raw===null||(!p.hasData&&raw===0);
      const selected=p.start===current.start,open=day>=p.start&&day<=p.end;
      const height=missing?0:Math.round(raw/top*10000)/100;
      const label=isMon?`${+p.start.slice(5,7)} 月`:shortDate(p.start);
      const value=undated?'日期未记':missing?'—':W.units[k]==='项'?String(raw):Math.floor(raw/60)+':'+String(raw%60).padStart(2,'0');
      const excluded=k==='completed'&&!byPlan(p)&&!undated&&p.unknownCompletion;
      const help=`${p.label} · ${metricName(k,p)} ${undated?'日期未记':missing?'无记录':metricString(k,raw)}${open?'，进行中':''}${excluded?`，另有 ${excluded} 项完成日期不详`:''}`;
      return button('period-bar',`<span class="bar-stage"><span class="bar-fill" style="height:${height}%;--value:${height}%"><span class="bar-value">${e(value)}${excluded?'*':''}</span></span></span>
        <span class="bar-label">${e(label)}</span>`,help,cx('period-bar',selected&&'selected',missing&&'missing',undated&&'no-date',raw===0&&!missing&&'is-zero',open&&'ongoing'),
        key('start',p.start)+key('date',firstDay(p))+key('end',end.start)+key('amount',missing?'':raw)+` aria-pressed="${selected}"`);
    }).join('');
    const inProgress=series.some(p=>p.start<=day&&p.end>=day);
    return `<section class="work-chart">
      <div class="chart-heading"><div><h2>${title}<span>· ${metricName(k,current)}</span></h2><small>${isMon?'自然月':'按周一标注'} · ${e(W.dateRange(series[0].start,series.at(-1).end))}${W.units[k]==='项'?'':' · 小时:分钟'}</small></div>
        <div class="chart-tools">${button('stats-table',I('list',15)+'对比表','查看各期对比表','week-shortcut')}${button('stats-info',I('info',15)+'统计口径','','week-shortcut')}</div></div>
      <div class="plot" role="group" aria-label="${title}，点选柱形查看该期详情">${columns}</div>
      <div class="chart-key"><span><i class="active-key"></i>所选${isMon?'月':'周'}</span>${inProgress?'<span><i class="striped-key"></i>进行中</span>':''}<span>— 未记录</span>${k==='completed'&&!byPlan(current)&&series.some(p=>p.completed&&p.unknownCompletion)?'<span>* 未计入完成日期不详的事项</span>':''}</div>
      ${compareText(current,index)}
    </section>`;
  }
  function choicesFor(data){
    return {
      project:[['','所有项目'],...data.projects.map(p=>['p:'+p.id,p.name]),['unassigned','未归项目']],
      category:[['','所有分类'],...Object.entries(data.categories||{}).map(([id,c])=>['c:'+id,c.name]),['unassigned','未分类']],
      mode:[['','执行方式'],...Object.entries(H.modes).map(([k,[symbol,name]])=>[k||'unassigned',`${symbol} ${name}`.trim()])]
    };
  }
  function statsFilter(data){
    return `<div class="stat-scope">${Object.entries(choicesFor(data)).map(([key,opts])=>
      `<label class="period-project"><select aria-label="筛选统计${grouping[key]}" id="stats-${key}">${H.options(opts,S[scopeKeys[key]])}</select></label>`).join('')}</div>`;
  }
  function scopeTitle(data){
    return Object.entries(choicesFor(data)).filter(([key])=>key==='project'||S[scopeKeys[key]])
      .map(([key,opts])=>opts.find(([value])=>value===S[scopeKeys[key]])?.[1]).filter(Boolean).join(' · ');
  }
  function distribution(report,data){
    const rows=new Map(),projectMap=new Map(data.projects.map(p=>[p.id,p]));
    const group=S.statsGroup,legend=grouping[group];
    const groupOf=t=>{
      if(group==='category'){
        const c=t.category&&data.categories?.[t.category];
        return c?['c:'+t.category,c.name,c.defaults?.color||'mint']:['unassigned','未分类','none'];
      }
      if(group==='mode'){
        const [sym,name]=H.displayMode(t.mode);
        return [t.mode||'unassigned',`${sym} ${name}`.trim(),({ai:'blue',mix:'mint',manual:'purple'})[t.mode]||'none'];
      }
      const p=projectMap.get(t.project);
      return p?['p:'+p.id,p.name,p.color||'none']:['unassigned','未归项目','none'];
    };
    for(const r of report.entries[S.metric]){
      const [id,name,color]=groupOf(r.task);
      if(!rows.has(id))rows.set(id,{id,name,color,total:0,slots:new Map()});
      const line=rows.get(id);
      if(S.metric!=='scheduled')line.total+=S.metric==='effort'?r.minutes:1;
      else{
        if(!line.slots.has(r.date))line.slots.set(r.date,[]);
        line.slots.get(r.date).push(r);
      }
    }
    if(S.metric==='scheduled')for(const line of rows.values()){
      for(const parts of line.slots.values()){
        let cursor=0;
        for(const r of parts.sort((a,b)=>a.from-b.from)){
          line.total+=Math.max(0,r.to-Math.max(cursor,r.from));cursor=Math.max(cursor,r.to);
        }
      }
    }
    const groups=[...rows.values()].sort((a,b)=>b.total-a.total);
    const sum=groups.reduce((t,x)=>t+x.total,0);
    return `<section class="work-breakdown">
      <div class="chart-heading"><h2>按${legend}</h2>${S.statsProject||S.statsCategory||S.statsMode?button('stats-unfilter','清除筛选','','week-shortcut'):''}</div>
      ${tab('stats-group',Object.entries(grouping),group,'stats-groups')}
      ${groups.length?`<div class="break-stack">${groups.map(g=>button('stats-focus',`<span class="break-title">${H.dot(g.color)}<span>${e(g.name)}</span><b>${e(metricString(S.metric,g.total))}</b></span><span class="break-track"><i class="c-${g.color}" style="width:${sum?g.total/sum*100:0}%"></i></span>`,g.name+'，'+metricString(S.metric,g.total),'break-line',key('project',g.id)+key('group',group))).join('')}</div>`:'<p class="period-hint">这个时段尚无对应记录。</p>'}
      <p class="period-hint">${S.metric==='scheduled'&&sum>(report.scheduled||0)?'不同'+legend+'的时段有重叠，总时长已去重。':S.metric==='effort'?'只统计本人填入的分钟数。':'点'+legend+'可筛选趋势和下方明细。'}</p>
    </section>`;
  }
  function statsRow(entry,data,readOnly){
    const t=entry.task, k=S.metric,p=data.projects.find(p=>p.id===t.project);
    const completed=entry.source==='checked'?W.completion(t):null;
    const checkedLabel=completed?.source==='explicit'?'完成于 '+fullShort(completed.date):
      completed?.source==='timestamp'?'勾选于 '+fullShort(completed.date):'完成日期未记';
    const detail=k==='effort'?W.span(entry.minutes):k==='scheduled'?`${W.clock(entry.from)}–${W.clock(entry.to)}`:k==='completed'?
      completed?checkedLabel:entry.source==='planned'?'按计划日推定':entry.source==='timestamp'?'按原时间戳':'已完成':H.timeSpan(t)||'自由安排';
    const info=`<span class="stat-item-day">${isoLabel(entry.date)}</span><span class="stat-item-title">${mark(t.title,t.color,t)}${H.modeSymbol(t)}
      ${[p?.name,data.categories?.[t.category]?.name].filter(Boolean).map(x=>`<small>${e(x)}</small>`).join('')}</span><span class="stat-detail">${e(detail)}</span>`;
    return `<div class="stat-row" data-stat-row="${e(t.id)}" data-on="${entry.date}">
      ${readOnly?`<div class="stat-info">${info}</div>`:button('edit-task',info,`编辑 ${t.title}`,'stat-info',idk(t.id))}
      ${readOnly?'':iconBtn('effort','clock',`记用时 · ${t.title}`,idk(t.id)+key('date',entry.date),'stat-clock',16)}
    </div>`;
  }
  function statList(report,data,readOnly){
    const k=S.metric,chosen=S.statsDay,all=report.entries[k].slice().sort((a,b)=>a.date.localeCompare(b.date)||sortTimed(a.task,b.task));
    const rows=all.filter(r=>!chosen||r.date===chosen),limit=S.statsLimit||24;
    const logged=report.days.find(d=>d.date===chosen);
    const undated=missingDate(k,logged||report);
    let note={
      effort:'仅计本人实录，不用计划时长或 AI 标记推算。空白不等于零。',
      scheduled:'跨午夜会分日，重叠分钟只算一次。下方为各安排原始时段。',
      planned:'按计划日期计入。一项同时标为完成、跟进时仍只计一次。',
      completed:byPlan(report)?'左侧为计划日，已知的实际完成日另行标注。':'按完成日计入。导入事项缺少完成日期和勾选时间时不计入。'
    }[k];
    if(k==='effort'&&report.overday)note+=' 有一天的填报合计大于 24 小时，请核对是否有重复。';
    const options=[['','整期明细'],...report.days.map(d=>[d.date,`${isoLabel(d.date)} · ${amount(k,d)}`])];
    const total=undated?'日期未记':`${rows.length} ${k==='effort'?'笔':k==='scheduled'?'段':'项'}`;
    return `<section class="stat-source">
      <div class="list-head"><div><h2>${metricName(k,report)}明细 <span>${total}</span></h2><p>${note}${readOnly||!rows.length?'':' 点行末时钟记用时。'}</p></div>
      <label><select aria-label="按天查看统计明细" id="stats-day">${H.options(options,chosen)}</select></label></div>
      ${chosen?`<div class="sub-summary"><strong>${e(isoLabel(chosen))} · ${amount(k,logged)}</strong>${button('stats-day-clear','查看整期','','week-shortcut')}</div>`:''}
      ${rows.length?`<div class="stat-entries">${rows.slice(0,limit).map(x=>statsRow(x,data,readOnly)).join('')}</div>`:
        `<div class="no-stats"><span>${I(k==='effort'?'hour':'calendar',23)}</span>${undated?button('stats-basis','按计划日查看已勾选事项 '+I('arrow',14),'','subtle small',key('value','checked')):k==='effort'?'还没有本人用时记录。':k==='scheduled'?'还没有同时填写起止时间的安排。':'这段时间没有匹配的事项。'}${!readOnly&&k==='effort'?button('fill-logs','从本期安排中补记 '+I('arrow',14),'','week-shortcut',key('metric','planned')):''}</div>`}
      ${rows.length>limit?button('stats-more',`再看 ${Math.min(48,rows.length-limit)} 条`,'','text-button more-rows'):''}
    </section>`;
  }
  function statsView(){
    const data=statsData(), readOnly=S.statsSource==='demo';
    const map=statsIndex(data), p=W.period(S.date,S.periodKind),report=W.summarize(map,p);
    if(S.statsDay&&!p.dates.includes(S.statsDay))S.statsDay='';
    return `<div class="period-page stats-page">
      ${heading(p,true)}
      <div class="stat-tools">${statsFilter(data)}
        <div class="scope-tools">
         ${readOnly?'':button('reflection-open',I('star',15)+'记录回顾','按月、学期和年回顾','week-shortcut')}
         ${readOnly?button('stats-data','返回本机记录','','secondary small',key('value','local')):
           S.memory?'':button('stats-data','试看示例趋势','','week-shortcut',key('value','demo'))}
         ${readOnly?'':button('stats-open',S.periodKind==='week'?'查看周记 '+I('arrow',15):'进入月历 '+I('arrow',15),'','week-shortcut')}
        </div>
      </div>
      ${readOnly?'<div class="preview-banner">独立示例 · 仅供查看，不会写入或替换本机记录。</div>':''}
      <div class="metric-strip">${W.keys.map(k=>statCard(report,k)).join('')}</div>
      ${completionControls(data,report)}
      ${report.unknownCompletion?button('stats-undated',`<span>本期安排中有 ${report.unknownCompletion} 项已勾选但未记完成日期，${byPlan(report)?'已计入勾选量':'未计入完成量'}。</span><strong>查看事项 ${I('chevr',15)}</strong>`,'','undated-note'):''}
      <div class="viz-layout">${chart(map,report)}${distribution(report,data)}</div>
      ${statList(report,data,readOnly)}
    </div>`;
  }

  function tableSheet(){
    const data=statsData(),p=W.period(S.date,S.periodKind);
    const map=statsIndex(data),current=S.graphEnd?W.period(S.graphEnd,S.periodKind):p;
    const series=W.history(map,current,chartN());
    const month=S.periodKind==='month',scopeName=scopeTitle(data);
    const title=month?'逐月对比':'逐周对比';
    const rows=series.map(s=>{
      const label=month?s.label:`${fullShort(s.start)}–${s.start.slice(0,4)===s.end.slice(0,4)?shortDate(s.end):fullShort(s.end)}`;
      const now=s.start<=D.today()&&D.today()<=s.end;
      const attrs=key('start',s.start)+key('end',current.start)+key('date',firstDay(s))+` aria-pressed="${s.start===p.start}"`;
      const cells=W.keys.map(k=>{
        const empty=!s.hasData||s[k]===null;
        return `<span><small>${metricName(k,s)}</small><b>${empty?'—':e(amount(k,s))}</b></span>`;
      }).join('');
      const badge=now?'进行中':s.start>D.today()?'未来':s.start===p.start?'所选':'';
      const excluded=s.unknownCompletion?`${byPlan(s)?'其中':'本期安排中'} ${s.unknownCompletion} 项未记完成日期`:'';
      return button('compare-open',`<span class="compare-label"><b>${label}</b>${badge?`<em>${badge}</em>`:''}${excluded?`<span class="period-hint">${excluded}</span>`:''}</span>${cells}${I('chevr',15)}`,
        `查看${label} ${W.keys.map(k=>labelOf(k,s)).join('，')}${excluded?'，'+excluded:''}`,s.start===p.start?'chosen':'',attrs);
    }).join('');
    H.sheet('period-table',title,
      `<p class="period-hint">按${month?'自然月':'周一至周日'}汇总。点行查看该期记录。「—」表示没有对应记录，不代表没有工作。</p>
      <div class="chart-matrix">
        <div class="matrix-key"><span>日期</span>${W.keys.map(k=>`<span>${metricName(k,series[0])}</span>`).join('')}<span></span></div>${rows}
      </div>
      <p class="period-hint">进行中的周期显示已录入的数据，包括未来安排。需要公平比较完成量和用时时，可查看图下的同期差值。</p>`,
      {context:(S.statsSource==='demo'?'只读示例 · ':'')+scopeName,cls:'comparison-dialog',footer:button('dismiss','返回统计','','primary')});
  }

  function infoSheet(){
    H.sheet('stats-info','统计口径',`<div class="info-card">统计显示当前保存的记录。周从周一开始，月按自然月计算。跨月的周记保持完整，月统计各取属于本月的日期。</div>
      <div class="tour-lines">
        <h3>安排事项</h3><p>按计划日计算，不用截止日代替。每条记录只算一次，改期后归入新的日期。「已勾选」是这批安排中已完成的数量。</p>
        <h3>完成事项</h3><p>按实际完成日统计，未填写时取原勾选时间的本地日期。导入事项缺少这两种日期时，保留勾选状态。若本期只有这样的勾选，完成量显示「日期未记」，不比较增减。其他旧记录沿用计划日推定，并在明细标注。</p>
        <p>有原文的日程可切换到「按计划日看勾选」。按当前计划日期汇总已勾选事项，包含未记完成日的记录。改期会改变勾选量归属的日期，实际完成日保持不变。</p>
        <h3>计划时长</h3><p>只计有完整起止时间的安排。按本地钟面分日，重叠时段取并集。各项目单独去重，项目时长可能无法直接相加。</p>
        <h3>本人用时</h3><p>点击事项菜单中的「记用时」按投入日期填写。只累计本人主动记录的分钟数，可分多日。数字 0 与未记分开，未记不代表没有工作。请避免把同一段时间填到多个事项。</p>
        <h3>比较范围</h3><p>安排、计划时长和计划日勾选量比较完整周期。按完成日统计的数量和本人用时，在进行中的周期只比较双方共同经过的完整天数，不算今天。柱形图与上方数字仍展示本期已录入的全部内容。没有可比记录时不推算涨跌。</p>
      </div>`,{footer:button('dismiss','知道了','','primary')});
  }
  function resetChart(resetEnd=true){
    S.statsLimit=24;S.statsDay='';
    if(resetEnd)S.graphEnd='';
  }
  function gotoPeriod(value){
    if(!allowedDate(value))return H.toast('已到可选日期边界。');
    H.setDate(value);resetChart();S.weekFilter='all';H.render(true);
  }
  function chooseStatsScope(key,value){
    if(!Object.hasOwn(scopeKeys,key))return;
    S[scopeKeys[key]]=value;resetChart(false);H.render();
    $('#stats-'+key)?.focus({preventScroll:true});
  }
  function submitPeriod(form){
    const v=new FormData(form).get('iso');
    if(!allowedDate(v))return H.formError('请选择有效日期。');
    H.hide();gotoPeriod(v);
  }
  function periodAction(action,b){
    const v=b.dataset.value,d=b.dataset.date;
    const kind=S.view==='stats'?S.periodKind:'week';
    switch(action){
      case 'period-pick':{
        const unit=kind==='month'?'月':'周';
        H.sheet('period-pick','选择'+unit,`${H.input('选择这'+unit+'的任意一天','iso',S.date,'date',`required ${H.dateAttrs}`)}<p class="help">${kind==='week'?'将打开这天所在的周一至周日。':'将打开这天所在的自然月。'}</p>`,{form:'period-pick-form',save:'打开',cls:'dialog-compact'});break;
      }
      case 'period-now':gotoPeriod(D.today());break;
      case 'period-page':{
        const delta=Number(b.dataset.by);
        const future=kind==='month'?D.month(S.date,delta):D.add(S.date,7*delta);
        gotoPeriod(W.clamp(future));break;
      }
      case 'week-layout':S.weekStyle=v;H.render();break;
      case 'week-filter':S.weekFilter=v;H.render();break;
      case 'week-jump':{
        if(!H.setDate(d))return true;
        H.render();
        const day=$('#week-'+d);
        if(day){
          day.scrollIntoView({block:'start',behavior:'instant',inline:'nearest'});
          $('.wk-day-label',day)?.focus({preventScroll:true});
          updatePinned();
        }
        break;
      }
      case 'week-add':H.taskForm('',{date:d});break;
      case 'week-diary':H.review('day',d);break;
      case 'week-top':$('#main').scrollTop=0;break;
      case 'view-stats':
        S.periodKind=b.dataset.kind||'week';S.metric=b.dataset.metric||'planned';H.go('stats');break;
      case 'stats-open':H.go(S.periodKind==='week'?'week':'calendar');break;
      case 'stats-mode':if(S.periodKind!==v){S.periodKind=v;resetChart();H.render(true)}break;
      case 'stats-basis':
        if(!canChooseBasis(S.data)||!['actual','checked'].includes(v))break;
        S.completionBasis=v;S.statsLimit=24;H.render();
        $('.basis-tabs .active')?.focus({preventScroll:true});
        break;
      case 'stats-data':{
        if(v==='demo'){
          const {date,statsDay,periodKind,statsProject,statsMode,statsCategory,statsGroup,metric,graphEnd,statsLimit,completionBasis}=S;
          S.statsBeforeDemo={date,statsDay,periodKind,statsProject,statsMode,statsCategory,statsGroup,metric,graphEnd,statsLimit,completionBasis};
          S.statsSource='demo';resetStatsScope();resetChart();H.setDate(D.today());
        }else leaveExample();
        H.render(true);break;
      }
      case 'fill-logs':S.metric='planned';resetChart(false);H.render();break;
      case 'stats-info':infoSheet();break;
      case 'stats-undated':undatedSheet();break;
      case 'stats-table':tableSheet();break;
      case 'stats-focus':{
        const k=b.dataset.group||'project';
        chooseStatsScope(k,S[scopeKeys[k]]===b.dataset.project?'':b.dataset.project);break;
      }
      case 'stats-group':if(Object.hasOwn(grouping,v)){S.statsGroup=v;H.render()}break;
      case 'stats-unfilter':S.statsProject=S.statsCategory=S.statsMode='';resetChart(false);H.render();break;
      case 'metric':S.metric=b.dataset.metric;S.statsLimit=24;H.render();break;
      case 'compare-open':case 'period-bar':{
        if(action==='compare-open')H.hide();
        const dt=kind==='week'?D.add(b.dataset.start,D.diff(S.date,D.monday(S.date))):D.month(S.date,(+b.dataset.start.slice(0,4)- +S.date.slice(0,4))*12+(+b.dataset.start.slice(5,7)- +S.date.slice(5,7)));
        H.setDate(W.clamp(dt));S.graphEnd=b.dataset.end;resetChart(false);H.render();break;
      }
      case 'stats-day-clear':S.statsDay='';S.statsLimit=24;H.render();break;
      case 'stats-more':S.statsLimit+=48;H.render();break;
      default:return false;
    }
    return true;
  }
  function leaveExample(){
    const restore=S.statsBeforeDemo;
    S.statsSource='local';S.statsBeforeDemo=null;
    if(!restore)return;
    const {date,...settings}=restore;
    H.setDate(date);
    Object.assign(S,settings);
    if(S.statsProject?.startsWith('p:')&&!H.proj(S.statsProject.slice(2)))S.statsProject='';
  }
  function updatePinned(){
    const main=$('#main'),hero=$('.week-hero');
    if(!main||!hero)return;
    const hidden=hero.getBoundingClientRect().bottom<=main.getBoundingClientRect().top;
    main.classList.toggle('week-deep',hidden);
    const nav=$('.wk-sticky');
    if(nav)nav.inert=!hidden;
  }
  document.addEventListener('scroll',ev=>{if(ev.target.id==='main'&&S.view==='week')updatePinned()},true);
  Object.assign(H,{leaveExample,updatePinned,weekView,statsView,periodAction,submitPeriod,chooseStatsScope,resetStatsScope});
})();
