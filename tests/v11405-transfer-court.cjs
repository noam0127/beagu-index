'use strict';
const releaseContract=require('./helpers/release-contract.cjs');
const cmsContract=require('./helpers/culture-chat-cms-contract.cjs');
const dailyHearts=require('./helpers/daily-hearts-contract.cjs');
const cmsServerFiles=cmsContract.verify();
const {createHash}=require('node:crypto');

const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{execFileSync}=require('node:child_process');
const read=p=>require('./helpers/member-stage2-contract.cjs').beforeAuthCache(p,fs.readFileSync(p,'utf8'));
const home=read('home.html'),minimal=home.includes('beagu-minimal-home'),title=minimal?'BAEGU':'나에게 맞는 학교를 찾으세요.';
const main=home.slice(home.indexOf('<main'));
if(minimal){assert.match(main,/<h1 id="beaguLandingTitle"><a class="beagu-unified-brand beagu-wordmark"/);assert.doesNotMatch(main,/beagu-common-footer|data-cumulative=|data-beagu-xp|id="beaguTodaySchools"|id="beagu2026Ranking"|survey-access-link/);assert.ok(main.includes('id="homeSchoolSearch"'));}else assert.ok(main.includes('<h1 id="beaguLandingTitle">'+title+'</h1>'));
const personalSchoolFeed=releaseContract.hasFeature('personalSchoolFeed',JSON.parse(read('release-info.json')).version);
const rising=main.includes('data-interest-home="true"');
if(personalSchoolFeed){require('./helpers/personal-school-feed-contract.cjs').homeSurface(home);const nav=home.match(/<nav id="beagu-primary-nav"[\s\S]*?<\/nav>/)[0];for(const p of ['search.html','statistics.html','culture-reports.html','faq.html'])assert.ok(nav.includes('href="'+p+'"'));}else if(rising){assert.ok(main.indexOf(title)<main.indexOf('id="beaguInterest"'));assert.ok(main.includes('data-interest-top-ten="true"'));assert.doesNotMatch(main,/<div class="beagu-home-quicklinks"/);const nav=home.match(/<nav id="beagu-primary-nav"[\s\S]*?<\/nav>/)[0];for(const p of ['search.html','statistics.html','culture-reports.html','faq.html'])assert.ok(nav.includes('href="'+p+'"'));}
else{assert.ok(main.indexOf(title)<main.indexOf('beagu-home-quicklinks'));for(const p of ['search.html','statistics.html','culture-reports.html','faq.html'])assert.ok(main.includes('href="'+p+'"'));}
assert.ok(!/<section class="(?:beagu-survey-purpose|card beagu-knowledge-v11401|beagu-landing-invitation)"/.test(main));assert.ok(read('research.html').includes('유효 응답 785건'));assert.ok(read('about.html').includes('왜 이름이 배구지수인가요?'));
const pages=["home.html","search.html","search-lv1.html","school-report.html","statistics.html","games.html","challenge.html","levels.html","survey.html","result.html","about.html","school-culture.html","teacher-transfer.html","work-environment.html","democratic-culture.html","research.html","methodology.html","faq.html","ai-guide.html","arcade-history.html","release-policy.html"];
const retired=releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.21.00')>=0;
if(retired)pages.splice(pages.indexOf('result.html'),1);
let footer;
for(const path of [...pages,...(minimal?['culture-reports.html']:[])]){const html=read(path);const regionFeed=require('./helpers/region-feed-contract.cjs')(html,path);const hasFooter=(!minimal||path!=='home.html'); /* v2.02.26 — 지역검색 첫 화면에도 공지 푸터(#107) */assert.equal((html.match(/class="beagu-common-footer"/g)||[]).length,hasFooter?1:0,path);for(const stat of ['today','month','total'])assert.equal((html.match(new RegExp('data-stat="'+stat+'"','g'))||[]).length,minimal?0:1,path);assert.equal((html.match(/id="beaguHomeNoticeBody"/g)||[]).length,(hasFooter||path==="home.html"&&!personalSchoolFeed&&releaseContract.hasFeature("homeNoticeRestored",JSON.parse(read("release-info.json")).version))?1:0,path);if(!hasFooter)continue;assert.ok(html.includes('beagu-transfer-court-v11405.css'),path);const m=html.match(/<footer class="beagu-common-footer"[\s\S]*?<\/footer>/);assert.ok(m,path);if(footer)assert.equal(m[0],footer,path);else footer=m[0];}
for(const path of ['js/beagu-survey-fold-v1.js','js/beagu-home-notice-public-v1.js','js/visit-stats.js','js/beagu-release-info-v1.js','js/school-search-card-v1.js','js/beagu-home-schools-v1.js'])new vm.Script(read(path));
assert.match(read('js/beagu-survey-fold-v1.js'),/tail\.textContent=value/);
assert.match(read('js/beagu-survey-fold-v1.js'),/자료 해석 시 유의사항/);
assert.match(read('js/beagu-home-notice-public-v1.js'),/X-Beagu-Session/);
assert.match(read('js/school-search-card-v1.js'),/해당 학교 전체의 교직문화를 대표하지 않습니다/);
const version=JSON.parse(read('release-info.json')).version;
const memberStage2Files=require('./helpers/member-stage2-contract.cjs').approved(read);
const memberStage1Files=require('./helpers/member-stage1-contract.cjs')(read);
assert.ok(releaseContract.hasFeature('transferHome',version));
assert.equal(JSON.parse(read('release-candidate.json')).version,version);
for(const path of ['teacher-run.html','teacher-volleyball.html','teacher-run-4-preview.html']){const base=retired?'c333611c21f65b619787cbb6d7dee3e9f5f1467b':'a3e0fb7ef6f62b3cbf0c6d437bb1d06afdc28224';const old=execFileSync('git',['show',base+':'+path],{encoding:'utf8',maxBuffer:4*1024*1024});const stripRetired=h=>h.replace(/^.*<(?:link|script)\b[^>\n]*(?:styles\/(?:postit|class-diary)-|js\/(?:postit|class-diary)-)[^\n]*\n/gm,'');let source=releaseContract.stripTrophyHud(read(path),path,version).replace('\n<script defer src="js/beagu-christmas-brand-v1.js?v=20261225-xmas1"></script>','').replace('\n<script defer src="js/beagu-bolly-widget-v1.js?v=20261230-v202238p"></script>','').replace('\n<script defer src="js/visit-stats.js?v=20261220-owner1"></script>',''); /* v2.02.28f: 게임 페이지 visit-stats 한 줄 */
if(source.includes('beagu-pocket-court-v2')){
 // v2.01.53: every non-Bolly screen shares the Bolly mobile drawer; reverse only its two reviewed asset tags.
 const pocketScript=(source.match(/<script defer src="js\/beagu-pocket-court-v2\.js\?v=[\w-]+"><\/script>/)||[])[0],pocketStyle='<link rel="stylesheet" href="styles/beagu-pocket-court-v2.css?v=20261223-menu-unify-r1">';
 assert.ok(pocketScript&&source.split(pocketScript).length===2,path+' one reviewed pocket drawer script');
 assert.equal(source.split(pocketStyle).length,2,path+' one reviewed pocket drawer stylesheet');
 source=source.replace(pocketStyle+'\n'+pocketScript+'\n','');
}source=source.replace(/\n<script defer src="js\/beagu-bolly-widget-v1\.js\?v=[\w-]+"><\/script>/g,'');
const actual=releaseContract.compare(version,'v1.23.00')>=0?source.replaceAll('js/beagu-page-performance-v1.js?v=12300-load2"','js/beagu-page-performance-v1.js?v=11402"').replaceAll('js/beagu-presence-games-v1.js?v=12300-load2"','js/beagu-presence-games-v1.js?v=20261120-gateway2"'):source;const authCacheOnly=releaseContract.hasFeature('openingCourtWelcome',version)?actual.replaceAll('js/beagu-level-state-v1.js?v=auth20261211stability"','js/beagu-level-state-v1.js?v=12309-session"').replaceAll('js/beagu-participation-auth-v2.js?v=auth20261211stability"','js/beagu-participation-auth-v2.js?v=auth20261208recovery"').replaceAll('js/beagu-participation-auth-v2.js?v=auth20261208recovery"','js/beagu-participation-auth-v2.js?v=12309-session"').replaceAll('styles/beagu-participation-auth-v2.css?v=auth20261208recovery"','styles/beagu-participation-auth-v2.css?v=12309-session"').replaceAll('js/beagu-participation-auth-v2.js?v=12305-welcome"','js/beagu-participation-auth-v2.js?v=112061-stability"').replaceAll('js/beagu-level-state-v1.js?v=12309-session"','js/beagu-level-state-v1.js?v=112061-stability"').replaceAll('styles/beagu-participation-auth-v2.css?v=12309-session"','styles/beagu-participation-auth-v2.css?v=20261127-deferred"').replaceAll('js/beagu-participation-auth-v2.js?v=12309-session"','js/beagu-participation-auth-v2.js?v=112061-stability"').replaceAll('js/beagu-game-lv1-gate-v1.js?v=12309-session"','js/beagu-game-lv1-gate-v1.js?v=20261123-priority2"').replaceAll('js/run4-official-client-v1.js?v=12309-session"','js/run4-official-client-v1.js?v=11111"'):actual;let entryReversed=authCacheOnly;
if(releaseContract.compare(version,'v2.00.49')>=0){
 // v2.02.28o 로컬 배치 14차: arcade-leaderboard 캐시 키(1,000점당 1개)를 원래 키로 되돌린다.
 entryReversed=entryReversed.replaceAll('js/arcade-leaderboard-v1.js?v=20261227-v202228o"',path==='teacher-volleyball.html'?'js/arcade-leaderboard-v1.js?v=11115-outcome"':'js/arcade-leaderboard-v1.js?v=1119"');
 // v2.00.49 game-entry: reverse only its picker cache revisions and the
 // volleyball instant-scroll focus block before the preservation compare.
 entryReversed=entryReversed.replaceAll('styles/arcade-school-picker-v1.css?v=20261218-entry1"','styles/arcade-school-picker-v1.css?v=11115-recommend"')
  .replaceAll('js/arcade-school-picker-v1.js?v=20261218-entry1"','js/arcade-school-picker-v1.js?v=11116-recommend-fix-11122-clarity"');
 const scrollBlock='    // Instant scroll, then focus: a smooth scroll racing focus() either\n    // jumps twice or leaves focus off-screen (and ignores reduced motion).\n    const pickerEl=document.getElementById("arcade-school-picker");\n    if(pickerEl.scrollIntoView){\n      pickerEl.scrollIntoView({block:"start"});\n      if(schoolPicker.get())schoolPicker.resetForChange();\n      else schoolPicker.focus("none");\n    }else if(schoolPicker.get())schoolPicker.resetForChange();\n';
 if(path==='teacher-volleyball.html'){
  assert.equal(entryReversed.split(scrollBlock).length,2,'exact game-entry scroll block');
  entryReversed=entryReversed.replace(scrollBlock+'    else schoolPicker.focus();\n','    if(schoolPicker.get())schoolPicker.resetForChange();\n    else schoolPicker.focus();\n    document.getElementById("arcade-school-picker").scrollIntoView?.({behavior:"smooth",block:"start"});\n');
 }
}
assert.equal(entryReversed,retired?stripRetired(old):old,path+' game source unchanged except approved retired assets, telemetry and auth cache revision');assert.doesNotMatch(read(path),/beagu-common-footer|beagu-transfer-court-v11405/);}
const diff=execFileSync('git',['diff','--name-only',retired?'c333611c21f65b619787cbb6d7dee3e9f5f1467b':'a3e0fb7ef6f62b3cbf0c6d437bb1d06afdc28224','HEAD'],{encoding:'utf8'});
const publicComparePilotFiles=require('./helpers/public-compare-projection-contract.cjs')(read,diff.split('\n'));
const linkFiles=releaseContract.compare(version,'v1.16.0')>=0?new Set(['data/link-routing-v1.json','data/link-inflow-source-years-v1.json']):new Set();
const regionalStoryFiles=releaseContract.compare(version,'v1.34.00')>=0?require('./helpers/regional-stories-contract.cjs')(read):new Set();
const researchStoryFiles=releaseContract.compare(version,'v1.34.04')>=0?require('./helpers/research-stories-contract.cjs')(read):new Set();
// DEV-0604: only the human-visible magazine catalog is exempted; all other data files remain blocked.
const magazinePath='data/culture-magazine-v1.json',magazine=JSON.parse(read(magazinePath));
assert.equal(magazine.visibility,'human-public-only');
assert.equal(Object.keys(magazine.teasers).length,30);
assert.equal(magazine.studies.length,9);
assert.ok(magazine.studies.every(s=>/^https:\/\//.test(s.source_url)));

assert.doesNotMatch(diff.split('\n').filter(p=>p!=='data/guide-index-v1.json'&&!publicComparePilotFiles.has(p)&&!(releaseContract.compare(version,'v1.28.02')>=0&&p==='data/history-participation-v12802.json')&&!regionalStoryFiles.has(p)&&!researchStoryFiles.has(p)&&p!==magazinePath&&!linkFiles.has(p)&&!(retired&&p==='data/class-diary-art-manifest-v1.json')&&p!=='data/bolly-home-examples-v1.json'&&p!=='data/public-compare-region-directory-v1.json'&&p!=='data/public-compare-region-questions-v1.json'&&p!=='data/promotion-designation-2026-v1.json'&&p!=='data/promotion-designation-extended-v1.json'&&p!=='data/public-school-vice-principals-2026-v1.json'&&p!=='data/region-map-v1.json'&&p!=='data/transfer-tiers-v1.json'&&p!=='data/research-axis-cards-v1.json'&&p!=='data/survey-region-domains-2026-v1.json').join('\n'),/^(data\/|vercel\.json)/m);
const priorRobots=execFileSync('git',['show','a3e0fb7ef6f62b3cbf0c6d437bb1d06afdc28224:robots.txt'],{encoding:'utf8'});assert.equal(read('robots.txt'),cmsContract.expectedDiscovery('robots.txt',version!=='v1.14.05'?priorRobots.replaceAll('Allow: /faq.html$\n','Allow: /faq.html$\nAllow: /culture-reports.html$\nAllow: /agents/\n'):priorRobots));
const backend=diff.split('\n').filter(p=>p.startsWith('supabase/'));const openCourtFiles=releaseContract.compare(version,'v1.28.05')>=0?new Set(["supabase/2026-open-court-v12805-r3.sql","supabase/functions/_shared/edited-geography-2026-v1.mjs","supabase/functions/_shared/edited-snapshot-projection-v1.mjs","supabase/functions/_shared/edited-snapshot-v1.mjs","supabase/functions/_shared/mbti-edited-private-aggregate-r6f.mjs","supabase/functions/_shared/open-court-admin-status-v12805.mjs","supabase/functions/_shared/open-court-hourly-v12805.mjs","supabase/functions/_shared/open-court-ingest-v12805.mjs","supabase/functions/_shared/open-court-matrix-v12805.mjs","supabase/functions/_shared/vi13-sheet-sync.mjs","supabase/functions/beagu-2026-results-ingest/index.ts","supabase/functions/beagu-2026-review-admin/index.ts"]):new Set();if(releaseContract.hasFeature('registeredEditionLv1',version))openCourtFiles.add('supabase/2026-registered-lv1-v12902.sql');if(releaseContract.compare(version,'v1.31.00.00')>=0){for(const p of ["supabase/functions/_shared/remote-school-designations-2026.mjs","supabase/migrations/20261206230600_remote_school_designations_2026.sql"])openCourtFiles.add(p);execFileSync('node',['tests/remote-school-designations-2026.mjs'],{stdio:'inherit'});}if(releaseContract.compare(version,'v1.32.05')>=0)openCourtFiles.add('supabase/functions/beagu-release-manager-v1/index.ts');
// DEV-0565: allow only the two reviewed telemetry SQL files, preserving their gateway-only ACL.
if(releaseContract.compare(version,'v1.33.06')>=0){
 for(const [path,digest] of [
   ['supabase/candidates/telemetry-validation-only-v1.sql','cb16082f21036bef46667e20d2a8887257e6b5059c9f208736a598f39ba65f04'],
   ['supabase/candidates/telemetry-validation-only-v1-rollback.sql','ab94b14fc28658d379ed54fcfe721a547c53e3dffc65798da5200eb2d6b27294']
  ]){
  const actual=createHash('sha256').update(read(path)).digest('hex');
  assert.equal(actual,digest,path+' must retain the reviewed function bodies and service-role-only permissions');
  openCourtFiles.add(path);
 }
}

// v2.00.21: the approved public home mean is a narrowly reviewed publication surface.
// Pin its two new files and reverse only the eight reviewed entrypoint lines;
// unrelated server changes and every pre-existing authorization branch stay gated.
const reviewedHomeMeanFiles=new Set();
if(releaseContract.compare(version,'v2.00.21')>=0){
 const reviewed=new Map([
  ['supabase/home-feed-percentile-mean-v1.sql','3bf18abe1c13cf365dd6672bdb6e53ed96255b3be6a3496e64773070f6e38b85'],
  ['supabase/functions/_shared/home-feed-percentile-mean-v1.mjs','c6e817fab9a272b2b9ab1060ad91cc29d2fccda6a1c66ae74e8b11983d92cc9d']
 ]);
 for(const [path,digest]of reviewed){
  assert.equal(createHash('sha256').update(read(path)).digest('hex'),digest,path+' must retain the approved bounded public mean implementation');
  reviewedHomeMeanFiles.add(path);
 }
 const sql=read('supabase/home-feed-percentile-mean-v1.sql');
 assert.match(sql,/RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''/);
 assert.match(sql,/REVOKE ALL ON FUNCTION public\.beagu_home_feed_means_v1\(text\[\],text\[\]\) FROM PUBLIC,anon,authenticated;/);
 assert.match(sql,/GRANT EXECUTE ON FUNCTION public\.beagu_home_feed_means_v1\(text\[\],text\[\]\) TO service_role;/);
 assert.equal((sql.match(/CREATE OR REPLACE FUNCTION/g)||[]).length,1,'one reviewed service-role-only SQL function');
 const entry='supabase/functions/beagu-level-api/index.ts';
 const additions=[
  "import {createPublicHomeFeedMeanAction,HOME_FEED_MEAN_ACTION} from '../_shared/home-feed-percentile-mean-v1.mjs';\n",
  "const readHomeFeedMeans=createPublicHomeFeedMeanAction({admin,readAdmission});\n",
  "  // Home-only common mean: bounded public projection, independent of session level.\n  // Its own shared helper acquires/releases the same read budget after scope validation.\n  if(body.action===HOME_FEED_MEAN_ACTION){\n   const result=await readHomeFeedMeans(body,req.signal);\n   return send(result.body,result.status,origin);\n  }\n"
 ];
 assert.equal(additions.reduce((n,s)=>n+s.split('\n').length-1,0),8,'exactly eight reviewed entrypoint lines');
 let original=dailyHearts.beforeDailyHearts(read);
 for(const added of additions){assert.equal(original.split(added).length,2,'exact approved home mean entrypoint addition');original=original.replace(added,'');}
 const predecessor=execFileSync('git',['show','6cd2f8f0fe80da413b7b2a16b27b4d286b18babe:'+entry],{encoding:'utf8',maxBuffer:4*1024*1024});
 assert.equal(original,predecessor,'removing the eight home mean lines restores the deployed predecessor API exactly');
 reviewedHomeMeanFiles.add(entry);
 assert.equal(reviewedHomeMeanFiles.size,3,'only the reviewed SQL, helper and entrypoint are permitted');
 assert.equal(reviewedHomeMeanFiles.has('supabase/functions/unrelated/index.ts'),false);
}
const cultureBackendHashes=new Map([
  ['supabase/sql/culture_article_engagement_v1_install.sql','502fae400d2faa24ee0698571cd32268dd0d401d'],
  ['supabase/functions/beagu-culture-engagement-v1/index.ts','2187ce0d67e25a8403962707300ff86daca523ac']
]);
// DEV-0604: byte-pinned feature-specific server sources, not a broad allowlist bypass.
// Any backend change requires a new explicit source review; other server files stay blocked.
for(const [source,expectedBlob] of cultureBackendHashes){
  const actual=execFileSync('git',['hash-object',source],{encoding:'utf8'}).trim();
  assert.equal(actual,expectedBlob,source+' must retain the reviewed RLS/service-role implementation');
}
const cultureSql=read('supabase/sql/culture_article_engagement_v1_install.sql');
assert.ok(cultureSql.includes("p_key ~ '^r0(0[1-9]|[12][0-9]|30)$'"),'only reviewed human report numbers are accepted');
assert.ok(cultureSql.includes('or p_key in ('),'only reviewed external studies are accepted');
assert.equal(cultureSql.split('$function$;').length-1,1,'single complete SQL function definition');
const cultureEdge=read('supabase/functions/beagu-culture-engagement-v1/index.ts');
for(const clause of ['enable row level security','revoke all on public.beagu_culture_article_counts_v1 from public, anon, authenticated','revoke all on public.beagu_culture_article_claims_v1 from public, anon, authenticated',"grant execute on function public.beagu_culture_article_engage_v1(text,text,text) to service_role"]){
  assert.ok(cultureSql.includes(clause),'culture engagement SQL security control missing: '+clause);
}
assert.ok(cultureSql.includes('create or replace function public.beagu_culture_article_engage_v1'));
assert.ok(cultureEdge.includes("SUPABASE_SERVICE_ROLE_KEY"));
assert.ok(cultureEdge.includes("crypto.subtle.digest('SHA-256'"));
assert.ok(cultureEdge.includes("allowedKey(data.key)"));
const reviewedReferralFiles=new Set();
if(releaseContract.compare(version,'v2.00.42')>=0){
 const p='supabase/migrations/20261218010000_referral_valid_count_accumulate_backfill.sql';
 const crypto=require('node:crypto');
 assert.equal(crypto.createHash('sha256').update(read(p)).digest('hex'),'2fdcebdb190bd0fc68c93ea770fe22af13d49c5b2d3f023d58888c36303ec96e',p+' must retain the reviewed referral accumulation and backfill implementation');
 reviewedReferralFiles.add(p);
}
const reviewedAdminLevelFiles=new Set();
if(releaseContract.compare(version,'v2.00.44')>=0){
 const ap='supabase/migrations/20261218123000_admin_level_member_session_counts.sql';
 const crypto=require('node:crypto');
 assert.equal(crypto.createHash('sha256').update(read(ap)).digest('hex'),'6ab38ce86180afeea4dcd39c3adf166625a0741e60fbcc65957e410d79fdd2bc',ap+' must retain the reviewed level aggregate implementation');
 reviewedAdminLevelFiles.add(ap);
}
const reviewedNoticePopupFiles=new Set();
if(releaseContract.compare(version,'v2.00.46')>=0){
 for(const [path,digest] of [
  ['supabase/functions/beagu-notice-audience-v1/handler.mjs','8c23337d3abbd3e48beb2fc30d48fded3058f746c850c43554b9ce5ca9f92f90'],
  ['supabase/functions/beagu-notice-audience-v1/index.ts','3f72bba900b3eb5d2cf245f973746c43112521ad28bc57e37a9c8373c1083626'],
  ['supabase/migrations/20261218160000_notice_popup_audience.sql','e0c5bdf23d139e2df662d9f680d8b3c4649bae651625e3a99ec601a9c4b8a4bc']
 ]){
  assert.equal(createHash('sha256').update(read(path)).digest('hex'),digest,path+' must retain the reviewed guide-popup implementation');
  reviewedNoticePopupFiles.add(path);
 }
}
assert.ok(backend.every(p=>reviewedReferralFiles.has(p)||reviewedAdminLevelFiles.has(p)||reviewedNoticePopupFiles.has(p)||memberStage2Files.has(p)||memberStage1Files.has(p)||p.startsWith('supabase/functions/beagu-survey-api/')||p==='supabase/functions/_shared/survey-integrity-v1.mjs'||p==='supabase/functions/_shared/survey-integrity-adapter-v1.mjs'||p==='supabase/functions/_shared/questionnaire-2026.mjs'||p==='supabase/functions/beagu-challenge-identity/index.ts'||p==='supabase/migrations/20261230150000_batch45_challenge_seq_and_attendance_v1.sql'||p==='supabase/migrations/20261227104000_exp_split_stay_ball_legacy_recover_v1.sql'||p==='supabase/migrations/20261227110000_level3_exp_400_school_subjective_v1.sql'||p==='supabase/functions/beagu-school-subjective-v1/index.ts'||p==='supabase/functions/_shared/school-subjective-summary-v1.mjs'||p==='supabase/functions/_shared/promotion-designation-extended-v1.mjs'||p==='supabase/functions/_shared/transfer-tiers-v1.mjs'||p==='supabase/functions/_shared/vice-principals-2026-v1.mjs'||['supabase/candidates/anonymous-tweets-v1.sql','supabase/candidates/anonymous-tweets-v1-seed-official.sql','supabase/functions/beagu-tweet-v1/index.ts','supabase/functions/beagu-tweet-v1/handler.ts','supabase/functions/beagu-tweet-v1/policy.mjs','supabase/functions/beagu-tweet-v1/directory.json'].includes(p)||p===dailyHearts.sql||reviewedHomeMeanFiles.has(p)||cmsServerFiles.has(p)||cultureBackendHashes.has(p)||openCourtFiles.has(p)||releaseContract.boundedSchoolReadServerSource(p,version)||releaseContract.editionGeographySource(p,version)||releaseContract.schoolTrophyServerSource(p,version)||releaseContract.schoolRankServerSource(p,version)||releaseContract.schoolDiscoveryServerSource(p,version)||releaseContract.registeredMbtiServerSource(p,version)||releaseContract.surveyDetailServerSource(p,version)||releaseContract.participationHonorServerSource(p,version)||(retired?/^supabase\/(?:functions\/class-diary-[^/]+\/index\.ts|migrations\/20261120_class_diary_[^/]+\.sql)$/.test(p):version!=='v1.14.05'&&['supabase/functions/beagu-culture-board-v1/index.ts','supabase/functions/beagu-culture-board-v1/handler.mjs'].includes(p))),'Only approved feature-specific server sources are allowed');
if(releaseContract.hasFeature('schoolDiscoveryFeed',version)){
 assert.equal(releaseContract.schoolDiscoveryServerSource('supabase/functions/beagu-school-culture-v1/index.ts','v1.34.11'),false);
 assert.equal(releaseContract.schoolDiscoveryServerSource('supabase/functions/unrelated/index.ts',version),false);
 assert.equal(releaseContract.schoolDiscoveryServerSource('supabase/functions/beagu-school-interest-v1/index.ts',version),true);
 const culture=read('supabase/functions/beagu-school-culture-v1/index.ts'),interest=read('supabase/functions/beagu-school-interest-v1/index.ts');
 assert.ok(culture.indexOf('if(Number(session.access_level)!==2)')>=0&&culture.indexOf('if(Number(session.access_level)!==2)')<culture.indexOf('if(similarCurrent){'));
 assert.match(culture,/beagu_discovery_current_v1/);assert.match(culture,/beagu_discovery_mbti_candidates_v1/);
 assert.match(interest,/beagu_discovery_today_v1/);
}
const priorMap=execFileSync('git',['show','a3e0fb7ef6f62b3cbf0c6d437bb1d06afdc28224:sitemap.xml'],{encoding:'utf8'});
assert.equal(read('sitemap.xml'),cmsContract.expectedDiscovery('sitemap.xml',version!=='v1.14.05'?priorMap.replace('</urlset>','<url><loc>https://baeguindex.com/culture-reports.html</loc></url>\n<url><loc>https://baeguindex.com/guide.html</loc></url>\n<url><loc>https://baeguindex.com/guide-start.html</loc></url>\n<url><loc>https://baeguindex.com/guide-school-card.html</loc></url>\n<url><loc>https://baeguindex.com/guide-region-sort.html</loc></url>\n<url><loc>https://baeguindex.com/guide-junior-teacher.html</loc></url>\n<url><loc>https://baeguindex.com/guide-mbti.html</loc></url>\n<url><loc>https://baeguindex.com/guide-levels.html</loc></url>\n<url><loc>https://baeguindex.com/guide-honor.html</loc></url>\n<url><loc>https://baeguindex.com/guide-invite.html</loc></url>\n<url><loc>https://baeguindex.com/guide-game.html</loc></url>\n<url><loc>https://baeguindex.com/home.html</loc></url>\n</urlset>'):priorMap));
console.log('PASS: transfer-first home, 21 matching footers; two original game screens preserved, unchanged access and data files, disclosure and syntax checks.');
