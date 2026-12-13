// Offline audit only: no source row IDs, school tuples, or school assignments returned.
import {province,schoolTuple} from "./school-worldcup-school-identity-v1.mjs";
import {classifyScaleResponse} from "./school-worldcup-scale-audit-v1.mjs";
const regions=["경기","서울","강원","경남","광주","경북","대전","대구","부산","울산","인천","전남","전북","제주","충남","충북"];
const norm=x=>String(x??"").normalize("NFC").trim().replace(/\s+/gu," ");
const header=["소속 지역을 체크해주세요.",...regions.map(x=>"("+x+") 소속 지원청을 선택해 주세요"),"소속 학교를 입력해주세요."];
const features=["oral","unfair","rest","satisfaction"];
const positives={oral:new Set(["pressure","required"]),unfair:new Set(["targeted_assignment"]),rest:new Set(["various_spaces","all_grade_rooms"]),satisfaction:new Set(["satisfied","satisfied_strong"])};
function sameHeader(h){return Array.isArray(h)&&JSON.stringify(h.map(norm))===JSON.stringify(header)}
function sourceIdentity(row){
 if(!Array.isArray(row)||row.length>18)throw Error("INVALID_IDENTITY_ROW");
 if(!row.some(x=>norm(x)))return {status:"blank"};
 const p=province(row[0]),n=norm(row[17]);
 if(!p||!n)return {status:"invalid_region_or_name"};
 const selected=regions.map((_,i)=>norm(row[i+1])).map((v,i)=>v?i:-1).filter(i=>i>=0);
 let o;
 // This source has no separate Sejong office branch. Require explicit Sejong and all other branches empty.
 if(p==="세종"&&!selected.length)o="세종";
 else if(selected.length===1&&regions[selected[0]]===p)o=norm(row[selected[0]+1]);
 else return {status:"invalid_office_branch"};
 return {p,o,n,tuple:schoolTuple(p,o,n)};
}
function auditProfiles2025({index,identity,copy,matching,columns}){
 if(typeof index?.currentTupleStatus!=="function"||!sameHeader(identity?.header)||!sameHeader(copy?.header)||!Array.isArray(identity.rows)||!Array.isArray(copy.rows))throw Error("UNVERIFIED_IDENTITY_SOURCE");
 const expectedMatch=["원본행","school_id","시도","지원청","학교명","매칭상태","동일ID행수","공개상태"];
 if(!Array.isArray(matching?.header)||JSON.stringify(matching.header.map(norm))!==JSON.stringify(expectedMatch)||!Array.isArray(matching.rows))throw Error("UNVERIFIED_MATCH_HEADER");
 if(!columns||features.some(k=>!Array.isArray(columns[k]?.rows)||typeof columns[k]?.header!=="string"))throw Error("UNVERIFIED_FEATURE");
 for(const k of features)classifyScaleResponse(2025,k,columns[k].header,null);
 const counts={rowsRead:identity.rows.length,copyRowsRead:copy.rows.length,sameIdentityRows:0,sourceConflicts:0,status:{},candidateRows:0};
 const groups=new Map();
 for(let i=0;i<identity.rows.length;i++){
  const row=identity.rows[i],backup=copy.rows[i];
  const a=sourceIdentity(row);
  if(!Array.isArray(backup)||JSON.stringify(Array.from({length:18},(_,j)=>norm(row[j])))!==JSON.stringify(Array.from({length:18},(_,j)=>norm(backup[j])))){counts.sourceConflicts++;continue}
  counts.sameIdentityRows++;
  const status=a.status??index.currentTupleStatus(a.p,a.o,a.n);
  counts.status[status]=(counts.status[status]??0)+1;
  if(status!=="current_candidate"||!a.tuple)continue;
  if(!groups.has(a.tuple))groups.set(a.tuple,[]);
  groups.get(a.tuple).push(i);counts.candidateRows++;
 }
 const rowReference={matchedRows:0,invalidReference:0,withinReturnedRaw:0,beyondReturnedRaw:0,tupleAgreement:0,tupleMismatch:0,tupleUnresolved:0,usedForJoin:false};
 for(const row of matching.rows){
  if(!Array.isArray(row)||row[5]!=="MATCHED")continue;
  rowReference.matchedRows++;
  const value=norm(row[0]),number=/^[0-9]+$/.test(value)?Number(value):NaN;
  if(!Number.isSafeInteger(number)||number<2){rowReference.invalidReference++;continue}
  if(number>identity.rows.length+1){rowReference.beyondReturnedRaw++;continue}
  rowReference.withinReturnedRaw++;
  const actual=sourceIdentity(identity.rows[number-2]).tuple,declared=schoolTuple(row[2],row[3],row[4]);
  if(!actual||!declared)rowReference.tupleUnresolved++;
  else if(actual===declared)rowReference.tupleAgreement++;
  else rowReference.tupleMismatch++;
 }
 const support={one:0,two:0,threeToFour:0,fiveToNine:0,tenPlus:0};
 for(const ids of groups.values()){const n=ids.length;support[n===1?"one":n===2?"two":n<=4?"threeToFour":n<=9?"fiveToNine":"tenPlus"]++}
 const results={},coverage=new Map();
 for(const k of features){
  let validRows=0,missing=0,other=0,unknown=0,unreturned=0,schoolsWithData=0,schoolsWithOneRow=0,schoolsWithMultipleRows=0,unanimousSchools=0,discordantSchools=0,positiveRows=0,meanSchoolShare=0;
  for(const [school,ids] of groups){
   const cats=new Set();let n=0,pos=0;
   for(const i of ids){
    if(i>=columns[k].rows.length){unreturned++;continue}
    const row=columns[k].rows[i];if(!Array.isArray(row)||row.length>1)throw Error("INVALID_FEATURE_ROW");
    const v=classifyScaleResponse(2025,k,columns[k].header,row[0]);
    if(v==="missing"){missing++;continue}if(v==="other"){other++;continue}
    if(v==="unknown"||v==="not_applicable"){unknown++;continue}
    n++;validRows++;cats.add(v);if(positives[k].has(v)){pos++;positiveRows++}
   }
   if(!n)continue;
   schoolsWithData++;coverage.set(school,(coverage.get(school)??0)+1);meanSchoolShare+=pos/n;
   if(n===1)schoolsWithOneRow++;else{schoolsWithMultipleRows++;if(cats.size===1)unanimousSchools++;else discordantSchools++}
  }
  results[k]=Object.freeze({validRows,missing,other,unknown,unreturned,schoolsWithData,schoolsWithOneRow,schoolsWithMultipleRows,unanimousSchools,discordantSchools,selectedRowShare:validRows?positiveRows/validRows:null,selectedSchoolEqualShare:schoolsWithData?meanSchoolShare/schoolsWithData:null});
 }
 const featureCoverage=[0,0,0,0,0];for(const school of groups.keys())featureCoverage[coverage.get(school)??0]++;
 return Object.freeze({counts:Object.freeze({...counts,status:Object.freeze(counts.status),candidateSchools:groups.size}),rowReference:Object.freeze(rowReference),support:Object.freeze(support),featureCoverage:Object.freeze(featureCoverage),fields:Object.freeze(results),approved:false,approvedMembership:null,crossYearScore:null,uniqueRespondentsVerified:false});
}
export {auditProfiles2025};
