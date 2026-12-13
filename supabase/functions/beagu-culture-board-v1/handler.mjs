// No dependencies or environment access: production and isolated tests use the same handler.
const REPORTS='beagu_culture_reports_v1',QUESTIONS='beagu_culture_questions_v1';
const ORIGINS=new Set(['https://baeguindex.com','https://www.baeguindex.com']);
const PUBLIC_REPORT='issue,title,body,source,limitations,published_at,updated_at';
const PUBLIC_SUMMARY='issue,title,published_at,updated_at';
const CARIBE_TAG='caribe-records',CARIBE_SOURCE_PREFIX='[카리브해매너티의 기록] ';
const reportTags=r=>typeof r.source==='string'&&r.source.startsWith(CARIBE_SOURCE_PREFIX)?{tags:[CARIBE_TAG]}:{};
const summaryReport=r=>({issue:r.issue,title:r.title,published_at:r.published_at,updated_at:r.updated_at,...reportTags(r)});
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
const reportAgent=(r,detail=false)=>({...agentMeta(),type:'report',issue:r.issue,title:r.title,canonical_url:PUBLIC_SITE+'culture-reports.html?issue='+encodeURIComponent(r.issue),published_at:r.published_at,updated_at:r.updated_at,...reportTags(r),...(detail?{content:r.body,source:r.source,limitations:r.limitations}:{}),provenance:'공개 인간용 리포트와 동일한 원문 및 출처'});
const questionAgent=r=>({...agentMeta(),type:'public_question_answer',id:r.id,canonical_url:PUBLIC_SITE+'faq.html',question:r.public_question,answer:r.answer,published_at:r.published_at,provenance:'관리자가 검토하고 공개한 질문과 답변만 포함'});
const agentList=(items,page,transform)=>({...agentMeta(),type:'collection',page,next_page:items.length===30&&page<1000?page+1:null,items:items.map(transform)});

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
  if(action==='reports'){
   const tag=params.get('tag');
   if(tag!==null&&(tag!==CARIBE_TAG||params.getAll('tag').length!==1))return reply(400,{error:'invalid_tag'});
   let query=db.from(REPORTS).select(PUBLIC_SUMMARY+',source').eq('status','published');
   if(tag===CARIBE_TAG)query=query.like('source',CARIBE_SOURCE_PREFIX+'%');
   const {data,error}=await query.order('issue',{ascending:false}).range(page*30,page*30+29);
   return error?unavailable():reply(200,agent?agentList(data,page,r=>reportAgent(r)): {items:data.map(summaryReport)});
  }
  if(action==='report'){
   const issue=Number(params.get('issue'));if(!integer(issue,1,999999))return reply(400,{error:'invalid_issue'});
   const {data,error}=await db.from(REPORTS).select(PUBLIC_REPORT).eq('status','published').eq('issue',issue).maybeSingle();
   return error?unavailable():data?reply(200,agent?reportAgent(data,true):{item:{...data,...reportTags(data)}}):reply(404,{error:'not_found'});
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
