import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
async function exercise(source){
 const results=[];
 for(const scenario of [{name:"success",seq:[200],expected:1,ok:true},{name:"503 recovery",seq:[503,200],expected:2,ok:true},{name:"503 bounded",seq:[503,503,503],expected:3,ok:null},{name:"429 stop",seq:[429,200],expected:1,ok:null},{name:"403 stop",seq:[403,200],expected:1,ok:null},{name:"400 stop",seq:[400,200],expected:1,ok:null},{name:"transport recovery",seq:[0,200],expected:2,ok:true},{name:"guide no retry",seq:[503,200],expected:1,ok:null,guide:true}]){
  let calls=[],delays=[],counter=0;
  const window={setTimeout(){},setInterval(){},addEventListener(){}};window.self=window;window.top=window;
  const document={visibilityState:'visible',addEventListener(){},querySelector(){return null}};
  const store={getItem:()=>null,setItem(){},removeItem(){}};
  const crypto={randomUUID:()=> (++counter===1?'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa':'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')};
  const client={auth:{getSession:async()=>({data:{session:null},error:null})},functions:{invoke:async(name,opts)=>{calls.push(opts.body);const status=scenario.seq[calls.length-1];return status===200?{data:{today:1,month:2,total:3},error:null}:{data:null,error:status===0?Error('transport'):{context:{status}}}}}};
  const setTimeout=(fn,ms)=>{if(ms!==8000){delays.push(ms);Promise.resolve().then(fn)}return 1};
  const clearTimeout=()=>{};
  const MathStub=Object.create(Math);MathStub.random=()=>0.5;
  new Function('window','document','localStorage','sessionStorage','crypto','location','supabaseClient','AbortController','setTimeout','clearTimeout','Math',source)(window,document,store,store,crypto,{pathname:scenario.guide?'/about.html':'/'},client,class{signal={};abort(){}},setTimeout,clearTimeout,MathStub);
  const result=await window.beaguVisitReady;
  if(result!==scenario.ok||calls.length!==scenario.expected||calls.some(c=>c.event!==calls[0].event)||delays.some((d,i)=>d!==[4500,13500][i]))throw Error('failed '+scenario.name+' '+JSON.stringify({result,calls,delays}));
  results.push(scenario.name);
 }
 return results;
}
const source=readFileSync('js/visit-stats.js','utf8');
console.log('PASS isolated telemetry retries',await exercise(source));

const anonymous={data:{session:null},error:null};
const administrator={data:{session:{access_token:'synthetic-admin'}},error:null};
const visitor='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const event='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const outbox='beagu-visit-outbox-v12313';
const flush=async()=>{for(let i=0;i<30;i++)await Promise.resolve();};
function deferred(){let resolve;const promise=new Promise(done=>{resolve=done});return {promise,resolve};}
function recoveryHarness(steps,{admin=false,guide=false}={}){
 const calls=[],timers=new Map(),listeners=new Map(),intervals=[],delayed=[],storage=new Map();
 let serial=0,ids=0,authReads=0,settled=false,result;
 const window={setTimeout(fn){delayed.push(fn)},setInterval(fn){intervals.push(fn)},addEventListener(type,fn){listeners.set(type,fn)}};window.self=window;window.top=window;
 const document={visibilityState:'visible',addEventListener(){},querySelector(){return null}};
 const store={getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)};
 const client={auth:{getSession(){authReads++;return Promise.resolve(steps.length?steps.shift():anonymous)}},functions:{invoke:async(name,{body})=>{
  calls.push(body);
  return {data:body.action==='visit'?{today:1,month:2,total:3,...(admin?{admin_excluded:true,rate_limited:true}:{})}:{ok:true},error:null};
 }}};
 const setTimeout=(fn,ms)=>{const id=++serial;timers.set(id,{fn,ms});return id;};
 const clearTimeout=id=>timers.delete(id);
 new Function('window','document','navigator','localStorage','sessionStorage','crypto','location','supabaseClient','AbortController','setTimeout','clearTimeout',source)(window,document,{},store,store,{randomUUID:()=>++ids===1?visitor:event},{pathname:guide?'/about.html':'/'},client,AbortController,setTimeout,clearTimeout);
 window.beaguVisitReady.then(value=>{settled=true;result=value;});
 return {calls,storage,delayed,
  get authReads(){return authReads},get settled(){return settled},get result(){return result},
  timeout(){for(const [id,timer]of [...timers])if(timer.ms===8000){timers.delete(id);timer.fn();}},
  online(){listeners.get('online')?.();},interval(){intervals.forEach(fn=>fn());}
 };
}
async function checkAuthRecovery(){
 const results=[];
 for(const phase of ['prepare','drain']){
  const pending=deferred(),h=recoveryHarness(phase==='prepare'?[pending.promise]:[anonymous,pending.promise]);
  await flush();
  assert.equal(h.calls.length,0,phase+' waits for known auth state');
  assert.equal(h.settled,false);
  h.timeout();await flush();
  assert.equal(h.settled,true,phase+' auth timeout releases collector');
  assert.equal(h.result,null);
  const reads=h.authReads;
  for(let i=0;i<5;i++){h.online();h.interval();h.delayed.forEach(fn=>fn());}
  await flush();
  assert.equal(h.authReads,reads,phase+' never duplicates an unresolved SDK read');
  assert.equal(h.calls.length,0,phase+' timeout is not anonymous permission or presence');
  if(phase==='prepare')assert.equal(h.storage.has(outbox),false);
  else assert.equal(JSON.parse(h.storage.get(outbox))[0].body.event,event);
  pending.resolve(anonymous);await flush();
  assert.equal(h.calls.length,0,'a late auth result alone does not send a stale operation');
  if(phase==='prepare'){h.online();h.online();}else{h.interval();h.interval();}
  await flush();
  assert.equal(h.calls.filter(x=>x.action==='visit').length,1,phase+' recovered exactly once');
  assert.equal(h.calls[0].event,event,phase+' keeps the original event UUID');
  assert.deepEqual(JSON.parse(h.storage.get(outbox)),[]);
  results.push(phase+' timeout and bounded recovery');
 }
 for(const failed of [{data:{session:null},error:{message:'temporary auth failure'}},{data:{},error:null}]){
  const h=recoveryHarness([failed]);await flush();
  assert.equal(h.settled,true);assert.equal(h.result,null);assert.equal(h.calls.length,0);
  h.online();await flush();assert.equal(h.calls.length,1);
 }
 results.push('auth errors and malformed snapshots do not submit visits');
 {
  const h=recoveryHarness([administrator],{admin:true});
  h.storage.set(outbox,'old anonymous queue');await flush();
  assert.equal(h.storage.has(outbox),false,'authenticated entry removes the old outbox');
  assert.equal(h.calls.length,1,'existing current-page server admin exclusion remains');
  assert.equal(h.result,null);
  h.online();h.interval();h.delayed.forEach(fn=>fn());await flush();
  assert.equal(h.calls.length,1,'excluded administrator has no retry or presence');
  results.push('initial administrator exclusion preserved');
 }
 {
  const pending=deferred(),h=recoveryHarness([anonymous,pending.promise,administrator]);
  await flush();h.timeout();await flush();
  assert.equal(h.storage.has(outbox),true);
  pending.resolve(anonymous);await flush();h.online();await flush();
  assert.equal(h.storage.has(outbox),false,'new authenticated session discards the anonymous queue');
  h.online();h.interval();await flush();assert.equal(h.calls.length,0);
  results.push('session change before retry excludes the pending visit');
 }
 {
  const h=recoveryHarness([],{guide:true});await flush();
  assert.equal(h.authReads,0);assert.equal(h.calls.length,1);assert.equal(h.result,true);
  assert.equal(h.storage.has(outbox),false);
  results.push('guide-page single-attempt behavior preserved');
 }
 return results;
}
console.log('PASS isolated telemetry auth recovery',await checkAuthRecovery());
