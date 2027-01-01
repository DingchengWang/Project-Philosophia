(function(){
'use strict';
const H=Phi;
const {D,I,S,e,$,$$,key,button,iconBtn,input,area,select,check,colors,stars,find,proj,idk,dayText,shortDate,wd,modes,dateAttrs,uidLabel}=H;
const overlay=$('#overlay');
let previousFocus;
function hide({restore=true}={}){
  if(!S.overlay)return;
  H.notifyHide?.(S.overlay);
  overlay.replaceChildren();$('#app').inert=false;S.overlay='';S.inspect=null;S.pending=null;
  if(restore&&previousFocus?.isConnected)previousFocus.focus({preventScroll:true});
  previousFocus=null;
  queueMicrotask(()=>H.checkLocal?.());
}
function sheet(type,title,body,{form='',save='保存',extra='',cls='',focus='',footer='',context='',back='',data=''}={}){
  if(!S.overlay)previousFocus=document.activeElement;
  H.notifyHide?.(S.overlay,type);
  S.overlay=type;
  $('#app').inert=true;
  overlay.innerHTML=`<div class="veil" data-act="dismiss"></div>
    <section class="sheet ${cls}" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabindex="-1">
      <header class="sheet-header">${back?iconBtn(back,'back','返回'):''}<div>${context?`<span>${e(context)}</span>`:''}<h2 id="sheet-title">${e(title)}</h2></div>${iconBtn('dismiss','close','关闭')}</header>
      ${form?`<form class="sheet-form" id="${form}" autocomplete="off" ${data}>`:'<div class="sheet-form">'}
        <div class="sheet-body">${body}<div class="error" role="alert" hidden></div></div>
        ${footer?`<div class="sheet-footer">${footer}</div>`:form?`<div class="sheet-footer">${extra}<div class="footer-end">${button('dismiss','取消','','secondary')}<button type="submit" class="primary">${e(save)}</button></div></div>`:''}
      ${form?'</form>':'</div>'}
    </section>`;
  const panel=$('.sheet',overlay);
  const target=focus&&$(focus,panel);
  (target||panel).focus({preventScroll:true});
}
function formError(message) {
  const el=$('.error',overlay);
  if(!el){H.toast(message);return}
  el.hidden=false;el.textContent=message;el.scrollIntoView({block:'nearest'});
}
function ask(title,detail,action,opts={}){
  const {id='',label='确认',warn=false,back='dismiss'}=opts;
  sheet('confirm',title,`<p class="confirm-copy">${e(detail)}</p>`,{cls:'dialog-compact',footer:`${button(back,'取消','','secondary')}${button(action,e(label),'',warn?'danger':'primary',idk(id))}`});
}
const choices=(name,options,value)=>`<div class="choices">${options.map(([k,title])=>`<label><input type="radio" name="${name}" value="${e(k)}" ${String(k)===String(value)?'checked':''}><span>${title}</span></label>`).join('')}</div>`;

  function scheduleFields(t){
    const selected=D.diff(t.date,D.monday(t.date));
    const end=D.add(t.date,21);
    return `<div class="recurrence" id="series-panel" hidden>
      <div class="series-head"><strong>按星期批量排期</strong>${button('series-toggle','取消批量','','text-button')}</div>
      <div class="days-choose">${Array.from('一二三四五六日').map((day,i)=>`<label><input type="checkbox" name="weekday${i}" aria-label="每周${day}"${selected===i?' checked':''}><span>${day}</span></label>`).join('')}</div>
      ${input('排至（含当天）','through',H.allowedDate(end)?end:'2199-12-31','date',dateAttrs+' disabled')}
      <div id="series-dates"></div>
      <p class="help">点日期可跳过。各次分开保存，只有首条沿用完成、跟进、执行方式、截止设置和本人用时。</p>
    </div>`;
  }
  function scheduleDays(form){
    const from=form.elements.date.value;
    if(form.dataset.series!=='on')return {all:[from],chosen:[from]};
    const end=form.elements.through.value;
    if(!H.allowedDate(from)||!H.allowedDate(end)||end<from)return {error:'结束日期需要在计划日期当天或之后。'};
    const weekdays=new Set(Array.from({length:7},(_,i)=>i).filter(i=>form.elements['weekday'+i].checked));
    if(!weekdays.size)return {error:'至少选一个星期。'};
    const skipped=new Set((form.dataset.skipped||'').split(','));
    const offset=D.diff(from,D.monday(from));
    const all=[];
    for(let i=0;i<=D.diff(end,from);i++){
      if(weekdays.has((offset+i)%7))all.push(D.add(from,i));
      if(all.length>180)return {error:'单次最多预览 180 个日期，请缩短时段。'};
    }
    const chosen=all.filter(d=>!skipped.has(d));
    if(!all.length)return {error:'此时段不包含已选的星期。'};
    return {all,chosen};
  }
  function refreshSeries(form){
    const panel=$('#series-panel',form);if(!panel)return;
    const enabled=form.dataset.series==='on';
    panel.hidden=!enabled;
    const through=form.elements.through;
    through.disabled=!enabled;through.required=enabled;
    const counts=$('#series-dates',form);
    const first=$('[data-act="series-toggle"]',form);
    first.hidden=enabled;
    const submit=$('button[type=submit]',form);
    const cont=$('[data-act="add-again"]',form);
    cont.hidden=enabled;
    if(!enabled){submit.textContent='添加事项';return;}
    const {all,chosen,error}=scheduleDays(form);
    const names=$('[name=split]',form)?.checked?form.elements.title.value.split(/\r?\n/).filter(s=>s.trim()).length:1;
    const count=chosen?.length*names;
    submit.textContent=count?`添加 ${count} 条`:'添加事项';
    if(error){counts.textContent=error;return;}
    counts.innerHTML=`<small>已选 ${chosen.length} / ${all.length} 天</small><div class="series-grid">${all.map(d=>button('series-skip',shortDate(d),`${dayText(d,true)} · 星期${wd(d)}`,chosen.includes(d)?'on':'off',key('date',d)+` aria-pressed="${chosen.includes(d)}"`)).join('')}</div>`;
  }

// Editing another field must neither confirm an estimate nor invent a missing date.
function completionFields(t){
  const {date,source}=PhiWork.completion(t);
  const hint={
    unknown:'原文未注明完成日。可补填实际日期，留空表示日期未知。',
    timestamp:`旧记录的勾选时间为 ${dayText(date,true)}。可补填实际日期，留空沿用原记录。`,
    planned:'旧记录未记完成日，暂按计划日估算。可补填实际日期，留空沿用原记录。'
  }[source]||'';
  const value=source==='explicit'?date:'';
  return `<div id="completion-block" class="field-block" ${t.done?'':'hidden'}>
    ${input('实际完成日','completedOn',value,'date',`min="1901-01-01" max="${value>D.today()?value:D.today()}" ${t.done?'':'disabled'} ${hint?'':'required'}`)}
    <p class="help" data-effort-legacy ${hint?'':'hidden'}>${e(hint)}</p></div>`;
}
function setCompleted(t,done){
  t.done=done;
  t.completedAt=done?new Date().toISOString():'';
  t.completedOn=done?D.today():'';
}
function effortRow(day,minutes='',origin=''){
  const max=origin>D.today()?origin:D.today();
  return `<div data-effort-row data-origin="${e(origin)}">
    <label class="field"><span>投入日期</span><input data-effort-date type="date" min="1901-01-01" max="${e(max)}" value="${e(day)}"></label>
    <label class="field"><span>分钟</span><input data-effort-minutes type="number" min="0" max="1440" step="1" inputmode="numeric" placeholder="未记" value="${e(minutes)}"></label>
    ${iconBtn('effort-remove','trash','删除这天的用时')}
    <div class="effort-picks">${[0,15,30,60].map(n=>button('effort-set',n+' 分钟',`设为 ${n} 分钟`,'tag-button',key('minutes',n)+` aria-pressed="${String(n)===String(minutes)}"`)).join('')}</div>
  </div>`;
}
function effortFields(t,day,compact=false){
  const log=t.workLog||{};
  const days=[day,...Object.keys(log).filter(d=>d!==day).sort().reverse()];
  const head=`${I('clock',17)}本人用时<span data-effort-total aria-live="polite"></span>`;
  const body=`<p class="help">按实际投入日期记录。留空表示未记，0 分钟表示当天没有投入。</p>
    <div data-effort-list>${days.map(d=>effortRow(d,log[d],Object.hasOwn(log,d)?d:'')).join('')}</div>
    ${button('effort-add',I('plus',16)+'再记一天','','text-button')}`;
  return compact?`<details class="effort-editor"><summary class="effort-head">${head}${I('down',16)}</summary>${body}</details>`:
    `<section class="effort-editor"><h3 class="effort-head">${head}</h3>${body}</section>`;
}
function effortValues(form){
  const log={};
  const today=D.today();
  for(const row of $$('[data-effort-row]',form)){
    const date=$('[data-effort-date]',row),minutes=$('[data-effort-minutes]',row);
    const origin=row.dataset.origin;
    if(minutes.value===''&&!minutes.validity.badInput){
      if(origin)return {error:'要移除已有记录，请点这天的删除按钮。',target:minutes};
      continue;
    }
    const n=Number(minutes.value);
    if(!/^\d+$/.test(minutes.value)||!Number.isInteger(n)||n>1440)return {error:'每天的用时需为 0 至 1440 的整数分钟。',target:minutes};
    if(!H.allowedDate(date.value))return {error:'请选择有效的投入日期。',target:date};
    if(date.value>today&&(origin!==date.value||find('tasks',form.dataset.id)?.workLog?.[origin]!==n))return {error:'投入日期不能晚于今天。',target:date};
    if(Object.hasOwn(log,date.value))return {error:'同一天只能记一次，请合并这天的用时。',target:date};
    log[date.value]=n;
  }
  return {log};
}
function refreshEffort(form){
  $('.effort-error',form)?.remove();
  $('.effort-editor [aria-invalid]',form)?.removeAttribute('aria-invalid');
  const result=effortValues(form);
  const values=Object.values(result.log||{});
  $('[data-effort-total]',form).textContent=result.error?'请检查记录':values.length?`${values.length} 天 · 共 ${values.reduce((a,b)=>a+b,0)} 分钟`:'未记录';
  return result;
}
function readEffort(form){
  const {log,error,target}=refreshEffort(form);
  if(error){
    const panel=$('details.effort-editor',form);
    if(panel)panel.open=true;
    const row=target.closest('[data-effort-row]');
    row.insertAdjacentHTML('beforeend',`<p class="effort-error" role="alert">${e(error)}</p>`);
    target.setAttribute('aria-invalid','true');
    target.focus();row.scrollIntoView({block:'nearest'});return null;
  }
  return log;
}
function effortForm(id,iso){
  const t=find('tasks',id);if(!t)return;
  const day=H.allowedDate(iso)&&iso<=D.today()?iso:D.today();
  sheet('effort',t.title,effortFields(t,day),{
    form:'effort-form',save:'保存用时',context:'记用时',cls:'dialog-compact',data:idk(id)+key('date',day)
  });
  refreshEffort($('#effort-form'));
}
function submitEffort(form){
  const id=form.dataset.id,t=find('tasks',id);
  if(!t)return formError('这条事项已不存在，请重新打开列表。');
  const log=readEffort(form);if(!log)return;
  if(Object.keys(log).length===Object.keys(t.workLog||{}).length&&Object.keys(log).every(day=>t.workLog[day]===log[day]))return hide();
  H.change(Object.keys(log).length?'已保存本人用时':'已移除本人用时',data=>{
    data.tasks.find(x=>x.id===id).workLog=log;
  });
}
// Rows have no name and are captured as pairs, including incomplete drafts and deletions.
function captureEffort(form){
  if(!$('.effort-editor',form))return null;
  return {
    open:!!$('details.effort-editor',form)?.open,
    legacy:!!$('[data-effort-legacy]:not([hidden])',form),
    incomplete:$$('[data-effort-date],[data-effort-minutes]',form).some(el=>el.validity.badInput),
    rows:$$('[data-effort-row]',form).map(row=>{
      const safe=el=>el.validity.badInput?(el.dataset.lastComplete??el.defaultValue):el.value;
      return [safe($('[data-effort-date]',row)),safe($('[data-effort-minutes]',row)),row.dataset.origin];
    })
  };
}
function restoreEffort(form,draft){
  if(!draft||!$('.effort-editor',form))return;
  $('[data-effort-list]',form).innerHTML=draft.rows.map(row=>effortRow(...row)).join('');
  if(form.id==='task-form'){
    $('details.effort-editor',form).open=draft.open;
    $('#completion-block',form).hidden=form.elements.completedOn.disabled=!form.elements.done.checked;
    $('[data-effort-legacy]',form).hidden=form.elements.completedOn.required=!draft.legacy;
  }
  refreshEffort(form);
}
function effortAction(a,b){
  const form=b.form;
  if(a==='effort-input'&&b.name==='done'){
    const field=form.elements.completedOn;
    if(field.disabled!==b.checked)return;
    $('#completion-block',form).hidden=field.disabled=!b.checked;
    // Disabling the input excludes it from submission without erasing the draft.
    // Older checked tasks may intentionally have only an inferred date.
    if(b.checked&&!b.defaultChecked&&!field.value)field.value=field.max=D.today();
    return;
  }
  const row=b.closest('[data-effort-row]');
  if(a==='effort-input'&&!row)return;
  form.dataset.changed='1';
  if(a==='effort-remove'){
    row.remove();$('[data-act=effort-add]',form).focus({preventScroll:true});
  }else if(a==='effort-add'){
    const taken=new Set($$('[data-effort-date]',form).map(el=>el.value));
    let day=form.dataset.date||D.today();
    while(taken.has(day))day=D.add(day,-1);
    if(!H.allowedDate(day))day='';
    const list=$('[data-effort-list]',form);
    list.insertAdjacentHTML('beforeend',effortRow(day));
    list.lastElementChild.scrollIntoView({block:'nearest'});
  }else{
    const minutes=$('[data-effort-minutes]',row);
    if(a==='effort-set')minutes.value=b.dataset.minutes;
    for(const pick of $$('[data-act=effort-set]',row))pick.setAttribute('aria-pressed',String(pick.dataset.minutes===minutes.value));
  }
  refreshEffort(form);
}

function originTools(row){
  const link=H.modules.origin4?.link(row);
  return link?`<div class="p3-item-tools">${link}</div>`:'';
}
function taskForm(id='',initial={}){
  const t=id?find('tasks',id):{date:S.date,project:S.project,title:'',...initial};
  if(!t)return;
  const variant=id?'edit':'new';
  const template=!id?`<div class="templates"><span>快捷模板</span>${[['class','课程'],['reading','阅读'],['mail','等回复'],['custom',S.data.settings.quickTemplate?'快捷设置':'存快捷设置']].map(([k,v])=>button('template',v,'','tag-button',key('kind',k))).join('')}</div>`:'';
  const opts=[['','不关联项目'],...S.data.projects.map(p=>[p.id,p.name])];
  if(t.project&&!proj(t.project))opts.push([t.project,'已移除的项目']);
  const main=`${area('事项名称','title',t.title,'required maxlength="4096" data-autosize placeholder="写下想要完成的事"',1)}
    ${id?originTools(t):''}
    ${!id?`<div id="split" class="split" ${t.title?.includes('\n')?'':'hidden'}>${check('按非空行拆分，每行创建一条','split',false)}<p class="help">拆分后只有首条沿用完成、跟进、执行方式、截止设置和本人用时。</p></div>`:''}
    ${template}
    ${select('所属项目','project',opts,t.project)}
    ${H.modules.catalog.fields(t)}
    ${id?H.modules.workspace.itemTools(t):`<div class="p3-item-tools">${button('save-attach',I('clip',15)+'保存并添加附件','','secondary small')}</div>`}
    <div class="field-block scheduling">
       ${input('计划日期','date',t.date,'date',`required ${dateAttrs}`)}
       <div class="pair">${input('开始时间','start',t.start,'time')}${input('结束时间','end',t.end,'time')}</div>
    </div>
    <div class="field-block" ${t.due?'':'hidden'} id="due-block">${input('独立截止时间','due',t.due,'datetime-local','min="1901-01-01T00:00" max="2199-12-31T23:59"')}${iconBtn('clear-due','close','移除截止时间')}</div>
    <div class="inline-tools">${button('add-due',I('calendarPlus',15)+'添加截止时间','','text-button',' id="add-due"'+(t.due?' hidden':''))}${!id?button('series-toggle',I('calendar',15)+'按星期排期','','text-button'):''}${button('clear-time','清除时段','','text-button',' id="clear-time"'+(t.start||t.end?'':' hidden'))}</div>
    ${!id?scheduleFields(t):''}
    <div class="paired-controls">${colors(t.color)}
      <fieldset><legend>紧急程度</legend>${choices('urgency',[[0,'无'],[1,'!'],[2,'!!'],[3,'!!!']],t.urgency||0)}</fieldset></div>
    <fieldset><legend>执行方式</legend>${choices('mode',[['','未指定'],['ai','√ AI 辅助'],['mix','√/ 人机协作'],['manual','/ 人工']],t.mode||'')}</fieldset>
    <div class="bool-row">${check(`${I('check',16)} 本次完成`,'done',t.done)}${check(`${I('follow',16)} 后续跟进`,'follow',t.follow)}</div>
    ${completionFields(t)}
    <div id="follow-block" ${t.follow?'':'hidden'}>${input('下次跟进日期（可留空）','followDate',t.followDate,'date',dateAttrs)}
      <div class="inline-tools">${button('follow-next','明天','','text-button',key('days',1))}${button('follow-next','一周后','','text-button',key('days',7))}${button('follow-next','待定','','text-button',key('days',0))}</div></div>
    ${effortFields(t,D.today(),true)}
    <details class="other-mark" ${t.originalMark?'open':''}><summary>其他原始标记${t.originalMark?' · '+e(t.originalMark):''}</summary>${choices('originalMark',[['','无'],['⭕',e(H.legendName('circle'))],['❌',e(H.legendName('cross'))]],t.originalMark||'')}<p class="help">只保留标记，不更改完成或跟进状态。</p></details>
    ${area('备注','note',t.note,'placeholder="细节、进度或需要关注的内容…" maxlength="80000"',3)}
    ${id?`<div class="inline-tools">${button('save-attach',I('clip',15)+'保存并管理附件','','text-button')}${button('original-day',I('today',16)+'打开事项所属日','','text-button',key('date',t.date))}${button('duplicate',I('copy',16)+'复制成新事项','','text-button',idk(id))}</div>`:''}`;
  sheet('task',id?'编辑事项':'新建事项',main,{
    form:'task-form',save:id?'保存更改':'添加事项',
    context:dayText(t.date,true)+' · 星期'+wd(t.date),
    extra:id?iconBtn('delete-task','trash','删除事项',idk(id),'destructive'):button('add-again','保存并继续','','text-button'),
    focus:variant==='new'?'[name="title"]':'',data:idk(id)
  });
  autoFit($('#task-form textarea[name=title]'));
  // Reveal native date/number constraints even if the user collapsed the log.
  const effortPanel=$('#task-form details.effort-editor');
  effortPanel.addEventListener('invalid',()=>{effortPanel.open=true},true);
  refreshEffort($('#task-form'));
}
function autoFit(textarea) {
  if(!textarea)return;
  textarea.style.height='auto';
  textarea.style.height=Math.min(136,Math.max(42,textarea.scrollHeight+2))+'px';
  textarea.style.overflowY=textarea.scrollHeight>134?'auto':'hidden';
}
  function taskMenu(id){
  const t=find('tasks',id);if(!t)return;
  const pick=(field,k,label,cls='',hint='')=>{
    const current=(t[field]??(field==='urgency'?0:''))===k;
    return button('quick-flag',label,hint,H.cx(current&&'active',cls),idk(id)+key('field',field)+key('value',k)+` aria-pressed="${current}"`);
  };
  const colorButtons=Object.entries(H.colorNames).map(([k,v])=>pick('color',k,`<span class="color-chip c-${k}">${t.color===k?I('check',15):''}</span>`,'quick-color',H.legendName(k))).join('');
  const urgent=[0,1,2,3].map(n=>pick('urgency',n,n?'!'.repeat(n):'无','',`紧急 ${n} 级`)).join('');
  const method=['','ai','mix','manual'].map(k=>pick('mode',k,{'':'未指定',ai:'√ AI',mix:'√/ 协作',manual:'/ 人工'}[k])).join('');
  const commands=[['edit-task','edit','编辑详情'],['effort','clock','记用时'],['move-next','calendar','移至明天'],['toggle-follow','follow',t.follow?'结束跟进':'加入跟进'],['follow3-log','write','记录跟进'],['catalog-from-task','star','存为模板'],['repeat-from-task','calendar',t.seriesId?'查看重复安排':'设为重复事项'],['duplicate','copy','复制成新事项'],['delete-task','trash','删除事项']];
  const plus=t.follow&&t.done?'':button('done-next',I('done',17)+'完成并跟进','','subtle',idk(id));
  sheet('task-menu',t.title,
   `<div class="quick-flags"><div><span>优先色</span>${colorButtons}</div><div><span>紧急</span><div class="seg urgent-pick">${urgent}</div></div><div><span>执行</span><div class="seg method-pick">${method}</div></div></div>
    ${plus?`<div class="follow-quick">${plus}</div>`:''}
    <div class="actions-list">${H.modules.origin4?.link(t)||''}${H.modules.files.buttons('tasks',id)}${commands.map(([a,ic,title])=>button(a,I(ic,18)+e(title),'',a==='delete-task'?'destructive':'',idk(id))).join('')}</div>`,{cls:'dialog-compact',context:'快捷标记 · 点选即保存'});
}
// A new task has no original source lines, even if seeded from an imported row.
function makeRow({origin,origins,...values}={}){
  return {id:uidLabel('task'),title:'',date:S.date,start:'',end:'',due:'',project:'',color:'none',urgency:0,done:false,follow:false,followDate:'',mode:'',note:'',...values};
}
function taskSubmit(form,again=false,attach=false){
  const f=new FormData(form);
  const id=form.dataset.id,old=id&&find('tasks',id);
  if(id&&!old)return formError('这条事项已不存在，请重新打开列表。');
  const inp=name=>String(f.get(name)??'');
  const title=inp('title');
  if(!title.trim())return formError('请填写事项名称。');
  const parts=f.has('split')?title.split(/\r?\n/).filter(x=>x.trim()):[title];
  if(parts.length>100)return formError('一次最多拆分 100 条。请分批添加。');
  if(!inp('date')||!D.isDate(inp('date')))return formError('请选择有效的计划日期。');
  const dates=scheduleDays(form);
  if(dates.error)return formError(dates.error);
  if(!dates.chosen.length)return formError('请保留至少一次安排，或取消批量排期。');
  if(attach&&dates.chosen.length*parts.length!==1)return formError('请先保存这批安排，再从具体事项中添加附件。');
  if(dates.chosen.length*parts.length>500)return formError('单批最多添加 500 条，请减少标题行或日期。');
  const isOldSlot=old&&inp('start')===(old.start||'')&&inp('end')===(old.end||'');
  if(!isOldSlot&&inp('end')&&!inp('start'))return formError('请先填写开始时间，或清除结束时间。');
  if(!isOldSlot&&inp('start')&&inp('start')===inp('end'))return formError('结束时间与开始时间相同。没有固定时长时，请将结束时间留空。');
  const vals={date:inp('date'),start:inp('start'),end:inp('end'),project:inp('project'),due:inp('due'),color:inp('color')||'none',urgency:Number(inp('urgency')),done:f.has('done'),follow:f.has('follow'),followDate:f.has('follow')?inp('followDate'):old&&!old.follow?(old.followDate||''):'',mode:inp('mode'),note:inp('note')};
  if(H.modules.catalog.read(form,vals)===false)return;
  if(inp('originalMark')||old?.originalMark)vals.originalMark=inp('originalMark');
  const rawTitle=old?.title?.replace(/\r\n?/g,'\n')===title?old.title:title;
  if(old?.note?.replace(/\r\n?/g,'\n')===vals.note)vals.note=old.note;
  if(vals.done){
    const day=inp('completedOn');
    if(day){
      if(!H.allowedDate(day)||day>D.today()&&day!==old?.completedOn)return formError('实际完成日需要是今天或更早的日期。');
      vals.completedOn=day;
    }else if(!old?.done||form.elements.completedOn.required)return formError('请选择实际完成日。');
    if(!day&&old?.done&&old.date!==vals.date&&PhiWork.completion(old).source==='planned')
      return formError('这条旧事项缺少完成日。改期前请先填写实际完成日，以免改变原有统计。');
    if(!old?.done)vals.completedAt=new Date().toISOString();
  }else if(old?.done)setCompleted(vals,false);
  const log=readEffort(form);if(!log)return;
  if(Object.keys(log).length||old?.workLog)vals.workLog=log;
  const wasQuick=form.dataset.quick==='1';
  const hiddenAfter=S.view==='today'&&S.date!==vals.date;
  const op=id?'已更新事项':form.dataset.series==='on'?`已在 ${dates.chosen.length} 天添加 ${dates.chosen.length*parts.length} 条事项`:parts.length>1?`已添加 ${parts.length} 条事项`:hiddenAfter?`已添加到 ${shortDate(vals.date)}`:'已添加事项';
  const original=S.draft;
  if(wasQuick)S.draft='';
  if(!id&&S.view==='today')S.filter='all';
  const accepted=H.change(op,data=>{
    if(id){const edited=Object.assign(data.tasks.find(x=>x.id===id),vals,{title:rawTitle});H.modules.repeat.onEdit(old,edited);}
    else for(const [i,date] of dates.chosen.entries())for(const [j,line] of parts.entries()){
      const fields=i===0&&j===0?vals:{...vals,done:false,follow:false,followDate:'',mode:'',due:''};
      if(fields!==vals){delete fields.completedAt;delete fields.completedOn;delete fields.workLog;}
      data.tasks.push(makeRow({...fields,date,title:line}));
    }
  });
  if(!accepted){if(wasQuick)S.draft=original;return;}
  if(attach)return H.modules.files.open('tasks',id||S.data.tasks.at(-1).id);
  if(again)taskForm('',{date:vals.date,project:vals.project,category:vals.category||''});
}
function templates(k){
  const form=$('#task-form');
  if(!form)return;
  form.dataset.changed='1';
  if(k==='custom'){
    const saved=S.data.settings.quickTemplate;
    if(saved)k='stored';
    else{
      const sw=form.elements;
      if(sw.end.value&&(!sw.start.value||sw.start.value===sw.end.value))return formError('请先确认模板中的起止时间。');
      const newTemplate={project:sw.project.value,color:sw.color.value,urgency:Number(sw.urgency.value),mode:sw.mode.value,start:sw.start.value,end:sw.end.value};
      if(!H.change('已保存快捷设置，不含完成、跟进和本人用时',d=>{d.settings.quickTemplate=newTemplate;},{keepSheet:true}))return;
      const btn=$('[data-kind=custom]',form);if(btn)btn.textContent='快捷设置';
      return;
    }
  }
  const set={
    class:{project:'p2',color:'purple',mode:'manual',start:'09:00',end:'10:00',urgency:0},
    reading:{project:'p1',color:'mint',start:'',end:'',urgency:0},
    mail:{color:'pink',mode:'mix',follow:true,urgency:1},
    stored:S.data.settings.quickTemplate
  }[k];
  if(!set||typeof set!=='object')return;
  for(const field of ['project','mode','color','start','end','urgency']){
    if(!Object.hasOwn(set,field))continue;
    if(field==='project'&&!proj(set[field])&&set[field]!=='')continue;
    form.elements[field].value=set[field];
  }
  if(k==='mail'&&set.follow===true){form.elements.follow.checked=true;$('#follow-block').hidden=false;}
  $('#clear-time').hidden=!(form.elements.start.value||form.elements.end.value);
  $('#meaning').textContent=S.data.settings.legend?.[form.elements.color.value]||'';
  H.modules.catalog.refresh(form);
  if(k==='stored')H.toast('已套用自定义模板');
}
function runGapText(iso,run){
  if(run!=='no')return '';
  const days=PhiRunGap.preview(S.data,iso,run);
  return days===null?'':`未跑第 ${days} 天`;
}
function refreshRunGap(form){
  const status=$('#review-run-gap',form);
  if(!status)return;
  const text=runGapText(form.dataset.date,form.elements.run.value);
  if(status.textContent!==text)status.textContent=text;
}
H.modules.review={
  event({target}){if(target.name==='run')refreshRunGap(target.form);},
  restored:refreshRunGap
};
function review(kind,iso=S.date){
  const isWeek=kind==='week';
  if(isWeek)iso=D.monday(iso);
  const r={...(S.data[isWeek?'weekly':'daily'][iso]||{})};
  const main=`${originTools(r)}${isWeek?'':`<div class="pair">${input('起床时间','wake',r.wake,'time')}
    <div class="review-run">${select('跑步','run',[['','未记'],['yes','已跑'],['no','未跑']],r.run||'')}
      <span id="review-run-gap" role="status" aria-live="polite" aria-atomic="true">${e(runGapText(iso,r.run))}</span></div></div>
    <div class="inline-tools">${button('wake-now','刚起床','','text-button',iso!==D.today()?' disabled':'')}${button('wake-reset','时间未知','','text-button')}</div>
    ${check('恢复日 · Recovery','recovery',r.recovery)}<p class="help">恢复日也可以照常安排事项。未记录不计为零。</p>`}
    <fieldset><legend>${isWeek?'本周':'当天'}自评</legend><div id="review-stars">${stars(isWeek?'form-week':'form',r.rating,r.extra)}</div><p class="help">点同一颗星清空评分，右侧「＋」单独记录额外星。</p></fieldset>
    ${area(isWeek?'周记正文':'当天小记','note',r.note,'maxlength="80000" placeholder="记录进展、感受，或暂时留空…"',5)}`;
  const end=isWeek?D.add(iso,6):iso;
  sheet('review',isWeek?'编辑周记':'编辑每日记录',main,{form:'review-form',data:key('kind',kind)+key('date',iso),context:isWeek?`${dayText(iso,true)} – ${dayText(end,end.slice(0,4)!==iso.slice(0,4))}`:dayText(iso,true)});
  S.inspect={rating:r.rating||0,extra:!!r.extra};
}
function setRating(where,n){
  const update=obj=>{if(n)obj.rating=obj.rating===n?0:n;else obj.extra=!obj.extra;};
  if(where==='form'||where==='form-week'){$('#review-form').dataset.changed='1';update(S.inspect);$('#review-stars').innerHTML=stars(where,S.inspect.rating,S.inspect.extra);return}
  const week=where==='week',group=week?'weekly':'daily',key=week?D.monday(S.date):S.date;
  H.change(week?'已更新周评':'已更新日评',d=>{update(d[group][key]??={});});
}
function submitReview(form){
  const f=new FormData(form),iso=form.dataset.date,week=form.dataset.kind==='week';
  const val={...S.inspect,note:String(f.get('note')||'')};
  if(!week)Object.assign(val,{wake:f.get('wake'),recovery:f.has('recovery')});
  H.change(week?'已保存周记':'已保存每日记录',d=>{
    const row=d[week?'weekly':'daily'][iso]??={};
    Object.assign(row,val);
    if(!week)PhiRunGap.set(row,f.get('run'));
  });
}
function projectForm(id=''){
  const p=proj(id)||{};
  sheet('project',id?'编辑项目':'新建项目',input('项目名称','name',p.name,'text','required maxlength="120" placeholder="输入项目名称"')+colors(p.color||'mint',true)+area('项目说明','description',p.description,'maxlength="4096" placeholder="目标和计划…"'),{
    form:'project-form',focus:'[name=name]',data:idk(id),extra:id?iconBtn('delete-project','trash','删除项目',idk(id),'destructive'):''
  });
}
function refForm(id='',initial={}){return H.modules.library3.form(id,initial)}
function refRead(id){return H.modules.library3.read(id)}
function submitResource(form){
  const f=new FormData(form),id=form.dataset.id;
  const name=String(f.get('name')||'');
  if(!name.trim())return formError('名称不能为空。');
  const props={name,color:f.get('color')||'none',description:f.get('description')};
  H.change('已保存项目',state=>{
    if(id)Object.assign(state.projects.find(x=>x.id===id),props);
    else state.projects.push({...props,id:uidLabel('projects')});
  });
}
function taskAction(a,b){
  if(['effort-input','effort-add','effort-set','effort-remove'].includes(a)){effortAction(a,b);return true;}
  const id=b.dataset.id,t=id?find('tasks',id):null;
  if(['follow-next','clear-time','clear-due','wake-reset','wake-now'].includes(a)&&b.form)b.form.dataset.changed='1';
  switch(a){
    case 'new-task':{
        const quick=b.closest('#quick');taskForm('',{project:b.dataset.project||S.project,title:quick?S.draft:''});
        if(quick)$('#task-form').dataset.quick='1';break;
    }
    case 'edit-task':taskForm(id);break;
    case 'task-menu':taskMenu(id);break;
    case 'effort':effortForm(id,b.dataset.date);break;
    case 'duplicate':if(t)taskForm('',{title:t.title,project:t.project,category:t.category||'',date:S.date,color:t.color,note:t.note,start:t.start,end:t.end,urgency:t.urgency,mode:t.mode});break;
    case 'delete-task':if(t)ask('删除这条事项？',t.title,'confirm-task',{id,label:'删除',warn:true});break;
    case 'confirm-task':if(t)H.change('已删除事项',d=>{H.modules.repeat.onDelete(d,t);H.modules.files.unlink('tasks',id,d);d.tasks=d.tasks.filter(x=>x.id!==id);});break;
    case 'toggle':if(t)H.change(t.done?'已恢复为未完成':t.follow?'本次已完成，仍保留跟进':'本次已完成',d=>setCompleted(d.tasks.find(x=>x.id===id),!t.done));break;
    case 'move-next':
      if(!t)break;
      if(t.done&&PhiWork.completion(t).source==='planned'){
        taskForm(id);
        const f=$('#task-form');f.elements.date.value=D.add(D.today(),1);f.dataset.changed='1';
        f.elements.completedOn.focus();
        H.toast('请补填实际完成日，再保存新的计划日期。');break;
      }
      H.change('已移至明天，截止时间不变',d=>{const updated=d.tasks.find(x=>x.id===id);updated.date=D.add(D.today(),1);H.modules.repeat.onEdit(t,updated);});break;
    case 'toggle-follow':
    case 'finish-follow':if(t)H.change(t.follow?'已结束跟进':'已加入跟进',d=>{const r=d.tasks.find(x=>x.id===id);r.follow=!r.follow;if(!r.follow)r.followDate='';});break;
    case 'original-day':H.goDate(b.dataset.date);break;
    case 'template':templates(b.dataset.kind);break;
    case 'series-toggle':{
      const form=$('#task-form');
      form.dataset.series=form.dataset.series==='on'?'off':'on';form.dataset.changed='1';
      if(form.dataset.series==='on'&&!form.dataset.configured){
        form.dataset.configured='1';
        const first=form.elements.date.value;
        if(H.allowedDate(first)){
          for(let i=0;i<7;i++)form.elements['weekday'+i].checked=D.diff(first,D.monday(first))===i;
          const end=D.add(first,21);
          form.elements.through.value=H.allowedDate(end)?end:'2199-12-31';
        }
      }
      refreshSeries(form);
      if(form.dataset.series==='on')$('#series-panel').scrollIntoView({block:'nearest'});
      break;
    }
    case 'series-skip':{
      const form=$('#task-form'),skipped=new Set((form.dataset.skipped||'').split(',').filter(Boolean));
      const value=b.dataset.date;if(skipped.has(value))skipped.delete(value);else skipped.add(value);
      form.dataset.skipped=[...skipped].join(',');form.dataset.changed='1';
      const box=$('.series-grid',form),top=box.scrollTop;
      refreshSeries(form);$('.series-grid',form).scrollTop=top;break;
    }
    case 'clear-time':$('#task-form').elements.start.value='';$('#task-form').elements.end.value='';b.hidden=true;break;
    case 'clear-due':$('#task-form').elements.due.value='';$('#due-block').hidden=true;$('#add-due').hidden=false;break;
    case 'add-due':$('#due-block').hidden=false;b.hidden=true;$('#task-form').elements.due.focus();break;
    case 'follow-next':$('#task-form').elements.followDate.value=Number(b.dataset.days)?D.add(D.today(),Number(b.dataset.days)):'';break;
    case 'save-attach':if(b.form?.reportValidity())taskSubmit(b.form,false,true);break;
    case 'add-again':if($('#task-form').reportValidity())taskSubmit($('#task-form'),true);break;
    case 'review':review(b.dataset.where,b.dataset.date);break;
    case 'rate':setRating(b.dataset.where,Number(b.dataset.n));break;
    case 'wake-now':if(b.form.dataset.date!==D.today())return formError('当前日期已变化，请手动填写起床时间。');b.form.elements.wake.value=new Date().toTimeString().slice(0,5);break;
    case 'wake-reset':$('#review-form').elements.wake.value='';break;
    case 'run':
    case 'run-cycle':
    case 'recovery':H.change('已更新每日记录',d=>{
      const r=d.daily[S.date]??={};
      if(a==='recovery')r.recovery=!r.recovery;
      else PhiRunGap.set(r,a==='run'?b.dataset.value:({yes:'no',no:'','':'yes'}[r.run||'']));
    });break;
    case 'quick-flag':{
      const field=b.dataset.field;
      if(!t||!['mode','color','urgency'].includes(field))break;
      const val=field==='urgency'?Number(b.dataset.value):b.dataset.value;
      H.change('已更新标记',d=>{const updated=d.tasks.find(x=>x.id===id);updated[field]=val;H.modules.repeat.onEdit(t,updated);});
      break;
    }
    case 'done-next':if(t)H.change('本次已完成，已加入跟进',d=>{
      const r=d.tasks.find(x=>x.id===id);if(!r.done)setCompleted(r,true);r.follow=true;
    });break;
    case 'new-project':projectForm();break;
    case 'edit-project':projectForm(id);break;
    case 'delete-project':ask('删除这个项目？',S.data.settings.quickTemplate?.project===id?
      '项目目标、阶段和里程碑会一并删除。事项、资料、附件、自定义模板和重复安排都会保留并解除关联。':'项目目标、阶段和里程碑会一并删除。事项、资料、附件、模板和重复安排都会保留并解除关联。','confirm-project',{id,label:'删除',warn:true});break;
    case 'confirm-project':H.change('已删除项目，事项保留',d=>{
      d.projects=d.projects.filter(p=>p.id!==id);
      for(const task of d.tasks)if(task.project===id)task.project='';
      if(d.settings.quickTemplate?.project===id)delete d.settings.quickTemplate.project;
      for(const ref of d.refs)if(ref.project===id)ref.project='';
      H.modules.catalog.unlinkProject(d,id);H.modules.files.unlink('projects',id,d);H.modules.repeat.onProjectDelete(d,id);
    });break;
    case 'new-ref':refForm();break;
    case 'read-ref':refRead(id);break;
    case 'edit-ref':refForm(id);break;
    case 'delete-ref':ask('删除这份资料？','删除后可在当前会话中撤销。','confirm-ref',{id,label:'删除',warn:true});break;
    case 'confirm-ref':S.refFilter='全部';H.change('已删除资料',d=>{H.modules.files.unlink('refs',id,d);d.refs=d.refs.filter(r=>r.id!==id);});break;
    case 'pin':H.change('已更新置顶状态',d=>{const r=d.refs.find(x=>x.id===id);r.starred=!r.starred;});break;
    default:return false;
  }
  return true;
}
Object.assign(H,{hide,sheet,formError,ask,taskForm,review,projectForm,refForm,refRead,taskSubmit,submitReview,submitResource,taskAction,makeRow,autoFit,choices,refreshSeries,effortForm,submitEffort,captureEffort,restoreEffort});
})();
