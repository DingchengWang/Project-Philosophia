(function(){
  'use strict';
  const H=Phi;
  const {D,I,S,nav,sizes,modes,e,cx,$,key,button,iconBtn,tab,dateParts,wd,dayText,shortDate,daysOfWeek,fullShort,allowedDate,find,proj,tasksAt,followups,dueFollow,stars,starText,empty,head,currentMonth,idk,fkey,tally,displayMode,sortTimed,countNames,mark}=H;
  const arrow=(a,d,label,n=16)=>iconBtn(a,d<0?'chevl':'chevr',label,key('delta',d),'',n);
  const dot=c=>`<i class="dot c-${c||'none'}"></i>`;
  const navItem=([id,name])=>button('nav',I(id,20)+`<span>${name}</span>`+(id==='follow'&&followups().length?`<b>${followups().length}</b>`:''),'',cx('navitem',S.view===id&&'selected'),key('nav',id)+(S.view===id?' aria-current="page"':''));
  const switcher=()=>`<div class="device-picker" role="group" aria-label="预览设备">${sizes.map(([device,name])=>button('device',I(device,16)+`<span>${name}</span>`,`${name} 预览`,device===S.device?'active':'',key('device',device)+` aria-pressed="${device===S.device}"`)).join('')}</div>`;
  const storeLabel=()=>H.cloudLabel();
  const storeIcon=()=>H.cloudIcon();
  function sidebar(){
    const left=new Map();
    for(const t of S.data.tasks)if(t.project&&!t.done)left.set(t.project,(left.get(t.project)||0)+1);
    return `<aside class="rail">
      <div class="wordmark"><img src="./assets/brand.svg" alt="" width="38" height="38"><strong lang="el">Φιλοσοφία</strong></div>
      <nav aria-label="主要分区">${nav.map(navItem).join('')}</nav>
      <div class="rail-projects"><div class="rail-head"><span>我的项目</span>${iconBtn('new-project','plus','新建项目','','',16)}</div>
      ${S.data.projects.filter(p=>p.status!=='archived'||S.project===p.id).map(p=>button('project',dot(p.color)+`<span>${e(p.name)}</span>`+`<small>${left.get(p.id)||''}</small>`,'',`rail-p ${S.project===p.id?'selected':''}`,idk(p.id))).join('')||'<span class="tiny-hint">点击 + 创建项目</span>'}</div>
      <div class="rail-foot">
      ${button('reflection-open',I('star',18)+'记录回顾','按月、学期或年回顾','tool toolbox-sidebar')}
      ${button('status',I('sync',18)+(S.memory?'如何配对':'同步与设备'),'','tool')}${button('settings',I('settings',18)+'设置与备份','','tool')}
      ${button('tour','<i></i>'+(S.memory?'内存示例':'使用说明')+' <span>v1.0.0 '+I('info',13)+'</span>','使用说明','version')}</div>
    </aside>`;
  }
  function toolbar(){
    return `<div class="toolbar">
      <div class="mobile-brand"><img src="./assets/brand.svg" width="28" height="28" alt=""><span lang="el">Φιλοσοφία</span></div>
      ${button('search',I('search',17)+'<span>搜索日程与资料</span><kbd>⌘ K</kbd>','搜索','search-bar')}
      <div class="tools">
      ${button('workspace-open', I('projects',17)+'<span>工具</span>', '计划工具','toolbox-trigger')}
      ${button('status',I(storeIcon(),17)+`<span>${storeLabel()}</span>`,'查看同步与设备','storage-state')}
      ${S.protected?iconBtn('lock','lock','锁定日程','','lock-ctl'):''}
      ${iconBtn('settings','settings','设置与备份','','mobile-settings')}
      ${button('new-task',I('plus',18)+'<span>新建事项</span>','新建事项','primary top-add')}
      </div>
    </div>`;
  }
  function countsHtml(labels){
    return labels.counts.map((n,i)=>`<span title="${e(countNames()[i])}">${n??'–'}</span>`).join('<i>/</i>');
  }
  function hero(){
    const l=D.labels(S.date,S.data.rules);
    const [year,m,d]=dateParts(S.date);
    const now=S.date===D.today();
    return `<section class="hero" aria-label="日期和长期计划">
      <img alt="" class="scenery" src="${PhiScenery()}">
      <div class="hero-copy">
        <div class="hero-kicker">${year} 年 <i></i> 星期${wd(S.date)}${now?'<b>今天</b>':button('now','回到今天','','return-now')}</div>
        ${button('pick-date',`<span>${m}<small>月</small></span><span>${d}<small>日</small></span>${I('down',17)}`,'选择日期','hero-title')}
        ${button('rules',`<span class="clocks">${[l.term,l.project,l.phase].filter(Boolean).map(t=>`<b>${e(t)}</b>`).join('<i>·</i>')||'设置长期阶段'}</span>${I('edit',13)}`,'编辑周次、阶段与日期计数','hero-rules')}
        ${button('rules',countsHtml(l),'编辑三组计数','counter-line')}
        ${button('rules','周次与计数'+I('edit',14),'编辑周次与计数','compact-rules')}
      </div>
    </section>`;
  }
  function week(){
    return `<div class="week-wrap">${arrow('week',-1,'上一周',18)}<div class="strip">${daysOfWeek().map(dt=>{
      const all=tasksAt(dt),isNow=dt===D.today(),sel=S.date===dt;
      const dots=all.length?`<i class="${all.every(t=>t.done)?'muted-dot':''}"></i>`:'<i class="zero"></i>';
      return button('select-day',`<small><span>周</span>${wd(dt)}</small><b>${+dt.slice(-2)}</b>${dots}`,`${dayText(dt,true)}，${all.length} 项`,cx('day',sel&&'active',isNow&&'current'),key('date',dt)+` aria-pressed="${sel}"${!allowedDate(dt)?' disabled':''}`);
    }).join('')}</div>${arrow('week',1,'下一周',18)}</div>`;
  }
  function modeSymbol(t){
    const [sym,label]=displayMode(t.mode);
    const original=t.originalMark?`<b class="original-mark" title="${e(originalLabel(t))}">${e(t.originalMark)}</b>`:'';
    return `<span class="symbols">${t.urgency?`<b class="bang" aria-label="紧急 ${t.urgency} 级">${'!'.repeat(t.urgency)}</b>`:''}${original}${t.done?`<b class="tiny-done" title="已完成">${I('check',12)}</b>`:''}${t.follow?`<b class="return" title="待跟进">↩︎</b>`:''}${sym?`<b class="mode" title="${label}" aria-label="${label}">${sym}</b>`:''}</span>`;
  }
  const originalLabel=t=>'原始标记 '+H.legendName(t.originalMark==='⭕'?'circle':'cross');
  const unknownCompletion=t=>t.origin&&t.done&&PhiWork.completion(t).source==='unknown';
  const timeSpan=t=>t.start?`${t.start}${t.end?' – '+(t.end<t.start?'次日 ':'')+t.end:''}`:'';
  function row(t,kind='',clash=false){
    const p=proj(t.project),tag=p?`<span class="project-tag">${dot(p.color)}${e(p.name)}</span>`:'';
    const source=H.modules.origin4?.link(t,'原文')||'';
    const unknown=unknownCompletion(t);
    const editLabel=[`编辑 ${t.title}`,t.originalMark&&originalLabel(t),unknown&&'已完成，完成日期未知'].filter(Boolean).join('，');
    let sub=[];
    if(kind==='follow')sub.push(t.followDate?`${t.followDate<D.today()?'已过期 · ':t.followDate===D.today()?'今天 · ':''}${fullShort(t.followDate)} 跟进`:'跟进日待定');
    if(kind==='project'||kind==='follow'||kind==='result')sub.push(`${fullShort(t.date)}${t.start?' '+timeSpan(t):''}`);
    if(unknown)sub.push('完成日期未知');
    if(t.end&&!t.start)sub.push(`${t.end} 结束`);
    if(t.due)sub.push(`${t.due.slice(0,4)!==t.date.slice(0,4)?fullShort(t.due):shortDate(t.due)} ${t.due.slice(11)} 截止`);
    if(kind===''&&t.followDate&&t.follow)sub.push(`${t.followDate.slice(0,4)!==t.date.slice(0,4)?fullShort(t.followDate):shortDate(t.followDate)} 跟进`);
    if(clash)sub.push('时段重叠');
    const attached=H.modules.files.count('tasks',t.id);
    if(attached)sub.push(attached+' 个附件');
    if(t.seriesId)sub.push(t.seriesException?'重复 · 已单独修改':'重复');
    if(t.workLog&&Object.keys(t.workLog).length){
      const allMinutes=Object.values(t.workLog).reduce((a,b)=>a+b,0);
      sub.push((Object.keys(t.workLog).length>1?'累计投入 ':'投入 ')+PhiWork.span(allMinutes));
    }
    const time=t.start&&!kind?`<span class="row-time"><b>${e(t.start)}</b>${t.end?`<small>${t.end<t.start?'次日 ':''}${e(t.end)}</small>`:''}</span>`:'';
    return `<div class="${cx('task',t.done&&'done',!!time&&'timed',!!kind&&'is-detail')}" data-task="${e(t.id)}">
      ${button('toggle',t.done?I('check',14):'',(t.done?'标为未完成 · ':'完成 · ')+t.title,'tick',idk(t.id)+` aria-pressed="${!!t.done}"`)}
      ${button('edit-task',`${time}<span class="task-copy"><span class="task-line">${mark(t.title,t.color,t)}${modeSymbol(t)}${H.modules.catalog.badge(t)}</span>${sub.length?`<small class="row-meta ${clash||kind==='follow'&&t.followDate&&t.followDate<D.today()?'urgent':''}">${sub.map(e).join('　·　')}</small>`:''}</span>${tag}`,editLabel,'task-main',idk(t.id)+(S.data.settings.legend?.[t.color]?key('label',H.legendName(t.color)):''))}
      ${source?`<span class="task-origin">${source}</span>`:''}
      ${kind==='follow'?iconBtn('finish-follow','done',`结束跟进 · ${t.title}`,idk(t.id),'end-follow'):iconBtn('task-menu','more',`更多 · ${t.title}`,idk(t.id),'task-more',17)}
    </div>`;
  }
  function group(title,icon,ts,kind='',clashes=new Set()){
    if(!ts.length)return '';
    const k=kind+'-'+icon,limit=kind==='project'||kind==='follow'?(S.visibleGroups[k]||60):ts.length;
    const more=limit<ts.length?button('more-rows','继续显示 '+Math.min(ts.length-limit,60)+' 条'+I('down',15),'','text-button more-rows',key('group',k)):'';
    return '<section class="task-group"><h3>'+I(icon,16)+e(title)+' <span>'+ts.length+'</span></h3>'+ts.slice(0,limit).map(t=>row(t,kind,clashes.has(t.id))).join('')+more+'</section>';
  }
  function overlaps(ts) {
    const conflicts=new Set();
    const minutes=x=>Number(x.slice(0,2))*60+Number(x.slice(3));
    const intervals=ts.filter(t=>t.start&&t.end).map(t=>{
      const offset=D.diff(t.date,S.date)*1440;
      const start=offset+minutes(t.start);let end=offset+minutes(t.end);
      if(end<start)end+=1440;return {id:t.id,start,end};
    });
    // Keep the earlier interval that ends last. All other overlapping
    // earlier intervals were already marked when the later one started.
    let furthest;
    for(const current of intervals.sort((a,b)=>a.start-b.start)){
      if(current.end<=current.start)continue;
      if(furthest&&current.start<furthest.end){conflicts.add(current.id);conflicts.add(furthest.id)}
      if(!furthest||current.end>furthest.end)furthest=current;
    }
    return conflicts;
  }
  function dayClashes(){
    const from=D.add(S.date,-1),through=D.add(S.date,1);
    return overlaps(S.data.tasks.filter(t=>t.date>=from&&t.date<=through));
  }
  function quick(){
    return `<form id="quick" class="quick" autocomplete="off">${iconBtn('new-task','plus','打开详细新建窗口','','q-plus',19)}
      <textarea rows="1" maxlength="4096" name="quickTitle" aria-label="快速添加事项" placeholder="添加事项…">
${e(S.draft)}</textarea>
      <button type="submit" class="submit-quick" title="添加" aria-label="添加">${I('plane',17)}</button></form>`;
  }
  function agenda(){
    const all=tasksAt(S.date),{done,total}=tally(all);
    const selected=all.filter(t=>S.filter==='active'?!t.done||t.follow:S.filter==='done'?t.done:true);
    const timed=selected.filter(t=>t.start).sort(sortTimed),flex=selected.filter(t=>!t.start);
    const today=D.today();
    const due=S.date===today?PhiFollow3.due(S.data,S.date):S.data.tasks.filter(t=>t.follow&&t.followDate===S.date);
    const pending=due.filter(t=>t.date!==S.date),isToday=S.date===today;
    return `<section class="agenda">
      <div class="agenda-head"><div><h2>${S.date===today?'今日事项':'当日事项'}</h2><span class="progress-label">${done} / ${total} ${all.some(unknownCompletion)?'已勾选':'完成'}</span></div>
      ${tab('filter',[['all','全部'],['active','需处理'],['done','已完成']],S.filter,'filters')}</div>
      ${H.modules.workspace.quickTools(S.date)}
      ${H.modules.plans.day(S.date)}
      ${H.modules.workspace.reminder(S.date)}
      ${pending.length&&S.filter!=='done'?button(isToday?'nav':'context4-follow',I('follow',16)+`<span>${pending.length} 项${isToday?'跟进已到期':'当天跟进'}</span><span class="nudge-title">${e(pending[0].title)}</span>${I('chevr',15)}`,isToday?'查看到期跟进':'查看当天跟进','nudge',isToday?key('nav','follow'):key('date',S.date)):''}
      ${group('定时安排','clock',timed,'',dayClashes())}${group('自由安排','list',flex)}
      ${selected.length?'':empty('check',total?'暂无符合条件的事项':'当天暂无事项',total?'切换筛选可查看其他事项。':'直接在下方输入标题，或新建定时安排。')}
      ${quick()}</section>`;
  }
  function miniCalendar(){
    const month=S.month,dates=D.grid(month);
    if(dates[35].slice(0,7)!==month.slice(0,7))dates.splice(35);
    const counts=new Map();
    for(const t of S.data.tasks)counts.set(t.date,(counts.get(t.date)||0)+1);
    return `<section class="card mini-calendar">
      <div class="card-head"><h2>${H.modules.workspace.monthTitle(month)}</h2><div class="hstack">${arrow('month',-1,'上个月')}${arrow('month',1,'下个月')}</div></div>
      <div class="cal-grid">${Array.from('一二三四五六日').map(d=>`<small>${d}</small>`).join('')}
      ${dates.map(x=>button('select-day',`<span>${+x.slice(-2)}</span>`,`${dayText(x,true)}，${counts.get(x)||0} 项`,cx('cal-d',x===D.today()&&'current',x===S.date&&'active',x.slice(0,7)!==month.slice(0,7)&&'dim',counts.get(x)&&'has'),key('date',x)+` aria-pressed="${x===S.date}"${!allowedDate(x)?' disabled':''}`)).join('')}</div>
    </section>`;
  }
  function records(){
    const d=S.data.daily[S.date]||{},m=D.monday(S.date),w=S.data.weekly[m]||{};
    const runGap=PhiRunGap.days(S.data,S.date);
    const weekTitle=m===D.monday(D.today())?'本周回顾':'该周回顾';
    return `<section class="card diary">
      <div class="card-head"><h2>每日记录</h2><div class="hstack">${H.modules.origin4?.link(d,'当日原文')||''}${iconBtn('review','edit','编辑每日记录',key('where','day'),'subtle-ic',16)}</div></div>
      <div class="week-range">${dayText(S.date,true)} · 星期${wd(S.date)}</div>
      <div class="log-item"><span>${I('sunrise',18)}起床</span>${button('review',`${e(d.wake||'未记')}${I('chevr',14)}`,'记录起床时间','log-value',key('where','day'))}</div>
      <div class="log-item"><span>${I('run',18)}跑步</span>${tab('run',[['yes','已跑'],['no','未跑'],['','未记']],d.run||'','runs')}</div>
      ${runGap?`<div class="record-run-days">未跑第 ${runGap} 天</div>`:''}
      <div class="log-item"><span>${I('leaf',17)}恢复日</span>${button('recovery','<span></span>','切换恢复日','flip',`role="switch" aria-checked="${!!d.recovery}"`)}</div>
      <div class="rate-line"><span>日评</span>${stars('day',d.rating,d.extra)}</div>
      ${d.note?button('review',e(d.note),'编辑当天小记','diary-text',key('where','day')):''}
      <div class="week-review">
        <div class="card-head"><h2>${weekTitle}</h2><div class="hstack">${H.modules.origin4?.link(w,'周记原文')||''}${iconBtn('review','edit','编辑'+weekTitle,key('where','week'),'subtle-ic',16)}</div></div>
        <div class="week-range link-row"><span>${PhiWork.dateRange(m,D.add(m,6))}</span>${button('nav','打开周记 '+I('chevr',14),'打开所选周的周记','week-shortcut',key('nav','week'))}</div>
        <div class="rate-line"><span>周评</span>${stars('week',w.rating,w.extra)}</div>
        ${w.note?button('review',e(w.note),'编辑周记','diary-text',key('where','week')):''}
      </div>
    </section>`;
  }
  function compactRecord(){
    const d=S.data.daily[S.date]||{},m=D.monday(S.date),w=S.data.weekly[m]||{};
    const runGap=PhiRunGap.days(S.data,S.date);
    const runLabel=runGap?`<span id="record-run-state">未跑</span><span id="record-run-days" class="record-run-days">第 ${runGap} 天</span>`:d.run==='yes'?'已跑':'跑步';
    const dayLink=H.modules.origin4?.link(d,'当日原文')||'',weekLink=H.modules.origin4?.link(w,'周记原文')||'';
    return `<div class="mini-log" aria-label="每日与每周记录">
      ${button('review',I(d.recovery?'leaf':'sunrise',16)+e(d.wake||(d.recovery?'恢复日':'起床')),'编辑每日记录','',key('where','day'))}
      ${button('run-cycle',I('run',16)+runLabel,'切换跑步记录',runGap?'record-run-cycle':'',runGap?' aria-describedby="record-run-state record-run-days"':'')}
      ${button('review',I('star',15)+(d.rating||d.extra?(d.rating||'')+(d.extra?'+':''):'日评'),'修改日评','',key('where','day'))}
      ${button('review',I('calendar',15)+(w.rating||w.extra?`周 ${w.rating||''}${w.extra?'+':''}`:'周评'),'修改周评','',key('where','week'))}
      ${dayLink||weekLink?`<div class="record-sources"><span>${weekLink?PhiWork.dateRange(m,D.add(m,6)):dayText(S.date,true)}</span><div class="hstack">${dayLink}${weekLink}</div></div>`:''}
    </div>`;
  }
  function todayView(){
    return `<div class="today-layout"><div class="day-panel">${hero()}${H.modules.context4?.months(S.date,'today')||''}${week()}${compactRecord()}${agenda()}</div><aside class="summary">${miniCalendar()}${records()}</aside></div>`;
  }
  function calendarView(){
    const index=new Map();
    for(const t of S.data.tasks){if(!index.has(t.date))index.set(t.date,[]);index.get(t.date).push(t)}
    const month=S.month,days=D.grid(month),weekLabels=Array.from('一二三四五六日');
    if(days[35].slice(0,7)!==month.slice(0,7))days.splice(35);
    const gaps=new Map();
    for(const dt of days){
      if(S.data.daily[dt]?.run!=='no')continue;
      const n=PhiRunGap.days(S.data,dt);
      if(n)gaps.set(dt,n);
    }
    const gapText=dt=>`未跑第 ${gaps.get(dt)} 天`;
    const l=D.labels(S.date,S.data.rules);
    const ts=tasksAt(S.date).sort(sortTimed),clashes=dayClashes();
    return `<div class="wide-page">
    ${head('日历','',button('timeline-open',I('calendar',16)+'计划时间线','','secondary'))}
    ${H.modules.workspace.calendarTools()}
    ${H.modules.context4?.months(month,'calendar')||''}
    <div class="cal-tools"><h2>${H.modules.workspace.monthTitle(month)}</h2><div>${arrow('cal-month',-1,'上个月')}${button('cal-now','今天','','secondary small')}${arrow('cal-month',1,'下个月')}</div></div>
    ${gaps.size?'<p class="c4-gap-key">「未」后的数字表示连续未跑步的天数。</p>':''}
    <section class="large-cal">
      ${weekLabels.map(d=>`<div class="col-week">周${d}</div>`).join('')}
      ${days.map(dt=>{
        const items=index.get(dt)||[],sel=S.date===dt,rate=S.data.daily[dt],gap=gaps.get(dt);
        const badge=gap?`<span class="c4-gap"><span class="c4-gap-long">${gapText(dt)}</span><span class="c4-gap-short">未${gap}</span></span>`:'';
        return button('cal-select',`<span class="cal-day-top"><b>${+dt.slice(-2)}</b>${rate?.rating||rate?.extra?`<em>★ ${rate.rating||''}${rate.extra?'+':''}</em>`:rate?.recovery?I('leaf',13):''}</span>
         <span class="cal-snips">${items.slice(0,2).map(t=>`<span class="snip c-${t.color||'none'}">${e(t.title)}</span>`).join('')}${items.length>2?`<small>+${items.length-2}</small>`:''}</span>
         <span class="cal-total">${items.length?`${items.length} 项`:rate?.extra||rate?.rating?`★${rate.rating||''}${rate.extra?'+':''}`:rate?.recovery?'休':''}</span>${badge}`,`${dayText(dt,true)}，${items.length} 项`,cx('day-block',dt===D.today()&&'current',dt.slice(0,7)!==month.slice(0,7)&&'dim',sel&&'sel'),key('date',dt)+` aria-pressed="${sel}"${gap?' aria-description="'+gapText(dt)+'"':''}${!allowedDate(dt)?' disabled':''}`);
      }).join('')}
    </section>
    <div class="cal-chosen"><div><h2>${dayText(S.date,true)} · 星期${wd(S.date)}</h2>
      ${gaps.has(S.date)?`<p class="c4-gap-detail">${I('run',15)}${gapText(S.date)}</p>`:''}
      ${button('rules',e([l.term,l.project,l.phase].filter(Boolean).join(' · ')||'调整所选日')+I('edit',13),'调整所选日','p3-selected-rules')}</div><div class="jump-tools">${button('nav','查看整周','','secondary small',key('nav','week'))}${button('view-stats','本月统计','','secondary small',key('kind','month'))}${button('select-day','进入当天 '+I('arrow',15),'','subtle',key('date',S.date))}</div></div>
    ${ts.map(t=>row(t,'',clashes.has(t.id))).join('')||empty('calendarPlus','尚未安排','','new-task','添加事项')}</div>`;
  }
  // Dedicated period, project, follow-up and reference modules own their views.
  const buckets=new WeakMap();
  const otherRow=([a,id,type,t])=>button(a,'<small>'+e(type)+'</small><span>'+e(t)+'</span>'+I('chevr',17),'','search-item',idk(id));
  function moreMatches(b){
    const panel=$('#matches'),group=buckets.get(panel);if(!group)return;
    const {ts,other}=group,tasks=b.dataset.type==='tasks';
    const list=tasks?ts:other,kind=tasks?'searchLimit':'otherLimit',start=S[kind]||100;
    const mount=$(tasks?'.task-group':'.other-rows',panel);
    const last=mount.lastElementChild;
    const part=list.slice(start,start+100);
    mount.insertAdjacentHTML('beforeend',part.map(t=>tasks?row(t,'result'):otherRow(t)).join(''));
    S[kind]=start+part.length;
    if(S[kind]>=list.length)b.remove();
    if(tasks)$('h3 span',mount).textContent=String(S[kind]);
    const total=ts.length+other.length,count=Math.min(S.searchLimit,ts.length)+Math.min(S.otherLimit,other.length);
    $('.match-count',panel).textContent='找到 '+total+' 条结果'+(count<total?'，当前已显示 '+count+' 条':'');
    const next=last?.nextElementSibling;
    if(next){
      const area=$('.sheet-body',$('#overlay'));
      const startY=$('.finder',area).getBoundingClientRect().bottom;
      area.scrollTop+=next.getBoundingClientRect().top-startY-9;
      const focus=tasks?$('.task-main',next):next;
      focus.focus({preventScroll:true});
    }
  }
  function searchResults(q){
    const clean=q.trim().normalize('NFKC').toLocaleLowerCase(),parts=clean.split(/\s+/).filter(Boolean);
    if(!clean)return `<div class="search-prompt"><p>按标题、标记、备注、项目、日期或执行方式查找。</p><div class="suggest">${['待跟进','人机协作',D.today(),'已完成'].map(x=>button('query',e(x),'','secondary small',key('value',x))).join('')}</div></div>`;
    const hit=text=>{const s=text.normalize('NFKC').toLocaleLowerCase();return parts.every(t=>s.includes(t));};
    const matches=new Set(PhiFind3.search(S.data,clean,{kind:'task'}).map(hit=>hit.id));
    const ts=S.data.tasks.filter(t=>matches.has(t.id)).sort((a,b)=>b.date.localeCompare(a.date));
    const ps=S.data.projects.filter(p=>hit(fkey(p,['name','description','goal'])+' '+Object.values(p.stages||{}).map(s=>s.name).join(' ')+' '+Object.values(p.milestones||{}).map(m=>m.title).join(' ')));
    const rs=S.data.refs.filter(PhiLibrary3.matcher(clean,S.data));
    const days=Object.entries(S.data.daily).map(([dt,r])=>[dt,r,'日评']).concat(Object.entries(S.data.weekly).map(([dt,r])=>[dt,r,'周评'])).filter(([dt,r,label])=>hit(`${dt} ${r.note||''} ${label}`)).sort((a,b)=>b[0].localeCompare(a[0]));
    const other=[...ps.map(p=>['project',p.id,'项目',p.name]),...rs.map(r=>['read-ref',r.id,'资料',r.title]),...days.map(([d,r,k])=>[k==='日评'?'day-result':'week-result',d,d+' '+k,r.note||starText(r)||k])];
    const n=ts.length+other.length,limit=S.searchLimit||100,otherLimit=S.otherLimit||100;
    if(!n)return empty('search','没有找到相关内容','试试缩短关键词或使用日期。');
    const panel=$('#matches');if(panel)buckets.set(panel,{ts,other});
    const rows=other.slice(0,otherLimit).map(otherRow).join('');
    const more=ts.length>limit?button('more-results','显示更多事项 '+I('down',15),'','text-button more-rows',key('type','tasks')):'';
    const moreOther=other.length>otherLimit?button('more-results','显示更多其他结果 '+I('down',15),'','text-button more-rows',key('type','other')):'';
    return `<p class="match-count">找到 ${n} 条结果${more||moreOther?`，当前已显示 ${Math.min(limit,ts.length)+Math.min(otherLimit,other.length)} 条`:''}</p>${group('事项','today',ts.slice(0,limit),'result')}${more}<div class="other-rows">${rows}</div>${moreOther}`;
  }
  function markup(){
    const view={today:todayView,week:H.weekView,stats:H.statsView,calendar:calendarView,follow:H.modules.follow3.view,projects:H.modules.plans.view,library:H.modules.library3.view}[S.view];
    return `${sidebar()}<section class="workspace">${toolbar()}<div id="cloud-line" class="warning-line" aria-live="polite" hidden></div>
    <main id="main" tabindex="-1" aria-label="${nav.find(([v])=>v===S.view)?.[1]||'日程'}">${view()}</main></section>
    <nav class="bottom-nav" aria-label="移动端分区">${nav.map(navItem).join('')}</nav>`;
  }
  Object.assign(H,{row,group,dot,markup,switcher,storeLabel,storeIcon,searchResults,moreMatches,modeSymbol,overlaps,timeSpan});
})();
