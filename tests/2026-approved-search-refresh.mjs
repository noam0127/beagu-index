import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const read=path=>readFileSync(path,'utf8');
const route=read('search-lv2.html');
const html=read('search-lv1.html');
const search=read('js/level-search.js');
const culture=read('js/school-mbti-v1.js');
const api=read('supabase/functions/beagu-level-api/index.ts');
const policy=read('supabase/functions/_shared/release-policy.mjs');

assert.match(route,/location\.replace\(destination\.href\)/,'Lv2 legacy route must redirect to active unified search');
assert.match(route,/search-lv1\.html/);
assert.match(html,/js\/level-search\.js\?v=[a-z0-9-]+/);
assert.match(html,/js\/school-mbti-v1\.js\?v=20261118-approved-auto60-v1/);
assert.doesNotThrow(()=>new Script(search));
assert.doesNotThrow(()=>new Script(culture));
assert.match(search,/async function refreshApproved2026OnScreen\(\)/);
assert.match(search,/window\.setInterval\(\(\)=>\{void refreshApproved2026OnScreen\(\)\},60000\)/);
assert.match(search,/document\.visibilityState!=='visible'/);
assert.match(search,/document\.addEventListener\('visibilitychange'/);
assert.match(search,/loadPagePercentiles\(visiblePageSchools,requestId\)/);
assert.match(search,/api\('school',\{schoolId:id\}\)/);
assert.match(search,/Number\(r\.year\) === 2026/);
assert.match(search,/const sync=approved2026Views\.get\(detail\)/);
assert.match(search,/if\(sync\)sync\(fresh,false\)/);
assert.match(search,/approved2026Views\.get\(detail\)\?\.\(null,true\)/);
assert.doesNotMatch(search,/Preserve the last server-approved result on transient network errors/);
assert.match(search,/\.querySelector\('\.year-tabs button\[data-year="2026"\]\[aria-selected="true"\]'\)/);
assert.match(search,/window\.BeaguSchoolMBTI\.invalidateCache\?\.\(\)/);
assert.match(culture,/function invalidateCache\(\)\{cache\.clear\(\);\}/);
const manual=['v1.12.09','v1.12.09.1','v1.12.09.2','v1.12.09.3','v1.12.09.4','v1.12.10','v1.12.11','v1.13.00','v1.13.01','v1.13.02','v1.13.03','v1.13.04','v1.14.01','v1.14.02','v1.14.03','v1.14.04','v1.14.05','v1.14.06','v1.14.07','v1.15.00'].includes(JSON.parse(read('release-candidate.json')).version);
if(manual){
 assert.ok(api.includes("level===2?await admin.rpc('beagu_2026_edited_read_v1'"),'Registered edition is server-only and Lv2-only');
 assert.ok(api.includes("level===2&&edited.data.active===true?edited.data.schools?.[id]:null"),'Only the active edition can supply data');
 assert.ok(api.includes("level===2?filterEdited2026Results(finalRow?.questions)"),'Every released answer passes the privacy filter');
 assert.ok(api.includes('releaseMetrics(metrics.data||[],catalog.data||[],level,false)'));
 assert.doesNotMatch(api,/beagu_2026_lv2_released_question_results/,'No legacy automatic release fallback');
}else{
 assert.ok(api.includes('releaseMetrics(metrics.data||[],catalog.data||[],level,level>=2&&lv2Approved2026!==null)'), 'Lv2 2026 immediate release must depend on separately verified snapshot');
assert.ok(api.includes("admin.rpc('beagu_2026_lv2_released_question_results'"), 'Lv2 exact snapshot review gate must be server-only');
}
assert.match(api,/rows\.push\(\{year,access_level:year===2026\?1:2/);
assert.match(policy,/approved2026ReleaseIsOldEnough\(r\.approved_at\)/);
assert.match(policy,/RELEASE_DELAY_MS=24\*60\*60\*1000/);
assert.doesNotMatch(search,/beagu_2026_school_coverage|beagu_school_question_aggregates_v2|forms\/d\/e\//,
  'Client refresh must not fetch private form or raw school responses');
const publicSearch=read('search.html');
const report=read('school-report.html');
const compare=read('js/statistics-compare.js');
for(const frontend of [publicSearch,report,compare]){
  assert.match(frontend,/window\.setInterval\(refreshVisible2026,60000\)/);
  assert.match(frontend,/document\.visibilityState!=='visible'/);
  if(frontend===report)assert.match(frontend,/from\('beagu_school_report_yearly'\)/);
  if(frontend===compare)assert.match(frontend,/authRequest\('percentiles',\{schoolIds:requested\},token\)/);
}
assert.match(publicSearch,/async function readPublic2026\(\)\{return new Map\(\);\}/);
assert.match(publicSearch,/locked:true,viewerTier:0/);
assert.doesNotMatch(publicSearch,/\.select\('school_id,percentile'\).*\.eq\('survey_year',2026\)/);
assert.match(report,/state\.years\['2026'\]\.approved=false/);
assert.match(report,/state\.years\['2026'\]\.items=\{\}/);
if(manual){
 assert.match(report,/state\.tier===2&&Object\.values\(current\.items/);
 assert.match(report,/const releasedQuestions=requested===2\?/);
}else assert.match(report,/state\.tier>=1&&Object\.values\(current\.items/);
assert.match(compare,/state\.public2026\.delete\(id\)/);
assert.match(compare,/void loadApprovedSchool\(id,true\)/);
console.log('PASS: legacy Lv2 redirects; visible unified search refreshes 2026 approved-only releases every minute');
