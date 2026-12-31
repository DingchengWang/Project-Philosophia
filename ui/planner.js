(function(){
  'use strict';
  const H=Phi;
  const {D,I,S,nav,sizes,modes,e,cx,$,key,button,iconBtn,tab,dateParts,wd,dayText,shortDate,daysOfWeek,fullShort,allowedDate,find,proj,tasksAt,followups,dueFollow,stars,starText,empty,head,currentMonth,idk,fkey,tally,displayMode,sortTimed,countNames,mark}=H;
  const arrow=(a,d,label,n=16)=>iconBtn(a,d<0?'chevl':'chevr',label,key('delta',d),'',n);
  const dot=c=>`<i class="dot c-${c||'none'}"></i>`;
  const navItem=([id,name])=>button('nav',I(id,20)+`<span>${name}</span>`+(id==='follow'&&followups().length?`<b>${followups().length}</b>`:''),'',cx('navitem',S.view===id&&!S.project&&'selected'),key('nav',id)+(S.view===id&&!S.project?' aria-current="page"':''));
  const switcher=()=>`<div class="device-picker" role="group" aria-label="预览设备">${sizes.map(([device,name])=>button('device',I(device,16)+`<span>${name}</span>`,`${name} 预览`,device===S.device?'active':'',key('device',device)+` aria-pressed="${device===S.device}"`)).join('')}</div>`;
  const storeLabel=()=>H.cloudLabel();
  const storeIcon=()=>H.cloudIcon();
  function sidebar(){
    return `<aside class="rail">
      <div class="wordmark"><img src="./assets/brand.svg" alt="" width="38" height="38"><strong lang="el">Φιλοσοφία</strong></div>
      <nav aria-label="主要分区">${nav.map(navItem).join('')}</nav>
      <div class="rail-projects"><div class="rail-head"><span>我的项目</span>${iconBtn('new-project','plus','新建项目','','',16)}</div>
      ${S.data.projects.map(p=>button('project',dot(p.color)+`<span>${e(p.name)}</span>`+`<small>${S.data.tasks.filter(t=>t.project===p.id&&!t.done).length||''}</small>`,'',`rail-p ${S.project===p.id?'selected':''}`,idk(p.id))).join('')||'<span class="tiny-hint">点击 + 创建第一个项目</span>'}</div>
      <div class="rail-foot">
      ${button('status',I('sync',18)+(S.memory?'如何配对':'同步与设备'),'','tool')}${button('settings',I('settings',18)+'设置与备份','','tool')}
      ${button('tour','<i></i>同步测试 <span>v0.3.1 '+I('info',13)+'</span>','使用说明','version')}</div>
    </aside>`;
  }
  function toolbar(){
    return `<div class="toolbar">
      <div class="mobile-brand"><img src="./assets/brand.svg" width="28" height="28" alt=""><span lang="el">Φιλοσοφία</span></div>
      ${button('search',I('search',17)+'<span>搜索事项、项目或资料</span><kbd>⌘ K</kbd>','搜索','search-bar')}
      <div class="tools">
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
    return `<span class="symbols">${t.urgency?`<b class="bang" aria-label="紧急 ${t.urgency} 级">${'!'.repeat(t.urgency)}</b>`:''}${t.originalMark?`<b class="original-mark" title="${e(H.legendName(t.originalMark==='⭕'?'circle':'cross'))}">${e(t.originalMark)}</b>`:''}${t.done?`<b class="tiny-done" title="已完成">${I('check',12)}</b>`:''}${t.follow?`<b class="return" title="待跟进">↩︎</b>`:''}${sym?`<b class="mode" title="${label}" aria-label="${label}">${sym}</b>`:''}</span>`;
  }
  const timeSpan=t=>t.start?`${t.start}${t.end?' – '+(t.end<t.start?'次日 ':'')+t.end:''}`:'';
  function row(t,kind='',clash=false){
    const p=proj(t.project),tag=p?`<span class="project-tag">${dot(p.color)}${e(p.name)}</span>`:'';
    let sub=[];
    if(kind==='follow')sub.push(t.followDate?`${t.followDate<D.today()?'已过期 · ':t.followDate===D.today()?'今天 · ':''}${fullShort(t.followDate)} 跟进`:'跟进日待定');
    if(kind==='project'||kind==='follow'||kind==='result')sub.push(`${fullShort(t.date)}${t.start?' '+timeSpan(t):''}`);
    if(t.end&&!t.start)sub.push(`${t.end} 结束`);
    if(t.due)sub.push(`${t.due.slice(0,4)!==t.date.slice(0,4)?fullShort(t.due):shortDate(t.due)} ${t.due.slice(11)} 截止`);
    if(kind===''&&t.followDate&&t.follow)sub.push(`${t.followDate.slice(0,4)!==t.date.slice(0,4)?fullShort(t.followDate):shortDate(t.followDate)} 跟进`);
    if(clash)sub.push('时段重叠');
    if(t.workLog&&Object.keys(t.workLog).length){
      const allMinutes=Object.values(t.workLog).reduce((a,b)=>a+b,0);
      sub.push((Object.keys(t.workLog).length>1?'累计投入 ':'投入 ')+PhiWork.span(allMinutes));
    }
    const time=t.start&&!kind?`<span class="row-time"><b>${e(t.start)}</b>${t.end?`<small>${t.end<t.start?'次日 ':''}${e(t.end)}</small>`:''}</span>`:'';
    return `<div class="${cx('task',t.done&&'done',!!time&&'timed',!!kind&&'is-detail')}" data-task="${e(t.id)}">
      ${button('toggle',t.done?I('check',14):'',(t.done?'标为未完成 · ':'完成 · ')+t.title,'tick',idk(t.id)+` aria-pressed="${!!t.done}"`)}
      ${button('edit-task',`${time}<span class="task-copy"><span class="task-line">${mark(t.title,t.color)}${modeSymbol(t)}</span>${sub.length?`<small class="row-meta ${clash||kind==='follow'&&t.followDate&&t.followDate<D.today()?'urgent':''}">${sub.map(e).join('　·　')}</small>`:''}</span>${tag}`,`编辑 ${t.title}`,'task-main',idk(t.id)+(S.data.settings.legend?.[t.color]?key('label',H.legendName(t.color)):''))}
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
    for(let i=0;i<intervals.length;i++)for(let j=0;j<i;j++){
      const a=intervals[i],b=intervals[j];
      if(Math.min(a.end,b.end)>Math.max(a.start,b.start)){conflicts.add(a.id);conflicts.add(b.id);}
    }
    return conflicts;
  }
  const dayClashes=()=>overlaps(S.data.tasks.filter(t=>Math.abs(D.diff(t.date,S.date))<=1));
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
    const pending=followups().filter(t=>t.date!==S.date&&t.followDate&&(t.followDate===S.date||(S.date===D.today()&&t.followDate<S.date)));
    return `<section class="agenda">
      <div class="agenda-head"><div><h2>${S.date===D.today()?'今日事项':'当日事项'}</h2><span class="progress-label">${done} / ${total} 完成</span></div>
      ${tab('filter',[['all','全部'],['active','需处理'],['done','已完成']],S.filter,'filters')}</div>
      ${pending.length&&S.filter!=='done'?button('nav',I('follow',16)+`<span>${pending.length} 项${S.date>D.today()?'计划跟进':'跟进已到期'}</span><span class="nudge-title">${e(pending[0].title)}</span>${I('chevr',15)}`,'查看到期跟进','nudge',key('nav','follow')):''}
      ${group('定时安排','clock',timed,'',dayClashes())}${group('自由安排','list',flex)}
      ${selected.length?'':empty('check',total?'暂无符合条件的事项':'这一天还没有安排',total?'切换筛选可查看其他事项。':'直接在下方输入标题，或新建定时安排。')}
      ${quick()}</section>`;
  }
  function miniCalendar(){
    const month=S.month,dates=D.grid(month);
    if(dates[35].slice(0,7)!==month.slice(0,7))dates.splice(35);
    const counts=new Map();
    for(const t of S.data.tasks)counts.set(t.date,(counts.get(t.date)||0)+1);
    return `<section class="card mini-calendar">
      <div class="card-head"><h2>${currentMonth(month)}</h2><div class="hstack">${arrow('month',-1,'上个月')}${arrow('month',1,'下个月')}</div></div>
      <div class="cal-grid">${Array.from('一二三四五六日').map(d=>`<small>${d}</small>`).join('')}
      ${dates.map(x=>button('select-day',`<span>${+x.slice(-2)}</span>`,`${dayText(x,true)}，${counts.get(x)||0} 项`,cx('cal-d',x===D.today()&&'current',x===S.date&&'active',x.slice(0,7)!==month.slice(0,7)&&'dim',counts.get(x)&&'has'),key('date',x)+` aria-pressed="${x===S.date}"${!allowedDate(x)?' disabled':''}`)).join('')}</div>
    </section>`;
  }
  function records(){
    const d=S.data.daily[S.date]||{},m=D.monday(S.date),w=S.data.weekly[m]||{};
    return `<section class="card diary">
      <div class="card-head"><h2>每日记录</h2>${iconBtn('review','edit','编辑每日记录',key('where','day'),'subtle-ic',16)}</div>
      <div class="log-item"><span>${I('sunrise',18)}起床</span>${button('review',`${e(d.wake||'未记')}${I('chevr',14)}`,'记录起床时间','log-value',key('where','day'))}</div>
      <div class="log-item"><span>${I('run',18)}跑步</span>${tab('run',[['yes','已跑'],['no','未跑'],['','未记']],d.run||'','runs')}</div>
      <div class="log-item"><span>${I('leaf',17)}恢复日</span>${button('recovery','<span></span>','切换恢复日','flip',`role="switch" aria-checked="${!!d.recovery}"`)}</div>
      <div class="rate-line"><span>日评</span>${stars('day',d.rating,d.extra)}</div>
      ${d.note?button('review',e(d.note),'编辑当天小记','diary-text',key('where','day')):''}
      <div class="week-review">
        <div class="card-head"><h2>本周回顾</h2>${iconBtn('review','edit','编辑本周回顾',key('where','week'),'subtle-ic',16)}</div>
        <div class="week-range link-row">${shortDate(m)} – ${shortDate(D.add(m,6))}${button('nav','打开周记 '+I('chevr',14),'打开本周周记','week-shortcut',key('nav','week'))}</div>
        <div class="rate-line"><span>周评</span>${stars('week',w.rating,w.extra)}</div>
        ${w.note?button('review',e(w.note),'编辑本周小记','diary-text',key('where','week')):''}
      </div>
    </section>`;
  }
  function compactRecord(){
    const d=S.data.daily[S.date]||{},w=S.data.weekly[D.monday(S.date)]||{};
    return `<div class="mini-log" aria-label="每日与每周记录">
      ${button('review',I(d.recovery?'leaf':'sunrise',16)+e(d.wake||(d.recovery?'恢复日':'起床')),'编辑每日记录','',key('where','day'))}
      ${button('run-cycle',I('run',16)+({yes:'已跑',no:'未跑'}[d.run]||'跑步'),'切换跑步记录')}
      ${button('review',I('star',15)+(d.rating||d.extra?(d.rating||'')+(d.extra?'+':''):'日评'),'修改日评','',key('where','day'))}
      ${button('review',I('calendar',15)+(w.rating||w.extra?`周 ${w.rating||''}${w.extra?'+':''}`:'周评'),'修改周评','',key('where','week'))}
    </div>`;
  }
  function todayView(){
    return `<div class="today-layout"><div class="day-panel">${hero()}${week()}${compactRecord()}${agenda()}</div><aside class="summary">${miniCalendar()}${records()}</aside></div>`;
  }
  function calendarView(){
    const index=new Map();
    for(const t of S.data.tasks){if(!index.has(t.date))index.set(t.date,[]);index.get(t.date).push(t)}
    const month=S.month,days=D.grid(month),weekLabels=Array.from('一二三四五六日');
    if(days[35].slice(0,7)!==month.slice(0,7))days.splice(35);
    const l=D.labels(S.date,S.data.rules);
    const ts=tasksAt(S.date).sort(sortTimed),clashes=dayClashes();
    return `<div class="wide-page">
    ${head('日历','',button('rules',I('settings',16)+'周次与计数','','secondary'))}
    <div class="cal-tools"><h2>${currentMonth(month)}</h2><div>${arrow('cal-month',-1,'上个月')}${button('cal-now','今天','','secondary small')}${arrow('cal-month',1,'下个月')}</div></div>
    <section class="large-cal">
      ${weekLabels.map(d=>`<div class="col-week">周${d}</div>`).join('')}
      ${days.map(dt=>{
        const items=index.get(dt)||[],sel=S.date===dt,rate=S.data.daily[dt];
        return button('cal-select',`<span class="cal-day-top"><b>${+dt.slice(-2)}</b>${rate?.rating||rate?.extra?`<em>★ ${rate.rating||''}${rate.extra?'+':''}</em>`:rate?.recovery?I('leaf',13):''}</span>
         <span class="cal-snips">${items.slice(0,2).map(t=>`<span class="snip c-${t.color||'none'}">${e(t.title)}</span>`).join('')}${items.length>2?`<small>+${items.length-2}</small>`:''}</span>
         <span class="cal-total">${items.length?`${items.length} 项`:rate?.extra||rate?.rating?`★${rate.rating||''}${rate.extra?'+':''}`:rate?.recovery?'休':''}</span>`,`${dayText(dt,true)}，${items.length} 项`,cx('day-block',dt===D.today()&&'current',dt.slice(0,7)!==month.slice(0,7)&&'dim',sel&&'sel'),key('date',dt)+` aria-pressed="${sel}"${!allowedDate(dt)?' disabled':''}`);
      }).join('')}
    </section>
    <div class="cal-chosen"><div><h2>${dayText(S.date)} · 星期${wd(S.date)}</h2><small>${[l.term,l.project,l.phase].map(e).filter(Boolean).join(' · ')}</small></div><div class="jump-tools">${button('nav','查看整周','','secondary small',key('nav','week'))}${button('view-stats','本月统计','','secondary small',key('kind','month'))}${button('select-day','进入当天 '+I('arrow',15),'','subtle',key('date',S.date))}</div></div>
    ${ts.map(t=>row(t,'',clashes.has(t.id))).join('')||empty('calendarPlus','尚未安排','','new-task','添加事项')}</div>`;
  }
  function followView(){
    const all=followups(),today=D.today();
    const by=[['due','已到期',all.filter(t=>t.followDate&&t.followDate<=today)],['next','即将跟进',all.filter(t=>t.followDate&&t.followDate>today)],['later','日期待定',all.filter(t=>!t.followDate)]];
    return `<div class="wide-page">${head('跟进',`共 ${all.length} 项，完成本次工作后仍可继续跟进。`)}
      ${tab('follow-filter',[['all','全部'],...by.map(([k,label])=>[k,label])],S.followFilter,'wrap-seg')}
      <div class="follow-list">${by.filter(([k])=>S.followFilter==='all'||S.followFilter===k).map(([k,title,items])=>group(title,k==='due'?'flag':k==='next'?'calendar':'hour',items,'follow')).join('')||empty('done','暂无待跟进的事项','编辑事项并启用「后续跟进」，它会出现在这里。')}</div></div>`;
  }
  function projectsView(){
    const p=proj(S.project);
    if(p){
      const items=S.data.tasks.filter(t=>t.project===p.id).sort((a,b)=>a.date.localeCompare(b.date)||sortTimed(a,b));
      return `<div class="wide-page">${button('nav',I('back',16)+'全部项目','','crumb',key('nav','projects'))}
      ${head(p.name,p.description||'',button('edit-project',I('edit',16)+'编辑项目','','secondary',idk(p.id)))}
      <div class="toolrow">${button('new-task',I('plus',16)+'项目事项','','primary',key('project',p.id))}</div>
      ${group('需处理','list',items.filter(t=>!t.done||t.follow),'project')}${group('已完成，无需跟进','done',items.filter(t=>t.done&&!t.follow),'project')}
      ${items.length?'':empty('projects','还没有项目事项')}</div>`;
    }
    return `<div class="wide-page">${head('项目','按项目回看不同日期的事项。',button('new-project',I('plus',17)+'新建项目','','primary'))}
      <div class="tile-grid">${S.data.projects.map(p=>{
        const a=S.data.tasks.filter(t=>t.project===p.id),{total,done}=tally(a);
        return button('project',`<span class="tile-top"><span class="tile-ic c-${p.color||'none'}">${I('folder',24)}</span>${I('chevr',18)}</span>
        <strong>${e(p.name)}</strong><span class="description">${e(p.description||'暂无描述')}</span><progress value="${done}" max="${total||1}"></progress><span class="tile-foot"><span>完成 ${done} / ${total}</span><span>跟进 ${a.filter(t=>t.follow).length}</span></span>`,p.name,'tile',idk(p.id));
      }).join('')}</div>${S.data.projects.length?'':empty('projects','创建第一个项目')}
      <div class="rule-link">${I('calendar',21)}<span><strong>长期计划</strong><small>学期周、项目周、阶段与每日计数</small></span>${button('rules','调整规则','','secondary small')}</div>
    </div>`;
  }
  function libraryView(){
    const categories=['全部',...new Set(S.data.refs.map(r=>r.category).filter(x=>x&&x!=='全部'))];
    const refs=S.data.refs.filter(r=>S.refFilter==='全部'||r.category===S.refFilter).sort((a,b)=>Number(b.starred||0)-Number(a.starred||0)||(b.updated||'').localeCompare(a.updated||''));
    return `<div class="wide-page">${head('资料库','长期资料只保留一份，各月共用。',button('new-ref',I('plus',17)+'新建资料','','primary'))}
      ${tab('ref-filter',categories.map(t=>[t,t]),S.refFilter,'wrap-seg')}
      <div class="tile-grid">${refs.map(r=>`<article class="tile doc-tile">
        ${iconBtn('pin','pin',r.starred?'取消置顶':'置顶资料',idk(r.id),r.starred?'pinned':'')}
        ${button('read-ref',`<span class="category">${e(r.category)}</span><strong>${e(r.title||'无标题')}</strong><span class="description">${e(r.body)}</span><small>${e(r.updated?.slice(0,10)||'')}</small>`,r.title,'doc-open',idk(r.id))}
      </article>`).join('')}</div>${refs.length?'':empty('library','暂无资料','课程说明、年度目标和常用清单都可以放在这里。')}</div>`;
  }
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
    const ts=S.data.tasks.filter(t=>hit(fkey(t,['title','note','date','due','followDate'])+' '+fkey(proj(t.project)||{},['name'])+' '+[displayMode(t.mode).join(' '),t.done?'已完成 ✅':'未完成',t.follow?'待跟进 ↩︎':'',shortDate(t.date),t.urgency?'紧急 '+'❗'.repeat(t.urgency):'',H.legendName(t.color),t.originalMark?H.legendName(t.originalMark==='⭕'?'circle':'cross'):''].join(' '))).sort((a,b)=>b.date.localeCompare(a.date));
    const ps=S.data.projects.filter(p=>hit(fkey(p,['name','description'])));
    const rs=S.data.refs.filter(r=>hit(fkey(r,['category','title','body'])));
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
    const view={today:todayView,week:H.weekView,stats:H.statsView,calendar:calendarView,follow:followView,projects:projectsView,library:libraryView}[S.view];
    return `${sidebar()}<section class="workspace">${toolbar()}<div id="cloud-line" class="warning-line" aria-live="polite" hidden></div>
    <main id="main" tabindex="-1" aria-label="${nav.find(([v])=>v===S.view)?.[1]||'日程'}">${view()}</main></section>
    <nav class="bottom-nav" aria-label="移动端分区">${nav.map(navItem).join('')}</nav>`;
  }
  Object.assign(H,{row,group,dot,markup,switcher,storeLabel,storeIcon,searchResults,moreMatches,modeSymbol,overlaps,timeSpan});
})();
