// #592: independent synthetic checks; no operational data or server access.
import {buildDeliberationBurdenCheck,assertDeliberationBurdenPresentation} from '../scripts/build-institution-reports.mjs';
function runChecks(build,validate){
 let n=0;const check=(ok,label)=>{if(!ok)throw Error("FAIL "+label);n++};
 const fixture=level=>{const b=build(level),p={burdenCheck:b,entries:b.entries};return JSON.parse(JSON.stringify({level,deliberativePlan:{participationEvaluation:p,entries:b.entries},...(level==="school"?{improvementPlan:{deliberativePlan:{participationEvaluation:p,entries:b.entries}}}:{}),sections:[{heading:"상향식 숙의민주적 교직문화 — 연구 근거와 실행",body:b.entries.map(e=>e.text),provenance:b.entries.map(e=>({kind:e.kind,sourceRefs:e.sourceRefs}))}],numericProvenance:{catalog:Object.fromEntries(b.sourceRefs.map(id=>[id,{}]))}}))};
 for(const level of ["school","office","province","ministry","national"]){const b=build(level);validate(fixture(level));check(b.measures.length===4&&b.measures.every(m=>m.observedValue===null&&m.observedNumerator===null&&m.observedDenominator===null)&&b.followup.observedNetTime===null,"level "+level)}
 const reject=fn=>{let f=fixture("school");fn(f);try{validate(f);return false}catch(e){return e.message==="DELIBERATION_BURDEN_PRESENTATION_INVALID"}};
 for(const [name,mutate] of [
 ["fabricated value",x=>x.deliberativePlan.participationEvaluation.burdenCheck.measures[0].observedValue=20],
 ["denominator mutation",x=>x.deliberativePlan.participationEvaluation.burdenCheck.measures[1].denominator="all teachers"],
 ["missing metric",x=>x.deliberativePlan.participationEvaluation.burdenCheck.measures.pop()],
 ["child mismatch",x=>x.improvementPlan.deliberativePlan.participationEvaluation.burdenCheck.followup.observedNetTime=0],
 ["missing entry",x=>x.deliberativePlan.entries.pop()],
 ["nested entry mismatch",x=>x.deliberativePlan.participationEvaluation.entries[0].text="stale"],
 ["duplicate prose",x=>{x.sections[0].body.push(x.sections[0].body[0]);x.sections[0].provenance.push(x.sections[0].provenance[0])}],
 ["wrong provenance",x=>x.sections[0].provenance[0].sourceRefs=["E"]],
 ["missing catalog",x=>delete x.numericProvenance.catalog.PS10],
 ["pilot invented observation",x=>x.deliberativePlan.participationEvaluation.burdenCheck.pilot.observedCompletionTime=0],
 ["pilot coerced response",x=>x.deliberativePlan.participationEvaluation.burdenCheck.pilot.costGuard="mandatory"],
 ["pilot item omitted",x=>x.deliberativePlan.participationEvaluation.burdenCheck.pilot.draftItems.pop()],
 ["pilot child changed",x=>x.improvementPlan.deliberativePlan.participationEvaluation.burdenCheck.pilot.observedValidity=true],
 ["pilot source missing",x=>delete x.numericProvenance.catalog.PS11],
 ["cognitive source missing",x=>delete x.numericProvenance.catalog.PS12],
 ["cognitive invented sample",x=>x.deliberativePlan.participationEvaluation.burdenCheck.pilot.cognitiveProtocol.observedSample=1],
 ["cognitive omitted probe",x=>x.deliberativePlan.participationEvaluation.burdenCheck.pilot.cognitiveProtocol.probes.pop()],
 ["cognitive invented approval",x=>x.improvementPlan.deliberativePlan.participationEvaluation.burdenCheck.pilot.cognitiveProtocol.approvedVersion="approved"]
 ])check(reject(mutate),name);
 for(const level of ["school","office","province","ministry","national"]){const p=build(level).pilot;check(p.status==="proposal-not-validated"&&p.draftItems.length===2&&p.draftItems.every(x=>x.status==="draft-not-validated")&&p.observedCompletionTime===null&&p.observedPilotBurden===null&&p.observedValidity===null&&p.sourceRefs.includes("PS11"),"pilot "+level)}
 let invalid=false;try{build("toString")}catch(e){invalid=e.message==="DELIBERATION_BURDEN_SCOPE_INVALID"}check(invalid,"invalid level");
 return n;
}
console.log("deliberation burden check cases passed: "+runChecks(buildDeliberationBurdenCheck,assertDeliberationBurdenPresentation));
