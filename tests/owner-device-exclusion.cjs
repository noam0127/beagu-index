const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const telemetry=fs.readFileSync(path.join(root,'js/search-telemetry-v1.js'),'utf8');
const widget=fs.readFileSync(path.join(root,'js/school-view-counts-v1.js'),'utf8');
const visitStats=fs.readFileSync(path.join(root,'js/visit-stats.js'),'utf8');
const games=fs.readFileSync(path.join(root,'js/beagu-presence-games-v1.js'),'utf8');
const visitor='123e4567-e89b-42d3-a456-426614174000';
const tick=()=>new Promise(r=>setImmediate(r));
function storage(init={}){
  const map=new Map(Object.entries(init));
  return {getItem:k=>map.has(k)?map.get(k):null,setItem:(k,v)=>map.set(k,String(v)),
    removeItem:k=>map.delete(k),_map:map};
}

async function telemetryScenario(store,nav={}){
  const calls=[],history=[];
  let seq=0;
  const win={beaguVisitor:visitor,BeaguPersonalFeedHistory:{recordSchool:id=>history.push(id)}};
  const rpc=(name,args)=>{calls.push(name);
    if(name==='beagu_record_school_view_v2')
      return Promise.resolve({data:{school_id:args.p_school_id,views:1},error:null});
    return Promise.resolve({data:true,error:null});};
  const ctx={window:win,supabaseClient:{rpc},Date,console,Promise,navigator:nav,
    crypto:{randomUUID:()=>('00000000-0000-4000-8000-'+String(++seq).padStart(12,'0'))}};
  if(store)ctx.localStorage=store;
  vm.runInNewContext(telemetry,ctx,{filename:'search-telemetry-v1.js'});
  win.BeaguSearchTelemetry.selected('1234567',0,'search',{isTrusted:true});
  win.BeaguSearchTelemetry.searchConfirmed('7654321',0,'search');
  win.BeaguSearchTelemetry.detailViewed('1234567',0,'search');
  win.BeaguSearchTelemetry.selectedFromReport('7654321');
  await tick();await tick();
  return {calls,history};
}

async function widgetScenario(store,nav={}){
  const calls=[];
  const win={};
  const rpc=(name,args)=>{calls.push(name);
    return Promise.resolve({data:{school_id:args.p_school_id,views:1},error:null});};
  vm.runInNewContext(widget,{window:win,supabaseClient:{rpc},localStorage:store,console,Promise,navigator:nav,document:{querySelectorAll:()=>[]}},
    {filename:'school-view-counts-v1.js'});
  await win.BeaguSchoolViewCounts.record('1234567','00000000-0000-4000-8000-000000000001',visitor);
  return calls;
}

async function gamesScenario(store,nav={}){
  const sent=[];
  let ping=()=>{};
  vm.runInNewContext(games,{
    window:{setTimeout(fn){ping=fn},setInterval(){},addEventListener(){}},
    navigator:nav,AbortController,setTimeout,clearTimeout,
    document:{visibilityState:'visible',addEventListener(){}},
    location:{pathname:'/teacher-volleyball.html'},
    localStorage:store,sessionStorage:storage(),
    crypto:{randomUUID:()=> 'cccccccc-cccc-4ccc-8ccc-cccccccccccc'},
    supabaseClient:{functions:{invoke:async(n,o)=>{sent.push(o.body);return {data:{ok:true}};}}}
  },{filename:'beagu-presence-games-v1.js'});
  ping();await tick();await tick();
  return sent;
}

async function visitScenario(search,store,hash='',nav={}){
  const invokes=[],replaced=[];
  const later=(fn,ms)=>{const t=setTimeout(fn,ms);t.unref();return t;};
  const win={setTimeout:later,setInterval:later,addEventListener:()=>{}};
  win.self=win;win.top=win;
  const location={pathname:'/index.html',search,hash};
  const supabaseClient={
    auth:{getSession:()=>Promise.resolve({data:{session:null},error:null})},
    functions:{invoke:(name,opts)=>{invokes.push(opts.body.action);
      return Promise.resolve({data:[{today:1,month:2,total:3}],error:null});}}};
  vm.runInNewContext(visitStats,{
    window:win,location,localStorage:store,sessionStorage:storage(),
    document:{querySelector:()=>null,visibilityState:'visible',addEventListener:()=>{}},
    history:{replaceState:(a,b,url)=>replaced.push(url)},
    navigator:nav,supabaseClient,URLSearchParams,Intl,Date,console,Promise,Map,Set,
    crypto:{randomUUID:()=>'00000000-0000-4000-8000-0000000000aa'},
    setTimeout:later,setInterval:later,clearTimeout,AbortController
  },{filename:'visit-stats.js'});
  const ready=await win.beaguVisitReady;
  await tick();
  return {invokes,replaced,ready,excluded:win.BeaguOwnerDevice?.excluded(),automation:win.BeaguOwnerDevice?.isAutomation?.()};
}

(async()=>{
  // 1. Owner flag on: no server telemetry/view calls, local history kept.
  let r=await telemetryScenario(storage({'beagu-owner-device-v1':'1'}));
  assert.deepEqual(r.calls,[],'owner device must not log search/view events');
  assert.ok(r.history.length>0,'local personal history still records');
  // 2. Flag off/absent: normal recording.
  r=await telemetryScenario(storage());
  assert.ok(r.calls.includes('beagu_log_school_search'));
  assert.ok(r.calls.includes('beagu_record_school_view_v2'));
  // 3. No localStorage global (existing vm tests): still records, no crash.
  r=await telemetryScenario(null);
  assert.ok(r.calls.includes('beagu_record_school_view_v2'));
  // 4. Widget legacy record() guard.
  assert.deepEqual(await widgetScenario(storage({'beagu-owner-device-v1':'1'})),[]);
  assert.deepEqual(await widgetScenario(storage()),['beagu_record_school_view']);
  // 5. ?owner-device=on sets flag, strips param (keeping other query+hash),
  //    and that very page load records no visit.
  const store=storage();
  let v=await visitScenario('?owner-device=on&x=1',store,'#top');
  assert.equal(store.getItem('beagu-owner-device-v1'),'1');
  assert.deepEqual(v.replaced,['/index.html?x=1#top']);
  assert.deepEqual(v.invokes,[],'enabling load must not count as a visit');
  assert.equal(v.ready,null);
  assert.equal(v.excluded,true);
  // 6. Later plain load on the same browser stays excluded.
  v=await visitScenario('',store);
  assert.deepEqual(v.invokes,[]);
  assert.equal(v.excluded,true);
  // 7. ?owner-device=off clears the flag; that load counts normally again.
  v=await visitScenario('?owner-device=off',store);
  assert.equal(store.getItem('beagu-owner-device-v1'),null);
  assert.deepEqual(v.replaced,['/index.html']);
  assert.deepEqual(v.invokes,['visit']);
  assert.equal(v.excluded,false);
  // 8. Ordinary visitor: visit recorded, no flag written.
  const fresh=storage();
  v=await visitScenario('',fresh);
  assert.deepEqual(v.invokes,['visit']);
  assert.equal(fresh.getItem('beagu-owner-device-v1'),null);
  assert.equal(v.automation,false);
  // 9. Automation browser (navigator.webdriver === true, e.g. Playwright):
  //    no search/view telemetry, local history kept.
  r=await telemetryScenario(storage(),{webdriver:true});
  assert.deepEqual(r.calls,[],'automation must not log search/view events');
  assert.ok(r.history.length>0,'local personal history still records');
  // 10. Automation browser: no legacy school-view record either.
  assert.deepEqual(await widgetScenario(storage(),{webdriver:true}),[]);
  // 11. Automation browser: visit-stats sends no visit or presence ping.
  const auto=storage();
  v=await visitScenario('',auto,'',{webdriver:true});
  assert.deepEqual(v.invokes,[],'automation must not record a visit');
  assert.equal(v.ready,null);
  assert.equal(v.excluded,true);
  assert.equal(v.automation,true);
  assert.equal(auto.getItem('beagu-owner-device-v1'),null,'automation does not set the owner flag');
  // 12. Game-page presence: owner flag and automation both skip the ping.
  assert.deepEqual(await gamesScenario(storage({'beagu-owner-device-v1':'1'})),[]);
  assert.deepEqual(await gamesScenario(storage(),{webdriver:true}),[]);
  // 13. Ordinary browser on game pages keeps the presence ping.
  const gameDefault=await gamesScenario(storage());
  assert.equal(gameDefault.length,1);
  assert.equal(gameDefault[0].action,'ping');
  process.stdout.write('owner-device-exclusion: 13/13 scenarios passed\n');
})().catch(e=>{console.error(e);process.exit(1);});
