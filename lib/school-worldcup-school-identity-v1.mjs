// Offline research only. No membership or public eligibility decisions.
// Source columns must be verified by the caller. Do not publish input rows.
const groups=Object.freeze({
 서울:["서울","서울시","서울특별시"],부산:["부산","부산시","부산광역시"],대구:["대구","대구시","대구광역시"],인천:["인천","인천시","인천광역시"],광주:["광주","광주시","광주광역시"],대전:["대전","대전시","대전광역시"],울산:["울산","울산시","울산광역시"],세종:["세종","세종시","세종특별자치시"],경기:["경기","경기도"],강원:["강원","강원도","강원특별자치도"],충북:["충북","충청북도"],충남:["충남","충청남도"],전북:["전북","전라북도","전북특별자치도"],전남:["전남","전라남도"],경북:["경북","경상북도"],경남:["경남","경상남도"],제주:["제주","제주도","제주특별자치도"]
});
const clean=x=>String(x??"").normalize("NFKC").trim();
const compact=x=>clean(x).replace(/\s+/gu,"");
const codeOk=x=>/^[A-Z][0-9]{9}$/.test(x);
const idOk=x=>/^[A-Z0-9]{7}$/.test(x);
const elementary=n=>/초등학교$|초$/u.test(n);
const schoolName=x=>compact(x).replace(/초등학교$/u,"초");
function province(x){
 const p=compact(x);
 // Explicitly tagged source values only, no inference from an untagged merged authority.
 if(p==="전남광주통합특별시교육청(광주)")return "광주";
 if(p==="전남광주통합특별시교육청(전남)")return "전남";
 const short=p.replace(/교육청$/u,"");
 for(const [k,aliases] of Object.entries(groups))if(aliases.includes(short))return k;
 return null;
}
function office(p,x){
 let v=compact(x);
 if(!p||!v||!Object.hasOwn(groups,p))return null;
 const own=groups[p];
 if(p==="세종"&&own.some(a=>v===a||v===a+"교육청"||v===a+"교육지원청"))return "세종";
 v=v.replace(/교육지원청$/u,"").replace(/교육청$/u,"");
 // Reject conflicting merged-authority prefixes before removing any prefix.
 if(v.startsWith("전남광주통합특별시")){
  if(p==="광주"&&!v.startsWith("전남광주통합특별시광주"))return null;
  if(p==="전남"&&v.startsWith("전남광주통합특별시광주"))return null;
  if(p!=="광주"&&p!=="전남")return null;
 }
 if(own.includes(v)&&!(p==="제주"&&v==="제주시"))return null;
 const pref=own.slice(1);
 if(p==="광주")pref.push("전남광주통합특별시광주");
 if(p==="전남")pref.push("전남광주통합특별시");
 // Remove only a full, confirmed province prefix for that province; never
 // remove arbitrary short place names (e.g. 제주시 versus 제주).
 for(const a of pref.sort((a,b)=>b.length-a.length))if(v.startsWith(a)&&v.length>a.length){v=v.slice(a.length);break}
 // An office ending in bare province or another province prefix is unresolved.
 if(!v||v==="null"||v==="교육부")return null;
 for(const [other,aliases] of Object.entries(groups))if(other!==p&&aliases.slice(1).some(a=>v.startsWith(a)))return null;
 return v;
}
function schoolTuple(p,o,n){const a=province(p),b=office(a,o),c=schoolName(n);return a&&b&&c&&elementary(c)?JSON.stringify([a,b,c]):null}
function provinceName(p,n){const a=province(p),b=schoolName(n);return a&&b&&elementary(b)?JSON.stringify([a,b]):null}
function add(m,k,v){if(!k)return;if(!m.has(k))m.set(k,new Set());m.get(k).add(v)}
const collisions=m=>[...m.values()].filter(x=>x.size>1).length;
function buildSchoolIdentityIndex(rosterRows,mappingRows){
 const roster=new Map(),conflict=new Set(),conflictTuples=new Set();
 let validRows=0,duplicateCodeRows=0,conflictingCodeRows=0;
 for(const row of rosterRows){const [code,n,p,o,region,kind,branch,closed,suspended]=row.map(clean);
  if(!codeOk(code)||!n)continue;validRows++;
  const rec={code,n,p,o,branch,closed,suspended};
  if(roster.has(code)){duplicateCodeRows++;if(JSON.stringify(roster.get(code))!==JSON.stringify(rec)){conflict.add(code);conflictingCodeRows++;for(const x of [roster.get(code),rec]){const k=schoolTuple(x.p,x.o,x.n);if(k)conflictTuples.add(k)}}}
  else roster.set(code,rec);
 }
 const full=new Map(),within=new Map(),national=new Map(),allFull=new Map();
 let inactive=0,unknownStatus=0,nonElementary=0,missingLocation=0,active=0;
 for(const a of roster.values()){
  if(conflict.has(a.code))continue;
  add(allFull,schoolTuple(a.p,a.o,a.n),a.code);
  if(a.closed==="Y"||a.suspended==="Y"){inactive++;continue}
  if(a.closed!=="N"||a.suspended!=="N"){unknownStatus++;continue}
  if(!elementary(a.n)){nonElementary++;continue}
  active++;add(national,schoolName(a.n),a.code);add(within,provinceName(a.p,a.n),a.code);
  const k=schoolTuple(a.p,a.o,a.n);if(!k){missingLocation++;continue}add(full,k,a.code);
 }
 const op=new Map(),rev=new Map(),unapproved=new Set();let mapValid=0,unknownRoster=0,unrecognizedRuleRows=0;const ruleCounts={EXACT:0,ADDRESS:0,NATIONAL:0};
 for(const row of mappingRows){const [id,code,rule]=row.map(clean);
  if(!idOk(id)||!codeOk(code))continue;mapValid++;
  if(!Object.hasOwn(ruleCounts,rule)){unrecognizedRuleRows++;unapproved.add(id)}
  else ruleCounts[rule]++;
  add(op,id,code);add(rev,code,id);if(!roster.has(code))unknownRoster++;
 }
 const stats=Object.freeze({validRows,uniqueCodes:roster.size,duplicateCodeRows,conflictingCodeRows,activeElementaryNamed:active,inactive,unknownStatus,nonElementary,missingLocation,nationalNameCollisions:collisions(national),provinceNameCollisions:collisions(within),fullTupleCollisions:collisions(full),mappingValidRows:mapValid,uniqueOperationalIds:op.size,unknownRoster,ambiguousOperationalIds:collisions(op),ambiguousPublicCodes:collisions(rev),unrecognizedRuleRows,ruleCounts:Object.freeze(ruleCounts)});
 function auditHistorical(rows){
  const out={rowsRead:rows.length,elementaryNamedRows:0,uniqueTuples:0,exactCurrentCandidate:0,ambiguousFull:0,provinceOnlyCandidate:0,ambiguousProvince:0,unmatched:0,missingLocation:0,inactiveOrCompeting:0,conflictingIdentity:0};
  const seen=new Set();
  for(const row of rows){const [p,o,n]=row.map(clean);if(!elementary(n??""))continue;out.elementaryNamedRows++;
   const k=schoolTuple(p,o,n);if(!k){out.missingLocation++;continue}if(seen.has(k))continue;seen.add(k);out.uniqueTuples++;
   const f=full.get(k),w=within.get(provinceName(p,n)),all=allFull.get(k);
   if(conflictTuples.has(k))out.conflictingIdentity++;
   else if(f?.size>1)out.ambiguousFull++;
   else if(f?.size===1&&all?.size===1)out.exactCurrentCandidate++;
   else if(all?.size)out.inactiveOrCompeting++;
   else if(w?.size===1)out.provinceOnlyCandidate++;else if(w?.size>1)out.ambiguousProvince++;else out.unmatched++;
  }
  return Object.freeze(out);
 }
 function auditMapped(rows,{requireMatchedStatus=false}={}){
  const out={rowsRead:rows.length,idRows:0,distinctIds:0,codeAndTupleAgree:0,tupleDisagreement:0,missingOperationalMapping:0,ambiguousCode:0,missingOrInactiveRoster:0,unacceptedStatus:0,unverifiedMappingRule:0};
  const grouped=new Map();
  for(const row of rows){const [id,p,o,n,status]=row.map(clean);if(!idOk(id)||!n)continue;out.idRows++;
   if(requireMatchedStatus&&status!=="MATCHED"){out.unacceptedStatus++;continue}add(grouped,id,schoolTuple(p,o,n)??"MISSING");
  }
  out.distinctIds=grouped.size;
  for(const [id,ks] of grouped){const cs=op.get(id);if(!cs){out.missingOperationalMapping++;continue}
   if(cs.size!==1||rev.get([...cs][0])?.size!==1){out.ambiguousCode++;continue}
   if(unapproved.has(id)){out.unverifiedMappingRule++;continue}
   const a=roster.get([...cs][0]);if(!a||conflict.has(a.code)||a.closed!=="N"||a.suspended!=="N"||!elementary(a.n)){out.missingOrInactiveRoster++;continue}
   const k=schoolTuple(a.p,a.o,a.n);if(k&&ks.size===1&&ks.has(k))out.codeAndTupleAgree++;else out.tupleDisagreement++;
  }
  return Object.freeze(out);
 }
 // Exact current candidate only. This is not a historical/response approval.
 function currentTupleStatus(p,o,n){
  const k=schoolTuple(p,o,n);
  if(!k)return "invalid_tuple";
  if(conflictTuples.has(k))return "conflicting_identity";
  const f=full.get(k),all=allFull.get(k);
  if(f?.size>1)return "ambiguous_tuple";
  if(f?.size!==1||all?.size!==1)return all?.size?"inactive_or_competing":"unmatched_tuple";
  const code=[...f][0],ids=rev.get(code),id=ids?.size===1?[...ids][0]:null;
  if(!id)return ids?.size?"ambiguous_code":"missing_mapping";
  if(op.get(id)?.size!==1||unapproved.has(id))return "unverified_mapping";
  if(roster.get(code)?.branch!=="N")return "branch_or_unknown";
  return "current_candidate";
 }
 // Never return the index or a school identifier. Historical candidates require
 // year-specific official code and rename/closure provenance before linking.
 return Object.freeze({stats,auditHistorical,auditMapped,currentTupleStatus,approvedMembership:null});
}
export { province, office, schoolTuple, buildSchoolIdentityIndex };
