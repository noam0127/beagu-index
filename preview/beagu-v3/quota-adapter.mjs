// DEV-0713: server-only adapter; no live RPC or provider registered.
export function createQuotaAdapter({rpc,reserveMicros}={}){
  if(typeof rpc!=='function'||!Number.isSafeInteger(reserveMicros)||reserveMicros<0||reserveMicros>1000000)throw Error('invalid quota configuration');
  return async function reserveQuota(request,signal){
    if(signal?.aborted)throw Error('quota unavailable');
    if(!request||typeof request!=='object'||Array.isArray(request)||Object.keys(request).length!==2||!Object.hasOwn(request,'subject')||!Object.hasOwn(request,'units')||typeof request.subject!=='string'||!/^(?:anonymous_public|session_[a-f0-9]{64})$/.test(request.subject)||request.units!==1)throw Error('invalid quota reservation');
    let result;
    try{
      // Only trusted server supplies RPC transport and fixed worst-case cost.
      // Never retry an ambiguous debit: it may have committed.
      result=await rpc('beagu_v3_reserve_quota',{p_subject:request.subject,p_reserve_micros:reserveMicros},signal);
    }catch{throw Error('quota unavailable');}
    if(signal?.aborted||!result||result.error!==null||typeof result.data!=='boolean')throw Error('quota unavailable');
    return result.data;
  };
}
