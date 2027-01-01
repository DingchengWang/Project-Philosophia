// Review periods use local calendar dates. A week has one Monday key, even
// when its seven dates fall in two different months, terms or years.
(() => {
  'use strict';
  const D=globalThis.PhiDate, lo='1901-01-01', hi='2199-12-31';
  const inRange=d=>D.isDate(d)&&d>=lo&&d<=hi;
  const clip=d=>d<lo?lo:d>hi?hi:d;
  const kinds=['day','week','month','term','year'];
  function period(state,kind,date){
    if(kind==='week'&&date==='1900-12-31')date=lo;
    if(!inRange(date)||!kinds.includes(kind))return null;
    let start=date,end=date,key=date,label=date,prev='',next='';
    if(kind==='term'){
      const rows=state.rules?.term||[],row=D.activeRule(rows,date);
      if(!row||row.boundary&&!row.label)return null;
      const starts=[...new Set(rows.map(r=>r.from))].sort();
      start=row.from;
      const i=starts.indexOf(start);
      const terms=starts.filter(s=>{const r=D.activeRule(rows,s);return !r?.boundary||r.label});
      prev=terms.filter(s=>s<start).at(-1)||'';
      next=terms.find(s=>s>start)||'';
      const today=D.today();
      end=starts[i+1]?D.add(starts[i+1],-1):clip(today>date?today:date);
      key='term-'+start;
      label=row.label.trim()||'学期 '+start;
    }else{
      if(kind==='week'){
        key=D.monday(date);
        start=clip(key);
        end=clip(D.add(key,6));
        label=start+' 至 '+end;
      }
      if(kind==='month'||kind==='year'){
        const month=kind==='month',part=date.slice(0,month?7:4);
        start=part+(month?'-01':'-01-01');
        end=D.add(D.month(start,month?1:12),-1);
        key=kind+'-'+part;
        label=date.slice(0,4)+' 年'+(month?' '+Number(date.slice(5,7))+' 月':'');
      }
      if(start>lo)prev=clip(kind==='month'?D.month(start,-1):kind==='year'?D.month(start,-12):D.add(start,kind==='week'?-7:-1));
      if(end<hi)next=D.add(end,1);
    }
    return {kind,start,end,key,label,prev,next};
  }

  // Count only explicit entries. A cleared rating is 0 in the editors and
  // has no numeric value here. Extra stars never change either average.
  function summarize(state,p){
    const start=clip(p.start),end=clip(p.end),days=D.diff(end,start)+1;
    const blank=()=>({bins:[0,0,0,0,0],n:0,mean:null,extra:0,notes:0});
    const daily=blank(),weekly=blank(),run={yes:0,no:0,missing:days},wake=[];
    let recovery=0;
    function count(s,r){
      const n=r.rating;
      if(Number.isInteger(n)&&n>=1&&n<=5){s.bins[n-1]++;s.n++;}
      if(r.extra===true)s.extra++;
      if(r.note?.trim())s.notes++;
    }
    for(const iso of Object.keys(state.daily||{})){
      if(iso<start||iso>end)continue;
      const r=state.daily[iso];
      count(daily,r);
      if(r.run==='yes'||r.run==='no'){run[r.run]++;run.missing--;}
      if(r.wake)wake.push([iso,r.wake]);
      if(r.recovery===true)recovery++;
    }
    wake.sort(([a],[b])=>a<b?-1:a>b?1:0);
    if(p.kind==='week'){
      const r=state.weekly?.[D.monday(start)];
      if(r)count(weekly,r);
    }else{
      for(const iso of Object.keys(state.weekly||{})){
        if(iso>=start&&iso<=end)count(weekly,state.weekly[iso]);
      }
    }
    for(const s of [daily,weekly])if(s.n)s.mean=s.bins.reduce((t,v,i)=>t+v*(i+1),0)/s.n;
    return {days,daily,weekly,run,wake,recovery};
  }

  // Bound both DOM size and aggregation cost for long open-ended terms.
  // Partial months keep their clipped dates and their own denominators.
  function months(state,p,offset=0){
    const first=p.start.slice(0,7)+'-01',size=12;
    const length=(+p.end.slice(0,4)- +first.slice(0,4))*12+(+p.end.slice(5,7)- +first.slice(5,7))+1;
    const at=Number.isInteger(offset)?Math.max(0,Math.min(Math.floor((length-1)/size)*size,offset)):0;
    const rows=[];
    for(let i=at;i<Math.min(at+size,length);i++){
      const m=period(state,'month',D.month(first,i));
      const start=m.start<p.start?p.start:m.start,end=m.end>p.end?p.end:m.end;
      rows.push({start,end,partial:start!==m.start||end!==m.end,...summarize(state,{start,end,kind:'month'})});
    }
    return {rows,at,size,length};
  }

  function history(state,query='',kind=''){
    const fold=s=>s.normalize('NFKC').toLowerCase();
    const q=fold(query.trim()),day=D.isDate(q),rows=[];
    function add(key,{kind:k,start,end,label='',note='',goals=''}){
      if(kind&&kind!=='all'&&kind!==k)return;
      if(!note.trim()&&!goals.trim())return;
      if(q&&!(day&&start<=q&&q<=end)&&![start,end,label,note,goals].some(s=>fold(s).includes(q)))return;
      rows.push({kind:k,start,end,key,label,note,goals});
    }
    for(const [k,map,label] of [['day',state.daily,'日记'],['week',state.weekly,'周记']]){
      for(const [start,{note}] of Object.entries(map||{})){
        if(note?.trim())add(start,{kind:k,start,end:k==='day'?start:D.add(start,6),label,note});
      }
    }
    for(const [key,r] of Object.entries(state.reflections||{}))add(key,r);
    return rows.sort((a,b)=>b.start.localeCompare(a.start)||a.end.localeCompare(b.end)||a.key.localeCompare(b.key));
  }

  // A term review is a snapshot. Later edits to calendar rules must not
  // invalidate existing writing or silently move it to another term.
  function validate(state){
    if(!Object.hasOwn(state,'reflections'))return state;
    const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
    const reject=()=>{throw new Error('回顾记录的周期、日期或内容无效。');};
    if(!record(state.reflections))reject();
    const fields=['kind','start','end','label','note','goals'];
    for(const [key,r] of Object.entries(state.reflections)){
      if(!record(r)||Object.keys(r).length!==fields.length||!fields.every(k=>Object.hasOwn(r,k)&&typeof r[k]==='string'))reject();
      if(!inRange(r.start)||!inRange(r.end)||r.end<r.start||!r.label.trim()||r.label.length>1000||
        r.note.length>180000||r.goals.length>180000||(!r.note.trim()&&!r.goals.trim()))reject();
      if(r.kind==='term'){
        if(key!=='term-'+r.start)reject();
      }else{
        if(!['year','month'].includes(r.kind))reject();
        const p=period(state,r.kind,r.start);
        if(p.key!==key||p.start!==r.start||p.end!==r.end)reject();
      }
    }
    return state;
  }

  globalThis.PhiReflection=Object.freeze({period,summarize,history,months,validate});
})();
