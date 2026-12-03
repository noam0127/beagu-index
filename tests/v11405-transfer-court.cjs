'use strict';
const releaseContract=require('./helpers/release-contract.cjs');

const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{execFileSync}=require('node:child_process');
const read=p=>fs.readFileSync(p,'utf8');
const home=read('index.html'),minimal=home.includes('beagu-minimal-home'),title=minimal?'BAEGU':'나에게 맞는 학교를 찾으세요.';
const main=home.slice(home.indexOf('<main'));
if(minimal){assert.match(main,/<h1 id="beaguLandingTitle"><a class="beagu-unified-brand beagu-wordmark"/);assert.doesNotMatch(main,/beagu-common-footer|data-cumulative=|data-beagu-xp|id="beaguTodaySchools"|id="beagu2026Ranking"|survey-access-link/);assert.ok(main.includes('id="homeSchoolSearch"'));}else assert.ok(main.includes('<h1 id="beaguLandingTitle">'+title+'</h1>'));
const rising=main.includes('data-interest-home="true"');
if(rising){assert.ok(main.indexOf(title)<main.indexOf('id="beaguInterest"'));assert.ok(main.includes('data-interest-top-ten="true"'));assert.doesNotMatch(main,/<div class="beagu-home-quicklinks"/);const nav=home.match(/<nav id="beagu-primary-nav"[\s\S]*?<\/nav>/)[0];for(const p of ['search.html','statistics.html','culture-reports.html','faq.html'])assert.ok(nav.includes('href="'+p+'"'));}
else{assert.ok(main.indexOf(title)<main.indexOf('beagu-home-quicklinks'));for(const p of ['search.html','statistics.html','culture-reports.html','faq.html'])assert.ok(main.includes('href="'+p+'"'));}
assert.ok(!/<section class="(?:beagu-survey-purpose|card beagu-knowledge-v11401|beagu-landing-invitation)"/.test(main));assert.ok(read('research.html').includes('유효 응답 785건'));assert.ok(read('about.html').includes('왜 이름이 배구지수인가요?'));
const pages=["index.html","search.html","search-lv1.html","school-report.html","statistics.html","games.html","challenge.html","levels.html","survey.html","result.html","about.html","school-culture.html","teacher-transfer.html","work-environment.html","democratic-culture.html","research.html","methodology.html","faq.html","ai-guide.html","arcade-history.html","release-policy.html"];
const retired=releaseContract.compare(JSON.parse(read('release-info.json')).version,'v1.21.00')>=0;
if(retired)pages.splice(pages.indexOf('result.html'),1);
let footer;
for(const path of [...pages,...(minimal?['culture-reports.html']:[])]){const html=read(path);const hasFooter=!minimal||path!=='index.html';assert.equal((html.match(/class="beagu-common-footer"/g)||[]).length,hasFooter?1:0,path);for(const stat of ['today','month','total'])assert.equal((html.match(new RegExp('data-stat="'+stat+'"','g'))||[]).length,minimal?0:1,path);assert.equal((html.match(/id="beaguHomeNoticeBody"/g)||[]).length,hasFooter?1:0,path);if(!hasFooter)continue;assert.ok(html.includes('beagu-transfer-court-v11405.css'),path);const m=html.match(/<footer class="beagu-common-footer"[\s\S]*?<\/footer>/);assert.ok(m,path);if(footer)assert.equal(m[0],footer,path);else footer=m[0];}
for(const path of ['js/beagu-survey-fold-v1.js','js/beagu-home-notice-public-v1.js','js/visit-stats.js','js/beagu-release-info-v1.js','js/school-search-card-v1.js','js/beagu-home-schools-v1.js'])new vm.Script(read(path));
assert.match(read('js/beagu-survey-fold-v1.js'),/tail\.textContent=value/);
assert.match(read('js/beagu-survey-fold-v1.js'),/자료 해석 시 유의사항/);
assert.match(read('js/beagu-home-notice-public-v1.js'),/X-Beagu-Session/);
assert.match(read('js/school-search-card-v1.js'),/해당 학교 전체의 교직문화를 대표하지 않습니다/);
const version=JSON.parse(read('release-info.json')).version;
assert.ok(releaseContract.hasFeature('transferHome',version));
assert.equal(JSON.parse(read('release-candidate.json')).version,version);
for(const path of ['teacher-run.html','teacher-volleyball.html','teacher-run-4-preview.html']){const base=retired?'c333611c21f65b619787cbb6d7dee3e9f5f1467b':'a3e0fb7ef6f62b3cbf0c6d437bb1d06afdc28224';const old=execFileSync('git',['show',base+':'+path],{encoding:'utf8',maxBuffer:4*1024*1024});const stripRetired=h=>h.replace(/^.*<(?:link|script)\b[^>\n]*(?:styles\/(?:postit|class-diary)-|js\/(?:postit|class-diary)-)[^\n]*\n/gm,'');const source=releaseContract.stripTrophyHud(read(path),path,version);const actual=releaseContract.compare(version,'v1.23.00')>=0?source.replaceAll('js/beagu-page-performance-v1.js?v=12300-load2"','js/beagu-page-performance-v1.js?v=11402"').replaceAll('js/beagu-presence-games-v1.js?v=12300-load2"','js/beagu-presence-games-v1.js?v=20261120-gateway2"'):source;const authCacheOnly=releaseContract.hasFeature('openingCourtWelcome',version)?actual.replaceAll('js/beagu-participation-auth-v2.js?v=12305-welcome"','js/beagu-participation-auth-v2.js?v=112061-stability"'):actual;assert.equal(authCacheOnly,retired?stripRetired(old):old,path+' game source unchanged except approved retired assets, telemetry and auth cache revision');assert.doesNotMatch(read(path),/beagu-common-footer|beagu-transfer-court-v11405/);}
const diff=execFileSync('git',['diff','--name-only',retired?'c333611c21f65b619787cbb6d7dee3e9f5f1467b':'a3e0fb7ef6f62b3cbf0c6d437bb1d06afdc28224','HEAD'],{encoding:'utf8'});
const linkFiles=releaseContract.compare(version,'v1.16.0')>=0?new Set(['data/link-routing-v1.json','data/link-inflow-source-years-v1.json']):new Set();
assert.doesNotMatch(diff.split('\n').filter(p=>!linkFiles.has(p)&&!(retired&&p==='data/class-diary-art-manifest-v1.json')).join('\n'),/^(data\/|vercel\.json)/m);
const priorRobots=execFileSync('git',['show','a3e0fb7ef6f62b3cbf0c6d437bb1d06afdc28224:robots.txt'],{encoding:'utf8'});assert.equal(read('robots.txt'),version!=='v1.14.05'?priorRobots.replaceAll('Allow: /faq.html$\n','Allow: /faq.html$\nAllow: /culture-reports.html$\nAllow: /agents/\n'):priorRobots);
const backend=diff.split('\n').filter(p=>p.startsWith('supabase/'));assert.ok(backend.every(p=>releaseContract.editionGeographySource(p,version)||releaseContract.schoolTrophyServerSource(p,version)||releaseContract.schoolRankServerSource(p,version)||releaseContract.registeredMbtiServerSource(p,version)||(retired?/^supabase\/(?:functions\/class-diary-[^/]+\/index\.ts|migrations\/20261120_class_diary_[^/]+\.sql)$/.test(p):version!=='v1.14.05'&&['supabase/functions/beagu-culture-board-v1/index.ts','supabase/functions/beagu-culture-board-v1/handler.mjs'].includes(p))),'Only approved feature-specific server sources are allowed');
const priorMap=execFileSync('git',['show','a3e0fb7ef6f62b3cbf0c6d437bb1d06afdc28224:sitemap.xml'],{encoding:'utf8'});
assert.equal(read('sitemap.xml'),version!=='v1.14.05'?priorMap.replace('</urlset>','<url><loc>https://baeguindex.com/culture-reports.html</loc></url>\n</urlset>'):priorMap);
console.log('PASS: transfer-first home, 21 matching footers; two original game screens preserved, unchanged access and data files, disclosure and syntax checks.');
