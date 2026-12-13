// Offline year-specific workload threshold bounds. Not a common score or pooled sample.
// Legacy codebook interpretation for 2023 is provisional contemporaneous evidence.
import {decodeLegacy} from "./school-worldcup-legacy-profile-v1.mjs";
import {classifyScaleResponse} from "./school-worldcup-scale-audit-v1.mjs";
const lessonLegacy=[[0,15],[16,17],[18,19],[20,21],[22,23],[24,Infinity]];
const documentLegacy=[[0,0],[1,2],[3,4],[5,6],[7,8],[9,Infinity]];
const ranges={
 2025:{
  lessons:{le19:[0,19],eq20:[20,20],eq21:[21,21],eq22:[22,22],ge23:[23,Infinity]},
  documents:{lt1:[0,0],eq1:[1,1],"2to3":[2,3],"4to5":[4,5],ge6:[6,Infinity]}
 },
 2026:{
  lessons:{le19:[0,19],"20to21":[20,21],eq22:[22,22],ge23:[23,Infinity]},
  documents:{lt1:[0,0],"1to2":[1,2],"3to5":[3,5],ge6:[6,Infinity]}
 }
};
const thresholds=Object.freeze({lessons:Object.freeze([20,22,23]),documents:Object.freeze([3,6])});
const construct={
 2023:{lessons:"reported_homeroom_weekly_average",documents:"reported_homeroom_monthly_average"},
 2024:{lessons:"reported_upper_grade_homeroom_weekly_average",documents:"reported_homeroom_monthly_average"},
 2025:{lessons:"reported_homeroom_weekly_average",documents:"reported_homeroom_monthly_average"},
 2026:{lessons:"own_regular_homeroom_weekly_lessons",documents:"own_homeroom_monthly_documents"}
};
function decodeWorkload(year,field,header,value){
 if(!Object.hasOwn(construct,year)||!Object.hasOwn(thresholds,field))throw Error("UNVERIFIED_WORKLOAD");
 if(year===2023||year===2024){
  const x=decodeLegacy(year,field,header,value);
  return x.status==="code"?{status:"interval",interval:(field==="lessons"?lessonLegacy:documentLegacy)[x.code-1]}:{status:x.status};
 }
 const c=classifyScaleResponse(year,field,header,value);
 const m=ranges[year][field];
 return Object.hasOwn(m,c)?{status:"interval",interval:m[c]}:{status:c};
}
function thresholdBounds(counts){
 const {atLeast,below,straddles}=counts;
 if(![atLeast,below,straddles].every(x=>Number.isSafeInteger(x)&&x>=0))throw Error("INVALID_COUNTS");
 const n=atLeast+below+straddles;if(!Number.isSafeInteger(n))throw Error("INVALID_COUNTS");
 return Object.freeze({atLeast,below,straddles,valid:n,lowerShare:n?atLeast/n:null,upperShare:n?(atLeast+straddles)/n:null,pointIdentified:n>0&&straddles===0});
}
function auditWorkload({year,field,header,first,last,spans}){
 decodeWorkload(year,field,header,null);
 if(!Number.isSafeInteger(first)||first<2||!Number.isSafeInteger(last)||last<first||!Array.isArray(spans))throw Error("INVALID_RANGE");
 const results=Object.fromEntries(thresholds[field].map(t=>[t,{atLeast:0,below:0,straddles:0}]));
 let prior=first-1,returned=0,unread=0,unreturned=0,valid=0;
 const status={missing:0,other:0,unknown:0,not_applicable:0};
 for(const {lo,hi,rows} of spans){
  if(!Number.isSafeInteger(lo)||!Number.isSafeInteger(hi)||lo<=prior||lo<first||hi<lo||hi>last)throw Error("INVALID_RANGE");
  unread+=lo-prior-1;prior=hi;
  if(rows===null){unread+=hi-lo+1;continue}
  if(!Array.isArray(rows)||rows.length>hi-lo+1)throw Error("INVALID_ROWS");
  returned+=rows.length;unreturned+=hi-lo+1-rows.length;
  for(const row of rows){
   if(!Array.isArray(row)||row.length>1)throw Error("INVALID_ROW");
   const x=decodeWorkload(year,field,header,row[0]);
   if(x.status!=="interval"){if(!Object.hasOwn(status,x.status))throw Error("INVALID_STATUS");status[x.status]++;continue}
   valid++;
   for(const t of thresholds[field]){
    const b=results[t], [lo,hi]=x.interval;
    if(lo>=t)b.atLeast++;else if(hi<t)b.below++;else b.straddles++;
   }
  }
 }
 unread+=last-prior;
 return Object.freeze({year,field,construct:construct[year][field],legacyEvidence:year===2023?"contemporaneous_announcement_provisional":year===2024?"documented_codebook":null,gridRows:last-first+1,returned,unread,unreturned,valid,...status,bounds:Object.freeze(Object.fromEntries(Object.entries(results).map(([k,v])=>[k,thresholdBounds(v)]))),rowUnit:"submission_not_independent_teacher",measurementEquivalent:false,pooled:false,approved:false,approvedMembership:null,crossYearScore:null});
}
export {decodeWorkload,thresholdBounds,auditWorkload};
