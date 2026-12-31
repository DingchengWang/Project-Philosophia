(function(){
'use strict';
const H=Phi;
const {D,I,S,e,$,$$,key,button,iconBtn,input,select,tab,idk,dayText,shortDate,wd,sheet,formError,ask,hide,dateAttrs,countNames}=H;
const line=(a,ic,title,caption,attrs='',css='')=>button(a,`${I(ic,20)}<span><strong>${e(title)}</strong><small>${e(caption)}</small></span>${I('chevr',16)}`,'','option-row '+css,attrs);
const weak=()=>S.memory||!crypto?.subtle;
function search(){
  S.query='';S.searchLimit=100;S.otherLimit=100;
  sheet('search','搜索',`<label class="finder">${I('search',19)}<input type="search" aria-label="搜索全部内容" autocomplete="off" placeholder="输入标题、标记、日期或关键词…" id="search-input"></label>${button('find3-home',I('list',17)+'高级筛选与批量修改','','secondary small p3-search-advanced')}<div id="matches">${H.searchResults('')}</div>`,{cls:'finder-sheet',focus:'#search-input'});
}
function cacheText(){
  const status=S.cache?.status;
  return ({ready:'离线资源就绪',updated:'新版已就绪，刷新后生效',checking:'正在检查离线资源',installing:'正在保存离线资源',error:'离线资源尚未就绪',unavailable:'此入口不能离线启动'})[status]||'离线状态待检查';
  }
H.cacheText=cacheText;
function settings(){
  const offline=cacheText();
  const blocked=weak()?' disabled':'';
  const description=S.memory?'当前仅临时演示。退出示例后修改消失。':'此设备自动同步到私有测试仓库。传输前先在本机加密。请只写入虚构内容。';
  const names=S.data;
  sheet('settings','设置与备份',`<div class="info-card"><span>${I('shield',19)}${e(H.storeLabel())} · <span id="cache-status">${e(offline)}</span></span><p>${description}</p><small>${names.tasks.length} 条事项　${names.projects.length} 个项目　${names.refs.length} 份资料</small></div>
    ${line('tour','info','使用说明','日程、计划、记录、附件和同步。')}
    <h3 class="sheet-label">本机与隐私</h3>
    ${S.protected?line('lock','lock','立即锁定','需要本机口令才能重新打开。'):''}
    ${line('password','shield',S.protected?'管理本机口令':'设置本机口令',S.protected?'切到后台 1 分钟后重新解锁。':S.memory?'请先配对这台设备。':'当前会自动解锁，同一浏览器可读取日程。',blocked)}
    ${line('status','sync',S.memory?'如何配对':'同步与设备',S.memory?'返回配对入口。':'查看最近一次同步、重新授权或解除本机配对。')}
    <h3 class="sheet-label">计划与输入</h3>
    ${line('workspace-open','projects','计划工具','统一管理模板、重复安排、项目、附件和回顾。')}
    ${line('catalog-open','list','分类与模板','配置常用属性、多个模板和项目默认值。')}
    ${line('repeat-home','repeat','重复安排','按日、工作日、每周或每月生成，保留单次例外。')}
    ${line('timeline-open','calendar','计划时间线','管理历次起点和单日校正，预览未来周次。')}
    ${line('rules','calendar','周次与计数','分别设置学期、项目、阶段和三组日期计数。')}
    ${line('legend-settings','flag','颜色与标记','为五种优先色及 ⭕、❌ 设置含义。')}
    ${line('template-settings','copy','单个快捷模板',S.data.settings.quickTemplate?'已设置。调整预填值或清除模板。':'只预填常用属性，名称仍由你输入。')}
    <h3 class="sheet-label">导出与备份</h3>
    ${line('archive3-open','download','备份与归档','包含附件的加密备份、恢复预览与结构化归档。')}
    ${line('export-month','book','月度阅读版','导出不含长期资料的明文 HTML，离线阅读。')}
    ${line('export-full','download','仅备份日程','加密保存事项、记录和附件清单，不含附件原件。',blocked)}
    <p class="help">Φιλοσοφία · v0.4.0 · Phase III 功能测试<br>真实资料未经迁移。清除浏览器网站数据会移除配对和未上传的修改。</p>`,{cls:'settings-sheet'});
}
function status(){H.cloudStatus()}
const marks=['blue','pink','orange','purple','mint','circle','cross'];
function legendSettings(){
  const fields=marks.map(k=>{
    const name=H.colorNames[k],label=name|| (k==='circle'?'⭕':'❌');
    return `<label class="legend-line"><span>${name?`<i class="dot c-${k}"></i>`:''}${label}</span><input aria-label="${label} 的含义" maxlength="30" type="text" name="${k}" value="${e(S.data.settings.legend?.[k])}" placeholder="尚未命名"></label>`;
  }).join('');
  sheet('legend','颜色与标记',`<p class="help">给五种优先色和两个旧标记取名。留空会保留原样，名称用于选择、搜索和月报图例。修改名称适用于当前资料库，不会改变事项状态。</p>
  ${fields}
  <h3 class="sheet-label">固定含义</h3>
  <div class="plain-legend"><p>!　!!　!!!　紧急程度由低到高</p><p>√　完全由 AI 辅助　　√/　人机协作　　/　人工</p>
  <p>✅　本次完成　　↩︎　仍需跟进</p><p>“★”　独立额外星</p></div>`,{form:'legend-form',back:'settings',save:'保存标记'});
}
function tour(){
  sheet('tour','使用说明',`<div class="info-card"><strong>Φιλοσοφία · v0.4.0</strong><p>Phase III 仅使用虚构日程和虚构附件。配对后，各设备自动同步。临时示例与已配对的日程相互独立。</p></div>
  <div class="tour-lines">
  <h3>快速记录</h3><p>在今日页底部写一行，按回车或点发送。粘贴多行后，可以拆成多条。标题里的日期和斜杠保持原样。</p>
  <h3>分类、模板和重复安排</h3><p>点顶部的四格图标打开「计划工具」。将常用的项目、优先色、时段和执行方式存为模板，设为常用后可在今日页直接套用。重复安排可预览、跳过或单独改动某一天。</p>
  <h3>快速标记</h3><p>点事项旁的「···」可直接改标记。点名称打开详情，分别设置时段和截止时间。「完成并跟进」保留本次完成记录，同时加入跟进页。</p>
  <h3>看整周，再比较工作量</h3><p>进入「周记」查看周一到周日的所有安排，在清单和分栏间切换。整周共用一篇周记和周评。点「统计」比较各周、各月，可按项目、分类和执行方式筛选。点指标、柱形或日期核对事项。只有你填入的实际分钟数计入「本人用时」。</p>
  <h3>长期记录</h3><p>在「项目」录入分阶段目标和里程碑。在「资料库」用 # 标题分段，勾选清单或转成事项。打开「记录回顾」查看月、学期或年内的评分、起床、跑步和恢复日。</p>
  <h3>附件与归档</h3><p>事项、项目和资料可以关联同一份附件。每份原件限 20 MiB，其他设备首次打开原件需要联网。到「备份与归档」导出阅读版、结构化数据或含原件的加密备份。</p>
  <h3>自动同步</h3><p>本机保存后会自动上传密文。离线改动先留在这台设备，重新联网并打开应用后再传。若多台设备同时更改同一内容，可在「同步与设备」里选择要保留的版本。</p>
  <h3>跨月与阶段</h3><p>点日期跳转。点日期下方的周次或计数，可选择只改当天，或从这天开始推算。日评和周评各自记录。</p>
  <h3>安装应用</h3><p>先在 Safari 中添加到主屏幕或程序坞，从新图标打开后再配对。浏览器和安装后的应用可能各自保存数据。</p>
  <h3>键盘</h3><p>⌘ K 搜索　 ⇧⌘ K 高级筛选　 P 计划工具　 N 新建　 T 今天　 W 周记　 G 统计　 ← → 相邻日期<br>⌘ 回车 提交表单　 ⌘ Z 撤销最近修改</p>
  </div>`,{footer:button('settings','设置与备份','','secondary')+button('dismiss','开始体验','','primary')});
}

function settingsTemplate(){
  const x=S.data.settings.quickTemplate||{};
  sheet('template-settings','快捷设置',`${select('项目','project',[['','不关联'],...S.data.projects.map(p=>[p.id,p.name])],x.project)}
    <div class="pair">${input('开始时间','start',x.start,'time')}${input('结束时间','end',x.end,'time')}</div>${H.colors(x.color)}
    <div class="pair">${select('紧急程度','urgency',[[0,'无'],[1,'!'],[2,'!!'],[3,'!!!']],x.urgency||0)}${select('执行方式','mode',Object.keys(H.modes).map(k=>[k,H.modes[k][1]]),x.mode||'')}</div>
    <p class="help">新建事项时点「快捷设置」套用。模板不会带入上次的任务名称、完成状态、截止日期或跟进。</p>`,{form:'template-form',back:'settings',extra:S.data.settings.quickTemplate?button('rm-template','移除模板','','text-button destructive'):''});
}
function password(){
  if(weak())return;
  const x=S.protected;
  sheet('password',x?'管理本机口令':'设置本机口令',`<p class="help">口令仅用于这个浏览器。启用口令后，重新打开应用或离开 1 分钟需要解锁。在个人设备上可改为自动打开。</p>
    ${x?input('当前口令','old','','password','required autocomplete="current-password"')+H.check('信任此设备，下次自动打开','remove',false):''}
    ${input('新口令','pass','','password','minlength="8" required autocomplete="new-password" placeholder="至少 8 个字符"')}
    ${input('再次输入新口令','confirm','','password','required autocomplete="new-password"')}
    `,{form:'password-form',save:'保存口令',back:'settings',focus:x?'[name=old]':'[name=pass]'});
}
function archiveScreen(kind){
  if(kind==='month'){
    sheet('month-export','导出月度阅读版',`${input('选择月份','month',S.date.slice(0,7),'month','min="1901-01" max="2199-12" required pattern="[0-9]{4}-(0[1-9]|1[0-2])" placeholder="YYYY-MM"')}
    <p class="help">下载的是可直接打开的明文 HTML，包含所选月份的事项、日评和对应周评。请保存在安全的位置。它不能用来恢复整个资料库。</p>`,{back:'settings',form:'export-month-form',save:'下载 HTML'});
    return;
  }
  if(weak())return;
  sheet('archive','创建加密备份',`<p class="help">只备份已提交的测试日程，不含配对凭据、解密密钥或输入框草稿。请单独保管备份密码。</p>
    ${input('备份口令','pass','','password','minlength="8" required autocomplete="new-password"')}
    ${input('重复备份口令','confirm','','password','required autocomplete="new-password"')}`,{form:'export-form',save:'下载加密备份',back:$('.recovery-page')?'':'settings'});
}
function download(content,mime,name){
  const url=URL.createObjectURL(new Blob([content],{type:mime}));
  const a=document.createElement('a');a.href=url;a.download=name;a.hidden=true;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),120000);
}
const labelKeys=['term','project','phase'];
const labelNames=['学期','项目','阶段'];
const countLimit=9999999;
const steps=[[-1,'−1'],[1,'+1'],[0,'不变']];
const ruleDateOK=date=>D.isDate(date)&&date>='1901-01-01'&&date<='2199-12-31';
const fields=form=>Object.fromEntries(new FormData(form));
H.ruleDraftChanged=function(form){
  const base=JSON.parse(form.dataset.base),values=fields(form);
  return Object.keys(base).some(k=>k!=='from'&&values[k]!==base[k]);
};
function ruleDate(form){
  const date=form.elements.namedItem('from').value;
  if(!ruleDateOK(date))throw Error('请选择有效日期。');
  if(!form.isConnected||date!==JSON.parse(form.dataset.base).from)throw Error('日期已更改，请先重新载入当天设置。');
  return date;
}
function switchRuleScope(scope){
  const form=$('#rules-form');
  if(scope===form.dataset.scope)return;
  const from=ruleDate(form);
  if(H.ruleDraftChanged(form)&&!confirm('切换范围会放弃尚未应用的修改。继续切换？'))return;
  rulesForm(scope,from);
}
function removeEmptyOverride(r,date){
  const row=r.overrides?.[date];
  if(row&&Object.keys(row).every(k=>k==='counts'&&row.counts.every(n=>n===null)))delete r.overrides[date];
}
function revertDay(date){
  const form=$('#rules-form');
  if(!form||form.dataset.scope!=='day'||ruleDate(form)!==date)throw Error('请核对要恢复的日期。');
  H.change('已移除当天调整',d=>{
    const row=d.rules.overrides?.[date];
    if(!row)return;
    for(const key of [...labelKeys,'counts'])delete row[key];
    removeEmptyOverride(d.rules,date);
  });
}
function numericAttrs(value,min,max){
  // Imported finite values outside the editor's range must not prevent an
  // unrelated change. New values are checked again when applied.
  if(value!=null&&(!Number.isInteger(value)||value<min||value>max))return 'step="any"';
  return `step="1" min="${min}" max="${max}"`;
}
function rulesForm(scope='future',from=S.date){
  if(!ruleDateOK(from))throw Error('请选择有效日期。');
  const r=S.data.rules,one=scope==='day',values=D.labels(from,{...r,overrides:{}}),names=countNames();
  const ov=r.overrides?.[from]||{};
  const labelRows=labelKeys.map((k,i)=>{
    if(one)return input(`${labelNames[i]}显示文字`,k,ov[k]??'','text',`maxlength="50" placeholder="${e(ov[k]===''?'当天隐藏':values[k]||'沿用规则')}"`);
    const active=D.activeRule(r[k],from),n=active?active.n+D.diff(D.monday(from),D.monday(active.from))/7:1;
    return `<div class="rule-row">${input(`${labelNames[i]}名称`,k,active?.label||'','text','maxlength="42"')}${input(i===2?'阶段序号':'起始周次',k+'N',n,'number','required '+numericAttrs(n,1,9999))}</div>`;
  }).join('');
  const countRows=r.counts.map((rows,i)=>{
    const val=values.counts[i],current=one?ov.counts?.[i]:val;
    const attrs=numericAttrs(current,-countLimit,countLimit);
    if(one)return input(names[i],`c${i}`,current??'','number',`${attrs} placeholder="${val??'沿用规则'}"`);
    const step=D.activeRule(rows,from)?.step??1;
    const choices=steps.some(([n])=>n===step)?steps:[...steps,[step,String(step)]];
    const required=val==null?'placeholder="未启用"':'required';
    return `<div class="rule-row counts">${input(`名称 ${i+1}`,`name${i}`,names[i],'text','maxlength="24"')}${input('当天值',`c${i}`,val??'','number',attrs+' '+required)}${select('每日变化',`step${i}`,choices,step)}</div>`;
  }).join('');
  sheet('rules','周次与计数',`${tab('rule-scope',[['future','从这天开始'],['day','只调整当天']],scope,'tabs-wide')}
    ${input(one?'要校正的日期':'生效日期','from',from,'date',`required ${dateAttrs}`)}
    <p class="help">${one?'留空即沿用基准。只对这一天生效，不改变之后的日期。':'每周一推进周次。只保存更改的规则，已设的后续阶段独立生效。周次名称留空可隐藏。计数名称适用于所有日期。'}</p>
    <h3 class="sheet-label">三组周次与阶段</h3>${labelRows}
    <h3 class="sheet-label">每日计数</h3>${countRows}
    <div class="info-card rule-demo" id="rule-preview"></div>
    <p class="help">当前内置阶段和计数仅用于演示。单日调整优先于长期规则。改变生效日期会重新载入当天设置。</p>`,{
    form:'rules-form',data:key('scope',scope),save:'应用设置',extra:one?button('revert-day','恢复当天默认','','text-button',key('date',from)):''
  });
  const form=$('#rules-form');
  form.dataset.base=JSON.stringify(fields(form));
  previewRules(form);
}
function integerValue(value,min,max){
  const n=Number(value);
  if(!value?.trim()||!Number.isSafeInteger(n)||n<min||n>max)throw Error(`请填写 ${min} 到 ${max} 之间的整数。`);
  return n;
}
function newRules(form){
  const date=ruleDate(form),x=fields(form),base=JSON.parse(form.dataset.base),r=structuredClone(S.data.rules);
  const names=countNames().slice(),changed=k=>x[k]!==base[k];
  const count=k=>integerValue(x[k],-countLimit,countLimit);
  if(form.dataset.scope==='day'){
    if(!Object.keys(base).some(changed))return {r,names,date};
    const custom=r.overrides?.[date]||{counts:[null,null,null]};
    for(const k of labelKeys){
      if(!changed(k))continue;
      if(x[k].trim())custom[k]=x[k].trim();else delete custom[k];
    }
    r.counts.forEach((_,i)=>{
      const k='c'+i;
      if(!changed(k))return;
      custom.counts??=[null,null,null];
      custom.counts[i]=x[k]===''?null:count(k);
    });
    (r.overrides??={})[date]=custom;
    removeEmptyOverride(r,date);
  }else{
    function revise(rows,props){
      const active=D.activeRule(rows,date);
      if(active?.from===date)Object.assign(active,props);
      else{
        rows.push({from:date,...props});
        rows.sort((a,b)=>a.from.localeCompare(b.from));
      }
    }
    labelKeys.forEach(k=>{
      const index=k+'N';
      if(!changed(k)&&!changed(index))return;
      const label=changed(k)?x[k].trim():D.activeRule(r[k],date)?.label||'';
      const n=changed(index)?integerValue(x[index],1,9999):Number(base[index]);
      revise(r[k],{label,n});
    });
    r.counts.forEach((arr,i)=>{
      const k='c'+i,step='step'+i,name='name'+i;
      if(changed(name)){
        if(!x[name].trim())throw Error('请填写计数名称。');
        names[i]=x[name].trim();
      }
      if(!changed(k)&&!changed(step))return;
      if(!x[k]?.trim())throw Error('请填写计数的当天值，起点为零时请填 0。');
      const n=changed(k)?count(k):Number(base[k]);
      const daily=changed(step)?integerValue(x[step],-1,1):Number(base[step]);
      revise(arr,{n,step:daily});
    });
  }
  return {r,names,date};
}
function previewRules(form){
  const p=$('#rule-preview');if(!p)return;
  try{
    const {r,date}=newRules(form);
    p.innerHTML='<strong>预览</strong>'+[date,D.add(date,1),D.add(D.monday(date),7)].filter((d,i,a)=>ruleDateOK(d)&&a.indexOf(d)===i).map(dt=>{
      const l=D.labels(dt,r);return `<p>${shortDate(dt)}　${[l.term,l.project,l.phase].filter(Boolean).map(e).join(' · ')}　${l.counts.map(n=>n??'–').join(' / ')}</p>`;
    }).join('');
  }catch(err){p.textContent=err.message;}
}
function manageAction(action,b){
  const v=b.dataset.value;
  switch(action){
    case 'pick-date':sheet('pick','跳转日期',input('日期','iso',S.date,'date',`required ${dateAttrs}`),{form:'pick-form',cls:'dialog-compact',save:'打开当天',extra:button('now','回到今天','','text-button')});break;
    case 'rules':rulesForm();break;
    case 'rule-scope':switchRuleScope(v);break;
    case 'revert-day':revertDay(b.dataset.date);break;
    case 'search':search();break;
    case 'query':S.searchLimit=100;S.otherLimit=100;$('#search-input').value=v;$('#matches').innerHTML=H.searchResults(v);break;
    case 'more-results':H.moreMatches(b);break;
    case 'status':status();break;
    case 'settings':settings();break;
    case 'password':password();break;
    case 'legend-settings':legendSettings();break;
    case 'tour':tour();break;
    case 'template-settings':settingsTemplate();break;
    case 'rm-template':H.change('已移除自定义模板',d=>{delete d.settings.quickTemplate;});break;
    case 'export-month':archiveScreen('month');break;
    case 'export-full':archiveScreen('export');break;
    case 'reload':ask('重新载入？','未保存的修改将丢失。请先导出备份。','do-reload',{label:'重新载入',warn:true});break;
    case 'do-reload':location.reload();break;
    case 'retry-save':hide();H.persist();break;
    case 'lock':return H.lock();
  }
}
async function manageSubmit(form){
  const f=new FormData(form),value=n=>String(f.get(n)||'');
  const epoch=S.phase;
  const active=()=>form.isConnected&&epoch===S.phase&&!S.locked;
  switch(form.id){
    case 'pick-form':if(H.allowedDate(value('iso')))H.goDate(value('iso'));else formError('请输入有效日期。');break;
    case 'rules-form':{
      const {r,names}=newRules(form);H.change('已更新日期规则',d=>{d.rules=r;d.settings.counterNames=names;});break;
    }
    case 'legend-form':{
      const names=Object.fromEntries(marks.map(k=>[k,value(k).trim()]).filter(([,val])=>val));
      H.change('标记名称已保存',d=>{d.settings.legend=names;});break;
    }
    case 'template-form':{
      if(value('end')&&(!value('start')||value('start')===value('end')))return formError('请填写开始时间。');
      H.change('模板已保存',d=>{d.settings.quickTemplate={...d.settings.quickTemplate,project:value('project'),start:value('start'),end:value('end'),urgency:+value('urgency'),mode:value('mode'),color:value('color')};});break;
    }
    case 'password-form':{
      if(!value('remove')&&value('pass')!==value('confirm'))return formError('两次输入的口令不一致。');
      if(!value('remove')&&value('pass').trim().length<8)return formError('请设置至少 8 个字符的口令。');
      await H.waitSave();
      if(!active())return;
      const next=value('remove')?'':value('pass');
      await PhiVault.setPassword(value('old'),next);
      if(S.phase!==epoch)return;
      S.protected=!!next;H.localUpdated?.();if(active())hide();H.render();H.toast(next?'本机口令已启用':'本机将自动解锁');break;
    }
    case 'export-month-form':{
      const dt=value('month')+'-01';if(!H.allowedDate(dt))return formError('请选择 1901–2199 年间的有效月份。');
      download(PhiArchive.month(S.data,dt),'text/html;charset=utf-8',`Philosophia-${value('month')}.html`);hide();H.toast('已发起下载，请检查保存位置');break;
    }
    case 'export-form':{
      if(value('pass')!==value('confirm'))return formError('两次输入的备份口令不同。');
      if(value('pass').trim().length<8)return formError('请设置至少 8 个字符的备份口令。');
      const packet=await PhiVault.seal(S.data,value('pass'));
      if(!active())return;
      const serialized=JSON.stringify(packet);
      if(new Blob([serialized]).size>32*1024*1024)return formError('超出备份文件的 32 MB 上限。当前未导出，请保留原有数据。');
      download(serialized,'application/json',`Philosophia-${D.today()}-backup.json`);hide();H.toast('已发起下载，请妥善保存备份和口令');break;
    }
  }
}
Object.assign(H,{manageAction,manageSubmit,search,settings,rulesForm,previewRules,status,download});
})();
