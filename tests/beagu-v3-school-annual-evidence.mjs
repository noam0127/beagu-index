import {createIntelligenceReader} from '../preview/beagu-v3/intelligence-reader.mjs';
import {createLevelAuthorizer} from '../preview/beagu-v3/level-authorizer.mjs';
import {validAnnualQuery,historyRequest,validHistoryRequest,projectAnnualEvidence,compareAnnualEvidence} from '../preview/beagu-v3/school-annual-evidence.mjs';
async function runChecks(){
 let n=0;const check=(v,l)=>{if(!v)throw Error(l);n++};
 const id='A123456',other='B123456',token='a'.repeat(64),digest='b'.repeat(64);
 const q={source:'schoolAnnual',schoolIds:[id,other]};
 const fact=(key,value,referenceYear=2025)=>({group:'편집본 공식 학교정보',factKey:key,label:'UNTRUSTED LABEL',value,referenceYear,nationalAverage:'PRIVATE',regionalAverage:'PRIVATE'});
 const history=(school)=>({school_id:school,level:1,scope:'history',historyStatus:'OK',participationYears:school===id?[2025]:[],rows:[
 {year:2024,access_level:1,summary:{metrics:[fact('students','200명',2023),fact('teachers','10명',2024)]}},
 {year:2025,access_level:1,summary:{metrics:[fact('students',school===id?'1,000명':'600명'),fact('teachers','20명'),fact('classes','10개'),fact('students_per_class','20.5명'),fact('students_per_class_bad','1명'),fact('district_housing_price_mean','100원'),{group:'2025년 조사 영역별 점수 · 응답 표본 참고',label:'교직원 문화',value:'99점'},{group:'편집본 공식 학교정보',factKey:'Q31',value:'PRIVATE'}]}},
 {year:2023,access_level:1,summary:{metrics:[fact('students','300명',2023)]}},
 {year:2025,access_level:2,summary:{metrics:[fact('students','900명')]}}
 ],schoolQuestionModes:{Q31:'PRIVATE'},schoolQuestionSelections:{Q50:'PRIVATE'},respondents:1});
 const current=school=>({official2026_status:'OK',official2026:{[school]:{source_year:2026,student_count:700,teacher_total:20,male_teachers:5,female_teachers:15,second_grade_teachers:4,teacher_source_status:'MATCHED',ratio_basis:'ELEMENTARY_TEACHER_CERTIFIED',male_teacher_ratio:25,second_grade_teacher_ratio:20,school_phone:'PRIVATE'}},secret:'PRIVATE'});
 check(validAnnualQuery(q)&&validAnnualQuery({source:q.source,schoolIds:[id]}),'bounded query');
 for(const b of [{...q,schoolIds:[]},{...q,schoolIds:[id,id]},{...q,schoolIds:[id,other,'C123456']},{...q,schoolIds:['bad']},{...q,year:2026},{...q,token}])check(!validAnnualQuery(b),'reject malformed query');
 check(validHistoryRequest(historyRequest(id)),'fixed history');
 for(const b of [{...historyRequest(id),scope:'full'},{...historyRequest(id),scope:'latest'},{...historyRequest(id),viewLevel:2},{...historyRequest(id),action:'logout'},{...historyRequest(id),schoolId:'x'}])check(!validHistoryRequest(b),'reject broadened history');
 const a=projectAnnualEvidence(id,history(id),current(id)),b=projectAnnualEvidence(other,history(other),current(other));
 check(a.years.map(y=>y.year).join(',')==='2023,2024,2025,2026','four years');
 check(a.years[0].officialFacts.length===0&&a.years[0].participation==='not_verified','2023 unknown');
 check(a.years[1].officialFacts[0].referenceYear===2023,'disclosure reference distinct');
 check(a.years[2].officialFacts.map(x=>x.value).join(',')==='1000,20,10,20.5','allowlisted numeric projection');
 check(a.years[2].participation==='confirmed'&&b.years[2].participation==='not_verified','positive participation only');
 check(a.years.every(y=>y.surveySample===null&&y.surveyStatus==='sample_not_released'),'no fabricated sample');
 check(a.years[3].officialFacts.map(x=>x.value).join(',')==='700,20','2026 official');
 check(!/PRIVATE|Q31|Q50|UNTRUSTED LABEL|99점|respondents/.test(JSON.stringify(a)),'no private fields');
 let c=compareAnnualEvidence([a,b]);check(c.comparable.length===8&&c.comparable[0].referenceYear===2023,'same provenance matches');
 check(compareAnnualEvidence([a]).comparable.length===0,'one school no comparisons');
 const shifted=JSON.parse(JSON.stringify(b));shifted.years[1].officialFacts[0].referenceYear=2024;
 check(compareAnnualEvidence([a,shifted]).comparable.length===7,'different reference year excluded');
 const badValue=history(id);badValue.rows[0].summary.metrics=[fact('students','1,00명',2024),fact('teachers','-1명',2024),fact('classes','1.5개',2024),fact('students_per_class','0명',2025)];
 check(projectAnnualEvidence(id,badValue,current(id)).years[1].officialFacts.length===0,'invalid numbers and future year');
 const zero=history(id);zero.rows[0].summary.metrics=[fact('students','0명',2024)];
 check(projectAnnualEvidence(id,zero,current(id)).years[1].officialFacts.length===0,'legacy null-to-zero ambiguity withheld');
 const trueZero=current(id);trueZero.official2026[id].student_count=0;
 check(projectAnnualEvidence(id,history(id),trueZero).years[3].officialFacts[0].value===0,'explicit verified 2026 zero retained');
 const dup=history(id);dup.rows[0].summary.metrics.push(fact('students','300명',2024));
 for(const h of [history(other),{...history(id),scope:'full'},{...history(id),historyStatus:'PARTIAL'},{...history(id),participationYears:[2026]},{...history(id),level:2},{...history(id),error:'AUTH'},dup]){
  let err=false;try{projectAnnualEvidence(id,h,current(id))}catch{err=true}check(err,'bad history denied');
 }
 let level=1,active=true,calls=[],quota=true,revokeAt=0;
 const clock=()=>1000,expires_at=new Date(100000).toISOString();
 const authorizer=createLevelAuthorizer({clock,digestToken:async()=>digest,checkSession:async t=>active&&t===token?{access_level:level,expires_at,identity_visitor_id:'fixture',identity_campaign:'2026'}:null,callSchoolApi:async(t,body)=>{check(t===token,'bound token');calls.push(body);if(revokeAt===calls.length)active=false;return validHistoryRequest(body)?history(body.schoolId):current(body.schoolIds[0])}});
 const ctx=authorizer.open(token),anon=authorizer.open(null);
 const reader=createIntelligenceReader({authorize:authorizer.authorize,readLevelApi:authorizer.readLevelApi,clock,readPublic:async()=>{throw Error('unexpected public')},reserveQuota:async()=>quota,deadlineMs:1000});
 const ask=(mode,context=ctx)=>reader({mode,queries:[q]},context);
 check((await ask(0,anon)).code==='source_locked'&&calls.length===0,'lv0 denied');
 check((await ask(2)).code==='level_locked'&&calls.length===0,'lv2 denied');
 quota=false;check((await ask(1)).code==='rate_limited'&&calls.length===0,'quota before upstream');quota=true;
 let r=await ask(1);check(r.ok&&r.results[0].comparable.length===8&&calls.length===4,'two-school four upstream maximum');
 check(calls.every((b,i)=>i%2===0?validHistoryRequest(b):b.action==='percentiles'&&b.viewLevel===1),'least privilege all calls');
 level=2;r=await ask(2);check(r.ok&&calls.length===8,'lv2 same approved evidence');
 revokeAt=calls.length+1;r=await ask(2);check(!r.ok&&calls.length===9,'revocation stops subsequent calls');
 active=true;level=1;
 let denied=false;try{await authorizer.readLevelApi(ctx,{...historyRequest(id),scope:'full'})}catch{denied=true}check(denied&&calls.length===9,'transport rejects full read');
 const bare=createIntelligenceReader({authorize:authorizer.authorize,clock,readPublic:async()=>null,reserveQuota:async()=>true});
 check((await bare({mode:1,queries:[q]},ctx)).code==='source_unavailable','unmounted fail closed');
 return n;
}
console.log('PASS '+await runChecks()+' annual school evidence checks');
