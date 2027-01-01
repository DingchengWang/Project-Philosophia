(function(){
  'use strict';
  const H=Phi,{S,D,I,e,button,key,idk,dayText}=H,M=H.modules;
  const small=(a,ic,label,attrs='')=>button(a,I(ic,15)+`<span>${e(label)}</span>`,label,'p3-short',attrs);
  function home(){
    const rows=[
      ['catalog-open','list','分类与模板','设置分类、常用属性和可复用事项'],
      ['repeat-home','repeat','重复安排','预览排期、跳过一次或调整后续安排'],
      ['timeline-open','calendar','计划时间线','管理周次、阶段、倒计时和例外日'],
      ['find3-home','search','筛选与批量修改','按分类、状态、项目或时间查找'],
      ['workspace-projects','folder','项目与里程碑','确定目标、阶段和下一步'],
      ['workspace-follow','follow','跟进与截止','查看进展、待办和过期事项'],
      ['reflection-open','star','记录回顾','按月、学期或年回看评分与生活记录'],
      ['workspace-stats','stats','工作量统计','比较周与月，区分安排和实际投入'],
      ['files-home','clip','附件库','复用、预览或下载加密文件'],
      ['archive3-open','download','备份与归档','离线阅读、验证和恢复加密备份']
    ];
    const months=Object.keys(S.data.sources||{}).sort();
    const history=months.length?'<section class="p4-history"><div><b>历史日程</b><span>查看日历或对照当月原文</span></div>'+
      H.modules.context4.months(S.date)+'</section>':'';
    H.sheet('workspace','计划工具',`${history}<div class="p3-map">${rows.map(([a,ic,name,desc])=>
      button(a,`${I(ic,20)}<span><b>${name}</b><small>${desc}</small></span>${I('chevr',14)}`,'','p3-tool')).join('')}</div>`,
      {cls:'p3-tool-sheet',context:dayText(S.date,true)+' · 周'+H.wd(S.date),
        footer:S.memory?'':'<a href="./?demo=3" target="_blank" rel="noopener noreferrer" class="p3-examples">在新窗口试用独立示例 '+I('rightup',15)+'</a>'});
  }
  function quickTools(dt){
    return `<div class="p3-quick">${M.catalog.home()}
      <div class="p3-links">${small('repeat-from-date','repeat','重复',key('date',dt))}
      ${small('find3-home','list','批量',key('date',dt)+key('kind','task'))}</div></div>`;
  }
  function monthTitle(month){
    return button('workspace-month',H.currentMonth(month)+I('down',14),'选择月份，当前'+H.currentMonth(month),'p3-month');
  }
  function chooseMonth(){
    H.sheet('month-picker','跳到指定月份',
      H.input('年份与月份','month',S.month.slice(0,7),'month','required min="1901-01" max="2199-12" placeholder="YYYY-MM"')+
      '<p class="help">默认保留选中的日号。短月没有这一天时，跳至当月最后一天。</p>',
      {form:'workspace-month-form',save:'打开月份',cls:'dialog-compact'});
  }
  function submit(form){
    if(form.id!=='workspace-month-form')return;
    const month=form.elements.month.value.trim(),first=month+'-01';
    if(!H.allowedDate(first))return H.formError('请填写有效的年月，如 2027-05。');
    const n=12*(+first.slice(0,4)-S.date.slice(0,4))+(+first.slice(5,7)-S.date.slice(5,7));
    if(!H.setDate(D.month(S.date,n)))return;
    H.hide();H.render(true);
  }
  function calendarTools(){
    return `<div class="p3-calendar-tools">${small('workspace-weeks','week','月内各周')}
      ${small('repeat-home','repeat','重复安排')}
      ${small('find3-home','list','按月批量',key('kind','task')+key('month',S.month.slice(0,7)))}
      ${small('reflection-open','star','月度回顾',key('date',S.month))}</div>`;
  }
  // Each day belongs to one Monday-keyed week, including weeks across years.
  // A midweek start or a one-off override only changes its own effective dates.
  function monthWeeks(){
    const month=PhiWork.period(S.month,'month'),byWeek=new Map();
    const days=new Map();
    for(const t of S.data.tasks){
      if(t.date<month.start||t.date>month.end)continue;
      const point=days.get(t.date)||{count:0,done:0};
      point.count++;if(t.done)point.done++;
      days.set(t.date,point);
    }
    for(const iso of month.dates){
      const monday=D.monday(iso),value=D.labels(iso,S.data.rules);
      const keys=[value.term,value.project,value.phase],signature=JSON.stringify(keys);
      if(!byWeek.has(monday))byWeek.set(monday,{start:iso,done:0,count:0,parts:[]});
      const row=byWeek.get(monday);
      row.end=iso;row.count+=days.get(iso)?.count||0;row.done+=days.get(iso)?.done||0;
      if(row.parts.at(-1)?.signature!==signature)
        row.parts.push({signature,from:iso,label:keys.filter(Boolean).join(' · ')||'未设置周次或阶段'});
      row.parts.at(-1).to=iso;
    }
    const range=(a,b)=>a===b?H.shortDate(a):H.shortDate(a)+' – '+H.shortDate(b);
    const cards=[...byWeek].map(([monday,row])=>{
      const selected=S.date>=row.start&&S.date<=row.end;
      const when=selected?S.date:row.start,rating=H.starText(S.data.weekly[monday]);
      const segments=row.parts.map(p=>`<span class="mw-segment">${row.parts.length>1?`<small>${range(p.from,p.to)}</small>`:''}${e(p.label)}</span>`).join('');
      const content=`<span class="mw-title"><b>${range(row.start,row.end)}</b><small>${row.count?'已完成 '+row.done+' / '+row.count:'暂无安排'}</small>${rating?`<small class="mw-stars">${e(rating)}</small>`:''}</span>${segments}`;
      return button('workspace-open-week',`<span>${content}</span>${I('chevr',16)}`,'',
        'mw-card'+(selected?' mw-selected':''),key('date',when)+key('monday',monday));
    }).join('');
    H.sheet('month-weeks',month.label+' · 月内各周',
      '<p class="help">按周一至周日分组，只统计本月的安排。点任意一行查看完整七天和周记。</p>'+
      `<div class="mw-list">${cards}</div>`,
      {footer:button('timeline-open',I('edit',15)+'调整计划时间线','','secondary')+
        button('view-stats',I('stats',16)+'本月统计','','primary',key('kind','month'))});
  }
  function itemTools(t){
    return `<div class="p3-item-tools">${M.files.buttons('tasks',t.id)}${small('follow3-log','follow','跟进记录',idk(t.id))}
      ${small('repeat-from-task','repeat',t.seriesId?'管理重复安排':'设为重复',idk(t.id))}</div>`;
  }
  function reminder(dt){
    if(S.filter==='done')return '';
    const today=D.today();
    const items=S.data.tasks.filter(t=>!t.done&&t.due&&!PhiFollow3.isHistorical(t,dt,'due')&&(t.due.slice(0,10)===dt||(dt===today&&t.due.slice(0,10)<dt)));
    if(!items.length)return '';
    return button('workspace-deadlines',I('clock',15)+`<span>${items.length} 项${dt===today?'即将或已经截止':'当天截止'}</span><span class="nudge-title">${e(items[0].title)}</span>${I('chevr',14)}`,
      '查看截止事项','nudge p3-due',key('date',dt));
  }
  function action(a,b){
    if(a==='workspace-open')return home();
    if(a==='workspace-month')return chooseMonth();
    if(a==='workspace-weeks')return monthWeeks();
    if(a==='workspace-open-week'){
      if(H.setDate(b.dataset.date))H.go('week');return;
    }
    if(a==='workspace-deadlines'){
      if(b.dataset.date!==D.today())return M.find3.home('',{kind:'task',dateField:'due',date:b.dataset.date,done:false});
      H.go('follow');return M.follow3.action('follow3-filter',{dataset:{value:'deadlines'}});
    }
    const name=a.slice(10);
    if(['projects','follow','stats'].includes(name))H.go(name);
  }
  M.workspace={home,quickTools,calendarTools,itemTools,reminder,action,monthTitle,submit};
})();
