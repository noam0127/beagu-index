// DEV-0713: unmounted dedicated primary PostgreSQL LISTEN connection.
// Caller owns connection, primary routing and disposal. Notifications are
// invalidation hints only; a heartbeat is not an authorization or freshness proof.
const channel='bedubase_approval_changed',ping='SELECT 1 AS alive';
export function createBedubaseInvalidation({client,probeDeadlineMs=500}={}){
 if(!client||!['on','query'].every(k=>typeof client[k]==='function')||!Number.isSafeInteger(probeDeadlineMs)||probeDeadlineMs<1||probeDeadlineMs>1000)throw Error('invalid notification client');
 let state='idle',epoch=Symbol(),pending=null;
 const listeners=new Set();
 const invalidate=()=>{epoch=Symbol();const previous=[...listeners];listeners.clear();for(const notify of previous){try{notify()}catch{}}};
 const fail=()=>{state='closed';invalidate()};
 client.on('notification',event=>{if(event?.channel===channel)invalidate()});
 for(const event of ['error','end','close'])client.on(event,fail);
 // Bound LISTEN as well as SELECT. A timeout poisons the connection; its
 // owner must dispose it, not retry queued queries or reuse this guard.
 async function bounded(sql){
  let timer;
  try{return await Promise.race([Promise.resolve().then(()=>client.query(sql)),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('notification timeout')),probeDeadlineMs)})])}
  finally{clearTimeout(timer)}
 }
 async function start(){
  if(state!=='idle')return false;
  state='starting';
  try{
   await bounded('LISTEN '+channel);
   if(state!=='starting')return false;
   invalidate();state='ready';return true;
  }catch{fail();return false}
 }
 function capture(){return state==='ready'?epoch:null}
 function isCurrent(token){return state==='ready'&&token!==null&&token===epoch}
 // Coalesce only overlapping probes on this one dedicated connection. Every
 // request checks before and after its authoritative read; no time-based
 // positive cache. Even a successful ping does not prove notice delivery.
 async function probe(token){
  if(!isCurrent(token))return false;
  if(!pending)pending=bounded(ping).then(r=>{
   if(!Array.isArray(r?.rows)||r.rows.length!==1||r.rows[0]?.alive!==1){fail();return false}
   return state==='ready';
  },()=>{fail();return false}).finally(()=>{pending=null});
  return await pending&&isCurrent(token);
 }
 // One-shot content-free watcher; only valid for the captured epoch.
 function subscribe(token,notify){
  if(typeof notify!=='function'||!isCurrent(token))return null;
  listeners.add(notify);return ()=>listeners.delete(notify);
 }
 return Object.freeze({start,capture,isCurrent,probe,subscribe,close:fail});
}
// Wrap the entire bounded request, including existing independent committed-head
// and session checks. No notification or heartbeat data enters the result.
export function guardBedubaseRequests(handle,guard){
 if(typeof handle!=='function'||!guard||!['capture','isCurrent','probe'].every(k=>typeof guard[k]==='function'))throw Error('invalid invalidation guard');
 return async (request,context,signal)=>{
  if(!request?.queries?.some?.(q=>q?.source==='bedubaseApproved'))return handle(request,context,signal);
  if(signal?.aborted)return {ok:false,code:'cancelled'};
  let token;
  try{
   token=guard.capture();
   if(token===null||!guard.isCurrent(token)||await guard.probe(token)!==true||!guard.isCurrent(token))return {ok:false,code:'reference_changed'};
  }catch{return {ok:false,code:'unavailable'}}
  if(signal?.aborted)return {ok:false,code:'cancelled'};
  const result=await handle(request,context,signal);
  if(signal?.aborted)return {ok:false,code:'cancelled'};
  try{if(!guard.isCurrent(token)||await guard.probe(token)!==true||!guard.isCurrent(token))return {ok:false,code:'reference_changed'}}
  catch{return {ok:false,code:'unavailable'}}
  if(signal?.aborted)return {ok:false,code:'cancelled'};
  return result;
 };
}
