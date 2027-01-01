(function(){
  'use strict';
  const D=PhiDate,I=PhiIcon;
  const params=new URLSearchParams(location.search);
  const sizes=[['mac','Mac'],['ipad','iPad'],['iphone','iPhone']];
  const S={
    data:null,date:D.today(),month:D.today(),view:'today',project:'',device:'mac',
    filter:'all',followFilter:'all',refFilter:'全部',query:'',draft:'',locked:true,memory:false,protected:false,
    weekStyle:'list',periodKind:'week',metric:'planned',graphEnd:'',statsLimit:24,statsDay:'',statsProject:'',statsCategory:'',statsMode:'',statsGroup:'project',statsSource:'local',weekFilter:'all',
    phase:0,visibleGroups:{},hasUndo:false,write:'saved',cache:null,overlay:'',inspect:null,pending:null,focusBefore:null
  };
  const nav=[['today','今日'],['week','周记'],['calendar','日历'],['stats','统计'],['follow','跟进'],['projects','项目'],['library','资料库']];
  const colorNames={none:'无高亮',blue:'蓝色',pink:'粉色',orange:'橙色',purple:'紫色',mint:'薄荷绿'};
  const modes={ai:['√','完全由 AI 辅助'],mix:['√/','人机协作'],manual:['/','全人工'],'':['','未指定']};
  const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const uid=()=>globalThis.crypto?.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  const cx=(...items)=>items.filter(Boolean).join(' ');
  const $=(sel,r=document)=>r.querySelector(sel), $$=(sel,r=document)=>[...r.querySelectorAll(sel)];
  const key=(label,name)=>` data-${label}="${e(name)}"`;
  const button=(a,body,label='',cls='',attrs='')=>`<button type="button" data-act="${a}" class="${cls}"${label?` aria-label="${e(label)}" title="${e(label)}"`:''}${attrs}>${body}</button>`;
  const iconBtn=(a,icon,label,attrs='',cls='',n=18)=>button(a,I(icon,n),label,`ib ${cls}`,attrs);
  const options=(values,val)=>values.map(([id,title])=>`<option value="${e(id)}"${id===val?' selected':''}>${e(title)}</option>`).join('');
  const input=(label,name,value='',type='text',more='',klass='')=>`<label class="field ${klass}"><span>${e(label)}</span><input name="${name}" type="${type}" value="${e(value)}" ${more}></label>`;
  const area=(label,name,value='',more='',rows=3)=>`<label class="field"><span>${e(label)}</span><textarea name="${name}" rows="${rows}" ${more}>
${e(value)}</textarea></label>`;
  const select=(label,name,opts,value='',className='')=>`<label class="field ${className}"><span>${e(label)}</span><select name="${name}">${options(opts,value)}</select></label>`;
  const tab=(group,choices,val,cls='')=>`<div class="seg ${cls}">${choices.map(([id,t])=>button(group,e(t),'',val===id?'active':'',key('value',id)+` aria-pressed="${val===id}"`)).join('')}</div>`;
  const check=(label,name,value,extra='',className='')=>`<label class="switch ${className}"><input type="checkbox" name="${name}"${value?' checked':''} ${extra}><span class="switch-mark"></span><span>${label}</span></label>`;
  const dateParts=iso=>iso.slice(0,10).split('-').map(Number);
  const wd=iso=>'一二三四五六日'[D.diff(iso,D.monday(iso))];
  const dayText=(iso,year=false)=>{if(!iso)return '';const [y,m,d]=dateParts(iso);return `${year?y+' 年 ':''}${m} 月 ${d} 日`;};
  const shortDate=iso=>iso?`${+iso.slice(5,7)}/${+iso.slice(8,10)}`:'';
  const daysOfWeek=(start=D.monday(S.date))=>Array.from({length:7},(_,i)=>D.add(start,i));
  const asDate=(fmt,iso)=>`${fmt} ${shortDate(iso)}`;
  const find=(k,id)=>S.data[k].find(x=>x.id===id);
  const proj=id=>find('projects',id);
  const tasksAt=date=>S.data.tasks.filter(t=>t.date===date);
  const followups=()=>S.data.tasks.filter(t=>t.follow&&!globalThis.PhiFollow3?.isHistorical?.(t,D.today(),'followDate')).sort((a,b)=>(a.followDate||'9999').localeCompare(b.followDate||'9999')||a.date.localeCompare(b.date));
  const dueFollow=()=>followups().filter(t=>t.followDate&&t.followDate<=D.today());
  const legendName=k=>{
    const name=({circle:'⭕',cross:'❌'})[k]||colorNames[k]||'';
    const description=S.data?.settings?.legend?.[k];
    return name+(description?' · '+description:'');
  };
  const colors=(val,project=false)=>`<fieldset class="palette"><legend>${project?'项目颜色':'优先色'} <small id="meaning">${!project?e(S.data?.settings?.legend?.[val]||''):''}</small></legend><div>${Object.entries(colorNames).map(([k,name])=>`<label class="swatch c-${k}" title="${e(project?name:legendName(k))}"><input type="radio" name="color" value="${k}" aria-label="${e(project?name:legendName(k))}"${k===(val||'none')?' checked':''}><span>${I('check',16)}</span></label>`).join('')}</div></fieldset>`;
  const stars=(event,score=0,extra=false,cls='')=>`<div class="stars ${cls}" role="group" aria-label="${event.includes('week')?'周评':'日评'}">${[1,2,3,4,5].map(n=>button('rate',I('star',22),`${n} 星${n===score?'，再按清空':''}`,n<=score?'gold':'',key('where',event)+key('n',n)+` aria-pressed="${score===n}"`)).join('')}${button('rate',extra?'“★”':I('plus',15),extra?'移除额外星':'标记额外星',`extra ${extra?'gold':''}`,key('where',event)+key('n',0)+` aria-pressed="${!!extra}"`)}</div>`;
  const allowedDate=dt=>D.isDate(dt)&&dt>='1901-01-01'&&dt<='2199-12-31';
  const fullShort=iso=>iso?iso.slice(0,4)+'/'+shortDate(iso):'';
  const starText=r=>r&&r.rating?`${'★'.repeat(r.rating)}${r.extra?'“★”':''}`:r?.extra?'“★”':'';
  const empty=(icon,title,desc='',action='',label='')=>`<div class="empty"><span class="empty-art">${I(icon,26)}</span><b>${e(title)}</b>${desc?`<p>${e(desc)}</p>`:''}${action?button(action,I('plus',16)+e(label),'','subtle'):''}</div>`;
  const head=(title,sub='',actions='')=>`<header class="page-head"><div><h1>${e(title)}</h1>${sub?`<p>${e(sub)}</p>`:''}</div>${actions}</header>`;
  const currentMonth=iso=>`${iso.slice(0,4)} 年 ${+iso.slice(5,7)} 月`;
  const idk=id=>key('id',id);
  const dateAttrs='min="1901-01-01" max="2199-12-31"';
  const fkey=(k,fields=[])=>String(fields.reduce((s,f)=>s+' '+(k[f]||''),'')).normalize('NFKC').toLocaleLowerCase();
  const tally=ts=>({total:ts.length,done:ts.filter(t=>t.done).length});
  const displayMode=mode=>modes[mode]||modes[''];
  const sortTimed=(a,b)=>(a.start||'99').localeCompare(b.start||'99');
  const countNames=()=>S.data.settings.counterNames||['计数 A','计数 B','计数 C'];
  // UTF-16 offsets share the source reader's index. Render the recorded
  // color boundaries while a title and its selected priority are unchanged.
  const colorIndexes=new WeakMap();
  function mark(text,color,task){
    const src=task?.origin&&S.data?.sources?.[task.origin.month];
    const plain=()=>`<span class="highlight c-${color||'none'}">${e(text)}</span>`;
    if(!src||!text||!globalThis.PhiOrigin4?.rich)return plain();
    const line=task.origin.line,body=src.lines[line];
    const pos=body?.indexOf(text);
    if(pos==null||pos<0)return plain();
    let index=colorIndexes.get(src);
    if(!index){
      index=new Map();
      for(const range of src.runs){
        const n=range[0];
        if(!index.has(n))index.set(n,[]);
        index.get(n).push(range);
      }
      colorIndexes.set(src,index);
    }
    const pieces=[];
    for(const [n,a,b,tint] of index.get(line)||[]){
      if(tint==='none'||b<=pos||a>=pos+text.length)continue;
      const l=Math.max(0,a-pos),r=Math.min(b-pos,text.length);
      if(!text.slice(l,r).trim())continue;
      const prev=pieces.at(-1);
      if(prev&&prev[2]===l&&prev[3]===tint)prev[2]=r;
      else pieces.push([n,l,r,tint,0]);
    }
    if(!pieces.length||pieces[0][3]!==color)return plain();
    if(pieces.length===1&&pieces[0][1]===0&&pieces[0][2]===text.length)return plain();
    return `<span class="highlight c-none o4-title">${PhiOrigin4.rich(text,pieces)}</span>`;
  }
  const uidLabel=(type='')=>`p-${type}-${uid()}`;
  globalThis.Phi={modules:Object.create(null),D,I,S,nav,sizes,colorNames,modes,e,uid,cx,$,$$,key,button,iconBtn,options,input,area,select,tab,check,dateParts,wd,dayText,shortDate,daysOfWeek,asDate,find,proj,tasksAt,followups,dueFollow,colors,stars,starText,empty,head,currentMonth,idk,dateAttrs,fkey,tally,displayMode,sortTimed,countNames,mark,uidLabel,allowedDate,fullShort,legendName};
})();
