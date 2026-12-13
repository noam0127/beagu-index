import {inventoryConfig} from '../lib/school-worldcup-four-year-inventory-v1.mjs';
import {lexicalContextCandidateCodes} from '../lib/school-worldcup-qualitative-context-v1.mjs';
import {auditFourYearThemes} from '../lib/school-worldcup-four-year-themes-v1.mjs';
function testThemes(config,audit,oldCandidate){
 let n=0;const ok=(v,msg)=>{if(!v)throw Error(msg);n++},reject=(f,msg)=>{let threw=false;try{f()}catch{threw=true}ok(threw,msg)};
 const fixture=cfg=>{
 const s={sourceKey:"fixture-"+cfg.year,sourceRole:"selected_inventory_copy",modified:"stamp",sheet:"test",lastRow:8,fields:{}};
 for(const f of [{id:"base",...cfg.base},{id:"name",...cfg.name},...cfg.text]){
 const [a,b]=f.range.split(":");
 const data=f.id==="base"?[[123,"지역"],[124,"지역"],[125,"지역"],[126,"지역"],[127,"지역"],[null,"지역"]]:f.id==="name"?[["가상초"],["가상초"],["가상초"],["가상초"],["가상초"]]:f.id==="schoolComment"?[["부장 선정, 부장 선정"],["휴게실이 부족하다"],["없음"],["정말 좋은 곳"],["행정실에 직접 가서 카드 결제"],["학급수"]]:f.id==="schoolImprovement"?[["교장 교체 희망"]]:[["사이트 문항 개선"],["없음"],["학교 행사 질문"]];
 s.fields[f.id]={sourceKey:s.sourceKey,sheet:s.sheet,modified:s.modified,requestedRange:a+"1:"+b+s.lastRow,values:[f.headers,...data]};
 }
 return s;
 };
 const ins=config.map(fixture),r=audit(config,ins),a=r.roles[0],b=r.roles[1],c=r.roles[2];
 ok(r.timestampRows===20,"timestamp count");ok(r.nonblankTextCells===27,"nonblank cells");ok(a.nonblank===20&&a.nonanswers===4&&a.substantive===16,"experience counts");
 ok(a.topics.head_selection===4,"deduplicate repeated word");ok(a.topics.administration_payments===4,"concrete payment topic");
 ok(a.legacy===4&&a.newOnly===8&&a.neither===4,"legacy and added union");ok(a.legacyOrBroad===12&&a.combinedCoverage===0.75,"coverage math");
 ok(a.additionalTopics.head_selection===4,"previously uncovered topic");ok(b.nonblank===1&&b.topics.manager_transition===1,"separate school improvement");
 ok(c.nonblank===6&&c.substantive===4,"feedback separate");ok(c.feedbackTopics.question_design===4&&c.feedbackTopics.site_access===2,"feedback themes");ok(a.feedbackCount===0,"not website feedback");
 ok(!JSON.stringify(r).includes("가상초")&&!JSON.stringify(r).includes("fixture-")&&!JSON.stringify(r).includes("부장 선정"),"no raw text or identity");
 ok(!r.inductiveCodingComplete&&!r.verifiedIncidents&&r.approvedMembership===null,"no automatic claims");
 ok(oldCandidate("없음").length===0,"old noanswer");ok(oldCandidate("휴게실이 부족하다").includes("poor_rest_space"),"reuse legacy context");
 const bad=JSON.parse(JSON.stringify(ins));bad[0].fields.schoolComment.modified="changed";reject(()=>audit(config,bad),"invalid source");
 reject(()=>audit(config.slice(1),ins.slice(1)),"missing year");
 const huge=JSON.parse(JSON.stringify(ins));huge[0].fields.schoolComment.values[1]=["가".repeat(50001)];reject(()=>audit(config,huge),"oversize");
 return n;
}
console.log('PASS',testThemes(inventoryConfig,auditFourYearThemes,lexicalContextCandidateCodes));
