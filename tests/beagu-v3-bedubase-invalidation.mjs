import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {createBedubaseInvalidation,guardBedubaseRequests} from '../preview/beagu-v3/bedubase-invalidation.mjs';
import {createIntelligenceService} from '../preview/beagu-v3/intelligence-service.mjs';
import {bedubaseExportProof} from '../preview/beagu-v3/bedubase-approved.mjs';
import {VERIFIED_LINKS} from '../preview/beagu-v3/education-reference-seed.mjs';
let n=0;
const check=(v,m)=>{assert.ok(v,m);n++};
const channel='bedubase_approval_changed';
class Client extends EventEmitter{
 constructor(query=async()=>{}){super();this.execute=query;this.calls=[]}
 async query(sql){this.calls.push(sql);return this.execute()}
 notify(payload='changed'){this.emit('notification',{channel,payload})}
}
const request={mode:1,queries:[{source:'bedubaseApproved',room:'02',year:2026,metric:'school_count'}]};
const guide={mode:0,queries:[{source:'guide',key:'guide'}]};
const ok={ok:true,mode:1,results:[{source:'bedubaseApproved',items:[]}]};
let calls=0;
const client=new Client(),guard=createBedubaseInvalidation({client});
const handle=guardBedubaseRequests(async()=>{calls++;return ok},guard);
check(guard.capture()===null,'not ready');
check((await handle(request)).code==='reference_changed'&&calls===0,'pre-listen blocked');
check(await guard.start()&&client.calls.join()==='LISTEN '+channel,'exact channel');
check(!await guard.start()&&client.calls.length===1,'one dedicated subscription');
const before=guard.capture();
check(guard.isCurrent(before)&&!guard.isCurrent(null),'valid epoch only');
client.emit('notification',{channel:'unrelated',payload:'changed'});
check(guard.isCurrent(before),'unrelated channel ignored');
client.notify('unexpected contents');
check(!guard.isCurrent(before),'all channel messages invalidate; payload not trusted');
check((await handle(request))===ok&&calls===1,'fresh request may independently revalidate');
let release;
const held=guardBedubaseRequests(()=>new Promise(r=>{release=r}),guard);
const pending=held(request);
client.notify();release(ok);
check((await pending).code==='reference_changed','notification during request blocks all results');
const mixed={mode:1,queries:[...request.queries,...guide.queries]};
const p2=held(mixed);
client.emit('error',Error('offline'));release(ok);
check((await p2).code==='reference_changed','disconnect blocks mixed results');
check(guard.capture()===null&&!await guard.start(),'terminal; no reconnect on old guard');
check((await handle(request)).code==='reference_changed','new approved request blocked');
check((await handle(guide))===ok,'unrelated guide stays available');
client.notify();
check(guard.capture()===null,'notification cannot grant permission');
const ac=new AbortController();ac.abort();
check((await handle(request,{},ac.signal)).code==='cancelled','already aborted');
const failed=createBedubaseInvalidation({client:new Client(async()=>{throw Error('offline')})});
check(!await failed.start()&&failed.capture()===null,'LISTEN failure closed');
let ack;
const early=new Client(()=>new Promise(r=>{ack=r})),starting=createBedubaseInvalidation({client:early});
const started=starting.start();
check(starting.capture()===null,'pending LISTEN not ready');
early.emit('end');ack();
check(!await started&&starting.capture()===null,'disconnect before LISTEN ack');
const newClient=new Client(),replacement=createBedubaseInvalidation({client:newClient});
check(await replacement.start()&&!replacement.isCurrent(before),'new connection never trusts old token');
const abort=new AbortController();
const hp=guardBedubaseRequests(async()=>{abort.abort();return ok},replacement);
check((await hp(request,{},abort.signal)).code==='cancelled','abort after handler');
replacement.close();check(replacement.capture()===null,'explicit close');
const throwing=guardBedubaseRequests(async()=>ok,{capture(){throw Error()},isCurrent(){return true}});
check((await throwing(request)).code==='unavailable','guard fault closed');
// Actual composed transport with synthetic session and approved empty export.
const now=Date.parse('2026-12-12T04:00:00Z');
const exported={revision:1,checkedAt:now,rows:[]};
const proof=await bedubaseExportProof(exported,now);
const conn=new Client(),live=createBedubaseInvalidation({client:conn});await live.start();
let withdraw=false,authorityReads=0;
const origin='https://baeguindex.com',token='a'.repeat(64);
const opts={origins:[origin],clock:()=>now,digestToken:async()=> 'b'.repeat(64),
 checkSession:async()=>({access_level:1,expires_at:new Date(now+100000).toISOString(),identity_visitor_id:null,identity_campaign:null}),
 readPublic:async()=>{throw Error('unexpected')},readReferences:async()=>({revision:1,history:VERIFIED_LINKS}),
 reserveQuota:async()=>true,callSchoolApi:async()=>{throw Error('unexpected')},
 readBedubase:async()=>exported,checkBedubaseRevision:async(p)=>{authorityReads++;if(withdraw)conn.notify();return p.revision===proof.revision&&p.digest===proof.digest}};
assert.throws(()=>createIntelligenceService(opts));n++;
const service=createIntelligenceService({...opts,bedubaseInvalidation:live});
const send=data=>service(new Request('https://example.invalid/intelligence',{method:'POST',headers:{origin,'content-type':'application/json','x-beagu-session':token},body:JSON.stringify(data)}));
let response=await send(request);
check(response.status===200&&authorityReads===1,'authoritative check remains required');
withdraw=true;response=await send(request);
check(response.status===409&&(await response.json()).code==='reference_changed','notification during final authority check blocks HTTP response');
conn.emit('end');response=await send(request);
check(response.status===409&&authorityReads===2,'disconnected request blocked before authority');
response=await send(guide);check(response.status===200,'guide retained after loss');
console.log('PASS '+n+' Bedubase notification checks (synthetic driver)');
