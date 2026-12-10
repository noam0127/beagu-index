// DEV-0604 · 독립적인 공개 게시글 조회/공감 API
// 글 원문, 개인/학교 정보, IP·UA·이메일을 저장하거나 반환하지 않는다.
import { createClient } from 'npm:@supabase/supabase-js@2.58.0';
const origins=new Set(['https://baeguindex.com','https://www.baeguindex.com']);
const external=new Set([
 'ext-kedi-ai-2026','ext-oecd-talis','ext-oecd-policy-korea',
 'ext-kci-culture-2022','ext-kci-leadership-2022','ext-kci-generation-2024',
 'ext-teacher-retention-meta','ext-intention-actual-turnover','ext-school-climate-2026'
]);
// Only the 31 reviewed human reports and nine catalogued studies may receive engagement.
const allowedKey=s=>typeof s==='string'&&(/^r0(?:0[1-9]|[12][0-9]|3[01])$/.test(s)||external.has(s));
const validVisitor=s=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s);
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
   if(!keys.length||keys.length>60||keys.some(k=>!allowedKey(k)))return reply(400,{error:'invalid_keys'},origin);
   const unique=[...new Set(keys)],visitor=params.get('visitor');
   if(visitor!==null&&!validVisitor(visitor))return reply(400,{error:'invalid_visitor'},origin);
   const [counts,likes]=await Promise.all([
    db.from('beagu_culture_article_counts_v1').select('article_key,views,hearts').in('article_key',unique),
    visitor?readerHash(visitor).then(hash=>db.from('beagu_culture_article_claims_v1').select('article_key').eq('reader_hash',hash).eq('action','heart').in('article_key',unique)):Promise.resolve({data:[],error:null})
   ]);
   if(counts.error||likes.error)return reply(503,{error:'service_unavailable'},origin);
   const out=Object.fromEntries(unique.map(k=>[k,{views:0,hearts:0,liked:false}]));
   for(const row of counts.data||[])if(out[row.article_key]){out[row.article_key].views=Number(row.views);out[row.article_key].hearts=Number(row.hearts);}
   for(const row of likes.data||[])if(out[row.article_key])out[row.article_key].liked=true;
   return reply(200,{counts:out},origin);
  }
  if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return reply(415,{error:'json_required'},origin);
  const raw=await req.text();
  if(raw.length>350)return reply(413,{error:'request_too_long'},origin);
  let data;try{data=JSON.parse(raw);}catch{return reply(400,{error:'invalid_json'},origin);}
  if(!data||typeof data!=='object'||Array.isArray(data)||!allowedKey(data.key)||!validVisitor(data.visitor)||!['view','heart','unheart'].includes(data.action))
   return reply(400,{error:'invalid_input'},origin);
  const {data:result,error}=await db.rpc('beagu_culture_article_engage_v1',{p_key:data.key,p_reader_hash:await readerHash(data.visitor),p_action:data.action});
  if(error||!result||!Number.isSafeInteger(Number(result.views))||!Number.isSafeInteger(Number(result.hearts)))
   return reply(503,{error:'service_unavailable'},origin);
  return reply(200,{views:Number(result.views),hearts:Number(result.hearts),liked:result.liked===true},origin);
 }catch{return reply(503,{error:'service_unavailable'},origin);}
});
