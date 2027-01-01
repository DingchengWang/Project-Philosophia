(() => {
  'use strict';
  const H=globalThis.Phi,R=globalThis.PhiReflection;
  const {D,S,e,I,button,iconBtn,key,$}=H;
  const tabs=[['day','日'],['week','周'],['month','月'],['term','学期'],['year','年']];
  const names={day:'日记',week:'周记',month:'月度回顾',term:'学期回顾',year:'年度回顾'};
  const longKind=k=>['month','term','year'].includes(k);
  const stamp=(kind,date)=>key('kind',kind)+key('date',date);
  const jump=(k,d,text,cls='',label='')=>button('reflection-open',text,label,cls,stamp(k,d));
  const interval=p=>p.start===p.end?p.start:p.start+' 至 '+p.end;
  const mean=s=>s.n?s.mean.toFixed(1)+' ★':'未评';
  function running(r,date){
    if(r.run==='yes')return {text:'已跑',tile:'已跑',level:4};
    if(r.run!=='no')return {text:'未记',tile:'—',level:0};
    const days=globalThis.PhiRunGap?.days(S.data,date);
    return {text:days?'未跑第 '+days+' 天':'未跑',tile:days||'未跑',level:1};
  }
  const score=r=>(r.rating?r.rating+' 星':'未评')+(r.extra?' · 额外星':'');
  const hasText=s=>!!s?.trim();
  const linked=(map,id)=>map&&Object.hasOwn(map,id)?map[id]:null;
  const record=p=>linked(p.kind==='day'?S.data.daily:p.kind==='week'?S.data.weekly:S.data.reflections,p.key);
  const original=row=>row?.origin?H.modules.origin4?.link(row,'查看原文')||'':'';

  function archiveNav(p){
    const months=Object.keys(S.data.sources||{}).sort().reverse();
    if(!months.length)return '';
    const choices=[];
    let year;
    for(const month of months){
      if(year!==month.slice(0,4)){
        year=month.slice(0,4);
        choices.push([year,year+' 年 · 全年']);
      }
      choices.push([month,H.currentMonth(month)]);
    }
    const month=p?.kind==='month'?p.start.slice(0,7):'';
    const source=!p||months.includes(month)?H.modules.origin4?.entry(month||undefined)||'':'';
    return `<div class="rf-archive">
      <select id="rf-archive" aria-label="跳到有原文的年份或月份">
        <option value="" selected disabled>选择历史年月</option>${H.options(choices,'')}
      </select>${source}</div>`;
  }

  function picker(kind,date,p){
    const opts={year:['number',date.slice(0,4),'min="1901" max="2199" step="1"'],
      month:['month',date.slice(0,7),'min="1901-01" max="2199-12"']};
    const [type,value,attrs]=opts[kind]||['date',date,H.dateAttrs];
    const label=kind==='month'?'选择月份':kind==='year'?'选择年份':'选择日期';
    const input='<input id="rf-date" aria-label="'+label+'" type="'+type+'" value="'+value+'" '+attrs+'>';
    const rows=kind==='term'?[...new Map(S.data.rules.term.filter(r=>!r.boundary||r.label).map(r=>[r.from,r])).values()].sort((a,b)=>b.from.localeCompare(a.from)):[];
    const terms=rows.length?'<select aria-label="选择学期" id="rf-term">'+H.options([
      ...(!p?[['','选择已有学期']]:[]),...rows.map(r=>[r.from,r.from+' · '+(r.label||'未命名学期')])],p?.start||'')+'</select>':'';
    const heading=p?(kind==='day'?H.dayText(date,true)+' · 周'+H.wd(date):p.label):'选择学期';
    const arrow=(id,icon,name,target)=>iconBtn('reflection-shift',icon,name,stamp(kind,target)+(target?'':' disabled'),'rf-'+id);
    return `<div class="rf-period">
      <div class="rf-nav">${arrow('prev','chevl','上一期',p?.prev||'')}
        ${button('reflection-picker','<strong>'+e(heading)+'</strong>'+I('down',16),'切换日期或周期 · '+heading,'rf-title',' aria-expanded="false" aria-controls="rf-picker"')}
      ${arrow('next','chevr','下一期',p?.next||'')}</div>
      <div id="rf-picker" hidden>${terms}<div class="rf-choose">${input}${button('reflection-pick','打开','','subtle')}${jump(kind,D.today(),'回到本期','text-button')}</div></div>
      ${p&&longKind(kind)?'<p>'+interval(p)+(p.start>D.today()?' · 未来':p.end>=D.today()?' · 进行中':'')+'</p>':''}
    </div>`;
  }

  function summary(p){
    const {daily:a,weekly:b,run,wake,recovery,days}=R.summarize(S.data,p);
    const item=(name,value,detail,icon)=>`<div><span>${I(icon,15)} ${name}</span><b>${value}</b><small>${detail}</small></div>`;
    const block=(s,k,unit)=>item(k,mean(s),'已评 '+s.n+' '+unit+' · 额外星 '+s.extra,'star');
    const info=p.kind==='term'?'学期从一条学期规则的生效日算到下一条规则生效的前一天。未设下一条时，统计到今天或更晚的所选日。单日调整不切分学期。':'';
    const clipping=p.kind==='week'&&(p.start!==p.key||p.end!==D.add(p.key,6));
    return `<section class="rf-summary" aria-label="个人记录统计">
      <div class="rf-metrics">${block(a,'日评均值','天')}${block(b,'周评均值','周')}
        ${item('跑步',run.yes+run.no?run.yes+' 天已跑':'未记录','未跑 '+run.no+' 天 · 未记 '+run.missing+' 天','run')}
        ${item('起床时间',wake.length?wake.length+' 天有记录':'未记录','恢复日标记 '+recovery+' 天','sunrise')}</div>
      <div class="rf-foot"><span>共 ${days} 天${p.end>D.today()?(p.start>D.today()?'（未来）':'（含未来日期）'):''} · 日记 ${a.notes} 篇 · 周记 ${b.notes} 篇</span>
       <details><summary>统计说明</summary><p>日期含首尾，按本地日历统计，整期包括未来日期。未记的天数含尚未填写的未来日期。恢复日（Recovery）只数已标记的日期。日评和周评各自只平均已选的 1–5 星，额外星单列。</p>
       <p>每周从周一到周日，周评和周记按周一归入对应月份、学期和年份。日记和每日记录按当天归属。${clipping?'本周仅显示 1901 至 2199 年内的日记录，周记仍按原周一保存。':''}${info}</p></details></div>
    </section>`;
  }

  function entry(p){
    const long=longKind(p.kind);
    const row=record(p)||{};
    const has=long?hasText(row.note)||hasText(row.goals):hasText(row.note)||row.rating||row.extra||row.run||row.wake||row.recovery;
    const title=names[p.kind];
    const note=(s,empty)=>hasText(s)?'<p class="rf-prose">'+e(s)+'</p>':'<p class="rf-muted">'+empty+'</p>';
    const changed=long&&row.start&&(row.label!==p.label||row.end!==p.end);
    const daily=p.kind==='day'?`<div class="rf-day-meta"><span>起床 ${e(row.wake||'未记')}</span><span>跑步 · ${running(row,p.start).text}</span><span>恢复日 · ${row.recovery?'已标记':'未标记'}</span></div>`:'';
    const toggle=long&&has?button('reflection-read','阅读全文 '+I('arrow',14),'','text-button',key('key',p.key)):'';
    return `<section class="rf-entry"><div class="rf-header"><h3>${title}${long?'':'<span>'+score(row)+'</span>'}</h3>
      <div class="rf-actions">${original(row)}${button('reflection-edit',I('write',15)+(has?'编辑':'写'+title),'编辑'+title,'subtle small',stamp(p.kind,p.start)+key('end',p.end))}</div></div>
      ${daily}${changed?'<p class="rf-hint">原回顾 · '+e(row.label)+' · '+interval(row)+'。从本页编辑将更新到当前范围。</p>':''}
      ${long?'<div class="rf-writing"><div><h4>回顾</h4>'+note(row.note,'还没有写回顾。')+'</div><div><h4>目标</h4>'+note(row.goals,'还没有写目标。')+'</div></div>'+toggle:note(row.note,'还没有写'+title+'。')}
    </section>`;
  }

  function dailyList(p){
    const days=Array.from({length:D.diff(p.end,p.start)+1},(_,i)=>D.add(p.start,i));
    return '<section class="rf-block"><h3>逐日记录</h3>'+days.map(d=>{
      const r=S.data.daily[d]||{};
      const date=H.shortDate(d)+' 周'+H.wd(d);
      const note=[r.recovery?'恢复日':'',hasText(r.note)?'有日记':''].filter(Boolean).join(' · ');
      const run=(r.run==='no'?'':'跑步 · ')+running(r,d).text;
      return jump('day',d,`<span><b>${date}</b><small>${note}</small></span><span>${score(r)}</span><span>${e(r.wake||'未记')} 起床<br>${run}</span>${I('chevr',14)}`,'rf-line rf-daily');
    }).join('')+'</section>';
  }

  function calendar(p,metric='rating'){
    const choices=[['rating','日评'],['run','跑步'],['wake','起床'],['recovery','恢复日'],['note','日记']];
    const keyName=choices.find(x=>x[0]===metric)?.[1]||'日评';
    const days=D.grid(p.start).filter(d=>d<=D.add(D.monday(p.end),6));
    const tiles=days.map(d=>{
      if(d<p.start||d>p.end)return '<span></span>';
      const r=S.data.daily[d]||{};
      const run=metric==='run'&&running(r,d);
      const values={
        rating:[r.rating||r.extra?(r.rating||'—')+(r.extra?'⁺':''):'—',r.rating||0,score(r)],
        run:run&&[run.tile,run.level,run.text],
        wake:[r.wake||'—',r.wake?2:0,r.wake||'未记'],
        recovery:[r.recovery?'恢复':'—',r.recovery?3:0,r.recovery?'已标记':'未标记'],
        note:[hasText(r.note)?'有':'—',hasText(r.note)?3:0,hasText(r.note)?'有日记':'未写']
      };
      const [text,level,desc]=values[metric]||values.rating;
      return jump('day',d,'<small>'+Number(d.slice(-2))+'</small><b>'+e(text)+'</b>','rf-cell rf-l'+level+(d===D.today()?' rf-today':''),H.dayText(d,true)+' · '+keyName+' · '+desc);
    }).join('');
    const weeks=days.filter((_,i)=>i%7===0).map(d=>{
      const r=S.data.weekly[d]||{},end=D.add(d,6);
      const label=H.shortDate(d)+'–'+H.shortDate(end);
      return jump('week',d<'1901-01-01'?'1901-01-01':d,'<span><b>'+label+'</b><small>'+(d<p.start?'周一在上月':hasText(r.note)?'有周记':'')+'</small></span><span>'+score(r)+'</span>'+I('chevr',14),'rf-line rf-week');
    }).join('');
    const explanation=metric==='rating'?'数字是日评星数，⁺ 表示独立的额外星。':metric==='recovery'?'只显示标为恢复日的日期。':'';
    return `<section class="rf-block" id="rf-calendar"><div class="rf-header"><h3>每日分布</h3>
      <select id="rf-metric" aria-label="选择每日指标">${H.options(choices,metric)}</select></div>
      ${metric==='run'?'<p class="rf-hint">每格上方是日期，下方数字表示当天是连续未跑的第几天。</p>':''}
      <div class="rf-grid">${Array.from('一二三四五六日',s=>'<span>'+s+'</span>').join('')}${tiles}</div>
      <p class="rf-hint">${explanation}「—」表示未记录或未标记。点日期查看当天。</p></section>
      <section class="rf-block"><h3>本月涉及的周</h3><p class="rf-hint">跨月周可在两个月查看，统计只计入周一所在月。</p>${weeks}</section>`;
  }

  function trends(p,offset=0,mode='stars'){
    const logs=mode==='logs';
    const {rows,at,size,length}=R.months(S.data,p,offset);
    const table=rows.map(row=>{
      const {daily:d,weekly:w,run,start,end}=row;
      const range=row.partial?H.shortDate(start)+'–'+H.shortDate(end):'';
      const month='<span><b>'+start.slice(0,7)+'</b><small>'+range+'</small></span>';
      if(logs){
        const clocks=row.wake.map(pair=>pair[1]).sort();
        const times=!clocks.length?'未记':clocks[0]===clocks.at(-1)?clocks[0]:clocks[0]+'–'+clocks.at(-1);
        const label=interval(row)+'，起床 '+times+'，已记 '+clocks.length+' 天，恢复日标记 '+row.recovery+' 天，日记 '+d.notes+' 篇，打开完整月份';
        return jump('month',start,month+'<span>'+e(times)+'<small>'+clocks.length+' 天</small></span><span>'+row.recovery+' 天</span><span>'+d.notes+' 篇</span>'+I('chevr',14),'rf-line rf-trend rf-logs',label);
      }
      const runText=run.yes+run.no?run.yes+'/'+(run.yes+run.no):'—';
      const bar=d.n?`<svg aria-hidden="true" viewBox="0 0 100 6" preserveAspectRatio="none"><rect width="100" height="6" rx="3"/><rect width="${d.mean*20}" height="6" rx="3"/></svg>`:'';
      const label=interval(row)+'，日评 '+mean(d)+'，已评 '+d.n+' 天，周评 '+mean(w)+'，已评 '+w.n+' 周，已跑 '+run.yes+' 天，未跑 '+run.no+' 天，未记 '+run.missing+' 天，打开完整月份';
      return jump('month',start,`${month}
        <span>${mean(d)}<small>${d.n} 天</small>${bar}</span><span>${mean(w)}<small>${w.n} 周</small></span><span>${runText}</span>${I('chevr',14)}`,'rf-line rf-trend',label);
    }).join('');
    const page=(by,text,blocked)=>button('reflection-months',text,'','text-button',key('offset',at+by)+(blocked?' disabled':''));
    const explanation=logs?'起床时间显示已记录的最早和最晚钟点。恢复日只数标记，日记只数有正文的日期。':'横条按日评均值显示，满格为 5 星。跑步显示已跑天数 / 有记录的天数，未记显示「—」。';
    const labels=logs?['起床时间','恢复日','日记']:['日评','周评','跑步'];
    return `<section class="rf-block rf-trends"${key('offset',at)}><div class="rf-header">
      <h3 tabindex="-1">逐月趋势</h3><select id="rf-mode" aria-label="选择逐月指标">${H.options([['stars','自评与跑步'],['logs','作息与日记']],mode)}</select></div>
      <p class="rf-hint">${explanation}${p.kind==='term'?'首尾月只统计学期内日期。':''}点行打开完整月份。</p>
      <div class="rf-trend rf-headings${logs?' rf-logs':''}"><span>月份</span>${labels.map(x=>'<span>'+x+'</span>').join('')}</div>
      ${table}${length>size?'<div class="rf-header">'+page(-size,'前 12 个月',!at)+'<span>'+(at+1)+'–'+(at+rows.length)+' / '+length+'</span>'+page(size,'后 12 个月',at+size>=length)+'</div>':''}</section>`;
  }

  function home(kind='month',date=S.date,focus='',origin=''){
    if(!S.data||!H.allowedDate(date)||!Object.hasOwn(names,kind))return;
    if(S.view==='stats'&&S.statsSource==='demo')return H.toast('示例趋势只读，请先返回本机记录。');
    const p=R.period(S.data,kind,date),term=kind==='term';
    let body;
    if(!p){
      const first=S.data.rules.term.filter(r=>!r.boundary||r.label).map(r=>r.from).sort()[0];
      body=`<section class="rf-block"><h3>所选日期没有学期规则</h3>
        <p class="rf-hint">在「周次与计数」中设置学期名称和生效日期后，就可以按学期回顾。</p>
        <div class="rf-header">${first?jump('term',first,'查看首个学期','text-button'):''}${button('reflection-rules','设置学期','','subtle',key('date',date))}</div></section>`;
    }else{
      const details=kind==='month'?calendar(p):kind==='week'?dailyList(p):kind==='day'?
        '<div class="rf-header">'+jump('week',date,'查看所在周 '+I('arrow',14),'text-button')+button('reflection-day','打开当日日程','','secondary',key('date',date))+'</div>':trends(p);
      body=`${term?'<p class="rf-hint">按学期规则的生效日期划分。'+(p.next||p.end<D.today()?'统计至 '+p.end+'。':'未设下一期，暂计到今天或更晚的所选日。')+'</p>':''}
        ${kind==='day'?'':summary(p)}${entry(p)}${details}`;
    }
    H.sheet('reflection','个人回顾',`<div class="rf-home" data-p3="reflection"${stamp(kind,date)}>
      <div class="rf-tools"><div role="group" aria-label="回顾周期">${H.tab('reflection-kind',tabs,kind,'rf-tabs')}</div>
      ${button('reflection-history',I('search',15)+'历史','搜索回顾历史','text-button',stamp(kind,date))}</div>
      ${picker(kind,date,p)}${kind==='month'||kind==='year'?archiveNav(p):''}${body}${origin}</div>`,{cls:'reflection-sheet',focus,back:origin?'reflection-history':''});
  }

  function results(query,kind,limit){
    const all=R.history(S.data,query,kind);
    const rows=all.slice(0,limit).map(r=>{
      const text=[r.note,r.goals].filter(hasText).join(' · ');
      const topic=longKind(r.kind)?r.label:names[r.kind];
      const attrs=stamp(r.kind,r.start)+key('key',r.key);
      const row=record(r);
      const run=r.kind==='day'&&row?.run==='no'?' · <span class="rf-gap">'+running(row,r.start).text+'</span>':'';
      const open=button('reflection-read',`<span><b>${e(topic)}</b><small>${interval(r)}${run}</small>
          <span class="rf-excerpt">${e(text.slice(0,140))}</span></span>${I('chevr',14)}`,'','rf-line rf-result',attrs);
      const link=original(row);
      return link?`<div class="rf-sourced" role="group" aria-label="${e(interval(r))} ${e(topic)}">${open}${link}</div>`:open;
    }).join('');
    return `<p role="status" class="rf-hint">${all.length?'共 '+all.length+' 篇 · 按开始日期倒序':'没有找到符合条件的文字记录。'}</p>${rows}
      ${limit<all.length?button('reflection-more','显示更多','','text-button',key('limit',limit+30)):''}`;
  }

  function history({kind='month',date=S.date,query='',filter='',limit=30}={}){
    const options=[['','全部周期'],...tabs.map(([id])=>[id,names[id]])];
    H.sheet('reflection-history','回顾历史',`<div class="rf-history" data-p3="reflection"${stamp(kind,date)}>
      ${archiveNav()}
      <div class="rf-search"><input id="rf-query" aria-label="搜索回顾和目标" type="search" maxlength="500" placeholder="搜索回顾和目标" autocomplete="off" value="${e(query)}">
      <select id="rf-filter" aria-label="筛选回顾周期">${H.options(options,filter)}</select></div>
      <p class="rf-hint">搜索日记、周记、回顾和目标。输入完整日期（YYYY-MM-DD）也能找到涵盖当天的记录。</p>
      <div id="rf-results"${key('limit',limit)}>${results(query,filter,Number(limit))}</div></div>`,{cls:'reflection-sheet',back:'reflection-return',focus:'#rf-query'});
  }

  function historyState(){
    const panel=$('.rf-history');
    if(!panel)return;
    return {...panel.dataset,query:$('#rf-query').value,filter:$('#rf-filter').value,limit:$('#rf-results').dataset.limit};
  }
  function historyOrigin(){
    const source=historyState();
    return source?`<span hidden class="rf-origin"${stamp(source.kind,source.date)+
      key('query',source.query)+key('filter',source.filter)+key('limit',source.limit)}></span>`:'';
  }
  function originBack(){
    const state=historyState();
    if(state)return ()=>history(state);
    const panel=$('.rf-home');
    if(!panel)return;
    const {kind,date}=panel.dataset, origin=$('.rf-origin',panel)?.outerHTML||'';
    return ()=>home(kind,date,'',origin);
  }

  function read(id,kind,date){
    const origin=historyOrigin(),homeState=$('.rf-home')?.dataset,search=$('#find3-search-form');
    if(kind==='day'||kind==='week')return home(kind,date==='1900-12-31'?'1901-01-01':date,'',origin);
    const r=linked(S.data.reflections,id);
    if(!r)return H.formError('这篇回顾已不存在，请重新打开历史。');
    const active=R.period(S.data,r.kind,r.start);
    const anchor=r.kind==='term'&&!active?.next&&R.period(S.data,'term',r.end)?.key===id?r.end:r.start;
    const stats=active?.key===id?jump(r.kind,anchor,'查看当前统计','secondary'):'';
    const back=origin?'reflection-history':search?'reflection-search':homeState?'reflection-return':'reflection-history';
    const fields=search?.elements;
    const returnTo=search?key('query',fields.q.value)+key('filter',fields.kind.value)+key('from',fields.from.value)+key('to',fields.to.value):'';
    const controls=stats+button('reflection-write',I('edit',15)+'编辑','','primary',key('key',id));
    const body=`<article class="rf-read"${stamp(homeState?.kind||r.kind,homeState?.date||anchor)+returnTo}>${origin}
       <h3>${e(r.label)}</h3><p class="rf-hint">${interval(r)}</p>
       <h4>回顾</h4><p class="rf-prose">${e(r.note||'未填写')}</p>
       <h4>目标</h4><p class="rf-prose">${e(r.goals||'未填写')}</p>
       ${button('reflection-delete',I('trash',15)+'删除这篇回顾','','text-button destructive',key('key',id))}</article>`;
    H.sheet('reflection-read',names[r.kind],body,{cls:'reflection-sheet',footer:controls,back});
  }

  function capture(form){
    const {kind,start,end,label,key:id}=form.dataset;
    const active=document.activeElement?.name||form.dataset.lastField;
    const fields=['note','goals'].map(name=>{
      const el=form.elements[name];
      return {name,active:name===active,from:el.selectionStart,to:el.selectionEnd,
        direction:el.selectionDirection,scroll:el.scrollTop};
    });
    return {kind,start,end,label,key:id,fields};
  }
  function restored(form,meta){
    for(const field of meta?.fields||[]){
      if(!['note','goals'].includes(field.name))continue;
      const el=form.elements[field.name];
      if(field.active)el.focus({preventScroll:true});
      el.setSelectionRange(field.from,field.to,field.direction);
      el.scrollTop=field.scroll;
    }
  }
  function editor(p){
    if(!p||!longKind(p.kind))return;
    const {kind,start,end,label,key:id}=p;
    const row=linked(S.data.reflections,id);
    const data=key('kind',kind)+key('start',start)+key('end',end)+key('label',label)+key('key',id)+' data-p3="reflection"';
    const fields=H.area('回顾','note',row?.note,'maxlength="180000" placeholder="这段时间有哪些值得记下的事？"',8)+
      H.area('目标','goals',row?.goals,'maxlength="180000" placeholder="接下来想做什么？"',5);
    H.sheet('reflection-edit',names[kind],'<p class="rf-hint">'+interval(p)+'</p>'+fields,
      {form:'reflection-edit-form',data,context:label,save:'保存回顾',focus:'[name=note]',cls:'reflection-sheet'});
    $('#reflection-edit-form').addEventListener('focusin',ev=>{
      if(ev.target.tagName==='TEXTAREA')ev.currentTarget.dataset.lastField=ev.target.name;
    });
  }
  function submit(form){
    const {kind,start,end,label,key:id}=capture(form);
    const note=form.elements.note.value,goals=form.elements.goals.value;
    if(!hasText(note)&&!hasText(goals))return H.formError('请至少填写回顾或目标。删除已有记录请在阅读全文时选择删除。');
    const row={kind,start,end,label,note,goals};
    try{R.validate({reflections:{[id]:row}});}catch{return H.formError('请检查周期、日期和文字长度。');}
    return H.change('已保存'+names[kind],data=>{(data.reflections??={})[id]=row;});
  }

  function refreshHistory(limit=30){
    const query=$('#rf-query').value,filter=$('#rf-filter').value;
    $('#rf-results').dataset.limit=String(limit);
    $('#rf-results').innerHTML=results(query,filter,limit);
  }
  function event(ev){
    const el=ev.target;
    if(el.id==='rf-query'&&ev.type==='input'||el.id==='rf-filter'&&ev.type==='change')return refreshHistory();
    if(ev.type!=='change')return;
    if(el.id==='rf-archive'&&el.value){
      const year=el.value.length===4;
      const origin=historyOrigin()||$('.rf-home .rf-origin')?.outerHTML||'';
      return home(year?'year':'month',el.value+(year?'-01-01':'-01'),'.rf-title',origin);
    }
    if(el.id==='rf-term'&&el.value)return home('term',el.value);
    if(el.id==='rf-mode'){
      const {kind,date}=el.closest('.rf-home').dataset;
      const box=el.closest('.rf-trends');
      box.outerHTML=trends(R.period(S.data,kind,date),Number(box.dataset.offset),el.value);
      $('#rf-mode').focus({preventScroll:true});
    }
    if(el.id==='rf-metric'){
      const p=R.period(S.data,'month',el.closest('.rf-home').dataset.date);
      const grid=$('#rf-calendar');
      const wrap=document.createElement('div');
      wrap.innerHTML=calendar(p,el.value);
      grid.replaceWith(wrap.firstElementChild);
      $('#rf-metric').focus({preventScroll:true});
    }
  }

  function action(a,b){
    const {kind,date,key:id,value}=b.dataset;
    const here=$('.rf-home')?.dataset;
    switch(a){
      case 'reflection-open':return home(kind||'month',date||S.date);
      case 'reflection-shift':return home(kind,date,b.classList.contains('rf-prev')?'.rf-prev:not(:disabled)':'.rf-next:not(:disabled)');
      case 'reflection-kind':return home(value,here.date,'.rf-tabs .active');
      case 'reflection-picker':{
        const box=$('#rf-picker');
        box.hidden=!box.hidden;
        b.setAttribute('aria-expanded',String(!box.hidden));
        if(!box.hidden)($('#rf-term')||$('#rf-date')).focus();
        break;
      }
      case 'reflection-pick':{
        const inp=$('#rf-date');
        const iso=inp.value+(here.kind==='month'?'-01':here.kind==='year'?'-01-01':'');
        if(!inp.checkValidity()||!H.allowedDate(iso))return H.formError('请在 1901 至 2199 年内选择有效日期。');
        return home(here.kind,iso,'.rf-title');
      }
      case 'reflection-rules':return H.rulesForm('future',date);
      case 'reflection-day':return H.goDate(date);
      case 'reflection-edit':{
        if(!longKind(kind))return H.review(kind,date);
        return editor(R.period(S.data,kind,here.date));
      }
      case 'reflection-read':return read(id,kind,date);
      case 'reflection-write':{
        const row=linked(S.data.reflections,id);
        if(row)return editor({...row,key:id});
        return H.formError('这篇回顾已不存在。');
      }
      case 'reflection-delete':{
        if(!linked(S.data.reflections,id)||!confirm('删除这篇回顾和目标？每日记录和周记会保留。'))return;
        return H.change('已删除回顾',data=>{delete data.reflections[id];});
      }
      case 'reflection-months':{
        const p=R.period(S.data,here.kind,here.date);
        $('.rf-trends').outerHTML=trends(p,Number(b.dataset.offset),$('#rf-mode').value);
        $('.rf-trends h3').focus();
        break;
      }
      case 'reflection-history':{
        const ctx=$('.rf-origin')?.dataset||$('.rf-read')?.dataset;
        return history(ctx||{kind,date});
      }
      case 'reflection-search':{
        const {query,filter,from,to}=$('.rf-read').dataset;
        return H.modules.find3.home(query,{kind:filter,from,to});
      }
      case 'reflection-return':{
        const target=$('.rf-history,.rf-read').dataset;
        return home(target.kind,target.date);
      }
      case 'reflection-more':{
        const last=$('#rf-results').querySelectorAll('.rf-result').length;
        refreshHistory(Number(b.dataset.limit));
        $('#rf-results').querySelectorAll('.rf-result')[last]?.focus();
        break;
      }
    }
  }
  H.modules.reflection={home,action,event,submit,capture,reopen:editor,restored,originBack,validate:R.validate};
})();
