/* R7 isolated admin transport candidate; not imported, not deployed. DB must enforce owner MFA and atomic decision persistence. */
export async function reviewAggregateCandidate({actor,session,request,rpc}={}){
 const fail=()=>({ok:false,publicationEnabled:false});
 const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
 // actor/session must originate from the existing server-side admin authentication.
 // No browser route may import this review-only adapter before explicit approval.
 if(!uuid(actor)||!uuid(session)||typeof rpc!=='function'||!obj(request))return fail();
 const {operation:op,edition}=request;
 if(!['inspect','approve','revoke'].includes(op)||typeof edition!=='string'||!/^2026:[1-9]\d*:[1-9]\d*$/.test(edition))return fail();
 const keys=op==='inspect'?['operation','edition']:op==='revoke'?['operation','edition','expectedRevision','reason']:['operation','edition','expectedRevision','expectedDigest','reason','allowedTypes','consentReviewed','smallCellReviewed','differencingReviewed'];
 if(Object.keys(request).length!==keys.length||!keys.every(k=>Object.hasOwn(request,k)))return fail();
 if(op!=='inspect'&&(!Number.isSafeInteger(request.expectedRevision)||request.expectedRevision<0||request.expectedRevision>1000||typeof request.reason!=='string'||request.reason.trim().length<12||request.reason.trim().length>500||/[<>]/.test(request.reason)))return fail();
 if(op==='approve'&&(!/^[a-f0-9]{64}$/.test(request.expectedDigest||'')||!obj(request.allowedTypes)||!Object.keys(request.allowedTypes).length||!['consentReviewed','smallCellReviewed','differencingReviewed'].every(k=>request[k]===true)))return fail();
 try{
  const p_private={...request,action:'mbti_aggregate_review_v12801'};
  if(JSON.stringify(p_private).length>60000)return fail();
  const {data,error}=await rpc('beagu_2026_edited_publish_mbti_r6f',{p_actor:actor,p_session:session,p_rows:null,p_comparisons:null,p_draft:null,p_private});
  if(error||!obj(data)||data.ok!==true||data.edition!==edition||data.publicationEnabled!==false||!Number.isSafeInteger(data.revision)||data.revision<0)return fail();
  if(op==='inspect'){
   if(!['PENDING','APPROVED','REVOKED'].includes(data.decision)||typeof data.contentDigest!=='string'||!/^[a-f0-9]{64}$/.test(data.contentDigest))return fail();
   return {ok:true,edition,revision:data.revision,decision:data.decision,contentDigest:data.contentDigest,publicationEnabled:false};
  }
  if(data.revision!==request.expectedRevision+1||data.decision!==(op==='approve'?'APPROVED':'REVOKED'))return fail();
  return {ok:true,edition,revision:data.revision,decision:data.decision,publicationEnabled:false};
 }catch(_){return fail();}
}
