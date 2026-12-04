// Candidate transport using the existing service-role-only edited-read RPC.
// Its compact mode requires separate approval of the existing RPC replacement.
// No new connection pool, DB secret, network library, or protected response cache.
export function createHonorRpcReader({admin,enabled=()=>false,timeoutMs=6500,schedule=(fn,ms)=>setTimeout(fn,ms),unschedule=id=>clearTimeout(id)}={}){
 let busy=false;
 return async function read({verifiedLevel,identityVerified,schoolId=null}={}){
  if(!enabled()||verifiedLevel!==2||identityVerified!==true||(schoolId!==null&&(typeof schoolId!=='string'||!/^[A-Z0-9]{7}$/.test(schoolId)))||busy||typeof admin?.rpc!=='function')return null;
  busy=true;
  const ctrl=new AbortController();let timer;
  const task=(async()=>{
   try{
    const {data,error}=await admin.rpc('beagu_2026_edited_read_v1',{p_ids:['__beagu_honor_hall_v12311__',schoolId],p_level:2}).abortSignal(ctrl.signal);
    if(error||!data||data.scope!=='verified_honor_compact_v1'||data.level!==2||!/^[a-f0-9]{64}$/.test(data.editionId||'')||!Array.isArray(data.top)||data.top.length>100||!Number.isSafeInteger(data.omittedTies)||data.omittedTies<0||(data.selected!==null&&data.selected?.schoolId!==schoolId))return null;
    return data;
   }catch{return null;}finally{busy=false;}
  })();
  try{return await Promise.race([task,new Promise(resolve=>{timer=schedule(()=>{ctrl.abort();resolve(null);},timeoutMs);})]);}
  finally{if(timer!==undefined)unschedule(timer);}
 };
}
