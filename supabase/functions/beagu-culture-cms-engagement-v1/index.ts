// ChatGPT CMS · published registry only; legacy engagement endpoint is unchanged.
// 글 원문, 개인/학교 정보, IP·UA·이메일을 저장하거나 반환하지 않는다.
import { createClient } from 'npm:@supabase/supabase-js@2.58.0';
const origins=new Set(['https://baeguindex.com','https://www.baeguindex.com']);
const issueOf=(s:unknown):number|null=>{
 if(typeof s!=='string'||!/^r\d{3,6}$/.test(s))return null;
 const n=Number(s.slice(1));
 return Number.isSafeInteger(n)&&n>=31&&n<=999999&&s==='r'+String(n).padStart(3,'0')?n:null;
};
const validVisitor=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
// Reject malformed RPC counters instead of coercing absent or invalid values into public counts.
const validCount=n=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const headers=origin=>({
 'Access-Control-Allow-Origin':origins.has(origin)?origin:'https://baeguindex.com',
 'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
 'Access-Control-Allow-Headers':'apikey, authorization, content-type',
 'Cache-Control':'no-store','Content-Type':'application/json; charset=utf-8',
 'X-Content-Type-Options':'nosniff','Vary':'Origin'
});
const reply=(status,body,origin)=>new Response(JSON.stringify(body),{status,headers:headers(origin)});
async function readerHash(s){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
 return Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('');
}
Deno.serve(async req=>{
 const origin=req.headers.get('origin')||'';
 if(origin&&!origins.has(origin))return reply(403,{error:'origin_denied'},origin);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:headers(origin)});
 if(!['GET','POST'].includes(req.method))return reply(405,{error:'method_denied'},origin);
 const url=Deno.env.get('SUPABASE_URL'),secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!url||!secret)return reply(503,{error:'service_unavailable'},origin);
 const db=createClient(url,secret,{auth:{autoRefreshToken:false,persistSession:false}});
 try{
  if(req.method==='GET'){
   const params=new URL(req.url).searchParams;
   const keys=(params.get('keys')||'').split(',').filter(Boolean);
   if(!keys.length||keys.length>30||keys.some(k=>issueOf(k)===null))return reply(400,{error:'invalid_keys'},origin);
   const unique=[...new Set(keys)],visitor=params.get('visitor');
   if(visitor!==null&&!validVisitor(visitor))return reply(400,{error:'invalid_visitor'},origin);
   const {data,error}=await db.rpc('beagu_culture_cms_counts_v1',{p_issues:unique.map(issueOf),p_reader_hash:visitor?await readerHash(visitor):null});
   if(error)return reply(error.code==='22023'?404:503,{error:error.code==='22023'?'not_found':'service_unavailable'},origin);
   if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length!==unique.length)return reply(503,{error:'service_unavailable'},origin);
   const out:Record<string,{views:number,hearts:number,liked:boolean}>={};
   for(const key of unique){
     const row=data[key];if(!row||!validCount(row.views)||!validCount(row.hearts))return reply(503,{error:'service_unavailable'},origin);
     out[key]={views:Number(row.views),hearts:Number(row.hearts),liked:row.liked===true};
   }
   return reply(200,{counts:out},origin);
  }
  if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return reply(415,{error:'json_required'},origin);
  const raw=await req.text();
  if(raw.length>350)return reply(413,{error:'request_too_long'},origin);
  let data;try{data=JSON.parse(raw);}catch{return reply(400,{error:'invalid_json'},origin);}
  if(!data||typeof data!=='object'||Array.isArray(data)||issueOf(data.key)===null||!validVisitor(data.visitor)||!['view','heart','unheart'].includes(data.action))
   return reply(400,{error:'invalid_input'},origin);
  const {data:result,error}=await db.rpc('beagu_culture_cms_engage_v1',{p_issue:issueOf(data.key),p_reader_hash:await readerHash(data.visitor),p_action:data.action});
  if(error?.code==='22023')return reply(404,{error:'not_found'},origin);
  if(error||!result||!validCount(result.views)||!validCount(result.hearts))
   return reply(503,{error:'service_unavailable'},origin);
  return reply(200,{views:Number(result.views),hearts:Number(result.hearts),liked:result.liked===true},origin);
 }catch{return reply(503,{error:'service_unavailable'},origin);}
});
