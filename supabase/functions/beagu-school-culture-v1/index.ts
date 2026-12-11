import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import {createReadAdmission,createActorOccupancy} from '../_shared/read-admission-v12602.mjs';
import {getEditedMbti} from '../_shared/mbti-edited-transaction.mjs';
// Registered-edition school culture type and axis details: Lv.2 only.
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
  // Reject lower verified tiers before reading any school-specific payload.
  if(Number(session.access_level)!==2)return send(origin,{error:'LEVEL_REQUIRED'},403);
  if((Number(req.headers.get('Content-Length'))||0)>1024)return send(origin,{error:'TOO_LARGE'},413);
  const input=await req.text();if(input.length>1024)return send(origin,{error:'TOO_LARGE'},413);
  let body:any;try{body=JSON.parse(input)}catch{return send(origin,{error:'INVALID_JSON'},400)}
  const aggregate=body?.action==='aggregate'&&Object.keys(body).length===1;
  const similar=body?.action==='similar'&&Object.keys(body).length===2&&typeof body.schoolId==='string'&&/^[A-Z0-9]{7}$/.test(body.schoolId);
  const similarCurrent=body?.action==='similar-current'&&Object.keys(body).length===2&&typeof body.schoolId==='string'&&/^[A-Z0-9]{7}$/.test(body.schoolId);
  const discoverType=body?.action==='discover-type'&&Object.keys(body).length===3&&typeof body.type==='string'&&/^[EI][SN][TF][JP]$/.test(body.type)&&typeof body.seed==='string'&&/^[a-f0-9]{32}$/.test(body.seed);
  if(!aggregate&&!similar&&!similarCurrent&&!discoverType&&(body?.action!=='batch'||!Array.isArray(body.schoolIds)||body.schoolIds.length<1||body.schoolIds.length>20||
     body.schoolIds.some((id:any)=>typeof id!=='string'||!/^[A-Z0-9]{7}$/.test(id))||
     new Set(body.schoolIds).size!==body.schoolIds.length))
   return send(origin,{error:'INVALID_SCOPE'},400);
  const actor=session.identity_visitor_id?'visitor:'+session.identity_visitor_id:'session:'+digest;
  releaseActor=actorOccupancy.acquire(actor);
  if(!releaseActor)return send(origin,{error:'READ_BUSY',retryAfterSeconds:2},503);
  if(discoverType){
   if(!session.identity_visitor_id)return send(origin,{error:'LEVEL_REQUIRED'},403);
   const {data,error}=await admin.rpc('beagu_mbti_type_discovery_v1',{p_token_sha256:digest,p_type:body.type,p_seed:body.seed});
   if(error)return send(origin,{error:'DATA_UNAVAILABLE'},503);
   if(data?.status!=='ready'||!Array.isArray(data.ids)||data.ids.length>15||!/^2026:[1-9]\d*:[1-9]\d*$/.test(data.edition))return send(origin,{status:'source_unavailable'});
   const ids=data.ids;
   if(new Set(ids).size!==ids.length||!ids.every((id:unknown)=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id)))return send(origin,{error:'DATA_UNAVAILABLE'},503);
   if(!ids.length)return send(origin,{status:'source_unavailable'});
   const result=await getEditedMbti({tokenHash:digest,schoolIds:ids,rpc:(name:string,args:Record<string,unknown>)=>admin.rpc(name,args)});
   if(result?.status!=='ready'||result.level!==2||result.edition!==data.edition)return send(origin,{status:'source_unavailable'});
   const matches=ids.filter((id:string)=>result.values?.[id]?.status==='published'&&result.values[id].type===body.type);
   return send(origin,{status:'ready',level:2,year:2026,edition:result.edition,type:body.type,schoolIds:matches});
  }
  if(similarCurrent){
   if(!session.identity_visitor_id)return send(origin,{error:'LEVEL_REQUIRED'},403);
   const {data,error}=await admin.rpc('beagu_discovery_current_v1',{p_token_sha256:digest,p_school_id:body.schoolId});
   if(error)return send(origin,{error:'DATA_UNAVAILABLE'},503);
   const numeric=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100;
   if(data?.status!=='ready'||data.level!==2||data.schoolId!==body.schoolId||data.year!==2026||!numeric(data.target)||!Array.isArray(data.matches)||data.matches.length>5)return send(origin,{status:'source_unavailable'});
   const seen=new Set([body.schoolId]);
   const matches=data.matches.filter((v:any)=>{if(!v||typeof v.schoolId!=='string'||!/^[A-Z0-9]{7}$/.test(v.schoolId)||seen.has(v.schoolId)||!numeric(v.value))return false;seen.add(v.schoolId);return true;}).map((v:any)=>({schoolId:v.schoolId,value:v.value}));
   return send(origin,{status:'ready',level:2,year:2026,schoolId:body.schoolId,target:data.target,matches});
  }
  if(similar){
   if(!session.identity_visitor_id)return send(origin,{error:'LEVEL_REQUIRED'},403);
   const {data,error}=await admin.rpc('beagu_discovery_mbti_candidates_v1',{p_token_sha256:digest,p_school_id:body.schoolId});
   if(error)return send(origin,{error:'DATA_UNAVAILABLE'},503);
   if(data?.status!=='ready'||!Array.isArray(data.ids)||data.ids.length>19||!/^2026:[1-9]\d*:[1-9]\d*$/.test(data.edition))return send(origin,{status:'source_unavailable'});
   const ids=[body.schoolId,...data.ids];
   if(new Set(ids).size!==ids.length||!ids.every(id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id)))return send(origin,{error:'DATA_UNAVAILABLE'},503);
   const result=await getEditedMbti({tokenHash:digest,schoolIds:ids,rpc:(name:string,args:Record<string,unknown>)=>admin.rpc(name,args)});
   if(result?.status!=='ready'||result.level!==2||result.edition!==data.edition)return send(origin,{status:'source_unavailable'});
   const anchor=result.values?.[body.schoolId];
   if(anchor?.status!=='published')return send(origin,{status:'source_unavailable'});
   const matches=ids.slice(1).filter(id=>result.values?.[id]?.status==='published'&&result.values[id].type===anchor.type).slice(0,5).map(id=>({schoolId:id,type:anchor.type}));
   return send(origin,{status:'ready',level:2,schoolId:body.schoolId,edition:result.edition,type:anchor.type,matches});
  }
  if(aggregate){
   if(Number(session.access_level)!==2||!session.identity_visitor_id)return send(origin,{error:'LEVEL_REQUIRED'},403);
   const {data,error}=await admin.rpc('beagu_2026_edited_mbti_read_r6e',{p_token_sha256:digest,p_ids:[]});
   if(error)return send(origin,{error:'DATA_UNAVAILABLE'},503);
   if(!data)return send(origin,{error:'AUTH_REQUIRED'},401);
   // No school IDs, private aggregate object, or source cells are returned.
   if(data.status!=='ready')return send(origin,{status:'source_unavailable'});
   return send(origin,data);
  }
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