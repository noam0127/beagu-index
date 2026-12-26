const assert=require('node:assert/strict'),fs=require('node:fs'),cp=require('node:child_process');
const read=p=>fs.readFileSync(p,'utf8');
const personalSchoolFeed=require('./helpers/release-contract.cjs').hasFeature('personalSchoolFeed',JSON.parse(read('release-info.json')).version);
const polished=require('./helpers/release-contract.cjs').hasFeature('minimalHomeAndPrivateEditorialUi',JSON.parse(read('release-info.json')).version);
const expected=['홈','검색','비교','플레이','챌린지','회원증'];
const aliases={'홈코트':'홈','학교검색':'검색','학교비교':'비교','플레이코트':'플레이'};
const urls=['home.html','search.html','statistics.html','games.html','challenge.html','member-card.html'];
for(const p of ['home.html','search.html','search-lv1.html','statistics.html','challenge.html','games.html','arcade-history.html','levels.html','school-report.html','survey.html','release-policy.html','teacher-volleyball.html','teacher-run.html']){
 const c=read(p),nav=c.match(/<nav\b[^>]*class="[^"]*beagu-unified-nav[^"]*"[^>]*>[\s\S]*?<\/nav>/)[0];
 if(nav.includes('id="beagu-primary-nav"')){
  const links=[...nav.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)];
  const navBase=['index.html','home.html','participate.html','search.html','statistics.html','culture-reports.html','faq.html','challenge.html','member-card.html','store.html','games.html','about.html','ai-guide.html'];
  assert.deepEqual(links.map(m=>m[1]),polished&&p==='home.html'?[...navBase,'https://www.youtube.com/@CaribeManatee/community','survey.html','methodology.html','release-policy.html','guide.html']:[...navBase,'https://www.youtube.com/@CaribeManatee/community'],p);
  assert.deepEqual(links.map(m=>m[2]),polished&&p==='home.html'?['💬 기본대화','🧭 둘러보기','📝 설문참여','지역검색','학교비교','교직문화 리포트','Q&amp;A','챌린지','회원증','스토어','플레이','안내','AI 활용','커뮤니티','통계','자료 해석','공개 정책','가이드']:['💬 기본대화','🧭 둘러보기','📝 설문참여','지역검색','학교비교','교직문화 리포트','Q&amp;A','챌린지','회원증','스토어','플레이','안내','AI 활용','커뮤니티'],p);
 }else{
  const a=[...nav.matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)];const added=c.includes('beagu-communication-court-v11406.js');assert.deepEqual(a.map(m=>m[1]),added?[...urls,'culture-reports.html','faq.html']:urls,p);assert.deepEqual(a.map(m=>aliases[m[2]]||m[2]),added?[...expected,'교직문화 리포트','Q&amp;A']:expected,p);
 }
 if(p!=='postit.html'){assert.match(nav,/href="https:\/\/www\.youtube\.com\/@CaribeManatee\/community" target="_blank" rel="noopener noreferrer"/);assert.match(nav,/카리브해매너티 · YouTube/);}
}
const home=read('home.html');assert.doesNotMatch(home,/id="teacher-game-frame"|id="teacher-run-frame"|배구지수 놀이터/);const frames=[...home.matchAll(/<iframe\b[^>]*>/g)].map(x=>x[0]);assert.equal(frames.length,1);assert.match(frames[0],/id="homeSchoolProtected"/);assert.match(frames[0],/referrerpolicy="no-referrer"/);assert.doesNotMatch(frames[0],/\bsrc=/);assert.doesNotMatch(home,/학교별 근무난이도 게임으로 확인하기/);
if(polished){assert.doesNotMatch(home,/<div class="beagu-home-actions"|id="beaguTodaySchools"|class="beagu-common-footer"|class="light-touch-visit"/);}else assert.match(home,/beagu-home-actions[\s\S]*id="beaguTodaySchools"[\s\S]*class="beagu-common-footer"[\s\S]*class="beagu-home-notice"[\s\S]*class="light-touch-visit"/);assert.doesNotMatch(home,/class="light-touch-home-bottom"/);for(const p of ['home.html','search.html','search-lv1.html','statistics.html','challenge.html']){if(polished&&p==='home.html'){assert.doesNotMatch(read(p),/<details class="light-touch-opinion">/);continue;}if(p==='challenge.html'){assert.equal((read(p).match(/light-touch-youtube/g)||[]).length,0,'challenge YouTube button removed v2.02.28');continue;}const source=read(p);const help=source.match(/<a class="light-touch-opinion light-touch-youtube"[^>]*>[\s\S]*?<\/a>/)?.[0];assert.ok(help,p);assert.match(help,/href="https:\/\/www\.youtube\.com\/@CaribeManatee" target="_blank" rel="noopener noreferrer"/);assert.match(help,/<svg[^>]*aria-hidden="true"/);assert.doesNotMatch(source,/<details class="light-touch-opinion">|class="light-touch-opinion-panel"/);assert.doesNotMatch(help,/<p>|mailto:/);}
for(const p of ['search.html','search-lv1.html']){
 const s=read(p),regionFeed=require('./helpers/region-feed-contract.cjs')(s,p);const ids=['lightTouchSurveyLink','searchInput','results',regionFeed?'beaguRegionPersonalFeed':personalSchoolFeed?'beaguRegionInterest':'beaguInterest'];const ix=ids.map(id=>s.indexOf('id="'+id+'"'));assert.ok(ix.every((v,i)=>v>=0&&(!i||v>ix[i-1])),p+' section order '+ix);
 assert.doesNotMatch(s,/id="beaguTodaySchools"|2026 자료 공개 기준/);if(personalSchoolFeed)require('./helpers/personal-school-feed-contract.cjs').schoolSurface(s);else assert.match(s,/data-interest-locked="false" data-interest-top-ten="true"/);assert.match(s,/participate\.html\?ref=/);
}
const l=read('js/level-search.js');assert.match(l,/generation!==authGeneration\|\|requestToken!==session/);assert.match(l,/if\(mode!=='region'&&viewerTier>=2\)\{/);assert.match(l,/mode==='region'&&sortValue.startsWith\('housing_price_won_'\)/);if(require('./helpers/release-contract.cjs').hasFeature('boundedSchoolReads',JSON.parse(read('release-info.json')).version)){assert.match(l,/api\('ranked_schools',\{searchText:q,region,office,sort,direction,page:requestedPage\},request\)/);assert.match(l,/const stillCurrent=\(\)=>request===serial/);}else assert.match(l,/api\('ranked_schools',\{searchText:q,region,office,sort,direction,page:requestedPage\}\)/);assert.match(l,/const readPage=async requestedPage=>checkedRankPage/);assert.match(l,/if\(!stillCurrent\(\)\)return;/);
const interest=read('js/beagu-school-interest-v1.js');assert.match(interest,/slice\(0,10\)/);assert.match(interest,/topTen\|\|expanded\?schools/);const regionInterest=read("js/beagu-region-interest-v1.js");assert.match(regionInterest,/beagu_region_interest_top5_v1/);assert.match(regionInterest,/beagu_region_interest_top10_v1/);assert.match(regionInterest,/slice\(0,limit\)/);assert.match(regionInterest,/PGRST202/);if(require('./helpers/release-contract.cjs').hasFeature('nationwideRankingSnapshot',JSON.parse(read('release-info.json')).version)){
 assert.match(interest,/rankMeta\(school,lastToken===getToken\(\)&&!!lastToken&&verifiedLevel\(\)>=1\)/);
 assert.doesNotMatch(interest,/school\.visitors|school\.growth|beagu-interest-number/);
 assert.match(interest,/school-report\.html\?school_id=/);
 assert.match(regionInterest,/rankMeta\(r,!!lastToken&&lastToken===verifiedToken\(\)\)/);
 assert.doesNotMatch(regionInterest,/r\.selections|r\.growth|beagu-interest-number/);
 require('./v12302-ranking-snapshot.cjs')().catch(error=>{console.error(error);process.exitCode=1;});
}else assert.match(interest,/lastToken===getToken\(\)&&verifiedLevel\(\)>=1/);
{const v=JSON.parse(read('release-info.json')).version;assert.equal(v,JSON.parse(read('release-candidate.json')).version);const order=JSON.parse(read('development-roadmap.json')).versions.map(x=>x.version);assert.ok(order.includes('v1.11.2')&&order.indexOf(v)>=order.indexOf('v1.11.2'));}assert.equal(JSON.parse(read('release-info.json')).environment,'candidate');assert.equal(JSON.parse(read('vercel.json')).git.deploymentEnabled,false);
for(const p of ['js/level-search.js','js/beagu-home-schools-v1.js','js/beagu-school-interest-v1.js'])cp.execFileSync(process.execPath,['--check',p]);
const old='5f19ddf28a2f24a98fb03900739147a04a547cbe';
const strip=s=>s.replace(/<nav\b[^>]*class="[^"]*beagu-unified-nav[^"]*"[^>]*>[\s\S]*?<\/nav>/,'').replace(/<link rel="stylesheet" href="styles\/beagu-light-touch-v1111\.css\?v=(?:1111|1110-court)">\n/,'');
// The original v1.11.1 preservation check still runs against its historical
// release baseline. The new candidate has approved game UI changes.
const gitRead=(ref,p)=>cp.execFileSync('git',['show',ref+':'+p],{encoding:'utf8',maxBuffer:20*1024*1024});
const homecourt='497682f2abd359802944f00f187b3f2e81bd4e2d';
for(const p of ['teacher-volleyball.html','teacher-run.html']){
 const baseline=gitRead(homecourt,p),current=p==='teacher-volleyball.html'?gitRead('4dbc473bb49cec3d510ea2fbc58ee24f344b6e1f',p):gitRead('8bc306ae6f4633937a84af6b56f0f000c286fa02',p);
 // Reverse only the explicitly approved UI changes; preserve all other game logic.
 let normalized=current.replace(/arcade-school-picker-v1\.js\?v=1110-court/,'arcade-school-picker-v1.js?v=20261120-fast1').replace(/arcade-leaderboard-v1\.js\?v=1119/,'arcade-leaderboard-v1.js?v=20261123-school-links-live2')
 .replace(/arcade-mystery-items-v1\.js\?v=1116/,p.includes('volleyball')?'arcade-mystery-items-v1.js?v=20261123-items':'arcade-mystery-items-v1.js?v=20261123-arcade-items3');
 const link=baseline.match(/<a class="postit-arcade-link postit-lv2-link"[^>]*>[^<]*<\/a>/)?.[0];
 assert.ok(link);assert.ok(!normalized.includes('class="postit-arcade-link postit-lv2-link"'));
 const at=baseline.indexOf(link),prefix=baseline.slice(Math.max(0,at-40),at),suffix=baseline.slice(at+link.length,at+link.length+40);
 assert.ok(normalized.includes(prefix+suffix),p+' removed link location');
 normalized=normalized.replace(prefix+suffix,prefix+link+suffix);
 if(p.includes('volleyball')){
  normalized=normalized.replace('aria-label="게임 방법" title="게임 방법"','aria-label="조작법" title="조작법"')
   .replace('const affectsScore=["bullying","report","salary","bonus"].includes(item.id);\n    setStatus((side==="left"?"나":"상대")+" 획득: "+item.icon+" "+item.name+" · "+(side==="right"&&affectsScore?"내 점수 변동 없음":item.detail));','setStatus((side==="left"?"나":"상대")+" 획득: "+item.icon+" "+item.name);');
 }else{
  normalized=normalized.replace('\n<link rel="stylesheet" href="styles/arcade-result-share-v1.css?v=11111-replay">','').replace('\n<script src="js/arcade-result-share-v1.js?v=11111"></script>','')
   .replace('\nconst resultView=window.BeaguArcadeResult.create($("choices").parentElement,canvas,{compact:true});','').replace('function message(title,desc,choices,symbol="🎒"){\n resultView.clear();$("choices").classList.remove("arcade-result-replay-row");','function message(title,desc,choices,symbol="🎒"){')
   .replace('{label:"🏫 다른 학교",action:stopAndChangeSchool}],win?celebration.icon:"🫖");\n $("choices").classList.add("arcade-result-replay-row");','{label:"🏫 학교 변경",action:stopAndChangeSchool}],win?celebration.icon:"🫖");')
   .replace(/\n draw\(\);\n resultView\.show\(\{game:"험난한 교직생활 3\.0"[^\n]*\);/,'');
  normalized=normalized.replace('const scoreBefore=score;\n ','').replace('const delta=score-scoreBefore;\n const scoreItem=["salary","bonus","bullying","report"].includes(item.id);\n setNotice((item.good?"🔵":"🔴")+" "+item.name+" · "+(scoreItem?"점수 "+(delta>=0?"+":"")+delta:item.detail),2.2);','setNotice((item.good?"🔵":"🔴")+" "+item.name+" · "+item.detail,2.2);');
 }
 normalized=normalized.replace('\n<script defer src="js/visit-stats.js?v=20261220-owner1"></script>',''); // v2.02.28f: 게임 페이지 visit-stats 추가 한 줄
 assert.equal(strip(normalized),strip(baseline),p+' unapproved gameplay changes');
}
console.log('PASS v1.11.1 static source, menu, release isolation and game preservation');

// Court tidy: exact same data source and existing API; no automatic game start.
const report=read('school-report.html'),picker=read('js/arcade-school-picker-v1.js'),hub=read('js/beagu-court-tidy-v1110.js');
assert.doesNotMatch(report,/id="reportPostitLink"|href="postit\.html"/);assert.match(report,/<a id="reportExperienceLink"/);
assert.match(report,/experience\.hidden=!!state\.demo/);
assert.match(report,/teacher-volleyball\.html\?school_id=/);
assert.match(picker,/String\(school\.school_id\)!==String\(record\.school_id\)/);
assert.match(picker,/this\.serial===0&&!this\.locked/);
assert.match(hub,/searchParams\.set\("school_id",id\)/);
assert.match(read('js/beagu-home-schools-v1.js'),/school\.id!==previousId/);assert.match(read('js/beagu-home-schools-v1.js'),/Math\.random\(\)/);assert.doesNotMatch(read('js/beagu-home-schools-v1.js'),/nextBoundary|setTimeout|PERIOD=24/);assert.doesNotMatch(home,/새로고침마다 변경/);
assert.match(read('styles/beagu-light-touch-v1111.css'),/repeat\(5,minmax\(0,1fr\)\)/);
for(const p of ['js/beagu-court-tidy-v1110.js','js/arcade-school-picker-v1.js'])cp.execFileSync(process.execPath,['--check',p]);
console.log('PASS v1.11.10 court tidy static contracts');

{const source=read('js/beagu-home-schools-v1.js');assert.match(source,/court-school-experience/);assert.match(source,/teacher-volleyball\.html\?school_id=/);assert.match(source,/학교체험/);}
{const source=read('js/school-search-card-v1.js');assert.match(source,/level===0\?'teacher-volleyball\.html':'teacher-run\.html'/);if(require('./helpers/release-contract.cjs').compare(JSON.parse(read('release-info.json')).version,'v1.31.03')>=0){assert.match(source,/actions\.append\(mbti\);/);assert.match(source,/pointsLabel\.append\(trophy,document\.createTextNode\(' 게임포인트'\)\);points\.append\(pointsLabel,amount,experience\);/);}else assert.match(source,/actions\.append\(mbti,experience\)/);assert.match(source,/nameText\.replaceWith\(open\)/);}
assert.match(l,/const trigger=button;/);

const showcase=read('js/beagu-home-schools-v1.js');assert.match(showcase,/anchor\.href=linkFor\(school\.id\)/);assert.match(showcase,/actions\.append\(experience\)/);assert.match(showcase,/footer\.append\(el\('span','beagu-home-school-year','2025년 기준'\),actions\)/);

const fullset=read('styles/beagu-fullset-school-v11111.css');for(const width of [600,1024,1440])assert.ok(fullset.includes('min-width:'+width+'px'));for(const p of ['search.html','search-lv1.html','school-report.html'])assert.match(read(p),/beagu-fullset-school-v11111\.css/);

// Full Set intentionally changes only the volleyball touch/control path; preserve the
// published baseline's server-start, contact, ranking and school selection logic.
const fullVolley=require('./helpers/release-contract.cjs').stripFreeCourt(read('teacher-volleyball.html'),'teacher-volleyball.html',JSON.parse(read('release-info.json')).version),publishedVolley=gitRead('4dbc473bb49cec3d510ea2fbc58ee24f344b6e1f','teacher-volleyball.html');
for(const [start,end] of [['  async function startMatch() {',"  function stopForSchoolChange(keepSchool=false){"],['  function controlPlayer(','  function moveClones(']]){const a=publishedVolley.indexOf(start),b=publishedVolley.indexOf(end,a+start.length),c=fullVolley.indexOf(start),d=fullVolley.indexOf(end,c+start.length);assert.ok(a>=0&&b>a&&c>=0&&d>c);let approved=fullVolley.slice(c,d).replace('state.maxDeficit=0;','');
 if(start.includes('startMatch')){
  // Fire Court additions are authorized; reverse ONLY these lines to compare the
  // remaining server start, contact, ranking and school eligibility contract.
  assert.match(approved,/state.phase="starting";schoolPicker.setLocked\(true\);syncUI\(\)/);
  assert.match(approved,/deuceEnabled=ranking\?\.matchRule==="deuce_v1";matchBonusEnabled=ranking\?\.matchBonusRule==="fire_court_v1"/);
  assert.match(approved,/bgm\.setStage\(0\);if\(soundOn\)\{unlockSound\(\);bgm\.sync\(true,true\);\}/);
  approved=approved.replace('bgm.setStage(0);if(soundOn){unlockSound();bgm.sync(true,true);}','if(soundOn)bgm.sync(true);').replace('state.phase="starting";schoolPicker.setLocked(true);syncUI();','state.phase="starting";syncUI();').replace('    rallyHistory="";deuceEnabled=ranking?.matchRule==="deuce_v1";matchBonusEnabled=ranking?.matchBonusRule==="fire_court_v1";matchBonusPoints=0;\n','');
 }
 assert.equal(approved,publishedVolley.slice(a,b));}
assert.match(fullVolley,/volley-touch-v1\.js\?v=11111/);assert.doesNotMatch(fullVolley,/volley-joystick|조이스틱/);

// 4.0 replacement is explicitly approved; historical preservation checked above.
assert.equal(require("./helpers/release-contract.cjs").stripHonorGame(read("teacher-run.html").replace('<script defer src="js/visit-stats.js?v=20261220-owner1"></script>\n',''),"teacher-run.html",JSON.parse(read("release-info.json")).version),read("teacher-run-4-preview.html")); // v2.02.28f: teacher-run에만 더한 visit-stats 한 줄 제외assert.match(read("teacher-run.html"),/BeaguRun4Rules/);

// v1.31.03 school context: new rows must not invent a rate or expose a designation before Lv.2.
if(require('./helpers/release-contract.cjs').compare(JSON.parse(read('release-info.json')).version,'v1.31.03')>=0){
 const card=read('js/school-search-card-v1.js'),report=read('school-report.html'),css=read('styles/school-search-card-v1.css');
 const context=card.slice(card.indexOf('function addSchoolContext('),card.indexOf('// Canonical card tree.'));
 assert.match(context,/if\(level!==2\)\{/);assert.equal((context.match(/🔒 LV\.2/g)||[]).length,1);// v2.02.28o: 승진 가산점은 공개, 0904 참여율만 Lv.2 잠금
 assert.match(context,/0904 참여율/);assert.doesNotMatch(context,/산출 자료 미확인|연구학교 · 미조사|격오지·도서벽지 · 미확인/);
 assert.match(context,/promotionDesignation2026\(school\?\.school_id\)/);assert.match(context,/promotion\.append\(el\('small','glory-context-note','개인별 가산점 인정 기준은 교육청에 확인하세요\.'\)\)/);
 assert.doesNotMatch(context,/promotion\.hidden=true|participation\.hidden=true|section\.hidden=true/);
 assert.doesNotMatch(context,/school\.(?:participation|research|promotion)/);
 assert.match(card,/facts\.append\(price,section\)/);assert.match(card,/glory-price-locked/);
 assert.match(card,/prependSchoolContext\(facts,school,level\);\s*card\.append\(facts\)/);
 assert.match(context,/section\.append\(participation,promotion\);return section/);
 assert.match(css,/glory-facts>\.glory-context\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(read('js/public-school-basics-2026-v1.js'),/dataset\.accessLevel==='0'\)window\.BeaguSchoolSearchCard\?\.prependSchoolContext\(facts,\{\},0\)/);
 assert.match(l,/if\(document\.hidden\)return;/);assert.match(l,/!Object\.hasOwn\(labels,value\)/);
 assert.match(l,/document\.querySelectorAll\('\[data-beagu-remote-designation\]'\)\.forEach\(hideRemoteDesignation\)/);assert.match(l,/row\.hidden=false;row\.closest\('\.glory-context'\)\.hidden=false/);assert.match(l,/function hideRemoteDesignation\(el\)\{[^}]*el\.remove\(\);[^}]*placeholder\.hidden=false;placeholder\.textContent='확인 중'/);
 assert.match(css,/glory-context-row\[hidden\]\{display:none!important\}/);assert.match(css,/glory-facts>\.glory-context\{order:999\}/);
 assert.match(report,/renderCards\(rows\.filter\(r=>r\.benchmark\)/);assert.match(report,/renderCards\(rows\.filter\(r=>!r\.benchmark\)/);
 assert.match(report,/school\.unit!==national\.unit\|\|region\.unit!==national\.unit/);
 cp.execFileSync(process.execPath,['--check','js/school-search-card-v1.js']);
 console.log('PASS v1.31.03 card context and verified comparison source contracts');
}

// static menu destinations unified for v2.01.44 first-screen structure
