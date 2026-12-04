import assert from 'node:assert/strict';
import {createReadAdmission,createActorOccupancy} from '../supabase/functions/_shared/read-admission-v12602.mjs';
// Virtual-clock model: same admission implementation as candidate, synthetic fixed
// service times and balanced routing. No traffic is sent to production.
async function model({users,arrivalWindow,serviceMs,instances,requestsPerUser=3}){
 let now=0,seq=0;const events=new Map(),results=[],stats={attempts:0,retries:0,rejected:0,peakActive:0,peakWaiting:0};
 const schedule=(fn,delay)=>{const id=++seq;events.set(id,{at:now+delay,fn});return id;};
 const cancel=id=>events.delete(id);
 const pools=Array.from({length:instances},()=>({gate:createReadAdmission({schedule,cancel}),actors:createActorOccupancy()}));
 function arrival(user,index,original,retry=0){
  stats.attempts++;
  const pool=pools[(user+index)%instances];
  const pending=pool.gate.acquire();
  const state=pool.gate.stats();
  stats.peakActive=Math.max(stats.peakActive,state.active);
  stats.peakWaiting=Math.max(stats.peakWaiting,state.waiting);
  const rejected=()=>{if(retry===0){stats.retries++;schedule(()=>arrival(user,index,original,1),2000+(user*37+index*101)%1000);}else stats.rejected++;};
  void pending.then(release=>{
   if(!release){rejected();return;}
   const actor=pool.actors.acquire('visitor:'+user);
   if(!actor){release();rejected();return;}
   schedule(()=>{actor();release();results.push(now-original);},serviceMs);
  });
 }
 for(let user=0;user<users;user++){
  const t=Math.floor(user*arrivalWindow/users);
  for(let index=0;index<requestsPerUser;index++)schedule(()=>arrival(user,index,t),t);
 }
 while(events.size){
  let bestId,best;
  for(const [id,event] of events)if(!best||event.at<best.at||event.at===best.at&&id<bestId){best=event;bestId=id;}
  events.delete(bestId);now=best.at;best.fn();
  await Promise.resolve();await Promise.resolve();
 }
 results.sort((a,b)=>a-b);
 assert.equal(results.length+stats.rejected,users*requestsPerUser);
 assert.equal(stats.attempts,users*requestsPerUser+stats.retries);
 assert.ok(stats.peakActive<=8&&stats.peakWaiting<=32);
 for(const pool of pools){assert.deepEqual(pool.gate.stats(),{active:0,waiting:0});assert.deepEqual(pool.actors.stats(),{actors:0,active:0});}
 return {users,arrivalWindow,serviceMs,instances,requests:users*requestsPerUser,completed:results.length,failed:stats.rejected,retries:stats.retries,p95ms:results.length?results[Math.ceil(results.length*.95)-1]:null,peakActive:stats.peakActive,peakWaiting:stats.peakWaiting};
}
const report=[];
for(const users of [200,500]){
 for(const serviceMs of [100,250,500]){
  for(const instances of [1,4])report.push(await model({users,arrivalWindow:60000,serviceMs,instances}));
 }
}
for(const instances of [1,4])report.push(await model({users:500,arrivalWindow:5000,serviceMs:250,instances}));
const fast=report.find(r=>r.users===500&&r.arrivalWindow===60000&&r.serviceMs===100&&r.instances===1);
assert.equal(fast.failed,0);
const slow=report.find(r=>r.users===500&&r.arrivalWindow===60000&&r.serviceMs===500&&r.instances===1);
assert.ok(slow.failed>0,'single-instance service-rate bottleneck must be visible');
const burst=report.find(r=>r.arrivalWindow===5000&&r.instances===1);
assert.ok(burst.failed>0,'do not conceal queue overflow');
const sameIdentity=Array.from({length:4},()=>createActorOccupancy()),leases=[];
for(const pool of sameIdentity){
 for(let i=0;i<4;i++)leases.push(pool.acquire('visitor:same'));
 assert.equal(pool.acquire('visitor:same'),null);
}
assert.equal(leases.filter(Boolean).length,16,'per-instance occupancy is NOT global protection');
leases.forEach(f=>f());for(const pool of sameIdentity)assert.deepEqual(pool.stats(),{actors:0,active:0});
console.log(JSON.stringify({model:report,distributedSameIdentitySlots:16},null,2));
