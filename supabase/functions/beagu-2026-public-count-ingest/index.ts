import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
const sourceId='1T_rEz1LqX97pC9gOv33SRmspK2IizTU3wFtxA8P1pC4';
const table='beagu_2026_public_progress';
const send=(status:number,body:unknown)=>new Response(JSON.stringify(body),{
  status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
});
const digest=async(s:string)=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
const equal=(a:Uint8Array,b:Uint8Array)=>{
  if(a.length!==b.length)return false;
  let mismatch=0;for(let i=0;i<a.length;i++)mismatch|=(a[i]^b[i]);
  return mismatch===0;
};
// Independent detail-only receiver. Disabled unless explicitly approved.
function validateSurveyDetail(s:any,min:number,now:number){
  const regions=['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
  const exact=(o:any,k:string[])=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===k.length&&k.every(x=>Object.prototype.hasOwnProperty.call(o,x));
  const count=(n:any)=>n===null||(Number.isSafeInteger(n)&&n>=0&&n<=50000);
  if(!Number.isSafeInteger(min)||min<5||min>100||!exact(s,['schema','as_of','years'])||s.schema!==1||typeof s.as_of!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s.as_of))return false;
  const stamp=Date.parse(s.as_of);
  if(!Number.isFinite(stamp)||new Date(stamp).toISOString()!==s.as_of||stamp>now+60000||stamp<now-86400000)return false;
  if(!Array.isArray(s.years)||s.years.length!==4)return false;
  if(!s.years.every((y:any,i:number)=>{
    if(!exact(y,['year','submissions','schools','regions'])||y.year!==2023+i||!count(y.submissions)||!count(y.schools)||(y.submissions!==null&&y.schools!==null&&y.schools>y.submissions)||!Array.isArray(y.regions)||y.regions.length!==17)return false;
    if(!y.regions.every((r:any,j:number)=>exact(r,['region','schools','eligible'])&&r.region===regions[j]&&count(r.schools)&&count(r.eligible)&&(r.schools===null||r.schools===0||r.schools>=min)&&(r.schools===null||r.eligible===null||r.schools<=r.eligible)))return false;
    // Reject partially withheld regional school cells: prevent complement recovery.
    if(y.regions.some((r:any)=>r.schools===null)&&y.regions.some((r:any)=>r.schools!==null))return false;
    return y.schools===null||y.regions.reduce((n:number,r:any)=>n+(r.schools??0),0)<=y.schools;
  }))return false;
  const history=s.years.slice(0,3);
  if(history.every((y:any)=>y.submissions!==null)&&history.reduce((n:number,y:any)=>n+y.submissions,0)!==18797)return false;
  return s.years[3].submissions!==null;
}
async function receiveSurveyDetail(body:any,now:number){
  if(Deno.env.get('BEAGU_SURVEY_DETAIL_V1_ENABLED')!=='true')return send(503,{error:'DETAIL_DISABLED'});
  const min=Number(Deno.env.get('BEAGU_SURVEY_DETAIL_V1_MIN_SCHOOLS'));
  if(!body||Object.keys(body).length!==3||body.kind!=='SURVEY_DETAIL_V1'||body.source_spreadsheet_id!==sourceId||!validateSurveyDetail(body.snapshot,min,now))return send(400,{error:'DETAIL_INVALID'});
  const url=Deno.env.get('SUPABASE_URL')||'',key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
  if(!url||!key)return send(503,{error:'DATABASE_NOT_CONFIGURED'});
  try{
    const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:row,error}=await admin.from('beagu_home_cumulative_stats').select('id,total_responses,survey_detail_v1').eq('id',1).single();
    if(error||!row)return send(503,{error:'DETAIL_READ_FAILED'});
    const snap=body.snapshot,prev=row.survey_detail_v1;
    if(!Number.isSafeInteger(row.total_responses)||snap.years[3].submissions!==row.total_responses-18797)return send(409,{error:'DETAIL_COUNT_NOT_CURRENT'});
    // The manual-edition roster occupies its own member; it never changes the daily clock.
    if(prev!==null&&(typeof prev!=='object'||Array.isArray(prev)||Object.keys(prev).some(k=>!['schema','as_of','years','participation2026'].includes(k))))return send(409,{error:'DETAIL_PREVIOUS_INVALID'});
    const hasDetail=prev!==null&&['schema','as_of','years'].some(k=>Object.prototype.hasOwnProperty.call(prev,k));
    const oldDetail=hasDetail?{schema:prev.schema,as_of:prev.as_of,years:prev.years}:null;
    const roster=prev?.participation2026;
    if(prev!==null&&Object.prototype.hasOwnProperty.call(prev,'participation2026')&&(!roster||typeof roster!=='object'||Array.isArray(roster)||typeof roster.revision!=='string'||!/^[a-f0-9]{32}$/.test(roster.revision)))return send(409,{error:'DETAIL_PREVIOUS_INVALID'});
    if(oldDetail!==null){
      const old=Date.parse(oldDetail.as_of);
      if(!Number.isFinite(old))return send(409,{error:'DETAIL_PREVIOUS_INVALID'});
      const canonical=(x:any):string=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?'['+x.map(canonical).join(',')+']':'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')+'}';
      if(snap.as_of===oldDetail.as_of)return canonical(snap)===canonical(oldDetail)?send(200,{ok:true,replay:true}):send(409,{error:'DETAIL_CONFLICT'});
      if(Date.parse(snap.as_of)-old<86400000)return send(409,{error:'DETAIL_NOT_DUE'});
    }
    // Compare both independent revisions. Do not place a large roster in a URL filter.
    const merged=roster?{...snap,participation2026:roster}:snap;
    let q=admin.from('beagu_home_cumulative_stats').update({survey_detail_v1:merged}).eq('id',1).eq('total_responses',row.total_responses);
    if(prev===null)q=q.is('survey_detail_v1',null);
    else {
      q=oldDetail?q.eq('survey_detail_v1->>as_of',oldDetail.as_of):q.is('survey_detail_v1->>as_of',null);
      q=roster?q.eq('survey_detail_v1->participation2026->>revision',roster.revision):q.is('survey_detail_v1->participation2026',null);
    }
    const {data:written,error:writeError}=await q.select('id');
    if(writeError)return send(503,{error:'DETAIL_WRITE_FAILED'});
    if(written?.length!==1)return send(409,{error:'DETAIL_CONCURRENT_UPDATE'});
    return send(200,{ok:true});
  }catch{return send(500,{error:'DETAIL_INTERNAL_ERROR'});}
}

Deno.serve(async(req:Request)=>{
  if(req.method!=='POST'&&req.method!=='GET')return send(405,{error:'METHOD_NOT_ALLOWED'});
  const expected=Deno.env.get('BEAGU_2026_INGEST_TOKEN')||'';
  if(expected.length<32)return send(503,{error:'INGEST_NOT_CONFIGURED'});
  const given=req.headers.get('X-Beagu-Ingest-Token')||'';
  if(given.length<32||given.length>300||!await equal(await digest(given),await digest(expected)))
    return send(401,{error:'UNAUTHORIZED'});
  if(req.method==='GET'){
    // Historical school identities are returned ONLY to the authenticated private
    // Google Apps Script, never to a browser. No 2026 school names are uploaded.
    try{
      const url=Deno.env.get('SUPABASE_URL')||'';
      const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
      if(!url||!serviceKey)return send(503,{error:'DATABASE_NOT_CONFIGURED'});
      const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
      const schoolIds=new Set<string>();
      const unresolved:Array<{school_name:string,sido:string,support_office:string}>=[];
      let completed=false;
      for(let offset=0;offset<10000;offset+=1000){
        const {data,error}=await admin.from('beagu_edited_school_rows')
          .select('school_id,original_school_name,original_sido,original_support_office')
          .gte('survey_year',2023).lte('survey_year',2025)
          .order('survey_year',{ascending:true}).order('source_row',{ascending:true})
          .range(offset,offset+999);
        if(error||!data)return send(503,{error:'HISTORY_LOOKUP_FAILED'});
        for(const row of data){
          const id=String(row.school_id||'').trim();
          if(id)schoolIds.add(id);
          else unresolved.push({
            school_name:String(row.original_school_name||''),
            sido:String(row.original_sido||''),
            support_office:String(row.original_support_office||'')
          });
        }
        if(data.length<1000){completed=true;break;}
      }
      if(!completed)return send(503,{error:'HISTORY_TOO_LARGE'});
      return send(200,{school_ids:[...schoolIds],unresolved});
    }catch{return send(500,{error:'HISTORY_INTERNAL_ERROR'});}
  }
  const detail=req.headers.get('X-Beagu-Count-Kind')==='survey-detail-v1';
  let raw='';let bytes=0;
  try{
    const reader=req.body?.getReader();if(!reader)return send(400,{error:'MISSING_BODY'});
    const decoder=new TextDecoder();
    for(;;){
      const part=await reader.read();if(part.done)break;
      bytes+=part.value.byteLength;if(bytes>(detail?16384:768))return send(413,{error:'TOO_LARGE'});
      raw+=decoder.decode(part.value,{stream:true});
    }
    raw+=decoder.decode();
  }catch{return send(400,{error:'INVALID_BODY'});}
  let body:any;
  try{body=JSON.parse(raw);}catch{return send(400,{error:'INVALID_JSON'});}
  if(detail)return await receiveSurveyDetail(body,Date.now());
  if(!body||Array.isArray(body)||typeof body!=='object'||body.source_spreadsheet_id!==sourceId||
    body.first_official_day!=='2026-11-01'||
    !Number.isSafeInteger(body.official_submission_rows)||body.official_submission_rows<0||
    body.official_submission_rows>50000)
    return send(400,{error:'INVALID_COUNT_OR_SOURCE'});
  const hasSchoolCount=Object.prototype.hasOwnProperty.call(body,'new_unique_schools');
  if(hasSchoolCount&&(!Number.isSafeInteger(body.new_unique_schools)||
    body.new_unique_schools<0||body.new_unique_schools>body.official_submission_rows))
    return send(400,{error:'INVALID_NEW_SCHOOL_COUNT'});
  try{
    const url=Deno.env.get('SUPABASE_URL')||'';
    const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
    if(!url||!serviceKey)return send(503,{error:'DATABASE_NOT_CONFIGURED'});
    const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
    const {error}=await admin.from(table).upsert({
      id:1,official_submission_rows:body.official_submission_rows,
      source_spreadsheet_id:sourceId,refreshed_at:new Date().toISOString(),
      publish_policy:'national_cumulative_counts_only_v2',
      ...(hasSchoolCount?{new_unique_schools:body.new_unique_schools}:{})
    },{onConflict:'id'});
    if(error)return send(503,{error:'STORAGE_ERROR'});
    const {data:current,error:readError}=await admin.from(table)
      .select('official_submission_rows,new_unique_schools').eq('id',1).single();
    if(readError||!current)return send(503,{error:'STORAGE_READ_ERROR'});
    const {error:totalsError}=await admin.from('beagu_home_cumulative_stats').upsert({
      id:1,total_responses:18797+current.official_submission_rows,
      total_schools:4177+current.new_unique_schools,
      updated_at:new Date().toISOString()
    },{onConflict:'id'});
    if(totalsError)return send(503,{error:'TOTALS_STORAGE_ERROR'});
    return send(200,{ok:true});
  }catch{
    return send(500,{error:'INTERNAL_ERROR'});
  }
});
