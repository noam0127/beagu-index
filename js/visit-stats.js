(() => {
  'use strict';
  const key = 'beagu-visitor-v1';
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const cells = [...document.querySelectorAll('[data-stat]')];
  const show = text => cells.forEach(el => { el.textContent = text; });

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
  const rawPage = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/,'');
  // Preserve the existing server page categories and original visit events.
  const page = ['index','search','result','survey','challenge'].includes(rawPage)
    ? rawPage
    : ['search-lv1','search-lv2','school-report','statistics'].includes(rawPage) ? 'search' : 'index';

  // Passive site presence. Browser UUID already exists for anonymous visit counting.
  // A heartbeat is sent at most once per minute while the page is visible;
  // failures never delay page content, search, or the existing visit counter.
  let presencePending=false;
  const presencePage=/^[a-z0-9-]{1,48}$/.test(rawPage)?rawPage:'other';
  async function presencePing(){
    if(presencePending || document.visibilityState!=='visible' ||
       typeof supabaseClient==='undefined')return;
    presencePending=true;
    try{
      await supabaseClient.functions.invoke('beagu-telemetry-v2',{
        body:{action:'ping',visitor,page:presencePage}
      });
    }catch(_){ /* nonblocking; telemetry is best effort */ }
    finally{presencePending=false}
  }
  window.setTimeout(()=>{void presencePing()},1800);
  window.setInterval(()=>{void presencePing()},60000);
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible')void presencePing();
  });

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
    for (const el of cells) {
      const n = values[el.dataset.stat];
      if (Number.isSafeInteger(n)) el.textContent = n.toLocaleString('ko-KR');
    }
    return true;
  };

  // Per-tab outbox: never persist credentials or replay across a Seoul date.
  const day = () => new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const outboxKey = 'beagu-visit-outbox-v1';
  const current = {action:'visit',visitor,event,page,day:day()};
  let queue = [current], running = null, anonymous = false, prepared = false;
  function persist(){
    if(!anonymous)return;
    try{sessionStorage.setItem(outboxKey,JSON.stringify(queue));}catch(_){}
  }
  async function prepare(){
    // Never replay an administrator's queued event under another identity.
    try{
      const {data,error}=await supabaseClient.auth.getSession();
      anonymous=!error && !data.session;
      if(!anonymous){sessionStorage.removeItem(outboxKey);return;}
      const old=JSON.parse(sessionStorage.getItem(outboxKey)||'[]');
      if(Array.isArray(old)){
        const valid=old.filter(x=>x && x.action==='visit' && x.visitor===visitor && uuid.test(x.event||'') && x.day===day() && ['index','search','result','survey','challenge'].includes(x.page));
        queue=[...new Map([...valid,current].map(x=>[x.event,x])).values()].slice(-20);
      }
      persist();
    }catch(_){anonymous=false;}
  }
  async function drain(){
    if(!prepared)return null;
    if(running)return running;
    running=(async()=>{
      let last=null;
      if(anonymous){
        try{
          const {data,error}=await supabaseClient.auth.getSession();
          if(error)return null;
          if(data.session){queue=[];persist();anonymous=false;return null;}
        }catch(_){return null;}
      }
      queue=queue.filter(x=>x.day===day());persist();
      for(const item of [...queue]){
        if(item.day!==day()) {queue=queue.filter(x=>x.event!==item.event);persist();continue;}
        const {day:ignored,...body}=item;
        let accepted=false;
        for(let attempt=0;attempt<3;attempt++){
          try{
            if(item.day!==day())return last;
            if(anonymous){
              const session=await supabaseClient.auth.getSession();
              if(session.error)return last;
              if(session.data.session){queue=[];persist();anonymous=false;return last;}
            }
            const {data,error}=await supabaseClient.functions.invoke('beagu-telemetry-v2',{body});
            if(error){
              const status=error.context?.status;
              if(status===429)return last;
              if(status>=400&&status<500){queue=queue.filter(x=>x.event!==item.event);persist();break;}
              throw error;
            }
            if(data?.rate_limited===true)return last;
            if(!display(data))throw new Error('INVALID_VISIT_STATS');
            accepted=true;last=data;break;
          }catch(_){
            if(attempt===2)return last;
            await new Promise(resolve=>setTimeout(resolve,900*(attempt+1)+Math.floor(Math.random()*250)));
          }
        }
        if(accepted){queue=queue.filter(x=>x.event!==item.event);persist();}
      }
      return last;
    })().finally(()=>{running=null;});
    return running;
  }
  window.beaguVisitReady=(async()=>{
    await prepare();
    prepared=true;
    const result=await drain();
    if(!result)show('집계 확인 불가');
    return result;
  })();
  window.addEventListener('online',()=>{if(prepared&&anonymous)void drain();});
  window.setInterval(()=>{if(anonymous&&queue.length&&document.visibilityState==='visible')void drain();},60000);
})();
