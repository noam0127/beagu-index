import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import {createReadAdmission,createActorOccupancy} from '../_shared/read-admission-v12602.mjs';
import {getEditedMbti} from '../_shared/mbti-edited-transaction.mjs';
import {readAggregateCandidate} from '../_shared/mbti-aggregate-candidate-v12801.mjs';
// R5 candidate remains disabled independently of the frontend or request flags.
const AGGREGATE_REVIEW_ENABLED=false;

// Registered-edition school culture type: Lv.1 and Lv.2; axis details only Lv.2.
// Never returns raw survey rows, submission counts, or unapproved observations.
const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
const origins=new Set(['https://baeguindex.com','https://www.baeguindex.com','https://noam0127.github.io','http://localhost:8000','http://127.0.0.1:8000']);
const headers=(origin:string)=>({
'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',
'X-Content-Type-Options':'nosniff','Vary':'Origin',
'Access-Control-Allow-Origin':origins.has(origin)?origin:'https://baeguindex.com',
'Access-Control-Allow-Headers':'content-type,x-beagu-session',
'Access-Control-Allow-Methods':'POST,OPTIONS'});
function send(origin:string,body:unknown,status=200){
 return new Response(JSON.stringify(body),{status,headers:headers(origin)});
}
async function sha256(v:string){const buffer=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v));
return Array.from(new Uint8Array(buffer),n=>n.toString(16).padStart(2,'0')).join('');}
const readAdmission=createReadAdmission();
const actorOccupancy=createActorOccupancy();
const tokenOccupancy=createActorOccupancy();
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get('Origin')||'';
 if(origin&&!origins.has(origin))return send(origin,{error:'ORIGIN_NOT_ALLOWED'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:headers(origin)});
 if(req.method!=='POST')return send(origin,{error:'METHOD_NOT_ALLOWED'},405);
 const raw=(req.headers.get('X-Beagu-Session')||'').trim();
 if(!/^[a-f0-9]{64}$/.test(raw))return send(origin,{error:'AUTH_REQUIRED'},401);
 let releaseRead:(()=>void)|null=null;
 let releaseActor:(()=>void)|null=null;
 let releaseToken:(()=>void)|null=null;
 try{
  const digest=await sha256(raw);
  releaseToken=tokenOccupancy.acquire(digest);
  if(!releaseToken)return send(origin,{error:'READ_BUSY',retryAfterSeconds:2},503);
  releaseRead=await readAdmission.acquire(req.signal);
  if(!releaseRead)return send(origin,{error:'READ_BUSY',retryAfterSeconds:2},503);
  const {data:session,error:sessionError}=await admin.from('beagu_level_sessions')
   .select('access_level,expires_at,identity_visitor_id').eq('token_sha256',digest).maybeSingle();
  if(sessionError||!session||Number(session.access_level)<1||
     !Number.isFinite(Date.parse(session.expires_at))||Date.parse(session.expires_at)<=Date.now())
   return send(origin,{error:'AUTH_REQUIRED'},401);
  if((Number(req.headers.get('Content-Length'))||0)>1024)return send(origin,{error:'TOO_LARGE'},413);
  const input=await req.text();if(input.length>1024)return send(origin,{error:'TOO_LARGE'},413);
  let body:any;try{body=JSON.parse(input)}catch{return send(origin,{error:'INVALID_JSON'},400)}
  // Reserved aggregate request on the existing endpoint. The default build never
  // calls an aggregate reader; the dormant review branch discards all values.
  if(body?.action==='aggregate'){
   if(!AGGREGATE_REVIEW_ENABLED)return send(origin,{error:'AGGREGATE_NOT_AVAILABLE'},403);
   const actor=session.identity_visitor_id?'visitor:'+session.identity_visitor_id:'session:'+digest;
   releaseActor=actorOccupancy.acquire(actor);
   if(!releaseActor)return send(origin,{error:'READ_BUSY',retryAfterSeconds:2},503);
   const result=await readAggregateCandidate({body,session,tokenHash:digest,rpc:(name:string,args:Record<string,unknown>)=>admin.rpc(name,args)});
   return send(origin,result.body,result.status);
  }
  if(body?.action!=='batch'||!Array.isArray(body.schoolIds)||body.schoolIds.length<1||body.schoolIds.length>20||
     body.schoolIds.some((id:any)=>typeof id!=='string'||!/^[A-Z0-9]{7}$/.test(id))||
     new Set(body.schoolIds).size!==body.schoolIds.length)
   return send(origin,{error:'INVALID_SCOPE'},400);
  const actor=session.identity_visitor_id?'visitor:'+session.identity_visitor_id:'session:'+digest;
  releaseActor=actorOccupancy.acquire(actor);
  if(!releaseActor)return send(origin,{error:'READ_BUSY',retryAfterSeconds:2},503);
  // The currently registered, atomically bound edition is the only source.
  // R8.1: the SQL reader checks registered-edition holds and revocations in
  // the same statement as the optional automatic hold gate, when installed.
  // Do not fall back to an unguarded reader on RPC error or schema mismatch.
  const result=await getEditedMbti({tokenHash:digest,schoolIds:body.schoolIds,rpc:(name:string,args:Record<string,unknown>)=>admin.rpc(name,args)});
  if(!result)return send(origin,{error:'DATA_UNAVAILABLE'},503);
  return send(origin,result);
 }catch(_){return send(origin,{error:'INTERNAL_ERROR'},500)}
 finally{releaseActor?.();releaseRead?.();releaseToken?.();}
});