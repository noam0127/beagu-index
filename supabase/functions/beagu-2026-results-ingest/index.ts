import {routePrivate501} from '../_shared/waterway-private-501.mjs';
import {createClient} from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import {validateSnapshot} from '../_shared/results-2026.mjs';
import {validateVI13Push} from '../_shared/vi13-sheet-sync.mjs';
import {handleOpenCourtHourly} from '../_shared/open-court-ingest-v12805.mjs';
import certifiedBasics from '../../../data/public-school-basics-2026-v1.json' with {type:'json'};
import {validateWaterwayRun} from '../_shared/waterway-run-v1.mjs';
const send=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const digest=async(s:string)=>new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)));
Deno.serve(async(req:Request)=>{
  if(req.method!=='POST')return send(405,{error:'METHOD_NOT_ALLOWED'});
  const expected=Deno.env.get('BEAGU_2026_INGEST_TOKEN')||'',supplied=req.headers.get('X-Beagu-Ingest-Token')||'';
  if(expected.length<32)return send(503,{error:'INGEST_NOT_CONFIGURED'});
  if(supplied.length<32||supplied.length>300)return send(401,{error:'UNAUTHORIZED'});
  const a=await digest(expected),b=await digest(supplied);let diff=0;
  for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
  if(diff)return send(401,{error:'UNAUTHORIZED'});
  try{
    const reader=req.body?.getReader();if(!reader)return send(400,{error:'MISSING_BODY'});
    let bytes=0,raw='';const decoder=new TextDecoder();
    for(;;){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;
      if(bytes>32*1024*1024){await reader.cancel();return send(413,{error:'PAYLOAD_TOO_LARGE'});}
      raw+=decoder.decode(part.value,{stream:true});}
    const parsed=JSON.parse(raw+decoder.decode());
    const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    if(parsed?.kind==='WATERWAY_PRIVATE_501_V1'){
      try {
        const result=await routePrivate501(parsed,admin,certifiedBasics);
        return send(200,result);
      } catch {return send(409,{error:'PRIVATE_501_HELD',publicationAuthorized:false});}
    }
    // Keep the currently deployed v14 private VI13 transport.
    if(parsed?.kind==='VI13_SHEET_PUSH_V1'){
      if(bytes>4*1024*1024)return send(413,{error:'VI13_PAYLOAD_TOO_LARGE'});
      const values=validateVI13Push(parsed);
      const {data,error}=await admin.rpc('beagu_2026_vi13_sheet_store_v1',{p_values:values});
      if(error)return send(409,{error:'VI13_SNAPSHOT_NOT_ACCEPTED'});
      return send(200,{ok:true,kind:'VI13_SHEET_PUSH_V1',schools:values[0][2],observations:values[0][3],stored:data===true});
    }
    if(parsed?.kind==='OPEN_COURT_HOURLY_V2'){
      // Only this optional route publishes. Existing collection continues independently.
      // No consent claim or scope policy from the caller is accepted.
      if(Deno.env.get('BEAGU_OPEN_COURT_AUTO_ENABLED')!=='1')return send(200,{ok:true,status:'AUTO_DISABLED'});
      let scopePolicy;
      try{scopePolicy=JSON.parse(Deno.env.get('BEAGU_OPEN_COURT_SCOPE_JSON')||'null');}catch{return send(200,{ok:true,status:'SCOPE_UNCONFIRMED'});}
      try{
        const result=await handleOpenCourtHourly({payload:parsed,admin,certifiedBasics,scopePolicy,verifiedScopeRevision:scopePolicy?.revision,enabled:true});
        return send(200,{ok:true,...result});
      }catch(e){
        const reason=e instanceof Error?e.message:'';
        const safe=/^(OPEN_COURT_(?:MATRIX_|INGEST_)?[A-Z_]+|AUTO_PUBLICATION_[A-Z_]+)$/.test(reason);
        return send(409,{ok:false,status:safe?reason:'OPEN_COURT_SOURCE_INVALID'});
      }
    }
    if(parsed?.kind==='WATERWAY_RUN_V1'){
      if(bytes>8192)return send(413,{error:'HEARTBEAT_TOO_LARGE'});
      const data=validateWaterwayRun(parsed);
      const {error}=await admin.rpc('beagu_2026_waterway_record_run_v1',{p_run:data});
      if(error)return send(503,{error:'HEARTBEAT_NOT_ACCEPTED'});
      return send(200,{ok:true,kind:'WATERWAY_RUN_V1'});
    }
    if(parsed?.kind==='VI13_PENDING_V1'){
      if(bytes>256||Object.keys(parsed).length!==1)return send(400,{error:'INVALID_PENDING_REQUEST'});
      const {data,error}=await admin.rpc('beagu_2026_vi13_pending');
      if(error||!Number.isInteger(data)||data<0)return send(503,{error:'VI13_PENDING_UNAVAILABLE'});
      return send(200,{pending:data});
    }
    if(parsed?.kind==='VI13_REAGGREGATE_V1'){
      const {data,error}=await admin.rpc('beagu_2026_vi13_stage',{p_payload:parsed});
      return error?send(409,{error:'VI13_STAGE_REJECTED'}):send(200,data);
    }
    const data=validateSnapshot(parsed);
    const {data:result,error}=await admin.rpc('beagu_2026_replace_results_snapshot',{p_snapshot:data});
    if(error)return send(409,{error:'SNAPSHOT_NOT_ACCEPTED'});
    return send(200,{ok:true,schools:result});
  }catch{return send(400,{error:'INVALID_AGGREGATE_SNAPSHOT'});}
});
