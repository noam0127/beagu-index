const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('js/beagu-home-notice-public-v1.js','utf8');
const key='beagu-level-session-v1';
const flush=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
function fixture(initialToken='fixture-session'){
 let now=1000,clockId=0;
 const timers=new Map(),events=new Map(),documentEvents=new Map(),requests=[];
 const store=new Map(initialToken?[[key,initialToken]]:[]);
 const storage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const section={hidden:false,dataset:{}},nodes=Object.fromEntries(['beaguHomeNoticeBody','beaguTierNotice','beaguTierNoticeLabel','beaguTierNoticeBody','beaguNoticeError'].map(id=>[id,{textContent:'',hidden:true,dataset:{},closest:()=>section}]));
 const document={hidden:false,getElementById:id=>nodes[id],addEventListener:(name,fn)=>documentEvents.set(name,fn)};
 const window={addEventListener:(name,fn)=>events.set(name,fn)};window.self=window;window.top=window;
 const context=vm.createContext({window,document,localStorage:storage,SUPABASE_URL:'https://fixture.invalid',SUPABASE_PUBLISHABLE_KEY:'fixture-key',AbortController,
  Date:{now:()=>now},setTimeout:(fn,ms)=>{const id=++clockId;timers.set(id,{at:now+ms,fn});return id;},clearTimeout:id=>timers.delete(id),
  fetch:(url,options)=>{const response=deferred(),body=deferred();const request={url,options,response,body};requests.push(request);options.signal.addEventListener('abort',()=>response.reject(Error('AbortError')),{once:true});return response.promise;}
 });
 vm.runInContext(source,context);
 return {requests,nodes,section,storage,document,
  emit:(name,event={})=>events.get(name)?.(event),
  visibility:hidden=>{document.hidden=hidden;documentEvents.get('visibilitychange')();},
  advance:ms=>{now+=ms;for(const [id,timer] of timers){if(timer.at<=now){timers.delete(id);timer.fn();}}},
  headers:async(index,status=200)=>{requests[index].response.resolve({ok:status>=200&&status<300,status,json:()=>requests[index].body.promise});await flush();},
  body:async(index,data)=>{requests[index].body.resolve(data);await flush();},
  complete:async(index,data,status=200)=>{requests[index].response.resolve({ok:status>=200&&status<300,status,json:()=>requests[index].body.promise});requests[index].body.resolve(data);await flush();}
 };
}
const notice=(level,text='current')=>({level,notices:[{audience:'all',body:'common-'+text},{audience:String(level),body:'level-'+text}]});
async function run(){
 const f=fixture();
 f.emit('pageshow');f.emit('focus');f.emit('focus');
 assert.equal(f.requests.length,1,'initial/pageshow/focus share one active read');
 assert.equal(f.requests[0].options.signal.aborted,false,'passive bursts do not abort the active read');
 assert.equal(f.requests[0].options.headers['X-Beagu-Session'],'fixture-session');
 assert.equal(f.requests[0].options.cache,'no-store');
 assert.deepEqual(JSON.parse(f.requests[0].options.body),{action:'public_read'},'audience remains server-derived');
 await f.complete(0,notice(1));
 f.emit('focus');f.emit('pageshow');f.emit('beagu:level-state-updated',{detail:{level:1,status:'1'}});
 assert.equal(f.requests.length,1,'successful display is briefly fresh');
 assert.equal(f.nodes.beaguTierNoticeBody.textContent,'level-current');
 f.advance(30001);f.emit('focus');f.emit('pageshow');
 assert.equal(f.requests.length,2,'freshness expires and the next event refetches once');
 await f.complete(1,notice(1,'edited'));
 assert.equal(f.nodes.beaguHomeNoticeBody.textContent,'common-edited','edits are observed after freshness expires');

 f.emit('beagu:level-state-change');
 assert.equal(f.requests.length,3,'auth events bypass freshness even with an unchanged token');
 assert.equal(f.nodes.beaguTierNoticeBody.textContent,'','protected DOM clears immediately');
 await f.headers(2); // An uncancellable response body arrives after logout.
 f.storage.removeItem(key);f.emit('beagu:challenge-access-revoked');
 assert.equal(f.requests.length,4);
 assert.equal(f.requests[2].options.signal.aborted,true);
 assert.equal(f.requests[3].options.headers['X-Beagu-Session'],undefined);
 await f.complete(3,notice(0,'logged-out'));
 await f.body(2,notice(2,'stale-secret'));
 assert.equal(f.nodes.beaguTierNoticeBody.textContent,'level-logged-out','late prior-session response cannot overwrite logout');

 f.emit('pageshow',{persisted:true});
 assert.equal(f.requests.length,5,'bfcache restoration revalidates even while fresh');
 await f.complete(4,{level:0,notices:[]});
 assert.equal(f.section.dataset.noticeState,'empty');
 f.emit('focus');assert.equal(f.requests.length,5,'a verified empty result is briefly fresh');
 f.advance(30001);f.emit('focus');
 await f.complete(5,{},500);
 assert.equal(f.section.dataset.noticeState,'unavailable','backend failures do not become empty notices');
 f.emit('focus');assert.equal(f.requests.length,7,'failed reads are not cached');
 f.advance(10000);await flush();
 assert.equal(f.section.dataset.noticeState,'unavailable','timeout remains a failure');
 f.emit('focus');await f.complete(7,notice(0,'recovered'));

 f.visibility(true);
 assert.equal(f.nodes.beaguTierNoticeBody.textContent,'','hidden pages discard protected display');
 f.emit('focus');f.emit('pageshow');
 assert.equal(f.requests.length,8,'hidden pages do not make passive reads');
 f.visibility(false);f.emit('focus');f.emit('pageshow');
 assert.equal(f.requests.length,9,'visibility/focus/pageshow resume shares one revalidation');
 await f.complete(8,notice(0,'resumed'));
 f.storage.setItem(key,'replacement-session');
 f.emit('storage',{storageArea:f.storage,key});
 assert.equal(f.requests.length,10,'cross-tab session changes invalidate a fresh display');
 assert.equal(f.nodes.beaguTierNoticeBody.textContent,'');
 assert.equal(f.requests[9].options.headers['X-Beagu-Session'],'replacement-session');
 await f.complete(9,notice(2,'replacement'));
 f.emit('beagu:level-state-updated',{detail:{level:1,status:'1'}});
 assert.equal(f.requests.length,11,'a same-token level change bypasses freshness');
 assert.equal(f.nodes.beaguTierNoticeBody.textContent,'');
 await f.complete(10,notice(1,'downgraded'));
 assert.equal(f.nodes.beaguTierNoticeBody.textContent,'level-downgraded');

 const transient=fixture();
 await transient.complete(0,{},503);
 assert.equal(transient.section.dataset.noticeState,'loading','transient 503 remains loading during bounded retry');
 transient.emit('focus');transient.emit('pageshow');
 assert.equal(transient.requests.length,1,'passive refresh shares retry flight');
 transient.advance(300);await flush();
 assert.equal(transient.requests.length,2,'exactly one delayed retry');
 assert.equal(transient.requests[1].options.signal,transient.requests[0].options.signal,'retry preserves overall deadline');
 await transient.complete(1,notice(1,'retried'));
 assert.equal(transient.nodes.beaguTierNoticeBody.textContent,'level-retried');
 const repeated=fixture();
 await repeated.complete(0,{},503);repeated.advance(300);await flush();
 await repeated.complete(1,{},503);repeated.advance(1000);await flush();
 assert.equal(repeated.requests.length,2,'no unbounded retries');
 assert.equal(repeated.section.dataset.noticeState,'unavailable');
 const revoked=fixture();
 await revoked.complete(0,{},503);
 revoked.storage.removeItem(key);revoked.emit('beagu:challenge-access-revoked');
 revoked.advance(300);await flush();
 assert.equal(revoked.requests.length,2,'revocation suppresses old retry');
 assert.equal(revoked.requests[1].options.headers['X-Beagu-Session'],undefined);
 await revoked.complete(1,notice(0,'revoked'));
 assert.equal(revoked.nodes.beaguTierNoticeBody.textContent,'level-revoked');
 for(const status of [401,403,429]){
  const denied=fixture();await denied.complete(0,{},status);denied.advance(300);await flush();
  assert.equal(denied.requests.length,1,'no retry on '+status);
  assert.equal(denied.section.dataset.noticeState,'unavailable');
 }
 const late=fixture();
 late.advance(8501);await late.complete(0,{},503);late.advance(300);await flush();
 assert.equal(late.requests.length,1,'too little deadline budget suppresses retry');
 assert.equal(late.section.dataset.noticeState,'unavailable');
 const deadline=fixture();
 deadline.advance(8000);await deadline.complete(0,{},503);deadline.advance(300);await flush();
 assert.equal(deadline.requests.length,2);deadline.advance(1700);await flush();
 assert.equal(deadline.requests[1].options.signal.aborted,true);
 assert.equal(deadline.section.dataset.noticeState,'unavailable','original timeout still governs the retry');
 const hidden=fixture();
 await hidden.complete(0,{},503);hidden.visibility(true);hidden.advance(300);await flush();
 assert.equal(hidden.requests.length,1,'hidden page does not retry');
 const publicOnly=fixture('');
 await publicOnly.complete(0,notice(2,'invalid-level'));
 assert.equal(publicOnly.section.dataset.noticeState,'unavailable','unsigned requests cannot display a protected audience');
 assert.equal(publicOnly.nodes.beaguTierNoticeBody.textContent,'');
 console.log('PASS notice refresh: single flight, bounded freshness, auth/logout races, bfcache, failures, timeout and hidden-page invalidation');
}
module.exports=run();
module.exports.catch(error=>{console.error(error);process.exitCode=1;});
