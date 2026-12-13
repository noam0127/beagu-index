// Offline matched-school pilot; aggregate results only, no approved assignments.
import {province,schoolTuple} from "./school-worldcup-school-identity-v1.mjs";
import {parseSurveyOffice} from "./school-worldcup-school-profile-audit-v1.mjs";
import {culturePilotHeader,score,diagnostics} from "./school-worldcup-cluster-pilot-v1.mjs";
import {facilityScore,weighted} from "./school-worldcup-environment-pilot-v1.mjs";
import {decodeWorkload} from "./school-worldcup-workload-bounds-v1.mjs";
import {runHierarchy} from "./school-worldcup-hierarchy-v1.mjs";
import {collectHistorical} from "./school-worldcup-historical-qualitative-v1.mjs";
import {assertEvidenceHeader,newEvidence,observeEvidence} from "./school-worldcup-type-evidence-v1.mjs";
const norm=x=>String(x??"").normalize("NFC").trim().replace(/\s+/gu," ");
const regions=["경기","서울","부산","경남","인천","경북","대구","충남","전남권(구 전라남도)","전북","충북","강원","대전","광주권(구 광주광역시)","울산","제주","세종","재외한국학교","기타·지역 분류 어려움"];
const region=x=>x===regions[8]?"전남":x===regions[13]?"광주":province(x);
const facilityHeaders={
0:"Q38. 근무 중 업무에서 벗어나 잠시 쉴 수 있습니까?",
8:"Q41. 학교가 제공하는 개인 업무용 물품은 어떻습니까? [② 듀얼 모니터 환경]",
11:"Q42. 학교의 교직원 공간·복지시설 이용 현황은 어떻습니까? [① 교사 휴게실]",
12:"Q42. 학교의 교직원 공간·복지시설 이용 현황은 어떻습니까? [② 학년 연구실]",
14:"Q42. 학교의 교직원 공간·복지시설 이용 현황은 어떻습니까? [④ 교직원 화장실]",
15:"Q42. 학교의 교직원 공간·복지시설 이용 현황은 어떻습니까? [⑤ 탕비 공간]",
16:"Q42. 학교의 교직원 공간·복지시설 이용 현황은 어떻습니까? [⑥ 학습준비물실]",
27:"Q44. 냉난방과 화장실 온수 사용은 어떻습니까?"};
const positions=Object.keys(facilityHeaders).map(Number),domains=[[0,3,4],[1,2],[5,6,7,8],[9,10]];
const workHeaders=["Q23. 담임교사인 본인의 주당 정규 수업 시수는 얼마입니까?","Q24. 담임교사인 본인이 한 달에 작성하는 공문은 몇 건입니까?"];
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
function workloadThreshold(field,header,value){
 const t=field==="lessons"?22:field==="documents"?6:null;if(t===null)throw Error("UNVERIFIED_WORKLOAD");
 const a=decodeWorkload(2026,field,header,value);if(a.status!=="interval")return null;
 const [lo,hi]=a.interval;return lo>=t?1:hi<t?0:null;
}
function runMultidimensionalPilot({index,tables,ks=[4,8,16,32,64]}){
 const [c,p,f]=[tables?.culture,tables?.practice,tables?.facilities];
 if(typeof index?.currentTupleStatus!=="function"||[c,p,f].some(t=>!Array.isArray(t?.header)||!Array.isArray(t.rows)||t.firstRow!==2||!t.revision||!Number.isSafeInteger(t.expectedRows)||t.expectedRows<t.rows.length)||[p,f].some(t=>t.revision!==c.revision||t.rows.length!==c.rows.length||t.expectedRows!==c.expectedRows))throw Error("UNVERIFIED_ALIGNMENT");
 if(JSON.stringify(c.header.map(norm))!==JSON.stringify(culturePilotHeader)||positions.some(i=>norm(f.header[i])!==facilityHeaders[i])||norm(p.header[24])!==workHeaders[0]||norm(p.header[25])!==workHeaders[1])throw Error("UNVERIFIED_HEADER");
 for(let j=0;j<11;j++)if(norm(c.header[23+j])!==norm(p.header[j]))throw Error("UNVERIFIED_OVERLAP");
 const q=tables?.responses;
 if(q){
  assertEvidenceHeader(q.header);
  if(!Array.isArray(q.rows)||q.firstRow!==2||q.revision!==c.revision||q.expectedRows!==c.expectedRows||q.rows.length!==c.rows.length)throw Error("UNVERIFIED_EVIDENCE_ALIGNMENT");
  for(let j=0;j<p.header.length;j++)if(norm(p.header[j])!==norm(q.header[j]))throw Error("EVIDENCE_HEADER_MISMATCH");
  for(let j=0;j<f.header.length;j++)if(norm(f.header[j])!==norm(q.header[51+j]))throw Error("EVIDENCE_HEADER_MISMATCH");
 }
 const groups=new Map();let candidateRows=0,heldRows=0,pairedWorkRows=0;
 const add=(g,i,v)=>{if(v!==null){g.sum[i]+=v;g.n[i]++}};
 for(let i=0;i<c.rows.length;i++){
  const a=c.rows[i],b=p.rows[i],d=f.rows[i];if(!Array.isArray(a)||!Array.isArray(b)||!Array.isArray(d)||a.length>34)throw Error("INVALID_ROW");
  for(let j=0;j<11;j++)if(norm(a[23+j])!==norm(b[j]))throw Error("OVERLAP_MISMATCH");
  if(q){const row=q.rows[i];if(!Array.isArray(row)||row.length>111)throw Error("INVALID_EVIDENCE_ROW");for(let j=0;j<p.header.length;j++)if(norm(b[j])!==norm(row[j]))throw Error("EVIDENCE_OVERLAP_MISMATCH");for(let j=0;j<f.header.length;j++)if(norm(d[j])!==norm(row[51+j]))throw Error("EVIDENCE_OVERLAP_MISMATCH")}
  const r=region(norm(a[0])),n=norm(a[20]),type=norm(a[21]),selected=regions.map((_,j)=>norm(a[j+1])?j:-1).filter(j=>j>=0);
  if(!r||!n||!["① 공립초등학교","③ 국립초등학교"].includes(type)||selected.length!==1||region(regions[selected[0]])!==r){heldRows++;continue}
  const o=parseSurveyOffice(r,a[selected[0]+1]);if(!o||index.currentTupleStatus(r,o,n)!=="current_candidate"){heldRows++;continue}
  const key=schoolTuple(r,o,n);if(!key){heldRows++;continue}
  if(!groups.has(key))groups.set(key,{sum:Array(21).fill(0),n:Array(21).fill(0),paired:0,...(q?{evidence:newEvidence()}:{})});
  const g=groups.get(key);candidateRows++;if(q)observeEvidence(g.evidence,q.rows[i],q.header);
  for(let j=0;j<11;j++)add(g,j,score(j,a[23+j]));
  positions.forEach((pos,j)=>add(g,11+j,facilityScore(pos,d[pos])));
  const lessons=workloadThreshold("lessons",p.header[24],b[24]),docs=workloadThreshold("documents",p.header[25],b[25]);
  if(lessons!==null&&docs!==null){add(g,19,lessons);add(g,20,docs);g.paired++;pairedWorkRows++}
 }
 const historical=tables?.historical;
 if(historical&&!q)throw Error("CURRENT_QUALITATIVE_REQUIRED");
 const history=historical?collectHistorical({index,current:{header:c.header.slice(0,22),rows:c.rows.map(r=>r.slice(0,22)),firstRow:c.firstRow,expectedRows:c.expectedRows,revision:c.revision},historical}):null;
 const ordered=[...groups.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0);
 const coverage={culture:0,facility:0,pairedWork:0,all:0,twoRowsPerItem:0},eligible=[];
 for(const [key,g] of ordered){
  const hasC=g.n.slice(0,11).every(n=>n>0),hasF=g.n.slice(11,19).every(n=>n>0),hasW=g.paired>0;
  if(hasC)coverage.culture++;if(hasF)coverage.facility++;if(hasW)coverage.pairedWork++;
  if(!hasC||!hasF||!hasW)continue;coverage.all++;
  const multi=g.n.every(n=>n>=2);if(multi)coverage.twoRowsPerItem++;
  const a=g.sum.map((s,j)=>s/g.n[j]),culture=domains.map(ids=>mean(ids.map(j=>a[j]))),facility=[a[11],a[12],mean(a.slice(13,18)),a[18]],workload=a.slice(19);
  eligible.push({culture,facility,workload,multi,...(q?{evidence:g.evidence}:{}),...(history?{historical:history.lookup(key)}:{})});
 }
 const compare=rows=>{
  const variants={culture:rows.map(x=>x.culture),cultureFacility:rows.map(x=>weighted([x.culture,x.facility])),cultureWorkload:rows.map(x=>weighted([x.culture,x.workload])),cultureFacilityWorkload:rows.map(x=>weighted([x.culture,x.facility,x.workload]))};
  return Object.freeze(Object.fromEntries(Object.entries(variants).map(([k,x])=>[k,x.length?diagnostics(x,ks):ks.map(k=>({k,status:"insufficient_profiles"}))])));
 };
 return Object.freeze({rowsRead:c.rows.length,candidateRows,heldRows,candidateSchools:groups.size,pairedWorkRows,coverage:Object.freeze(coverage),matchedSample:compare(eligible),twoRowSensitivity:compare(eligible.filter(x=>x.multi)),hierarchy:runHierarchy(eligible),hierarchyTwoRows:runHierarchy(eligible.filter(x=>x.multi)),sameSampleAcrossVariants:true,workloadThresholds:Object.freeze({lessons:22,documents:6}),uniqueRespondentsVerified:false,qualitativeUsed:false,descriptionEvidenceReviewed:!!q,historicalDescriptionReviewed:!!history,approved:false,approvedMembership:null,approvedTradeoffs:null});
}
export {workloadThreshold,runMultidimensionalPilot};
