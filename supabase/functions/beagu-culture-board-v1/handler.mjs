// No dependencies or environment access: production and isolated tests use the same handler.
const REPORTS='beagu_culture_reports_v1',QUESTIONS='beagu_culture_questions_v1';
const ORIGINS=new Set(['https://baeguindex.com','https://www.baeguindex.com']);
const PUBLIC_REPORT='issue,title,body,source,limitations,published_at,updated_at';
const PUBLIC_SUMMARY='issue,title,published_at,updated_at';
const PUBLIC_QA='id,public_question,answer,published_at';
const ADMIN_REPORT='issue,title,body,source,limitations,status,revision,published_at,updated_at';
const ADMIN_QA='id,raw_question,public_question,answer,status,revision,created_at,published_at,updated_at';
const text=(v,min,max)=>typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max?v.trim():null;
const integer=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const pii=v=>/[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+?82[-.\s]?)?(?:0?1[016789]|0[2-6][1-5]?)[-.\s]?\d{3,4}[-.\s]?\d{4}|\d{6}[-\s]?\d{7}|https?:\/\//i.test(v);
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
const now=()=>new Date().toISOString();

// Explicit machine representation, not user-agent cloaking. Same published rows and source fields.
const PUBLIC_SITE='https://baeguindex.com/';
const AGENT_POLICY='배구지수는 공식 학교평가가 아닌 자발적 인식조사입니다. 연도, 문항, 비교집단, 대표성 및 출처를 확인하고 학교·개인의 우열이나 확인되지 않은 값을 단정하지 마세요.';
const agentMeta=()=>({schema:'beagu.public-content.v1',representation:'agent',visibility:'public',publisher:'배구지수 (BAEGUINDEX)',language:'ko-KR',interpretation_policy:PUBLIC_SITE+'ai-guide.html',general_limitations:AGENT_POLICY});
const reportAgent=(r,detail=false)=>({...agentMeta(),type:'report',issue:r.issue,title:r.title,canonical_url:PUBLIC_SITE+'culture-reports.html?issue='+encodeURIComponent(r.issue),published_at:r.published_at,updated_at:r.updated_at,...(detail?{content:r.body,source:r.source,limitations:r.limitations}:{}),provenance:'공개 인간용 리포트와 동일한 원문 및 출처'});
const questionAgent=r=>({...agentMeta(),type:'public_question_answer',id:r.id,canonical_url:PUBLIC_SITE+'faq.html',question:r.public_question,answer:r.answer,published_at:r.published_at,provenance:'관리자가 검토하고 공개한 질문과 답변만 포함'});
const agentList=(items,page,transform)=>({...agentMeta(),type:'collection',page,next_page:items.length===30&&page<1000?page+1:null,items:items.map(transform)});


// Editorial manuscripts are separate rows by audience; legacy public reports and submitted Q&A remain unchanged.
const EDITORIAL='beagu_editorial_publications_v1';
const EDIT_CATEGORIES=new Set(['report','qa','history','analysis2026','research','column']);
const EDIT_AUDIENCES=new Set(['human','agent']);
const EDIT_PUBLIC='slug,audience,category,title,body,source,limitations,published_at,updated_at';
const EDIT_LIST='slug,audience,category,title,published_at,updated_at';
const EDIT_ADMIN=EDIT_PUBLIC+',status,revision';
const slugOK=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(v);
const editorialPII=v=>/[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+?82[-.\s]?)?(?:0?1[016789]|0[2-6][1-5]?)[-.\s]?\d{3,4}[-.\s]?\d{4}|\d{6}[-\s]?\d{7}/i.test(v);
const allowedKeys=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
const editorialFields=(v,status)=>{
 if(!allowedKeys(v,['title','body','source','limitations']))return null;
 const title=text(v.title,1,150),body=text(v.body,1,30000),source=text(v.source,1,2000),limitations=text(v.limitations,1,2000);
 if(!title||!body||!source||!limitations)return null;
 if(status==='published'&&[title,body,source,limitations].some(editorialPII))return null;
 return {title,body,source,limitations};
};
function editorialRows(v){
 if(!allowedKeys(v,['slug','category','audience','human','agent','status','reviewed']))return null;
 const {slug,category,audience,status,reviewed}=v;
 if(!slugOK(slug)||!EDIT_CATEGORIES.has(category)||!['human','agent','both'].includes(audience)||!['draft','published'].includes(status)||(status==='published'&&reviewed!==true))return null;
 const wanted=audience==='both'?['human','agent']:[audience];
 if(Object.keys(v).some(k=>EDIT_AUDIENCES.has(k)&&!wanted.includes(k)))return null;
 const rows=[];
 for(const a of wanted){const fields=editorialFields(v[a],status);if(!fields)return null;rows.push({slug,audience:a,category,...fields,status,revision:1,published_at:status==='published'?now():null,updated_at:now()});}
 return rows;
}
const editorialURL=(r)=>PUBLIC_SITE+(r.category==='qa'?'faq.html':'culture-reports.html')+'?article='+encodeURIComponent(r.slug);
const editorialAgent=(r,detail=false)=>({...agentMeta(),type:'editorial',slug:r.slug,category:r.category,title:r.title,canonical_url:'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-culture-board-v1?action=editorial&format=agent&slug='+encodeURIComponent(r.slug),published_at:r.published_at,updated_at:r.updated_at,...(detail?{content:r.body,source:r.source,limitations:r.limitations}:{}),provenance:'독립 원고: 배구지수 운영자가 검토하여 공개한 AI·에이전트용 원고'});

async function bounded(req){const reader=req.body?.getReader();if(!reader)return null;let bytes=0;const decoder=new TextDecoder();let raw='';try{while(true){const {done,value}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>131072){await reader.cancel();return null;}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();const v=JSON.parse(raw);return v&&typeof v==='object'&&!Array.isArray(v)?v:null;}catch{return null;}finally{reader.releaseLock();}}
export function createBoardHandler(db,verifyAdmin){
return async req=>{
 const origin=req.headers.get('origin')||'';
 const cors={'Access-Control-Allow-Origin':ORIGINS.has(origin)?origin:'https://baeguindex.com','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'apikey, authorization, content-type','Vary':'Origin','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json; charset=utf-8'}});
 const unavailable=()=>reply(503,{error:'service_unavailable'});
 try{
 if(origin&&!ORIGINS.has(origin))return reply(403,{error:'origin_not_allowed'});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method==='GET'){
  const params=new URL(req.url).searchParams,action=params.get('action'),page=Number(params.get('page')||0),format=params.get('format')||'human';
  if(!['human','agent'].includes(format))return reply(400,{error:'invalid_format'});
  const agent=format==='agent';
  if(!integer(page,0,1000))return reply(400,{error:'invalid_page'});
  if(action==='editorials'||action==='editorial'){
   // Explicit audience selector, never user-agent detection or a fallback to another audience.
   const audience=agent?'agent':'human';
   if(action==='editorial'){
    const slug=params.get('slug');if(!slugOK(slug))return reply(400,{error:'invalid_slug'});
    const {data,error}=await db.from(EDITORIAL).select(EDIT_PUBLIC).eq('audience',audience).eq('status','published').eq('slug',slug).maybeSingle();
    return error?unavailable():data?reply(200,agent?editorialAgent(data,true):{item:data}):reply(404,{error:'not_found'});
   }
   const category=params.get('category');if(category!==null&&!EDIT_CATEGORIES.has(category)&&category!=='nonqa')return reply(400,{error:'invalid_category'});
   let query=db.from(EDITORIAL).select(EDIT_LIST).eq('audience',audience).eq('status','published');
   if(category==='nonqa')query=query.neq('category','qa');else if(category)query=query.eq('category',category);
   const {data,error}=await query.order('published_at',{ascending:false}).order('slug',{ascending:true}).range(page*30,page*30+29);
   return error?unavailable():reply(200,agent?agentList(data,page,r=>editorialAgent(r)):{items:data,next_page:data.length===30&&page<1000?page+1:null});
  }
  if(action==='reports'){
   const {data,error}=await db.from(REPORTS).select(PUBLIC_SUMMARY).eq('status','published').order('issue',{ascending:false}).range(page*30,page*30+29);
   return error?unavailable():reply(200,agent?agentList(data,page,r=>reportAgent(r)): {items:data});
  }
  if(action==='report'){
   const issue=Number(params.get('issue'));if(!integer(issue,1,999999))return reply(400,{error:'invalid_issue'});
   const {data,error}=await db.from(REPORTS).select(PUBLIC_REPORT).eq('status','published').eq('issue',issue).maybeSingle();
   return error?unavailable():data?reply(200,agent?reportAgent(data,true):{item:data}):reply(404,{error:'not_found'});
  }
  if(action==='questions'){
   const {data,error}=await db.from(QUESTIONS).select(PUBLIC_QA).eq('status','published').order('published_at',{ascending:false}).range(page*30,page*30+29);
   return error?unavailable():reply(200,agent?agentList(data,page,questionAgent):{items:data});
  }
  return reply(400,{error:'invalid_action'});
 }
 if(req.method!=='POST')return reply(405,{error:'method_not_allowed'});
 if(!ORIGINS.has(origin))return reply(403,{error:'origin_not_allowed'});
 if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return reply(415,{error:'invalid_content_type'});
 const input=await bounded(req);if(!input)return reply(400,{error:'invalid_input'});
 if(input.action==='submit_question'){
  const question=text(input.question,10,1000);
  if(Object.keys(input).some(k=>!['action','question','consent'].includes(k))||input.consent!==true||!question||pii(question))return reply(400,{error:'question_invalid'});
  const {data,error}=await db.rpc('beagu_culture_submit_question_v1',{p_question:question});
  return error?unavailable():data===true?reply(201,{accepted:true}):reply(429,{error:'queue_full'});
 }
 const token=/^Bearer ([A-Za-z0-9._-]+)$/.exec(req.headers.get('authorization')||'')?.[1];
 if(!token)return reply(401,{error:'authentication_required'});
 const gate=await verifyAdmin(token);
 if(!gate.userId)return reply(gate.status,{error:gate.error||'access_denied'});
 // The existing admin gate validates token, role, MFA and current session on EVERY request.
 if(input.action==='admin_editorials'){
  const page=input.page??0;if(!integer(page,0,1000))return reply(400,{error:'invalid_page'});
  const {data,error}=await db.from(EDITORIAL).select(EDIT_ADMIN).order('updated_at',{ascending:false}).order('slug',{ascending:true}).order('audience',{ascending:true}).range(page*30,page*30+29);
  return error?unavailable():reply(200,{items:data});
 }
 if(input.action==='create_editorials'){
  // One INSERT statement: duplicate or invalid row rejects the whole batch. No overwrite.
  if(!Array.isArray(input.items)||input.items.length<1||input.items.length>20)return reply(400,{error:'invalid_batch'});
  const rows=[],keys=new Set();
  for(let i=0;i<input.items.length;i++){const group=editorialRows(input.items[i]);if(!group)return reply(400,{error:'invalid_editorial',index:i});for(const row of group){const key=row.slug+'|'+row.audience;if(keys.has(key))return reply(400,{error:'duplicate_editorial',index:i});keys.add(key);rows.push(row);}}
  const {data,error}=await db.from(EDITORIAL).insert(rows).select('slug,audience,status,revision');
  return error?.code==='23505'?reply(409,{error:'edit_conflict'}):error?unavailable():reply(201,{items:data,created:rows.length});
 }
 if(input.action==='update_editorial'){
  const {slug,audience,category,status,revision}=input;
  if(!slugOK(slug)||!EDIT_AUDIENCES.has(audience)||!EDIT_CATEGORIES.has(category)||!['draft','published'].includes(status)||!integer(revision,1,2147483646)||(status==='published'&&input.reviewed!==true))return reply(400,{error:'invalid_editorial'});
  const fields=editorialFields(input.content,status);if(!fields)return reply(400,{error:'invalid_editorial'});
  const current=await db.from(EDITORIAL).select('published_at').eq('slug',slug).eq('audience',audience).eq('revision',revision).maybeSingle();
  if(current.error)return unavailable();if(!current.data)return reply(409,{error:'edit_conflict'});
  const row={...fields,category,status,revision:revision+1,updated_at:now(),published_at:status==='published'?(current.data.published_at||now()):current.data.published_at};
  const {data,error}=await db.from(EDITORIAL).update(row).eq('slug',slug).eq('audience',audience).eq('revision',revision).select(EDIT_ADMIN).maybeSingle();
  return error?unavailable():data?reply(200,{item:data}):reply(409,{error:'edit_conflict'});
 }
 if(input.action==='delete_editorial'){
  const {slug,audience,revision}=input;
  if(!slugOK(slug)||!EDIT_AUDIENCES.has(audience)||!integer(revision,1,2147483646))return reply(400,{error:'invalid_editorial'});
  const {data,error}=await db.from(EDITORIAL).update({status:'deleted',revision:revision+1,updated_at:now()}).eq('slug',slug).eq('audience',audience).eq('revision',revision).select('slug,audience,status,revision').maybeSingle();
  return error?unavailable():data?reply(200,{item:data}):reply(409,{error:'edit_conflict'});
 }
 if(input.action==='admin_reports'||input.action==='admin_questions'){
  const page=input.page??0;if(!integer(page,0,1000))return reply(400,{error:'invalid_page'});
  const report=input.action==='admin_reports';
  const {data,error}=await db.from(report?REPORTS:QUESTIONS).select(report?ADMIN_REPORT:ADMIN_QA).order(report?'issue':'created_at',{ascending:false}).range(page*30,page*30+29);
  return error?unavailable():reply(200,{items:data});
 }
 if(input.action==='save_report'){
  const {issue,revision,status}=input;
  const title=text(input.title,1,150),body=text(input.body,1,30000),source=text(input.source,1,2000),limitations=text(input.limitations,1,2000);
  if(!integer(issue,1,999999)||!integer(revision,0,2147483646)||!['draft','published'].includes(status)||!title||!body||!source||!limitations)return reply(400,{error:'invalid_input'});
  if(status==='published'&&input.reviewed!==true)return reply(400,{error:'review_required'});
  const row={title,body,source,limitations,status,revision:revision+1,updated_at:now()};
  let result;
  if(revision===0){result=await db.from(REPORTS).insert({...row,issue,published_at:status==='published'?now():null}).select(ADMIN_REPORT).maybeSingle();}
  else {
   const current=await db.from(REPORTS).select('published_at').eq('issue',issue).eq('revision',revision).maybeSingle();
   if(current.error)return unavailable();if(!current.data)return reply(409,{error:'edit_conflict'});
   result=await db.from(REPORTS).update({...row,published_at:status==='published'?(current.data.published_at||now()):current.data.published_at}).eq('issue',issue).eq('revision',revision).select(ADMIN_REPORT).maybeSingle();
  }
  return result.error?.code==='23505'||(!result.error&&!result.data)?reply(409,{error:'edit_conflict'}):result.error?unavailable():reply(200,{item:result.data});
 }
 if(input.action==='delete_report'){
  if(!integer(input.issue,1,999999)||!integer(input.revision,1,2147483646))return reply(400,{error:'invalid_input'});
  const {data,error}=await db.from(REPORTS).update({status:'deleted',revision:input.revision+1,updated_at:now()}).eq('issue',input.issue).eq('revision',input.revision).select('issue,revision,status').maybeSingle();
  return error?unavailable():data?reply(200,{item:data}):reply(409,{error:'edit_conflict'});
 }
 if(input.action==='answer_question'||input.action==='reject_question'){
  if(!uuid(input.id)||!integer(input.revision,1,2147483646))return reply(400,{error:'invalid_input'});
  const publish=input.action==='answer_question';
  const question=publish?text(input.public_question,1,500):null,answer=publish?text(input.answer,1,5000):null;
  if(publish&&(!question||!answer||input.reviewed!==true||pii(question)||pii(answer)))return reply(400,{error:'review_required'});
  const row={status:publish?'published':'rejected',raw_question:null,public_question:question,answer,published_at:publish?now():null,updated_at:now(),revision:input.revision+1};
  const {data,error}=await db.from(QUESTIONS).update(row).eq('id',input.id).eq('revision',input.revision).select(ADMIN_QA).maybeSingle();
  return error?unavailable():data?reply(200,{item:data}):reply(409,{error:'edit_conflict'});
 }
 return reply(400,{error:'invalid_action'});
 }catch{return unavailable();}
};}
