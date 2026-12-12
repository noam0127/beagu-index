// DEV-0713: unmounted, dedicated primary PostgreSQL LISTEN connection.
// The caller owns the connected client, connection timeout, and disposal.
// A notification only invalidates; it never proves permission or freshness.
const channel='bedubase_approval_changed';
export function createBedubaseInvalidation({client}={}){
 if(!client||!['on','query'].every(k=>typeof client[k]==='function'))throw Error('invalid notification client');
 let state='idle',epoch=Symbol();
 const invalidate=()=>{epoch=Symbol()};
 const fail=()=>{state='closed';invalidate()};
 // Attach before LISTEN to avoid a startup gap. Closed instances are terminal;
 // a reconnect requires a new instance and a fresh authoritative head read.
 client.on('notification',event=>{if(event?.channel===channel)invalidate()});
 client.on('error',fail);
 client.on('end',fail);
 async function start(){
  if(state!=='idle')return false;
  state='starting';
  try{
   await client.query('LISTEN '+channel);
   if(state!=='starting')return false;
   invalidate();state='ready';return true;
  }catch{fail();return false}
 }
 function capture(){return state==='ready'?epoch:null}
 function isCurrent(token){return state==='ready'&&token!==null&&token===epoch}
 // The owning server must close the dedicated client. Retain the error
 // listener until disposal so late driver errors cannot reopen the guard.
 return Object.freeze({start,capture,isCurrent,close:fail});
}
// Wrap the entire bounded request, including the existing final independent
// committed-head and session checks. Do not pass notifications into results.
export function guardBedubaseRequests(handle,guard){
 if(typeof handle!=='function'||!guard||typeof guard.capture!=='function'||typeof guard.isCurrent!=='function')throw Error('invalid invalidation guard');
 return async (request,context,signal)=>{
  if(!request?.queries?.some?.(q=>q?.source==='bedubaseApproved'))return handle(request,context,signal);
  if(signal?.aborted)return {ok:false,code:'cancelled'};
  let token;
  try{
   token=guard.capture();
   if(token===null||!guard.isCurrent(token))return {ok:false,code:'reference_changed'};
  }catch{return {ok:false,code:'unavailable'}}
  const result=await handle(request,context,signal);
  if(signal?.aborted)return {ok:false,code:'cancelled'};
  try{if(!guard.isCurrent(token))return {ok:false,code:'reference_changed'}}
  catch{return {ok:false,code:'unavailable'}}
  return result;
 };
}
