/* Isolated server-only candidate. Do not import into GitHub Pages or accept proof/token from a browser. Proof must be constructed from verified server-side evidence; caller supplies bounded abort signal. No persistence or logging. */
'use strict';
const required=["privacyNoticeMatched","lawfulBasisReviewed","retentionVerified","transferReviewed","providerTermsReviewed","ownerApproved","adminMfaVerified","propertyVerified","readOnlyCredentialVerified"];
function policyReady(proof){return !!proof&&required.every(k=>Object.hasOwn(proof,k)&&proof[k]===true);}
function keywordRequest(startDate,endDate){
 const day=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
 if(!day(startDate)||!day(endDate)||startDate>endDate||(Date.parse(endDate)-Date.parse(startDate))/86400000>30)throw Error("invalid_range");
 return {startDate,endDate,dimensions:["query"],type:"web",dataState:"final",rowLimit:250,startRow:0};
}
function restrictKeywords(payload){
 if(!payload||typeof payload!=="object"||Array.isArray(payload)||payload.error||!Array.isArray(payload.rows??[])||(payload.rows??[]).length>250)return null;
 const rows=[],seen=new Set();
 // Only explicitly approved non-personal generic topic strings are shown.
 const topics=new Set(["배구지수","초등교사 전보","초등학교 교직문화","초등학교 근무환경","교사 업무 부담","교사 근무지 선택","교직문화","교사 전보","초등교사","baeguindex"]);
 for(const x of payload.rows??[]){
  if(!x||!Array.isArray(x.keys)||x.keys.length!==1||typeof x.keys[0]!=="string"||!Number.isSafeInteger(x.clicks)||!Number.isSafeInteger(x.impressions)||x.clicks<0||x.impressions<x.clicks||!Number.isFinite(x.position)||x.position<0)return null;
  const k=x.keys[0].trim().toLowerCase();
  if(!topics.has(k)||x.clicks<5)continue;
  if(seen.has(k))return null;seen.add(k);
  rows.push({keyword:k,clicks:x.clicks,impressions:x.impressions,ctr:x.impressions?x.clicks/x.impressions:null,position:x.position});
 }
 return rows.sort((a,b)=>b.clicks-a.clicks||a.keyword.localeCompare(b.keyword,"ko")).slice(0,30);
}
async function readGoogleKeywords({proof,accessToken,startDate,endDate,transport,signal}={}){
 const unavailable=(status)=>({status,rows:null,source:"google_search_console"});
 if(!policyReady(proof))return unavailable("policy_blocked");
 if(typeof accessToken!=="string"||!accessToken||/[\r\n]/.test(accessToken)||typeof transport!=="function"||!signal)return unavailable("not_connected");
 let body;try{body=keywordRequest(startDate,endDate);}catch{return unavailable("invalid_range");}
 const endpoint="https://www.googleapis.com/webmasters/v3/sites/"+encodeURIComponent("sc-domain:baeguindex.com")+"/searchAnalytics/query";
 try{
 const response=await transport(endpoint,{method:"POST",redirect:"error",cache:"no-store",headers:{"Authorization":"Bearer "+accessToken,"Content-Type":"application/json"},body:JSON.stringify(body),signal});
 if(!response||!response.ok)return unavailable("provider_unavailable");
 const rows=restrictKeywords(await response.json());
 if(!rows)return unavailable("invalid_provider_response");
 return {status:"available",source:"google_search_console",startDate,endDate,dateBasis:"America/Los_Angeles",finalOnly:true,restrictedTopics:true,rows};
 }catch{return unavailable("provider_unavailable");}
}
module.exports=Object.freeze({policyReady,keywordRequest,restrictKeywords,readGoogleKeywords});
