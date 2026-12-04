/* Isolated R3/R5 display contract. Accept only trusted aggregate server output, never raw events. The threshold is provisional; suppression alone does not ensure anonymity or prevent differencing. Not wired to admin dashboard. */
'use strict';
function trafficSummary(input){
 const allowed=new Set(["google_forms","google_docs","google_search","naver_search","daum_search","bing_search","chatgpt","gemini","claude","perplexity","copilot","youtube","indischool","kakao","instagram","facebook","internal","other","unknown","direct"]);
 if(!input||input.contract!=="aggregate_source_v12700"||input.complete!==true||!Array.isArray(input.rows)||input.rows.length>allowed.size)return {status:"unavailable",rows:null};
 const seen=new Set(),rows=[];
 for(const r of input.rows){
  if(!r||!allowed.has(r.source)||seen.has(r.source)||!Number.isSafeInteger(r.visits)||!Number.isSafeInteger(r.visitors)||r.visitors<0||r.visits<r.visitors||r.visits<0)return {status:"unavailable",rows:null};
  seen.add(r.source);
  rows.push({source:r.source==="direct"?"direct_or_unattributed":r.source,visits:r.visitors>=5?r.visits:null,visitors:r.visitors>=5?r.visitors:null});
 }
 return {status:"available",rows,uniqueCountsOverlap:true,missingSourceMeansUnknown:true,submissionConversion:null};
}
module.exports=Object.freeze({trafficSummary});
