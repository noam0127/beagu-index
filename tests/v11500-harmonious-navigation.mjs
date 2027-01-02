import memberStage2Contract from './helpers/member-stage2-contract.cjs';
import memberStage1Sources from './helpers/member-stage1-contract.cjs';
import cmsContract from './helpers/culture-chat-cms-contract.cjs';
import dailyHearts from './helpers/daily-hearts-contract.cjs';
const cmsServerFiles=cmsContract.verify();
import reviewedRegionalStories from './helpers/regional-stories-contract.cjs';
import reviewedResearchStories from './helpers/research-stories-contract.cjs';
import personalFeedContract from './helpers/personal-school-feed-contract.cjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
const pages=["home.html","search.html","statistics.html","games.html","challenge.html","school-report.html","faq.html","culture-reports.html","search-lv1.html","levels.html","survey.html","release-policy.html","about.html","ai-guide.html","research.html","methodology.html","school-culture.html","teacher-transfer.html","work-environment.html","democratic-culture.html","arcade-history.html"];
const expected=["index.html","home.html","participate.html","search.html","region-finder.html","statistics.html","culture-reports.html","faq.html","challenge.html","member-card.html","store.html","games.html","about.html","ai-guide.html","https://www.youtube.com/@CaribeManatee/community"];
const expectedHome=["index.html","home.html","participate.html","search.html","region-finder.html","statistics.html","culture-reports.html","faq.html","challenge.html","member-card.html","store.html","games.html","about.html","ai-guide.html","https://www.youtube.com/@CaribeManatee/community","survey.html","methodology.html","release-policy.html","guide.html"];
const read=p=>memberStage2Contract.beforeAuthCache(p,readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const memberStage2Files=memberStage2Contract.approved(read);
const memberStage1Files=memberStage1Sources(read);
for(const page of pages){
 const source=read(page);
 const nav=[...source.matchAll(/<nav id="beagu-primary-nav"[^>]*>([\s\S]*?)<\/nav>/g)];
 assert.equal(nav.length,1,page+' single primary nav');
 assert.deepEqual([...nav[0][1].matchAll(/<a\b[^>]*href="([^"]+)"/g)].map(x=>x[1]),source.includes('beagu-minimal-home')?expectedHome:expected,page+' static menu order');
 assert.match(source,/styles\/beagu-harmonious-court-v11500\.css\?v=20261226-v202220(?=")/);
 assert.match(source,/js\/beagu-communication-court-v11406\.js\?v=20261223-menu-unify-r1(?=")/);
 assert.doesNotMatch(nav[0][1],/<small>|beagu-drawer-section|BBAEGUINDEX/);
}
const js=read('js/beagu-communication-court-v11406.js');
assert.ok(js.includes("matchMedia('(max-width: 768px), (pointer: coarse) and (orientation: landscape) and (max-width: 1024px) and (max-height: 540px)')"),'narrow screens and landscape phones use the drawer');
assert.match(js,/aria-expanded/);
assert.match(js,/beagu-nav-collapsed/);
assert.doesNotMatch(js,/createElement\('nav'\)|target\.prepend\(toggle\)/);
const css=read('styles/beagu-harmonious-court-v11500.css');
assert.match(css,/\.beagu-nav-toggle\[hidden\]\{display:none!important\}/);
assert.match(css,/search-tab\[aria-selected="true"\]/);
console.log('v1.15.00 phase 1: static navigation contracts pass for '+pages.length+' pages');
if(read('home.html').includes('beagu-pocket-court-v2.js'))await import('./pocket-court-v2.cjs');

// v1.15.14: retain the previous access and layout contracts while adding trust checks.
import releaseContract from './helpers/release-contract.cjs';
import reviewPublicCompareProjections from './helpers/public-compare-projection-contract.cjs';
import assertRegionFeedPage from './helpers/region-feed-contract.cjs';
if(releaseContract.hasFeature('trustAndPrivateVisitCache',JSON.parse(read('release-info.json')).version)){
 const {execFileSync}=await import('node:child_process');
 const {readdirSync}=await import('node:fs');
 const retired=releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.21.00')>=0;
 const base=retired?'c333611c21f65b619787cbb6d7dee3e9f5f1467b':'bea1bd2bd4aa426b09c4b9944324ed10b9c905cd',old=p=>execFileSync('git',['show',base+':'+p],{encoding:'utf8',maxBuffer:16*1024*1024});
 const personalSchoolFeed=releaseContract.hasFeature('personalSchoolFeed',JSON.parse(read('release-info.json')).version),actualHome=read('home.html');
 if(personalSchoolFeed)personalFeedContract.homeSurface(actualHome);
 // The fixed-light document replaces the two former inline dark overrides.
 const fixedHead='<html lang="ko" data-beagu-theme="light" data-beagu-theme-preference="light">\n<head><meta name="color-scheme" content="only light">';
 assert.ok(actualHome.includes(fixedHead));
 assert.doesNotMatch(actualHome,/prefers-color-scheme/);
 const beforeHome=old('index.html').replace('<html lang="ko">\n<head>',fixedHead).replace(/^@media\(prefers-color-scheme:dark\)\{body\.beagu-page-home .*\n/gm,''),afterHome=personalSchoolFeed?personalFeedContract.restoreHome(actualHome):actualHome;
 const normaliseCacheKeys=h=>h.replaceAll('js/beagu-level-state-v1.js?v=auth20261211stability"','js/beagu-level-state-v1.js?v=12309-session"').replaceAll('js/beagu-participation-auth-v2.js?v=auth20261211stability"','js/beagu-participation-auth-v2.js?v=auth20261208recovery"').replaceAll('js/visit-stats.js?v=visitref20261208"','js/visit-stats.js?v=11405-11514"').replaceAll('js/beagu-participation-auth-v2.js?v=auth20261208recovery"','js/beagu-participation-auth-v2.js?v=12309-session"').replaceAll('styles/beagu-participation-auth-v2.css?v=auth20261208recovery"','styles/beagu-participation-auth-v2.css?v=12309-session"').replaceAll('js/beagu-honor-ui-v12311.js?v=hp20261207recovery"','js/beagu-honor-ui-v12311.js?v=12603-r3"').replaceAll('js/beagu-school-interest-v1.js?v=13104-r3"','js/beagu-school-interest-v1.js?v=1290707-r6"').replaceAll('js/school-search-card-v1.js?v=13104-r3"','js/school-search-card-v1.js?v=1320401-context"').replaceAll('js/school-likes-v1.js?v=13100-theme-r1"','js/school-likes-v1.js?v=1290711-touch-guide"').replaceAll('styles/school-likes-v1.css?v=13100-theme-r1"','styles/school-likes-v1.css?v=1290711-touch-guide"').replaceAll('js/school-likes-v1.js?v=1290711-touch-guide"','js/school-likes-v1.js?v=1290710-like-guide"').replaceAll('styles/school-likes-v1.css?v=1290711-touch-guide"','styles/school-likes-v1.css?v=1290710-like-guide"').replaceAll('js/school-likes-v1.js?v=1290710-like-guide"','js/school-likes-v1.js?v=12309-session"').replaceAll('styles/school-likes-v1.css?v=1290710-like-guide"','styles/school-likes-v1.css?v=11119-court"').replaceAll('js/school-likes-v1.js?v=12309-session"','js/school-likes-v1.js?v=11117"').replaceAll('js/beagu-level-state-v1.js?v=12309-session"','js/beagu-level-state-v1.js?v=112061-stability"').replaceAll('styles/beagu-participation-auth-v2.css?v=12309-session"','styles/beagu-participation-auth-v2.css?v=20261127-deferred"').replaceAll('js/beagu-participation-auth-v2.js?v=12309-session"','js/beagu-participation-auth-v2.js?v=112061-stability"').replaceAll('js/beagu-participation-auth-v2.js?v=12305-welcome"','js/beagu-participation-auth-v2.js?v=112061-stability"').replaceAll('js/visit-stats.js?v=12313"','js/visit-stats.js?v=11405-11514"').replaceAll('js/visit-stats.js?v=12300-load2"','js/visit-stats.js?v=11405-11514"').replaceAll('js/beagu-page-performance-v1.js?v=12300-load2"','js/beagu-page-performance-v1.js?v=11402"').replaceAll('js/search-telemetry-v1.js?v=12300-load2"','js/search-telemetry-v1.js?v=11117-combined1-clean1"').replace(/((?:href|src)="(?:styles|js)\/(?:beagu-harmonious-court-v11500|beagu-communication-court-v11406|beagu-public-typography-v11208|beagu-page-layout-v1|beagu-home-school-search-v1|school-search-card-v1|public-school-basics-2026-v1|beagu-home-notice-public-v1|beagu-school-interest-v1)\.(?:css|js))\?v=[^"]+"/g,'$1"').replaceAll('-11515-preview"','"').replaceAll('-11514"></script>','"></script>');
 const withoutRetired=h=>(h=>h.replace(/^.*<(?:link|script)\b[^>\n]*(?:styles\/(?:postit|class-diary)-|js\/(?:postit|class-diary)-)[^\n]*\n/gm,''))(h).replace(/    \/\* Class diary remains a literary-themed coming-soon card until release\. \*\/[\s\S]*?(?=<\/style>)/,'');
 let reviewedHome=afterHome;
 if(releaseContract.hasFeature('nationwideRankingSnapshot',JSON.parse(read('release-info.json')).version)){
  const dailyRank=releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.34.14.05')>=0;
  const snapshotScript='<script defer src="js/beagu-ranking-snapshot-v12302.js?v='+ (dailyRank?'20261209-kst-daily':'12302-45m') +'"></script>\n';
  assert.equal(afterHome.split(snapshotScript).length,2,'exactly one reviewed snapshot reader');
  assert.ok(afterHome.indexOf(snapshotScript)<afterHome.indexOf('src="js/beagu-school-interest-v1.js?'),'snapshot reader precedes renderer');
  for(const p of ['home.html','search.html','search-lv1.html']){
   const html=p==='home.html'?afterHome:read(p),school=html.match(/<section\b[^>]*id="beaguInterest"[^>]*>[\s\S]*?<\/section>/)?.[0];
   if(personalSchoolFeed&&p!=='home.html'){
    personalFeedContract.schoolSurface(html);
    if(assertRegionFeedPage(html,p))continue;
    assert.match(html.match(/<section\b[^>]*id="beaguRegionInterest"[^>]*>[\s\S]*?<\/section>/)?.[0]||'',/45분마다 갱신/);
    if(dailyRank){assert.equal(html.split(snapshotScript).length,2);assert.equal(html.split('<script defer src="js/beagu-region-interest-v1.js?v=20261209-kst-daily"></script>').length,2);}
    continue;
   }
   assert.ok(school,p+' ranking section');
   assert.doesNotMatch(school,/갱신|data-interest-updated/,p+' school ranking must not display refresh time');
   if(dailyRank){
    const expectedSchool='<script defer src="js/beagu-school-interest-v1.js?v=20261209-kst-daily"></script>';
    assert.equal(html.split(expectedSchool).length,2,p+' exact daily school renderer revision');
    assert.equal(html.split(snapshotScript).length,2,p+' exact daily snapshot revision');
    assert.ok(html.indexOf(snapshotScript)<html.indexOf(expectedSchool),p+' snapshot precedes renderer');
    if(p==='home.html')assert.match(school,/매일 자정 초기화 · 오늘 검색·선택 활동/);
    if(p!=='home.html'&&!assertRegionFeedPage(html,p)){
     const expectedRegion='<script defer src="js/beagu-region-interest-v1.js?v=20261209-kst-daily"></script>';
     assert.equal(html.split(expectedRegion).length,2,p+' exact daily region renderer revision');
     assert.match(html.match(/<section\b[^>]*id="beaguRegionInterest"[^>]*>[\s\S]*?<\/section>/)?.[0]||'',/매일 자정 초기화 · 오늘 지역 선택 활동/);
    }
   }
   if(p!=='home.html'&&!assertRegionFeedPage(html,p))assert.match(html.match(/<section\b[^>]*id="beaguRegionInterest"[^>]*>[\s\S]*?<\/section>/)?.[0]||'',/45분마다 갱신/,p+' region label retained');
  }
  reviewedHome=afterHome.replace(snapshotScript,'')
   .replace(dailyRank?'매일 자정 초기화 · 오늘 검색·선택 활동에 따른 관심도 집계이며 학교의 교직문화 평가나 우열을 뜻하지 않습니다.':'\u0000','최근 72시간 검색·선택 활동에 따른 관심도 집계이며 학교의 교직문화 평가나 우열을 뜻하지 않습니다.')
   .replace(dailyRank?'js/beagu-school-interest-v1.js?v=20261209-kst-daily"':'\u0000','js/beagu-school-interest-v1.js?v=13104-r3"')
   .replace('실시간 급상승 학교 TOP10</h2></div>','실시간 급상승 학교 TOP10</h2><span class="beagu-interest-badge">15분마다 갱신</span></div>')
   .replace('급상승 학교를 확인하는 중입니다.</p></section>','급상승 학교를 확인하는 중입니다.</p><span class="beagu-interest-updated" data-interest-updated></span></section>');
 }
 if(releaseContract.hasFeature('homeNoticeRestored',JSON.parse(read('release-info.json')).version)){
  for(const exact of [(releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.29.06.04')>=0 ? "<style id=\"beagu-home-notice-hotfix\">\n/* Home-only card; preserve the server-controlled hidden flags and full notice text. */\nbody.beagu-page-home main#main-content.container > .beagu-home-notice[data-notice-state]:not([hidden]){\n  box-sizing:border-box;display:grid!important;grid-template-columns:minmax(0,1fr)!important;grid-template-rows:auto!important;\n  grid-column:1/-1!important;align-items:start!important;justify-items:stretch!important;gap:10px!important;\n  width:100%!important;max-width:none!important;min-width:0;min-height:0!important;height:auto!important;\n  margin:0!important;padding:20px 22px!important;border:1px solid #cbd9eb!important;border-radius:16px!important;\n  background:#fff!important;color:#203750!important;text-align:left!important;box-shadow:none!important;overflow:visible!important;\n}\nbody.beagu-page-home main#main-content > .beagu-home-notice[data-notice-state] > h2{\n  grid-column:1!important;grid-row:auto!important;margin:0!important;font-size:18px!important;font-weight:800!important;\n  line-height:1.45!important;letter-spacing:-.035em;white-space:normal!important;\n}\nbody.beagu-page-home main#main-content > .beagu-home-notice[data-notice-state] :is(#beaguHomeNoticeBody,#beaguTierNotice,#beaguNoticeError,#beaguTierNoticeBody){\n  grid-column:1!important;grid-row:auto!important;min-width:0!important;max-width:100%!important;\n  height:auto!important;max-height:none!important;margin:0!important;white-space:pre-wrap!important;\n  word-break:keep-all;overflow-wrap:anywhere!important;overflow:visible!important;text-overflow:clip!important;\n  -webkit-line-clamp:unset!important;line-clamp:none!important;font-size:14px!important;line-height:1.7!important;\n}\nbody.beagu-page-home main#main-content > .beagu-home-notice[data-notice-state] > #beaguTierNotice:not([hidden]){\n  padding:12px 14px!important;border:1px solid #d5e3f3;border-radius:10px;\n}\nbody.beagu-page-home main#main-content > .beagu-home-notice[data-notice-state] #beaguTierNoticeLabel{\n  display:block;font-size:13px;font-weight:750;margin-bottom:4px;\n}\nbody.beagu-page-home main#main-content > .beagu-home-notice[hidden],\nbody.beagu-page-home main#main-content > .beagu-home-notice [hidden]{display:none!important}\n@media(max-width:600px){\n  body.beagu-page-home main#main-content.container > .beagu-home-notice[data-notice-state]:not([hidden]){padding:16px 14px!important;gap:8px!important;border-radius:13px!important}\n  body.beagu-page-home main#main-content > .beagu-home-notice[data-notice-state] > h2{font-size:17px!important}\n}\n@media(prefers-color-scheme:dark){\n  body.beagu-page-home main#main-content.container > .beagu-home-notice[data-notice-state]:not([hidden]){background:#20334c!important;color:#edf4ff!important;border-color:#526b89!important}\n  body.beagu-page-home main#main-content > .beagu-home-notice[data-notice-state] :is(#beaguHomeNoticeBody,#beaguNoticeError){color:#d5e2f1!important}\n  body.beagu-page-home main#main-content > .beagu-home-notice[data-notice-state] > #beaguTierNotice:not([hidden]){background:#293e58!important;color:#edf4ff!important;border-color:#526b89!important}\n  body.beagu-page-home main#main-content > .beagu-home-notice[data-notice-state] #beaguTierNoticeBody{color:#d5e2f1!important}\n}\n</style>\n" : "<style id=\"beagu-home-notice-hotfix\">\nbody.beagu-page-home main.container > .beagu-home-notice{box-sizing:border-box;flex:none;overflow-wrap:anywhere;white-space:normal}\nbody.beagu-page-home .beagu-notice-common,body.beagu-page-home .beagu-tier-notice{white-space:pre-wrap;line-height:1.7;font-size:14px;word-break:keep-all;overflow-wrap:anywhere}\nbody.beagu-page-home .beagu-tier-notice:not([hidden]){margin-top:12px;padding-top:12px;border-top:1px solid #d5e3f3}\nbody.beagu-page-home .beagu-home-notice [hidden]{display:none!important}\n@media(prefers-color-scheme:dark){body.beagu-page-home main.container > .beagu-home-notice{background:#20334c;color:#edf4ff;border-color:#526b89}body.beagu-page-home .beagu-home-notice p{color:#c5d5e8}}\n</style>\n"),"<section class=\"beagu-home-notice\" data-notice-state=\"loading\" aria-labelledby=\"beagu-common-notice-title\"><h2 id=\"beagu-common-notice-title\">공지사항</h2><div id=\"beaguHomeNoticeBody\" class=\"beagu-notice-common\" hidden></div><div id=\"beaguTierNotice\" class=\"beagu-tier-notice\" hidden><strong id=\"beaguTierNoticeLabel\"></strong><p id=\"beaguTierNoticeBody\"></p></div><p id=\"beaguNoticeError\" role=\"status\">공지사항 확인 중</p></section>\n","<script defer src=\"js/beagu-home-notice-public-v1.js?v=2026-notice-recovery\"></script>\n"]){assert.equal(reviewedHome.split(exact).length,2,'exact reviewed home notice insertion');reviewedHome=reviewedHome.replace(exact,'');}
 }
 // DEV-0538: require exactly the approved ownership tag; preserve the full home-source comparison.
 if(releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.32.02.01')>=0){
  const naverMeta="  <meta name=\"naver-site-verification\" content=\"f3ebe3318bbcb48682d8b60efb240c5c9e37d1e5\" />\n";
  assert.equal(reviewedHome.split(naverMeta).length,2,'exactly one reviewed Naver ownership tag');
  assert.ok(afterHome.indexOf(naverMeta)>afterHome.indexOf('<head>')&&afterHome.indexOf(naverMeta)<afterHome.indexOf('</head>'),'Naver ownership tag in head');
  reviewedHome=reviewedHome.replace(naverMeta,'');
 }
 // Google ownership verification may be added in the same reviewed head slot.
 // Match the exact narrow shape; all remaining historical source must still match.
 if(afterHome.toLowerCase().includes('google-site-verification')){
  const google=[...afterHome.matchAll(/^  <meta name="google-site-verification" content="[A-Za-z0-9_-]{16,128}" \/>\n/gm)];
  assert.equal(google.length,1,'one well-formed Google ownership tag');
  assert.ok(google[0].index>afterHome.indexOf('<head>')&&google[0].index<afterHome.indexOf('</head>'),'Google ownership tag in head');
  assert.equal(afterHome.toLowerCase().split('google-site-verification').length,2);
  reviewedHome=reviewedHome.replace(google[0][0],'');
 }
 reviewedHome=releaseContract.stripDiscoveryHome(reviewedHome,JSON.parse(read('release-info.json')).version);
 reviewedHome=releaseContract.stripTrophyHome(reviewedHome,JSON.parse(read('release-info.json')).version);
 reviewedHome=reviewedHome.replaceAll('https://baeguindex.com/home.html','https://baeguindex.com/');
 assert.equal(normaliseCacheKeys(reviewedHome),normaliseCacheKeys(retired?withoutRetired(beforeHome):beforeHome),'minimal home source unchanged except reviewed ranking and asset cache keys');
 for(const p of [...pages,'result.html']){
  const h=read(p);assert.doesNotMatch(h,/data-stat="(?:today|month|total)"/,p);
  if(h.includes('js/visit-stats.js?v='))assert.match(h,/js\/visit-stats\.js\?v=(?:[\w-]+-11514|12300-load2|12313|visitref20261208|20261220-owner1)"/,p);
 }
 // The FAQ remains editorially paused. The culture report now opens ONLY previously
 // reviewed human-public manuscripts; agent-only editorials are not a human feed.
 const faq=read('faq.html'),culture=read('culture-reports.html');
 assert.doesNotMatch(faq,/data-editorial-paused="true"/);
 assert.doesNotMatch(faq,/beagu-culture-board-public-v1\.js/);
 assert.doesNotMatch(culture,/data-editorial-paused="true"/);
 // 2026-12-31 리포트 게시판 개편: 분류 탭 + 게시판 목록 구조로 정비.
 assert.match(culture,/id="culture-board"/);
 assert.match(culture,/data-culture-kind="all"/);
 assert.match(culture,/js\/beagu-culture-magazine-v1\.js/);
 assert.doesNotMatch(culture,/beagu-culture-board-public-v1\.js/);
 const cultureFeed=read('js/beagu-culture-magazine-v1.js');
 assert.match(cultureFeed,/publications\/human\/index\.json/);
 assert.match(cultureFeed,/indexResult\.value\?\.audience==='human'/);assert.match(cultureFeed,/Promise\.allSettled/);
 assert.doesNotMatch(cultureFeed,/agents\/editorials|raw_question|beagu-2026-private-qa/);
 assert.match(cultureFeed,/articleSlug|ownDetail|fetchJson/);
 const cultureCatalog=JSON.parse(read('data/culture-magazine-v1.json'));
 assert.equal(cultureCatalog.visibility,'human-public-only');
 assert.equal(cultureCatalog.studies.length,9);
 assert.equal(Object.keys(cultureCatalog.teasers).length,30);
 // Only the three explicitly reviewed public research briefs may extend the AI index.
 // All 49 legacy entries and existing individual documents must remain unchanged.
 const reviewedBriefs=['study-2026-actual-rest','study-2026-safe-voice','study-2026-satisfaction-staying'];
 for(const dir of ['publications/human','agents/editorials']){
  for(const p of readdirSync(new URL('../'+dir+'/',import.meta.url),{withFileTypes:true}).filter(x=>x.isFile())){
   const file=dir+'/'+p.name;
   if(dir==='agents/editorials'&&p.name==='index.json'){
    const current=JSON.parse(read(file)),original=JSON.parse(old(file));
    assert.deepEqual({...current,items:current.items.filter(item=>!reviewedBriefs.includes(item.slug))},original,'legacy AI editorial index and metadata preserved');
    assert.deepEqual(current.items.filter(item=>reviewedBriefs.includes(item.slug)).map(item=>item.slug).sort(),reviewedBriefs,'only three approved AI research briefs added');
    continue;
   }
   if(dir==='agents/editorials'&&reviewedBriefs.includes(p.name.slice(0,-5))){
    const doc=JSON.parse(read(file));
    assert.equal(doc.slug,p.name.slice(0,-5));
    assert.equal(doc.audience,'agent');
    assert.equal(doc.visibility,'public');
    assert.equal(doc.category,'analysis2026');
    continue;
   }
   // v2.02.47: the owner explicitly approved revision of the 30 existing public reports.
   // Pin the reviewed bytes and verify all prior metadata, public policy, source and
   // limitations remain unchanged. Q&A and agent editorials retain the old strict lock.
   const reviewedReports=releaseContract.compare(JSON.parse(read('release-info.json')).version,'v2.02.47')>=0
      ? JSON.parse(read('tests/helpers/culture-report-editorial-v202247.json')):{};
   if(dir==='publications/human'&&Object.hasOwn(reviewedReports,file)){
    assert.equal(Object.keys(reviewedReports).length,31,'only index and 30 reviewed reports');
    assert.equal(createHash('sha256').update(read(file)).digest('hex'),reviewedReports[file],file+' reviewed revised content');
    const current=JSON.parse(read(file)),original=JSON.parse(old(file));
    if(p.name==='index.json'){
     assert.equal(current.items.length,original.items.length,'no new disclosures');
     const restored=current.items.map((x,i)=>{
      const o=original.items[i];
      if(x.category==='report'&&/^r\d{3}$/.test(x.slug)){
       assert.equal(x.slug,o.slug);assert.equal(x.updated_at,'2027-01-02');
       assert.equal(x.title,JSON.parse(read('publications/human/'+x.slug+'.json')).title);
       return {...x,title:o.title,updated_at:o.updated_at};
      }
      return x;
     });
     assert.deepEqual({...current,items:restored},original,'unchanged index except reviewed report titles and edit dates');
    }else{
     assert.match(p.name,/^r0(?:0[1-9]|[12]\d|30)\.json$/);
     assert.equal(current.updated_at,'2027-01-02');
     assert.deepEqual({...current,title:original.title,body:original.body,updated_at:original.updated_at},original,file+' unchanged sources/limitations/publication scope');
    }
    continue;
   }
   assert.equal(read(file),old(file),file+' unchanged');
  }
 }
 assert.equal(read('robots.txt'),cmsContract.expectedDiscovery('robots.txt',old('robots.txt')));assert.equal(read('sitemap.xml'),cmsContract.expectedDiscovery('sitemap.xml',old('sitemap.xml').replace('</urlset>',['guide','guide-start','guide-school-card','guide-region-sort','guide-junior-teacher','guide-mbti','guide-levels','guide-honor','guide-invite','guide-game','home'].map(x=>'<url><loc>https://baeguindex.com/'+x+'.html</loc></url>').join('\n')+'\n</urlset>')));
 // The two source manuscripts carry the same notice asset as their rendered pages.
 // Permit only this reviewed cache token; every other source byte must still
 // match the historical baseline, including authentication and notice markup.
 const noticeManuscripts=new Set(['publications/human/guide-sources/faq.html','publications/human/guide-sources/culture-reports.html']);
 const noticeTag='<script defer src="js/beagu-home-notice-public-v1.js?v=2026-notice-recovery"></script>';
 const previousNoticeTag='<script defer src="js/beagu-home-notice-public-v1.js?v=11405"></script>';
 for(const path of noticeManuscripts){
  const source=read(path);
  assert.equal(source.split(noticeTag).length,2,path+' exactly one updated notice asset');
  assert.equal(source.replace(noticeTag,previousNoticeTag),old(path),path+' unchanged except exact notice cache token');
 }
 const regionalStoryFiles=releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.34.00')>=0?reviewedRegionalStories(read):new Set();
 const researchStoryFiles=releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.34.04')>=0?reviewedResearchStories(read):new Set();
 const diff=execFileSync('git',['diff','--name-only',base,'HEAD'],{encoding:'utf8'});
 const publicComparePilotFiles=reviewPublicCompareProjections(read,diff.split('\n'));
 const linkFiles=releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.16.0')>=0?new Set(['data/link-routing-v1.json','data/link-inflow-source-years-v1.json']):new Set();const historyFiles=new Set();
 if(releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.28.02')>=0){
  const file='data/history-participation-v12802.json',d=JSON.parse(read(file));
  const exact=(obj,keys)=>assert.deepEqual(Object.keys(obj).sort(),keys.split(' ').sort());
  exact(d,'schema asOf baseline submissionScope schoolScope years uniquePublishedSchools repeat research');
  exact(d.baseline,'submissions schools');
  for(const y of d.years){exact(y,'year submissions publishedSchools firstPublishedSchools regions');for(const r of y.regions){exact(r,'name publishedSchools eligibleSchools');assert.equal(r.eligibleSchools,null);}}
  exact(d.research,'year sourceRows satisfaction method topics');
  for(const t of d.research.topics){exact(t,'title interpretation comparisons');for(const c of t.comparisons){exact(c,'title groups');for(const g of c.groups)exact(g,'label n high');}}
  historyFiles.add(file);
 }
 // Explicit paths for the operator-approved 2026 automatic publication release. No broad server exemption.
 const openCourtFiles=releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.28.05')>=0?new Set(["supabase/2026-open-court-v12805-r3.sql","supabase/functions/_shared/edited-geography-2026-v1.mjs","supabase/functions/_shared/edited-snapshot-projection-v1.mjs","supabase/functions/_shared/edited-snapshot-v1.mjs","supabase/functions/_shared/mbti-edited-private-aggregate-r6f.mjs","supabase/functions/_shared/open-court-admin-status-v12805.mjs","supabase/functions/_shared/open-court-hourly-v12805.mjs","supabase/functions/_shared/open-court-ingest-v12805.mjs","supabase/functions/_shared/open-court-matrix-v12805.mjs","supabase/functions/_shared/vi13-sheet-sync.mjs","supabase/functions/beagu-2026-results-ingest/index.ts","supabase/functions/beagu-2026-review-admin/index.ts"]):new Set();if(releaseContract.hasFeature('registeredEditionLv1',JSON.parse(read('release-info.json')).version))openCourtFiles.add('supabase/2026-registered-lv1-v12902.sql');
 if(releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.31.00.00')>=0)for(const p of ["supabase/functions/_shared/remote-school-designations-2026.mjs","supabase/migrations/20261206230600_remote_school_designations_2026.sql"])openCourtFiles.add(p);
 if(releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.32.05')>=0)openCourtFiles.add('supabase/functions/beagu-release-manager-v1/index.ts');

 // DEV-0565: allow only the two reviewed telemetry SQL files, preserving their gateway-only ACL.
 if(releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.33.06')>=0){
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
 if(releaseContract.compare(JSON.parse(read('release-info.json')).version,'v2.00.21')>=0){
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
 const reviewedEditorialFiles=new Set(['agents/editorials/index.json',...reviewedBriefs.map(slug=>'agents/editorials/'+slug+'.json')]);
 // The separately validated and digest-pinned public-report revisions above may pass the file-scope gate.
 const reviewedPublicReportPaths=new Set(releaseContract.compare(JSON.parse(read('release-info.json')).version,'v2.02.47')>=0?['publications/human/index.json',...Array.from({length:30},(_,i)=>'publications/human/r'+String(i+1).padStart(3,'0')+'.json')]:[]);
 // DEV-0604: precisely scoped, human-public culture magazine data + engagement backend.
 // Retain the broad ban on unrelated data/DB/auth and robots mutations.
 const reviewedCultureBackend=new Set([
  'data/culture-magazine-v1.json',
  'supabase/sql/culture_article_engagement_v1_install.sql',
  'supabase/functions/beagu-culture-engagement-v1/index.ts'
 ]);
 const cultureSql=read('supabase/sql/culture_article_engagement_v1_install.sql');
 for(const table of ['beagu_culture_article_counts_v1','beagu_culture_article_claims_v1']){
  assert.match(cultureSql,new RegExp('alter table public\\.'+table+' enable row level security;'));
  assert.match(cultureSql,new RegExp('revoke all on public\\.'+table+' from public, anon, authenticated;'));
 }
 assert.match(cultureSql,/revoke all on function public\.beagu_culture_article_engage_v1\(text,text,text\) from public, anon, authenticated;/);
 assert.match(cultureSql,/grant execute on function public\.beagu_culture_article_engage_v1\(text,text,text\) to service_role;/);
 const cultureEdge=read('supabase/functions/beagu-culture-engagement-v1/index.ts');
 assert.match(cultureEdge,/SUPABASE_SERVICE_ROLE_KEY/);
 assert.match(cultureEdge,/allowedKey/);
 assert.match(cultureEdge,/readerHash/);
 assert.doesNotMatch(cultureEdge,/raw_question|private_qa|raw_user_meta_data|SUPABASE_SERVICE_ROLE_KEY.*console/);
 const reviewedReferralFiles=new Set();
if(releaseContract.compare(JSON.parse(read('release-info.json')).version,'v2.00.42')>=0){
 const rp='supabase/migrations/20261218010000_referral_valid_count_accumulate_backfill.sql';
 assert.equal(createHash('sha256').update(read(rp)).digest('hex'),'2fdcebdb190bd0fc68c93ea770fe22af13d49c5b2d3f023d58888c36303ec96e',rp+' must retain the reviewed referral accumulation and backfill implementation');
 reviewedReferralFiles.add(rp);
}
const reviewedAdminLevelFiles=new Set();
if(releaseContract.compare(JSON.parse(read('release-info.json')).version,'v2.00.44')>=0){
 const ap='supabase/migrations/20261218123000_admin_level_member_session_counts.sql';
 assert.equal(createHash('sha256').update(read(ap)).digest('hex'),'6ab38ce86180afeea4dcd39c3adf166625a0741e60fbcc65957e410d79fdd2bc',ap+' must retain the reviewed level aggregate implementation');
 reviewedAdminLevelFiles.add(ap);
}
const reviewedNoticePopupFiles=new Set();
if(releaseContract.compare(JSON.parse(read('release-info.json')).version,'v2.00.46')>=0){
 for(const [path,digest] of [
  ['supabase/functions/beagu-notice-audience-v1/handler.mjs','8c23337d3abbd3e48beb2fc30d48fded3058f746c850c43554b9ce5ca9f92f90'],
  ['supabase/functions/beagu-notice-audience-v1/index.ts','3f72bba900b3eb5d2cf245f973746c43112521ad28bc57e37a9c8373c1083626'],
  ['supabase/migrations/20261218160000_notice_popup_audience.sql','e0c5bdf23d139e2df662d9f680d8b3c4649bae651625e3a99ec601a9c4b8a4bc']
 ]){
  assert.equal(createHash('sha256').update(read(path)).digest('hex'),digest,path+' must retain the reviewed guide-popup implementation');
  reviewedNoticePopupFiles.add(path);
 }
}
// Pin the isolated tweet candidate to these exact sources. No change to the level API.
const tweetSources = new Set();
for (const [path,digest] of [
  ['supabase/candidates/anonymous-tweets-v1.sql','dfd12356e8b58ff92656d18dece68b3928cccc0cf4e996275000a04875536904'],
  ['supabase/candidates/anonymous-tweets-v1-seed-official.sql','01a18e0ccf509ac873a2de6118355738a028d5a3ea2b12859ef1813335884096'],
  ['supabase/functions/beagu-tweet-v1/index.ts','1fca0055125b0ac68a969ea1db0068549a22bddac8da98b8ec3ca52b3256ed5a'],
  ['supabase/functions/beagu-tweet-v1/handler.ts','093a227a421470e7630d7dea10bc3053de883aa45daed7078f2a43b3817cb29f'],
  ['supabase/functions/beagu-tweet-v1/policy.mjs','e431b11c2a6607a6be608548e87a6941d36f5e048dfc97830f8ce7adf3a701db'],
  ['supabase/functions/beagu-tweet-v1/directory.json','dc1ddd65884af7b8926ba5f63762bcb7d978df2285640b344313e8bbde2f775d'],
]) {
  assert.equal(createHash('sha256').update(read(path)).digest('hex'), digest, path+' candidate changed');
  tweetSources.add(path);
}
assert.doesNotMatch(diff.split('\n').filter(p=>!tweetSources.has(p)&&p!=='data/guide-index-v1.json'&&!reviewedReferralFiles.has(p)&&!reviewedAdminLevelFiles.has(p)&&!reviewedNoticePopupFiles.has(p)&&!memberStage2Files.has(p)&&!memberStage1Files.has(p)&&p!=='supabase/migrations/20261227104000_exp_split_stay_ball_legacy_recover_v1.sql'&&p!=='supabase/migrations/20261227110000_level3_exp_400_school_subjective_v1.sql'&&p!=='supabase/functions/beagu-school-subjective-v1/index.ts'&&p!=='supabase/functions/_shared/school-subjective-summary-v1.mjs'&&p!==dailyHearts.sql&&!reviewedHomeMeanFiles.has(p)&&!publicComparePilotFiles.has(p)&&!reviewedEditorialFiles.has(p)&&!reviewedPublicReportPaths.has(p)&&!noticeManuscripts.has(p)&&!reviewedCultureBackend.has(p)&&!cmsServerFiles.has(p)&&!openCourtFiles.has(p)&&!historyFiles.has(p)&&!regionalStoryFiles.has(p)&&!researchStoryFiles.has(p)&&!linkFiles.has(p)&&!releaseContract.boundedSchoolReadServerSource(p,JSON.parse(read('release-info.json')).version)&&!releaseContract.editionGeographySource(p,JSON.parse(read('release-info.json')).version)&&!releaseContract.schoolTrophyServerSource(p,JSON.parse(read('release-info.json')).version)&&!releaseContract.schoolRankServerSource(p,JSON.parse(read('release-info.json')).version)&&!releaseContract.schoolDiscoveryServerSource(p,JSON.parse(read('release-info.json')).version)&&!releaseContract.registeredMbtiServerSource(p,JSON.parse(read('release-info.json')).version)&&!releaseContract.surveyDetailServerSource(p,JSON.parse(read('release-info.json')).version)&&!releaseContract.participationHonorServerSource(p,JSON.parse(read('release-info.json')).version)&&!(retired&&(p==='.github/workflows/beagu-release-controller.yml'||p==='data/class-diary-art-manifest-v1.json'||/^supabase\/(?:functions\/class-diary-[^/]+\/index\.ts|migrations\/20261120_class_diary_[^/]+\.sql)$/.test(p)))&&p!=='data/bolly-home-examples-v1.json'&&p!=='data/public-compare-region-directory-v1.json'&&p!=='data/public-compare-region-questions-v1.json'&&p!=='data/promotion-designation-2026-v1.json'&&p!=='data/promotion-designation-extended-v1.json'&&p!=='data/public-school-vice-principals-2026-v1.json'&&p!=='supabase/functions/_shared/promotion-designation-extended-v1.mjs'&&p!=='supabase/functions/_shared/vice-principals-2026-v1.mjs'&&!/^supabase\/functions\/beagu-survey-api\//.test(p)&&p!=='supabase/functions/_shared/survey-integrity-v1.mjs'&&p!=='supabase/functions/_shared/survey-integrity-adapter-v1.mjs'&&p!=='supabase/functions/_shared/questionnaire-2026.mjs'&&p!=='supabase/functions/beagu-challenge-identity/index.ts'&&p!=='supabase/migrations/20261230150000_batch45_challenge_seq_and_attendance_v1.sql'&&p!=='data/region-map-v1.json'&&p!=='data/transfer-tiers-v1.json'&&p!=='data/research-axis-cards-v1.json'&&p!=='data/survey-region-domains-2026-v1.json'&&p!=='supabase/functions/_shared/transfer-tiers-v1.mjs').join('\n'),/^(?:supabase\/|data\/|ai\/|publications\/|agents\/editorials\/|vercel\.json|\.github\/workflows\/beagu-release-controller\.yml)/m);
 const report=read('research.html'),q50=report.match(/<section id="q50-2026-11-27">[\s\S]*?<\/section>/)?.[0];
 assert.equal(q50,old('research.html').match(/<section id="q50-2026-11-27">[\s\S]*?<\/section>/)?.[0]);
 const rows=[...q50.matchAll(/<li>[^<]*?: (\d+)건 \(([\d.]+)%\)<\/li>/g)].map(x=>[Number(x[1]),Number(x[2])]);
 assert.equal(rows.length,11);assert.equal(rows.reduce((n,x)=>n+x[0],0),785);for(const [n,p] of rows)assert.equal(Number((100*n/785).toFixed(1)),p);
 const reportMeta=JSON.parse(report.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);assert.equal(reportMeta.mainEntity.isBasedOn,'https://baeguindex.com/research.html#q50-2026-11-27');
 assert.match(report,/11개 항목은 2026년 11월 27일 확인 기준 Q50 유효 응답 785건 전체/);
 for(const path of ['methodology.html','ai-guide.html','school-report.html']){const h=read(path);assert.match(h,/교사 부담 방향/);assert.match(h,/수직성 백분위/);}
 assert.match(read('statistics.html'),/id="compareTrustNote"/);
 assert.match(read('admin.html'),/data-site="estimated_unique_visitors"/);
 assert.match(read('js/visit-stats.js'),/removeItem\(aggregateKey\)/);assert.doesNotMatch(read('js/visit-stats.js'),/setItem\(aggregateKey|return data;|el\.textContent/);
 console.log('PASS trust guide, exact Q50 totals, minimal home, unchanged originals and access sources, no visitor aggregate cache');
}

assert.match(js,/beagu-human-nav-extra/);
assert.match(css,/position:absolute!important;top:calc\(100% \+ 4px\)/);
const panelSource=read('school-report.html');
assert.match(panelSource,/function selectReportPanel\(link\)/);
assert.match(panelSource,/if\(!link\|\|link\.hidden\|\|!keys\[link\.hash\]\|\|\(link\.hash==='#reportHistory'&&state\.tier===0\)\)return/);
assert.match(panelSource,/if\(!activePanel\|\|activePanel\.hidden\|\|\(anonymous&&activePanel===historyJump\)\)selectReportPanel/);
assert.match(panelSource,/historyJump\.hidden=false/);
assert.match(panelSource,/if\(link\.hash==='#reportHistory'&&state\.tier===0\)\{\s*event\.preventDefault\(\);\s*historyUnlockPending=true;\s*void chooseTier\(1\)/);
assert.match(panelSource,/overview\.hidden=anonymous;body\.hidden=anonymous/);
const panelClicks=panelSource.slice(panelSource.indexOf("$('reportDetailJumps').addEventListener"),panelSource.indexOf(panelSource.includes("for(const level of [0,1,2])$('tier'")?"for(const level of [0,1,2])$('tier'":"for(const level of [0,1])"));
assert.ok(panelClicks.includes("if(link.hash==='#reportSchoolBasics')window.scrollTo({top:0,behavior:'instant'})"));
assert.ok(panelClicks.includes("else target.scrollIntoView({block:'start',behavior:'instant'})"));
assert.doesNotMatch(panelClicks,/history\.replaceState/);


 // v2.02.28s: Lv.3(경험치 400 EXP) open — fourth level card + agent guides regenerated.
 {
  const html=read('levels.html'),agent=JSON.parse(read('agents/levels.json')),markdown=read('agents/levels.md');
  assert.deepEqual([...html.matchAll(/<article class="beagu-level-guide-card" data-tier="([0-9]+)"/g)].map(m=>m[1]),['0','1','2','3']);
  const lv3=html.match(/<article class="beagu-level-guide-card" data-tier="3"[\s\S]*?<\/article>/)?.[0];
  assert.ok(lv3,'Lv.3 card');
  assert.match(lv3,/LEVEL 3/);assert.match(lv3,/경험치\(EXP\) 400/);assert.match(lv3,/네온/);assert.match(lv3,/역대 주관식 정보/);assert.doesNotMatch(lv3,/댓글/);
  assert.doesNotMatch(html,/LEVEL 3 · 개발 중|현재 열람 권한은 Lv\.0~2 그대로/);
  assert.ok(html.includes('<span>400 EXP · Lv.3</span>'));
  for(const label of ['LEVEL 3','400','네온','역대 주관식 정보']){assert.ok(agent.content.includes(label));assert.ok(markdown.includes(label));}
 }
