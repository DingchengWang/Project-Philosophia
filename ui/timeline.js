(() => {
  'use strict';
  const H=globalThis.Phi,T=globalThis.PhiTimeline;
  const {D,S,e,I,$,button,key,input,select,wd,fullShort,dateAttrs,allowedDate}=H;
  const lanes=['term','project','phase','c0','c1','c2'];
  const counter=lane=>lane[0]==='c';
  const names=()=>['学期周','项目周','阶段',...H.countNames().map((name,i)=>name||'计数 '+(i+1))];
  const nameOf=lane=>names()[lanes.indexOf(lane)];
  const at=(values,lane)=>counter(lane)?values?.counts?.[+lane[1]]:values?.[lane];
  const valueAt=(values,lane)=>at(values,lane)===''?'隐藏':at(values,lane)??'未设置';
  const tagged=(date,lane)=>key('date',date)+key('lane',lane);
  const note=(text,warn=false)=>`<p class="${warn?'timeline-warn':'timeline-note'}">${e(text)}</p>`;
  const badge=text=>`<span class="timeline-tag">${e(text)}</span>`;
  const stamp=day=>`<time datetime="${e(day)}">${e(fullShort(day))} 周${wd(day)}</time>`;
  const dayOverrides=(rules,day)=>lanes.filter(k=>at(rules.overrides?.[day],k)!=null);
  const strip=(date=S.date)=>button('timeline-open',I('list',16)+'规则时间线','查看周次、阶段、每日计数和单日校正','secondary small timeline-strip',key('date',date));

  function describe(row,lane){
    if(counter(lane))return `起始值 ${row.n} · ${row.step===0?'保持不变':('每天 '+(row.step>0?'+':'')+row.step)}`;
    if(!row.label)return '从这天起隐藏';
    return row.label+(lane==='phase'?' '+(D.roman(row.n)||row.n):' W'+String(row.n).padStart(2,'0'));
  }

  function anchorList(date,lane){
    const rules=S.data.rules,entries=T.list(rules,lane),active=D.activeRule(T.rows(rules,lane),date);
    const exact=entries.find(item=>!item.shadowed&&item.row.from===date);
    const action=button('timeline-edit',exact?'编辑当天起点':I('plus',15)+'从这天开始',
      '', 'primary small',tagged(date,lane)+key('index',exact?.index??-1));
    const lines=entries.map(({row,index,until,shadowed})=>{
      const current=!shadowed&&row===active;
      const status=shadowed?'已被同日起点覆盖':current?'所选日期生效':row.from>date?'之后生效':'';
      const end=shadowed?'未生效':until?'至 '+until:'持续生效';
      return button('timeline-edit',
        `<span class="timeline-date">${e(row.from)}<small>${e(end)}</small></span>
        <span class="timeline-detail"><strong>${e(describe(row,lane))}</strong>${status?badge(status):''}</span>${I('chevr',16)}`,
        '',H.cx('timeline-row',current&&'is-current',shadowed&&'is-shadowed'),tagged(date,lane)+key('index',index));
    }).join('');
    return `<div class="timeline-toolbar"><h3 class="timeline-label">${e(nameOf(lane))} · ${entries.length} 个起点</h3>${action}</div>
      ${lines?`<div class="timeline-list">${lines}</div>`:note('尚未设置。新增起点后，之前的日期保持原样。')}
      ${entries.some(x=>x.shadowed)?note('同一天有多个起点，最后一条生效。移除生效的起点会让上一条重新生效。',true):''}`;
  }

  function adjustments(date){
    const rules=S.data.rules;
    const lines=Object.keys(rules.overrides||{}).sort().map(day=>{
      const keys=dayOverrides(rules,day);
      if(!keys.length)return '';
      const details=keys.map(k=>nameOf(k)+' '+valueAt(rules.overrides[day],k)).join(' · ');
      return button('timeline-day',`<span class="timeline-date">${e(day)}<small>周${wd(day)}</small></span>
        <span class="timeline-detail"><strong>${e(details)}</strong></span>${I('chevr',16)}`,
        '',H.cx('timeline-row',day===date&&'is-current'),key('date',day));
    }).join('');
    return `<h3 class="timeline-label">单日校正</h3>${lines?
      note('单日校正优先于长期规则。选择一行即可编辑或恢复当天默认值。')+`<div class="timeline-list">${lines}</div>`:note('还没有单独校正的日期。')}`;
  }

  function outlook(date){
    const rules=S.data.rules,labels=names();
    const samples=T.samples(rules,date).filter(day=>day>=date).map(day=>{
      const values=D.labels(day,rules),tags=dayOverrides(rules,day);
      const weeks=[values.term,values.project,values.phase].filter(Boolean).join(' · ')||'未显示周次和阶段';
      const counts=values.counts.map((v,i)=>labels[i+3]+' '+(v??'—')).join(' · ');
      return `<div class="timeline-sample">${stamp(day)}<span><strong>${e(weeks)}</strong><small>${e(counts)}</small>
        ${tags.length?badge('含单日校正'):''}</span></div>`;
    }).join('');
    return `<section class="timeline-preview"><h3>日期预览</h3><div class="timeline-grid">${samples}</div></section>`;
  }

  function content(date,lane){
    if(!allowedDate(date))return note('请选择 1901 至 2199 年间的日期。',true);
    return `<div class="timeline-toolbar">
      ${button('timeline-day',I('edit',15)+'只校正当天','','secondary small',key('date',date))}
      ${button('timeline-future',I('settings',15)+'一起调整多项','','secondary small',key('date',date))}
    </div>${lane==='overrides'?adjustments(date):anchorList(date,lane)}${outlook(date)}`;
  }

  function home(date=S.date,lane='term'){
    if(!allowedDate(date))date=S.date;
    if(!lanes.includes(lane)&&lane!=='overrides')lane='term';
    const opts=lanes.map((k,i)=>[k,(counter(k)?(i-2)+' · ':'')+nameOf(k)]);
    opts.push(['overrides','全部单日校正']);
    H.sheet('timeline','规则时间线',`<div class="timeline-home" data-p3="timeline">
      <div class="timeline-picker">${input('查看日期','timelineDate',date,'date','required '+dateAttrs)}
      ${select('查看规则','timelineLane',opts,lane)}</div>
      <div id="timeline-content">${content(date,lane)}</div></div>`);
  }

  function numeric(value,min,max){
    return Number.isInteger(value)&&value>=min&&value<=max?`required min="${min}" max="${max}" step="1"`:'required step="any"';
  }

  function editor(meta){
    const {lane,index,original,date}=meta,count=counter(lane),creating=index===-1;
    const from=original?.from||date;
    const active=D.activeRule(T.rows(S.data.rules,lane),from);
    const n=original?.n??(count?(at(D.labels(from,{...S.data.rules,overrides:{}}),lane)??0):1);
    const step=original?.step??([-1,0,1].includes(active?.step)?active.step:1);
    const choices=[['1','每天 +1'],['-1','每天 −1'],['0','不变']];
    if(!choices.some(([v])=>v===String(step)))choices.push([String(step),'每天 '+step]);
    const body=count?
      input('起始值','n',n,'number',numeric(n,-9999999,9999999))+select('每日变化','step',choices,String(step)):
      input('名称','label',original?.label??active?.label??'','text','maxlength="42" placeholder="留空则隐藏"')+
        input(lane==='phase'?'阶段序号':'起始周次','n',n,'number',numeric(n,1,9999));
    const hint=count?'倒数到零后如需停止，请在归零日新增值为 0、每日不变的起点。':
      (lane==='phase'?'阶段用罗马数字显示，超过 3999 后显示普通数字。':'')+'每周一增加 1，周中生效时本周沿用起始编号。';
    H.sheet('timeline-edit',creating?'新增起点':'编辑起点',`<div class="timeline-editor" data-p3="timeline">
      <fieldset data-timeline-fields>
        ${input('生效日期','from',from,'date','required '+dateAttrs)}
        <div class="timeline-pair">${body}</div>
      </fieldset>
      ${note(hint)}
      ${creating?'':`<label class="timeline-ack"><input type="checkbox" name="remove"><span>移除 ${e(from)} 的起点</span></label>`}
      <div id="timeline-preview" aria-live="polite"></div>
      <label class="timeline-ack" data-timeline-ack hidden><input type="checkbox" name="ack"><span>已核对影响范围，确认应用这次调整</span></label>
    </div>`,{context:nameOf(lane),form:'timeline-edit-form',save:creating?'新增起点':'保存起点',
      data:key('base',JSON.stringify(meta)),back:'timeline-back'});
    const form=$('#timeline-edit-form');
    if(form)preview(form);
  }

  function capture(form){
    return JSON.parse(form.dataset.base);
  }

  function changes(form){
    const meta=capture(form),fields=form.elements;
    const op={...meta,from:fields.from.value,label:fields.label?.value,n:fields.n.value,step:fields.step?.value,remove:!!fields.remove?.checked};
    const plan=T.build(S.data.rules,op);
    const moved=!!meta.original&&!op.remove&&op.from!==meta.original.from;
    const historical=plan.from<D.today(),earlier=plan.from<meta.date;
    return {...plan,op,moved,historical,earlier,confirm:moved||historical||earlier||op.remove};
  }

  function comparison(plan){
    const {op,rules,from,until,overrides,moved,historical,earlier}=plan;
    const days=new Set(T.samples(rules,from,until));
    if(moved)for(const day of T.samples(rules,op.from))days.add(day);
    if(op.original)days.add(op.original.from);
    for(const day of overrides.slice(0,3))days.add(day);
    const rows=[...days].filter(allowedDate).sort().map(day=>{
      const old=at(D.labels(day,S.data.rules),op.lane),next=at(D.labels(day,rules),op.lane);
      const changes=old!==next,override=at(rules.overrides?.[day],op.lane)!=null;
      return `<div class="timeline-sample${changes?' is-changed':''}">${stamp(day)}
        <span>${changes?`<del>${e(old===''?'未显示':old??'未设置')}</del>`:''}<strong>${e(next===''?'未显示':next??'未设置')}</strong>
        ${override?badge('单日校正'):''}</span></div>`;
    }).join('');
    const range=until&&until<from?'此起点已被同日规则覆盖。':
      `可能影响 ${from}${until?' 至 '+until:' 起的日期'}。更早的日期保持不变，其他起点保留。`;
    const review=op.lane==='term'&&op.original&&(moved||op.remove)&&S.data.reflections?.['term-'+op.original.from];
    return `${note(range)}${moved?note('改期后将按新日期重新推算。多台设备同时将同一起点改到不同日期，可能产生两条记录。',true):''}
      ${historical?note('这次调整涉及过去的日期。如需保留历史，请从今天或未来的日期新增起点。',true):
        earlier?note(`这次调整会从查看日期 ${op.date} 之前开始。只想从查看日期调整时，请返回并新增起点。`,true):''}
      ${review?note('已写的学期回顾会保留原始日期，不随起点一起移动或删除。'):''}
      ${overrides.length?note(`${overrides.length} 天已有单日校正，保留校正值。`):''}
      ${rows?`<section class="timeline-preview"><h3>调整预览</h3><div class="timeline-grid">${rows}</div></section>`:''}`;
  }

  function preview(form){
    const output=$('#timeline-preview',form),ack=$('[data-timeline-ack]',form);
    const fields=$('[data-timeline-fields]',form),submit=$('[type="submit"]',form);
    const removing=!!form.elements.remove?.checked;
    if(fields)fields.disabled=removing;
    if(submit){
      submit.textContent=removing?'确认移除':capture(form).index===-1?'新增起点':'保存起点';
      submit.className=removing?'danger':'primary';
    }
    if(!output)return;
    try{
      const plan=changes(form);
      output.innerHTML=comparison(plan);
      if(ack)ack.hidden=!plan.confirm;
    }catch(err){
      output.innerHTML=note(err.message,true);
      if(ack)ack.hidden=true;
    }
  }

  function event(ev){
    const el=ev.target,form=el.form;
    if(form?.id==='timeline-edit-form'){
      if(el.name==='ack')return;
      form.elements.ack.checked=false;
      preview(form);
    }else if(el.name==='timelineLane'||el.name==='timelineDate'){
      const target=$('#timeline-content');
      if(target)target.innerHTML=content($('[name="timelineDate"]').value,$('[name="timelineLane"]').value);
    }
  }

  function submit(form){
    if(form.id!=='timeline-edit-form'||form.isConnected===false)return;
    let plan;
    try{plan=changes(form);}catch(err){return H.formError(err.message);}
    const {op}=plan;
    if(op.original&&!op.remove&&!plan.moved){
      const current=T.rows(plan.rules,op.lane)[op.index];
      if(current.n===op.original.n&&current.step===op.original.step&&current.label===op.original.label)
        return home(op.date,op.lane);
    }
    if(plan.confirm&&!form.elements.ack.checked)return H.formError('请先核对影响范围并勾选确认。');
    return H.change(plan.op.remove?'已移除起点':'已保存日期规则',data=>{data.rules=plan.rules;});
  }

  function action(a,b){
    const {date=S.date,lane='term',index}=b?.dataset||{};
    if(a==='timeline-open'){
      const form=b?.form;
      return home(form?.id==='rules-form'?form.elements.from.value:date,lane);
    }
    if(a==='timeline-back'){
      const form=$('#timeline-edit-form');
      if(!form||form.dataset.changed==='1'&&!confirm('返回会放弃未保存的调整。继续返回？'))return;
      const meta=capture(form);return home(meta.date,meta.lane);
    }
    if(!allowedDate(date))return H.formError('请选择有效日期。');
    if(a==='timeline-day'||a==='timeline-future')return H.rulesForm(a==='timeline-day'?'day':'future',date);
    if(a==='timeline-edit'&&lanes.includes(lane)){
      const i=Number(index),rows=T.rows(S.data.rules,lane),original=i===-1?null:rows[i];
      if(!Number.isInteger(i)||i!==-1&&!original)return H.formError('此起点已更改，请重新打开时间线。');
      return editor({lane,index:i,original,date,sameDay:original?rows.filter(row=>row.from===original.from):null});
    }
  }
  H.modules.timeline={home,strip,action,event,submit,capture,reopen:editor,restored:preview};
})();
