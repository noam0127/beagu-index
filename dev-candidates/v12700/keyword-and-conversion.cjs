/* v1.27.00 isolated R4/R5 candidate. No OAuth token, network calls, storage, raw visitor terms or public output. Only use with a verified provider response inside an approved admin server. Basic PII screening is not a guarantee of anonymity. */
'use strict';
function searchConsoleRequest(startDate,endDate){
 const valid=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
 if(!valid(startDate)||!valid(endDate)||startDate>endDate)throw Error("invalid search date");
 return {startDate,endDate,dimensions:["query"],type:"web",dataState:"final",rowLimit:250,startRow:0};
}
function normalizeGoogleKeywords(payload){
 if(!payload||typeof payload!=="object"||Array.isArray(payload))return {status:"unavailable",rows:[],limited:true};
 const input=payload.rows===undefined?[]:payload.rows;
 if(!Array.isArray(input)||input.length>250||payload.error)return {status:"unavailable",rows:[],limited:true};
 const rows=[],seen=new Set();
 for(const x of input){
  if(!x||!Array.isArray(x.keys)||x.keys.length!==1||typeof x.keys[0]!=="string"||!Number.isSafeInteger(x.clicks)||x.clicks<0||!Number.isSafeInteger(x.impressions)||x.impressions<0||x.clicks>x.impressions||typeof x.position!=="number"||!Number.isFinite(x.position)||x.position<0)return {status:"unavailable",rows:[],limited:true};
  const term=x.keys[0].trim();
  if(!term||term.length>160||/[\u0000-\u001f\u007f]|https?:\/\/|@|\b\d{3}[- ]?\d{3,4}[- ]?\d{4}\b|\b\d{6}[- ]?\d{7}\b/i.test(term)||x.clicks<2)continue;
  if(seen.has(term))return {status:"unavailable",rows:[],limited:true};
  seen.add(term);
  rows.push({keyword:term,clicks:x.clicks,impressions:x.impressions,ctr:x.impressions?x.clicks/x.impressions:null,position:x.position});
 }
 rows.sort((a,b)=>b.clicks-a.clicks||b.impressions-a.impressions||a.keyword.localeCompare(b.keyword,"ko"));
 return {status:"available",rows:rows.slice(0,30),limited:true};
}
function cohortConversion(input){
 if(!input||input.contract!=="verified_same_cohort_v1"||input.samePeriod!==true||input.samePopulation!==true||input.submissionsVerified!==true||!Number.isSafeInteger(input.eligible)||!Number.isSafeInteger(input.converted)||input.eligible<=0||input.converted<0||input.converted>input.eligible)return {status:"unavailable",rate:null};
 return {status:"available",rate:input.converted/input.eligible};
}
module.exports=Object.freeze({searchConsoleRequest,normalizeGoogleKeywords,cohortConversion});
