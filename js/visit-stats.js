(() => {
  'use strict';
  if(window.self!==window.top){const footer=document.querySelector('.beagu-common-footer');if(footer)footer.hidden=true;return;}
  const key = 'beagu-visitor-v1';
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const cells = [...document.querySelectorAll('[data-stat]')];
  const show = text => cells.forEach(el => { el.textContent = text; });
  const aggregateKey='beagu-public-visit-aggregate-v11405';
  if(location.pathname.endsWith('/release-policy.html')){
    try{const saved=JSON.parse(sessionStorage.getItem(aggregateKey)||'null');if(saved&&['today','month','total'].every(k=>Number.isSafeInteger(saved[k])&&saved[k]>=0)){for(const el of cells)el.textContent=saved[el.dataset.stat].toLocaleString('ko-KR');return;}}catch(_){}
    show('집계 확인 불가');return;
  }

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
    show('저장 허용 필요');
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
      await invokeTelemetry({action:'ping',visitor,page:presencePage});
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

  const display = raw => {
    const result = Array.isArray(raw) ? raw[0] : raw;
    if (!result || typeof result !== 'object') return false;
    let valid = true;
    const values = {};
    for (const stat of ['today','month','total']) {
      const value = result[stat];
      const n = typeof value === 'number' ? value
        : typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
      if (!Number.isSafeInteger(n) || n < 0) valid = false;
      values[stat] = n;
    }
    if (!valid) return false;
    try{sessionStorage.setItem(aggregateKey,JSON.stringify(values));}catch(_){}
    for (const el of cells) {
      const n = values[el.dataset.stat];
      if (Number.isSafeInteger(n)) el.textContent = n.toLocaleString('ko-KR');
    }
    return true;
  };

  window.beaguVisitReady = (async () => {
    const attempts=guidePage?1:3;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        if (typeof supabaseClient === 'undefined') throw new Error('CLIENT_UNAVAILABLE');
        // Reuse the same event UUID on retries, preventing duplicate visit events.
        const {data,error} = await invokeTelemetry({action:'visit',visitor,event,page,...dimensions,entry_page:rawPage});
        if (error) throw error;
        if (display(data)) {visitConfirmed=true;return data;}
        throw new Error('INVALID_VISIT_STATS');
      } catch (_) {
        // Never leave the initial placeholder visible after a failed attempt.
        // Keep the original event UUID for bounded, non-overlapping retries.
        show('집계 확인 불가');
        if (attempt === attempts-1) return null;
        await new Promise(resolve => setTimeout(resolve, 3000 * Math.pow(3,attempt)));
      }
    }
    return null;
  })();
})();
