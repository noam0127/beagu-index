// Offline research. Exact current tuples are not verified historical identities.
import {province,schoolTuple} from "./school-worldcup-school-identity-v1.mjs";
import {parseSurveyOffice} from "./school-worldcup-school-profile-audit-v1.mjs";
import {scanContext} from "./school-worldcup-qualitative-context-v1.mjs";
import {assertQualitativeHeader} from "./school-worldcup-research-v1.mjs";
const norm=x=>String(x??"").normalize("NFC").trim().replace(/\s+/gu," ");
const oldRegions=["경기","서울","강원","경남","광주","경북","대전","대구","부산","울산","인천","전남","전북","제주","충남","충북"];
const curRegions=["경기","서울","부산","경남","인천","경북","대구","충남","전남권(구 전라남도)","전북","충북","강원","대전","광주권(구 광주광역시)","울산","제주","세종","재외한국학교","기타·지역 분류 어려움"];
const curRegion=x=>x===curRegions[8]?"전남":x===curRegions[13]?"광주":province(x);
const currentHeader=["B01. 학교가 있는 지역을 선택해 주세요.",...curRegions.map(x=>"B02. 학교의 관할 교육지원청을 선택해 주세요. ("+x+")"),"B03. 학교의 공식 명칭을 입력해 주세요.","B04. 학교 유형을 선택해 주세요."];
const oldHeader=["소속 지역을 체크해주세요.",...oldRegions.map(x=>"("+x+") 소속 지원청을 선택해 주세요"),"소속 학교를 입력해주세요."];
const header23=["소속 지역을 체크해주세요. (가나다순)","소속 학교를 입력해주세요."];
const width={2023:17,2024:33,2025:69};
function currentKey(index,row){
 if(!Array.isArray(row)||row.length>22)throw Error("INVALID_CURRENT_ROW");
 const p=curRegion(norm(row[0])),n=norm(row[20]),type=norm(row[21]);
 const selected=curRegions.map((_,i)=>norm(row[i+1])?i:-1).filter(i=>i>=0);
 if(!p||!n||!["① 공립초등학교","③ 국립초등학교"].includes(type)||selected.length!==1||curRegion(curRegions[selected[0]])!==p)return null;
 const o=parseSurveyOffice(p,row[selected[0]+1]);
 return o&&index.currentTupleStatus(p,o,n)==="current_candidate"?schoolTuple(p,o,n):null;
}
function historicalKey(index,year,row){
 const p=province(row[0]),n=norm(row[year===2023?1:17]);
 if(!p||!n)return {status:"invalid_region_or_name",key:null};
 if(year===2023)return {status:"historical_office_missing",key:null};
 const selected=oldRegions.map((_,i)=>norm(row[i+1])?i:-1).filter(i=>i>=0);
 const o=p==="세종"&&!selected.length?"세종":selected.length===1&&oldRegions[selected[0]]===p?norm(row[selected[0]+1]):null;
 if(!o)return {status:"invalid_office_branch",key:null};
 const status=index.currentTupleStatus(p,o,n);
 return {status,key:status==="current_candidate"?schoolTuple(p,o,n):null};
}
function collectHistorical({index,current,historical}){
 if(typeof index?.currentTupleStatus!=="function"||!Array.isArray(current?.header)||JSON.stringify(current.header.map(norm))!==JSON.stringify(currentHeader)||!Array.isArray(current.rows)||!current.revision||current.firstRow!==2||current.expectedRows!==current.rows.length)throw Error("UNVERIFIED_CURRENT_SOURCE");
 if(!Array.isArray(historical)||historical.length!==3||new Set(historical.map(x=>x.year)).size!==3||historical.some(x=>!Object.hasOwn(width,x.year)))throw Error("UNVERIFIED_HISTORICAL_SOURCES");
 const currentKeys=new Set();let currentHeldRows=0;
 for(const row of current.rows){const key=currentKey(index,row);if(key)currentKeys.add(key);else currentHeldRows++}
 const groups=new Map(),years={};
 for(const t of historical){
  const {year,header,last,revision,spans}=t,w=width[year],h=year===2023?header23:oldHeader;
  if(!Array.isArray(header)||header.length!==w||JSON.stringify(header.slice(0,h.length).map(norm))!==JSON.stringify(h)||!revision||!Number.isSafeInteger(last)||last<2||!Array.isArray(spans))throw Error("UNVERIFIED_HISTORICAL_HEADER");
  assertQualitativeHeader(year,header[w-1]);
  let prior=1,returned=0,unread=0,unreturned=0,comments=0,matchedRows=0,linkedRows=0;
  const reasons={},commentSchools=new Set(),linked=new Set(),codes=new Set();
  for(const {lo,hi,rows,sourceRevision} of spans){
   if(!Number.isSafeInteger(lo)||!Number.isSafeInteger(hi)||lo<=prior||hi<lo||hi>last)throw Error("INVALID_HISTORICAL_RANGE");
   unread+=lo-prior-1;prior=hi;
   if(rows===null){unread+=hi-lo+1;continue}
   if(sourceRevision!==revision||!Array.isArray(rows)||rows.length>hi-lo+1)throw Error("UNVERIFIED_HISTORICAL_RANGE");
   returned+=rows.length;unreturned+=hi-lo+1-rows.length;
   for(const row of rows){
    if(!Array.isArray(row)||row.length>w)throw Error("INVALID_HISTORICAL_ROW");
    if(!norm(row[w-1]))continue;
    const a=scanContext({year,kind:"additional",header:header[w-1],first:2,last:2,ranges:[{lo:2,hi:2,rows:[[row[w-1]]]}]});
    if(!a.comments)continue;comments++;
    const id=historicalKey(index,year,row);reasons[id.status]=(reasons[id.status]??0)+1;
    if(!id.key)continue;commentSchools.add(id.key);
    if(!currentKeys.has(id.key))continue;linked.add(id.key);linkedRows++;
    if(!groups.has(id.key))groups.set(id.key,new Map());
    const g=groups.get(id.key);if(!g.has(year))g.set(year,{codes:new Set(),clean:new Set()});
    const e=g.get(year);if(a.matchedComments)matchedRows++;
    for(const [code,v] of Object.entries(a.codeCounts))if(v.matched){e.codes.add(code);codes.add(code);if(v.unflagged)e.clean.add(code)}
   }
  }
  unread+=last-prior;
  years[year]=Object.freeze({returned,unread,unreturned,comments,heldComments:comments-linkedRows,exactCurrentTupleCommentSchools:commentSchools.size,overlap2026CommentSchools:linked.size,overlap2026CommentRows:linkedRows,matchedRowsInOverlap:matchedRows,distinctCodesInOverlap:codes.size,reasons:Object.freeze(reasons)});
 }
 let both=0,any=0,clean=0;const repeated=new Set(),repeatedClean=new Set();
 for(const g of groups.values()){
  const a=g.get(2024),b=g.get(2025);if(!a||!b)continue;both++;
  const common=[...a.codes].filter(k=>b.codes.has(k));if(common.length){any++;common.forEach(k=>repeated.add(k))}
  const c=[...a.clean].filter(k=>b.clean.has(k));if(c.length){clean++;c.forEach(k=>repeatedClean.add(k))}
 }
 const report=Object.freeze({currentCandidateSchools:currentKeys.size,currentHeldRows,years:Object.freeze(years),currentSchoolsWithHistoricalComment:groups.size,overlapBothHistoricalYears:both,overlapBothYearsWithRepeatedCode:any,overlapBothYearsWithRepeatedUnflaggedCode:clean,distinctRepeatedCodes:repeated.size,distinctRepeatedUnflaggedCodes:repeatedClean.size,historicalIdentityVerified:false,currentSchoolFactsVerified:false,usedForTypeAssignment:false,approvedMembership:null,approvedTradeoffs:null,status:"historical_review_only"});
 // Narrow lookup for offline callers which already possess a current candidate tuple.
 // Do not return school keys or expose the source map.
 const lookup=key=>{
  if(!currentKeys.has(key))throw Error("UNVERIFIED_CURRENT_TUPLE");
  const g=groups.get(key);
  return Object.freeze(Object.fromEntries([2024,2025].map(y=>{
   const e=g?.get(y);
   return [y,e?Object.freeze({codes:Object.freeze([...e.codes]),clean:Object.freeze([...e.clean])}):null];
  })));
 };
 return Object.freeze({report,lookup});
}
function auditHistoricalQualitative(args){return collectHistorical(args).report}
export {auditHistoricalQualitative,collectHistorical};
