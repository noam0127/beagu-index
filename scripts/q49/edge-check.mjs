import {memberAdd,ownerAdd} from './edge-delta.mjs';
import assert from 'node:assert/strict';
const Async=Object.getPrototypeOf(async()=>{}).constructor;
const run=new Async('scope','level','finalRow','presentedDigest','edited','admin','id','const history={},body={q49Scope:"school-2026-v1"};'+memberAdd+'return history;');
const owner=new Async('input','db','actor','claims','origin','send',ownerAdd);
const id='Z000001', digest='a'.repeat(64);
const data={id,edition:'2026:3847:1188',scope:'school',year:2026,level:2,status:'APPROVED',satisfaction:3.2,stay:4.2,total:3.7,internal:true};
const read=(patch,scope='latest',level=2)=>run(scope,level,{},digest,{data:{active:true}},
 {rpc:async(name,p)=>{assert.equal(name,'beagu_q49_member_read');assert.equal(p.p_school,id);return {data:{...data,...patch}}}},id);
const row=(await read({})).q49Rating;
assert.equal(row.total,3.7);assert.ok(!('internal' in row));
assert.equal((await read({stay:null})).q49Rating.total,null);
assert.equal((await read({total:4})).q49Rating.total,null);
for(const p of [{edition:'old'},{id:'other'},{status:'PENDING'},{status:'RETRACTED'}])assert.deepEqual(await read(p),{});
assert.deepEqual(await read({},'latest',1),{});
assert.deepEqual(await read({},'full'),{});
let calls=0;
const call=(step,extra={})=>owner({action:'q49_owner',step,...extra},{rpc:async(name,p)=>{
 calls++;assert.equal(name,'beagu_q49_owner');assert.equal(p.p_session,'test-session');
 return {data:{state:{preview:'READY',register:'PENDING',approve:'APPROVED',retract:'RETRACTED'}[step],schools:1,items:2,digest,internal:true}}
}},'test-owner',{session_id:'test-session'},null,(_,status,data)=>({status,data}));
assert.equal((await call('approve')).status,400);
assert.equal((await call('preview',{items:1})).status,400);
assert.equal(calls,0);
for(const step of ['preview','register','approve','retract']){
 const r=await call(step,step==='preview'?{}:{digest});assert.equal(r.status,200);assert.ok(!('internal' in r.data));
}
console.log('Q49 synthetic Edge projections, receipt and request checks passed');
