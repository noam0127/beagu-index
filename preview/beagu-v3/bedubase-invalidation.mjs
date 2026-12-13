// DEV-0713: unmounted dedicated primary PostgreSQL LISTEN connection.
// Caller owns connection, primary routing and disposal. Notifications are
// invalidation hints only; a heartbeat is not an authorization or freshness proof.
const channel='bedubase_approval_changed',ping='SELECT 1 AS alive';
// Same primary connection, metadata only; never select the approved export itself.
const headSql=`SELECT revision::text AS revision, digest, approved_export->>'checkedAt' AS "checkedAt" FROM bedubase_private.approved_head WHERE slot = 1`;
const decimal=v=>typeof v==='string'&&/^(0|[1-9][0-9]{0,15})$/.test(v)&&Number.isSafeInteger(Number(v));
function parseHead(result,now){
 const r=result?.rows;
 if(!Array.isArray(r)||r.length!==1||!r[0]||Object.keys(r[0]).length!==3||!decimal(r[0].revision)||typeof r[0].digest!=='string'||!/^[a-f0-9]{64}$/.test(r[0].digest)||!decimal(r[0].checkedAt)||!Number.isSafeInteger(now)||Number(r[0].checkedAt)>now||now-Number(r[0].checkedAt)>60000)throw Error('invalid committed approval head');
 return {revision:Number(r[0].revision),digest:r[0].digest};
}
export function createBedubaseInvalidation({client,probeDeadlineMs=500,durableHead=false,clock=Date.now}={}){
 if(!client||!['on','query'].every(k=>typeof client[k]==='function')||!Number.isSafeInteger(probeDeadlineMs)||probeDeadlineMs<1||probeDeadlineMs>1000||typeof durableHead!=='boolean'||typeof clock!=='function')throw Error('invalid notification client');
 let state='idle',epoch=Symbol(),pending=null,head=null;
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
   if(durableHead)head=parseHead(await bounded(headSql),clock());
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
  if(!pending)pending=bounded(durableHead?headSql:ping).then(r=>{
   if(state!=='ready')return false;
   if(durableHead){
    const next=parseHead(r,clock());
    // Revision must be monotonic and immutable at a given revision. A rollback
    // or same-revision digest change poisons this guard; no automatic recovery.
    if(next.revision<head.revision||(next.revision===head.revision&&next.digest!==head.digest)){fail();return false}
    if(next.revision!==head.revision){head=next;invalidate();return false}
   }else if(!Array.isArray(r?.rows)||r.rows.length!==1||r.rows[0]?.alive!==1){fail();return false}
   return state==='ready';
  }).catch(()=>{fail();return false}).finally(()=>{pending=null});
  return await pending&&isCurrent(token);
 }
 // One-shot content-free watcher; only valid for the captured epoch.
 function subscribe(token,notify){
  if(typeof notify!=='function'||!isCurrent(token))return null;
  listeners.add(notify);return ()=>listeners.delete(notify);
 }
 return Object.freeze({start,capture,isCurrent,probe,subscribe,close:fail,durableHead});
}
// Explicit production-candidate factory: never silently fall back to SELECT 1.
// Module-private identity prevents a heartbeat guard or a copied marker from
// satisfying the composed-server contract. This is not proof of DB routing.
const durableGuards=new WeakSet();
export function createBedubaseDurableInvalidation(options={}){
 const guard=createBedubaseInvalidation({...options,durableHead:true});
 durableGuards.add(guard);return guard;
}
export function isBedubaseDurableInvalidation(guard){return durableGuards.has(guard)}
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
