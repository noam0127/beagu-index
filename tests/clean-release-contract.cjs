const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),read=p=>require('./helpers/member-stage2-contract.cjs').beforeAuthCache(p,fs.readFileSync(path.join(root,p),'utf8'));
for(const p of ['home.html','search.html','search-lv1.html','statistics.html','challenge.html']){
 const html=read(p);assert.equal((html.match(/js\/beagu-release-info-v1\.js/g)||[]).length,1);
 assert.match(html,/<a href="games.html">플레이<\/a>/);assert.match(html,/<a href="statistics.html"[^>]*>(?:학교비교|비교|지역·학교비교)<\/a>/);
}
assert.doesNotMatch(read('home.html'),/id="teacher-game-title"/);assert.doesNotMatch(read('home.html'),/학교별 근무난이도 게임으로 확인하기/);
for(const p of ['search.html','search-lv1.html']){const html=read(p);assert.match(html,/data-region-compact-heading aria-labelledby="searchTitle"/);assert.match(html,/<h1 id="searchTitle" aria-label="지역검색">/);assert.match(html,/data-region-removed-survey hidden>/);assert.doesNotMatch(html,/beagu-search-hero-magnifier|우리 지역의 학교를 살펴보고/);}
assert.match(read('statistics.html'),/beagu-clean-hero-icon/);
const js=read('js/beagu-release-info-v1.js');assert.doesNotMatch(js,/innerHTML|localStorage|sessionStorage|supabase/i);
assert.match(js,/m.environment==='production'&&verified/);
const m=JSON.parse(read('release-info.json'));assert.equal(m.environment,'candidate');assert.equal(m.commit,null);
const roadmap=JSON.parse(read('development-roadmap.json'));assert.ok(roadmap.versions.length>=16);assert.equal(new Set(roadmap.versions.map(v=>v.version)).size,roadmap.versions.length);assert.ok(roadmap.versions.some(v=>v.version==='v1.11.2'&&v.name==='함께하기'));assert.ok(roadmap.inventory.every(x=>x.target_versions.length));
console.log('clean release source contract passed');

if(require('./helpers/release-contract.cjs').hasFeature('surveyParticipationDetail',m.version)){
 const survey=read('survey.html'),participate=read('participate.html'),menu=read('js/beagu-communication-court-v11406.js'),worker=read('scripts/beagu-survey-detail-daily-v12308.gs'),receiver=read('supabase/functions/beagu-2026-public-count-ingest/index.ts');
 assert.match(survey,/id="tc-detail" data-enabled="false"/,'Detail release remains disabled pending verified data and approval');
 assert.equal((survey.match(/supabaseClient\.from\(/g)||[]).length,1,'Only one public count read');
 // v1.27.00 deliberately removes the deferred detail read, not the security gate.
 const lightHistory=require('./helpers/release-contract.cjs').compare(m.version,'v1.27.00')>=0;
 if(lightHistory){
  assert.ok(survey.includes("supabaseClient.from('beagu_home_cumulative_stats').select('total_responses,total_schools').eq('id',1)"));
  assert.doesNotMatch(survey,/survey_detail_v1|detailEnabled|detailSnapshot|BeaguSurveyParticipation|beagu-survey-participation-v12308\.js/,'Light history must never fetch or render deferred detail');
  assert.match(survey,/id="tc-school-rate" class="tc-kpi-value"[^>]*>—</);
  assert.doesNotMatch(survey,/id="tc-historical"/,'old 지난 기록 tile removed');
  assert.match(survey,/이전 공개 누계 2023~2025 누적 18,797건 · 4,177개교 \(이전 공개 기준\)/);
  assert.match(survey,/OUR HISTORY · 2023–2025/);
 }else{
 assert.ok(survey.includes("supabaseClient.from('beagu_home_cumulative_stats').select(detailEnabled?'total_responses,total_schools,survey_detail_v1':'total_responses,total_schools').eq('id',1)"));
 }
 assert.doesNotMatch(survey,/submit_survey|supabaseClient\.rpc|\.insert\(|\.upsert\(|\.update\(|\.delete\(/,'No survey writes');
 // Permit this exact reviewed recovery asset revision; keep all survey/auth contracts.
 const authAssetSurvey=survey.replaceAll('js/beagu-participation-auth-v2.js?v=auth20261211stability"','js/beagu-participation-auth-v2.js?v=auth20261208recovery"').replaceAll('js/beagu-participation-auth-v2.js?v=auth20261208recovery"','js/beagu-participation-auth-v2.js?v=12309-session"');
 assert.match(authAssetSurvey,require('./helpers/release-contract.cjs').compare(m.version,'v1.23.09')>=0?/js\/beagu-participation-auth-v2\.js\?v=12309-session/:/js\/beagu-participation-auth-v2\.js\?v=12305-welcome/);
 assert.match(participate,/id="surveyFormLink" href="\/go\/survey\//);
 assert.ok(read('js/beagu-school-menu-v1.js').includes("'설문 결과·참여 현황', 'survey.html'"),'v2.02.48 통합 메뉴 모델에 설문 결과·참여 현황 항목');
 assert.match(worker,/BEAGU_SURVEY_DETAIL_V1_DAY=86400000/);
 assert.doesNotMatch(worker,/ScriptApp\.newTrigger|ScriptApp\.deleteTrigger/);
 assert.match(receiver,/BEAGU_SURVEY_DETAIL_V1_ENABLED'\)!=='true'/);
 if(require('./helpers/release-contract.cjs').hasFeature('clearCourtPresentation',m.version)){
  assert.match(receiver,/const merged=roster\?\{\.\.\.snap,participation2026:roster\}:snap/);
  assert.match(receiver,/\.update\(\{survey_detail_v1:merged\}\)\.eq\('id',1\)\.eq\('total_responses',row\.total_responses\)/);
  assert.match(receiver,/q=oldDetail\?q\.eq\('survey_detail_v1->>as_of',oldDetail\.as_of\):q\.is\('survey_detail_v1->>as_of',null\)/);
  assert.match(receiver,/q=roster\?q\.eq\('survey_detail_v1->participation2026->>revision',roster\.revision\):q\.is\('survey_detail_v1->participation2026',null\)/);
  assert.match(receiver,/if\(prev===null\)q=q\.is\('survey_detail_v1',null\)/);
  assert.match(receiver,/if\(written\?\.length!==1\)return send\(409,\{error:'DETAIL_CONCURRENT_UPDATE'\}\)/);
  if(!lightHistory)assert.match(survey,/detailApi\.validate\(\{schema:rawDetail\.schema,as_of:rawDetail\.as_of,years:rawDetail\.years\}\)/);
 }else assert.match(receiver,/\.update\(\{survey_detail_v1:snap\}\)\.eq\('id',1\)\.eq\('total_responses',row\.total_responses\)/);
 assert.match(receiver,/bytes>\(detail\?16384:768\)/);
 assert.ok(receiver.indexOf("if(detail)return await receiveSurveyDetail")>receiver.indexOf("return send(401,{error:'UNAUTHORIZED'})"),'New route retains existing authentication');
 console.log('v1.23.08 detail-disabled public-only source contract passed');
}
// v2.01.27: school-qa.html 새 AI 구조화 의도 응답 렌더링 계약(VM DOM 스텁)
require('./school-qa-render-v20127.cjs');
// v2.01.36: school-qa.html answer_links 링크 칩 렌더링 계약(VM DOM 스텁)
require('./school-qa-render-v20136.cjs');
