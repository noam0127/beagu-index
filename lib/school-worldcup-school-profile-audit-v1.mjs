// Research-only current-year response-row audit. No school-level record export.
// Only exact current roster candidates, no automatic membership approval.
import { province, schoolTuple } from "./school-worldcup-school-identity-v1.mjs";
import { classifyScaleResponse } from "./school-worldcup-scale-audit-v1.mjs";
const fields=Object.freeze(["oral","unfair","rest","satisfaction","stay"]);
const regions=["경기","서울","부산","경남","인천","경북","대구","충남","전남권(구 전라남도)","전북","충북","강원","대전","광주권(구 광주광역시)","울산","제주","세종","재외한국학교","기타·지역 분류 어려움"];
const identityHeaders=["B01. 학교가 있는 지역을 선택해 주세요.",...regions.map(x=>"B02. 학교의 관할 교육지원청을 선택해 주세요. ("+x+")"),"B03. 학교의 공식 명칭을 입력해 주세요.","B04. 학교 유형을 선택해 주세요."];
const norm=x=>String(x??"").normalize("NFC").trim();
const region=x=>x==="전남권(구 전라남도)"?"전남":x==="광주권(구 광주광역시)"?"광주":province(x);
const knownElementary=new Set(["① 공립초등학교","③ 국립초등학교"]);
// Only accept the observed closed survey option shape within its own branch.
// NFC preserves circled choice numbers; do not strip ordinary leading digits.
function parseSurveyOffice(rp,raw){
 const v=norm(raw);
 if(rp==="세종"&&v==="① 교육지원청 없음(세종)")return "세종";
 const m=v.match(/^[①-⑳㉑-㉟㊱-㊿]\s+([\p{Script=Hangul}]+교육지원청)$/u);
 return m?m[1]:null;
}
// Other school-type labels need source codebook confirmation before inclusion.
function auditSchoolProfiles2026({index,identity,columns}){
 if(typeof index?.currentTupleStatus!=="function"||!Array.isArray(identity?.rows)||!Array.isArray(identity?.header)||JSON.stringify(identity.header.map(norm))!==JSON.stringify(identityHeaders))throw Error("UNVERIFIED_IDENTITY_HEADER");
 if(!columns||fields.some(k=>!Array.isArray(columns[k]?.rows)||typeof columns[k]?.header!=="string"))throw Error("UNVERIFIED_FIELD");
 for(const k of fields)classifyScaleResponse(2026,k,columns[k].header,null);
 const counts={identityRows:identity.rows.length,blankIdentity:0,unverifiedSchoolType:0,invalidOfficeBranch:0,unverifiedOfficeOption:0,invalidRegion:0,linkHeld:0,linkReasons:{},candidateRows:0};
 const groups=new Map();
 for(let i=0;i<identity.rows.length;i++){
  const row=identity.rows[i];if(!Array.isArray(row)||row.length>22)throw Error("INVALID_IDENTITY_ROW");
  const p=norm(row[0]),n=norm(row[20]),type=norm(row[21]);
  if(!row.some(x=>norm(x))){counts.blankIdentity++;continue}
  if(!knownElementary.has(type)){counts.unverifiedSchoolType++;continue}
  const rp=region(p);if(!rp){counts.invalidRegion++;continue}
  const offices=row.slice(1,20).map(norm);
  const chosen=offices.map((v,j)=>v?j:-1).filter(j=>j>=0);
  if(chosen.length!==1||region(regions[chosen[0]])!==rp){counts.invalidOfficeBranch++;continue}
  const o=parseSurveyOffice(rp,offices[chosen[0]]);
  if(!o){counts.unverifiedOfficeOption++;continue}
  const status=index.currentTupleStatus(rp,o,n);
  if(status!=="current_candidate"){counts.linkHeld++;counts.linkReasons[status]=(counts.linkReasons[status]??0)+1;continue}
  const key=schoolTuple(rp,o,n);if(!key)throw Error("INVALID_CANDIDATE");
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(i);counts.candidateRows++;
 }
 const results={};
 for(const k of fields){
  const col=columns[k];let validRows=0,missing=0,other=0,unknown=0,unreturned=0,withData=0,multi=0,unanimous=0,discordant=0,onlyOne=0,positive=0,schoolProportions=0,neutral=0;
  for(const rows of groups.values()){
   const hist=new Map();let n=0,pos=0;
   for(const i of rows){
    if(i>=col.rows.length){unreturned++;continue}
    const row=col.rows[i];if(!Array.isArray(row)||row.length>1)throw Error("INVALID_FIELD_ROW");
    const v=classifyScaleResponse(2026,k,col.header,row[0]);
    if(v==="missing"){missing++;continue}
    if(v==="other"){other++;continue}
    if(v==="unknown"||v==="not_applicable"){unknown++;continue}
    n++;validRows++;if(v==="neutral")neutral++;
    if(v==="agree"||v==="agree_strong"||v==="can_rest"){positive++;pos++}
    hist.set(v,(hist.get(v)??0)+1);
   }
   if(!n)continue;
   withData++;schoolProportions+=pos/n;
   if(n===1)onlyOne++;else{multi++;if(hist.size===1)unanimous++;else discordant++}
  }
  results[k]=Object.freeze({validRows,missing,other,unknown,unreturned,neutral,schoolsWithData:withData,schoolsWithOneRow:onlyOne,schoolsWithMultipleRows:multi,unanimousSchools:unanimous,discordantSchools:discordant,rowPositiveShare:validRows?positive/validRows:null,schoolEqualPositiveShare:withData?schoolProportions/withData:null});
 }
 return Object.freeze({counts:Object.freeze({...counts,linkReasons:Object.freeze(counts.linkReasons),candidateSchools:groups.size,multiRowSchools:[...groups.values()].filter(v=>v.length>1).length}),fields:Object.freeze(results),approved:false,approvedMembership:null,uniqueRespondentsVerified:false});
}
export {auditSchoolProfiles2026,parseSurveyOffice};
