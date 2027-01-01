(function(){
  'use strict';
  const D=globalThis.PhiDate;
  const lower='1901-01-01',upper='2199-12-31';
  const pad=n=>String(n).padStart(2,'0');
  const asShort=d=>`${+d.slice(5,7)}/${+d.slice(8)}`;
  const clamp=d=>d<lower?lower:d>upper?upper:d;
  const dateRange=(a,b)=>`${a.slice(0,4)} 年 ${asShort(a)} – ${a.slice(0,4)===b.slice(0,4)?'':b.slice(0,4)+' 年 '}${asShort(b)}`;
  const keys=['planned','completed','scheduled','effort'];
  const titles={planned:'安排事项',completed:'完成事项',scheduled:'计划时长',effort:'本人用时'};
  const units={planned:'项',completed:'项',scheduled:'分钟',effort:'分钟'};
  function period(iso,kind='week',offset=0){
    if(!D.isDate(iso)||!['week','month'].includes(kind)||!Number.isInteger(offset))throw new RangeError('日期或周期无效');
    const monthly=kind==='month';
    const start=monthly?D.month(iso.slice(0,7)+'-01',offset):D.add(D.monday(iso),offset*7);
    const end=monthly?D.add(D.month(start,1),-1):D.add(start,6);
    const dates=Array.from({length:D.diff(end,start)+1},(_,i)=>D.add(start,i));
    return {kind,start,end,dates,valid:end>=lower&&start<=upper,
      label:monthly?`${start.slice(0,4)} 年 ${+start.slice(5,7)} 月`:dateRange(start,end)};
  }
  function completion(t){
    if(!t.done)return {date:'',source:'none'};
    if(D.isDate(t.completedOn))return {date:t.completedOn,source:'explicit'};
    if(t.completedAt){
      if(D.isDate(t.completedAt))return {date:t.completedAt,source:'timestamp'};
      const d=new Date(t.completedAt);
      if(!Number.isNaN(+d))return {date:`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,source:'timestamp'};
    }
    // An imported check mark records status only. The plan date is not a completion date.
    if(t.origin)return {date:'',source:'unknown'};
    return {date:t.date,source:'planned'};
  }
  const blankDay=date=>({date,planned:[],completed:[],scheduled:[],effort:[]});
  const minOfDay=str=>Number(str.slice(0,2))*60+Number(str.slice(-2));
  const sum=(entries,get)=>entries.reduce((total,item)=>total+get(item),0);
  const checkedMaps=new WeakSet();
  function index(state,project='',basis='actual'){
    const map=new Map(), seen=new Set();
    const checked=basis==='checked';
    if(checked)checkedMaps.add(map);
    const projects=new Set(state.projects.map(p=>p.id));
    function on(day){
      if(!map.has(day))map.set(day,blankDay(day));
      return map.get(day);
    }
    for(const t of state.tasks){
      if(seen.has(t.id))continue;
      seen.add(t.id);
      if(project!==''){
        if(project===null?projects.has(t.project):t.project!==project)continue;
      }
      on(t.date).planned.push({task:t,date:t.date});
      const finished=checked&&t.done?{date:t.date,source:'checked'}:completion(t);
      if(finished.date)on(finished.date).completed.push({task:t,...finished});
      if(t.start&&t.end){
        const a=minOfDay(t.start),b=minOfDay(t.end);
        if(a!==b){
          const until=b<a?1440:b;
          on(t.date).scheduled.push({task:t,date:t.date,from:a,to:until,minutes:until-a});
          if(b<a&&b>0){
            const next=D.add(t.date,1);
            on(next).scheduled.push({task:t,date:next,from:0,to:b,minutes:b});
          }
        }
      }
      for(const [day,minutes] of Object.entries(t.workLog||{})){
        if(Number.isSafeInteger(minutes)&&minutes>=0&&D.isDate(day))on(day).effort.push({task:t,date:day,minutes});
      }
    }
    return map;
  }
  function totals(one){
    const intervals=one.scheduled.slice().sort((a,b)=>a.from-b.from||b.to-a.to);
    let scheduled=0, cursor=0;
    for(const slot of intervals){
      scheduled+=Math.max(0,slot.to-Math.max(cursor,slot.from));
      cursor=Math.max(cursor,slot.to);
    }
    return {
      planned:one.planned.length,completed:one.completed.length,
      unknownCompletion:sum(one.planned,({task})=>task.origin&&completion(task).source==='unknown'?1:0),
      scheduled:intervals.length?scheduled:null,
      effort:one.effort.length?sum(one.effort,x=>x.minutes):null,
      overlap:sum(intervals,x=>x.minutes)-scheduled
    };
  }
  // A row in the time views represents one recorded day, not a second copy of the task.
  function summarize(byDay,p,limit=p.dates.length){
    const dates=p.dates.slice(0,Math.max(0,limit));
    const days=dates.map(d=>{const entries=byDay.get(d)||blankDay(d);return {date:d,entries,...totals(entries)};});
    const entries=Object.fromEntries(keys.map(k=>[k,days.flatMap(d=>d.entries[k])]));
    const result={...p,dates,days,entries,through:dates.at(-1)||'',overlap:sum(days,d=>d.overlap)};
    for(const k of keys)result[k]=(!entries[k].length&&(k==='scheduled'||k==='effort'))?null:sum(days,d=>d[k]??0);
    result.loggedDays=days.filter(d=>d.effort!==null).length;
    result.timeRows=entries.effort.length;
    result.estimated=entries.completed.filter(x=>x.source==='planned').length;
    result.doneInPlan=entries.planned.filter(x=>x.task.done).length;
    result.completionBasis=checkedMaps.has(byDay)?'checked':'actual';
    result.unknownCompletion=sum(days,d=>d.unknownCompletion);
    result.withSlots=entries.planned.filter(({task:t})=>t.start&&t.end&&t.start!==t.end).length;
    result.needsFollow=entries.planned.filter(x=>x.task.follow).length;
    result.hasData=keys.some(k=>entries[k].length);
    result.overday=days.some(d=>d.effort>1440);
    return result;
  }
  function comparison(map,p,k,today=D.today()){
    const before=period(p.start,p.kind,-1);
    if(!p.valid||!before.valid||before.start<lower||p.start<lower||p.end>upper)return null;
    const actualCompletion=k==='completed'&&!checkedMaps.has(map);
    const actual=actualCompletion||k==='effort';
    if(actual&&today<p.start)return null;
    // Today may be incomplete. Align by the same number of finished civil days.
    const matched=actual&&p.start<=today&&today<=p.end;
    const days=matched?Math.min(D.diff(today,p.start),before.dates.length):undefined;
    if(days===0)return null;
    const a=summarize(map,p,days),b=summarize(map,before,days);
    const uncertain=actualCompletion&&[a,b].some(s=>s.unknownCompletion>0&&s.completed===0);
    const valid=!uncertain&&a[k]!==null&&b[k]!==null&&a.hasData&&b.hasData;
    const delta=valid?a[k]-b[k]:null;
    return {matched,days,a,b,delta,percent:valid&&b[k]!==0?100*delta/b[k]:null};
  }
  function history(map,p,n){
    return Array.from({length:n},(_,i)=>period(p.start,p.kind,i-n+1)).filter(r=>r.valid)
      .map(r=>summarize(map,r));
  }
  function span(minutes,compact=false){
    if(minutes==null)return '未记录';
    if(minutes===0)return compact?'0m':'0 分钟';
    const a=Math.floor(minutes/60),b=minutes%60;
    return [a?`${a}${compact?'h':' 小时'}`:'',b?`${b}${compact?'m':' 分钟'}`:''].filter(Boolean).join(compact?'':' ');
  }
  const clock=n=>`${pad(Math.floor(n/60))}:${pad(n%60)}`;
  const text=(metric,value,compact=false)=>value==null?'未记录':units[metric]==='项'?`${value}${compact?'':' 项'}`:span(value,compact);
  globalThis.PhiWork=Object.freeze({keys,titles,units,period,index,completion,summarize,history,comparison,dateRange,span,clock,text,clamp,lower,upper});
})();
