(() => {
  'use strict';
  if(window.self!==window.top){const footer=document.querySelector('.beagu-common-footer');if(footer)footer.hidden=true;return;}
  const key = 'beagu-visitor-v1';
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  // Aggregate counts are administrator-only UI. Remove only the obsolete cache;
  // retain the existing visitor UUID, event identity and all collection semantics.
  const aggregateKey='beagu-public-visit-aggregate-v11405';
  for (const store of [() => sessionStorage, () => localStorage]) {
    try { store().removeItem(aggregateKey); } catch (_) {}
  }
  if(location.pathname.endsWith('/release-policy.html'))return;

  // Owner-device exclusion: a local-only flag the operator sets once per
  // browser by opening any page with ?owner-device=on (off removes it).
  // The flag is never sent to the server and identifies nobody; it only
  // suppresses this browser's own visit/view recording, so no new personal
  // data is collected and nobody can inflate counts with it. The parameter
  // is stripped from the address bar so it is not shared or bookmarked.
  const ownerKey='beagu-owner-device-v1';
  try{
    const params=new URLSearchParams(location.search);
    const toggle=params.get('owner-device');
    if(toggle==='on'||toggle==='off'){
      if(toggle==='on')localStorage.setItem(ownerKey,'1');
      else localStorage.removeItem(ownerKey);
      params.delete('owner-device');
      const query=params.toString();
      history.replaceState(null,'',location.pathname+(query?'?'+query:'')+location.hash);
    }
  }catch(_){}
  const ownerExcluded=()=>{try{return localStorage.getItem(ownerKey)==='1';}catch(_){return false;}};
  // Automation browsers (navigator.webdriver === true, e.g. Playwright/AI tests)
  // are excluded from visit and presence telemetry exactly like the owner device.
  const isAutomation=()=>{try{return typeof navigator!=='undefined'&&navigator.webdriver===true;}catch(_){return false;}};
  const excluded=()=>ownerExcluded()||isAutomation();
  window.BeaguOwnerDevice=Object.freeze({excluded,ownerDevice:ownerExcluded,isAutomation});

  // Use a stable anonymous visitor token; fall back to session storage when
  // persistent browser storage is blocked. Never invent aggregate figures.
  let visitor = null;
  for (const store of [() => localStorage, () => sessionStorage]) {
    try {
      const storage = store();
      const saved = storage.getItem(key);
      visitor = uuid.test(saved || '') ? saved : crypto.randomUUID();
      if (!uuid.test(saved || '')) storage.setItem(key, visitor);
      break;
    } catch (_) {
      visitor = null;
    }
  }
  if (!visitor) {
    window.beaguVisitor = null;
    return;
  }
  window.beaguVisitor = visitor;

  // Owner device or automation browser: record no visit and no presence.
  // beaguVisitReady still settles so consumers never wait on it.
  if(excluded()){
    window.beaguVisitReady=Promise.resolve(null);
    return;
  }

  const event = crypto.randomUUID();
  const dimensions=window.BeaguMeasurement?.current()||{};
  const rawPage = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/,'');
  // Preserve the existing server page categories and original visit events.
  const page = ['index','search','result','survey','challenge'].includes(rawPage)
    ? rawPage
    : ['search-lv1','search-lv2','school-report','statistics'].includes(rawPage) ? 'search' : 'index';

  // Passive site presence. Browser UUID already exists for anonymous visit counting.
  // A heartbeat is sent at most once per minute while the page is visible;
  // failures never delay page content, search, or the existing visit counter.
  // Bound an SDK invocation even if the transport fails to settle after abort.
  async function invokeTelemetry(body){
    const controller=new AbortController();
    let timer;
    const deadline=new Promise((_,reject)=>{
      timer=setTimeout(()=>{reject(Error('TELEMETRY_TIMEOUT'));controller.abort();},8000);
    });
    const operation=Promise.resolve().then(()=>supabaseClient.functions.invoke('beagu-telemetry-v2',{body,signal:controller.signal}));
    try{return await Promise.race([operation,deadline]);}
    finally{clearTimeout(timer);}
  }
  // Same browser, same page only: the stored server contract already ignores
  // presence writes within 30 seconds. Keep the 60-second heartbeat and all visit events.
  async function sharedPresence(page,send){
    const storageKey='beagu-presence-confirmed-v123';
    const perform=async()=>{
      let last=null;
      try{last=JSON.parse(localStorage.getItem(storageKey)||'null')}catch(_){}
      const age=Date.now()-Number(last?.at);
      if(last?.visitor===visitor&&last.page===page&&age>=0&&age<30000)return;
      try{
        const result=await send();
        if(!result?.error&&result?.data?.ok===true&&!result.data.admin_excluded){
          try{localStorage.setItem(storageKey,JSON.stringify({visitor,page,at:Date.now()}))}catch(_){}
        }
      }catch(_){}
    };
    if(typeof navigator.locks?.request!=='function')return perform();
    let entered=false;
    try{
      await navigator.locks.request('beagu-presence-v123:'+visitor,async()=>{
        entered=true;await perform();
      });
    }catch(_){if(!entered)await perform()}
  }
  let visitConfirmed=false;
  let presencePending=false;
  let lastPresenceAttempt=-Infinity;
  const presencePage=/^[a-z0-9-]{1,48}$/.test(rawPage)?rawPage:'other';
  const guidePage=['about','school-culture','teacher-transfer','work-environment','democratic-culture','research','methodology','faq','ai-guide'].includes(rawPage);
  async function presencePing(){
    if(guidePage || !visitConfirmed || presencePending || document.visibilityState!=='visible' ||
       typeof supabaseClient==='undefined')return;
    const now=Date.now();
    if(now-lastPresenceAttempt<60000)return;
    lastPresenceAttempt=now;
    presencePending=true;
    try{
      await sharedPresence(presencePage,()=>invokeTelemetry({action:'ping',visitor,page:presencePage}));
    }catch(_){ /* nonblocking; telemetry is best effort */ }
    finally{presencePending=false}
  }
  if(!guidePage){
    window.setTimeout(()=>{void presencePing()},1800);
    window.setInterval(()=>{void presencePing()},60000);
    document.addEventListener('visibilitychange',()=>{
      if(document.visibilityState==='visible')void presencePing();
    });
  }

  // Validate the existing Edge response for retry/presence semantics, without
  // exposing its aggregate counts through the DOM, storage or a public Promise.
  const validVisit = raw => {
    const result = Array.isArray(raw) ? raw[0] : raw;
    if (!result || typeof result !== 'object') return false;
    return ['today','month','total'].every(stat => {
      const value = result[stat];
      const n = typeof value === 'number' ? value
        : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
      return Number.isSafeInteger(n) && n >= 0;
    });
  };

  // Do not retry definitive client/rate-limit errors. Unknown transport and
  // temporary server failures retain the original event and bounded attempts.
  function retryableTelemetry(error){
    const status=Number(error?.context?.status??error?.status);
    return !Number.isInteger(status)||status===0||status===408||status>=500;
  }
  const retryDelay=attempt=>Math.round(3000*Math.pow(3,attempt)*(1+Math.random()));
  // Retain only anonymous same-tab, same-day events; never expose counts.
  const day=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const keyOut='beagu-visit-outbox-v12313';
  const current={body:{action:'visit',visitor,event,page,...dimensions,entry_page:rawPage},day:day()};
  let queue=[current], anonymous=false, running=null, prepared=false;
  function persist(){if(anonymous)try{sessionStorage.setItem(keyOut,JSON.stringify(queue));}catch(_){}}
  // Auth initialization can outlive the transport deadline. Retain one SDK
  // read until it settles, but release this collector after eight seconds.
  // A timeout is an unknown session, never permission to record anonymously.
  let sessionRead=null;
  function readSession(){
    if(sessionRead)return sessionRead.result;
    const state={result:null};
    sessionRead=state;
    const operation=Promise.resolve().then(()=>supabaseClient.auth.getSession());
    const release=()=>{if(sessionRead===state)sessionRead=null;};
    operation.then(release,release);
    let timer;
    const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('TELEMETRY_AUTH_TIMEOUT')),8000);});
    state.result=Promise.race([operation,deadline]).then(result=>{
      if(result?.error || !result?.data || !Object.prototype.hasOwnProperty.call(result.data,'session'))return null;
      const session=result.data.session;
      return session===null || typeof session==='object'?result.data:null;
    }).catch(()=>null).finally(()=>clearTimeout(timer));
    return state.result;
  }
  async function prepare(){
    if(guidePage)return true;
    const data=await readSession();
    if(!data)return false;
    anonymous=!data.session;
    if(!anonymous){try{sessionStorage.removeItem(keyOut);}catch(_){}return true;}
    try{
      const old=JSON.parse(sessionStorage.getItem(keyOut)||'[]');
      if(Array.isArray(old)){
        const valid=old.filter(x=>x?.day===day()&&x.body?.visitor===visitor&&x.body.action==='visit'&&uuid.test(x.body.event||'')&&['index','search','result','survey','challenge'].includes(x.body.page));
        queue=[...new Map([...valid,current].map(x=>[x.body.event,x])).values()].slice(-20);
      }
    }catch(_){}
    persist();
    return true;
  }
  async function drain(){
    if(running)return running;
    running=(async()=>{
      if(!prepared){
        if(!await prepare())return null;
        prepared=true;
      }
      queue=queue.filter(x=>x.day===day());persist();
      for(const item of [...queue]){
        for(let attempt=0;attempt<(guidePage?1:3);attempt++){
          try{
            if(item.day!==day())return null;
            if(anonymous){
              const data=await readSession();
              if(!data)return null;
              if(data.session){queue=[];try{sessionStorage.removeItem(keyOut);}catch(_){}anonymous=false;return null;}
            }
            const {data,error}=await invokeTelemetry(item.body);
            if(error){
              if(Number(error.context?.status??error.status)===429)return null;
              if(!retryableTelemetry(error)){queue=queue.filter(x=>x!==item);persist();break;}
              throw error;
            }
            const result=Array.isArray(data)?data[0]:data;
            if(result?.rate_limited)return null;
            if(!validVisit(data))throw Error('INVALID_VISIT_STATS');
            if(item===current&&!result.admin_excluded)visitConfirmed=true;
            queue=queue.filter(x=>x!==item);persist();break;
          }catch(error){
            if(attempt===(guidePage?0:2)||!retryableTelemetry(error))return null;
            await new Promise(resolve=>setTimeout(resolve,retryDelay(attempt)));
          }
        }
      }
      return visitConfirmed?true:null;
    })().finally(()=>{running=null;});
    return running;
  }
  window.beaguVisitReady=drain();
  if(!guidePage){
    const retryPending=()=>{if(queue.length&&(!prepared||anonymous))void drain();};
    window.addEventListener('online',retryPending);
    window.setInterval(()=>{if(document.visibilityState==='visible')retryPending();},60000);
  }
})();
