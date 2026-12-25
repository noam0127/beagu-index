/* Presence-only collector for game pages. No visit-event writes and no game scoring changes. */
(() => {
  'use strict';
  // Owner device (?owner-device=on) and automation browsers (navigator.webdriver === true)
  // send no presence ping from game pages.
  function ownerExcluded(){try{return localStorage.getItem('beagu-owner-device-v1')==='1';}catch(_){return false;}}
  function isAutomation(){try{return typeof navigator!=='undefined'&&navigator.webdriver===true;}catch(_){return false;}}
  if(ownerExcluded()||isAutomation())return;
  const key='beagu-visitor-v1';
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  let visitor='';
  for(const storage of [()=>localStorage,()=>sessionStorage]){
    try{
      const store=storage(),saved=store.getItem(key);
      visitor=uuid.test(saved||'')?saved:crypto.randomUUID();
      if(!uuid.test(saved||''))store.setItem(key,visitor);
      break;
    }catch(_){visitor='';}
  }
  if(!visitor)return;
  const raw=location.pathname.split('/').pop()||'';
  const page=raw==='teacher-volleyball.html'?'volleyball':raw==='teacher-run.html'?'teacher-run':'other';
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
  async function invokePresence(){
    const controller=new AbortController();
    let timer;
    const deadline=new Promise((_,reject)=>{
      timer=setTimeout(()=>{reject(Error('TELEMETRY_TIMEOUT'));controller.abort()},8000);
    });
    const operation=Promise.resolve().then(()=>supabaseClient.functions.invoke('beagu-telemetry-v2',{body:{action:'ping',visitor,page},signal:controller.signal}));
    try{return await Promise.race([operation,deadline])}finally{clearTimeout(timer)}
  }
  let pending=false;
  let lastPresenceAttempt=-Infinity;
  async function ping(){
    if(pending||document.visibilityState!=='visible'||typeof supabaseClient==='undefined')return;
    const now=Date.now();
    if(now-lastPresenceAttempt<60000)return;
    lastPresenceAttempt=now;
    pending=true;
    try{await sharedPresence(page,invokePresence)}
    catch(_){/* Telemetry must never block gameplay. */}
    finally{pending=false}
  }
  window.setTimeout(()=>{void ping()},1800);
  window.setInterval(()=>{void ping()},60000);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void ping()});
})();