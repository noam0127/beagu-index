import releaseContract from './helpers/release-contract.cjs';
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
const registeredMbti=releaseContract.hasFeature('registeredSchoolMbti',JSON.parse(read('release-candidate.json')).version);
if(registeredMbti){
 assert.match(html,/js\/school-mbti-v1\.js\?v=[a-z0-9-]+/);
 assert.match(culture,/window\.BeaguRegisteredMBTI\.read\(ids\.slice\(i,i\+20\),token\)/);
 if(releaseContract.hasFeature('schoolParticipationHonor',JSON.parse(read('release-candidate.json')).version)){
  assert.match(culture,/g===generation&&!document\.hidden&&token===remembered\(\)/);
  assert.match(culture,/addEventListener\('pagehide',invalidateCache\)/);
  assert.match(culture,/if\(document\.hidden\)invalidateCache\(\)/);
  assert.match(api,/const readHonorHall=createHonorRpcReader\(\{admin,enabled:\(\)=>false\}\)/,'Hall must remain disabled in the participation candidate');
 }else assert.match(culture,/g===generation&&token===remembered\(\)/);
 assert.match(culture,/if\(!r\.edition\|\|edition&&edition!==r\.edition\|\|level&&level!==r\.level\)return/);
}else assert.match(html,/js\/school-mbti-v1\.js\?v=20261118-approved-auto60-v1/);
assert.doesNotThrow(()=>new Script(search));
assert.doesNotThrow(()=>new Script(culture));
assert.match(search,/async function refreshApproved2026OnScreen\(\)/);
assert.match(search,/window\.setInterval\(\(\)=>\{void refreshApproved2026OnScreen\(\)\},60000\)/);
assert.match(search,/document\.visibilityState!=='visible'/);
assert.match(search,/document\.addEventListener\('visibilitychange'/);
assert.match(search,/loadPagePercentiles\(visiblePageSchools,requestId\)/);
if(releaseContract.hasFeature('boundedSchoolReads',JSON.parse(read('release-candidate.json')).version)){assert.match(search,/api\('school',\{schoolId:id,scope:'latest'\},requestId\)/);assert.match(search,/if\(serial!==requestId\|\|!card\.isConnected\|\|!session\)return;/);}else assert.match(search,/api\('school',\{schoolId:id\}\)/);
// Registered-edition 2026 answers are not read from legacy rows.
assert.match(search,/if\(year===2026&&Number\(viewerTier\)<1\)/);
assert.match(search,/Beagu2026ApprovedResults\?\.render\(host,results2026,\{level:viewerTier\}\)/);
assert.match(search,/rows=\(Array\.isArray\(rows\)\?rows:\[\]\)\.filter\(row=>Number\(row\.year\)!==2026\);/);
assert.match(search,/results2026=\[\];\s*latest2026Status='error'/);
assert.match(search,/const sync=approved2026Views\.get\(detail\)/);
assert.match(search,/if\(sync\)sync\(fresh,false\)/);
assert.match(search,/approved2026Views\.get\(detail\)\?\.\(null,true\)/);
assert.doesNotMatch(search,/Preserve the last server-approved result on transient network errors/);
assert.match(search,/\.querySelector\('\.year-tabs button\[data-year="2026"\]\[aria-selected="true"\]'\)/);
assert.match(search,/window\.BeaguSchoolMBTI\.invalidateCache\?\.\(\)/);
if(registeredMbti){
 assert.match(culture,/function invalidateCache\(\)\{generation\+\+;document\.querySelectorAll\('\.beagu-mbti-badge'\)\.forEach\(n=>\{/);
 assert.match(culture,/if\(n\.closest\('\.school-card\[data-access-level="2"\]'\)\)n\.remove\(\)/);
 assert.match(culture,/Number\(c\.dataset\.accessLevel\)===2&&/);
 assert.match(culture,/if\(!still\(\)\|\|level!==2\)return/);
 assert.match(culture,/addEventListener\('beagu:participation-logged-out',invalidateCache\)/);
}else assert.match(culture,/function invalidateCache\(\)\{cache\.clear\(\);\}/);
const manual=releaseContract.hasFeature('manualEditionLv2',JSON.parse(read('release-candidate.json')).version);
if(manual){
 releaseContract.assertEditionReadGate(api,JSON.parse(read('release-info.json')).version);
 assert.ok(api.includes("edited.data.active===true?edited.data.schools?.[id]:null"),'Only the active edition can supply data');
 assert.ok(api.includes("filterEdited2026Results(finalRow?.questions)"),'Every released answer passes the privacy filter');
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
 assert.match(report,/state\.tier>=1&&Object\.values\(current\.items/);
 assert.match(report,/if\(!\[1,2\]\.includes\(tier\)\)return \{status:'locked',percentile:null,questions:\[\],items:\{\}\}/);
 assert.match(report,/if\(response\.edited2026!==true\)throw Error\('EDITION_UNAVAILABLE'\)/);
 assert.match(report,/const questions=filter\.filterResults\(response\.schoolQuestionResults2026\)/);
 assert.match(report,/const releasedQuestions=projection\.items/);
}else assert.match(report,/state\.tier>=1&&Object\.values\(current\.items/);
assert.match(compare,/state\.public2026\.delete\(id\)/);
assert.match(compare,/void loadApprovedSchool\(id,true\)/);
console.log('PASS: legacy Lv2 redirects; visible unified search refreshes 2026 approved-only releases every minute');
