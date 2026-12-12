import assert from 'node:assert/strict';
import fs from 'node:fs';
import {schoolDiagnosisProtection,buildReports,html,attachNumericProvenance,buildQuestionActionCrosswalk,buildSchoolStructureEvidence,buildSchoolReadinessEvidence,calculateSupportHours,calculateSupportBudget,classifySupportPriority,auditDeliberationFeedback,assertDeliberationMetricPresentation} from '../scripts/build-institution-reports.mjs';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const paths=['data/public-compare-school-directory-v1.json','data/public-2023-2025-school-records-v2.json','data/public-school-basics-2026-v1.json','data/research-stories-v1.json','data/regional-culture-stories-v1.json','data/history-participation-v12802.json'];
const data=paths.map(read);
const directory=data[0],history=data[1];
const known=new Set(Object.values(history.schoolIdsByYear).flat());
const added=directory.rows.find(r=>!known.has(r[0]))[0];
const cert={year:2026,scope:'public_valid_school_participation_v1',status:'complete',revision:'a'.repeat(32),schoolIds:[added]};
const percentiles=read('data/public-lv0-percentiles-v1.2.json');
const built=buildReports(...data,cert,'2026-12-08',percentiles);
assert.equal(built.manifest.targetYear,2027);
assert.equal(built.manifest.counts.school,directory.count);
assert.equal(built.manifest.recordedSchools,known.size+1);
assert.equal(built.manifest.unrecordedSchools,directory.count-known.size-1);
assert.ok(built.reports.some(r=>r.level==='school'&&!r.recordYears.length&&r.peerComparisonStatus==='group-comparison'));
assert.ok(built.reports.filter(r=>r.level==='school').every(r=>r.sections.some(s=>s.heading==='유사 학교 공개자료 비교')));
assert.ok(built.reports.filter(r=>r.level==='office').every(r=>r.sections.some(s=>s.heading==='유사 교육지원청 공개자료 비교')));
assert.equal(built.manifest.counts.province,17);
assert.equal(built.manifest.counts.ministry,1);
assert.equal(built.manifest.counts.national,1);
assert.equal(built.manifest.unmatched,0);
assert.equal(built.manifest.total,built.reports.length);
// The two historical analysis regions belong to one legally integrated education office.
const crosscheck=read('tests/fixtures/institution-office-name-crosscheck-20261208.json');
assert.equal(crosscheck.schema,'beagu.office-name-crosscheck.v1');
assert.equal(crosscheck.count,176);
assert.equal(crosscheck.rows.length,crosscheck.count);
assert.equal(new Set(crosscheck.rows.map(r=>r.region+'|'+r.directoryName)).size,crosscheck.count);
const expectedOffices=new Set(crosscheck.rows.map(r=>r.region+'|'+r.directoryName));
const officeReports=built.reports.filter(r=>r.level==='office');
assert.equal(officeReports.length,expectedOffices.size);
assert.ok(officeReports.every(r=>expectedOffices.has(r.region+'|'+r.name)));
const merged=built.reports.filter(r=>r.level==='province'&&['광주','전남'].includes(r.region));
assert.equal(merged.length,2);
assert.ok(merged.every(r=>r.name.includes('전남광주통합특별시교육청')&&r.sections.some(s=>s.heading==='2027년 행정체계와 분석 범위')&&r.sources.some(s=>s.url.includes('ordinSeq=2176285'))));
assert.ok(built.reports.find(r=>r.level==='province'&&r.region==='경기').sections.some(s=>s.heading==='2027년 관할 변경 대응'));
assert.ok(built.reports.filter(r=>['national','ministry'].includes(r.level)).every(r=>r.sections.some(s=>s.heading==='2027년 행정체계와 분석 범위')&&r.sections.some(s=>s.heading==='2027년 관할 변경 대응')));
const basicsByCode=new Map(data[2].rows.map(row=>[row[0],row]));
const allowed=new Set(['VERIFIED_LEGACY_RESTORATION','EXISTING_PUBLIC_VALUE_PRESERVED','VETTED_2025_EMPIRICAL_PERCENTILE']);
const publicYearsByCode=new Map(percentiles.rows.map(p=>[p.school_id,[2023,2024,2025].filter((y,i)=>allowed.has(p.statuses[i])&&typeof p.percentiles[i]==='number'&&Number.isFinite(p.percentiles[i])&&p.percentiles[i]>=0&&p.percentiles[i]<=100)]));
const urls=new Set(built.reports.map(r=>r.canonical));
assert.equal(urls.size,built.reports.length);
for(const r of built.reports){
 assert.equal(r.targetYear,2027);
 assert.match(r.title,/^2027학년도 /);
 assert.match(r.key,/^[a-zA-Z0-9/-]+$/);
 assert.ok(r.sections.some(s=>s.heading==='2027학년도 실행 일정과 환류'&&s.body.length===5&&s.body.at(-1).includes('2028년')));
 assert.ok(r.sections.some(s=>s.heading.includes('배구지수')&&s.body.join(' ').includes('자발적')));
 assert.ok(r.links.every(l=>urls.has(l.url)));
 assert.ok(r.sources.length>=4);
 // Only public research comparisons, never school-specific protected question results.
 if(r.level==='school'){
  const p=r.improvementPlan.structureEvidence,raw=basicsByCode.get(r.schoolCode);
  assert.equal(p.schoolCode,r.schoolCode);
  const ready=r.improvementPlan.readinessEvidence;
  assert.equal(ready.schoolCode,r.schoolCode);
  assert.deepEqual(ready.legacy.approvedYears,publicYearsByCode.get(r.schoolCode)??[]);
  assert.equal(ready.legacy.individualScoresIncluded,false);
  assert.ok(!Object.hasOwn(ready.legacy,'scores'));
  assert.equal(ready.staffing.baseline,null);
  assert.equal(ready.staffing.band,r.region==='재외한국학교'?'overseas-context':!raw?'unavailable':raw[2]<=10?'small-staff-check':'general-check');
  assert.ok(r.sections.some(z=>z.heading==='자체 공개기록과 인력지원 확인'&&z.provenance[0].sourceRefs.includes('P')&&z.provenance[1].sourceRefs.includes('B')));
  assert.equal(p.ownSurveyScoreStatus,'withheld-pending-verification');
  assert.ok(r.sections.some(z=>z.heading==='학교 공시 기반 구조 진단과 공개 범위'&&z.body.length===5));
  if(p.ratio){
   assert.equal(p.ratio.numerator,raw[1]);
   assert.equal(p.ratio.denominator,raw[2]);
   assert.equal(p.ratio.value,Math.round(10*raw[1]/raw[2])/10);
  }
  if(p.composition){
   assert.ok(raw[2]>=20&&raw[4]>=5&&raw[2]-raw[4]>=5);
   assert.equal(p.composition.numerator,raw[4]);
   assert.equal(p.composition.denominator,raw[2]);
   assert.equal(p.composition.value,Math.round(1000*raw[4]/raw[2])/10);
  }else assert.ok(['missing','suppressed'].includes(p.compositionStatus));
  assert.ok(r.numericProvenance.fieldSources['improvementPlan.structureEvidence'].includes('B'));
  const qs=r.improvementPlan.tasks.flatMap(t=>t.questionChecks);
  assert.equal(qs.length,7);
  assert.equal(new Set(qs.map(q=>q.id)).size,7);
  assert.ok(qs.every(q=>q.year===2025&&q.reference.sourceRef==='X'&&q.schoolMeasurement.status==='not-connected'&&q.schoolMeasurement.value===null&&q.schoolMeasurement.numerator===null&&q.schoolMeasurement.denominator===null));
  assert.ok(qs.every(q=>q.reference.groups.every(g=>g.percent===Math.round(1000*g.numerator/g.n)/10)));
  const z=r.sections.find(s=>s.heading==='문항별 연구 근거와 학교 확인 계획');
  assert.equal(z.body.length,14);
  assert.ok(z.provenance.every((p,i)=>p.sourceRefs.includes(i%2?'M6':'X')&&p.kind===(i%2?'proposal':'research-reference')));
 }else{
  const a=r.bottomUpActionSummary,c=a.structureCoverage;
  assert.equal(c.ratioAvailable+c.ratioUnavailable,a.schools);
  const ready=a.readinessCoverage;
  assert.equal(ready.legacyKnown+ready.legacyUnconfirmed,a.schools);
  assert.equal(ready.smallStaffCheck+ready.generalCheck+ready.staffingUnavailable+ready.overseasContext,a.schools);
  assert.ok(ready.approvedYears.every(y=>y.schools<=ready.legacyKnown));
  assert.ok(r.sections.some(z=>z.heading==='하위 학교 기록과 대체인력 확인 범위'&&z.provenance[0].sourceRefs.includes('P')&&z.provenance[1].sourceRefs.includes('B')));
  assert.equal(c.compositionAvailable+c.compositionSuppressed+c.compositionMissing,a.schools);
  assert.ok(r.sections.some(z=>z.heading==='학교 공시 근거의 확보 범위'));
  assert.equal(a.questionCoverage.length,7);
  assert.ok(a.questionCoverage.every(q=>q.plannedSchools===a.schools&&q.unmeasuredSchools===a.schools));
  assert.ok(a.actionGroups.every(g=>g.questionRefs.length>0&&g.questionRefs.every(q=>q.supportRoute&&q.year===2025)));
  assert.equal(a.actionGroups.reduce((n,g)=>n+g.schools*g.questionRefs.length,0),a.schools*7);
 }
 assert.equal(r.numericProvenance.schema,'beagu.numeric-provenance.v1');
 const catalogue=r.numericProvenance.catalog;
 for(const sect of r.sections){
  assert.equal(sect.provenance.length,sect.body.length);
  for(const p of sect.provenance){
   assert.ok(p.kind&&p.method&&p.sourceRefs.length);
   assert.ok(p.sourceRefs.every(id=>['label','url','dataset','version','method','limit'].every(k=>typeof catalogue[id]?.[k]==='string'&&catalogue[id][k].length>0)));
  }
 }
 for(const refs of Object.values(r.numericProvenance.fieldSources))assert.ok(refs.every(id=>catalogue[id]));
 const rendered=html(r);
 assert.ok(rendered.includes(r.canonical));
 assert.ok(rendered.includes('2027학년도'));
 assert.ok(rendered.includes('비공식 개선 제안'));
 assert.ok(!rendered.includes('service_role'));
 assert.ok(rendered.includes('수치별 출처·기준·산출 방법'));
 for(const sect of r.sections)for(const p of sect.provenance)for(const id of p.sourceRefs){
  assert.ok(rendered.includes('id="source-'+id+'"'));
  assert.ok(rendered.includes('href="#source-'+id+'"'));
 }
}
assert.throws(()=>buildReports(...data,{...cert,schoolIds:['ZZZZZZZ']},'2026-12-08',percentiles),/UNMATCHED_RECORDS/);
assert.throws(()=>buildReports(...data,{...cert,status:'pending'},'2026-12-08',percentiles),/CERTIFICATE_INVALID/);
assert.throws(()=>buildReports(...data,{...cert,schoolIds:[added,added]},'2026-12-08',percentiles),/CERTIFICATE_INVALID/);
const sample=built.reports.find(r=>r.name==='명주초등학교'&&r.region==='강원');
assert.ok(sample);
assert.ok(sample.sections.find(s=>s.heading==='학교의 기록과 진단 범위').provenance[0].sourceRefs.includes('B'));
assert.ok(sample.sections.find(s=>s.heading==='유사 학교 공개자료 비교').provenance.every(p=>p.sourceRefs.includes('P')));
assert.equal(sample.numericProvenance.catalog.C.version,cert.revision);
assert.ok(sample.numericProvenance.catalog.B.version.includes('schoolinfo-2026-certified-v1'));
assert.ok(sample.sections.find(s=>s.heading==='2027학년도 실행 일정과 환류').provenance.every(p=>p.kind==='proposal'));
const [d,h,b,re,reg,hist]=data;
assert.throws(()=>attachNumericProvenance({level:'school',sections:[{heading:'새 미검증 수치',body:['95%']} ]},{directory:d,history:h,basics:b,research:re,regional:reg,historical:hist,cert,percentiles}),/MISSING_NUMERIC_PROVENANCE_RULE/);
const structure=sample.improvementPlan.structureEvidence;
assert.equal(structure.ratio.value,13.9);
assert.equal(structure.composition.value,14.7);
for(const [teachers,secondGrade,status] of [[10,5,'suppressed'],[20,4,'suppressed'],[20,16,'suppressed'],[20,5,'available'],[20,21,'missing'],[0,0,'missing'],[null,null,'missing']]){
 const p=buildSchoolStructureEvidence({id:'test',students:100,teachers,secondGrade});
 assert.equal(p.compositionStatus,status);
 assert.equal(Boolean(p.composition),status==='available');
 if(!teachers)assert.equal(p.ratio,null);
}
const nationalStructure=built.reports.find(r=>r.level==='national').bottomUpActionSummary.structureCoverage;
const schoolStructures=built.reports.filter(r=>r.level==='school').map(r=>r.improvementPlan.structureEvidence);
assert.equal(nationalStructure.ratioAvailable,schoolStructures.filter(p=>p.ratio).length);
for(const status of ['available','suppressed','missing'])assert.equal(nationalStructure['composition'+status[0].toUpperCase()+status.slice(1)],schoolStructures.filter(p=>p.compositionStatus===status).length);
const nationalReady=built.reports.find(r=>r.level==='national').bottomUpActionSummary.readinessCoverage;
const childReadiness=built.reports.filter(r=>r.level==='school').map(r=>r.improvementPlan.readinessEvidence);
assert.equal(nationalReady.legacyKnown,childReadiness.filter(p=>p.legacy.approvedYears.length).length);
for(const y of nationalReady.approvedYears)assert.equal(y.schools,childReadiness.filter(p=>p.legacy.approvedYears.includes(y.year)).length);
assert.deepEqual(sample.improvementPlan.readinessEvidence.legacy.approvedYears,[2023,2024]);
assert.throws(()=>buildSchoolReadinessEvidence({id:'test'},[2026]),/READINESS_YEARS_INVALID/);
assert.throws(()=>buildSchoolReadinessEvidence({id:'test'},[2024,2024]),/READINESS_YEARS_INVALID/);
const q11=sample.improvementPlan.tasks.flatMap(t=>t.questionChecks).find(q=>q.id==='Q11');
assert.equal(q11.reference.groups[0].numerator,943);
assert.equal(q11.reference.groups[0].n,1186);
assert.equal(q11.reference.groups[0].percent,79.5);
const bad=structuredClone(hist);
bad.research.topics[0].comparisons[0].groups[0].n=0;
assert.throws(()=>buildQuestionActionCrosswalk(bad),/QUESTION_CROSSWALK_INVALID/);

// RESOURCE_PLAN_CONTRACT_START
for(const r of built.reports){
 if(r.level==='school'){
  const p=r.improvementPlan.supportResourcePlan;
  assert.equal(p.schoolCode,r.schoolCode);
  assert.equal(p.band,r.improvementPlan.readinessEvidence.staffing.band);
  assert.equal(p.status,'proposed-unmeasured');
  assert.equal(p.estimatedHours,null);
  assert.equal(p.estimatedBudget,null);
  assert.equal(p.budgetCalculation.budget,null);
  assert.ok(Object.values(p.budgetInputs).every(v=>v===null));
  assert.ok(p.resources.every(v=>v.status==='unmeasured'&&v.requiredHours===null&&v.gapHours===null&&v.eventsPerWeek===null&&v.minutesPerEvent===null&&v.existingSupportHours===null));
  const sect=r.sections.find(s=>s.heading==='2027년 지원시간·자원 산정 계획');
  assert.ok(sect&&sect.provenance.every(p=>p.kind==='proposal'&&p.sourceRefs.includes('M8')));
  assert.ok(r.numericProvenance.fieldSources['improvementPlan.supportResourcePlan'].includes('M8'));
 }else{
  const p=r.bottomUpActionSummary.resourcePlanning;
  assert.equal(p.plannedSchools,r.bottomUpActionSummary.schools);
  assert.equal(p.measuredSchools,0);
  assert.equal(p.estimatedHours,null);
  assert.equal(p.estimatedBudget,null);
  const sect=r.sections.find(s=>s.heading==='하위 학교 지원시간·예산 산정 및 환류');
  assert.ok(sect&&sect.provenance[0].kind==='derived-proposal-count'&&sect.provenance.slice(1).every(p=>p.kind==='proposal'&&p.sourceRefs.includes('M8')));
 }
}
for(const [input,expected] of [
 [{eventsPerWeek:12,minutesPerEvent:30,existingSupportHours:2},4],
 [{eventsPerWeek:0,minutesPerEvent:30,existingSupportHours:2},0],
 [{eventsPerWeek:null,minutesPerEvent:30,existingSupportHours:2},null],
 [{eventsPerWeek:4,minutesPerEvent:15,existingSupportHours:5},0]
])assert.equal(calculateSupportHours(input).gapHours,expected);
assert.throws(()=>calculateSupportHours({eventsPerWeek:-1,minutesPerEvent:5,existingSupportHours:0}),/SUPPORT_INPUT_INVALID/);
for(const [input,expected] of [
 [{weeklyGapHours:4,weeks:20,hourlyRate:30000,otherCosts:100000},2500000],
 [{weeklyGapHours:null,weeks:20,hourlyRate:30000,otherCosts:100000},null],
 [{weeklyGapHours:4,weeks:20,hourlyRate:null,otherCosts:0},null],
 [{weeklyGapHours:0,weeks:20,hourlyRate:30000,otherCosts:0},0]
])assert.equal(calculateSupportBudget(input).budget,expected);
for(const key of ['weeklyGapHours','weeks','hourlyRate','otherCosts'])assert.throws(()=>calculateSupportBudget({...{weeklyGapHours:4,weeks:20,hourlyRate:30000,otherCosts:100000},[key]:-1}),/SUPPORT_BUDGET_INPUT_INVALID/);
for(const level of ['school','office','province','ministry','national']){
 const rendered=html(built.reports.find(r=>r.level===level));
 assert.ok(rendered.includes('id="source-M8"')&&rendered.includes('href="#source-M8"'));
}
// RESOURCE_PLAN_CONTRACT_END

// PRIORITY_PROTOCOL_CONTRACT_START
for(const r of built.reports){
 if(r.level==='school'){
  const p=r.improvementPlan.priorityProtocol;
  assert.equal(p.schoolCode,r.schoolCode);
  assert.equal(p.status,'unassessed');
  assert.equal(p.observedSchoolRisk,null);
  assert.equal(p.metricBaseline,null);
  assert.ok(Object.values(p.inputs).every(v=>v===null));
  assert.equal(new Set(p.stages.map(s=>s.id)).size,5);
  assert.ok(p.sourceRefs.every(id=>r.numericProvenance.catalog[id]));
  assert.equal(p.sourceRefs.includes('M9'),r.region!=='재외한국학교');
  const sect=r.sections.find(s=>s.heading==='긴급성·중요도에 따른 조건부 대응');
  assert.ok(sect&&sect.provenance.every(p=>p.kind==='proposal'&&p.sourceRefs.includes('M3')));
 }else{
  const p=r.bottomUpActionSummary.priorityPlanning;
  assert.equal(p.protocolSchools,r.bottomUpActionSummary.schools);
  assert.equal(p.unassessedSchools,p.protocolSchools);
  assert.equal(p.actualUrgentSchools,null);
  assert.equal(p.actualSupportGapSchools,null);
  const sect=r.sections.find(s=>s.heading==='하위 학교 우선지원 판단과 보호 환류');
  assert.ok(sect&&sect.provenance[0].kind==='derived-proposal-count');
 }
}
for(const [urgentSafetyConcern,verifiedSupportGap,verifiedRecurringBarrier,expected] of [
 [true,null,null,'immediate-protection-route'],[null,true,true,'unassessed'],
 [false,true,null,'priority-support-review'],[false,null,true,'unassessed'],
 [false,false,true,'planned-improvement'],[false,false,null,'unassessed'],
 [false,false,false,'routine-monitoring'],[null,null,null,'unassessed']
])assert.equal(classifySupportPriority({urgentSafetyConcern,verifiedSupportGap,verifiedRecurringBarrier}),expected);
assert.throws(()=>classifySupportPriority({urgentSafetyConcern:0,verifiedSupportGap:false,verifiedRecurringBarrier:false}),/PRIORITY_INPUT_INVALID/);
for(const level of ['school','office','province','ministry','national']){
 const r=built.reports.find(r=>r.level===level&&r.region!=='재외한국학교');
 const rendered=html(r);
 assert.ok(rendered.includes('id="source-M9"')&&rendered.includes('href="#source-M9"'));
}
// PRIORITY_PROTOCOL_CONTRACT_END

// FISCAL_CONTEXT_CONTRACT
const fiscalSchools=built.reports.filter(r=>r.level==='school');
const fiscalParents=built.reports.filter(r=>r.level!=='school');
const fiscalGyeonggi=fiscalParents.find(r=>r.level==='province'&&r.region==='경기');
const fiscalExpected={'경기':{refs:['F1','F2'],amounts:[59,8,47]},'부산':{refs:['F4','F30'],amounts:[22,148]},'경남':{refs:['F5'],amounts:[24,21]},'강원':{refs:['F6','F7'],amounts:[2,0.18,2.6,2.2]},'충북':{refs:['F8','F9'],amounts:[5,2,6,39]},'경북':{refs:['F10','F11'],amounts:[296,64]},'제주':{refs:['F12','F13'],amounts:[2126,732]},'대구':{refs:['F14'],amounts:[4898,786]},'세종':{refs:['F15','F16'],amounts:[190,170]},'인천':{refs:['F17','F19','F18'],amounts:[62,6454,597]},'전북':{refs:['F20','F21'],amounts:[39,22,60]},'울산':{refs:['F22','F24','F23'],amounts:[17,41]},'대전':{refs:['F25','F26','F27'],amounts:[109,169]},'서울':{refs:['F28','F29'],amounts:[68]}};
for(const r of fiscalSchools){
 const f=r.improvementPlan.fiscalContext;
 assert.equal(f.schoolCode,r.schoolCode);
 assert.equal(f.schoolAllocation,null);
 assert.equal(f.schoolExpenditure,null);
 assert.equal(f.fundingGap,null);
 assert.equal(Boolean(f.regionalReference),Boolean(fiscalExpected[r.region]));
 assert.ok(!f.regionalReference||f.regionalReference.programIds.length===fiscalExpected[r.region].amounts.length&&!Object.hasOwn(f.regionalReference,'amountEok'));
 if(f.regionalReference)assert.deepEqual(f.regionalReference.sourceRefs,fiscalExpected[r.region].refs);
 const z=r.sections.find(s=>s.heading==='공식 지원재원 확인 범위');
 assert.ok(z&&z.provenance.every(p=>p.sourceRefs.every(id=>r.numericProvenance.catalog[id])));
}
for(const r of fiscalParents){
 const f=r.bottomUpActionSummary.fiscalCoverage;
 assert.equal(f.referenceSchools+f.unlinkedSchools+f.overseasSchools,r.bottomUpActionSummary.schools);
 assert.equal(f.schoolAllocationVerified,0);
 assert.equal(Boolean(r.fiscalProposal),r.level==='province'&&Boolean(fiscalExpected[r.region]));
 if(r.fiscalProposal){assert.deepEqual(r.fiscalProposal.programs.map(p=>p.amountEok),fiscalExpected[r.region].amounts);assert.equal(r.fiscalProposal.total,null);assert.equal(r.fiscalProposal.approvedAmount,null);assert.equal(r.fiscalProposal.actualExpenditure,null);const h=html(r);for(const ref of fiscalExpected[r.region].refs)assert.ok(h.includes('href="#source-'+ref+'"'));}
}
assert.deepEqual(fiscalGyeonggi.fiscalProposal.programs.map(p=>p.amountEok),[59,8,47]);
assert.equal(fiscalGyeonggi.fiscalProposal.total,null);
assert.equal(fiscalGyeonggi.fiscalProposal.approvedAmount,null);
assert.equal(fiscalGyeonggi.fiscalProposal.actualExpenditure,null);
assert.equal(fiscalParents.find(r=>r.level==='national').bottomUpActionSummary.fiscalCoverage.referenceSchools,fiscalSchools.filter(r=>fiscalExpected[r.region]).length);
const fiscalHtml=html(fiscalGyeonggi);
assert.ok(['59억 원','8억 원','47억 원'].every(v=>fiscalHtml.includes(v)));
assert.ok(fiscalHtml.includes('href="#source-F1"')&&fiscalHtml.includes('href="#source-F2"'));
const busanBudget=fiscalParents.find(r=>r.level==='province'&&r.region==='부산');
assert.equal(busanBudget.fiscalProposal.programs[1].amountKind,'increase-not-total');
assert.equal(busanBudget.fiscalProposal.decisionEvidenceStatus,'plenary-passed-reported');
assert.equal(busanBudget.fiscalProposal.approvedAmount,null);
assert.equal(busanBudget.fiscalProposal.actualExpenditure,null);
const busanStatus=busanBudget.sections.find(s=>s.heading==='공식 재원 근거와 지원 수요 연결');
const busanStatusIndex=busanStatus.body.findIndex(p=>p.startsWith('의결 확인'));
assert.ok(busanStatus.body[busanStatusIndex].includes('본회의 통과 보도')&&busanStatus.body[busanStatusIndex].includes('최종 의결액·실제 집행은 미확인'));
assert.deepEqual(busanStatus.provenance[busanStatusIndex].sourceRefs,['F30']);
assert.equal(busanStatus.provenance[busanStatusIndex].kind,'reported-review-status');
assert.ok(html(busanBudget).includes('href="#source-F30"'));
for(const r of fiscalSchools.filter(r=>r.region==='부산')){
 assert.equal(r.improvementPlan.fiscalContext.schoolAllocation,null);
 assert.ok(r.improvementPlan.fiscalContext.sourceRefs.includes('F30'));
}
assert.equal(fiscalParents.find(r=>r.level==='province'&&r.region==='경남').fiscalProposal.programs[1].amountKind,'bundled-proposal');
const gangwonFiscal=fiscalParents.find(r=>r.level==='province'&&r.region==='강원');
assert.deepEqual(gangwonFiscal.fiscalProposal.programs.map(p=>p.amountEok),[2,0.18,2.6,2.2]);
assert.ok(['0.18억 원','2.6억 원','2.2억 원','1,800만원','2억6천만원','2억2천만원'].every(v=>html(gangwonFiscal).includes(v)));
assert.equal(gangwonFiscal.fiscalProposal.stage,'submitted-proposal');
assert.equal(gangwonFiscal.fiscalProposal.decisionDate,'2026-12-11');
assert.equal(gangwonFiscal.fiscalProposal.programs[0].amountKind,'bundled-proposal');
assert.ok(fiscalSchools.filter(r=>r.region==='강원').every(r=>r.improvementPlan.fiscalContext.schoolAllocation===null&&!JSON.stringify(r.improvementPlan.fiscalContext).includes('amountEok')));

const chungbukFiscal=fiscalParents.find(r=>r.level==='province'&&r.region==='충북');
assert.equal(chungbukFiscal.fiscalProposal.stage,'submitted-proposal');
assert.equal(chungbukFiscal.fiscalProposal.decisionDate,'2026-12-15');
assert.equal(chungbukFiscal.fiscalProposal.programs[3].amountKind,'bundled-proposal');
assert.ok(chungbukFiscal.fiscalProposal.programs.every(p=>p.officialProgramCode===null));
assert.ok(['5억 원','2억 원','6억 원','39억 원','개별 사업 조정액 미확인'].every(v=>html(chungbukFiscal).includes(v)));
assert.ok(fiscalSchools.filter(r=>r.region==='충북').every(r=>r.improvementPlan.fiscalContext.schoolAllocation===null&&r.improvementPlan.fiscalContext.eligibilityStatus==='not-verified'&&!JSON.stringify(r.improvementPlan.fiscalContext).includes('amountEok')));
assert.ok(fiscalParents.filter(r=>r.level!=='province').every(r=>!r.fiscalProposal));


for(const region of ['경북','제주']){
 const r=fiscalParents.find(x=>x.level==='province'&&x.region===region);
 assert.equal(r.fiscalProposal.decisionDate,'2026-12-09');
 assert.ok(r.fiscalProposal.programs.every(p=>p.amountKind==='bundled-proposal'&&p.officialProgramCode===null));
 assert.ok(html(r).includes('최종 결과 미확인'));
 for(const p of r.fiscalProposal.programs)assert.ok(html(r).includes(p.name));
 assert.ok(fiscalSchools.filter(x=>x.region===region).every(x=>x.improvementPlan.fiscalContext.schoolAllocation===null&&!JSON.stringify(x.improvementPlan.fiscalContext).includes('amountEok')));
}
assert.ok(html(fiscalParents.find(x=>x.level==='province'&&x.region==='제주')).includes('학교지원센터·행정업무 경감 개별 사업비 미제공'));

const daeguFiscal=fiscalParents.find(r=>r.level==='province'&&r.region==='대구');
assert.deepEqual(daeguFiscal.fiscalProposal.programs.map(p=>p.amountEok),[4898,786]);
assert.ok(daeguFiscal.fiscalProposal.programs.every(p=>p.amountKind==='bundled-proposal'&&p.officialProgramCode===null));
assert.equal(daeguFiscal.fiscalProposal.decisionDate,'2026-12-14');
assert.ok(['4,898억 원','786억 원','실제 학교운영기본경비는 전년 수준 동결','교육권보호센터 개별 사업비 미제공'].every(v=>html(daeguFiscal).includes(v)));
assert.ok(daeguFiscal.sections.find(s=>s.heading==='공식 재원 근거와 지원 수요 연결').provenance.filter(p=>p.kind==='official-budget-proposal').every(p=>p.sourceRefs.includes('F14')));
assert.ok(fiscalSchools.filter(r=>r.region==='대구').every(r=>r.improvementPlan.fiscalContext.schoolAllocation===null&&r.improvementPlan.fiscalContext.eligibilityStatus==='not-verified'&&!JSON.stringify(r.improvementPlan.fiscalContext).includes('amountEok')));

const sejongFiscal=fiscalParents.find(r=>r.level==='province'&&r.region==='세종');
assert.deepEqual(sejongFiscal.fiscalProposal.programs.map(p=>p.amountEok),[190,170]);
assert.ok(sejongFiscal.fiscalProposal.programs.every(p=>p.amountKind==='bundled-proposal'&&p.officialProgramCode===null));
assert.equal(sejongFiscal.fiscalProposal.stage,'submitted-proposal');
assert.equal(sejongFiscal.fiscalProposal.decisionDate,'2026-12-15');
assert.ok(['190억 원','170억 원','학교지원본부 개별 사업비 미제공','예결특위 수정가결','개별 사업 조정액 미확인'].every(v=>html(sejongFiscal).includes(v)));
assert.ok(sejongFiscal.sections.find(s=>s.heading==='공식 재원 근거와 지원 수요 연결').provenance.filter(p=>p.kind==='official-budget-proposal').every(p=>p.sourceRefs.includes('F15')));
assert.ok(sejongFiscal.sections.find(s=>s.heading==='공식 재원 근거와 지원 수요 연결').provenance.some(p=>p.sourceRefs.includes('F16')));
assert.ok(fiscalSchools.filter(r=>r.region==='세종').every(r=>r.improvementPlan.fiscalContext.schoolAllocation===null&&r.improvementPlan.fiscalContext.eligibilityStatus==='not-verified'&&!JSON.stringify(r.improvementPlan.fiscalContext).includes('amountEok')));

const jeonbukFiscal=fiscalParents.find(r=>r.level==='province'&&r.region==='전북');
assert.deepEqual(jeonbukFiscal.fiscalProposal.programs.map(p=>p.amountEok),[39,22,60]);
assert.equal(jeonbukFiscal.fiscalProposal.decisionDate,'2026-12-14');
assert.equal(jeonbukFiscal.fiscalProposal.stage,'submitted-proposal');
assert.ok(jeonbukFiscal.fiscalProposal.programs.every(p=>p.officialProgramCode===null));
assert.equal(jeonbukFiscal.fiscalProposal.programs[2].amountKind,'bundled-proposal');
assert.deepEqual(jeonbukFiscal.fiscalProposal.programs[2].questionRefs,['Q19','Q21']);
assert.ok(['39억 원','22억 원','60억 원','교직원 숙의 전용액이 아닌 복합 항목','실제 의결 미확인'].every(v=>html(jeonbukFiscal).includes(v)));
assert.ok(jeonbukFiscal.sections.find(s=>s.heading==='공식 재원 근거와 지원 수요 연결').provenance.filter(p=>p.kind==='official-budget-proposal').every(p=>p.sourceRefs.includes('F20')));
for(const r of fiscalSchools.filter(r=>r.region==='전북')){
 const f=r.improvementPlan.fiscalContext;
 assert.equal(f.eligibilityStatus,'not-verified');
 assert.equal(f.schoolAllocation,null);
 assert.ok(!JSON.stringify(f).includes('amountEok'));
}

// PROJECT_RATIONALE_CONTRACT
for(const r of built.reports){
 const z=r.projectRationale;assert.equal(z.validationStatus,'independent-validation-required');assert.equal(z.effectEstimate,null);assert.equal(z.schoolLegalFinding,null);
 assert.ok(z.entries.every(e=>e.sourceRefs.length&&e.sourceRefs.every(id=>r.numericProvenance.catalog[id])));
 const sec=r.sections.find(s=>s.heading==='배구지수의 연구 정당성과 공개 책임');
 assert.deepEqual(sec.body,z.entries.map(e=>e.text));
 assert.ok(sec.provenance.every((p,i)=>JSON.stringify(p.sourceRefs)===JSON.stringify(z.entries[i].sourceRefs)&&p.kind===z.entries[i].kind));
 assert.ok(z.sourceRefs.includes('PS1')&&z.sourceRefs.includes('PS6')&&z.sourceRefs.includes('LR4'));
 if(r.level==='school'){assert.deepEqual(z,r.improvementPlan.projectRationale);assert.equal(z.lawScope,r.region==='재외한국학교'?'local-law-unverified':'domestic-reference-not-legal-opinion');if(r.region==='재외한국학교')assert.ok(!z.sourceRefs.includes('LR1')&&!z.sourceRefs.includes('LR2'));}
 else{const c=r.bottomUpActionSummary.rationaleCoverage;assert.equal(c.linkedSchools,r.bottomUpActionSummary.schools);assert.equal(c.domesticReferences+c.overseasReviewPending,c.linkedSchools);assert.equal(c.verifiedEffects,null);assert.equal(c.legalViolationCount,null);}
}
for(const r of [built.reports.find(x=>x.level==='school'&&x.region==='서울'),built.reports.find(x=>x.level==='school'&&x.region==='재외한국학교'),...['office','province','ministry','national'].map(l=>built.reports.find(x=>x.level===l))]){
 const h=html(r),z=r.projectRationale;assert.ok(z.entries.every(e=>h.includes(e.text)&&e.sourceRefs.every(id=>h.includes('href="#source-'+id+'"'))));
}

// PROJECT_VALIDATION_GATES_CONTRACT
for(const r of built.reports){
 const z=r.projectRationale,g=z.validationGates,sec=r.sections.find(s=>s.heading==='배구지수의 연구 정당성과 공개 책임');
 assert.deepEqual(g.map(x=>x.id),['content','construct','invariance','representation','impact','protection']);
 assert.ok(g.every(x=>x.status==='not-verified'&&x.result===null&&x.sample===null&&x.analysisId===null&&x.check&&x.decision));
 assert.ok(g.every(x=>x.sourceRefs.every(id=>r.numericProvenance.catalog[id])&&z.entries.some(e=>e.id==='validate-'+x.id&&e.kind==='proposal'&&JSON.stringify(e.sourceRefs)===JSON.stringify(x.sourceRefs)&&e.text.includes(x.decision))));
 assert.ok(['PS7','PS8','V1','V2','V3'].every(id=>z.sourceRefs.includes(id)&&r.numericProvenance.catalog[id].version&&r.numericProvenance.catalog[id].method&&r.numericProvenance.catalog[id].limit));
 assert.ok(sec.provenance.every((p,i)=>JSON.stringify(p.sourceRefs)===JSON.stringify(z.entries[i].sourceRefs)));
 assert.ok(z.entries.find(e=>e.id==='school-voice-evidence').text.includes('약한 양의 관계'));
 if(r.level==='school')assert.deepEqual(z,r.improvementPlan.projectRationale);
 if(r.region==='재외한국학교')assert.ok(!z.sourceRefs.includes('LR1')&&!z.sourceRefs.includes('LR2'));
}
for(const r of [built.reports.find(x=>x.level==='school'&&x.region==='서울'),built.reports.find(x=>x.level==='school'&&x.region==='재외한국학교'),...['office','province','ministry','national'].map(l=>built.reports.find(x=>x.level===l))]){
 const h=html(r);
 assert.ok(r.projectRationale.entries.filter(e=>e.id==='school-voice-evidence'||e.id.startsWith('validate-')).every(e=>h.includes(e.text)&&e.sourceRefs.every(id=>h.includes('href="#source-'+id+'"'))));
}

// DELIBERATION_CONTRACT
for(const r of built.reports){
 const d=r.deliberativePlan,z=r.sections.find(s=>s.heading==='상향식 숙의민주적 교직문화 — 연구 근거와 실행');
 assert.equal(d.status,'proposal-unmeasured');
 assert.equal(d.measuredCulture,null);assert.equal(d.effectEstimate,null);
 assert.equal(d.references.length,10);
 assert.deepEqual(z.body,d.entries.map(e=>e.text));
 assert.ok(z.provenance.every((p,i)=>p.kind===d.entries[i].kind&&JSON.stringify(p.sourceRefs)===JSON.stringify(d.entries[i].sourceRefs)));
 assert.ok(d.entries.every(e=>e.sourceRefs.every(id=>r.numericProvenance.catalog[id])));
 assert.ok(d.metrics.length===6&&d.metrics.every(m=>m.status==='unmeasured'&&m.observedNumerator===null&&m.observedDenominator===null&&m.observedValue===null&&m.numerator&&m.denominator&&m.guard));
 assert.ok(d.references.filter(e=>e.year===2025).every(e=>e.groups.every(g=>g.value===Math.round(1000*g.numerator/g.denominator)/10)&&e.method&&e.limit&&e.sourceVersion));
 assert.ok(d.references.filter(e=>e.year===2026).every(e=>e.sample&&e.method&&e.limit&&e.source&&e.sourceVersion));
 assert.ok(d.sourceRefs.includes('DD1')&&d.sourceRefs.includes('DD2')&&d.sourceRefs.includes('X')&&d.sourceRefs.includes('T'));
 if(r.level==='school'){assert.equal(d.schoolCode,r.schoolCode);assert.deepEqual(d,r.improvementPlan.deliberativePlan);}
 else{const c=r.bottomUpActionSummary.deliberationCoverage;assert.equal(c.linkedSchools,r.bottomUpActionSummary.schools);assert.equal(c.measuredSchools,null);assert.equal(c.verifiedNeeds,null);assert.equal(c.verifiedEffects,null);}
}
const delNat=built.reports.find(r=>r.level==='national').deliberativePlan;
assert.deepEqual(delNat.references.find(x=>x.id==='2025-Q19').groups.map(g=>[g.numerator,g.denominator]),[[745,871],[796,1614]]);
assert.deepEqual(delNat.references.find(x=>x.id==='2025-Q21').groups.map(g=>[g.numerator,g.denominator]),[[761,1031],[411,1031]]);
assert.ok(delNat.references.find(x=>x.id==='2026-H001·H012 관련 분석').text.includes('0.265점')&&delNat.references.find(x=>x.id==='2026-H001·H012 관련 분석').text.includes('0.349점'));
for(const r of [built.reports.find(x=>x.level==='school'&&x.region==='서울'),built.reports.find(x=>x.level==='school'&&x.region==='재외한국학교'),...['office','province','ministry','national'].map(l=>built.reports.find(x=>x.level===l))]){
 const h=html(r);
 assert.ok(r.deliberativePlan.entries.every(e=>h.includes(e.text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'))&&e.sourceRefs.every(id=>h.includes('href="#source-'+id+'"'))));
}

// DELIBERATION_FOLLOWUP_CONTRACT
const fbase={urgent:false,received:true,scopeExplained:true,alternativesReviewed:true,dissentProtected:true,reasonGiven:true,reviewRouteGiven:true,resultNotified:true,nextReviewAgreed:true,implementationVerified:false,recipientAcknowledged:false,recipientFinalResponse:false,outcome:'accepted'};
const cases=[
 [{},'implementation-pending'],
 [{implementationVerified:true},'implementation-confirmed'],
 [{outcome:'modified',implementationVerified:true},'implementation-confirmed'],
 [{outcome:'declined',implementationVerified:true},'reasoned-nonadoption-not-success'],
 [{outcome:'deferred',implementationVerified:true},'deferred-open'],
 [{outcome:'deferred',nextReviewAgreed:false},'review-date-missing'],
 [{outcome:'referred'},'referral-unconfirmed'],
 [{outcome:'referred',recipientAcknowledged:true},'referred-open'],
 [{outcome:'referred',recipientAcknowledged:true,recipientFinalResponse:true,implementationVerified:true},'referral-response-confirmed-not-implementation'],
 [{outcome:'withdrawn'},'withdrawn-not-success'],
 [{outcome:'pending'},'open-review'],
 [{dissentProtected:false},'deliberation-incomplete'],
 [{reasonGiven:false},'feedback-incomplete'],
 [{reviewRouteGiven:false},'feedback-incomplete'],
 [{resultNotified:false},'feedback-incomplete'],
 [{received:false},'receipt-unconfirmed'],
 [{urgent:true,received:false},'urgent-protection-first']
];
assert.equal(auditDeliberationFeedback(null),'unmeasured');
for(const [patch,status] of cases)assert.equal(auditDeliberationFeedback({...fbase,...patch}),status);
assert.throws(()=>auditDeliberationFeedback({...fbase,identifier:'not-allowed'}),/DELIBERATION_FEEDBACK_INVALID/);
assert.throws(()=>auditDeliberationFeedback({...fbase,received:null}),/DELIBERATION_FEEDBACK_INVALID/);
for(const r of built.reports){
 const d=r.deliberativePlan,f=d.followup,z=r.sections.find(s=>s.heading==='상향식 숙의민주적 교직문화 — 연구 근거와 실행');
 assert.equal(f.status,'proposed-internal-process');
 assert.equal(f.actualCaseCount,null);assert.equal(f.actualClosureCount,null);assert.equal(f.actualImplementationCount,null);
 assert.ok(f.measures.length===3&&f.measures.every(m=>m.period===null&&m.observedNumerator===null&&m.observedDenominator===null&&m.observedValue===null&&m.status==='unmeasured'));
 assert.ok(f.referenceIds.every(id=>d.references.some(x=>x.id===id)));
 assert.ok(f.entries.every(e=>z.body.includes(e.text)&&e.sourceRefs.every(id=>r.numericProvenance.catalog[id])));
 assert.ok(r.numericProvenance.catalog.DD3.version&&r.numericProvenance.catalog.DD3.limit);
 if(r.level==='school')assert.deepEqual(f,r.improvementPlan.deliberativePlan.followup);
 else{const c=r.bottomUpActionSummary.deliberationCoverage;assert.equal(c.followupPlanSchools,r.bottomUpActionSummary.schools);assert.equal(c.actualCaseCount,null);assert.equal(c.actualImplementationCount,null);}
}
for(const r of [built.reports.find(x=>x.level==='school'&&x.region==='서울'),built.reports.find(x=>x.level==='school'&&x.region==='재외한국학교'),...['office','province','ministry','national'].map(l=>built.reports.find(x=>x.level===l))]){
 const h=html(r);
 assert.ok(r.deliberativePlan.followup.entries.every(e=>h.includes(e.text)&&e.sourceRefs.every(id=>h.includes('href="#source-'+id+'"'))));
}


const ulsanFiscal=fiscalParents.find(r=>r.level==='province'&&r.region==='울산');
assert.deepEqual(ulsanFiscal.fiscalProposal.programs.map(p=>p.amountEok),[17,41]);
assert.equal(ulsanFiscal.fiscalProposal.stage,'submitted-proposal');
assert.equal(ulsanFiscal.fiscalProposal.decisionDate,'2026-12-11');
assert.equal(ulsanFiscal.fiscalProposal.approvedAmount,null);
assert.ok(ulsanFiscal.fiscalProposal.programs.every(p=>p.officialProgramCode===null));
assert.ok(ulsanFiscal.sections.find(s=>s.heading==='공식 재원 근거와 지원 수요 연결').provenance.filter(p=>p.kind==='official-budget-proposal').every(p=>p.sourceRefs.includes('F22')));
assert.ok(html(ulsanFiscal).includes('17억 원')&&html(ulsanFiscal).includes('41억 원'));
for(const r of fiscalSchools.filter(r=>r.region==='울산')){
 const f=r.improvementPlan.fiscalContext;
 assert.equal(f.schoolAllocation,null);assert.equal(f.schoolExpenditure,null);assert.equal(f.eligibilityStatus,'not-verified');
 assert.ok(!JSON.stringify(f).includes('amountEok'));
 assert.deepEqual(f.regionalReference.sourceRefs,['F22','F24','F23']);
 assert.ok(f.regionalReference.programNames.includes('학교지원센터 운영'));
}

console.log('PASS institution reports 2027: synthetic certificate, coverage, links, calendar and fail-closed cases');

// INCHEON_FISCAL_CONTRACT
const incheonFiscal=fiscalParents.find(r=>r.level==='province'&&r.region==='인천');
assert.deepEqual(incheonFiscal.fiscalProposal.programs.map(p=>p.amountEok),[62,6454,597]);
assert.ok(incheonFiscal.fiscalProposal.programs.every(p=>p.amountKind==='bundled-proposal'&&p.officialProgramCode===null));
assert.equal(incheonFiscal.fiscalProposal.stage,'submitted-proposal');
assert.equal(incheonFiscal.fiscalProposal.decisionDate,'2026-12-15');
assert.equal(incheonFiscal.fiscalProposal.approvedAmount,null);
assert.ok(incheonFiscal.sections.find(s=>s.heading==='공식 재원 근거와 지원 수요 연결').provenance.some(p=>p.sourceRefs.includes('F18')));
assert.ok(['62억 원','6,454억 원','597억 원','상임위 심사 확인'].every(v=>html(incheonFiscal).includes(v)));
assert.ok(fiscalSchools.filter(r=>r.region==='인천').every(r=>r.improvementPlan.fiscalContext.schoolAllocation===null&&r.improvementPlan.fiscalContext.eligibilityStatus==='not-verified'&&!JSON.stringify(r.improvementPlan.fiscalContext).includes('amountEok')));


 // REPORT_PUBLIC_PDF_CONTRACT — export the exact public report HTML, never load gated data.
 for(const r of built.reports){
  const p=r.pdfExport,h=html(r);
  assert.equal(p.scope,'public-lv0');
  assert.equal(p.mode,'browser-print-save');
  assert.equal(p.staticPdfUrl,null);
  assert.equal(p.restrictedExport,'not-implemented');
  assert.ok(p.includesSources);
  assert.ok(h.split('id="report-pdf-save"').length===2&&h.includes('data-export-scope="public-lv0"'));
  assert.ok(h.includes('@page{size:A4')&&h.includes('@media print')&&h.includes('header,.report-pdf-actions{display:none!important}'));
  assert.ok(h.indexOf('보고서 PDF 저장')>h.indexOf('자료 출처 및 정정')&&h.includes('class="report-print-only"'));
  assert.ok(h.includes('저장본의 정정·철회는 최신 웹에서 확인')&&h.includes('class="report-source-url"'));
  assert.ok(h.includes('배구지수 교직문화 연구 및 자발적 참여 안내')&&h.includes('href="https://baeguindex.com/survey.html"')&&h.includes('li[id^="source-"]{margin-bottom:5pt;break-inside:avoid;'));
 }
 const printSample=built.reports.find(r=>r.level==='school');
 assert.throws(()=>html({...printSample,pdfExport:{...printSample.pdfExport,scope:'authenticated-lv1'}}),/REPORT_PUBLIC_PDF_SCOPE_REQUIRED/);
 assert.throws(()=>html({...printSample,pdfExport:{...printSample.pdfExport,scope:'authenticated-lv2'}}),/REPORT_PUBLIC_PDF_SCOPE_REQUIRED/);
 assert.throws(()=>html({...printSample,pdfExport:{...printSample.pdfExport,staticPdfUrl:'/private.pdf'}}),/REPORT_PUBLIC_PDF_SCOPE_REQUIRED/);
 assert.throws(()=>html({...printSample,pdfExport:null}),/REPORT_PUBLIC_PDF_SCOPE_REQUIRED/);
 const printScript=html(printSample).match(/<script>([\s\S]*?)<\/script>/)[1];
 let printCalls=0,printHandler=null,bindingCount=0,clock=1000;
 const stubButton={dataset:{exportScope:'public-lv0'},addEventListener:(event,handler)=>{assert.equal(event,'click');bindingCount++;printHandler=handler}};
 const execute=()=>Function('document','window','Date',printScript)({getElementById:()=>stubButton},{print:()=>{printCalls++}},{now:()=>clock});
 execute();execute();assert.equal(bindingCount,1);
 assert.equal(printCalls,0);assert.ok(typeof printHandler==='function');
 printHandler();printHandler();assert.equal(printCalls,1);
 clock+=1000;printHandler();assert.equal(printCalls,2);
 printHandler=null;stubButton.dataset={exportScope:'authenticated-lv2'};
 execute();assert.equal(printHandler,null);assert.equal(printCalls,2);
 assert.ok(!/\b(fetch|XMLHttpRequest|localStorage|sessionStorage|sendBeacon)\b/.test(printScript));


const djSchools=built.reports.filter(r=>r.level==='school'&&r.region==='대전');
const djRegion=built.reports.find(r=>r.level==='province'&&r.region==='대전');
const djOffices=built.reports.filter(r=>r.level==='office'&&r.region==='대전');
assert.ok(djSchools.length>0&&djOffices.length>0);
for(const r of djSchools){
 const f=r.improvementPlan.fiscalContext;
 assert.equal(f.scope,'regional-proposal-reference');
 assert.equal(f.schoolAllocation,null);
 assert.equal(f.schoolExpenditure,null);
 assert.equal(f.eligibilityStatus,'not-verified');
 assert.deepEqual(f.regionalReference.sourceRefs,['F25','F26','F27']);
 assert.ok(!JSON.stringify(f).includes('amountEok'));
 assert.ok(html(r).includes('href="#source-F25"')&&html(r).includes('href="#source-F27"'));
}
assert.equal(djRegion.bottomUpActionSummary.fiscalCoverage.referenceSchools,djSchools.length);
assert.equal(djOffices.reduce((n,r)=>n+r.bottomUpActionSummary.fiscalCoverage.referenceSchools,0),djSchools.length);
assert.deepEqual(djRegion.fiscalProposal.programs.map(p=>p.amountEok),[109,169]);
assert.ok(djRegion.fiscalProposal.programs.every(p=>p.amountKind==='bundled-proposal'&&p.officialProgramCode===null));
assert.equal(djRegion.fiscalProposal.approvedAmount,null);
assert.equal(djRegion.fiscalProposal.total,null);
const djH=html(djRegion);
for(const v of ['109억 원','169억 원','교직문화 개선 전용액이 아닌 복합 항목','행정업무 경감 전용액 아님','수정가결','최종 의결','href="#source-F25"','href="#source-F26"','href="#source-F27"','data-export-scope="public-lv0"'])assert.ok(djH.includes(v),v);


const seoulFiscalReport=built.reports.find(r=>r.level==='province'&&r.region==='서울');
assert.ok(seoulFiscalReport);
assert.equal(seoulFiscalReport.fiscalProposal.programs[0].amountEok,68);
assert.equal(seoulFiscalReport.fiscalProposal.stage,'submitted-proposal');
assert.equal(seoulFiscalReport.fiscalProposal.approvedAmount,null);
assert.equal(seoulFiscalReport.fiscalProposal.total,null);
assert.ok(html(seoulFiscalReport).includes('68억 원')&&html(seoulFiscalReport).includes('href="#source-F28"')&&html(seoulFiscalReport).includes('해당 의안의 의결일 미확인'));
const seoulFiscalSchools=built.reports.filter(r=>r.level==='school'&&r.region==='서울');
assert.ok(seoulFiscalSchools.length>0);
for(const r of seoulFiscalSchools){
 const f=r.improvementPlan.fiscalContext;
 assert.equal(f.scope,'regional-proposal-reference');
 assert.equal(f.schoolAllocation,null);
 assert.equal(f.schoolExpenditure,null);
 assert.equal(f.eligibilityStatus,'not-verified');
 assert.ok(!JSON.stringify(f).includes('amountEok'));
 assert.ok(r.sections.find(s=>s.heading==='공식 지원재원 확인 범위').provenance.some(p=>p.sourceRefs.includes('F28')));
 assert.ok(html(r).includes('id="report-pdf-save"'));
}


// OECD participation value evaluation contract; public plan, never an effect claim.
for(const r of built.reports){
 const p=r.deliberativePlan.participationEvaluation;
 assert.equal(p.level,r.level);
 assert.equal(p.status,'proposal-unmeasured');
 assert.equal(p.observedEffect,null);
 assert.deepEqual(p.phases.map(x=>x.id),['design','experience','impact']);
 assert.ok(p.phases.every(x=>x.observation===null&&x.evidence&&x.check));
 const s=r.sections.find(x=>x.heading==='상향식 숙의민주적 교직문화 — 연구 근거와 실행');
 assert.ok(p.entries.every(e=>s.body.includes(e.text)&&s.provenance[s.body.indexOf(e.text)].sourceRefs.includes('DD4')));
 assert.ok(r.numericProvenance.catalog.DD4.url.includes('10ccbfcb-en'));
 assert.equal(r.pdfExport.scope,'public-lv0');
 if(r.level!=='school')assert.equal(r.bottomUpActionSummary.deliberationCoverage.participationEvaluationPlanSchools,r.bottomUpActionSummary.schools);
}
for(const level of ['school','office','province','ministry','national']){
 const h=html(built.reports.find(r=>r.level===level));
 assert.ok(h.includes('참여 효용 평가 제안')&&h.includes('href="#source-DD4"')&&h.includes('보고서 PDF 저장'));
}


 // LONGITUDINAL_COMPARISON_PUBLIC_BOUNDARY
 for(const r of built.reports){
  const z=r.projectRationale,l=z.longitudinalComparison,s=r.sections.find(x=>x.heading==='배구지수의 연구 정당성과 공개 책임');
  assert.equal(l.status,'withheld-pending-public-validation');
  assert.equal(l.observedChange,null);assert.equal(l.analysisId,null);
  assert.equal(l.approvedComparisons.length,0);
  assert.equal(l.percentileDifferencePermitted,false);assert.equal(l.repeatRespondentChangePermitted,false);
  assert.equal(l.outcomes.join(','),'school-satisfaction,intention-to-stay-current-school');
  assert.ok(l.sourceRefs.every(id=>r.numericProvenance.catalog[id]?.method&&r.numericProvenance.catalog[id]?.limit));
  assert.ok(z.entries.filter(e=>e.id.startsWith('time-comparison-')).length===3);
  assert.ok(z.entries.filter(e=>e.id.startsWith('time-comparison-')).every(e=>s.body.includes(e.text)&&s.provenance[s.body.indexOf(e.text)].sourceRefs.includes('V4')));
  assert.ok(r.numericProvenance.catalog.V4.version.includes('2016'));
  if(r.level==='school')assert.equal(r.improvementPlan.projectRationale.longitudinalComparison,l);
 }
 for(const level of ['school','office','province','ministry','national']){
  const r=built.reports.find(x=>x.level===level),h=html(r);
  assert.ok(h.includes('연도 간 비교 보호')&&h.includes('href="#source-V4"')&&h.includes('보고서 PDF 저장'));
 }


 // PUBLIC_ACCESS_LEVEL_PLAN — no restricted report data or PDF implemented by this public builder.
 for(const r of built.reports){
  const p=r.accessPlan,h=html(r),s=r.sections.find(x=>x.heading==="열람 범위와 참여의 가치");
  assert.equal(p.institutionScope,r.level);
  assert.equal(p.publicationScope,"public-lv0");
  assert.equal(p.currentView,"lv0");
  assert.equal(p.serverAuthorizationImplemented,false);
  assert.equal(p.restrictedDataIncluded,false);
  assert.equal(p.restrictedPayload,null);
  assert.equal(p.levels.map(x=>x.status).join(","),"available-in-candidate,withheld-not-implemented,withheld-not-implemented");
  assert.equal(p.levels.map(x=>x.pdf).join(","),"true,false,false");
  assert.equal(p.entries.join("\n"),s.body.join("\n"));
  assert.ok(s.provenance.every(x=>x.sourceRefs.includes("E")));
  assert.ok(p.entries.every(x=>h.includes(x)));
  assert.equal(r.numericProvenance.fieldSources.accessPlan.join(","),r.level==="school"?"B,E":"E");
  assert.ok(h.includes('data-export-scope="public-lv0"')&&h.includes('참여는 점수 상승, 열람 승급'));
 }
 const levelSample=built.reports.find(r=>r.level==="school");
 for(const patch of [{currentView:"lv1"},{publicationScope:"authenticated-lv2"},{restrictedPayload:{fixture:"synthetic"}},{serverAuthorizationImplemented:true},{extraSyntheticField:true},{levels:[]}])assert.throws(()=>html({...levelSample,accessPlan:{...levelSample.accessPlan,...patch}}),/REPORT_PUBLIC_ACCESS_CONTRACT_INVALID/);
 assert.throws(()=>html({...levelSample,sections:levelSample.sections.filter(s=>s.heading!=="열람 범위와 참여의 가치")}),/REPORT_PUBLIC_ACCESS_TEXT_MISMATCH/);


 // Existing-reader handoff: no token, forced tier, private payload, or new authorization.
 for(const r of built.reports){
  const p=r.accessPlan.navigation,h=html(r);
  assert.equal(p.kind,r.level==="school"?"existing-school-reader":"public-school-search");
  assert.equal(p.url,r.level==="school"?"https://baeguindex.com/school-report.html?school_id="+r.schoolCode:"https://baeguindex.com/search.html");
  assert.equal(p.authorization,"destination-server-policy");
  assert.equal(p.guaranteesAvailability,false);
  assert.ok(h.split('id="report-existing-reader"').length===2&&h.includes('href="'+p.url+'">'+p.label+'</a>'));
  assert.ok(h.includes("이 링크는 인증을 대신하지 않습니다.")&&h.includes('data-export-scope="public-lv0"'));
  assert.ok(!/[?&](?:token|level|tier|session|auth)=/i.test(p.url));
 }
 const handoffSample=built.reports.find(r=>r.level==="school");
 for(const url of ["https://example.invalid/","https://baeguindex.com/school-report.html?school_id=0000000","https://baeguindex.com/school-report.html?school_id="+handoffSample.schoolCode+"&level=2"]){
  assert.throws(()=>html({...handoffSample,accessPlan:{...handoffSample.accessPlan,navigation:{...handoffSample.accessPlan.navigation,url}}}),/REPORT_PUBLIC_ACCESS_CONTRACT_INVALID/);
 }
 assert.throws(()=>html({...handoffSample,schoolCode:"0000000"}),/REPORT_ACCESS_TARGET_MISMATCH/);
 assert.throws(()=>html({...handoffSample,schoolCode:"../x",key:"school/../x"}),/REPORT_ACCESS_INVALID_TARGET/);


 // Measurement protocol is a proposal, and its source notes are carried into public HTML.
 for(const r of built.reports){
  const metrics=r.deliberativePlan.metrics;
  assert.equal(metrics.length,6);
  const s=r.sections.find(s=>s.heading==='상향식 숙의민주적 교직문화 — 연구 근거와 실행');
  for(const m of metrics){
   const p=m.measurement;
   assert.ok(p.window&&p.eligible&&p.exclude&&p.evidence&&p.privacy&&p.aggregation&&p.cohort&&p.timeliness);
   assert.equal(p.scope,r.level==='school'?'local-school-proposal':'own-institution-or-verified-aggregate-proposal');
   assert.ok(['periodStart','periodEnd','sourceRevision','observedNumerator','observedDenominator','observedValue'].every(k=>p[k]===null));
   assert.equal(p.status,'unmeasured');
   const entry=r.deliberativePlan.entries.find(e=>e.id==='measurement-'+m.id),idx=s.body.indexOf(entry.text);
   assert.ok(idx>=0&&['E','DD3','DD4'].every(id=>s.provenance[idx].sourceRefs.includes(id)&&r.numericProvenance.catalog[id]));
  }
 }
 const measureExample=built.reports.find(r=>r.level==='school');
 const measuredClone=JSON.parse(JSON.stringify(measureExample));
 measuredClone.deliberativePlan.metrics[0].measurement.observedValue=100;
 assert.throws(()=>html(measuredClone),/DELIBERATION_MEASUREMENT_PROTOCOL_INVALID/);
 const badScope=JSON.parse(JSON.stringify(measureExample));
 badScope.deliberativePlan.metrics[0].measurement.scope='public-observations';
 assert.throws(()=>html(badScope),/DELIBERATION_MEASUREMENT_PROTOCOL_INVALID/);

 // Guard the entire set, not only each existing nested protocol, and keep HTML/JSON prose aligned.
 const measureMutations=[
  [r=>r.deliberativePlan.metrics.pop(),/DELIBERATION_MEASUREMENT_PROTOCOL_INVALID/],
  [r=>r.deliberativePlan.metrics[1]=r.deliberativePlan.metrics[0],/DELIBERATION_MEASUREMENT_PROTOCOL_INVALID/],
  [r=>r.deliberativePlan.metrics[0].numerator='변조 분자',/DELIBERATION_MEASUREMENT_PROTOCOL_INVALID/],
  [r=>r.deliberativePlan.metrics[0].observedValue=100,/DELIBERATION_MEASUREMENT_PROTOCOL_INVALID/],
  [r=>r.improvementPlan.deliberativePlan.metrics[0].denominator='변조 분모',/DELIBERATION_MEASUREMENT_TEXT_MISMATCH/],
  [r=>r.deliberativePlan.entries.find(e=>e.id==='measurement-agenda').text='오래된 안내',/DELIBERATION_MEASUREMENT_TEXT_MISMATCH/],
  [r=>{const s=r.sections.find(s=>s.heading==='상향식 숙의민주적 교직문화 — 연구 근거와 실행');s.body[s.body.findIndex(p=>p.startsWith('측정 실무 제안 접수 확인율'))]='오래된 안내'},/DELIBERATION_MEASUREMENT_TEXT_MISMATCH/],
  [r=>{const s=r.sections.find(s=>s.heading==='상향식 숙의민주적 교직문화 — 연구 근거와 실행');s.provenance[s.body.findIndex(p=>p.startsWith('측정 실무 제안 접수 확인율'))].sourceRefs=['E']},/DELIBERATION_MEASUREMENT_PROVENANCE_INVALID/]
 ];
 for(const [mutate,err] of measureMutations){
  const r=JSON.parse(JSON.stringify(measureExample));mutate(r);assert.throws(()=>html(r),err);
 }
 for(const r of built.reports)assertDeliberationMetricPresentation(r);
// #592: TALIS contrast is contextual evidence, never a school effect or meeting-count target.
 for(const r of built.reports){
  const entries=r.projectRationale.entries;
  const sec=r.sections.find(s=>s.heading==='배구지수의 연구 정당성과 공개 책임');
  for(const id of ['school-agency-contrasting-evidence','school-agency-burden-check']){
   const e=entries.filter(x=>x.id===id);assert.equal(e.length,1);
   const i=sec.body.indexOf(e[0].text);assert.ok(i>=0);
   assert.ok(sec.provenance[i].sourceRefs.includes('PS9'));
   assert.equal(e[0].kind,id.endsWith('evidence')?'research-reference':'proposal');
  }
  assert.ok(r.numericProvenance.catalog.PS9.method.includes('5.45')||r.numericProvenance.catalog.PS9.dataset.includes('5.45'));
  assert.ok(r.numericProvenance.catalog.PS9.limit.includes('계속근무의향'));
  const reason=r.deliberativePlan.metrics.find(m=>m.id==='reasons');
  assert.ok(reason.numerator.includes('보류·이관 중간 통지 제외'));
  assert.ok(reason.measurement.evidence.includes('최종 답변 분자에서 제외'));
  assert.equal(reason.observedValue,null);
 }

 const exampleHtml=html(measureExample);
 assert.ok(exampleHtml.includes('측정 실무 제안 접수 확인율')&&exampleHtml.includes('href="#source-DD4"')&&exampleHtml.includes('보고서 PDF 저장'));


 // Public question reference and proposal values must remain distinct at build, rollup and render.
 const questionGuardSchools=built.reports.filter(r=>r.level==="school");
 for(const r of questionGuardSchools){
  const s=r.sections.find(s=>s.heading==="문항별 연구 근거와 학교 확인 계획");
  assert.equal(s.body.length,14);
  assert.ok(s.provenance.every((p,i)=>p.sourceRefs.includes(i%2===0?"X":"E")));
  for(const q of r.improvementPlan.tasks.flatMap(t=>t.questionChecks)){
   assert.ok(q.schoolMeasurement.numerator===null&&q.schoolMeasurement.denominator===null&&q.schoolMeasurement.value===null);
   assert.ok(q.reference.groups.every(g=>g.percent===Math.round(1000*g.numerator/g.n)/10));
  }
 }
 const qGuard=questionGuardSchools[0];
 for(const patch of [
  r=>{r.improvementPlan.tasks[0].questionChecks[0].schoolMeasurement.value=95},
  r=>{r.improvementPlan.tasks[0].questionChecks[0].schoolMeasurement.restrictedPayload={}},
  r=>{r.improvementPlan.tasks[0].questionChecks[0].reference.groups[0].percent=999},
  r=>{r.improvementPlan.tasks[0].questionChecks[0].reference.sourceRef="E"},
  r=>{r.improvementPlan.schoolQuestionEvidence="connected"},
  r=>{r.improvementPlan.tasks[0].questionChecks=[]},
  r=>{r.sections.find(s=>s.heading==="문항별 연구 근거와 학교 확인 계획").body[0]+=" 실제 학교 결과"},
  r=>{r.sections.find(s=>s.heading==="문항별 연구 근거와 학교 확인 계획").provenance[0].sourceRefs=[]},
  r=>{delete r.numericProvenance.catalog.X}
 ]){
  const clone=JSON.parse(JSON.stringify(qGuard));patch(clone);
  assert.throws(()=>html(clone),/SCHOOL_QUESTION_/);
 }


 // Small-school/unknown-staff fail-closed public diagnosis screening; no authorization is implemented.
 const privacyCounts={small:0,unknown:0,general:0,parents:0};
 for(const r of built.reports){
  const p=r.accessPlan.schoolProtection;
  if(r.level!=="school"){assert.equal(p,null);privacyCounts.parents++;continue;}
  const n=r.improvementPlan.schoolFacts.certifiedTeachers;
  const valid=Number.isSafeInteger(n)&&n>0;
  const kind=!valid?"unknown":n<=10?"small":"general";
  privacyCounts[kind]++;
  assert.equal(p.status,"withheld-server-verification-required");
  assert.equal(p.staffScreeningBand,{unknown:"unknown",small:"small-staff",general:"general"}[kind]);
  assert.equal(p.schoolwideExclusionByStaffCount,false);
  assert.equal(p.schoolwideExclusionBySingleResponse,false);
  assert.equal(p.existingPublicEligibility,"valid-response-at-least-one-subject-to-existing-policy");
  assert.equal(p.individualDiagnosisAllowed,false);
  assert.equal(p.restrictedPdfAllowed,false);
  assert.equal(p.respondentDenominator,null);
  assert.equal(p.currentStaffVerified,false);
  assert.equal(p.withdrawalVerified,false);
  assert.equal(p.serverAuthorizationVerified,false);
  assert.equal(p.screeningThreshold,10);
  assert.ok(r.numericProvenance.catalog.B&&r.numericProvenance.catalog.E);
  const s=r.sections.find(x=>x.heading==="열람 범위와 참여의 가치");
  const i=s.body.findIndex(v=>v.includes(p.explanation));
  assert.ok(i>=0&&s.provenance[i].sourceRefs.includes("B")&&s.provenance[i].sourceRefs.includes("E"));
  assert.ok(r.pdfExport.scope==="public-lv0"&&!r.accessPlan.levels[1].pdf&&!r.accessPlan.levels[2].pdf);
 }
 for(const [n,expected] of [[null,"unknown"],[undefined,"unknown"],[0,"unknown"],[-1,"unknown"],[10.5,"unknown"],["11","unknown"],[1,"small-staff"],[10,"small-staff"],[11,"general"]]){
  const x=schoolDiagnosisProtection(n);assert.equal(x.status,"withheld-server-verification-required");assert.equal(x.staffScreeningBand,expected);assert.equal(x.individualDiagnosisAllowed,false);assert.equal(x.schoolwideExclusionByStaffCount,false);assert.equal(x.schoolwideExclusionBySingleResponse,false);
 }
 const protectionSample=built.reports.find(r=>r.level==="school"&&r.accessPlan.schoolProtection.staffScreeningBand==="small-staff");
 assert.ok(protectionSample);
 assert.ok(html(protectionSample).includes(protectionSample.accessPlan.schoolProtection.explanation));
 for(const patch of [{individualDiagnosisAllowed:true},{restrictedPdfAllowed:true},{respondentDenominator:1},{status:"allowed"},{currentStaffVerified:true},{screeningThreshold:1},{schoolwideExclusionByStaffCount:true},{schoolwideExclusionBySingleResponse:true},{staffScreeningBand:"general"},{existingPublicEligibility:"excluded"}]){
  assert.throws(()=>html({...protectionSample,accessPlan:{...protectionSample.accessPlan,schoolProtection:{...protectionSample.accessPlan.schoolProtection,...patch}}}),/REPORT_PUBLIC_ACCESS_CONTRACT_INVALID/);
 }
 assert.equal(privacyCounts.small+privacyCounts.unknown+privacyCounts.general,built.manifest.counts.school);


 // Targeted contract: protected support is a proposal, never individual survey data.
 const pcSchools=built.reports.filter(r=>r.level==="school");
 const pcParents=built.reports.filter(r=>r.level!=="school");
 const pcCounts={smallStaff:0,verifyStaff:0,general:0,overseas:0,actualNeed:null,actualService:null};
 for(const r of pcSchools){
  const p=r.improvementPlan.protectedSupport;
  assert.equal(p.schoolCode,r.schoolCode);
  assert.equal(p.route,r.region==="재외한국학교"?"overseas-local":r.accessPlan.schoolProtection.staffScreeningBand==="small-staff"?"small-staff":r.accessPlan.schoolProtection.staffScreeningBand==="unknown"?"verify-staff":"general");
  pcCounts[{"small-staff":"smallStaff","verify-staff":"verifyStaff",general:"general","overseas-local":"overseas"}[p.route]]++;
  assert.equal(p.actualNeed,null);assert.equal(p.actualService,null);assert.equal(p.individualSurveyIncluded,false);
  assert.ok(p.steps.every(s=>s.observed===null)&&p.metrics.every(m=>m.value===null&&m.observedNumerator===null&&m.observedDenominator===null));
  const s=r.sections.find(x=>x.heading==="보호 기준에 맞춘 공동지원 실행안");
  assert.deepEqual(s.body,p.entries);
  assert.ok(s.provenance.every(x=>x.kind==="proposal"&&["B","E","P","M8"].every(id=>x.sourceRefs.includes(id))));
  assert.ok(r.numericProvenance.catalog.M8.version.includes("2018"));
  assert.ok(p.entries[0].includes(p.peerKind==="group-comparison"?"동일 조건":"수치 비교를 보류"));
  assert.ok(r.pdfExport.scope==="public-lv0"&&!r.accessPlan.levels[1].pdf&&!r.accessPlan.levels[2].pdf);
 }
 for(const r of pcParents){
  const p=r.bottomUpActionSummary.protectedSupportCoverage;
  assert.equal(p.smallStaff+p.verifyStaff+p.general+p.overseas,r.bottomUpActionSummary.schools);
  assert.equal(p.actualNeed,null);assert.equal(p.actualService,null);
  assert.ok(r.sections.find(x=>x.heading==="하위 학교의 보호형 공동지원 계획").provenance[0].sourceRefs.includes("B"));
 }
 assert.deepEqual(pcParents.find(r=>r.level==="national").bottomUpActionSummary.protectedSupportCoverage,pcCounts);
 const pcSample=pcSchools.find(r=>r.improvementPlan.protectedSupport.route==="small-staff");
 assert.ok(html(pcSample).includes("보호 기준에 맞춘 공동지원 실행안")&&html(pcSample).includes("source-M8"));
 for(const patch of [{actualNeed:1},{individualSurveyIncluded:true},{peerKind:"unavailable"},{route:"general"}]){
  if(Object.entries(patch).every(([k,v])=>pcSample.improvementPlan.protectedSupport[k]===v))continue;
  assert.throws(()=>html({...pcSample,improvementPlan:{...pcSample.improvementPlan,protectedSupport:{...pcSample.improvementPlan.protectedSupport,...patch}}}),/PROTECTED_SUPPORT_PLAN_INVALID/);
 }
 const pcSection=pcSample.sections.find(s=>s.heading==="보호 기준에 맞춘 공동지원 실행안");
 assert.throws(()=>html({...pcSample,sections:pcSample.sections.map(s=>s===pcSection?{...s,body:[...s.body,"미승인 수치"]}:s)}),/PROTECTED_SUPPORT_TEXT_MISMATCH/);


// Full-fixture regression: the new bottom-up counters are plans, not observations.
for(const r of built.reports.filter(r=>r.level!=="school")){
 const s=r.bottomUpActionSummary,c=s.deliberationCoverage;
 const overseas=["ministry","national"].includes(r.level)?s.protectedSupportCoverage.overseas:0;
 assert.equal(s.schools,r.coverage.total+overseas);
 for(const key of ["linkedSchools","followupPlanSchools","participationEvaluationPlanSchools","pilotPlanSchools","cognitiveReviewPlanSchools"])assert.equal(c[key],s.schools);
 for(const key of ["measuredSchools","verifiedNeeds","verifiedEffects","actualCaseCount","actualImplementationCount","pilotMeasuredSchools","cognitiveValidatedSchools","adoptedSchools","implementationVerifiedSchools"])assert.equal(c[key],null);
 const z=r.sections.filter(x=>x.heading==="하위 학교 숙의 실행계획 연결 범위");
 assert.equal(z.length,1);
 assert.equal(z[0].body.length,2);
 assert.equal(z[0].provenance[0].kind,"derived-proposal-count");
 assert.equal(z[0].provenance[1].kind,"proposal");
 assert.ok(z[0].provenance[1].sourceRefs.includes("PS13"));
 assert.ok(r.numericProvenance.catalog.PS13.method&&r.numericProvenance.catalog.PS13.limit);
 const serialized=JSON.parse(JSON.stringify(r));
 assert.equal(html(serialized),html(r));
}


 // Pending evidence is a follow-up route, not an approved official budget.
 const pendingRegions=new Set(["충남","광주","전남"]);
 const pendingSchools=fiscalSchools.filter(r=>pendingRegions.has(r.region));
 for(const r of fiscalSchools){
  const f=r.improvementPlan.fiscalContext;
  assert.equal(Boolean(f.pendingReference),pendingRegions.has(r.region));
  if(!f.pendingReference)continue;
  assert.equal(f.scope,"regional-program-not-yet-linked");
  assert.equal(f.regionalReference,null);
  assert.equal(f.pendingReference.approvedAmount,null);
  assert.equal(f.pendingReference.actualExpenditure,null);
  const z=r.sections.find(s=>s.heading==="공식 세부 재원 원문 확보 전 확인 경로");
  assert.ok(z&&z.provenance[0].kind==="reported-review-status");
  const h=html(r);
  for(const id of f.pendingReference.sourceRefs)assert.ok(h.includes('href="#source-'+id+'"'));
 }
 for(const r of fiscalParents){
  const f=r.bottomUpActionSummary.fiscalCoverage;
  assert.ok(f.pendingReferenceSchools<=f.unlinkedSchools);
  if(f.pendingReferenceSchools)assert.ok(r.sections.some(s=>s.heading==="공식 세부 재원 원문 확보 전 확인 경로"&&s.provenance[0].kind==="derived-proposal-count"));
 }
 assert.equal(fiscalParents.find(r=>r.level==="national").bottomUpActionSummary.fiscalCoverage.pendingReferenceSchools,pendingSchools.length);
 for(const region of pendingRegions)assert.equal(fiscalParents.find(r=>r.level==="province"&&r.region===region).bottomUpActionSummary.fiscalCoverage.pendingReferenceSchools,pendingSchools.filter(r=>r.region===region).length);

// General numeric source/PDF contract: valid reports roundtrip; corrupt provenance never renders.
for(const level of ["school","office","province","ministry","national"]){
 const sample=built.reports.find(r=>r.level===level);
 assert.equal(html(JSON.parse(JSON.stringify(sample))),html(sample));
 const mutations=[
  r=>delete r.sections[0].provenance,
  r=>r.sections[0].provenance[0].method="",
  r=>r.sections[0].provenance[0].sourceRefs=["UNKNOWN"],
  r=>r.sections[0].provenance[0].sourceRefs=[],
  r=>delete r.numericProvenance.catalog[r.sections[0].provenance[0].sourceRefs[0]].version,
  r=>r.numericProvenance.fieldSources.sourceRevision=["UNKNOWN"],
  r=>{const a=r.sections[0].provenance[0].sourceRefs;a.push(a[0])}
 ];
 for(const mutate of mutations){const r=JSON.parse(JSON.stringify(sample));mutate(r);assert.throws(()=>html(r),/REPORT_NUMERIC_PROVENANCE_INVALID/);}
 for(const mutate of [r=>r.pdfExport.extra="unexpected",r=>r.pdfExport.scope="authenticated-lv1",r=>r.pdfExport.includesSources=false]){const r=JSON.parse(JSON.stringify(sample));mutate(r);assert.throws(()=>html(r),/REPORT_PUBLIC_PDF_SCOPE_REQUIRED/);}
}

// A physical paragraph wrapper avoids dependence on :has() for keeping the evidence with its claim in print.
for(const level of ["school","office","province","ministry","national"]){
 const r=built.reports.find(x=>x.level===level), h=html(r);
 const expected=r.sections.reduce((n,s)=>n+s.body.length,0);
 assert.equal([...h.matchAll(/<div class="report-paragraph"><p>[\s\S]*?<\/p><small class="report-source-note">[\s\S]*?<\/small><\/div>/g)].length,expected);
 assert.ok(h.includes(".report-paragraph{display:flow-root;break-inside:avoid;page-break-inside:avoid}"));
 assert.ok(!h.includes("p:has(+.report-source-note)"));
 assert.equal(html(JSON.parse(JSON.stringify(r))),h);
}

// Official snapshot linkage: distinguish domestic unmatched records and overseas review, not actual non-disclosure.
for(const r of built.reports){const school=r.level==="school";const z=r.sections.find(s=>s.heading===(school?"학교 공시 기반 구조 진단과 공개 범위":"학교 공시 근거의 확보 범위"));const i=z.body.findIndex(x=>x.startsWith(school?"공시 원자료 확인 계획:":"공시 스냅샷 연결 범위:"));const domestic=!school||r.region!=="재외한국학교";assert.equal(z.provenance[i].sourceRefs.includes("OD6"),domestic);assert.equal(z.body[i].includes("예방교육"),domestic);if(domestic){assert.ok(r.numericProvenance.catalog.OD6);assert.ok(z.body[i].includes("산식"));}}
const officialNational=built.reports.find(r=>r.level==='national').bottomUpActionSummary.structureCoverage.snapshotScope;
assert.equal(officialNational.domesticLinked,6277);assert.equal(officialNational.domesticUnlinked,58);assert.equal(officialNational.overseasLocalReview,34);assert.equal(officialNational.actualUnreportedSchools,null);
for(const r of built.reports){if(r.level==='school'){const a=r.improvementPlan.structureEvidence.snapshotScope;assert.equal(a.schoolCode,r.schoolCode);assert.equal(a.classCount,null);assert.equal(a.staffCount,null);assert.equal(a.originalReferenceDate,null);assert.equal(r.numericProvenance.fieldSources['improvementPlan.structureEvidence.snapshotScope'].includes('OD1'),r.region!=='재외한국학교');assert.equal(a.countingUnit,'directory-school-code');assert.equal(a.officialSchoolUnit,null);assert.equal(a.officialScopeVerified,false);assert.equal(r.numericProvenance.fieldSources['improvementPlan.structureEvidence.snapshotScope'].includes('OD3'),r.region!=='재외한국학교');}else{const a=r.bottomUpActionSummary.structureCoverage.snapshotScope;assert.equal(a.domesticLinked+a.domesticUnlinked+a.overseasLocalReview,r.bottomUpActionSummary.schools);assert.equal(a.actualUnreportedSchools,null);assert.equal(a.officialSchoolCount,null);assert.equal(a.countingUnit,'directory-school-code');assert.ok(r.numericProvenance.fieldSources['bottomUpActionSummary.structureCoverage.snapshotScope'].includes('OD3'));}}

// Directory-code counts must never masquerade as official school counts.
for(const level of ["school","office","province","ministry","national"]){
 const r=built.reports.find(x=>x.level===level),copy=JSON.parse(JSON.stringify(r));
 if(level==="school")copy.improvementPlan.structureEvidence.snapshotScope.officialSchoolUnit="main";
 else copy.bottomUpActionSummary.structureCoverage.snapshotScope.officialSchoolCount=copy.bottomUpActionSummary.schools;
 assert.throws(()=>html(copy),/OFFICIAL_SNAPSHOT_(SCOPE|COVERAGE)_INVALID/);
 assert.equal(html(JSON.parse(JSON.stringify(r))),html(r));
}

// Official disclosure correction checks: an unreviewed snapshot must not masquerade as current.
for(const r of built.reports){
 const school=r.level==="school";const a=school?r.improvementPlan.structureEvidence.snapshotScope:r.bottomUpActionSummary.structureCoverage.snapshotScope;
 if(school){assert.equal(a.latestPublicVersion,null);assert.equal(a.correctionCheckedAt,null);assert.equal(a.correctionReviewStatus,r.region==="재외한국학교"?"local-rule-review":"unverified-latest-public-version");}
 else {assert.equal(a.correctionVerifiedSchools,0);assert.equal(a.actualCorrectionPendingSchools,null);}
}
for(const level of ["school","office","province","ministry","national"]){
 const original=built.reports.find(x=>x.level===level);const copy=JSON.parse(JSON.stringify(original));
 if(level==="school")copy.improvementPlan.structureEvidence.snapshotScope.latestPublicVersion="unverified-test";
 else copy.bottomUpActionSummary.structureCoverage.snapshotScope.actualCorrectionPendingSchools=0;
 assert.throws(()=>html(copy),/OFFICIAL_SNAPSHOT_(SCOPE|COVERAGE)_INVALID/);
}
