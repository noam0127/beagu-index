import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assertRegionFeedPage from './helpers/region-feed-contract.cjs';
import { resolveSiteAccess } from '../ai/site-access-v1.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('school-report.html');
const copy=html.indexOf('id="copyCurrentSchool"'), tools=html.indexOf('id="schoolAiTools"'), question=html.indexOf('data-ai-question="features"'), lastQuestion=html.indexOf('data-ai-question="history"'), latest=html.indexOf('class="latest-year-status"'), report=html.indexOf('class="report-body"');
const guided=html.includes('id="schoolCopyLevel"'),locked=html.includes('id="schoolAiUnlock"');
if(locked){assert.match(html,/id="schoolAiLocked"/);assert.match(html,/id="schoolAiEnabled" hidden/);assert.match(html,/id="schoolAiLockLabel">🔒 LV.2</);assert.match(html,/if\(!counselorAllowed\(\)\)void chooseTier\(2\)/);}
if(guided){assert.ok(tools>=0&&tools<copy&&copy<latest&&latest<report);assert.equal(question,-1);assert.equal(lastQuestion,-1);}else assert.ok(tools>=0&&tools<copy&&copy<question&&question<lastQuestion&&lastQuestion<latest&&latest<report);
assert.equal((html.match(/id="copyCurrentSchool"/g)||[]).length,1);
const panel=html.match(/<details class="beagu-ai-panel" data-beagu-ai-panel id="schoolAiQuestions" open>[\s\S]*?<\/details>/)?.[0];assert.ok(panel);assert.match(panel,/id="copyCurrentSchool"/);if(guided){assert.match(panel,/맞춤형 AI 상담사/);assert.match(panel,/나만의 학교 상담사 만들기/);assert.equal((panel.match(/data-ai-question="/g)||[]).length,0);assert.equal((panel.match(/class="beagu-ai-step"/g)||[]).length,2);}else{assert.match(panel,/선택한 학교에 맞춘 개인화 프롬프트/);assert.equal((panel.match(/data-ai-question="/g)||[]).length,4);}assert.doesNotMatch(html,/id="schoolCopyPanel"|id="schoolCopyScope"/);
for(const page of ['home.html','search.html','search-lv1.html','statistics.html','games.html','challenge.html','school-report.html']){
 const s=read(page);
 if(assertRegionFeedPage(s,page))continue;
 const minimal=JSON.parse(read('release-info.json')).version&&s.includes('beagu-minimal-home');
 if(minimal){assert.equal(page,'home.html');if(s.includes('id="beagu-home-notice-hotfix"')){assert.match(s,/<section\b[^>]*data-notice-state[^>]*>[\s\S]*?<\/section>\s*<\/main>/);assert.match(s,/id="beaguHomeNoticeBody"[^>]* hidden/);}else assert.doesNotMatch(s,/<section\b[^>]*data-notice-state/);assert.doesNotMatch(s,/data-stat="(?:today|month|total)"/);assert.match(s,/href="release-policy.html"/);continue;}
 const notice=/<section\b[^>]*data-notice-state[^>]*>[\s\S]*?<\/section>/.exec(s);
 assert.ok(notice,page);
 const end=s.indexOf('</main>',notice.index);
 const after=s.slice(notice.index+notice[0].length,end); assert.ok(end>0&&(read('home.html').includes('beagu-minimal-home')?/^\s*<\/footer>\s*$/:/^\s*<section class="light-touch-visit"[\s\S]*?<\/section>\s*<\/footer>\s*$/).test(after),page); assert.match(s.slice(0,notice.index),/<footer class="beagu-common-footer"[^>]*>\s*$/);
}
const verifier=html.slice(html.indexOf('  function verifiedReportTier('),html.indexOf('  async function restoreReportTier('));
const counselor=locked?html.slice(html.indexOf('  function counselorAllowed('),html.indexOf('  function tierUI(')):'';
const source=verifier+counselor+html.slice(html.indexOf('  // Copy only explicitly projected'),html.indexOf('  initialize().catch(e=>'));
const facilities=html.indexOf('id="reportFacilities"'),official=html.indexOf('id="reportPublicBasics2026"'),history=html.indexOf('class="year-overview"');
assert.ok(official>=0&&official<facilities&&facilities<tools&&tools<history,'basic-tab facilities immediately follow official school data; AI remains before history');
assert.equal((html.match(/id="reportFacilities"/g)||[]).length,1,'facility host unique');
const participant=read('search-lv1.html');assert.doesNotMatch(participant,/data-beagu-ai-panel/);assert.doesNotMatch(read('search.html'),/data-beagu-ai-panel/);
assert.match(html,guided?/학교정보와 상담 프롬프트 복사/:/학교정보 제공 · 복사/);assert.match(read('js/level-search.js'),/detail\.prepend\(schoolTools\)/);
assert.ok(source.includes("addEventListener('click'"));
const token='a'.repeat(64), expires_at=new Date(Date.now()+60000).toISOString();
async function exercise(tier,{denied=false,provisional=false,changed=false,noEdition=false}={}){
 const state={school:{school_id:'1234567',school_name:'테스트초등학교',sido:'부산',support_office:'교육지원청',establishment:'공립'},tier,authLevel:tier,authToken:token,reportSerial:1,demo:false,catalog:{years:{'2025':{items:[{id:'Q01',label:'테스트 문항'}]}}}};
 let handler,output,calls=[];
 const button={disabled:locked&&tier!==2,dataset:{},addEventListener(type,fn){assert.equal(type,'click');handler=fn;}}, status={textContent:''};
 vm.runInNewContext(source,{$:id=>id==='copyCurrentSchool'?button:status,state,remembered:()=>token,yearData:()=>({percentile:80}),window:{
 BeaguPublicSchoolBasics2026:{load:async()=>({'1234567':{source_year:2026,student_count:100,teacher_total:10,male_teacher_ratio:30,second_grade_teacher_ratio:20}})},
 BeaguHistoricalClosedChoice:(y,q,v)=>v==='승인보기'?v:null,
 Beagu2026ApprovedResults:{summary:()=>({Q01:'승인값',Q31:'금지값31',Q50:'금지값50',Q51:'금지값51'}),filterResults:()=>[{questionId:'Q01',row:-1,values:['승인값']},{questionId:'Q31',row:-1,values:['금지값31']}]},
 Beagu2026Questionnaire:{Q01:{question:'승인된 2026 문항',kind:'single',options:['승인값']}}
 },canonicalRegion:v=>v,tierCall:async(action)=>{
 calls.push(action);
 if(action==='verify'){if(denied)throw Error('denied');return {level:tier,provisional,expires_at};}
 if(changed)state.reportSerial++;
 return {school_id:'1234567',level:tier,edited2026:!noEdition,editedPercentile:noEdition?null:92,respondents:123456789,raw:'RAW_SECRET',schoolQuestionModes:[{year:2025,questionId:'Q01',modeOption:'승인보기'}],rows:[{year:2025,access_level:2,summary:{metrics:[{group:'편집본 공식 학교정보',factKey:'district_housing_price_mean',label:'공시가격',value:'100원'}]}}]};
 },navigator:{clipboard:{writeText:async v=>{output=v;}}}});
 await handler();assert.equal(button.disabled,locked&&tier!==2);
 if(locked&&tier!==2){assert.equal(output,undefined);assert.equal(calls.length,0);return;}
 if(denied||changed||(tier===2&&provisional)){assert.equal(output,undefined);return;}
 assert.ok(output.includes("AI 활용 안내: 이 자료는 이용자의 인증 레벨에 따라 제공되며, ChatGPT, Gemini, Claude 등 외부 AI를 활용한 개인 맞춤형 분석에 사용할 수 있습니다. 다만 무단 대량 수집, 인증 권한 우회 및 인증 제한 자료의 불특정 다수를 대상으로 한 재배포는 금지합니다."));assert.ok(output.includes("AI는 조사 연도, 문항의 의미, 점수 방향, 비교집단 및 대표성의 한계를 고려하여 분석해야 합니다. 확인되지 않은 정보를 추정하거나 학교 및 개인의 우열을 단정하지 마세요."));assert.ok(output.includes('AI 분석 지시:'));assert.doesNotMatch(output,/외부 AI에 입력하지 마세요|Lv\.0 공개 자료와 공개 자료용 질문만/);assert.ok(output.includes('테스트초등학교'));assert.ok(output.includes('학생 수: 100명'));
 assert.ok(!output.includes(token)&&!output.includes('RAW_SECRET')&&!output.includes('123456789')&&!output.includes('금지값'));
 if(guided){for(const mode of ['1. 학교 특징 분석','2. 나에게 맞는 학교','3. 다른 학교와 비교','4. 연도별 변화 분석'])assert.ok(output.includes(mode));assert.equal((output.match(/통합 상담 지시/g)||[]).length,1);}
 if(tier===0){assert.equal(calls.length,0);assert.ok(!output.includes('승인보기'));assert.ok(output.includes('AI 분석 지시:'));}
 if(tier===1){assert.ok(output.includes('개인 맞춤형 분석'));assert.ok(output.includes('열람 권한 제한'));assert.ok(output.includes('승인보기'));assert.ok(!output.includes('승인된 2026 문항')&&!output.includes('공시가격'));}
 if(tier===2){assert.ok(output.includes('[2026 공식 학교 기본정보 · 학교알리미 기반]'));assert.ok(output.includes('[2025 자발적 인식조사 · 공개 종합 백분위]')&&output.includes('80.0백분위'));assert.ok(output.includes('[2026 편집본 기준]')&&output.includes('점수 해석:')&&output.includes('통합 상담 지시'));if(noEdition){assert.ok(output.includes('활성 편집본 미확인')&&!output.includes('종합 백분위: '));}else assert.ok(output.includes('[2026 자발적 인식조사 · 종합 백분위]')&&output.includes('종합 백분위: 92'));for(const excluded of ['[2023년','[2024년','[2025년 자발적 인식조사','[2026년 자발적 인식조사','[공식 학교정보 ·','[2026년 문항별 전국·지역 비교','[세부 조사자료]','승인보기','승인된 2026 문항','공시가격'])assert.ok(!output.includes(excluded),'excluded '+excluded);}
}
await exercise(0);await exercise(1);await exercise(2);await exercise(2,{noEdition:true});await exercise(1,{denied:true});await exercise(2,{denied:true});await exercise(2,{provisional:true});await exercise(2,{changed:true});
for(const level of [1,2]){
 const result=await resolveSiteAccess({readToken:()=>token,verify:async()=>({ok:true,status:200,json:async()=>({level,provisional:false,expires_at})})});
 assert.equal(result.site2026,level===2);assert.equal(result.externalSurvey,false);assert.equal(result.externalScope,'public');
}
const expired=await resolveSiteAccess({readToken:()=>token,verify:async()=>({ok:true,status:200,json:async()=>({level:2,provisional:false,expires_at:'2000-01-01'})})});
assert.equal(expired.site2026,false);
console.log('PASS school copy order, seven notice positions, tier projection and fail-closed mock authorization');
