(function(){
  'use strict';
  const target=Object.freeze({owner:'DingchengWang',repo:'Philosophia-Sync-Test',repoId:1519929841,branch:'personal',path:'state/personal.json'});
  const site='https://dingchengwang.github.io/Project-Philosophia/';
  const POLL=15000, COMBINE=1200, SPACING=10000;
  function check(value,code){if(!value)throw Object.assign(new Error(code),{code})}
  function transport(access){
    check(isSecureContext&&window.top===window&&new URL('./',location.href).href===site,'origin');
    PhiCloudBox.validateAccess(access);
    return PhiCloudTransport.create({...target,token:access.token});
  }
  // Treat objects with the same values and different field order as equal.
  function equal(a,b){
    if(a===b)return true;
    if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
    const ka=Object.keys(a);
    if(ka.length!==Object.keys(b).length)return false;
    return ka.every(k=>Object.hasOwn(b,k)&&equal(a[k],b[k]));
  }
  function nextCloud(access,head,writer){
    return {access,base:head.state,rev:head.rev,sha:head.sha,confirmedAt:Date.now(),
      ...(writer?{writer}:{}),...(head.receipts?{receipts:head.receipts}:{})};
  }
  async function read(api,access,signal,etag){
    const r=await api.read({signal,etag});
    if(r.unchanged)return null;
    check(!r.missing,'missing');
    const head=await PhiCloudBox.open(access.secret,r.text);
    check(head?.state?.settings?.sample===false,'integrity');
    return {...head,sha:r.sha,etag:r.etag};
  }
  async function connect(text,password,signal){
    const access=await PhiCloudBox.readPair(text,password);
    return connectAccess(access,signal);
  }
  async function connectAccess(access,signal){
    const api=transport(access);
    const head=await read(api,access,signal);
    check(!signal?.aborted,'aborted');
    return nextCloud(access,head);
  }
  function create(hooks){
    let stopped=false, timer, current, job, queued=false, nextAt=0, failCount=0, progress=()=>{};
    let lastWrite=0, cache=null, choice=null, outstanding=null, blocked='',checkedAt=0;
    const {active,canApply,before,getData,commit,notify}=hooks;
    const status=(code,extra={})=>{
      if(!stopped)notify({code,checkedAt,...extra});
    };
    function upcoming(delay){
      clearTimeout(timer);
      if(stopped||document.hidden||blocked)return;
      const wait=Math.max(delay,nextAt-Date.now());
      timer=setTimeout(()=>{timer=null;void begin()},Math.min(2147483647,Math.max(0,wait)));
    }
    function markDirty(){
      if(stopped)return;
      choice=null;outstanding=null;
      if(blocked&&['too_large','candidate'].includes(blocked))blocked='';
      if(blocked)return;
      status(navigator.onLine===false?'offline':'pending');
      if(job)queued=true;
      else upcoming(COMBINE);
    }
    function retry(how='event'){
      if(stopped||document.hidden||blocked)return;
      if(job){queued=true;return;}
      upcoming(how==='now'?0:100);
    }
    function pause(){
      clearTimeout(timer);timer=null;
      if(current)current.abort();
    }
    function stop(){
      stopped=true;pause();cache=null;outstanding=null;choice=null;
      for(const [node,type,fn] of subscriptions)node.removeEventListener(type,fn);
    }
    function resolve(answers,stamp){
      check(outstanding&&stamp===outstanding.stamp,'changed');
      check(outstanding.rows.every(row=>['local','remote'].includes(answers[row.id])),'selection');
      choice={...outstanding,answers:{...outstanding.answers,...answers}};
      retry('now');
    }
    let conflictId=0;
    function sameSession(cloud){
      if(stopped||!active()||document.hidden)return false;
      const latest=PhiVault.cloud();
      return !!latest&&equal(latest,cloud)&&Date.now()>=nextAt;
    }
    const randomId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    function conflict(merged,head,local,answers){
      choice=null;
      if(!outstanding||outstanding.sha!==head.sha||!equal(outstanding.local,local)||!equal(outstanding.rows,merged.conflicts)){
        outstanding={rows:merged.conflicts,local,sha:head.sha,stamp:++conflictId,answers,
          projects:head.state.projects.map(({id,name})=>({id,name}))};
      }
      status('conflict',{count:outstanding.rows.length,stamp:outstanding.stamp});
      return POLL;
    }
    function guardProgress(cloud,head){
      const observed=cloud.observed||cloud;
      check(head.sha===observed.sha?head.rev===observed.rev:head.rev>observed.rev,'rollback');
      check(head.sha===cloud.sha?head.rev===cloud.rev&&equal(head.state,cloud.base)&&
        equal(head.receipts||{},cloud.receipts||{}):head.rev>cloud.rev,'rollback');
      if(cloud.receipts)for(const actor of Object.keys(cloud.receipts)){
        check(Object.hasOwn(head.receipts||{},actor),'rollback');
      }
    }
    async function round(signal){
      if(stopped||document.hidden)return POLL;
      if(navigator.onLine===false){status('offline');return POLL;}
      await before();
      if(stopped||document.hidden||!active())return 2500;
      let cloud=PhiVault.cloud();
      if(!cloud)return POLL;
      check(cloud.base?.settings?.sample===false&&getData()?.settings?.sample===false,'integrity');
      if(cloud.nextAt>Date.now()){
        nextAt=cloud.nextAt;status('rate',{nextAt});return nextAt-Date.now();
      }
      const api=transport(cloud.access);
      const canContinue=()=>!signal.aborted&&sameSession(cloud);
      const busy=()=>{if(!stopped&&!document.hidden)status('waiting');return POLL;};
      if(!outstanding)status('syncing');
      const conditional=cache?.sha===cloud.sha&&!cloud.observed&&!cloud.intent&&!choice?cache.etag:null;
      let head=await read(api,cloud.access,signal,conditional);
      if(!canContinue())return busy();
      if(!head)head={state:cloud.base,receipts:cloud.receipts,rev:cloud.rev,sha:cloud.sha,etag:conditional};
      guardProgress(cloud,head);
      nextAt=0;
      cache={sha:head.sha,etag:head.etag};
      const acceptedId=head.receipts?.[cloud.writer];
      const ownReceipt=cloud.intent&&[cloud.intent,...(cloud.priorIntents||[])].find(i=>i.id===acceptedId);
      // Saving an observed high-water mark is necessary even if a draft or a
      // decision prevents applying that version to the currently visible editor.
      let disputed=cloud.review?.paths||[];
      async function remember(rows){
        const updated={...cloud,observed:{rev:head.rev,sha:head.sha}};
        if(rows){
          const paths=new Map(disputed.map(path=>[JSON.stringify(path),path]));
          rows.forEach(row=>paths.set(row.id,row.path));
          updated.review={sha:head.sha,state:head.state,paths:[...paths.values()]};
        }
        if(cloud.observed?.sha===head.sha&&(!rows||
            cloud.review?.sha===head.sha&&equal(cloud.review.paths,updated.review.paths)))return;
        await commit(getData(),updated,false);cloud=updated;
      }
      if(head.sha!==cloud.sha){
        const local=structuredClone(getData());
        let merged=local;
        // If another device edited our acknowledged revision, its edits must be
        // compared against what we actually sent, including a later local undo.
        const ancestor=ownReceipt?ownReceipt.snapshot:cloud.base;
        if(!equal(local,head.state)){
          const reviewed=choice||outstanding;
          const answers=reviewed&&reviewed.sha===head.sha&&equal(reviewed.local,local)?reviewed.answers:{};
          let result;
          try{
            // A previous explicit conflict cannot silently turn into a permitted
            // deletion just because a third writer touched an unrelated field.
            if(cloud.review&&!cloud.review.paths){
              disputed=PhiCloudMerge.merge(ancestor,local,cloud.review.state).conflicts.map(c=>c.path);
            }
            result=PhiCloudMerge.merge(ancestor,local,head.state,answers,disputed);
          }catch{check(false,'candidate')}
          if(result.conflicts.length){
            await remember(result.conflicts);
            if(!canContinue()||!equal(local,getData()))return busy();
            return conflict(result,head,local,answers);
          }
          merged=result.data;
        }
        const visible=!equal(merged,local);
        if(visible&&!canApply()){await remember(false);return busy();}
        if(!canContinue())return busy();
        const updated=nextCloud(cloud.access,head,cloud.writer);
        await commit(merged,updated,visible);
        cloud=updated;
        if(!canContinue())return busy();
      }
      outstanding=null;choice=null;
      if(!cloud.intent&&equal(getData(),cloud.base)){
        checkedAt=Date.now();failCount=0;status('synced');return POLL;
      }
      if(Date.now()<lastWrite+SPACING){
        status('pending');return lastWrite+SPACING-Date.now();
      }
      // The last request might have succeeded late. Remember each outstanding
      // compare-and-set attempt until its base changes. Resend only the user's
      // CURRENT contents (including a deliberate undo to the original base).
      const writer=cloud.writer||randomId(), prior=cloud.intent;
      const unchanged=prior&&equal(getData(),prior.snapshot);
      const intent=unchanged?prior:{id:randomId(),snapshot:structuredClone(getData())};
      async function beforePut(){
        check(canContinue()&&equal(intent.snapshot,getData()),'aborted');
        await PhiVault.assertCurrent();
        check(canContinue()&&equal(intent.snapshot,getData()),'aborted');
      }
      check(intent.snapshot?.settings?.sample===false,'candidate');
      const rev=cloud.rev+1,receipts={...cloud.receipts,[writer]:intent.id};
      let packet;
      try{
        const encoder=PhiCloudBox.sealForSync||PhiCloudBox.seal;
        packet=await encoder(cloud.access.secret,intent.snapshot,rev,structuredClone(receipts));
      }
      catch(e){if(e.code==='too_large')throw e;check(false,'candidate')}
      if(!canContinue())return busy();
      if(snapshotHasFiles(intent.snapshot,cloud.base)){
        check(typeof globalThis.PhiFiles?.publish==='function','candidate');
        status('media');
        const media={
          async readMedia(params){progress(600000);const bytes=await api.readMedia(params);progress(600000);return bytes;},
          async writeMedia(params){progress(600000);await api.writeMedia({...params,beforePut});progress(600000);}
        };
        await PhiFiles.publish(intent.snapshot,cloud.base,media,signal,beforePut);
        progress(35000);
        if(!canContinue())return busy();
        status('syncing');
      }
      const newlyStaged=!unchanged;
      const beforeStaging=cloud;
      if(newlyStaged){
        if(!equal(intent.snapshot,getData())){status('pending');return COMBINE;}
        await beforePut();
        const staged={...cloud,writer,intent};
        if(prior)staged.priorIntents=[...(cloud.priorIntents||[]),prior];
        await commit(getData(),staged,false);
        cloud=staged;
      }
      if(!canContinue())return busy();
      await PhiVault.assertCurrent();
      if(!canContinue())return busy();
      lastWrite=Date.now();
      let result;
      try{result=await api.write({sha:cloud.sha,text:packet,signal,beforePut})}
      catch(err){
        // A definitive rejection of a NEW operation is different from a lost
        // response. Never replay a superseded, definitely unsent edit later.
        if(newlyStaged&&canContinue()&&(err.beforeWrite||['public','identity','config','denied'].includes(err.code)||
            err.status>=400&&err.status<500)){
          await commit(getData(),beforeStaging,false);
        }
        throw err;
      }
      if(stopped||signal.aborted)return POLL;
      await before();
      if(!canContinue())return busy();
      const updated=nextCloud(cloud.access,{state:intent.snapshot,rev,sha:result.sha,receipts},writer);
      await commit(getData(),updated,false);
      cloud=updated;
      cache=null;
      if(!canContinue())return busy();
      checkedAt=Date.now();failCount=0;
      if(equal(getData(),intent.snapshot)){status('synced');return POLL;}
      status('pending');return SPACING;
    }
    async function failure(e){
      if(stopped||document.hidden)return POLL;
      if(e.code==='conflict'){cache=null;if(failCount++>=4){blocked='rejected';status('rejected');return POLL;}status('pending');return 800+Math.random()*850;}
      if(e.code==='rate'){
        const wait=Math.min(86400000,Math.max(e.retryAfterMs||60000,60000*(2**Math.min(failCount++,4))));
        const meta=PhiVault.cloud();
        const existing=Math.max(nextAt,meta?.nextAt||0);
        nextAt=Math.max(existing,Date.now()+wait);
        if(meta&&active()&&nextAt>existing){
          try{await commit(getData(),{...meta,nextAt},false)}
          catch{status('local');return wait}
        }
        status('rate',{nextAt});return nextAt-Date.now();
      }
      if(e.code==='http'&&e.status>=400&&e.status<500){blocked='rejected';status('rejected');return POLL;}
      if(['denied','identity','public','integrity','too_large','origin','invalid_response','missing','rollback','candidate','config'].includes(e.code)){
        blocked=e.code;status(blocked);return POLL;
      }
      if(e.code==='STALE'||e.code==='LOCKED'||e.code==='UNAVAILABLE'||e.code==='INVALID'){
        status('local');return POLL;
      }
      const delay=Math.min(120000,2200*(2**Math.min(6,failCount++)));
      status(navigator.onLine===false||e.code==='offline'?'offline':'retry');
      return delay;
    }
    function begin(){
      if(stopped||document.hidden||blocked||job)return;
      if(nextAt>Date.now()){upcoming(1);return;}
      current=new AbortController();
      const c=current;
      const meta=PhiVault.cloud();
      const longTransfer=meta&&snapshotHasFiles(meta.intent?.snapshot||getData(),meta.base);
      let limit;
      progress=ms=>{if(c===current&&!c.signal.aborted){clearTimeout(limit);limit=setTimeout(()=>c.abort(),ms)}};
      progress(longTransfer?600000:35000);
      job=round(c.signal).catch(failure).then(delay=>{
        clearTimeout(limit);
        current=null;job=null;progress=()=>{};
        const rush=queued;queued=false;
        if(!stopped)upcoming(rush?Math.min(delay,300):delay);
      });
      return job;
    }
    const returned=()=>{if(document.hidden)pause();else retry()};
    const disconnected=()=>{if(!blocked)status('offline');pause()};
    const subscriptions=[
      [window,'online',returned],[window,'offline',disconnected],
      [window,'focus',returned],[window,'pageshow',returned],
      [window,'pagehide',pause],[document,'visibilitychange',returned]
    ];
    for(const [node,type,fn] of subscriptions)node.addEventListener(type,fn);
    status('syncing');upcoming(0);
    return Object.freeze({
      stop,markDirty,retry,resolve,
      async holdRate(err){const wait=await failure(err);if(!job)upcoming(wait)},
      remaining:()=>Math.max(0,nextAt-Date.now()),
      conflicts:()=>outstanding?structuredClone({stamp:outstanding.stamp,rows:outstanding.rows,projects:outstanding.projects}):null,
      recheck(){blocked='';failCount=0;cache=null;outstanding=null;choice=null;retry('now')},
      get busy(){return !!job}
    });
  }
  function snapshotHasFiles(state,base){
    return Object.entries(state?.files||{}).some(([id,item])=>{
      const old=base?.files?.[id];return !old||old.key!==item.key||old.hash!==item.hash||old.size!==item.size;
    });
  }
  globalThis.PhiCloud=Object.freeze({create,connect,connectAccess,equal,site,transport});
})();
