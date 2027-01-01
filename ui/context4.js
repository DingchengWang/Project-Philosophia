(() => {
  'use strict';
  const H=globalThis.Phi, {S,button,key,e}=H;

  // Prefer a day with an editable record. The first line of a source may
  // instead describe the whole month or begin in a neighbouring week.
  function firstDays(sources){
    const found=new Map();
    function visit(date,row){
      const month=row?.origin?.month;
      if(!month || !date.startsWith(month+'-') || (found.has(month) && found.get(month)<=date))return;
      found.set(month,date);
    }
    for(const t of S.data.tasks)visit(t.date,t);
    for(const [date,row] of Object.entries(S.data.daily))visit(date,row);
    for(const [month,source] of Object.entries(sources)){
      if(!found.has(month))found.set(month,source.first?.startsWith(month+'-')?source.first:month+'-01');
    }
    return found;
  }

  function months(iso,view='workspace'){
    const sources=S.data.sources||{}, keys=Object.keys(sources).sort();
    if(!keys.length)return '';
    const active=iso.slice(0,7), first=firstDays(sources);
    const jump=view==='today'?'select-day':view==='calendar'?'cal-select':'context4-month';
    let year='';
    const labels=keys.map(month=>{
      const y=month.slice(0,4);
      const heading=y===year?'':`<span>${e(y)} 年</span>`;
      year=y;
      const selected=month===active, date=selected?iso:first.get(month);
      const label=view==='today'?'打开'+H.dayText(date,true):'查看'+H.currentMonth(month);
      return heading+button(jump,Number(month.slice(5))+' 月',label,
        selected?'active':'',key('date',date)+` aria-pressed="${selected}"`);
    }).join('');
    const link=H.modules.origin4?.entry(Object.hasOwn(sources,active)?active:undefined)||'';
    return `<nav class="c4-sources" aria-label="历史月份"><div class="c4-months">${labels}</div>${link}</nav>`;
  }
  function action(name,b){
    if(name==='context4-month' && H.setDate(b.dataset.date))return H.go('calendar');
    if(name==='context4-follow')H.modules.find3.home('',{kind:'task',dateField:'followDate',date:b.dataset.date,follow:true});
  }
  H.modules.context4={months,action};
})();
