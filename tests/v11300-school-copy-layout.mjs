import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { resolveSiteAccess } from '../ai/site-access-v1.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('school-report.html');
const copy=html.indexOf('id="copyCurrentSchool"'), tools=html.indexOf('id="schoolAiTools"'), question=html.indexOf('data-ai-question="features"'), lastQuestion=html.indexOf('data-ai-question="history"'), latest=html.indexOf('class="latest-year-status"'), report=html.indexOf('class="report-body"');
assert.ok(tools>=0&&tools<copy&&copy<question&&question<lastQuestion&&lastQuestion<latest&&latest<report);
assert.equal((html.match(/id="copyCurrentSchool"/g)||[]).length,1);
const panel=html.match(/<details class="beagu-ai-panel" data-beagu-ai-panel id="schoolAiQuestions" open>[\s\S]*?<\/details>/)?.[0];assert.ok(panel);assert.match(panel,/id="copyCurrentSchool"/);assert.match(panel,/선택한 학교에 맞춘 개인화 프롬프트/);assert.doesNotMatch(html,/id="schoolCopyPanel"|id="schoolCopyScope"/);assert.equal((panel.match(/data-ai-question="/g)||[]).length,4);
for(const page of ['index.html','search.html','search-lv1.html','statistics.html','games.html','challenge.html','school-report.html']){
 const s=read(page);
 const notice=/<section\b[^>]*data-notice-state[^>]*>[\s\S]*?<\/section>/.exec(s);
 assert.ok(notice,page);
 const end=s.indexOf('</main>',notice.index);
 assert.ok(end>0&&/^\s*$/.test(s.slice(notice.index+notice[0].length,end)),page);
}
const verifier=html.slice(html.indexOf('  function verifiedReportTier('),html.indexOf('  async function restoreReportTier('));
const source=verifier+html.slice(html.indexOf('  // Copy only explicitly projected'),html.indexOf('  initialize().catch(e=>'));
assert.ok(tools<html.indexOf('id="reportFacilities"')&&tools<html.indexOf('class="year-overview"'));
const participant=read('search-lv1.html');assert.doesNotMatch(participant,/data-beagu-ai-panel/);assert.doesNotMatch(read('search.html'),/data-beagu-ai-panel/);
assert.match(html,/학교정보 제공 · 복사/);assert.match(read('js/level-search.js'),/detail\.prepend\(schoolTools\)/);
assert.ok(source.includes("addEventListener('click'"));
const token='a'.repeat(64), expires_at=new Date(Date.now()+60000).toISOString();
async function exercise(tier,{denied=false,provisional=false,changed=false}={}){
 const state={school:{school_id:'1234567',school_name:'테스트초등학교',sido:'부산',support_office:'교육지원청',establishment:'공립'},tier,authToken:token,reportSerial:1,demo:false,catalog:{years:{'2025':{items:[{id:'Q01',label:'테스트 문항'}]}}}};
 let handler,output,calls=[];
 const button={disabled:false,addEventListener(type,fn){assert.equal(type,'click');handler=fn;}}, status={textContent:''};
 vm.runInNewContext(source,{$:id=>id==='copyCurrentSchool'?button:status,state,remembered:()=>token,yearData:()=>({percentile:80}),window:{
 BeaguPublicSchoolBasics2026:{load:async()=>({'1234567':{source_year:2026,student_count:100,teacher_total:10,male_teacher_ratio:30,second_grade_teacher_ratio:20}})},
 BeaguHistoricalClosedChoice:(y,q,v)=>v==='승인보기'?v:null,
 Beagu2026ApprovedResults:{summary:()=>({Q01:'승인값',Q31:'금지값31',Q50:'금지값50',Q51:'금지값51'})},
 Beagu2026Questionnaire:{Q01:{question:'승인된 2026 문항'}}
 },tierCall:async(action)=>{
 calls.push(action);
 if(action==='verify'){if(denied)throw Error('denied');return {level:tier,provisional,expires_at};}
 if(changed)state.reportSerial++;
 return {school_id:'1234567',level:tier,edited2026:true,editedPercentile:92,respondents:123456789,raw:'RAW_SECRET',schoolQuestionModes:[{year:2025,questionId:'Q01',modeOption:'승인보기'}],rows:[{year:2025,access_level:2,summary:{metrics:[{group:'편집본 공식 학교정보',factKey:'district_housing_price_mean',label:'공시가격',value:'100원'}]}}]};
 },navigator:{clipboard:{writeText:async v=>{output=v;}}}});
 await handler();assert.equal(button.disabled,false);
 if(denied||changed||(tier===2&&provisional)){assert.equal(output,undefined);return;}
 assert.ok(output.includes('테스트초등학교'));assert.ok(output.includes('학생 수: 100명'));
 assert.ok(!output.includes(token)&&!output.includes('RAW_SECRET')&&!output.includes('123456789')&&!output.includes('금지값'));
 if(tier===0){assert.equal(calls.length,0);assert.ok(!output.includes('승인보기'));assert.ok(output.includes('AI 분석 지시:'));}
 if(tier===1){assert.ok(output.includes('개인 열람용'));assert.ok(output.includes('열람 권한 제한'));assert.ok(output.includes('승인보기'));assert.ok(!output.includes('승인된 2026 문항')&&!output.includes('공시가격'));}
 if(tier===2){assert.ok(output.includes('승인된 2026 문항')&&output.includes('공시가격'));assert.ok(output.indexOf('[공식 학교정보 ·')<output.indexOf('[2023년 자발적 인식조사'));assert.ok(output.includes('점수 해석:'));}
}
await exercise(0);await exercise(1);await exercise(2);await exercise(1,{denied:true});await exercise(2,{provisional:true});await exercise(2,{changed:true});
for(const level of [1,2]){
 const result=await resolveSiteAccess({readToken:()=>token,verify:async()=>({ok:true,status:200,json:async()=>({level,provisional:false,expires_at})})});
 assert.equal(result.site2026,level===2);assert.equal(result.externalSurvey,false);assert.equal(result.externalScope,'public');
}
const expired=await resolveSiteAccess({readToken:()=>token,verify:async()=>({ok:true,status:200,json:async()=>({level:2,provisional:false,expires_at:'2000-01-01'})})});
assert.equal(expired.site2026,false);
console.log('PASS school copy order, seven notice positions, tier projection and fail-closed mock authorization');
