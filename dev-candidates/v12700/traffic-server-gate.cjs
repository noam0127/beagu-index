/* Server-only isolated candidate. Verified evidence must be created on server, never from client JSON. Fixed completed KST week reduces arbitrary-window differencing; not proof of anonymity. No live caller or DB write. */
'use strict';
function trafficWindow(now){
 if(!(now instanceof Date)||!Number.isFinite(now.getTime()))return null;
 const kst=new Date(now.getTime()+9*3600000);
 const day=new Date(Date.UTC(kst.getUTCFullYear(),kst.getUTCMonth(),kst.getUTCDate()));
 day.setUTCDate(day.getUTCDate()-((day.getUTCDay()+6)%7));
 const end=new Date(day.getTime()-9*3600000);
 return {start:new Date(end.getTime()-7*86400000).toISOString(),end:end.toISOString()};
}
function normalizeTraffic127(raw,window){
 const blocked={contract:"traffic_admin_v12700",status:"unavailable",rows:null};
 const labels=["google_forms","google_docs","google_search","naver_search","daum_search","bing_search","chatgpt","gemini","claude","perplexity","copilot","youtube","indischool","kakao","instagram","facebook","internal","other","unknown","direct"];
 if(!raw||raw.contract!=="aggregate_source_v12700"||raw.complete!==true||raw.start!==window?.start||raw.end!==window?.end||!Array.isArray(raw.rows)||raw.rows.length>labels.length)return blocked;
 const seen=new Set(),rows=[];
 for(const r of raw.rows){
 if(!r||!labels.includes(r.source)||seen.has(r.source)||!Number.isSafeInteger(r.visits)||!Number.isSafeInteger(r.visitors)||r.visitors<1||r.visits<r.visitors)return blocked;
 seen.add(r.source);
 if(r.visitors>=5)rows.push({source:r.source==="direct"?"direct_or_unattributed":r.source,visits:r.visits,visitors:r.visitors});
 }
 return {contract:"traffic_admin_v12700",status:"available",start:window.start,end:window.end,rows,uniqueCountsOverlap:true,submissionConversion:null};
}
async function loadTraffic127({serverEvidence,adminVerified,readAggregate,now}={}){
 const blocked={contract:"traffic_admin_v12700",status:"policy_blocked",rows:null};
 const keys=["noticeMatched","lawfulBasisVerified","retentionVerified","transferReviewed","formsConsentReviewed","ownerApproved","rpcPrivilegesVerified","releaseVerified"];
 if(adminVerified!==true||!serverEvidence||!keys.every(k=>Object.hasOwn(serverEvidence,k)&&serverEvidence[k]===true))return blocked;
 const window=trafficWindow(now);
 if(!window||typeof readAggregate!=="function")return {contract:"traffic_admin_v12700",status:"unavailable",rows:null};
 try{return normalizeTraffic127(await readAggregate(window),window);}catch{return {contract:"traffic_admin_v12700",status:"unavailable",rows:null};}
}
module.exports=Object.freeze({trafficWindow,normalizeTraffic127,loadTraffic127});
