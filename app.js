(function(){
'use strict';
if(globalThis.PhiOffline?.incomplete?.()!==false){
  document.querySelector('#app').innerHTML='<main class="lockpage"><section class="unlock"><h1>未能完整载入</h1><p>本机记录已保留，请联网后重新打开。</p><a href="./index.html">重新载入</a></section></main>';
  return;
}
const H=Phi;
const {D,I,S,e,$,$$,key,button,iconBtn,hide,sheet,formError,ask,dayText,shortDate,stars,proj,find,markup,autoFit,wd,allowedDate}=H;
const app=$('#app'),viewport=$('#device'),preview=$('#preview'),overlay=$('#overlay'),notice=$('#message');
const historyStack=[];
let serial=0, latest=Promise.resolve(), feedback, lockedBusy=false, hidingSince=0, needsLock=false, parked=false, lastHidden=0, formBusy=false, shadowFallback=null;
let drafts={},watcher=null,recovering=false;
let synchronizer=null, welcome=null, upgrading=false, revisions=null;
S.cloud={code:'locked',checkedAt:0};
// Private originals are not part of the public service-worker cache. On a
// confirmed foreground sync, fetch just the missing files linked to a source.
// Do not block opening the schedule or capture a credential in a timer.
let originalTransfer=null, originalKey='', retryOriginalsAt=0;
function sourceManifest(){
  const files=new Map();
  for(const src of Object.values(S.data?.sources||{})){
    for(const asset of src.assets){
      const item=S.data.files?.[asset.file];
      if(item)files.set(item.id,item);
    }
  }
  return files;
}
function originalStatus(value){
  S.originalStatus=value;
  const status=$('#offline-originals');
  if(status)status.textContent=value;
}
function pauseOriginals(){
  if(!originalTransfer)return;
  originalTransfer.abort();originalTransfer=null;
  originalKey='';retryOriginalsAt=0;
}
H.manualOriginals=()=>{
  pauseOriginals();
  // A user-triggered verification takes precedence, including cancellation.
  originalKey=[...sourceManifest().keys()].sort().join(',');
};
H.originalStatus=originalStatus;
async function cacheOriginals(){
  if(S.memory||S.data?.settings?.sample!==false||!maySync()||!synchronizer||
     originalTransfer||navigator.onLine===false||Date.now()<retryOriginalsAt)return;
  const all=sourceManifest();
  const stamp=[...all.keys()].sort().join(',');
  if(!all.size){originalKey='';originalStatus('');return}
  if(stamp===originalKey)return;
  const controller=originalTransfer=new AbortController();
  const {signal}=controller,phase=S.phase;
  const current=()=>originalTransfer===controller&&!S.locked&&S.phase===phase&&!signal.aborted&&
    !document.hidden&&S.data?.settings?.sample===false;
  const deadline=setTimeout(()=>controller.abort(),180000);
  try{
    const stored=new Set(await PhiFiles.list());
    if(!current())return;
    const missing=Object.fromEntries([...all].filter(([id])=>!stored.has(id)));
    const left=Object.keys(missing).length,total=all.size;
    let hits=total-left;
    if(left){
      originalStatus('保存中 · '+hits+' / '+total);
      let api;
      const result=await PhiFiles.cacheAll({files:missing},()=>api??=H.filesTransport(),signal,progress=>{
        if(!current())return;
        if(progress.lastOK)H.modules.files?.markCached?.(progress.lastId);
        originalStatus('保存中 · '+(hits+progress.cached)+' / '+total);
      });
      if(!current())return;
      hits+=result.cached;
    }
    if(stamp!==[...sourceManifest().keys()].sort().join(','))return;
    if(hits===total){
      originalKey=stamp;
      originalStatus(total+' 份可离线查看');
    }else{
      retryOriginalsAt=Date.now()+120000;
      originalStatus('已保存 '+hits+' / '+total+' · 可在附件库重试');
    }
  }catch{
    if(current()){
      retryOriginalsAt=Date.now()+120000;
      originalStatus('暂未补齐 · 可在附件库重试');
    }
  }finally{
    clearTimeout(deadline);
    if(originalTransfer===controller){
      originalTransfer=null;
      if(signal.aborted){retryOriginalsAt=Date.now()+60000;originalStatus('等待续传')}
    }
  }
}
function onSync(info){
  S.cloud=info;
  document.documentElement.dataset.cloudState=info.code;
  updateStoreUI();
  if(info.code==='synced')void cacheOriginals();
  if(info.code==='offline')pauseOriginals();
}
function stopCloud(){
  revisions=null;
  pauseOriginals();originalKey='';retryOriginalsAt=0;originalStatus('');
  synchronizer?.stop();synchronizer=null;
  S.cloud={code:'locked',checkedAt:0};
  document.documentElement.dataset.cloudState='locked';
}
function maySync(){
  return !S.memory&&!S.locked&&!recovering&&!lockedBusy&&!formBusy&&!needsLock&&!parked&&
    !hidingSince&&!document.hidden&&S.write==='saved';
}
function allowRemote(){
  return maySync()&&(!S.overlay||S.overlay==='status')&&!S.draft&&!composing&&!demoActive();
}
function showSynced(data,fromOtherWindow=false){
  S.data=data;
  if(S.project&&!proj(S.project))S.project='';
  if(S.refFilter!=='全部'&&!data.refs.some(r=>r.category===S.refFilter))S.refFilter='全部';
  if(S.statsSource!=='demo'&&S.statsProject?.startsWith('p:')&&!proj(S.statsProject.slice(2)))S.statsProject='';
  historyStack.length=0;S.visibleGroups={};clearToast();render();
  toast(fromOtherWindow?'已读取此设备上其他窗口的更改':'已收到其他设备的更改');
}
async function saveRemote(data,cloud,visible){
  if(!maySync()||visible&&!allowRemote())throw Object.assign(new Error('稍后重试'),{code:'LOCKED'});
  if(visible)showSynced(data);
  await persist(cloud);
  if(S.write!=='saved')throw Object.assign(new Error('仍在保存本机修改'),{code:'UNAVAILABLE'});
}
function startCloud(){
  if(S.memory||S.locked||recovering||synchronizer)return;
  synchronizer=PhiCloud.create({
    active:maySync,canApply:allowRemote,getData:()=>S.data,
    before:async()=>{await latest;await watcher?.check();await latest;},
    notify:onSync,commit:saveRemote
  });
}
H.cloudConflicts=()=>synchronizer?.conflicts();
H.checkCloud=()=>synchronizer?.recheck();
H.resolveCloud=(choices,stamp)=>{
  if(!synchronizer||synchronizer.conflicts()?.stamp!==stamp){
    hide();toast('内容又有更新，请重新核对两边的修改。');return;
  }
  synchronizer.resolve(choices,stamp);
  hide();onSync({code:'syncing',checkedAt:S.cloud.checkedAt});
};
function releaseDevice(){
  const cloud=PhiVault.cloud();
  if(!synchronizer||synchronizer.busy||S.cloud.code!=='synced'||!cloud||cloud.intent||cloud.observed||cloud.review||
     S.write!=='saved'||S.draft||Object.keys(drafts).length||!PhiCloud.equal(S.data,cloud.base))
    throw new Error('请先提交草稿，确认设备联网且显示「已同步」后再解除配对。');
  stopCloud();lockedBusy=true;
  return PhiVault.detach().then(()=>{
    watcher?.notify();watcher?.stop();watcher=null;
    PhiVault.lock();lockedBusy=false;S.locked=true;S.data=null;location.reload();
  }).catch(err=>{
    lockedBusy=false;maybeLock();startCloud();
    if(err.code==='STALE')handleSaveError(err);
    throw new Error('本机版本已有变化，未解除配对。请先重新打开。');
  });
}
H.releaseDevice=releaseDevice;
async function fetchPair(text,password){
  const controller=new AbortController(),limit=setTimeout(()=>controller.abort(),35000);
  try{return await PhiCloud.connect(text,password,controller.signal)}
  catch(err){throw new Error(H.cloudMessage(err.code,true))}
  finally{clearTimeout(limit)}
}
async function renew(form){
  if(S.locked||S.memory||S.write!=='saved')throw new Error('请等待本机存储完成。');
  const text=await PhiWelcome.readSource(form),pw=form.elements.pass.value;
  form.elements.pass.value='';
  if(!pw)throw new Error('请输入对应的配对密码。');
  stopCloud();
  try{
    const latestHead=await fetchPair(text,pw),old=PhiVault.cloud();
    if(!old||old.access.secret!==latestHead.access.secret||latestHead.rev<old.rev||
      latestHead.rev===old.rev&&latestHead.sha!==old.sha)throw new Error('配对信息属于其他日程或远端版本回退，已保留现有设置。');
    await PhiVault.save(S.data,{...old,access:latestHead.access});
    localUpdated();hide();toast('已更新本机授权，保留所有未传修改。');
  }finally{startCloud()}
}
function welcomeScreen(){
  S.locked=true;
  document.documentElement.dataset.cloudState='welcome';
  welcome=PhiWelcome.start({host:app,
    preview(){
      welcome.close();welcome=null;
      S.data=PhiSchema.validate(PhiSample.create());S.locked=false;S.memory=true;S.protected=false;S.phase++;
      initialSection();onSync({code:'demo',checkedAt:0});
    },
    async connect({text,password,trust}){
      if(!allowedStorage||S.memory)throw new Error('此浏览器无法安全保存日程。请在 Safari 的独立网页应用中打开。');
      if(window.self!==window.top||document.hidden)throw new Error('请从网站或已安装的图标直接打开。');
      const cloud=await fetchPair(text,password);
      if(document.hidden)throw new Error('已暂停。请在当前设备上重新确认。');
      try{await PhiVault.enroll(cloud.base,cloud,trust?'':password)}
      catch(err){throw new Error(err.code==='STALE'?'其他窗口已经配对，请刷新。':'本机加密保存未完成，请检查浏览器存储空间。')}
      welcome.close();welcome=null;
      S.data=PhiSchema.validate(structuredClone(cloud.base));S.protected=!trust;S.locked=false;S.phase++;S.write='saved';
      initialSection();watchChanges();startCloud();
      if(document.hidden){needsLock=S.protected;maybeLock()}
      if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
      toast('已连接个人日程，修改将自动同步');
    }
  });
  ready();
}
// All extensions operate on the same encrypted v1 data and the same edit coordinator.
// An extension can own a panel without receiving the credential envelope.
const modules=H.modules;
const moduleKey=id=>String(id||'').split('-')[0];
const byKey=id=>modules[moduleKey(id)];
const moduleForm=form=>form?.id&&byKey(form.id);
const savedDraftForm=form=>form?.tagName==='FORM'&&moduleForm(form)?.reopen&&
  !['archive3','files'].includes(moduleKey(form.id));
const namedControls=form=>[...form.elements].filter(el=>el.name&&
  !['password','file','hidden','submit','button','reset'].includes(el.type));
function handleModuleEvent(ev){
  const el=ev.target;
  const key=el.closest?.('[data-p3]')?.dataset.p3;
  const target=modules[key]||moduleForm(el.form);
  if(!target||S.locked||formBusy||recovering)return;
  if(savedDraftForm(el.form)&&!['find3'].includes(moduleKey(el.form.id)))el.form.dataset.changed='1';
  try{
    const result=target.event?.(ev);
    if(result?.catch)result.catch(err=>{if(el.isConnected&&!S.locked)warn(err)});
  }catch(err){warn(err)}
}
H.notifyHide=(prior,next='')=>{
  // Panels within a single workflow (e.g. backup preview → confirmation)
  // deliberately share their pending snapshot until that workflow closes.
  if(prior&&moduleKey(prior)!==moduleKey(next))byKey(prior)?.onHide?.();
};
H.filesTransport=()=>{
  if(S.memory||S.locked||recovering||S.write==='stale')return null;
  const phase=S.phase,account=PhiVault.cloud();
  if(!account?.access)return null;
  const client=PhiCloud.transport(account.access);
  const call=method=>async(params)=>{
    const meta=PhiVault.cloud();
    if(S.locked||recovering||S.phase!==phase||!meta||meta.access.token!==account.access.token)
      throw Object.assign(new Error('已停止'),{code:'aborted'});
    const wait=Math.max(synchronizer?.remaining()||0,(meta.nextAt||0)-Date.now());
    if(wait>0)throw Object.assign(new Error('请稍后再试'),{code:'rate',retryAfterMs:wait});
    try{return await client[method](params)}
    catch(err){
      if(err.code==='rate'&&S.phase===phase&&!S.locked)await synchronizer?.holdRate(err);
      throw err;
    }
  };
  return {read:call('read'),readMedia:call('readMedia'),history:call('history'),readAt:call('readAt')};
};
function staleSession(){
  throw Object.assign(new Error('请重新打开版本列表。'),{code:'aborted'});
}
H.cloudHistory=async(page,signal)=>{
  if(!Number.isSafeInteger(page)||page<1||S.memory||S.locked||!synchronizer)staleSession();
  const api=H.filesTransport(),sync=synchronizer;
  if(!api)staleSession();
  if(page===1)revisions={anchor:'',allowed:new Set(),sync,phase:S.phase};
  const context=revisions;
  if(!context||sync!==context.sync||page>1&&!context.anchor)staleSession();
  const result=await api.history({page,anchor:context.anchor,signal});
  if(S.locked||S.phase!==context.phase||sync!==synchronizer||context!==revisions||signal?.aborted)staleSession();
  for(const item of result.items)context.allowed.add(item.sha);
  if(page===1)context.anchor=result.items[0]?.sha||'';
  return result;
};
H.readHistory=async(sha,signal)=>{
  const context=revisions,api=H.filesTransport();
  function same(){
    if(!context||!context.allowed.has(sha)||S.locked||S.memory||context!==revisions||!api||
      S.phase!==context.phase||synchronizer!==context.sync||signal?.aborted)staleSession();
  }
  same();
  const row=await api.readAt({sha,signal});
  same();
  const {state,rev}=await PhiCloudBox.open(PhiVault.cloud().access.secret,row.text);
  same();
  PhiArchive3.validate(state,false);
  return {state,rev};
};
// Re-create only a missing, authenticated immutable original under its exact
// identity. An existing object can never be replaced by this operation.
H.repairSourceFile=async(id,signal)=>{
  const stage=S.phase, state=S.data, api=H.filesTransport();
  const meta=state?.files?.[id], cfg=PhiVault.cloud();
  const stop=()=>{throw Object.assign(new Error('资料已更新，请重新打开附件。'),{code:'aborted'})};
  if(!api||!cfg||!meta||!PhiFilesMeta.origins(state,id).length||
    !PhiCloud.equal(cfg.base?.files?.[id],meta))return stop();
  const transport=PhiCloud.transport(cfg.access);
  function same(){
    if(signal.aborted||stage!==S.phase||S.data!==state||!maySync()||S.cloud.code!=='synced'||
       !synchronizer||synchronizer.remaining()>0||PhiVault.cloud()?.sha!==cfg.sha)stop();
  }
  async function fresh(){
    same();
    const remote=await api.read({signal});
    if(remote.sha!==cfg.sha)stop();
    await PhiVault.assertCurrent();same();
  }
  const media={readMedia:api.readMedia,writeMedia:async params=>{
    try{return await transport.writeMedia({...params,beforePut:fresh})}
    catch(error){if(error.code==='rate'&&stage===S.phase&&!S.locked)await synchronizer?.holdRate(error);throw error}
  }};
  await PhiFiles.publish({files:{[id]:meta}},{},media,signal,fresh);
  return true;
};
function checkCapacity(next){
  const {packet,plain}=S.memory?PhiCloudBox.checkEdit(next,null):PhiVault.checkEdit(next);
  if(packet<=PhiCloudBox.limit)return;
  if(typeof CompressionStream!=='function'||typeof DecompressionStream!=='function'||
     plain>PhiCloudBox.maxPlain)
    throw new Error('本次操作超过可同步的日程容量。请缩短范围或先导出，再减少内容。附件原件独立存放。');
}
function restoreStamp(){
  if(S.locked||recovering||lockedBusy||S.draft||Object.keys(drafts).length||S.write!=='saved'||demoActive())return null;
  if(S.memory)return 'example-'+S.phase+'-'+serial;
  const cfg=PhiVault.cloud();
  if(!cfg||cfg.intent||cfg.observed||cfg.review||!PhiCloud.equal(S.data,cfg.base))return null;
  return [S.phase,serial,cfg.rev,cfg.sha].join('.');
}
H.restoreStamp=restoreStamp;
H.restoreTest=async(state,stamp,prepare)=>{
  const stale='当前日程或远端版本已有变化。请等同步完成，再重新验证备份。';
  const active=$('#archive3-apply-form');
  const guard=()=>{
    if(!stamp||!active?.isConnected||S.overlay!=='archive3-preview'||stamp!==restoreStamp()||document.hidden||needsLock)
      throw Object.assign(new Error(stale),{code:'STALE'});
  };
  guard();
  const data=structuredClone(state);
  checkCapacity(data);
  if(data.settings.sample!==S.memory||data.settings.sample!==S.data.settings.sample||data.archive3)
    throw new Error('个人日程和临时示例不能相互覆盖。');
  PhiArchive3.validate(data,S.memory);
  await PhiOrigin4.verifyDigests(data);
  guard();
  const cfg=S.memory?null:PhiVault.cloud();
  if(!await PhiCloudBox.fits(data,cfg))throw new Error('超过同步容量。');
  guard();
  async function fresh(){
    guard();
    if(S.memory)return;
    if(navigator.onLine===false||!['synced','syncing','waiting'].includes(S.cloud.code))throw new Error('请联网并确认同步完成后恢复。');
    const ctl=new AbortController(),limit=setTimeout(()=>ctl.abort(),30000);
    try{
      const remote=await H.filesTransport().read({signal:ctl.signal});
      if(!remote||remote.sha!==cfg.sha)throw Object.assign(new Error(stale),{code:'STALE'});
      const verified=await PhiCloudBox.open(cfg.access.secret,remote.text);
      if(!PhiCloud.equal(verified.state,cfg.base)||verified.rev!==cfg.rev)throw Object.assign(new Error(stale),{code:'STALE'});
      await PhiVault.assertCurrent();
    }finally{clearTimeout(limit)}
    guard();
  }
  await fresh();
  if(prepare){await prepare();await fresh()}
  guard();
  // Only the short, atomic local commit excludes interaction. A failed commit
  // must leave the previous in-memory board, editor and history untouched.
  lockedBusy=true;active.inert=true;
  try{
    if(!S.memory)await PhiVault.save(data);
    historyStack.push(S.data);
    if(historyStack.length>16)historyStack.shift();
    serial++;S.data=data;S.write='saved';
    S.project='';S.refFilter='全部';H.resetStatsScope();S.statsDay='';
    modules.library3.reset?.();
    hide({restore:false});render(true);
    if(!S.memory){synchronizer?.markDirty();localUpdated()}
    toast(S.memory?'已在临时示例中恢复':'已恢复个人日程，等待同步',true);
    return true;
  }finally{active.inert=false;lockedBusy=false;maybeLock()}
};
const entry=new URLSearchParams(location.search);
let landing=entry.get('view')||'today';
function initialSection(){
  const target=landing;
  landing='';
  const date=entry.get('date');
  if(target&&allowedDate(date))S.date=S.month=date;
  if(H.nav.some(([name])=>name===target)){
    S.view=target;
    S.periodKind=entry.get('period')==='month'?'month':'week';
  }
  render(true);
  if(target==='sync')H.status();
  if(target==='tools')H.modules.workspace.home();
}
function watchChanges(){
  if(S.memory||watcher||typeof PhiWatch==='undefined')return;
  watcher=PhiWatch.start({
    guardSecurity:securityEligible, onSecurity:sealAfterChange,
    guard:()=>!recovering&&!S.memory&&!S.locked&&!S.overlay&&!S.draft&&!Object.keys(drafts).length
      &&!lockedBusy&&!formBusy&&!needsLock&&!parked&&!hidingSince&&!composing&&S.write==='saved',
    apply(data){
      const old=S.data;
      try{
        if(!PhiCloud.equal(data,old))showSynced(data,true);
        synchronizer?.retry();
      }catch(err){S.data=old;throw err}
    },
    onBlocked(err){
      if(err.code==='UNAVAILABLE')return;
      if(err.securityChanged){
        PhiVault.lock();S.protected=!!err.protected;
        displayLock(S.protected?'本机口令已更新，请使用新口令解锁。':'本机资料或解锁方式已变化，请重新打开。',!S.protected);
        return;
      }
      S.write='stale';updateStoreUI();toast('本机资料或口令已改变。为避免覆盖，请重新打开。');
    }
  });
}
function localUpdated(){watcher?.notify()}
H.localUpdated=localUpdated;
H.checkLocal=()=>{refreshDay();if(S.cloud.code==='waiting')synchronizer?.retry();return watcher?.check()};
H.draftDays=()=>[...new Set([...Object.keys(drafts),...(S.draft?[S.date]:[])])].sort();
function demoActive(){return S.view==='stats'&&S.statsSource==='demo'}
function confirmLeave(){
  return !$('#overlay form[data-changed="1"]')||confirm('关闭会放弃这次未保存的修改。是否关闭？');
}

const isLocal=['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const allowedStorage=globalThis.isSecureContext&&(location.protocol==='https:'||isLocal);
function ready(){document.documentElement.dataset.ready='true'}
function toast(message,undo=false){
  if(S.memory&&undo)message=message.replace('已保存','已更新')+' · 仅本页';
  clearTimeout(feedback);
  notice.innerHTML=`<div>${I('info',17)}<span>${e(message)}</span>${undo?button('undo','撤销'):''}${iconBtn('toast-close','close','关闭提示','','',15)}</div>`;
  feedback=setTimeout(clearToast,undo?7200:4200);
}
function clearToast(){clearTimeout(feedback);notice.replaceChildren()}
function updateStoreUI(){
  $$('.storage-state',app).forEach(b=>{
    b.innerHTML=I(H.storeIcon(),17)+`<span>${H.storeLabel()}</span>`;
    b.classList.toggle('unwritten',S.write==='error'||S.write==='stale');
    b.title=H.storeLabel();
    b.setAttribute('aria-label',`${H.storeLabel()}，查看存储状态`);
  });
  const label=$('#cache-status');if(label)label.textContent=H.cacheText();
  const retry=$('#inline-save-retry',overlay);
  if(S.write!=='error'||S.locked||S.memory){retry?.remove()}
  else if(!retry&&S.overlay&&S.overlay!=='status'){
    const area=$('.sheet-header',overlay);
    if(area)area.insertAdjacentHTML('beforeend',button('retry-in-place','重试保存','重试本机保存','secondary small',' id="inline-save-retry"'));
  }
  H.paintCloud?.();
}
function setFrame(){
  document.body.dataset.device=S.device;
  preview.innerHTML=S.device==='mac'?'':`<div class="preview-title"><img src="./assets/brand.svg" alt=""><b>设备预览</b></div>${H.switcher()}${button('device',I('close',16)+'<span>返回全宽</span>','退出设备预览','preview-exit',key('device','mac'))}`;
  $$('.tools .device-picker',app).forEach(x=>x.outerHTML=H.switcher());
}
function render(reset=false){
  if(!S.data||S.locked||recovering)return;
  const scroll=$('#main')?.scrollTop||0;
  const onRail=$('.rail-projects')?.scrollTop||0;
  const wasInput=document.activeElement?.matches('#quick textarea');
  app.innerHTML=markup();
  $('.workspace',app).append(notice);
  const main=$('#main');main.scrollTop=reset?0:scroll;
  if($('.rail-projects'))$('.rail-projects').scrollTop=onRail;
  if(S.draft)autoFit($('#quick textarea'));
  if(wasInput&&$('#quick textarea'))$('#quick textarea').focus({preventScroll:true});
  if(S.view==='week')H.updatePinned?.();
  updateStoreUI();ready();
}
function handleSaveError(err){
  S.write=err.code==='STALE'?'stale':'error';
  updateStoreUI();
  toast(S.write==='stale'?'另一个页面已更新。此页尚未保存，请点存储状态。':'本次修改未能保存，请保留此页并检查存储。');
}
function persist(meta){
  if(S.memory||S.locked)return Promise.resolve();
  const ticket=++serial,phase=S.phase;
  S.write='pending';updateStoreUI();
  latest=PhiVault.save(S.data,meta).then(()=>{
    if(ticket!==serial||phase!==S.phase)return;
    S.write='saved';if(!meta)synchronizer?.markDirty();updateStoreUI();localUpdated();
  },err=>{if(ticket===serial&&phase===S.phase)handleSaveError(err);});
  return latest;
}
async function waitSave(){
  await latest;
  if(!S.memory&&S.write!=='saved')throw Error('仍有未保存的修改，请先检查存储状态。');
}
function change(message,mutate,{keepSheet=false,undo=true}={}){
  if(S.locked||lockedBusy||recovering)return;
  if(demoActive()){toast('示例趋势只读，请先返回本机记录。');return;}
  const previous=S.data, next=structuredClone(previous);
  try{mutate(next);if(next.settings.sample!==S.memory)throw Error('日程类型不匹配。');checkCapacity(next)}catch(err){if(S.overlay)formError(err.message);else toast(err.message);return;}
  if(undo){
    historyStack.push(previous);
    const max=previous.tasks.length>2000?3:16;
    if(historyStack.length>max)historyStack.shift();
  }else historyStack.length=0;
  if(!keepSheet)hide({restore:false});
  S.data=next;
  if(S.project&&!proj(S.project))S.project='';
  if(S.statsProject?.startsWith('p:')&&!proj(S.statsProject.slice(2)))S.statsProject='';
  render();
  if(S.memory){serial++;toast(message,undo);return true;}
  clearToast();
  const saved=persist(),version=serial,epoch=S.phase;
  saved.then(()=>{if(serial===version&&epoch===S.phase&&S.write==='saved'&&!S.locked)toast(message,undo);});
  return true;
}
function undo(){
  if(demoActive()){toast('示例趋势只读，请先返回本机记录。');return;}
  if(!historyStack.length){toast('本次会话没有可撤销的修改');return;}
  hide();S.data=historyStack.pop();
  if(S.project&&!proj(S.project))S.project='';
  if(S.refFilter!=='全部'&&!S.data.refs.some(r=>r.category===S.refFilter))S.refFilter='全部';
  render();persist();toast('已撤销上一次修改');
}
function rememberDraft(){
  if(S.draft)drafts[S.date]=S.draft;else delete drafts[S.date];
}
function setDate(date){
  if(!allowedDate(date)){toast('可选日期范围为 1901 至 2199 年。');return false;}
  rememberDraft();
  S.date=S.month=date;S.draft=drafts[date]||'';
  delete drafts[date];return true;
}
function goDate(date){
  if(demoActive())H.leaveExample?.();
  if(!setDate(date))return;
  hide({restore:false});S.view='today';S.project='';S.filter='all';
  render(true);
}
function go(view,project=''){
  if(demoActive())H.leaveExample?.();
  hide({restore:false});
  S.visibleGroups={};
  if(view==='today')setDate(D.today());
  if(view==='calendar')S.month=S.date;
  if(view==='week')S.weekFilter='all';
  if(view==='stats'){S.statsSource='local';S.graphEnd='';S.statsLimit=24;S.statsDay='';H.resetStatsScope();}
  if(view!=='stats')S.statsSource='local';
  for(const module of Object.values(modules))module.onNav?.(view);
  S.view=view;S.filter='all';S.followFilter='all';S.refFilter='全部';S.project=project;S.query='';
  render(true);
}
function displayLock(error='',canRetry=false){
  composing=false;compositionEnd=-1000;
  stopCloud();
  hide({restore:false});clearToast();historyStack.length=0;drafts={};S.data=null;S.draft='';S.query='';H.resetStatsScope();S.statsSource='local';S.statsDay='';S.graphEnd='';S.statsBeforeDemo=null;S.statsLimit=24;S.pending=null;S.inspect=null;S.refFilter='全部';S.project='';
  for(const module of Object.values(modules))module.reset?.();
  S.locked=true;app.inert=false;S.phase++;serial++;S.view='today';S.date=S.month=D.today();S.visibleGroups={};
  app.innerHTML=`<main class="lockpage"><section class="unlock">
   <img src="./assets/brand.svg" width="54" height="54" alt=""><strong lang="el">Φιλοσοφία</strong>
   <h1>${canRetry?'未能打开本地资料':'日程已锁定'}</h1>
   <p>${canRetry?'请保留现有网站数据后再重试。':parked==='changed'?'本页有临时草稿。关闭或刷新此页会丢失这些草稿。':parked?'有未存入本机的修改，请用锁定前的口令解锁。关闭或刷新此页会丢失这些修改。':'输入此浏览器的本机口令。'}</p>
   <form id="unlock" autocomplete="off">
   ${canRetry?'':H.input('本机口令','pass','','password','required autocomplete="current-password"')}
   ${canRetry||parked?'':`<label class="remember-device"><input type="checkbox" name="remember"><span>信任此设备，下次自动打开</span></label>`}
   <div role="alert" class="error"${!error?' hidden':''}>${e(error)}</div>
   <button class="primary" type="submit">${I(canRetry?'sync':'lock',16)}${canRetry?'重新载入':'解锁'}</button>
   </form></section></main>`;
  if(canRetry)$('#unlock').dataset.retry='1';
  ready();
}
// Only the supported editor fields can enter a temporary session. Never keep a password or a file.
function captureEditor(){
  const form=$('.sheet-form',overlay);
  if(!form||!savedDraftForm(form)&&!['task-form','project-form','ref-form','rules-form','review-form','template-form','legend-form','effort-form'].includes(form.id))return null;
  const positions=new Map();
  const values=namedControls(form).map(el=>{
    const k=JSON.stringify([el.name,el.type]),index=positions.get(k)||0;
    positions.set(k,index+1);
    // Native controls hide a partially typed date/time/number behind an empty
    // value. Preserve the last usable value instead of turning that into a clear.
    const partial=!!el.validity?.badInput;
    const value=partial?(el.dataset.lastComplete??el.defaultValue??''):el.value;
    return {name:el.name,type:el.type,index,value,checked:!!el.checked,...(partial?{partial:true}:{}),
      ...(el.multiple&&el.selectedOptions?{selected:[...el.selectedOptions].map(o=>o.value)}:{})};
  });
  const extra=moduleForm(form)?.capture?.(form)||null;
  return {extra,effort:H.captureEffort?.(form)||null,type:form.id,id:form.dataset.id||'',scope:form.dataset.scope||'',day:form.dataset.date||'',
    kind:form.dataset.kind||'',source:form.dataset.base||'',quick:form.dataset.quick||'',dirty:form.dataset.changed||'',series:form.dataset.series||'off',configured:form.dataset.configured||'',skipped:form.dataset.skipped||'',values,
    inspect:form.id==='review-form'?S.inspect:null,scroll:$('.sheet-body',overlay).scrollTop};
}
function restoreEditor(draft){
  if(!draft)return;
  const id=draft.id;
  switch(draft.type){
    case 'effort-form':H.effortForm(id,draft.day);break;
    case 'task-form':{
      const initial=Object.fromEntries(draft.values.filter(x=>['category','project'].includes(x.name)||x.name==='date'&&allowedDate(x.value)).map(x=>[x.name,x.value]));
      H.taskForm(id,initial);break;
    }
    case 'project-form':H.projectForm(id);break;
    case 'ref-form':H.refForm(id);break;
    case 'rules-form':H.rulesForm(draft.scope,JSON.parse(draft.source).from);break;
    case 'review-form':H.review(draft.kind,draft.day);break;
    case 'template-form':H.manageAction('template-settings',{dataset:{}});break;
    case 'legend-form':H.manageAction('legend-settings',{dataset:{}});break;
    default:{
      const source=byKey(draft.type);
      if(!source?.reopen)return;
      source.reopen(draft.extra);break;
    }
  }
  const form=$('.sheet-form',overlay);
  if(!form||form.id!==draft.type)return;
  form.dataset.changed=draft.dirty;
  const byName=new Map();
  for(const el of namedControls(form)){
    const k=JSON.stringify([el.name,el.type]);
    if(!byName.has(k))byName.set(k,[]);
    byName.get(k).push(el);
  }
  for(const {name,type,value,checked,index,selected} of draft.values){
    const matches=byName.get(JSON.stringify([name,type]))||[];
    const el=(type==='radio'&&matches.find(x=>x.value===value))||matches[index||0];
    if(!el)continue;
    if(type==='checkbox'||type==='radio')el.checked=checked;
    else if(selected){for(const opt of el.options)opt.selected=selected.includes(opt.value)}
    else el.value=value;
  }
  if(form.id==='task-form'){
    form.dataset.quick=draft.quick;form.dataset.series=draft.series;form.dataset.skipped=draft.skipped;form.dataset.configured=draft.configured;H.refreshSeries(form);
    $('#follow-block').hidden=!form.elements.follow.checked;
    $('#clear-time').hidden=!(form.elements.start.value||form.elements.end.value);
    $('#due-block').hidden=!form.elements.due.value;$('#add-due').hidden=!!form.elements.due.value;
    form.elements.date.dispatchEvent(new Event('change',{bubbles:true}));
    form.elements.title.dispatchEvent(new Event('input',{bubbles:true}));
  }
  if(form.id==='task-form'&&$('#meaning'))$('#meaning').textContent=S.data.settings.legend?.[form.elements.color.value]||'';
  if(form.id==='review-form'&&draft.inspect){
    S.inspect=draft.inspect;
    $('#review-stars').innerHTML=stars(draft.kind==='week'?'form-week':'form',S.inspect.rating,S.inspect.extra);
  }
  H.restoreEffort?.(form,draft.effort);
  if(form.id==='rules-form')H.previewRules(form);
  if(form.id==='task-form')modules.catalog?.restored?.(form);
  moduleForm(form)?.restored?.(form,draft.extra);
  form.dataset.changed=draft.dirty;
  $('.sheet-body',form).scrollTop=draft.scroll;
  if(draft.values.some(v=>v.partial)||draft.effort?.incomplete)
    H.toast('锁定前有未填完整的日期、时间或数字，已保留最近的完整值。请核对后再保存。');
}
function mask(){document.documentElement.classList.add('obscured')}
function unmask(){
  if(!document.hidden&&!needsLock)document.documentElement.classList.remove('obscured');
}

function freezePayload(){
  return {
    data:S.data,write:S.write,draft:S.draft,drafts,editor:captureEditor(),
    date:S.date,view:S.view,project:S.project,month:S.month,metric:S.metric,
    periodKind:S.periodKind,statsProject:S.statsProject,statsDay:S.statsDay,
    statsCategory:S.statsCategory,statsMode:S.statsMode,statsGroup:S.statsGroup,
    weekFilter:S.weekFilter,weekStyle:S.weekStyle,followFilter:S.followFilter
  };
}
function securityEligible(){
  return !S.memory&&!S.locked&&!recovering&&!lockedBusy&&!formBusy&&!parked&&
    S.write!=='pending';
}
function detachedWithDrafts(hold){
  const lines=draftSummary(hold);
  watcher?.stop();watcher=null;recovering=false;shadowFallback=null;parked=false;
  stopCloud();PhiVault.lock();S.protected=false;
  displayLock('此设备已在另一窗口解除配对。请重新打开后再连接。',true);
  if(!lines.length)return;
  const box=document.createElement('label');
  box.className='field';
  box.innerHTML='<span>未提交的输入 · 可复制后重新打开</span><textarea readonly rows="6"></textarea>';
  box.querySelector('textarea').value=lines.join('\n\n');
  $('#unlock').before(box);
}
async function sealAfterChange(err){
  if(!securityEligible())return;
  if(err.detached)return detachedWithDrafts(freezePayload());
  if(!err.protected)return;
  lockedBusy=true;
  modules.archive3.reset?.();modules.files.onHide?.();
  mask();
  try{
    if(demoActive())H.leaveExample();
    const hold=freezePayload();
    if(hold.editor||hold.draft||Object.keys(hold.drafts).length||hold.write!=='saved'){
      try{await PhiVault.parkChanged(hold)}
      catch{shadowFallback=hold;}
      parked='changed';
    }else{PhiVault.lock();parked=false;}
    S.protected=true;
    displayLock(shadowFallback?'本机口令已更新。临时加密未完成，已遮挡此页，解锁时将重试。':'另一窗口已更新本机口令，请用新口令解锁。');
  }finally{needsLock=false;lockedBusy=false;unmask()}
}
// An encrypted draft based on a different revision is never applied on top of
// a newer collection. Give its owner a read-only copy until they choose to leave.
function draftSummary(hold){
  const draftsHere={...hold.drafts};
  if(hold.draft)draftsHere[hold.date]=hold.draft;
  const fields=hold.editor?.values?.filter(x=>x.value&&(!['checkbox','radio'].includes(x.type)||x.checked))||[];
  const summary=[];
  for(const [date,txt] of Object.entries(draftsHere))summary.push(`${date}\n${txt}`);
  if(hold.editor){
    summary.push('未提交的编辑\n'+fields.map(f=>`${f.name}　${f.value}`).join('\n'));
    const effort=hold.editor.effort?.rows?.map(([date,m])=>`${date}　${m} 分钟`).join('\n');
    if(effort)summary.push(effort);
    if(hold.editor.inspect)summary.push('评分　'+H.starText(hold.editor.inspect));
    const extra=byKey(hold.editor.type)?.recoveryText?.(hold.editor.extra,hold.data);
    if(extra)summary.push(extra);
    if(hold.editor.type==='repeat-rule-form'&&hold.editor.extra?.skip)summary.push('跳过的日期　'+hold.editor.extra.skip);
  }
  return summary;
}
function showRecovery(hold){
  const summary=draftSummary(hold);
  recovering=true;S.write='stale';
  app.innerHTML=`<main class="lockpage"><section class="unlock recovery-page">
    <h1>旧页草稿 · 只读</h1>
    <p>另一窗口已更新资料和口令。本页不会覆盖新版本。请复制需要的草稿；如有尚未写入的条目，可另存本页旧版的加密备份。</p>
    ${summary.length?`<label class="field"><span>临时草稿（不在备份中）</span><textarea readonly rows="6">${e(summary.join('\n\n'))}</textarea></label>`:''}
    ${button('export-full',I('download',17)+'导出本页旧版备份','','secondary')}
    ${button('lock',I('lock',16)+'锁定','','secondary')}
    ${button('exit-recovery','放弃本页副本并重开最新版','','primary')}
  </section></main>`;
}

async function lock(){
  if(S.locked||!S.protected){needsLock=false;unmask();return}
  if(lockedBusy||formBusy){needsLock=true;mask();return}
  lockedBusy=true;mask();modules.archive3.reset?.();modules.files.onHide?.();
  try{
    await latest;
    if(recovering){recovering=false;parked='changed';displayLock('旧页草稿仍在本机临时加密区。');return;}
    if(demoActive())H.leaveExample();
    const editor=captureEditor();
    const keep=!!(editor||S.draft||Object.keys(drafts).length||S.write!=='saved');
    if(keep){
      const hold=freezePayload();
      try{await PhiVault.park(hold)}
      catch{shadowFallback=hold}
      parked=true;
    }else{
      PhiVault.lock();parked=false;
    }
    displayLock(shadowFallback?'临时加密不可用，已遮挡本页。草稿仅留在内存，解锁后请及时备份。':'');
  }finally{needsLock=false;lockedBusy=false;unmask()}
}
function maybeLock(){
  if(document.hidden){mask();return}
  if(lockedBusy||formBusy)return;
  if(needsLock&&!S.locked&&S.protected){void lock();return}
  needsLock=false;unmask();
}
async function unlock(form){
  if(form.dataset.retry){location.reload();return}
  if(lockedBusy)return;
  lockedBusy=true;
  const entryVisibility=lastHidden;
  try{
    const pass=new FormData(form).get('pass');
    if(upgrading){
      form.elements.pass.value='';
      await adoptPair(pass,form.elements.remember?.checked===true);
      return;
    }
    const remember=!parked&&form.elements.remember?.checked===true;
    let prior,readOnly=false;
    if(parked==='changed'){
      if(shadowFallback){await PhiVault.parkChanged(shadowFallback);shadowFallback=null;}
      const resume=await PhiVault.resumeChanged(pass);
      prior=resume.payload;readOnly=!resume.writable;
    }else if(parked){
      if(shadowFallback){
        await PhiVault.checkPassword(pass);prior=shadowFallback;shadowFallback=null;
      }else prior=await PhiVault.resume(pass);
      // If the key changed while this page was already asleep, the old
      // passphrase authenticates only its pending draft. Do not show it yet.
      let credential;
      try{credential=await PhiVault.checkSecurity(()=>true)}
      catch(err){
        try{await PhiVault.park(prior)}catch{shadowFallback=prior;}
        displayLock('暂时无法核对本机口令状态，已保留草稿。请稍后重试。');
        return;
      }
      if(credential?.detached)return detachedWithDrafts(prior);
      if(credential?.protected){
        try{await PhiVault.parkChanged(prior)}catch{shadowFallback=prior;}
        parked='changed';
        displayLock('已验证原草稿。另一窗口更新过口令，请再输入当前口令。');
        return;
      }
    }
    const data=prior?prior.data:await PhiVault.open(pass);
    PhiSchema.validate(data);
    if(!prior)await PhiOrigin4.verifyDigests(data);
    if(remember){
      // Apply only to this previously verified, clean and unlocked local snapshot.
      await PhiVault.setPassword(pass,'');
      localUpdated();
    }
    S.data=data;S.protected=!remember;S.locked=false;S.phase++;parked=false;
    S.write=prior?.write||'saved';
    if(readOnly)showRecovery(prior);
    else if(prior){
      drafts=prior.drafts;
      for(const key of ['metric','periodKind','statsProject','statsDay','statsCategory','statsMode','statsGroup','weekStyle','weekFilter','followFilter'])if(prior[key]!==undefined)S[key]=prior[key];
      Object.assign(S,{date:prior.date,month:prior.month,view:prior.view,project:prior.project,draft:prior.draft});
      render(true);restoreEditor(prior.editor);
      if(S.write!=='saved')toast('此页尚未保存。请先创建备份，再处理版本冲突。');
    }else if(landing)initialSection();else go('today');
    watchChanges();
    if(S.protected&&(document.hidden||lastHidden!==entryVisibility)){needsLock=true;mask()}
  }catch(err){
    if(!parked){PhiVault.lock();S.data=null;S.locked=true}
    const target=$('.error',form);
    if(!target){displayLock('无法重新打开资料。请保留本机数据。',true);return;}
    target.hidden=false;target.textContent=upgrading&&err.code!=='AUTH'?
      (err.code==='STALE'?'配对已经更新，请重新打开。':'暂时无法载入个人日程。请联网后重试，原有配对已保留。'):err.code==='AUTH'?'口令不正确或本地数据未通过验证。':'无法打开这份资料，请保留当前浏览器数据。';
    form.reset();$('[name=pass]',form)?.focus();
  }finally{lockedBusy=false;maybeLock();if(!S.locked){await watcher?.check();startCloud()}}
}
Object.assign(H,{change,render,toast,go,goDate,setDate,lock,persist,waitSave});
function doQuick(){
  const text=$('#quick textarea').value;
  if(!text.trim()){H.taskForm();return;}
  if(text.includes('\n')){
    H.taskForm('',{title:text});
    $('#task-form').dataset.quick='1';return;
  }
  const original=S.draft;S.draft='';S.filter='all';
  if(!change('已添加事项',d=>d.tasks.push(H.makeRow({title:text})))){S.draft=original;return;}
  const box=$('#quick textarea');
  if(box){box.focus({preventScroll:true});const list=$('#main');list.scrollTop=list.scrollHeight;}
}
function viewAction(a,b){
  const v=b.dataset.value,d=b.dataset.date,delta=Number(b.dataset.delta);
  switch(a){
    case 'device':{
      S.device=b.dataset.device;
      setFrame();
      try{
        const u=new URL(location.href);if(S.device==='mac')u.searchParams.delete('device');else u.searchParams.set('device',S.device);history.replaceState(null,'',u.href);
      }catch{/* Standalone file previews can lack history access. */}
      break;
    }
    case 'dismiss':
      if(!b.classList.contains('secondary')&&!confirmLeave())return true;
      hide();break;
    case 'nav':go(b.dataset.nav);break;
    case 'draft-day':goDate(d);break;
    case 'project':go('projects',b.dataset.id);break;
    case 'select-day':goDate(d);break;
    case 'week':goDate(D.add(S.date,delta*7));break;
    case 'now':goDate(D.today());break;
    case 'month':{const next=D.month(S.month,delta);if(allowedDate(next)){S.month=next;render();}else toast('已到日期边界。');break;}
    case 'cal-select':if(setDate(d)){if(S.overlay==='workspace')hide({restore:false});render()}break;
    case 'cal-month':if(setDate(D.month(S.month,delta)))render();break;
    case 'cal-now':setDate(D.today());render();break;
    case 'day-result':case 'week-result':goDate(b.dataset.id<'1901-01-01'?'1901-01-01':b.dataset.id);H.review(a==='day-result'?'day':'week');break;
    case 'more-rows':S.visibleGroups[b.dataset.group]=(S.visibleGroups[b.dataset.group]||60)+60;render();break;
    case 'filter':S.filter=v;render();break;
    case 'follow-filter':S.followFilter=v;render();break;
    case 'ref-filter':S.refFilter=v;render();break;
    case 'retry-in-place':if(S.write==='error')persist();break;
    case 'undo':undo();break;
    case 'toast-close':clearToast();break;
    default:return false;
  }
  return true;
}
function warn(err){
  const msg=err instanceof Error?err.message:'未能完成此操作。';
  if($('.error',overlay))formError(msg);else toast(msg);
}
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('[data-act]');
  if(!b||b.disabled)return;
  const a=b.dataset.act;
  if((S.locked&&a!=='device')||lockedBusy||formBusy)return;
  if(recovering){
    if(a==='exit-recovery'){
      if(confirm('重新载入将清除此页的临时草稿和旧副本。已保存需要保留的内容吗？')){
        PhiVault.lock();recovering=false;S.write='saved';S.locked=true;location.reload();
      }
      return;
    }
    if(!['toast-close','lock','export-full','dismiss'].includes(a))return;
  }
  if(S.overlay&&b.closest('#message')&&a!=='toast-close')return;
  if(b.classList.contains('veil')&&ev.target!==b)return;
  if(demoActive()&&['new-task','new-project','undo','search'].includes(a)){toast('示例趋势只读，请先返回本机记录。');return;}
  if(demoActive()&&['settings','status','tour'].includes(a)){H.leaveExample();render();}
  if(['settings','original-day','duplicate','delete-task','delete-project','delete-ref','repeat-from-task','timeline-open','follow3-log'].includes(a)&&!confirmLeave())return;
  try{
    const mod=byKey(a);
    if(mod?.action){
      if(demoActive()&&a!=='reflection-open')return toast('示例趋势只读，请先返回本机记录。');
      if(demoActive()){H.leaveExample();render();}
      await mod.action(a,b);return;
    }
    if(viewAction(a,b))return;
    if(H.periodAction?.(a,b))return;
    if(H.cloudAction(a,b))return;
    if(H.taskAction(a,b))return;
    await H.manageAction(a,b);
  }catch(err){warn(err)}
});
document.addEventListener('submit',async ev=>{
  ev.preventDefault();const form=ev.target;
  if(form.id==='pair-form'||form.dataset.busy||lockedBusy||formBusy)return;
  const protectOperation=['password-form','renew-form'].includes(form.id);
  if(protectOperation){formBusy=true;form.inert=true;overlay.setAttribute('aria-busy','true');}
  const send=$('[type=submit]',form);
  form.dataset.busy='1';
  if(send)send.disabled=true;
  try{
    switch(form.id){
      case 'unlock':await unlock(form);break;
      case 'renew-form':await renew(form);break;
      case 'conflict-form':H.submitConflict(form);break;
      case 'quick':doQuick();break;
      case 'period-pick-form':H.submitPeriod(form);break;
      case 'effort-form':H.submitEffort(form);break;
      case 'task-form':H.taskSubmit(form);break;
      case 'review-form':H.submitReview(form);break;
      case 'project-form':
      case 'ref-form':H.submitResource(form);break;
      default:if(moduleForm(form)?.submit)await moduleForm(form).submit(form);else await H.manageSubmit(form);
    }
  }catch(err){if(err.code==='STALE')handleSaveError(err);if(form.isConnected)warn(err)}
  finally{if(send)send.disabled=false;delete form.dataset.busy;if(protectOperation){formBusy=false;form.inert=false;overlay.removeAttribute('aria-busy');maybeLock()}}
});
document.addEventListener('input',ev=>{
  if(ev.target.matches('input:is([type=date],[type=time],[type=datetime-local],[type=month],[type=number])')&&
     !ev.target.validity.badInput&&ev.target.value)ev.target.dataset.lastComplete=ev.target.value;
  handleModuleEvent(ev);
  const el=ev.target;
  if(el.form?.matches('#task-form,#effort-form'))H.taskAction('effort-input',el);
  if(el.form?.matches('#task-form,#effort-form,#project-form,#ref-form,#review-form,#rules-form,#template-form,#legend-form'))el.form.dataset.changed='1';
  if(el.id==='search-input'){S.searchLimit=S.otherLimit=100;$('.sheet-body',overlay).scrollTop=0;$('#matches').innerHTML=H.searchResults(el.value);return;}
  if(el.matches('#quick textarea')){S.draft=el.value;autoFit(el);if(!el.value&&!composing)H.checkLocal();}
  if(el.matches('[data-autosize]')){
    autoFit(el);
    if($('#split'))$('#split').hidden=!el.value.includes('\n');
  }
  if(el.form?.id==='task-form'&&el.form.dataset.series==='on'&&['title','split','date','through'].includes(el.name))H.refreshSeries(el.form);
  if(el.closest('#rules-form')&&el.name!=='from')H.previewRules(el.form);
});
document.addEventListener('change',ev=>{
  handleModuleEvent(ev);
  const el=ev.target,form=el.form;
  if(form?.id==='task-form'&&el.name==='project')modules.catalog?.refresh(form);
  if(['stats-project','stats-category','stats-mode'].includes(el.id)){H.chooseStatsScope(el.id.slice(6),el.value);return;}
  if(el.id==='stats-day'){S.statsDay=el.value;S.statsLimit=24;render();return;}
  if(!form)return;
  if(form.id==='task-form'||form.id==='effort-form')H.taskAction('effort-input',el);
  if(form.id==='task-form'){
    if(form.dataset.series==='on'&&el.name.startsWith('weekday'))H.refreshSeries(form);
    if(el.name==='follow')$('#follow-block').hidden=!el.checked;
    if(el.name==='color')$('#meaning').textContent=S.data.settings.legend?.[el.value]||'';
    if(['start','end'].includes(el.name))$('#clear-time').hidden=!(form.elements.start.value||form.elements.end.value);
    if(el.name==='date'&&D.isDate(el.value))$('.sheet-header span',overlay).textContent=dayText(el.value,true)+' · 星期'+wd(el.value);
  }
  if(form.id==='password-form'&&el.name==='remove'){
    ['pass','confirm'].forEach(n=>{form.elements[n].disabled=el.checked;form.elements[n].closest('label').hidden=el.checked});
    $('button[type=submit]',form).textContent=el.checked?'改为自动打开':'保存口令';
  }
  if(form.id==='rules-form'&&el.name==='from'&&allowedDate(el.value)&&el.checkValidity()){
    const origin=JSON.parse(form.dataset.base).from;
    if(el.value===origin)return;
    if(H.ruleDraftChanged(form)&&!confirm('切换日期将放弃尚未应用的设置。是否继续？')){el.value=origin;H.previewRules(form);return;}
    H.rulesForm(form.dataset.scope,el.value);
  }
});
let composing=false,compositionEnd=-1000;
document.addEventListener('compositionstart',()=>{composing=true});
document.addEventListener('compositionend',()=>{composing=false;compositionEnd=performance.now()});
document.addEventListener('keydown',ev=>{
  if(recovering&&ev.key!=='Escape')return;
  if(S.locked||composing||ev.isComposing||ev.keyCode===229||lockedBusy||formBusy)return;
  const key=ev.key,command=ev.metaKey||ev.ctrlKey;
  const isInput=ev.target.matches('input,select,textarea,[contenteditable=true]');
  if(key==='Escape'&&S.overlay){ev.preventDefault();if(confirmLeave())hide();return;}
  if(S.overlay&&key==='Tab'){
    const focusables=$$('button:not(:disabled),input:not(:disabled),textarea,select,a[href],summary,[tabindex="0"]:not(:disabled)',overlay).filter(n=>n.getClientRects().length&&!n.closest('[hidden]')&&n.tabIndex>=0);
    if(!focusables.length)return;
    const first=focusables[0],last=focusables.at(-1);
    if(ev.shiftKey&&(document.activeElement===first||!focusables.includes(document.activeElement))){ev.preventDefault();last.focus();}
    else if(!ev.shiftKey&&(document.activeElement===last||!focusables.includes(document.activeElement))){ev.preventDefault();first.focus();}
    return;
  }
  if(key==='Enter'&&ev.target.form?.id==='task-form'&&['catalogTemplateName','catalogCategoryName'].includes(ev.target.name)){
    ev.preventDefault();if(performance.now()-compositionEnd>90)modules.catalog?.enter?.(ev.target);return;
  }
  if(ev.target.matches('#quick textarea')&&key==='Enter'&&!ev.shiftKey){
    ev.preventDefault();if(performance.now()-compositionEnd>90)ev.target.form.requestSubmit();return;
  }
  if(S.overlay&&command&&key==='Enter'&&ev.target.form){
    ev.preventDefault();
    if(ev.target.closest('button')||ev.target.form.id==='archive3-apply-form')return;
    ev.target.form.requestSubmit();return;
  }
  if(demoActive()&&!S.overlay&&((command&&['z','k'].includes(key.toLowerCase()))||!isInput&&['n','/','p'].includes(key.toLowerCase()))){
    ev.preventDefault();toast('示例趋势只读，请先返回本机记录。');return;
  }
  if(!S.overlay&&command&&key.toLowerCase()==='k'){ev.preventDefault();if(ev.shiftKey)modules.find3?.home();else H.search();return}
  if(isInput||S.overlay||ev.altKey)return;
  if(command&&key.toLowerCase()==='z'&&!ev.shiftKey){ev.preventDefault();undo();return;}
  if(command)return;
  if(key==='/'&&!ev.shiftKey){ev.preventDefault();H.search();}
  if(key.toLowerCase()==='p'){ev.preventDefault();modules.workspace?.home();return}
  if(key.toLowerCase()==='w'){ev.preventDefault();go('week');return}
  if(key.toLowerCase()==='g'){ev.preventDefault();go('stats');return}
  if(key.toLowerCase()==='n'){ev.preventDefault();H.taskForm();}
  if(key.toLowerCase()==='t'){ev.preventDefault();goDate(D.today());}
  if(['ArrowLeft','ArrowRight'].includes(key)&&S.view==='today'&&!ev.target.closest('button')){
    ev.preventDefault();goDate(D.add(S.date,key==='ArrowLeft'?-1:1));
  }
});
let hiddenTimeout;
function conceal(){
  pauseOriginals();
  if(!hidingSince)hidingSince=Date.now();
  if(S.locked&&!lockedBusy&&$('#unlock [name=pass]'))$('#unlock [name=pass]').value='';
  lastHidden++;
  if(S.protected||formBusy||lockedBusy)mask();
  clearTimeout(hiddenTimeout);
  hiddenTimeout=setTimeout(()=>{
    if(document.hidden&&S.protected&&!S.locked)void lock();
  },60000);
}
function reveal(){
  if(document.hidden)return;
  clearTimeout(hiddenTimeout);
  if((S.protected||formBusy||lockedBusy)&&hidingSince&&Date.now()-hidingSince>=60000)needsLock=true;
  hidingSince=0;
  maybeLock();
  refreshDay();
}
let lastDay=D.today(),dayTimer;
function refreshDay(){
  const day=D.today();
  if(document.hidden||S.locked||recovering||lockedBusy||formBusy||needsLock||S.overlay||composing||lastDay===day)return;
  const follow=S.date===lastDay&&!S.draft&&S.view==='today';
  lastDay=day;
  if(follow)goDate(day);else if(S.data)render();
}
function planMidnight(){
  const now=new Date(),next=new Date(now);next.setHours(24,0,0,70);
  clearTimeout(dayTimer);
  dayTimer=setTimeout(()=>{refreshDay();planMidnight();},next-now);
}
planMidnight();
window.addEventListener('focus',refreshDay);
H.refreshDay=refreshDay;
document.addEventListener('visibilitychange',()=>{if(document.hidden)conceal();else reveal()});
window.addEventListener('pagehide',event=>{if(event.persisted)conceal()});
window.addEventListener('pageshow',event=>{if(event.persisted)reveal()});
window.addEventListener('beforeunload',e=>{
  if(!S.memory&&(parked||recovering||formBusy||lockedBusy||$('#overlay form[data-changed="1"]')||(!S.locked&&(S.write!=='saved'||!!S.draft||Object.keys(drafts).length)))){e.preventDefault();e.returnValue='';}
});
window.addEventListener('resize',()=>{if(S.draft)autoFit($('#quick textarea'))});
function adjustWindow(){
  const v=window.visualViewport;
  const keyboard=v&&innerHeight-v.height>120&&v.scale<=1.05;
  document.body.classList.toggle('keyboard',!!keyboard);
  if(v&&keyboard){
    document.documentElement.style.setProperty('--app-height',v.height+'px');
    document.documentElement.style.setProperty('--app-top',v.offsetTop+'px');
  }else{
    document.documentElement.style.removeProperty('--app-height');
    document.documentElement.style.removeProperty('--app-top');
  }
}
window.visualViewport?.addEventListener('resize',adjustWindow);
window.visualViewport?.addEventListener('scroll',adjustWindow);
// Reuse only the existing authorization and protection preference. The
// legacy schedule stays in its own DB; the new library starts from the
// authenticated personal branch, never from an empty or example board.
async function adoptPair(password,remember=false){
  const existing=await PhiVault.open();
  if(existing)throw Object.assign(new Error(),{code:'STALE'});
  const {access,dirty}=await PhiVault.openLegacy(password);
  const controller=new AbortController(),limit=setTimeout(()=>controller.abort(),45000);
  let cloud;
  try{cloud=await PhiCloud.connectAccess(access,controller.signal)}
  finally{clearTimeout(limit)}
  if(cloud?.base?.settings?.sample!==false)throw Object.assign(new Error(),{code:'integrity'});
  await PhiVault.enroll(cloud.base,cloud);
  if(password&&remember)await PhiVault.setPassword(password,'');
  upgrading=false;S.protected=!!password&&!remember;S.memory=false;
  S.data=structuredClone(cloud.base);S.phase++;S.locked=false;S.write='saved';
  initialSection();watchChanges();startCloud();localUpdated();
  if(document.hidden&&S.protected){needsLock=true;maybeLock()}
  if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
  toast(dirty?'旧版未同步的示例修改已留在原库。已打开个人日程。':'已沿用此设备的配对并打开个人日程');
}
function legacyUnavailable(error){
  PhiVault.lock();S.locked=true;
  const help=error.code==='STALE'?'另一窗口已更新此设备，请重新打开。':
    ['denied','identity','public','integrity','missing','rate'].includes(error.code)?
    H.cloudMessage(error.code):'第一次连接个人资料库时需要联网。请检查连接后重试。';
  document.documentElement.dataset.cloudState='transition';
  app.innerHTML='<main class="lockpage"><section class="unlock"><h1>原有配对已保留</h1><p>'+e(help)+'</p>'+
    '<button id="reconnect-personal" type="button" class="primary">重试连接</button>'+
    '<button id="new-code" type="button" class="secondary">使用已有配对码</button></section></main>';
  $('#reconnect-personal').onclick=()=>location.reload();
  $('#new-code').onclick=async()=>{
    try{
      const state=await PhiVault.open();
      if(state)return location.reload();
      upgrading=false;S.protected=false;S.memory=false;welcomeScreen();
    }catch{location.reload()}
  };
  ready();
  const host=app.firstElementChild;
  if(navigator.onLine===false)addEventListener('online',()=>{if(host.isConnected)location.reload()},{once:true});
}
function installedFeatures(){
  return typeof globalThis.PhiRunGap?.preview==='function'&&typeof PhiVault.openLegacy==='function'&&typeof PhiCloud.connectAccess==='function'&&
    typeof PhiOrigin4.verifyDigests==='function'&&typeof PhiArchive3.portable==='function'&&
    typeof PhiCloudBox.checkEdit==='function'&&typeof PhiVault.checkEdit==='function'&&typeof H.resetStatsScope==='function'&&typeof PhiSample.showcase==='function'&&['catalog','repeat','plans','library3','follow3','reflection','timeline','find3','archive3','files','workspace','origin4','context4']
    .every(name=>typeof modules[name]?.action==='function')&&
    ['PhiCatalog','PhiRepeat','PhiPlans','PhiLibrary3','PhiReflection','PhiFollow3','PhiFilesMeta']
      .every(name=>typeof globalThis[name]?.validate==='function')&&
    ['PhiTimeline','PhiFind3','PhiFiles','PhiFilesCrypto','PhiFilesStore','PhiFilesSync','PhiFilesImport',
    'PhiFilesPreview','PhiFilesTiff','PhiArchive3','PhiArchivePreview','PhiArchiveData','PhiArchiveFiles']
      .every(name=>!!globalThis[name]);
}
async function start(){
  if(!isSecureContext||window.top!==window||new URL('./',location.href).href!==PhiCloud.site){
    app.textContent='请从正式网址或已安装的图标打开个人日程。';return;
  }
  if(!installedFeatures()){
    app.innerHTML='<main class="lockpage"><section class="unlock"><h1>部分程序文件还未载入</h1><p>本机记录保持不变。请联网后重新打开，再继续编辑。</p><button type="button" class="primary" id="load-again">重新载入</button></section></main>';
    $('#load-again').onclick=()=>location.reload();return;
  }
  setFrame();
  if(typeof PhiOffline!=='undefined')PhiOffline.start(state=>{S.cache=state;updateStoreUI()});
  try{
    if(entry.get('demo')==='3'){
      // Open a self-contained, disposable board even on a paired device.
      // No vault inspection, credentials, cloud transport or change watcher.
      S.memory=true;
      try{
        S.data=PhiSchema.validate(await PhiSample.showcase());S.phase++;S.locked=false;
        initialSection();onSync({code:'demo',checkedAt:0});
      }catch{
        app.innerHTML='<main class="lockpage"><section class="unlock"><h1>示例日程未能打开</h1><p>请联网重新载入。配对日程保持原样。</p><a href="./">返回应用</a></section></main>';
      }
      return;
    }
    const stored=allowedStorage?await PhiVault.inspect():{available:false};
    S.memory=!stored.available;S.protected=!!stored.protected;
    if(stored.protected)return displayLock();
    const data=stored.available?await PhiVault.open():null;
    if(!data){
      if(!stored.available)return welcomeScreen();
      const legacy=await PhiVault.inspectLegacy();
      if(!legacy.available)throw Object.assign(new Error(),{code:'UNAVAILABLE'});
      if(!legacy.exists)return welcomeScreen();
      upgrading=true;S.protected=!!legacy.protected;
      if(legacy.protected){
        displayLock('请输入原有本机口令，继续使用这台设备的配对。');
        return;
      }
      try{await adoptPair('')}
      catch(err){legacyUnavailable(err)}
      return;
    }
    await PhiOrigin4.verifyDigests(data);
    S.data=PhiSchema.validate(data);S.locked=false;S.phase++;
    initialSection();watchChanges();startCloud();
  }catch(err){
    PhiVault.lock();
    displayLock(err.code==='MISSING_KEY'?'找不到本机解密密钥。现有记录已保留，未覆盖。':'本地数据未通过检查，已停止自动写入。',true);
  }
}
start();
})();
