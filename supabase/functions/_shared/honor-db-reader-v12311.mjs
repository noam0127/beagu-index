import {HONOR_SQL} from './honor-schoolinfo-query-v12311.mjs';
import {HONOR_PUBLIC_HISTORY} from './honor-public-history-v12311.mjs';
// Single connection per warm isolate. No persistent cache of protected data.
// Explicit opt-in; no fallback to an unrelated or unrestricted database URL.
export const HONOR_DB_OPTIONS=Object.freeze({max:1,prepare:false,connect_timeout:3,idle_timeout:5,max_lifetime:60,ssl:Object.freeze({rejectUnauthorized:true})});
export function createHonorReader({connect,sqlText=HONOR_SQL,history=HONOR_PUBLIC_HISTORY,timeoutMs=6500,schedule=(fn,ms)=>setTimeout(fn,ms),unschedule=id=>clearTimeout(id)}={}){
 let pool=null,busy=false;
 return async function read({verifiedLevel,identityVerified,schoolId=null}={}){
  if(verifiedLevel!==2||identityVerified!==true||(schoolId!==null&&(typeof schoolId!=='string'||!/^[A-Z0-9]{7}$/.test(schoolId)))||busy||typeof connect!=='function')return null;
  busy=true;
  let timer;
  // Keep the busy gate until the actual transaction settles, even when the caller times out.
  const task=(async()=>{
   try{
    if(!pool)pool=await connect();
    if(!pool||typeof pool.begin!=='function')return null;
    const rows=await pool.begin('read only',async tx=>{
     await tx.unsafe("SET LOCAL statement_timeout = '2500ms'");
     await tx.unsafe("SET LOCAL lock_timeout = '500ms'");
     await tx.unsafe("SET LOCAL idle_in_transaction_session_timeout = '4000ms'");
     return await tx.unsafe(sqlText,[history,schoolId]);
    });
    if(!Array.isArray(rows)||rows.length!==1)return null;
    const p=rows[0]?.snapshot;
    if(!p||p.scope!=='verified_honor_compact_v1'||p.level!==2||!/^[a-f0-9]{64}$/.test(p.editionId||'')||!Array.isArray(p.top)||p.top.length>100||!Number.isSafeInteger(p.omittedTies)||p.omittedTies<0||(p.selected!==null&&p.selected?.schoolId!==schoolId))return null;
    return p;
   }catch{return null;}finally{busy=false;}
  })();
  try{return await Promise.race([task,new Promise(resolve=>{timer=schedule(()=>resolve(null),timeoutMs);})]);}
  finally{if(timer!==undefined)unschedule(timer);}
 };
}
let reader=null;
export async function readHonorHall(args){
 if(Deno.env.get('BEAGU_HONOR_HALL_ENABLED')!=='true')return null;
 const dbUrl=Deno.env.get('BEAGU_HONOR_READ_DB_URL');
 if(!dbUrl)return null;
 if(!reader)reader=createHonorReader({connect:async()=>{
  const {default:postgres}=await import('npm:postgres@3.4.7');
  return postgres(dbUrl,HONOR_DB_OPTIONS);
 }});
 return reader(args);
}
