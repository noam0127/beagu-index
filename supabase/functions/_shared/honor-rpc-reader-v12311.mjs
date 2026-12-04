// Candidate transport using the existing service-role-only edited-read RPC.
// No new connection pool, DB secret, network library, or protected response cache.
// Queue only admissions, never share a protected result or reuse a completed snapshot.
export function createHonorRpcReader({admin,enabled=()=>false,timeoutMs=6500,queueWaitMs=1200,maxWaiters=2,now=()=>Date.now(),schedule=(fn,ms)=>setTimeout(fn,ms),unschedule=id=>clearTimeout(id)}={}){
 let busy=false;const waiters=[];
 const eligible=()=>enabled()&&typeof admin?.rpc==='function';
 function release(){
  // The actual RPC must settle before another starts, even after caller timeout.
  while(waiters.length){const w=waiters.shift();unschedule(w.timer);
   if(now()>=w.until||!eligible()){w.resolve(false);continue;}
   w.resolve(true);return;
  }
  busy=false;
 }
 function acquire(deadline){
  if(!busy){busy=true;return Promise.resolve(true);}
  if(waiters.length>=maxWaiters)return Promise.resolve(false);
  const until=Math.min(deadline,now()+queueWaitMs);
  if(until<=now())return Promise.resolve(false);
  return new Promise(resolve=>{
   const w={resolve,until,timer:null};waiters.push(w);
   w.timer=schedule(()=>{const i=waiters.indexOf(w);if(i>=0){waiters.splice(i,1);resolve(false);}},until-now());
  });
 }
 return async function read({verifiedLevel,identityVerified,schoolId=null}={}){
  if(!eligible()||verifiedLevel!==2||identityVerified!==true||(schoolId!==null&&(typeof schoolId!=='string'||!/^[A-Z0-9]{7}$/.test(schoolId))))return null;
  const deadline=now()+timeoutMs;
  if(!await acquire(deadline))return null;
  if(!eligible()||now()>=deadline){release();return null;}
  const ctrl=new AbortController();let timer;
  const task=(async()=>{
   try{
    const {data,error}=await admin.rpc('beagu_2026_edited_read_v1',{p_ids:['__beagu_honor_hall_v12311__',schoolId],p_level:2}).abortSignal(ctrl.signal);
    if(now()>=deadline||!eligible()||error||!data||data.scope!=='verified_honor_compact_v1'||data.level!==2||!/^[a-f0-9]{64}$/.test(data.editionId||'')||!Array.isArray(data.top)||data.top.length>100||!Number.isSafeInteger(data.omittedTies)||data.omittedTies<0||(data.selected!==null&&data.selected?.schoolId!==schoolId))return null;
    return data;
   }catch{return null;}finally{release();}
  })();
  try{return await Promise.race([task,new Promise(resolve=>{timer=schedule(()=>{ctrl.abort();resolve(null);},Math.max(0,deadline-now()));})]);}
  finally{if(timer!==undefined)unschedule(timer);}
 };
}
