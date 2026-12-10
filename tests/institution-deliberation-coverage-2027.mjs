// #592: isolated regression for planned vs observed bottom-up coverage.
import {buildParticipationValueEvaluation,assertSchoolParticipationEvaluationPlan,buildDeliberationCoverageEntries,assertDeliberationCoveragePresentation} from "../scripts/build-institution-reports.mjs";
function runChecks(build,validateChild,entries,validateReport){
 const clone=x=>JSON.parse(JSON.stringify(x));
 let n=0;
 function ok(condition,name){if(!condition)throw Error("FAIL "+name);n++}
 function rejects(fn,pattern,name){let good=false;try{fn()}catch(e){good=pattern.test(e.message)}ok(good,name)}
 const plan=build("school");
 validateChild(plan);ok(true,"canonical child");
 for(const [name,change] of [
  ["invented adoption",p=>p.adopted=true],
  ["duplicate phase",p=>p.phases[2]=clone(p.phases[1])],
  ["changed phase definition",p=>p.phases[1].check="changed"],
  ["invented effect",p=>p.observedEffect=0],
  ["missing pilot",p=>delete p.burdenCheck.pilot],
  ["invented validity",p=>p.burdenCheck.pilot.cognitiveProtocol.observedValidity=true]
 ]){const p=clone(plan);change(p);rejects(()=>validateChild(p),/PARTICIPATION_EVALUATION_CHILD_INVALID/,name)}
 const summary={schools:2,protectedSupportCoverage:{overseas:1},deliberationCoverage:{linkedSchools:2,followupPlanSchools:2,participationEvaluationPlanSchools:2,pilotPlanSchools:2,cognitiveReviewPlanSchools:2,measuredSchools:null,verifiedNeeds:null,verifiedEffects:null,actualCaseCount:null,actualImplementationCount:null,pilotMeasuredSchools:null,cognitiveValidatedSchools:null,adoptedSchools:null,implementationVerifiedSchools:null}};
 const e=entries(summary);
 ok(e.length===2&&e[0].kind==="derived-proposal-count"&&e[1].sourceRefs.includes("PS13"),"count and method separated");
 const empty=clone(summary);empty.schools=0;for(const k of Object.keys(empty.deliberationCoverage))if(empty.deliberationCoverage[k]!==null)empty.deliberationCoverage[k]=0;ok(entries(empty)[0].text.includes("0개교")&&empty.deliberationCoverage.adoptedSchools===null,"empty denominator not observed zero");
 for(const [name,change] of [
  ["invented measured zero",s=>s.deliberationCoverage.pilotMeasuredSchools=0],
  ["invented validated",s=>s.deliberationCoverage.cognitiveValidatedSchools=1],
  ["invented adoption",s=>s.deliberationCoverage.adoptedSchools=1],
  ["invented implementation",s=>s.deliberationCoverage.implementationVerifiedSchools=1],
  ["count mismatch",s=>s.deliberationCoverage.pilotPlanSchools=1],
  ["missing count",s=>delete s.deliberationCoverage.cognitiveReviewPlanSchools],
  ["hidden field",s=>s.deliberationCoverage.raw=1],
  ["invalid denominator",s=>s.schools=-1]
 ]){const s=clone(summary);change(s);rejects(()=>entries(s),/DELIBERATION_COVERAGE_INVALID/,name)}
 const report={level:"national",coverage:{total:1},bottomUpActionSummary:summary,sections:[{heading:"하위 학교 숙의 실행계획 연결 범위",body:e.map(x=>x.text),provenance:e.map(({kind,sourceRefs,method})=>({kind,sourceRefs,method}))}],numericProvenance:{catalog:{D:{},A:{},E:{},PS13:{}}}};
 validateReport(report);ok(true,"national domestic plus overseas");
 const office=clone(report);office.level="office";office.coverage.total=2;validateReport(office);ok(true,"office denominator");
 validateReport({level:"school",sections:[]});ok(true,"school no upper summary");
 for(const [name,change] of [
  ["wrong denominator",r=>r.coverage.total=2],
  ["wrong overseas",r=>r.bottomUpActionSummary.protectedSupportCoverage.overseas=0],
  ["altered text",r=>r.sections[0].body[0]+=" achieved"],
  ["missing source",r=>delete r.numericProvenance.catalog.PS13],
  ["mislabel source",r=>r.sections[0].provenance[0].kind="observed-aggregate"],
  ["altered method",r=>r.sections[0].provenance[0].method="observed"],
  ["duplicate section",r=>r.sections.push(clone(r.sections[0]))],
  ["school upper summary",r=>r.level="school"]
 ]){const r=clone(report);change(r);rejects(()=>validateReport(r),/DELIBERATION_COVERAGE_PRESENTATION_INVALID/,name)}
 return n;
}
console.log("deliberation proposal coverage: "+runChecks(buildParticipationValueEvaluation,assertSchoolParticipationEvaluationPlan,buildDeliberationCoverageEntries,assertDeliberationCoveragePresentation)+" cases passed");
