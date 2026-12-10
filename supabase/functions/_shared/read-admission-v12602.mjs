// Instance-local admission control. No caller identity, quota, counter or completed-result cache.
export function createReadAdmission({maxActive=8,maxWaiting=32,waitMs=1200,schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}){
 if(!Number.isInteger(maxActive)||maxActive<1||!Number.isInteger(maxWaiting)||maxWaiting<0||!Number.isFinite(waitMs)||waitMs<0)throw Error('INVALID_ADMISSION_CONFIG');
 let active=0;
 const queue=[];
 const cleanup=entry=>{if(entry.timer!==null)cancel(entry.timer);entry.signal?.removeEventListener('abort',entry.abort);};
 const remove=entry=>{const i=queue.indexOf(entry);if(i<0)return false;queue.splice(i,1);cleanup(entry);return true;};
 function lease(){
  active++;
  let released=false;
  return ()=>{
   if(released)return;
   released=true;active--;
   while(queue.length&&active<maxActive){
    const entry=queue.shift();cleanup(entry);
    if(entry.signal?.aborted){entry.resolve(null);continue;}
    entry.resolve(lease());
   }
  };
 }
 function acquire(signal){
  if(signal?.aborted)return Promise.resolve(null);
  if(active<maxActive&&!queue.length)return Promise.resolve(lease());
  if(queue.length>=maxWaiting)return Promise.resolve(null);
  return new Promise(resolve=>{
   const entry={resolve,signal,timer:null,abort:null};
   const abandon=()=>{if(remove(entry))resolve(null);};
   entry.abort=abandon;
   queue.push(entry);
   entry.timer=schedule(abandon,waitMs);
   signal?.addEventListener('abort',abandon,{once:true});
   if(signal?.aborted)abandon();
  });
 }
 return Object.freeze({acquire,stats:()=>({active,waiting:queue.length})});
}
export const isLevelReadAction=action=>['public_school_basics_2026','public_school_like_search','school_like_state','school','percentiles','offices','ranked_schools','survey_comparisons','honor_hall','similar-pattern'].includes(action);

// In-flight occupancy only: no per-minute/day counters or completed-request history.
// Verified earned visitor identity is stable across token renewal. A session fallback
// covers other verified levels. This is instance-local, not a distributed scraper detector.
export function createActorOccupancy({maxConcurrent=4}={}){
 if(!Number.isInteger(maxConcurrent)||maxConcurrent<1)throw Error('INVALID_OCCUPANCY_CONFIG');
 const active=new Map();
 function acquire(actor){
  if(typeof actor!=='string'||!actor)return null;
  const count=active.get(actor)||0;
  if(count>=maxConcurrent)return null;
  active.set(actor,count+1);
  let released=false;
  return ()=>{
   if(released)return;
   released=true;
   const left=(active.get(actor)||1)-1;
   if(left>0)active.set(actor,left);else active.delete(actor);
  };
 }
 return Object.freeze({acquire,stats:()=>({actors:active.size,active:[...active.values()].reduce((a,b)=>a+b,0)})});
}

// Only signed protected read actions. Public reads and verify retain their existing paths.
export const isProtectedLevelReadAction=action=>['school','percentiles','offices','ranked_schools','survey_comparisons','honor_hall','similar-pattern'].includes(action);
