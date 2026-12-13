import assert from 'node:assert/strict';
import {bedubaseCommand,validateBedubaseReply,createBedubaseController} from '../preview/beagu-v3/bedubase-panel.mjs';
import {createBedubaseSnapshot} from '../preview/beagu-v3/bedubase-approved.mjs';
let now=Date.parse('2026-12-12T10:00:00Z'),n=0;
const check=(v,m)=>{assert.ok(v,m);n++};
const row={id:'bd_'+'a'.repeat(32),room:'07',metric:'survey_response_count',year:2026,basisOn:'2026-12-01',publishedOn:null,observedOn:'2026-12-11',sourceUrl:'https://www.data.go.kr/data/12345678/fileData.do',edition:1,minimumLevel:2,status:'verified',aiApproved:true,privacy:'national_aggregate',value:123,unit:'responses',sampleSize:123};
const req=bedubaseCommand(2,'07',2026,'survey_response_count');
const response=(q,r=row)=>({ok:true,mode:q.mode,depth:['guide','explore','research'][q.mode],results:[createBedubaseSnapshot({revision:1,checkedAt:now,rows:[r]},now).find(q.queries[0],q.mode)]});
check(!!req,'lv2 query');check(!bedubaseCommand(1,'07',2026,'survey_response_count'),'lv1 blocked');
check(validateBedubaseReply(req,response(req),now).ok,'actual server projection');
for(const patch of [{raw:'private'},{sourceUrl:'javascript:alert(1)'},{sampleSize:null},{observedOn:'2026-02-30'},{year:2025},{room:'02'},{value:NaN},{edition:0}]){
 const r=response(req);Object.assign(r.results[0].items[0],patch);check(!validateBedubaseReply(req,r,now).ok,'invalid item');
}
let timers=new Map(),id=0,current=true,fixture=row,calls=0,held=null,wait=false;
const lease=Object.freeze({});
const controller=createBedubaseController({request:async q=>{calls++;if(wait)return new Promise(r=>held=()=>r(response(q,fixture)));return response(q,fixture)},isCurrent:g=>current&&g===lease,clock:()=>now,schedule:fn=>{timers.set(++id,fn);return id},unschedule:i=>timers.delete(i),leaseMs:100,deadlineMs:1000});
const tick=async()=>{now+=100;const f=[...timers.values()];timers.clear();f.forEach(x=>x());await new Promise(r=>setTimeout(r,0))};
check(!await controller.run(2,'07',2026,'survey_response_count'),'no grant');
check(controller.attach({level:2,expiresAt:now+10000,lease}),'attach');
check(await controller.run(2,'07',2026,'survey_response_count'),'show approved');
check(controller.snapshot().items.length===1,'visible');
fixture={...row,status:'withdrawn'};await tick();check(controller.snapshot().items.length===0&&controller.snapshot().issue==='reference_changed','withdrawal clears');
fixture=row;check(await controller.run(2,'07',2026,'survey_response_count'),'manual retry');
await tick();check(controller.snapshot().items.length===1,'unchanged recheck');
const before=calls;await tick();check(controller.snapshot().items.length===0&&calls===before,'bounded recheck then expiry');
check(await controller.run(2,'07',2026,'survey_response_count'),'query again');
current=false;check(controller.snapshot().items.length===0,'local auth revoked');await tick();check(controller.snapshot().items.length===0,'revoked no refresh');
current=true;controller.attach({level:2,expiresAt:now+10000,lease});wait=true;const pending=controller.run(2,'07',2026,'survey_response_count');await new Promise(r=>setTimeout(r,0));controller.detach();held();check(!await pending&&controller.snapshot().items.length===0,'late response after detach');
controller.reset();check(timers.size===0,'no timer after reset');
wait=false;controller.attach({level:2,expiresAt:now+10000,lease});await controller.run(2,'07',2026,'survey_response_count');
controller.invalidate();check(controller.snapshot().items.length===0&&controller.snapshot().issue==='reference_changed'&&timers.size===0,'signal clears visible evidence and timer');
wait=true;const racing=controller.run(2,'07',2026,'survey_response_count');await new Promise(r=>setTimeout(r,0));controller.invalidate();held();
check(!await racing&&controller.snapshot().items.length===0&&controller.snapshot().issue==='reference_changed','signal cancels in-flight render');
wait=false;check(await controller.run(2,'07',2026,'survey_response_count'),'manual query must revalidate after signal');
controller.invalidate();
// Finite, planned reconnects: never renew after ambiguous changed/EOF signals.
{
 let seq=0,steps=new Map(),watches=[],requests=0,fixture=row,ready=true;
 const flush=()=>new Promise(r=>setTimeout(r,0));
 const advance=async()=>{now+=100;const f=[...steps.values()];steps.clear();f.forEach(x=>x());await flush()};
 const c=createBedubaseController({request:async q=>{requests++;return response(q,fixture)},watch:async(g,signal,onInvalid)=>{watches.push({signal,onInvalid});return ready},isCurrent:g=>g===lease,clock:()=>now,schedule:fn=>{steps.set(++seq,fn);return seq},unschedule:i=>steps.delete(i),leaseMs:100,deadlineMs:1000,maxRenewals:3});
 const attach=(level=2,ttl=10000)=>c.attach({level,expiresAt:now+ttl,lease});
 check(attach(),'renewal attach');
 check(await c.run(2,'07',2026,'survey_response_count'),'initial watched query');
 const staleTimer=[...steps.values()][0],staleWatch=watches[0];
 for(let i=0;i<3;i++){await advance();check(c.snapshot().items.length===1&&watches.length===i+2&&requests===i+2,'fresh watch and query each renewal');check(watches[i].signal.aborted,'old watch aborted')}
 staleTimer();staleWatch.onInvalid();
 check(c.snapshot().items.length===1&&requests===4,'queued old callback cannot affect new lease');
 await advance();check(c.snapshot().items.length===0&&requests===4&&watches.length===4,'finite budget exhausted');
 check(await c.run(2,'07',2026,'survey_response_count'),'manual retry after budget');
 const last=watches.at(-1),before=requests;
 last.onInvalid();await advance();check(c.snapshot().items.length===0&&requests===before,'ambiguous invalidation never reconnects');
 check(await c.run(2,'07',2026,'survey_response_count'),'new manual query');
 ready=false;const beforeFailure=requests;await advance();
 check(c.snapshot().items.length===0&&requests===beforeFailure,'failed new watch cannot query');
 ready=true;check(await c.run(2,'07',2026,'survey_response_count'),'fresh query after connection failure');
 fixture={...row,edition:2};await advance();
 check(c.snapshot().items.length===0&&c.snapshot().issue==='reference_changed','changed projection not silently replaced');
 fixture=row;check(attach(1),'lower-level attach');
 const beforeLocked=requests;check(!await c.run(2,'07',2026,'survey_response_count')&&requests===beforeLocked,'mode above grant blocked before request');
 check(attach(2,100),'short grant');check(await c.run(2,'07',2026,'survey_response_count'),'short grant initial');
 const beforeExpiry=requests;await advance();check(c.snapshot().items.length===0&&requests===beforeExpiry,'expired grant never renews');
 c.detach();check(steps.size===0,'all renewal timers cleaned');
}
assert.throws(()=>createBedubaseController({maxRenewals:4}),/invalid Bedubase/);n++;
console.log('PASS '+n+' Bedubase panel checks');
