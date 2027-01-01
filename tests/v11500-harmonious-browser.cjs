/* Real Chromium, four human/robot x desktop/mobile cases. All network except local fixtures is blocked. */
'use strict';
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),strictAssert=require('node:assert/strict');
const failures=[];let current='startup';let visited=0;
function record(e){const message=current+': '+(e?.message||String(e));failures.push(message);console.error('FAIL '+message);}
const assert=Object.fromEntries(['equal','deepEqual','ok'].map(k=>[k,(...args)=>{try{strictAssert[k](...args)}catch(e){record(e)}}]));
const root=path.resolve(__dirname,'..');
const {checkDesktopMenu,routes:homeServiceRoutes,labels:homeServiceLabels}=require('./helpers/desktop-menu-contract.cjs');
// Keep the normal public payload validators and cardinalities while adding the
// report fixture school to the checked-in directory/basics used for recommendations.
const detailDirectory=JSON.parse(fs.readFileSync(path.join(root,'data/public-compare-school-directory-v1.json'),'utf8'));
const detailBasics=JSON.parse(fs.readFileSync(path.join(root,'data/public-school-basics-2026-v1.json'),'utf8'));
detailDirectory.rows[0]=['7003900','검증초등학교','부산','동래교육지원청','공립'];
detailBasics.rows[0]=['7003900',350,25,12,2];
const mergedDiscovery=fs.readFileSync(path.join(root,'home.html'),'utf8').includes('id="beaguUnifiedDiscovery"');
// An off-axis fourth year is intentionally not rendered by the rotary picker.
// Move through the existing public controls, never force-click a hidden tab.
async function chooseYearControl(group,target){
 for(let attempt=0;attempt<4&&!await target.isVisible();attempt++){
  const selected=group.locator('button[aria-selected="true"],button[aria-pressed="true"]');
  await selected.press('ArrowRight');
 }
 strictAssert.ok(await target.isVisible(),'requested year is reachable through the visible controls');
 await target.click();
}
async function checkReportTabs(nav,width) {
 const tabs=await nav.evaluate(el=>{
  const style=getComputedStyle(el),rect=el.getBoundingClientRect();
  const links=[...el.querySelectorAll('a:not([hidden])')];
  return {display:style.display,overflow:style.overflowX,wrap:style.flexWrap,position:style.position,
   bottom:innerHeight-rect.bottom,rotary:el.dataset.detailRotary,scroll:el.scrollWidth-el.clientWidth,
   links:links.map(a=>{const box=a.getBoundingClientRect();
    return {left:box.left,right:box.right,top:box.top,height:box.height,nowrap:getComputedStyle(a).whiteSpace,
     icon:getComputedStyle(a,'::before').maskImage,selected:a.getAttribute('aria-expanded')==='true'};})};
 });
 strictAssert.equal(tabs.links.length,3);
 strictAssert.equal(tabs.links.filter(link=>link.selected).length,1);
 strictAssert.ok(tabs.links.every((link,i)=>link.height>=44&&link.nowrap==='nowrap'&&
  Math.abs(link.top-tabs.links[0].top)<2&&(!i||link.left>=tabs.links[i-1].right-1)),'one stable row of detail tabs');
 if(width<=768){
  strictAssert.equal(tabs.display,'grid');
  strictAssert.equal(tabs.position,'fixed');
  strictAssert.equal(tabs.rotary,undefined);
  strictAssert.ok(Math.abs(tabs.bottom)<=1&&tabs.scroll<=1&&tabs.links.every(a=>a.icon!=='none'&&a.left>=-1&&a.right<=width+1),'fixed bottom icons and labels fit');
 }else{
  strictAssert.equal(tabs.display,'flex');
  strictAssert.equal(tabs.wrap,'nowrap');
  strictAssert.equal(tabs.overflow,'auto');
 }
}
const schoolDiscovery=require('./helpers/release-contract.cjs').hasFeature('schoolDiscoveryFeed',require('../release-info.json').version);
const personalSchoolFeed=require('./helpers/release-contract.cjs').hasFeature('personalSchoolFeed',require('../release-info.json').version);
const trusting=require('./helpers/release-contract.cjs').hasFeature('trustAndPrivateVisitCache',JSON.parse(fs.readFileSync(path.join(root,'release-info.json'),'utf8')).version);
const pages=['home.html','search.html','statistics.html','games.html','challenge.html','school-report.html','faq.html','culture-reports.html','search-lv1.html','levels.html','survey.html','release-policy.html','about.html','ai-guide.html','research.html','methodology.html','school-culture.html','teacher-transfer.html','work-environment.html','democratic-culture.html','arcade-history.html'];
const links=['index.html','search.html','statistics.html','culture-reports.html','faq.html','challenge.html','games.html','about.html','ai-guide.html','https://www.youtube.com/@CaribeManatee/community'];
const labels=['둘러보기','지역검색','지역찾기','지역·학교비교','교직문화 리포트','Q&A','챌린지','플레이','안내','AI 활용','커뮤니티'];
const staticMenuLabels=['💬 기본대화','🧭 둘러보기','📝 설문참여',...labels.slice(1,7),'회원증','스토어',...labels.slice(7)];
const staticLinks=['index.html','home.html','participate.html','search.html','region-finder.html','statistics.html','culture-reports.html','faq.html','challenge.html','member-card.html','store.html','games.html','about.html','ai-guide.html','https://www.youtube.com/@CaribeManatee/community']; // v2.02.28s: 설문참여 메뉴(배치 11차) 정적 내비 현행화
// v1.18.00 approved human navigation; robots retain the original static routes and labels.
const uiHotfix=require('./helpers/release-contract.cjs').compare(JSON.parse(fs.readFileSync(path.join(root,'release-info.json'),'utf8')).version,'v1.18.00')>=0;
const mobileIntegrated=require('./helpers/release-contract.cjs').compare(JSON.parse(fs.readFileSync(path.join(root,'release-info.json'),'utf8')).version,'v1.20.10')>=0;
const unifiedMenu=require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.29.07.02')>=0;
const unifiedLauncher=require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.31.01')>=0;
const desktopCommunity=require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.29.07.04')>=0;
const surveyMenuLabel=require('./helpers/release-contract.cjs').hasFeature('surveyParticipationDetail',require('../release-info.json').version)?'통계':'조사 참여';
const mobileVisible=['index.html','home.html','participate.html','recent-schools.html',...(mergedDiscovery?[]:[links[1]]),'region-finder.html',links[2],links[6],links[5],'member-card.html','store.html','survey.html',links[3],'guide.html',links[9]];
// v2.02.25: 「나의 기록」은 회원번호로 로그인한 회원에게만 보이므로 비회원 메뉴의 보이는 목록에서는 빠진다.
const mobileGuestVisible=mobileVisible.filter(x=>x!=='recent-schools.html');
const mobileLabels=[...(mergedDiscovery?['기본대화','둘러보기','설문참여','나의 기록']:['기본대화','둘러보기','설문참여','학교검색','나의 기록','지역검색']),'지역찾기','지역·학교비교','플레이','챌린지','회원증','스토어',surveyMenuLabel,'리포트','안내','커뮤니티카리브해매너티 · YouTube'];
const mobileHidden=minimal=>[...(mergedDiscovery?[links[1]]:[]),links[4],links[7],links[8],...(minimal?['methodology.html','release-policy.html']:[])];
const mobileHiddenLabels=minimal=>[...(mergedDiscovery?[labels[1]]:[]),labels[5],labels[8],labels[9],...(minimal?['자료 해석','공개 정책']:[])];
const staticLabels=file=>staticMenuLabels;
const humanLinks=[links[0],links[2],links[6],links[5],links[9],links[1],links[3],links[4],links[7],links[8]];
const humanLabels=compact=>['검색','비교','플레이','챌린지','커뮤니티카리브해매너티 · YouTube','지역검색','교직문화 리포트','Q&A','안내','AI 활용'];
const expectedMenu=minimal=>[...humanLinks,...(minimal?['survey.html','methodology.html','release-policy.html']:[])];
async function checkHomeServiceMenu(page,width){
 const nav=page.locator('#beagu-primary-nav'),mobile=width<=768;
 const toggle=page.locator(mobile?'#beagu-pocket-toggle':'#beaguHomeSidebarToggle');
 if(mobile){const box=await toggle.boundingBox();strictAssert.ok(box&&box.x>=0&&box.x+box.width<=width+1&&box.width>=44&&box.height>=44,'home menu touch target');}
 strictAssert.equal(await page.locator('#beagu-nav-toggle').isVisible(),false,'legacy home launcher is replaced');
 strictAssert.equal(await page.locator('#homeSchoolSearch').count(),1,'single home search input');
 strictAssert.equal(await page.locator('#beaguHomeHistoryLink').getAttribute('href'),'recent-schools.html');
 strictAssert.equal(await page.locator('#beaguHomeHistoryLink').getAttribute('aria-label'),'나의 기록');
 const before=await page.evaluate(()=>({mainWidth:document.querySelector('main').getBoundingClientRect().width,x:document.querySelector('main').getBoundingClientRect().x,y:scrollY}));
 if(mobile){
  const drawer=page.locator('#beaguPocketDrawer');
  await nav.waitFor({state:'hidden'});await drawer.waitFor({state:'hidden'});await toggle.click();await drawer.waitFor({state:'visible'});
  strictAssert.equal(await toggle.getAttribute('aria-expanded'),'true');strictAssert.equal(await drawer.evaluate(e=>e.matches(':modal')),true);
  strictAssert.equal(await toggle.evaluate(e=>getComputedStyle(e).visibility),'hidden','the ☰ 메뉴 button hides itself while the drawer is open');
  strictAssert.deepEqual(await drawer.locator('nav a').evaluateAll(as=>as.filter(a=>!a.closest('.beagu-subscription-section')).map(a=>a.getAttribute('href'))),homeServiceRoutes);
  strictAssert.equal(await drawer.locator('[data-pocket-route="recent"]').innerText(),'나의 기록');
  strictAssert.equal(await drawer.locator('[aria-current="page"]').getAttribute('data-pocket-route'),'home');
  strictAssert.equal(await drawer.locator('nav a svg').count(),homeServiceRoutes.length);
  await drawer.locator('.beagu-pocket-panel').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
  strictAssert.ok(await page.evaluate(({x,mainWidth})=>{
   const current=document.querySelector('main').getBoundingClientRect();
   return Math.abs(current.x-x)<=1&&Math.abs(current.width-mainWidth)<=1&&document.documentElement.scrollWidth<=innerWidth+1;
  },before),'the drawer overlays a stationary page without horizontal overflow');
  strictAssert.ok(Math.abs(await page.evaluate(()=>scrollY)-before.y)<=1,'drawer preserves scroll');
  await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});
  strictAssert.equal(await toggle.getAttribute('aria-expanded'),'false');strictAssert.equal(await toggle.evaluate(e=>e===document.activeElement),true,'Escape restores menu focus');
  await toggle.click();await drawer.waitFor({state:'visible'});await drawer.locator('.beagu-pocket-dismiss').click();await drawer.waitFor({state:'hidden'});
  await page.waitForFunction(x=>Math.abs(document.querySelector('main').getBoundingClientRect().x-x)<=2,before.x);
  if(width===390){
   await toggle.click();await drawer.waitFor({state:'visible'});await drawer.locator('nav a').first().focus();
   await page.setViewportSize({width:1280,height:900});await drawer.waitFor({state:'detached'});await nav.waitFor({state:'visible'});
   strictAssert.equal(await page.locator('#beagu-pocket-toggle').count(),0,'desktop uses the sidebar after rotation');
   strictAssert.equal(await page.locator('#beaguHomeSidebarToggle:visible').count(),0,'the Bolly sidebar has no desktop toggle');
   strictAssert.equal(Math.round((await nav.boundingBox()).width),232,'Bolly sidebar width after rotation');
   await nav.locator('a[data-home-service]').first().focus();
   await page.setViewportSize({width,height:900});await toggle.waitFor({state:'visible'});await drawer.waitFor({state:'hidden'});
   strictAssert.equal(await toggle.evaluate(e=>e===document.activeElement),true,'rotation returns focus to the mobile menu');
  }
 }else{
  await nav.waitFor({state:'visible'});
  const primary=nav.locator('a[data-home-service]');
  strictAssert.deepEqual(await primary.allTextContents(),homeServiceLabels);
  strictAssert.deepEqual(await primary.evaluateAll(as=>as.map(a=>a.getAttribute('href'))),homeServiceRoutes);
  strictAssert.equal(await page.locator('#beaguHomeSidebarToggle:visible').count(),0,'the Bolly sidebar has no desktop toggle');
  strictAssert.equal(Math.round((await nav.boundingBox()).width),232,'Bolly sidebar width');
  strictAssert.equal(await nav.locator(':scope > a.beagu-menu-brand, :scope > a.beagu-unified-brand').count(),1,'sidebar brand');
  strictAssert.ok(Math.abs(await page.evaluate(()=>scrollY)-before.y)<=1,'sidebar keeps document scroll');
  const region=await nav.boundingBox(),main=await page.locator('main').boundingBox();
  strictAssert.ok(region.x>=-1&&region.x+region.width<=main.x+1&&main.x+main.width<=width+1,'sidebar and feed do not overlap');
 }
 strictAssert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'home navigation leaves no document overflow');
}
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}
 const ext=path.extname(file);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.mjs':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'})[ext]||'application/octet-stream');
 fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 if(require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.20.13')>=0)await require('./v12013-ranking-arrival.cjs')(browser,root);
 const matrix=require('./helpers/browser-matrix-v122.cjs');
 const paths=matrix.changed(root);
 const selected=matrix.plan(pages,paths,{reviewedColor:matrix.reviewedColorOnly(root,paths),reviewedIntro:matrix.reviewedIntroOnly(root,paths)});
 if (!paths || paths.some(p=>p==='styles/beagu-page-layout-v1.css'||p==='tests/non-school-responsive-layout.cjs')) {
  await require('./non-school-responsive-layout.cjs')(browser,origin);
 }
 const expectedVisits=selected.cases.reduce((n,c)=>n+c.pages.length,0);
 console.log('Browser matrix',selected.mode,expectedVisits,'page visits');
 for(const {robot,width,pages:casePages,interactive} of selected.cases){
  const context=await browser.newContext({viewport:{width,height:900},javaScriptEnabled:!robot});
  await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  const page=await context.newPage();
  let researchRequests=0;
  page.on('request',request=>{if(request.url().startsWith(origin+'/data/research-stories-v1.json'))researchRequests++;});
  if(unifiedLauncher)page.setDefaultTimeout(10000);
  if(trusting&&!robot)await page.addInitScript(()=>{try{localStorage.setItem('beagu_first_visit_tour_v1',JSON.stringify({done:true,reason:'fixture'}));}catch(e){}if(['/home.html','/release-policy.html'].includes(location.pathname)){for(const storage of [localStorage,sessionStorage]){storage.setItem('beagu-public-visit-aggregate-v11405',JSON.stringify({today:7,month:91,total:1000}));}localStorage.setItem('beagu-visitor-v1','11111111-1111-4111-8111-111111111111');}});
  for(const file of casePages){
   current=(robot?'robot':'human')+' '+width+'px '+file;visited++;
   if(unifiedLauncher)console.log('CHECK '+current);
   try{
   researchRequests=0;
   await page.goto(origin+'/'+file,{waitUntil:'domcontentloaded'});
   if(file==='survey.html'&&!robot&&require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.28.02')>=0){
    const archive=page.locator('#tc-history-archive'),researchSection=page.locator('#tc-research-section');
    // v2.02.45 survey 3-tier: the research reader mounts immediately — no placeholder and no scroll needed.
    const preScroll=await page.evaluate(()=>({y:scrollY,text:document.getElementById('tc-research-section')?.innerText||''}));
    strictAssert.equal(preScroll.y,0,'survey starts at the top before the pre-scroll research check');
    strictAssert.doesNotMatch(preScroll.text,/검증된 연구 기록|확인 중입니다/,'no research placeholder before scroll');
    await researchSection.locator('.tc-research-stories .tc-rs-card').first().waitFor({state:'visible'});
    strictAssert.equal(await researchSection.locator('.tc-research-stories').count(),1,'research reader mounted without scrolling');
    strictAssert.equal((await page.locator('#tc-school-rate').innerText()).trim(),'18.8%','4th KPI tile computes 1,188/6,335 from the map snapshot');
    strictAssert.equal((await page.locator('#tc-school-rate-sub').innerText()).trim(),'전체 6,335곳 중 1,188곳','4th KPI tile sub line');
    strictAssert.equal((await page.locator('#tc-school-rate-sr').innerText()).trim(),'전체 초등학교 6,335곳 중 2026년 조사에 참여한 학교 1,188곳, 18.8%','4th KPI tile screen-reader sentence');
    // v2.02.46 작은 글씨 접기: 기준·설명은 기본 접힌 토글(.tc-fold) 안에 원문 그대로 있다.
    const kpiFold=page.locator('#tc-kpi-fold');
    strictAssert.equal(await kpiFold.getAttribute('open'),null,'KPI 숫자 기준·설명 starts collapsed');
    strictAssert.equal((await kpiFold.locator(':scope > summary').innerText()).trim(),'숫자 기준·설명 보기');
    strictAssert.ok((await kpiFold.locator(':scope > summary').boundingBox()).height>=43.5,'KPI fold summary is a 44px touch target');
    await kpiFold.locator(':scope > summary').focus();await page.keyboard.press('Enter');
    strictAssert.equal(await kpiFold.getAttribute('open'),'','KPI fold opens by keyboard');
    strictAssert.match(await page.locator('#tc-historical-baseline').innerText(),/이전 공개 누계 2023~2025 누적 18,797건 · 4,177개교 \(이전 공개 기준\)/);
    strictAssert.match(await page.locator('#tc-year-footnote').innerText(),/186건 차이/,'year footnote intact inside fold');
    await page.keyboard.press('Space');
    strictAssert.equal(await kpiFold.getAttribute('open'),null,'KPI fold closes by keyboard');
    strictAssert.equal(await page.locator('#tc-dashboard .tc-kpi').count(),4,'four KPI tiles');
    strictAssert.equal(await page.locator('#tc-year-rows li').count(),4,'four static year rows');
    await page.waitForFunction(()=>document.querySelectorAll('#tc-domain-grid .tc-domain-card').length===8,null,{timeout:10000});
    strictAssert.deepEqual(await page.locator('#tc-domain-grid .tc-domain-label').allTextContents(),['교직 자율성과 역할','교직원 관계와 문화','근무와 휴가','수업과 업무 부담','업무분장과 학교 운영','교외 체험학습','교사 근무환경','학생·학부모 관계와 대응'],'eight 2026 R4 domain labels');
    strictAssert.deepEqual(await page.locator('#tc-domain-grid .tc-domain-value').allTextContents(),['36.6','26.4','14.2','33.5','38.8','35.1','34.3','27.5'],'national 2026 R4 values');
    strictAssert.equal(await page.locator('#tc-domain-grid .tc-domain-count').first().innerText(),'유효 학교 1,085곳','valid-school count only, no respondents');
    const domainFold=page.locator('#tc-domain-fold');
    strictAssert.equal(await domainFold.getAttribute('open'),null,'domain 기준·출처 starts collapsed');
    strictAssert.equal((await page.locator('#tc-domain-note').innerText()).trim(),'점수가 높을수록 교사 부담이 큼 · 2026년 1회 조사');
    strictAssert.equal(await page.locator('.tc-domain-criteria').count(),0,'old 3기준 공개 승인 후 제공 notice removed');
    await domainFold.locator(':scope > summary').click();
    strictAssert.equal(await domainFold.getAttribute('open'),'','domain fold opens');
    strictAssert.match(await page.locator('#tc-domain-source').innerText(),/출처: 배구지수 2026 조사 8개 분야 지수\(2026-12-25 계산\)/);
    strictAssert.match(await domainFold.innerText(),/다른 연도와 직접 비교하지 않아요/);
    await domainFold.locator(':scope > summary').click();
    strictAssert.equal(await domainFold.getAttribute('open'),null,'domain fold closes again');
    // v2.02.48 3기준 공개(2027-01-01 20:15 승인): 전국 3막대(전국 평균선) + 17개 시도 표(n 병기, 강원·세종·제주 보호).
    strictAssert.equal(await page.locator('#tc-crit-bars .tc-crit-bar').count(),3,'three national criteria bars');
    strictAssert.deepEqual(await page.locator('#tc-crit-bars .tc-crit-bar-label').allTextContents(),['시간의 보장','존엄과 자율성','공정하고 투명한 운영'],'3 criteria labels');
    strictAssert.deepEqual(await page.locator('#tc-crit-bars .tc-crit-bar-value').allTextContents(),['38.58','34.42','41.39'],'national 3 criteria values (2 decimals)');
    strictAssert.deepEqual(await page.locator('#tc-crit-bars .tc-crit-bar-n').allTextContents(),['n 791','n 763','n 791'],'national valid-school n per metric');
    strictAssert.deepEqual(await page.locator('#tc-crit-bars .tc-crit-avgline').evaluateAll(es=>es.map(e=>e.style.left)),['38.58%','34.42%','41.39%'],'national average line on each bar');
    strictAssert.equal(await page.locator('#tc-crit-rows tr').count(),17,'17 시도 rows (14 shown + 3 protected)');
    strictAssert.equal(await page.locator('#tc-crit-rows tr[data-protected="true"]').count(),3,'강원·세종·제주 protected rows');
    strictAssert.deepEqual(await page.locator('#tc-crit-rows tr[data-protected="true"] td').allTextContents(),['표본이 적어 보호(비표시)','표본이 적어 보호(비표시)','표본이 적어 보호(비표시)'],'protected rows carry no numbers');
    strictAssert.deepEqual(await page.locator('#tc-crit-rows tr[data-region="서울"] td').allTextContents(),['33.5n 86','35.2n 78','40.4n 87'],'서울 row: T·J·P with each n');
    strictAssert.deepEqual(await page.locator('#tc-crit-rows tr[data-region="대전"] td').allTextContents(),['26.3n 18','31.6n 17','37.8n 18'],'대전 row: n differs by metric');
    strictAssert.equal((await page.locator('#tc-crit-status').innerText()).trim(),'시도별 평균 · 유효 학교 15곳 이상 14개 시도','3 criteria status line');
    const critFold=page.locator('#tc-crit-fold');
    strictAssert.equal(await critFold.getAttribute('open'),null,'3기준 기준·출처 starts collapsed');
    strictAssert.equal((await critFold.locator(':scope > summary').innerText()).trim(),'3기준 지수 기준·출처 보기');
    strictAssert.ok((await critFold.locator(':scope > summary').boundingBox()).height>=43.5,'3 criteria fold summary is a 44px touch target');
    await critFold.locator(':scope > summary').focus();await page.keyboard.press('Enter');
    strictAssert.equal(await critFold.getAttribute('open'),'','3 criteria fold opens by keyboard');
    strictAssert.match(await critFold.innerText(),/유효 학교가 15곳 이상일 때만 보여 주고, 15곳 미만인 강원·세종·제주는 표본 보호를 위해 숫자를 표시하지 않아요/);
    strictAssert.match(await critFold.innerText(),/판본 B-2026-EDIT-20261227-v1/);
    await page.keyboard.press('Space');
    strictAssert.equal(await critFold.getAttribute('open'),null,'3 criteria fold closes by keyboard');
    strictAssert.equal(await page.locator('#tc-axis-cards .tc-axis-card').count(),0,'no 7-axis card before approval');
    strictAssert.equal(await page.locator('#tc-axis-cards').isVisible(),false,'7-axis grid hidden before approval');
    // v2.02.44 survey 4-tier: the same public archive now opens from the 1단 「지난 3년 기록 자세히 보기」 card.
    const historyToggle=page.locator('#tc-history > summary');
    if(await historyToggle.count())await historyToggle.click();
    await archive.waitFor({state:'visible'});
    await researchSection.waitFor({state:'visible'});
    const controls=archive.locator('.tc-ha-tabs button');
    strictAssert.equal(await controls.count(),3,'three historical tabs; research is independently placed');
    strictAssert.match(await archive.innerText(),/18,983/);
    const columns=await archive.locator('.tc-ha-tabs').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length);
    strictAssert.equal(columns,3,'three compact historical tabs');
    strictAssert.ok(researchRequests<=1,'research request remains one-time even if research is visible above the fold');
    for(const [index,pattern] of [[1,/전국 17개 시도/],[2,/868개교/]]){
     await controls.nth(index).click();
     strictAssert.match(await archive.innerText(),pattern);
     if(index===1){strictAssert.doesNotMatch(await archive.innerText(),/참여율 미확정/);strictAssert.equal(await archive.locator('.tc-ha-label strong').count(),17);for(const value of await archive.locator('.tc-ha-label strong').allTextContents())strictAssert.match(value,/^[\d,]+개교(?: · \d+(?:\.\d+)?%)?$/);
      // v2.02.28i #113: 회전(스크롤) 연도 고르개 대신 가운데 정렬한 선택 버튼
      const yearButtons=archive.locator('.tc-ha-years button');
      strictAssert.equal(await yearButtons.count(),3,'three year buttons 2025/2024/2023');
      await yearButtons.filter({hasText:'2024년'}).click();
      strictAssert.equal(await yearButtons.filter({hasText:'2024년'}).getAttribute('aria-pressed'),'true');
      strictAssert.equal(await archive.locator('.tc-ha-label strong').count(),17);
      strictAssert.equal(await archive.locator('.tc-ha-filter .beagu-rotary-shell, #tc-ha-year').count(),0,'no rotary/scroll year picker');
     }
     strictAssert.equal(await controls.nth(index).getAttribute('aria-pressed'),'true');
     strictAssert.ok(await archive.evaluate(e=>e.scrollWidth<=e.clientWidth+2),'history tab horizontal overflow');
    }
    if([390,1280].includes(width)){
     if(fs.existsSync(path.join(root,'data/research-stories-v1.json'))){
      const research=JSON.parse(fs.readFileSync(path.join(root,'data/research-stories-v1.json'),'utf8'));
      await researchSection.scrollIntoViewIfNeeded();
      const reader=researchSection.locator('.tc-research-stories'),choices=reader.locator('.tc-rs-choices button');
      await reader.locator('.tc-rs-card').first().waitFor({state:'visible'});
      strictAssert.equal(await archive.locator('.tc-research-stories').count(),0,'no duplicated research reader in historical tabs');
      strictAssert.match(await researchSection.innerText(),/2025년 설문 응답 2,626건/);
      strictAssert.doesNotMatch(await researchSection.innerText(),/원장 제출|공변량/);
      strictAssert.deepEqual(await choices.locator('.tc-rs-choice-title').allTextContents(),['그때, 우리 학교의 모습','시간이 들려주는 변화'],'two research journeys');
      strictAssert.equal(await choices.nth(0).getAttribute('aria-pressed'),'true','historical snapshots selected initially');
      strictAssert.equal(await reader.getByRole('button',{name:'2025년 이야기',exact:true}).getAttribute('aria-pressed'),'true','2025 snapshot selected initially');
      const noOverflow=async()=>strictAssert.ok(await reader.locator('.tc-rs-choices,.tc-rs-years,.tc-rs-card').evaluateAll(es=>es.every(e=>e.scrollWidth<=e.clientWidth+2))&&await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'research reader horizontal overflow '+width+'px');
      strictAssert.ok(await reader.locator('button:visible').evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=43.5)),'research controls at least 44px');
      // v2.02.44(2027-01-01 #69032 1안): 카드마다 반복된 「어떻게 읽었나요?」 접힘 제거 → 상단 자료 해석 기준 링크 하나로 갈음
      strictAssert.equal(await reader.locator('.tc-rs-card details,.tc-rs-evidence').count(),0,'no per-card evidence disclosure');
      strictAssert.equal(await reader.locator('details.tc-rs-fold').count(),1,'one 자료 기준·확인일 disclosure under the cards');
      strictAssert.equal(await reader.locator('details.tc-rs-fold[open]').count(),0,'자료 기준·확인일 starts collapsed');
      strictAssert.equal(await reader.getByText('어떻게 읽었나요?').count(),0,'no 어떻게 읽었나요? label in research reader');
      const methodologyLink=researchSection.locator('a.tc-research-method-link');
      strictAssert.equal(await methodologyLink.getAttribute('href'),'methodology.html','methodology link kept as the single interpretation guide');
      strictAssert.equal(await methodologyLink.isVisible(),true,'methodology link visible');
      const screenshots=process.env.BEAGU_RESEARCH_SCREENSHOTS;
      async function screenshot(name){if(screenshots&&width===390){fs.mkdirSync(screenshots,{recursive:true});await reader.evaluate(e=>e.scrollIntoView({block:'start'}));await page.screenshot({path:path.join(screenshots,name),animations:'disabled'});}}
      await screenshot('research-past-390.png');
      let snapshots=0;
      for(const year of research.crossSection.years){
       await chooseYearControl(reader.locator('.tc-rs-years'),reader.locator('.tc-rs-years button[aria-label="'+year.year+'년 이야기"]'));
       strictAssert.deepEqual(await reader.locator('.tc-rs-card-title').allTextContents(),year.cards.map(c=>c.title),'actual '+year.year+' research titles');
       strictAssert.deepEqual(await reader.locator('.tc-rs-value').allTextContents(),year.cards.map(c=>c.stat.value+c.stat.unit),'actual '+year.year+' displayed research values');
       strictAssert.equal(await reader.locator('.tc-rs-years button[aria-pressed="true"]').textContent(),String(year.year)+'년','selected year announced');
       strictAssert.doesNotMatch(await reader.innerText(),/어떻게 읽었나요\?/,'no evidence disclosure label for '+year.year);
       strictAssert.equal(await reader.locator('.tc-rs-card details').count(),0,'research cards hold no disclosure for '+year.year);
       strictAssert.equal(await reader.locator('details.tc-rs-fold').count(),1,'one 자료 기준 disclosure per '+year.year+' draw');
       strictAssert.equal(await reader.locator('.tc-rs-card').evaluateAll(cs=>cs.length),year.cards.length,'all '+year.year+' cards render without evidence block');
       await noOverflow();snapshots+=year.cards.length;
      }
      strictAssert.equal(snapshots,12,'twelve year-specific research stories');
      await choices.nth(1).focus();await page.keyboard.press('Space');
      strictAssert.equal(await choices.nth(1).getAttribute('aria-pressed'),'true','keyboard switches to longitudinal research');
      strictAssert.equal(await reader.locator('.tc-rs-years').isVisible(),false,'snapshot years hidden for longitudinal research');
      strictAssert.deepEqual(await reader.locator('.tc-rs-card-title').allTextContents(),research.longitudinal.cards.map(c=>c.title),'four actual school-pair research titles');
      strictAssert.equal(await reader.locator('.tc-rs-card').count(),4,'four school-pair stories');
      strictAssert.deepEqual(await reader.locator('.tc-rs-comparison dd').allTextContents(),research.longitudinal.cards.flatMap(c=>[c.comparison.from.toFixed(2)+'%',c.comparison.to.toFixed(2)+'%']),'paired school means shown to two decimals');
      strictAssert.doesNotMatch(await reader.innerText(),/어떻게 읽었나요\?/,'no evidence disclosure label in longitudinal research');
      strictAssert.equal(await reader.locator('.tc-rs-card details,.tc-rs-evidence').count(),0,'paired-school cards hold no disclosure');
      await reader.locator('details.tc-rs-fold > summary').click();
      strictAssert.match(await reader.locator('details.tc-rs-fold .tc-fold-body').innerText(),/학교 단위 잠정 비교입니다/,'longitudinal 자료 기준 revealed on open');
      await reader.locator('details.tc-rs-fold > summary').click();
      await noOverflow();await screenshot('research-change-390.png');
      const legacy=researchSection.locator('.tc-rs-legacy');await legacy.locator(':scope > summary').click();
      strictAssert.equal(await legacy.locator('.tc-rs-legacy-body > .tc-ha-card').count(),5,'all five existing 2025 research topics preserved');
      strictAssert.match(await legacy.innerText(),/학교만족도\(Q17\) 분포/);
      await controls.nth(0).click();await controls.nth(2).click();
      await reader.locator('.tc-rs-card').first().waitFor({state:'visible'});
      strictAssert.equal(await researchSection.locator('.tc-research-stories').count(),1,'single independent research reader survives history navigation');
      strictAssert.equal(researchRequests,1,'one research JSON request across years, journeys and independent history tabs');
      console.log('PASS research stories '+width+'px: 12 snapshots, four paired-school stories, evidence disclosure removed + methodology link kept, keyboard, existing five topics, request reuse and overflow');
     }
     const storyWidth=width===1280?1440:width,stories=JSON.parse(fs.readFileSync(path.join(root,'data/regional-culture-stories-v1.json'),'utf8'));
     strictAssert.equal(stories.schema,2,'regional profiles share the existing static request');
     strictAssert.equal(stories.regions.length,17,'all regional story records');
     // Preserve original 74 findings; compare against independently reviewed aggregate-only records.
     strictAssert.equal(stories.regions.reduce((n,r)=>n+r.stories.length,0),74,'original regional aggregate unchanged');
     const expectedHistoricalWorkload={"대구":{"id":"historical_workload_volleyball_2023_daegu","kind":"historical_workload","title":"교직원 배구를 하지 않는다는 응답이 많았어요","text":"2023년 ‘안하는 게 당연하다·안한다’를 선택한 응답의 학교별 비율 평균이 다른 지역보다 높았어요. 당시 교직원 배구 활동 빈도에 관한 기록이며, 현재의 스포츠 활동이나 강제성을 직접 측정한 결과는 아니에요.","evidence":"2023 대구 90.2% · 다른 지역 71.6% · 유효 학교: 대구 128개교 · 다른 지역 2,599개교 · 출처: 2026-11-18 승인 학교별 선택형 분포, 2026-12-10 재집계","years":[2023]},"경기":{"id":"historical_workload_school_events_2024_gyeonggi","kind":"historical_workload","title":"학교행사가 없거나 연 1~2개라는 응답이 많았어요","text":"2024년 ‘안한다·1년에 1~2개 정도 한다’를 선택한 응답의 학교별 비율 평균이 다른 지역보다 높았어요. 당시 학교행사 횟수를 나타내며 행사 준비에 걸린 시간이나 현재의 업무 부담을 직접 측정한 것은 아니에요.","evidence":"2024 경기 37.2% · 다른 지역 17.1% · 유효 학교: 경기 853개교 · 다른 지역 1,802개교 · 출처: 2026-11-18 승인 학교별 선택형 분포, 2026-12-10 재집계","years":[2024]},"제주":{"id":"historical_workload_documents_2024_jeju","kind":"historical_workload","title":"월평균 기안 공문이 2회 이하라는 응답이 많았어요","text":"2024년 담임교사 월평균 기안 공문량이 ‘1회 미만·1~2회’라는 응답의 학교별 비율 평균이 다른 지역보다 높았어요. 공문 기안량에 관한 당시 기록으로, 전체 행정업무량이나 2026년 현황을 뜻하지는 않아요.","evidence":"2024 제주 74.8% · 다른 지역 46.0% · 유효 학교: 제주 40개교 · 다른 지역 2,580개교 · 출처: 2026-11-18 승인 학교별 선택형 분포, 2026-12-10 재집계","years":[2024]}};
     const historicalWorkloadNote="추가된 과거 업무 관련 특징은 2026-12-10 별도 재집계한 자료예요. 학교별 승인 분포의 반올림값을 재정규화했으며, 보기 대조가 불완전한 학교는 제외했어요.";
     for(const [name,story] of Object.entries(expectedHistoricalWorkload)){
      const region=stories.regions.find(r=>r.region===name);
      strictAssert.ok(region&&region.stories.length<6&&!region.stories.some(s=>s.id===story.id),'one additional reviewed historical finding '+name);
      region.stories.push(story);region.note=(region.note?region.note+' ':'')+historicalWorkloadNote;
     }
     strictAssert.equal(stories.regions.reduce((n,r)=>n+r.stories.length,0),77,'expected rendered culture findings');
     await page.setViewportSize({width:storyWidth,height:900});
     try{
      const map=page.locator('#tc-region-map'),select=map.locator('select');
      await page.locator('.beagu-loading-screen:not([hidden])').waitFor({state:'hidden',timeout:40000});
      strictAssert.deepEqual(await map.locator('.tc-map-side > .tc-map-card > .tc-map-card-title').allTextContents(),['우리 지역은 어떨까요?','올해 함께 기록한 학교'],'region card before national card');
      // v2.02.45: refreshed public map snapshot (2026-12-31 11:56 KST · 1,188/6,335 = 18.8%).
      strictAssert.match(await page.locator('#tc-region-map-basis').innerText(),/기준일 2026\. 12\. 31\. 오전 11:56 · 공개 학교 기준/,'map basis date');
      const mapStatus=page.locator('#tc-region-map-status');
      strictAssert.equal(await mapStatus.locator('details.tc-map-status-fold').count(),1,'map 기준·출처 collapsed disclosure');
      strictAssert.equal(await mapStatus.locator('details.tc-map-status-fold[open]').count(),0,'map 기준·출처 starts collapsed');
      strictAssert.equal((await mapStatus.locator('summary').innerText()).trim(),'지도 기준·출처 보기');
      await mapStatus.locator('summary').click();
      const mapStatusText=await mapStatus.locator('.tc-fold-body').innerText();
      strictAssert.match(mapStatusText,/운영 명부 6,335곳 기준으로 본 비율입니다/,'map denominator kept inside fold');
      strictAssert.match(mapStatusText,/지역 이야기의 유효 학교 수는 2026-12-07 기준으로 지도와 시점이 달라요/,'story snapshot date difference kept');
      strictAssert.match(mapStatusText,/국가공간정보포털\(2023\.7\)/,'map source kept');
      await mapStatus.locator('summary').click();
      strictAssert.equal(await mapStatus.locator('details.tc-map-status-fold[open]').count(),0,'map 기준·출처 closes again');
      strictAssert.deepEqual((await map.locator('.tc-map-shape').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label')))).sort(),['강원 7.3%','경기 35.0%','경남 12.2%','경북 15.0%','광주 12.7%','대구 10.1%','대전 14.2%','부산 32.5%','서울 17.5%','세종 32.7%','울산 17.7%','인천 19.5%','전남 8.8%','전북 8.1%','제주 9.1%','충남 13.4%','충북 13.0%'].sort(),'17 region aria-labels with refreshed percentages');
      strictAssert.equal((await map.locator('.tc-map-side > .tc-map-card:last-child .tc-map-number').innerText()).trim(),'18.8%','national participation rate');
      strictAssert.match(await map.locator('.tc-map-side > .tc-map-card:last-child').innerText(),/1,188 \/ 6,335개교/,'national schools / eligible');
      strictAssert.deepEqual((await map.locator('.tc-map-shape').evaluateAll(es=>es.map(e=>e.dataset.region))).sort(),stories.regions.map(r=>r.region).sort(),'map and stories cover the same 17 regions');
      const date=value=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',dateStyle:'medium'}).format(new Date(value));
      await page.evaluate(()=>{window.__regionalClipboardDescriptor=Object.getOwnPropertyDescriptor(navigator,'clipboard');window.__regionalCopyWrites=[];Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.__regionalCopyWrites.push(value);}}});});
      let copyCount=0;
      for(const region of stories.regions){
       strictAssert.ok(region.profileStories.length<=8&&region.stories.length>=3&&region.stories.length<=6,region.region+' supported profile and culture counts');
       const visibleStories=[...region.profileStories,...region.stories];
       await select.selectOption(region.region);
       await page.waitForFunction(expected=>document.querySelectorAll('#tc-region-map .tc-story-item').length===expected,visibleStories.length);
       strictAssert.equal(await map.locator('.tc-map-shape[aria-pressed="true"]').getAttribute('data-region'),region.region,'selection synchronized');
       strictAssert.deepEqual(await map.locator('.tc-story-group').evaluateAll(es=>es.map(e=>e.dataset.storyGroup)),[...(region.profileStories.length?['profile']:[]),'culture'],region.region+' school profile before culture');
       strictAssert.deepEqual(await map.locator('.tc-story-title').allTextContents(),visibleStories.map(s=>s.title),region.region+' actual titles');
       strictAssert.deepEqual(await map.locator('.tc-story-text').allTextContents(),visibleStories.map(s=>s.text),region.region+' actual explanation');
       strictAssert.deepEqual(await map.locator('.tc-story-evidence').allTextContents(),visibleStories.map(s=>s.evidence),region.region+' exact comparison evidence');
       strictAssert.equal(await map.locator('.tc-story-sources').count(),region.profileStories.length?2:1,'one evidence disclosure per group');
       strictAssert.equal(await map.locator('.tc-story-sources[open]').count(),0,'regional evidence starts collapsed');
       const storyText=await map.locator('.tc-story-block').textContent();
       strictAssert.ok(storyText.includes('교직문화 특징 집계일 '+date(stories.asOf)),'culture aggregate date');
       if(region.profileStories.length)strictAssert.ok(storyText.includes(stories.profileNote)&&storyText.includes('학교·교원 특징 집계일 '+date(stories.profileAsOf)),'profile scope and aggregate date');
       if(region.note)strictAssert.ok((await map.locator('.tc-story-block').innerText()).includes(region.note),region.region+' visible sample note');
       if(region.region==='인천'){
        const disclosure=map.locator('.tc-story-sources').first(),summary=disclosure.locator('summary');
        strictAssert.equal(await disclosure.locator('.tc-story-evidence').first().isVisible(),false,'comparison evidence hidden initially');
        await summary.focus();await page.keyboard.press('Enter');
        strictAssert.equal(await disclosure.locator('.tc-story-evidence').first().isVisible(),true,'keyboard opens comparison evidence');
        strictAssert.ok(await disclosure.evaluate(e=>e.scrollWidth<=e.clientWidth+2),'expanded evidence fits viewport');
        await page.keyboard.press('Space');strictAssert.equal(await disclosure.getAttribute('open'),null,'keyboard closes evidence');
       }
       strictAssert.ok(await map.locator('.tc-story-block,.tc-story-item,.tc-story-actions').evaluateAll(es=>es.every(e=>e.scrollWidth<=e.clientWidth+2)),region.region+' story overflow '+storyWidth+'px');
       await map.locator('button.tc-story-action').click();
       await page.waitForFunction(n=>window.__regionalCopyWrites.length===n,++copyCount);
       const copied=await page.evaluate(()=>window.__regionalCopyWrites.at(-1));
       strictAssert.ok(copied.includes('기록에서 발견한 '+region.region+'의 모습')&&copied.includes('https://baeguindex.com/survey.html#tc-region-map-title'),region.region+' selected region and canonical source copied');
       for(const story of visibleStories)for(const value of [story.title,story.text,story.evidence,...story.years.map(y=>y+'년')])strictAssert.ok(copied.includes(value),region.region+' copies displayed feature, evidence and year');
       strictAssert.ok(copied.includes('교직문화 특징 집계일 '+date(stories.asOf))&&(!region.note||copied.includes(region.note)),'copied culture date and regional note');
       if(region.profileStories.length)strictAssert.ok(copied.includes(stories.profileNote)&&copied.includes('학교·교원 특징 집계일 '+date(stories.profileAsOf)),'copied profile scope and date');
      }
      await select.selectOption('서울');await map.locator('.tc-map-shape[data-region="제주"]').click();
      strictAssert.equal(await select.inputValue(),'제주','pointer selection updates region');
      const lounge=map.locator('a.tc-story-action');strictAssert.equal(await lounge.textContent(),'인디스쿨 라운지');strictAssert.equal(await lounge.getAttribute('href'),'https://indischool.com/tweets/channels/lounge');strictAssert.equal(await lounge.getAttribute('target'),'_blank');strictAssert.equal(await lounge.getAttribute('rel'),'noopener noreferrer');
      await page.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('test clipboard denied');};});
      await map.locator('button.tc-story-action').focus();await page.keyboard.press('Enter');
      const manual=map.locator('.tc-story-copy-manual');await manual.waitFor({state:'visible'});
      strictAssert.equal(await manual.inputValue(),await page.evaluate(()=>window.__regionalCopyWrites.at(-1)),'manual fallback preserves all copied content');
      strictAssert.ok(await manual.evaluate(e=>e.readOnly&&e===document.activeElement&&e.selectionStart===0&&e.selectionEnd===e.value.length),'keyboard copy failure selects read-only fallback');
      strictAssert.match(await map.locator('.tc-story-copy-status').innerText(),/직접 복사/);
      const actions=await map.locator('.tc-story-actions').evaluate(el=>{const r=el.getBoundingClientRect(),block=el.closest('.tc-story-block').getBoundingClientRect(),items=[...el.children].map(e=>e.getBoundingClientRect());return {right:r.right,blockRight:block.right,bottom:r.bottom,blockBottom:block.bottom,tappable:items.every(e=>e.height>=44),contained:items.every(e=>e.left>=r.left-1&&e.right<=r.right+1)};});
      strictAssert.ok(actions.tappable&&actions.contained&&Math.abs(actions.right-actions.blockRight)<=1&&Math.abs(actions.bottom-actions.blockBottom)<=1,'small actions remain at bottom right with touch targets');
      strictAssert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').filter(e=>new URL(e.name).pathname.endsWith('/data/regional-culture-stories-v1.json')).length),1,'one regional data request after all selections and copy actions');
      const layout=await map.evaluate(el=>{const stageEl=el.querySelector('.tc-map-stage'),stage=stageEl.getBoundingClientRect(),stageStyle=getComputedStyle(stageEl),grid=el.querySelector('.tc-map-layout').getBoundingClientRect(),side=el.querySelector('.tc-map-side').getBoundingClientRect(),cards=el.querySelector('.tc-map-side').children,region=cards[0].getBoundingClientRect(),national=cards[1].getBoundingClientRect();return {mapBottom:stage.bottom,mapTop:stage.top,mapRight:stage.right,sideLeft:side.left,gridBottom:grid.bottom,sticky:stageStyle.position==='sticky',stickyTop:parseFloat(stageStyle.top)||0,regionTop:region.top,regionBottom:region.bottom,nationalTop:national.top,overflow:el.scrollWidth>el.clientWidth+2||document.documentElement.scrollWidth>innerWidth+2};});
      strictAssert.equal(layout.overflow,false,'regional layout overflow '+storyWidth+'px');
      strictAssert.ok(layout.regionBottom<=layout.nationalTop+1,'regional card precedes national geometry');
      // Keyboard/copy interactions scroll the regional story, but the desktop map intentionally sticks on screen.
      // Preserve actual geometry protection: no overlap, no grid escape, and no viewport overflow.
      const stickyGeometry=layout.sticky&&layout.mapRight<=layout.sideLeft+2&&layout.mapBottom<=layout.gridBottom+2&&layout.mapTop>=Math.min(layout.regionTop,layout.stickyTop)-2&&layout.mapTop<=Math.max(layout.regionTop,layout.stickyTop)+2;
      strictAssert.ok(storyWidth===390?layout.mapBottom<=layout.regionTop+1:stickyGeometry||(!layout.sticky&&Math.abs(layout.mapTop-layout.regionTop)<=2),'map and regional card geometry '+storyWidth+'px '+JSON.stringify(layout));
      await select.selectOption('서울');strictAssert.equal(await map.locator('.tc-story-copy-manual').isVisible(),false,'region change clears manual copy content');strictAssert.equal(await map.locator('.tc-story-copy-status').textContent(),'','region change clears copy feedback');
      console.log('PASS regional stories '+storyWidth+'px: 17 regions, collapsed evidence with keyboard toggle, profiles before culture, actual text/evidence, separate dates, full copy, keyboard fallback, lounge, selection and overflow');
     }finally{await page.evaluate(()=>{if(window.__regionalClipboardDescriptor)Object.defineProperty(navigator,'clipboard',window.__regionalClipboardDescriptor);else delete navigator.clipboard;delete window.__regionalClipboardDescriptor;delete window.__regionalCopyWrites;});await page.setViewportSize({width,height:900});}
    }
   }
   const nav=page.locator('#beagu-primary-nav');const minimal=await page.locator('body.beagu-minimal-home').count()>0;
   const singleMenu=!robot&&file==='home.html'&&await page.locator('html').getAttribute('data-home-navigation')==='1';
   if(trusting){
    assert.equal(await page.locator('[data-stat="today"],[data-stat="month"],[data-stat="total"]').count(),0,file+' no public visitor totals');
    if(file==='statistics.html'){strictAssert.match(await page.locator('#compareTrustNote').innerText(),/공식 학교정보와 자발적 인식조사를 구분/);assert.equal(await page.locator('#compareTrustNote a').getAttribute('href'),'methodology.html');}
    if(file==='school-report.html'){const dialog=await page.locator('#infoDialog').textContent();strictAssert.match(dialog,/교사 부담 방향/);strictAssert.match(dialog,/수직성 백분위/);}
    if(!robot&&['home.html','release-policy.html'].includes(file)){await page.waitForFunction(()=>[localStorage,sessionStorage].every(s=>s.getItem('beagu-public-visit-aggregate-v11405')===null));strictAssert.equal(await page.evaluate(()=>localStorage.getItem('beagu-visitor-v1')),'11111111-1111-4111-8111-111111111111','existing visitor identity preserved');}
   }
   assert.equal(await nav.count(),1,file+' single semantic nav');
   const wordmark=page.locator('.beagu-unified-brand.beagu-wordmark');
   assert.equal(await wordmark.count(),1,file+' one wordmark');
   assert.equal(await wordmark.innerText(),'BAEGUINDEX',file+' English wordmark');
   assert.equal(await wordmark.getAttribute('href'),'index.html',file+' home link');
   assert.ok((await wordmark.getAttribute('aria-label')).includes('배구지수'),file+' Korean accessible label');
   const brandBounds=await wordmark.evaluate(a=>{const b=a.getBoundingClientRect(),s=a.querySelector('.beagu-unified-name').getBoundingClientRect();return {left:b.left,right:b.right,height:b.height,textLeft:s.left,textRight:s.right};});
   assert.ok(brandBounds.left>=-1&&brandBounds.right<=width+1&&Math.round(brandBounds.height*100)/100>=44&&brandBounds.textLeft>=brandBounds.left-1&&brandBounds.textRight<=brandBounds.right+1,file+' readable wordmark '+JSON.stringify(brandBounds));
   const desktopMenu=!robot&&width>768;
   if(desktopMenu){
    assert.deepEqual(await nav.locator('a[data-home-service]').evaluateAll(as=>as.map(a=>a.getAttribute('href'))),homeServiceRoutes,file+' desktop routes');
    assert.deepEqual(await nav.locator('a[data-home-service]').allTextContents(),homeServiceLabels,file+' desktop labels');
    assert.ok(await nav.locator('a[data-home-service]').evaluateAll(as=>as.every(a=>a.getAttribute('aria-label')?.trim()&&a.title)),file+' service icon labels');
   }else if(singleMenu){
    assert.deepEqual(await nav.locator('.beagu-home-service-link').evaluateAll(as=>as.map(a=>a.getAttribute('href'))),[...homeServiceRoutes,'search.html','faq.html','about.html','ai-guide.html','methodology.html','release-policy.html',links[9]],'home services retain all prior destinations');
    assert.ok(await nav.locator('.beagu-home-service-link').evaluateAll(as=>as.every(a=>a.getAttribute('aria-label')?.trim()&&a.title)),'every service icon has an accessible label');
   }else{
    assert.deepEqual(await nav.locator('a').evaluateAll(a=>a.map(x=>x.getAttribute('href'))),mobileIntegrated&&!robot&&(width<=768||unifiedMenu)?[...mobileHidden(minimal),...mobileVisible]:uiHotfix&&!robot?expectedMenu(minimal):minimal?[...staticLinks,'survey.html','methodology.html','release-policy.html','guide.html']:staticLinks,file+' preserved navigation routes');
    assert.deepEqual(await nav.locator('a').evaluateAll(a=>a.map(x=>x.textContent.trim())),mobileIntegrated&&!robot&&(width<=768||unifiedMenu)?[...mobileHiddenLabels(minimal),...mobileLabels]:uiHotfix&&!robot?[...humanLabels(minimal||width<=768),...(minimal?[surveyMenuLabel,'자료 해석','공개 정책']:[])]:minimal?[...staticLabels(file),surveyMenuLabel,'자료 해석','공개 정책','가이드']:staticLabels(file),file+' labels match');
   }
   assert.ok(await nav.locator('[aria-current="page"]').count()<=1,file+' current page');
   // v1.15.06: computed style on all public pages in both rendering modes.
   const desktopLayout=width>=1100&&['search.html','search-lv1.html','statistics.html','challenge.html','school-report.html','survey.html'].includes(file)&&await page.locator('link[href*="beagu-wide-workspaces-v1.css"],link[href*="beagu-survey-desktop-v1.css"]').count()===1;
   const comfort=await page.evaluate(()=>{
    const body=getComputedStyle(document.body),main=document.querySelector('body > main, body > .survey-shell > main');
    const feedFirst=document.documentElement.dataset.homeFeedFirst==='1';
    const homeNavigation=document.documentElement.dataset.homeNavigation==='1';
    const heading=feedFirst||homeNavigation?document.getElementById('beaguLandingTitle'):main?.querySelector('h1');
    return {title:heading?parseFloat(getComputedStyle(heading).fontSize):null,
      line:heading?parseFloat(getComputedStyle(heading).lineHeight):null,
      h1Count:main?.querySelectorAll('h1').length||0,feedFirst,homeNavigation,documentH1Count:document.querySelectorAll('h1').length,
      summaries:[...document.querySelectorAll('.beagu-inline-disclosure>summary')].filter(el=>el.getClientRects().length).map(el=>getComputedStyle(el).listStyleType),
      radius:body.getPropertyValue('--beagu-comfort-card-radius').trim(),
      button:body.getPropertyValue('--beagu-comfort-button-radius').trim(),
      mainWidth:main?(getComputedStyle(main).maxWidth.endsWith('%')?parseFloat(getComputedStyle(main).maxWidth)/100*main.parentElement.clientWidth:parseFloat(getComputedStyle(main).maxWidth)):null,
      actualMainWidth:main?.getBoundingClientRect().width??null,
      inputFonts:[...document.querySelectorAll('.beagu-board-search,.search-box,.region-select,.beagu-search-sort select,.compare-search-field input')].filter(el=>el.getClientRects().length).map(el=>parseFloat(getComputedStyle(el).fontSize))};
   });
   if(comfort.homeNavigation){assert.equal(file,'home.html');assert.ok(!robot);assert.equal(comfort.documentH1Count,1,'single semantic H1 in responsive home header');assert.equal(comfort.h1Count,0);assert.equal(await page.locator('.beagu-unified-header #beaguLandingTitle').count(),1);}
   else if(comfort.feedFirst){assert.equal(file,'home.html');assert.ok(!robot&&width>=769);assert.equal(comfort.documentH1Count,1,'single semantic H1 in desktop header');assert.equal(comfort.h1Count,0);assert.equal(await page.locator('.beagu-unified-header #beaguLandingTitle').count(),1);}else assert.equal(comfort.h1Count,1,file+' one semantic H1 in main');
   for(const type of comfort.summaries)assert.ok(['disclosure-closed','disclosure-open','none'].includes(type),file+' disclosure marker '+type);
   assert.equal(comfort.radius,'12px',file+' card token');
   assert.equal(comfort.button,'8px',file+' button token');
   const wideSearch=width>=769&&['search.html','search-lv1.html'].includes(file);
   // The unified school card surfaces intentionally use the available viewport,
   // instead of an absolute maximum width. Keep the original caps elsewhere.
   const fluidSchoolCards=!singleMenu&&width>=641&&['home.html','search.html','search-lv1.html'].includes(file)&&await page.locator('link[href*="beagu-school-card-unified-v1.css"]').count()===1;
   if(fluidSchoolCards){
    const geometry=await page.evaluate(desktop=>{
     const b=document.querySelector('body > main').getBoundingClientRect();
     const sidebar=desktop?document.getElementById('beagu-primary-nav').getBoundingClientRect().right:0;
     return {left:b.left,right:b.right,width:b.width,sidebar,viewport:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth};
    },desktopMenu);
    assert.ok(Number.isFinite(geometry.width)&&geometry.width>0&&geometry.width>=geometry.viewport-geometry.sidebar-80&&geometry.left>=geometry.sidebar-1&&geometry.right<=geometry.viewport+2&&geometry.scroll<=geometry.viewport+2,file+' full available school workspace without overflow '+JSON.stringify(geometry));
   }
   if(desktopLayout){
    const caps={'search.html':1320,'search-lv1.html':1320,'statistics.html':1390,'challenge.html':1290,'school-report.html':1360,'survey.html':1240};
    strictAssert.ok(comfort.actualMainWidth>0&&comfort.actualMainWidth<=(fluidSchoolCards?width:caps[file])+2&&comfort.actualMainWidth<=width+2,file+' approved desktop main width '+comfort.actualMainWidth);
    strictAssert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),file+' approved desktop layout has no viewport overflow');
    const layoutSelector={'search.html':'.beagu-region-desktop-workspace','search-lv1.html':'.beagu-region-desktop-workspace','statistics.html':'main.shell','challenge.html':'#challengePublicPreview','school-report.html':'#reportHistory','survey.html':'#tc-dashboard'}[file];
    const layout=await page.locator(layoutSelector).evaluate(el=>({display:getComputedStyle(el).display,hidden:!!el.closest('[hidden]')}));
    const regionalBrowse=['search.html','search-lv1.html'].includes(file)&&await page.locator('#beaguRegionPersonalFeed').count()&&await page.evaluate(()=>document.documentElement.dataset.regionFeedView==='browse');
    if(regionalBrowse)strictAssert.equal(layout.display,'none',file+' browse hides legacy desktop workspace');
    else if(!layout.hidden)strictAssert.equal(layout.display,'grid',file+' desktop grid is active');
   }else if(singleMenu){assert.ok(comfort.actualMainWidth>0&&comfort.actualMainWidth<=width,'home feed uses available sidebar workspace');assert.ok(await page.evaluate(()=>{const b=document.querySelector('main').getBoundingClientRect();return b.left>=-1&&b.right<=innerWidth+1&&document.documentElement.scrollWidth<=innerWidth+2;}),'home workspace stays within viewport');}else if(!fluidSchoolCards)assert.ok(comfort.mainWidth>0&&comfort.mainWidth<=(wideSearch?1800:1200),file+' bounded main '+comfort.mainWidth);
   if(wideSearch)assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),file+' wide search no viewport overflow');
   if(comfort.title!==null){const desktopSurvey=desktopLayout&&file==='survey.html';assert.ok(singleMenu?comfort.title>=14&&comfort.title<=26:minimal?(comfort.feedFirst?comfort.title>=20&&comfort.title<=26:comfort.title>=32&&comfort.title<=60):comfort.title>=28&&comfort.title<=(desktopSurvey?37:32),file+' title size '+comfort.title);assert.ok(comfort.line+0.05>=comfort.title*(singleMenu?1.25:desktopSurvey?1.28:1.3),file+' readable heading line height');}
   for(const size of comfort.inputFonts)assert.ok(size>=16,file+' readable form control '+size);
   if(!robot&&['search.html','search-lv1.html'].includes(file)&&require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.20.11')>=0){
    if(await page.locator('#beaguRegionPersonalFeed').count()){
     strictAssert.equal(await page.locator('#beaguRegionInterest').count(),0,'old region ranking removed');
     strictAssert.equal(await page.locator('#beaguRegionPersonalFeed').count(),1,'single replacement feed');
    }else{
    const view=await page.evaluate(()=>{const link=document.querySelector('.beagu-region-home-link'),list=document.querySelector('#beaguRegionInterest .beagu-interest-list');const section=list.closest('section');const old=section.hidden;section.hidden=false;const columns=getComputedStyle(list).gridTemplateColumns.split(' ').length;section.hidden=old;return {link:link?getComputedStyle(link).display:'removed',columns};});
    strictAssert.equal(view.link,'removed','redundant region home link removed');strictAssert.equal(view.columns,width<=768?2:5,'region card columns');
    }
   }
   if(robot){
    assert.equal(await page.locator('#beagu-nav-toggle,#beaguParticipationOverlay,.beagu-release-panel').count(),0,file+' no generated UI');
    await nav.waitFor({state:'visible'});
   }else if(singleMenu){
    await checkHomeServiceMenu(page,width);
    assert.equal(await page.locator('.beagu-header-code,.beagu-release-panel').count(),0,file+' no duplicate legacy controls');
    assert.equal(await page.locator('main > #beaguUnifiedDiscovery > #beaguUnifiedCards').count(),1);
    assert.equal(await page.locator('[data-stat],.beagu-common-footer').count(),0);
   }else if(desktopMenu){
    await checkDesktopMenu(page);
    assert.equal(await page.locator('.beagu-header-code,.beagu-release-panel').count(),0,file+' no duplicate legacy controls');
   }else if(await require('./helpers/pocket-court-contract.cjs').checkPocketMenu(page,width,{resize:file==='home.html'&&width===390,active:file==='home.html'?'home':undefined})){
    assert.equal(await page.locator('.beagu-header-code,.beagu-release-panel').count(),0,file+' no duplicate legacy controls');
    if(minimal){assert.equal(await page.locator('main > #beaguUnifiedDiscovery > #beaguUnifiedCards').count(),1);assert.equal(await page.locator('#homeSchoolSearch').count(),1);assert.equal(await page.locator('[data-stat],.beagu-common-footer').count(),0);}
   }else{
    const toggle=page.locator('#beagu-nav-toggle');
    await toggle.waitFor({state:minimal||unifiedLauncher||width<=768?'visible':'hidden',timeout:10000});
    if(minimal){
     await nav.waitFor({state:'hidden'});const restored=await page.locator('#beagu-home-notice-hotfix').count()>0;assert.equal(await page.locator('main > section').count(),personalSchoolFeed?(mergedDiscovery?1:2):(restored?3:2)+(schoolDiscovery&&!personalSchoolFeed?1:0),'home search, rising/optional notice or personal feed and reviewed discovery feed');
      if(personalSchoolFeed){strictAssert.equal(await page.locator(mergedDiscovery?'main > #beaguUnifiedDiscovery > #beaguPersonalFeed':'main > #beaguPersonalFeed').count(),1);if(mergedDiscovery){strictAssert.equal(await page.locator('main > #beaguUnifiedDiscovery > #beaguUnifiedCards').count(),1);strictAssert.equal(await page.locator('main > #beaguUnifiedDiscovery > #beaguRegionPersonalFeed').count(),1);}strictAssert.equal(await page.locator('#beaguInterest,#beaguHomeNoticeBody').count(),0);}
     assert.equal(await page.locator('main > #beaguTodaySchoolFeed').count(),schoolDiscovery&&!personalSchoolFeed?1:0,'exact discovery feed presence');
     if(schoolDiscovery&&!personalSchoolFeed){const feed=page.locator('#beaguTodaySchoolFeed');strictAssert.equal(await feed.locator('h2').innerText(),'오늘의 학교');strictAssert.equal(await feed.locator('.discovery-list').count(),1);strictAssert.ok(await feed.evaluate(e=>e.scrollWidth<=e.clientWidth+2&&document.documentElement.scrollWidth<=innerWidth+2),'discovery feed fits viewport');strictAssert.equal(await feed.locator('[data-visitor-id],[data-visitor-count],[data-session]').count(),0);}if(restored)assert.equal(await page.locator('main > section:last-child.beagu-home-notice').count(),1);assert.equal(await page.locator('[data-stat],.beagu-common-footer').count(),0);
     const controls=await page.evaluate(()=>{const t=document.querySelector('#beagu-nav-toggle').getBoundingClientRect(),a=document.querySelector('#beaguLevelState').getBoundingClientRect(),h=document.querySelector('.beagu-unified-header').getBoundingClientRect();return {left:t.left,right:a.right,tw:t.width,th:t.height,ah:a.height,overlap:t.right>a.left,header:h.height,headerRight:h.right,aligned:Math.abs((t.top+t.height/2)-(a.top+a.height/2))<=2,brand:document.querySelectorAll('.beagu-unified-header .beagu-unified-brand').length};});assert.ok(controls.left>=0&&controls.right<=width+1&&controls.headerRight-controls.right<=Math.max(16,(width-1200)/2+16)&&!controls.overlap&&controls.aligned&&controls.brand===(comfort.feedFirst?1:0)&&controls.tw>=44&&controls.th>=44&&controls.ah>=44,'home right-aligned level and menu, single responsive wordmark '+JSON.stringify(controls));
     const beforeHomeOpen=await page.locator('main').evaluate(e=>({top:e.getBoundingClientRect().top,y:window.scrollY}));await toggle.click();await nav.waitFor({state:'visible'});assert.deepEqual(await nav.locator('a:visible').evaluateAll(as=>as.map(a=>a.getAttribute('href'))),mobileIntegrated&&(width<=768||unifiedMenu)?mobileGuestVisible:uiHotfix?expectedMenu(minimal):['search.html','statistics.html','challenge.html','https://www.youtube.com/@CaribeManatee/community'],'human menu retains approved destinations');assert.deepEqual(await page.locator('main').evaluate(e=>({top:e.getBoundingClientRect().top,y:window.scrollY})),beforeHomeOpen,'home popup does not move main or scroll');await page.keyboard.press('Escape');await nav.waitFor({state:'hidden'});assert.equal(await toggle.evaluate(el=>el===document.activeElement),true);await toggle.click();await nav.waitFor({state:'visible'});assert.deepEqual(await nav.locator('a:visible').evaluateAll(as=>as.map(a=>a.getAttribute('href'))),mobileIntegrated&&(width<=768||unifiedMenu)?mobileGuestVisible:uiHotfix?expectedMenu(minimal):['search.html','statistics.html','challenge.html','https://www.youtube.com/@CaribeManatee/community'],'human menu retains approved destinations');const outside=await page.locator('.beagu-unified-header').boundingBox();await page.mouse.click(4,Math.min(outside.y+outside.height+8,890));await nav.waitFor({state:'hidden'});
    }else if(unifiedLauncher||width<=768){
     await nav.waitFor({state:'hidden',timeout:10000});
     const geometry=await page.evaluate(()=>{
      const header=document.querySelector('.beagu-unified-header'),brand=header.querySelector('.beagu-unified-brand'),toggle=header.querySelector('#beagu-nav-toggle'),badge=header.querySelector('#beaguLevelState');
      const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height,width:r.width,center:r.top+r.height/2}};
      return {header:rect(header),brand:rect(brand),toggle:rect(toggle),badge:badge?rect(badge):null,viewport:innerWidth,scroll:document.documentElement.scrollWidth,icon:getComputedStyle(toggle,'::before').content,order:badge?!!(toggle.compareDocumentPosition(badge)&Node.DOCUMENT_POSITION_FOLLOWING):true};
     });
     assert.ok(geometry.header.height>=44&&geometry.header.height<=(unifiedLauncher&&width>768?84:66),file+' compact header '+JSON.stringify(geometry));
     assert.ok(Math.abs(geometry.brand.center-geometry.toggle.center)<=2,file+' brand/menu on one row');
     assert.ok(geometry.toggle.width>=44&&geometry.toggle.height>=44,file+' 44px menu tap target');
     assert.ok(geometry.brand.left>=0&&geometry.toggle.right<=width+1&&geometry.toggle.right<=geometry.brand.left,file+' controls within viewport');
     assert.equal(geometry.icon,'""',file+' menu icon');
     if(geometry.badge){assert.ok(Math.abs(geometry.badge.center-geometry.toggle.center)<=2&&geometry.badge.height>=44&&geometry.badge.width>=44,file+' level on one row');assert.ok(geometry.toggle.right<=geometry.brand.left&&geometry.brand.right<=geometry.badge.left,file+' no overlapping header controls');assert.ok(geometry.order,file+' menu before level in keyboard order');}
     // Actual interaction on every page with the shared navigation.
     // The header may be under the automatic challenge-entry modal: close that first.
     const overlay=page.locator('#beaguParticipationOverlay');
     if(await overlay.isVisible())await page.keyboard.press('Escape');
     const headerBefore=await page.locator('.beagu-unified-header').evaluate(e=>e.getBoundingClientRect().height);
     await toggle.click();
     await nav.waitFor({state:'visible'});
     assert.deepEqual(await nav.locator('a:visible').evaluateAll(as=>as.map(a=>a.getAttribute('href'))),mobileIntegrated&&(width<=768||unifiedMenu)?mobileGuestVisible:uiHotfix?expectedMenu(minimal):['search.html','statistics.html','challenge.html','https://www.youtube.com/@CaribeManatee/community'],'human menu retains approved destinations');
     assert.equal(await page.locator('.beagu-unified-header').evaluate(e=>e.getBoundingClientRect().height),headerBefore,'overlay menu no layout shift');
     assert.equal(await toggle.getAttribute('aria-expanded'),'true');
     await page.keyboard.press('Escape');
     await nav.waitFor({state:'hidden'});
     assert.equal(await toggle.evaluate(el=>el===document.activeElement),true,file+' Escape restores focus');
     // Dedicated interaction coverage on the home page, without changing its static links.
     if(file==='home.html'){
      await toggle.click();await nav.waitFor({state:'visible'});assert.deepEqual(await nav.locator('a:visible').evaluateAll(as=>as.map(a=>a.getAttribute('href'))),mobileIntegrated&&(width<=768||unifiedMenu)?mobileGuestVisible:uiHotfix?expectedMenu(minimal):['search.html','statistics.html','challenge.html','https://www.youtube.com/@CaribeManatee/community'],'human menu retains approved destinations');
      const outside=await page.locator('.beagu-unified-header').boundingBox();await page.mouse.click(4,Math.min(outside.y+outside.height+8,890));await nav.waitFor({state:'hidden'});
      await toggle.click();await nav.waitFor({state:'visible'});assert.deepEqual(await nav.locator('a:visible').evaluateAll(as=>as.map(a=>a.getAttribute('href'))),mobileIntegrated&&(width<=768||unifiedMenu)?mobileGuestVisible:uiHotfix?expectedMenu(minimal):['search.html','statistics.html','challenge.html','https://www.youtube.com/@CaribeManatee/community'],'human menu retains approved destinations');
      await nav.locator('a:visible').first().focus();
      await page.setViewportSize({width:1280,height:900});await toggle.waitFor({state:unifiedLauncher?'visible':'hidden',timeout:10000});await nav.waitFor({state:unifiedLauncher?'hidden':'visible',timeout:10000});
      await page.setViewportSize({width,height:900});await toggle.waitFor({state:'visible'});await nav.waitFor({state:'hidden'});
      assert.equal(await toggle.evaluate(el=>el===document.activeElement),true,'rotation restores focus when nav collapses');
     }
    }else{await nav.waitFor({state:'visible'});if(uiHotfix)assert.deepEqual(await nav.locator('a:visible').evaluateAll(as=>as.map(a=>a.getAttribute('href'))),(unifiedMenu?(desktopCommunity?mobileGuestVisible:mobileGuestVisible.slice(0,-1)):humanLinks.slice(0,5)),'desktop primary links');if(desktopCommunity){const geometry=await nav.locator('a:visible').evaluateAll(as=>as.map(a=>{const r=a.getBoundingClientRect();return {y:r.top+r.height/2,left:r.left,right:r.right};}));assert.ok(geometry.every((r,i)=>Math.abs(r.y-geometry[0].y)<=2&&(!i||r.left>=geometry[i-1].right-1)),'desktop seven links on one row '+JSON.stringify(geometry));assert.equal(await nav.locator('[data-v120-menu=community]').getAttribute('target'),'_blank');assert.equal(await nav.locator('[data-v120-menu=community] small').isVisible(),false);}}
    assert.equal(await page.locator('.beagu-header-code').count(),0,file+' no duplicate inline form');
    assert.equal(await page.locator('.beagu-release-panel').count(),0,file+' no debug panel');if(await page.locator('body.beagu-minimal-home').count())assert.equal(await page.locator('[data-stat]').count(),0);
   }
   }catch(e){record(e)}
  }
  if(!robot&&interactive&&(!unifiedLauncher||[390,1280].includes(width))){
   if(unifiedLauncher){
    current='fixed light and complete launcher '+width+'px';try{
     await page.emulateMedia({colorScheme:'dark'});
     await page.goto(origin+'/search.html',{waitUntil:'domcontentloaded'});
     await page.evaluate(()=>localStorage.setItem('beagu-ui-theme-v1','dark'));
     await page.reload({waitUntil:'domcontentloaded'});
     strictAssert.equal(await page.locator('html').getAttribute('data-beagu-theme'),'light');
     strictAssert.equal(await page.locator('html').getAttribute('data-beagu-theme-preference'),'light');
     if(width>768){
      await checkDesktopMenu(page);
      strictAssert.equal(await page.locator('#beagu-primary-nav .beagu-theme-setting,#beaguThemeMode').count(),0);
     }else if(!await require('./helpers/pocket-court-contract.cjs').checkPocketMenu(page,width,{active:'home'})){
     await page.locator('#beagu-nav-toggle').click();
     const menu=page.locator('#beagu-primary-nav');
     strictAssert.deepEqual(await menu.locator('a:visible').evaluateAll(as=>as.map(a=>a.getAttribute('href'))),mobileGuestVisible);
     strictAssert.equal(await menu.locator('.beagu-theme-setting,#beaguThemeMode').count(),0);
     strictAssert.ok(await menu.locator('a:visible').evaluateAll(as=>as.every(a=>getComputedStyle(a,'::before').getPropertyValue('mask-image')!=='none')));
     await page.keyboard.press('Escape');await menu.waitFor({state:'hidden'});
     }else{strictAssert.equal(await page.locator('#beaguPocketDrawer .beagu-theme-setting,#beaguPocketDrawer #beaguThemeMode').count(),0);}
     await page.goto(origin+'/statistics.html',{waitUntil:'domcontentloaded'});
     strictAssert.equal(await page.locator('html').getAttribute('data-beagu-theme'),'light');
     await page.emulateMedia({colorScheme:'light'});
     strictAssert.equal(await page.locator('html').getAttribute('data-beagu-theme'),'light');
     await page.evaluate(()=>localStorage.removeItem('beagu-ui-theme-v1'));
     await page.emulateMedia({colorScheme:null});
     console.log('PASS fixed light and complete launcher '+width+'px');
    }catch(e){record(e)}
   }
   for(const file of ['home.html','search.html','statistics.html']){
    current='auth '+width+'px '+file;try{
    await page.goto(origin+'/'+file,{waitUntil:'domcontentloaded'});
    const badge=page.locator('#beaguLevelState');
    await page.locator('#beaguParticipationOverlay').waitFor({state:'attached'});
    assert.equal(await page.locator('input[type=password]:visible').count(),0,file+' no permanently visible code field');
    await badge.click();
    const dialog=page.locator('#beaguParticipationOverlay');
    await dialog.waitFor({state:'visible'});
    assert.equal(await page.locator('input[type=password]:visible').count(),1,file+' only one code input');
    const input=page.locator('#beaguParticipationCode');
    await input.fill('INVALIDFIXTURE');
    await page.locator('#beaguParticipationToggle').click();
    assert.equal(await input.getAttribute('type'),'text');
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    assert.equal(await input.inputValue(),'');
    assert.equal(await input.getAttribute('type'),'password');
    await page.locator('.beagu-release-label').waitFor({state:'visible'});
    assert.equal(await page.locator('.beagu-release-footer details,.beagu-release-panel').count(),0);
    }catch(e){record(e)}
   }
   current='comparison navigation '+width+'px';try{
   // A verified public-directory fixture, not production traffic or auth bypass.
   await page.addInitScript(()=>{if(location.pathname==='/statistics.html')sessionStorage.setItem('beagu-public-compare-directory-v3',JSON.stringify({savedAt:Date.now(),schools:[{school_id:'7003900',school_name:'비교검증가초등학교',sido_standard:'부산',support_office:'동래교육지원청',establishment:'공립',status:'운영'},{school_id:'7003901',school_name:'비교검증나초등학교',sido_standard:'부산',support_office:'동래교육지원청',establishment:'공립',status:'운영'}]}));});
   // Serve deterministic public percentile values and the real repository question catalog.
   // No live requests, no protected values, and no modifications to the application's loaders.
   const catalog=JSON.parse(fs.readFileSync(path.join(root,'data/public-statistics-question-catalog-v1.json'),'utf8'));
   await page.route('**/data/public-statistics-question-catalog-v1.json',route=>route.fulfill({json:catalog}));
   await page.route('**/data/public-lv0-percentiles-v1.2.json*',route=>route.fulfill({json:{data_version:'public-lv0-20261120-all-regions-verified-percentiles-v1.4',publication_status:'LV0_EXISTING_PUBLIC_SCOPE',rows:[{school_id:'7003900',percentiles:[null,null,62.5],statuses:['NO_PUBLISHED_VALUE','NO_PUBLISHED_VALUE','EXISTING_PUBLIC_VALUE_PRESERVED']},{school_id:'7003901',percentiles:[null,null,48.5],statuses:['NO_PUBLISHED_VALUE','NO_PUBLISHED_VALUE','EXISTING_PUBLIC_VALUE_PRESERVED']}]}}));
   await page.goto(origin+'/statistics.html',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.BeaguStatisticsDirectoryState?.directory?.schools?.length===2);
   await page.locator('.beagu-loading-screen:not([hidden])').waitFor({state:'hidden',timeout:40000});
   await page.locator('#compareAddFirst').click();strictAssert.equal(await page.locator('#searchInput').evaluate(e=>e===document.activeElement),true);
   await page.locator('#searchInput').fill('비교검증가');await page.locator('#compareSuggestions button').first().click();
   await page.locator('#searchInput').fill('비교검증나');await page.locator('#compareSuggestions button').first().click();
   strictAssert.equal(await page.locator('#compareSelections .compare-selection:not(.compare-selection-locked)').count(),2);
   const firstCard=page.locator('#compareSelections .compare-selection').first();
   const yearPicker=firstCard.locator('.beagu-rotary-track');
   if(await yearPicker.count())await chooseYearControl(yearPicker,yearPicker.locator('[data-rotary-value="2025"]'));
   else await firstCard.locator('select').selectOption('2025');
   strictAssert.equal(await firstCard.locator('select').inputValue(),'2025');
   strictAssert.match(await page.locator('#compareCounter').innerText(),/2 \/ 2/);
   const nav=page.locator('#compareSectionJumps'),table=page.locator('#compareTable');
   await nav.getByRole('button',{name:'교직문화',exact:true}).waitFor({state:'visible'});
   // Assert the actual rendered catalog, not an incidental global loader flag.
   await table.getByRole('rowheader',{name:'Q01 · '+catalog.years['2025'].items[0].label,exact:true}).waitFor({state:'visible'});
   await table.getByText('62.5%',{exact:true}).waitFor({state:'visible'});
   strictAssert.equal(await nav.locator('button:not(:disabled)').count(),3,'all section targets available');
   // The offline fixture must finish loading before a real pointer interaction.
   // Keep the actual overlay and header active; never force a click or hide either.
   await page.locator('.beagu-loading-screen:not([hidden])').waitFor({state:'hidden',timeout:40000});
   strictAssert.equal(await table.locator('thead th').count(),3);
   const rows=await table.locator('tbody tr').count();
   strictAssert.ok(rows>=catalog.years['2025'].items.length+catalog.years['2026'].items.length+8,'complete selected-year question catalog retained');
   for(const [label,id] of [['기본정보','compareBasicGroup'],['연도별','comparePercentileGroup'],['교직문화','compareSurveyGroup']]){
    const b=nav.getByRole('button',{name:label,exact:true});
    await page.locator('.beagu-loading-screen:not([hidden])').waitFor({state:'hidden',timeout:40000});
    await b.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
    strictAssert.ok((await b.boundingBox()).height>=44);await b.click();
    strictAssert.equal(await page.locator('#'+id).evaluate(el=>el===document.activeElement),true,label+' focus');
    strictAssert.equal(await table.locator('tbody tr').count(),rows,'all comparison rows remain in DOM');
   }
   strictAssert.ok(await page.locator('#compareTable .compare-price-masked').count()===2,'Lv0 protected prices stay masked');
   strictAssert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'comparison viewport overflow');
   await page.locator('#compareSelections .compare-mini-button.remove').first().click();
   strictAssert.equal(await page.locator('#compareSelections .compare-selection:not(.compare-selection-locked)').count(),1);
   await page.locator('#clearCompare').click();strictAssert.equal(await page.locator('#compareResults').isVisible(),false);
   console.log('PASS comparison search, selection, year, section jumps, masked prices and responsive layout '+width+'px');
   }catch(e){record(e);console.error(e?.stack||String(e));console.error('comparison diagnostics',JSON.stringify(await page.evaluate(()=>({rows:document.querySelectorAll('#compareTable tbody tr').length,snapshotReady:window.BeaguStatisticsDirectoryState?.snapshot?.snapshotReady??null,feedback:document.getElementById('compareFeedback')?.textContent,loading:document.querySelector('.beagu-loading-screen:not([hidden])')?.textContent??null})).catch(()=>null)))}
   current='school detail '+width+'px';try{
    // The release removed fabricated demo data. A demo-only URL must not select a school.
    await page.goto(origin+'/school-report.html?demo=1',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>!new URL(location.href).searchParams.has('demo'));
    strictAssert.equal(await page.locator('#mainContent').isVisible(),false,'demo-only URL cannot display a fabricated school');
    strictAssert.equal(await page.locator('#welcome').isVisible(),true);
    // Use the same offline directory-client fixture as the authenticated cases below.
    // Only this request is intercepted; no live database, session or protected data.
    await page.route(url=>url.hostname==='cdn.jsdelivr.net'&&url.pathname.includes('supabase-js'),route=>route.fulfill({contentType:'application/javascript',body:"window.supabase={createClient:()=>({from:(table)=>{const p={then:(a,b)=>Promise.resolve({data:table==='schools'?{school_id:'7003900',school_name:'검증초등학교',sido_standard:'부산',support_office:'동래교육지원청',address:'부산',establishment:'공립'}:[],count:0,error:null}).then(a,b)};for(const m of ['select','eq','in','limit','range','order','ilike','or','maybeSingle','single','gte','lte','not'])p[m]=()=>p;return p},rpc:async()=>({data:[],error:null})})};"}),{times:1});
    await page.route('**/data/public-compare-school-directory-v1.json*',route=>route.request().headers().referer?.includes('/school-report.html')?route.fulfill({json:detailDirectory}):route.fallback());
    await page.route('**/data/public-school-basics-2026-v1.json*',route=>route.request().headers().referer?.includes('/school-report.html')?route.fulfill({json:detailBasics}):route.fallback());
    await page.addInitScript(()=>{if(location.pathname==='/school-report.html'){window.__fixtureSchoolCopy='';Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__fixtureSchoolCopy=String(text);}}});}});
    await page.goto(origin+'/school-report.html?school_id=7003900',{waitUntil:'domcontentloaded'});
    await page.locator('#mainContent').waitFor({state:'visible'});
    strictAssert.equal(await page.locator('#schoolName').innerText(),'검증초등학교');
    strictAssert.equal(await page.locator('#schoolAddress').isVisible(),true,'public school address is visible');
    strictAssert.equal(await page.locator('#schoolAddress').innerText(),'부산');
    const cardAddressCases=await page.evaluate(()=>{
     const api=window.BeaguSchoolSearchCard,results=[];
     for(const level of [0,1,2])for(const sortBy of ['school_name','address','address_asc','address_desc'])for(const address of ['검증로 123','']){
      const school={school_id:'7003900',school_name:'검증초등학교',support_office:'동래교육지원청',address};
      const percentile=document.createElement('div');percentile.className='percentile-panel';
      const {card}=api.createCard(school,{level,sortBy,percentile});
      const meta=card.querySelector('.school-meta').textContent,primary=card.querySelector('.school-sort-primary-value')?.textContent??null;
      results.push({level,sortBy,address,meta,primary});
     }
     return results;
    });
    for(const c of cardAddressCases){
     const addressSort=c.sortBy.startsWith('address');
     strictAssert.ok(c.meta.includes('동래교육지원청'),'education office is preserved');
     strictAssert.equal(c.meta.includes('검증로 123'),!addressSort&&!!c.address,'header address appears only outside address sort');
     strictAssert.equal(c.primary,addressSort?(c.address||'자료 없음'):null,'address sort primary or missing marker is preserved');
    }
     if(require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.34.11.01')>=0){
      const trophy=page.locator('#reportExperienceLink');await trophy.waitFor({state:'visible'});
      strictAssert.equal(await trophy.textContent(),'트로피 받기');
      strictAssert.equal(await trophy.getAttribute('href'),'teacher-volleyball.html?school_id=7003900');
      const key=await trophy.evaluate(n=>{const s=getComputedStyle(n),r=document.createRange();r.selectNodeContents(n);return {background:s.backgroundImage,bottom:s.borderBottomWidth,color:s.color,cursor:s.cursor,whiteSpace:s.whiteSpace,lines:r.getClientRects().length};});
      strictAssert.match(key.background,/linear-gradient/);strictAssert.equal(key.bottom,'3px');strictAssert.equal(key.color,'rgb(20, 88, 59)');strictAssert.equal(key.cursor,'pointer');strictAssert.equal(key.whiteSpace,'nowrap');strictAssert.equal(key.lines,1);
      const icon=await trophy.evaluate(n=>{const s=getComputedStyle(n,'::before');return {width:s.width,height:s.height,background:s.backgroundImage,content:s.content};});
      strictAssert.equal(icon.width,'17px');strictAssert.equal(icon.height,'12px');strictAssert.match(icon.background,/data:image\/svg\+xml/);strictAssert.equal(icon.content,'""');
      console.log('PASS detail trophy CTA visual, decorative icon and single line '+width+'px');
     }
    await page.locator('.beagu-loading-screen:not([hidden])').waitFor({state:'hidden',timeout:40000});
   const jumps=page.locator('#reportDetailJumps');
   await page.locator('.beagu-section-rail').waitFor({state:'hidden'});
   const guided=require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.24.00')>=0;
   if(require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.20.11')>=0){
    const geometry=await page.locator('.beagu-report-sticky-group').evaluate(el=>({position:getComputedStyle(el).position,display:getComputedStyle(el).display,hero:el.firstElementChild.id,nav:el.lastElementChild.id}));
    strictAssert.equal(geometry.hero,'reportSchoolBasics');strictAssert.equal(geometry.nav,'reportDetailJumps');
    const expanded=await page.locator('#reportSchoolBasics').getAttribute('data-card-layout')==='expanded';
    strictAssert.equal(geometry.display,expanded?'contents':width<=768?'block':'contents');
    if(width<=768)strictAssert.equal(geometry.position,expanded?'static':'sticky');
   }
   const flowing=await jumps.getAttribute('data-detail-rail')==='navigation';
   // v2.02.45 A안: 상세 점프 목록에 ‘3기준·8분야’(#reportA1ColCenter)가 기본정보 다음·역대자료 앞에 추가된다(잠금·권한 단언은 그대로).
   const expectedJumps=['#reportSchoolBasics','#reportA1ColCenter','#reportHistory','#schoolAiTools'];
   strictAssert.deepEqual(await jumps.locator('a').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),expectedJumps);
   const lockedHistory=jumps.locator('a[href="#reportHistory"]');
   strictAssert.equal(await lockedHistory.getAttribute('data-locked'),'true');
   strictAssert.match(await lockedHistory.innerText(),/🔒 역대자료/);
   await page.evaluate(()=>{window.__historyUpgrade=0;window.addEventListener('beagu:participation-open',e=>{window.__historyUpgrade=e.detail.targetLevel;},{once:true});});
   await page.locator('#reportDockHistory').click();strictAssert.equal(await page.evaluate(()=>window.__historyUpgrade),1);
   strictAssert.equal(await page.locator('#reportHistory').isVisible(),false,'Lv0 detail remains protected');
   await page.locator('#beaguParticipationOverlay [data-beagu-close]').click();
   strictAssert.ok(await page.locator('#reportActionDock').evaluate(el=>el.clientWidth>0&&el.scrollWidth<=el.clientWidth+2&&[...el.querySelectorAll('a,button')].every(n=>n.offsetHeight>=44)),'detail navigation geometry');
   if(flowing){
    strictAssert.equal(await page.locator('#tierSelector').getAttribute('data-detail-access'),'compact');
    strictAssert.equal(await page.locator('#tierSelector.beagu-rotary-track').count(),0);
    strictAssert.ok(await page.locator('#tierPanel').evaluate(el=>!!(el.compareDocumentPosition(document.querySelector('.beagu-report-sticky-group'))&Node.DOCUMENT_POSITION_FOLLOWING)),'participation strip is separate and precedes school navigation');
    strictAssert.equal(await page.locator('#reportParticipationCta').getAttribute('href'),'/go/survey/');
    const recommendations=page.locator('#reportSimilarSchools');
    await recommendations.locator('.school-card').first().waitFor({state:'visible'});
    strictAssert.ok(await recommendations.evaluate(el=>{
     const column=el.previousElementSibling,notice=column.querySelector(':scope > .beagu-common-footer');
     if(!column.matches('.school-report-column')||column.firstElementChild.id!=='mainContent'||!notice||column.lastElementChild!==notice||el.parentElement.lastElementChild!==el)return false;
     const list=el.getBoundingClientRect(),detail=column.firstElementChild.getBoundingClientRect();
     return getComputedStyle(el).overflowY==='visible'&&(innerWidth>=1024
      ?list.left>=detail.right-1
      :list.top>=notice.getBoundingClientRect().bottom-1&&Math.abs(list.width-detail.width)<2);
    }),'recommendations follow the detail and notice in reading order, beside them on desktop and below on mobile');
    strictAssert.equal(await jumps.locator('a[href="#reportSimilarSchools"]').count(),0,'recommendations have no separate navigation tab');
    strictAssert.equal(await recommendations.locator('.discovery-tabs,.discovery-link').count(),0,'old recommendation filters and compact list are gone');
    strictAssert.ok(await recommendations.locator('.school-card').evaluateAll(cards=>cards.every(card=>card.dataset.schoolId&&card.dataset.schoolId!=='7003900')),'recommendations use school identity and exclude the selected school');
    strictAssert.equal(await recommendations.locator('.school-card [data-year="2026"] [role="progressbar"]').count(),0,'Lv0 recommendations contain no protected current-year values');
    const dock=page.locator('#reportActionDock');
    strictAssert.equal(await jumps.isVisible(),false);
    strictAssert.equal(await dock.locator('button:visible,a:visible').count(),width>768?9:5);
    await page.locator('#reportDockAI').click();
    strictAssert.equal(await recommendations.isVisible(),true);
    await page.locator('#reportDockBasic').click();
    strictAssert.equal(await page.locator('#reportDockBasic').getAttribute('aria-pressed'),'true');
   }
   strictAssert.equal(await page.locator('#reportBasicCard').isVisible(),true,'public percentile stays visible in basics');
   strictAssert.equal(await page.locator('#reportReferenceFacts .report-reference-value').count(),4,'Lv0 has four fixed locked rows');
   // v2.02.28o 배치 14차: 승진 가산점 참고는 전 레벨 공개(공개 지정 목록 기준) — 행정동 공시가격·0904 참여율만 Lv.2 잠금.
   strictAssert.deepEqual(await page.locator('#reportReferenceFacts .report-reference-value').allTextContents(),['🔒 LV.2','🔒 LV.2','🔒 LV.1','🔒 LV.2']);
   strictAssert.ok(await page.evaluate(()=>{
    const hero=document.getElementById('reportSchoolBasics'),basic=document.getElementById('reportBasicCard'),
     facts=document.getElementById('reportPublicBasics2026'),reference=document.getElementById('reportReferenceFacts'),
     united=facts.parentElement,address=document.getElementById('schoolAddress');
    const h=hero.getBoundingClientRect(),a=basic.getBoundingClientRect(),u=united.getBoundingClientRect();
    const f=facts.getBoundingClientRect(),r=reference.getBoundingClientRect();
    const shared=united.classList.contains('beagu-report-facts-card')&&reference.parentElement===united;
    const addressAtBottom=!!address.closest('.hero-top');
    // Both viewports now render one visual wrapper around the independent fact hosts.
    const mobileOrder=getComputedStyle(united).display==='block'&&u.width>0&&u.height>0&&u.top<=f.top+1&&u.bottom>=r.bottom-1&&f.width>0&&f.height>0&&r.width>0&&r.height>0&&a.bottom<=f.top+1&&f.bottom<=r.top+1&&f.left>=-1&&f.right<=innerWidth+1&&r.left>=-1&&r.right<=innerWidth+1;
    if(hero.dataset.cardLayout==='expanded'){
     const inside=hero.contains(basic)&&hero.contains(united)&&a.width>0&&u.width>0&&a.left>=h.left-1&&a.right<=h.right+1&&u.left>=h.left-1&&u.right<=h.right+1;
     // v2.02.45 A안: 데스크탑 3열의 왼쪽 열에서는 배구지수 요약과 공시·참고 사실 카드가 세로로 쌓인다(위→아래·겹침 없음). 가로 나열은 그대로 허용.
     const order=a.bottom<=u.top+2||(innerWidth>=900&&a.right<=u.left+2);
     return shared&&addressAtBottom&&inside&&order&&f.bottom<=r.top+1;
    }
    return shared&&addressAtBottom&&(innerWidth>=1100
     ?Math.abs(h.width-a.width)<=2&&h.right<=a.left+2&&Math.abs(h.top-a.top)<=2&&u.width>0&&u.top>=Math.max(h.bottom,a.bottom)-2
     :mobileOrder);
   }),'desktop identity and historical average equal columns, unified protected facts, address beside name');
   if(width<=768){
    const scroll=await page.evaluate(async()=>{
     const nav=document.getElementById('reportActionDock'),parent=document.querySelector('.school-detail-layout');
     // Scrolling to the sentinel can append another page of recommendations.
     // Check the last card of the batch visible before that append.
     const old=scrollY,card=[...parent.querySelectorAll('#reportSimilarSchools .school-card')].at(-1);
     try{
      window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'});
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const rect=nav.getBoundingClientRect();
      return {scroll:scrollY,bottom:innerHeight-rect.bottom,last:card.getBoundingClientRect().bottom,top:rect.top,clearance:parseFloat(getComputedStyle(document.body).paddingBottom)-rect.height};
     }finally{window.scrollTo({top:old,behavior:'instant'});}
    });
    strictAssert.ok(scroll.scroll>0&&Math.abs(scroll.bottom)<=1&&scroll.last<=scroll.top+1&&scroll.clearance>=0,'mobile bottom menu leaves last recommendation visible '+JSON.stringify(scroll));
   }
   const counselorLocked=await page.locator('#schoolAiUnlock').count()>0;
   await page.locator('#reportDockAI').click();strictAssert.equal(await page.locator('#mainContent').getAttribute('data-report-panel'),'ai');
   strictAssert.equal(await page.locator('#historyYears details').count(),0,'Lv0 historical tab data absent');
   strictAssert.equal(await page.locator('#reportSurvey').isVisible(),false);
   strictAssert.equal(await page.locator('#schoolAiQuestions').getAttribute('open'),'','Lv0 AI panel stays expanded');strictAssert.equal(await page.locator('#copyCurrentSchool').isVisible(),!counselorLocked,'Lv0 copy button obeys access policy');
   const aiPanel=page.locator('#schoolAiQuestions');
   if(!counselorLocked&&require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.20.12')>=0){
    const shortcuts=await aiPanel.locator('.beagu-ai-shortcuts').evaluate(nav=>({columns:getComputedStyle(nav).gridTemplateColumns.split(' ').length,links:Array.from(nav.querySelectorAll('a'),a=>({url:a.getAttribute('href'),target:a.target,rel:a.rel,height:a.getBoundingClientRect().height})),guide:nav.closest('#schoolAiQuestions').querySelector('a[href="ai-guide.html"]')?.getAttribute('href')}));
    strictAssert.equal(shortcuts.columns,width<=768?2:4);strictAssert.equal(shortcuts.guide,'ai-guide.html');
    strictAssert.deepEqual(shortcuts.links.map(a=>a.url),["https://chatgpt.com/","https://claude.ai/new","https://gemini.google.com/app","https://copilot.microsoft.com/"]);
    strictAssert.ok(shortcuts.links.every(a=>a.target==='_blank'&&a.rel.includes('noopener')&&a.rel.includes('noreferrer')&&a.height>=44),'safe AI links and touch targets');
   }
   if(counselorLocked){
    strictAssert.match(await aiPanel.locator('summary').innerText(),/맞춤형 AI 상담사.*🔒 LV\.2/);
    strictAssert.equal(await aiPanel.locator('#schoolAiLocked').isVisible(),true);
    strictAssert.equal(await aiPanel.locator('#schoolAiEnabled').isHidden(),true);
    strictAssert.equal(await aiPanel.locator('#copyCurrentSchool').isDisabled(),true);
    strictAssert.deepEqual(await aiPanel.locator('.beagu-ai-capabilities li').allTextContents(),['학교 특징 분석','나와의 궁합 분석','다른 학교와 비교','연도별 변화 분석']);
    strictAssert.ok(await aiPanel.locator('#schoolAiUnlock').evaluate(el=>el.getBoundingClientRect().height>=44));
    await page.evaluate(()=>{window.__fixtureCounselorUpgrade=0;window.addEventListener('beagu:participation-open',e=>{window.__fixtureCounselorUpgrade=e.detail.targetLevel;},{once:true});});
    await aiPanel.locator('#schoolAiUnlock').click();
    strictAssert.equal(await page.evaluate(()=>window.__fixtureCounselorUpgrade),2);
    strictAssert.equal(await page.evaluate(()=>window.__fixtureSchoolCopy),'');
   }else if(guided){
    strictAssert.equal(await aiPanel.locator('summary').innerText(),'맞춤형 AI 상담사');
    strictAssert.equal(await aiPanel.locator('button').count(),1,'one combined copy button');
    strictAssert.deepEqual(await aiPanel.locator('.beagu-ai-capabilities li').allTextContents(),['학교 특징 분석','나와의 궁합 분석','다른 학교와 비교','연도별 변화 분석']);
    strictAssert.match(await aiPanel.locator('#schoolCopyLevel').innerText(),/^Lv\.0 /);
    const copy=aiPanel.locator('#copyCurrentSchool');
    strictAssert.ok(await copy.evaluate(el=>el.getBoundingClientRect().height>=44),'copy touch target');
    await copy.click();
    await page.waitForFunction(()=>window.__fixtureSchoolCopy.startsWith('배구지수 학교정보 (Lv.0)'));
    const copied=await page.evaluate(()=>window.__fixtureSchoolCopy);
    strictAssert.match(copied,/학교: 검증초등학교/);
    strictAssert.match(copied,/\[세부 조사자료\]\n열람 권한 제한/);
    strictAssert.doesNotMatch(copied,/\[2026년 자발적 인식조사\]|\[2026 편집본 기준\]/);
    strictAssert.match(await aiPanel.locator('#schoolCopyStatus').innerText(),/상담 준비가 완료되었습니다/);
   }else{
   await aiPanel.getByRole('button',{name:'학교 특징 분석 질문 복사',exact:true}).waitFor({state:'visible',timeout:10000});
   strictAssert.deepEqual(await aiPanel.evaluate(panel=>Array.from(panel.querySelectorAll('[data-ai-question]'),button=>button.dataset.aiQuestion)),['features','fit','compare','history'],'four original AI question actions');
   for(const label of ['학교 특징 분석 질문 복사','나에게 맞는 학교 질문 복사','학교 비교 질문 복사','역대 변화 분석 질문 복사']){const action=aiPanel.getByRole('button',{name:label,exact:true});await action.click({timeout:10000});await aiPanel.locator('textarea').waitFor({state:'visible',timeout:10000});strictAssert.match(await aiPanel.locator('textarea').inputValue(),/AI 활용 안내/,'AI question policy text retained');}
   }
   strictAssert.equal(await page.locator('#sections .question-row').count(),0,'Lv0 no protected questions');
   strictAssert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'school detail viewport overflow');
   // Authenticate through the real client flow against an isolated signed-session API fixture.
   // No application state injection or permission bypass, no production network.
   for(const tier of [1,2]){
    const fixture=await browser.newContext({viewport:{width,height:900}});
    let referenceRequests=0,holdReference=false,releaseReference=null;
    try{
     await fixture.addInitScript(({origin})=>{if(location.origin===origin){localStorage.setItem('beagu-level-session-v1','a'.repeat(64));try{localStorage.setItem('beagu_first_visit_tour_v1',JSON.stringify({done:true,reason:'fixture'}));}catch(e){}}},{origin});
     await fixture.route('**/*',async route=>{
      const u=new URL(route.request().url());
      if(u.origin===origin&&u.pathname==='/data/public-compare-school-directory-v1.json')return route.fulfill({json:detailDirectory});
      if(u.origin===origin&&u.pathname==='/data/public-school-basics-2026-v1.json')return route.fulfill({json:detailBasics});
      if(u.origin===origin)return route.continue();
      if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('supabase-js'))return route.fulfill({contentType:'application/javascript',body:"window.supabase={createClient:()=>({from:(table)=>{const p={then:(a,b)=>Promise.resolve({data:table==='schools'?{school_id:'7003900',school_name:'검증초등학교',sido_standard:'부산',support_office:'동래교육지원청',address:'부산',establishment:'공립'}:table==='beagu_2025_empirical_percentiles'?{national_percentile:40}:table==='beagu_school_report_yearly'?[{survey_year:2023,percentile:20},{survey_year:2024,percentile:60}]:[],count:0,error:null}).then(a,b)};for(const m of ['select','eq','in','limit','range','order','ilike','or','maybeSingle','single','gte','lte','not'])p[m]=()=>p;return p},rpc:async()=>({data:[],error:null})})};"});
      if(u.hostname.endsWith('.supabase.co')){
       const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'};
       if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
       let b={};try{b=route.request().postDataJSON()||{}}catch{}
       let data={};
       if(u.pathname.endsWith('/beagu-level-api')){
        if(b.action==='verify')data={level:tier,provisional:false,expires_at:'2099-01-01T00:00:00Z'};
        else if(b.action==='school')data={school_id:'7003900',level:tier,
         rows:[{year:2025,access_level:1,summary:{metrics:[{factKey:'vice_principals',label:'교감 수',value:'2명',group:'편집본 공식 학교정보',referenceYear:2025}]}}],
         schoolQuestionModes:[{year:2025,questionId:'Q37',modeOption:'있다'},{year:2024,questionId:'Q11',modeOption:'1점: 학년연구실 외 여러 휴식장소들이 있다'}],
         schoolQuestionSelections:[],schoolQuestionResults2026:tier===2?[{questionId:'Q42',row:3,values:['공간 없음']},{questionId:'Q41',row:0,values:['개인별로 제공']},{questionId:'Q41',row:1,values:['공동으로 제공']}]:[],
         edited2026:tier>=1,editedPercentile:tier>=1?42.5:null};
        else if(b.action==='percentiles'){
         if(b.includeSeptemberParticipation2023===true){referenceRequests++;if(holdReference)await new Promise(resolve=>{releaseReference=resolve;});}
         data={values:{},common2026:{},...(tier===2?{housingPricesStatus:'OK',housingPrices:{'7003900':123000000},remoteSchoolDesignations2026:{'7003900':'도서'},septemberParticipationStatus:'OK',septemberParticipationRate2023:{'7003900':0}}:{})};
        }
        else if(b.action==='survey_comparisons')data={year:b.year,region:b.region,items:{}};
       }
       return route.fulfill({status:200,headers,body:JSON.stringify(data)});
      }
      return route.abort();
     });
     const p=await fixture.newPage();
     const approved=p.waitForResponse(response=>response.url().endsWith('/beagu-level-api')&&response.request().method()==='POST'&&response.request().postDataJSON()?.action==='school'&&response.status()===200,{timeout:20000});
     await p.goto(origin+'/school-report.html?school_id=7003900',{waitUntil:'domcontentloaded'});
     await approved;
     // Compact detail hides the duplicate badge; verify the visible selected access control and the original approved state.
     await p.locator('#tier'+tier+'[aria-pressed="true"][data-locked="false"]').waitFor({state:'visible',timeout:15000});
     await p.locator('#accessTag').filter({hasText:'Lv.'+tier+' 인증된 승인 통계'}).waitFor({state:'attached',timeout:15000});
     // v2.02.45 A안: Lv.1 이상에서는 기본 선택 연도(2026, 열림)와 2025 본문이 미리 만들어지고, 2024·2023은 아직 만들지 않는다.
     strictAssert.deepEqual(await p.locator('#historyYears .report-body').evaluateAll(bs=>bs.map(b=>b.closest('details').dataset.year)),['2026','2025']);
     strictAssert.equal(await p.locator('#schoolAddress').isVisible(),true,'authenticated school address is visible');
     strictAssert.equal(await p.locator('#schoolAddress').innerText(),'부산');
     // Await the approved-data transaction rather than testing while rendering is in flight.
     await p.locator('.beagu-loading-screen:not([hidden])').waitFor({state:'hidden'});
     const authJumps=p.locator('#reportDetailJumps'),authFlow=await authJumps.getAttribute('data-detail-rail')==='navigation';
     const expectedAuthJumps=['#reportSchoolBasics','#reportA1ColCenter','#reportHistory','#schoolAiTools'];
     strictAssert.deepEqual(await authJumps.locator('a').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),expectedAuthJumps);
     if(authFlow){strictAssert.equal(await authJumps.isVisible(),false);strictAssert.equal(await p.locator('#reportParticipationCta').getAttribute('href'),'challenge.html');strictAssert.equal(await p.locator('#tierSelector button').count(),3);strictAssert.equal(await p.locator('#reportSimilarSchools').isVisible(),true,'authenticated basics retain bottom recommendations');strictAssert.equal(await p.locator('#tierSelector [aria-pressed="true"]').getAttribute('id'),'tier'+tier,'saved server-verified level selected without a click');}
     // 20, 60, 40 and the signed 42.5 are all included.
     await p.locator('#reportBasicCard [data-card-score-kind="average"]').filter({hasText:'40.6%'}).waitFor({state:'visible'});
     strictAssert.equal(await p.locator('#reportPublicBasics2026').isVisible(),true);
     strictAssert.equal(await p.locator('#reportBasicCard .report-overview-title').innerText(),'배구지수');
     const facilities=p.locator('#reportFacilities');
     strictAssert.equal(await facilities.locator(':scope > h3.beagu-facilities-heading').innerText(),'한눈에 보는 학교');
     await facilities.locator('[data-facility-year="2025"] [data-facility-key="toilet"]').waitFor({state:'visible',timeout:15000});
     strictAssert.deepEqual(await facilities.locator('[data-facility-year]').evaluateAll(es=>es.map(e=>e.dataset.facilityYear)),tier===2?['2026','2025','2024']:['2025','2024']);
     strictAssert.equal(await facilities.locator('[data-facility-key="vice"]').count(),1,'verified vice principal badge moved to basics');
     strictAssert.equal(await facilities.locator('[data-facility-year="2025"] [data-facility-key="toilet"] .beagu-facility-state').innerText(),'O');
     strictAssert.equal(await facilities.locator('[data-facility-year="2026"] [data-facility-key="toilet"]').count(),tier===2?1:0);
     if(tier===2)strictAssert.equal(await facilities.locator('[data-facility-year="2026"] [data-facility-key="toilet"] .beagu-facility-state').innerText(),'X');
     strictAssert.ok(await facilities.locator('.beagu-facility').evaluateAll(tiles=>tiles.every(tile=>{
       const r=tile.getBoundingClientRect(),icon=tile.querySelector('.beagu-facility-icon').getBoundingClientRect(),label=tile.querySelector('.beagu-facility-label').getBoundingClientRect(),state=tile.querySelector('.beagu-facility-state')?.getBoundingClientRect();
       return r.width>0&&icon.left>=r.left-1&&icon.right<=r.right+1&&icon.bottom<=label.top+1&&(!state||label.bottom<=state.top+1)&&tile.scrollWidth<=tile.clientWidth+2;
     })),'facility illustrations and labels do not overlap or overflow');
     // v2.02.45 A안: 데스크탑 3열은 역대 설문 열을 처음부터 보여 주므로 Lv.2 추세 그림이 바로 보인다. Lv.2 전용 게이트는 그대로고, 모바일 기본 탭과 Lv.1에는 보이지 않는다.
     strictAssert.equal(await p.locator('#beaguYearGraph').isVisible(),width>=1100&&tier===2,'trend illustration stays Lv.2-only and appears where the history column is shown');
     strictAssert.equal(await p.locator('#schoolSurveySnapshot .school-survey-snapshot__track').count(),0,'selected year should not repeat the overview bar');
     strictAssert.equal(await p.locator('#reportReferenceFacts').isVisible(),true,'additional basic facts stay in one fixed section');
     strictAssert.equal(await p.locator('#reportSchoolFacts h3').count(),1,'only the official basics heading remains in the merged card');
     if(tier===2){
       await p.locator('#reportReferenceFacts .report-reference-value').filter({hasText:'도서지역'}).waitFor({state:'visible'});
       strictAssert.ok((await p.locator('#reportReferenceFacts').innerText()).includes('0%'),'verified 0% September participation remains visible');
     }else{
       strictAssert.equal(await p.locator('#reportReferenceFacts .report-reference-value').count(),4);
       strictAssert.ok((await p.locator('#reportReferenceFacts').innerText()).includes('🔒 LV.2'),'Lv1 never receives the signed reference facts');
     }
     const summary=await p.locator('#reportBasicCard').evaluate(el=>({
      heading:el.querySelector('.percentile-heading')?.textContent,
      note:el.querySelector('.report-percentile-note')?.textContent,
      beforeFacts:(()=>{const hero=document.getElementById('reportSchoolBasics'),facts=document.getElementById('reportPublicBasics2026'),reference=document.getElementById('reportReferenceFacts'),group=facts.parentElement,a=el.getBoundingClientRect(),h=hero.getBoundingClientRect(),b=group.getBoundingClientRect();
       const f=facts.getBoundingClientRect(),r=reference.getBoundingClientRect();
       const mobileOrder=getComputedStyle(group).display==='block'&&b.width>0&&b.height>0&&b.top<=f.top+1&&b.bottom>=r.bottom-1&&f.width>0&&f.height>0&&r.width>0&&r.height>0&&a.bottom<=f.top+1&&f.bottom<=r.top+1&&f.left>=-1&&f.right<=innerWidth+1&&r.left>=-1&&r.right<=innerWidth+1;
       if(hero.dataset.cardLayout==='expanded')return group.classList.contains('beagu-report-facts-card')&&reference.parentElement===group&&hero.contains(el)&&hero.contains(group)&&a.width>0&&b.width>0&&a.left>=h.left-1&&a.right<=h.right+1&&b.left>=h.left-1&&b.right<=h.right+1&&(a.bottom<=b.top+2||(innerWidth>=900&&a.right<=b.left+2))&&f.bottom<=r.top+1;
       return group.classList.contains('beagu-report-facts-card')&&reference.parentElement===group&&(innerWidth>=1100
        ?Math.abs(a.width-h.width)<=2&&h.right<=a.left+2&&Math.abs(a.top-h.top)<=2&&b.width>0&&b.top>=Math.max(a.bottom,h.bottom)-2
        :mobileOrder);})(),
      separate:!document.querySelector('#reportPublicBasics2026 .beagu-historical-mean'),
      expanded:el.closest('#reportSchoolBasics')?.dataset.cardLayout==='expanded',
      rows:[...el.querySelectorAll('.glory-year-row')].map(row=>({year:row.dataset.year,display:getComputedStyle(row).display,columns:getComputedStyle(row).gridTemplateColumns.split(' ').length,overflow:row.scrollWidth>row.clientWidth+2})),
      tracks:[...el.querySelectorAll('[role="progressbar"]')].map(track=>({height:track.getBoundingClientRect().height,width:track.getBoundingClientRect().width,fill:track.firstElementChild.getBoundingClientRect().width,value:Number(track.getAttribute('aria-valuenow'))}))
     }));
     strictAssert.equal(summary.heading,'역대 평균 배구지수 (2023~2026)');
     strictAssert.equal(summary.note,'백분위가 있는 연도만 평균합니다. 0%도 포함합니다.');
     strictAssert.ok(summary.beforeFacts&&summary.separate,'historical mean and 2026 official facts keep distinct sections');
     strictAssert.equal(summary.rows.length,tier===1?1:4);
     strictAssert.deepEqual(summary.rows.map(row=>row.year),tier===1?['2026']:['2026','2025','2024','2023'],'only authorized year rows appear');
     for(const row of summary.rows){
      const columns=summary.expanded&&row.year==='2026'?1:(tier===1?2:3);
      strictAssert.ok(row.display==='grid'&&row.columns===columns&&!row.overflow,'year row layout '+JSON.stringify({width,tier,columns,row}));
     }
     strictAssert.equal(summary.tracks.length,tier===1?1:5,'mean and authorized yearly bars are present');
     strictAssert.ok(summary.tracks.every(track=>track.height>=7&&track.width>0&&Math.abs(track.fill/track.width*100-track.value)<1),'authorized percentile bars match their numeric values');
     if(counselorLocked){
      await p.locator('#reportDockAI').click();
      strictAssert.equal(await p.locator('#schoolAiTools').getAttribute('data-locked'),String(tier!==2));
      strictAssert.equal(await p.locator('#schoolAiLocked').isVisible(),tier===1);
      strictAssert.equal(await p.locator('#schoolAiEnabled').isVisible(),tier===2);
      strictAssert.equal(await p.locator('#copyCurrentSchool').isDisabled(),tier!==2);
      if(tier===2){const shortcuts=await p.locator('.beagu-ai-shortcuts a').evaluateAll(links=>links.map(a=>({url:a.href,target:a.target,rel:a.rel,height:a.getBoundingClientRect().height})));strictAssert.deepEqual(shortcuts.map(a=>a.url),['https://chatgpt.com/','https://claude.ai/new','https://gemini.google.com/app','https://copilot.microsoft.com/']);strictAssert.ok(shortcuts.every(a=>a.target==='_blank'&&a.rel.includes('noopener')&&a.rel.includes('noreferrer')&&a.height>=44));}
     }
     // Fragment navigation must not re-run school selection or clear verified access.
     let navigationRequests=0;
     p.on('request',request=>{if(request.url().endsWith('/beagu-level-api')&&request.method()==='POST'&&request.postDataJSON()?.action==='school')navigationRequests++;});
     await p.locator('#reportDockHistory').click();
     strictAssert.equal(await p.locator('#mainContent').getAttribute('data-report-panel'),'history');
     strictAssert.equal(await p.locator('#reportHistory').isVisible(),true,'Lv'+tier+' history expands');
     strictAssert.equal(await p.locator('#reportSimilarSchools').isVisible(),true,'Lv'+tier+' history retains bottom recommendations');
     strictAssert.equal(await p.locator('.beagu-section-rail').count(),0,'yearly detail has no right contents guide');
     if(await p.locator('#reportSchoolBasics').getAttribute('data-card-layout')==='expanded'){
      strictAssert.equal(await p.locator('#beaguYearGraph').isVisible(),tier===2,'new graph retains the Lv2 gate');
      // v2.02.45 A안: 데스크탑 3열은 기본카드를 함께 보여 주고, 모바일은 ‘역대 설문’ 탭 하나만 보여 준다.
      strictAssert.equal(await p.locator('#reportBasicCard').isVisible(),width>=1100,'overview stays visible in the desktop 3 columns; A1 mobile shows the history tab only');
      const dock=p.locator('#reportActionDock');
      strictAssert.equal(await dock.locator('a:visible,button:visible').count(),width>768?9:5);
      strictAssert.ok(await dock.locator('a:visible,button:visible').evaluateAll(es=>es.every(e=>e.offsetWidth>=44&&e.offsetHeight>=44)));
     }
     // v2.02.45 A안 모바일은 ‘역대 설문’ 탭만 보이므로 한눈에 보는 학교(기본카드 열)는 데스크탑 3열에서만 함께 보인다.
     strictAssert.equal(await facilities.isVisible(),width>=1100);
     strictAssert.equal(await p.locator('#reportYearLock').isVisible(),false);
     strictAssert.match(await p.locator('#accessTag').textContent(),new RegExp('Lv\\.'+tier+' 인증된 승인 통계'),'Lv'+tier+' no auth reset');
     strictAssert.equal(await p.locator('#tier'+tier+'[aria-pressed="true"][data-locked="false"]').isVisible(),true,'Lv'+tier+' visible verified level after navigation');
     if(await p.locator('#tierSelector.beagu-rotary-track').count()){
      strictAssert.equal(await p.locator('#tier'+tier).getAttribute('data-rotary-pos'),'center','server-authorized view is centered');
      strictAssert.equal(await p.locator('#tierSelector button').count(),3,'locked and authorized access buttons retained');
     }
     const years=p.locator('#historyYears > details');
     strictAssert.deepEqual(await years.evaluateAll(nodes=>nodes.map(n=>n.dataset.year)),['2026','2025','2024','2023']);
     // v2.02.45 A안 연도 탭: 닫힌 연도는 화면에서 숨겨지므로(탭 모델) 연도 탭 버튼으로 그 연도를 연다.
     for(const y of [2025,2026]){
       const row=p.locator('#historyYears > details[data-year="'+y+'"]');
       if(!await row.evaluate(el=>el.open)){
         const yearTab=p.locator('#reportA1YearTabs button[data-a1-year="'+y+'"]');
         if(await yearTab.count())await yearTab.click();else await row.locator('summary').first().click();
       }
       await row.locator('.report-body').waitFor({state:'visible'});
       strictAssert.match(await row.locator('.eyebrow').first().innerText(),new RegExp(String(y)));
     }
     // A안 연도 탭은 한 번에 한 연도만 연다(마지막 선택 2026).
     strictAssert.equal(await p.locator('#historyYears > details[open] > .report-body').count(),1);
     strictAssert.ok(!(await p.locator('#approvedSummary-2025').textContent()).includes('교감 수'));
     for(let i=0;i<2;i++)await years.first().locator('summary').first().click();
     // A안 토글 가드(toggle 이벤트)가 활성 연도 탭을 다시 펼치므로, 이벤트 처리 뒤 상태를 확인한다.
     await p.waitForFunction(()=>{const d=document.querySelector('#historyYears > details[data-year="2026"]');return !!d&&d.open;},null,{timeout:5000}).catch(()=>{});
     strictAssert.equal(await p.locator('#historyYears > details[open] > .report-body').count(),1);
     strictAssert.equal(await p.locator('#historyYears > details[open]').getAttribute('data-year'),'2026','A1 active year tab body survives summary clicks');
     strictAssert.equal(navigationRequests,0,'section jumps do not request school data again');
     strictAssert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'authenticated detail viewport overflow');
     if(tier===1)strictAssert.equal(referenceRequests,0,'Lv1 must never request protected reference values');
     if(tier===2){
       await p.locator('#reportDockBasic').click();
       await p.locator('#tier0').click();
       strictAssert.equal(await facilities.locator('[data-facility-year], [data-facility-key="vice"]').count(),0,'downgrade removes protected icon and vice data');
       strictAssert.deepEqual(await p.locator('#reportReferenceFacts .report-reference-value').allTextContents(),['🔒 LV.2','🔒 LV.2','🔒 LV.1','🔒 LV.2'],'downgrade clears protected values');
       strictAssert.equal(await p.locator('#historyYears .report-body').count(),0,'downgrade clears protected 2026 year plot data from DOM');
       holdReference=true;
       const requested=p.waitForRequest(request=>request.url().endsWith('/beagu-level-api')&&request.method()==='POST'&&request.postDataJSON()?.includeSeptemberParticipation2023===true);
       await p.locator('#tier2').click();await requested;
       // Release a response after the viewer has switched back to Lv0.
       await p.locator('#tier0').click();
       holdReference=false;if(releaseReference)releaseReference();
       await p.waitForFunction(()=>[...document.querySelectorAll('#reportReferenceFacts .report-reference-value')].map(el=>el.textContent).join('|')==='🔒 LV.2|🔒 LV.2|🔒 LV.1|🔒 LV.2');
       strictAssert.deepEqual(await p.locator('#reportReferenceFacts .report-reference-value').allTextContents(),['🔒 LV.2','🔒 LV.2','🔒 LV.1','🔒 LV.2'],'late signed response cannot restore downgraded facts');
     }
     console.log('PASS detail navigation, multi-year disclosure and authenticated scope Lv.'+tier+' '+width+'px');
    }finally{if(releaseReference)releaseReference();await fixture.close()}
   }
   console.log('PASS detail navigation, AI entry and verified public-school access '+width+'px');
   }catch(e){record(e);console.error(e?.stack||String(e))}
   current='search interaction '+width+'px';try{
   await page.goto(origin+'/search.html',{waitUntil:'domcontentloaded'});
   const region=page.locator('#regionTab');
   if(await page.locator('#beaguRegionPersonalFeed').count()){
    const feed=page.locator('#beaguRegionPersonalFeed');await feed.waitFor({state:'visible'});
    await feed.locator('.region-scope-chip').first().waitFor({state:'visible'});
    strictAssert.deepEqual(await feed.locator('.region-scope-chip span').allTextContents(),['교육지원청','교육청',mergedDiscovery?'대한민국':'전국']);
    strictAssert.equal(await feed.locator('.region-scope-chip').first().getAttribute('aria-pressed'),'true');
    strictAssert.equal(await feed.locator('.region-feed-grid').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),width<=768?1:width<1100?2:3);
    strictAssert.ok(await feed.locator('.region-scope-chip').evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=43.5&&e.firstElementChild.getBoundingClientRect().height<=25)),'compact chips with accessible hit target');
    strictAssert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'region feed no horizontal overflow');
    await feed.locator('.region-feed-settings summary').click();await feed.locator('[data-region-legacy]').click();
   }
   assert.equal(await region.isVisible(),false);
   assert.equal(await page.locator('#regionPanel').isVisible(),true);
   assert.equal(await page.locator('#schoolPanel').isVisible(),false);
   assert.equal(await region.getAttribute('aria-selected'),'true');
   assert.equal(await page.locator('#schoolTab').getAttribute('aria-selected'),'false');
   assert.equal(await region.evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)');
   assert.equal(await region.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(36, 88, 211)');
   const prompt=page.locator('#publicSortLevelHelp');assert.equal(await prompt.isVisible(),true);assert.ok((await prompt.innerText()).includes('Lv.1 정렬 7종 · Lv.2 정렬 3종 추가 · 승진 가산점은 Lv.2부터 공개'));assert.equal(await prompt.locator('a').getAttribute('href'),'search-lv1.html');assert.equal(await page.locator('#publicSort option:disabled').count(),9);
   const publicSortOptions=await page.locator('#publicSort option').evaluateAll(options=>options.map(o=>({key:o.value,disabled:o.disabled,group:o.parentElement.label})));strictAssert.equal(publicSortOptions.length,12);
   // v2.02.28o 배치 14차: 승진 가산점 정렬은 비회원(0단계)부터 사용 가능.
   strictAssert.deepEqual(publicSortOptions.filter(o=>!o.disabled).map(o=>o.key),['address','school_name','like_count']);strictAssert.equal(publicSortOptions.some(o=>o.key==='promotion_designation'),false);strictAssert.deepEqual(publicSortOptions.filter(o=>o.disabled&&o.group.includes('LV.1')&&!['september_participation_rate','promotion_designation'].includes(o.key)).map(o=>o.key),['beagu_percentile_2026','beagu_percentile_mean','student_count','junior_teacher_ratio','male_teacher_ratio','game_points','view_count']);strictAssert.deepEqual(publicSortOptions.filter(o=>o.disabled&&(o.group.includes('LV.2')||['september_participation_rate','promotion_designation'].includes(o.key))).map(o=>o.key),['september_participation_rate','housing_price_won']);strictAssert.deepEqual(publicSortOptions.slice(publicSortOptions.findIndex(o=>o.key==='male_teacher_ratio'),publicSortOptions.findIndex(o=>o.key==='male_teacher_ratio')+3).map(o=>o.key),['male_teacher_ratio','september_participation_rate','game_points']);
   const compact=await prompt.evaluate(el=>({height:el.getBoundingClientRect().height,padding:getComputedStyle(el).paddingTop,border:getComputedStyle(el).borderTopWidth,font:parseFloat(getComputedStyle(el).fontSize)}));assert.ok(compact.height<=64&&compact.padding==='0px'&&compact.border==='0px'&&compact.font>=12,'compact upgrade '+JSON.stringify(compact));
   const layout=await page.locator('#regionPanel').evaluate(el=>({display:getComputedStyle(el).display,cols:getComputedStyle(el).gridTemplateColumns.trim().split(' ').length,width:el.clientWidth,scroll:el.scrollWidth,selectWidths:[...el.querySelectorAll(':scope > .field-group select')].map(x=>x.getBoundingClientRect().width),sticky:getComputedStyle(el).position}));
   if(width>=1100){assert.equal(layout.display,'flex','desktop region navigator is a single-column flex panel');assert.equal(layout.sticky,'sticky','desktop region navigator follows scroll');assert.ok(layout.selectWidths.every(w=>w>=Math.min(170,layout.width-60)),'search selects retain readable width');}
   else assert.equal(layout.cols,width>768?2:1,'existing responsive region selectors');
   assert.ok(layout.scroll<=layout.width+2,'regional navigator must not overflow horizontally');
   assert.equal(await page.locator('#beaguRegionReset').isVisible(),false,'redundant reset button hidden');
   assert.equal(await page.locator('#beaguRegionSelection').isVisible(),false,'redundant choose-a-province prompt hidden');
   await page.locator('#regionSelect').selectOption('');assert.equal(await page.locator('#regionSelect').inputValue(),'');assert.equal(await page.locator('#officeSelect').isDisabled(),true);assert.equal(await page.locator('#publicSort').inputValue(),'address');assert.equal(await page.locator('#publicSortDirection').innerText(),'↑');
   await page.locator('#beaguSortUpgrade').click();await page.locator('#beaguParticipationOverlay').waitFor({state:'visible'});await page.keyboard.press('Escape');await page.locator('#beaguParticipationOverlay').waitFor({state:'hidden'});
   await page.evaluate(()=>{const h=document.createElement('div');h.id='fixtureExplore';document.body.append(h);window.BeaguRegionExplore.loading(h);});assert.equal(await page.locator('#fixtureExplore .beagu-explore-skeleton').count(),3);await page.evaluate(()=>{const h=document.getElementById('fixtureExplore');window.BeaguRegionExplore.error(h,()=>{h.textContent='retried'});});await page.locator('#fixtureExplore button').click();assert.equal(await page.locator('#fixtureExplore').innerText(),'retried');
   await Promise.all([page.waitForURL(origin+'/index.html'),page.locator('.beagu-wordmark').click()]);
   assert.equal(new URL(page.url()).pathname,'/index.html','wordmark actually returns home');
   }catch(e){record(e)}
  }
  await context.close();
  console.log((robot?'robot (JavaScript disabled)':'human (interactive Chromium)')+' '+width+'px: '+casePages.length+' pages checked');
 }
 strictAssert.equal(visited,expectedVisits,'all selected page configurations attempted');
 if(failures.length)throw new Error(failures.length+' failures across '+visited+' page configurations:\n'+failures.join('\n'));
 console.log('PASS all '+visited+' page configurations and interactive auth regressions');
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
})().then(()=>{
 // Reuse the browser toolchain already installed by the existing workflow.
 if(fs.existsSync(path.join(root,'tests/rotary-picker-browser-v1.mjs')))
  require('node:child_process').execFileSync(process.execPath,['tests/rotary-picker-browser-v1.mjs'],{cwd:root,stdio:'inherit',timeout:180000});
 if(fs.existsSync(path.join(root,'tests/card-action-dock-browser-v1.cjs')))
  require('node:child_process').execFileSync(process.execPath,['tests/card-action-dock-browser-v1.cjs'],{cwd:root,stdio:'inherit',timeout:180000});
}).catch(e=>{console.error(e);process.exitCode=1});

// v2.01.44 first-screen candidate: menu destinations are index.html (볼리) and home.html (둘러보기).
