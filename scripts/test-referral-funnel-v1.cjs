const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const crypto=require('node:crypto');
const read=path=>fs.readFileSync(path,'utf8');
const js=read('js/beagu-referral-form-v1.js');
const sql=read('supabase/migrations/20261121093000_referral_funnel_private_v1.sql');
const checkin=read('supabase/functions/beagu-referral-checkin-v1/index.ts');
const admin=read('supabase/functions/beagu-admin-dashboard-v1/index.ts');
const dashboard=read('admin.html');
const adminJs=read('js/beagu-admin-access-v1.js');
for(const [file,source] of [['referral form',js],['admin frontend',adminJs]]){
  assert.doesNotThrow(()=>new vm.Script(source,{filename:file}),file+' JS syntax');
}
assert.match(sql,/enable row level security/);
assert.match(sql,/revoke all on beagu_private\.challenge_referral_funnel_events from public, anon, authenticated/);
assert.match(sql,/revoke all on function public\.beagu_admin_referral_funnel_v1\(text\) from public,anon,authenticated/);
assert.match(sql,/stage in \('open','proof','handoff'\)/);
assert.match(sql,/on conflict do nothing/,'per-browser/day idempotency');
assert.match(sql,/interval '31 days'/,'privacy retention');
assert.doesNotMatch(sql,/\b(user_agent|ip_address|email|school_answers)\s+(text|varchar|jsonb)\b/i,'no sensitive data columns');
assert.match(checkin,/beagu_referral_funnel_record_v1/);
assert.match(checkin,/BEAGU_REFERRAL_FUNNEL_BROWSER_V1/);
assert.match(checkin,/body\.action==='handoff'/);
assert.match(checkin,/BEAGU_REFERRAL_CHECKIN_V1\|/);
assert.ok(admin.indexOf("claims.aal!==\"aal2\"") < admin.indexOf("beagu_admin_referral_funnel_v1"),
  'MFA must be verified before the analytics RPC');
assert.ok(admin.indexOf("beagu_admin_active_mfa_session") < admin.indexOf("beagu_admin_referral_funnel_v1"),
  'live session must be checked before exposing any funnel counts');
assert.match(dashboard,/id="adminReferralFunnelRows"/);
assert.match(adminJs,/renderReferralFunnel\(data\.referral_funnel\)/);

async function test(){
 const proof='BR1.'+'a'.repeat(64)+'.ab8afb27-c498-42c1-8df6-064b6b8102a4.1795248000.'+'b'.repeat(64);
 const tick=()=>new Promise(resolve=>setImmediate(resolve));
 const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
 const response=(ok=true,data={proof})=>({ok,status:ok?200:503,json:async()=>data});
 function harness({path='/r/',search='',hash='#iQbnIaqI',request=()=>response(),beacon='accept',blockedStorage=false,blockedNavigation=false,formUrl='https://docs.google.com/forms/d/e/FORM/viewform',entryName='entry.2096012680'}={}){
   const calls=[],beacons=[],redirects=[],timers=new Map();
   const elements=Object.fromEntries(['referralNotice','referralFallback','referralSubmitFeedback','referralRetry'].map(id=>[id,{hidden:true,disabled:false,textContent:'',listeners:{},addEventListener(type,fn){this.listeners[type]=fn;}}]));
   const classes=new Set(['beagu-referral-pending']);let nextTimer=0;
   const nav=beacon==='absent'?{}:{sendBeacon:(url,blob)=>{beacons.push({url,blob});if(beacon==='throw')throw Error('blocked');return beacon==='accept';}};
   vm.runInNewContext(js,{
     window:{BEAGU_REFERRAL_FORM_CONFIG:{entryName,formUrl}},
     document:{getElementById:id=>elements[id]||null,documentElement:{classList:{remove:name=>classes.delete(name)}}},
     location:{pathname:path,search,hash,replace:url=>{if(blockedNavigation)throw Error('navigation blocked');redirects.push(url);}},
     URLSearchParams,URL,Blob,navigator:nav,AbortController,
     crypto:crypto.webcrypto,
     localStorage:{getItem:()=>{if(blockedStorage)throw Error('storage denied');return null;},setItem:()=>{if(blockedStorage)throw Error('storage denied');}},
     setTimeout:(fn,ms)=>{const id=++nextTimer;timers.set(id,{fn,ms});return id;},clearTimeout:id=>timers.delete(id),
     fetch:(url,opts)=>{
       const call={url,opts,body:JSON.parse(opts.body)};calls.push(call);
       return Promise.resolve(request(call));
     }
   });
   return {calls,beacons,redirects,timers,elements,classes,click:()=>elements.referralRetry.listeners.click?.(),expire:()=>{
     assert.equal(timers.size,1,'one timeout covers the complete check-in');
     const timer=[...timers.values()][0];assert.equal(timer.ms,12000);timer.fn();
   }};
 }
 for(const [path,search,hash] of [
   ['/r/','','#iQbnIaqI'],
   ['/survey.html','?ref='+'a'.repeat(64),'']
 ]){
   const h=harness({path,search,hash});
   const {calls,beacons,redirects}=h;
   assert.equal(h.elements.referralNotice.hidden,false,'pending navigation has readable progress');
   assert.equal(h.elements.referralFallback.hidden,false,'short link never waits on a hidden empty main');
   await tick();
   assert.equal(calls.length,2,'one signed check-in and one handoff request');
   assert.equal(calls[0].body.action,'checkin');
   assert.equal(redirects.length,1,'auto navigation');
   const target=new URL(redirects[0]);
   assert.equal(target.hostname,'docs.google.com');
   assert.equal(target.searchParams.get('entry.2096012680'),proof);
   assert.equal(beacons.length,0,'no no-cors beacon on no-referrer pages');
   const handoff=calls[1];
   assert.equal(handoff.body.action,'handoff');
   assert.equal(handoff.body.proof,proof);
   assert.equal(handoff.opts.keepalive,true);
   assert.equal(handoff.opts.mode,'cors');
   assert.equal(handoff.opts.credentials,'omit');
   assert.equal(handoff.opts.referrerPolicy,'no-referrer');
   assert.equal(handoff.opts.headers['Content-Type'],'text/plain');
   assert.equal(h.timers.size,0,'successful navigation clears its timer');
   h.click();await tick();assert.equal(redirects.length,1,'successful handoff cannot be repeated');
 }

 // A refused check-in exposes one deliberate retry, keeps the same visitor
 // even with unavailable storage, and cannot duplicate the in-flight request.
 const retried=deferred();let submitted=0;
 const h=harness({blockedStorage:true,request:call=>call.body.action==='handoff'?response():++submitted===1?response(false,{}):retried.promise});
 await tick();
 assert.equal(h.elements.referralRetry.hidden,false);
 assert.equal(h.elements.referralRetry.disabled,false);
 assert.equal(h.classes.has('beagu-referral-pending'),false);
 h.click();h.click();
 assert.equal(submitted,2,'double clicking starts only one retry');
 assert.equal(h.calls[0].body.respondent,h.calls[1].body.respondent,'retry retains its visitor without storage');
 retried.resolve(response());await tick();
 assert.equal(h.redirects.length,1);

 // The first transport ignores abort and eventually succeeds. It still must
 // not navigate after its timeout or race a later explicitly retried request.
 const old=deferred(),fresh=deferred();let attempts=0;
 const delayed=harness({request:call=>call.body.action==='handoff'?response():++attempts===1?old.promise:fresh.promise});
 delayed.expire();await tick();
 assert.equal(delayed.calls[0].opts.signal.aborted,true,'timeout aborts transport');
 assert.equal(delayed.elements.referralRetry.hidden,false);
 assert.match(delayed.elements.referralNotice.textContent,/지연/);
 delayed.click();old.resolve(response());await tick();
 assert.equal(delayed.redirects.length,0,'expired old response cannot redirect during retry');
 fresh.resolve(response());await tick();
 assert.equal(delayed.redirects.length,1,'only the new verified response redirects');
 assert.equal(delayed.calls.filter(call=>call.body.action==='handoff').length,1,'old response cannot send handoff');
 assert.equal(delayed.beacons.length,0);

 const stalledBody=deferred();
 const body=harness({request:()=>({ok:true,status:200,json:()=>stalledBody.promise})});
 await tick();body.expire();await tick();
 assert.equal(body.elements.referralRetry.hidden,false,'JSON body is covered by the same deadline');
 stalledBody.resolve({proof});await tick();
 assert.equal(body.redirects.length,0,'late JSON cannot redirect after timeout');

 for(const fail of ['reject','throw','http403']){
   const fallback=harness({request:call=>{
     if(call.body.action!=='handoff')return response();
     if(fail==='throw')throw Error('tracking unavailable');
     if(fail==='reject')return Promise.reject(Error('tracking unavailable'));
     return {ok:false,status:403,json:async()=>({error:'ORIGIN_NOT_ALLOWED'})};
   }});
   await tick();
   const handoffs=fallback.calls.filter(call=>call.body.action==='handoff');
   assert.equal(handoffs.length,1,'one best-effort tracking request');
   assert.equal(handoffs[0].opts.keepalive,true);
   assert.equal(handoffs[0].opts.mode,'cors');
   assert.equal(handoffs[0].opts.credentials,'omit');
   assert.equal(handoffs[0].opts.referrerPolicy,'no-referrer');
   assert.equal(handoffs[0].body.proof,proof);
   assert.equal(fallback.beacons.length,0,'failure must not retry via no-cors');
   assert.equal(fallback.redirects.length,1,'tracking failure cannot block signed Form navigation');
 }

 const malformed=harness({request:()=>response(true,{proof:'unverified'})});
 await tick();assert.equal(malformed.redirects.length,0);assert.equal(malformed.beacons.length,0);assert.equal(malformed.calls.filter(call=>call.body.action==='handoff').length,0);
 assert.equal(malformed.elements.referralRetry.hidden,false);
 const blocked=harness({blockedNavigation:true});await tick();
 assert.equal(blocked.redirects.length,0);
 assert.equal(blocked.elements.referralRetry.hidden,false,'blocked navigation leaves a usable retry');
 for(const options of [{formUrl:'https://example.com/forms/d/e/FORM/viewform'},{entryName:''},{path:'/survey.html',search:'?ref=',hash:''}]){
   const invalid=harness(options);await tick();
   assert.equal(invalid.calls.length,0,'invalid link/config cannot issue a proof');
   assert.equal(invalid.elements.referralRetry.hidden,true,'unchanging invalid input does not offer a useless retry');
   assert.equal(invalid.classes.has('beagu-referral-pending'),false);
 }
 const ordinary=harness({path:'/survey.html',search:'',hash:''});await tick();
 assert.equal(ordinary.calls.length,0,'ordinary survey navigation remains untouched');
 assert.equal(ordinary.elements.referralNotice.hidden,true);
 assert.doesNotMatch(read('survey.html'),/html\.beagu-referral-pending body\{visibility:hidden\}/,'a stalled recommendation must not hide the survey');
 assert.match(read('r/index.html'),/<main id="referralFallback">/,'short link starts with readable progress');
 for(const file of ['r/index.html','survey.html']){
   assert.match(read(file),/id="referralRetry"/);
   assert.match(read(file),/<meta name="referrer" content="no-referrer">/,'referrer privacy must remain unchanged');
 }
 console.log('PASS: signed referral redirect, 503 retry, request/body deadline, late-response isolation, single flight, stable visitor and CORS keepalive handoff');
}
test().catch(error=>{console.error(error);process.exitCode=1;});
