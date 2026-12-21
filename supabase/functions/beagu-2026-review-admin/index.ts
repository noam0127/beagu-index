import {readOpenCourtStatus} from "../_shared/open-court-admin-status-v12805.mjs";
import {validateGeography2026} from "../_shared/edited-geography-2026-v1.mjs";
// Private reviewer endpoint. No authentication by participation code.
// Reads are allowed only for allowlisted Supabase Auth AAL2 sessions.
import {createClient} from "https://esm.sh/@supabase/supabase-js@2.58.0";
import {projectEditedSnapshot} from "../_shared/edited-snapshot-projection-v1.mjs";
import {registerWithPrivateAggregate} from "../_shared/mbti-edited-private-aggregate-r6f.mjs";
import {isNonAnswer2026} from "../_shared/closed-choice-privacy.mjs";
import {catalog} from "../_shared/questionnaire-2026.mjs";
import {readEditedSnapshot} from "../_shared/edited-snapshot-google-v1.mjs";
import {validateEditedSnapshot,parseEditedSheetUrl} from "../_shared/edited-snapshot-v1.mjs";
import certifiedBasics from "../../../data/public-school-basics-2026-v1.json" with {type:"json"};

const url=Deno.env.get("SUPABASE_URL")||"";
const secret=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const db=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
const origins=new Set(["https://baeguindex.com","https://www.baeguindex.com"]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const headers=(o:string)=>({
 "Access-Control-Allow-Origin":origins.has(o)?o:"https://baeguindex.com",
 "Access-Control-Allow-Headers":"authorization,apikey,content-type",
 "Access-Control-Allow-Methods":"POST,OPTIONS","Vary":"Origin",
 "Cache-Control":"private,no-store","X-Content-Type-Options":"nosniff"
});
const send=(o:string,status:number,payload:Record<string,unknown>)=>
 new Response(JSON.stringify(payload),{status,headers:{...headers(o),"Content-Type":"application/json;charset=utf-8"}});
function claimsOf(jwt:string):{sub?:string;aal?:string;session_id?:string}|null{
 try{
  const raw=jwt.split(".")[1];if(!raw)return null;
  return JSON.parse(atob(raw.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(raw.length/4)*4,"=")));
 }catch{return null;}
}
Deno.serve(async(request:Request)=>{
 const origin=request.headers.get("origin")||"";
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers:headers(origin)});
 if(request.method!=="POST")return send(origin,405,{error:"method_not_allowed"});
 if(origin&&!origins.has(origin))return send(origin,403,{error:"origin_not_allowed"});
 if(Number(request.headers.get("content-length")||0)>8000000)return send(origin,413,{error:"request_too_large"});
 const match=/^Bearer ([A-Za-z0-9._-]+)$/.exec(request.headers.get("authorization")||"");
 if(!match)return send(origin,401,{error:"authentication_required"});
 const jwt=match[1];
 const {data:authData,error:authError}=await db.auth.getUser(jwt);
 const actor=authData?.user?.id||"";
 const claims=claimsOf(jwt);
 if(authError||!actor||claims?.sub!==actor||!claims.session_id||!uuid.test(claims.session_id))
  return send(origin,401,{error:"authentication_required"});
 let input:Record<string,unknown>;
 try{
  const text=await request.text();if(text.length>8000000)throw Error();
  input=JSON.parse(text);if(input?.action!=="edited_2026_publish_snapshot"&&text.length>4096)throw Error();
 }catch{return send(origin,400,{error:"invalid_request"});}
 if(!input||typeof input!=="object"||Array.isArray(input))return send(origin,400,{error:"invalid_request"});
 if(!["domain50_owner","open_court_status","queue","pipeline","level_decision","bulk_verified","hold","basis_review","finalize","referral_quality_queue","referral_quality_resolve","percentile_v13_scope","percentile_v13_review","percentile_v13_preview","percentile_v13_decide","percentile_v13_candidates","percentile_v13_bulk","edited_2026_publish_snapshot","edited_2026_validate_link","edited_2026_stage_link","edited_2026_history","edited_2026_restore_private"].includes(String(input.action||"")))return send(origin,400,{error:"invalid_action"});
 try{
  const {data:account,error:accountError}=await db.from("beagu_admin_accounts")
   .select("role,enabled").eq("user_id",actor).maybeSingle();
  if(accountError)return send(origin,503,{error:"authorization_unavailable"});
  if(!account?.enabled)return send(origin,403,{error:"access_denied"});
  if(claims.aal!=="aal2")return send(origin,403,{error:"mfa_required"});
  const {data:active,error:sessionError}=await db.rpc("beagu_admin_active_mfa_session",
   {p_user:actor,p_session:claims.session_id});
  if(sessionError||active!==true)return send(origin,401,{error:"active_mfa_session_required"});

  if(input.action==="open_court_status"){
   if(account.role!=="owner")return send(origin,403,{error:"owner_required"});
   if(Object.keys(input).some(k=>k!=="action"))return send(origin,400,{error:"invalid_request"});
   let scopeConfigured=false;
   try{
    const p=JSON.parse(Deno.env.get("BEAGU_OPEN_COURT_SCOPE_JSON")||"null");
    scopeConfigured=p?.version==="2.0"&&typeof p.revision==="string"&&/^[A-Za-z0-9._:-]{1,100}$/.test(p.revision);
   }catch{}
   const status=await readOpenCourtStatus(db,{enabled:Deno.env.get("BEAGU_OPEN_COURT_AUTO_ENABLED")==="1",scopeConfigured});
   return send(origin,200,{ok:true,status});
  }
  if(input.action==="queue"){
   const status=typeof input.filter==="string"?input.filter:"all";
   const page=Number(input.page??0);
   if(!["all","quality","technical","question","school","prelaunch","approved","held","single","single_technical","awaiting_basis"].includes(status)||
     !Number.isSafeInteger(page)||page<0||page>500)return send(origin,400,{error:"invalid_filters"});
   const {data,error}=await db.rpc("beagu_2026_admin_review_queue",
     {p_filter:status,p_limit:20,p_offset:page*20});
   if(error||!data){console.error("review_queue_unavailable",error?.code||"unknown");
     return send(origin,503,{error:"review_queue_unavailable"});}
   return send(origin,200,{...data,page,filter:status});
  }
  if(input.action==="pipeline"){
    // The status contains bounded counts only. No school-level details,
    // raw response text, event hashes, or public approval side effects.
    const [pipeline,levelStatus]=await Promise.all([
      db.rpc("beagu_2026_admin_pipeline_status"),
      db.rpc("beagu_2026_level_release_status")
    ]);
    if(pipeline.error||!pipeline.data||levelStatus.error||
       !Array.isArray(levelStatus.data)||levelStatus.data.length!==3){
      console.error("pipeline_status_unavailable",
        pipeline.error?.code||levelStatus.error?.code||"unknown");
      return send(origin,503,{error:"pipeline_status_unavailable"});
    }
    // Waterway diagnostic is optional during a staggered backend rollout.
    // Existing approval gates remain authoritative. Never fabricate missing counts.
    let waterway:unknown=null;
    try {
      const diagnostic=await db.rpc("beagu_2026_waterway_status_v1");
      if(!diagnostic.error&&diagnostic.data?.version===1)waterway=diagnostic.data;
      else console.error("waterway_status_unavailable",diagnostic.error?.code||"invalid_result");
    }catch{console.error("waterway_status_unavailable");}
    return send(origin,200,{status:pipeline.data,levels:levelStatus.data,
      waterway,waterway_status:waterway===null?"UNAVAILABLE":"OK"});
  }
  // Review decisions may only be made by the owner, never a viewer or editor.
  if(account.role!=="owner")return send(origin,403,{error:"owner_required"});
  if(input.action==="domain50_owner"){
    const step=input.step;
    if(!["preview","register","retract"].includes(String(step))||typeof step!=="string"||
       Object.keys(input).some(k=>!["action","step","digest"].includes(k))||
       (step==="preview"?input.digest!==undefined:typeof input.digest!=="string"||!/^[0-9a-f]{64}$/.test(input.digest)))
      return send(origin,400,{error:"invalid_request"});
    const {data,error}=await db.rpc("beagu_domain50_owner",{p_actor:actor,p_session:claims.session_id,
      p_action:step,p_digest:step==="preview"?null:input.digest});
    if(error||!data)return send(origin,409,{error:"domain_review_unavailable"});
    if(data.state==="EMPTY")return send(origin,200,{state:"EMPTY"});
    if(!["READY","PENDING","RETRACTED"].includes(data.state)||!Number.isSafeInteger(data.items)||
      !Number.isSafeInteger(data.schools)||!/^[a-f0-9]{64}$/.test(data.digest))return send(origin,409,{error:"invalid_receipt"});
    return send(origin,200,{state:data.state,items:data.items,schools:data.schools,digest:data.digest});
  }
  if(input.action==="edited_2026_history"){
   const offset=input.offset??0;
   if(typeof offset!=="number"||!Number.isSafeInteger(offset)||offset<0||offset>10000||Object.keys(input).some(k=>!["action","offset"].includes(k)))return send(origin,400,{error:"invalid_page"});
   const args={p_actor:actor,p_session:claims.session_id};
   const [history,selection]=await Promise.all([db.rpc("beagu_2026_edition_archive_history_v1",{...args,p_limit:20,p_offset:offset}),db.rpc("beagu_2026_edition_selection_status_v1",args)]);
   if(history.error||selection.error||!Array.isArray(history.data?.items)||selection.data?.publicationAuthorized!==false)return send(origin,503,{error:"archive_unavailable"});
   return send(origin,200,{ok:true,items:history.data.items,selection:selection.data,publicationAuthorized:false});
  }
  if(input.action==="edited_2026_restore_private"){
   if(input.confirmation!=="RESTORE_PRIVATE_EDITION"||typeof input.edition!=="string"||!/^[a-f0-9]{64}$/.test(input.edition)||typeof input.revision!=="number"||!Number.isSafeInteger(input.revision)||input.revision<0||Object.keys(input).some(k=>!["action","edition","revision","confirmation"].includes(k)))return send(origin,400,{error:"invalid_selection"});
   const {data,error}=await db.rpc("beagu_2026_edition_select_private_v1",{p_actor:actor,p_session:claims.session_id,p_edition:input.edition,p_expected_revision:input.revision});
   if(error||data?.ok!==true||data.publicationAuthorized!==false)return send(origin,409,{error:"selection_failed"});
   return send(origin,200,data);
  }
  if(input.action==="edited_2026_validate_link"||input.action==="edited_2026_stage_link"){
   // The validation branch remains read-only. Staging archives one verified read; never activates public data.
   if(typeof input.link!=="string"||input.link.length>500||
      Object.keys(input).some(k=>!["action","link"].includes(k)))return send(origin,400,{error:"invalid_sheet_link"});
   try{
    const {matrix,metadata}=await readEditedSnapshot(input.link,Deno.env.get("BEAGU_GOOGLE_SHEETS_SERVICE_ACCOUNT_JSON"));
    if(certifiedBasics.version!=="schoolinfo-2026-certified-v1"||certifiedBasics.source_year!==2026||
       certifiedBasics.rows.length!==6277)throw Error("BASICS_SOURCE");
    const basics=new Map(certifiedBasics.rows.map(row=>[String(row[0]),row]));
    const result=validateEditedSnapshot(matrix,metadata,catalog,basics);
    // Compare all school identity fields against the official operating directory, never sheet text alone.
    // Normalize only whitespace around fields; no fuzzy school matching.
    const trim=(v:unknown)=>String(v??"").trim();
    const ids=matrix.slice(1).map(r=>String(r[0]));
    for(let i=0;i<ids.length;i+=150){
      const {data,error}=await db.from("schools").select("school_id,sido_standard,support_office,school_name,establishment,address,status").in("school_id",ids.slice(i,i+150));
      if(error||!data||data.length!==Math.min(150,ids.length-i))throw Error("DIRECTORY_UNAVAILABLE");
      const byId=new Map(data.map(s=>[String(s.school_id),s]));
      for(const r of matrix.slice(i+1,Math.min(i+151,matrix.length))){
       const s=byId.get(String(r[0]));
       if(!s||s.status!=="운영"||[s.sido_standard,s.support_office,s.school_name,s.establishment,s.address].some((v,j)=>trim(v)!==trim(r[j+1])))throw Error("DIRECTORY_MISMATCH");
      }
    }
    if(input.action==="edited_2026_stage_link"){
     const meta=new Map(metadata),name=meta.get("release_name");
     if(typeof name!=="string"||!name.trim()||name.length>100||/[\r\n\t]/.test(name))return send(origin,422,{error:"invalid_release_name",publicationAuthorized:false});
     const {data,error}=await db.rpc("beagu_2026_edition_archive_stage_v1",{p_actor:actor,p_session:claims.session_id,p_source_id:parseEditedSheetUrl(input.link),p_release_name:name,p_matrix:matrix,p_manifest:result});
     if(error||data?.ok!==true||data.publicationAuthorized!==false)return send(origin,409,{error:"archive_failed",publicationAuthorized:false});
     return send(origin,200,{ok:true,...result,archive:data,activation:"BLOCKED_PENDING_SERVER_AND_PRIVACY_CI"});
    }
    return send(origin,200,{ok:true,...result,activation:"BLOCKED_PENDING_SERVER_AND_PRIVACY_CI"});
   }catch(e){
    const reason=e instanceof Error?e.message:"";
    const safe=/^(?:EDITED_SNAPSHOT_[A-Z0-9_]+|GOOGLE_[A-Z0-9_]+|INVALID_SHEET_URL|BASICS_SOURCE|DIRECTORY_UNAVAILABLE|DIRECTORY_MISMATCH)$/.test(reason);
    return send(origin,422,{error:safe?reason:"edited_validation_failed",publicationAuthorized:false});
   }
  }
  if(input.action==="edited_2026_publish_snapshot"){
   if(Object.keys(input).some(k=>!["action","matrix","metadata","national","regional","comparisonReview"].includes(k)))return send(origin,400,{error:"invalid_file"});
   const hasComparison=Object.hasOwn(input,"national")||Object.hasOwn(input,"regional")||Object.hasOwn(input,"comparisonReview");
   if(hasComparison&&input.comparisonReview!=="CONFIRM_REVIEWED_COMPARISONS")return send(origin,400,{error:"comparison_review_required"});
   try{
    if(certifiedBasics.version!=="schoolinfo-2026-certified-v1"||certifiedBasics.source_year!==2026||certifiedBasics.rows.length!==6277)throw Error("BASICS_SOURCE");
    const basics=new Map(certifiedBasics.rows.map(row=>[String(row[0]),row]));
    // Registration date (KST), not a survey-response cutoff. Existing matrix validator stays authoritative.
    const asOf=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
    const comparisons=hasComparison?validateGeography2026(input.matrix,input.national,input.regional):null;
    const data=await registerWithPrivateAggregate({actor,session:claims.session_id,input:{matrix:input.matrix,metadata:input.metadata,catalog,basics,projectEditedSnapshot,isNonAnswer2026,asOf},comparisons,rpc:(name:string,args:Record<string,unknown>)=>db.rpc(name,args)});
    return send(origin,200,{ok:true,schools:data.schools,eligible:data.eligible});
   }catch(e){
    const reason=e instanceof Error?e.message:"";
    return send(origin,422,{error:/^EDITED_SNAPSHOT_[A-Z0-9_]+$/.test(reason)?reason:"edited_validation_failed"});
   }
  }
  // Percentile-only review and decision routes use the existing verified owner MFA.
  if(String(input.action).startsWith("percentile_v13_")){
   const version=typeof input.source_version==="string"?input.source_version:"";
   if(version.length<8||version.length>160)return send(origin,400,{error:"invalid_source_version"});
   let rpc="",args:Record<string,unknown>={p_version:version};
   const note=typeof input.note==="string"?input.note.trim():"";
   if(input.action==="percentile_v13_preview"){rpc="beagu_2026_percentile_v13_preview";}
   else if(input.action==="percentile_v13_bulk"){
    const levels=input.levels;
    if(!Array.isArray(levels)||!["[1]","[2]","[1,2]"].includes(JSON.stringify(levels))||typeof input.preview!=="boolean")return send(origin,400,{error:"invalid_batch"});
    if(!input.preview&&(input.confirmation!=="APPROVE_REVIEWED_PERCENTILES_ONLY"||typeof input.token!=="string"||!/^[a-f0-9]{64}$/.test(input.token)))return send(origin,400,{error:"explicit_batch_confirmation_required"});
    rpc="beagu_2026_percentile_v13_bulk";
    Object.assign(args,{p_levels:levels,p_actor:actor,p_session:claims.session_id,p_preview:input.preview,p_token:input.preview?null:input.token,p_confirmation:input.preview?null:input.confirmation});
   }
   else if(input.action==="percentile_v13_candidates"){
    const offset=input.offset??0;
    if(typeof offset!=="number"||!Number.isInteger(offset)||offset<0||offset>20000)return send(origin,400,{error:"invalid_page"});
    rpc="beagu_2026_percentile_v13_candidates";
    Object.assign(args,{p_offset:offset,p_actor:actor,p_session:claims.session_id});
   }
   else if(input.action==="percentile_v13_scope"){
    if(!["PENDING","INCOMPATIBLE","COMPATIBLE"].includes(String(input.decision))||typeof input.notice_compatible!=="boolean"||typeof input.anonymous_scope_reviewed!=="boolean"||note.length<12||note.length>500||/[<>]/.test(note))
      return send(origin,400,{error:"invalid_scope_review"});
    rpc="beagu_2026_percentile_v13_scope_review";
    Object.assign(args,{p_actor:actor,p_session:claims.session_id,p_decision:input.decision,p_notice_compatible:input.notice_compatible,p_anonymous_scope_reviewed:input.anonymous_scope_reviewed,p_note:note});
   }else{
    const id=input.school_id,n=input.percentile,count=input.valid_observations;
    if(typeof id!=="string"||!/^[A-Z0-9]{7}$/.test(id)||typeof n!=="number"||!Number.isFinite(n)||n<0||n>100||typeof count!=="number"||!Number.isSafeInteger(count)||count<1)return send(origin,400,{error:"invalid_exact_candidate"});
    Object.assign(args,{p_school:id,p_expected_percentile:n,p_expected_observations:count,p_actor:actor,p_session:claims.session_id});
    if(input.action==="percentile_v13_review"){
     const checks=input.checks;
     if(!checks||typeof checks!=="object"||Array.isArray(checks)||note.length<12||note.length>500||/[<>]/.test(note))return send(origin,400,{error:"invalid_school_review"});
     rpc="beagu_2026_percentile_v13_school_review";
     Object.assign(args,{p_checks:checks,p_note:note});
    }else{
     if(![1,2].includes(Number(input.level))||typeof input.level!=="number"||!["APPROVE","REVOKE"].includes(String(input.decision))||input.confirmation!==String(input.decision)+"_PERCENTILE_ONLY")return send(origin,400,{error:"explicit_percentile_decision_required"});
     rpc="beagu_2026_percentile_v13_decide";
     Object.assign(args,{p_level:input.level,p_action:input.decision,p_confirmation:input.confirmation});
    }
   }
   const {data,error}=await db.rpc(rpc,args);
   if(error||!data)return send(origin,409,{error:"percentile_v13_checks_failed"});
   return send(origin,200,data);
  }
  if(input.action==="bulk_verified"){
    const preview=input.preview===true;
    const limit=input.limit===undefined?400:input.limit;
    if(typeof limit!=="number"||!Number.isInteger(limit)||limit<1||limit>400)
      return send(origin,400,{error:"invalid_bulk_limit"});
    if(!preview&&input.confirmation!=="APPROVE_VERIFIED_EXACT_SNAPSHOTS")
      return send(origin,400,{error:"missing_explicit_bulk_confirmation"});
    const {data,error}=await db.rpc("beagu_2026_owner_bulk_verified",{
      p_actor:actor,p_session:claims.session_id,p_preview:preview,p_limit:limit,
      p_confirmation:preview?null:"APPROVE_VERIFIED_EXACT_SNAPSHOTS"
    });
    if(error||!data?.ok){
      console.error("bulk_approval_rejected",error?.code||"unknown");
      return send(origin,409,{error:"bulk_approval_checks_failed"});
    }
    return send(origin,200,data);
  }
  if(input.action==="level_decision"){
    // Tier approval never changes individual school approvals or source records.
    const level=input.level;
    const decision=input.decision;
    if(typeof level!=="number"||!Number.isInteger(level)||level<0||level>2||
      !["APPROVE","REVOKE"].includes(String(decision)))
      return send(origin,400,{error:"invalid_level_decision"});
    const {data,error}=await db.rpc("beagu_2026_set_level_final_approval",{
      p_level:level,p_actor:actor,p_session:claims.session_id,p_action:decision
    });
    if(error||!data?.ok){
      console.error("level_final_decision_refused",error?.code||"unknown");
      return send(origin,409,{error:"level_approval_requires_finalized_schools_and_owner_mfa"});
    }
    return send(origin,200,data);
  }
  if(input.action==="referral_quality_queue"){
    const {data,error}=await db.rpc("beagu_referral_quality_queue");
    if(error||!data)return send(origin,503,{error:"referral_quality_queue_unavailable"});
    return send(origin,200,data);
  }
  if(input.action==="referral_quality_resolve"){
    const hash=typeof input.event_hash==="string"?input.event_hash:"";
    const decision=typeof input.decision==="string"?input.decision:"";
    const reason=typeof input.reason==="string"?input.reason.trim():"";
    if(!/^[a-f0-9]{64}$/.test(hash)||!["APPROVE","REJECT"].includes(decision)||
       reason.length<12||reason.length>500||/[<>]/.test(reason))
      return send(origin,400,{error:"invalid_referral_review"});
    const {data,error}=await db.rpc("beagu_referral_quality_resolve",{
       p_event_hash:hash,p_actor:actor,p_session:claims.session_id,
       p_decision:decision,p_reason:reason});
    if(error)return send(origin,409,{error:"review_denied_or_changed"});
    return send(origin,200,data||{ok:true,decision});
  }
  if(input.action==="finalize"){
    const id=typeof input.school_id==="string"?input.school_id:"";
    const sha=typeof input.payload_sha256==="string"?input.payload_sha256:"";
    const ref=typeof input.notice_source_ref==="string"?input.notice_source_ref.trim():"";
    const digest=typeof input.notice_digest_sha256==="string"?input.notice_digest_sha256:"";
    const when=typeof input.notice_effective_at==="string"?input.notice_effective_at:"";
    const scope=typeof input.publication_scope==="string"?input.publication_scope.trim():"";
    const notes=typeof input.notes==="string"?input.notes.trim():"";
    const type=typeof input.basis_type==="string"?input.basis_type:"";
    const checks=input.review_checks;
    const ev=input.evidence;
    const names=["distinct_respondents_reviewed","personal_data_reviewed","small_sample_reviewed",
      "reidentification_reviewed","prior_data_combination_reviewed"];
    const evidenceNames=["source_scoring","school_identity","duplicate_responses",
      "consent","small_sample","reidentification","prior_data_combination"];
    if(!/^[A-Z0-9]{7}$/.test(id)||!/^[a-f0-9]{64}$/.test(sha)||
      !["EXPLICIT_RESPONDENT_CONSENT","OTHER_DOCUMENTED_LEGAL_BASIS"].includes(type)||
      ref.length<12||ref.length>400||/[<>\r\n]/.test(ref)||
      !/^[a-f0-9]{64}$/.test(digest)||
      !/^20\d\d-\d\d-\d\dT/.test(when)||!Number.isFinite(Date.parse(when))||
      scope.length<20||scope.length>500||/[<>\r\n]/.test(scope)||
      notes.length<12||notes.length>500||/[<>]/.test(notes)||
      !checks||typeof checks!=="object"||Array.isArray(checks)||
      names.some(k=>checks[k]!==true)||
      !ev||typeof ev!=="object"||Array.isArray(ev)||
      evidenceNames.some(k=>typeof ev[k]!=="string"||
        ev[k].trim().length<10||ev[k].length>400||/[<>]/.test(ev[k])))
      return send(origin,400,{error:"final_approval_evidence_incomplete"});
    const {data,error}=await db.rpc("beagu_2026_owner_finalize_one",{
      p_school_id:id,p_expected_sha256:sha,p_actor:actor,p_session:claims.session_id,
      p_basis_type:type,p_notice_ref:ref,p_notice_digest:digest,
      p_notice_effective_at:when,p_scope:scope,p_notes:notes,
      p_review_checks:checks,p_evidence:ev
    });
    if(error){console.error("final_approval_refused",error.code||"unknown");
      return send(origin,409,{error:"final_approval_rejected_or_snapshot_changed"});}
    return send(origin,200,data||{ok:true,school_id:id});
  }
  if(input.action==="basis_review"){
    const id=typeof input.school_id==="string"?input.school_id:"";
    const sha=typeof input.payload_sha256==="string"?input.payload_sha256:"";
    const decision=typeof input.decision==="string"?input.decision:"";
    const type=typeof input.basis_type==="string"&&input.basis_type?input.basis_type:null;
    const ref=typeof input.notice_source_ref==="string"?input.notice_source_ref.trim():"";
    const digest=typeof input.notice_digest_sha256==="string"&&input.notice_digest_sha256?
      input.notice_digest_sha256:null;
    const effective=typeof input.notice_effective_at==="string"&&input.notice_effective_at?
      input.notice_effective_at:null;
    const scope=typeof input.publication_scope==="string"?input.publication_scope.trim():"";
    const notes=typeof input.notes==="string"?input.notes.trim():"";
    const reviewChecks=["distinct_respondents_reviewed","personal_data_reviewed",
      "small_sample_reviewed","reidentification_reviewed","prior_data_combination_reviewed"];
    if(!/^[A-Z0-9]{7}$/.test(id)||!/^[a-f0-9]{64}$/.test(sha)||
       !["PENDING","REJECTED"].includes(decision)||
       (type!==null&&!["EXPLICIT_RESPONDENT_CONSENT","OTHER_DOCUMENTED_LEGAL_BASIS"].includes(type))||
       ref.length>400||scope.length>500||notes.length<12||notes.length>500||
       /[<>\\r\\n]/.test(ref+scope)||/[<>]/.test(notes)||
       (digest!==null&&!/^[a-f0-9]{64}$/.test(digest))||
       (effective!==null&&(!/^20\\d\\d-\\d\\d-\\d\\dT/.test(effective)||!Number.isFinite(Date.parse(effective))))||
       reviewChecks.some(k=>input[k]!==undefined&&typeof input[k]!=="boolean"))
      return send(origin,400,{error:"invalid_basis_review"});
    const params:Record<string,unknown>={
      p_school_id:id,p_expected_sha256:sha,p_actor:actor,
      p_session:claims.session_id,p_decision:decision,p_basis_type:type,
      p_notice_ref:ref||null,p_notice_digest:digest,p_notice_effective_at:effective,
      p_scope:scope||null,p_notes:notes
    };
    for(const key of reviewChecks)params["p_"+key]=input[key]===true;
    const {error}=await db.rpc("beagu_2026_admin_record_basis_review",params);
    if(error){
      console.error("basis_review_write_failed",error.code||"unknown");
      return send(origin,409,{error:"basis_review_failed_or_snapshot_changed"});
    }
    return send(origin,200,{ok:true,school_id:id,decision,publication_approved:false});
  }
  const schoolId=typeof input.school_id==="string"?input.school_id:"";
  const sha=typeof input.payload_sha256==="string"?input.payload_sha256:"";
  const reason=typeof input.reason==="string"?input.reason.trim():"";
  if(!/^[A-Z0-9]{7}$/.test(schoolId)||!/^[a-f0-9]{64}$/.test(sha)||
    reason.length<12||reason.length>500||/[<>]/.test(reason))
   return send(origin,400,{error:"invalid_hold_decision"});
  const {error}=await db.rpc("beagu_2026_admin_hold_result",
   {p_school_id:schoolId,p_expected_sha256:sha,p_actor:actor,p_reason:reason});
  if(error){console.error("review_hold_unavailable",error.code||"unknown");
    return send(origin,409,{error:"hold_failed_or_snapshot_changed"});}
  const {error:auditError}=await db.from("beagu_admin_audit_events").insert({
   actor_user_id:actor,event_type:"admin_2026_review_hold",outcome:"success",
   details:{school_id:schoolId}
  });
  if(auditError){console.error("review_hold_audit_unavailable",auditError.code||"unknown");
    return send(origin,503,{error:"audit_unavailable"});}
  return send(origin,200,{ok:true,school_id:schoolId,decision:"WITHHELD"});
 }catch(error){
  console.error("review_api_unavailable",error instanceof Error?error.name:"unknown");
  return send(origin,503,{error:"review_api_unavailable"});
 }
});
