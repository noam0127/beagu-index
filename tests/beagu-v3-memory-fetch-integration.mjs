// Real Node Fetch boundary and service; synthetic authority and transactional store only.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createMemoryService} from '../preview/beagu-v3/memory-service.mjs';
import {createMemoryTransport} from '../preview/beagu-v3/memory-transport.mjs';
import {researchCards} from '../preview/beagu-v3/research.mjs';
import {researchEdition} from '../preview/beagu-v3/research-edition.mjs';
const snapshot=JSON.parse(readFileSync(new URL('../data/research-stories-v1.json',import.meta.url),'utf8'));
const origin='https://fixture.invalid',A='a'.repeat(64),B='b'.repeat(64),T='c'.repeat(64),U='d'.repeat(64);
const rows=new Map(),ents=new Map([[A,{epoch:1,eligible:true}],[B,{epoch:1,eligible:true}]]),tokens=new Map([[T,A],[U,B]]),tails=new Map();
let writes=0,n=0;
const eq=(a,b,label)=>{assert.deepEqual(a,b,label);n++};
const resolve=async token=>{const principal=tokens.get(token),e=ents.get(principal);return e?.eligible?{principal,epoch:e.epoch,level:2,expiresAt:5000}:null};
async function tx(principal,fn){
 const prior=tails.get(principal)||Promise.resolve();let release;
 const tail=new Promise(r=>release=r);tails.set(principal,tail);await prior;
 try{
  let staged=structuredClone(rows.get(principal)??null),dirty=false;
  await fn({readEntitlement:async()=>structuredClone(ents.get(principal)),readSession:async t=>{const s=await resolve(t);return s?.principal===principal?s:null},readRow:async()=>structuredClone(staged),writeRow:async row=>{staged=structuredClone(row);dirty=true}});
  if(dirty){rows.set(principal,staged);writes++}
 }finally{release();if(tails.get(principal)===tail)tails.delete(principal)}
}
const service=createMemoryService({resolveSession:resolve,withPrincipalTransaction:tx,snapshot,clock:()=>1000});
const transport=createMemoryTransport({handle:service.handle,origins:[origin],operationDeadlineMs:5000});
const request=(c,t=T)=>new Request(origin+'/memory',{method:'POST',headers:{origin,'content-type':'application/json','x-beagu-session':t},body:JSON.stringify(c)});
async function call(c,t=T,handler=transport){const res=await handler(request(c,t));eq(res.headers.get('cache-control'),'private, no-store, max-age=0','no shared cache');return {status:res.status,body:await res.json()}}
const list={action:'historyList'},group={year:2026,...researchCards(snapshot,2026)},edition=researchEdition(group),record={action:'recordResearch',expectedRevision:1,year:2026,edition,ids:[group.cards[0].id]};
eq((await call(list,'e'.repeat(64))).status,401,'unknown token');
eq((await call({action:'enable',expectedRevision:0})).status,200,'parent consent');
eq((await call({action:'historyEnable',expectedRevision:0})).status,200,'history consent');
const before=writes;
eq((await call({...record,edition:'0'.repeat(64)})).body,{ok:false,code:'edition_changed'},'wrong edition');
eq((await call({...record,question:'private fixture'})).status,400,'raw text rejected');
eq(writes,before,'no write on reject');
eq((await Promise.all([call(record),call(record)])).map(r=>r.status).sort(),[200,409],'one CAS write');
eq((await call(list)).body.history.entries[0].edition,edition,'verified edition');
eq((await call(list,U)).body.history.entries,[],'other account empty');
eq((await call({action:'historyDelete',expectedRevision:2,index:0})).status,200,'delete');
eq((await call(list)).body.history.entries,[],'delete confirmed');
eq((await call({action:'historyWithdraw',expectedRevision:3})).body.history.enabled,false,'withdraw');
eq((await call({...record,expectedRevision:4})).body.code,'consent_required','cannot resurrect');
ents.set(A,{epoch:2,eligible:false});
eq((await call(list)).status,401,'revoked');
eq((await service.reconcile(A)).code,'authorization_changed','cleanup');
eq(rows.get(A).history.entries,[],'cleanup empty');
for(const total of [200,500]){
 let release,entered=0;const gate=new Promise(r=>release=r);
 const burst=createMemoryTransport({origins:[origin],maxConcurrent:16,operationDeadlineMs:5000,handle:async(...args)=>{entered++;await gate;return service.handle(...args)}});
 const pending=Array.from({length:total},()=>burst(request(list,U)));
 try{
  eq((await Promise.all(pending.slice(16))).every(r=>r.status===503),true,'overload '+total);
  for(let i=0;i<100&&entered<16;i++)await new Promise(r=>setTimeout(r,1));
  eq(entered,16,'admitted slots');
 }finally{release()}
 const responses=await Promise.all(pending);
 eq(responses.filter(r=>r.status===200).length,16,'admitted complete');
 eq(responses.filter(r=>r.status===503).length,total-16,'excess rejected');
 eq((await call(list,U,burst)).status,200,'slot recovery');
}
console.log('PASS '+n+' real Fetch/service assertions; synthetic authority, 200/500 in-process bursts');
