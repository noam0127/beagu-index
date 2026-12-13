import {auditResidualYear,summarizeResidualYears} from "../lib/school-worldcup-residual-themes-v1.mjs";
function runTests(audit,summarize){
 const header={2023:["R","15. 학교에 대한 추가적인 정보를 써주세요. (주관식)"],2024:["AH","15. 학교에 대한 추가적인 정보를 써주세요. (주관식)"],2025:["BR","51. 학교에 대한 추가적인 정보를 써주세요. (주관식)"],2026:["ED","Q51. 학교에 대한 추가적인 정보를 써주세요."]};
 const fixture=year=>{
  const s={year,sourceKey:"fixture"+year,sourceRole:"selected_inventory_copy",sheet:"test",modified:"stamp",lastRow:12};
  const f=(col,h,rows)=>({sourceKey:s.sourceKey,sheet:s.sheet,modified:s.modified,requestedRange:col+"1:"+col+s.lastRow,values:[[h],...rows]});
  s.timestamp=f("A","타임스탬프",[[1],[2],[3],[4],[5],[6],[7],[8],[9],[10],[]]);
  s.comment=f(...header[year],[["휴게실이 부족하다"],["부장 선정"],["다문화 학생 다문화"],["공사 예정"],["좋음"],["알쏭달쏭"],["없음"],["공개수업"],["그린스마트학교 공사 예정"],["병결에 부정적"],["비공개 고아행"]]);
  return s;
 };
 let n=0;const ok=(v,m)=>{if(!v)throw Error(m);n++};const reject=(f,m)=>{let b=false;try{f()}catch{b=true}ok(b,m)};
 const r=audit(fixture(2023));
 ok(r.nonblank===10&&r.nonanswer===1&&r.substantive===9,"denominator");ok(r.legacy===1&&r.newOnly===1,"prior partition");
 ok(r.priorResidual===7&&r.added===5&&r.remaining===2,"residual partition");
 ok(r.briefOnly===1&&r.unresolvedOther===1,"vague evaluation separate");
 ok(r.topics.multilingual_support===1,"once per comment");ok(r.topics.construction_relocation===2,"construction");
 ok(r.topics.open_class===1&&r.topics.sick_leave_context===1,"new topics");
 ok(r.flags.prospective===2&&r.addedCaution>=2,"future context flagged");
 ok(r.orphan===1,"orphan excluded");ok(r.approvedMembership===null&&!r.verifiedIncidents&&!r.inductiveCodingComplete,"not proof");
 ok(!JSON.stringify(r).includes("다문화 학생")&&!JSON.stringify(r).includes("fixture"),"no source text");
 const all=summarize([2023,2024,2025,2026].map(y=>audit(fixture(y))));
 ok(all.substantive===36&&all.added===20&&all.remaining===8,"four-year sum");
 ok(Math.abs(all.expandedCoverage-7/9)<1e-10&&Math.abs(all.priorCoverage-2/9)<1e-10,"coverage math");
 reject(()=>summarize([r]),"missing years");
 const bad=fixture(2023);bad.comment.modified="changed";reject(()=>audit(bad),"stamp");
 const bad2=fixture(2024);bad2.comment.values[0][0]="another question";reject(()=>audit(bad2),"header");
 const bad3=fixture(2025);bad3.comment.sourceKey="backup";reject(()=>audit(bad3),"source mismatch");
 const bad4=fixture(2026);bad4.comment.requestedRange="ED2:ED12";reject(()=>audit(bad4),"range");
 const bad5=fixture(2026);bad5.comment.values.pop();bad5.comment.values.pop();ok(audit(bad5).notReturned===1,"unreturned distinguished");
 return n;
}
console.log("PASS",runTests(auditResidualYear,summarizeResidualYears));
