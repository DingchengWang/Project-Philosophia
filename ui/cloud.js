(function(){
 'use strict';
 const H=Phi,{S,I,$,e,sheet,button,formError,input,hide,ask}=H;
 const copy={
   offline:['离线 · 已存本机','暂时无法连接 GitHub。请保留这台设备上的数据，联网并打开应用后会自动重试。'],
   media:['上传附件中','正在加密传输附件并核对原件。确认内容无误后，才会同步相应的日程和资料。'],
   synced:['已同步','已确认本机记录和远端密文一致。其他设备在打开、返回前台或定时检查时会自动更新。'],
   syncing:['正在核对','正在向 GitHub 核对版本。关闭前请等待「已同步」。'],
   pending:['已存本机 · 待传','本机已保存改动，稍后会合并连续编辑并自动上传。'],
   waiting:['等待更新','请先完成当前编辑。已保留你的输入，空闲后会继续同步。'],
   conflict:['请核对修改','同一内容出现了不同的修改。请选择要保留的版本，其他独立修改会自动合并。'],
   rate:['稍后重试','GitHub 正在限制访问频率。应用会在允许的时间自动重试。'],
   missing:['远端文件缺失','未找到个人日程文件。为保护已有数据，已暂停同步，不会用空日程重建。'],
   integrity:['未通过验证','无法验证云端密文与这台设备的密钥。已停止读写，请保留本机数据。'],
   identity:['同步已暂停','仓库身份或路径发生变化，已停止读写。'],
   rollback:['版本需检查','远端版本较旧或版本信息不一致。已停止读写，请先导出本机备份。'],
   public:['同步已暂停','日程仓库不再是私有仓库。已停止读写。'],
   denied:['需更新授权','GitHub 未允许访问。请核对令牌期限和所选仓库，必要时在 Mac 生成新的配对码。'],
   invalid_response:['未能验证','GitHub 返回的文件或仓库信息不完整，已暂停同步。'],
   rejected:['请求被拒绝','GitHub 未接受本次写入。请保留当前数据，检查仓库和凭据后再试。'],
   retry:['连接中断','未能确认远端状态，稍后会自动重试。本机记录仍在。'],
   local:['需检查本机','未能确认本机存储状态，请先检查本机记录。'],
   too_large:['已达同步上限','日程压缩加密后仍超出 950 KB，或设备不支持压缩。修改已在本机保留。请撤销大批改动，或先备份再减少内容。'],
   candidate:['内容需检查','待传记录未通过校验，或本机缺少原附件。请保留备份，检查附件库和待传内容。'],
   origin:['请从原图标打开','请直接打开个人日程网址，或从已安装的应用图标进入。'],
   pair:['配对失败','配对信息无效或密码不正确。请核对配对码或 .phipair 文件。'],
   locked:['未解锁','请先在本机解锁。'],
   demo:['临时示例','演示与私有仓库隔离。关闭页面会清除本次修改。'],
   error:['本机未保存','本机尚未确认写入。请保留页面并重试保存，也可先导出加密备份。'],
   stale:['页面已过期','其他窗口已更新数据或授权。请保留草稿或备份当前副本，再重新打开。'],
   saving:['正在保存','正在把修改加密存入本机。']
 };
 const getCode=()=>S.memory?'demo':S.write==='pending'?'saving':['stale','error'].includes(S.write)?S.write:S.cloud.code;
 const cloudLabel=()=>copy[getCode()]?.[0]||'连接中';
 const cloudMessage=(code,pairing=false)=>(pairing?({offline:'无法连接 GitHub，请恢复网络后重新提交配对。',rate:'GitHub 暂时限制访问，请稍后重新提交配对。',aborted:'连接超时，请重新提交配对。'})[code]:null)||copy[code]?.[1]||'未能连接私有日程仓库。请检查网络及配对信息后重试。';
 const cloudIcon=()=>['synced','locked'].includes(getCode())?'shield':['pending','syncing','saving'].includes(getCode())?'sync':'info';
 const time=n=>n?new Date(n).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}):'尚未确认';
 const explain=code=>cloudMessage(code)+(code==='rate'&&S.cloud.nextAt?' 下次尝试 '+time(S.cloud.nextAt)+'。':'');
 function paintCloud(){
   const code=getCode(),line=$('#cloud-line');
   if(line){
     const preview=code==='demo',conflict=code==='conflict',normal=['synced','syncing','pending','saving'].includes(code);
     const copy=preview?'临时示例 · 离开后不保存':conflict?`有 ${S.cloud.count} 处修改需要选择`:
         normal?'个人日程 · 端到端加密':cloudLabel();
     const action=conflict?'resolve-cloud':preview?'leave-example':'status';
     const btn=preview?'退出示例':conflict?'核对修改':normal?cloudLabel():'查看状态';
     const markup=`<span>${e(copy)}</span>`+button(action,`${I(conflict?'rightup':cloudIcon(),14)}${e(btn)}`,'','line-control');
     line.hidden=false;
     line.classList.toggle('is-ok',normal);
     if(line.dataset.for!==code+'|'+copy+'|'+btn){line.innerHTML=markup;line.dataset.for=code+'|'+copy+'|'+btn;}
   }
   if(S.overlay!=='status')return;
   const card=$('#sync-summary');
   if(card){
     $('.sync-label',card).textContent=cloudLabel();
     $('.sync-info',card).textContent=explain(code);
     if(!S.memory){
       const cfg=PhiVault.cloud();
       $('.sync-ref',card).textContent=cfg?`已确认版本 ${cfg.rev}　·　${time(S.cloud.checkedAt||cfg.confirmedAt)}`:'';
       $('#open-resolution').hidden=code!=='conflict';
       $('#local-retry').hidden=code!=='error';
       $('#stale-open').hidden=code!=='stale';
     }
   }
 }
 const line=(a,ic,name,desc,extra='')=>button(a,`${I(ic,18)}<span><strong>${e(name)}</strong><small>${e(desc)}</small></span>${I('chevr',14)}`,'','option-row',extra);
 function cloudStatus(){
   const cache=`<span id="cache-status">${e(H.cacheText())}</span>`;
   const actions=S.memory?`${line('leave-example','rightup','退出临时示例','返回配对日程或首次使用的配对入口。')}`:
      `${line('resolve-cloud','edit','核对修改','查看两种版本，逐项选择。',' id="open-resolution" hidden')}
       ${line('retry-save','sync','重试保存','先把修改安全存到本机。',' id="local-retry" hidden')}
       ${line('reload','sync','重新载入','请先复制未提交的草稿。',' id="stale-open" hidden')}
       <section class="sync-facts">
        <div>${I('lock',16)}<span>私有仓库</span><strong>GitHub · 密文</strong></div>
        <div>${I('shield',16)}<span>本机保护</span><strong>${S.protected?'密码解锁':'信任此设备'}</strong></div>
        <div>${I('mac',16)}<span>离线使用</span><strong>${cache}</strong></div>
        ${Object.values(S.data.sources||{}).some(src=>src.assets?.length)?'<div>'+I('clip',16)+'<span>原文附件</span><strong id="offline-originals">'+e(S.originalStatus||'同步后自动补齐')+'</strong></div>':''}
       </section>
       ${H.draftDays?.().length?`<div class="notice">未提交的草稿仅保留在此窗口。${H.draftDays().map(dt=>button('draft-day',e(dt),'','secondary small',H.key('date',dt))).join('')}</div>`:''}
       ${line('cloud-now','sync','检查更新','平时会自动同步。此操作可提前检查。')}
       ${line('renew-cloud','shield','更新授权','粘贴新配对码或选取文件，保留本机修改。')}
       ${line('archive3-backup','download','导出加密备份','可包含附件原件，不含设备授权、主密钥和草稿。')}
       ${line('detach-cloud','rightup','解除此设备配对','仅移除此浏览器或应用中的个人日程。')}
       <p class="help">设备在本机加密后才上传。GitHub 可见提交时间和文件大小。关闭应用会暂停同步，重新打开时自动核对最新版本。</p>`;
   sheet('status','同步与设备',`<div class="info-card" id="sync-summary"><span>${I('shield',18)}<b class="sync-label"></b></span><p class="sync-info"></p><small class="sync-ref"></small></div>${actions}`,{cls:'settings-sheet',context:'Φιλοσοφία · 个人日程'});
   paintCloud();
 }
 function describe(value,missing){
   if(missing)return '已删除';
   if(value===null)return '未填写';
   if(typeof value==='boolean')return value?'是':'否';
   if(typeof value!=='object'){const text=String(value);return text.length>1800?text.slice(0,1800)+'…（仅显示前 1800 字）':text||'空白'}
   if(Array.isArray(value))return value.map(v=>describe(v)).join('、')||'空列表';
   if('date' in value&&('start' in value||'end' in value)&&Object.keys(value).every(k=>['date','start','end'].includes(k))){
     return [value.date,[value.start,(value.end&&value.start&&value.end<value.start?'次日 ':'')+(value.end||'')].filter(Boolean).join(' – ')].filter(Boolean).join('\n');
   }
   const names={title:'标题',note:'备注',date:'日期',start:'开始',end:'结束',done:'完成',completedOn:'完成日',completedAt:'原勾选时间',follow:'跟进',followDate:'跟进日',name:'名称',body:'内容',color:'颜色',project:'项目',urgency:'紧急程度',mode:'执行方式',rating:'评分',extra:'额外星',label:'阶段',from:'自',n:'计数',workLog:'本人用时',wake:'起床',run:'跑步',description:'说明',starred:'置顶'};
   return Object.entries(value).filter(([k])=>!['id','key','hash','token','secret','access','iv','salt','ciphertext'].includes(k)).map(([k,v])=>(names[k]||k)+'　'+describe(v)).join('\n')||'空白';
 }
 function conflictSheet(){
   const clash=H.cloudConflicts();
   if(!clash){H.toast('版本有变化，正在重新核对');H.checkCloud();return;}
   const rows=clash.rows.map((r,i)=>{
     const [group,id]=r.path;
     const item=Array.isArray(S.data[group])?S.data[group].find(x=>x.id===id):null;
     const key=r.path.at(-1),colors={...H.colorNames,circle:'⭕',cross:'❌'};
     const tags=[item?.title||item?.name||r.base?.title||r.base?.name||'',item?.date||r.base?.date||'',
       ...r.path.filter(x=>PhiDate.isDate(x))];
     if(group==='reflections'){
       const row=S.data.reflections?.[id]||r.base;
       tags.push(row?.label||id,[row?.start,row?.end].filter(Boolean).join(' – '));
     }
     if(['series','categories','templates'].includes(group)){
       const row=Object.hasOwn(S.data[group]||{},id)?S.data[group][id]:r.base;
       tags.push(row?.template?.title||row?.name||'');
     }
     if(r.path.includes('checklist'))tags.push(item?.checklist?.[r.path[3]]?.text||'清单条目');
     if(r.path.includes('legend'))tags.push(colors[key]||key);
     if(r.path.includes('counts')||r.path.includes('counterNames')){
       const slot=r.path.find(x=>/^[012]$/.test(x));
       if(slot!==undefined)tags.push('计数 '+('ABC'[+slot])+' · '+H.countNames()[+slot]);
     }
     if(r.path.includes('overrides'))tags.push(({term:'学期',phase:'阶段',project:'项目'})[key]||'');
     const ctx=tags.filter(Boolean).join(' · ');
     function display(which){
       const missing=r[which+'Missing'], x=r[which];
       if(group==='version'&&key==='snapshot')return which==='local'?'本机完整日程':which==='remote'?'远端完整日程':'上次共同版本';
       if(group==='files'&&!missing)return x?.name?'附件 · '+x.name+'　'+(x.size??0)+' 字节':'保留附件或关联';
       if(missing)return which==='base'?'原先未设置':'已删除';
       if(typeof x==='string'&&key==='project')return (which==='remote'?clash.projects:S.data.projects)?.find(p=>p.id===x)?.name||
         S.data.projects.find(p=>p.id===x)?.name||(!x?'未归项目':'已移除的项目');
       if(key==='color'&&typeof x==='string')return colors[x]||'无高亮';
       if(key==='mode'&&typeof x==='string')return H.displayMode(x)[1];
       if(r.path.includes('workLog')&&typeof x==='number')return x+' 分钟';
       return describe(x,false);
     }
     const radio=(key,label)=>`<label><input type="radio" name="pick-${i}" value="${key}" required><span><b>${label}</b><span>${e(display(key))}</span></span></label>`;
     return `<fieldset><legend>${e(r.label)}${ctx?`<small>${e(ctx)}</small>`:''}</legend>
       ${r.label==='项目及新增关联'?'<p class="help">选择删除项目时，项目下的事项仍会保留，只移除项目关联。</p>':''}<div class="cloud-choices">${radio('local','这台设备')}${radio('remote','其他设备')}</div>
       <details><summary>查看修改前的内容</summary><p>${e(display('base'))}</p></details></fieldset>`;
   }).join('');
   sheet('conflict','核对修改',`<p class="help">两台设备分别修改了相同的内容。每处选择一版保留。${clash.rows.some(r=>r.path[0]==='version'&&r.path[1]==='snapshot')?'本次需整份选择，另一份的独立修改也会被替换。请先备份。':'未冲突的修改会一并保存。'}</p>${rows}`,
     {form:'conflict-form',save:'确认并同步',data:`data-stamp="${clash.stamp}"`,cls:'conflict-sheet'});
 }
 function submitConflict(form){
   const current=H.cloudConflicts();
   if(!current||current.stamp!==Number(form.dataset.stamp)){
     hide();H.toast('出现新的修改，请重新选择。');H.checkCloud();return;
   }
   const f=new FormData(form),answers={};
   for(const [i,row] of current.rows.entries()){
     const v=f.get('pick-'+i);
     if(!['local','remote'].includes(v))return formError('请为每一处修改选择要保留的版本。');
     answers[row.id]=v;
   }
   H.resolveCloud(answers,current.stamp);
 }
 function cloudAction(a){
   switch(a){
     case 'leave-example':ask('退出临时示例？','当前是独立示例。此页的临时更改不会保留。','leave-demo-now',{label:'退出示例',back:'dismiss'});break;
     case 'leave-demo-now':location.replace(PhiCloud.site);break;
     case 'resolve-cloud':conflictSheet();break;
     case 'cloud-now':H.checkCloud();break;
     case 'renew-cloud':
       sheet('renew','更新授权',`<p class="help">在 Mac 配对工具里选「新建授权」，默认永不过期。更新后会保留本机日程、未上传的修改和本机解锁密码。</p>
       ${PhiWelcome.source()}${input('配对密码','pass','','password','required autocomplete="off"')}`,{form:'renew-form',save:'确认更新',back:'status'});
       PhiWelcome.bindSource($('#renew-form'));break;
     case 'detach-cloud':ask('解除此设备配对？','这会移除当前应用保存的个人日程和授权。其他设备及私有仓库中的日程将保留。再次连接需要配对码或文件，以及配对密码。','detach-confirm',{label:'解除配对',warn:true,back:'status'});break;
     case 'detach-confirm':Promise.resolve().then(H.releaseDevice).catch(err=>formError(err.message));break;
     default:return false;
   }
   return true;
 }
 Object.assign(H,{cloudLabel,cloudIcon,cloudMessage,cloudAction,cloudStatus,paintCloud,submitConflict});
})();
