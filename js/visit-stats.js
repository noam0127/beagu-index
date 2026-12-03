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
  window.beaguVisitReady = (async () => {
    const attempts=guidePage?1:3;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        if (typeof supabaseClient === 'undefined') throw new Error('CLIENT_UNAVAILABLE');
        // Reuse the same event UUID on retries, preventing duplicate visit events.
        const {data,error} = await invokeTelemetry({action:'visit',visitor,event,page,...dimensions,entry_page:rawPage});
        if (error) throw error;
        if (validVisit(data)) {visitConfirmed=true;return true;}
        throw new Error('INVALID_VISIT_STATS');
      } catch (error) {
        // Do not fight a deliberate server throttle. Jitter transient retries
        // instead of synchronizing all browsers after an outage.
        if (attempt === attempts-1 || !retryableTelemetry(error)) return null;
        await new Promise(resolve => setTimeout(resolve, retryDelay(attempt)));
      }
    }
    return null;
  })();
})();
