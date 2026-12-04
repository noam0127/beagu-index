import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
const admin=createClient(Deno.env.get('SUPABASE_URL')||'',Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'',{auth:{persistSession:false,autoRefreshToken:false}});
const origins=new Set(['https://baeguindex.com','https://www.baeguindex.com','https://noam0127.github.io']);
// Coalesce only concurrent reads; no stale snapshot or auth caching.
let pending: PromiseLike<any>|null=null;
async function readSnapshot(){
 if(!pending){
  const task=Promise.resolve(admin.rpc('beagu_ranking_snapshot_read_v2'));
  pending=task;
  task.then(()=>{if(pending===task)pending=null;},()=>{if(pending===task)pending=null;});
 }
 return await pending;
}
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get('Origin')||'';
 const headers={'Access-Control-Allow-Origin':origins.has(origin)?origin:'https://baeguindex.com','Access-Control-Allow-Headers':'content-type,x-beagu-session,apikey,authorization','Access-Control-Allow-Methods':'POST,OPTIONS','Access-Control-Max-Age':'600','Vary':'Origin','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Type':'application/json; charset=utf-8'};
 const send=(body:unknown,status:number)=>new Response(JSON.stringify(body),{status,headers});
 if(origin&&!origins.has(origin))return send({error:'ORIGIN_NOT_ALLOWED'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return send({error:'METHOD_NOT_ALLOWED'},405);
 const token=(req.headers.get('X-Beagu-Session')||'').trim();
 if(token&&!/^[a-f0-9]{64}$/.test(token))return send({error:'LEVEL1_REQUIRED'},401);
 try{
  if(token){
   const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
   const digest=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
   const {data:session,error}=await admin.from('beagu_level_sessions').select('access_level,expires_at').eq('token_sha256',digest).maybeSingle();
   if(error)return send({error:'AUTH_UNAVAILABLE'},503);
   // Legacy level 3 is displayed as level 2 by the existing site.
   if(!session||![1,2,3].includes(Number(session.access_level))||!Number.isFinite(Date.parse(session.expires_at))||Date.parse(session.expires_at)<=Date.now())return send({error:'LEVEL1_REQUIRED'},403);
  }
  const {data,error}=await readSnapshot();
  if(error||!data||!Array.isArray(data.schools)||!Array.isArray(data.regions))return send({error:'RANKING_UNAVAILABLE'},503);
  const now=Date.now();
  const metadata=(r:any)=>{
   const out:{is_new:boolean,rank_shift?:number}={is_new:typeof r.new_until==='string'&&Date.parse(r.new_until)>now};
   if(token&&Number.isInteger(r.rank_shift)&&Math.abs(r.rank_shift)<=9)out.rank_shift=r.rank_shift;
   return out;
  };
  const schools=data.schools.filter((r:any)=>r&&/^\d{7}$/.test(String(r.school_id))&&typeof r.school_name==='string'&&r.school_name.length>0&&r.school_name.length<=120).slice(0,10).map((r:any)=>({school_id:String(r.school_id),school_name:r.school_name,region:typeof r.region==='string'?r.region.slice(0,60):'',...metadata(r)}));
  const regions=data.regions.filter((r:any)=>r&&typeof r.region==='string'&&r.region.length>0&&r.region.length<=24&&typeof r.office==='string'&&r.office.length>0&&r.office.length<=120).slice(0,10).map((r:any)=>({region:r.region,office:r.office,...metadata(r)}));
  return send({schools,regions,window_hours:72,refresh_seconds:2700},200);
 }catch(_){return send({error:'SERVICE_UNAVAILABLE'},503);}
});
