// Offline exploratory research. No cluster identities, individual vectors, or approved card contents.
import {province,schoolTuple} from "./school-worldcup-school-identity-v1.mjs";
import {parseSurveyOffice} from "./school-worldcup-school-profile-audit-v1.mjs";
import {concreteEvidenceFields,decodeConcreteEvidence,auditConcreteEvidence} from "./school-worldcup-concrete-evidence-v1.mjs";
import {culturePilotHeader,fit,nearest,shuffled,rng,score} from "./school-worldcup-cluster-pilot-v1.mjs";
import {tradeoffVocabulary} from "./school-worldcup-tradeoffs-v1.mjs";
import {runMarkerStability} from "./school-worldcup-marker-stability-v1.mjs";
const exact=Object.freeze(["studyroom_massage_chair","studyroom_ice_dispenser","studyroom_coffee_machine","ample_parking","individual_dual_monitor","usable_teacher_restroom","toilet_hot_water","teacher_cctv_management","complaint_first_response_team"]);
const partial=Object.freeze({
 student_separation_support:["student_separation_support","Q30 담당자 분리 지원은 보호의 모든 조건을 입증하지 않음"],
 inperson_leave_report:["inperson_leave_report","연가와 조퇴의 합성 문항, 보고 대상 직책 미분리"],
 leave_without_inperson_report:["inperson_leave_report","연가·조퇴 합성 문항의 비동의만으로 조퇴 보고 불필요 확정 금지"],
 vacation_duty_rotation:["nonvoluntary_vacation_rotation","비희망 배정에 한정된 지표"],
 voluntary_vacation_attendance:["nonvoluntary_vacation_rotation","비희망 배정 부재가 방학 전체 근무의 자율성을 입증하지 않음"],
 no_toilet_hot_water:["toilet_hot_water","온수 미선택과 사용 불가를 구분"],
 teacher_toner_purchase:["teacher_printer_management","프린터 관리와 토너 구매는 다름"],
 rest_space:["actual_rest_access","실제 휴식과 충분한 물리적 공간은 다름"],
 student_separation_gap:["student_separation_support","지원 미선택은 모든 지원체계 부족의 증거 아님"],
 student_guidance_alone:["student_separation_support","수업 중 분리 대응과 전체 학생지도 상황은 다름"]
});
function evidenceRegistry(){
 const fields=new Set(concreteEvidenceFields.map(x=>x.code)),rows=[];
 for(const [side,codes] of Object.entries(tradeoffVocabulary))for(const code of Object.keys(codes)){
  let item={code,side,level:"additional_evidence_needed",indicator:null};
  if(exact.includes(code))item={...item,level:"direct_question_candidate",indicator:code};
  else if(Object.hasOwn(partial,code))item={...item,level:"partial_question_only",indicator:partial[code][0]};
  if(item.indicator&&!fields.has(item.indicator))throw Error("UNKNOWN_EVIDENCE_FIELD");
  rows.push(Object.freeze(item));
 }
 if(new Set(rows.map(x=>x.code)).size!==rows.length)throw Error("DUPLICATE_TRADEOFF");
 return Object.freeze(rows);
}
const regions=["경기","서울","부산","경남","인천","경북","대구","충남","전남권(구 전라남도)","전북","충북","강원","대전","광주권(구 광주광역시)","울산","제주","세종","재외한국학교","기타·지역 분류 어려움"];
const norm=x=>String(x??"").normalize("NFC").trim().replace(/\s+/gu," ");
const region=x=>x===regions[8]?"전남":x===regions[13]?"광주":province(x);
const domains=[[0,3,4],[1,2],[5,6,7,8],[9,10]];
const markers=concreteEvidenceFields.filter(x=>x.code!=="inperson_leave_report"); // Q02 used in clustering
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
function markerStatus(g,code,min){
 const x=g.e[code];if(!x||x.selected&&x.not_selected||x.selected+x.not_selected<min)return null;
 return x.selected?1:0;
}
function assessContrast(train,test){
 for(const q of [train,test])if(!Number.isSafeInteger(q.n)||!Number.isSafeInteger(q.outN)||!Number.isSafeInteger(q.y)||!Number.isSafeInteger(q.outY)||q.n<0||q.outN<0||q.y<0||q.outY<0||q.y>q.n||q.outY>q.outN)throw Error("INVALID_CONTRAST");
 // Descriptive screening only, not significance or approval. Explicit temporary criteria.
 if(train.n<15||test.n<15||train.outN<30||test.outN<30)return "insufficient";
 const a=train.y/train.n-train.outY/train.outN,b=test.y/test.n-test.outY/test.outN;
 return Math.abs(a)>=.15&&Math.abs(b)>=.15&&Math.sign(a)===Math.sign(b)?"replicated_gap":"not_replicated";
}
function summarizeMarker(groups,labels,trainIds,testIds,min,k){
 const results={};
 for(const d of markers){let eligible=0,replicated=0;
  for(let c=0;c<k;c++){
   const cells=ids=>{const q={n:0,y:0,outN:0,outY:0};for(const i of ids){const v=markerStatus(groups[i],d.code,min);if(v===null)continue;if(labels[i]===c){q.n++;q.y+=v}else{q.outN++;q.outY+=v}}return q};
   const status=assessContrast(cells(trainIds),cells(testIds));if(status!=="insufficient")eligible++;if(status==="replicated_gap")replicated++;
  }
  results[d.code]=Object.freeze({eligibleContrasts:eligible,replicatedContrasts:replicated});
 }
 return Object.freeze(results);
}
function runMarkerAudit({index,tables}){
 const t=[tables?.culture,tables?.practice,tables?.facilities];
 if(typeof index?.currentTupleStatus!=="function"||t.some(x=>!Array.isArray(x?.header)||!Array.isArray(x.rows)||x.firstRow!==2||!x.revision||!Number.isSafeInteger(x.expectedRows)||x.expectedRows<x.rows.length)||t.some(x=>x.revision!==t[0].revision||x.expectedRows!==t[0].expectedRows||x.rows.length!==t[0].rows.length))throw Error("UNVERIFIED_ALIGNMENT");
 if(JSON.stringify(t[0].header.map(norm))!==JSON.stringify(culturePilotHeader))throw Error("UNVERIFIED_CULTURE_HEADER");
 auditConcreteEvidence(tables);
 // Verify the 11 overlapping culture columns against practice; no row-name guessing.
 for(let i=0;i<11;i++)if(norm(t[0].header[23+i])!==norm(t[1].header[i]))throw Error("UNVERIFIED_OVERLAP");
 const groups=new Map();let heldRows=0,candidateRows=0;
 for(let i=0;i<t[0].rows.length;i++){
  const a=t[0].rows[i],b=t[1].rows[i],f=t[2].rows[i];
  if(!Array.isArray(a)||!Array.isArray(b)||!Array.isArray(f)||a.length>34)throw Error("INVALID_ROW");
  for(let j=0;j<11;j++)if(norm(a[23+j])!==norm(b[j]))throw Error("OVERLAP_MISMATCH");
  const p=region(norm(a[0])),n=norm(a[20]),type=norm(a[21]);const branches=regions.map((_,j)=>norm(a[j+1])).map((v,j)=>v?j:-1).filter(j=>j>=0);
  if(!p||!n||!["① 공립초등학교","③ 국립초등학교"].includes(type)||branches.length!==1||region(regions[branches[0]])!==p){heldRows++;continue}
  const o=parseSurveyOffice(p,a[branches[0]+1]);if(!o||index.currentTupleStatus(p,o,n)!=="current_candidate"){heldRows++;continue}
  const key=schoolTuple(p,o,n);if(!key){heldRows++;continue}
  if(!groups.has(key))groups.set(key,{sum:Array(11).fill(0),n:Array(11).fill(0),e:Object.fromEntries(markers.map(d=>[d.code,{selected:0,not_selected:0}]))});
  const g=groups.get(key);candidateRows++;
  for(let j=0;j<11;j++){const v=score(j,a[23+j]);if(v!==null){g.sum[j]+=v;g.n[j]++}}
  for(const d of markers){const v=decodeConcreteEvidence(d.code,(d.table==="practice"?b:f)[d.offset]);if(v==="selected"||v==="not_selected")g.e[d.code][v]++}
 }
 const registry=evidenceRegistry(),counts=Object.fromEntries(["direct_question_candidate","partial_question_only","additional_evidence_needed"].map(x=>[x,registry.filter(y=>y.level===x).length]));
 const usable=[...groups.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([,g])=>g).filter(g=>g.n.every(n=>n>0));
 const base={rowsRead:t[0].rows.length,heldRows,candidateRows,candidateSchools:groups.size,cultureCompleteSchools:usable.length,registryCounts:Object.freeze(counts),markersScreened:markers.length,approvedMembership:null,approvedTradeoffs:null,uniqueRespondentsVerified:false};
 if(usable.length<80)return Object.freeze({...base,status:"insufficient_profiles"});
 const xs=usable.map(g=>{const x=g.sum.map((s,i)=>s/g.n[i]);return domains.map(ids=>mean(ids.map(i=>x[i])))});
 const profiles=usable.map((g,i)=>({vector:xs[i],evidence:g.e}));
 const codes=markers.map(d=>d.code);
 const repeatedSplitOneRow=runMarkerStability(profiles,codes,1);
 const repeatedSplitTwoRows=runMarkerStability(profiles.filter((_,i)=>usable[i].n.every(n=>n>=2)),codes,2);
 const order=shuffled(xs.length,rng(1601)),trainIds=order.slice(0,Math.floor(xs.length*.7)),testIds=order.slice(trainIds.length),train=trainIds.map(i=>xs[i]),k=4;
 let best=null;
 for(const seed of [11,37,71,101]){const c=fit(train,k,seed);if(!c)continue;const cost=train.reduce((s,x)=>{const a=c[nearest(x,c)];return s+x.reduce((q,v,i)=>q+(v-a[i])**2,0)},0);if(!best||cost<best.cost)best={c,cost}}
 if(!best)return Object.freeze({...base,status:"no_converged_fit"});
 const labels=xs.map(x=>nearest(x,best.c));
 const a=summarizeMarker(usable,labels,trainIds,testIds,1,k),b=summarizeMarker(usable,labels,trainIds,testIds,2,k);
 const summary=x=>Object.freeze({eligibleContrasts:Object.values(x).reduce((s,v)=>s+v.eligibleContrasts,0),replicatedContrasts:Object.values(x).reduce((s,v)=>s+v.replicatedContrasts,0),markersWithReplicatedGap:Object.keys(x).filter(k=>x[k].replicatedContrasts>0),directCandidatesWithReplicatedGap:exact.filter(k=>x[k]?.replicatedContrasts>0)});
 return Object.freeze({...base,status:"exploratory",trainSchools:trainIds.length,testSchools:testIds.length,oneRowSupport:summary(a),twoRowSupport:summary(b),repeatedSplitOneRow,repeatedSplitTwoRows,noOutcomeUsed:true});
}
export {evidenceRegistry,assessContrast,runMarkerAudit};
