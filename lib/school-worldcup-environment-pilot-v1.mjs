// Research-only matched-sample environment sensitivity pilot. No identities or assignments returned.
import {province,schoolTuple,buildSchoolIdentityIndex} from "./school-worldcup-school-identity-v1.mjs";
import {parseSurveyOffice} from "./school-worldcup-school-profile-audit-v1.mjs";
import {diagnostics} from "./school-worldcup-cluster-pilot-v1.mjs";
const regions=["경기","서울","부산","경남","인천","경북","대구","충남","전남권(구 전라남도)","전북","충북","강원","대전","광주권(구 광주광역시)","울산","제주","세종","재외한국학교","기타·지역 분류 어려움"];
const cultureHeader=["B01. 학교가 있는 지역을 선택해 주세요.",...regions.map(x=>"B02. 학교의 관할 교육지원청을 선택해 주세요. ("+x+")"),"B03. 학교의 공식 명칭을 입력해 주세요.","B04. 학교 유형을 선택해 주세요.","B05. 다른 시도교육청 소속 학교에서 근무한 경험이 있습니까?","Q01. 교직원 친목·체육·회식에 참여하지 않겠다는 선택이 자연스럽게 받아들여진다.","Q02. 연가·조퇴를 사용할 때 관리자에게 직접 찾아가 보고해야 한다.","Q03. 병가 사용 시 정해진 복무 절차 외의 허락을 받거나 사용 자제를 요구받는다.","Q04. 관리자나 다수와 다른 의견을 말하면 불이익이나 관계상의 압박이 걱정된다.","Q05. 수업·평가·학급 운영에서 전문적 판단보다 기존 관행을 따르도록 요구받는다.","Q06. 업무·보직 배정 기준이 구성원에게 공유되어 있다.","Q07. 업무·보직 배정 기준이 사람에 따라 달라지지 않고 일관되게 적용된다.","Q08. 신규·전입·저연차라는 이유만으로 특정 업무(학년·교과 교육과정 계획 포함)를 우선 맡긴다.","Q09. 업무 배정이나 학교 운영 결정에 이의를 제기하면 조정·재검토를 받을 수 있다.","Q10. 심각한 학부모 민원·갈등이 생기면 관리자 등 학교 차원에서 함께 대응한다.","Q11. 교사 혼자 감당하기 어려운 학생지도 문제가 생기면 관리자 등이 함께 대응한다."];
const facilityHeaders={
 0:"Q38. 근무 중 업무에서 벗어나 잠시 쉴 수 있습니까?",
 8:"Q41. 학교가 제공하는 개인 업무용 물품은 어떻습니까? [② 듀얼 모니터 환경]",
 11:"Q42. 학교의 교직원 공간·복지시설 이용 현황은 어떻습니까? [① 교사 휴게실]",
 12:"Q42. 학교의 교직원 공간·복지시설 이용 현황은 어떻습니까? [② 학년 연구실]",
 14:"Q42. 학교의 교직원 공간·복지시설 이용 현황은 어떻습니까? [④ 교직원 화장실]",
 15:"Q42. 학교의 교직원 공간·복지시설 이용 현황은 어떻습니까? [⑤ 탕비 공간]",
 16:"Q42. 학교의 교직원 공간·복지시설 이용 현황은 어떻습니까? [⑥ 학습준비물실]",
 27:"Q44. 냉난방과 화장실 온수 사용은 어떻습니까?"
};
const rosterHeader=["공시코드","학교명","시도교육청","교육지원청","지역","설립구분","분교","폐교","휴교","교원총계"];
const positions=Object.keys(facilityHeaders).map(Number);
const norm=x=>String(x??"").normalize("NFC").trim().replace(/\s+/gu," ");
const region=x=>x===regions[8]?"전남":x===regions[13]?"광주":province(x);
const ordinal=new Map([["① 전혀 그렇지 않다",0],["② 그렇지 않다",.25],["③ 보통이다",.5],["④ 그렇다",.75],["⑤ 매우 그렇다",1]]);
const reverse=new Set([1,2,3,4,7]),domains=[[0,3,4],[1,2],[5,6,7,8],[9,10]];
const mean=x=>x.reduce((a,b)=>a+b,0)/x.length;
const rest=new Map([["① 필요할 때 잠시 쉴 수 있다",1],["② 공간은 있지만 업무 때문에 쉬기 어렵다",0],["③ 업무 여유는 있지만 쉴 공간이 부족하다",0],["④ 업무와 공간 문제로 쉬기 어렵다",0],["⑤ 다른 이유로 쉬기 어렵다",0]]);
const equipment=new Map([["① 개인별로 제공",1],["② 공동으로 제공",0],["③ 제공하지 않음",0]]);
const space=new Map([["① 전용 공간으로 이용 가능",1],["② 다른 용도와 함께 쓰지만 이용 가능",1],["③ 공간은 있으나 이용하기 어려움",0],["④ 공간 없음",0]]);
const services=new Set(["① 냉방","② 난방","③ 온수"]);
function facilityScore(j,raw){
 const v=norm(raw);if(j===0)return rest.get(v)??null;if(j===8)return equipment.get(v)??null;
 if(j===27){const a=v.split(",").map(norm);return a.length&&new Set(a).size===a.length&&a.every(x=>services.has(x))?a.length/3:null}
 return positions.includes(j)?space.get(v)??null:null;
}
function midrank(values){
 const sorted=values.map((x,i)=>[x,i]).sort((a,b)=>a[0]-b[0]);const result=Array(values.length);
 for(let i=0;i<sorted.length;){let j=i+1;while(j<sorted.length&&sorted[j][0]===sorted[i][0])j++;const v=values.length===1?.5:(i+j-1)/2/(values.length-1);for(let k=i;k<j;k++)result[sorted[k][1]]=v;i=j}
 return result;
}
function same(a,b){return Array.isArray(a)&&JSON.stringify(a.map(norm))===JSON.stringify(b)}
function weighted(blocks){return blocks.flatMap(b=>b.map(x=>x/Math.sqrt(b.length*blocks.length)))}
function runEnvironmentPilot({roster,mapping,teacherStatus,culture,facility,ks=[4,8,16,32,64]}){
 if(!same(roster?.header,rosterHeader)||!same(teacherStatus?.header,["공시교원자료상태"])||!same(mapping?.header,["운영학교ID","학교알리미코드","매칭규칙"])||!same(culture?.header,cultureHeader)||!Array.isArray(facility?.header)||positions.some(j=>norm(facility.header[j])!==facilityHeaders[j]))throw Error("UNVERIFIED_HEADER");
 if([roster,mapping,teacherStatus,culture,facility].some(t=>!Array.isArray(t.rows))||roster.rows.length!==teacherStatus.rows.length||culture.rows.length!==facility.rows.length)throw Error("UNALIGNED_RANGES");
 const index=buildSchoolIdentityIndex(roster.rows,mapping.rows),sizes=new Map(),conflicts=new Set(),groups=new Map();
 for(let i=0;i<roster.rows.length;i++){
  const a=roster.rows[i],s=teacherStatus.rows[i];if(!Array.isArray(a)||!Array.isArray(s))throw Error("INVALID_ROSTER_ROW");
  const key=schoolTuple(a[2],a[3],a[1]),raw=norm(a[9]);
  if(!key||index.currentTupleStatus(a[2],a[3],a[1])!=="current_candidate")continue;
  if(sizes.has(key)||conflicts.has(key)){conflicts.add(key);sizes.delete(key);continue}
  if(norm(s[0])==="MATCHED"&&/^[1-9][0-9]*$/u.test(raw)&&Number.isSafeInteger(Number(raw)))sizes.set(key,Number(raw));
 }
 let candidateRows=0,heldRows=0,missingCultureCells=0,missingFacilityCells=0;
 for(let i=0;i<culture.rows.length;i++){
  const row=culture.rows[i],f=facility.rows[i];if(!Array.isArray(row)||row.length>34||!Array.isArray(f)||f.length>28)throw Error("INVALID_SURVEY_ROW");
  const p=region(norm(row[0])),n=norm(row[20]),type=norm(row[21]);const branches=regions.map((_,j)=>norm(row[j+1])).map((v,j)=>v?j:-1).filter(j=>j>=0);
  if(!p||!n||!["① 공립초등학교","③ 국립초등학교"].includes(type)||branches.length!==1||region(regions[branches[0]])!==p){heldRows++;continue}
  const o=parseSurveyOffice(p,row[branches[0]+1]);if(!o||index.currentTupleStatus(p,o,n)!=="current_candidate"){heldRows++;continue}
  const key=schoolTuple(p,o,n);if(!groups.has(key))groups.set(key,{p,cSum:Array(11).fill(0),cN:Array(11).fill(0),fSum:Array(8).fill(0),fN:Array(8).fill(0)});
  const g=groups.get(key);candidateRows++;
  for(let j=0;j<11;j++){let v=ordinal.get(norm(row[23+j]));if(v===undefined){missingCultureCells++;continue}if(reverse.has(j))v=1-v;g.cSum[j]+=v;g.cN[j]++}
  positions.forEach((j,k)=>{const v=facilityScore(j,f[j]);if(v===null){missingFacilityCells++;return}g.fSum[k]+=v;g.fN[k]++});
 }
 const eligible=[],regionCoverage=new Map();let cultureComplete=0,facilityComplete=0,sizeComplete=0,bothComplete=0;
 for(const [key,g] of groups){
  if(!regionCoverage.has(g.p))regionCoverage.set(g.p,{candidate:0,complete:0});regionCoverage.get(g.p).candidate++;
  if(g.cN.some(n=>!n))continue;cultureComplete++;
  const hasF=g.fN.every(n=>n>0),hasS=sizes.has(key);if(hasF)facilityComplete++;if(hasS)sizeComplete++;if(!hasF||!hasS)continue;
  bothComplete++;regionCoverage.get(g.p).complete++;
  const c=g.cSum.map((s,j)=>s/g.cN[j]),f=g.fSum.map((s,j)=>s/g.fN[j]);
  // Four culture axes, four environment axes: actual rest, personal dual monitor,
  // mean usable space, and selected utility coverage. Keep rest separate from rooms.
  eligible.push({c:domains.map(ids=>mean(ids.map(j=>c[j]))),f:[f[0],f[1],mean(f.slice(2,7)),f[7]],size:sizes.get(key),multi:g.cN.every(n=>n>=2)&&g.fN.every(n=>n>=2)});
 }
 const rank=midrank(eligible.map(x=>x.size));
 const variants={culture:eligible.map(x=>x.c),cultureFacility:eligible.map(x=>weighted([x.c,x.f])),cultureFacilitySize:eligible.map((x,i)=>weighted([x.c,x.f,[rank[i]]]))};
 const compare=Object.fromEntries(Object.entries(variants).map(([k,x])=>[k,x.length?diagnostics(x,ks):ks.map(k=>({k,status:"insufficient_profiles"}))]));
 const coverage=Object.freeze({regionsRepresented:regionCoverage.size,regionsWithComplete:[...regionCoverage.values()].filter(x=>x.complete>0).length,lowestCompleteShare:regionCoverage.size?Math.min(...[...regionCoverage.values()].map(x=>x.complete/x.candidate)):null,highestCompleteShare:regionCoverage.size?Math.max(...[...regionCoverage.values()].map(x=>x.complete/x.candidate)):null});
 return Object.freeze({rowsRead:culture.rows.length,candidateRows,heldRows,candidateSchools:groups.size,cultureComplete,facilityCompleteAmongCulture:facilityComplete,sizeCompleteAmongCulture:sizeComplete,matchedComplete:bothComplete,multiSupport:eligible.filter(x=>x.multi).length,missingCultureCells,missingFacilityCells,coverage,compare:Object.freeze(compare),approved:false,approvedMembership:null,regionUsedForFit:false,qualitativeUsed:false});
}
export {runEnvironmentPilot,facilityScore,midrank,weighted};
