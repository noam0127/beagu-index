// ISSUE-592-INSTITUTION: deterministic, public-only report builder. No network, auth or raw answers.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

// Select peers by published school characteristics, never by survey outcomes.
// Only already public, approved historical percentiles are aggregated; no individual peer scores.
export function makePeerBenchmarks(records,percentiles){
 if(!Array.isArray(records)||records.some(s=>!s||typeof s.id!=="string"||!s.id)||new Set(records.map(s=>s.id)).size!==records.length)throw Error("PEER_DUPLICATE_OR_INVALID_SCHOOL");
 const allowed=new Set(["VERIFIED_LEGACY_RESTORATION","EXISTING_PUBLIC_VALUE_PRESERVED","VETTED_2025_EMPIRICAL_PERCENTILE"]);
 if(percentiles?.publication_status!=="LV0_EXISTING_PUBLIC_SCOPE"||percentiles?.years?.join(",")!=="2023,2024,2025"||!Array.isArray(percentiles.rows))throw Error("PEER_PUBLIC_PERCENTILES_INVALID");
 const scores=new Map(), recordById=new Map(records.map(s=>[s.id,s]));
 for(const p of percentiles.rows){
  if(!p||!recordById.has(p.school_id)||scores.has(p.school_id)||!Array.isArray(p.percentiles)||p.percentiles.length!==3||!Array.isArray(p.statuses)||p.statuses.length!==3)throw Error("PEER_PUBLIC_PERCENTILES_INVALID");
  const s=recordById.get(p.school_id);
  scores.set(p.school_id,[0,1,2].map(i=>{
   if(!allowed.has(p.statuses[i]))return null; // pending/nonpublic values never affect counts or medians
   const v=p.percentiles[i],year=percentiles.years[i];
   if(typeof v!=="number"||!Number.isFinite(v)||v<0||v>100)throw Error("PEER_PUBLIC_PERCENTILES_INVALID");
   // A stale approved percentile without its public annual record must not enter ANY overlapping report.
   if(!Array.isArray(s.years)||!s.years.includes(year))throw Error("PEER_PUBLIC_YEAR_RECORD_MISMATCH");
   return v;
  }));
 }
 const band=n=>n<=60?"60명 이하":n<=200?"61~200명":n<600?"201~599명":"600명 이상";
 const teacherBand=n=>n<=5?"공시 교원 1~5명":n<=10?"공시 교원 6~10명":n<=20?"공시 교원 11~20명":n<=40?"공시 교원 21~40명":"공시 교원 41명 이상";
 const eligible=s=>s.region!=="재외한국학교"&&["국립","공립","사립"].includes(s.type)&&Number.isSafeInteger(s.students)&&Number.isSafeInteger(s.teachers)&&s.students>0&&s.teachers>0;
 // All four matching dimensions are mandatory. Never silently relax region or teacher count.
 const keys=s=>[[s.region,s.type,"학생 "+band(s.students),teacherBand(s.teachers)].join("|")];
 const bins=new Map();
 for(const s of records.filter(eligible))for(const k of new Set(keys(s))){if(!bins.has(k))bins.set(k,[]);bins.get(k).push(s)}
 const summarize=(pool,min=10)=>[2023,2024,2025].flatMap((year,i)=>{
  const vals=pool.map(s=>scores.get(s.id)?.[i]).filter(v=>typeof v==="number").sort((a,b)=>a-b);
  if(vals.length<min)return [];
  const mid=Math.floor(vals.length/2),median=vals.length%2?vals[mid]:(vals[mid-1]+vals[mid])/2;
  return [{year,schools:vals.length,median:Math.round(median*10)/10}];
 });
 const fmt=n=>Number(n).toLocaleString("ko-KR");
 const label=k=>k.split("|").join(" · ");
 const texts=(pool,stats)=>["유사 집단 "+fmt(pool.length)+"개교 중 조사기록 보유 "+fmt(pool.filter(s=>s.years.length).length)+"개교. 이는 학교 명부 기준 기록 보유 현황이며 교원 응답률이 아닙니다.",...stats.map(a=>a.year+"년 공개 백분위 중앙값 "+a.median.toFixed(1)+" (학교 "+fmt(a.schools)+"개교). 각 학교의 기존 공개 연도별 백분위를 모아 계산한 중앙값입니다. 유사 집단 안에서 백분위를 다시 산출한 값이 아니며, 절대 문화점수나 다른 연도와 직접 비교 가능한 점수가 아닙니다.")];
 const school=s=>{
  if(!eligible(s))return {kind:"unavailable",body:["설립유형·학생 수·공시 교원 수 등 비교에 필요한 공개 지표가 부족하거나 재외학교의 제도가 달라 유사 집단 비교를 보류합니다. 확인된 자체 기록과 전국 연구의 점검 질문만 활용합니다."]};
  for(const k of keys(s)){
   const pool=(bins.get(k)??[]).filter(p=>p.id!==s.id);
   const stats=summarize(pool);
   if(pool.length>=10&&stats.length)return {kind:"group-comparison",body:["비교 조건: "+label(k)+". 동일 지역·설립유형·학생 수·공시 교원 수 구간을 모두 적용하며 대상 학교 자신을 제외합니다.",...texts(pool,stats),"다른 학교의 조사값으로 이 학교의 만족도·업무부담·관리자 관계를 추정하지 않습니다. 유사 학교에서도 서로 다른 결과가 나타날 수 있으므로 2027년 업무분장 공정성·의견 수렴·교권 지원을 현장에서 익명으로 확인합니다."]};
  }
  return {kind:"insufficient",body:["동일 지역·설립유형·학생 수·공시 교원 수 구간을 모두 충족하고 공개 백분위가 있는 학교가 연도별 10개교 이상인 집단을 확보하지 못해 수치 비교를 보류합니다. 다른 지역이나 규모의 학교로 임의 대체하지 않습니다. 학교의 구조적 여건과 전국 연구를 참고하여 자발적 조사 기회를 확대합니다."]};
 };
 const office=(region,name,xs,groups)=>{
  const known=xs.filter(s=>s.students!==null),small=known.length?known.filter(s=>s.students<=60).length/known.length:null;
  if(small===null||known.length<Math.ceil(xs.length*.7))return {kind:"unavailable",body:["학교 규모 공시자료가 충분하지 않아 유사 교육지원청 비교를 보류합니다. 관할 학교의 규모·공동업무·교권지원 수요를 먼저 확인합니다."]};
  const sizeBand=n=>n<=15?"15개교 이하":n<=35?"16~35개교":n<=70?"36~70개교":"71개교 이상";
  const smallBand=n=>n<.2?"20% 미만":n<.5?"20~50% 미만":"50% 이상";
  // Compare canonical institution identity, not array identity. Reject duplicate schools across office groups.
  const officeId=s=>JSON.stringify([s.region,s.office]);
  const target=JSON.stringify([region,name]);
  const groupIds=new Set(),schoolIds=new Set();
  for(const g of groups.values()){
   if(!Array.isArray(g)||!g.length||g.some(s=>officeId(s)!==officeId(g[0]))||groupIds.has(officeId(g[0])))throw Error("PEER_OFFICE_GROUP_INVALID");
   groupIds.add(officeId(g[0]));
   for(const s of g){if(schoolIds.has(s.id))throw Error("PEER_OFFICE_SCHOOL_DUPLICATE");schoolIds.add(s.id);}
  }
  if(xs.some(s=>officeId(s)!==target))throw Error("PEER_OFFICE_TARGET_INVALID");
  let peers=[...groups.values()].filter(g=>officeId(g[0])!==target&&sizeBand(g.length)===sizeBand(xs.length)).filter(g=>{const k=g.filter(s=>s.students!==null);return k.length>=Math.ceil(g.length*.7)&&smallBand(k.filter(s=>s.students<=60).length/k.length)===smallBand(small)});
  if(peers.length<5)return {kind:"insufficient",body:["관할 학교 수 및 소규모 학교 비중이 유사한 비교 교육지원청이 5개 미만이므로 수치 비교를 보류합니다. 행정·민원·학생분리 지원 수요를 직접 확인합니다."]};
  const pool=peers.flat(),stats=summarize(pool).flatMap(a=>{const i=[2023,2024,2025].indexOf(a.year);const offices=peers.filter(g=>g.some(s=>typeof scores.get(s.id)?.[i]==="number")).length;return offices>=5?[{...a,offices}]:[]});
  if(!stats.length)return {kind:"insufficient",body:["구조가 유사한 지원청은 확보했으나 연도별 공개 백분위에 기여한 다른 지원청 5곳 및 학교 10개교 기준을 동시에 충족하지 않아 수치 비교를 보류합니다."]};
  return {kind:"group-comparison",body:["비교 조건: 관할 학교 "+sizeBand(xs.length)+" · 학생 60명 이하 학교 비중 "+smallBand(small)+" · 다른 교육지원청 "+fmt(peers.length)+"곳의 학교 집단. 대상 교육지원청은 제외.",...texts(pool,stats),...stats.map(a=>a.year+"년 백분위에 실제 기여한 다른 교육지원청 "+fmt(a.offices)+"곳."),"비교 집단 수치는 해당 교육지원청의 실제 교직문화나 업무 지원 성과가 아닙니다. 2027년에는 학교 규모별 지원 사각지대와 익명 조사 접근성을 직접 확인합니다."]};
 };
 const approvedYears=s=>[2023,2024,2025].filter((y,i)=>typeof scores.get(s.id)?.[i]==="number");
 return {school,office,approvedYears};
}


// Research-only revision 2026-12-09: bottom-up, evidence-labelled action register.
// These are checks/recommended interventions, not findings of misconduct or actual demand.
const improvementSources=[
 {label:"OECD (2025), Results from TALIS 2024: The State of Teaching — 직무요구·자원과 교사 자율성",url:"https://doi.org/10.1787/90df6235-en"},
 {label:"노길명·이재덕 (2022), 초등학교 조직문화에 관한 교원 인식 탐색 연구, 교육문화연구 28(5), 643–670",url:"https://doi.org/10.24159/joec.2022.28.5.643"},
 {label:"영국 HSE, Management Standards: Step 4 — 개선과제의 우선순위·자원·담당·시한·평가",url:"https://www.hse.gov.uk/stress/standards/step4/index.htm"},
 {label:"Gallup, Implementing Workplace Survey Best Practices — 팀 수준의 핵심과제와 후속 점검",url:"https://www.gallup.com/workplace/390809/implementing-workplace-survey-best-practices.aspx"},
 {label:"영국 Cabinet Office, Civil Service People Survey 2024: Results Highlights — 조직 수준 집계와 응답률 구분",url:"https://www.gov.uk/government/publications/civil-service-people-survey-2024-results/civil-service-people-survey-2024-results-highlights"},
 {label:"영국 HSE, What are the Management Standards? — 업무요구·통제·지원·관계·역할·변화",url:"https://www.hse.gov.uk/stress/standards/overview.htm"},
 {label:"OECD (2025), TALIS 2024: The demands of teaching — 행정업무 시간과 부담의 맥락",url:"https://www.oecd.org/en/publications/results-from-talis-2024_90df6235-en/full-report/the-demands-of-teaching_0e941e2f.html"},
 {label:"OECD (2018), Responsive School Systems, chapter 3 — 학교 간 자발적 자원 공유 및 지역별 지원",url:"https://www.oecd.org/en/publications/responsive-school-systems_9789264306707-en/full-report/component-8.html"},
 {label:"교육부 학교생활기록부 종합지원포털, 초·중등교육법 제20조의2·제35조 (2026.10.29 시행본)",url:"https://star.moe.go.kr/web/contents/m20101.do?id=132534&schM=view"}
];

// Research justification of BAEGUINDEX itself, not diagnoses or proof of efficacy.
const projectRationaleSources={
"PS13":{"label":"Proctor et al. (2011), Outcomes for Implementation Research: Conceptual Distinctions, Measurement Challenges, and Research Agenda","url":"https://pmc.ncbi.nlm.nih.gov/articles/PMC3068522/","dataset":"Administration and Policy in Mental Health 38(2), 65–76; DOI 10.1007/s10488-010-0319-7","version":"2010-10-19 온라인 / 2011년 권호 / 2026-12-10 원문 확인","method":"실행연구 전문가 작업그룹과 문헌 검토를 통해 실행 결과를 서비스 및 개인 결과와 구별하는 개념적 분류 제안. 단일 실증 표본·분자·분모·효과계수 해당 없음.","limit":"보건·정신건강 서비스 연구의 방법론이며 국내 초등학교 또는 배구지수의 실행 타당성·인과효과·법적 기준을 입증하지 않음."},
"PS12":{"label":"CDC/NCHS CCQDER (2024), Cognitive Interviewing","url":"https://www.cdc.gov/nchs/ccqder/question-evaluation/cognitive-interviewing.html","dataset":"Cognitive Interviewing — characteristics, cognitive probes and analysis","version":"2024-04-16 발행 / 2026-12-10 웹 원문 대조","method":"목적표집 기반 질적 문항 평가, 이해·회상·판단·응답 과정 탐색 및 응답자 간 해석 비교. 방법 지침이며 배구지수 연구의 표본·분자·분모·효과계수 미제공.","limit":"문항 오류 발견 목적이며 대표성 추정·인과 추정이 아님. 국내 학교 연구 또는 법적 기준이 아니며 현장 타당화와 보호 심사 필요."},
"PS11":{"label":"UK Government Analysis Function, Data Quality Hub (2023), Questionnaire design guidance","url":"https://analysisfunction.civilservice.gov.uk/policy-store/questionnaire-design-guidance/","dataset":"Questionnaire design guidance — Respondent burden, Respondent Centred Design Framework, Discovery and Alpha phases","version":"2023-03-14 발행 / 2026-12-10 웹 원문 확인 / 현재 개정 검토 중이라는 페이지 안내 확인","method":"응답 빈도·시간·노력·민감 질문의 부담 및 인지·사용성 검사, 기존 문항 재사용과 필요하지 않은 질문 제거에 관한 공식 방법론 지침. 단일 실증 표본·분자·분모·효과계수 해당 없음.","limit":"국내 법적 의무나 학교별 실제 응답시간·타당성·개입효과의 근거 아님. 적용 문항은 배구지수의 미검증 초안이며 현장 검토·독립 타당화 필요."},
"PS10":{"label":"OECD (2025), Results from TALIS 2024, The demands of teaching","url":"https://www.oecd.org/en/publications/2025/10/results-from-talis-2024_28fbde1d/full-report/the-demands-of-teaching_0e941e2f.html","dataset":"OECD TALIS 2018 and TALIS 2024 Databases, Figure 3.5 and Tables 3.17 and 3.8; lower secondary teacher survey","version":"2018·2024 조사 / 2025 발행 / 2026-12-10 원문 대조","method":"중학교 교원 자기보고 주간 행정업무 시간과 행정업무 스트레스 인식의 국가별 반복 횡단면 비교. 개별 표 유효 분자·분모 및 효과계수는 이번 확인 범위에서 미확보·미전재. 서로 다른 지표를 별도로 평가하는 방법론 참고.","limit":"행정업무 시간과 스트레스 변화는 반드시 일치하지 않음. 숙의 자체를 직접 측정한 연구가 아니며 한국 초등학교의 실측·배구지수의 인과효과·법적 의무 근거 아님."},
"PS9":{"label":"OECD (2025), Results from TALIS 2024, Teacher leadership and autonomy","url":"https://www.oecd.org/en/publications/results-from-talis-2024_90df6235-en/full-report/teacher-leadership-and-autonomy_24a4b36d.html","dataset":"TALIS 2024 Database, Chapter 5, Tables 5.45, 5.49, 5.50, 5.52 and Figure 5.9; lower secondary teacher survey","version":"2024 조사 / 2025 발행 / 2026-12-10 OECD 원문 대조","method":"층화 2단계 확률표집 및 조사 가중치 기반 국제 교원·학교장 조사. 전체 TALIS 조사 규모 약 28만 교원·55개 교육체제(전체 조사 범위이며 아래 회귀의 유효 분모 아님; https://www.oecd.org/en/about/programmes/talis.html). 제5장 중학교 교원 자기보고 자료, 학교 의사결정 참여 기회 및 학교관리활동 소요시간과 직무만족도의 선형회귀 관계를 교원·학교 특성 조정 전후 비교. 표별 유효 분자·분모 및 계수는 본문에서 전재하지 않으며 이번 확인 범위에서 미확보. 분석 방법: https://www.oecd.org/en/publications/2025/10/results-from-talis-2024_28fbde1d/full-report/technical-notes-on-analyses-in-this-volume_286d707e.html","limit":"관찰연구의 관련성, 일부 체제의 비응답 편향 위험 및 국가·학교급 차이. 관리활동 시간은 일관된 만족도 관계가 없었으며 참여 기회와 업무시간을 같은 지표로 취급하지 않음. 국내 초등학교 실측, 계속근무의향, 배구지수의 효과 또는 법적 권한을 입증하지 않음."},
"V4":{"label":"Putnick & Bornstein (2016), Measurement invariance conventions and reporting","url":"https://pmc.ncbi.nlm.nih.gov/articles/PMC5145197/","dataset":"Developmental Review 41, 71–90; DOI 10.1016/j.dr.2016.06.004","version":"2016 발행 / 문헌 검색 범위 2013년 5월~2014년 4월 / 2026-12-10 원문 확인","method":"심리학 문헌 126편의 동등성 검정 269건을 검토한 방법론 연구. 형태·부하량·절편·잔차 및 부분 동등성 검증 관행을 비교. 여기서는 검증 설계만 참고; 개별 검정 비율의 분자·분모 및 효과계수 미전재.","limit":"검토 대상은 배구지수 교원 자료가 아님. 순서형 문항, 반복 횡단면, 표본 구성 및 학교 군집은 별도 모형과 근거 필요. 동등성 확보만으로 대표성이나 인과효과를 입증하지 않음."},
"PS7":{"label":"Bas & Tabancali (2020), Correlations between Teachers’ Personality, Psychological Safety Perception and Teacher Voice","url":"https://eric.ed.gov/?id=EJ1242431","dataset":"Eurasian Journal of Educational Research 85, 185–204, DOI 10.14689/ejer.2020.85.9","version":"2020 발행 / 조사연도 초록 미제공 / 2026-12-09 ERIC 초록 대조","method":"공립 초등학교 교사 475명 상관연구; 발언·심리적 안전감·성격 척도. 연구 표본 분모 475명; 결과별 분자·유효 분모·효과계수는 확인한 초록에 미제공.","limit":"긍정적 연관의 강도는 낮았음. 한국 초등학교 또는 배구지수의 인과효과·대표성·측정 타당도 증거 아님."},
"PS8":{"label":"Zhou, Li & Feng (2026), Psychological safety and teacher voice behavior: Power distance orientation in Chinese schools","url":"https://doi.org/10.1016/j.actpsy.2026.106922","dataset":"Acta Psychologica 267, 106922","version":"2026년 7월 발행 / 조사연도 초록 미제공 / 2026-12-09 초록·논의 확인","method":"중국 난징·우한·시안·항저우 K-12 전임교사 대면 설문 402명, PLS-SEM 조절매개모형. 연구 분모 402명; 개별 비교별 분자·분모 미전재.","limit":"심리적 안전감과 개선제안·문제제기 발언의 연관성 및 권력거리 지향에 따른 차이. 자기보고 관찰자료로 인과·국내 학교 실측·배구지수 효과를 단정하지 않음."},
"V1":{"label":"OECD, TALIS 2018 Technical Report, ch. 11: Validation of scales and construction of scale scores","url":"https://www.oecd.org/content/dam/oecd/en/about/programmes/edu/talis/talis2018supportmaterials/TALIS_2018_Technical_Report.pdf#page=206","dataset":"OECD TALIS 2018 기술보고서 11장, 인쇄면 205·215","version":"2018 조사 / 2019 장 표기, PDF 표제 2020 / 2026-12-09 해당 면 원문 확인","method":"다집단 측정동등성 검증의 방법론 참고; 여기서 조사 수치·표본·효과계수는 전재하지 않음. 분석별 분모는 원문 참조.","limit":"국제 교원조사 방법론을 참고할 뿐 배구지수에 동일 척도·기준·타당성이 존재함을 입증하지 않음."},
"V2":{"label":"AAPOR, Standard Definitions","url":"https://aapor.org/standards-and-ethics/standard-definitions/","dataset":"AAPOR 조사 결과율 및 총조사오차 정의","version":"웹 원문 / 해당 페이지 정확 개정일 미제공 / 2026-12-09 확인","method":"조사 대상 포함범위·측정·비응답오차와 결과율 정의. 방법론 지침으로 단일 표본·분자·분모 해당 없음.","limit":"응답률만으로 비응답편향을 평가할 수 없으며 자발적 비확률 참여에는 확률표본의 응답률·표본오차를 그대로 적용하지 않음."},
"V3":{"label":"AAPOR, Disclosure Standards","url":"https://aapor.org/standards-and-ethics/disclosure-standards/","dataset":"AAPOR 연구 공개·재현 기준","version":"웹 원문 / 해당 페이지 정확 개정일 미제공 / 2026-12-09 확인","method":"조사 설계·표본·문항·지표 산식·비응답·제약·자료 접근 공개 기준; 단일 표본·분자·분모 해당 없음.","limit":"국내 법적 의무 아님. 독립 재현에 필요한 정보 공개와 개인정보·권한 보호는 함께 검토하며 비공개 원응답을 공개하지 않음."},
  "PS1": {
    "label": "Edmondson, A. (1999), Psychological Safety and Learning Behavior in Work Teams",
    "url": "https://doi.org/10.2307/2666999",
    "dataset": "Administrative Science Quarterly 44(2), 팀 심리적 안전감과 학습행동",
    "version": "1999 / 2026-12-09 초록 확인",
    "method": "한 제조기업 51개 작업팀의 다방법 현장연구. 연구 분모=51팀; 개인 응답수 및 효과의 분자·비교집단 세부정보는 확인한 초록에 미제공.",
    "limit": "일반 조직 연구이며 한국 초등학교 또는 배구지수의 개입효과 검증 아님."
  },
  "PS2": {
    "label": "Morrison, E. W. (2023), Employee Voice and Silence: Taking Stock a Decade Later",
    "url": "https://doi.org/10.1146/annurev-orgpsych-120920-054654",
    "dataset": "Annual Review of Organizational Psychology and Organizational Behavior 10, 79–107",
    "version": "2023 / 2026-12-09 초록 확인",
    "method": "직원 발언과 침묵의 선행요인 및 개인·조직 결과에 관한 문헌 종합; 정확 포함연구 수·분자·분모는 확인한 초록에 미제공.",
    "limit": "침묵의 이유는 다양하며 미참여를 두려움 또는 나쁜 문화로 분류하지 않음. 배구지수 익명 설문이 발언을 늘린다는 직접 실증 아님."
  },
  "PS3": {
    "label": "Colquitt et al. (2001), Justice at the Millennium",
    "url": "https://doi.org/10.1037/0021-9010.86.3.425",
    "dataset": "Journal of Applied Psychology 86(3), 조직공정성 메타분석",
    "version": "2001 / 2026-12-09 초록 확인",
    "method": "조직공정성 연구 183편 메타분석; 연구 분모=183편, 통합 개인수 및 효과크기별 세부 분모는 확인한 초록에 미제공.",
    "limit": "분배·절차·대인·정보 공정성의 연관성을 배구지수 점수의 타당성 또는 학교 간 서열의 근거로 사용하지 않음."
  },
  "PS4": {
    "label": "Deci & Ryan (2000), The What and Why of Goal Pursuits",
    "url": "https://doi.org/10.1207/S15327965PLI1104_01",
    "dataset": "Psychological Inquiry 11(4), 자기결정성이론",
    "version": "2000 / 2026-12-09 초록 확인",
    "method": "자율성·유능감·관계성에 관한 이론 및 선행연구 논의; 단일 조사 표본·분자·분모 해당 없음.",
    "limit": "자발적 참여 설계의 이론적 근거일 뿐 참여 인센티브·공개 방식의 효과 검증 아님."
  },
  "PS5": {
    "label": "Bakker & Demerouti (2017), Job Demands-Resources Theory: Taking Stock and Looking Forward",
    "url": "https://doi.org/10.1037/ocp0000056",
    "dataset": "Journal of Occupational Health Psychology 22(3), 직무요구-자원 이론 검토",
    "version": "2017 / 2026-12-09 초록 확인",
    "method": "이론 발전과 경험연구에 관한 종설; 고정된 단일 연구표본·분자·분모 해당 없음.",
    "limit": "업무부담 및 지원 여건의 조직적 이해를 돕는 이론. 개별 교사의 소진·정신건강 진단 또는 배구지수의 효과크기 아님."
  },
  "PS6": {
    "label": "OECD (2025), TALIS 2024: Teacher Leadership and Autonomy",
    "url": "https://www.oecd.org/en/publications/2025/10/results-from-talis-2024_28fbde1d/full-report/teacher-leadership-and-autonomy_24a4b36d.html",
    "dataset": "TALIS 2024 교사 리더십과 자율성 장",
    "version": "2024 조사 / 2025 발행 / 2026-12-09 확인",
    "method": "국제 교사 자기보고 조사에서 학교 의사결정 참여 기회 등을 조사; 여기서는 측정영역만 참고하며 해당 비교별 분자·분모를 전재하지 않음.",
    "limit": "국가·학교급·표본 설계가 배구지수와 다르며 배구지수의 대표성 또는 문항 동등성을 자동 보장하지 않음."
  },
  "LR1": {
    "label": "초·중등교육법 제36·37조",
    "url": "https://www.law.go.kr/법령/초ㆍ중등교육법/(21580,20260428)",
    "dataset": "학교민원 처리계획 및 접수·처리",
    "version": "법률 제21580호 (2026-04-28 개정, 제36·37조 2026-10-29 시행) / 2026-12-09 해당 개정 원문 대조; 최신 통합본은 적용 전 재확인",
    "method": "공식 조문 대조; 조사 표본·분자·분모·비교집단 해당 없음.",
    "limit": "학교 및 관할청 대응기구, 교육부·교육감 계획 수립, 조직·인력 확보 노력 의무와 학교장의 지원 요청권을 구분. 민간 지수 운영의 법정 권한이나 개별 학교 위법 판단 근거 아님."
  },
  "LR2": {
    "label": "교원지위법 제20조",
    "url": "https://www.law.go.kr/LSW/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1029092011",
    "dataset": "피해교원 보호조치",
    "version": "법률 제21717호 / 2026-12-03 시행본 / 2026-12-09 확인",
    "method": "공식 조문 대조; 조사 표본·분자·분모·비교집단 해당 없음.",
    "limit": "교육활동 침해 사실 인지 등 법정 요건이 있는 경우의 보호 의무. 설문 인식만으로 해당 사건 발생 및 법 위반 판단 금지."
  },
  "LR3": {
    "label": "개인정보 보호법 제28조의2",
    "url": "https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1029334887",
    "dataset": "가명정보 처리 및 제공",
    "version": "법률 제21445호 / 2026-09-11 시행본 / 2026-12-09 확인",
    "method": "공식 조문 대조; 조사 표본·분자·분모·비교집단 해당 없음.",
    "limit": "연구 목적 가명처리와 공개 제공의 적법성은 별개. 가명정보를 완전 익명으로 간주하거나 연구 목적만으로 제한 없는 공개를 정당화하지 않음."
  },
  "LR4": {
    "label": "개인정보 보호법 제58조의2",
    "url": "https://www.law.go.kr/lsLinkCommonInfo.do?lsJoLnkSeq=1034292489",
    "dataset": "개인을 알아볼 수 없는 정보의 적용 제외",
    "version": "법률 제21445호 / 2026-09-11 시행본 / 2026-12-09 확인",
    "method": "공식 조문 대조; 조사 표본·분자·분모·비교집단 해당 없음.",
    "limit": "다른 정보와 결합할 때의 재식별 가능성도 검토해야 함. 학교명 집계 또는 표본수 기준 충족만으로 익명성·적법성 확정 금지."
  },
  "LR5": {
    "label": "형법 제307·310조",
    "url": "https://www.law.go.kr/LSW/lsLinkProc.do?chrClsCd=010202&joLnkStr=%EC%A0%9C307%EC%A1%B0+%EB%82%B4%EC%A7%80+%EC%A0%9C312%EC%A1%B0&joNo=030700000%5E030800000%5E030900000%5E031000000%5E031100000%5E031200000&lsId=001692&lsNm=%ED%98%95%EB%B2%95&mode=2",
    "dataset": "명예훼손 및 위법성 조각",
    "version": "법률 제22007호 / 2026-10-02 시행본 / 2026-12-09 확인",
    "method": "공식 조문 대조; 조사 표본·분자·분모·비교집단 해당 없음.",
    "limit": "공익 목적 표명만으로 면책되는 것은 아님. 사실성·표현·개인 특정 가능성·공개 필요성의 사안별 검토 필요."
  }
};
const projectRationaleEntries=[
  {
    "id": "voice",
    "kind": "research-reference",
    "sourceRefs": [
      "PS1",
      "PS2"
    ],
    "text": "심리적 안전감과 조직침묵: 구성원이 불이익을 우려하거나 발언의 효과를 기대하지 못하면 문제를 말하지 않을 수 있습니다. 안전한 발언 기회를 제공하는 것이 배구지수의 연구 목적입니다. 무응답은 문제 없음도, 침묵의 원인도 증명하지 않습니다."
  },
  {
    "id": "justice",
    "kind": "research-reference",
    "sourceRefs": [
      "PS3"
    ],
    "text": "조직공정성: 업무 배분뿐 아니라 의사결정 절차, 존중, 설명의 충분성을 구분해 살펴야 합니다. 배구지수는 학교의 좋은 점과 개선점을 함께 확인하는 공정한 환류 도구를 지향합니다."
  },
  {
    "id": "autonomy",
    "kind": "research-reference",
    "sourceRefs": [
      "PS4",
      "PS6"
    ],
    "text": "자기결정성과 교사 자율성: 자율성·유능감·관계성을 지원하는 조직환경은 중요한 연구 주제입니다. 참여와 공개는 자발성을 보장하고 교직원의 의사결정 참여 기회를 살피되 특정 응답을 유도하거나 강요하지 않습니다."
  },
  {
    "id": "resources",
    "kind": "research-reference",
    "sourceRefs": [
      "PS5"
    ],
    "text": "직무요구-자원 이론: 과도한 업무·갈등뿐 아니라 지원 인력·자율성·동료 협력을 함께 살펴야 합니다. 개인의 인내나 적응을 요구하기보다 조직 차원의 지원을 모색하는 이론적 근거이며 정신건강 진단은 아닙니다."
  },
  {
    "id": "privacy",
    "kind": "legal-reference",
    "sourceRefs": [
      "LR3",
      "LR4",
      "LR5"
    ],
    "text": "공개 정당성의 조건: 연구의 공익성은 무제한 공개를 허용하지 않습니다. 가명정보와 실질적으로 개인을 알아볼 수 없는 정보는 구별하며, 재식별 위험·사실성·명예 보호·정정과 철회 반영을 확인합니다. 공익 목적만으로 면책을 보장하지 않습니다."
  },
  {
    "id": "limits",
    "kind": "proposal",
    "sourceRefs": [
      "E",
      "PS1",
      "PS2",
      "PS3",
      "PS4",
      "PS5",
      "PS6"
    ],
    "text": "검증의 한계와 발행 책임: 이론적 필요성과 배구지수 자체의 측정 타당성·대표성·개선 효과는 별개입니다. 배구지수는 민간 자체 발행 주체이며 사업 이해관계를 공개하고, 독립 검증·자발적 익명 참여·자료 보호·정정 절차를 전제로 개선을 제안합니다. 효과 및 개별 학교 실측은 추가 검증 전 보류합니다."
  }
];
const projectSchoolAgencyEvidence={"id":"school-agency-contrasting-evidence","kind":"research-reference","sourceRefs":["PS9"],"text":"국제 교원 연구의 반증 근거: OECD TALIS 2024 제5장(2025년 발행)은 중학교 교원의 학교 의사결정 참여 기회와 직무만족도 사이에 비교적 일관된 양의 관련성을 보고합니다. 반면 학교 관리활동에 더 많은 시간을 쓰는 것 자체는 교육체제 전반에서 일관된 만족도 관련성을 보이지 않았습니다. 표 5.45·5.49·5.50·5.52와 그림 5.9를 참고하며 개별 회귀의 분자·유효 분모·효과계수는 이번 확인에서 미확보입니다. 교원과 학교 특성을 고려한 관찰연구로 해당 초등학교의 실측이나 인과효과가 아니며 현재학교 계속근무의향으로 전용하지 않습니다."};
const projectSchoolAgencyProposal={"id":"school-agency-burden-check","kind":"proposal","sourceRefs":["E","PS9","DD2"],"text":"반증 가능한 실행 점검: 학교는 의견이 실제 결정에 반영될 기회와 협의에 드는 추가 업무시간을 분리하여 자발적 익명 확인과 비식별 운영 기록으로 점검합니다. 협의가 늘더라도 발언 기회·이견 안전감·실제 이행이 개선되지 않거나 업무 부담이 커지면 절차를 재설계합니다. 상위기관은 추가 업무를 강제하거나 회의 횟수를 성과로 삼지 않고 하위 학교의 검증된 지원 요청을 우선 검토합니다. 만족도와 현재학교 계속근무의향을 별도 결과로 유지하며 실제 기간·분자·분모·값은 미제공입니다."};
const projectSchoolVoiceEvidence={"id":"school-voice-evidence","kind":"research-reference","sourceRefs":["PS7","PS8"],"text":"학교 조직의 발언 연구: 2020년 공립 초등교사 연구에서는 심리적 안전감과 교사의 발언 사이의 약한 양의 관계가, 2026년 중국 K-12 교사 연구에서는 개선 제안과 문제제기에 대한 양의 연관 및 권력거리 지향의 조건 차이가 보고되었습니다. 배구지수는 불이익 우려와 의견이 실제 반영될 것이라는 기대를 구별하여 살필 필요가 있습니다. 해외 연구의 관계를 해당 학교나 국내 전체의 실측·인과효과로 전용하지 않습니다."};
const projectValidationGates=[
  {
    "id": "content",
    "sourceRefs": [
      "E",
      "V1",
      "V3"
    ],
    "claim": "문항이 교직문화를 충분히 포착한다",
    "check": "문항-개념 매핑, 교원과 외부 전문가의 독립 검토, 인지면담, 문항별 해석 차이 확인",
    "decision": "개념과 무관하거나 뜻이 모호한 문항은 개정하고 버전을 분리; 결과 미확인 시 내용 타당도 판정 보류",
    "status": "not-verified",
    "result": null,
    "sample": null,
    "analysisId": null
  },
  {
    "id": "construct",
    "sourceRefs": [
      "E",
      "V1"
    ],
    "claim": "지수가 의도한 교직문화 구성을 측정한다",
    "check": "공통 문항과 서열척도 모형의 구조 확인, 별도 검증표본 요인분석, 신뢰도 및 군집 고려, 만족도·지속근무 의향은 별도 준거로 확인",
    "decision": "사전 등록한 모형 적합·신뢰도·준거 검증 기준 및 독립 재현이 충족되기 전 타당성 주장 보류",
    "status": "not-verified",
    "result": null,
    "sample": null,
    "analysisId": null
  },
  {
    "id": "invariance",
    "sourceRefs": [
      "E",
      "V1",
      "V4"
    ],
    "claim": "연도·지역별 점수 차이는 실제 문화 차이를 나타낸다",
    "check": "연도·지역·학교 규모별 공통 문항/척도/측정모형 대조, 형태·요인부하량·절편 또는 문턱 동등성 및 표본 충분성 검증",
    "decision": "형태만 동등하면 구조 수준 설명, 부하량 동등하면 모형 가정하에 연관 비교 검토, 절편 또는 문턱 동등성까지 확보한 범위에서만 평균 비교 검토; 검증 전 연도 간 향상·하락 확정 금지",
    "status": "not-verified",
    "result": null,
    "sample": null,
    "analysisId": null
  },
  {
    "id": "representation",
    "sourceRefs": [
      "E",
      "D",
      "V2",
      "V3"
    ],
    "claim": "응답은 전국 교원과 학교를 대표한다",
    "check": "학교 명부의 기록 보유 범위, 모집과 참여 경로, 적격 모집단과 유효 단위, 규모·설립유형·지역별 참여 구조와 미참여 구조 차이 확인",
    "decision": "학교 기록 보유율은 교원 응답률이 아님. 모집단·응답 단위·분모 미확인 시 응답률 보류; 자발적 표본에서 무조건 전국 일반화·확률표본 오차범위 금지",
    "status": "not-verified",
    "result": null,
    "sample": null,
    "analysisId": null
  },
  {
    "id": "impact",
    "sourceRefs": [
      "E",
      "PS7",
      "PS8",
      "V3"
    ],
    "claim": "배구지수 참여가 교직문화를 개선한다",
    "check": "독립 연구기관의 사전 등록된 비교 설계, 참여 전 기초선·비교집단·동일 정의의 후속 측정, 탈락·교란·군집 및 부작용 분석",
    "decision": "단순 참여 증가나 전후 변화는 인과효과 아님; 신뢰구간·대체 설명·비징벌적 사용·이해관계 포함 결과 공개 후 판단",
    "status": "not-verified",
    "result": null,
    "sample": null,
    "analysisId": null
  },
  {
    "id": "protection",
    "sourceRefs": [
      "E",
      "LR3",
      "LR4",
      "LR5",
      "V3"
    ],
    "claim": "공개는 공익적이며 안전하다",
    "check": "공개 철회 및 적법한 처리 근거, 다른 자료와 결합 시 재식별 위험, 사실성 및 정정 요청 처리, 부정적 결과의 낙인·서열화·보복 위험 독립 검토",
    "decision": "권한·철회·식별 위험·근거 불충분 시 공개 보류; 조사 참여 기회와 실제 결과 공개를 분리",
    "status": "not-verified",
    "result": null,
    "sample": null,
    "analysisId": null
  }
];
const longitudinalComparisonEntries=[{"id":"time-comparison-scope","kind":"proposal","sourceRefs":["E","V1","V4","P"],"text":"연도 간 비교 보호: 같은 문항 이름이나 같은 점수 범위만으로 비교 가능성을 인정하지 않습니다. 연도별 문항 원문·응답 보기·대상·조사 방식·결측 정의·산식·공개 승인 및 분석판을 먼저 대조합니다. 각 연도의 백분위는 해당 연도 비교집단 내 상대 위치이며 서로 빼서 실제 교직문화 향상이나 하락을 산출하지 않습니다."},{"id":"time-comparison-scale","kind":"proposal","sourceRefs":["E","V1","V4"],"text":"다문항 척도는 형태·부하량·절편 또는 문턱 동등성을 단계별로 검증하고 부분 동등성은 고정 기준문항·완화한 제약·독립 재현을 함께 확인합니다. 잔차 동등성과 관측 합산점수의 비교 조건은 잠재평균 비교와 구별합니다. 단일 문항에 다문항 요인분석을 적용한 것으로 간주하지 않으며 문항·보기·분모의 실질적 대응을 따로 확인합니다."},{"id":"time-comparison-selection","kind":"proposal","sourceRefs":["E","V2","V3","V4"],"text":"동등성은 응답 집단의 대표성을 보장하지 않습니다. 동일 학교코드 연결, 학교 규모·지역·설립유형 구성, 연도별 유효 표본과 결측, 학교 내 군집 및 자발적 참여 편향을 별도로 점검합니다. 반복 횡단면은 동일 교직원의 변화가 아니며 만족도와 계속근무의향을 다른 지표로 유지합니다. 승인된 분석 ID·분모·방법·한계가 없으면 변화 판정을 보류합니다."}];
const projectDomesticLegal={"id":"public-duty","kind":"legal-reference","sourceRefs":["LR1","LR2"],"text":"공공정책과의 관련성: 현행 초·중등교육법 제36·37조의 민원 처리 지원계획·대응기구와 교원지위법 제20조의 요건 충족 시 피해교원 보호는 현장 지원의 법적 근거입니다. 배구지수는 법정 조사·감사·판정기관이 아니며, 개별 학교의 위법 여부나 특정 사업의 수혜 자격을 설문으로 확정하지 않습니다."};
const projectOverseasLegal={"id":"public-duty","kind":"proposal","sourceRefs":["E"],"text":"재외학교의 법적 적용 범위는 현지 법령과 운영주체에 따라 별도로 확인합니다. 배구지수의 연구 목적은 법적 권한이나 개별 학교의 적법성을 보장하지 않습니다."};
const projectRationaleRoles={
  "school": "학교에서는 참여 여부와 응답에 따른 불이익 금지, 안전한 의견수렴 및 처리 결과 안내를 제안합니다. 익명 의견 제출 기회와 실제 환류 여부를 별도 측정하며 학교별 결과는 충분한 공개 근거 없이는 보류합니다.",
  "office": "교육지원청에서는 학교별 확인 과제를 지원 경로로 연결하고, 미해결 요청의 처리 과정과 결과를 점검할 것을 제안합니다. 발언이 많은 학교를 불리하게 평가하거나 낮은 참여를 문제학교로 분류하지 않습니다.",
  "province": "교육청에서는 학교별 자원·절차·지원 격차를 확인하고 독립된 익명 연구와 비징벌적 환류를 지원할 것을 제안합니다. 지수를 인사 평가나 서열화의 단독 근거로 사용하지 않습니다.",
  "ministry": "교육부에는 공개 경쟁과 독립 연구를 통한 국책 시범사업을 제안합니다. 내용·구성·준거 타당도, 연도·지역별 측정동등성, 비응답 편향, 개입 전후 변화 및 개인정보 보호를 사전 등록한 기준으로 별도 검증하며 특정 사업자 채택을 전제하지 않습니다.",
  "national": "국가 차원에서는 교직문화 개선을 민주적 발언·교사의 존엄·공정한 지원의 공공과제로 검토하되, 배구지수의 전국 대표성 및 정책 효과는 독립적인 비교 평가와 재현 연구로 확인할 것을 제안합니다."
};
export function buildProjectRationale(level,region){
 const overseas=region==="재외한국학교";
 const role=projectRationaleRoles[level];if(!role)throw Error("RATIONALE_LEVEL_INVALID");
 const entries=[...projectRationaleEntries,projectSchoolVoiceEvidence,projectSchoolAgencyEvidence,projectSchoolAgencyProposal,...longitudinalComparisonEntries,...projectValidationGates.map(g=>({id:'validate-'+g.id,kind:'proposal',sourceRefs:g.sourceRefs,text:'독립 검증 보류 — '+g.claim+': '+g.check+'. 판단 기준: '+g.decision+'. 현재 검증 결과 미연결.'})),overseas?projectOverseasLegal:projectDomesticLegal,{id:"application",kind:"proposal",sourceRefs:["E","PS2","PS4","PS6"],text:role}];
 return {schema:"beagu.project-rationale.v1",scope:"theoretical-and-conditional-public-interest-rationale",level,lawScope:overseas?"local-law-unverified":"domestic-reference-not-legal-opinion",validationStatus:"independent-validation-required",effectEstimate:null,schoolLegalFinding:null,longitudinalComparison:{schema:"beagu.longitudinal-comparison.v1",status:"withheld-pending-public-validation",sourceRefs:["E","V1","V2","V3","V4","P"],observedChange:null,analysisId:null,approvedComparisons:[],outcomes:["school-satisfaction","intention-to-stay-current-school"],percentileDifferencePermitted:false,repeatRespondentChangePermitted:false,requiredEvidence:["item-wording-and-response-options","eligible-population-and-valid-denominator","measurement-model-and-anchor-items","sample-composition-and-clustering","public-approval-and-withdrawal-check","analysis-id-version-method-limitations"]},validationGates:projectValidationGates.map(g=>({...g})),entries,sourceRefs:[...new Set(entries.flatMap(e=>e.sourceRefs))]};
}


const deliberationSources={
 DD1:{label:"OECD (2020), Innovative Citizen Participation and New Democratic Institutions — Good practice principles",url:"https://www.oecd.org/en/publications/innovative-citizen-participation-and-new-democratic-institutions_339306da-en/full-report/component-9.html",dataset:"공적 의사결정을 위한 숙의 과정의 좋은 실천 원칙",version:"2020 발행 / 2026-12-09 원문 확인",method:"국제 비교 사례 연구를 바탕으로 제시한 목적·책임성·포용·근거·숙의·독립성·개인정보·평가 원칙. 여기서는 절차 설계만 참고하며 효과 수치·분자·분모는 전재하지 않음.",limit:"시민 숙의 과정에 관한 지침으로 국내 교무회의의 법적 권한·대표성 또는 배구지수 효과에 대한 직접 실증 아님."},
 DD2:{label:"OECD (2022), Guidelines for Citizen Participation Processes",url:"https://www.oecd.org/en/publications/2022/09/oecd-guidelines-for-citizen-participation-processes_63b34541.html",dataset:"시민 참여 과정의 설계·실행·평가 및 의견 환류 지침",version:"2022-09-24 발행 / 2026-12-09 원문 확인",method:"방법론 지침: 실질적 참여 가능 범위, 의견의 존중·미반영 이유 설명·결과 통지·평가·참여문화 정착. 단일 조사 표본·분자·분모 해당 없음.",limit:"학교 상황에 맞춘 적용 제안이며 교직원 법정 의결권이나 모든 제안의 채택 의무를 창설하지 않음."}
};
deliberationSources.DD3={"label":"OECD (2022), Checklist for designing and planning a citizen participation process","url":"https://www.oecd.org/en/publications/oecd-guidelines-for-citizen-participation-processes_f765caf6-en/full-report/component-9.html","dataset":"OECD Guidelines for Citizen Participation Processes, 실무 체크리스트 8~10단계","version":"2022-09-24 발행 / 2026-12-09 원문 확인","method":"응답 담당·형식·통지 시점·평가 책임·평가 방법·제도화 여부를 사전에 정하는 절차 지침. 단일 조사 표본·분자·분모·효과 크기 해당 없음.","limit":"학교 적용용 확인 모형은 배구지수 자체 제안이며 법정 처리시한·법정 의결권·실제 학교 문화 또는 개입 효과를 증명하지 않음."};
deliberationSources.DD4={"label":"OECD (2021), Evaluation Guidelines for Representative Deliberative Processes","url":"https://www.oecd.org/en/publications/evaluation-guidelines-for-representative-deliberative-processes_10ccbfcb-en.html","dataset":"OECD 숙의 참여 과정 평가 지침, 설계·참여 경험·실행 영향 경로","version":"2021 발행 / 2026-12-10 공식 웹 원문 확인","method":"방법론 지침: 독립 평가, 설문·면담·관찰·문서 검토의 교차 확인 및 비판적 결과 포함. 단일 표본·분자·분모 및 효과 크기 해당 없음.","limit":"시민 숙의 평가 지침을 학교 운영에 맞게 적용하는 제안이며 한국 학교의 효과, 법적 의무, 전국 대표성이나 배구지수 자체의 효과를 검증한 연구 아님."};
const deliberationQuestions={"Q19":"의견의 실제 반영","Q21":"이견과 동료 반응","Q11":"업무분장의 공정성","Q13":"친목회 참여 자율성","Q25":"스포츠 참여 자율성","Q15":"숙의에 필요한 업무시간","Q14":"교육활동 보호와 지원의 작동"};
const deliberationStudies={"H001·H012 관련 분석":"이견 안전감과 두 결과변수","H006":"실제 휴식과 지원 자원","H131·H138":"만족도와 지속근무의향의 구별"};
// Only the existing public aggregate inputs are eligible. No unpublished hypotheses, private responses or quotations.
export function buildDeliberationEvidence(research,historical){
 if(research.scope!=="public_teacher_research_stories_v1"||historical.research.year!==2025)throw Error("DELIBERATION_PUBLIC_SOURCE_INVALID");
 const entries=[];
 const required=(a,id)=>{if(!a.every(x=>typeof x==="string"&&x.trim()))throw Error("DELIBERATION_METADATA_MISSING "+id)};
 for(const [id,theme] of Object.entries(deliberationQuestions)){
  const matches=historical.research.topics.flatMap(t=>t.comparisons.filter(c=>c.title.includes("("+id+")")).map(c=>({t,c})));
  if(matches.length!==1)throw Error("DELIBERATION_COMPARISON_MISSING "+id);
  const {t,c}=matches[0];
  required([c.title,t.interpretation,historical.asOf,historical.research.method],id);
  const groups=c.groups.map(g=>{if(!g.label||!Number.isSafeInteger(g.n)||g.n<=0||!Number.isSafeInteger(g.high)||g.high<0||g.high>g.n)throw Error("DELIBERATION_DENOMINATOR_INVALID "+id);return {label:g.label,numerator:g.high,denominator:g.n,value:Math.round(1000*g.high/g.n)/10};});
  if(groups.length!==2)throw Error("DELIBERATION_GROUP_INVALID "+id);
  const method="만족도 4~5점 응답수/각 문항·만족도 유효 비교집단 응답수×100. "+historical.research.method;
  const limit="자발적 응답의 비교이며 서로 다른 집단, 학교 내 군집·혼란변수 및 중복 제출 가능성 고려 필요. 전국 교원의 대표값·인과·이 학교의 실측 아님.";
  entries.push({id:"2025-"+id,theme,kind:"research-reference",sourceRefs:["X"],year:2025,sourceVersion:historical.asOf,analysisId:"2025 "+id,groups,method,limit,text:"공개 연구 2025 "+id+" · "+theme+" ("+c.title+"): "+groups.map(g=>g.label+" — 만족도 4~5점 "+g.numerator.toLocaleString("ko-KR")+"/"+g.denominator.toLocaleString("ko-KR")+"건("+g.value.toFixed(1)+"%)").join(" / ")+". 자료판 "+historical.asOf+". 산식: "+method+" "+t.interpretation+" 한계: "+limit});
 }
 for(const [id,theme] of Object.entries(deliberationStudies)){
  const matches=research.crossSection.years.filter(y=>y.year===2026).flatMap(y=>y.cards.filter(c=>c.evidence.analysisId===id));
  if(matches.length!==1)throw Error("DELIBERATION_PUBLIC_STUDY_MISSING "+id);
  const c=matches[0],e=c.evidence;
  required([c.title,c.stat.label,c.stat.value,c.stat.unit,e.analysisId,e.source,e.period,e.sample,e.method,research.asOf],id);
  if(!Array.isArray(e.limitations)||!e.limitations.length)throw Error("DELIBERATION_STUDY_LIMIT_MISSING "+id);required(e.limitations,id);
  entries.push({id:"2026-"+id,theme,kind:"research-reference",sourceRefs:["T"],year:2026,sourceVersion:research.asOf,analysisId:id,source:e.source,period:e.period,sample:e.sample,stat:c.stat,method:e.method,limit:e.limitations.join(" "),text:"공개 연구 "+id+" · "+theme+" ("+c.title+"): "+c.stat.label+" "+c.stat.value+c.stat.unit+". "+e.sample+". 방법 및 결과: "+e.method+" 출처: "+e.source+"; 자료판 "+research.asOf+"; 조사기간 "+e.period+". 한계: "+e.limitations.join(" ")});
 }
 return entries;
}
const deliberationMetricDefs=[
 {id:"agenda",label:"제안 접수 확인율",numerator:"접수 확인이 통지된 유효 제안 수",denominator:"해당 기간의 고유 유효 제안 수",guard:"익명 또는 비공개 제안 경로; 개인별 제안 수나 참여율 목표 금지"},
 {id:"dissent",label:"이견 안전감",numerator:"사전 정의한 긍정 범주 유효 응답 수",denominator:"동일 이견 안전 문항의 유효 응답 수",guard:"자발적 익명 응답, 최소 공개 기준·재식별 심사, 무응답과 문제없음 구분"},
 {id:"choice",label:"자율적 선택 존중",numerator:"불참·거절에 따른 불이익이 없다고 답한 유효 응답 수",denominator:"동일 선택 존중 문항의 유효 응답 수",guard:"자발적 친목·행사 등 재량 활동 대상; 법정 의무의 일률적 거부권 아님"},
 {id:"reasons",label:"결정 이유 안내율",numerator:"채택·수정·미채택의 최종 결정 이유와 재검토 경로가 통지된 고유 제안 수(보류·이관 중간 통지 제외)",denominator:"처리기한이 도래한 고유 유효 제안 수",guard:"보류·이관 중간 통지 및 자발적 철회는 별도 상태 기록; 채택률 목표로 합의나 결론을 강제하지 않음"},
 {id:"execution",label:"합의 과제 이행 확인율",numerator:"담당·시한·실제 이행을 확인한 과제 수",denominator:"이행 시한이 도래한 고유 합의 과제 수",guard:"미이행 이유 및 자원 부족을 함께 기록; 개인 인사평가 금지"},
 {id:"support",label:"상향 지원 요청 결과 안내율",numerator:"상위기관의 결과·이유·재검토 경로가 안내된 요청 수",denominator:"처리시한이 도래한 고유 유효 지원 요청 수",guard:"학교가 실제 요청한 건만 집계; 학교 규모나 미참여를 요청으로 대체 금지"}
];
const deliberationRoles={
 school:"교직원 협의체가 의제를 제안하고 근거와 대안을 숙의한 뒤, 권한 있는 학교 운영주체가 채택·수정·보류·미채택의 이유를 안내하며 재검토 일정을 합의합니다. 학생 권리·안전·법정 책임을 존중하고 긴급 보호조치를 숙의 때문에 지연하지 않습니다.",
 office:"학교가 실제로 제기한 해결 요청을 지원청이 접수하고 공동행정·인력·교육활동 보호 지원을 협의합니다. 지원하지 못한 이유와 재검토 절차를 학교에 돌려주고 학교별 점수로 지원을 차별하지 않습니다.",
 province:"하위 학교와 지원청의 검증된 요청을 제도·인사·예산의 개선 의제로 상향 연결하고, 학교 대표와 다양한 의견을 가진 교직원이 실질적 대안을 숙의하도록 지원합니다. 소수 의견과 미채택 이유를 안전하게 기록합니다.",
 ministry:"학교에서 해결할 수 없는 공통 제도 문제를 법령·정책·재정 의제로 연결하고 교직원과 관련 이해관계자의 숙의 및 독립적 정책 시범평가를 제안합니다. 학교가 결정할 수 있는 사안은 자율성을 존중합니다.",
 national:"학교 현장의 경험과 검증된 상향 요청에서 국가 교육정책 의제를 발굴하고, 교육부·교육청의 응답과 이행을 점검하는 장기적 공적 환류를 제안합니다. 전국 대표성과 정책 인과효과는 별도 검증합니다."
};

// A proposal for future internal evaluation, not an installed case service.
// Boolean-only synthetic checks; never transmit personal narratives, identifiers or complaint details.
export function auditDeliberationFeedback(record){
 const fields=["urgent","received","scopeExplained","alternativesReviewed","dissentProtected","reasonGiven","reviewRouteGiven","resultNotified","nextReviewAgreed","implementationVerified","recipientAcknowledged","recipientFinalResponse"];
 const allowed=new Set(["outcome",...fields]);
 if(record===null)return "unmeasured";
 if(!record||typeof record!=="object"||Array.isArray(record)||Object.keys(record).some(k=>!allowed.has(k))||fields.some(k=>typeof record[k]!=="boolean")||!["pending","accepted","modified","declined","deferred","referred","withdrawn"].includes(record.outcome))throw Error("DELIBERATION_FEEDBACK_INVALID");
 if(record.urgent)return "urgent-protection-first";
 if(!record.received)return "receipt-unconfirmed";
 if(record.outcome==="withdrawn")return "withdrawn-not-success";
 if(record.outcome==="pending")return "open-review";
 if(!record.scopeExplained||!record.alternativesReviewed||!record.dissentProtected)return "deliberation-incomplete";
 if(!record.reasonGiven||!record.reviewRouteGiven||!record.resultNotified)return "feedback-incomplete";
 if(record.outcome==="deferred")return record.nextReviewAgreed?"deferred-open":"review-date-missing";
 if(record.outcome==="referred"){
  if(!record.recipientAcknowledged)return "referral-unconfirmed";
  return record.recipientFinalResponse?"referral-response-confirmed-not-implementation":"referred-open";
 }
 if(record.outcome==="declined")return "reasoned-nonadoption-not-success";
 return record.implementationVerified?"implementation-confirmed":"implementation-pending";
}
// Internal-only audit of already approved, non-identifying school-level totals.
// No raw case records or identifiers may be passed. Never publish this audit result directly.
export function auditSupportFeedbackCohort(rows, scope){
 const hold=reason=>({status:"withheld",reason,counts:null,finalRate:null,onTimeRate:null});
 const validId=x=>typeof x==="string"&&/^[A-Z0-9_-]+$/.test(x);
 const validDate=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 if(!Array.isArray(rows)||!scope||!/^\d{4}-(0[1-9]|1[0-2])$/.test(scope.period??"")||!validDate(scope.asOf)||scope.asOf.slice(0,7)<=scope.period||scope.definition!=="due-cohort-v1"||!Array.isArray(scope.expectedSchoolCodes)||!scope.expectedSchoolCodes.length||scope.expectedSchoolCodes.some(x=>!validId(x)))return hold("unverified-scope");
 const expected=new Set(scope.expectedSchoolCodes);
 if(expected.size!==scope.expectedSchoolCodes.length)return hold("duplicate-expected-school");
 const keys=["due","final","onTime","open","withdrawnAfterDue"];
 const allowed=new Set(["schoolCode","period","asOf","definition","approval","withdrawn","publicationSafe","completeSchoolCohort","deduplicatedRequests","sourceRef","sourceVersion",...keys]);
 const pools=new Map();
 for(const r of rows){
  if(!r||typeof r!=="object"||Array.isArray(r)||Object.keys(r).some(k=>!allowed.has(k))||!expected.has(r.schoolCode)||r.period!==scope.period||r.asOf!==scope.asOf||r.definition!==scope.definition||r.approval!=="public-approved"||r.withdrawn!==false||r.publicationSafe!==true||r.completeSchoolCohort!==true||r.deduplicatedRequests!==true||typeof r.sourceRef!=="string"||!r.sourceRef.trim()||typeof r.sourceVersion!=="string"||!r.sourceVersion.trim()||keys.some(k=>!Number.isSafeInteger(r[k])||r[k]<0)||r.onTime>r.final||!Number.isSafeInteger(r.final+r.open+r.withdrawnAfterDue)||r.final+r.open+r.withdrawnAfterDue!==r.due)return hold("invalid-or-unapproved-cohort");
  const signature=JSON.stringify([r.sourceRef,r.sourceVersion,...keys.map(k=>r[k])]);
  if(pools.has(r.schoolCode)&&pools.get(r.schoolCode).signature!==signature)return hold("conflicting-school-total");
  if(!pools.has(r.schoolCode))pools.set(r.schoolCode,{signature,counts:keys.map(k=>r[k])});
 }
 if(pools.size!==expected.size)return hold("incomplete-school-coverage");
 const counts=Object.fromEntries(keys.map(k=>[k,0]));
 for(const p of pools.values())for(const [i,k] of keys.entries()){counts[k]+=p.counts[i];if(!Number.isSafeInteger(counts[k]))return hold("unsafe-total");}
 if(!counts.due)return hold("zero-denominator");
 return {status:"audit-only",reason:null,counts,finalRate:counts.final/counts.due,onTimeRate:counts.onTime/counts.due};
}

// Internal only: compare approved snapshots of the SAME original due cohort.
// Equal aggregate totals cannot conceal a school-level denominator change.
// Reopening/corrections may be legitimate; a withheld result requests reconciliation, not blame.
export function auditSupportFeedbackStability(before, after, oldScope, newScope, identityReviews=null){
 const hold=reason=>({status:"withheld",reason});
 const a=auditSupportFeedbackCohort(before,oldScope), b=auditSupportFeedbackCohort(after,newScope);
 if(a.status!=="audit-only"||b.status!=="audit-only")return hold("unverified-snapshot");
 if(oldScope.period!==newScope.period||oldScope.definition!==newScope.definition||oldScope.asOf>=newScope.asOf)return hold("incomparable-snapshots");
 const old=new Map(before.map(r=>[r.schoolCode,r])), next=new Map(after.map(r=>[r.schoolCode,r]));
 if(old.size!==next.size||[...old.keys()].some(k=>!next.has(k)))return hold("changed-school-coverage");
 for(const [k,r] of old){
  const n=next.get(k);
  if(r.due!==n.due)return hold("school-denominator-drift");
  if(n.final<r.final||n.onTime<r.onTime||n.withdrawnAfterDue<r.withdrawnAfterDue)return hold("revision-or-reopening-review");
  if(n.onTime>r.onTime)return hold("timeliness-revision-review");
 }
 // Equal totals do not establish that the same underlying requests were retained.
 // Only non-identifying, independently reviewed school-level attestations are accepted.
 // This validator checks binding and flags, not the underlying request ledger.
 if(!Array.isArray(identityReviews))return hold("request-identity-unverified");
 const reviewFields=new Set(["schoolCode","period","definition","beforeAsOf","afterAsOf","beforeSourceRef","beforeSourceVersion","afterSourceRef","afterSourceVersion","approval","withdrawn","publicationSafe","independentlyReviewed","sameOriginalRequests","sourceRef","sourceVersion"]);
 const seen=new Set();
 for(const e of identityReviews){
  if(!e||typeof e!=="object"||Array.isArray(e)||Object.keys(e).some(k=>!reviewFields.has(k))||!old.has(e.schoolCode)||seen.has(e.schoolCode))return hold("invalid-identity-review");
  const r=old.get(e.schoolCode), n=next.get(e.schoolCode);
  if(e.period!==oldScope.period||e.definition!==oldScope.definition||e.beforeAsOf!==oldScope.asOf||e.afterAsOf!==newScope.asOf||e.beforeSourceRef!==r.sourceRef||e.beforeSourceVersion!==r.sourceVersion||e.afterSourceRef!==n.sourceRef||e.afterSourceVersion!==n.sourceVersion||e.approval!=="public-approved"||e.withdrawn!==false||e.publicationSafe!==true||e.independentlyReviewed!==true||e.sameOriginalRequests!==true||typeof e.sourceRef!=="string"||!e.sourceRef.trim()||typeof e.sourceVersion!=="string"||!e.sourceVersion.trim())return hold("invalid-identity-review");
  seen.add(e.schoolCode);
 }
 if(seen.size!==old.size)return hold("incomplete-identity-review");
 return {status:"audit-only",reason:null};
}

deliberationSources.DD5={label:"전북특별자치도고창교육지원청 학교 맞춤형 업무 지원 안내",url:"https://school.jbedu.kr/gce/MABAGCHBA/index.do",dataset:"학교업무지원센터 공식 업무안내 HTML",version:"게시·갱신일 미제공 / 2026-12-11 공식 페이지 본문 확인",method:"희망 학교의 한시적 지원 신청, 접수 및 학교와 센터 협의, 센터의 지원 안내, 방문 지원 후 만족도 확인 절차. 조사 표본·분자·분모·실측값 미제공.",limit:"고창 관할 서비스 안내 사례이며 타 관할의 신청 자격, 실제 처리·회신·지원시간, 만족도, 개선 효과나 차년도 사업 지속을 입증하지 않음. 법적 의무나 기한 신설 근거 아님."};
deliberationSources.DD6={label:"경상남도통영교육지원청 학교통합지원센터 교육활동지원",url:"https://tyedu.gne.go.kr/tyedu/cm/cntnts/cntntsView.do?cntntsId=4111&mi=7188",dataset:"학교통합지원센터 공식 교육활동지원 HTML",version:"게시·갱신일 미제공 / 2026-12-11 공식 본문 확인",method:"관내 유·초·중·고·특수학교 대상 학교 요청, 지원 내용·방법 협의, 맞춤 지원, 결과 정리와 후속 지원 모색 및 만족도 참여 절차 안내. 조사 표본·분자·분모·실측값 미제공.",limit:"통영 관할의 서비스 절차 안내이며 신청 가능 여부, 최종 회신율, 실제 지원 또는 업무경감 효과를 입증하지 않음. 타 관할·재외 적용 및 법정 의무 단정 금지."};
// Internal-only audit: one application-required programme, fixed period and verified school universe.
// Never pass individual respondents, cases or free text, and never publish this output directly.
export function auditSupportAccessCohort(rows,scope){
 const hold=reason=>({status:"withheld",reason,counts:null,eligibleNeed:null,nonApplicationRate:null,barrierNonApplicationRate:null,unmetRate:null});
 const id=x=>typeof x==="string"&&/^[A-Z0-9_-]+$/.test(x);
 const present=x=>typeof x==="string"&&!!x.trim();
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const scopeFields=new Set(["programmeId","programmeVersion","period","asOf","definition","applicationRequired","universeVerified","sourceRef","sourceVersion","expectedSchoolCodes"]);
 if(!Array.isArray(rows)||!scope||typeof scope!=="object"||Array.isArray(scope)||Object.keys(scope).some(k=>!scopeFields.has(k))||!id(scope.programmeId)||!present(scope.programmeVersion)||!/^\d{4}-(0[1-9]|1[0-2])$/.test(scope.period??"")||!date(scope.asOf)||scope.asOf.slice(0,7)<=scope.period||scope.definition!=="support-access-v1"||scope.applicationRequired!==true||scope.universeVerified!==true||!present(scope.sourceRef)||!present(scope.sourceVersion)||!Array.isArray(scope.expectedSchoolCodes)||!scope.expectedSchoolCodes.length||scope.expectedSchoolCodes.some(x=>!id(x)))return hold("unverified-scope");
 const expected=new Set(scope.expectedSchoolCodes);
 if(expected.size!==scope.expectedSchoolCodes.length)return hold("duplicate-expected-school");
 const states=["ineligible","eligibility-unknown","eligible-need-unknown","eligible-no-need","eligible-need-fully-met","eligible-need-partly-met","eligible-need-applied-unmet","eligible-need-applied-outcome-unknown","eligible-need-nonapplication-barrier","eligible-need-nonapplication-voluntary","eligible-need-nonapplication-reason-unknown"];
 const allowed=new Set(["schoolCode","programmeId","programmeVersion","period","asOf","definition","approval","withdrawn","publicationSafe","independentlyReviewed","sourceRef","sourceVersion","state"]);
 const pools=new Map();
 for(const r of rows){
  if(!r||typeof r!=="object"||Array.isArray(r)||Object.keys(r).some(k=>!allowed.has(k))||!expected.has(r.schoolCode)||r.programmeId!==scope.programmeId||r.programmeVersion!==scope.programmeVersion||r.period!==scope.period||r.asOf!==scope.asOf||r.definition!==scope.definition||r.approval!=="public-approved"||r.withdrawn!==false||r.publicationSafe!==true||r.independentlyReviewed!==true||!present(r.sourceRef)||!present(r.sourceVersion)||!states.includes(r.state))return hold("invalid-or-unapproved-classification");
  const signature=JSON.stringify([r.sourceRef,r.sourceVersion,r.state]);
  if(pools.has(r.schoolCode)&&pools.get(r.schoolCode).signature!==signature)return hold("conflicting-school-classification");
  if(!pools.has(r.schoolCode))pools.set(r.schoolCode,{signature,state:r.state});
 }
 if(pools.size!==expected.size)return hold("incomplete-school-coverage");
 const counts=Object.fromEntries(states.map(s=>[s,0]));
 for(const r of pools.values())counts[r.state]++;
 const unknown=counts["eligibility-unknown"]+counts["eligible-need-unknown"];
 const knownNeed=states.filter(s=>s.startsWith("eligible-need-")&&s!=="eligible-need-unknown").reduce((n,s)=>n+counts[s],0);
 const nonApplication=counts["eligible-need-nonapplication-barrier"]+counts["eligible-need-nonapplication-voluntary"]+counts["eligible-need-nonapplication-reason-unknown"];
 const unmet=counts["eligible-need-partly-met"]+counts["eligible-need-applied-unmet"]+nonApplication;
 const eligibleNeed=unknown?null:knownNeed;
 const usable=eligibleNeed!==null&&eligibleNeed>0;
 // Unknown outcome blocks the unmet rate; unknown nonapplication reason blocks the barrier rate.
 // A voluntary nonapplication is not a confirmed barrier; no-need and nonresponse are distinct.
 return {status:"audit-only",reason:unknown?"eligibility-or-need-unknown":!knownNeed?"zero-denominator":null,counts,eligibleNeed,nonApplicationRate:usable?nonApplication/eligibleNeed:null,barrierNonApplicationRate:usable&&!counts["eligible-need-nonapplication-reason-unknown"]?counts["eligible-need-nonapplication-barrier"]/eligibleNeed:null,unmetRate:usable&&!counts["eligible-need-applied-outcome-unknown"]?unmet/eligibleNeed:null};
}
deliberationSources.DD7={label:"OECD (2024), Modernising Access to Social Protection — Non-take-up and the digital transformation of social programmes",url:"https://www.oecd.org/en/publications/modernising-access-to-social-protection_af31746d-en/full-report/component-5.html",dataset:"OECD 사회보장 접근성 연구보고서 제2장, 비수급 및 접근 장벽",version:"2024-05-28 발행 / 2026-12-11 공식 HTML 확인",method:"기존 연구·국가별 제도와 행정자료·설문 기반 접근성 평가 사례 종합. 정보 부족, 신청 부담, 낙인, 기대 편익에 따른 비이용을 검토. 단일 학교 표본·분자·분모 해당 없음.",limit:"사회보장 분야의 연구를 학교지원 접근성 평가 설계에 응용하는 제안. 한국 학교의 실제 지원 자격·미충족률·원인·인과효과 또는 법정 신청 의무를 입증하지 않음."};
deliberationSources.DD8={label:"OECD (2026), Serving Citizens — Measurement, engagement & improvement",url:"https://www.oecd.org/en/publications/serving-citizens-2026_ecaa9c7e-en/full-report/measurement-engagement-improvement_8a5e3517.html",dataset:"OECD 공공행정서비스 측정 및 개선 지침",version:"2026년 발행 / 2026-12-11 공식 검색 발췌 확인; 직접 본문 열람 실패",method:"서비스 비이용자도 응답할 수 있는 조사 설계 및 접근 장벽 확인을 권고. 학교 표본·분자·분모·수치 미사용.",limit:"공식 검색 발췌 기반 방법론 참고. 원문 전체 미확인, 학교 직접 조사·효과 입증·법적 의무 아님."};

// Reference names from the official service page footer, not a confirmed applicant roster.
const uljinProgrammeRoster={region:"경북",office:"경상북도울진교육지원청",type:"공립",sourceRef:"DD9",publishedCount:13,names:["울진초등학교","울진남부초등학교","평해초등학교","월송초등학교","부구초등학교","삼근초등학교","노음초등학교","매화초등학교","기성초등학교","온정초등학교","죽변초등학교","후포초등학교","후포동부초등학교"]};
export function auditSupportProgrammeRoster(directory,rule=uljinProgrammeRoster){
 const hold=reason=>({status:"withheld",reason,sourceRef:rule?.sourceRef??null,officialCount:null,directoryCount:null,exactNameMatches:null,officialOnly:null,directoryOnly:null,actualEligibility:null});
 const str=x=>typeof x==="string"&&!!x.trim();
 if(directory?.schema_version!==2||directory.source!=="public.schools"||!Array.isArray(directory.rows)||directory.count!==directory.rows.length||!rule||![rule.region,rule.office,rule.type,rule.sourceRef].every(str)||!Array.isArray(rule.names)||!rule.names.length||!rule.names.every(str)||new Set(rule.names).size!==rule.names.length||rule.publishedCount!==rule.names.length)return hold("unverified-roster");
 const ids=new Set();
 for(const r of directory.rows){if(!Array.isArray(r)||r.length!==5||!r.slice(0,4).every(str)||!(str(r[4])||(r[2]==="재외한국학교"&&r[4]===null))||!/^[A-Z0-9]{7}$/.test(r[0])||ids.has(r[0]))return hold("invalid-directory");ids.add(r[0]);}
 const candidates=directory.rows.filter(r=>r[2]===rule.region&&r[3]===rule.office&&r[4]===rule.type);
 const localNames=new Set(candidates.map(r=>r[1]));
 if(localNames.size!==candidates.length)return hold("ambiguous-name-in-jurisdiction");
 const official=new Set(rule.names),exact=rule.names.filter(n=>localNames.has(n)).length,match=exact===official.size&&exact===localNames.size;
 return {status:match?"name-match-only":"reconciliation-required",reason:match?null:"name-membership-mismatch",sourceRef:rule.sourceRef,officialCount:official.size,directoryCount:localNames.size,exactNameMatches:exact,officialOnly:official.size-exact,directoryOnly:localNames.size-exact,actualEligibility:null};
}
deliberationSources.DD9={label:"경상북도울진교육지원청 지역문화탐방 지원 안내",url:"https://www.gbe.kr/uj/cm/cntnts/cntntsView.do?cntntsId=6354&mi=16462",dataset:"공식 HTML 지원대상·지원내용 및 하단 관내학교명 참고 목록",version:"담당자 업데이트 2026-03-12 / 2026-12-11 웹 본문 확인",method:"관내 공립 초등학교 신청교의 특정 학년 대상 코스 개발·인력 지원; 학교가 인솔·예산 집행. 안내상 관내 공립 초등학교 13개교(분모는 안내상 학교, 수혜·신청·필요 학교 수 미제공). 하단 학교명 목록은 정확 명칭 대조에만 사용.",limit:"하단 목록은 확정 자격·신청 명부 아님. 개명·분교·폐교·기준시점 차이와 실제 해당 학년·신청·수혜·예산·차년도 시행은 별도 검증. 타 지역 적용 금지."};
deliberationSources.DD10={label:"전북특별자치도군산교육지원청 전북에듀페이 업무 지원",url:"https://school.jbedu.kr/jbgse/MABBAACACAE/index.do",dataset:"학교업무지원센터 공식 HTML 대상·시기·업무절차",version:"게시·갱신일 미제공 / 2026-12-11 웹 본문 확인",method:"시스템 입력자료 작성 지원은 신청한 공·사립 초·중·고·특수학교 대상. 입학지원금은 별도 학생 대상 사업으로 구분. 학교·센터·학생 또는 보호자의 처리 단계 구분.",limit:"확정 학교 명부·신청 수·실제 업무지원·절감시간·예산·차년도 시행 미제공. 학생 지원금과 학교 행정지원은 다른 모집단. 학생·보호자 개인자료 미수집."};
export function supportProgrammeReferenceIds(s){
 if(s.region==="경북"&&s.office==="경상북도울진교육지원청")return ["DD9"];
 if(s.region==="전북"&&s.office==="전북특별자치도군산교육지원청")return ["DD10"];
 return [];
}
export function appendSupportProgrammeReferences(plan,sourceIds,rosterAudit){
 const ids=[...new Set(sourceIds)].sort();
 if(ids.some(id=>!["DD9","DD10"].includes(id)))throw Error("SUPPORT_PROGRAMME_SOURCE_INVALID");
 const entries=ids.map(id=>{
  const detail=id==="DD9"?"울진 지역문화탐방 지원은 관내 공립 초등학교 중 신청 학교의 특정 학년이 대상이며, 센터의 코스·인력 지원과 학교의 인솔·예산 책임이 구분됩니다. "+(rosterAudit?.status==="reconciliation-required"?"공식 안내 하단 학교명 목록과 개발 명부의 학교명이 일치하지 않아 전체 대상 명부 확정을 보류합니다.":"공식 안내 하단 학교명 목록의 동일성만으로 실제 신청 자격을 확정하지 않습니다.")+" 개명·분교·폐교·기준시점 및 해당 학년을 관할 기관과 재확인합니다.":"군산 에듀페이의 학교 행정자료 작성 지원은 신청한 공·사립 학교에 대한 사업이며, 학생 입학지원금 지급과 다른 대상·처리절차입니다. 지원 대상 학교 명부, 학교의 실제 지원 필요와 신청 여부, 행정지원 결과를 각각 확인하고 학생·보호자 개인자료는 수집하지 않습니다.";
  return {id:"followup-programme-"+id,kind:"proposal",sourceRefs:id==="DD9"?["D","E",id]:["E",id],text:"관할 사업 자격 확인 제안 — "+detail+" 안내만으로 현재 신청 가능성, 학교별 실제 수혜 또는 업무절감, 차년도 사업 지속을 확정하지 않습니다. 실제 분자·분모·지원 시간·예산은 미제공."};
 });
 if(!entries.length)return plan;
 if(plan.followup.entries.some(x=>x.id.startsWith("followup-programme-")))throw Error("DUPLICATE_PROGRAMME_REFERENCE");
 plan.followup.entries.push(...entries);plan.entries.push(...entries);
 plan.followup.sourceRefs=[...new Set(plan.followup.entries.flatMap(e=>e.sourceRefs))];
 plan.sourceRefs=[...new Set(plan.entries.flatMap(e=>e.sourceRefs))];
 return plan;
}

const followupResponsibility={
 school:"교직원 협의체·권한 있는 학교 운영주체 / 학교 자체 해결이 어렵다면 관할 지원기관",
 office:"교육지원청 담당부서·학교지원 담당 / 학교별 요청을 확인하고 상위 교육청과 협의",
 province:"교육청 소관 부서·예산 및 인사 담당 / 학교·지원청에 결과와 제약을 회신",
 ministry:"교육부 소관 정책·법령·재정 담당 / 현장 대표와 관련 이해관계자 의견 검토",
 national:"정책 소관 기관·독립 평가 주체 / 하위기관에 개선 결과와 남은 문제 환류"
};
export function buildDeliberationFollowup(level,region,references){
 const owner=followupResponsibility[level];
 if(!owner)throw Error("DELIBERATION_FOLLOWUP_LEVEL_INVALID");
 const checkRefs=["2025-Q19","2025-Q21","2025-Q11","2025-Q13","2025-Q25","2026-H001·H012 관련 분석"];
 if(!checkRefs.every(id=>references.some(e=>e.id===id)))throw Error("DELIBERATION_FOLLOWUP_EVIDENCE_MISSING");
 const e=(id,text,sourceRefs=["E","DD2","DD3"])=>({id:"followup-"+id,kind:"proposal",sourceRefs,text});
 const entries=[
 e("receipt","숙의 실행대장 제안 — 접수: "+owner+". 구성원이 의제를 안전하게 제안할 수 있도록 익명 또는 비공개 접수와 결과 확인 경로를 마련합니다. 내부 고유 과제 식별자로 중복을 확인하되 공개 보고서에는 제안 원문·식별자·민감 사건 정보를 수록하지 않습니다."),
 e("scope","숙의 실행대장 제안 — 범위와 근거: 결정 가능한 범위, 법정 권한과 학생·관련 구성원의 권리, 필요한 정보와 자원, 서로 다른 대안을 먼저 확인합니다. 합의되지 않은 이견과 자발적 활동의 불참을 보호하며 긴급 보호조치를 지연하지 않습니다. "+(region==="재외한국학교"?"현지 운영주체·적용 법률은 별도 확인합니다.":"권한 있는 담당기관과 실제 적용 규정을 확인합니다.")),
 e("decision","숙의 실행대장 제안 — 결정 및 이유: 채택·수정·미채택·보류·상급기관 이관·자발적 철회로 구분합니다. 결정 이유, 통지 여부, 재검토 경로를 기록하되 모든 의견의 채택을 강제하지 않습니다. 보류는 완료가 아니며 다음 검토 시점을 합의합니다. 철회도 개선 성공으로 집계하지 않습니다."),
 e("transfer","숙의 실행대장 제안 — 지원 이관: 실제 요청의 관할·접수 확인·담당·답변 기한을 확인합니다. 단순 전달은 처리 완료가 아닙니다. 상위기관의 답변과 그 이유를 학교에 회신하고, 자원 부족이나 미해결 사유를 재검토합니다. 접수 완료·최종 답변·실제 이행을 각각 구별합니다."),
 e("closure","숙의 실행대장 제안 — 이행과 재개: 채택 또는 수정된 과제는 실제 이행의 확인 근거가 있을 때만 이행 확인으로 기록합니다. 이유 있는 미채택은 응답 절차를 충족할 수 있으나 개선 성공이 아닙니다. 답변만 받은 이관 과제도 실제 이행으로 간주하지 않습니다. 미해결·미이행 사유는 다음 숙의 의제로 돌려줍니다."),
 e("selection","반증 질문 — 소리 내기 쉬운 의견만 수집하고 있지 않은가? 의견 제출 여부와 교직문화 경험이 관련되는지 독립 검토하고, 긍정·부정·상반된 경험 및 미응답의 여러 가능성을 고려합니다. 주관식 작성자의 경험을 전체 구성원으로 일반화하지 않습니다. 기존 공개 연구의 협의 의견 반영·이견 안전감·업무분장 공정성·참여 자율성은 확인 의제를 정하는 근거이며, 미승인 질적·양적 집계는 전재하지 않습니다.",["E","X","T","PS2","V2","DD3"]),
 e("cohort","상향 지원 요청 환류의 기한 코호트 제안 — 기존 요청대장에서 최초 합의 또는 법정 답변기한이 해당 월에 도래한 고유 유효 요청을 기준으로, 관측 마감일까지 결과·이유·재검토 경로가 학교에 전달된 최종 답변과 기한 내 답변을 분리합니다. 보류·단순 이관·접수 확인은 최종 답변이 아닙니다. 기한 전 자발적 철회는 별도 근거로 제외하고 기한 후 철회는 원래 분모에 남겨 별도 상태로 확인합니다. 기한 변경으로 지연을 지우지 않습니다. 학교 간 동일 정의·기준월·마감일의 승인된 안전 집계만 학교코드별 중복 제거하여 합산하고, 누락·충돌·철회·소수 또는 식별 위험·분모 없음은 보류합니다. 회신은 실제 지원이나 개선 효과와 다르며 법정 처리기한을 새로 정하는 제안이 아닙니다. 실제 기록·분자·분모·값 미제공."),
 e("stability","동일 기한 코호트의 후속 점검 제안 — 최초 관측 마감 이후의 추가 회신은 같은 최초 기한·학교 범위에서 추적합니다. 상위기관 총계가 같아도 학교별 분모 변동을 확인하며, 기한 내 회신 수의 뒤늦은 수정·재개·철회 변경은 정정 근거를 확인하기 전 비교를 보류합니다. 같은 분모라도 기존 요청이 다른 요청으로 바뀌었을 수 있으므로 원래 요청 집합의 동일성을 독립 검토한 비식별 학교 단위 증빙이 없으면 추세 비교를 보류합니다. 요청 식별자나 원문을 공개하지 않습니다. 실제 기록과 원자료 확인 전 개선 추세를 주장하지 않습니다."),
 ...(region==="재외한국학교"?[]:[e("service-reference","국내 절차 참고 사례 — 고창교육지원청은 자체 해결이 어려운 교육활동 관련 업무에 대해 희망 학교의 신청, 접수와 협의, 지원 안내, 방문 지원 및 만족도 확인 절차를 안내합니다. 이는 고창 관할의 안내 사례이며 다른 학교의 신청 자격·실제 회신·이행 또는 개선 효과를 의미하지 않습니다. 관할 기관의 현재 절차를 별도 확인하고, 지원받지 못한 요청과 미응답을 만족도 결과에서 구분합니다.",["E","DD5"])]),
 ...(region==="재외한국학교"?[]:[e("service-followthrough","국내 절차 참고 사례 — 통영교육지원청의 교육활동지원 안내는 요청 사항 검토·지원 협의 후 지원 결과 정리와 후속 지원 모색을 포함합니다. 최초 요청과 후속 요청의 관계를 내부적으로 확인하고, 만족도 조사에 참여하지 않았거나 지원받지 못한 학교의 경험을 구분합니다. 통영 관할 안내 사례이지 실제 성과 또는 타 관할 지원 자격을 의미하지 않습니다.",["E","DD6"])]),
 e("access","지원 사각지대 점검 제안 — 지원사업별 신청 요건과 대상 학교 명부를 먼저 확인한 후, 신청 학교뿐 아니라 비신청 학교에 자발적·안전한 의견 제출 기회를 제공합니다. 신청이 필요한 사업에서 지원 자격 미확인·필요 여부 미확인·필요 없음·필요하지만 비신청(확인된 장벽, 자발적 선택, 이유 미확인)·신청 후 미지원·부분 지원·충족·지원 결과 미확인을 구분합니다. 정보 접근, 신청 부담, 불이익 우려, 기대 효용은 검증 질문이며 실제 원인으로 단정하지 않습니다. 미신청·무응답을 필요 없음으로 치환하거나 자발적 신청 거절을 실패 또는 의무 불이행으로 평가하지 않습니다. "+(region==="재외한국학교"?"현지 운영주체와 신청 요건을 별도 검토합니다.":"관할 지원기관과 사업별 실제 신청 요건을 확인합니다."),["E","DD7","DD8"]),
 e("access-aggregation","지원 사각지대 상향 검토 제안 — "+owner+". 동일 사업·자격 기준판·기간·학교 범위에서 공개 승인되고 독립 검토된 안전한 학교 단위 분류만 고유 학교코드로 중복 제거합니다. 학교 범위 누락·충돌·철회·개인 추론 위험은 보류합니다. 자격 또는 필요 여부 미확인 학교가 있으면 전체 필요 학교 분모에 대한 비율을 보류하고, 미신청 사유 미확인은 장벽 비율을, 지원 결과 미확인은 미충족률을 보류합니다. 사업 간 학교 수를 합산하지 않으며 미신청 자체를 지원기관의 책임이나 실제 개선 효과로 해석하지 않습니다. 실제 분자·분모·값·관측 기간 미제공.",["E","DD7","DD8"]),
 e("audit","추가 점검 제안: 처리기한이 도래한 고유 유효 제안 대비 최종 이유·재검토 경로 통지 건의 비율, 기한이 지났지만 해결되지 않은 고유 제안의 비율, 이관한 고유 요청 대비 상위기관의 최종 답변을 확인한 비율을 서로 구분합니다. 최종 통지는 실제 이행의 대체 지표가 아닙니다. 측정 기간·분자·분모·실측값은 미제공이며 분모 없음 또는 공개 보호 미충족 시 보류합니다.")
 ];
 const measures=[
 {id:"final-response",numerator:"최종 결정의 이유·재검토 경로가 통지된 고유 유효 제안 수(보류 제외)",denominator:"처리기한이 도래한 고유 유효 제안 수"},
 {id:"overdue-open",numerator:"기한이 지났지만 미해결인 고유 유효 제안 수",denominator:"처리기한이 도래한 고유 유효 제안 수"},
 {id:"referral-response",numerator:"관측 마감일까지 상위기관의 최종 답변·이유·재검토 경로를 학교에 회신한 고유 요청 수",denominator:"최초 답변기한이 해당 기간에 도래한 고유 유효 이관 요청 수(기한 전 자발적 철회 제외)"},
 {id:"referral-on-time",numerator:"최초 답변기한 내 최종 답변·이유·재검토 경로를 학교에 회신한 고유 요청 수",denominator:"동일 기한 코호트의 고유 유효 이관 요청 수"},
 {id:"support-nonapplication",numerator:"지원 자격 및 필요가 확인되었으나 신청하지 않은 고유 학교 수",denominator:"동일 신청 필수 사업·기간의 지원 자격 및 필요 확인 고유 학교 수",sourceRefs:["E","DD7","DD8"]},
 {id:"support-barrier-nonapplication",numerator:"확인된 접근 장벽으로 신청하지 않은 고유 학교 수",denominator:"동일 신청 필수 사업·기간의 지원 자격 및 필요 확인 고유 학교 수",sourceRefs:["E","DD7","DD8"]},
 {id:"support-unmet-need",numerator:"지원 필요가 확인되었으나 충족되지 않았거나 일부만 충족된 고유 학교 수(자발적 미신청은 별도 분류)",denominator:"동일 신청 필수 사업·기간의 지원 자격 및 필요 확인 고유 학교 수",sourceRefs:["E","DD7","DD8"]}
 ].map(m=>({...m,period:null,observedNumerator:null,observedDenominator:null,observedValue:null,status:"unmeasured",formula:"분자/분모×100; 분모 없음·공개 보호 미충족 시 보류",sourceRefs:m.sourceRefs??["E","DD3"]}));
 return {schema:"beagu.deliberation-followup.v1",status:"proposed-internal-process",actualCaseCount:null,actualClosureCount:null,actualImplementationCount:null,cohortAudit:auditSupportFeedbackCohort([],null),supportAccessAudit:auditSupportAccessCohort([],null),owner,referenceIds:checkRefs,measures,entries,publication:"제안 틀만 공개; 개별 사건·원문·식별자·미승인 집계 금지",sourceRefs:[...new Set(entries.flatMap(x=>x.sourceRefs))]};
}


// Evaluation design is shared, but responsibilities and evidence are scope-specific.
// All observations remain null. An absent evidence record is not a negative outcome.
export function buildDeliberationCognitiveProtocol(level){
 const roles={school:"독립 면담 담당자와 자발적 교직원",office:"학교 요청 시 독립 면담 지원 및 공통 오류 유형 확인",province:"다양한 학교 규모·지역·직무에서 문항 해석 차이 검토",ministry:"독립 평가기관 선정과 평가 결과 검토",national:"독립 기관의 재현성·대표성·비용 검토"};
 if(!Object.hasOwn(roles,level))throw Error("DELIBERATION_COGNITIVE_SCOPE_INVALID");
 return {schema:"beagu.deliberation-cognitive-protocol.v1",status:"proposal-not-validated",owner:roles[level],
  sampling:"다양한 학교 규모·지역·직무와 협의 경험을 고려한 자발적 목적표집. 대표성 추정이나 학교 간 순위 산출 목적이 아님; 실제 모집 수·표본·기간 미제공",
  probes:[
   {id:"comprehension",question:"문항의 결정에 영향을 줄 기회와 업무 부담은 무엇을 뜻한다고 이해했습니까?",check:"발언 기회와 영향 기회를 구분하고 실제 채택 여부와 혼동하지 않는지 검토"},
   {id:"recall",question:"어느 기간의 어떤 협의 경험을 떠올렸습니까?",check:"기간 경계·대상 사안·경험 없음의 해석 차이 검토"},
   {id:"judgment",question:"어떤 경험을 근거로 판단했습니까?",check:"최근 사건의 과도한 영향, 보복 우려, 시간과 주관적 부담 혼동 검토"},
   {id:"response",question:"선택한 응답 범주는 판단을 충분히 표현합니까?",check:"해당 없음·응답 거부·중립을 구분하고 답변 강요 금지"}
  ],
  decision:"문항별 해석 차이·회상 오류·판단·응답 범주 문제를 독립적으로 비교하고, 반증 사례를 보존하며 수정 후 재검토. 문항 또는 척도·기간이 바뀌면 판본을 구분하고 비교 가능성을 다시 확인",
  privacy:"학교명·개인 식별정보·면담 원문·소수집단 결과를 공개 또는 상향 전송하지 않음. 안전한 비식별 오류 유형만 보호 심사 후 검토",
  observedSample:null,observedError:null,observedValidity:null,approvedVersion:null,sourceRefs:["PS11","PS12","E"]};
}

export function buildDeliberationBurdenCheck(level){
 const owners={school:"학교 교직원 협의체와 독립 검토 담당",office:"교육지원청 지원 담당",province:"교육청 정책·인력·예산 담당",ministry:"교육부와 독립 평가기관",national:"독립 평가기관과 교육행정·교직원 대표"};
 if(!Object.hasOwn(owners,level))throw Error("DELIBERATION_BURDEN_SCOPE_INVALID");
 const sourceRefs=["E","DD4","PS9","PS10","PS11","PS12"];
 const common={periodStart:null,periodEnd:null,sourceRevision:null,observedNumerator:null,observedDenominator:null,observedValue:null,status:"unmeasured",sourceRefs};
 const measures=[
 {id:"gross-time",label:"숙의 관련 업무시간",numerator:"사전 정의한 숙의 관련 준비·협의·기록·후속조치에 실제 사용한 비중복 인분 합계",denominator:"해당 기간의 완전한 자발적 기록을 제공한 교직원-주 수",unit:"분/교직원-주",formula:"분자/분모",guard:"동시에 수행한 업무는 중복 합산하지 않고, 휴직·기록 누락·미참여를 시간 없음으로 치환하지 않음"},
 {id:"displaced-time",label:"기존 업무 대체시간",numerator:"숙의 도입과 함께 실제 폐지·간소화된 기존 업무에서 비교 가능한 기록으로 확인한 절감 인분 합계",denominator:"동일 기간·동일 정의로 숙의시간과 절감시간 모두 검증된 교직원-주 수",unit:"분/교직원-주",formula:"분자/분모",guard:"예상 절감·계획만으로 계산 금지; 숙의시간 전체 표본과 분모가 다르면 직접 차감하지 않음"},
 {id:"influence",label:"실질적인 결정 영향 기회 인식",numerator:"결정 전에 해당 결정에 영향을 줄 실질적 기회가 있었다고 인식한 사전 정의 긍정 범주의 유효 응답 수",denominator:"같은 문항·척도·기간의 자발적 유효 응답 수",unit:"%",formula:"분자/분모×100",guard:"단순 발언 기회·회의 횟수·채택률·전원 동의로 대체하지 않으며 실제 법적 권한이나 객관적 영향력 실측으로 해석하지 않음"},
 {id:"perceived-burden",label:"숙의로 인한 부담 증가 인식",numerator:"숙의 절차로 업무 부담이 늘었다는 사전 정의 긍정 범주의 유효 응답 수",denominator:"같은 부담 문항·척도·기간의 자발적 유효 응답 수",unit:"%",formula:"분자/분모×100",guard:"시간과 주관적 부담을 구분하고 영향 기회 문항의 응답자와 동일하다고 가정하지 않음"}
 ].map(m=>({...m,...common}));
 const followup={baseline:"사전 합의한 동일 길이·유사 학사 일정의 도입 전후 기간을 비교; 학교별 실제 자료가 없으면 보류",netTime:"검증된 동일 교직원-주 집단에서 도입 후 숙의 관련 시간과 도입 전 해당 시간의 차이를 계산하고 실제 대체시간을 차감; 집단·기간·정의가 다르면 보류. 단순 전후 변화는 인과효과 아님",decision:"부담 증가 또는 실질적 영향 기회·이견 안전감·이행의 미개선이 확인되면 협의의 의제·범위·방법·시간 배분을 재검토하고 기존 불필요한 업무를 감축. 서로 상반되는 지표도 별도 보존",aggregation:"학교별 승인된 동일 정의·기간의 안전한 비식별 분자·분모만 고유 학교코드로 중복 없이 상향 검토; 개인 기록 전송·비율 단순 평균·미측정의 0 치환 금지",observedNetTime:null,observedEffect:null};
 const entries=[...measures.map(m=>({id:"burden-check-"+m.id,kind:"proposal",sourceRefs,text:"숙의 부담과 영향력 점검 제안 — "+m.label+": "+m.numerator+" / "+m.denominator+" ("+m.unit+", "+m.formula+"). "+m.guard+". 실제 기간·자료판·분자·분모·값 미제공; 분모 없음 또는 공개 보호 미충족 시 보류."})),{id:"burden-check-followup",kind:"proposal",sourceRefs,text:"숙의 부담과 영향력 환류 제안 — 담당: "+owners[level]+". "+followup.baseline+". "+followup.netTime+". "+followup.decision+". "+followup.aggregation+". 학교만족도와 현재학교 계속근무의향은 별도 추적; 순업무시간·효과 실측 미제공."}];

 const pilotRoles={
  school:"기존 업무분장·협의 결과 기록으로 확인 가능한 사항은 다시 묻지 않고, 개인 기록을 새로 작성시키기 전에 학교 구성원의 자발적 협의로 필요성을 확인",
  office:"학교가 요청하면 기존 자료 활용·문항 이해도 검토를 지원하고, 개별 교원의 응답·시간 기록을 제출받지 않음",
  province:"중복 조사와 보고 요구를 정리하고 학교가 선택할 수 있는 공통 정의와 독립 지원을 제공",
  ministry:"공개경쟁으로 선정된 독립 평가기관과 자발적 시범사업의 측정 부담·타당성·결과 이용 여부를 평가",
  national:"독립 평가기관이 측정 부담과 대표성·지역별 접근성의 균형 및 비용효과를 검토하고 검증 전 전국 확산을 보류"
 };
 const pilot={
  schema:"beagu.deliberation-lightweight-pilot.v1",status:"proposal-not-validated",role:pilotRoles[level],
  existingRecords:"기존의 적법하고 비식별화된 업무·협의 기록을 우선 사용하되 개인별 시간 추정 또는 회의시간×참석자 수를 실제 개인-주 기록으로 간주하지 않음",
  optionalTimeSample:"기존 근거가 부족하면 자발적 제한 기간의 간소한 시간기록을 시범적으로 검토; 동일 정의·기간의 비교 가능성 및 중복 기록 여부를 먼저 검증. 상시 일지나 출석·업무 감시 요구 금지",
  draftItems:[
   {id:"influence",text:"해당 기간 학교의 협의 과정에서 결정에 영향을 줄 실질적인 기회가 있었습니까?",scale:"사전 검증된 동일 순서형 척도; 해당 없음·응답하지 않음 별도",status:"draft-not-validated"},
   {id:"perceived-burden",text:"해당 기간 숙의 과정으로 인해 업무 부담이 늘었다고 느꼈습니까?",scale:"사전 검증된 동일 순서형 척도; 해당 없음·응답하지 않음 별도",status:"draft-not-validated"}
  ],
  testing:"실제 조사 전 자발적 인지면담·사용성 검사로 문항 이해, 회상 기간, 응답 척도와 부담을 점검하고 불필요한 문항·중복 연락을 줄임. 별도 보호 심사 및 독립 타당화 전 공개 수치 산출 금지",
  costGuard:"측정 자체의 소요시간과 불편은 숙의 운영시간과 구분; 시범 검토에서 부담·누락·중복이 확인되면 문항이나 기록 요구를 줄이고 필요성이 입증되지 않으면 중단. 응답·불참·중단에 인사상 불이익 금지",
  privacy:"응답 및 개인 시간기록은 공개·상향 전송하지 않음; 적법한 내부 보관과 폐기 기준을 사전 확인. 충분한 보호와 승인 확인 전 학교별 공개 수치는 보류",
  cognitiveProtocol:buildDeliberationCognitiveProtocol(level),
  observedCompletionTime:null,observedPilotBurden:null,observedValidity:null,sourceRefs
 };
 entries.push({id:"burden-check-lightweight-pilot",kind:"proposal",sourceRefs,text:"저부담 측정 시범 제안 — "+pilot.role+". "+pilot.existingRecords+". "+pilot.optionalTimeSample+". "+pilot.testing+". "+pilot.costGuard+". "+pilot.privacy+". 소요시간·시범 부담·타당성 실측 미제공."},
 {id:"burden-check-draft-items",kind:"proposal",sourceRefs,text:"인지·사용성 검토용 미검증 문항 초안 — "+pilot.draftItems.map(x=>x.text+" ("+x.scale+")").join(" / ")+". 자발적 참여, 미응답과 해당 없음은 유효 응답에서 제외하고 긍정·부정으로 치환하지 않음. 기존 검증 문항과 중복되면 재사용 검토; 실제 시행·표본·분자·분모·결과 미제공."});
 const cognitive=pilot.cognitiveProtocol;
 entries.push({id:"burden-check-cognitive-protocol",kind:"proposal",sourceRefs,text:"독립 문항 타당화 준비 — 담당: "+cognitive.owner+". "+cognitive.sampling+". "+cognitive.probes.map(p=>p.question+" "+p.check).join(" / ")+". "+cognitive.decision+". "+cognitive.privacy+". 실제 표본·오류·타당성·승인 판본 미제공."});
 return {schema:"beagu.deliberation-burden-check.v1",level,owner:owners[level],status:"proposal-unmeasured",measures,followup,pilot,entries,sourceRefs};
}

export function assertDeliberationBurdenPresentation(report){
 const expected=buildDeliberationBurdenCheck(report.level);
 const plan=report.deliberativePlan,actual=plan?.participationEvaluation?.burdenCheck;
 const fail=()=>{throw Error("DELIBERATION_BURDEN_PRESENTATION_INVALID")};
 const pick=xs=>Array.isArray(xs)?xs.filter(e=>typeof e?.id==="string"&&e.id.startsWith("burden-check-")):null;
 if(JSON.stringify(actual)!==JSON.stringify(expected)||JSON.stringify(pick(plan?.entries))!==JSON.stringify(expected.entries)||JSON.stringify(pick(plan?.participationEvaluation?.entries))!==JSON.stringify(expected.entries))fail();
 if(report.level==="school"){
  const child=report.improvementPlan?.deliberativePlan;
  if(JSON.stringify(child?.participationEvaluation?.burdenCheck)!==JSON.stringify(expected)||JSON.stringify(pick(child?.entries))!==JSON.stringify(expected.entries)||JSON.stringify(pick(child?.participationEvaluation?.entries))!==JSON.stringify(expected.entries))fail();
 }
 const ss=report.sections?.filter(s=>s.heading==="상향식 숙의민주적 교직문화 — 연구 근거와 실행");
 if(!Array.isArray(ss)||ss.length!==1||!Array.isArray(ss[0].body)||!Array.isArray(ss[0].provenance)||ss[0].body.length!==ss[0].provenance.length)fail();
 for(const e of expected.entries){
  const hits=ss[0].body.flatMap((p,i)=>p===e.text?[i]:[]);
  if(hits.length!==1)fail();
  const p=ss[0].provenance[hits[0]];
  if(p?.kind!=="proposal"||JSON.stringify(p.sourceRefs)!==JSON.stringify(e.sourceRefs)||e.sourceRefs.some(id=>!report.numericProvenance?.catalog?.[id]))fail();
 }
}

export function buildParticipationValueEvaluation(level){
 const roles={
 school:{owner:"학교 교직원 협의체와 독립 검토 담당",design:"의제·결정 범위·자료 접근·불참 보호를 사전에 공개하고, 대표성 한계와 조사 누락을 기록",experience:"자발적 익명 의견과 협의 절차 기록으로 이견의 안전·발언 기회·거절 존중을 확인",impact:"제안 처리 이유·합의 이행·지원 요청 답변을 확인하고 만족도와 현재학교 계속근무의향을 별도 평가"},
 office:{owner:"교육지원청 지원 담당과 이해관계에서 독립된 검토자",design:"학교별 지원 요청·접근 장벽 및 누락을 학교코드로 중복 없이 확인",experience:"지원 요청 절차의 안전성과 접근성을 익명 점검하고 불참 학교에 불이익을 주지 않음",impact:"학교에 전달한 지원 결과·미해결 사유를 추적하고 시도교육청에 미충족 지원을 환류"},
 province:{owner:"교육청 정책·예산 담당과 독립 평가 담당",design:"지역·규모별 지원 기준과 재원·인력의 제약을 공개하고 누락 범위를 점검",experience:"학교·지원청이 지원 기준에 이견을 제기하고 재검토를 요청할 수 있는지 확인",impact:"지원 접근 격차와 인력·예산 조정의 실제 이행을 확인하고 교육부에 제도 개선을 제안"},
 ministry:{owner:"교육부와 공개 경쟁으로 선정된 독립 평가기관",design:"시범사업의 표본·동등성·보호 기준과 평가계획을 사전 등록하고 발행자 이해관계를 공개",experience:"교원·학교·행정기관의 자발적 참여와 이견 보호를 다원적 방법으로 확인",impact:"사전 지정 비교집단과 결과변수별 효과·불확실성 및 반증을 평가하고 확대·수정·중단 이유를 공개"},
 national:{owner:"독립 평가기관과 교육행정·교직원 대표",design:"지역 격차·대표성·재외학교 관할·장기 성과의 평가 범위를 명시",experience:"지역과 학교 유형별 참여 장벽 및 소수 의견의 보호 여부를 독립적으로 검토",impact:"정책 실행과 장기 사회적 가치의 근거를 구분하며 효과 미확인·불리한 결과를 포함해 다음 정책에 환류"}
 };
 const r=roles[level];if(!r)throw Error("PARTICIPATION_EVALUATION_SCOPE_INVALID");
 const phases=[{id:"design",label:"설계의 공정성",check:r.design,evidence:"사전 계획서와 비식별 운영 기준",observation:null},{id:"experience",label:"참여 경험",check:r.experience,evidence:"자발적 익명 확인과 비식별 절차 점검",observation:null},{id:"impact",label:"실행과 환류",check:r.impact,evidence:"처리·이행 기록과 독립 평가",observation:null}];
 const entries=[{id:"participation-eval-boundary",kind:"proposal",sourceRefs:["E","DD4"],text:"참여의 효용은 응답 건수나 학교 순위가 아니라 개선에 활용할 수 있는 근거와 실제 후속 조치로 평가합니다. 배구지수 발행자는 참여 확대의 이해관계가 있으므로 자체 홍보·진단의 가치와 독립적으로 확인된 효과를 구별합니다. 참여나 열람 자체의 개선 효과는 미검증입니다."},...phases.map(p=>({id:"participation-eval-"+p.id,kind:"proposal",sourceRefs:["E","DD4"],text:"참여 효용 평가 제안 — "+p.label+": "+p.check+". 확인 자료: "+p.evidence+". 담당: "+r.owner+". 실측 미제공."})),{id:"participation-eval-guard",kind:"proposal",sourceRefs:["E","DD4"],text:"평가자는 가능한 범위에서 실행자 및 발행자와 독립되어야 하며, 부정적·무효 결과도 보존합니다. 소수 응답·개인 식별 위험 자료 및 비공개 원자료는 공개하지 않습니다. 자체 보고와 독립 검증을 구별하고, 미참여·미측정을 문제 없음이나 효과 없음으로 바꾸지 않습니다."}];
 const burdenCheck=buildDeliberationBurdenCheck(level);
 entries.push(...burdenCheck.entries);
 return {schema:"beagu.participation-value-evaluation.v1",level,status:"proposal-unmeasured",owner:r.owner,phases,observedEffect:null,burdenCheck,entries,sourceRefs:[...new Set(entries.flatMap(e=>e.sourceRefs))]};
}

// Measurement handbook: proposed local data collection, no observations or protected records.
const deliberationMeasurementRules={
 agenda:{kind:"process-record",window:"학기별 접수 기간과 종료일을 사전 확정",eligible:"해당 기간 접수된 고유 유효 제안; 동일 제안의 재전송은 한 건",exclude:"테스트·중복·무효 제출; 익명 제안은 익명이라는 이유로 제외하지 않음",evidence:"비식별 접수대장과 접수 확인 통지 기록 대조"},
 dissent:{kind:"voluntary-survey",window:"학기별 동일 문항·응답 범주·조사 기간을 사전 확정",eligible:"동일 문항의 자발적 유효 응답",exclude:"무응답·해당 없음·확인된 중복; 응답하지 않았다고 안전하다고 보지 않음",evidence:"독립 익명 조사 및 비식별 절차 점검; 문항·척도 변경 시 직접 비교 보류"},
 choice:{kind:"voluntary-survey",window:"학기별 재량 활동의 범위와 조사 기간을 사전 확정",eligible:"재량 활동 참여·불참 경험에 해당하는 동일 문항의 유효 응답",exclude:"해당 활동 미운영·해당 없음·무응답·확인된 중복; 법정 의무와 분리",evidence:"독립 익명 조사 및 활동 규정 점검; 실제 선택 경험과 문서 규정 구분"},
 reasons:{kind:"process-record",window:"합의한 처리기한이 해당 학기에 도래한 제안 기준",eligible:"해당 기간 처리기한 도래 고유 유효 제안; 미응답·미해결 건도 분모 포함",exclude:"테스트·중복·무효 제안; 자발적 철회는 별도 상태 기록",evidence:"최종 결정 이유·재검토 경로·통지 증거 대조; 보류·이관 중간 통지는 최종 답변 분자에서 제외하고 별도 기록"},
 execution:{kind:"process-record",window:"합의한 이행기한이 해당 학기에 도래한 과제 기준",eligible:"해당 기간 이행기한 도래 고유 합의 과제; 미이행 과제 포함",exclude:"중복·미합의 제안; 변경·철회 과제는 사유를 별도로 확인",evidence:"담당자 확인과 비식별 이행 증빙 대조; 계획 수립이나 답변만으로 완료 처리 금지"},
 support:{kind:"process-record",window:"합의한 답변기한이 해당 학기에 도래한 상향 요청 기준",eligible:"실제 전달되고 답변기한이 도래한 고유 유효 지원 요청; 무응답 포함",exclude:"테스트·중복·가상 지원 수요; 기한 미도래 요청은 진행 중으로 별도 관리",evidence:"상위기관 접수·답변·하위기관 통지 대조; 답변과 수혜·이행을 구분"}
};
export function buildDeliberationMeasurementProtocol(id,level){
 const rule=deliberationMeasurementRules[id];
 if(!rule||![ "school","office","province","ministry","national"].includes(level))throw Error("DELIBERATION_MEASUREMENT_INVALID");
 return {...rule,cohort:rule.kind==="voluntary-survey"?"조사 종료 시점의 동일 유효 응답 범위를 분모로 고정하고 긍정 범주도 동일 분모 안에서만 계산합니다. 조사 후 유효 범주를 임의 변경하거나 미응답을 긍정·부정으로 대체하지 않습니다.":"해당 기간의 사전 정의된 유효 제안·합의·요청 집단을 분모로 고정하고 같은 집단 내 통지·이행만 분자로 인정합니다. 기한 변경·철회·재개는 사유와 기존 기한을 별도 기록하며 미해결 건을 사후 삭제하지 않습니다.",timeliness:rule.kind==="voluntary-survey"?"측정 기간과 응답 범주가 달라지면 직접 비교를 보류합니다.":"기한 내 완료와 기한 후 완료를 별도 기록합니다. 보류·이관·회신만으로 실제 이행을 인정하지 않으며, 시한 경과 뒤의 완료를 시한 내 완료로 소급하지 않습니다.",scope:level==="school"?"local-school-proposal":"own-institution-or-verified-aggregate-proposal",periodStart:null,periodEnd:null,sourceRevision:null,observedNumerator:null,observedDenominator:null,observedValue:null,status:"unmeasured",privacy:"내부 비식별 기록; 익명 조사 원응답·개인 식별자·소수셀·미승인 집계 공개 금지",aggregation:"학교코드 중복 제거 및 동일 정의·기간의 승인된 안전 집계만 검토; 학교별 비율 단순 평균이나 결측의 0 치환 금지",sourceRefs:["E","DD3","DD4"]};
}
export function buildDeliberationMetrics(level){
 return deliberationMetricDefs.map(x=>({...x,status:"unmeasured",observedNumerator:null,observedDenominator:null,observedValue:null,unit:"%",formula:"분자/분모×100; 분모 없음·공개 보호 미충족 시 보류",measurement:buildDeliberationMeasurementProtocol(x.id,level)}));
}
export function assertDeliberationMeasurementProtocol(metric,level){
 if(!metric||JSON.stringify(metric.measurement)!==JSON.stringify(buildDeliberationMeasurementProtocol(metric.id,level)))throw Error("DELIBERATION_MEASUREMENT_PROTOCOL_INVALID");
}
export function assertDeliberationMetrics(metrics,level){
 if(!Array.isArray(metrics)||metrics.length!==deliberationMetricDefs.length||JSON.stringify(metrics)!==JSON.stringify(buildDeliberationMetrics(level)))throw Error("DELIBERATION_MEASUREMENT_PROTOCOL_INVALID");
}
export function buildDeliberationMetricEntries(metrics){
 return [
 ...metrics.map(m=>({id:"metric-"+m.id,kind:"proposal",sourceRefs:["E","DD2"],text:"측정 제안 "+m.label+": "+m.numerator+" / "+m.denominator+" ×100(%). "+m.guard+". 기초선·분자·분모·실측값 미제공; 분모 없음 또는 공개 보호 미충족 시 보류."})),
 ...metrics.map(m=>({id:"measurement-"+m.id,kind:"proposal",sourceRefs:m.measurement.sourceRefs,text:"측정 실무 "+m.label+": "+m.measurement.window+". 포함: "+m.measurement.eligible+". 제외·별도 관리: "+m.measurement.exclude+". 검증: "+m.measurement.evidence+". "+m.measurement.cohort+" "+m.measurement.timeliness+" "+m.measurement.aggregation+". 실제 기간·자료판·분자·분모·값 미제공."}))
 ];
}
// Both public representations must describe the same complete proposal metrics.
// Do not accept a changed numerator, omitted metric, or stale prose just because the nested protocol is valid.
export function assertDeliberationMetricPresentation(report){
 const plan=report.deliberativePlan;
 assertDeliberationMetrics(plan?.metrics,report.level);
 const expected=buildDeliberationMetricEntries(plan.metrics);
 const pick=entries=>Array.isArray(entries)?entries.filter(e=>typeof e?.id==="string"&&/^(?:metric|measurement)-/.test(e.id)):null;
 if(JSON.stringify(pick(plan.entries))!==JSON.stringify(expected))throw Error("DELIBERATION_MEASUREMENT_TEXT_MISMATCH");
 if(report.level==="school"){
  const child=report.improvementPlan?.deliberativePlan;
  if(JSON.stringify(child?.metrics)!==JSON.stringify(plan.metrics)||JSON.stringify(pick(child?.entries))!==JSON.stringify(expected))throw Error("DELIBERATION_MEASUREMENT_TEXT_MISMATCH");
 }
 const sections=report.sections?.filter(s=>s.heading==="상향식 숙의민주적 교직문화 — 연구 근거와 실행");
 if(!Array.isArray(sections)||sections.length!==1)throw Error("DELIBERATION_MEASUREMENT_TEXT_MISMATCH");
 const section=sections[0];
 if(!Array.isArray(section.body)||!Array.isArray(section.provenance)||section.body.length!==section.provenance.length)throw Error("DELIBERATION_MEASUREMENT_TEXT_MISMATCH");
 for(const entry of expected){
  const hits=section.body.flatMap((p,i)=>p===entry.text?[i]:[]);
  if(hits.length!==1)throw Error("DELIBERATION_MEASUREMENT_TEXT_MISMATCH");
  const provenance=section.provenance[hits[0]];
  if(provenance?.kind!=="proposal"||JSON.stringify(provenance.sourceRefs)!==JSON.stringify(entry.sourceRefs)||entry.sourceRefs.some(id=>!report.numericProvenance?.catalog?.[id]))throw Error("DELIBERATION_MEASUREMENT_PROVENANCE_INVALID");
 }
}

export function buildDeliberativePlan(level,region,schoolCode,references){
 const role=deliberationRoles[level];if(!role||!references?.length)throw Error("DELIBERATION_PLAN_INVALID");
 const metrics=buildDeliberationMetrics(level);
 const boundary=region==="재외한국학교"?"재외학교의 운영 권한 및 현지 법령은 별도 검토합니다.":"법정 권한·책임과 학생·보호자 등 관련 구성원의 권리를 존중하며 교직원 숙의를 모든 사안의 법정 의결권으로 해석하지 않습니다.";
 const steps=[
 {id:"goal",kind:"proposal",sourceRefs:["E","DD1","DD2"],text:"2027년 궁극적 개선 목표는 일방적 지시와 순응 중심의 문화에서 교직원이 안전하게 의견을 제시하고 근거를 함께 검토하며 결정과 개선에 실질적으로 참여하는 상향식 숙의민주적 공동체로 전환하는 것입니다. 이 목표는 현재 학교 문화가 전제적이라는 판정이 아닙니다."},
 {id:"authority",kind:"proposal",sourceRefs:["E","DD1"],text:role+" "+boundary+" 참여는 자발적이며 반대 의견·소수 의견·불참을 존중합니다. 다수결 횟수나 전원 동의가 민주성의 실측을 대신하지 않습니다."},
 {id:"days30",kind:"proposal",sourceRefs:["E","DD1","DD2"],text:"30일 제안: 익명 의제 접수·발언 기회·처리 담당·결정 가능 범위·이해관계·자료 접근을 합의하고 이견과 불이익에 대한 안전한 보호 경로를 마련합니다. 기초선은 실제 측정 전 미제공입니다."},
 {id:"days90",kind:"proposal",sourceRefs:["E","DD1","DD2"],text:"90일 제안: 상반된 의견과 근거를 비교하고 대안별 업무량·자원·학생 권리·법적 제약을 검토합니다. 결정 권한자가 이유와 재검토 경로를 안내하며 하위기관이 해결하지 못한 실제 요청은 상위기관에 연결합니다."},
 {id:"days365",kind:"proposal",sourceRefs:["E","DD1","DD2"],text:"365일 제안: 이행 결과와 미이행 이유를 점검하고 독립된 익명 조사와 실제 지원 기록으로 개선 여부를 평가한 뒤 다음 의제를 구성원에게 돌려줍니다. 학교만족도와 현재 학교 계속근무의향은 별개 결과변수이며 강제 참여·서열화·개인 평가를 하지 않습니다."},
 ...buildDeliberationMetricEntries(metrics),
 {id:"research-limits",kind:"proposal",sourceRefs:["E","X","T"],text:"아래 배구지수 공개 통계는 공동체의 확인 의제를 정하는 참고 근거입니다. 비공개 양적 연구·주관식 원문·소수 응답·미승인 신규 가설은 공개 보고서에 전재하지 않습니다. 공개 승인 및 충분한 근거가 확보된 집계만 갱신하며 결과가 가설과 불일치하더라도 보존합니다. 어느 연구도 해당 학교의 실측이나 숙의의 인과효과를 입증하지 않습니다."}
 ];
 const followup=buildDeliberationFollowup(level,region,references),participationEvaluation=buildParticipationValueEvaluation(level),entries=[...steps,...followup.entries,...participationEvaluation.entries,...references];
 return {schema:"beagu.deliberative-improvement.v1",level,schoolCode:schoolCode??null,status:"proposal-unmeasured",measuredCulture:null,effectEstimate:null,metrics,references,followup,participationEvaluation,entries,sourceRefs:[...new Set(entries.flatMap(x=>x.sourceRefs))]};
}

const taskLabels={protection:"교육활동 보호 절차",smallWork:"소규모 공동·순회 행정",compactWork:"중소규모 겸임·대체업무",midWork:"중규모 업무분장·학년협의",largeWork:"대규모 공문·민원 분산",unknownWork:"기초 인력·업무현황 확인",overseasWork:"재외학교 운영·지원체계",voiceFresh:"교직원 의견 반영·정례 기록",voiceGap:"최근 기록 보강·의견 반영",voiceMissing:"최초 확인 가능한 기록·의견 반영"};

// Versioned question-to-action crosswalk uses only already-public national research summaries.
// This is not a school survey export and never reads level-gated school question aggregates.
export function buildQuestionActionCrosswalk(historical){
 if(historical?.research?.year!==2025||!Array.isArray(historical.research.topics))throw Error("QUESTION_CROSSWALK_SOURCE_INVALID");
 const definitions={
  Q14:{domain:"교육활동 보호",task:"protection",check:"학생 분리·공동 대응이 필요한 상황에 실제 지원 인력과 장소를 사용할 수 있는지 확인",metric:"모의 상황에서 지원 절차를 완료한 항목 수 / 전체 모의 점검 항목 수",unit:"비율",owner:"교육활동보호 담당",office:"지원 인력·분리 공간·공동 대응 연결",framework:"HSE support; OECD teaching demands"},
  Q11:{domain:"업무분장 공정성",task:"workload",check:"업무배분 원칙, 예외 사유, 재조정 신청 절차의 공개 및 실제 준수 확인",metric:"공개 기준 또는 합의된 예외에 따라 배정한 업무 수 / 전체 검토 업무 수",unit:"비율",owner:"학교장·업무분장 협의체",office:"업무분장 기준·공동 행정지원",framework:"HSE role"},
  Q15:{domain:"행정업무 부담",task:"workload",check:"월별 공문 기안 건수와 실제 행정업무 시간을 분리해 익명·비식별 기초선 확인",metric:"비식별 월별 행정업무 시간 합계 / 기록한 교원-월 수",unit:"시간/교원-월",owner:"업무담당·교직원 협의체",office:"반복 공문 감축·공동 처리·업무 이관",framework:"HSE demands; OECD teaching demands"},
  Q19:{domain:"의견 반영",task:"voice",check:"협의회 제안의 채택·수정·불채택 사유가 비식별적으로 전달되는지 확인",metric:"처리 결과와 사유를 안내한 제안 수 / 처리 대상 전체 제안 수",unit:"비율",owner:"교직원 협의체",office:"의견 처리 절차·학교 자치 지원",framework:"HSE control and change"},
  Q21:{domain:"이견 존중",task:"voice",check:"다른 의견을 말할 때 불이익 없는 절차와 독립적인 상담 경로 확인",metric:"익명 의견수렴·불이익 방지 절차 점검 통과 항목 수 / 전체 점검 항목 수",unit:"비율",owner:"교직원 협의체·독립 상담 담당",office:"갈등 조정·독립 상담 지원",framework:"HSE relationships"},
  Q13:{domain:"친목회 자율성",task:"voice",check:"친목회 불참 선택과 회비·참여 방식의 자발성이 실제 보장되는지 확인; 활동 부재와 강제 여부 분리",metric:"자발성·불참 보장 기준을 충족한 운영 규칙 수 / 전체 관련 검토 규칙 수",unit:"비율",owner:"친목회 운영 주체·교직원 협의체",office:"자율 운영 원칙·비강제 안내",framework:"HSE control"},
  Q25:{domain:"스포츠 활동 자율성",task:"voice",check:"스포츠 활동 참여·불참·대체 선택에 불이익이 없는지 확인; 미운영 학교에는 적용하지 않음",metric:"자발적 참여·불참 보호를 확인한 해당 활동 수 / 전체 해당 활동 수",unit:"비율",owner:"활동 운영 주체·교직원 협의체",office:"자발적 활동 운영·고충 처리 안내",framework:"HSE control"}
 };
 const out=new Map();
 for(const t of historical.research.topics)for(const c of t.comparisons??[]){
  const id=c.title.match(/\((Q\d+)\)$/)?.[1];if(!id||!definitions[id])continue;
  if(out.has(id)||!Array.isArray(c.groups)||c.groups.length!==2||!c.groups.every(g=>typeof g.label==="string"&&g.label&&Number.isInteger(g.n)&&g.n>0&&Number.isInteger(g.high)&&g.high>=0&&g.high<=g.n&&g.n<=historical.research.sourceRows))throw Error("QUESTION_CROSSWALK_INVALID "+id);
  out.set(id,{id,year:2025,title:c.title,...definitions[id],reference:{kind:"public-survey-group-comparison",sourceRef:"X",asOf:historical.asOf,groups:c.groups.map(g=>({label:g.label,n:g.n,numerator:g.high,percent:Math.round(1000*g.high/g.n)/10})),method:historical.research.method,limit:t.interpretation+" 개별 학교 결과·전국 교원 모집단 추정·인과관계가 아님."}});
 }
 if(Object.keys(definitions).some(id=>!out.has(id)))throw Error("QUESTION_CROSSWALK_INCOMPLETE");
 return Object.keys(definitions).map(id=>out.get(id));
}
function unmeasuredSchoolQuestion(){return {status:"not-connected",numerator:null,denominator:null,value:null,baselinePolicy:"공개 승인된 충분표본 학교별 문항 근거 없음. 학교 자체 점검은 비식별·자발적으로 수행. 분모 0, 미운영, 결측 또는 공개기준 미충족 시 산출·공개 보류.",days30:"적용 여부·측정 범위·기초선 확인",days90:"합의한 개선 조치 적용 후 동일 범위로 점검",days365:"동일 기준의 전후 변화·한계 확인 및 지원 요청 환류"};}
const publicQuestionIds=["Q11","Q13","Q14","Q15","Q19","Q21","Q25"];
function assertPublicSchoolQuestions(plan){
 if(plan?.schoolQuestionEvidence!=="not-connected"||!Array.isArray(plan.tasks))throw Error("SCHOOL_QUESTION_PUBLIC_SCOPE_INVALID");
 const ids=new Set();
 for(const t of plan.tasks)for(const q of t.questionChecks??[]){
  if(!publicQuestionIds.includes(q.id)||ids.has(q.id)||q.year!==2025)throw Error("SCHOOL_QUESTION_ID_INVALID");
  ids.add(q.id);
  if(JSON.stringify(q.schoolMeasurement)!==JSON.stringify(unmeasuredSchoolQuestion()))throw Error("SCHOOL_QUESTION_PUBLIC_SCOPE_INVALID");
  const r=q.reference;
  if(r?.kind!=="public-survey-group-comparison"||r.sourceRef!=="X"||![r.asOf,r.method,r.limit].every(x=>typeof x==="string"&&x.trim())||!Array.isArray(r.groups)||r.groups.length!==2||!r.groups.every(g=>typeof g.label==="string"&&g.label&&Number.isSafeInteger(g.n)&&g.n>0&&Number.isSafeInteger(g.numerator)&&g.numerator>=0&&g.numerator<=g.n&&g.percent===Math.round(1000*g.numerator/g.n)/10))throw Error("SCHOOL_QUESTION_REFERENCE_INVALID");
 }
 if(ids.size!==publicQuestionIds.length)throw Error("SCHOOL_QUESTION_ID_INVALID");
}
function schoolQuestionParagraphs(plan){
 const fmt=n=>Number(n).toLocaleString("ko-KR");
 return plan.tasks.flatMap(t=>t.questionChecks.flatMap(q=>[
 "2025년 공개 연구 "+q.id+" · "+q.title+": "+q.reference.groups.map(g=>g.label+" — 만족도 4~5점 "+fmt(g.numerator)+"/"+fmt(g.n)+"건("+g.percent.toFixed(1)+"%)").join(" / ")+". 기준일 "+q.reference.asOf+". "+q.reference.limit,
 "학교 확인 제안 "+q.id+" · "+q.domain+" / 담당 "+q.owner+". "+q.check+". 측정 지표: "+q.metric+" ("+q.unit+"). "+q.schoolMeasurement.baselinePolicy+" 상위기관 지원 연계: "+q.office+". 확인 틀: "+q.framework+"."
 ]));
}
function assertPublicSchoolQuestionText(report){
 if(report.level!=="school")return;
 assertPublicSchoolQuestions(report.improvementPlan);
 const sections=report.sections.filter(s=>s.heading==="문항별 연구 근거와 학교 확인 계획"),expected=schoolQuestionParagraphs(report.improvementPlan);
 if(sections.length!==1||JSON.stringify(sections[0].body)!==JSON.stringify(expected))throw Error("SCHOOL_QUESTION_TEXT_MISMATCH");
 const s=sections[0];
 if(!Array.isArray(s.provenance)||s.provenance.length!==expected.length||s.provenance.some((p,i)=>!p?.sourceRefs?.includes(i%2===0?"X":"E")||p.sourceRefs.some(id=>!report.numericProvenance?.catalog?.[id])))throw Error("SCHOOL_QUESTION_PROVENANCE_MISSING");
}

export function attachSchoolQuestionChecks(plan,crosswalk){
 const role=t=>t.id==="protection"?"protection":t.id.startsWith("voice")?"voice":"workload";
 for(const task of plan.tasks){
  task.questionChecks=crosswalk.filter(q=>q.task===role(task)).map(q=>({...q,schoolMeasurement:unmeasuredSchoolQuestion()}));
  if(!task.questionChecks.length)throw Error("QUESTION_TASK_UNMAPPED "+task.id);
 }
 return plan;
}


// Public structural context, not a measurement of teacher workload or career experience.
// Conservative privacy threshold is a report editorial proposal, not a statutory standard.
export function snapshotScopeRefs(overseas=false){
 return overseas?["D","B","E"]:["D","B","OD1","OD2","OD3","OD4","OD5","OD6","E"];
}
export function schoolSnapshotScope(s){
 const overseas=s.region==="재외한국학교";
 const available=Number.isSafeInteger(s.students)&&s.students>=0&&Number.isSafeInteger(s.teachers)&&s.teachers>0;
 return {status:overseas?"overseas-local-review":available?"domestic-snapshot-linked":"domestic-snapshot-unlinked",snapshotFieldsAvailable:available,schoolCode:s.id,sourceRefs:snapshotScopeRefs(overseas),countingUnit:"directory-school-code",officialSchoolUnit:null,officialScopeVerified:false,originalVerified:false,originalReferenceDate:null,correctionReviewStatus:overseas?"local-rule-review":"unverified-latest-public-version",latestPublicVersion:null,correctionCheckedAt:null,classCount:null,allPositionTeacherCount:null,staffCount:null,limit:"현재 배구지수 공개 스냅샷의 연결 상태이며 학교알리미의 실제 미공시 또는 학교의 자료 누락 판정이 아님. 국내·재외 제도와 통계 정의를 구분."};
}
export function snapshotSchoolParagraph(x){
 if(x.status==="overseas-local-review")return "공시 원자료 확인 계획: 재외한국학교는 국내 공시 스냅샷의 미연결 학교와 구분합니다. 현지 운영주체의 학생·학급·교직원 통계 정의와 공개 가능 범위 및 정정 절차를 확인하며 국내 공시 기준을 일률 적용하지 않습니다.";
 return "공시 원자료 확인 계획: "+(x.status==="domestic-snapshot-linked"?"현재 공개 스냅샷에 학생 수와 공시 자격교원 수가 연결되어 있습니다.":"현재 공개 스냅샷에 학생 수 또는 공시 자격교원 수가 연결되지 않았습니다. 실제 학교의 미공시를 의미하지 않습니다.")+" 학교알리미 공개용 학년별·학급별 학생 수, 직위별 교원 현황, 직원 현황의 원본과 기준일·학교코드·정의 확인 후 결합합니다. 학급 수, 직위별 전체 교원 수, 직원 수는 아직 이 보고서에 미연결이며 추정하지 않습니다. 교육기본통계의 과거 조사 지침에서는 본교와 분교장을 별도로 조사하지만 공식 학교 수에는 분교장을 포함하지 않았습니다. 최신 조사 지침 원문과 학교별 소속·운영 상태·공시 포함 범위를 확인하기 전 본교 값을 분교에 복사하거나 합산하지 않습니다. 현재 명부 코드는 공식 학교 수 산정 단위와 동일하다고 간주하지 않습니다. 국내 정보공시 지침은 기준일의 휴·폐교를 공시대상에서 제외하므로 운영상태와 기준일을 먼저 확인합니다. 학교폭력 예방교육 교원 참여 지표는 공시연도에 따라 산식이 달라 직접 비교하지 않습니다. 최신 지침은 휴직자를 뺀 교원 수와 교육 횟수를 함께 분모에 반영하며, 본교가 분교 자료를 통합하면 해당 범위의 교원 수를 사용합니다. 공시연도와 실제 교육 실시 학년도를 구분하고 실제 학교별 예방교육 참여율·교육 효과는 원자료 검증 전 보류합니다. 공시 마감 후에도 승인된 정정이 공개자료에 반영될 수 있으므로 학교코드·공시차수·항목별 최신 공개판을 다시 확인하고 자료판과 확인일을 기록합니다. 정정 확인일과 최신판은 현재 미확인입니다. 정정 여부나 정정 횟수는 추정하지 않으며 과거 판에서 얻은 계산값은 최신판 검증 후 갱신합니다.";
}
export function emptySnapshotCoverage(){return {domesticLinked:0,domesticUnlinked:0,overseasLocalReview:0,originalVerifiedSchools:0,correctionVerifiedSchools:0,actualCorrectionPendingSchools:null,actualUnreportedSchools:null,countingUnit:"directory-school-code",officialSchoolCount:null};}
export function addSnapshotCoverage(c,x){
 const k={"domestic-snapshot-linked":"domesticLinked","domestic-snapshot-unlinked":"domesticUnlinked","overseas-local-review":"overseasLocalReview"}[x?.status];
 if(!k||x.countingUnit!=="directory-school-code"||x.officialSchoolUnit!==null||x.officialScopeVerified!==false||JSON.stringify(x.sourceRefs)!==JSON.stringify(snapshotScopeRefs(k==="overseasLocalReview"))||x.originalVerified!==false||x.originalReferenceDate!==null||x.correctionReviewStatus!==(k==="overseasLocalReview"?"local-rule-review":"unverified-latest-public-version")||x.latestPublicVersion!==null||x.correctionCheckedAt!==null||x.classCount!==null||x.allPositionTeacherCount!==null||x.staffCount!==null||typeof x.snapshotFieldsAvailable!=="boolean"||(k!=="overseasLocalReview"&&x.snapshotFieldsAvailable!==(k==="domesticLinked")))throw Error("OFFICIAL_SNAPSHOT_SCOPE_INVALID");
 c[k]++;
}
export function snapshotUpperParagraph(c,total){
 if(!c||!Number.isSafeInteger(total)||total<0||["domesticLinked","domesticUnlinked","overseasLocalReview"].some(k=>!Number.isSafeInteger(c[k])||c[k]<0)||c.domesticLinked+c.domesticUnlinked+c.overseasLocalReview!==total||c.originalVerifiedSchools!==0||c.correctionVerifiedSchools!==0||c.actualCorrectionPendingSchools!==null||c.actualUnreportedSchools!==null||c.countingUnit!=="directory-school-code"||c.officialSchoolCount!==null)throw Error("OFFICIAL_SNAPSHOT_COVERAGE_INVALID");
 const f=x=>x.toLocaleString("ko-KR");
 return "공시 스냅샷 연결 범위: 전체 "+f(total)+"개교 중 국내 연결 "+f(c.domesticLinked)+"개교, 국내 미연결 "+f(c.domesticUnlinked)+"개교, 재외 별도 확인 "+f(c.overseasLocalReview)+"개교. 국내 분모 "+f(c.domesticLinked+c.domesticUnlinked)+"개교. 고유 학교코드별 중복 없는 명부 집계이며 공식 교육기본통계 학교 수와 동일하지 않습니다. 본교·분교의 소속과 자료 포함 범위가 확인되지 않은 상태에서 인력이나 학생 수를 합산하지 않습니다. 미연결은 실제 미공시·지원 부족을 의미하지 않습니다. 신규 원자료 검증 여부와 실제 미공시 학교 수는 구분합니다. 국내 학교의 예방교육 참여 지표는 연도별 산식과 실제 교육 실시기간, 본교·분교 통합 범위를 검증한 뒤에만 집계하며 재외학교에는 국내 지침을 일률 적용하지 않습니다. 참여율은 교직문화나 예방 효과의 실측값이 아닙니다. 국내 공시 정정은 최신 공개판 확인 후 학교 단위 근거부터 다시 계산하고 상위 집계도 갱신해야 합니다. 현재 정정 확인 완료 여부와 실제 정정 대상 학교 수는 구분하며 실제 정정 대상 학교 수는 미확인입니다.";
}
export function assertSnapshotPresentation(r){
 const school=r.level==="school",heading=school?"학교 공시 기반 구조 진단과 공개 범위":"학교 공시 근거의 확보 범위";
 const z=r.sections.filter(s=>s.heading===heading);
 if(z.length!==1)throw Error("OFFICIAL_SNAPSHOT_SECTION_INVALID");
 const x=school?r.improvementPlan.structureEvidence.snapshotScope:r.bottomUpActionSummary.structureCoverage.snapshotScope;
 if(school){addSnapshotCoverage(emptySnapshotCoverage(),x);if(x.schoolCode!==r.schoolCode||(x.status==="overseas-local-review")!==(r.region==="재외한국학교"))throw Error("OFFICIAL_SNAPSHOT_IDENTITY_INVALID");}
 const expected=school?snapshotSchoolParagraph(x):snapshotUpperParagraph(x,r.bottomUpActionSummary.schools);
 const ix=z[0].body.indexOf(expected);
 if(ix<0||z[0].body.filter(v=>v.startsWith(school?"공시 원자료 확인 계획:":"공시 스냅샷 연결 범위:")).length!==1)throw Error("OFFICIAL_SNAPSHOT_TEXT_MISMATCH");
 const q=z[0].provenance?.[ix],refs=school?snapshotScopeRefs(r.region==="재외한국학교"):["D","B","OD3","OD4","OD5","OD6"];
 if(q?.kind!==(school?"proposal":"observed-coverage")||JSON.stringify(q.sourceRefs)!==JSON.stringify(refs)||refs.some(id=>!r.numericProvenance?.catalog?.[id]))throw Error("OFFICIAL_SNAPSHOT_PROVENANCE_INVALID");
}
export function buildSchoolStructureEvidence(s){
 const known=Number.isInteger(s.students)&&s.students>=0&&Number.isInteger(s.teachers)&&s.teachers>0;
 const ratio=known?{numerator:s.students,denominator:s.teachers,value:Math.round(10*s.students/s.teachers)/10,unit:"학생/공시 교원",sourceRef:"B"}:null;
 const n=s.teachers,g=s.secondGrade;
 const compositionValid=Number.isInteger(n)&&n>0&&Number.isInteger(g)&&g>=0&&g<=n;
 const compositionStatus=!compositionValid?"missing":n<20||g<5||n-g<5?"suppressed":"available";
 const composition=compositionStatus==="available"?{numerator:g,denominator:n,value:Math.round(1000*g/n)/10,unit:"%",sourceRef:"B"}:null;
 return {schema:"beagu.school-structure-evidence.v1",schoolCode:s.id,sourceYear:2026,snapshotScope:schoolSnapshotScope(s),ratio,composition,compositionStatus,privacyRule:"2급 정교사 구성 수치는 공시 교원 20명 이상 및 해당·나머지 각 5명 이상일 때만 재표시. 자체 보수적 편집 기준이며 법정 기준 아님.",ownSurveyScoreStatus:"withheld-pending-verification",ownSurveyScoreReason:"공개 승인 백분위 파일에 학교별 유효 응답 분모와 최신 철회 검증이 없어 개별 수치 재표시 보류. 유사집단 집계만 기존 공개 조건에서 참고.",interpretation:"공시 교원 대비 학생 수는 학급당 학생 수, 실제 수업시수, 업무량 또는 배치 적정성 지표가 아님. 2급 정교사 자격은 신규교사·연령·근속연수와 동일하지 않음."};
}
export function schoolStructureParagraphs(p){
 const a=p.ratio,b=p.composition;
 return [
  a?"2026년 공시 교원 대비 학생 수: "+a.value.toFixed(1)+"명 ("+a.numerator+"명 / "+a.denominator+"명). 학교알리미 학생 수를 공시 초등 정교사1·2급·준교사 수로 나눈 자체 산출값입니다.":"학생 수 또는 공시 교원 수가 없거나 교원 분모가 0이어서 공시 교원 대비 학생 수 산출을 보류합니다.",
  b?"2026년 공시 교원 중 2급 정교사 구성: "+b.value.toFixed(1)+"% ("+b.numerator+"명 / "+b.denominator+"명). 자격 분포이며 신규교사 비율이나 경력 분포가 아닙니다.":p.compositionStatus==="suppressed"?"2급 정교사 구성은 소규모 또는 소수 집단 재표시 방지 기준에 따라 수치를 표시하지 않습니다.":"2급 정교사 구성은 공시자료 결측 또는 정합성 부족으로 산출하지 않습니다.",
  p.interpretation,
  "2027년 확인 제안: "+(a?"교원 자격별 업무배분이 아니라 실제 수업시수·겸임·대체 가능성을 비식별적으로 확인합니다.":"공시와 실제 인력 현황의 일치 여부를 먼저 확인합니다.")+(b?" 자격 분포만으로 지원 필요를 단정하지 않고 전체 교직원에게 업무 인수인계와 동료 지원 필요를 확인합니다.":" 특정 교원의 자격이나 경력을 추정하지 않고 전체 교직원에게 필요한 지원을 확인합니다."),
  p.ownSurveyScoreReason,
  snapshotSchoolParagraph(p.snapshotScope)
 ];
}


// Additional evidence availability and support-planning context, not a culture score or diagnosis.
export function buildSchoolReadinessEvidence(s,approvedYears){
 if(!Array.isArray(approvedYears)||approvedYears.some(y=>![2023,2024,2025].includes(y))||new Set(approvedYears).size!==approvedYears.length)throw Error("READINESS_YEARS_INVALID");
 const n=s.teachers,known=Number.isSafeInteger(n)&&n>0;
 const staffingBand=s.region==="재외한국학교"?"overseas-context":!known?"unavailable":n<=10?"small-staff-check":"general-check";
 const staffing={band:staffingBand,certifiedTeachers:known?n:null,threshold:10,sourceRef:"B",kind:"proposed-support-check",
  check:staffingBand==="small-staff-check"?"필수 교육활동 보호·민원 대응·행정 업무별 대체 담당과 외부 지원 연락망의 실제 확보 여부를 우선 확인합니다.":staffingBand==="overseas-context"?"현지 법령과 운영주체의 대체·보호 지원 경로를 확인합니다.":staffingBand==="unavailable"?"최신 공시 및 실제 근무 인원을 먼저 확인합니다.":"인력 총수만으로 지원 여유를 단정하지 않고 실제 역할별 대체 가능성을 확인합니다.",
  metric:"대체·지원 경로가 문서화된 필수 업무 수 / 확인 대상 필수 업무 수",
  baseline:null,baselineStatus:"미측정; 분모 0·결측 시 보류",
  escalation:"학교 자체 대체가 어려운 업무는 소요 시간·필요 역할과 함께 지원기관에 비식별 요청",
  limitation:"공시 교원 10명 이하 구간은 자체 지원 점검 기준이며 법정 기준 또는 과부하 판정이 아닙니다."};
 return {schema:"beagu.school-readiness-evidence.v1",schoolCode:s.id,legacy:{approvedYears:[...approvedYears].sort(),sourceRef:"P",individualScoresIncluded:false,denominatorStatus:"학교별 유효 응답 분모 미제공",scope:"2023~2025 기존 공개 승인 상태 및 유효 값의 존재 여부만 확인; 새 보고서의 점수 재공개 아님"},staffing};
}
export function schoolReadinessParagraphs(p){
 const l=p.legacy,a=p.staffing;
 return ["기존 공개 승인 백분위 확인 연도: "+(l.approvedYears.length?l.approvedYears.join("·")+"년":"현재 스냅샷에서 미확인")+". "+l.scope+". "+l.denominatorStatus+". 미확인은 미참여 또는 낮은 점수를 의미하지 않습니다.",
  "2027년 인력 지원 확인 제안: "+(a.band==="small-staff-check"?"공시 교원 "+a.certifiedTeachers+"명으로 자체 점검 구간(10명 이하)에 해당합니다. ":"")+a.check+" "+a.limitation+" 확인 지표: "+a.metric+". "+a.baselineStatus+". 상위기관 연계: "+a.escalation+"."];
}


// Design-only calculation for a single independently reconciled support pool.
deliberationSources.DD11={label:"OECD (2022), Value for Money in School Education — Governing and distributing school funding",url:"https://www.oecd.org/en/publications/value-for-money-in-school-education_f6de8710-en/full-report/component-7.html",dataset:"OECD 교육재정 배분 국제 정책 검토 제3장, DOI 10.1787/f6de8710-en",version:"2022-11-29 발행 / 2026-12-11 공식 HTML 확인",method:"국가 정책·기존 연구와 제도 사례의 종합. 유사 필요에는 유사 지원, 상이한 필요에는 차등 지원을 고려하고 배분 기준 공개·이해관계자 협의·정기 검토를 제안. 이 문단의 조사 표본·분자·분모·효과 수치 해당 없음.",limit:"교육재정 원칙을 학교지원 인력시간의 제안 설계에 응용; 아래 산식은 OECD가 검증한 인력 배분 공식이나 국내 법정 기준이 아님. 학교별 수요·효과·예산 미제공."};
export function simulateSupportPoolAllocation(scope,rows,pool){
 const withheld=reason=>({status:"withheld",reason,allocation:null,totalGapMinutes:null,netCapacityMinutes:null,remainingMinutes:null});
 const str=x=>typeof x==="string"&&x.trim().length>0;
 const ids=x=>Array.isArray(x)&&x.length>0&&x.every(v=>typeof v==="string"&&/^[A-Z0-9]{7}$/.test(v))&&new Set(x).size===x.length;
 const min=x=>Number.isSafeInteger(x)&&x>=0;
 if(!scope||![scope.programmeId,scope.eligibilityRevision,scope.period,scope.poolId,scope.rosterRevision].every(str)||!ids(scope.schoolIds)||scope.rosterVerified!==true||scope.independentlyReviewed!==true)return withheld("scope-unverified");
 const same=x=>x&&["programmeId","eligibilityRevision","period","poolId","rosterRevision"].every(k=>x[k]===scope[k]);
 if(!same(pool)||pool.capacityVerified!==true||pool.nonoverlapVerified!==true||pool.reserveVerified!==true||!str(pool.evidenceRevision)||![pool.grossMinutes,pool.travelMinutes,pool.fixedMinutes,pool.protectedMinutes].every(min))return withheld("capacity-unverified");
 const gross=BigInt(pool.grossMinutes),deductions=BigInt(pool.travelMinutes)+BigInt(pool.fixedMinutes)+BigInt(pool.protectedMinutes);
 if(deductions>gross)return withheld("capacity-conflict");
 if(!Array.isArray(rows)||rows.length!==scope.schoolIds.length)return withheld("cohort-incomplete");
 const expected=new Set(scope.schoolIds),seen=new Set(),eligible=[];
 for(const r of rows){
  if(!same(r)||!expected.has(r.schoolCode)||seen.has(r.schoolCode)||r.independentlyReviewed!==true||r.withdrawn!==false||!str(r.evidenceRevision))return withheld("cohort-unverified");
  seen.add(r.schoolCode);
  if(r.eligibility==="ineligible"){if(r.needMinutes!==null||r.existingMinutes!==null||r.choice!==null)return withheld("ineligible-conflict");continue;}
  if(r.eligibility!=="eligible"||![r.needMinutes,r.existingMinutes].every(min)||!["request","decline","not-needed"].includes(r.choice))return withheld("need-or-choice-unverified");
  const gap=Math.max(0,r.needMinutes-r.existingMinutes);
  if(r.choice==="not-needed"&&gap!==0)return withheld("need-conflict");
  // A voluntary decline remains visible in private review, not a failure or available demand.
  if(r.choice==="request")eligible.push({schoolCode:r.schoolCode,gapMinutes:gap});
 }
 const net=gross-deductions,total=eligible.reduce((a,x)=>a+BigInt(x.gapMinutes),0n);
 if(total>BigInt(Number.MAX_SAFE_INTEGER))return withheld("sum-overflow");
 const usable=net<total?net:total;
 const allocation=eligible.sort((a,b)=>a.schoolCode.localeCompare(b.schoolCode)).map(x=>({...x,proposalMinutes:total===0n?0:Number(usable*BigInt(x.gapMinutes)/total)}));
 const used=allocation.reduce((a,x)=>a+BigInt(x.proposalMinutes),0n);
 return {status:"simulation-only",reason:null,allocation,totalGapMinutes:Number(total),netCapacityMinutes:Number(net),remainingMinutes:Number(net-used)};
}
export function buildSupportAllocationProtocol(level,region){
 const owner={school:"학교 교직원 협의체와 관할 지원기관",office:"교육지원청 사업·인력 담당과 학교 대표",province:"교육청 인사·예산·사업 담당과 지원청",ministry:"교육부와 독립 시범평가기관",national:"교육행정기관과 독립 평가기관"}[level];
 if(!owner)throw Error("ALLOCATION_SCOPE_INVALID");
 const sourceRefs=["E","M8","DD11"],local=region==="재외한국학교";
 return {schema:"beagu.support-allocation-protocol.v1",status:"proposal-unmeasured",owner:local?"재외학교 운영주체 및 학교 교직원":owner,observedDemandMinutes:null,observedCapacityMinutes:null,observedAllocationMinutes:null,observedEffect:null,sourceRefs,entries:[
 "공정한 지원 배분 제안 — "+(local?"현지 사업 자격·권한·인력 조건을 우선 확인하고 국내 배분 기준을 적용하지 않습니다. ":"동일 사업·자격 기준판·기간·관할과 대상 학교 명부를 먼저 확정합니다. ")+"학교는 자발적 협의로 업무별 필요한 인분과 이미 확보된 지원 인분을 검증하고, 필요 없음·미확인·자발적 거절을 구별합니다. 공시 교원 수, 설문 점수, 신청 순서나 발언의 크기로 수요를 추정하지 않습니다. 거절 또는 무응답을 불이익의 근거로 삼지 않습니다.",
 "공급 검증 제안 — 동일 인력의 총 가용 인분에서 이동·고정업무·긴급보호 예비시간을 중복 없이 차감합니다. 서로 대체 가능한 업무와 자격이 확인된 단일 인력풀만 비교하고 공급기관·인력풀·기간 간 중복 배정을 독립적으로 확인합니다. 긴급 보호와 법정 필수지원은 이 시뮬레이션의 경쟁 배분 대상이 아닙니다. 이동과 인수인계 부담을 학교에 전가하지 않는지도 검토합니다.",
 "산식 검토 제안 — 학교별 미충족 인분 = max(0, 확인된 필요 인분 - 이미 확보된 지원 인분). 자격·필요·자발적 요청이 확인된 동일 사업 학교들의 미충족 인분 합계가 분모입니다. 순가용 인분과 미충족 합계 중 작은 값을 각 학교의 미충족 비중에 곱하고 정수 인분 미만은 버립니다. 남는 시간은 학교코드 순위로 자동 배정하지 않고 협의 대상으로 남깁니다. 분모 없음·명부 누락·철회·공급 중복·자료판 충돌·미검증 수요는 배분을 보류합니다. 이는 동일 업무 내 비교용 자체 제안이며 OECD 공식 또는 실제 인력 배정이 아닙니다.",
 "환류 제안 — 담당: "+(local?"재외학교 운영주체 및 학교 교직원":owner)+". 학교의 이의·재검토 기회를 보장하고, 이동 비용과 긴급도·대체 가능성 등 비례 산식으로 포착되지 않는 사유를 별도 협의합니다. 실제 제공 인분 / 합의된 예정 인분, 잔여 미충족 인분 / 확인된 필요 인분을 별도 추적합니다. 미신청·미측정·공개 위험을 분모에서 임의 제거하지 않습니다. 학교별 기록부터 검증하고 상위기관은 중복 없는 동일 사업 집계만 비교합니다. 서로 다른 인력풀이나 기간의 수치를 그대로 합산하지 않습니다. 실제 기간·자료판·분자·분모·값·예산·효과 미제공."
 ]};
}
export function assertSupportAllocationPresentation(report){
 const school=report.level==="school",expected=buildSupportAllocationProtocol(report.level,report.region);
 const actual=school?report.improvementPlan?.supportResourcePlan?.allocationProtocol:report.bottomUpActionSummary?.resourcePlanning?.allocationProtocol;
 const z=report.sections.filter(x=>x.heading==="공정한 지원 인력 배분과 재검토");
 if(JSON.stringify(actual)!==JSON.stringify(expected)||z.length!==1||JSON.stringify(z[0].body)!==JSON.stringify(expected.entries)||z[0].provenance?.length!==expected.entries.length||z[0].provenance.some(p=>p.kind!=="proposal"||JSON.stringify(p.sourceRefs)!==JSON.stringify(expected.sourceRefs)))throw Error("SUPPORT_ALLOCATION_PRESENTATION_INVALID");
 if(!school&&report.bottomUpActionSummary.resourcePlanning.allocationPlanSchools!==report.bottomUpActionSummary.schools)throw Error("SUPPORT_ALLOCATION_COVERAGE_INVALID");
}

// Resource estimates are future planning inputs, never inferred from survey percentiles or staffing alone.
// Shared provider capacity is counted at the provider, not repeated across receiving schools.
export function calculateSupportHours(input){
 if(!input||!["eventsPerWeek","minutesPerEvent","existingSupportHours"].every(k=>Object.hasOwn(input,k)))throw Error("SUPPORT_INPUT_INVALID");
 const {eventsPerWeek,minutesPerEvent,existingSupportHours}=input;
 if(![eventsPerWeek,minutesPerEvent,existingSupportHours].every(x=>x===null||(typeof x==="number"&&Number.isFinite(x)&&x>=0)))throw Error("SUPPORT_INPUT_INVALID");
 if([eventsPerWeek,minutesPerEvent,existingSupportHours].some(x=>x===null))return {status:"unmeasured",requiredHours:null,gapHours:null};
 const requiredHours=eventsPerWeek*minutesPerEvent/60;
 if(!Number.isFinite(requiredHours))throw Error("SUPPORT_INPUT_INVALID");
 return {status:"calculated",requiredHours,gapHours:Math.max(0,requiredHours-existingSupportHours)};
}

export function calculateSupportBudget(input){
 if(!input||!["weeklyGapHours","weeks","hourlyRate","otherCosts"].every(k=>Object.hasOwn(input,k)))throw Error("SUPPORT_BUDGET_INPUT_INVALID");
 const {weeklyGapHours,weeks,hourlyRate,otherCosts}=input;
 if(![weeklyGapHours,weeks,hourlyRate,otherCosts].every(x=>x===null||(typeof x==="number"&&Number.isFinite(x)&&x>=0)))throw Error("SUPPORT_BUDGET_INPUT_INVALID");
 if([weeklyGapHours,weeks,hourlyRate,otherCosts].some(x=>x===null))return {status:"unmeasured",budget:null};
 const budget=weeklyGapHours*weeks*hourlyRate+otherCosts;
 if(!Number.isFinite(budget))throw Error("SUPPORT_BUDGET_INPUT_INVALID");
 return {status:"calculated",budget};
}

export function buildSupportResourcePlan(s,readiness){
 if(!readiness||readiness.schoolCode!==s.id)throw Error("SUPPORT_READINESS_MISMATCH");
 const band=readiness.staffing.band;
 const definitions={
  "small-staff-check":{owner:"학교장·학교지원센터",route:"공동 행정·순회 지원·필수업무 대체",resources:["반복 행정업무","필수업무 대체","교육활동 보호 지원"],constraint:"공동 지원을 받는 학교의 이동·인수인계 비용과 학교 내 잔여 업무까지 측정."},
  "general-check":{owner:"학교장·업무 담당·교육지원청",route:"역할별 실제 업무수요에 따라 교내 배분 및 외부 지원",resources:["반복 행정업무","업무 대체","민원·교육활동 보호 지원"],constraint:"공시 인원으로 지원 여유를 추정하지 않고 담당 가능 시간·직무 범위를 별도 확인."},
  "unavailable":{owner:"학교장·공시 담당·지원기관",route:"인력 및 업무 현황 검증 우선",resources:["기초 현황 확인","필수업무 대체","교육활동 보호 지원"],constraint:"공시자료 결측은 인력 0명으로 처리하지 않음."},
  "overseas-context":{owner:"학교장·재외학교 운영주체",route:"현지 규정에 맞는 운영기관 지원",resources:["현지 행정지원","필수업무 대체","현지 보호·민원 지원"],constraint:"국내 교육지원청 인력·재정 기준을 임의 적용하지 않음."}
 }[band];
 if(!definitions)throw Error("SUPPORT_BAND_INVALID");
 const resources=definitions.resources.map(name=>({name,eventsPerWeek:null,minutesPerEvent:null,existingSupportHours:null,...calculateSupportHours({eventsPerWeek:null,minutesPerEvent:null,existingSupportHours:null}),sourceRefs:["E","M8"]}));
 return {schema:"beagu.school-support-resource-plan.v1",schoolCode:s.id,band,status:"proposed-unmeasured",owner:definitions.owner,route:definitions.route,resources,method:"주당 필요 지원시간 = 주당 처리 횟수 × 건당 평균 지원 소요시간(분) ÷ 60; 미충족 지원시간 = max(0, 필요시간 - 해당 학교에 실제 확보된 지원시간). 학교가 확인한 같은 업무·기간의 값만 사용.",budgetMethod:"검증된 주당 미충족 지원시간 × 해당 사업 실행 주수 × 공식 적용 시간당 인건비 단가 + 해당 사업 기간에 확인된 이동·공동운영 비용. 단가·실행 주수·수요가 미확인되면 금액은 산출하지 않음.",baselineStatus:"실측 기초선·단가·지원확보 시간 미제공",estimatedHours:null,estimatedBudget:null,budgetInputs:{weeklyGapHours:null,weeks:null,hourlyRate:null,otherCosts:null},budgetCalculation:calculateSupportBudget({weeklyGapHours:null,weeks:null,hourlyRate:null,otherCosts:null}),constraint:definitions.constraint,days30:"업무 종류별 실제 처리 빈도·소요시간·확보된 대체지원 시간을 비식별 집계.",days90:"지원기관과 공동 지원 범위·담당·일정·중복 배정 방지를 합의하고 시범 실시.",days365:"실제 지원시간·이동시간·잔여 업무 및 미해결 요청을 점검하고 다음 학년도 자원 계획으로 환류.",kpi:"검증된 지원 이행시간 / 합의된 지원 예정시간(분모 0·결측 시 보류); 지원 전후 실제 행정 소요시간.",sourceRefs:["B","E","M8"]};
}


// Conditional response protocol, not a school risk score. No incident records are ingested.
// An urgent reported safety concern must be routed for protection without waiting for survey validation.
export function classifySupportPriority(input){
 if(!input||!["urgentSafetyConcern","verifiedSupportGap","verifiedRecurringBarrier"].every(k=>Object.hasOwn(input,k)&&[true,false,null].includes(input[k])))throw Error("PRIORITY_INPUT_INVALID");
 if(input.urgentSafetyConcern===true)return "immediate-protection-route";
 if(input.urgentSafetyConcern===null)return "unassessed";
 if(input.verifiedSupportGap===true)return "priority-support-review";
 if(input.verifiedSupportGap===null)return "unassessed";
 if(input.verifiedRecurringBarrier===true)return "planned-improvement";
 if(input.verifiedRecurringBarrier===null)return "unassessed";
 return "routine-monitoring";
}
export function buildSchoolPriorityProtocol(s,plan){
 if(!plan||plan.schoolCode!==s.id||!plan.tasks.some(t=>t.id==="protection"))throw Error("PRIORITY_PLAN_MISMATCH");
 const overseas=s.region==="재외한국학교";
 const inputs={urgentSafetyConcern:null,verifiedSupportGap:null,verifiedRecurringBarrier:null};
 return {schema:"beagu.school-priority-protocol.v1",schoolCode:s.id,status:classifySupportPriority(inputs),inputs,observedSchoolRisk:null,
  scope:overseas?"overseas-local-rules":"domestic-school",
  basis:"학교별 실제 사안·지원 공백의 확인 자료 미연결. 조사 참여 여부·백분위·교원 수는 긴급성 판정값이 아님.",
  stages:[
   {id:"immediate-protection-route",condition:"현재 안전 위해 우려 또는 보호가 필요한 긴급 상황을 실제로 알게 된 경우",response:overseas?"현지 법령·기관의 긴급 안전 및 보호 경로로 즉시 연결.":"정례 개선계획보다 현장 안전과 공식 보호·보고·지원 절차를 우선. 구체적 적용은 현행 법령·지침 및 담당기관 확인.",owner:overseas?"학교장·현지 운영기관":"학교장·교육활동 보호 담당·관할 지원기관"},
   {id:"priority-support-review",condition:"긴급 안전 문제는 없음을 확인했으나 보호·대체·필수업무 지원 공백이 확인된 경우",response:"실제 공백과 필요한 역할·시간을 확인하고 지원기관과 우선 조정. 일률적 시간 할당이나 인력 부족 단정 금지.",owner:"학교장·해당 지원기관"},
   {id:"planned-improvement",condition:"긴급성·지원 공백을 확인했으나 해당하지 않고 반복되는 운영 장애가 확인된 경우",response:"교직원 협의를 통해 원인 가설·실행과제·담당·자원을 정하고 기존 30/90/365일 계획에 연결.",owner:"학교장·교직원 협의체"},
   {id:"routine-monitoring",condition:"위 확인 항목 모두 현재 해당하지 않는다고 확인한 경우",response:"예방적 점검과 정례 익명 의견수렴을 계속하고 상황 변경 시 재평가.",owner:"학교장·교직원 협의체"},
   {id:"unassessed",condition:"긴급성·지원 공백·운영 장애 판단에 필요한 근거가 부족한 경우",response:"자료를 먼저 확인. 미확인을 안전·위험 없음으로 바꾸지 않음. 실제 긴급 상황은 자료 완성을 기다리지 않음.",owner:"학교장·담당 지원기관"}
  ],
  metric:"합의한 시한 내 처리 결과가 확인된 비식별 지원 요청 수 / 해당 시한 내 처리 대상 지원 요청 수",
  metricBaseline:null,privacy:"공개 보고서에는 개별 사건·당사자·소수 응답·실제 긴급 판정 내역을 싣지 않음. 운영기관 내부 보호 절차와 공개 보고를 분리.",sourceRefs:overseas?["E","M3"]:["E","M3","M9"]};
}


// Official budget proposal evidence: scope is the entire regional education authority,
// NOT an elementary-school allocation, an approved appropriation or actual expenditure.
// Announcement row IDs below are editorial identifiers, not official account codes.
const fiscalSources={
 F0:{label:"지방교육재정알리미 교육청재정 정기공시",url:"https://www.eduinfo.go.kr/portal/intrDiscMng/sdEduMainPage.do",dataset:"교육청재정 예산·결산 정기공시",version:"2026-12-09 조회",method:"회계연도·교육청·예산/결산 구분으로 원문 확인; 조사 표본·분자·분모 해당 없음.",limit:"공시 탐색 경로이며 특정 학교·사업의 금액이나 집행 실적을 증명하지 않음."},
 F1:{label:"경기도교육청 2027년도 본예산안 보도자료",url:"https://www.goe.go.kr/goe/na/ntt/selectNttInfo.do?bbsId=1922&mi=10102&nttSn=2379970",dataset:"경기도교육비특별회계 본예산안 보도자료, 정책 2·3 세출 편성 방향",version:"2026-11-02 발표 / 2027회계연도 / 2026-12-09 확인",method:"공식 발표의 개별 항목 금액(억원 단위)을 그대로 기록. 산출식=발표 금액 직접 전사; 조사 표본·분자·분모·비교집단 해당 없음. 내부 연결 ID는 편집용이며 공식 세부사업 코드는 미제공.",limit:"제출안의 억원 단위 발표값이며 최종 의결·추경·집행·초등학교 몫 미확인. 학교별 배분 및 사업 간 중복 제거 근거 없음."},
 F2:{label:"경기도의회 제395회 정례회 본회의 일정",url:"https://www.ggc.go.kr/site/main/schedule/natural/view/A011/395",dataset:"본회의 의사일정",version:"2026-12-09 확인",method:"2026-12-11 예산안 심의 예정 확인; 조사 표본·분자·분모 해당 없음.",limit:"예정 일정은 의결 결과가 아님. 최종 예산서 별도 확인 필요."},
 F3:{label:"지방교육재정알리미 교육비특별회계 지출",url:"https://www.eduinfo.go.kr/portal/theme/dailyOutlayCharacterPage.do",dataset:"일일수입지출현황 / 교육비특별회계 지출",version:"2026-12-09 조회",method:"공시된 예산액 대비 집행 현황 및 사업별 지출 확인 경로; 조사 표본·분자·분모 해당 없음.",limit:"직속기관 교부액도 포함될 수 있어 실제 학교 서비스 제공 또는 최종 수혜를 입증하지 않음."}
};
Object.assign(fiscalSources,{
 F4:{label:"부산광역시교육청 2027년도 예산안 보도자료",url:"https://www.pen.go.kr/main/na/ntt/selectNttInfo.do?mi=30397&nttSn=1183679",dataset:"부산교육비특별회계 제출안 / 안심교육 및 학교운영비 증액",version:"2026-11-11 발표 / 2027회계연도 / 2026-12-09 원문 확인",method:"공식 발표 항목 억원 단위 직접 전사. 교원 교육활동보호는 편성액; 학교운영비는 증액분. 표본·분자·분모·비교집단 해당 없음; 공식 세부사업 코드 미제공.",limit:"2026-12-10 의결 예정 발표. 의결·집행·초등 배정분·자격 미확인. 학교운영비 증액 전액을 교직문화 재원으로 간주하지 않음."},
 F5:{label:"경상남도교육청 2027년도 예산안 보도자료",url:"https://www.gne.go.kr/pr/user/bbs/BD_selectBbs.do?q_bbsDocNo=20261111140112436&q_bbsSn=1350",dataset:"경남교육비특별회계 제출안 / 주요 사업 다섯째·여섯째",version:"2026-11-11 발표 / 2027회계연도 / 2026-12-09 원문 확인",method:"공식 발표 억원 단위 직접 전사. 작은학교 살리기는 공동학교·농어촌유학 등을 포함한 복합 항목. 표본·분자·분모·비교집단 해당 없음; 공식 세부사업 코드 미제공.",limit:"2026-12-15 의결 예정 발표. 의결·집행·초등 배정분·자격 미확인. 복합 항목 전체를 행정·교원 지원 재원으로 해석하지 않음."}
});
Object.assign(fiscalSources,{
 F6:{label:"강원특별자치도교육청 2027년도 예산안 보도자료",url:"https://www.gwe.go.kr/promotion/bbs/view.do?bbsSn=57684&key=m2611029338660",dataset:"강원교육비특별회계 예산안 / 교원 교육활동·학교문화 지원 문단",version:"2026-11-09 발표 / 2027회계연도 / 2026-12-09 원문 확인",method:"원문 억원·만원을 억원으로 환산(1억원=10,000만원). 1,800만원=0.18억원, 2억6천만원=2.6억원, 2억2천만원=2.2억원. 공식 세부사업 코드·분모·표본·비교집단 미제공 또는 해당 없음.",limit:"11월 11일 제출 예정 발표의 편성안. 콜센터·피해교원 지원은 복합 항목이며 전문적 학습공동체는 자발적 참여·의견반영 보장 여부의 실측이 아님. 학교 배정액·최종 의결액·집행액 미확인."},
 F7:{label:"강원도의회 예결특위 심사 일정 보도",url:"https://www.yna.co.kr/view/AKR20261204128300062",dataset:"연합뉴스 2026-12-06 강원도의회 예산 심사 기사",version:"2026-12-06 보도 / 2026-12-09 확인",method:"12월 7~9일 교육청 예산 심사 및 12월 11일 본회의 의결 예정이라는 보도 확인. 분모·표본 해당 없음.",limit:"언론 보도에 의한 일정 참고이며 공식 의결 결과가 아님."}
});
Object.assign(fiscalSources,{
 F8:{label:"충청북도교육청 2027년도 예산안 보도자료",url:"https://www.cbe.go.kr/news/na/ntt/selectNttInfo.do?mi=10301&nttSn=1582150",dataset:"충북교육비특별회계 본예산 제출안 / 안심교육·상생책임교육",version:"2026-11-11 발표 / 2027회계연도 / 2026-12-09 원문 확인",method:"공식 발표 개별 항목의 억원 단위 직접 전사. 공식 세부사업 코드·초등 배정분 미제공; 조사 표본·분자·분모·비교집단 해당 없음.",limit:"제출안이며 교육위원회 수정 심사 이후 최종 의결액·집행액·학교별 자격 미확인. 농어촌학교교육활성화는 복합 목적 사업이며 교직문화 전용 예산 아님. 교육활동보호센터 상위 합계와 세부 항목 중복 합산 금지."},
 F9:{label:"충청북도의회 교육위원회 2027년도 예산안 심사 보도자료",url:"https://www.council.chungbuk.kr/kr/pressBBSview.do?uid=130195",dataset:"제439회 정례회 교육위원회 심사 결과 및 후속 의사일정",version:"2026-12-03 발표 / 2026-12-09 확인",method:"교육위원회 심사 완료 및 본회의 의결 예정일을 원문으로 확인. 조사 표본·분자·분모·비교집단 해당 없음.",limit:"교육위원회 조정 결과는 본회의 확정 예산이 아니며 아래 개별 사업의 심사 후 금액은 미제공. 예결특위 이후 결과는 별도 검증 필요."}
});
Object.assign(fiscalSources,{
  "F10": {
    "label": "경상북도교육청 2027년도 예산안 보도자료",
    "url": "https://www.gbe.kr/news/na/ntt/selectNttInfo.do?mi=17643&nttSn=1663708&searchCate=761",
    "dataset": "경북교육비특별회계 제출안 / 미래교육 역량 강화 및 교육격차 해소",
    "version": "2026-11-11 발표 / 2027회계연도 / 2026-12-09 원문 확인",
    "method": "발표 항목 억원 단위 직접 전사; 공식 세부사업 코드·분모·표본·비교집단 미제공 또는 해당 없음.",
    "limit": "복합 정책 항목으로 교직문화·업무경감 전용 금액 아님. 의결액·집행액·학교급별 배정분·지원 자격 미확인."
  },
  "F11": {
    "label": "경상북도의회 제367회 제2차 본회의 임시회의록",
    "url": "https://council.gb.go.kr/record/main?uid=15413",
    "dataset": "2027년도 교육비특별회계 예산안 제안설명 및 의결 일정",
    "version": "2026-11-23 회의 / 2026-12-09 확인",
    "method": "의장의 본회의 의결 예정일 발언 확인; 조사 표본·분자·분모 해당 없음.",
    "limit": "12월 9일 예정일은 실제 의결 결과 아님. 개별 사업 최종액 미확인."
  },
  "F12": {
    "label": "제주특별자치도교육청 2027년도 본예산안 보도자료",
    "url": "https://www.jje.go.kr/board/view.jje?boardId=BBS_0000216&dataSid=1485754&menuCd=DOM_000000201001000000",
    "dataset": "제주교육비특별회계 제출안 / 주요 교육시책별 세출예산 둘째·다섯째",
    "version": "2026-11-09 발표 / 2027회계연도 / 2026-12-09 원문 확인",
    "method": "공식 발표의 시책 분야 전체 금액을 억원 단위로 직접 전사; 해당 세부사업 코드·금액·표본·분자·분모·비교집단 미제공 또는 해당 없음.",
    "limit": "넓은 시책 분야 총액이며 교육활동 보호 또는 학교지원센터의 개별 사업비가 아님. 실제 교직문화 관련 몫·의결액·집행·학교 배정액 미확인."
  },
  "F13": {
    "label": "뉴시스 제주도의회 제456회 정례회 예산심사 일정 보도",
    "url": "https://www.newsis.com/view/NISX20261110_0003862410",
    "dataset": "정례회 일정 보도",
    "version": "2026-11-10 보도 / 2026-12-09 확인",
    "method": "12월 9일 본회의 표결 예정일 확인; 조사 표본·분자·분모 해당 없음.",
    "limit": "언론 일정 보도이며 본회의 의결 결과가 아님. 실제 최종액 별도 검증."
  }
});
Object.assign(fiscalSources,{
  "F14": {
    "label": "대구광역시교육청 2027년도 예산안 보도자료",
    "url": "https://www.dge.go.kr/pr/na/ntt/selectNttInfo.do?mi=9870&nttSn=2220617",
    "dataset": "대구교육비특별회계 본예산 제출안 / 주요 세출 및 핵심 전략 둘째",
    "version": "2026-10-29 발표 / 2026-10-26 제출 / 2027회계연도 / 2026-12-09 원문 확인",
    "method": "학교기본운영비 및 핵심 전략 둘째의 발표값을 억원 단위로 직접 전사. 공식 세부사업 코드·분자·분모·표본·비교집단 미제공 또는 해당 없음.",
    "limit": "학교기본운영비는 급식비 등 기존 목적사업비의 전환을 포함하며 실제 학교운영기본경비는 전년 수준 동결. 핵심 전략 총액은 교육권보호센터 개별 사업비가 아님. 최종 의결액·집행액·학교별 배정 및 지원 자격 미확인."
  }
});
Object.assign(fiscalSources,{
  "F15": {
    "label": "세종특별자치시의회 제110회 제1차 본회의 임시회의록",
    "url": "https://council.sejong.go.kr/cms/mntsViewer.do?mntsId=6887",
    "dataset": "2027년도 세종교육비특별회계 예산안 교육감 시정연설 / 안건 6 / 정책 방향 첫째·다섯째",
    "version": "2026-11-11 회의 / 2027회계연도 / 2026-12-09 원문 확인",
    "method": "교육감 시정연설의 정책 분야별 제출 편성액을 억원 단위로 직접 전사. 공식 세부사업 코드·초등 배정분·분자·분모·표본·비교집단 미제공 또는 해당 없음.",
    "limit": "학력·수업 혁신 및 교권 확립·지속가능 교육 정책 분야 총액이며 학교지원본부나 교원 회복 등 개별 사업비 아님. 예결특위 수정 이후 세부 사업비·최종 의결액·집행·학교별 배정 및 지원 자격 미확인."
  },
  "F16": {
    "label": "세종특별자치시의회 예결특위 교육청 본예산안 수정가결 보도자료",
    "url": "https://council.sejong.go.kr/mnu/noc/reportDataView.do?bbsSn=16741&pageNo=1&schkey=&schwrd=",
    "dataset": "제110회 정례회 예산결산특별위원회 교육비특별회계 본예산 심사 결과",
    "version": "2026-12-07 발표 / 2026-12-03~04 회의 / 2026-12-09 원문 확인",
    "method": "예결특위 수정가결 및 본회의 예정일 확인. 조사 표본·분자·분모 해당 없음.",
    "limit": "예결특위 수정가결은 본회의 확정과 다름. 위 정책 분야 및 세부 사업의 수정 후 금액은 원문에서 미제공."
  }
});
Object.assign(fiscalSources,{
  "F17": {
    "label": "인천광역시교육청 2027년도 본예산안 발표",
    "url": "https://www.ice.go.kr/ice/na/ntt/selectNttInfo.do?bbsId=1519&mi=11620&nttId=3388381&nttSn=3388381",
    "dataset": "인천교육비특별회계 본예산 제출안 / 11월 5일 보도자료 12번째 기사",
    "version": "2026-11-05 발표 / 2026-11-09 게시 / 2027회계연도 / 2026-12-09 원문 확인",
    "method": "공식 보도자료의 세출 편성 항목 금액(억원) 직접 전사. 공식 세부사업 코드·학교급별 배정·표본·분자·분모·비교집단 미제공 또는 해당 없음.",
    "limit": "여러 사업을 합친 제출안 항목이며 교직문화 전용액 아님. 교육위원회 수정가결 이후 개별 항목 금액, 본회의 최종액·학교별 지원 자격·집행 미확인."
  },
  "F18": {
    "label": "인천광역시의회 교육위원회 본예산 심사 결과",
    "url": "https://www.icouncil.go.kr/committee/bbs/bbsMsgDetail.do?bcd=report&cmcode=C601&msg_seq=4526&pgdiv=site2",
    "dataset": "인천시의회 교육위원회 2027 교육비특별회계 예산안 심사 보도자료",
    "version": "2026-12-03 심사 / 2026-12-04 발표 / 2026-12-09 원문 확인",
    "method": "상임위원회 수정가결 여부 확인. 조사 표본·분자·분모 해당 없음.",
    "limit": "상임위원회 수정가결은 본회의 확정이 아니며 개별 항목 변경 금액 미제공. 예결특위 심사 후 최종 결과 별도 확인."
  },
  "F19": {
    "label": "인천신문 인천시의회 교육위 예산 심사 및 본회의 일정 보도",
    "url": "https://www.incheonnewspaper.com/news/articleView.html?idxno=238747",
    "dataset": "2027년 교육청 본예산안 후속 일정 보도",
    "version": "2026-12-04 보도 / 2026-12-09 확인",
    "method": "12월 15일 본회의 의결 예정이라는 보도 확인. 조사 표본·분자·분모 해당 없음.",
    "limit": "언론의 일정 보도이며 실제 본회의 의결 결과가 아님."
  }
});
Object.assign(fiscalSources,{
  "F20": {
    "label": "전북특별자치도교육청 2027년 교육 운영 방향 및 본예산 편성 기자회견",
    "url": "https://www.jbe.go.kr/news/board/view.jbe?boardId=BBS_0000222&dataSid=1213147&menuCd=DOM_000001201001000000",
    "dataset": "2027년도 전북 교육비특별회계 제출안의 정책사업별 편성액 설명",
    "version": "2026-11-16 공식 보도자료 / 2027회계연도 / 2026-12-09 공식 페이지 검색 색인 본문 확인",
    "method": "공식 보도자료 본문의 정책사업 편성액(억원)을 전사. 공식 세부사업 코드·초등 배정·표본·분자·분모·비교집단 미제공 또는 해당 없음.",
    "limit": "제출안 정책 항목이며 초등 교직문화 전용 재원 아님. 지역 교육자치 및 공동체 활동은 복합 사업. 개별 학교 배정·지원 자격·최종 의결·실제 집행 미확인. 직접 페이지 재열람 제한으로 공식 사이트 검색 색인 본문을 사용."
  },
  "F21": {
    "label": "전북특별자치도교육청 2027년도 본예산안 제출 발표",
    "url": "https://www.jbe.go.kr/news/board/view.jbe?boardId=BBS_0000222&dataSid=1211185&menuCd=DOM_000001201001000000",
    "dataset": "2027년도 전북 교육비특별회계 예산안 제출 및 심의 예정 일정",
    "version": "2026-11-11 공식 보도자료 / 2026-12-09 공식 페이지 검색 색인 확인",
    "method": "보도자료의 제출일과 12월 14일 최종 확정 예정 일정 확인. 표본·분자·분모 해당 없음.",
    "limit": "예정 일정으로 최종 의결·수정 금액 확인 아님. 제목의 금액 오기와 본문을 구별하고 이 자료의 총액은 보고서 수치로 전재하지 않음."
  }
});
Object.assign(fiscalSources,{
  "F22": {
    "label": "울산광역시교육청 2027년도 예산안 발표",
    "url": "https://use.go.kr/news/user/bbs/BD_selectBbs.do?q_bbsDocNo=20261110173235066&q_bbsSn=1005",
    "dataset": "2027 울산교육비특별회계 본예산 제출안 정책별 편성액",
    "version": "2026-11-10 공식 발표 / 2026-12-09 공식 사이트 검색 색인 본문 확인",
    "method": "공식 발표의 교육활동 보호 및 학교지원센터 항목 편성액(억원) 전사. 공식 세부 사업코드, 분자·분모, 표본 및 비교집단 미제공 또는 해당 없음.",
    "limit": "제출안으로 최종 의결액 및 초등학교 배정·지원 자격·집행·실제 효과 미확인. 직접 페이지 열람 제한, 공식 검색 색인 본문 활용."
  },
  "F23": {
    "label": "울산광역시교육감 2027년 본예산안 기자회견 전문",
    "url": "https://use.go.kr/soe/user/bbs/BD_selectBbs.do?q_bbsDocNo=20261110130836498&q_bbsSn=2448",
    "dataset": "2027 본예산안 정책방향 및 학교지원·대체수업 지원 확대 계획",
    "version": "2026-11-10 기자회견 / 2026-12-09 공식 사이트 검색 색인 본문 확인",
    "method": "학교지원센터 편성액과 보결수업·교육활동 침해 교원 특별휴가 대체수업 시간강사 지원 확대 계획 확인. 개별 대체수업 사업액·대상·분모 미제공.",
    "limit": "정책 발표이며 실제 지원 확대, 교원의 부담 경감, 학교별 예산 또는 인과효과를 입증하지 않음."
  },
  "F24": {
    "label": "울산광역시의회 예산결산특별위원회 의안정보",
    "url": "https://www.council.ulsan.kr/comm/sub/list.do?bbsId=bill&commCode=E011",
    "dataset": "2027 교육비특별회계 예산안 의안번호 120",
    "version": "2026-11-05 의안 제출 / 2026-12-09 조회(검색 색인 기준)",
    "method": "의안 목록의 제출일과 본회의 처리결과 미기재 확인. 12월 11일 예정일은 F22 교육청 발표에 근거. 표본·분자·분모 해당 없음.",
    "limit": "본회의 최종 의결 및 조정액 미확인; 목록 갱신 지연 가능."
  },
"F25": {"label":"대전광역시의회 본회의 교육감 예산안 제안설명(임시 회의록)","url":"https://council.daejeon.go.kr/cms/mntsViewer.do?mntsId=8634","dataset":"제300회 제2차 본회의, 2027년도 교육비특별회계 예산안 제안설명 중 미래 교육환경 및 공교육 책임","version":"2026-11-18 제안설명 / 2027회계연도 / 2026-12-09 공개 임시 회의록 확인","method":"발표된 복합 항목의 억원 단위 편성액 직접 기록. 조사 표본·분자·분모·비교집단 해당 없음; 공식 세부사업 코드 미제공.","limit":"임시 회의록이며 확정 회의록 및 세부사업별 조정액 미확인. 교직문화·업무경감 전용 예산이 아니고 초등학교 배정·지원 자격·집행·효과 미확인."},
"F26": {"label":"대전광역시의회 제300회 정례회 의사일정","url":"https://council.daejeon.go.kr/svc/cns/SchSesnView.do?bbsSn=1183&pageNo=1","dataset":"예산결산특별위원회 및 본회의 예산안 심사·의결 일정","version":"2026-12-09 조회 / 2027회계연도","method":"본회의 의결 예정일 확인; 조사 표본·분자·분모 해당 없음.","limit":"일정이며 실제 의결 결과 미확인."},
"F27": {"label":"대전광역시의회 교육위원회 예산안 조정·의결(임시 회의록)","url":"https://council.daejeon.go.kr/cms/mntsViewer.do?mntsId=8620","dataset":"제300회 제6차 교육위원회 2027년도 교육비특별회계 예산안 조정 및 의결","version":"2026-11-27 회의 / 2026-12-09 공개 임시 회의록 확인","method":"세출 조정 및 수정가결 여부, 현장 의견 수렴·검증·투명한 기준 요청의 문맥 확인; 수치 전사 없음.","limit":"상임위 심사 단계이며 최종 의결·개별 연결 항목의 조정액 미확인. 의회 요청은 실제 학교별 문제나 지원 효과가 아님."},
"F28": {"label":"라이브서울 제340회 서울특별시의회 정례회 본회의 교육감 예산안 설명","url":"https://tv.seoul.go.kr/v/1a575ef5cec54590a4f70f592e5c6792","dataset":"2026-11-02 본회의 공개 음성·문자 지원 / 2027년도 교육비특별회계 교육활동 보호","version":"2026-11-02 설명 / 2027회계연도 / 2026-12-09 공개 문자자료 확인","method":"교육활동 보호 편성액 68억원을 공개 문자자료에서 확인하고 11월 4일 한겨레 보도와 대조. 표본·분자·분모·비교집단 해당 없음; 공식 세부사업 코드 미제공.","limit":"자동 문자자료 및 보도에 의한 교차 확인; 확정 회의록·세부사업별 금액·실제 지원자격·학교 배정·의결액·집행·효과 미확인. 영상·문자 원문 재배포 없음."},
"F29": {"label":"서울특별시의회 2026년도 연간일정","url":"https://admin.smc.seoul.kr/publish/view.do?menuId=001003001002027","dataset":"제340회 정례회 일정; 의안 12-00350 제출안 상태 별도 대조","version":"2026-12-09 조회 / 2027회계연도","method":"정례회 종료 예정일 확인. 표본·분자·분모 해당 없음. 의안 12-00350은 2026-10-30 제출·회부, 최종 처리결과 미기재.","limit":"회기 종료 예정일이며 해당 의안의 확정 의결일·결과는 미확인. 의안정보: https://www.smc.seoul.kr/info/billRead.do?billNo=00350&billNum=1&billTypeCd=1&generationNum=012&menuId=006002001&pageIndex=1&pageSize=30&propTypeCd=02&schCsel=&url=%2FbillNewList.do"}
});
Object.assign(fiscalSources,{F30:{"label":"부산시의회 2027년 교육비특별회계 본회의 처리 보도(연합뉴스)","url":"https://www.yna.co.kr/amp/view/AKR20261210059151051","dataset":"2026-12-10 부산시의회 본회의 및 교육청 예산 심사 결과 보도","version":"2026-12-10 11:10 보도 / 2027회계연도 / 2026-12-10 확인","method":"본회의 통과 보도 및 일부 세부사업 조정 사실 확인. 부산시의회 공식 의사일정(https://council.busan.go.kr/council/activity)과 회의일 대조. 표본·분자·분모·비교집단 해당 없음.","limit":"언론의 본회의 처리 보도이며 교육청 최종 세부 예산서·의결 원문 직접 확인은 미완료. 총액 통과와 개별 사업액 확정은 구분. 연결 항목별 조정액·지원자격·집행·효과 미확인."}});
Object.assign(fiscalSources,{
 F31:{label:"충남도의회 예결특위 심사 결과 보도",url:"https://www.ipnews.kr/news/articleViewAmp.html?idxno=1276580",dataset:"충남도의회 제372회 예결특위 교육청 예산안 심사 보도",version:"2026-12-10 보도 / 2027회계연도 / 2026-12-10 확인",method:"예결특위 심사 완료와 본회의 예정일 확인; 원문 예산서·의결서 미확보. 표본·분자·분모·비교집단 해당 없음.",limit:"위원회 단계 언론 보도. 기금 포함 총액과 교육비특별회계 총액은 다를 수 있어 금액 미전재. 개별 사업 확정·배정·집행 미확인."},
 F32:{label:"충남교육청 제출안 관련 교권보호·학교운영비 보도",url:"https://www.yna.co.kr/view/AKR20261105138700063?input=1215m",dataset:"충남교육청 2027년 예산 제출 관련 보도",version:"2026-11-05 보도 / 2027회계연도 / 2026-12-10 확인",method:"교육활동 보호 및 학교운영비 관련 발표 내용을 교차 보도와 대조; 금액 미전재. 표본·분자·분모 해당 없음.",limit:"보호와 체험교육 복합 금액을 보호 전용으로 해석하지 않음. 공식 사업 원문·코드·금액·수혜 조건 미확보."},
 F33:{label:"전남광주통합특별시의회 교육청 예결특위 공식 보도자료 목록",url:"https://council.jeonnam-gwangju.go.kr/jngjassem/board/7/2/read/3633",dataset:"2027년도 교육예산 심사 보도자료 게시 항목",version:"2026-12-07 게시 / 2027회계연도 / 2026-12-10 확인",method:"공식 게시 제목·게시일 확인; 첨부 HWPX 본문 미확보. 표본·분자·분모 해당 없음.",limit:"공식 심사 안내의 존재만 확인; 개별 사업 원문이나 최종 의결 결과 아님."},
 F34:{label:"전남광주통합교육청 예결위 심사 결과 보도",url:"https://www.yna.co.kr/view/AKR20261210127700054",dataset:"통합교육청 2027년 본예산안 예결위 통과 및 조정 보도",version:"2026-12-10 보도 / 2027회계연도 / 2026-12-10 확인",method:"예결위 단계 및 본회의 예정일 확인; 교원 연수 관련 삭감 보도 등 확인. 금액 미전재; 표본·분자·분모 해당 없음.",limit:"본회의 최종 의결 및 개별 학교 수혜 미확인. 두 비교지역은 같은 법정 교육청이며 재원 중복 합산 금지."},
 F35:{label:"통합특별시의회 교육청예결특위 학교운영비 전환 관련 보도",url:"https://pressna.com/news/newsview.php?ncode=1065595718634516",dataset:"2027년도 본예산안 심사 관련 학교기본운영비 전환 및 학생지원 유지 요청 보도",version:"2026-12-10 보도 / 2027회계연도 / 2026-12-10 확인",method:"재원 배분 자율성과 학생지원 축소 방지의 동시 검토 필요 확인; 금액 미전재; 표본·분자·분모 해당 없음.",limit:"심사 과정 보도, 실제 배분 자율성이나 업무경감 효과 증거 아님. 공식 세부 예산서 미확보."}
});
const pendingFiscalRegistry={
 "충남":{authority:"충청남도교육청",sourceRefs:["F31","F32"],decisionDate:"2026-12-15",check:"교육활동 보호 지원과 학교운영비 재원의 실제 신청 조건을 확인하고, 복합 사업에서 보호 전용액을 분리 확인합니다."},
 "광주":{authority:"전남광주통합특별시교육청",sourceRefs:["F33","F34","F35"],decisionDate:"2026-12-16",check:"학교운영비 전환 대상과 학생 지원의 유지 여부, 교원 연수 조정 및 업무부담 변화의 확인을 요청합니다. 전남권과 같은 공급기관의 재원은 별도 총액으로 합산하지 않습니다."},
 "전남":{authority:"전남광주통합특별시교육청",sourceRefs:["F33","F34","F35"],decisionDate:"2026-12-16",check:"학교운영비 전환 대상과 학생 지원의 유지 여부, 교원 연수 조정 및 업무부담 변화의 확인을 요청합니다. 광주권과 같은 공급기관의 재원은 별도 총액으로 합산하지 않습니다."}
};
const pendingFiscalRefsFor=regions=>[...new Set(regions.flatMap(r=>pendingFiscalRegistry[r]?.sourceRefs??[]))];
export function pendingFiscalParagraph(p,asOf){
 if(!p)return null;
 return "재원 확인 보류: "+p.authority+"의 예산결산특별위원회 심사 결과가 보도되었으며, 본회의 "+p.decisionDate+(p.decisionDate<=asOf?" 예정일 경과 — 결과 재확인 필요.":" 예정.")+" 공식 세부 사업 원문·최종 의결액·학교별 수혜 미확인. "+p.check;
}
const fiscalRegistry=[{
 region:"경기",authority:"경기도교육청",fiscalYear:2027,stage:"submitted-proposal",publishedAt:"2026-11-02",checkedAt:"2026-12-09",sourceRef:"F1",statusRef:"F2",
 programs:[
 {id:"GG-2027-P2-PROTECTION",sourceSection:"정책 2",name:"교권보호",amountEok:59,questionRefs:["Q14"],officialProgramCode:null},
 {id:"GG-2027-P2-WORK",sourceSection:"정책 2",name:"학교업무 개선·현장 지원",amountEok:8,questionRefs:["Q11","Q15"],officialProgramCode:null},
 {id:"GG-2027-P3-RECOVERY",sourceSection:"정책 3",name:"피해교원 치유·마음건강 지원",amountEok:47,questionRefs:["Q14"],officialProgramCode:null}
 ],decisionDate:"2026-12-11",decisionNote:"경기도의회 본회의 일정"},
 {region:"부산",authority:"부산광역시교육청",fiscalYear:2027,stage:"submitted-proposal",publishedAt:"2026-11-11",checkedAt:"2026-12-10",sourceRef:"F4",statusRef:"F30",decisionDate:"2026-12-10",decisionNote:"교육청 발표의 부산시의회 본회의 예정일",decisionEvidenceStatus:"plenary-passed-reported",decisionEvidenceNote:"2026-12-10 본회의 통과 보도 확인. 총액 통과와 개별 사업 조정은 구별하며 최종 세부 예산서 및 의결 원문은 미확인",programs:[
 {id:"BS-2027-PROTECTION",sourceSection:"안심교육",name:"교원 교육활동보호",amountEok:22,amountKind:"proposed-appropriation",questionRefs:["Q14"],officialProgramCode:null,scopeNote:"피해교원 상담·법률 지원 및 힐링센터 추진 등을 포함"},
 {id:"BS-2027-OPERATING-DELTA",sourceSection:"학교운영비 재구조화",name:"학교운영비 증액분",amountEok:148,amountKind:"increase-not-total",questionRefs:["Q11","Q15"],officialProgramCode:null,scopeNote:"학교운영비 증액분이며 업무경감 전용 예산이나 총액 아님; 재정 자율성 확인 경로"}
 ]},
 {region:"경남",authority:"경상남도교육청",fiscalYear:2027,stage:"submitted-proposal",publishedAt:"2026-11-11",checkedAt:"2026-12-09",sourceRef:"F5",statusRef:"F5",decisionDate:"2026-12-15",decisionNote:"교육청 발표의 경남도의회 본회의 예정일",programs:[
 {id:"GN-2027-PROTECTION",sourceSection:"여섯째 분야",name:"교권보호 118 원스톱 서비스",amountEok:24,amountKind:"proposed-appropriation",questionRefs:["Q14"],officialProgramCode:null,scopeNote:"실제 신청 자격·지원 범위 별도 확인"},
 {id:"GN-2027-SMALL-SCHOOL",sourceSection:"다섯째 분야",name:"작은학교 살리기",amountEok:21,amountKind:"bundled-proposal",questionRefs:["Q11","Q15"],officialProgramCode:null,scopeNote:"공동학교·농어촌유학 등 복합 예산이며 행정지원 전용 아님; 공동지원 가능성 확인 경로"}
 ]},
 {region:"강원",authority:"강원특별자치도교육청",fiscalYear:2027,stage:"submitted-proposal",publishedAt:"2026-11-09",checkedAt:"2026-12-09",sourceRef:"F6",statusRef:"F7",decisionDate:"2026-12-11",decisionNote:"12월 6일 연합뉴스의 강원도의회 예산심사 일정 보도",programs:[
 {id:"GW-2027-PROTECTION",sourceSection:"교원 교육활동·학교문화 지원 문단",name:"교권보호지원단 콜센터·피해교원 회복 및 치유",amountEok:2,amountKind:"bundled-proposal",questionRefs:["Q14"],officialProgramCode:null,scopeNote:"콜센터·심리회복 및 치유 복합 편성액이며 학생 분리 인력·공간의 실제 확보 여부는 별도 확인"},
 {id:"GW-2027-WORK",sourceSection:"교원 교육활동·학교문화 지원 문단",name:"학교 행정업무 경감",amountEok:0.18,amountKind:"proposed-appropriation",questionRefs:["Q11","Q15"],officialProgramCode:null,scopeNote:"원문 1,800만원을 0.18억원으로 환산; 학교별 지원시간이나 배정액 아님"},
 {id:"GW-2027-PLC",sourceSection:"교원 교육활동·학교문화 지원 문단",name:"학교 안팎 전문적 학습공동체 운영",amountEok:2.6,amountKind:"proposed-appropriation",questionRefs:["Q19","Q21"],officialProgramCode:null,scopeNote:"원문 2억6천만원을 2.6억원으로 환산; 교직원 의견반영·이견존중이나 참여 자율성의 실측은 아님"},
 {id:"GW-2027-AI-ADMIN",sourceSection:"교원 교육활동·학교문화 지원 문단",name:"AI 행정도우미 운영",amountEok:2.2,amountKind:"proposed-appropriation",questionRefs:["Q15"],officialProgramCode:null,scopeNote:"원문 2억2천만원을 2.2억원으로 환산; 실제 업무시간 절감·개인정보 보호 및 검토 부담을 별도 확인"}
 ]},
 {region:"충북",authority:"충청북도교육청",fiscalYear:2027,stage:"submitted-proposal",publishedAt:"2026-11-11",checkedAt:"2026-12-09",sourceRef:"F8",statusRef:"F9",decisionDate:"2026-12-15",decisionNote:"충북도의회 12월 3일 교육위원회 심사 완료 보도자료(개별 사업 조정액 미확인)",programs:[
 {id:"CB-2027-VICTIM",sourceSection:"안심교육",name:"교육활동 침해 피해교원 지원",amountEok:5,amountKind:"proposed-appropriation",questionRefs:["Q14"],officialProgramCode:null,scopeNote:"교육활동보호센터 운영 상위 항목의 일부; 실제 학생 분리 공간·대체 인력 지원 여부와 신청 자격은 별도 확인"},
 {id:"CB-2027-INSURANCE",sourceSection:"안심교육",name:"교원보호공제사업",amountEok:2,amountKind:"proposed-appropriation",questionRefs:["Q14"],officialProgramCode:null,scopeNote:"공제 보장 범위와 실제 지급·신청 자격 미확인"},
 {id:"CB-2027-PROTECTION",sourceSection:"안심교육",name:"교권보호위원회 운영 및 교육활동보호",amountEok:6,amountKind:"bundled-proposal",questionRefs:["Q14"],officialProgramCode:null,scopeNote:"복합 편성 항목; 실제 학교별 보호체계 작동의 증거 아님"},
 {id:"CB-2027-RURAL",sourceSection:"상생·책임교육",name:"농어촌학교교육활성화",amountEok:39,amountKind:"bundled-proposal",questionRefs:["Q11","Q15"],officialProgramCode:null,scopeNote:"인구감소지역교육지원 등을 포함하는 사업; 공동 지원 가능성의 확인 경로이며 업무경감 전용 예산 아님"}
 ]},
{
  "region": "경북",
  "authority": "경상북도교육청",
  "fiscalYear": 2027,
  "stage": "submitted-proposal",
  "publishedAt": "2026-11-11",
  "checkedAt": "2026-12-09",
  "sourceRef": "F10",
  "statusRef": "F11",
  "decisionDate": "2026-12-09",
  "decisionNote": "11월 23일 경상북도의회 본회의 임시회의록의 의결 예정일(최종 결과 미확인)",
  "programs": [
    {
      "id": "GB-2027-RURAL",
      "sourceSection": "교육격차 해소와 촘촘한 교육복지 실현",
      "name": "농산어촌 및 소규모학교 지원",
      "amountEok": 296,
      "amountKind": "bundled-proposal",
      "questionRefs": [
        "Q11",
        "Q15"
      ],
      "officialProgramCode": null,
      "scopeNote": "지역 교육여건 개선 복합 예산이며 행정지원 전용 아님. 실제 공동 업무·대체인력 지원 가능성 별도 확인"
    },
    {
      "id": "GB-2027-PROFESSIONAL",
      "sourceSection": "인공지능·디지털 기반 미래교육 역량 강화",
      "name": "미래교육 역량 강화 및 교원 전문성 신장",
      "amountEok": 64,
      "amountKind": "bundled-proposal",
      "questionRefs": [
        "Q19",
        "Q21"
      ],
      "officialProgramCode": null,
      "scopeNote": "복합 역량 강화 예산이며 교직원 의견 반영·이견 존중·연수 자율성 또는 업무시간 절감의 실측 아님"
    }
  ]
},
{
  "region": "제주",
  "authority": "제주특별자치도교육청",
  "fiscalYear": 2027,
  "stage": "submitted-proposal",
  "publishedAt": "2026-11-09",
  "checkedAt": "2026-12-09",
  "sourceRef": "F12",
  "statusRef": "F13",
  "decisionDate": "2026-12-09",
  "decisionNote": "11월 10일 뉴시스의 제주도의회 표결 일정 보도(최종 결과 미확인)",
  "programs": [
    {
      "id": "JJ-2027-INCLUSIVE",
      "sourceSection": "둘째 주요 교육시책",
      "name": "모두를 품는 포용교육 분야 전체(교육활동 보호 포함)",
      "amountEok": 2126,
      "amountKind": "bundled-proposal",
      "questionRefs": [
        "Q14"
      ],
      "officialProgramCode": null,
      "scopeNote": "교육복지·특수통합교육·학생 안전 등을 포함한 시책 총액. 교육활동 보호 개별 사업비 미제공"
    },
    {
      "id": "JJ-2027-ADMIN",
      "sourceSection": "다섯째 주요 교육시책",
      "name": "현장을 지원하는 청렴행정 분야 전체(학교지원센터 포함)",
      "amountEok": 732,
      "amountKind": "bundled-proposal",
      "questionRefs": [
        "Q11",
        "Q15"
      ],
      "officialProgramCode": null,
      "scopeNote": "시설·계약·청렴 행정 등을 포함한 시책 총액. 학교지원센터·행정업무 경감 개별 사업비 미제공"
    }
  ]
},
{
  "region": "대구",
  "authority": "대구광역시교육청",
  "fiscalYear": 2027,
  "stage": "submitted-proposal",
  "publishedAt": "2026-10-29",
  "checkedAt": "2026-12-09",
  "sourceRef": "F14",
  "statusRef": "F14",
  "decisionDate": "2026-12-14",
  "decisionNote": "교육청 공식 발표의 대구시의회 본회의 의결 예정일",
  "programs": [
    {
      "id": "DG-2027-OPERATING",
      "sourceSection": "주요 세출예산",
      "name": "학교기본운영비",
      "amountEok": 4898,
      "amountKind": "bundled-proposal",
      "questionRefs": [
        "Q11",
        "Q15"
      ],
      "officialProgramCode": null,
      "scopeNote": "급식비 등 기존 목적사업비의 회계상 전환 포함; 실제 학교운영기본경비는 전년 수준 동결. 자율 사용 가능 재원 증가나 업무경감 효과를 의미하지 않음"
    },
    {
      "id": "DG-2027-KB-PROTECTION",
      "sourceSection": "핵심 전략 둘째",
      "name": "한국형 바칼로레아 실현 정책 분야 전체(교육권보호센터 운영 강화 포함)",
      "amountEok": 786,
      "amountKind": "bundled-proposal",
      "questionRefs": [
        "Q14"
      ],
      "officialProgramCode": null,
      "scopeNote": "교육과정·기초학력 등을 포함한 정책 분야 총액이며 교육권보호센터 개별 사업비 미제공; 실제 지원 범위 및 신청 자격 별도 확인"
    }
  ]
},
{
  "region": "세종",
  "authority": "세종특별자치시교육청",
  "fiscalYear": 2027,
  "stage": "submitted-proposal",
  "publishedAt": "2026-11-11",
  "checkedAt": "2026-12-09",
  "sourceRef": "F15",
  "statusRef": "F16",
  "decisionDate": "2026-12-15",
  "decisionNote": "12월 7일 세종시의회 공식 보도자료의 예결특위 수정가결 이후 본회의 일정(개별 사업 조정액 미확인)",
  "programs": [
    {
      "id": "SJ-2027-LEARNING-SUPPORT",
      "sourceSection": "교육감 시정연설 정책 방향 첫째",
      "name": "탄탄한 학력과 수업 혁신 분야 전체(학교지원본부 수업·행정 지원 포함)",
      "amountEok": 190,
      "amountKind": "bundled-proposal",
      "questionRefs": [
        "Q11",
        "Q15"
      ],
      "officialProgramCode": null,
      "scopeNote": "교육과정·기초학력 지원·연수 등을 포함한 정책 분야 총액. 학교지원본부 개별 사업비 미제공; 실제 지원 가능 업무와 시간, 교원 업무시간 변화 별도 확인"
    },
    {
      "id": "SJ-2027-PROTECTION-CULTURE",
      "sourceSection": "교육감 시정연설 정책 방향 다섯째",
      "name": "교권 확립과 지속 가능한 교육 분야 전체",
      "amountEok": 170,
      "amountKind": "bundled-proposal",
      "questionRefs": [
        "Q14",
        "Q11",
        "Q15",
        "Q19",
        "Q21"
      ],
      "officialProgramCode": null,
      "scopeNote": "교원 회복·행정업무 경감·학교 자치·생태전환 등을 포함한 정책 분야 총액. 교육활동 보호·행정업무 경감 개별 사업비 미제공; 신청 자격과 지원 효과 및 자발적 의견 반영 별도 확인"
    }
  ]
},
{
  "region": "인천",
  "authority": "인천광역시교육청",
  "fiscalYear": 2027,
  "stage": "submitted-proposal",
  "publishedAt": "2026-11-05",
  "checkedAt": "2026-12-09",
  "sourceRef": "F17",
  "statusRef": "F19",
  "reviewRef": "F18",
  "reviewNote": "2026-12-03 교육위원회 수정가결(2026-12-04 공식 발표). 개별 항목 변경액 및 본회의 최종액은 미제공.",
  "decisionDate": "2026-12-15",
  "decisionNote": "12월 4일 인천신문 본회의 예정일 보도(최종 의결 미확인)",
  "programs": [
    {
      "id": "IC-2027-PROTECTION",
      "sourceSection": "학생 성장 및 미래교육 기반 확충",
      "name": "교육활동 보호·교원 법률 및 심리 지원·안전한 학교환경",
      "amountEok": 62,
      "amountKind": "bundled-proposal",
      "questionRefs": [
        "Q14"
      ],
      "officialProgramCode": null,
      "scopeNote": "학교 안전 관련 사업도 포함하며 피해교원 지원 개별 금액 및 대체인력·학생 분리 공간 확보 여부 미확인"
    },
    {
      "id": "IC-2027-OPERATING",
      "sourceSection": "학교재정지원·학생복지·유아학비",
      "name": "학교기본운영비 및 사립학교 재정지원",
      "amountEok": 6454,
      "amountKind": "bundled-proposal",
      "questionRefs": [
        "Q11",
        "Q15"
      ],
      "officialProgramCode": null,
      "scopeNote": "학교 재정 자율성 검토 참고. 학교급·설립유형별 배정이나 업무경감 전용 재원 및 실제 자율성 보장 미확인"
    },
    {
      "id": "IC-2027-ADMIN",
      "sourceSection": "인건비 및 기타 필수경비",
      "name": "교육행정 운영 및 학교 현장 지원",
      "amountEok": 597,
      "amountKind": "bundled-proposal",
      "questionRefs": [
        "Q11",
        "Q15"
      ],
      "officialProgramCode": null,
      "scopeNote": "교육행정 운영을 포함한 복합 항목. 공동 행정·업무경감 세부액과 실제 학교별 지원시간은 미제공"
    }
  ]
},
{
  "region": "전북",
  "authority": "전북특별자치도교육청",
  "fiscalYear": 2027,
  "stage": "submitted-proposal",
  "publishedAt": "2026-11-16",
  "checkedAt": "2026-12-09",
  "sourceRef": "F20",
  "statusRef": "F21",
  "decisionDate": "2026-12-14",
  "decisionNote": "11월 11일 교육청 제출안 보도자료의 최종 확정 예정일(실제 의결 미확인)",
  "programs": [
    {
      "id": "JB-2027-RIGHTS",
      "sourceSection": "교사가 존중받고 수업에 집중할 수 있는 학교",
      "name": "교육인권 보호망 구축",
      "amountEok": 39,
      "questionRefs": [
        "Q14"
      ],
      "officialProgramCode": null,
      "scopeNote": "교원 보호 세부 대상·학생 분리 공간·법률지원 및 학교별 배정 미확인"
    },
    {
      "id": "JB-2027-WORK",
      "sourceSection": "교사가 존중받고 수업에 집중할 수 있는 학교",
      "name": "학교 업무 경감",
      "amountEok": 22,
      "questionRefs": [
        "Q11",
        "Q15"
      ],
      "officialProgramCode": null,
      "scopeNote": "학교별 실제 행정지원 시간·대체인력·업무배분 개선 여부 미확인"
    },
    {
      "id": "JB-2027-COMMUNITY",
      "sourceSection": "전북형 상생교육",
      "name": "교육공동체 활동과 지역 교육자치 활성화",
      "amountEok": 60,
      "amountKind": "bundled-proposal",
      "questionRefs": [
        "Q19",
        "Q21"
      ],
      "officialProgramCode": null,
      "scopeNote": "교직원 숙의 전용액이 아닌 복합 항목. 학교가 자발적으로 제안한 협의 의제와 사업 대상의 일치 여부를 확인하는 참고 경로이며 지원 또는 민주성 개선 효과를 보장하지 않음"
    }
  ]
},
{
  "region": "울산",
  "authority": "울산광역시교육청",
  "fiscalYear": 2027,
  "stage": "submitted-proposal",
  "publishedAt": "2026-11-10",
  "checkedAt": "2026-12-09",
  "sourceRef": "F22",
  "statusRef": "F24",
  "reviewRef": "F23",
  "reviewNote": "2026-11-10 기자회견에서 보결수업 및 교육활동 침해 교원 특별휴가 대체수업 시간강사 지원 확대 계획 확인. 개별 재원 및 실제 시행 미확인.",
  "decisionDate": "2026-12-11",
  "decisionNote": "11월 10일 교육청 공식 발표의 확정 예정일(의안정보 본회의 처리결과 미기재)",
  "programs": [
    {
      "id": "US-2027-PROTECTION",
      "sourceSection": "더 따뜻한 관계",
      "name": "교육활동 보호",
      "amountEok": 17,
      "amountKind": "proposed-appropriation",
      "questionRefs": [
        "Q14"
      ],
      "officialProgramCode": null,
      "scopeNote": "특별휴가 대체수업 시간강사 지원 확대 계획과 함께 지원 조건·대상·실제 대체시간을 확인. 해당 세부 사업액 또는 개별 학교 배정 미확인."
    },
    {
      "id": "US-2027-SUPPORT",
      "sourceSection": "더 가까운 행정",
      "name": "학교지원센터 운영",
      "amountEok": 41,
      "amountKind": "proposed-appropriation",
      "questionRefs": [
        "Q11",
        "Q15"
      ],
      "officialProgramCode": null,
      "scopeNote": "학교의 공동 업무·보결 및 행정지원 가능 여부를 확인할 참고 경로. 실제 학교별 지원시간, 이용 자격 및 업무경감 효과 미확인."
    }
  ]
},
{
  "region": "대전",
  "authority": "대전광역시교육청",
  "fiscalYear": 2027,
  "stage": "submitted-proposal",
  "publishedAt": "2026-11-18",
  "checkedAt": "2026-12-09",
  "sourceRef": "F25",
  "statusRef": "F26",
  "reviewRef": "F27",
  "reviewNote": "2026-11-27 교육위원회 수정가결(임시 회의록). 조리기기 도입 등과 관련하여 현장 의견 수렴·객관적 검증·투명한 기준을 주문함. 연결 항목별 조정액과 본회의 최종 결과 미확인.",
  "decisionDate": "2026-12-15",
  "decisionNote": "시의회 본회의 의결 예정일, 실제 의결 미확인",
  "programs": [
    {
      "id": "DJ-2027-INSTRUCTION",
      "sourceSection": "공교육 책임 강화",
      "name": "기초학력 보장·교실수업 개선 등 초·중등 교육력 제고",
      "amountEok": 109,
      "amountKind": "bundled-proposal",
      "questionRefs": [
        "Q11",
        "Q15"
      ],
      "officialProgramCode": null,
      "scopeNote": "교직문화 개선 전용액이 아닌 복합 항목. 수업 지원에 필요한 협의시간과 기존 업무 조정 가능 여부를 확인하는 간접 참고 경로이며 실제 지원사업 자격 미확인"
    },
    {
      "id": "DJ-2027-DIGITAL",
      "sourceSection": "미래 교육환경 변화 대응",
      "name": "학교 무선망·스마트단말기 등 디지털 AI 교육 기반 조성",
      "amountEok": 169,
      "amountKind": "bundled-proposal",
      "questionRefs": [
        "Q15"
      ],
      "officialProgramCode": null,
      "scopeNote": "디지털 인프라 전체 복합 항목으로 행정업무 경감 전용액 아님. 도입·유지에 따른 추가 업무와 지원 필요를 교직원 숙의로 확인하며 업무 절감 효과는 미확인"
    }
  ]
},
{
  "region": "서울",
  "authority": "서울특별시교육청",
  "fiscalYear": 2027,
  "stage": "submitted-proposal",
  "publishedAt": "2026-11-02",
  "checkedAt": "2026-12-09",
  "sourceRef": "F28",
  "statusRef": "F29",
  "decisionDate": "2026-12-23",
  "decisionNote": "시의회 정례회 종료 예정일(해당 의안의 의결일 미확인)",
  "programs": [
    {
      "id": "SE-2027-PROTECTION",
      "sourceSection": "교육활동 보호",
      "name": "교육활동 보호",
      "amountEok": 68,
      "amountKind": "bundled-proposal",
      "questionRefs": [
        "Q14"
      ],
      "officialProgramCode": null,
      "scopeNote": "교육활동 보호 관련 복합 편성안이며 개별 학교의 배정액·지원 자격·보호체계 효과는 미확인. 학교는 실제 교육활동 보호 요청의 접수와 결과 안내, 대체 지원 가능성을 담당기관에 확인"
    }
  ]
}];
export function fiscalDecisionParagraph(b,asOf){
 if(b.decisionEvidenceStatus==="plenary-passed-reported")return "의결 확인: "+b.decisionEvidenceNote+"("+b.checkedAt+" 확인). 아래 연결 항목은 최초 제출안 기준이며 최종 의결액·실제 집행은 미확인입니다.";
 const due=b.decisionDate<=asOf;
 return "의결 확인: "+b.decisionNote+" 기준 "+b.decisionDate+(due?" 예정이었던 일정":" 예정")+"("+b.checkedAt+" 확인). "+(due?"기준일 현재 의결 원문·결과 재확인 필요. ":"")+"본예산 제출안은 최종 의결 결과가 아닙니다.";
}
const fiscalRefsFor=regions=>[...new Set(fiscalRegistry.filter(x=>regions.includes(x.region)).flatMap(x=>[x.sourceRef,x.statusRef,...(x.reviewRef?[x.reviewRef]:[])]))];
const officialProtectionRoutes={"부산":{"id":"SP1","label":"부산교육활동보호센터","url":"https://home.pen.go.kr/forteacher/","services":"심리상담·법률상담 신청, 원스톱 지원단 및 프로그램 이용 안내","eligibility":"센터 이용방법과 개별 신청 조건 확인","version":"2026-03-26 게시된 보호계획·매뉴얼 목록 및 2026-06-09 연수자료 목록 확인 / 포털 2026-12-10 조회"},"대구":{"id":"SP2","label":"대구교육청 무료법률상담","url":"https://www.dge.go.kr/law/cm/cntnts/cntntsView.do?cntntsId=3732&mi=4650","services":"교육활동·학교행정 관련 법률상담 신청과 담당변호사 답변","eligibility":"공식 안내의 대상 및 제외 사유 확인; 교육활동·학교행정과 무관한 질의 제외","version":"웹페이지 원문 게시·갱신일 미제공 / 2026-12-10 조회"},"경기":{"id":"SP3","label":"경기도교육청 교권보호 요청 안내","url":"https://www.goe.go.kr/goe/cm/cntnts/cntntsView.do?cntntsId=1797&mi=11385","services":"업무포털 교직원 홈페이지를 통한 요청 및 법률·심리·행정 지원 연계","eligibility":"교직원 전용 공식 신청 경로 및 사안별 지원 조건 확인","version":"2026-09-30 최종수정 / 2026-12-10 조회"},"강원":{"id":"SP4","label":"강원특별자치도교육청 원스톱 법률지원","url":"https://open.gwe.go.kr/main/content.do?key=m2307211167055","services":"교육활동 침해 또는 관련 법률분쟁의 교원·학교·지원청 대상 전담변호사 상담 및 신청서에 따른 자문 회신 안내","eligibility":"교육활동 관련 사안인지 확인하고 공식 전화·이음톡 경로로 상담 및 신청서 제출","version":"공식 HTML 게시·갱신일 미제공 / 2026-12-10 조회"},"인천":{"id":"SP5","label":"인천광역시교육청 교육활동보호담당관 이용방법","url":"https://www.ice.go.kr/ice/cm/cntnts/cntntsView.do?cntntsId=856&mi=11820","services":"관내 교원(기간제 포함)의 무료 상담, 사전 예약, 접수 상담 후 내부 또는 협약기관 심리상담·치료 연계 안내","eligibility":"관내 교원 여부와 최신 예약·지원 조건을 확인하고 공식 접수 경로 이용","version":"동일 내용 공식 교육청 페이지에 2026-04-02 최근 업데이트 표기 / 2026-12-10 조회"},"충북":{"id":"SP6","label":"충청북도교육청 교육활동보호 FAQ","url":"https://www.cbe.go.kr/cbe/na/ntt/selectNttInfo.do?mi=11517&nttSn=1554655","services":"전국 교육활동 보호 상담창구 및 충북 소속 교원의 소통메신저 교원119를 통한 사안 컨설팅·법률지원·예방 연수 안내","eligibility":"충북 소속 여부 및 개별 지원 요건과 최신 운영 상태 확인","version":"2025-08-12 게시 FAQ / 2026-12-10 조회"},"경남":{"id":"SP7","label":"경상남도교육청 교육활동보호센터 상담 안내","url":"https://www.gne.go.kr/forteacher/counseling/use.jsp","services":"교육활동 관련 행정·심리·법률상담과 권역별 심리상담·외부연계 지원 안내","eligibility":"지원 업무별 담당 권역 및 상담 대상·조건 확인; 최신 절차는 센터에 재확인","version":"상담 안내 게시·갱신일 미제공; 센터의 2026-09-18 자료 목록 확인 / 2026-12-10 조회"},"제주":{"id":"SP8","label":"제주특별자치도교육청 교육활동보호센터 법률상담","url":"https://www.jje.go.kr/index.jje?menuCd=DOM_000000703001000000","services":"본인 인증 후 비공개 법률상담 등록 및 담당자 답변 안내","eligibility":"공식 실명 인증·상담 등록 절차와 개별 지원 조건 확인; 배구지수에 상담내용 등록 금지","version":"공식 HTML 게시·갱신일 미제공 / 2026-12-10 조회"},"서울":{"id":"SP9","label":"서울 교육활동보호 체계 현장 안착 방안","url":"https://enews.sen.go.kr/media/media_view.do?bbsSn=191755&step1=3&step2=1","services":"교육지원청 긴급지원팀 SEM119와 기관 중심 민원대응, 법률지원 및 심리회복 지원체계에 관한 공식 발표","eligibility":"직접 신청 페이지가 아닌 운영체계 안내이므로 관할 교육지원청에서 신청 창구·개별 조건을 확인","version":"2026-07-14 서울교육청 공식 발표 / 2026-12-11 조회"},"전북":{"id":"SP10","label":"전북교육인권센터 교원 치유지원·법률자문 신청","url":"https://www.jbe.go.kr/human/board/list.jbe?boardId=BBS_0000501&contentsSid=2537&cpath=%2Fhuman&menuCd=DOM_000002709006000000","services":"교육활동 침해 피해 교원의 상담·진료기관 연계, 법률자문, 복귀 지원 및 비공개 신청서 제출 절차","eligibility":"공식 신청서와 지원 대상·조건 확인; 상담 신청은 공식 창구에서만 진행","version":"공식 신청 페이지 게시·갱신일 미제공 / 2026-12-11 조회"},"경북":{"id":"SP11","label":"경상북도교육청 교육활동보호센터 운영 안내","url":"https://www.gbe.kr/main/cm/cntnts/cntntsView.do?cntntsId=8585&mi=20819","services":"교육활동 침해 피해 교원의 법률지원·상담·복귀 지원과 전화·방문·온라인 상담 안내","eligibility":"지원 유형과 신청 조건 확인; 방문상담은 사전 신청","version":"2025-09-12 최근 업데이트 표기 / 2026-12-11 조회"},"광주":{"id":"SP12","label":"광주권 동·서부 교육활동보호센터 안내","url":"https://forteacher.gen.go.kr/sub/page.php?page_code=support_07","services":"온라인 심리상담 신청, 심리검사 및 협약기관 연계 안내","eligibility":"통합특별시교육청 소속 광주권의 동·서부 안내만 참고; 최신 관할 및 신청 조건 재확인, 전남권 전체로 확대 적용하지 않음","version":"공식 페이지 게시·갱신일 미제공; 통합특별시 주소 표기 확인 / 2026-12-11 조회"},"대전":{"id":"SP13","label":"대전 교육활동보호법률지원단 운영 규칙","url":"https://www.law.go.kr/ordinInfoP.do?ordinSeq=1606615","services":"해당 규칙 제2조 및 제8조의 교육활동 관련 법률상담과 담당부서 경유 신청 규정","eligibility":"제9조는 정해진 신청 절차에 따른 상담료 부담 제외를 규정합니다. 이 버전의 규칙은 실제 신청 화면이 아니며 최신 개정·폐지 여부와 담당부서·대상·절차 확인 필요","version":"대전광역시교육규칙 제733호, 2021-06-30 시행본 검색 원문 발췌 / 2026-12-11 확인; 최신 현행성 별도 확인","referenceKind":"regulatory-reference"},"충남":{"id":"SP14","label":"충남 교육법률지원단 구성 및 운영 규칙","url":"https://www.law.go.kr/LSW/ordinInfoP.do?ordinSeq=1961629","services":"해당 규칙 제2조의 교육활동 침해 및 학교폭력 관련 법률상담 지원단 기능","eligibility":"법규상 지원 기능을 확인할 수 있는 참고 경로로 실제 신청 페이지가 아니며 최신 규정 및 교권보호관의 신청 창구·개별 조건 확인 필요","version":"충청남도교육규칙 제803호, 2024-09-01 시행본 검색 원문 발췌 / 2026-12-11 확인; 최신 현행성 별도 확인","referenceKind":"regulatory-reference"},"전남":{"id":"SP15","label":"전남권 기존 교육활동보호센터 법률상담 안내","url":"https://www.jne.go.kr/thsupport/cm/cntnts/cntntsView.do?cntntsId=642&mi=1815","services":"교육활동 침해 피해 및 학교폭력 관련 교원의 권역별 법률상담과 현장조사 지원, 기간제교원 포함 신청 안내","eligibility":"통합 이전 안내의 참고 기록이며 전남광주통합특별시교육청의 현행 전남권 담당기관·권역·신청 절차를 반드시 재확인. 광주권으로 확대 적용하거나 이전 연락처를 현재 연락처로 단정하지 않음","version":"기존 전남교육청 공식 안내 2026-06-09 최근 업데이트 표기 / 2026-12-11 검색 발췌 확인","referenceKind":"historical-service-reference"},"울산":{"id":"SP16","label":"울산교육청 2026년 교원 교육활동 보호 시행계획 안내","url":"https://use.go.kr/user/bbs/BD_selectBbs.do?q_bbsDocNo=20260303171307170&q_bbsSn=2176","services":"교육활동 보호 시행계획 공지 및 첨부 안내 확인; 별도 센터 검색 발췌에는 법률·심리·긴급지원 안내가 있으나 세션 없는 이용 페이지 직접 접근 실패","eligibility":"공식 계획 공지 참고용으로 실제 신청 창구와 운영 조건은 교육청에서 재확인. 첨부 원문 및 2027 계획은 미확인","version":"2026년 계획 공지 검색 발췌 / 게시일 미제공 / 2026-12-11 확인; 직접 열기 실패","referenceKind":"policy-plan-reference"},"세종":{"id":"SP17","label":"세종교육청 기존 교육활동보호센터 운영 종료 안내","url":"https://www.sje.go.kr/forteacher/main.do","services":"기존 센터 누리집의 운영 종료 안내와 과거 법률·회복지원 안내가 함께 검색됨; 현재 신청 가능 여부는 확인되지 않음","eligibility":"기존 창구나 연락처를 현재 이용 가능한 경로로 제시하지 않음. 세종교육청의 현행 담당부서와 새 신청 절차 확인","version":"기존 공식 누리집 검색 발췌 / 종료 시점·게시일 미제공 / 2026-12-11 확인; 최신 운영 원문 미확인","referenceKind":"historical-service-reference"}};
const protectionKind=row=>row.referenceKind??"official-service-reference";
const protectionKinds=["official-service-reference","regulatory-reference","historical-service-reference","policy-plan-reference"];
export function buildOfficialProtectionRoute(s){
 const row=Object.hasOwn(officialProtectionRoutes,s.region)?officialProtectionRoutes[s.region]:null;
 return {schema:"beagu.official-protection-route.v1",schoolCode:s.id,region:s.region,status:row?"official-information-linked":s.region==="재외한국학교"?"overseas-local-review":"not-yet-linked",reference:row?{...row}:null,eligibilityVerified:null,actualRequest:null,actualSupport:null,actualCost:null,sourceRefs:row?[row.id,"E"]:["E"]};
}
export function officialProtectionSchoolEntries(plan){
 const p=plan.officialProtectionRoute;
 const row=p.reference;
 return [
 {kind:row?(row.referenceKind??"official-service-reference"):"withheld",sourceRefs:p.sourceRefs,text:row?row.label+"의 "+(row.referenceKind==="regulatory-reference"?"법규 참고 원문":row.referenceKind==="historical-service-reference"?"기존 공식 안내 기록":row.referenceKind==="policy-plan-reference"?"시행계획 공지 참고 기록":"공식 안내")+"을 확인했습니다. "+row.services+". "+row.eligibility+". 출처 기준: "+row.version+". 참고 자료의 존재를 확인한 것이며 해당 학교의 문제·신청 자격·수혜·예산 또는 2027년 지속 운영을 확인한 것은 아닙니다.":"현재 해당 지역의 구체적 공식 지원 안내 연결은 보류합니다. 지원이 없다는 뜻이 아닙니다. "+(p.status==="overseas-local-review"?"재외학교는 현지 관할과 지원체계를 별도 확인합니다.":"관할 교육기관의 최신 지원 창구와 조건을 확인합니다.")},
 {kind:"proposal",sourceRefs:p.sourceRefs,text:"교육활동 보호(Q14) 확인 과제: 30일 내 기존 안내와 담당 경로를 확인하되 긴급 보호는 지체하지 않습니다. 90일 내 자발적이고 필요한 지원 요청의 접수·답변·이행을 점검하고, 365일에 처리기한이 도래한 고유 유효 지원 요청 대비 결과·이유 안내가 확인된 요청 수를 평가합니다. 실제 지원 이행은 별도로 확인하며 분모가 없거나 소수·식별 위험이 있으면 공개하지 않습니다. 개인 사안·상담 기록을 배구지수에 입력하지 않습니다."}
 ];
}
export function officialProtectionUpperEntries(a){
 const c=a.officialProtectionCoverage,n=a.schools;
 if(!Number.isSafeInteger(n)||n<0||!c||!["linkedSchools","unlinkedSchools","overseasSchools"].every(k=>Number.isSafeInteger(c[k])&&c[k]>=0)||c.linkedSchools+c.unlinkedSchools+c.overseasSchools!==n||!Array.isArray(c.sourceIds)||new Set(c.sourceIds).size!==c.sourceIds.length||c.sourceIds.some(id=>!Object.values(officialProtectionRoutes).some(r=>r.id===id))||Boolean(c.linkedSchools)!==Boolean(c.sourceIds.length)||["eligibleSchools","actualRequests","actualSupport","actualCost"].some(k=>c[k]!==null))throw Error("OFFICIAL_PROTECTION_COVERAGE_INVALID");
 const bySource=c.schoolsBySource;if(!bySource||typeof bySource!=="object"||Array.isArray(bySource)||Object.keys(bySource).length!==c.sourceIds.length||c.sourceIds.some(id=>!Object.hasOwn(bySource,id)||!Number.isSafeInteger(bySource[id])||bySource[id]<=0)||Object.values(bySource).reduce((a,b)=>a+b,0)!==c.linkedSchools)throw Error("OFFICIAL_PROTECTION_SOURCE_COUNTS_INVALID");
 const kinds=Object.fromEntries(protectionKinds.map(k=>[k,0]));for(const row of Object.values(officialProtectionRoutes))if(Object.hasOwn(bySource,row.id))kinds[protectionKind(row)]+=bySource[row.id];
 const f=v=>v.toLocaleString("ko-KR"),refs=["D","A","E",...c.sourceIds];
 return [{kind:"derived-proposal-count",sourceRefs:refs,text:"하위 고유 학교 "+f(n)+"개교 중 공식 교육활동 보호 참고자료 연결 "+f(c.linkedSchools)+"개교(지원 안내 "+f(kinds["official-service-reference"])+"개교, 법규 "+f(kinds["regulatory-reference"])+"개교, 과거 안내 "+f(kinds["historical-service-reference"])+"개교, 시행계획 공지 "+f(kinds["policy-plan-reference"])+"개교), 국내 자료 추가 확인 "+f(c.unlinkedSchools)+"개교, 재외 현지 확인 "+f(c.overseasSchools)+"개교. 각 학교는 주된 참고자료 유형 하나로 집계했습니다. 지원 안내도 현재 신청 가능 확인이 아니며 법규·과거 안내·계획 공지는 현행 신청 경로가 아닙니다. 실제 지원 자격·수요·신청·수혜·예산 집계가 아닙니다."},{kind:"proposal",sourceRefs:refs,text:"하위 학교가 자발적으로 확인한 지원 요청과 답변·미해결 사유를 개인 식별 위험 없이 검증한 뒤 상위기관의 지원 개선에 반영합니다. 동일 센터나 사업 재원을 학교별로 중복 합산하지 않고, 2027년 실제 지원 조건을 다시 확인합니다."}];
}
export function assertOfficialProtectionPresentation(report){
 const heading="교육활동 보호 공식 지원 확인 경로";
 let entries;
 if(report.level==="school"){
  const p=report.improvementPlan,expected=buildOfficialProtectionRoute({id:report.schoolCode,region:report.region});
  if(JSON.stringify(p?.officialProtectionRoute)!==JSON.stringify(expected))throw Error("OFFICIAL_PROTECTION_CHILD_INVALID");
  entries=officialProtectionSchoolEntries(p);
 }else entries=officialProtectionUpperEntries(report.bottomUpActionSummary);
 const ss=report.sections.filter(s=>s.heading===heading);
 if(ss.length!==1||JSON.stringify(ss[0].body)!==JSON.stringify(entries.map(e=>e.text))||ss[0].provenance?.length!==entries.length||entries.some((e,i)=>ss[0].provenance[i]?.kind!==e.kind||JSON.stringify(ss[0].provenance[i]?.sourceRefs)!==JSON.stringify(e.sourceRefs)))throw Error("OFFICIAL_PROTECTION_PRESENTATION_INVALID");
}

const adminWorkSources={"AW1":{"id":"AW1","label":"교육부 학교 행정업무 경감 및 효율화 방안(안) 발표","url":"https://www.moe.go.kr/boardCnts/viewRenew.do?boardID=294&boardSeq=99002&lev=0&m=020402&opType=N&page=1&s=moe&searchType=null&statusYN=W","version":"2024-05-24 발표 / 2026-12-11 공식 HTML 확인","description":"온라인 출결관리, 디지털 업무 지원 및 일부 학교 주변 시설관리·미취학아동 관련 업무의 지원청 이관 방향","limit":"정책 발표안이며 현행 업무 이관 범위나 학교별 지원 실적을 확인한 것은 아님."},"AW2":{"id":"AW2","label":"부산교육청 교직원 업무경감 대책","url":"https://www.pen.go.kr/main/na/ntt/selectNttInfo.do?bbsId=2286&mi=30397&nttSn=1174227","version":"2026-06-30 발표 / 2026-12-11 공식 HTML 확인","description":"의무연수 이수 확인 자동화 추진, 지침 기반 AI 챗봇 구축 및 기안 서식 제공","limit":"발표 당시 추진 내용이며 학교별 적용, 자동화 완료, 실제 절감시간 및 2027년 지속 여부 미확인."},"AW3":{"id":"AW3","label":"경기도교육청 2026 현장중심 공문생산 책임 강화 계획","url":"https://www.goe.go.kr/goe/na/ntt/selectNttInfo.do?mi=10151&nttSn=2340991","version":"2026-02-26 게시 / 2026-12-11 공식 HTML 확인","description":"공문 감축·질 개선 계획과 공문서 불편신고 및 개선 의견서 서식 안내","limit":"공지 및 첨부 목록 확인; 첨부 세부 원문, 실제 처리 또는 감축 실적과 2027년 계획 미확인."},"AW4":{"id":"AW4","label":"서울교육청 학교통합지원과 및 업무경감 의견 발굴","url":"https://enews.sen.go.kr/news/view.do?bbsSn=191612&step1=3&step2=1","version":"2026-06-30 공식 보도자료 / 2026-12-11 조회","description":"학교통합지원과의 인력 채용, 체험학습 운영 등 공통 업무 지원 및 현장 개선 의견 발굴 사례","limit":"보도자료에 기술된 운영과 종료된 공모 사례이며 현재 공모 접수나 학교별 지원 자격, 절감시간 및 2027년 사업은 미확인."},"AW5":{"id":"AW5","label":"경남교육청 하반기 학교업무 도움자료 배포","url":"https://www.gne.go.kr/pr/user/bbs/BD_selectBbs.do?q_bbsDocNo=20260916140730714&q_bbsSn=1350","version":"2026-09-16 공식 보도자료 / 2026-12-11 조회","description":"초등 교무·행정 업무 도움자료 배포 및 법령·지침 변동에 따른 수시 갱신 추진","limit":"자료 제공 발표이며 업무 이관, 개별 지침의 현행성, 학교별 실제 절감시간 및 2027년 지속 여부 미확인."},"AW6":{"id":"AW6","label":"충북교육청 학교업무 경감 정책 포럼","url":"https://www.cbe.go.kr/news/na/ntt/selectNttInfo.do?mi=10301&nttSn=1583458","version":"2026-12-02 포럼 개최 / 2026-12-11 공식 보도자료 조회 (게시일 미제공)","description":"교직원 의견 수렴, 공통 업무의 지원청 이관 및 절차 간소화 논의와 차년도 학교지원 계획 반영 추진","limit":"포럼 논의 및 향후 계획으로 확정 시행사업·법적 권한·학교별 이용자격 또는 실제 절감 실적 아님."},"AW7":{"id":"AW7","label":"대구학교지원센터 기간제교사 채용업무 지원","url":"https://www.dge.go.kr/defsc/cm/cntnts/cntntsView.do?cntntsId=4814&mi=9717","version":"2026 지원계획 / 원문 게시일 미제공 / 2026-12-11 공식 HTML 조회","description":"희망 초·중·고의 일정 계약기간 이상 기간제교원 채용공고·원서접수·서류심사 지원, 센터와 학교의 평가 역할 구분","limit":"사업 안내이며 계약기간·신청 시기 등 조건이 있음. 개별 학교 자격, 실제 채용·업무절감 및 2027 지속 미확인."},"AW8":{"id":"AW8","label":"인천광역시교육청 학교지원단 업무 안내","url":"https://edus.ice.go.kr/edusupport/index.do","version":"공식 포털 메뉴 / 게시·갱신일 미제공 / 2026-12-11 조회","description":"교무학사 신속지원 신청, 현장체험학습·생존수영 지원, 기간제교원 호봉 업무 및 행정직·교육공무직 맞춤형 지원 안내","limit":"포털 메뉴 존재 확인; 세부 사업별 대상·지원 기간·신청 조건·학교별 실적·2027 지속 미확인."},"AW9":{"id":"AW9","label":"전북교육청 학교업무지원센터 주요업무","url":"https://www.jbe.go.kr/support/index.jbe?menuCd=DOM_000002201007000000","version":"공식 주요업무 안내 / 게시·갱신일 미제공 / 2026-12-11 조회","description":"에듀파인 지원 창구, 인력채용·교원호봉·법정의무연수·현장체험학습·교과서 및 시설관리 지원 분야 안내","limit":"업무 분야 안내이며 사업별 현행 신청 조건·학교별 지원 및 실제 절감시간·2027 지속 미확인."},"AW10":{"id":"AW10","label":"경북교육청 학교업무 정상화 성과 공유회","url":"https://www.gbe.kr/news/na/ntt/selectNttInfo.do?mi=17643&nttSn=1669809&searchCate=761","version":"2026-12-03 공식 보도자료 / 2026-12-11 조회","description":"현장 제안 공모, 업무 자동화 프로그램, 학교지원종합자료실 및 인력채용시스템 운영 사례 공유","limit":"교육청 자체 성과 공유 보도이며 독립 평가, 실제 이용 자격, 학교별 절감시간 및 2027 시행 확정 근거 아님."},"AW11":{"id":"AW11","label":"강원교육청 교육활동보호팀 담당업무 안내","url":"https://open.gwe.go.kr/main/orgnzt/list.do?key=bTIzMDcyMTEyMDI1ODA%3D","version":"게시·갱신일 미제공 / 2026-12-11 공식 도메인 검색 발췌 확인","description":"학교행정업무 경감 사업, 업무 자동화 도구 개발, 가정통신문 일괄 발송, 교과용도서 배부 지원계획 등 담당업무 안내","limit":"조직도 검색 발췌만 확인; 직접 페이지 열기 실패. 담당 업무 표기는 사업 완료·신청 자격·실제 절감 및 2027년 지속 확인이 아님."},"AW12":{"id":"AW12","label":"제주교육청 학교업무 효율화 및 교원 업무경감 방안","url":"https://www.jje.go.kr/board/view.jje?boardId=BBS_0000216&categoryCode1=main&dataSid=1469895&menuCd=DOM_000000201001000000&paging=ok&startPage=29","version":"2026-05-28 공식 보도자료 / 2026-12-11 HTML 본문 확인","description":"현장 의견 수렴에 따른 반복 행정절차·자료 제출 간소화, AI 업무비서 시범 도입 및 의무연수 이수 실적 자동 연계 추진","limit":"발표된 추진안이며 학교별 실제 적용·절감시간, AI 정확성·개인정보 보호 적합성 및 2027년 지속 여부 미확인."},"AW13":{"id":"AW13","label":"울산교육청 학교 업무 경감 현장 소통회","url":"https://use.go.kr/news/user/bbs/BD_selectBbs.do?q_bbsDocNo=20260907170104102&q_bbsSn=1005","version":"2026-09-07 공식 보도자료 / 2026-12-11 공식 도메인 검색 발췌 확인","description":"학교 교직원과 교직단체 등이 참여한 공개 토론형 현장 소통회에서 업무경감 사업 정비 결과 공유 및 개선 과제 발굴","limit":"공식 검색 발췌만 확인; 직접 페이지 열기 실패. 토론 개최가 제안의 채택·실제 이행·학교별 절감이나 2027 사업 확정을 입증하지 않음."},"AW14":{"id":"AW14","label":"세종교육청 학교지원본부 채용지원 공고","url":"https://www.sje.go.kr/ssc","version":"2026-02-19 상반기 계약제교원 채용 지원 최종합격자 공고 목록 / 2026-12-11 공식 도메인 검색 발췌 확인","description":"학교지원본부 포털의 상반기 계약제교원 채용지원 공고 및 교육공무직 대체인력 채용 공고 목록 참고","limit":"공식 검색 발췌만 확인; 직접 페이지 열기 실패. 과거 공고 목록이며 현재 모집·학교별 신청 자격·실제 절감시간 및 2027년 지속 미확인."},"AW15":{"id":"AW15","label":"대전교육청 방과후학교·돌봄지원센터 소개","url":"https://as.dje.go.kr/kr/sub01_01.do","version":"게시·갱신일 미제공 / 2026-12-11 공식 도메인 검색 발췌 확인","description":"초등 방과후·돌봄 운영 지원과 인력 매칭 안내","limit":"센터 소개 검색 발췌만 확인; 직접 페이지 열기 실패. 방과후·돌봄 분야에 한정하며 일반 행정업무 이관, 신청 자격, 실제 절감시간 및 2027 지속은 미확인."},"AW16":{"id":"AW16","label":"충남교육청 학교지원 디지털 시스템","url":"https://www.saeupcne.or.kr/support/","version":"게시·갱신일 미제공 / 2026-12-11 HTML 본문 및 링크 목록 확인","description":"계약제교원 채용지원, 학교업무자료실 및 단위학교 사업선택제 연결 안내","limit":"포털의 연결 목록이며 개별 서비스의 신청 조건·가용 인력·실제 절감·2027년 지속 여부 미확인. 지원센터로의 업무 부담 전가 가능성 별도 검토."},"AW17":{"id":"AW17","label":"구 광주교육청 2026학년도 학교업무최적화 종합계획","url":"https://gen.go.kr/xboard/board.php?keyset=&mode=view&number=453419&page=1&sCat=0&searchword=&tbnum=406","version":"2026-03-04 게시 / 2026-12-11 공식 HTML 공지 및 첨부 목록 확인","description":"학교업무최적화 종합계획 게시 확인; 계획 첨부의 세부 내용을 관할 기관에서 확인할 참고 경로","limit":"통합 이전 광주권 공지이며 첨부 HWPX 원문 미검증. 현행 통합교육청의 사업 범위·학교별 자격·실제 절감·2027 계획은 미확인."},"AW18":{"id":"AW18","label":"구 전남교육청 학교행정업무개선팀 사무분장 안내","url":"https://www.jne.go.kr/main/jo/jobshare/selectJobShareView.do?deptCd=I&mi=261","version":"게시·갱신일 미제공 / 2026-12-11 공식 도메인 검색 발췌 확인","description":"학교행정업무 개선 협의회, 공문 감축, 학교종합지원센터 및 경감과제 추진 점검 담당 업무 안내","limit":"통합 이전 전남권 조직표 검색 발췌만 확인; 직접 페이지 열기 실패. 현행 통합교육청 관할·신청 절차·실제 지원·2027년 지속 여부 미확인."}};
Object.assign(adminWorkSources,{"AW19":{"id":"AW19","label":"서울시의회 학교통합지원과 인력·업무 보고","url":"https://ms.smc.seoul.kr/record/recordView.do?key=b0280faaf9405bb084b6b0c12e493fcb4631a7719de6fc484448fff4e90454138f4bae1975006a02","version":"2025-09-01 교육위원회 업무보고 / 2026-12-11 HTML 확인","description":"학교통합지원과 인력 배치와 공통 업무 운영에 대한 교육청 설명","limit":"과거 업무보고이며 현재 정·현원, 업무별 가용시간, 개별 학교 수혜 및 독립 효과평가 미확인."},"AW20":{"id":"AW20","label":"서울시의회 학교통합지원과 운영 행정사무감사","url":"https://ms.smc.seoul.kr/record/recordView.do?key=84622ee32e83b7745393d2cbf4f8dd9aaa6d10c0ebb4631ec14243825470357c6f11beed288d42bf","version":"2025-11-05 행정사무감사 / 2026-12-11 HTML 확인","description":"관할 학교 수 차이, 지원청별 보고 기준 불일치, 채용업무의 계절적 수요 및 인력 배치 검토에 관한 질의응답","limit":"감사 발언의 맥락만 사용. 원집계표·지원 대상별 분모·관측기간 미확보로 참여율 또는 효율 순위 산출 금지."},"AW21":{"id":"AW21","label":"서울시의회 학교지원전담기구 예산안 설명","url":"https://mas.smc.seoul.kr/record/recordView.do?key=65e75efde85f3040fcbf9dedfc2e8bee4f27bf58d115b85d52d5ed98c1519b69cbcc8d354ad227dc","version":"2025-11-24 교육위원회 예산안 설명 / 2026-12-11 HTML 확인","description":"차년도 학교지원전담기구 운영비 편성안 및 공동업무 위탁 비용 설명","limit":"제출 예산안 설명으로 최종 확정·집행·지원청별 배정·학교별 수혜액 또는 인력 가용시간 아님."}});
Object.assign(adminWorkSources,{"AW24":{"id":"AW24","label":"서울시의회 기획조정실 주요업무보고 — 학교업무 경감 예산 집행 현황","url":"https://mas.smc.seoul.kr/attach/record/SEOUL/appendix/a11/A0069220.pdf?time=20260623223207#page=9","version":"2025-07-31 집계 기준 / 게시일 미제공 / 2026-12-11 공식 PDF 텍스트 확인, 페이지 이미지 확인 실패","description":"정책총량제 학교업무 경감의 학교통합지원센터 운영 및 학교업무 지원전담기구 운영지원 예산현액·원인행위액·지출액 구분 사례","limit":"과거 중간 집행 보고이며 결산, 현재 집행액, 지원청별 배정, 초등학교 대상 분모 또는 실제 업무절감 효과가 아님. 표 이미지 확인 전 금액·집행률의 보고서 수록 보류."},"AW25":{"id":"AW25","label":"서울시의회 기획조정실 주요업무보고 — 학교업무 경감 및 효율화 상설협의체와 집행계획","url":"https://mas.smc.seoul.kr/attach/record/SEOUL/appendix/a11/A0071041.pdf?time=20260621104107#page=10","version":"2026-01-10 예산 계획 기준 / 게시일 미제공 / 2026-12-11 공식 PDF 10~12쪽 이미지·텍스트 확인","description":"직종별 대표와 학교관리자가 함께 참여하는 업무경감·갈등 해소 협의체 운영 보고 및 차년도 정책 정비와 분기별 예산 집행계획","limit":"행정기관 자체 보고 및 계획. 독립 효과평가, 학교별 참여·지원 자격·지원량, 실제 지출과 최신 현원 또는 차년도 지속 여부는 미확인."}});
const adminSeoulResourceRefs=Object.freeze(["AW19","AW20","AW21","AW24","AW25"]);
const adminSeoulSchoolContext=" 서울시의회 업무보고·감사·예산안 설명을 참고하되, 관할 지원기관의 현행 정원과 현원, 해당 업무에 실제 확보된 시간, 계절별 수요와 접수 기준을 확인합니다. 과거 인력 배치와 예산안을 현재 학교의 가용시간이나 배정액으로 환산하지 않습니다. 서울의 직종별 대표 참여 상설협의체 사례를 참고해 학교 내부에서 해결되지 않은 업무 이관·부담 전가 문제의 검토 결과를 요청합니다. 협의체의 현재 접수 경로와 이용 가능 여부는 별도 확인합니다.";
const adminSeoulUpperContext=" 서울권 사례에서 관할 학교 규모 차이, 보고 기준 불일치 및 계절별 업무 집중이 논의되었습니다. 지원 대상별 분모와 업무 정의를 표준화하고 현원·가용시간·확정예산·집행액을 구분하여 수요에 따른 배분을 검토합니다. 기관별 실제 근거가 없으면 효율 순위와 학교별 배정액은 산출하지 않습니다. 예산현액, 원인행위액, 지출액, 분기별 집행예정액은 서로 다른 단계이며 동일 회계연도·사업·기준일을 확인하지 않은 집행률 비교는 보류합니다. 직종별 대표가 참여하는 협의체에서 미해결 수요와 부담 전가를 검토하고 결과 및 이유를 학교에 환류하도록 제안합니다.";
Object.assign(adminWorkSources,{"AW22":{"id":"AW22","label":"부산 남부교육지원청 조직 및 학교 일반현황","url":"https://home.pen.go.kr/nambu/cm/cntnts/cntntsView.do?cntntsId=89&mi=12258","version":"2026-04-01 기준 공시 / 2026-12-11 HTML 확인","description":"교육지원청 전체 공무원 정·현원과 학교급별 관할 학교 현황을 구분하여 공시한 사례","limit":"남부교육지원청 전체 조직 기준으로 학교지원과 전담 현원이나 초등학교 지원 가능 시간·서비스 대상·수혜를 나타내지 않음. 다른 지원청으로 수치 전용 금지."},"AW23":{"id":"AW23","label":"부산 남부교육지원청 학교지원과 업무분장","url":"https://home.pen.go.kr/nambu/jo/jobshare/selectJobShareView.do?deptCode=500&mi=16649","version":"게시·갱신일 미제공 / 2026-12-11 HTML 확인","description":"시설지원과 재산관리, 계약·회계 및 정보지원 등 여러 업무를 함께 담당하는 조직 사례","limit":"업무분장표는 공식 역할 안내이며 정원·현원·전담 FTE·가용시간 또는 초등 지원 대상의 완전한 원장이 아님. 개인 이름·연락처·인원 추정 미사용."}});
const adminBusanResourceRefs=Object.freeze(["AW22","AW23"]);
const adminBusanSchoolContext=" 부산 남부교육지원청의 공개 조직·업무분장은 지역 참고 사례입니다. 학교는 자체 관할 기관의 업무별 지원 대상, 실제 가용시간과 신청 경로를 별도 확인합니다. 기관 전체 정·현원이나 전체 관할 학교 수를 초등 전담 지원인력·지원 가능 시간으로 환산하지 않습니다.";
const adminBusanUpperContext=" 부산 남부교육지원청 사례처럼 전체 조직의 인력 공시와 학교지원과 업무분장은 집계 범위가 다릅니다. 전담 업무별 실제 투입시간·가용시간·학교급별 지원 대상과 확정·집행예산을 구분하고, 전체 기관 정·현원이나 명단의 행 수로 지원 능력을 산출하지 않습니다. 다른 지원청에 남부 수치를 적용하지 않습니다.";
const adminRegionalSourceIds=Object.freeze({"부산":"AW2","경기":"AW3","서울":"AW4","경남":"AW5","충북":"AW6","대구":"AW7","인천":"AW8","전북":"AW9","경북":"AW10","강원":"AW11","제주":"AW12","울산":"AW13","세종":"AW14","대전":"AW15","충남":"AW16","광주":"AW17","전남":"AW18"});
const adminBalanceSource={"label":"IHI Model for Improvement — Establishing Measures","url":"https://www.ihi.org/library/model-for-improvement/establishing-measures","version":"웹 지침 게시·갱신일 미제공 / 2026-12-11 공식 HTML 본문 재확인","method":"의료 질 개선 방법론 지침: 영향을 받는 구성원의 측정 설계 참여, 결과·과정·균형 지표와 시계열 학습. 조사 표본·분자·분모·효과크기 해당 없음.","limit":"의료 분야 방법론을 학교 업무 개선에 응용한 자체 제안. 국내 학교 또는 지원기관의 실측·인과 효과·법적 기준 아님."};
export function auditSharedSupportCapacity(rows, scope) {
  // Restricted development audit. Never pass raw personnel records or use the result to publish a school observation.
  const hold=reason=>({status:"withheld",reason,numerator:null,denominator:null,value:null});
  if(!Array.isArray(rows)||!scope||typeof scope.period!=="string"||!/^\d{4}-(0[1-9]|1[0-2])$/.test(scope.period)||scope.workScope!=="all-support-work"||!Array.isArray(scope.expectedProviderIds)||!scope.expectedProviderIds.length||scope.expectedProviderIds.some(x=>typeof x!=="string"||!/^[A-Z0-9_-]+$/.test(x)))return hold("unverified-scope");
  const expected=new Set(scope.expectedProviderIds);
  if(expected.size!==scope.expectedProviderIds.length)return hold("duplicate-expected-provider");
  const pools=new Map();
  for(const r of rows){
    if(!r||!expected.has(r.providerId)||r.period!==scope.period||r.workScope!==scope.workScope||r.unit!=="minutes"||r.approval!=="public-approved"||r.withdrawn!==false||r.publicationSafe!==true||r.canonicalPoolVerified!==true||r.fullProviderPeriod!==true||r.resourceBasis!=="provider-actual-work-minutes"||r.eligibleServiceScopeVerified!==true||typeof r.sourceRef!=="string"||!r.sourceRef.trim()||typeof r.sourceVersion!=="string"||!r.sourceVersion.trim()||!Number.isSafeInteger(r.usedMinutes)||r.usedMinutes<0||!Number.isSafeInteger(r.availableMinutes)||r.availableMinutes<=0)return hold("invalid-or-unapproved-pool");
    const signature=JSON.stringify([r.sourceRef,r.sourceVersion,r.usedMinutes,r.availableMinutes]);
    const old=pools.get(r.providerId);
    if(old&&old.signature!==signature)return hold("conflicting-provider-total");
    if(!old)pools.set(r.providerId,{signature,used:r.usedMinutes,available:r.availableMinutes});
  }
  if(pools.size!==expected.size)return hold("incomplete-provider-coverage");
  let numerator=0,denominator=0;
  for(const p of pools.values()){numerator+=p.used;denominator+=p.available;if(!Number.isSafeInteger(numerator)||!Number.isSafeInteger(denominator))return hold("unsafe-total");}
  return {status:"audit-only",reason:null,numerator,denominator,value:numerator/denominator};
}
const adminReviewSources={
 AWM2:{label:"OECD (2025), Results from TALIS 2024 — The demands of teaching",url:"https://www.oecd.org/en/publications/results-from-talis-2024_90df6235-en/full-report/the-demands-of-teaching_0e941e2f.html",version:"2025-10-07 발행 / 2026-12-11 공식 HTML 확인",method:"TALIS 2018·2024 교사 자기보고 국제 비교, 제3장 일반 행정업무, Figure 3.5, Tables 3.8·3.17 및 Box 3.3. 중학교 교사 비교가 중심이며 초등·고등 교사 추가 모듈도 별도 기술. 학교급·국가별 표본수와 분자·분모는 이 문단에 미제공; 수치 미전재.",limit:"행정업무 시간 변화와 체감 스트레스 변화가 반드시 같은 방향은 아니라는 비교 결과를 측정 설계에 참고. 자기보고·비응답 편향 가능성; 한국 개별 초등학교 실측 또는 인과 효과·정신건강 진단 아님."},
 AWM4:{label:"England Department for Education — Evaluate workload measures",url:"https://improve-workload-and-wellbeing-for-school-staff.education.gov.uk/workload-reduction-toolkit/evaluate-workload-measures/",version:"게시·갱신일 미제공 / 2026-12-11 공식 HTML 확인",method:"학교 업무경감 도구: 교직원·학생·보호자 의견, 후속 평가와 학교 구성원에게 결과 환류. 조사 표본·분자·분모·효과크기 해당 없음.",limit:"잉글랜드 학교 지원 지침을 국내외 학교의 자발적 개선 설계에 응용. 한국 법정 의무, 시간 배분 효과 또는 학생 성취 인과 근거 아님."},
 AWM3:{label:"HM Treasury, Magenta Book: Central Government guidance on evaluation",url:"https://www.gov.uk/government/publications/the-magenta-book/magenta-book-central-government-guidance-on-evaluation-html",version:"2026-05-15 갱신 / 2026-12-11 공식 HTML 확인",method:"영국 중앙정부 평가 방법론 제1~3장: 사전 기초선, 집행 중 의도하지 않은 결과, 과정·영향·비용 대비 가치 평가 구분. 조사 표본·분자·분모 해당 없음.",limit:"외국 평가 지침을 자발적 학교 개선 점검에 응용한 제안. 국내 법정 의무나 검증된 학교 효과 아님."}
};
// Proposed screening only. Inputs are synthetic or verified safe aggregate directions, never individual records.
// Even a favourable screen is not an impact finding.
export function screenAdminBurdenReview(scope,directions){
 const hold=reason=>({status:"withheld",reason,causalEffect:null});
 const fields=["teacherTime","perceivedBurden","otherStaffBurden","providerBurden","rework","delay","instructionalDisruption","unmetNeed"];
 if(!scope||scope.approval!=="public-approved"||scope.withdrawn!==false||scope.publicationSafe!==true||scope.sameTaskScope!==true||scope.comparablePeriods!==true||scope.comparableParticipants!==true||scope.allAffectedRolesReviewed!==true||scope.independentReview!==true||scope.thresholdsPrespecified!==true||typeof scope.sourceRef!=="string"||!scope.sourceRef.trim()||typeof scope.sourceVersion!=="string"||!scope.sourceVersion.trim())return hold("unverified-comparison");
 if(!directions||Object.keys(directions).length!==fields.length||fields.some(k=>!["better","same","worse"].includes(directions[k])))return hold("incomplete-or-invalid-balancing-evidence");
 if(fields.some(k=>directions[k]==="worse"))return {status:"reconsider-with-affected-staff",reason:"adverse-direction",causalEffect:null};
 if(directions.teacherTime==="better"&&directions.perceivedBurden==="better")return {status:"candidate-for-independent-evaluation",reason:"both-outcomes-favourable-no-observed-adverse-direction",causalEffect:null};
 return {status:"mixed-or-no-improvement",reason:"time-and-perception-not-jointly-improved",causalEffect:null};
}
export function buildAdminBurdenReview(){
 return {schema:"beagu.admin-burden-review.v1",sourceRefs:["E","AWM1","AWM2","AWM3"],status:"proposal-unmeasured",observedDirections:null,actualReview:screenAdminBurdenReview(null,null),outcomes:["교원 실제 행정업무시간","체감 행정업무 부담"],balancing:["타 직종 부담","지원기관 부담","재작업","기한 지연","수업 준비·학생 지원 중단","미충족 지원 필요"],comparability:"같은 업무 정의·학사주기·관측길이·참여집단 구성과 분모의 비교 가능성을 사전 확인. 지표별 유의미한 변화 기준을 당사자와 사전 합의하고 불확실성을 검토. 참여자 교체·업무 범위 변경·누락·철회·소수셀 위험은 보류. 개인 기록 또는 직종별 소수 집계는 공개하지 않음.",rule:"시간 감소와 체감 부담 개선을 별개 결과로 확인합니다. 어느 균형 지표든 악화되면 당사자와 재검토하고, 결측이면 판단을 보류합니다. 둘 다 개선되고 확인한 균형 지표에 악화가 없어도 독립 평가 후보일 뿐 인과적 성공은 아닙니다."};
}

// Proposed time-use check: descriptive comparisons only, never a causal attribution or a quota.
const adminTimeUseFields=["administration","lessonPreparation","studentSupport","teaching","collaboration","otherWork"];
export function auditAdminTimeUse(scope,before,after){
 const hold=reason=>({status:"withheld",reason,adminMinutesChangePerTeacherWeek:null,educationMinutesChangePerTeacherWeek:null,totalMinutesChangePerTeacherWeek:null,outsideHoursChangePerTeacherWeek:null,causalEffect:null});
 if(!scope||scope.approval!=="public-approved"||scope.withdrawn!==false||scope.publicationSafe!==true||scope.sameTaskDefinitions!==true||scope.comparableSchoolCalendar!==true||scope.comparableParticipantExposure!==true||scope.exclusiveCategoriesVerified!==true||scope.independentReview!==true||typeof scope.sourceRef!=="string"||!scope.sourceRef.trim()||typeof scope.sourceVersion!=="string"||!scope.sourceVersion.trim())return hold("unverified-comparison");
 const nonneg=x=>Number.isSafeInteger(x)&&x>=0;
 const valid=p=>p&&Number.isSafeInteger(p.teacherWeeks)&&p.teacherWeeks>0&&nonneg(p.totalMinutes)&&nonneg(p.outsideHours)&&p.outsideHours<=p.totalMinutes&&p.categories&&Object.keys(p.categories).length===adminTimeUseFields.length&&adminTimeUseFields.every(k=>nonneg(p.categories[k]))&&adminTimeUseFields.reduce((s,k)=>s+BigInt(p.categories[k]),0n)===BigInt(p.totalMinutes);
 if(!valid(before)||!valid(after))return hold("incomplete-or-inconsistent-time-budget");
 const change=k=>after.categories[k]/after.teacherWeeks-before.categories[k]/before.teacherWeeks;
 return {status:"descriptive-audit-only",reason:null,adminMinutesChangePerTeacherWeek:change("administration"),educationMinutesChangePerTeacherWeek:["lessonPreparation","studentSupport","teaching"].reduce((s,k)=>s+change(k),0),totalMinutesChangePerTeacherWeek:after.totalMinutes/after.teacherWeeks-before.totalMinutes/before.teacherWeeks,outsideHoursChangePerTeacherWeek:after.outsideHours/after.teacherWeeks-before.outsideHours/before.teacherWeeks,causalEffect:null};
}
export function buildAdminTimeUsePlan(){
 const refs=["E","AWM2","AWM3","AWM4"];
 return {schema:"beagu.admin-time-use.v1",status:"proposal-unmeasured",sourceRefs:refs,actualAudit:auditAdminTimeUse(null,null,null),actualChoiceRespect:null,actualProtectedTime:null,
 categories:adminTimeUseFields,
 metrics:[
 {id:"AW-TIME-EDU",numerator:"실제 수업·수업 준비·학생 지원에 사용한 중복 없는 시간 합계",denominator:"동일 기간 유효한 교원-주 관측 수",unit:"분/교원-주",method:"교육활동 세 범주를 각각 기록하고 합산. 공동연구·협업 등은 별도 범주로 구분하며 동시 업무는 사전에 합의한 주 활동에 한 번만 기록."},
 {id:"AW-TIME-OUTSIDE",numerator:"사전 확인한 개인별 근무시간 범위 밖 실제 업무시간 합계",denominator:"동일 기간 유효한 교원-주 관측 수",unit:"분/교원-주",method:"총 업무시간에 포함되는 부분집합으로 별도 기록하며 총계에 다시 더하지 않음. 근무형태·휴가·학사 일정의 비교 가능성을 확인."},
 {id:"AW-TIME-CHOICE",numerator:"확보된 시간의 사용에서 자율적 선택과 정당한 휴식이 존중되었다고 답한 유효 응답 수",denominator:"동일 기간 동일 문항의 자발적 유효 응답 수",unit:"비율",method:"새 측정 제안으로 기존 Q15 응답이 아님. 불참과 반대 의견을 보호하고 응답 강제·개인별 순위·소수셀 공개 금지."},
 {id:"AW-TIME-PROTECTED",numerator:"합의된 보호 시간 중 예정하지 않은 업무 요청으로 중단되지 않은 분",denominator:"같은 기간 실제 도래한 합의된 보호 시간 분",unit:"비율",method:"긴급 학생 보호와 법정 업무는 우선하고 중단 사유를 구분. 동일 시간 중복 계산 금지; 휴식 보장과 수업 준비 보호는 구분."}
 ].map(m=>({...m,sourceRefs:refs,observedNumerator:null,observedDenominator:null,observedValue:null})),
 rule:"교원-주당 행정시간, 교육활동시간, 전체 업무시간 및 근무시간 밖 업무시간의 전후 변화를 각각 확인합니다. 행정시간 감소를 교육활동 증가의 원인으로 단정하지 않으며 절감시간을 모두 새 업무에 배정하거나 환원 비율 목표로 강제하지 않습니다. 실제 감소한 총 업무시간도 가치 있는 결과입니다. 동일 업무 범위와 비교 가능한 기간·집단, 자발적 기록, 소수셀 보호 및 독립 검토가 확보되지 않으면 판단을 보류합니다.",
 days30:"당사자와 업무 범주·보호 시간·자발적 측정 방식을 합의하고 기초선을 확인.",days90:"중복 행정을 줄인 뒤 수업 준비·학생 지원과 휴식에 대한 선택을 보장하고 신규 보고 업무를 점검.",days365:"시간 사용과 체감 부담·부담 전가를 함께 비교하고 새로운 업무가 시간을 다시 점유하는지 숙의."};
}

// Task review is a proposal, not a permission to discontinue mandatory work.
adminReviewSources.AWM5={label:"England Department for Education — Prioritise change using impact graphs",url:"https://improve-workload-and-wellbeing-for-school-staff.education.gov.uk/workload-reduction-toolkit/identify-workload-issues/prioritise-change-using-impact-graphs/",version:"게시·갱신일 미제공 / 2026-12-11 공식 HTML 확인",method:"교직원 협의에서 업무부담과 교수학습에 대한 기여를 구분하여 개선 우선순위를 검토하는 도구. 조사 표본·분자·분모·효과크기 해당 없음.",limit:"잉글랜드 실천 지침을 참고한 자체 제안. 교육적 기여가 낮다고 법정·안전·권리보호 업무를 폐지할 수 있다는 의미가 아니며 한국 학교의 효과 실측 아님."};
adminReviewSources.AWM6={label:"England Department for Education — Reducing teacher workload: Data Management Review Group report",url:"https://www.gov.uk/government/publications/reducing-teacher-workload-data-management-review-group-report",version:"2016-03-26 발행 / 2026-12-11 공식 HTML 소개 확인",method:"독립 검토그룹 보고서의 공식 소개: 자료 수집 목적의 명확화와 효율적 절차 원칙. 첨부 원문은 이번 검토에 미사용; 표본·분자·분모 미제공.",limit:"소개 페이지에 확인된 원칙만 적용하며 국내 법적 의무·학교별 효과 근거 아님."};
adminReviewSources.AWM7={label:"경기도교육청 — 현장중심 공문생산 책임 강화 계획",url:"https://www.goe.go.kr/goe/na/ntt/selectNttInfo.do?mi=10151&nttSn=2340991",version:"2026-02-26 게시 / 2026-12-11 공식 HTML 확인",method:"공문 감축 및 질적 개선 목적과 불편신고 개선 의견서 첨부 목록 확인. 첨부 본문 미열람. 학교 표본·분자·분모·효과 미제공.",limit:"경기도의 정책 안내 사례이며 전국 공통 법정 의무, 실제 처리 결과, 신고자 익명성 보장, 학교별 업무절감 또는 차년도 시행을 증명하지 않음."};
adminReviewSources.AWM8={label:"경기도교육청 — 학교 발송 공문 감축 및 현장 중심 공문생산 책임 강화 종합 대책",url:"https://www.goe.go.kr/goe/na/ntt/selectNttInfo.do?mi=10151&nttSn=1039592",version:"2023-11-30 게시 / 2026-12-11 공식 HTML 확인",method:"공문 게시·질적 개선·생산자 책임·불편신고 및 유통량 모니터링을 안내한 공식 게시문. 첨부 원문 미사용; 학교 표본·분자·분모 미제공.",limit:"경기도의 과거 계획에 대한 정책 설계 참고. 실제 신고 결과, 현재 효력·법적 기한·인과 효과 미확인."};
adminReviewSources.AWM9={label:"OECD (2020), Reviewing the Stock of Regulation — Best practice principles",url:"https://www.oecd.org/en/publications/reviewing-the-stock-of-regulation_1a8f33bc-en/full-report/component-5.html",version:"2020-12-04 발행 / 2026-12-11 공식 HTML 확인 / DOI 10.1787/1a8f33bc-en",method:"사후 규제검토 원칙에 관한 정책 지침: 실제 결과와 목적의 비교, 의도하지 않은 비용·영향, 당사자 협의와 독립적 검토. 학교 조사 표본·분자·분모·효과크기 해당 없음.",limit:"규제 사후평가 원칙을 학교 업무개선의 후속 검증에 응용한 자체 제안. 한국 학교의 법적 의무, 실제 재발이나 절감의 인과 효과를 입증하지 않음."};
// Only approved school-level aggregate classifications; no original request documents or personal identifiers.
// The unit is a school-by-approved-action opportunity, never a count of unique issuer-wide policies.
export function auditAdminPolicyFollowup(rows,scope){
 const fields=["due","notImplemented","implementedNoRecurrence","implementedRecurrence","implementedLegitimateRefresh","unknown","withdrawnAfterDue"];
 const hold=reason=>({status:"withheld",reason,eligibleOpportunities:null,implementedOpportunities:null,recurrenceNumerator:null,recurrenceDenominator:null,recurrenceRate:null,implementationRate:null,causalEffect:null});
 const str=x=>typeof x==="string"&&x.trim()===x&&x.length>0;
 if(!scope||scope.approval!=="public-approved"||scope.withdrawn!==false||scope.publicationSafe!==true||scope.independentReview!==true||scope.completeCohort!==true||scope.outputApproved!==true||!["policyKey","decisionVersion","period","definition","sourceRef","sourceVersion"].every(k=>str(scope[k]))||!Array.isArray(scope.schoolCodes)||!scope.schoolCodes.length||scope.schoolCodes.some(x=>typeof x!=="string"||!/^[A-Z0-9]{7}$/.test(x))||new Set(scope.schoolCodes).size!==scope.schoolCodes.length||!Array.isArray(rows))return hold("unverified-scope");
 const expected=new Set(scope.schoolCodes),seen=new Set(),tot=Object.fromEntries(fields.map(k=>[k,0]));
 const allowed=new Set(["schoolCode","policyKey","decisionVersion","period","definition","sourceRef","sourceVersion","approval","withdrawn","publicationSafe","completeSchoolCohort","deduplicatedActions","semanticReview",...fields]);
 for(const r of rows){
  if(!r||typeof r!=="object"||Array.isArray(r)||Object.keys(r).some(k=>!allowed.has(k))||!expected.has(r.schoolCode)||seen.has(r.schoolCode)||!["policyKey","decisionVersion","period","definition","sourceRef","sourceVersion"].every(k=>r[k]===scope[k])||r.approval!=="public-approved"||r.withdrawn!==false||r.publicationSafe!==true||r.completeSchoolCohort!==true||r.deduplicatedActions!==true||r.semanticReview!==true||fields.some(k=>!Number.isSafeInteger(r[k])||r[k]<0)||fields.slice(1).reduce((a,k)=>a+BigInt(r[k]),0n)!==BigInt(r.due))return hold("invalid-or-unapproved-cohort");
  seen.add(r.schoolCode);
  for(const k of fields){tot[k]+=r[k];if(!Number.isSafeInteger(tot[k]))return hold("overflow");}
 }
 if(seen.size!==expected.size)return hold("incomplete-cohort");
 if(tot.unknown||tot.withdrawnAfterDue)return hold("unknown-or-withdrawn-outcome");
 const implemented=tot.implementedNoRecurrence+tot.implementedRecurrence+tot.implementedLegitimateRefresh;
 if(!tot.due||!implemented)return hold("zero-denominator");
 return {status:"descriptive-audit-only",reason:null,eligibleOpportunities:tot.due,implementedOpportunities:implemented,recurrenceNumerator:tot.implementedRecurrence,recurrenceDenominator:implemented,recurrenceRate:tot.implementedRecurrence/implemented,implementationRate:implemented/tot.due,causalEffect:null};
}
adminReviewSources.AWM10={label:"OECD (2020), One-Stop Shops for Citizens and Business — Best practice principles",url:"https://www.oecd.org/en/publications/2020/05/one-stop-shops-for-citizens-and-business_1fff6e8b/full-report/component-6.html",version:"2020-05-06 발행 / 2026-12-11 공식 HTML 확인 / DOI 10.1787/b0b0924e-en",method:"국제 정책 사례와 행정 간소화 실무 원칙의 종합. 이용자 중심 업무 설계, 기관 간 협력, 대안 검토와 지속 평가를 참고. 학교 조사 표본·분자·분모·효과 수치 해당 없음.",limit:"시민·기업 행정서비스 원칙을 학교 업무에 응용한 자체 제안. 국내 학교의 법적 자료 공유 권한·실제 중복·절감 효과를 입증하지 않음. 창구 통합만으로 불필요한 업무를 폐지할 수 없고 개인정보 재사용은 별도 적법성 검토 필요."};
// Audits only independently approved policy-to-school classifications. No request texts or personal data.
// A publication locator or an attachment's reference number is not a stable policy identifier.
adminReviewSources.AWM11={label:"경기도교육청, 2023 학교업무개선 T/F 발굴과제 관리카드",url:"https://www.goe.go.kr/resource/old/BBSMSTR_000000000028/BBS_202406280549043541.pdf",version:"2023 발굴과제 / 2024-01-23 및 2024-03-19 문서 인용 / PDF 10쪽 이미지 2026-12-11 확인; 발행일 미제공",method:"공식 관리카드 연번 5의 학교공문 연동제 개선 요청·조치·후속 계획과 참조 문서번호를 대조. 학교업무개선담당관-400 및 -1648은 참조 문서번호이며 정책 고유번호 아님. 학교 표본·분자·분모·실측 효과 미제공.",limit:"기관 자체 관리 기록이며 인용된 결재문서 원문·학교별 이행·최신 효력·정책 승계·관할 이관 미확인."};
adminReviewSources.AWM12={label:"경기도교육청, 2025 현장중심 공문생산 책임 강화 계획",url:"https://www.goe.go.kr/resource/old/BBSMSTR_000000030195/BBS_202502170250095620.pdf",version:"2025년 2월 계획 / PDF 2쪽 요약 이미지 2026-12-11 확인",method:"공식 계획의 공문게시·표시·불편신고 운영 및 공문없는 주간·출장없는 날 폐지 방침을 확인. 학교 표본·분자·분모·효과 수치 전재 없음.",limit:"계획상의 변경 사항이며 학교별 실제 이행, 법적 효력, 후속 정책의 공식 승계 및 현재 적용 학교 미확인."};
export function auditPolicyLineage(previous,next,edge){
 const out=(status,reason)=>({status,reason,verifiedSuccessor:null,actualImplementation:null,actualSavings:null});
 const id=x=>typeof x==="string"&&/^[A-Z0-9][A-Z0-9._:-]{0,79}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const approved=x=>x?.approval==="public-approved"&&x.withdrawn===false&&x.publicationSafe===true&&x.independentReview===true;
 const valid=x=>approved(x)&&["issuerCode","policyCode","decisionVersion","scopeCode","sourceRef","sourceVersion"].every(k=>id(x[k]))&&date(x.effectiveDate)&&["active","retired"].includes(x.state)&&x.identityVerified===true;
 if(!valid(previous)||!valid(next)||!approved(edge))return out("withheld","unverified-identity-or-lineage");
 const key=x=>JSON.stringify([x.issuerCode,x.policyCode,x.decisionVersion]);
 if(edge.from!==key(previous)||edge.to!==key(next)||key(previous)===key(next)||!id(edge.sourceRef)||!id(edge.sourceVersion)||!date(edge.effectiveDate)||edge.effectiveDate!==next.effectiveDate||previous.effectiveDate>=next.effectiveDate||previous.state!=="active")return out("withheld","invalid-chronology-or-edge");
 if(edge.authorityVerified!==true||edge.scopeReviewed!==true||edge.explicitOfficialLink!==true)return out("withheld","authority-or-link-unverified");
 if(previous.scopeCode!==next.scopeCode&&edge.scopeChangeDocumented!==true)return out("withheld","scope-change-unverified");
 if(!["revision","retirement","transfer"].includes(edge.kind))return out("withheld","unknown-change-kind");
 if(edge.kind==="transfer"){
  if(previous.issuerCode===next.issuerCode||next.state!=="active"||edge.transferAuthorityVerified!==true)return out("withheld","transfer-unverified");
 }else if(previous.issuerCode!==next.issuerCode||previous.policyCode!==next.policyCode||(edge.kind==="revision"?next.state!=="active":next.state!=="retired"))return out("withheld","identity-or-state-conflict");
 return out("documented-change-only",null);
}
adminReviewSources.AWM13={label:"경기도교육청, 2025 현장중심 공문생산 책임강화 계획 공식 게시문",url:"https://www.goe.go.kr/goe/na/ntt/selectNttInfo.do?mi=10151&nttSn=1056476",version:"2025-02-17 게시 / 2025-03-01 조직개편 예고 / 2026-12-12 공식 HTML 확인",method:"공식 게시문에서 학교업무개선담당관의 행정관리담당관 개편 안내를 확인. 기관 조직 변경과 정책 자체의 공식 승계·학교별 적용을 분리. 학교 표본·분자·분모 해당 없음.",limit:"예고 공지이며 조직개편 시행 원문·구체적 관할·정책 고유 식별번호·승계·적용 학교 및 이행은 미확인. 실제 절감 효과를 입증하지 않음."};
export function auditPolicyLineageRegistry(versions,edges,scope){
 const hold=reason=>({status:"withheld",reason,documentedLineages:null,activeLineages:null,countedLineages:null,actualPolicySchoolPairs:null,actualImplementation:null,actualSavings:null});
 const id=x=>typeof x==="string"&&/^[A-Z0-9][A-Z0-9._:-]{0,79}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const approved=x=>x?.approval==="public-approved"&&x.withdrawn===false&&x.publicationSafe===true&&x.independentReview===true;
 const key=x=>JSON.stringify([x.issuerCode,x.policyCode,x.decisionVersion]);
 const valid=x=>approved(x)&&["issuerCode","policyCode","decisionVersion","scopeCode","sourceRef","sourceVersion"].every(k=>id(x[k]))&&date(x.effectiveDate)&&["active","retired"].includes(x.state)&&x.identityVerified===true;
 const sameSet=(a,b)=>Array.isArray(a)&&a.length===b.size&&new Set(a).size===a.length&&a.every(x=>b.has(x));
 if(!approved(scope)||scope.completeRegistry!==true||scope.outputApproved!==true||scope.originRosterVerified!==true||!id(scope.sourceRef)||!id(scope.sourceVersion)||!date(scope.asOfDate)||!Array.isArray(versions)||!versions.length||!Array.isArray(edges))return hold("unverified-registry");
 const byKey=new Map(),incoming=new Map(),outgoing=new Map();
 for(const v of versions){
  if(!valid(v)||v.effectiveDate>scope.asOfDate||byKey.has(key(v)))return hold("invalid-duplicate-or-future-version");
  byKey.set(key(v),v);
 }
 if(!sameSet(scope.expectedVersionKeys,new Set(byKey.keys())))return hold("version-roster-mismatch");
 for(const e of edges){
  if(!e||!byKey.has(e.from)||!byKey.has(e.to)||incoming.has(e.to)||outgoing.has(e.from)||auditPolicyLineage(byKey.get(e.from),byKey.get(e.to),e).status!=="documented-change-only")return hold("unverified-fork-merge-or-edge");
  incoming.set(e.to,e.from);outgoing.set(e.from,e.to);
 }
 const roots=new Set([...byKey.keys()].filter(k=>!incoming.has(k)));
 if(!sameSet(scope.expectedRootKeys,roots))return hold("origin-roster-mismatch");
 const visited=new Set(),terminals=new Set(),identityRoots=new Map();
 for(const root of roots){
  let k=root;
  while(k!==undefined){
   if(visited.has(k))return hold("cyclic-or-overlapping-lineage");
   visited.add(k);const v=byKey.get(k),identity=JSON.stringify([v.issuerCode,v.policyCode]);
   if(identityRoots.has(identity)&&identityRoots.get(identity)!==root)return hold("unlinked-versions-of-same-policy");
   identityRoots.set(identity,root);
   const next=outgoing.get(k);
   if(next===undefined&&v.state==="active")terminals.add(k);
   k=next;
  }
 }
 if(visited.size!==byKey.size)return hold("unreachable-version");
 if(!Array.isArray(scope.countedVersionKeys)||new Set(scope.countedVersionKeys).size!==scope.countedVersionKeys.length||!scope.countedVersionKeys.every(k=>terminals.has(k)))return hold("obsolete-retired-or-duplicate-count");
 return {status:"documented-registry-only",reason:null,documentedLineages:roots.size,activeLineages:terminals.size,countedLineages:scope.countedVersionKeys.length,actualPolicySchoolPairs:null,actualImplementation:null,actualSavings:null};
}
adminReviewSources.AWM15={label:"OECD (2021), Applying Evaluation Criteria Thoughtfully — Understanding the time dimension",url:"https://www.oecd.org/en/publications/applying-evaluation-criteria-thoughtfully_543e84ed-en/full-report/using-the-evaluation-criteria-in-practice_fbb595c9.html",version:"2021 발행 / DOI 10.1787/543e84ed-en / 2026-12-12 공식 HTML 확인",method:"정책평가 지침의 개입 전·중·후와 개입 단계에 따른 증거 및 평가 방법 차이를 참고. 학교 조사 표본·분자·분모 해당 없음.",limit:"평가 일반 방법론을 학교별 정책 적용 시기 검증에 응용한 자체 제안. 한국 학교의 실제 적용·개선 효과·법적 의무를 입증하지 않음."};
export function buildPolicyLineagePlan(region){
 const sourceRefs=["E","AWM9","AWM10","AWM15",...(region==="경기"?["AWM7","AWM11","AWM12","AWM13","AWM14"]:[])];
 const example=region==="경기"?" 경기도교육청의 과거 관리카드(연번 5)는 학교공문 연동제 개선과 관련 문서번호를 기록하고, 이후 연도 공문생산 계획은 별도 문서로 확인됩니다. 2025년 계획은 공문없는 주간과 출장없는 날의 폐지 방침을 명시합니다. 2026년 게시문에는 행정관리담당관-1451 및 게시물 식별자 2340991이 확인되지만 첨부 본문·공식 승계·효력은 미확인입니다. 2025년 공식 게시문의 담당관 개편 예고는 기관 명칭·조직 변화의 근거일 뿐 정책 승계나 학교별 이행의 증거가 아닙니다. 교육규제 사무현황 및 사무등록서 목록은 등록과 폐지 이력의 확인 경로이지만 내부 공문 경감 정책 전체의 등록부나 학교 적용 명부로 대체할 수 없습니다. 문서번호·게시물번호·과제 연번을 정책 고유코드로 치환하지 않습니다.":" 관할 기관의 공식 원문과 정책 식별번호를 확보하기 전 실제 정책 변경은 미확인입니다.";
 return {schema:"beagu.admin-policy-lineage.v1",status:"proposal-unmeasured",sourceRefs,actualAudit:auditPolicyLineage(null,null,null),registryAudit:auditPolicyLineageRegistry([],[],null),rule:"정책 고유코드와 발행기관, 문서번호·게시물 식별자, 결정판, 적용 범위, 발효일을 분리합니다. 개정·폐지·이관은 권한 있는 기관의 명시적 연결 문서와 시간 순서, 범위 변경을 독립 검토합니다. 제목이나 담당부서 이름 변경으로 자동 승계·폐지·이관하지 않으며 결측·철회·충돌은 보류합니다. 공식 등록부의 전체 결정판과 최초 정책 명부를 대조하고 검증된 개정·이관 연결을 따라 동일 정책 계보를 한 번만 계산합니다. 중복 연결, 분기·병합, 누락 또는 철회, 이전 결정판과 현행 결정판의 동시 집계는 보류합니다. 확인 기준일의 유효 최종판만 집계 후보로 삼되 학교별 관측은 별도 승인된 적용 명부와 기간을 대조해야 합니다. 정책 시행 전 예상 효과, 시행 중 과정, 시행 후 관측을 구분하고 적용 시작·종료가 달라지는 학교는 관측기간을 분리하여 해당 시점의 증거를 확인합니다. 실제 학교별 이행과 업무 부담 효과는 별개로 확인합니다. 재외는 현지 관할을 별도 확인합니다."+example};
}

// Validate approved current decision versions and their school applicability over one observation window.
adminReviewSources.AWM14={label:"경기도교육청, 교육규제 사무현황 및 사무등록서",url:"https://www.goe.go.kr/goe/na/ntt/selectNttList.do?bbsId=2435&mi=10549",version:"2023-12-21 현황 제목 / 2024-03-27 게시 / 2026-12-12 공식 목록 확인",method:"공식 사무현황 목록 및 별도 사무등록서 목록(https://www.goe.go.kr/goe/na/ntt/selectNttList.do?bbsId=2436&mi=10550)에서 등록번호와 폐지 표기가 있는 사례 확인. 학교 표본·분자·분모 해당 없음.",limit:"목록의 제목과 게시일만 확인. 등록서 첨부 원문·현행 효력·학교업무 경감 정책 전체 등록부·실제 학교 적용 명부와 연결 미확인. 법정 규제등록서와 내부 행정 정책을 같은 식별 체계로 간주하지 않음."};
export function auditCommonPolicyRegistry(scope){
 const fail=reason=>({status:"withheld",reason});
 const id=x=>typeof x==="string"&&/^[A-Z0-9][A-Z0-9._:-]{0,79}$/.test(x);
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&!Number.isNaN(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const approved=x=>x?.approval==="public-approved"&&x.withdrawn===false&&x.publicationSafe===true&&x.independentReview===true;
 const key=x=>JSON.stringify([x.issuerCode,x.policyCode,x.decisionVersion]);
 const r=scope?.registry;
 if(!approved(scope)||!Array.isArray(scope.policies)||!scope.policies.length||!r||!approved(r.scope)||!date(scope.observationStart)||!date(scope.observationEnd)||scope.observationStart>scope.observationEnd||r.scope.asOfDate<scope.observationEnd||scope.registrySourceRef!==r.scope.sourceRef||scope.registrySourceVersion!==r.scope.sourceVersion)return fail("registry-or-window-unverified");
 const result=auditPolicyLineageRegistry(r.versions,r.edges,r.scope);
 if(result.status!=="documented-registry-only")return fail("lineage-unverified");
 const expected=new Set(r.scope.countedVersionKeys),actual=new Set(scope.policies.map(key));
 if(actual.size!==scope.policies.length||actual.size!==expected.size||[...actual].some(k=>!expected.has(k)))return fail("registry-policy-roster-mismatch");
 const versions=new Map(r.versions.map(v=>[key(v),v]));
 for(const p of scope.policies){
  const v=versions.get(key(p));
  if(!approved(p)||!v||p.scopeCode!==v.scopeCode||v.effectiveDate>scope.observationStart||p.applicabilityVerified!==true||!id(p.applicabilitySourceRef)||!id(p.applicabilitySourceVersion)||p.applicabilityStart!==scope.observationStart||p.applicabilityEnd!==scope.observationEnd)return fail("school-applicability-or-window-unverified");
 }
 return {status:"registry-scope-verified",reason:null};
}
export function auditCommonAdminPolicy(rows,scope){
 const hold=reason=>({status:"withheld",reason,uniquePolicies:null,sharedPolicies:null,policySchoolPairs:null,schoolsWithConfirmedConcern:null,actualSavings:null,causalEffect:null});
 const id=x=>typeof x==="string"&&/^[A-Z0-9][A-Z0-9._:-]{0,79}$/.test(x);
 const school=x=>typeof x==="string"&&/^[A-Z0-9]{7}$/.test(x);
 const approved=x=>x?.approval==="public-approved"&&x.withdrawn===false&&x.publicationSafe===true&&x.independentReview===true;
 const meta=["period","definition","sourceRef","sourceVersion"],fields=["issuerCode","policyCode","decisionVersion"];
 const key=x=>JSON.stringify(fields.map(k=>x[k]));
 if(!approved(scope)||scope.completeCohort!==true||scope.outputApproved!==true||!meta.every(k=>id(scope[k]))||!Array.isArray(scope.policies)||!scope.policies.length||!Array.isArray(rows))return hold("unverified-scope");
 const policies=new Map(),expected=new Set(),versions=new Set();
 for(const p of scope.policies){
  if(!approved(p)||!fields.every(k=>id(p[k]))||!Array.isArray(p.schoolCodes)||!p.schoolCodes.length||!p.schoolCodes.every(school)||new Set(p.schoolCodes).size!==p.schoolCodes.length)return hold("invalid-policy-roster");
  const identity=JSON.stringify([p.issuerCode,p.policyCode]);
  if(versions.has(identity))return hold("conflicting-policy-version");
  versions.add(identity);const k=key(p);policies.set(k,0);
  for(const s of p.schoolCodes)expected.add(JSON.stringify([k,s]));
 }
 const registry=auditCommonPolicyRegistry(scope);
 if(registry.status!=="registry-scope-verified")return hold(registry.reason);
 const seen=new Set(),concernSchools=new Set();
 const allowed=new Set([...fields,...meta,"observationStart","observationEnd","schoolCode","approval","withdrawn","publicationSafe","independentReview","status"]);
 let pairs=0;
 for(const r of rows){
  if(!approved(r)||Object.keys(r).some(k=>!allowed.has(k))||!fields.every(k=>id(r[k]))||!school(r.schoolCode)||![...meta,"observationStart","observationEnd"].every(k=>r[k]===scope[k]))return hold("invalid-or-unapproved-record");
  const k=key(r),pair=JSON.stringify([k,r.schoolCode]);
  if(!expected.has(pair)||seen.has(pair))return hold("unexpected-or-duplicate-pair");seen.add(pair);
  if(r.status==="confirmed-concern"){policies.set(k,policies.get(k)+1);pairs++;concernSchools.add(r.schoolCode);}
  else if(r.status!=="confirmed-no-concern")return hold("unknown-outcome");
 }
 if(seen.size!==expected.size)return hold("incomplete-cohort");
 const counts=[...policies.values()];
 return {status:"descriptive-audit-only",reason:null,uniquePolicies:counts.filter(n=>n>0).length,sharedPolicies:counts.filter(n=>n>1).length,policySchoolPairs:pairs,schoolsWithConfirmedConcern:concernSchools.size,actualSavings:null,causalEffect:null};
}
export function buildCommonAdminPolicyPlan(){
 const sourceRefs=["E","AWM9","AWM10"];
 return {schema:"beagu.admin-common-policy.v1",status:"proposal-unmeasured",sourceRefs,actualAudit:auditCommonAdminPolicy([],null),
 rule:"학교는 개선 요청을 요청기관 고유코드·공식 정책코드·결정판·업무 범위·확인 기간에 연결하고, 기관이 확인한 적용 학교 명부와 대조합니다. 제목 유사성으로 동일 정책을 단정하지 않고 독립 검토로 공통 문제와 정당한 별도 요구를 구분합니다. 같은 정책에 대한 여러 학교의 문제는 학교별 관측 기회로 별도 기록하되 기관 정책 건수는 한 번만 계산합니다. 다른 기관의 동일 코드 또는 결정판 충돌은 자동 병합하지 않습니다. 승인된 정책 계보 등록부의 현행 결정판과 학교 적용 명부의 범위 및 관측 시작일·종료일이 모두 일치해야 집계합니다. 관측기간 중 결정판이 바뀌면 기간을 분리해 독립 검토하고 이전판 관측을 현행판 실적으로 합산하지 않습니다. 전체 적용 학교의 관측 범위·공개 승인·철회·결측·소수집단 보호를 확인하기 전 실제 공통 문제 수나 학교 수는 보류합니다. 비신청·무응답은 문제 없음이 아닙니다. 적법한 자료 재사용과 기관 간 협력을 검토하되 개인정보 공유 권한이나 제출 의무 면제를 창설하지 않습니다. 재외는 현지 관할 기준을 확인합니다.",
 days30:"교직원과 요청기관이 정책 식별·업무 목적·적용 범위 및 독립 검토 기준을 협의.",
 days90:"공통 요청 후보를 권한 있는 기관에 상향 연결하여 공동 검토·결정 이유·재검토 경로를 확인.",
 days365:"기관별 정책 개선의 실제 이행과 학교별 부담·서비스 연속성을 독립 평가하고 미해결 이견을 보존.",
 metrics:[{id:"AW-COMMON-POLICY",numerator:"동일 정책판·기간에서 복수의 고유 적용 학교가 독립 확인한 공통 개선 필요 정책 수",denominator:"동일 범위에서 개선 필요가 확인된 고유 기관 정책 수",method:"승인된 계보 등록부와 집계 대상 현행 결정판의 일대일 대조, 관측기간 전체의 적용 범위와 독립 검토된 학교 명부 확인 후 기관코드와 정책코드로 중복 제거. 학교별 관측 건수와 구분. 전체 확인 전 및 분모 없음·철회·소수 식별 위험 시 보류."}].map(m=>({...m,sourceRefs,unit:"비율",observedNumerator:null,observedDenominator:null,observedValue:null}))};
}

export function buildAdminPolicyFollowup(){
 const sourceRefs=["E","AWM7","AWM8","AWM9"];
 return {schema:"beagu.admin-policy-followup.v1",status:"proposal-unmeasured",sourceRefs,actualAudit:auditAdminPolicyFollowup([],null),
 rule:"개선 결정의 고유 정책코드·결정판·적용 대상·발효일·확인 기간을 정하고 학교별 이행 기회를 중복 없이 검토합니다. 공문 제목이나 제출 채널이 바뀌어도 업무 목적·요구 자료·정의·대상·기준기간·실제 처리 절차를 당사자와 독립 검토하여 실질 재발 후보를 확인합니다. 정당한 갱신·법정 변경·긴급 보호 요구와 다른 범위는 재발로 자동 분류하지 않습니다. 미이행, 이행 후 재발, 이행 후 재발 없음, 정당한 갱신, 결과 미확인·철회를 구분합니다. 미확인·철회 또는 분모 미확보 시 비율 보류. 이행과 효과는 별개이며 공문 수 감소만으로 업무부담 개선을 단정하지 않습니다. 학교의 제출 의무는 권한 있는 기관의 확인 전 유지하며 재외는 현지 기준을 확인합니다.",
 days30:"승인된 업무 개선 결정의 범위와 확인 기간, 당사자 이견과 안전한 검증 기준을 합의.",
 days90:"실제 변경 여부와 이름·채널 변경을 통한 재요구 후보를 검토하고 정당한 갱신 및 필수 업무를 구분.",
 days365:"재발 및 미이행 사유를 요청기관에 환류하고 전체 업무시간·체감 부담·서비스 연속성과 함께 독립 검토.",
 metrics:[
 {id:"AW-POLICY-IMPLEMENT",numerator:"확인기한 도래 학교별 승인 개선 이행 기회 중 실제 변경이 독립 확인된 수",denominator:"동일 결정판·기간의 확인기한 도래 학교별 승인 개선 이행 기회 전체 수",method:"학교코드와 개선 결정의 고유 범위를 결합한 관측 단위. 미이행 포함; 미확인·철회는 결과 보류."},
 {id:"AW-POLICY-RECURRENCE",numerator:"실제 이행이 확인된 학교별 개선 기회 중 동일 범위의 실질 재요구가 독립 확인된 수",denominator:"동일 결정판·기간에 실제 이행과 후속 관측이 모두 확인된 학교별 개선 기회 전체 수",method:"명칭·채널 변경만으로 재발 또는 개선을 확정하지 않음. 정당한 갱신은 재발 분자에서 제외하고 분모에 유지. 기관 전체 정책 건수와 학교별 이행 기회 수 구분; 학교별 비율 단순 평균 금지."}
 ].map(m=>({...m,unit:"비율",sourceRefs,observedNumerator:null,observedDenominator:null,observedValue:null}))};
}

// Compare only authorized, independently reviewed metadata; no original documents or identifiers of people.
export function screenDuplicateAdminRequest(a,b){
 const result=(status,reason)=>({status,reason,actualDuplicate:null,actualDecision:null,actualSavedTime:null});
 const keys=["requestId","schoolCode","issuerCode","purposeCode","datasetCode","definitionVersion","populationScope","periodKey","granularity","sourceRef","sourceVersion"];
 const safe=x=>x&&x.approval==="public-approved"&&x.withdrawn===false&&x.publicationSafe===true&&x.independentReview===true&&keys.every(k=>typeof x[k]==="string"&&x[k].trim()===x[k]&&x[k].length>0)&&/^[A-Z0-9]{7}$/.test(x.schoolCode);
 if(!safe(a)||!safe(b))return result("withheld","unverified-metadata");
 if(a.requestId===b.requestId)return result("withheld","same-request-or-conflicting-id");
 if(a.schoolCode!==b.schoolCode)return result("separate-scope","different-school");
 if(a.issuerCode!==b.issuerCode)return result("coordination-review","different-issuer");
 if(["purposeCode","datasetCode","definitionVersion","populationScope","periodKey","granularity"].some(k=>a[k]!==b[k]))return result("separate-scope","non-equivalent-definition");
 if([a,b].some(x=>x.required==="mandatory"||x.safety==="protected"))return result("preserve-duty-review-process","protected-or-required");
 if([a,b].some(x=>x.required!=="optional"||x.safety!=="ordinary"||x.authorityVerified!==true||x.reusePermitted!==true||x.dataFreshnessVerified!==true||x.serviceContinuityVerified!==true))return result("withheld","reuse-or-authority-unverified");
 return result("duplicate-review-candidate","equivalent-metadata-only");
}
export function buildAdminRequestFeedback(s){
 const overseas=s.region==="재외한국학교",sourceRefs=["E","AWM6","AWM7","AWM8"];
 return {schema:"beagu.admin-request-feedback.v1",schoolCode:s.id,status:"proposal-unmeasured",sourceRefs,actualReview:screenDuplicateAdminRequest(null,null),actualResponse:null,actualResolved:null,
 rule:"동일 학교의 반복 자료요구는 요청기관·목적·자료항목 정의·대상 범위·기준기간·집계 수준이 일치하는지 먼저 대조합니다. 제목만 같거나 기관이 다르면 자동 중복 판정하지 않습니다. 기존 자료 재사용 권한·최신성·법정 의무·학생 안전 및 서비스 연속성이 확인되지 않으면 보류합니다. 중복 후보라도 회신 전 제출 의무 또는 법정 기한을 중단하지 않습니다. "+(overseas?"국내 제도는 참고 사례일 뿐 현지 운영주체의 개선 요청 절차를 별도 확인합니다.":"경기도교육청 공문 감축·불편신고 안내는 지역 정책 사례로 참고하며, 실제 학교의 관할 개선 경로와 적용 규정을 확인합니다.")+" 신고자 신원·문서 원문·개인정보를 공개하거나 배구지수로 전송하지 않습니다.",
 days30:"이미 보유한 업무 기록에서 요청 범위·기준기간·재사용 가능성을 안전하게 확인하고 중복 후보를 교직원과 검토.",
 days90:"권한 있는 요청기관에 개선을 제안하고 접수·담당·합의된 회신기한·결정 이유·재검토 경로를 확인.",
 days365:"실제 재요청 여부와 업무시간·자료품질·타 직종 부담을 대조하고 미해결 또는 재발 사유를 상위기관과 재협의.",
 metrics:[
 {id:"AW-REQUEST-REASON",numerator:"합의된 회신기한이 도래한 고유 개선 요청 중 권한 있는 기관의 결정 이유와 재검토 경로 안내를 확인한 수",denominator:"동일 기간 회신기한이 도래한 고유 개선 요청 전체 수",method:"미회신·보류·기각도 분모에 보존하고 접수 확인만으로 실질 답변을 인정하지 않음. 기한은 제안 또는 확인된 공식 기준이며 법정 기한으로 가정하지 않음."},
 {id:"AW-REQUEST-RECURRENCE",numerator:"개선 이행 확인 기한이 도래한 고유 승인 개선 요청 중 동일 범위의 재요구가 독립 확인된 수",denominator:"동일 기간 개선 이행 확인 기한이 도래한 고유 승인 개선 요청 전체 수",method:"재발 여부 미확인·철회·범위 변화가 있으면 비율 보류. 정당한 갱신 요청은 재발로 분류하지 않으며 학교별 비율 단순 평균 금지."}
 ].map(m=>({...m,unit:"비율",sourceRefs,observedNumerator:null,observedDenominator:null,observedValue:null}))};
}

// A recommendation is not a decision. Unknown authority or safeguards never yields a stop candidate.
export function screenAdminTaskReview(x){
 const out=(status,reason)=>({status,reason,actualDecision:null,actualEffect:null});
 if(!x||x.approval!=="public-approved"||x.withdrawn!==false||x.publicationSafe!==true||x.independentReview!==true||typeof x.sourceRef!=="string"||!x.sourceRef.trim()||typeof x.sourceVersion!=="string"||!x.sourceVersion.trim())return out("withheld","unverified-evidence");
 if(!["mandatory","optional","unknown"].includes(x.obligation)||!["protected","ordinary","unknown"].includes(x.safeguard))return out("withheld","invalid-classification");
 if(x.safeguard==="protected"||x.obligation==="mandatory")return out("preserve-duty-review-process","protected-or-required");
 if(x.obligation==="unknown"||x.safeguard==="unknown"||x.authorityVerified!==true||x.affectedRolesConsulted!==true||x.dissentProtected!==true||x.serviceContinuityVerified!==true||x.transferRiskReviewed!==true)return out("withheld","authority-or-safeguards-unverified");
 if(!["high","low"].includes(x.burden)||!["high","low"].includes(x.educationalContribution)||!["high","low"].includes(x.otherPublicValue))return out("withheld","incomplete-value-assessment");
 if(x.educationalContribution==="high"||x.otherPublicValue==="high")return out(x.burden==="high"?"simplification-review":"retain-review","public-value");
 return out("discontinuation-review-candidate","low-assessed-value");
}
export function buildAdminTaskReview(s){
 const overseas=s.region==="재외한국학교",sourceRefs=["E","AWM5","AWM6","AWM4",...(overseas?[]:["AW1"])];
 return {schema:"beagu.admin-task-review.v1",schoolCode:s.id,status:"proposal-unmeasured",sourceRefs,actualReview:screenAdminTaskReview(null),actualDecisions:null,actualImplemented:null,
 fields:["고유 업무코드 및 요청기관","업무 목적·근거·권한 및 필수 여부","학생 안전·권리 및 서비스 연속성","교직원 부담·교육적 기여·기타 공익","대안·타 직종 부담·이견","권한 있는 결정 주체·결정 이유·재검토 경로","이행 확인·재평가 결과"],
 rule:"신규·반복 업무의 목적과 수집 자료의 실제 사용처를 확인하고 교직원과 부담·교육적 기여·그 밖의 공익을 숙의합니다. 법정 업무·긴급 보호·학생과 보호자의 권리 관련 업무는 유지하고 절차 개선만 검토합니다. 근거·권한·보호 기준이 미확인되면 보류합니다. 선택 업무는 유지·간소화·폐지 검토 후보를 제시할 수 있으나 실제 변경은 권한 있는 주체의 결정과 서비스 연속성 확인이 필요합니다. 이견·불참을 불이익 없이 보호하고 회의·폐지 건수 목표를 강제하지 않습니다. "+(overseas?"현지 법령과 운영주체 권한을 별도 확인합니다.":"교육청 등 외부기관 요청 업무는 학교 단독 폐지 권한을 가정하지 않습니다."),
 metrics:[
 {id:"AW-TASK-REASON",numerator:"검토기한이 도래한 업무 중 결정 이유와 재검토 경로를 안전하게 안내한 고유 업무 수",denominator:"같은 기간 검토기한이 도래한 전체 고유 업무 수",method:"미결·보류 업무도 분모에 포함하고 답변 사유를 확인. 기한 변경 기록 보존."},
 {id:"AW-TASK-FOLLOWUP",numerator:"이행 확인 기한까지 실제 변경 여부와 균형 지표를 확인한 고유 승인 개선 업무 수",denominator:"같은 기간 이행 확인 기한이 도래한 고유 승인 개선 업무 수",method:"업무 이관과 중복 보고는 동일 업무코드로 대조. 변경 없음과 효과 없음도 보존하며 폐지 건수 목표 금지."}
 ].map(m=>({...m,unit:"비율",sourceRefs,observedNumerator:null,observedDenominator:null,observedValue:null})),
 days30:"교직원 대표와 기존 업무 기록에서 목적·근거·요청기관·부담을 확인하고 반복 신규 업무의 우선 검토 대상을 합의.",
 days90:"유지·간소화·폐지 검토 후보와 권한 있는 결정 주체를 구분하고 이유·이견·재검토 경로를 안내.",
 days365:"이행 및 업무시간·서비스 품질·타 직종 부담을 확인하고 외부기관 중복 요청과 미해결 사유를 상향 전달."};
}

export function buildAdminWorkPlan(s){
 const overseas=s.region==="재외한국학교",local=Object.hasOwn(adminRegionalSourceIds,s.region)?adminRegionalSourceIds[s.region]:null;
 const metrics=[
 {id:"AW-Q15-PERCEPTION",questionRefs:["Q15"],numerator:"사전 합의한 동일 부담 문항에서 높은 부담으로 응답한 유효 교원 응답 수",denominator:"해당 기간 동일 문항의 자발적 유효 교원 응답 수",unit:"비율",method:"응답 범주·문항판·표본구성·관측기간을 사전 정의하고 시간 지표와 별도 비교. 새로운 측정 제안이며 기존 Q15 응답이나 정신건강 측정값으로 간주하지 않음."},
 {id:"AW-Q15-NET",questionRefs:["Q15"],numerator:"비교 가능한 동일 업무·기간의 교원 실제 행정업무 시간 합계(지원 요청, 인수인계, 재작업 포함)",denominator:"해당 기간에 자발적으로 유효 기록을 제공한 교원-월 수",unit:"시간/교원-월",method:"각 기간의 평균을 별도로 계산하고, 업무 범위·학사 일정·기록자 구성 차이를 점검한 후 비교. 전후 차이를 인과 효과로 해석하지 않음."},
 {id:"AW-Q11-TRANSFER",questionRefs:["Q11","Q15"],numerator:"합의된 검토기한 내 실제 담당 변경과 잔여 업무 인수인계 확인이 완료된 고유 업무 건수",denominator:"같은 기간에 검토기한이 도래한 합의된 이관 대상 고유 업무 건수",unit:"비율",method:"업무 단위 중복 제거. 기각·미해결·취소 이유는 별도 확인하고 단순 이관 건수를 성과 목표로 강제하지 않음."},
 {id:"AW-SHIFT",questionRefs:["Q11","Q15"],numerator:"동일 범위 업무의 교원·행정직·교육공무직·지원기관 총 처리시간(인수인계·재작업 포함)",denominator:"같은 기간에 완료된 고유 업무 처리 건수",unit:"시간/건",method:"직종별 부담 전가와 서비스 지연 여부를 비식별 내부 협의로 함께 검토. 소수 집단별 시간 공개 금지."},
 {id:"AW-REWORK",questionRefs:["Q11","Q15"],numerator:"접수 오류·누락·잘못된 이관으로 재작업이 발생한 고유 완료 업무 수",denominator:"같은 관측기간의 전체 고유 완료 업무 수",unit:"비율",method:"같은 업무의 반복 오류는 건수에서 중복 제거. 오류 수정시간은 총 처리시간에 포함하고 개인 귀책평가 금지."},
 {id:"AW-DELAY",questionRefs:["Q11","Q15"],numerator:"합의 또는 법정 처리기한까지 완료하지 못한 고유 업무 수(미완료 포함)",denominator:"같은 관측기간에 처리기한이 도래한 전체 고유 업무 수",unit:"비율",method:"기한 변경·취소는 근거를 별도 보존하고 기한을 사후 변경하여 지연을 숨기지 않음. 긴급·법정 기한 우선."},
 {id:"AW-CAPACITY",questionRefs:["Q11","Q15"],numerator:"지원기관에서 해당 업무 범위에 실제 투입한 시간(인수인계·재작업 포함)",denominator:"같은 기간·범위에서 협의로 확보된 지원업무 가능 시간",unit:"시간/시간",method:"지원기관이 제공 가능한 시간과 잔여 업무를 자발적으로 확인. 초과 투입은 가능하며 임의 상한·인력 적정성 판정 금지. 학교는 지원기관의 기관코드·기준월·전체 지원업무 범위를 확인하고 기관 전체 투입시간과 가용시간을 학교별로 반복 합산하지 않음. 기관 총계는 학교별 배정량 또는 수혜량이 아님."}
 ].map(x=>({...x,measureType:["AW-Q15-NET","AW-Q15-PERCEPTION"].includes(x.id)?"outcome":x.id==="AW-Q11-TRANSFER"?"process":"balancing",observedNumerator:null,observedDenominator:null,observedValue:null,baseline:null,followup:null,sourceRefs:["E","AWM1",...(x.id==="AW-Q15-PERCEPTION"?["AWM2"]:[]),...(overseas?[]:["AW1"]),...(local?[local]:[])]}));
 return {schema:"beagu.admin-work-plan.v1",schoolCode:s.id,region:s.region,status:overseas?"local-review":local?"regional-policy-reference":"national-policy-reference",burdenReview:buildAdminBurdenReview(),timeUse:buildAdminTimeUsePlan(),taskReview:buildAdminTaskReview(s),requestFeedback:buildAdminRequestFeedback(s),policyFollowup:buildAdminPolicyFollowup(),commonPolicy:buildCommonAdminPolicyPlan(),policyLineage:buildPolicyLineagePlan(s.region),sourceRefs:["E","AWM1","AWM2","AWM3","AWM4","AWM5","AWM6","AWM7","AWM8","AWM9","AWM10","AWM15",...(s.region==="경기"?["AWM11","AWM12","AWM13","AWM14"]:[]),...(overseas?[]:["AW1"]),...(local?[local]:[]),...(local==="AW4"?adminSeoulResourceRefs:[]),...(local==="AW2"?adminBusanResourceRefs:[])],regionalSourceId:local,actualHoursSaved:null,actualTransfers:null,actualCost:null,capacityAudit:auditSharedSupportCapacity([],null),metrics,decisionRule:{status:"proposed-unmeasured",measuredDecision:null,rule:"교원 업무시간이 감소해도 직종별 부담·재작업·기한 지연·지원기관 가용시간 지표 중 악화 또는 결측이 있으면 개선 성공으로 단정하지 않고 당사자 협의로 원인을 확인합니다. 법정·긴급 업무 보호와 개인정보 보호를 우선하며 일률적 수치 목표를 강제하지 않습니다."},owner:overseas?"학교장·현지 운영주체·교직원 대표":"학교장·교직원 대표·행정 담당·관할 지원기관",days30:"업무분장 협의에서 반복 공문, 중복 보고, 증빙 취합 등 실제 업무 종류와 처리시간을 비식별 확인.",days90:"권한·책임과 담당자 동의, 서비스 연속성 및 타 직종 부담을 확인하고 폐지·간소화·공동처리·이관 시범안을 협의.",days365:"동일 업무 범위의 전후 시간, 인수인계·재작업, 타 직종 부담과 서비스 지연을 점검하고 미해결 사유를 상위기관에 전달."};
}
export function adminSchoolEntries(p){
 const refs=p.sourceRefs;
 const policyRefs=refs.filter(id=>!Object.hasOwn(adminReviewSources,id));
 const base=p.status==="local-review"?"재외학교는 국내 교육부 업무이관 정책을 적용한다고 가정하지 않고 현지 운영주체의 지원 범위를 먼저 확인합니다.":adminWorkSources.AW1.description+" 방향의 교육부 발표안을 참고합니다. "+adminWorkSources.AW1.version+". "+adminWorkSources.AW1.limit;
 const local=p.regionalSourceId?adminWorkSources[p.regionalSourceId]:null;
 return [{kind:p.status==="local-review"?"withheld":"official-policy-reference",sourceRefs:policyRefs,text:base+(local?" 지역 참고: "+local.label+" — "+local.description+". "+local.version+". "+local.limit:p.status==="local-review"?"":" 해당 지역의 구체적 실행사업 원문은 별도 확인합니다.")+(p.regionalSourceId==="AW4"?adminSeoulSchoolContext:"")+(p.regionalSourceId==="AW2"?adminBusanSchoolContext:"")},
 {kind:"proposal",sourceRefs:refs,text:"업무분장 공정성(Q11)·행정업무 부담(Q15) 개선 제안. 담당: "+p.owner+". 30일: "+p.days30+" 90일: "+p.days90+" 365일: "+p.days365+" 실제 절감·이관·예산값 미제공."},
 {kind:"proposal",sourceRefs:["E","AWM1"],text:"측정 설계: IHI의 결과·과정·균형 지표 틀을 학교에 응용한 제안입니다. "+p.decisionRule.rule+" 측정 대상 직종과 지원기관이 지표 및 해석에 함께 참여하도록 제안합니다."},
 {kind:"proposal",sourceRefs:p.burdenReview.sourceRefs,text:"시간과 체감 부담의 독립 평가 — OECD TALIS의 학교급 구분 및 자기보고 국제 비교에서 두 지표의 변화 방향이 다를 수 있음을 참고합니다. "+p.burdenReview.comparability+" "+p.burdenReview.rule+" 추가 확인: "+p.burdenReview.balancing.join(" · ")+". 실제 전후 관측값·분자·분모 미제공."},
 {kind:"proposal",sourceRefs:p.timeUse.sourceRefs,text:"교육활동 시간과 선택권 환류 제안 — "+p.timeUse.rule+" 30일: "+p.timeUse.days30+" 90일: "+p.timeUse.days90+" 365일: "+p.timeUse.days365+" 실제 관측값 미제공."},
 {kind:"proposal",sourceRefs:p.taskReview.sourceRefs,text:"신규·반복 업무 숙의 결정대장 제안 — "+p.taskReview.rule+" 검토 항목: "+p.taskReview.fields.join(" · ")+". 30일: "+p.taskReview.days30+" 90일: "+p.taskReview.days90+" 365일: "+p.taskReview.days365+" 실제 결정·이행·효과 미제공."},
 {kind:"proposal",sourceRefs:p.requestFeedback.sourceRefs,text:"중복 공문과 자료요구의 상향 환류 제안 — "+p.requestFeedback.rule+" 30일: "+p.requestFeedback.days30+" 90일: "+p.requestFeedback.days90+" 365일: "+p.requestFeedback.days365+" 실제 중복·회신·해결·절감시간 미제공."},
 {kind:"proposal",sourceRefs:p.policyFollowup.sourceRefs,text:"업무 개선 이행과 실질 재발 검증 제안 — "+p.policyFollowup.rule+" 30일: "+p.policyFollowup.days30+" 90일: "+p.policyFollowup.days90+" 365일: "+p.policyFollowup.days365+" 실제 관측값 미제공."},
 {kind:"proposal",sourceRefs:p.commonPolicy.sourceRefs,text:"기관 공통 정책 개선 제안 — "+p.commonPolicy.rule+" 30일: "+p.commonPolicy.days30+" 90일: "+p.commonPolicy.days90+" 365일: "+p.commonPolicy.days365+" 실제 관측값 미제공."},
 {kind:"proposal",sourceRefs:p.policyLineage.sourceRefs,text:"정책 식별 및 변경 이력 검증 제안 — "+p.policyLineage.rule+" 실제 정책 승계·이행·분자·분모·값 미제공."},
 ...p.commonPolicy.metrics.map(m=>({kind:"proposal",sourceRefs:m.sourceRefs,text:m.id+" 측정 제안: "+m.numerator+" / "+m.denominator+" ("+m.unit+"). "+m.method+" 실제 분자·분모·값 미제공."})),
 ...p.policyFollowup.metrics.map(m=>({kind:"proposal",sourceRefs:m.sourceRefs,text:m.id+" 측정 제안: "+m.numerator+" / "+m.denominator+" ("+m.unit+"). "+m.method+" 실제 분자·분모·값 미제공. 분모 0·결측·소수 또는 식별 위험 시 공개 보류."})),
 ...p.requestFeedback.metrics.map(m=>({kind:"proposal",sourceRefs:m.sourceRefs,text:m.id+" 측정 제안: "+m.numerator+" / "+m.denominator+" ("+m.unit+"). "+m.method+" 실제 분자·분모·값 미제공. 분모 0·결측·소수 또는 식별 위험 시 공개 보류."})),
 ...p.taskReview.metrics.map(m=>({kind:"proposal",sourceRefs:m.sourceRefs,text:m.id+" 측정 제안: "+m.numerator+" / "+m.denominator+" ("+m.unit+"). "+m.method+" 실제 분자·분모·값 미제공. 분모 0·결측·소수 또는 식별 위험 시 공개 보류."})),
 ...p.timeUse.metrics.map(m=>({kind:"proposal",sourceRefs:m.sourceRefs,text:m.id+" 측정 제안: "+m.numerator+" / "+m.denominator+" ("+m.unit+"). "+m.method+" 실제 분자·분모·값 미제공. 분모 0·결측·소수 또는 식별 위험 시 공개 보류."})),
 ...p.metrics.map(m=>({kind:"proposal",sourceRefs:m.sourceRefs,text:m.id+" ("+({outcome:"결과",process:"과정",balancing:"균형"}[m.measureType])+") 측정 제안: "+m.numerator+" / "+m.denominator+" ("+m.unit+"). "+m.method+" 기초선·후속 관측값 미제공. 분모 0·결측·소수 또는 식별 위험 시 공개 보류."}))];
}
export function adminUpperEntries(a){
 const c=a.adminWorkCoverage,n=a.schools,keys=["regional","nationalOnly","overseas"];
 if(!c||!Number.isSafeInteger(n)||n<0||keys.some(k=>!Number.isSafeInteger(c[k])||c[k]<0)||keys.reduce((t,k)=>t+c[k],0)!==n||!c.regionalBySource||Object.keys(c.regionalBySource).some(k=>!Object.values(adminRegionalSourceIds).includes(k)||!Number.isSafeInteger(c.regionalBySource[k])||c.regionalBySource[k]<=0)||Object.values(c.regionalBySource).reduce((a,b)=>a+b,0)!==c.regional||["actualHoursSaved","actualTransfers","actualCost","actualEducationMinutes","actualChoiceRespect"].some(k=>c[k]!==null)||c.timeUsePlanSchools!==n||c.taskReviewPlanSchools!==n||c.actualTaskDecisions!==null||c.requestFeedbackPlanSchools!==n||c.actualRequestResolution!==null||c.policyFollowupPlanSchools!==n||c.actualPolicyRecurrence!==null||c.commonPolicyPlanSchools!==n||c.actualCommonPolicies!==null)throw Error("ADMIN_WORK_COVERAGE_INVALID");
 const refs=["D","A","E",...(c.regional+c.nationalOnly?["AW1"]:[]),...Object.keys(c.regionalBySource),...(c.regionalBySource.AW4?adminSeoulResourceRefs:[]),...(c.regionalBySource.AW2?adminBusanResourceRefs:[])],f=x=>x.toLocaleString("ko-KR");
 return [{kind:"derived-proposal-count",sourceRefs:refs,text:"고유 하위 학교 "+f(n)+"개교: 지역 공식 정책 참고 연결 "+f(c.regional)+"개교, 국내 교육부 발표안만 연결 "+f(c.nationalOnly)+"개교, 재외 현지 별도 확인 "+f(c.overseas)+"개교. 지역별 학교코드 중복 없이 집계한 근거 연결 범위이며 실제 업무 부담·지원 수요·절감 실적은 아닙니다."},
 {kind:"proposal",sourceRefs:refs,text:"지원청은 하위 학교가 확인한 중복 업무와 이관 장애를 검토하고, 교육청은 추가 업무 유입 및 직종 간 부담 전가를 점검하여 인력·예산을 조정합니다. 교육부·국가는 독립적 평가로 교육활동 시간 확보와 서비스 품질을 함께 확인합니다. 학교 간 실측값 없이 절감시간이나 금액을 합산하지 않습니다."+(c.regionalBySource.AW4?adminSeoulUpperContext:"")+(c.regionalBySource.AW2?adminBusanUpperContext:"")},
 {kind:"proposal",sourceRefs:["E","AWM1"],text:"균형 평가: 하위 학교의 업무시간 감소와 함께 재작업률·처리기한 지연률·지원기관 투입시간 대비 가용시간을 확인합니다. 지원기관의 전체 업무 투입·가용시간은 검증된 고유 기관코드와 동일 기준월·업무 범위에서 각각 한 번만 계산합니다. 기관 총계의 중복·불일치, 범위 누락, 공개 철회 또는 분모 미확인 시 산출을 보류합니다. 학교별 자료가 결측이거나 직종별 부담이 악화된 경우 효과 판정을 보류합니다. 학교 수는 실제 수혜 또는 효과가 아닙니다."},
 {kind:"derived-proposal-count",sourceRefs:["D","A","E","AWM2","AWM3","AWM4"],text:"고유 하위 학교 "+f(n)+"개교 중 교육활동 시간과 선택권 환류 측정계획 연결 "+f(c.timeUsePlanSchools)+"개교. 계획 연결 범위이며 실제 절감·교육활동 증가·선택권 보장 학교 수가 아닙니다."},
 {kind:"proposal",sourceRefs:["E","AWM2","AWM3","AWM4"],text:"지원청은 학교의 확보 시간이 신규 행정업무로 다시 채워지는지 확인하고 교육청은 반복 보고 및 추가 요구를 검토합니다. 교육부·국가는 교원-주당 교육활동·총 업무·근무시간 밖 업무의 변화를 분리해 독립 평가합니다. 학교별 비교 가능성과 고유 관측 범위 검증 전 시간 합산·평균의 평균·인과 추정은 보류합니다. "+buildAdminTimeUsePlan().rule+" 실제 분자·분모·값 미제공."},
 {kind:"derived-proposal-count",sourceRefs:["D","A","E","AWM5","AWM6"],text:"고유 하위 학교 "+f(n)+"개교 중 업무 숙의 결정대장 제안 연결 "+f(c.taskReviewPlanSchools)+"개교. 계획 연결 수이며 업무 폐지·결정·실제 이행 학교 수가 아닙니다."},
 {kind:"proposal",sourceRefs:["E","AWM5","AWM6","AWM4"],text:"지원청은 동일 요청기관·업무 범위·자료 사용 목적을 대조해 하위 학교의 중복 보고와 미해결 이견을 검토합니다. 교육청은 권한 내 요청의 유지·간소화·폐지 검토 결과와 이유를 회신하고 교육부·국가는 제도 개선 및 독립 평가에 활용합니다. 법정·안전·권리 업무의 중단 금지, 국내외 관할 별도 확인, 학교별 업무 수의 단순 합산 금지. 실제 결정·이행·효과 미제공."},
 {kind:"derived-proposal-count",sourceRefs:["D","A","E","AWM6","AWM7","AWM8"],text:"고유 하위 학교 "+f(n)+"개교 중 중복 공문·자료요구 상향 환류 측정계획 연결 "+f(c.requestFeedbackPlanSchools)+"개교. 실제 신고·회신·중복·해결 학교 수가 아닌 계획 연결 범위입니다."},
 {kind:"proposal",sourceRefs:["E","AWM6","AWM7","AWM8"],text:"지원청은 학교별 검토 결과를 수집하기 전 공개 안전성과 철회를 확인하고 동일 요청기관·업무 목적·자료 정의·기준기간을 대조합니다. 교육청은 권한 내 반복 요구를 검토하고 결정 이유·재검토 경로와 실제 이행을 확인합니다. 교육부·국가는 여러 기관에 걸친 공통 자료의 적법한 재사용과 부담 전가 여부를 독립 평가합니다. 동일 기관 개선과제를 학교 수만큼 중복 집계하지 않으며 학교별 요청·회신 비율을 단순 평균하지 않습니다. 재외는 현지 적용 기준 별도 확인. 실제 분자·분모·값 미제공."},
 {kind:"derived-proposal-count",sourceRefs:["D","A","E","AWM9"],text:"고유 하위 학교 "+f(n)+"개교 중 업무 개선 이행·재발 검증 계획 연결 "+f(c.policyFollowupPlanSchools)+"개교. 계획 연결 범위이며 실제 이행·재발 학교 수가 아닙니다."},
 {kind:"proposal",sourceRefs:["E","AWM7","AWM8","AWM9"],text:"지원청은 하위 학교별 승인 결정의 이행 기회와 미이행·재발 사유를 대조하고 교육청은 권한 내 정책의 재부과와 의도하지 않은 부담을 검토합니다. 교육부·국가는 독립 사후평가에서 정책의 실제 결과와 목적, 대체 대안 및 서비스 연속성을 확인합니다. 동일 기관의 정책 건수와 학교별 이행 기회를 분리하고 학교별 비율을 단순 평균하지 않습니다. "+buildAdminPolicyFollowup().rule+" 실제 분자·분모·값 미제공."},
 {kind:"derived-proposal-count",sourceRefs:["D","A","E","AWM9","AWM10"],text:"고유 하위 학교 "+f(n)+"개교 중 기관 공통 정책 개선계획 연결 "+f(c.commonPolicyPlanSchools)+"개교. 실제 공통 문제·정책 건수가 아닌 계획 연결 범위입니다."},
 {kind:"proposal",sourceRefs:["E","AWM9","AWM10"],text:"지원청은 학교별 검증된 정책 연결의 합집합을 검토하고 교육청은 발행기관별 고유 정책을 식별해 공통 개선을 협의합니다. 교육부·국가는 기관 간 조정과 독립 평가를 검토합니다. 지역별 정책 수를 단순 합산하지 않고 동일 정책을 한 번만 계산합니다. "+buildCommonAdminPolicyPlan().rule+" 실제 분자·분모·값 미제공."},
 {kind:"proposal",sourceRefs:buildPolicyLineagePlan(c.regionalBySource.AW3?"경기":null).sourceRefs,text:"하위 학교 정책 변경 이력 상향 검토 — "+buildPolicyLineagePlan(c.regionalBySource.AW3?"경기":null).rule+" 지원청은 검증된 하위 학교의 참조 범위를 대조하고 교육청은 공식 정책 이력을 확인하며 교육부·국가는 관할 변경과 독립 평가를 검토합니다. 실제 변경·이행·분자·분모·값 미제공."},
 {kind:"proposal",sourceRefs:["E","AWM1","AWM2","AWM3"],text:"하위 학교의 시간·체감 부담 독립 평가 제안을 상향 연결합니다. "+buildAdminBurdenReview().rule+" 학교별 비교 가능성 및 모든 영향받는 직종의 확인이 선행되어야 하며 미확인 학교를 성공이나 실패로 분류하지 않습니다. 실제 효과·수혜·분자·분모 미제공."}];
}
export function assertAdminWorkPresentation(r){
 let entries;
 if(r.level==="school"){const p=r.improvementPlan?.adminWorkPlan;if(JSON.stringify(p)!==JSON.stringify(buildAdminWorkPlan({id:r.schoolCode,region:r.region})))throw Error("ADMIN_WORK_CHILD_INVALID");entries=adminSchoolEntries(p);}
 else entries=adminUpperEntries(r.bottomUpActionSummary);
 const z=r.sections.filter(s=>s.heading==="행정업무 경감과 부담 전가 점검");
 if(z.length!==1||JSON.stringify(z[0].body)!==JSON.stringify(entries.map(e=>e.text))||z[0].provenance?.length!==entries.length||entries.some((e,i)=>z[0].provenance[i]?.kind!==e.kind||JSON.stringify(z[0].provenance[i]?.sourceRefs)!==JSON.stringify(e.sourceRefs)))throw Error("ADMIN_WORK_PRESENTATION_INVALID");
}
export function buildSchoolFiscalContext(s){
 const registry=fiscalRegistry.find(r=>r.region===s.region);
 const pending=pendingFiscalRegistry[s.region];
 const scope=s.region==="재외한국학교"?"overseas-local-confirmation":registry?"regional-proposal-reference":"regional-program-not-yet-linked";
 return {schema:"beagu.school-fiscal-context.v1",schoolCode:s.id,region:s.region,scope,
  regionalReference:registry?{region:registry.region,authority:registry.authority,fiscalYear:registry.fiscalYear,stage:registry.stage,publishedAt:registry.publishedAt,programIds:registry.programs.map(p=>p.id),programNames:registry.programs.map(p=>p.name),sourceRefs:[...new Set([registry.sourceRef,registry.statusRef,...(registry.reviewRef?[registry.reviewRef]:[])])]}:null,
  pendingReference:pending?{...pending,status:"committee-passed-reported-official-program-unverified",checkedAt:"2026-12-10",approvedAmount:null,actualExpenditure:null}:null,
  schoolAllocation:null,schoolExpenditure:null,eligibilityStatus:"not-verified",fundingGap:null,
  sourceRefs:registry?[...new Set(["F0",registry.sourceRef,registry.statusRef,...(registry.reviewRef?[registry.reviewRef]:[]),"F3","E"])]:["F0","F3","E",...(pending?.sourceRefs??[])],
  check:s.region==="재외한국학교"?"현지 운영주체의 지원재원과 적용 조건을 별도로 확인하며 국내 교육비특별회계를 배정 재원으로 가정하지 않음.":"담당 지원기관에서 사업별 실제 대상 학교·신청 조건·지원 가능 시간 및 학교에 배정된 금액을 확인. 예산안이나 교육청 총액을 학교 수로 나누어 학교 몫으로 추정하지 않음."};
}
export function schoolFiscalParagraphs(p){
 const r=p.regionalReference;
 return [r?"소속 지역의 "+r.fiscalYear+"회계연도 본예산 제출안("+r.publishedAt+" 발표)에서 "+r.programNames.join(" · ")+" 항목의 존재를 확인했습니다. 관련 지원 여부를 확인하기 위한 참고 경로이며 전용 재원이나 이용 자격을 보장하지 않습니다. 세부 사업 코드, 최종 의결액, 대상 학교와 지원 자격은 미확인입니다. 교육청 전체 대상이며 이 학교의 배정액·실제 지원을 의미하지 않습니다.":p.scope==="overseas-local-confirmation"?"재외학교는 국내 교육비특별회계 적용을 가정하지 않으며 현지 지원재원 확인을 보류합니다.":"해당 지역의 교직문화 관련 세부 예산 원문 연결이 아직 완료되지 않았습니다. 미확인은 재원 없음이 아닙니다.",
  "확인 제안: "+p.check+" 실제 배정액·집행액·미충족 재원은 미제공으로 남깁니다. 지방교육재정알리미의 예산·결산 및 지출 공시를 구분하여 확인합니다."];
}

export function buildSchoolActionPlan(s){
 const recent=s.years.includes(2026),recordStatus=!s.years.length?"record-unconfirmed":!recent?"recent-record-unconfirmed":"recent-record-confirmed";
 const workload=s.region==="재외한국학교"?"overseasWork":s.students===null||s.teachers===null||s.teachers<=0?"unknownWork":s.students<=60?"smallWork":s.students<=200?"compactWork":s.students<600?"midWork":"largeWork";
 const byType={
  smallWork:["학교장·업무담당·지원기관","겸임 업무와 대체 담당자 목록 작성","중복 서식 폐지 및 공동·순회 업무지원 요청","지원 이관 후 남은 업무 및 실제 담당시간 점검","대체담당 지정 업무 수 / 대체가 필요한 업무 수","공동·순회 지원 인력 및 시간"],
  compactWork:["학교장·교직원 협의체","개인별 겸임 업무와 병목 업무의 비식별 목록 작성","업무 교대·공동 처리·대체 담당 합의","학기별 편중 업무 및 지원 필요량 재점검","대체담당 지정 업무 수 / 대체가 필요한 업무 수","협의시간·공동 업무처리 도구"],
  midWork:["학교장·학년 대표·업무 담당","학년별 업무분장 기준과 월간 공문 처리량의 기초선 확인","기피 업무 배분 기준·재조정 절차 합의 및 반복 공문 정리","업무 이의제기 처리와 행정 소요시간 변화 확인","기한 안에 처리한 업무분장 이의제기 수 / 접수 건수; 월간 행정업무 시간","학년 협의시간·업무분장표"],
  largeWork:["학교장·학년 대표·행정지원 담당","공문·민원·학년협의의 담당 경로와 중복 흐름 파악","1차 접수와 전달 기준·백업 담당 운영","행정 소요시간과 중복 전달·해결 지연 점검","중복 처리 공문 수; 기한 안에 처리한 지원 요청 수 / 접수 건수","공동 접수창구·업무 지원 시간"],
  unknownWork:["학교장·공시 담당","최신 학생·교원 공시의 누락과 실제 업무 수요 확인","검증된 규모에 맞는 업무분장과 대체 절차 마련","공시 정합성과 행정업무 시간 재점검","확인 완료한 필수 기초지표 수 / 확인 대상 지표 수","공식 명부·공시 정정 및 협의시간"],
  overseasWork:["학교장·재외학교 운영주체","현지 제도 및 학교 운영·지원기관의 담당 범위 확인","현지 규정에 맞는 공동업무·민원 지원 경로 합의","업무지원 요청 해결 및 공백 점검","처리 완료 지원 요청 수 / 지원 요청 수","현지 운영기관의 지원·연락 경로"]
 };
 const w=byType[workload];
 const evidenceState="학교별 공개 승인 충분표본 문항 집계 미연결; 학교의 실제 만족도·문제 발생·지원 요구로 해석하지 않음.";
 const task=(id,priority,owner,why,d30,d90,d365,metric,resource,escalation)=>({id,title:taskLabels[id],priority,kind:"recommended-check",owner,why,days30:d30,days90:d90,days365:d365,metric,baseline:null,baselineStatus:"미측정 — 30일 이내 확인, 분모 0·결측은 산출 보류",resource,escalation});
 const tasks=[
  task("protection",1,"학교장·교육활동보호 담당","교육활동 보호는 피해 예방상 먼저 점검할 사항이며 해당 학교의 침해 발생을 뜻하지 않음. 전국 연구 Q14는 확인 질문의 근거.","학생 분리·민원 공동 대응 담당, 장소, 대체인력과 공식 연락경로 확인","실제 사건정보를 공개하지 않는 모의 절차 점검 및 공백 보완","지원체계 작동 여부·응답 지연·수업복귀 절차 재점검","절차 모의점검 통과 항목 수 / 전체 항목 수; 익명 집계 지원요청 처리시간","기존 보호 공간·담당자·대체 지원 시간","실제 안전 문제가 확인되면 정례 계획을 기다리지 말고 공식 보호·지원 경로로 즉시 처리"),
  task(workload,2,w[0],s.students===null||s.teachers===null?"공시 규모 미확인; 실제 부담 확인부터 필요":("학교알리미 공개 학생 "+s.students+"명 · 공시 교원 "+s.teachers+"명. 구조적 점검 대상이며 실제 업무 과중 진단이 아님."),w[1],w[2],w[3],w[4],w[5],"학교 자체 해결 범위를 넘는 업무는 해당 지원기관에 구체적 소요자원과 함께 요청"),
  task(!s.years.length?"voiceMissing":recent?"voiceFresh":"voiceGap",3,"학교장·교직원 협의체",!s.years.length?"2023~2026 공개 조사기록 미확인; 미참여나 낮은 만족도 확정 아님":("공개 기록 확인 "+s.years.join("·")+"년; "+(recent?"2026 공개 기록 존재":"2026 공개 기록 미확인")+". 응답 수와 대표성은 별개."),"익명·자발적 의견수렴 채널과 회의 제안 처리 기준 마련","교직원 제안에 대한 처리 결과 및 불채택 사유를 비식별 공유; 자발적 정례 조사 기회 제공","만족도와 지속근무 의향을 별도로 점검하고 합의된 개선과제 환류","처리 결과 안내 제안 수 / 전체 제안 수; 자발적 조사 기회 제공 여부; 충분표본일 때만 익명 만족도·지속근무 의향","협의시간·비식별 의견수렴 도구","지원기관에 해결되지 않은 제도·인력 요구를 비식별 요약해 전달")
 ];
 return {schema:"beagu.school-action-register.v1",schoolCode:s.id,scope:"public-context-and-proposed-checks",evidenceState,recordStatus,schoolQuestionEvidence:"not-connected",schoolFacts:{students:s.students,certifiedTeachers:s.teachers,recordYears:s.years},tasks};
}
// Keep proposal coverage separate from adoption, implementation and effects.
export function assertSchoolParticipationEvaluationPlan(plan){
 if(JSON.stringify(plan)!==JSON.stringify(buildParticipationValueEvaluation("school")))throw Error("PARTICIPATION_EVALUATION_CHILD_INVALID");
}
export function buildDeliberationCoverageEntries(summary){
 const n=summary?.schools,c=summary?.deliberationCoverage;
 const planKeys=["linkedSchools","followupPlanSchools","participationEvaluationPlanSchools","pilotPlanSchools","cognitiveReviewPlanSchools"];
 const nullKeys=["measuredSchools","verifiedNeeds","verifiedEffects","actualCaseCount","actualImplementationCount","pilotMeasuredSchools","cognitiveValidatedSchools","adoptedSchools","implementationVerifiedSchools"];
 if(!Number.isSafeInteger(n)||n<0||!c||Object.keys(c).length!==planKeys.length+nullKeys.length||planKeys.some(k=>c[k]!==n)||nullKeys.some(k=>c[k]!==null))throw Error("DELIBERATION_COVERAGE_INVALID");
 const fmt=v=>v.toLocaleString("ko-KR");
 return [
 {kind:"derived-proposal-count",sourceRefs:["D","A","E"],method:"분모는 해당 보고서 하위 고유 학교코드 수, 분자는 각각 검증된 제안 계획 연결 학교코드 수. 서로 겹치는 계획을 합산하지 않음. 실제 채택·이행·효과 미측정.",text:"하위 고유 학교 "+fmt(n)+"개교 중 숙의민주적 확인 계획 "+fmt(c.linkedSchools)+"개교, 숙의 접수·답변·이행 확인 틀 "+fmt(c.followupPlanSchools)+"개교, 참여 효용 평가 계획 "+fmt(c.participationEvaluationPlanSchools)+"개교, 저부담 시범계획 "+fmt(c.pilotPlanSchools)+"개교, 독립 문항 검토계획 "+fmt(c.cognitiveReviewPlanSchools)+"개교 연결. 모두 동일 학교가 겹칠 수 있는 계획 연결 수이며 합산하지 않습니다. 실제 시범 실시·문항 타당화·채택·이행·지원 필요·개선 효과는 미확인입니다."},
 {kind:"proposal",sourceRefs:["E","PS13"],method:"실행과 성과의 개념적 구별을 교육 맥락에 적용한 검증 제안; 실측·법적 의무·인과 근거 아님.",text:"보고서가 존재하는 것, 학교가 개선안을 선택한 것, 실제로 실행한 것, 교직문화가 개선된 것은 서로 다른 단계입니다. 학교의 자발적 선택과 독립적으로 확인된 이행 증거를 구별하고, 실행이 어려웠던 이유와 부정적·무효 결과도 보존합니다. 상위기관은 확인된 공백에 지원을 제공하되 계획 연결 수를 채택률이나 실적 목표로 사용하지 않습니다. 공동 연구의 참고 표본도 학교별로 반복 합산하지 않습니다."}
 ];
}
export function assertDeliberationCoveragePresentation(report){
 const sections=report.sections?.filter(s=>s.heading==="하위 학교 숙의 실행계획 연결 범위")??[];
 if(report.level==="school"){if(sections.length||report.bottomUpActionSummary!==undefined)throw Error("DELIBERATION_COVERAGE_PRESENTATION_INVALID");return}
 const a=report.bottomUpActionSummary;
 const extra=(report.level==="ministry"||report.level==="national")?a?.protectedSupportCoverage?.overseas:0;
 if(!["office","province","ministry","national"].includes(report.level)||!Number.isSafeInteger(report.coverage?.total)||report.coverage.total<0||!Number.isSafeInteger(extra)||extra<0||a?.schools!==report.coverage.total+extra)throw Error("DELIBERATION_COVERAGE_PRESENTATION_INVALID");
 const expected=buildDeliberationCoverageEntries(a);
 const z=sections[0],fail=()=>{throw Error("DELIBERATION_COVERAGE_PRESENTATION_INVALID")};
 if(sections.length!==1||JSON.stringify(z.body)!==JSON.stringify(expected.map(e=>e.text))||z.provenance?.length!==expected.length)fail();
 for(let i=0;i<expected.length;i++){
  const e=expected[i],p=z.provenance[i];
  if(p?.kind!==e.kind||p?.method!==e.method||JSON.stringify(p.sourceRefs)!==JSON.stringify(e.sourceRefs)||e.sourceRefs.some(id=>!report.numericProvenance?.catalog?.[id]))fail();
 }
}

export function aggregateSchoolActionPlans(xs,planIndex){
 const adminWorkCoverage={regional:0,nationalOnly:0,overseas:0,regionalBySource:{},actualHoursSaved:null,actualTransfers:null,actualCost:null,timeUsePlanSchools:0,actualEducationMinutes:null,actualChoiceRespect:null,taskReviewPlanSchools:0,actualTaskDecisions:null,requestFeedbackPlanSchools:0,actualRequestResolution:null,policyFollowupPlanSchools:0,actualPolicyRecurrence:null,commonPolicyPlanSchools:0,actualCommonPolicies:null};
 const officialProtectionCoverage={linkedSchools:0,unlinkedSchools:0,overseasSchools:0,sourceIds:[],schoolsBySource:{},eligibleSchools:null,actualRequests:null,actualSupport:null,actualCost:null};
 const seen=new Set(),byTask=new Map(),byQuestion=new Map();const protectedSupportCoverage={smallStaff:0,verifyStaff:0,general:0,overseas:0,actualNeed:null,actualService:null};const deliberationCoverage={linkedSchools:0,followupPlanSchools:0,participationEvaluationPlanSchools:0,pilotPlanSchools:0,cognitiveReviewPlanSchools:0,measuredSchools:null,verifiedNeeds:null,verifiedEffects:null,actualCaseCount:null,actualImplementationCount:null,pilotMeasuredSchools:null,cognitiveValidatedSchools:null,adoptedSchools:null,implementationVerifiedSchools:null};const rationaleCoverage={linkedSchools:0,domesticReferences:0,overseasReviewPending:0,verifiedEffects:null,legalViolationCount:null};let recordUnconfirmed=0,recentUnconfirmed=0,questionEvidenceUnavailable=0;const structureCoverage={ratioAvailable:0,ratioUnavailable:0,compositionAvailable:0,compositionSuppressed:0,compositionMissing:0,snapshotScope:emptySnapshotCoverage()};const fiscalCoverage={referenceSchools:0,unlinkedSchools:0,overseasSchools:0,schoolAllocationVerified:0,regionalKeys:[],pendingReferenceSchools:0,pendingRegionalKeys:[]};const readinessCoverage={legacyKnown:0,legacyUnconfirmed:0,approvedYears:[2023,2024,2025].map(year=>({year,schools:0})),smallStaffCheck:0,generalCheck:0,staffingUnavailable:0,overseasContext:0};
 for(const s of xs){
  if(seen.has(s.id))throw Error("DUPLICATE_CHILD_SCHOOL");seen.add(s.id);
  const plan=planIndex.get(s.id);
  if(!plan||plan.schoolCode!==s.id)throw Error("MISSING_CHILD_ACTION_PLAN");
  assertPublicSchoolQuestions(plan);
  const aw=buildAdminWorkPlan(s);if(JSON.stringify(plan.adminWorkPlan)!==JSON.stringify(aw))throw Error('ADMIN_WORK_CHILD_INVALID');adminWorkCoverage.timeUsePlanSchools++;adminWorkCoverage.taskReviewPlanSchools++;adminWorkCoverage.requestFeedbackPlanSchools++;adminWorkCoverage.policyFollowupPlanSchools++;adminWorkCoverage.commonPolicyPlanSchools++;adminWorkCoverage[aw.status==='local-review'?'overseas':aw.regionalSourceId?'regional':'nationalOnly']++;if(aw.regionalSourceId)adminWorkCoverage.regionalBySource[aw.regionalSourceId]=(adminWorkCoverage.regionalBySource[aw.regionalSourceId]??0)+1;
  const route=buildOfficialProtectionRoute(s);if(JSON.stringify(plan.officialProtectionRoute)!==JSON.stringify(route))throw Error("OFFICIAL_PROTECTION_CHILD_INVALID");
  officialProtectionCoverage[route.status==="official-information-linked"?"linkedSchools":route.status==="overseas-local-review"?"overseasSchools":"unlinkedSchools"]++;if(route.reference){const id=route.reference.id;if(!officialProtectionCoverage.sourceIds.includes(id))officialProtectionCoverage.sourceIds.push(id);officialProtectionCoverage.schoolsBySource[id]=(officialProtectionCoverage.schoolsBySource[id]??0)+1;}
  assertProtectedSupportPlan(plan.protectedSupport,s.id,s.region,s.teachers,plan.protectedSupport?.peerKind);
  protectedSupportCoverage[{"small-staff":"smallStaff","verify-staff":"verifyStaff",general:"general","overseas-local":"overseas"}[plan.protectedSupport.route]]++;
  const deliberation=plan.deliberativePlan;if(!deliberation||deliberation.schoolCode!==s.id||deliberation.level!=="school"||deliberation.status!=="proposal-unmeasured"||deliberation.measuredCulture!==null||deliberation.effectEstimate!==null||deliberation.metrics.some(m=>m.observedValue!==null||m.observedNumerator!==null||m.observedDenominator!==null))throw Error("DELIBERATION_CHILD_INVALID");assertDeliberationMetrics(deliberation.metrics,"school");deliberationCoverage.linkedSchools++;
  const f=deliberation.followup;if(!f||f.status!=="proposed-internal-process"||f.actualCaseCount!==null||f.actualClosureCount!==null||f.actualImplementationCount!==null||f.measures.some(m=>m.observedValue!==null||m.observedNumerator!==null||m.observedDenominator!==null))throw Error("DELIBERATION_FOLLOWUP_CHILD_INVALID");deliberationCoverage.followupPlanSchools++;
  assertSchoolParticipationEvaluationPlan(deliberation.participationEvaluation);deliberationCoverage.participationEvaluationPlanSchools++;deliberationCoverage.pilotPlanSchools++;deliberationCoverage.cognitiveReviewPlanSchools++;
  const rationale=plan.projectRationale;if(!rationale||rationale.level!=="school"||rationale.validationStatus!=="independent-validation-required"||rationale.effectEstimate!==null||rationale.schoolLegalFinding!==null||rationale.lawScope!==(s.region==="재외한국학교"?"local-law-unverified":"domestic-reference-not-legal-opinion"))throw Error("RATIONALE_CHILD_INVALID");
  const lc=rationale.longitudinalComparison;if(!lc||lc.status!=="withheld-pending-public-validation"||lc.observedChange!==null||lc.analysisId!==null||lc.approvedComparisons.length!==0||lc.percentileDifferencePermitted!==false||lc.repeatRespondentChangePermitted!==false)throw Error("LONGITUDINAL_CHILD_INVALID");
  rationaleCoverage.linkedSchools++;rationaleCoverage[s.region==="재외한국학교"?"overseasReviewPending":"domesticReferences"]++;
  if(plan.recordStatus==="record-unconfirmed")recordUnconfirmed++;
  if(plan.recordStatus!=="recent-record-confirmed")recentUnconfirmed++;
  if(plan.schoolQuestionEvidence==="not-connected")questionEvidenceUnavailable++;
  const structure=plan.structureEvidence;if(!structure||structure.schoolCode!==s.id)throw Error("MISSING_CHILD_STRUCTURE_EVIDENCE");
  if(JSON.stringify(structure.snapshotScope)!==JSON.stringify(schoolSnapshotScope(s)))throw Error("OFFICIAL_SNAPSHOT_CHILD_INVALID");
  addSnapshotCoverage(structureCoverage.snapshotScope,structure.snapshotScope);
  structureCoverage[structure.ratio?"ratioAvailable":"ratioUnavailable"]++;
  structureCoverage[structure.compositionStatus==="available"?"compositionAvailable":structure.compositionStatus==="suppressed"?"compositionSuppressed":"compositionMissing"]++;
  const ready=plan.readinessEvidence;if(!ready||ready.schoolCode!==s.id)throw Error("MISSING_CHILD_READINESS_EVIDENCE");
  readinessCoverage[ready.legacy.approvedYears.length?"legacyKnown":"legacyUnconfirmed"]++;
  for(const y of readinessCoverage.approvedYears)if(ready.legacy.approvedYears.includes(y.year))y.schools++;
  const priority=plan.priorityProtocol;if(!priority||priority.schoolCode!==s.id||priority.status!=="unassessed"||priority.observedSchoolRisk!==null||priority.metricBaseline!==null||Object.values(priority.inputs).some(v=>v!==null))throw Error("PRIORITY_PROTOCOL_INVALID");
  const fiscal=plan.fiscalContext;if(!fiscal||fiscal.schoolCode!==s.id||fiscal.schoolAllocation!==null||fiscal.schoolExpenditure!==null||fiscal.fundingGap!==null)throw Error("FISCAL_CHILD_INVALID");
  if(fiscal.scope==="regional-proposal-reference"){fiscalCoverage.referenceSchools++;if(!fiscalCoverage.regionalKeys.includes(fiscal.region))fiscalCoverage.regionalKeys.push(fiscal.region);}else if(fiscal.scope==="overseas-local-confirmation")fiscalCoverage.overseasSchools++;else if(fiscal.scope==="regional-program-not-yet-linked")fiscalCoverage.unlinkedSchools++;else throw Error("FISCAL_SCOPE_INVALID");
  if(fiscal.pendingReference){
   if(fiscal.scope!=="regional-program-not-yet-linked"||fiscal.pendingReference.approvedAmount!==null||fiscal.pendingReference.actualExpenditure!==null)throw Error("FISCAL_PENDING_INVALID");
   fiscalCoverage.pendingReferenceSchools++;
   if(!fiscalCoverage.pendingRegionalKeys.includes(fiscal.region))fiscalCoverage.pendingRegionalKeys.push(fiscal.region);
  }
  const resource=plan.supportResourcePlan;if(JSON.stringify(resource?.allocationProtocol)!==JSON.stringify(buildSupportAllocationProtocol("school",s.region)))throw Error("SUPPORT_ALLOCATION_CHILD_INVALID");if(!resource||resource.schoolCode!==s.id||resource.band!==ready.staffing.band||resource.estimatedHours!==null||resource.estimatedBudget!==null||resource.resources.some(x=>x.requiredHours!==null||x.gapHours!==null))throw Error("SUPPORT_RESOURCE_PLAN_INVALID");
  const bandKeys={"small-staff-check":"smallStaffCheck","general-check":"generalCheck","unavailable":"staffingUnavailable","overseas-context":"overseasContext"};const bandKey=bandKeys[ready.staffing.band];if(!bandKey)throw Error("INVALID_STAFFING_BAND");readinessCoverage[bandKey]++;
  const questionSeen=new Set();
  for(const t of plan.tasks){
   const qrefs=(t.questionChecks??[]).map(q=>({id:q.id,year:q.year,domain:q.domain,supportRoute:q.office}));
   const old=byTask.get(t.id);
   if(old&&JSON.stringify(old.questionRefs)!==JSON.stringify(qrefs))throw Error("ACTION_QUESTION_MAPPING_MISMATCH "+t.id);
   byTask.set(t.id,{schools:(old?.schools??0)+1,questionRefs:qrefs});
   for(const q of t.questionChecks??[]){
    if(questionSeen.has(q.id))throw Error("DUPLICATE_CHILD_QUESTION "+q.id);questionSeen.add(q.id);
    const oldq=byQuestion.get(q.id)??{id:q.id,year:q.year,domain:q.domain,plannedSchools:0,unmeasuredSchools:0};
    oldq.plannedSchools++;if(q.schoolMeasurement.status==="not-connected")oldq.unmeasuredSchools++;
    byQuestion.set(q.id,oldq);
   }
  }
 }
 snapshotUpperParagraph(structureCoverage.snapshotScope,seen.size);
 buildDeliberationCoverageEntries({schools:seen.size,deliberationCoverage});
 return {schema:"beagu.bottom-up-action-summary.v1",schools:seen.size,adminWorkCoverage,officialProtectionCoverage,scope:"학교별 제안·확인 과제 수, 실제 문제·민원·지원 요청 발생 건수가 아님",recordUnconfirmed,recentUnconfirmed,questionEvidenceUnavailable,structureCoverage,readinessCoverage,fiscalCoverage,rationaleCoverage,deliberationCoverage,protectedSupportCoverage,priorityPlanning:{protocolSchools:seen.size,unassessedSchools:seen.size,assessedSchools:0,actualUrgentSchools:null,actualSupportGapSchools:null,scope:"학교별 조건부 대응계획의 연결 범위; 실제 긴급 사건 및 지원 공백 집계 아님"},resourcePlanning:{plannedSchools:seen.size,allocationPlanSchools:seen.size,measuredSchools:0,estimatedHours:null,estimatedBudget:null,status:"unmeasured",scope:"하위 학교의 자원 산정 계획만 집계; 실측 지원시간·확정 예산·필요 인력 합계 아님"},questionCoverage:[...byQuestion.values()].sort((a,b)=>a.id.localeCompare(b.id)),actionGroups:[...byTask].sort((a,b)=>b[1].schools-a[1].schools||a[0].localeCompare(b[0])).map(([id,g])=>({id,title:taskLabels[id],...g}))};
}


// Every report section has explicit paragraph-level provenance. Unknown sections fail closed.
// Data snapshot identifiers are retained separately from human-readable citation links.
export function attachNumericProvenance(report,inputs){
 const {directory,history,basics,research,regional,historical,cert,percentiles}=inputs;
 const item=(label,url,dataset,version,method,limit)=>{if(![label,url,dataset,version,method,limit].every(v=>typeof v==="string"&&v.trim()&&!/^(?:undefined|null)$/i.test(v.trim())))throw Error("NUMERIC_SOURCE_METADATA_MISSING "+dataset);return {label,url,dataset,version,method,limit}};
 const catalog={
  D:item("배구지수 공개 학교 명부","https://baeguindex.com/search.html","data/public-compare-school-directory-v1.json",directory.generated_at,"고유 학교코드로 학교명·지역·관할 표기·설립유형 연결; 현재 명부 분모","외부 법정 관할과 최신 개폐교 검증은 별도 필요."),
  B:item("학교알리미 2026 학교 공시자료","https://www.schoolinfo.go.kr/","data/public-school-basics-2026-v1.json",basics.version+" / 공시연도 "+basics.source_year,"학교코드별 학생 수 및 공시 초등 정교사1·2급·준교사 수, 2급 정교사 수; 60명 이하·600명 이상 등은 자체 분석 구간","원본 공시의 개별 갱신일은 이 스냅샷에 없음; 결측은 0이 아님."),
  OD1:item("학교알리미 공개용데이터 항목 목록","https://www.schoolinfo.go.kr/ng/go/pnnggo_a01_l2.do","공개용데이터 목록: 학년별·학급별 학생수 / 직위별 교원 현황 / 직원 현황","2026-12-12 목록 재확인; 개별 원본 자료판·공시차수 미확보","공식 목록에서 제공 항목 존재 확인; 실제 학교별 원본·기준일·분자·분모 미확보.","목록 확인은 원자료 다운로드·학교별 측정·공개 승인 완료가 아님."),
  OD2:item("교육부 학교알리미 학교기본정보·학년별학급별 학생수","https://www.data.go.kr/data/15106331/fileData.do","교육부 공공데이터포털 데이터셋 15106331","자료명 20230531 / 수정일 2025-05-30 / 2026-12-12 메타 재확인","포털은 학교알리미 공개용데이터 경로를 안내; 학교급코드·학급 및 학생 수 관련 설명 확인. 원본 값·학교코드·기준일·유효 분모 미확보.","2026 자료 자체를 제공하는 것으로 간주하지 않음. 학교별 학급수 및 실제 인력·업무량은 미연결."),
  OD3:item("교육부·한국교육개발원 교육기본통계조사 지침","https://www.jne.go.kr/upload/open/na/bbs_297/ntt_5112122/doc_1bdf4b07-e57f-4df0-a3e2-c64087d3f78b1711a4272b96221.pdf#page=18","2024년 상반기 유·초·중등 교육기본통계조사 지침서, 주요 조사 기준","CRM 2024-21 / 2024-04-01 기준 / 2026-12-12 공개 PDF 텍스트 확인","학교 조사 단위와 공식 학교 수 산정 범위 구분; 해당 지침상 본교·분교 별도 조사, 폐교와 분교장 학교 수 산정 제외. 분자·분모 해당 없음.","2024년 정의의 참고이며 2026년 최신 원문 및 학교별 실제 소속·값 검증 아님. PDF 화면 확인 도구 실패."),
  OD4:item("경상남도교육청 교육기본통계조사 지침 공지","https://www.gne.go.kr/statistics/user/bbs/BD_selectBbs.do?q_bbsDocNo=20260323135558858&q_bbsSn=1075","2026년 상반기 유초중등 교육기본통계조사 지침서(유, 초, 중)","2026-03-23 게시 / 초등학교 첨부 파일명 260327","최신 지침 확보 경로 확인; 첨부 본문과 학교별 원자료 미확보. 분자·분모 해당 없음.","공지 확인은 첨부 지침 원문 확인이 아니며 이전 정의와 동등성을 확정하지 않음."),
  OD5:item("전북특별자치도교육청 하반기 교육통계 지침 공지","https://www.jbe.go.kr/office/board/view.jbe?boardId=BBS_0000191&categoryCode1=Q&categoryCode2=Q_01&dataSid=1179506&menuCd=DOM_000000716003000000","2026년 하반기 교육기본통계조사 지침서","2026-09-18 게시","초등학교용 하반기 지침 첨부 존재 확인; 본문과 실제 조사 기준일 미확보. 분자·분모 해당 없음.","상·하반기의 조사 항목·기준일 동등성 검토 필요. 학교별 값이나 소속 확정 근거가 아님."),
  OD6:item("교육부·한국교육학술정보원 초·중등학교 정보공시 시스템 매뉴얼","https://www.goe.go.kr/resource/goe/na/bbs_2675/2026/03/e8ef6751-4ca8-4557-a6ad-081f84fa814c.pdf","2026년 정보공시 시스템 매뉴얼, 인쇄면 7 및 21~23, 86, 11-가-2","2026년판 / 2026-12-12 텍스트 확인 / 화면 검증 실패","공시 기준일 휴·폐교 제외; 교원 예방교육 지표 산식은 2026 공시판에서 교육 횟수까지 분모 반영. 분교 통합 시 동일 범위 교원 수 적용. 공시판과 실시 학년도 구분. 인쇄면 86: 마감 후 정정대장 등록과 승인 완료 뒤 자동 반영 및 공개 홈페이지 확인 절차. 학교별 정정 상태·최신 자료판·분자·분모 미확보.","공공누리 출처표시·상업금지·변경금지 표시 문서의 사실적 조사정의만 참고; 원문 재수록 없음. 실제 학교별 참여·효과·운영상태 및 수치 미확인."),
  H:item("배구지수 2023~2025 공개 조사기록","https://baeguindex.com/research.html","data/public-2023-2025-school-records-v2.json",history.dataVersion,"연도별 확인된 학교코드의 고유 집합; 기록 보유율=기록 보유 학교 수/현재 명부 학교 수×100","교원 응답률·당시 전체 참여율·개별 문항 공개와 다름."),
  C:item("배구지수 2026 공개 참여 인증","https://baeguindex.com/survey.html","public_valid_school_participation_v1",cert.revision,"공개 인증 schoolIds 고유 집합; 2026년 공개 기록의 학교코드 확인","인증 목록은 교직문화 점수나 응답 건수가 아님. 이 인증 객체에는 자체 갱신시각 없음; 발행 전 revision·철회 확인 필요."),
  P:item("배구지수 2023~2025 공개 승인 백분위","https://baeguindex.com/research.html","data/public-lv0-percentiles-v1.2.json",percentiles.data_version+" / "+percentiles.updated,"기존 공개 승인값 존재 연도 확인 및 공개 승인된 연도별 기존 학교 백분위의 중앙값; 개별 백분위 재표시는 하지 않음. 대상 학교 제외. 학교는 같은 시도·설립유형·학생/교원 수 구간 및 연도별 10개교 이상. 지원청은 유사 구조의 다른 5곳 이상 및 학교 10개교 이상.","백분위 재산출 또는 대상 학교 추정값이 아님; 2023·2024 기존 검증값, 2025 8영역 종합평균 1,458개교 경험적 순위. 연도별 집단이 달라 직접 변화 해석 금지. 승인된 값은 동일 학교코드·연도의 공개 조사기록과 일치해야 함; 불일치 시 생성 중단. 이는 최신 철회 동기화 또는 결합 재식별 검증의 완료를 뜻하지 않음."),
  R:item("배구지수 지역별 공개 교직문화 연구","https://baeguindex.com/survey.html","data/regional-culture-stories-v1.json",regional.asOf,"각 지역 연구 항목의 공개 evidence 및 조사연도; 학교별 응답 비율을 학교마다 같은 비중으로 평균","비교 학교·질문·집계대상이 연도별로 다름. 해당 학교 실측이 아님. 일부 과거 연도 분모는 원자료 요약에 미제공."),
  RB:item("배구지수 지역별 공시·과거 승인자료 분석","https://baeguindex.com/survey.html","data/regional-culture-stories-v1.json / profileStories",regional.profileAsOf,"학교알리미 공시 기반 학교 규모·교원 구성 및 별도 과거 승인 집계는 각 항목의 evidence 기준","9·4 관련 평균은 전체 교원 참여율이 아님. 원본 공개 요약의 범위와 한계를 유지."),
  X:item("배구지수 2025 문항·학교만족도 교차분석","https://baeguindex.com/research.html","data/history-participation-v12802.json / research",historical.asOf+" / 조사 "+historical.research.year,"비교 집단별 만족도 4~5점 건수/해당 문항과 만족도에 응답한 유효 건수×100. 원자료 범위 "+historical.research.sourceRows+"행; 문항별 분모는 본문에 표시.","학교 내 군집·동일인 반복·혼란변수 미보정. 연관성이지 인과나 개별 학교 실측이 아님."),
  T:item("배구지수 공개 횡단·학교쌍 연구","https://baeguindex.com/survey.html#tc-history-archive","data/research-stories-v1.json",research.asOf,"항목별 분석 ID·기간·표본·산식·한계는 해당 연구 본문에 표시","잠정 연구는 독립 재현·학교코드 연결 등 원래 한계를 보존."),
  N:item("배구지수 과거 제출행 집계","https://baeguindex.com/research.html","data/history-participation-v12802.json / baseline",historical.asOf,"타임스탬프 있는 제출 행 재집계",historical.submissionScope),
  A:item("배구지수 학교 개선 실행대장","https://baeguindex.com/culture-reports.html","scripts/build-institution-reports.mjs / beagu.school-action-register.v1","2027 연구개발안","공개 구조·기록에 따라 학교별 제안 과제를 분류; 고유 학교코드별 중복 없는 상향 합산","지원 요청 실측이나 실제 위험 발생 건수가 아니라 확인·개선 제안 수. 기초선 미측정."),
  E:item("배구지수 2027 개선 제안","https://baeguindex.com/methodology.html","보고서 편집·실행계획","2027학년도 계획안","30/90/365일, 과제 수, 월별 일정 등은 제안된 목표·운영 기준; 실측치가 아님. 유효 응답 1건 이상은 기존 레벨·허용 항목 내 공개 대상(2026-12-10 공개 정책 정정); 교원 수 또는 단일 응답만으로 신규 학교 전체 제외 금지","검증된 효과 크기나 확정 예산으로 해석하지 않음."),
  G:item("전남광주통합특별시교육청 조직 및 조례","https://www.law.go.kr/ordinInfoP.do?ordinSeq=2176285","공식 행정기구 설치 조례 및 조직도","2026-10-01 시행 조례","과거 17개 비교지역과 법정 교육청의 범위 구분","현재 개별 학교 관할은 별도 확인."),
  K:item("경기도교육청 양주·하남교육지원청 개청 계획","https://www.goe.go.kr/goe/na/ntt/selectNttInfo.do?mi=10102&nttSn=2379492&searchAt1=&searchValue1=","경기도교육청 발표","2026-10-29","2027년 개청 계획을 인용","실제 개청·관할 변경 완료를 의미하지 않음.")
 };
 for(const [id,x] of Object.entries({...fiscalSources,...projectRationaleSources,...deliberationSources}))catalog[id]=item(x.label,x.url,x.dataset,x.version,x.method,x.limit);
 for(const [i,x] of improvementSources.entries())catalog["M"+(i+1)]=item(x.label,x.url,"외부 연구·조직개선 방법론","해당 원문 발행정보 참조","개선 확인 질문·실행대장·평가 구조 참고","대상 학교의 실측값 또는 외부 효과크기 전용 아님.");
 catalog.M3=item(improvementSources[2].label,improvementSources[2].url,"HSE Management Standards, Step 4","발행일 미제공 / 2026-12-09 원문 확인","방법론 지침: 우선순위, 담당, 자원, 현실적 시한과 평가·환류. 조사 표본·효과크기 해당 없음.","영국 직무 스트레스 관리 지침이며 국내 학교의 실측 또는 법정 기준 아님.");
 catalog.M8=item(improvementSources[7].label,improvementSources[7].url,"OECD Responsive School Systems, Chapter 3 — Co-operation and resource sharing between independent schools","2018 발행 / 2026-12-10 원문 확인","국제 비교 정책 검토·국가 사례 종합; 학교 간 자발적 자원 공유, 거리·신뢰·제도적 장애 확인. 이 문단의 개별 조사 표본·분자·분모·효과 추정치 미제공; 수치 전재 없음.","한국 개별 학교의 지원 필요, 법정 권한 또는 효과 실측이 아님. 교원 수 보호 구간은 배구지수 자체 기준이며 소규모 농촌학교 정의와 동일하지 않음.");
 catalog.M9=item(improvementSources[8].label,improvementSources[8].url,"초·중등교육법 제20조의2 및 제35조","법률 제21580호 / 2026-10-29 시행본 / 2026-12-09 확인","법령 원문: 긴급 안전 상황의 방어·보호, 보고 및 교육감 지원, 학교민원 대응의 근거. 조사 표본·분자·분모 해당 없음.","구체적 조치의 적법성은 해당 사안과 최신 법령·하위 지침 확인 필요. 보고서가 사건 발생·위법 여부를 판단하지 않으며 재외학교에 국내 절차를 일률 적용하지 않음.");
 for(const row of Object.values(officialProtectionRoutes))catalog[row.id]=item(row.label,row.url,row.referenceKind==="regulatory-reference"?"국가법령정보센터 자치법규 시행본":row.referenceKind==="historical-service-reference"?"기존 교육청 안내 기록":row.referenceKind==="policy-plan-reference"?"교육청 시행계획 공지":"공식 교육청 지원사업·신청 안내",row.version,row.referenceKind==="regulatory-reference"?"해당 시행본 조문에 명시된 기능 확인; 최신 현행성 별도 확인; 조사 표본·분자·분모 해당 없음.":row.referenceKind==="historical-service-reference"?"기존 공식 안내 검색 발췌; 현재 운영·관할 미확인; 조사 표본·분자·분모 해당 없음.":row.referenceKind==="policy-plan-reference"?"공식 공지 검색 발췌; 첨부 및 직접 페이지 미확인; 조사 표본·분자·분모 해당 없음.":"공식 페이지의 지원 종류 및 신청 안내 확인; 지역명 기준 연결; 조사 표본·분자·분모 해당 없음.","학교별 수혜·예산·실측 성과 및 2027년 지속 운영 미확인. 법적 판정 또는 신청 자격 확정 아님.");
 catalog.AWM1=item(adminBalanceSource.label,adminBalanceSource.url,"IHI 질 개선 측정 방법론",adminBalanceSource.version,adminBalanceSource.method,adminBalanceSource.limit);
 for(const [id,x] of Object.entries(adminReviewSources))catalog[id]=item(x.label,x.url,id==="AWM2"?"TALIS 국제 교사 조사 연구":id==="AWM4"?"잉글랜드 학교 업무경감 평가 지침":id==="AWM15"?"OECD 정책평가 시점 방법론":id==="AWM14"?"경기도교육청 공식 교육규제 등록 목록":["AWM7","AWM8","AWM13"].includes(id)?"경기도교육청 공식 정책 게시문":id==="AWM9"?"OECD 사후 규제검토 정책 지침":id==="AWM10"?"OECD 행정 간소화 실무 원칙":["AWM11","AWM12"].includes(id)?"경기도교육청 공식 정책 PDF":"정부 평가 방법론",x.version,x.method,x.limit);
 for(const x of Object.values(adminWorkSources))catalog[x.id]=item(x.label,x.url,["AW24","AW25"].includes(x.id)?"공식 의회 제출 업무보고 PDF":adminSeoulResourceRefs.includes(x.id)?"공식 의회 회의록":adminBusanResourceRefs.includes(x.id)?"공식 기관 현황·업무분장":"공식 정책 발표·공지",x.version,["AW24","AW25"].includes(x.id)?"기관 자체 업무보고의 예산표 및 협의체 운영 설명을 참고한 맥락 근거. AW24는 PDF 텍스트만 확인, AW25는 페이지 이미지까지 확인. 표의 금액 및 비율 전재 없이 예산 단계와 환류 경로만 제안. 조사 표본·학교별 분모·가용시간 미제공.":adminSeoulResourceRefs.includes(x.id)?"공식 회의록의 업무보고·감사 질의응답·예산안 설명을 대조한 맥락 근거. 조사 표본·원집계 분자·분모·가용시간 미제공 또는 해당 없음. 수치 전재 없이 확인 과제만 제안.":adminBusanResourceRefs.includes(x.id)?"공식 기관 공시의 전체 조직·학교급 범위와 역할 안내를 구분한 지역 사례. 지원업무별 실측 분자·분모 및 가용시간 미제공; 수치 전재·개인정보·명단 기반 인원 추정 금지.":"공식 HTML 공지 본문 또는 명시된 공식 검색 발췌에 따른 정책·업무 방향 확인; 직접 열람 미확인 여부는 자료판과 한계에 명시. 조사 표본·분자·분모 해당 없음. Q11/Q15는 배구지수의 제안 연결이며 정책 자체의 측정 문항 아님.",x.limit);
 const empirical=["D","B","H","C"];
 const refs=(ids,kind,method)=>({sourceRefs:[...new Set(ids)],kind,method});
 const coverage=()=>refs(empirical,"observed-aggregate","현재 명부 학교 수, 고유 조사기록, 공시 확인 학교 수의 분모를 구분. 각 연도·전체 집합 별도 계산.");
 const peer=()=>refs([...empirical,"P"],"reference-comparison","대상 제외 유사 집단. 자체 측정이 아니며 중앙값과 표본은 연도별로 표시.");
 const region=(p)=>refs(p.includes("학교 규모·교원 구성은")?["RB","B","D"]:["R"],"regional-reference","해당 지역 공개 연구 요약의 항목별 근거·표본과 연도. 다른 학교의 실측을 이 학교에 귀속하지 않음.");
 const evidence=(p)=>p.includes("방법:")?refs(["T"],"research-reference","해당 분석 ID·기간·표본·산식에 따른 원문 요약."):refs(["X"],"research-reference","2025년 해당 문항 비교의 유효 건수 중 만족도 4~5점 비율.");
 const propose=(ids=["E"])=>refs(ids,"proposal","실행 목표·확인 기준·권고이며 실측 결과가 아님.");
 const fixed={
  "행정업무 경감과 부담 전가 점검":p=>{const e=(report.level==='school'?adminSchoolEntries(report.improvementPlan.adminWorkPlan):adminUpperEntries(report.bottomUpActionSummary)).find(x=>x.text===p);if(!e)throw Error('ADMIN_WORK_PROVENANCE_MISSING');return refs(e.sourceRefs,e.kind,e.kind==='derived-proposal-count'?'고유 학교코드별 정책 근거 또는 측정계획 연결 수; 분모 해당 보고서 하위 학교 전체; 지원 수혜 아님.':'공식 정책 참고 또는 제안 측정 산식; 학교 실측 미제공.');},
  "교육활동 보호 공식 지원 확인 경로":p=>{const e=(report.level==="school"?officialProtectionSchoolEntries(report.improvementPlan):officialProtectionUpperEntries(report.bottomUpActionSummary)).find(x=>x.text===p);if(!e)throw Error("OFFICIAL_PROTECTION_PROVENANCE_MISSING");return refs(e.sourceRefs,e.kind,e.kind==="derived-proposal-count"?"하위 고유 학교코드별 안내 연결 여부 집계; 동일 학교 중복 없음; 실제 수혜 분모 아님.":"공식 안내 확인 또는 실행·측정 제안; 학교별 실측 및 자격 확정 아님.");},
  "상향식 숙의민주적 교직문화 — 연구 근거와 실행":p=>{const x=report.deliberativePlan?.entries.find(e=>e.text===p);if(!x||!x.sourceRefs?.length)throw Error("DELIBERATION_PROVENANCE_MISSING");return refs(x.sourceRefs,x.kind,x.kind==="research-reference"?"공개 집계의 원자료판·연도·문항/분석 ID·표본·산식·한계는 해당 문단 및 구조화 근거에 표시. 학교 실측 아님.":"숙의 과정·측정 제안; 실측값이나 법정 의결권 아님.");},
  "하위 학교 숙의 실행계획 연결 범위":p=>{const e=buildDeliberationCoverageEntries(report.bottomUpActionSummary).find(x=>x.text===p);if(!e)throw Error("DELIBERATION_COVERAGE_PROVENANCE_MISSING");return refs(e.sourceRefs,e.kind,e.method);},
  "배구지수의 연구 정당성과 공개 책임":p=>{const q=report.projectRationale?.entries.find(e=>e.text===p);if(!q||!q.sourceRefs.length)throw Error("RATIONALE_PROVENANCE_MISSING");return refs(q.sourceRefs,q.kind,"연구·법령의 적용 범위와 한계는 출처 메타데이터에 명시; 개별 학교 실측 및 배구지수 효과 검증 아님.");},
  "하위 학교 연구 근거 연결 범위":()=>refs(["D","A","E"],"derived-proposal-count","고유 학교코드별 연구·법률 검토 계획 연결 수; 실제 법률 위반 또는 효과를 측정하지 않음."),
  "2027학년도 개선 목표":()=>propose(),
  "2027학년도 실행 일정과 환류":()=>propose(),
  "2027년 배구지수와 함께 지속적으로 기록하기":()=>propose(),
  "열람 범위와 참여의 가치":()=>propose(report.level==="school"?["B","E"]:["E"]),
  "보호 기준에 맞춘 공동지원 실행안":p=>{if(!report.improvementPlan?.protectedSupport?.entries.includes(p))throw Error("PROTECTED_SUPPORT_PROVENANCE_MISSING");return propose(["B","E","P","M8"]);},
  "하위 학교의 보호형 공동지원 계획":p=>p.startsWith("고유 하위 학교")?refs(["D","B","A","E"],"derived-proposal-count","공시 교원 수와 재외 여부를 적용한 학교코드별 중복 없는 경로 수; 분모는 해당 기관의 하위 명부 학교 수. 실측 지원 수요 아님."):propose(["E","M8"]),
  "핵심 지원과제 — 하위 학교 실행계획 종합":()=>refs(["A","D","B","H","C","X"],"derived-proposal-count","학교코드별 제안 과제 수의 합산; 실제 문제/요청 건수 아님."),
  "자체 공개기록과 인력지원 확인":p=>p.startsWith("기존 공개 승인")?refs(["D","P"],"observed-availability","기존 Lv0 공개 승인 상태 및 유효한 값의 존재 연도만 확인; 개별 수치 전재 금지."):propose(["B","E"]),
  "하위 학교 기록과 대체인력 확인 범위":p=>p.startsWith("현재 명부")?refs(["D","P"],"observed-coverage","고유 학교코드별 승인값 존재 연도 및 한 해 이상 확인된 학교의 합산."):refs(["D","B","E"],"derived-proposal-count","공시 교원 수에 따른 자체 확인 구간 분류; 실제 지원 수요 아님."),
  "학교 공시 기반 구조 진단과 공개 범위":p=>p.startsWith("공시 원자료 확인 계획:")?refs(snapshotScopeRefs(report.region==="재외한국학교"),"proposal","공개 스냅샷과 공식 목록의 확인 범위; 학교별 원본·기준일·분자·분모 미확보. 국내 지침은 재외에 일률 적용하지 않음."):p.startsWith("2027년 확인 제안")?propose(["B","E"]):p.includes("백분위 파일")?refs(["P","E"],"withheld","개별 응답 분모·최신 철회 검증 미확보; 수치 재표시 보류."):refs(["B","E"],"observed-context","2026 학교알리미 학생 수/공시 교원 수 또는 2급 정교사 수/공시 교원 수×100; 재표시 기준은 자체 편집 규칙."),
  "학교 공시 근거의 확보 범위":p=>p.startsWith("공시 스냅샷 연결 범위:")?refs(["D","B","OD3","OD4","OD5","OD6"],"observed-coverage","명부와 학교알리미 공개 스냅샷을 고유 학교코드로 대조; 분모 전체 하위 명부 코드 및 국내 하위 명부 코드 각각 명시. 재외 별도. 공식 학교 수·실제 미공시 아님. OD3~OD5는 산정 단위 검증 참고 자료."):p.startsWith("지원 제안")?propose(["B","E"]):refs(["D","B","E"],"observed-coverage","고유 하위 학교코드별 산출·재표시 가능 여부를 합산. 분모는 해당 보고서 전체 학교 수."),
  "긴급성·중요도에 따른 조건부 대응":p=>propose(p.includes("현지")?["E","M3"]:["E","M3","M9"]),
  "하위 학교 우선지원 판단과 보호 환류":p=>p.startsWith("대응계획 연결")?refs(["A","D","E"],"derived-proposal-count","학교코드별 대응계획의 확인 범위; 위험학교 수 아님."):propose(["E","M3","M9"]),
  "공정한 지원 인력 배분과 재검토":()=>refs(["E","M8","DD11"],"proposal","배분 시뮬레이션 설계와 검증 조건; 실제 학교·인력풀 입력, 분자·분모·기간 및 수혜 미제공."),
  "2027년 지원시간·자원 산정 계획":()=>propose(["B","E","M8"]),
  "하위 학교 지원시간·예산 산정 및 환류":p=>p.startsWith("학교별 자원 산정 계획 연결")?refs(["A","D","B","E"],"derived-proposal-count","고유 하위 학교별 자원 산정 계획의 연결 범위. 실측 지원·예산값 아님."):propose(["A","E","M8"]),
  "공식 세부 재원 원문 확보 전 확인 경로":p=>{if(report.level==="school")return refs(report.improvementPlan.fiscalContext.pendingReference.sourceRefs,"reported-review-status","공식 원문 미확보; 예결위 심사 보도와 향후 확인 계획, 학교별 재원 아님.");const f=report.bottomUpActionSummary.fiscalCoverage;return refs(["D","A",...pendingFiscalRefsFor(f.pendingRegionalKeys)],p.startsWith("하위 학교")?"derived-proposal-count":"reported-review-status","학교 고유 코드별 확인 경로 연결 수 또는 예결위 보도; 확정액·수혜·집행 아님.");},
  "공식 지원재원 확인 범위":p=>p.startsWith("소속 지역의")?refs(report.improvementPlan.fiscalContext.regionalReference.sourceRefs,"official-proposal-reference","지역 제출안 존재 및 확인 일자; 학교별 배분·집행 아님."):p.startsWith("확인 제안")?propose(["F0","F3","E"]):refs(["F0","E"],"withheld","해당 지역/재외 지원사업의 구체 원문 및 적용 범위 미확인."),
  "공식 재원 근거와 지원 수요 연결":p=>p.startsWith("공식 제출안 참고")?refs([report.fiscalProposal.sourceRef],"official-budget-proposal","발표값 직접 전사 또는 원문 단위 환산(억원); 편성액·증액분·복합 항목 구분. 실제 지출·학교 배정·확정액 아님."):p.startsWith("상임위 심사 확인")?refs([report.fiscalProposal.reviewRef],"official-review-status","상임위 수정가결이며 최종 의결·개별 항목 확정액 아님."):p.startsWith("의결 확인")?refs([report.fiscalProposal.statusRef],report.fiscalProposal.decisionEvidenceStatus==="plenary-passed-reported"?"reported-review-status":"announced-plan",report.fiscalProposal.decisionEvidenceStatus==="plenary-passed-reported"?"본회의 통과 언론 보도; 최종 세부 의결서 및 개별 사업액 미확인.":"공개 예정 일정; 기준일이 경과해도 의결 결과로 간주하지 않음."):p.startsWith("현재 하위 학교")?refs(["D","A","F0",...fiscalRefsFor(report.bottomUpActionSummary.fiscalCoverage.regionalKeys)],"observed-coverage","학교별 공식 자료 연결 여부를 고유 코드별 합산; 실제 지원 대상 아님."):propose(["F0","F3","A","E"]),
  "학교의 기록과 진단 범위":()=>refs(empirical,"observed-context","고유 학교코드에 공시·공개 조사기록을 연결. 교원 수 범위와 기록의 의미를 구분."),
  "유사 학교 공개자료 비교":peer,
  "유사 교육지원청 공개자료 비교":peer,
  "2027년 참여와 개선 근거 확보":()=>propose(["H","C","E"]),
  "학교 여건에 맞춘 개선 점검":()=>propose(["B","E"]),
  "지역 연구에서 가져온 확인 질문":region,
  "지역 교직문화 근거":region,
  "지역의 공개 연구 특징":region,
  "전국 연구를 바탕으로 확인할 사항":evidence,
  "지원 정책의 연구 근거":evidence,
  "교육청 정책의 근거":evidence,
  "제도 개선의 전국 근거":evidence,
  "전국 교직문화 연구 결과":evidence,
  "핵심 확인 과제 — 2027년 우선 실행":()=>propose(["A","B","H","C","X"]),
  "학교별 실행·측정 대장":()=>propose(["A","E","M3","M4"]),
  "문항별 연구 근거와 학교 확인 계획":p=>p.startsWith("2025년 공개 연구")?refs(["X"],"research-reference","문항별 유효 비교집단의 만족도 4~5점 분자/분모 및 비율. 이 학교의 실측이 아님."):propose(["A","E","M6","M7"]),
  "개선안 설계의 외부 연구 근거":()=>propose(["M1","M2","M3","M4"]),
  "관할 학교의 조사기록과 규모":coverage,
  "지역의 학교와 조사기록":coverage,
  "정책 대상과 조사 범위":coverage,
  "전국 조사 기록":()=>refs([...empirical,"N"],"observed-aggregate","국내 명부 기준 기록 보유율과 재외·전체 고유 학교 수를 구분. 과거 제출행 수는 별도 기준."),
  "교육지원청 개입 우선순위":()=>refs([...empirical,"E"],"observed-context-and-proposal","기록 미확인 학교·규모 구간 집계에 근거한 확인 권고; 실제 지원 요청 아님."),
  "교육지원청 단위 지원 격차":()=>refs(["D","A"],"directory-and-proposal","명부상 관할 교육지원청 수 및 연결된 학교의 제안 과제; 실제 법정 관할은 별도 확인."),
  "17개 비교 지역별 차이와 지원 방향":coverage,
  "국책 시범사업 제안":()=>propose(),
  "국가적 실행 방향":()=>propose(),
  "2027년 행정체계와 분석 범위":()=>refs(["G","D"],"official-context","공식 조례 및 분석용 지역 구분."),
  "2027년 관할 변경 대응":()=>refs(["K"],"announced-plan","발표된 계획; 미래 시행 여부 미확정.")
 };
 const used=new Set();
 for(const s of report.sections){
  const rule=fixed[s.heading]||(/^(?:30일|90일|1년) · /.test(s.heading)?()=>propose(["A","E"]):null);
  if(!rule)throw Error("MISSING_NUMERIC_PROVENANCE_RULE "+s.heading);
  s.provenance=s.body.map(p=>{const a=rule(p);for(const id of a.sourceRefs){if(!catalog[id])throw Error("UNKNOWN_SOURCE "+id);used.add(id)}return a});
 }
 const fieldSources={sourceRevision:["D","B","H","C","P","R","RB","X","T"],...(report.level==="school"?{schoolCode:["D"],recordYears:["H","C"],"improvementPlan.schoolFacts":["B","H","C"],"improvementPlan.structureEvidence":["B","P","E"],"improvementPlan.readinessEvidence":["D","B","P","E"],"improvementPlan.supportResourcePlan":["B","E","M8"],"improvementPlan.fiscalContext":report.improvementPlan.fiscalContext.sourceRefs,"improvementPlan.priorityProtocol":report.region==="재외한국학교"?["E","M3"]:["E","M3","M9"],"improvementPlan.tasks":["A","E","B","H","C","X","M6","M7"]}:{coverage:empirical,bottomUpActionSummary:["A","D","B","H","C","P","X","E","M8","M3","M9","F0",...fiscalRefsFor(report.bottomUpActionSummary.fiscalCoverage.regionalKeys),...pendingFiscalRefsFor(report.bottomUpActionSummary.fiscalCoverage.pendingRegionalKeys)],...(report.fiscalProposal?{fiscalProposal:[...new Set([report.fiscalProposal.sourceRef,report.fiscalProposal.statusRef,...(report.fiscalProposal.reviewRef?[report.fiscalProposal.reviewRef]:[])])]}:{})})};
 if(report.level==="school")fieldSources["improvementPlan.structureEvidence.snapshotScope"]=snapshotScopeRefs(report.region==="재외한국학교");else fieldSources["bottomUpActionSummary.structureCoverage.snapshotScope"]=["D","B","OD3","OD4","OD5","OD6"];
 if(report.level==="school")fieldSources["improvementPlan.supportResourcePlan.allocationProtocol"]=["E","M8","DD11"];else fieldSources["bottomUpActionSummary.resourcePlanning"]=["D","A","E","M8","DD11"];
 if(report.projectRationale){fieldSources.projectRationale=report.projectRationale.sourceRefs; if(report.level!=="school")fieldSources["bottomUpActionSummary.rationaleCoverage"]=["D","A","E"];}
 if(report.deliberativePlan){fieldSources.deliberativePlan=report.deliberativePlan.sourceRefs;if(report.level==="school")fieldSources["improvementPlan.deliberativePlan"]=report.deliberativePlan.sourceRefs;else fieldSources["bottomUpActionSummary.deliberationCoverage"]=["D","A","E"];}
 if(report.level==="school")fieldSources["improvementPlan.officialProtectionRoute"]=report.improvementPlan.officialProtectionRoute.sourceRefs;else fieldSources["bottomUpActionSummary.officialProtectionCoverage"]=["D","A","E",...report.bottomUpActionSummary.officialProtectionCoverage.sourceIds];
 if(report.level==='school')fieldSources['improvementPlan.adminWorkPlan']=report.improvementPlan.adminWorkPlan.sourceRefs;else fieldSources['bottomUpActionSummary.adminWorkCoverage']=[...new Set([...adminUpperEntries(report.bottomUpActionSummary).flatMap(e=>e.sourceRefs)])];
 if(report.accessPlan)fieldSources.accessPlan=report.accessPlan.sourceRefs;
 if(report.level==="school")fieldSources["improvementPlan.protectedSupport"]=["B","E","P","M8"];else fieldSources["bottomUpActionSummary.protectedSupportCoverage"]=["D","B","A","E"];
 for(const ids of Object.values(fieldSources))for(const id of ids)used.add(id);
 report.numericProvenance={schema:"beagu.numeric-provenance.v1",fieldSources,catalog:Object.fromEntries([...used].sort().map(id=>[id,catalog[id]])),policy:"본문의 문단별 출처 ID와 아래 원자료·버전·산식·한계를 함께 읽어야 합니다. 제안 일정/목표와 실측 수치를 구분합니다."};
 return report;
}


 // Public view contract. This is not an authorization service. Never accept a client level
 // as authorization; no gated payload, endpoint, token or private PDF is stored here.
// Public staffing is a screening signal only, never an authorization or a respondent denominator.
 export function schoolDiagnosisProtection(certifiedTeachers){
  const valid=Number.isSafeInteger(certifiedTeachers)&&certifiedTeachers>0;
  const staffScreeningBand=!valid?"unknown":certifiedTeachers<=10?"small-staff":"general";
  const status="withheld-server-verification-required";
  const explanation=(staffScreeningBand==="small-staff"?"공시 교원 10명 이하: 재식별 위험과 공동지원 조건을 추가 점검합니다. ":staffScreeningBand==="unknown"?"공시 교원 수 미확인: 인력 현황과 재식별 위험을 추가 점검합니다. ":"공시 교원 일반 구간: 실제 응답 범위와 재식별 위험을 별도 점검합니다. ")+"현재 새 진단·심층 보고서 및 제한 PDF는 모든 학교에서 서버 권한·문항별 공개 승인·응답 분모·재식별·최신 철회 검증 및 구현 전 보류합니다. 유효 응답 1건 이상은 기존 레벨·허용 항목의 공개 대상이며, 교원 수 또는 단일 응답만으로 기존 학교 전체를 비공개 처리하지 않습니다.";
  return {schema:"beagu.school-diagnosis-protection.v1",staffCountSource:"B",ruleSource:"E",screeningThreshold:10,staffScreeningBand,schoolwideExclusionByStaffCount:false,schoolwideExclusionBySingleResponse:false,existingPublicEligibility:"valid-response-at-least-one-subject-to-existing-policy",staffCountStatus:valid?"public-certified-count":"unknown",status,individualDiagnosisAllowed:false,restrictedPdfAllowed:false,respondentDenominator:null,currentStaffVerified:false,serverAuthorizationVerified:false,withdrawalVerified:false,explanation};
 }

 // No school survey data is accepted here; context determines a proposed support route only.
 export function buildProtectedSupportPlan(schoolCode,region,staff,peerKind){
  if(!/^[A-Z0-9]{7}$/.test(schoolCode)||!["group-comparison","insufficient","unavailable"].includes(peerKind))throw Error("PROTECTED_SUPPORT_CONTEXT_INVALID");
  const band=schoolDiagnosisProtection(staff).staffScreeningBand;
  const route=region==="재외한국학교"?"overseas-local":band==="small-staff"?"small-staff":band==="unknown"?"verify-staff":"general";
  const peerNote=peerKind==="group-comparison"?"기존 동일 조건 유사집단 공개 비교만 참고합니다. 대상 학교의 점수로 환산하거나 개인의 응답을 추정하지 않습니다.":"충분한 동일 조건 비교집단이 없어 수치 비교를 보류합니다. 지역·전국 소규모 집계도 별도로 승인되고 보호 기준을 충족할 때만 연결하며 임의로 범위를 넓히지 않습니다.";
  const routeText={
   "small-staff":"공시 교원 10명 이하 점검 구간: 익명이라도 직무·학년·응답 조합으로 개인을 알아볼 위험을 점검합니다. 새 진단 보고서는 공통 검증 전 보류하며 기존 공개 자격과 구분합니다. 학교장과 교직원은 개별 응답을 모으기보다 업무 절차·대체 가능 인력·공동 지원의 실행 조건을 협의합니다.",
   "verify-staff":"공시 교원 수 미확인: 최신 학교 공시와 실제 인력 확인이 선행됩니다. 새 진단 보고서는 공통 검증 전 보류하며 교원 수 미확인 자체를 기존 공개 제외 사유로 삼지 않습니다. 대체인력·공동 지원의 절차를 검토합니다.",
   "general":"공시 교원 수와 무관하게 새 진단 보고서는 문항별 공개 승인·재식별 위험·권한·철회를 검증하기 전 보류합니다. 학교 내부 지원 절차를 확인합니다.",
   "overseas-local":"재외한국학교: 현지 제도와 운영주체를 먼저 확인하며 국내 교육지원청 지원체계를 가정하지 않습니다. 학교별 진단은 보호 기준과 현지 규정의 별도 확인 전 보류합니다."
  }[route];
  const receiver=route==="overseas-local"?"현지 운영주체와 적법한 지원기관":"관할 명부상 지원기관";
  const steps=[
   {day:30,owner:"학교장과 교직원 협의체",text:"30일: "+routeText+" 참여·불참을 자유롭게 선택하고 개인별 응답이나 소수 직무별 결과를 보고하지 않습니다.",observed:null},
   {day:90,owner:receiver,text:"90일: "+receiver+"에 학교 간 자발적 공동 행정·대체 지원 가능 여부를 문의합니다. 이동시간·업무 인계·실제 가용 자원·학교 동의와 추가 업무 부담을 확인한 뒤 시범 지원 여부를 결정합니다.",observed:null},
   {day:365,owner:"학교와 지원기관",text:"365일: 지원 요청에 대한 답변과 실제 서비스 제공을 구별하고, 추가 업무가 발생하거나 학교 자율성이 줄어드는 경우 공동지원 방식을 재검토합니다. 개인별 응답이나 소수 사례를 공개하지 않습니다.",observed:null}
  ];
  const metrics=[
   {id:"support-hours-delivered",numerator:"동일 기간 실제 제공이 확인된 공동지원 시간",denominator:"동일 기간 학교와 지원기관이 합의한 지원 예정 시간",value:null,observedNumerator:null,observedDenominator:null},
   {id:"reply-with-reason",numerator:"처리 결과·사유·재검토 경로가 안내된 유효 지원 요청",denominator:"처리기한이 도래한 중복 제외 유효 지원 요청",value:null,observedNumerator:null,observedDenominator:null}
  ];
  const entries=[peerNote,...steps.map(s=>s.text),...metrics.map(m=>"측정 제안 "+m.id+": 분자 — "+m.numerator+" / 분모 — "+m.denominator+". 실측 미제공; 분모가 없거나 보호 조건을 충족하지 못하면 비율은 보류합니다.")];
  return {schema:"beagu.protected-support-plan.v1",schoolCode,route,peerKind,scope:"proposal-unmeasured",actualNeed:null,actualService:null,individualSurveyIncluded:false,steps,metrics,entries,sourceRefs:["B","E","P","M8"]};
 }
 export function assertProtectedSupportPlan(plan,schoolCode,region,staff,peerKind){
  if(JSON.stringify(plan)!==JSON.stringify(buildProtectedSupportPlan(schoolCode,region,staff,peerKind)))throw Error("PROTECTED_SUPPORT_PLAN_INVALID");
 }

 export function buildReportAccessPlan(level,schoolCode=null,certifiedTeachers=null){
  const school=level==="school";
  if(!["school","office","province","ministry","national"].includes(level))throw Error("REPORT_ACCESS_UNKNOWN_INSTITUTION");
  if(school?typeof schoolCode!=="string"||!/^[A-Z0-9]{7}$/.test(schoolCode):schoolCode!==null)throw Error("REPORT_ACCESS_INVALID_TARGET");
  const navigation=school?{kind:"existing-school-reader",url:"https://baeguindex.com/school-report.html?school_id="+schoolCode,label:"우리 학교 조사기록 확인하기",authorization:"destination-server-policy",guaranteesAvailability:false}:{kind:"public-school-search",url:"https://baeguindex.com/search.html",label:"소속 학교 찾기",authorization:"destination-server-policy",guaranteesAvailability:false};
  const protection=school?schoolDiagnosisProtection(certifiedTeachers):null;
  const entries=[
   "보고서의 목적은 실제 교직문화 개선, 배구지수에 대한 이해 확대, 자발적 조사 참여의 효용 전달입니다. 발행자는 참여 확대에 이해관계가 있으므로 홍보 성과와 실제 개선 효과는 독립적으로 구분하여 평가합니다.",
   "Lv0 공개용 — 현재 열람하는 완결된 개선 보고서입니다. 학교 공시·공개 연구·검증된 비교집단과 실행 제안을 제공하며, 보호 자료나 미승인 학교별 문항값은 포함하지 않습니다. 참여하지 않아도 공개 개선안을 이용할 수 있습니다.",
   school?"Lv1 학교 진단형 — 학교별 문항의 승인된 충분표본·현재 권한·철회 여부가 확인된 범위에서만 자체 조사 진단을 제공하는 계획입니다. 현재 이 보고서에서는 미구현·보류 상태입니다.":"Lv1 기관 진단형 — 관할 범위에서 승인된 안전한 집계의 진단을 제공하는 계획입니다. 하위 학교의 인증 제한 수치를 모아 공개하지 않습니다. 현재 미구현·보류 상태입니다.",
   school?"Lv2 심층 개선형 — 허용된 학교별 진단·연도별 비교·개선 우선순위·맞춤 활용을 제공하는 계획입니다. 측정동등성·분모·현재 권한 검증 전 변화나 개선 효과를 단정하지 않습니다. 현재 미구현·보류 상태입니다.":"Lv2 기관 심층형 — 안전한 구조화 집계·지원 격차·정책 환류 및 검증된 변화 비교를 제공하는 계획입니다. 개별 학교나 교직원의 보호 정보를 노출하지 않습니다. 현재 미구현·보류 상태입니다.",
   "참여의 효용 — 기록이 보강되면 공개 승인·충분표본·측정 타당성 등 조건을 충족하는 범위에서 더 구체적인 확인 질문과 개선안을 만들 수 있습니다. 조사 참여는 점수 상승, 열람 승급, 충분표본 또는 효과를 보장하지 않습니다. 수치가 없으면 미측정·보류로 남기며 불참에 불이익을 주지 않습니다.",
   school?"기존 학교별 조사기록 화면에서 현재 서버가 허용한 자료만 별도로 확인할 수 있습니다. 이동은 인증·열람 권한 부여나 자료 존재의 보장이 아니며, 미확인 자료는 보류합니다.":"소속 학교 찾기에서 개별 학교의 기존 조사기록을 별도로 확인할 수 있습니다. 상위기관 보고서의 보호 자료 합산이나 권한 부여는 하지 않습니다.",
   ...(school?[protection.explanation+" 공시 교원 수는 실제 응답자 수나 현재 근무 인원이 아니며, 이 구간은 자체 지원·위험 점검 기준이지 법정 기준이나 새 일괄 비공개 기준이 아닙니다. 충분한 표본과 재식별 방지 조건이 검증된 비교집단만 참고하며 미확인 수치는 추정하지 않습니다."]:["학교별 보호 진단 수치는 상위기관 보고서의 입력으로 사용하지 않습니다. 공개 승인 및 재식별 방지 기준을 별도로 충족한 집계만 참고합니다."]),
   "현재 PDF는 공개용 보고서만 저장합니다. 인증 진단형·심층형 PDF는 서버 권한 및 개인정보·철회 보호 검증과 기능 구현 전 제공하지 않습니다."
  ];
  return {schema:"beagu.report-access-plan.v1",institutionScope:level,publicationScope:"public-lv0",currentView:"lv0",status:"public-view-only",restrictedDataIncluded:false,serverAuthorizationImplemented:false,restrictedPayload:null,navigation,schoolProtection:protection,levels:[
   {id:"lv0",status:"available-in-candidate",pdf:true},
   {id:"lv1",status:"withheld-not-implemented",pdf:false},
   {id:"lv2",status:"withheld-not-implemented",pdf:false}
  ],sourceRefs:school?["B","E"]:["E"],entries};
 }
 export function assertPublicReportAccess(report){
  if(report.level==="school"&&report.key!=="school/"+report.schoolCode)throw Error("REPORT_ACCESS_TARGET_MISMATCH");
  const expected=buildReportAccessPlan(report.level,report.level==="school"?report.schoolCode:null,report.level==="school"?report.improvementPlan?.schoolFacts?.certifiedTeachers:null);
  // Exact public contract: reject additional properties as well as modified status/scope.
  if(JSON.stringify(report.accessPlan)!==JSON.stringify(expected))throw Error("REPORT_PUBLIC_ACCESS_CONTRACT_INVALID");
  const s=report.sections.filter(s=>s.heading==="열람 범위와 참여의 가치");
  if(s.length!==1||JSON.stringify(s[0].body)!==JSON.stringify(expected.entries))throw Error("REPORT_PUBLIC_ACCESS_TEXT_MISMATCH");
 }

const publicReportPdfExport=Object.freeze({schema:"beagu.report-pdf-export.v1",scope:"public-lv0",mode:"browser-print-save",staticPdfUrl:null,includesSources:true,restrictedExport:"not-implemented"});

export function buildReports(directory,history,basics,research,regional,historical,cert,asOf,percentiles){
 const years=[2023,2024,2025,2026],regions=["서울","부산","대구","인천","광주","대전","울산","세종","경기","강원","충북","충남","전북","전남","경북","경남","제주"],regionNames={"서울":"서울특별시교육청","부산":"부산광역시교육청","대구":"대구광역시교육청","인천":"인천광역시교육청","광주":"전남광주통합특별시교육청 광주권","대전":"대전광역시교육청","울산":"울산광역시교육청","세종":"세종특별자치시교육청","경기":"경기도교육청","강원":"강원특별자치도교육청","충북":"충청북도교육청","충남":"충청남도교육청","전북":"전북특별자치도교육청","전남":"전남광주통합특별시교육청 전남권","경북":"경상북도교육청","경남":"경상남도교육청","제주":"제주특별자치도교육청"};
 const must=(b,e)=>{if(!b)throw Error(e)},ids=a=>Array.isArray(a)&&a.every(x=>typeof x==="string"&&/^[A-Z0-9]{7}$/.test(x))&&new Set(a).size===a.length;
 must(directory?.schema_version===2&&directory.source==="public.schools"&&directory.count===directory.rows?.length&&new Set(directory.rows.map(x=>x[0])).size===directory.count,"DIRECTORY_INVALID");
 must(cert?.year===2026&&cert.scope==="public_valid_school_participation_v1"&&cert.status==="complete"&&/^[a-f0-9]{32}$/.test(cert.revision)&&ids(cert.schoolIds)&&cert.schoolIds.length>0,"PUBLIC_2026_CERTIFICATE_INVALID");
 must([2023,2024,2025].every(y=>ids(history.schoolIdsByYear[y])),"HISTORY_INVALID");
 must(basics.source_year===2026&&basics.columns.join(",")==="school_id,student_count,certified_teacher_total,certified_male_count,second_grade_count","BASICS_INVALID");
 must(research.scope==="public_teacher_research_stories_v1"&&regional.scope==="regional_public_stories_v2"&&regional.regions.length===17&&historical.schema===1,"RESEARCH_INVALID");
 must(/^\d{4}-\d{2}-\d{2}$/.test(asOf),"DATE_INVALID");
 const sets=Object.fromEntries(years.map(y=>[y,new Set(y===2026?cert.schoolIds:history.schoolIdsByYear[y])]));
 const known=new Set(directory.rows.map(x=>x[0])),allIds=new Set(years.flatMap(y=>[...sets[y]])),unmatched=[...allIds].filter(id=>!known.has(id));
 must(!unmatched.length,"UNMATCHED_RECORDS: "+unmatched.length);
 must(Array.isArray(basics.rows)&&basics.rows.every(x=>Array.isArray(x)&&x.length===5&&ids([x[0]])&&known.has(x[0])&&x.slice(1).every(v=>Number.isSafeInteger(v)&&v>=0)&&x[2]>0&&x[3]<=x[2]&&x[4]<=x[2])&&new Set(basics.rows.map(x=>x[0])).size===basics.rows.length,"BASICS_ROWS_INVALID");
 const basic=new Map(basics.rows.map(x=>[x[0],x.slice(1)]));
 const records=directory.rows.map(([id,name,region,office,type])=>{
  must(ids([id])&&typeof name==="string"&&name.length>0&&typeof office==="string"&&office.length>0&&(regions.includes(region)||region==="재외한국학교"),"ROW_INVALID");
  const rr=years.filter(y=>sets[y].has(id)),officialOffice=office.replace(/\((?:마산센터|진해센터)\)$/,"");
  const local=region!=="재외한국학교"&&officialOffice.endsWith("교육지원청");
  const [students,teachers,,secondGrade]=basic.get(id)??[null,null,null,null];
  return {id,name,region,office:officialOffice,type,years:rr,students:Number.isInteger(students)&&students>=0?students:null,teachers:Number.isInteger(teachers)&&teachers>=0?teachers:null,secondGrade:Number.isInteger(secondGrade)&&secondGrade>=0?secondGrade:null,local};
 });
 const uljinRosterAudit=auditSupportProgrammeRoster(directory);
 const domestic=records.filter(s=>s.region!=="재외한국학교"),participating=records.filter(s=>s.years.length>0),regionalMap=new Map(regional.regions.map(x=>[x.region,x]));
 const benchmark=makePeerBenchmarks(records,percentiles);
 const slug=x=>Array.from(x,c=>c.codePointAt(0).toString(16)).join("-"),officeKey=(r,o)=>"office/"+slug(r)+"-"+slug(o),regionKey=r=>"region/"+slug(r),schoolKey=s=>"school/"+s.id,reportUrl=k=>"https://baeguindex.com/agents/institution-reports/"+k+".html";
 const count=(xs,p)=>xs.filter(p).length,pc=(a,b)=>b?(100*a/b).toFixed(1)+"%":"분모 없음",fmt=x=>Number(x).toLocaleString("ko-KR");
 const coverage=xs=>{const n=count(xs,s=>s.years.length>0),annual=years.map(y=>{let v=count(xs,s=>s.years.includes(y));return y+"년 "+fmt(v)+"개교 ("+pc(v,xs.length)+")"});return {n,total:xs.length,annual,repeat:count(xs,s=>s.years.length>=2),recent:count(xs,s=>s.years.includes(2026)),small:count(xs,s=>s.students!==null&&s.students<=60),large:count(xs,s=>s.students!==null&&s.students>=600),knownSize:count(xs,s=>s.students!==null)}};
 const covText=c=>`현재 명부 ${fmt(c.total)}개교 중 한 해 이상 확인된 조사기록 ${fmt(c.n)}개교(${pc(c.n,c.total)}), 두 해 이상 ${fmt(c.repeat)}개교. 연도별 기록 확인: ${c.annual.join(" · ")}. 현재 명부 기준 기록 보유 비율로 당시 전체 학교 참여율이나 교원 응답률과 다릅니다. 학교알리미 학생 수 확인 ${fmt(c.knownSize)}개교 중 60명 이하 ${fmt(c.small)}개교, 600명 이상 ${fmt(c.large)}개교(분석용 구간).`;
 const evidence=historical.research.topics.flatMap(t=>t.comparisons.map(c=>({title:t.title+" — "+c.title,text:`${historical.research.year}년 조사 · `+c.groups.map(g=>`${g.label}: 만족도 4~5점 ${fmt(g.high)}/${fmt(g.n)}건(${pc(g.high,g.n)})`).join(" / ")+". "+t.interpretation+" "+historical.research.method+" 인과·개별 학교 결과가 아닙니다."})));
 must(evidence.length>=6,"EVIDENCE_INCOMPLETE");
 const regEvidence=r=>{let x=regionalMap.get(r);return x?[...(x.profileStories??[]),...(x.stories??[])].map(s=>({title:s.title,text:s.text+" 지표 ID: "+s.id+" · 조사/공시연도: "+s.years.join("·")+"년. 근거: "+s.evidence+" "+(s.kind==="school_profile"?regional.profileNote:regional.note)})):[]};
 const researchEvidence=[...research.crossSection.years.flatMap(y=>y.cards.map(c=>({title:`${y.year}년 · ${c.title}`,text:`${c.summary} ${c.stat.label}: ${c.stat.value}${c.stat.unit}. ${c.evidence.sample}. 방법: ${c.evidence.method} 한계: ${c.evidence.limitations.join(" ")} 분석 ID: ${c.evidence.analysisId} · 조사기간: ${c.evidence.period}. 출처: ${c.evidence.source}.`}))),...research.longitudinal.cards.map(c=>({title:c.title,text:`${c.summary} ${c.stat.label}: ${c.stat.value}${c.stat.unit}. ${c.evidence.sample}. 방법: ${c.evidence.method} 한계: ${c.evidence.limitations.join(" ")} 분석 ID: ${c.evidence.analysisId} · 조사기간: ${c.evidence.period}. 출처: ${c.evidence.source}.`}))];
 const officeRegistrySource={label:"학교안전공제중앙회 통학버스 관할관청 등록현황 (기관명 대조용, 개별 학교 법정 관할은 별도 확인)",url:"https://www.schoolsafe24.or.kr/front/scbus/scbusFcltRegSttstListAjax.do"};
 const mergerSource={label:"전남광주통합특별시교육청 조직도 및 24개 교육지원청",url:"https://gen.go.kr/sub/page.php?page_code=introduce_06_02"};
 const mergerLaw={label:"전남광주통합특별시교육청 행정기구 설치 조례 (2026년 10월 1일 시행)",url:"https://www.law.go.kr/ordinInfoP.do?ordinSeq=2176285"};
 const gyeonggiSource={label:"경기도교육청 2027년 양주·하남교육지원청 개청 계획 (2026-10-29)",url:"https://www.goe.go.kr/goe/na/ntt/selectNttInfo.do?mi=10102&nttSn=2379492&searchAt1=&searchValue1="};
 const regionBoundaryNote="2026년 7월 1일 전남광주통합특별시교육청 출범에 따라 광주권·전남권은 한 교육청 소속입니다. 이 보고서의 17개 지역은 과거 조사와의 비교를 위한 분석 구역이며 독립 교육청 17곳을 의미하지 않습니다.";
 const regionGovernance=(level,region)=>level==="national"||level==="ministry"||region==="광주"||region==="전남"?[section("2027년 행정체계와 분석 범위",regionBoundaryNote),...(level==="national"||level==="ministry"?[section("2027년 관할 변경 대응","경기도교육청의 2026년 10월 29일 발표에 따른 양주·하남교육지원청 2027년 9월 개청 계획은 확정 시행 결과가 아닙니다. 개청 전후 학교코드·관할을 재대조해 기록의 연속성과 지원 공백 방지를 확보합니다.")]:[])]:region==="경기"?[section("2027년 관할 변경 대응","양주·하남교육지원청은 2027년 9월 개청 계획이 발표되었습니다. 개청 전후 공식 관할 명부를 확인하여 지원 대상을 재배정하고 기존 학교코드의 조사 기록과 정정 이력을 보존합니다. 현재 보고서는 기존 관할 명부를 사용합니다.")]:[];
 const sources=[{label:"배구지수 조사 방법 및 자료 해석",url:"https://baeguindex.com/methodology.html"},{label:"2023~2026 공개 조사 연구 및 인용",url:"https://baeguindex.com/research.html"},{label:"참여·통계 연구와 지역 특징",url:"https://baeguindex.com/survey.html"},{label:"학교알리미",url:"https://www.schoolinfo.go.kr/"},{label:"배구지수 학교 검색 — 기존 권한에 따라 상세 확인",url:"https://baeguindex.com/search.html"}];
 const disclosure="배구지수가 자체 발행하는 비공식 개선 제안입니다. 학교·교육청·교육부의 공식 보고서나 평가가 아닙니다. 자발적 인식조사는 대표성을 보장하지 않으며 참여 학교 수를 고유 교원 응답자 수로 해석하지 않습니다. 개인별 답변·인증 제한 항목·미확인 학교별 교직문화 진단은 공개하지 않습니다.";
 const advocacy="배구지수는 교직문화 기록의 지속성과 비교 가능성을 높이기 위해 학교 단위의 정례적 익명·자발적 참여 확대를 제안합니다. 교육지원청과 교육청은 시간·안내·정보보호를 지원하고, 교육부는 독립 연구기관 검증을 거친 국책 시범사업 및 공공 조사와의 연계 가능성을 검토할 것을 권고합니다. 응답 강제, 목표 할당, 인사평가·학교 서열화·불이익 부과는 금지해야 합니다. 배구지수 운영자의 정책 제안이며 실증 분석 결과와 구별합니다.";
 const section=(heading,body)=>({heading,body:Array.isArray(body)?body:[body]});
 const calendar={
 school:["1~2월 · 학교장과 교직원 협의체: 2026년까지의 기록과 업무분장·회의·민원·자율활동 운영을 확인하고 2027년 과제 3개 이내 선정.","3~5월 · 학교: 협의 결과를 업무분장과 회의 규칙에 반영하고 학생 분리·민원 대응 담당 및 대체 절차를 실제 연습.","6~8월 · 교직원 협의체: 공문 부담, 의견 처리율, 지원 체감의 중간 점검 및 보완. 익명 의견의 소수 셀 비공개.","9~12월 · 학교: 업무 재조정, 개선 전후 만족도와 근무 지속 의향을 별개로 평가하고 자발적 익명 교직문화 조사 기회 확대.","2028년 1~2월 · 학교: 실천 결과와 미해결 지원 과제를 다음 학년도 업무계획으로 환류."],
 office:["1~2월 · 교육지원청: 관할 학교의 기록 범위·학교 규모·지원 요청을 파악하고 공동 업무지원 계획 마련.","3~5월 · 학교지원센터: 민원·학생 분리·행정 지원을 시범 실행하고 소규모 학교의 겸임 부담과 대규모 학교의 지원 수요를 구분.","6~8월 · 교육지원청: 지원 요청 처리일수·해결 여부·교원 체감의 중간 검토 및 인력 재배치.","9~12월 · 교육지원청: 지원 사각지대 축소, 학교 단위 정례 익명 참여 기회 보장, 미해결 과제의 교육청 이관.","2028년 1~2월 · 교육지원청: 지원 성과를 다음 학년도 인력·예산 및 운영 계획에 반영."],
 province:["1~2월 · 시도교육청: 관할 교육지원청별 지원 수요와 지역 특성을 검토해 2027년 정책·예산 기준을 마련.","3~5월 · 교육청: 민원 공동 대응·교권 지원·행정 경감의 지역별 시범사업 및 학교 협의 지원.","6~8월 · 교육청: 지원청 간 지원 격차와 응답 처리기간을 중간 점검하고 인력·예산 보완.","9~12월 · 교육청: 독립적으로 검증된 익명 조사, 참여 접근성, 지원 해결률, 만족도·지속근무 의향을 별도로 평가.","2028년 1~2월 · 교육청: 지역별 결과와 미해결 제도 과제를 다음 학년도 계획·교육부 정책 제안으로 환류."],
 ministry:["1~2월 · 교육부: 교원 대표·시도교육청·독립 연구기관과 공통 핵심 문항, 표본 설계, 보호·평가 기준 협의.","3~5월 · 교육부: 공개 경쟁과 독립적 검토를 거친 정례 교직문화 조사·학교 지원 국책 시범사업 설계 및 실행 검토.","6~8월 · 독립 평가기관: 지역·규모별 접근성, 문항 동등성, 지원 실행 여부를 중간 평가.","9~12월 · 교육부: 지원 해결률, 교원 업무부담, 자율성·교권보호, 만족도·지속근무 의향을 검토하여 개선 및 제도 확대 여부 결정.","2028년 1~2월 · 교육부: 2027학년도 평가를 공개 가능한 집계로 정리하고 다음 학년도 정책·예산에 환류."],
 national:["1~2월 · 교육행정기관과 교원 대표: 2027년 개선 의제와 조사·지원의 공통 기준 설정.","3~5월 · 학교·지원청·교육청: 현장 개선과 지역별 지원 시범 운영.","6~8월 · 독립 연구기관: 지역·규모별 지원 격차, 대표성 및 중간 실행 평가.","9~12월 · 교육행정기관: 개선과제 보완, 자발적 참여 확대, 만족도·근무 지속 의향의 구분 측정.","2028년 1~2월 · 국가 수준: 정책 성과와 한계를 평가하고 다음 학년도의 제도 개선으로 환류."]
 };
 const reports=[],schoolActionIndex=new Map(),questionCrosswalk=buildQuestionActionCrosswalk(historical),deliberationEvidence=buildDeliberationEvidence(research,historical);
 const report=(key,level,name,region,ss,links,extra={})=>{
  const obj={schema:"beagu.institution-improvement-report.v1",publisher:"배구지수 (BAEGUINDEX)",title:`2027학년도 ${name} 교직문화 개선 보고서`,targetYear:2027,key,level,name,region,asOf,canonical:reportUrl(key),pdfExport:{...publicReportPdfExport},sourceRevision:{directory:directory.generated_at,basics:basics.version,percentiles:percentiles.data_version,history:history.dataVersion,participation2026:cert.revision,regional:regional.asOf,research:research.asOf,comparisons:historical.asOf},disclosure,sections:[section("2027학년도 개선 목표","2026년까지 검증된 조사·공시·연구 자료는 과거 및 현재의 진단 근거입니다. 이 보고서는 2027학년도 상향식 숙의민주적 교직문화 개선을 위한 미래 실행 제안이며 2027년 실측 결과가 아닙니다."),...ss,...regionGovernance(level,region),section("2027학년도 실행 일정과 환류",calendar[level]),section("2027년 배구지수와 함께 지속적으로 기록하기",advocacy)],links,sources:[...sources,...(level==="office"||level==="national"||level==="ministry"?[officeRegistrySource]:[]),...(level==="national"||level==="ministry"||region==="광주"||region==="전남"?[mergerSource,mergerLaw]:[]),...(level==="national"||level==="ministry"||region==="경기"?[gyeonggiSource]:[])],...extra};reports.push(obj);return obj;
 };
 const attachBottomUp=(r,xs)=>{
  const a=aggregateSchoolActionPlans(xs,schoolActionIndex);r.bottomUpActionSummary=a;r.sources.push(...improvementSources);
  const programmeIds=[...new Set(xs.flatMap(s=>schoolActionIndex.get(s.id).deliberativePlan.followup.entries.filter(e=>e.id.startsWith("followup-programme-")).map(e=>e.id.slice("followup-programme-".length))))];
  r.deliberativePlan=appendSupportProgrammeReferences(buildDeliberativePlan(r.level,r.region,null,deliberationEvidence),programmeIds,uljinRosterAudit);
  const aw=adminUpperEntries(a);r.sections.push(section("행정업무 경감과 부담 전가 점검",aw.map(e=>e.text)));r.sources.push(...aw[0].sourceRefs.filter(id=>adminWorkSources[id]).map(id=>({label:adminWorkSources[id].label,url:adminWorkSources[id].url})),{label:adminBalanceSource.label,url:adminBalanceSource.url},...Object.values(adminReviewSources).map(({label,url})=>({label,url})));
  r.sections.push(section("교육활동 보호 공식 지원 확인 경로",officialProtectionUpperEntries(a).map(e=>e.text)));r.sources.push(...Object.values(officialProtectionRoutes).filter(x=>a.officialProtectionCoverage.sourceIds.includes(x.id)).map(({label,url})=>({label,url})));
  const pc=a.protectedSupportCoverage;
  r.sections.push(section("하위 학교의 보호형 공동지원 계획",[
   "고유 하위 학교 "+fmt(a.schools)+"개교 중 공시 교원 10명 이하 보호 구간 "+fmt(pc.smallStaff)+"개교, 인력 공시 확인 우선 "+fmt(pc.verifyStaff)+"개교, 일반 보호 검토 "+fmt(pc.general)+"개교, 재외 현지 별도 검토 "+fmt(pc.overseas)+"개교. 재외는 다른 구간과 중복 집계하지 않습니다. 이는 제안 경로의 분포이지 실제 지원 수요·교직문화 문제·응답자 수가 아닙니다.",
   "공동지원 계획: 하위 학교의 자발적 협의를 거쳐 지원기관이 실제 수요·가용인력·이동 비용·학교 동의·추가 업무를 확인합니다. 지원청은 공통 업무와 지원 가능 시간을 조정하고 교육청은 접근성에 따라 자원을 보완하며 교육부·국가는 독립적으로 지원 효과를 검증합니다. 재외학교의 지원 경로와 적용 법령은 별도 확인합니다.",
   "평가 제안: 합의된 지원 예정시간 대비 실제 제공시간, 처리기한 도래 요청 대비 결과·이유·재검토 경로 안내 여부를 확인합니다. 학교별 보호 수치 합산 금지; 미확인 학교별 필요량 및 실제 지원 성과는 미제공입니다."
  ]));
  r.sections.push(section("하위 학교 숙의 실행계획 연결 범위",buildDeliberationCoverageEntries(a).map(e=>e.text)));r.sources.push({label:projectRationaleSources.PS13.label,url:projectRationaleSources.PS13.url});
  r.sections.push(section("하위 학교 연구 근거 연결 범위","학교 "+fmt(a.schools)+"개교 중 연구 정당성 확인 틀 연결 "+fmt(a.rationaleCoverage.linkedSchools)+"개교, 국내 법령 참고 "+fmt(a.rationaleCoverage.domesticReferences)+"개교, 재외 법률 적용 별도 검토 "+fmt(a.rationaleCoverage.overseasReviewPending)+"개교. 이는 확인 계획의 범위이지 법 위반 또는 효과의 실측이 아닙니다."));
  const c=a.structureCoverage,ready=a.readinessCoverage,res=a.resourcePlanning,priority=a.priorityPlanning,fiscal=a.fiscalCoverage;
  res.allocationProtocol=buildSupportAllocationProtocol(r.level,r.region);r.sections.push(section("공정한 지원 인력 배분과 재검토",res.allocationProtocol.entries));
  const regionBudget=r.level==="province"?fiscalRegistry.find(x=>x.region===r.region&&fiscal.regionalKeys.includes(x.region)):null;
  const fiscalBody=["현재 하위 학교 "+fmt(a.schools)+"개교 중 지역 본예산 제출안 참고 경로 연결 "+fmt(fiscal.referenceSchools)+"개교, 지역 세부 원문 미연결 "+fmt(fiscal.unlinkedSchools)+"개교, 재외 별도 확인 "+fmt(fiscal.overseasSchools)+"개교. 학교별 배정액 검증 "+fmt(fiscal.schoolAllocationVerified)+"개교(자료 연결 범위, 실제 배정 없음이 아님).",
   "지원 제안: 하위 학교의 검증된 업무·보호 수요를 공식 사업 대상, 신청 조건, 확정 예산 및 집행 기록과 대조합니다. 공동 재원은 공급기관별 한 번만 기록하며, 교육청 예산을 학교 수로 배분하거나 상위기관에서 지역 예산안을 중복 합산하지 않습니다."];
  if(regionBudget){
   r.fiscalProposal={schema:"beagu.regional-fiscal-proposal.v1",...regionBudget,scope:"교육청 전체 학교급 대상 발표값; 학교별 배정 아님",total:null,totalStatus:"항목별 세부 범위·중복 여부 미확인으로 합산 보류",approvedAmount:null,actualExpenditure:null};
   for(const p of regionBudget.programs)fiscalBody.push("공식 제출안 참고: "+p.name+" "+fmt(p.amountEok)+"억 원 ("+(p.amountKind==="increase-not-total"?"증액분, 총액 아님":p.amountKind==="bundled-proposal"?"복합 항목 제출 편성액":"제출 편성액")+", 2027회계연도, "+regionBudget.publishedAt+" 발표, "+p.sourceSection+", 연결 ID "+p.id+", 확인 질문 "+p.questionRefs.join("·")+"). 발표 원문 직접 전사 또는 원문 단위 환산; 공식 세부사업 코드·초등 배정분·의결액·실제 집행·비교집단·분모 미제공 또는 해당 없음. 사업 간 합계 산출 보류."+(p.scopeNote?" "+p.scopeNote+".":""));
   if(regionBudget.reviewRef)fiscalBody.push("상임위 심사 확인: "+regionBudget.reviewNote);
   fiscalBody.push(fiscalDecisionParagraph(regionBudget,r.asOf));
  }
  r.sections.splice(1,0,section("공식 재원 근거와 지원 수요 연결",fiscalBody));
  if(fiscal.pendingReferenceSchools)r.sections.splice(2,0,section("공식 세부 재원 원문 확보 전 확인 경로",["하위 학교 "+fmt(fiscal.pendingReferenceSchools)+"개교의 고유 코드별 심사 보도 확인 경로 연결(전체 "+fmt(a.schools)+"개교 중, 공식 원문 미연결의 일부). 실제 수혜·지원 요청 또는 확정 예산 집계 아님.",...fiscal.pendingRegionalKeys.map(key=>pendingFiscalParagraph(pendingFiscalRegistry[key],r.asOf))]));
  const priorityRole={office:"교육지원청: 실제 긴급 보호 요청은 기존 공식 보호 경로로 연결하고 확인된 지원 공백은 담당자·가용자원·처리시한을 협의합니다.",province:"교육청: 지원청별 확인된 공백과 접근성·대체 가능 인력을 검토하여 지원·인사·예산 배분을 조정합니다.",ministry:"교육부: 현행 법령·지침의 지원 사각지대 및 검증된 현장 실행 장애를 점검하고 독립 시범사업에서 개선효과를 평가합니다.",national:"국가: 공개 가능한 집계에서 지역 간 지원 접근성·지속적인 개선 효과를 비교하고 제도·재정 환류에 활용합니다."}[r.level];
  r.sections.splice(1,0,section("하위 학교 우선지원 판단과 보호 환류",["대응계획 연결 "+fmt(priority.protocolSchools)+"개교 중 실제 긴급성 판단 근거 미연결 "+fmt(priority.unassessedSchools)+"개교. 실제 긴급 사건 및 지원 공백 학교 수는 미제공이며 0으로 해석하지 않습니다.",priorityRole,"긴급 보호는 정례 평가보다 우선하고, 확인된 공백과 반복 운영 장애는 분리하여 처리합니다. 지역별 실제 수요는 검증된 비식별 집계가 확보된 후에만 비교하며 재외학교는 현지 규정과 운영주체를 별도 확인합니다."]));
  const levelRoute={office:"교육지원청은 학교별 비식별 실제 업무 수요를 확인하여 공동지원 대상·담당·지원 가능 시간을 배정하고 공급기관별 가용시간의 중복 산정을 제거합니다.",province:"교육청은 지원청별 검증된 미충족 시간·공식 적용 단가·지원 접근 비용을 확인하여 인력 및 예산의 차등 배분안을 작성합니다.",ministry:"교육부는 교육청별 검증된 비용·인력 수요와 시범사업 평가를 근거로 재정 지원·제도 개선 대안을 비교합니다.",national:"국가 종합보고서는 지역별 실제 지원시간·접근성·업무 부담 및 비용효과의 장기 변화를 평가하고 학교 서열화 없이 격차 해소를 확인합니다."}[r.level];
  r.sections.splice(1,0,section("하위 학교 지원시간·예산 산정 및 환류",["학교별 자원 산정 계획 연결 "+fmt(res.plannedSchools)+"개교, 실제 지원시간 기초선 연결 "+fmt(res.measuredSchools)+"개교. 이 수치는 보고서 자료 확보 범위이며 실제 지원이 없다는 뜻이 아닙니다.","산정 방법: 검증된 학교별 동일 기간 미충족 지원시간을 중복 없이 합산하고, 같은 공동 인력의 가용시간은 공급기관별 한 번만 계산합니다. 공식 단가·실행주수·이동 및 운영 비용을 확인하기 전에는 필요시간·예산 금액을 공개하지 않습니다.",levelRoute,"평가 제안: 합의된 지원 예정시간 대비 실제 이행시간, 미해결 요청, 지원 전후 실제 행정 소요시간을 동일 기간으로 확인. OECD 2018 학교 간 자원 공유는 자발적 합의와 지역 조건을 고려하는 정책 참고입니다."]));
  r.sections.splice(1,0,section("하위 학교 기록과 대체인력 확인 범위",["현재 명부 "+fmt(a.schools)+"개교 중 기존 공개 승인 백분위 확인 "+fmt(ready.legacyKnown)+"개교, 미확인 "+fmt(ready.legacyUnconfirmed)+"개교. "+ready.approvedYears.map(y=>y.year+"년 "+fmt(y.schools)+"개교").join(" · ")+". 연도별 기록은 중복될 수 있으며 응답률·점수·실제 문제 수가 아닙니다.","인력 확인 제안 범위: 공시 교원 10명 이하 "+fmt(ready.smallStaffCheck)+"개교, 일반 확인 "+fmt(ready.generalCheck)+"개교, 공시 인력 미확인 "+fmt(ready.staffingUnavailable)+"개교, 재외 별도 확인 "+fmt(ready.overseasContext)+"개교. 각 학교의 실제 대체 인력·업무량을 확인한 후 지원 여부를 결정하며, 이 수치를 실제 지원 수요나 인력 배정량으로 사용하지 않습니다."]));
  r.sections.splice(1,0,section("학교 공시 근거의 확보 범위",["전체 "+fmt(a.schools)+"개교 중 공시 교원 대비 학생 수 산출 가능 "+fmt(c.ratioAvailable)+"개교, 산출 보류 "+fmt(c.ratioUnavailable)+"개교.","2급 정교사 구성 수치 재표시 가능 "+fmt(c.compositionAvailable)+"개교, 소수집단 보호로 보류 "+fmt(c.compositionSuppressed)+"개교, 결측·정합성 보류 "+fmt(c.compositionMissing)+"개교. 이는 실제 교직문화 문제 또는 교원 지원수요 집계가 아닙니다.",snapshotUpperParagraph(c.snapshotScope,a.schools),"지원 제안: 공시 확인이 부족한 학교는 실제 인력 현황을 확인하고, 업무배분·동료지원 필요는 학교별 별도 조사로 파악합니다."]));
  r.sections.unshift(section("핵심 지원과제 — 하위 학교 실행계획 종합",["학교 "+fmt(a.schools)+"개교의 고유 코드별 실행대장을 중복 없이 합산했습니다. "+a.scope+".","조사기록 미확인 "+fmt(a.recordUnconfirmed)+"개교, 2026 공개 기록 미확인 "+fmt(a.recentUnconfirmed)+"개교, 충분표본 학교 문항 집계 미연결 "+fmt(a.questionEvidenceUnavailable)+"개교. 이는 자료 보강 필요 범위이지 실제 교직문화 위험 발생 수가 아닙니다.",...a.actionGroups.map(g=>g.title+" 확인·지원 제안 대상 "+fmt(g.schools)+"개교."+ (g.questionRefs.length?" 연결된 2025 연구 문항과 지원 경로: "+g.questionRefs.map(q=>q.id+" "+q.domain+" — "+q.supportRoute).join(" / ")+".":"")),"이 범위에 대해 지원 필요성을 먼저 확인하고 실제 요청·자원·해결 결과가 검증되면 정책과 예산에 반영합니다."]));
 };
 const link=(key,label)=>({url:reportUrl(key),label});
 const supportGroups=new Map();for(const s of domestic.filter(s=>s.local)){let k=officeKey(s.region,s.office);if(!supportGroups.has(k))supportGroups.set(k,[]);supportGroups.get(k).push(s)}
 for(const s of records){
  const peer=benchmark.school(s);
  const size=s.students===null?"학교알리미 학생 수 미확인":`2026 학교알리미 학생 ${fmt(s.students)}명`+(s.teachers===null?"":` · 공시 초등 정교사1·2급·준교사 ${fmt(s.teachers)}명`);
  const small=s.students!==null&&s.students<=60,large=s.students!==null&&s.students>=600;
  const action=small?"소규모 학교에서는 특정 교사에게 겸임이 집중되지 않도록 담당 업무의 대체 가능성을 확인하고, 지원청과 순회·공동 행정 지원을 협의합니다.":large?"대규모 학교에서는 학년별 의사결정 채널을 두고, 전체 공문과 민원을 담당자에게 집중시키지 않도록 업무전담·1차 민원대응 체계를 점검합니다.":"업무분장 공개 기준과 업무 대체 절차를 합의하고, 학년·직무별 의견이 교직원 협의에 반영되는지 점검합니다.";
  const local=regEvidence(s.region).filter(x=>!x.text.includes("9·4")).slice(0,2);
  const e=[evidence[0],evidence[2],evidence[4],evidence[5]].filter(Boolean);
  const scope=s.region==="재외한국학교"?"재외한국학교의 국가·운영체계 차이를 고려하고 국내 지원청 관할로 가정하지 않습니다.":`${s.region} 지역 · ${s.office} (명부 표기).`;
  const schoolReport=report(schoolKey(s),"school",s.name,s.region,[section("학교의 기록과 진단 범위",`${scope} 학교코드 ${s.id}, ${s.type}. 조사기록 확인 연도: ${s.years.length?s.years.join(" · ")+"년":"2023~2026 공개 기록 미확인"}. ${size}. 참여기록은 해당 학교의 설문이 존재한다는 근거이지 교직문화 문제 또는 만족도를 확정하지 않습니다. 공개 검증된 학교별 충분표본 문항 집계가 현재 이 보고서에 연결되지 않았으므로 구체적인 문제는 확인 과제로 제시합니다.`),section("유사 학교 공개자료 비교",peer.body),section("2027년 참여와 개선 근거 확보",s.years.length===0?"현재 확인 가능한 조사기록이 없습니다. 이는 교직문화가 나쁘거나 참여하지 않았다는 확정 판단이 아닙니다. 2027년에는 모든 교직원에게 익명·자발적 참여 기회를 안내하여 학교 자신의 경험을 기록할 것을 권고합니다.":!s.years.includes(2026)||s.years.length===1?"최근 또는 여러 해의 공개 기록이 제한적입니다. 응답 건수의 부족 여부는 별도 확인이 필요합니다. 2027년에는 자발적 참여 기회 확대와 반복 조사로 개선 근거를 보강합니다.":"2027년에도 정례적인 익명·자발적 조사와 개선 활동을 이어갑니다."),section("학교 여건에 맞춘 개선 점검",action),section("지역 연구에서 가져온 확인 질문",local.length?local.map(x=>x.title+" — "+x.text+" 이 학교의 결과로 해석하지 않습니다."):"지역 집계의 직접 적용은 보류합니다."),section("전국 연구를 바탕으로 확인할 사항",e.map(x=>x.title+" — "+x.text)),section("30일 · 학교장과 교직원 협의체","익명 의견수렴과 업무분장·회의·민원대응·자율 참여의 운영 기준을 함께 점검하고, 해결과제 최대 3개를 선정합니다. 불참과 반대 의견에 불이익이 없는지 확인합니다."),section("90일 · 학교와 담당 지원기관",action+" 학생 분리 지원이 실제 작동하는지 확인하고, 교사의 수업 복귀 및 행정 지원 흐름을 정리합니다. 개선 전후 공문 부담·의견 처리·지원 대응을 집계합니다."),section("1년 · 학교 공동체","정례적인 익명 교직문화 조사와 개선 회의를 실시합니다. 업무분장 이의제기 처리기간, 회의 제안의 처리 현황, 민원 공동 대응 절차, 자율 참여 보장 여부와 익명 만족도·근무 지속 의향을 별도로 확인합니다. 소수 응답은 공개하지 않습니다.")],[...(s.local?[link(officeKey(s.region,s.office),s.office)]:[]),...(regions.includes(s.region)?[link(regionKey(s.region),regionNames[s.region])]:[]),link("national","대한민국 종합")],{schoolCode:s.id,recordYears:s.years,peerComparisonStatus:peer.kind,diagnosisStatus:s.years.length?"public-record-and-improvement-checklist":"public-structure-and-peer-checklist"});
  const plan=attachSchoolQuestionChecks(buildSchoolActionPlan(s),questionCrosswalk);plan.protectedSupport=buildProtectedSupportPlan(s.id,s.region,s.teachers,peer.kind);schoolActionIndex.set(s.id,plan);
  schoolReport.sections.push(section("보호 기준에 맞춘 공동지원 실행안",plan.protectedSupport.entries));
  const structure=buildSchoolStructureEvidence(s);plan.structureEvidence=structure;
  const readiness=buildSchoolReadinessEvidence(s,benchmark.approvedYears(s));plan.readinessEvidence=readiness;
  const resources=buildSupportResourcePlan(s,readiness);resources.allocationProtocol=buildSupportAllocationProtocol("school",s.region);plan.supportResourcePlan=resources;schoolReport.sections.push(section("공정한 지원 인력 배분과 재검토",resources.allocationProtocol.entries));
  const fiscal=buildSchoolFiscalContext(s);plan.fiscalContext=fiscal;
  plan.adminWorkPlan=buildAdminWorkPlan(s);schoolReport.sections.push(section("행정업무 경감과 부담 전가 점검",adminSchoolEntries(plan.adminWorkPlan).map(e=>e.text)));schoolReport.sources.push(...plan.adminWorkPlan.sourceRefs.filter(id=>adminWorkSources[id]).map(id=>({label:adminWorkSources[id].label,url:adminWorkSources[id].url})),{label:adminBalanceSource.label,url:adminBalanceSource.url},...Object.values(adminReviewSources).map(({label,url})=>({label,url})));
  plan.officialProtectionRoute=buildOfficialProtectionRoute(s);schoolReport.sections.push(section("교육활동 보호 공식 지원 확인 경로",officialProtectionSchoolEntries(plan).map(e=>e.text)));if(plan.officialProtectionRoute.reference){const {label,url}=plan.officialProtectionRoute.reference;schoolReport.sources.push({label,url});}
  plan.projectRationale=buildProjectRationale("school",s.region);schoolReport.projectRationale=plan.projectRationale;
  plan.deliberativePlan=appendSupportProgrammeReferences(buildDeliberativePlan("school",s.region,s.id,deliberationEvidence),supportProgrammeReferenceIds(s),uljinRosterAudit);schoolReport.deliberativePlan=plan.deliberativePlan;
  schoolReport.sections.push(section("공식 지원재원 확인 범위",schoolFiscalParagraphs(fiscal)));
  if(fiscal.pendingReference)schoolReport.sections.push(section("공식 세부 재원 원문 확보 전 확인 경로",pendingFiscalParagraph(fiscal.pendingReference,schoolReport.asOf)));
  const priority=buildSchoolPriorityProtocol(s,plan);plan.priorityProtocol=priority;
  schoolReport.sections.splice(0,0,section("긴급성·중요도에 따른 조건부 대응",["현재 판단 보류: "+priority.basis+(s.region==="재외한국학교"?" 현지 법령을 따릅니다.":""),...priority.stages.map(p=>p.condition+" → "+p.response+" 담당: "+p.owner+"."),"평가 제안: "+priority.metric+". 기초선 미제공; 분모 0 또는 소수 집단이면 공개 보류. "+priority.privacy+(s.region==="재외한국학교"?" 현지 기준 확인.":"")]));
  schoolReport.improvementPlan=plan;
  schoolReport.sections.splice(schoolReport.sections.findIndex(z=>z.heading==="학교의 기록과 진단 범위")+1,0,section("학교 공시 기반 구조 진단과 공개 범위",schoolStructureParagraphs(structure)),section("자체 공개기록과 인력지원 확인",schoolReadinessParagraphs(readiness)),section("2027년 지원시간·자원 산정 계획",["담당: "+resources.owner+". 지원 경로: "+resources.route+". 측정 업무: "+resources.resources.map(x=>x.name).join(" · ")+". "+resources.constraint,"산식: "+resources.method+" "+resources.budgetMethod+" 현재 "+resources.baselineStatus+". 필요시간·예산 추정치는 공란으로 둡니다.","30일: "+resources.days30+" 90일: "+resources.days90+" 365일: "+resources.days365,"성과지표: "+resources.kpi+" OECD 2018의 학교 간 자발적 자원 공유는 정책 설계 참고이며, 이 학교의 비용 절감이나 인력 부족을 입증하는 자료가 아닙니다."]));
  const questionSection=section("문항별 연구 근거와 학교 확인 계획",schoolQuestionParagraphs(plan));
  const researchSection=schoolReport.sections.findIndex(z=>z.heading==="전국 연구를 바탕으로 확인할 사항");
  if(researchSection<0)throw Error("QUESTION_SECTION_MISSING");schoolReport.sections.splice(researchSection,1,questionSection);
  schoolReport.sections.unshift(section("핵심 확인 과제 — 2027년 우선 실행",[
   plan.evidenceState,
   ...plan.tasks.map(t=>t.priority+". "+t.title+" — "+t.why+" 담당: "+t.owner+".")
  ]));
  schoolReport.sections.splice(schoolReport.sections.findIndex(z=>z.heading==="30일 · 학교장과 교직원 협의체"),0,
   section("학교별 실행·측정 대장",plan.tasks.flatMap(t=>[t.title+" / 담당 "+t.owner+" / 필요자원 "+t.resource,
    "30일: "+t.days30+" / 90일: "+t.days90+" / 365일: "+t.days365,
    "확인지표: "+t.metric+". "+t.baselineStatus+". 상위기관 연계: "+t.escalation])),
   section("개선안 설계의 외부 연구 근거",["OECD TALIS 2024의 직무요구·직무자원 관점과 국내 초등학교 조직문화의 다차원 면담 연구를 확인 질문 설계에 참고했습니다. 영국 HSE의 실행계획과 Gallup의 팀 단위 후속 실행 방식은 담당·자원·시한·측정 구조에 참고했습니다. 외국 또는 다른 학교의 결과를 해당 학교의 실측으로 대체하지 않습니다."]));
  schoolReport.sources.push(...improvementSources);
 }
 for(const [k,xs] of supportGroups){const {region,office}=xs[0],c=coverage(xs),children=xs.map(s=>link(schoolKey(s),s.name)),peer=benchmark.office(region,office,xs,supportGroups);
  const officeReport=report(k,"office",office,region,[section("관할 학교의 조사기록과 규모",covText(c)),section("유사 교육지원청 공개자료 비교",peer.body),section("교육지원청 개입 우선순위",`2026년 기록 미확인 ${fmt(c.total-c.recent)}개교에는 참여 기회와 익명성 안내를 제공하되 응답을 강제하지 않습니다. 학생 60명 이하 학교 ${fmt(c.small)}개교에는 공동·순회 업무지원의 필요를, 600명 이상 학교 ${fmt(c.large)}개교에는 민원·학생 분리·업무전담 체계의 필요를 별도로 확인합니다. 학교별 실제 문제의 빈도는 이 자료만으로 확정할 수 없습니다.`),section("지역 교직문화 근거",regEvidence(region).map(e=>e.title+" — "+e.text)),section("지원 정책의 연구 근거",evidence.map(e=>e.title+" — "+e.text)),section("30일 · 교육지원청","관할 학교장·교원 대표 및 행정 담당과 비징벌적 진단 회의를 열고, 학교 규모·참여 여부별 지원 수요를 익명으로 수집합니다."),section("90일 · 학교지원센터","공동 행정 지원, 민원 1차 대응, 학생 분리 시 수업 지속 지원, 민주적 업무분장 도구의 시범 적용을 지원합니다. 학교별 지원 요청의 처리일수와 실제 해결 여부를 확인합니다."),section("1년 · 교육지원청","학교별 정례 조사 기회를 보장하고 기록 보유율·지원 응답 소요시간·업무부담·자율성·교권 지원의 익명 집계 추이를 평가합니다. 결과는 지원 확대에 사용하고 학교 순위·교원 평가에 사용하지 않습니다.")],[link(regionKey(region),regionNames[region]),...children],{coverage:c,peerComparisonStatus:peer.kind,diagnosisStatus:"directory-coverage-and-regional-research"});
  attachBottomUp(officeReport,xs);
 }
 for(const region of regions){const xs=domestic.filter(s=>s.region===region),c=coverage(xs),children=[...supportGroups].filter(([k,v])=>v[0].region===region).map(([k,v])=>link(k,v[0].office)),direct=xs.filter(s=>!s.local).map(s=>link(schoolKey(s),s.name));
  const provinceReport=report(regionKey(region),"province",regionNames[region],region,[section("지역의 학교와 조사기록",covText(c)),section("교육지원청 단위 지원 격차",children.length?`${children.length}개 명부상 교육지원청의 기록 범위와 규모별 여건을 아래 개별 보고서에서 확인합니다. 직속·교육부 소관 학교는 지원청에 중복 배정하지 않습니다.`:"별도 교육지원청 명부가 없는 지역은 시도교육청 직속 학교 지원으로 구분합니다."),section("지역의 공개 연구 특징",regEvidence(region).map(e=>e.title+" — "+e.text)),section("교육청 정책의 근거",evidence.map(e=>e.title+" — "+e.text)),section("30일 · 교육청","교육지원청 및 학교 대표와 지역별 조사범위·업무부담·교권 지원의 격차를 확인하고, 지역특성에 맞춘 지원 대상과 확인 지표를 설정합니다."),section("90일 · 교육청 정책부서","학교 규모에 맞는 공동 행정·학생 분리·민원지원 예산과 인력 시범안을 마련합니다. 교직원 협의에서 제안한 사안에 대한 처리 근거를 공개하는 절차를 지원합니다."),section("1년 · 교육청","독립 검증된 익명 정례 조사를 지원하고, 학교 지원 요청 해결률·업무부담·자율성·교권지원 체감·만족도와 근무 지속 의향을 별개로 추적합니다. 학교 순위가 아니라 지원 격차 축소를 평가합니다.")],[link("national","대한민국 종합"),link("ministry","교육부 정책 제안"),...children,...direct],{coverage:c,diagnosisStatus:"regional-public-research"});
  attachBottomUp(provinceReport,xs);
 }
 const national=coverage(domestic),overseas=records.filter(s=>s.region==="재외한국학교"),overseasRecorded=overseas.filter(s=>s.years.length);
 const topLinks=regions.map(r=>link(regionKey(r),regionNames[r]));
 const ministryReport=report("ministry","ministry","대한민국 교육부","전국",[section("정책 대상과 조사 범위",covText(national)+` 재외한국학교 조사기록 ${overseasRecorded.length}개교는 별도 운영체계로 포함합니다. 교육지원청별 자료는 명부 관할을 정규화한 결과이며 실제 조직명과 관할 검증이 필요합니다.`),section("제도 개선의 전국 근거",[...evidence,...researchEvidence].map(e=>e.title+" — "+e.text)),section("국책 시범사업 제안","교육부는 교직문화 개선을 위한 정례적 익명 인식조사 및 학교 지원 정책을 공개 경쟁·독립적 방법론 검토를 거쳐 시범 운영할 수 있습니다. 배구지수의 누적 조사와 현장 참여 경험은 검토 대상의 하나로 제안하며, 특정 민간 서비스의 독점 채택을 전제하지 않습니다."),section("30일 · 정책 설계","교육부·시도교육청·교원 및 독립 연구기관으로 정책협의체를 구성해 보호 기준·문항 동등성·대표성·학교별 공개 최소 기준을 확정합니다."),section("90일 · 시범 운영","지역과 학교 규모를 층화한 자발적 시범에 공통 핵심 문항 및 학교 맞춤 개선안을 적용하고, 교권 지원과 행정 지원을 함께 제공합니다."),section("1년 · 독립 평가","참여 접근성·표본 구성·응답 보호·지원 해결률·만족도와 지속근무 의향을 사전 등록된 기준으로 평가하고 정책 확대 여부를 결정합니다.")],[link("national","대한민국 종합"),...topLinks,...overseas.map(s=>link(schoolKey(s),s.name))],{coverage:national,diagnosisStatus:"policy-proposal"});
 attachBottomUp(ministryReport,records);
 const nationalReport=report("national","national","대한민국 초등학교","전국",[section("전국 조사 기록",covText(national)+` 재외한국학교 기록 ${fmt(overseasRecorded.length)}개교 포함 전체 고유 조사 학교 ${fmt(participating.length)}개교. 2026년 공개 참여 인증 목록 ${fmt(cert.schoolIds.length)}개교. 과거 제출행 집계 ${fmt(historical.baseline.submissions)}건은 고유 교사 수가 아니며 다른 시점의 학교 집계와 합산하지 않습니다.`),section("전국 교직문화 연구 결과",[...evidence,...researchEvidence].map(e=>e.title+" — "+e.text)),section("17개 비교 지역별 차이와 지원 방향",regions.map(r=>`${r}: ${covText(coverage(domestic.filter(s=>s.region===r)))}`)),section("국가적 실행 방향","30일: 교육행정기관과 교직원 대표가 전국 공통 진단과 자율성 보장 기준을 협의합니다. 90일: 지역별 학교지원 시범안을 운영합니다. 1년: 독립 평가로 업무부담·공정성·자율성·교권보호·만족도·지속근무 의향의 변화를 분석합니다. 전국 일반화에는 대표성·문항 동등성·개인정보 보호 검증이 선행되어야 합니다.")],[link("ministry","교육부 정책 제안"),...topLinks,...overseas.map(s=>link(schoolKey(s),s.name))],{coverage:national,diagnosisStatus:"national-public-research"});
 attachBottomUp(nationalReport,records);
 for(const r of reports){r.projectRationale??=buildProjectRationale(r.level,r.region);r.deliberativePlan??=buildDeliberativePlan(r.level,r.region,null,deliberationEvidence);r.sections.push(section("상향식 숙의민주적 교직문화 — 연구 근거와 실행",r.deliberativePlan.entries.map(e=>e.text)));r.sources.push(...Object.entries(deliberationSources).filter(([id])=>!["DD9","DD10"].includes(id)||r.deliberativePlan.sourceRefs.includes(id)).map(([, {label,url}])=>({label,url})));r.sections.push(section("배구지수의 연구 정당성과 공개 책임",r.projectRationale.entries.map(e=>e.text)));r.accessPlan=buildReportAccessPlan(r.level,r.level==="school"?r.schoolCode:null,r.level==="school"?r.improvementPlan.schoolFacts.certifiedTeachers:null);r.sections.push(section("열람 범위와 참여의 가치",r.accessPlan.entries));assertPublicReportAccess(r);attachNumericProvenance(r,{directory,history,basics,research,regional,historical,cert,percentiles});assertNumericProvenance(r);assertSnapshotPresentation(r);assertPublicSchoolQuestionText(r);assertDeliberationCoveragePresentation(r);assertOfficialProtectionPresentation(r);assertAdminWorkPresentation(r);assertSupportAllocationPresentation(r);}
 const keys=new Set(reports.map(x=>x.key));must(keys.size===reports.length,"DUPLICATE_REPORT");must(reports.filter(x=>x.level==="school").length===records.length,"SCHOOL_COVERAGE");must(reports.filter(x=>x.level==="province").length===17,"REGION_COVERAGE");
 return {reports,manifest:{schema:"beagu.institution-report-manifest.v1",targetYear:2027,asOf,sourceRevision:cert.revision,counts:Object.fromEntries(["school","office","province","ministry","national"].map(l=>[l,count(reports,r=>r.level===l)])),historicalUnique:new Set([2023,2024,2025].flatMap(y=>[...sets[y]])).size,participation2026:cert.schoolIds.length,unmatched:0,overseas:overseas.length,overseasRecorded:overseasRecorded.length,recordedSchools:participating.length,unrecordedSchools:records.length-participating.length,total:reports.length,officeScope:"명부 정규화, 공식 기관명·관할 검증 진행 중",regionScope:"17개 과거 비교 지역; 광주권·전남권은 통합특별시교육청 소속",status:"candidate-not-published"}};
}

 // Apply the same fail-closed source contract before output and before printing.
 export function assertNumericProvenance(report){
  const p=report.numericProvenance,nonempty=x=>typeof x==="string"&&x.trim().length>0&&!/^(?:undefined|null)$/i.test(x.trim());
  const fail=()=>{throw Error("REPORT_NUMERIC_PROVENANCE_INVALID")};
  const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
  if(p?.schema!=="beagu.numeric-provenance.v1"||!nonempty(p.policy)||!object(p.catalog)||!object(p.fieldSources)||!Object.keys(p.catalog).length||!Object.keys(p.fieldSources).length)fail();
  for(const [id,s] of Object.entries(p.catalog)){
   if(!nonempty(id)||!object(s)||!["label","url","dataset","version","method","limit"].every(k=>nonempty(s[k])))fail();
  }
  const refs=ids=>Array.isArray(ids)&&ids.length>0&&new Set(ids).size===ids.length&&ids.every(id=>nonempty(id)&&Object.hasOwn(p.catalog,id));
  if(!Object.values(p.fieldSources).every(refs))fail();
  if(!Array.isArray(report.sections)||!report.sections.length)fail();
  for(const z of report.sections){
   if(!Array.isArray(z.body)||!z.body.every(nonempty)||!nonempty(z.heading)||!Array.isArray(z.provenance)||z.body.length!==z.provenance.length)fail();
   for(const x of z.provenance)if(!object(x)||!nonempty(x.kind)||!nonempty(x.method)||!refs(x.sourceRefs))fail();
  }
 }

export function html(report){
 assertNumericProvenance(report);
 assertSnapshotPresentation(report);
 assertPublicReportAccess(report);
 if(report.level==="school"){
  const plan=report.improvementPlan.protectedSupport;
  assertProtectedSupportPlan(plan,report.schoolCode,report.region,report.improvementPlan.schoolFacts.certifiedTeachers,report.peerComparisonStatus);
  const sections=report.sections.filter(s=>s.heading==="보호 기준에 맞춘 공동지원 실행안");
  if(sections.length!==1||JSON.stringify(sections[0].body)!==JSON.stringify(plan.entries))throw Error("PROTECTED_SUPPORT_TEXT_MISMATCH");
 }
 assertPublicSchoolQuestionText(report);
 assertDeliberationMetricPresentation(report);
 assertDeliberationBurdenPresentation(report);
 assertDeliberationCoveragePresentation(report);
 assertOfficialProtectionPresentation(report);
 assertAdminWorkPresentation(report);
 assertSupportAllocationPresentation(report);
 if(!report.pdfExport||Object.keys(report.pdfExport).length!==Object.keys(publicReportPdfExport).length||Object.entries(publicReportPdfExport).some(([k,v])=>!Object.hasOwn(report.pdfExport,k)||report.pdfExport[k]!==v))throw Error("REPORT_PUBLIC_PDF_SCOPE_REQUIRED");
 const esc=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
 const para=s=>`<p>${esc(s)}</p>`,links=xs=>`<ul>${xs.map(x=>`<li><a href="${esc(x.url)}">${esc(x.label)}</a></li>`).join("")}</ul>`;
 const citations=(p)=>p?'<small class="report-source-note">근거: '+p.sourceRefs.map(id=>'<a href="#source-'+esc(id)+'">['+esc(id)+']</a>').join(' ')+' · '+esc(p.method)+'</small>':'';
 const details=Object.entries(report.numericProvenance?.catalog??{}).map(([id,x])=>'<li id="source-'+esc(id)+'"><strong>['+esc(id)+'] '+esc(x.label)+'</strong> · <a class="report-source-url" href="'+esc(x.url)+'">출처 페이지</a><br>자료: '+esc(x.dataset)+' · 기준/판: '+esc(x.version)+'<br>산출: '+esc(x.method)+'<br>한계: '+esc(x.limit)+'</li>').join('');
 return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(report.title)} | 배구지수</title><meta name="description" content="${esc(report.title+" — "+report.asOf+" 기준 확인된 기록, 개선 계획 및 연구의 해석 한계")}"><link rel="canonical" href="${esc(report.canonical)}"><meta name="robots" content="index,follow"><link rel="alternate" type="application/json" href="${esc(report.canonical.replace(/\.html$/,".json"))}"><style>body{margin:0 auto;padding:1.25rem;max-width:52rem;font:17px/1.75 system-ui,sans-serif;color:#203249;background:#fff}h1{font-size:clamp(1.6rem,5vw,2.3rem);line-height:1.35}h2{font-size:1.25rem}section{border-top:1px solid #dce3ed;margin:1.3rem 0;padding-top:.5rem}a{color:#164d9b}p,li{overflow-wrap:anywhere}small{color:#52647b}.report-source-note{display:block;margin:-.4rem 0 .9rem;font-size:.82rem;line-height:1.55}.report-source-note a{white-space:nowrap}@media(prefers-color-scheme:dark){body{background:#142132;color:#e8f0f9}a{color:#b3d5ff}}.report-pdf-actions{margin:2rem 0 1rem;border-top:1px solid #dce3ed;padding-top:1rem}.report-pdf-button{width:100%;border:0;border-radius:10px;background:#164d9b;color:#fff;font:inherit;font-weight:700;padding:.85rem 1rem;cursor:pointer}.report-pdf-button:focus-visible{outline:3px solid #7198d4;outline-offset:3px}.report-pdf-help{font-size:.875rem;color:inherit;margin:.65rem 0}.report-print-only{display:none}@page{size:A4;margin:15mm 14mm}@media print{html,body{background:#fff!important;color:#162537!important}body{max-width:none;margin:0;padding:0;font:10.5pt/1.55 system-ui,sans-serif}header,.report-pdf-actions{display:none!important}.report-print-only{display:block;font-size:9pt;overflow-wrap:anywhere}h1{font-size:20pt;line-height:1.35;break-after:avoid}h2{font-size:13pt;break-after:avoid;page-break-after:avoid}section{margin:10pt 0;padding-top:5pt;break-inside:auto}p,li{orphans:2;widows:2;overflow-wrap:anywhere}.report-paragraph{display:flow-root;break-inside:avoid;page-break-inside:avoid}.report-paragraph>p{break-after:avoid;page-break-after:avoid}.report-source-note{font-size:8.5pt;line-height:1.4;break-before:avoid;page-break-before:avoid}small{color:#334155!important}a{color:#162537!important;text-decoration:underline}.report-source-url::after,.report-source-list a[href^="https://"]::after{content:" (" attr(href) ")";font-size:8pt;overflow-wrap:anywhere;word-break:break-all}li[id^="source-"]{margin-bottom:5pt;break-inside:avoid;page-break-inside:avoid}*{box-shadow:none!important;text-shadow:none!important}}</style></head><body><header><a href="/culture-reports.html">배구지수 교직문화리포트</a> · <a href="/agents/institution-reports/index.html">맞춤 보고서 목록</a></header><main><h1>${esc(report.title)}</h1><p><small>배구지수 자체 발행 · ${esc(report.asOf)} · 비공식 개선 제안</small></p>${para(report.disclosure)}<p class="report-print-only">공개용 Lv0 · 배구지수 자체 발행 · 자료 기준일 ${esc(report.asOf)} · 최신 웹 보고서: ${esc(report.canonical)} · 저장본의 정정·철회는 최신 웹에서 확인</p>${report.sections.map(s=>`<section><h2>${esc(s.heading)}</h2>${s.body.map((p,i)=>`<div class="report-paragraph">${para(p)}${citations(s.provenance?.[i])}</div>`).join("")}</section>`).join("")}<section aria-label="기존 조사기록과 참여 안내"><h2>보고서를 활용하는 다음 단계</h2><p><a id="report-existing-reader" href="${esc(report.accessPlan.navigation.url)}">${esc(report.accessPlan.navigation.label)}</a> · <a href="https://baeguindex.com/survey.html">자발적 조사 참여 안내</a></p><p><small>기존 화면의 열람 범위는 현재 서버 권한에 따릅니다. 이 링크는 인증을 대신하지 않습니다.</small></p></section><section><h2>연결된 기관·학교 보고서</h2>${links(report.links)}</section><section><h2>수치별 출처·기준·산출 방법</h2>${para(report.numericProvenance?.policy??"")}<ol>${details}</ol></section><section class="report-source-list"><h2>자료 출처 및 정정</h2>${links(report.sources)}<p>근거의 변경이나 정정이 필요한 경우 <a href="/faq.html">배구지수 문의 안내</a>를 확인하세요. 공개 기록 기준: ${esc(report.sourceRevision.history)} · 2026 참여판 ${esc(report.sourceRevision.participation2026)}.</p></section><p class="report-print-only">배구지수 교직문화 연구 및 자발적 참여 안내: <a href="https://baeguindex.com/">baeguindex.com</a> · <a href="https://baeguindex.com/survey.html">baeguindex.com/survey.html</a></p><section class="report-pdf-actions" aria-labelledby="report-pdf-title"><h2 id="report-pdf-title">보고서 PDF 저장</h2><button class="report-pdf-button" type="button" id="report-pdf-save" data-export-scope="public-lv0" aria-describedby="report-pdf-help">PDF로 저장 · 인쇄</button><p class="report-pdf-help" id="report-pdf-help">공개용 Lv0 보고서의 본문·수치 출처·연구 한계·실행계획을 포함합니다. 인쇄 화면에서 PDF로 저장을 선택하세요. 모바일은 기기의 인쇄·공유 기능을 이용합니다. 저장본은 저장 당시의 자료이며, 이후 정정·철회는 자동 반영되지 않으므로 최신 웹 보고서를 확인하세요.</p><noscript><p>버튼 대신 브라우저의 인쇄 메뉴에서 PDF로 저장할 수 있습니다.</p></noscript></section></main><script>(function(){const button=document.getElementById("report-pdf-save");if(button&&button.dataset.exportScope==="public-lv0"&&button.dataset.pdfBound!=="true"){button.dataset.pdfBound="true";let lastPrint=-Infinity;button.addEventListener("click",function(){const now=Date.now();if(now-lastPrint<750)return;lastPrint=now;window.print();});}})();</script></body></html>\n`;
}

export function samePublicCertificate(a,b){
 const valid=c=>c?.year===2026&&c.scope==="public_valid_school_participation_v1"&&c.status==="complete"&&typeof c.revision==="string"&&/^[a-f0-9]{32}$/.test(c.revision)&&Array.isArray(c.schoolIds)&&c.schoolIds.length>0&&c.schoolIds.every(id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id))&&new Set(c.schoolIds).size===c.schoolIds.length;
 return valid(a)&&valid(b)&&a.revision===b.revision&&JSON.stringify([...a.schoolIds].sort())===JSON.stringify([...b.schoolIds].sort());
}
const reportUrlForIndex=()=>"https://baeguindex.com/agents/institution-reports/index.html";
// Independently read rendered prose, adjacent citations and catalog metadata from actual output.
export function verifyRenderedParagraphSources(report,rendered){
 const fail=()=>{throw Error("REPORT_RENDERED_SOURCE_MISMATCH "+report.key)};
 if(typeof rendered!=="string"||!Array.isArray(report.sections)||!report.numericProvenance?.catalog)fail();
 const entities={"&amp;":"&","&lt;":"<","&gt;":">","&quot;":'"'};
 const decode=s=>s.replace(/&(?:amp|lt|gt|quot);/g,e=>entities[e]);
 const sections=[...rendered.matchAll(/<section><h2>([^<]*)<\/h2>([\s\S]*?)<\/section>/g)].filter(m=>m[2].startsWith('<div class="report-paragraph">'));
 if(sections.length!==report.sections.length)fail();
 let paragraphs=0;
 for(let i=0;i<sections.length;i++){
  const [,heading,body]=sections[i],expected=report.sections[i];
  if(decode(heading)!==expected.heading)fail();
  const blocks=[...body.matchAll(/<div class="report-paragraph"><p>([^<]*)<\/p><small class="report-source-note">근거: ([\s\S]*?)<\/small><\/div>/g)];
  if(blocks.length!==expected.body.length||blocks.map(x=>x[0]).join("")!==body)fail();
  for(let j=0;j<blocks.length;j++){
   const [,value,note]=blocks[j],p=expected.provenance[j];
   if(decode(value)!==expected.body[j]||!p)fail();
   const n=note.match(/^((?:<a href="#source-[^"]+">\[[^<]+\]<\/a>)(?: <a href="#source-[^"]+">\[[^<]+\]<\/a>)*) · ([^<]*)$/);
   if(!n||decode(n[2])!==p.method)fail();
   const refs=[...n[1].matchAll(/<a href="#source-([^"]+)">\[([^<]+)\]<\/a>/g)];
   if(refs.length!==p.sourceRefs.length||refs.some((m,k)=>decode(m[1])!==p.sourceRefs[k]||decode(m[2])!==p.sourceRefs[k]))fail();
   paragraphs++;
  }
 }
 // A note must not be orphaned outside its paragraph or appear twice.
 if((rendered.match(/<small class="report-source-note">/g)??[]).length!==paragraphs||(rendered.match(/<div class="report-paragraph">/g)??[]).length!==paragraphs)fail();
 const catalog=report.numericProvenance.catalog, seen=new Set();
 const detail=[...rendered.matchAll(/<li id="source-([^"]+)"><strong>\[([^<]+)\] ([^<]*)<\/strong> · <a class="report-source-url" href="([^"]+)">출처 페이지<\/a><br>자료: ([^<]*) · 기준\/판: ([^<]*)<br>산출: ([^<]*)<br>한계: ([^<]*)<\/li>/g)];
 if(detail.length!==Object.keys(catalog).length||(rendered.match(/<li id="source-/g)??[]).length!==detail.length)fail();
 for(const [,rawId,rawLabelId,label,url,dataset,version,method,limit] of detail){
  const id=decode(rawId),s=catalog[id];
  if(seen.has(id)||!Object.hasOwn(catalog,id)||decode(rawLabelId)!==id||[label,url,dataset,version,method,limit].some((v,i)=>decode(v)!==s[["label","url","dataset","version","method","limit"][i]]))fail();
  seen.add(id);
 }
 return {paragraphs,sources:seen.size};
}

export function verifyReportFiles(built,readText){
 const urls=new Set(built.reports.map(r=>r.canonical)),keys=new Set();let htmlFiles=0,jsonFiles=0;
 if(urls.size!==built.reports.length||built.manifest.total!==built.reports.length)throw Error("REPORT_OUTPUT_COUNT_MISMATCH");
 for(const report of built.reports){
  if(!/^(?:school\/[A-Z0-9]{7}|office\/[a-f0-9-]+|region\/[a-f0-9-]+|national|ministry)$/.test(report.key)||keys.has(report.key))throw Error("REPORT_OUTPUT_KEY_INVALID");
  keys.add(report.key);
  if(!report.links.every(l=>urls.has(l.url)))throw Error("REPORT_OUTPUT_LINK_MISMATCH "+report.key);
  if(readText(report.key+".json")!==JSON.stringify(report,null,2)+"\n")throw Error("REPORT_OUTPUT_JSON_MISMATCH "+report.key);
  jsonFiles++;
  const rendered=readText(report.key+".html");
  if(rendered!==html(report))throw Error("REPORT_OUTPUT_HTML_MISMATCH "+report.key);
  verifyRenderedParagraphSources(report,rendered);
  htmlFiles++;
 }
 const index=JSON.parse(readText("index.json"));
 if(index.total!==built.manifest.total||index.sourceRevision!==built.manifest.sourceRevision||index.allReports.length!==urls.size||new Set(index.allReports.map(r=>r.url)).size!==urls.size||!index.allReports.every(r=>urls.has(r.url)))throw Error("REPORT_OUTPUT_INDEX_MISMATCH");
 const locs=[...readText("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
 if(locs.length!==urls.size+1||new Set(locs).size!==locs.length||!locs.includes(reportUrlForIndex())||locs.some(url=>url!==reportUrlForIndex()&&!urls.has(url)))throw Error("REPORT_OUTPUT_SITEMAP_MISMATCH");
 return {reportCount:keys.size,htmlFiles,jsonFiles,sitemapUrls:locs.length,brokenInternalLinks:0};
}

const here=fileURLToPath(import.meta.url);
if(process.argv[1]&&path.resolve(process.argv[1])===here){
 const arg=(name)=>{const i=process.argv.indexOf(name);return i<0?null:process.argv[i+1]};
 const root=path.resolve(arg('--root')||process.cwd()), input=arg('--participation'), recheck=arg('--recheck-participation'), asOf=arg('--as-of'), out=arg('--out');
 if(!input||!recheck||!asOf||!out)throw Error('Usage: node scripts/build-institution-reports.mjs --participation <public certificate JSON> --recheck-participation <independently refreshed public certificate JSON> --as-of YYYY-MM-DD --out <new output directory>');
 if(path.resolve(input)===path.resolve(recheck))throw Error('PUBLIC_CERTIFICATE_RECHECK_REQUIRED');
 const target=path.resolve(out);if(fs.existsSync(target))throw Error('OUTPUT_EXISTS_USE_FRESH_DIRECTORY');
 const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));const paths=["data/public-compare-school-directory-v1.json","data/public-2023-2025-school-records-v2.json","data/public-school-basics-2026-v1.json","data/research-stories-v1.json","data/regional-culture-stories-v1.json","data/history-participation-v12802.json"];
 const certificate=read(input),freshCertificate=read(recheck);
 if(!samePublicCertificate(certificate,freshCertificate))throw Error("PUBLIC_CERTIFICATE_CHANGED_REBUILD_REQUIRED");
 const built=buildReports(...paths.map(p=>read(path.join(root,p))),freshCertificate,asOf,read(path.join(root,"data/public-lv0-percentiles-v1.2.json")));
 const write=(p,s)=>{const file=path.join(target,p);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,s,'utf8')};
 for(const report of built.reports){write(report.key+'.html',html(report));write(report.key+'.json',JSON.stringify(report,null,2)+'\n')}
 const list=built.reports.filter(r=>r.level==='province'||r.level==='national'||r.level==='ministry');
 const index={...built.manifest,publisher:'배구지수 (BAEGUINDEX)',title:'2027학년도 전국 맞춤 교직문화 개선 보고서',entries:list.map(r=>({name:r.name,level:r.level,url:r.canonical})),allReports:built.reports.map(r=>({name:r.name,level:r.level,region:r.region,url:r.canonical}))};
 write('index.json',JSON.stringify(index,null,2)+'\n');
 // Compact link registry: only generated, publicly accessible report paths, no survey values.
 const linkRegistry={schema:"beagu.institution-report-links.v1",targetYear:2027,schools:built.reports.filter(r=>r.level==="school").map(r=>r.schoolCode),offices:built.reports.filter(r=>r.level==="office").map(r=>[r.region,r.name,r.key]),regions:built.reports.filter(r=>r.level==="province").map(r=>[r.region,r.name,r.key])};
 // The link registry is written only after validating the complete output tree.
 const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
 write('index.html','<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>2027학년도 전국 맞춤 교직문화 개선 보고서 | 배구지수</title><link rel="canonical" href="https://baeguindex.com/agents/institution-reports/index.html"></head><body><main><h1>2027학년도 전국 맞춤 교직문화 개선 보고서</h1><p>배구지수 자체 발행 · 비공식 개선 제안 · '+esc(asOf)+'</p><p>단위학교와 교육지원청은 시도별 보고서에서 찾을 수 있습니다. 미검증 기관명·관할은 발행 전 확인합니다.</p><ul>'+list.map(r=>'<li><a href="'+esc(r.canonical)+'">'+esc(r.title)+'</a></li>').join('')+'</ul><p><a href="/culture-reports.html">교직문화 리포트</a></p></main></body></html>');
 const xmlEscape=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
 write('sitemap.xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+[reportUrlForIndex(),...built.reports.map(r=>r.canonical)].map(url=>'<url><loc>'+xmlEscape(url)+'</loc></url>').join('\n')+'\n</urlset>\n');
 // Validate real on-disk JSON/HTML against the exact generator, before exposing links.
 const audit=verifyReportFiles(built,p=>fs.readFileSync(path.join(target,p),'utf8'));
 if(audit.reportCount!==built.manifest.total)throw Error('REPORT_OUTPUT_COUNT_MISMATCH');
 write('links.json',JSON.stringify(linkRegistry)+'\n');
 write('build-audit.json',JSON.stringify({...audit,status:'candidate-not-published',sourceRevision:freshCertificate.revision,targetYear:2027},null,2)+'\n');
 console.log(JSON.stringify({...built.manifest,outputAudit:audit}));
}
