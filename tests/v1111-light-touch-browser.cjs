const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),{chromium}=require('playwright');
const {instrumentTrustedSource,replayInPage}=require('../docs/run4-ranking-preflight/replay-engine.cjs');
const {execFileSync}=require('node:child_process');
const releaseContract=require('./helpers/release-contract.cjs');
const personalSchoolFeed=releaseContract.hasFeature('personalSchoolFeed',require('../release-info.json').version);
const schoolDiscovery=releaseContract.hasFeature('schoolDiscoveryFeed',require('../release-info.json').version);
const mobileIntegrated=releaseContract.compare(require('../release-info.json').version,'v1.20.10')>=0;
const unifiedMenu=releaseContract.compare(require('../release-info.json').version,'v1.29.07.02')>=0;
const desktopCommunity=require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.29.07.04')>=0;
const surveyMenuLabel=releaseContract.hasFeature('surveyParticipationDetail',require('../release-info.json').version)?'통계':'조사 참여';
const mergedDiscovery=require('node:fs').readFileSync('home.html','utf8').includes('id="beaguUnifiedDiscovery"');
// v2.02.28l 배치 11차: 「설문참여」 메뉴가 「둘러보기」 바로 아래에 추가됐다.
const mobileVisible=['index.html','home.html','participate.html','recent-schools.html',...(mergedDiscovery?[]:['search.html']),'region-finder.html','statistics.html','games.html','challenge.html','member-card.html','store.html','survey.html','culture-reports.html','guide.html','https://www.youtube.com/@CaribeManatee/community'];
// v2.02.25: 「나의 기록」은 회원번호로 로그인한 회원에게만 보이므로 비회원 메뉴의 보이는 목록에서는 빠진다.
const mobileGuestVisible=mobileVisible.filter(x=>x!=='recent-schools.html');
const mobileHidden=[...(mergedDiscovery?['search.html']:[]),'faq.html','about.html','ai-guide.html'];
const menuNames=[...(mergedDiscovery?['기본대화','둘러보기','설문참여','나의 기록']:['기본대화','둘러보기','설문참여','학교검색','나의 기록','지역검색']),'지역찾기','지역·학교비교','플레이','챌린지','회원증','스토어',surveyMenuLabel,'리포트','안내'];
async function checkMenu(menu,toggle,width,home=false){
 // Only the home page uses the extended mobile drawer.
 const page=menu.page();
 if(width>768)return require('./helpers/desktop-menu-contract.cjs').checkDesktopMenu(page);
 if(home&&await page.locator('html[data-home-navigation="1"]').count()){
   const launcher=page.locator('#beagu-pocket-toggle'),drawer=page.locator('#beaguPocketDrawer');
   assert.equal(await toggle.isVisible(),false);assert.equal(await menu.isVisible(),false);
   const target=await launcher.boundingBox();assert.ok(target&&target.x>=0&&target.x<32&&target.width>=44&&target.height>=44,'home menu touch target');
   assert.equal(await drawer.isVisible(),false);await launcher.click();await drawer.waitFor({state:'visible'});
   assert.equal(await launcher.getAttribute('aria-expanded'),'true');
   assert.equal(await drawer.evaluate(e=>e.matches(':modal')),true);
   assert.equal((await drawer.locator('nav .beagu-subscription-section a.beagu-sub-lock').innerText()).trim(),'🔒 Lv.0');assert.equal(await drawer.locator('nav .beagu-subscription-section p').count(),0);
   assert.deepEqual(await drawer.locator('nav h3').allTextContents(),['나의 페이지','구독']);
   // v2.02.28l 배치 11차: 「설문참여」 메뉴가 「둘러보기」 바로 아래(나의 페이지 위)에 추가됐다.
   assert.deepEqual(await drawer.locator('nav a').evaluateAll(a=>a.filter(e=>!e.closest('.beagu-subscription-section')).map(e=>e.getAttribute('href'))),['index.html','home.html','participate.html','recent-schools.html','challenge.html','member-card.html','store.html','region-finder.html','statistics.html','survey.html','honor-hall.html','school-mbti.html','games.html','culture-reports.html','guide.html']);
   assert.deepEqual(await drawer.locator('nav a').evaluateAll(a=>a.filter(e=>!e.closest('.beagu-subscription-section')).map(e=>e.textContent)),['기본대화','둘러보기','설문참여','나의 기록','챌린지','회원증','스토어','지역찾기','지역·학교비교','통계','명예의 전당','학교 MBTI','플레이','리포트','안내']);
   assert.equal(await drawer.locator('[aria-current="page"]').getAttribute('data-pocket-route'),'home');
   assert.equal(await drawer.locator('nav a svg').count(),15);
   await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});assert.equal(await launcher.getAttribute('aria-expanded'),'false');assert.ok(await launcher.evaluate(e=>e===document.activeElement));
   await launcher.click();await drawer.waitFor({state:'visible'});await drawer.locator('.beagu-pocket-dismiss').click();await drawer.waitFor({state:'hidden'});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'closed home drawer has no horizontal overflow');
  return;
 }
 if(await require('./helpers/pocket-court-contract.cjs').checkPocketMenu(menu.page(),width,{active:home?'home':undefined}))return;
 const mobile=mobileIntegrated&&width<=768;
 if(mobile||unifiedMenu){
  const expected=[...mobileHidden,...(home?['methodology.html','release-policy.html']:[]),...mobileVisible];
  assert.deepEqual(await menu.locator('a').evaluateAll(a=>a.map(x=>x.getAttribute('href'))),expected);
 }else assert.equal(await menu.locator('a').count(),home?13:10);
 if(home)await toggle.waitFor({state:'visible'});
 if(await toggle.isVisible()){
  await toggle.click();await menu.waitFor({state:'visible'});
  // v2.02.25: 「나의 기록」 메뉴는 회원번호로 로그인(Lv.0부터)한 회원에게만 보인다.
  const signedIn = await menu.page().evaluate(() => document.documentElement.dataset.beaguMember === '1');
  const expectedVisible = signedIn ? mobileVisible : mobileGuestVisible;
  if(mobile||unifiedMenu){
   assert.deepEqual(await menu.locator('a:visible').evaluateAll(a=>a.map(x=>x.getAttribute('href'))),expectedVisible);
   assert.deepEqual(await menu.locator('a[data-v120-menu=card]').evaluateAll(a=>a.map(x=>x.textContent.trim())),menuNames);
   for(const href of [...mobileHidden,...(home?['methodology.html','release-policy.html']:[])])assert.equal(await menu.locator('a[href="'+href+'"]').isVisible(),false);
  }
  await pageEscape(toggle,menu);
 }else {await menu.waitFor({state:'visible'});if(unifiedMenu){assert.deepEqual(await menu.locator('a:visible').evaluateAll(a=>a.map(x=>x.getAttribute('href'))),(desktopCommunity?expectedVisible:expectedVisible.slice(0,-1)));assert.deepEqual(await menu.locator('a:visible').allTextContents(),(desktopCommunity?[...menuNames,'커뮤니티카리브해매너티 · YouTube']:menuNames));}}
}
async function pageEscape(toggle,menu){await toggle.press('Escape');await menu.waitFor({state:'hidden'});}

const origin='http://light-touch.invalid',mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'};
const fixture=Array.from({length:7},(_,i)=>({school_id:String(7003915+i),school_name:'검증초등학교 '+i,sido_standard:'부산',region:'부산',support_office:'동래교육지원청',address:'부산',visitors:12+i,growth:i,housing_price_won:123000000,student_count:200}));
(async()=>{const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});
try{require('./season-honors.cjs');require('./region-honor-v1.test.cjs');await require('./region-honor-browser-v1.cjs')(browser);
require('./dev0797-honor-explorer.test.cjs');await require('./dev0799-honor-hall-browser.cjs')(browser);
await require('./first-participation-honors-browser.cjs')(browser);
await require('./first-participation-photo-browser.cjs')(browser);
const minimal=releaseContract.hasFeature('minimalHomeAndPrivateEditorialUi',JSON.parse(await fs.readFile('release-info.json','utf8')).version);
// The retired homepage's historical behavior remains fully exercised in a local-only fixture.
// Its original markup comes from the verified predecessor, not from a weakened imitation.
const legacyHome=minimal?execFileSync('git',['show','ea5b49272cfff4afe2ba2eb9d0d4cdbd9e5179f7:index.html'],{encoding:'utf8',maxBuffer:4*1024*1024}):null;
const fixtureHome=origin+'/home.html'+(minimal?'?legacy_home_fixture=1':'');
const directReport=releaseContract.compare(JSON.parse(await fs.readFile('release-info.json','utf8')).version,'v1.18.00')>=0;
for(const [width,tier] of [[390,0],[768,1],[1440,2]]){
 const context=await browser.newContext({viewport:{width,height:900},...(tier===0?{hasTouch:true,isMobile:true}:{})});
 try{await context.addInitScript(({origin,tier})=>{if(location.origin===origin&&!sessionStorage.getItem('light-touch-fixture-initialized')){sessionStorage.setItem('light-touch-fixture-initialized','1');if(tier)localStorage.setItem('beagu-level-session-v1','a'.repeat(64));try{localStorage.setItem('beagu_first_visit_tour_v1',JSON.stringify({done:true,reason:'fixture'}));}catch(e){}}},{origin,tier});
 let sorted=false, detailRequested=false,comparisonRequested=false,detailRequests=[];let selectedSchool=null,startedSchool=null,officialFixture=false;const officialCalls=[];
 await context.route('**/*',async route=>{const u=new URL(route.request().url());const cors={'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'};
 if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('supabase-js'))return route.fulfill({contentType:'application/javascript',body:`window.supabase={createClient:()=>({from:(table)=>{let id='';const p={then:(a,b)=>Promise.resolve({data:[],count:0,error:null}).then(a,b)};for(const m of ['select','in','limit','range','order','ilike','or','gte','lte','not'])p[m]=()=>p;p.eq=(k,v)=>{if(k==='school_id')id=String(v);return p};p.maybeSingle=()=>Promise.resolve({data:table==='schools'?(${JSON.stringify(fixture)}.find(x=>x.school_id===id)||null):null,error:null});p.single=p.maybeSingle;return p},rpc:async()=>({data:[],error:null})})};`});
 if(u.hostname.endsWith('.supabase.co')){if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
 const a=route.request().postDataJSON()?.action,token=route.request().headers()['x-beagu-session'];let data={};
 if(u.pathname.endsWith('/beagu-level-api')){
 if(a==='public_home_feed_means'){
  const b=route.request().postDataJSON();
  assert.deepEqual(Object.keys(b).sort(),['action','regionIds','schoolIds']);
  assert.ok(Array.isArray(b.schoolIds)&&b.schoolIds.length<=20&&Array.isArray(b.regionIds)&&b.regionIds.length<=6&&b.schoolIds.length+b.regionIds.length>0);
  assert.equal(token,undefined,'common home means never send a session');
  assert.equal(route.request().headers()['x-beagu-level-session'],undefined);
  assert.equal(route.request().headers().authorization,undefined);
  const row=(id,schoolCount)=>({id,mean:72.5,years:[2023,2024,2025,2026],schoolCount,status:'ready'});
  return route.fulfill({status:200,headers:cors,body:JSON.stringify({schema:1,period:[2023,2026],method:'available-year-mean-then-school-mean',schools:b.schoolIds.map(id=>row(id,1)),regions:b.regionIds.map(id=>row(id,fixture.length))})});
 }
 if(['region_engagement_state','region_heart_set','region_engagement_view'].includes(a)){
  const b=route.request().postDataJSON(),ids=a==='region_engagement_state'?b.regionIds:[b.regionId],canLike=tier>=1&&!!token;
  assert.ok(ids.length>=1&&ids.length<=6);
  if(a==='region_heart_set'&&!canLike)return route.fulfill({status:403,headers:cors,body:'{"error":"LV1_REQUIRED"}'});
  return route.fulfill({status:200,headers:cors,body:JSON.stringify({day:'2026-12-15',canLike,regions:ids.map(region_id=>({region_id,likes:a==='region_heart_set'&&b.liked?1:0,views:a==='region_engagement_view'?1:0,liked:a==='region_heart_set'&&b.liked}))})});
 }
 if(a==='home_ranking_2026'){
  assert.deepEqual(route.request().postDataJSON(),{action:'home_ranking_2026'});
  assert.equal(token,undefined);
  const day='2026-11-25';
  return route.fulfill({status:200,headers:cors,body:JSON.stringify({day,rows:fixture.slice(0,2).map((v,i)=>({school_id:v.school_id,school_name:v.school_name,region:v.region,rank:i+1,percentile:99-i}))})});
 }
 if(a==='school_subscription_list')return route.fulfill({status:403,headers:cors,body:JSON.stringify({error:'PERSONAL_LEVEL_REQUIRED'})});
 if(a==='school_like_state')return route.fulfill({status:200,headers:cors,body:JSON.stringify({canLike:false,schools:route.request().postDataJSON().schoolIds.map(school_id=>({school_id,likes:0,liked:false}))})});
 if(a==='public_school_like_search'){assert.equal(token,undefined,'national like ranking is sessionless');return route.fulfill({status:200,headers:cors,body:JSON.stringify({scope:'national',sort:'like_count',direction:'desc',page:0,total:fixture.length,valid:fixture.length,schools:fixture.slice(0,20).map((v,i)=>({id:v.school_id,name:v.school_name,region:v.region,office:v.support_office,value:100-i}))})});}
 if(a==='public_school_basics_2026')return route.fulfill({status:200,headers:cors,body:JSON.stringify({official2026:{}})});
 if(a==='login')return route.fulfill({status:200,headers:cors,body:JSON.stringify({level:tier,token:'b'.repeat(64)})});
 // v2.02.28q 배치 16차: 위젯 볼리 하단 HUD가 로그인 회원의 경험치·보유 배구공을 읽는다.
 if(a==='points_summary')return route.fulfill({status:tier?200:401,headers:cors,body:JSON.stringify(tier?{ok:true,level:tier,effective_level:tier,total_points:tier>=2?200:100,earned_points:tier>=2?200:100,exp_points:tier>=2?200:100,personal_code:tier?'K7M9Q2X4T8':'',ledger:[],referral_code:null}:{error:'AUTH_REQUIRED'})});
 if(a==='verify')data={level:tier,provisional:false,expires_at:'2027-01-01T00:00:00Z'};
 else if(a==='ranked_schools'){const b=route.request().postDataJSON(),homeEmbed=new URL(route.request().frame().url()).searchParams.get('home_embed')==='1';sorted ||= b.sort==='housing_price_won';data={schools:fixture.map(({housing_price_won,...v})=>tier===2&&!homeEmbed?{...v,housing_price_won}:v),total:fixture.length};}
 else if(a==='school'){
  const b=route.request().postDataJSON(),scope=b.scope||'full';
  assert.ok(['full','latest','history'].includes(scope));
  assert.ok(b.viewLevel===undefined||b.viewLevel===tier,'fixture preserves server-verified view level');
  detailRequested=true;detailRequests.push({body:b,token});
  data={school_id:b.schoolId,level:tier,scope,
   ...(scope!=='latest'?{rows:[],schoolQuestionModes:[],schoolQuestionSelections:[],participationYears:[],historyStatus:'OK',historyErrors:{}}:{}),
   ...(scope!=='history'?{edited2026:true,editedPercentile:72.5,schoolQuestionResults2026:[],schoolGeography2026:null}:{})};
 }
 else if(a==='offices')data={offices:['동래교육지원청']};
 else if(a==='percentiles'){
  data={values:{}};
  const b=route.request().postDataJSON();
  const frameUrl=new URL(route.request().frame().url()),homeEmbed=frameUrl.searchParams.get('home_embed')==='1';
  // v2.02.28o 배치 14차: 승진 가산점 지정은 비회원 포함 전 레벨 공개 — 서버는 Lv.1에도 remoteSchoolDesignations2026을 돌려준다.
  data.remoteSchoolDesignations2026={};
  if(mergedDiscovery&&(frameUrl.pathname==='/home.html'||homeEmbed)&&b.viewLevel===2&&Array.isArray(b.housingSchoolIds)){
   assert.equal(tier,2);assert.ok(token);assert.deepEqual(b.housingSchoolIds,b.schoolIds);assert.ok(b.schoolIds.length<=(homeEmbed?20:12));assert.equal(b.includeSeptemberParticipation2023,true);
   data={...data,housingPricesStatus:'OK',housingPrices:Object.fromEntries(b.schoolIds.map(id=>[id,120000000])),remoteSchoolDesignations2026:Object.fromEntries(b.schoolIds.map(id=>[id,'벽지'])),septemberParticipationStatus:'OK',septemberParticipationRate2023:Object.fromEntries(b.schoolIds.map(id=>[id,0]))};
  }
 }
 else if(a==='similar-pattern'){
  const {schoolId,candidateIds}=route.request().postDataJSON();
  assert.equal(tier,2);assert.ok(token);
  assert.ok(Array.isArray(candidateIds)&&candidateIds.length>0&&candidateIds.length<=19);
  assert.equal(new Set(candidateIds).size,candidateIds.length);assert.ok(!candidateIds.includes(schoolId));
  data={status:'ready',level:2,year:2026,schoolId,scope:'bounded_shortlist',matches:[]};
 }
 else if(a==='claim_level2_welcome'){assert.equal(tier,2);assert.equal(route.request().postDataJSON().welcomeVersion,1);data={firstLevelUp:false};}
 // v2.02.33 핫픽스: Lv.1 이상 홈 추천피드가 승진가산점 확정 추가 자료를 서버 게이트(promotion_extended)로 받는다.
 else if(a==='promotion_extended'){assert.ok(tier>=1&&token);data={schools:{},count:0};}
 // v2.02.45(2027-01-01): Lv.1 이상 전보 급지(transfer_tiers) — 빈 결과로 응답한다.
 else if(a==='transfer_tiers'){assert.ok(tier>=1&&token);data={schools:{},count:0,regulations:{},scope_legend:{},years:[]};}
 // v2.02.37 로컬 배치 35차: Lv.1 추천피드 교감 2명 이상 학교 지도(빈 결과)
 else if(a==='vice_principals_2026')data={schools:{}};
 // v2.02.37 로컬 배치 33차: 모두의 피드 카드 꾸미기 공개 조회(공개 액션 · 빈 결과)
 else if(a==='public_feed_card_decos')data={ok:true,decos:[]};
 // v2.02.38p(로컬 배치 45차): 1일 1회 출석 체크(배구공 +5 · EXP 0) — 이미 출석한 날로 응답해 토스트 없이 지나간다.
 else if(a==='daily_attendance')data={ok:true,awarded:false,outcome:'already_attended',day:'2026-12-30',delta:0,points_per_day:5,exp:0};
 else if(a==='logout')data={ok:true};
 // v2.02.43(2027-01-01): 공용 볼리 스킨 연결이 페이지마다 적용 스킨(equipped_bolly_skin)을 확인한다 — 기본 볼리.
 else if(a==='store_summary')data={ok:true,total_points:0,earned_points:0,level:tier,equipped_item_id:null,equipped_bolly_skin:'bolly_base',items:[]};
 else if(a==='survey_comparisons'){comparisonRequested=true;const b=route.request().postDataJSON();data={year:b.year,region:b.region,items:{}};}
 else throw Error('Unexpected level API fixture action: '+a);
 if(!tier||!token)return route.fulfill({status:401,headers:cors,body:'{}'});
 }else if(u.pathname.endsWith('/run4-official')){
   assert.equal(officialFixture,true);assert.ok(token);const body=route.request().postDataJSON();officialCalls.push(body);
   if(a==='start')data={game:'teacher_run_retirement_v4',version:'4.0',session:'11111111-1111-4111-8111-111111111111',difficulty:selectedSchool.difficulty,seed:42};
   else if(a==='submit'){assert.deepEqual(Object.keys(body).sort(),['action','replay','sessionId']);data={game:'teacher_run_retirement_v4',version:'4.0',score:0,retired:false,bossCount:0};}
   else if(a==='list')data={game:'teacher_run_retirement_v4',version:'4.0',records:[{score:17626,difficulty:'easy',survivalSeconds:190,retired:true,bossCount:5}]};
   else throw Error('unexpected official action');
 }else if(u.pathname.endsWith('/arcade-leaderboard')){
   if(route.request().method()==='POST'&&a==='start'){const body=route.request().postDataJSON();startedSchool=body.school_id;assert.equal(body.game,'volleyball_25');data={session:'fixture-only-session',school:selectedSchool};}
   else if(u.searchParams.has('school_id')){const id=u.searchParams.get('school_id');data={school:selectedSchool?.school_id===id?selectedSchool:{school_id:id,school_name:'다른 검증 학교',region:'부산',eligible:false,difficulty:null}};}
   else data={top10:[],fastestTop10:[]};
 }else if(u.pathname.endsWith('/beagu-ranking-snapshot-v2')){
    const ranking=[...fixture,...Array.from({length:5},(_,i)=>({...fixture[i],school_id:String(7003922+i),school_name:'추가 검증학교 '+i}))].slice(0,10);
    data={schools:ranking.map((v,i)=>({school_id:v.school_id,school_name:v.school_name,region:v.region,is_new:i===1,...(tier&&token&&i===0?{rank_shift:2}:{})})),regions:[],window_hours:72,refresh_seconds:2700};
  }else if(u.pathname.endsWith('/beagu-school-interest-v1')&&u.searchParams.get('feed')==='today'){
    assert.equal(token,undefined,'today feed never sends a session');assert.deepEqual(route.request().postDataJSON(),{});
    data={status:'ready',asOf:'2026-11-25',window:'previous7',rows:fixture.slice(0,5).map(v=>({school_id:v.school_id,school_name:v.school_name,region:v.region}))};
  }else if(u.pathname.endsWith('/beagu-school-interest-v1'))data={rising:[...fixture,...Array.from({length:5},(_,i)=>({...fixture[i],school_id:String(7003922+i),school_name:'추가 검증학교 '+i}))].map(({housing_price_won,visitors,growth,...v})=>token?{...v,visitors,growth}:v)};
 if(u.pathname.endsWith('/beagu-notice-audience-v1'))data={level:token?tier:0,notices:[{audience:'all',body:'공통 검증 공지'},{audience:String(token?tier:0),body:'레벨 검증 공지'}]};
 return route.fulfill({status:200,headers:cors,body:JSON.stringify(data)});}
 if(u.origin!==origin)return route.abort();const p=decodeURIComponent(u.pathname).replace(/^\/+/, '');if(!p||p.includes('..'))return route.abort();
 try{
  let body=p==='home.html'&&minimal&&u.searchParams.get('legacy_home_fixture')==='1'?legacyHome:await fs.readFile(p);
  if(p==='js/run4-official-client-v1.js'&&officialFixture)body=body.toString('utf8').replace('enabled:false,endpoint:','enabled:true,endpoint:');
  if(p==='teacher-run-4-preview.html'||p==='teacher-run.html'){
   if(u.searchParams.get('replay_fixture')==='1')return route.fulfill({contentType:'text/html',body:instrumentTrustedSource(body.toString('utf8'))});
   // Fixture-only accelerated clock. Production game code is not instrumented.
   // Restore HP to isolate lifecycle integration from stochastic survival balance.
   const anchor='resize();intro();requestAnimationFrame(tick);postHeight();';
   const source=body.toString('utf8');assert.ok(source.includes(anchor));
   body=source.replace(anchor,`resize();intro();postHeight();
    window.__run4Fixture=Object.freeze({
      snapshot:()=>({state,clock,stage,life,maxLife,leave:leave.state(),boss:bosses.active(),defeated:bosses.defeated(),allies:allies.count(),score}),
      advance:target=>{for(let i=0;i<6000&&state==="playing"&&clock<target;i++){life=maxLife;update(Math.min(.04,Math.max(1e-7,target-clock)));}draw();syncLeave();return window.__run4Fixture.snapshot();},
      // Test-only legal steering: inspect nearby hazards and choose a reachable
      // target, never assign HP, invulnerability, score or actual player position.
      naturalAdvance:target=>{
       let aimAt=-1;
       for(let i=0;i<6000&&state==="playing"&&clock<target;i++){
        if(clock>=aimAt){
         aimAt=clock+.18;
         const threats=[
          ...items.filter(a=>!a.good).map(a=>({x:a.x,y:a.y,vx:0,vy:a.speed,r:a.r})),
          ...paperBullets.map(a=>({x:a.x,y:a.y,vx:a.vx,vy:a.vy,r:a.r})),
          ...bossProjectiles.filter(a=>!a.friendly).map(a=>({x:a.x,y:a.y,vx:a.vx,vy:a.vy,r:a.r})),
          ...sideStudents.map(a=>({x:a.x,y:a.y-10,vx:a.vx*(175+stage*10),vy:0,r:a.r}))
         ];
         const xs=Array.from({length:11},(_,n)=>27+(W-54)*n/10),ys=canPlayerRise()?[Math.max(76,H*.35),H*.60,H-52]:[H-52];
         let bestAim={x:player.x,y:player.y},bestUtility=-Infinity,minGap=Infinity;
         for(const a of threats)minGap=Math.min(minGap,Math.hypot(player.x-a.x,player.y-a.y)-a.r-player.r);
         for(const x of xs)for(const y of ys){
          const distance=Math.hypot(x-player.x,y-player.y);
          let utility=-distance*.025;
          for(const a of threats)for(const t of [.18,.4,.65]){
           const fraction=Math.min(1,285*profile.heroSpeed*growth.effects().speed*t/Math.max(1,distance));
           const px=player.x+(x-player.x)*fraction,py=player.y+(y-player.y)*fraction;
           const gap=Math.hypot(px-a.x-a.vx*t,py-a.y-a.vy*t)-a.r-player.r;
           if(gap<60)utility-=(60-gap)*(gap<0?4:1);
          }
          for(const a of items)if(a.good&&a.y>H*.2){const d=Math.hypot(x-a.x,y-a.y-a.speed*.35);if(d<85)utility+=(85-d)*(.25+(1-life/maxLife)*.45);}
          if(utility>bestUtility){bestUtility=utility;bestAim={x,y};}
         }
         pointerId=999;pointerX=bestAim.x;pointerY=bestAim.y;
         // Use the same available actions and cooldowns as a real player.
         const held=leave.state().held;
         if(life/maxLife<.55&&held.length&&!leave.active(clock)){
          const b=leave.use(held[held.length-1].years,clock,life,maxLife,bosses.tier.leave);
          if(b)life=b.hp; // actual legal leave healing, not a fixture HP reset
         }
         if((minGap<20||bosses.active())&&specialCooldown<=0)activateSpecial();
         if(allies.canCooperate(clock)&&(life/maxLife<.65||bosses.active()))cooperate();
         for(const p of leave.state().pending)leave.collect(p.years);
        }
        update(Math.min(.04,Math.max(1e-7,target-clock)));
       }
       draw();syncLeave();return window.__run4Fixture.snapshot();
      }
    });`);
  }
  return route.fulfill({contentType:mime[path.extname(p)]||'application/octet-stream',body})
 }catch{return route.fulfill({status:404,body:''})}});
 const page=await context.newPage();
 async function checkDirectReport(link){
  const href=await link.getAttribute('href'),target=new URL(href,origin);assert.equal(target.pathname,'/school-report.html');assert.equal(target.searchParams.get('school_id'),fixture[0].school_id);assert.equal(target.searchParams.has('level'),false);
  detailRequested=false;comparisonRequested=false;const before=detailRequests.length;
  await Promise.all([page.waitForURL(target.href),link.click()]);
  if(await page.locator('#schoolAiUnlock').count()){
   await page.waitForFunction(n=>document.getElementById('accessTag')?.textContent.startsWith('Lv.'+n+' '),tier);
   await page.waitForFunction(n=>document.getElementById('schoolAiTools')?.dataset.locked===String(n!==2),tier);
   assert.equal(await page.locator('#schoolAiLocked').evaluate(el=>el.hidden),tier===2);
   assert.equal(await page.locator('#schoolAiEnabled').evaluate(el=>el.hidden),tier!==2);
   assert.equal(await page.locator('#copyCurrentSchool').isDisabled(),tier!==2);
  }else await page.waitForFunction(n=>(document.querySelector('#schoolCopyLevel')||document.querySelector('#copyCurrentSchool'))?.textContent.startsWith('Lv.'+n+' '),tier);
  await page.waitForFunction(()=>!document.querySelector('#mainContent')?.hidden);
  await page.waitForFunction(n=>document.getElementById('accessTag')?.textContent.startsWith('Lv.'+n+' '),tier);
  for(let i=0;i<100&&!detailRequested;i++)await page.waitForTimeout(50);
  assert.equal(detailRequested,true);assert.ok(detailRequests.slice(before).some(x=>x.body.schoolId===fixture[0].school_id&&x.body.viewLevel===tier&&x.token));
  await page.waitForFunction(()=>document.querySelector('#reportBasicCard [data-year="2026"] .glory-year-value')?.textContent==='72.5%');
  assert.equal(await page.locator('#latestYearMessage').count(),0);
  assert.match(await page.locator('#reportBasicCard').innerText(),/72\.5%/,'registered latest value is rendered');
  const reads=detailRequests.slice(before);
  assert.ok(reads.some(x=>x.body.scope==='latest'),'initial result uses latest scope');
  assert.equal(reads.some(x=>!x.body.scope||x.body.scope==='full'),false,'initial result does not duplicate a full-school read');
  // v2.02.45 A안: Lv.1 이상 첫 렌더에서 가운데 ‘3기준·8분야’ 열의 2025년 분야별 지수 그림을 만들며 2025 비교자료(survey_comparisons)를 권한 있는 세션에서 미리 한 번 읽는다(요청 자체가 Lv.1 이상에서만 일어난다).
  assert.equal(comparisonRequested,true,'authorized first render loads the 2025 comparisons used by the measures column');
  // A안: 닫힌 연도는 화면에서 숨겨지므로(연도 탭) 2025년을 연도 탭으로 연다. 탭이 없으면 기존 summary 클릭.
  // A안 탭 전환은 rAF 뒤에 반영되므로, 둘 중 보이는 쪽이 나타날 때까지 기다렸다가 누른다.
  await page.locator('#reportDockHistory').click();
  await page.waitForFunction(()=>{const visible=e=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).display!=='none';return visible(document.querySelector('#reportA1YearTabs button[data-a1-year="2025"]'))||visible(document.querySelector('#historyYears [data-year="2025"] > summary'));},null,{timeout:5000});
  const historicalYearTab=page.locator('#reportA1YearTabs button[data-a1-year="2025"]');
  if(await historicalYearTab.isVisible())await historicalYearTab.click();
  else await page.locator('#historyYears [data-year="2025"] > summary').click();
  await page.waitForFunction(()=>document.querySelector('#historyYears [data-year="2025"]')?.open===true);
  assert.equal(comparisonRequested,true,'choosing a historical year keeps its comparisons loaded');
  assert.equal(await page.locator('#mainContent').isVisible(),true);
  assert.equal(await page.locator('.school-detail[data-loaded="1"]').count(),0);
 }
 
 await page.clock.setFixedTime(new Date('2026-11-25T14:59:00Z'));
 if(minimal){
  await page.goto(origin+'/home.html');
  assert.equal(await page.locator('#beaguLandingTitle').innerText(),'BAEGUINDEX');
  const restored=await page.locator('#beagu-home-notice-hotfix').count()>0;assert.equal(await page.locator('main > section').count(),personalSchoolFeed?(mergedDiscovery?1:2):(restored?3:2)+(schoolDiscovery?1:0));if(restored){await page.waitForFunction(()=>document.querySelector('#beaguHomeNoticeBody')?.textContent==='공통 검증 공지');assert.equal(await page.locator('#beaguTierNotice').getAttribute('data-level'),String(tier));assert.equal(await page.locator('#beaguTierNoticeBody').innerText(),'레벨 검증 공지');assert.equal(await page.locator('main > section:last-child.beagu-home-notice').count(),1);}
  assert.equal(await page.locator('#beaguTodaySchools,#beagu2026Ranking,.light-touch-visit,[data-stat]').count(),0);assert.equal(await page.locator('.beagu-home-notice').count(),restored?1:0);
  if(personalSchoolFeed){
   assert.equal(await page.locator('#beaguInterest,#beaguHomeNoticeBody').count(),0);
   assert.equal(await page.locator('#beaguPersonalFeed').count(),1);
   assert.equal(await page.locator('#homeSchoolSearch').isVisible(),true);
   if(mergedDiscovery){
    assert.equal(await page.locator('main > #beaguUnifiedDiscovery').count(),1);
    assert.equal(await page.locator('#beaguUnifiedCards').count(),1);
    // Compact recommendations show the common public metrics at every level.
    // The original Lv.2 housing/promotion/participation assertions move to the
    // actual protected search iframe below, whose full-card renderer is retained.
    const compact=page.locator('#beaguUnifiedCards [data-feed-card="school"][data-feed-compact="1"]').first();
    // v2.02.37: Lv.1 홈 첫 화면은 승진가산점·교감 지도를 기다리느라 시작 안내가 늦게 보인다 — 안내나 카드 중 하나가 보일 때까지 기다린다.
    await Promise.race([page.locator('#beaguFeedStart').waitFor({state:'visible',timeout:20000}),compact.waitFor({state:'visible',timeout:20000})]).catch(()=>{});
    if(await page.locator('#beaguFeedStart').isVisible()){
       assert.equal(await page.locator('#beaguFeedStart strong').textContent(),'검색을 시작하세요');
       assert.equal(await page.locator('#beaguUnifiedCards .school-card').count(),0);
       await page.evaluate(()=>{
        if(!localStorage.getItem('beagu-visitor-v1'))localStorage.setItem('beagu-visitor-v1','11111111-1111-4111-8111-111111111111');
        BeaguPersonalFeedHistory.recordRegion('부산');
        // 고정 시계(page.clock)에서는 직전 기록과 같은 시각이라 1초 중복 방지에 걸려 이벤트가 생략될 수 있다 — 기록 알림을 직접 보낸다.
        window.dispatchEvent(new Event('beagu:personal-feed-history'));
       });
      }
    // 고정 시계에서는 기록 이벤트가 한 번에 반영되지 않을 수 있다 — 준비될 때까지 기록 알림을 다시 보낸다.
    for(let attempt=0;attempt<15&&!(await compact.isVisible());attempt++){
      await page.evaluate(()=>window.dispatchEvent(new Event('beagu:personal-feed-history')));
      await page.waitForTimeout(400);
    }
    await compact.waitFor({state:'visible'});
    assert.deepEqual(await compact.locator('[data-feed-metric]').evaluateAll(a=>a.map(e=>e.dataset.feedMetric)),['student_count','teacher_total','male_teacher_ratio','second_grade_teacher_ratio']);
    await compact.locator('[data-feed-mean][data-mean-state="ready"]').waitFor();
    assert.equal(await compact.locator('.beagu-feed-mean-value').textContent(),'72.5%');
    assert.equal(await compact.locator('[data-fact-key="housing_price_won"],.beagu-promotion-meta,[data-beagu-september-participation]').count(),0);
    assert.deepEqual(await page.locator('#beaguUnifiedToolbar button').allTextContents(),['발견','학교','지역']);
    await page.locator('#beaguUnifiedToolbar [data-discovery-mode=region]').click();
    assert.equal(await page.locator('html').getAttribute('data-unified-mode'),'region');
    assert.equal(await page.locator('html').getAttribute('data-unified-school-feed'),'0');
    const searchInput=page.locator('#homeSchoolSearch'),suggestions=page.locator('#beaguUnifiedSuggestions');
    const toolbarBefore=await page.locator('#beaguUnifiedToolbar').evaluate(el=>el.getBoundingClientRect().top+scrollY);
    await searchInput.fill('대한민국');
    await suggestions.locator('button[data-scope=national]').waitFor({state:'visible'});
    const formRect=await page.locator('.beagu-home-school-search').boundingBox(),menuRect=await suggestions.boundingBox(),toolbarAfter=await page.locator('#beaguUnifiedToolbar').evaluate(el=>el.getBoundingClientRect().top+scrollY);
    assert.ok(Math.abs(formRect.x-menuRect.x)<=2&&Math.abs(formRect.width-menuRect.width)<=2,'search suggestions match search width');
    assert.equal(await page.locator('#beaguUnifiedToolbar').isVisible(),false,'clean search hides the feed toolbar');
    assert.equal(await suggestions.locator('.unified-suggestion-name').first().textContent(),'대한민국');
    assert.equal(await suggestions.locator('.unified-suggestion-type').first().textContent(),'전국');
    await searchInput.press('ArrowDown');assert.equal(await suggestions.locator('button:focus').count(),1);
    await suggestions.locator('button:focus').press('Escape');assert.equal(await suggestions.isVisible(),false);
    await searchInput.fill('대한민국');
    await page.locator('.beagu-home-school-search button[type=submit]').click();
    assert.equal(await page.locator('html').getAttribute('data-unified-school-search'),'0');
    if(await page.evaluate(()=>innerWidth>768))await page.waitForFunction(()=>document.querySelector('.beagu-landing-hero').getBoundingClientRect().height<innerHeight&&document.getElementById('beaguUnifiedHeading').getBoundingClientRect().top<innerHeight);
    await page.waitForFunction(()=>document.querySelector('#beaguUnifiedCards > [data-region-scope=national]'));
    assert.equal(await page.locator('#beaguUnifiedCards > [data-region-scope=national]').count(),1);
    assert.equal(await page.locator('#beaguUnifiedCards > [data-region-scope=national] .region-feed-card-title').textContent(),'대한민국');
    assert.equal(await page.locator('#beaguUnifiedCards > [data-region-scope=national]').evaluate(c=>getComputedStyle(c).borderTopColor),'rgb(147, 100, 215)');
    assert.equal(await page.locator('#beaguUnifiedCards > [data-region-scope=national] .region-feed-motto').count(),0);
    const nationalEngagement=page.locator('#beaguUnifiedCards > [data-region-scope=national] .region-engagement');
    await page.locator('#beaguUnifiedCards > [data-region-scope=national]').evaluate(c=>c.scrollIntoView());await page.waitForFunction(()=>document.querySelector('#beaguUnifiedCards > [data-region-scope=national] .region-engagement .school-like-count')?.textContent==='0',null,{timeout:60000});
    assert.equal(await nationalEngagement.locator('.school-view-number').textContent(),'0');
    assert.equal(await nationalEngagement.locator('button').getAttribute('data-can-like'),String(tier>=1));
    if(tier>=1){
     for(const liked of [true,false,true]){
      await nationalEngagement.locator('button').click();
      await page.waitForFunction(liked=>{
       const b=document.querySelector('#beaguUnifiedCards > [data-region-scope=national] .region-engagement button');
       return b&&!b.disabled&&b.getAttribute('aria-pressed')===String(liked);
      },liked);
      assert.equal(await nationalEngagement.locator('.school-like-count').textContent(),String(Number(liked)));
     }
    }else{
     await nationalEngagement.locator('button').evaluate(b=>b.click());
     const guide=page.locator('#beaguSchoolLikeGuide');await guide.waitFor({state:'attached',timeout:10000});
     assert.match(await guide.textContent(),/레벨 1/);assert.equal(await guide.locator('a').getAttribute('href'),'/go/survey/');
     await guide.locator('button').evaluate(b=>b.click());
    }
    await page.locator('#homeSchoolSearch').fill('강원');
    await page.locator('.beagu-home-school-search button[type=submit]').click();
    await page.waitForFunction(()=>document.querySelector('#beaguUnifiedCards > [data-region-scope=province]'));
    assert.equal(await page.locator('#beaguUnifiedCards > [data-region-scope=province]').count(),1);
    assert.equal(await page.locator('#beaguUnifiedCards > [data-region-scope=province]').evaluate(c=>getComputedStyle(c).borderTopColor),'rgb(210, 100, 105)');
    assert.equal(await page.locator('#beaguUnifiedCards > [data-region-scope=province] .region-feed-motto').count(),1);
    assert.equal(await page.locator('#homeSchoolProtected').evaluate(f=>f.hasAttribute('src')),false);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'unified home horizontal overflow');
    await page.locator('#homeSchoolSearch').fill('');
    await page.locator('#beaguUnifiedToolbar [data-discovery-mode=all]').click();
   }
  }else{
   await page.waitForFunction(()=>document.querySelectorAll('#beaguInterest li').length===10);
   assert.deepEqual(await page.locator('#beaguInterest .beagu-interest-rank').allTextContents(),Array.from({length:10},(_,i)=>String(i+1)));
  }
  assert.equal(await page.locator('main > #beaguTodaySchoolFeed').count(),schoolDiscovery&&!personalSchoolFeed?1:0);
  if(schoolDiscovery&&!personalSchoolFeed){
   const feed=page.locator('#beaguTodaySchoolFeed');
   await page.waitForFunction(()=>document.querySelectorAll('#beaguTodaySchoolFeed .discovery-list li').length===5);
   assert.equal(await feed.isVisible(),true);
   if(personalSchoolFeed)assert.match(await feed.innerText(),/교직문화 평가나 우열을 뜻하지 않습니다/);
   else assert.match(await feed.locator('.discovery-description').innerText(),/최근 7일 관심 학교/);
   assert.deepEqual(await feed.locator('a').evaluateAll(a=>a.map(x=>x.getAttribute('href'))),fixture.slice(0,5).map(x=>'school-report.html?school_id='+x.school_id));
   assert.deepEqual(await feed.locator('.discovery-identity strong').allTextContents(),fixture.slice(0,5).map(x=>x.school_name));
   assert.equal(await feed.locator('[data-visitor-id],[data-visitor-count],[data-session]').count(),0);
  }
  const menu=page.locator('#beagu-primary-nav'),toggle=page.locator('#beagu-nav-toggle');
  await checkMenu(menu,toggle,width,true);
  // Determine the expected release surface from both source pages, then wait
  // for the actual redirected authenticated page to settle before asserting.
  const assertRegionFeed=require('./helpers/region-feed-contract.cjs');
  const regionFeed=assertRegionFeed(await fs.readFile('search.html','utf8'),'search.html');
  assert.equal(assertRegionFeed(await fs.readFile('search-lv1.html','utf8'),'search-lv1.html'),regionFeed,'both regional routes use the same replacement');
  await page.goto(origin+'/search.html');
  if(tier)await page.waitForURL(url=>url.pathname==='/search-lv1.html',{waitUntil:'domcontentloaded'});
  else await page.waitForURL(url=>url.pathname==='/search.html',{waitUntil:'domcontentloaded'});
  // v2.02.28r 석담님 지시: 우측 하단 떠 있는 YouTube 버튼 제거. 헤더 「커뮤니티」 링크는 그대로.
  assert.equal(await page.locator('a.light-touch-opinion.light-touch-youtube,a[href="https://www.youtube.com/@CaribeManatee"]').count(),0,'floating YouTube button removed from regional search');
  assert.equal(await page.locator('.light-touch-opinion-panel,details.light-touch-opinion').count(),0);
  {const ytAnchors=await page.evaluate(()=>[...document.querySelectorAll('a')].filter(a=>/youtube\.com\/@CaribeManatee/.test(a.href)).map(a=>a.getAttribute('href')));assert.ok(ytAnchors.every(h=>h==='https://www.youtube.com/@CaribeManatee/community'),'remaining YouTube anchor must be only the header community link: '+JSON.stringify(ytAnchors));}
  if(regionFeed){
   await page.locator('#beaguRegionPersonalFeed').waitFor({state:'attached'});
   assert.equal(await page.locator('#beaguRegionPersonalFeed').count(),1,'the actual destination has the replacement feed');
   // v2.02.26 — 지역검색 첫 화면 최하단에도 공지사항을 둔다(#107·백로그 38). 옛 급상승 목록은 그대로 없다.
   assert.equal(await page.locator('#beaguRegionInterest').count(),0,'rising list removed');
   assert.equal(await page.locator('.beagu-home-notice[data-notice-state]').count(),1,'regional notice restored at the first-screen bottom');
   assert.equal(await page.locator('.light-touch-visit,[data-stat]').count(),0);
  }
  // Keep the actual nonregional page and real notice renderer, while isolating
  // this check from the previous page's navigation, fixed clock and requests.
  const noticePage=regionFeed?await context.newPage():page;
  const noticeReads=[];
  try{
   if(regionFeed){
    await noticePage.route('**/functions/v1/beagu-notice-audience-v1',route=>{
     const request=route.request(),headers={'access-control-allow-origin':origin,'access-control-allow-headers':'apikey,content-type,x-beagu-session,authorization','access-control-allow-methods':'POST,OPTIONS','content-type':'application/json'};
     if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
     const tok=request.headers()['x-beagu-session']||'';
     assert.deepEqual(request.postDataJSON(),{action:'public_read'});
     const level=tok==='a'.repeat(64)||tok==='b'.repeat(64)?tier:0;
     if(tok&&level===0)return route.fulfill({status:401,headers,body:'{}'});
     noticeReads.push({level,hasSession:!!tok});
     return route.fulfill({status:200,headers,body:JSON.stringify({level,notices:[{audience:'all',body:'공통 검증 공지'},{audience:String(level),body:'레벨 검증 공지'}]})});
    });
    await noticePage.bringToFront();
    await noticePage.goto(origin+'/games.html',{waitUntil:'load'});
    await noticePage.waitForFunction(n=>document.querySelector('#beaguLevelState')?.dataset.level===String(n),tier);
   }
   await noticePage.waitForFunction(n=>{
    const section=document.querySelector('.beagu-home-notice[data-notice-state]');
    return section?.dataset.noticeState==='published'&&section.querySelector('#beaguHomeNoticeBody')?.textContent==='공통 검증 공지'&&section.querySelector('#beaguTierNotice')?.dataset.level===String(n)&&section.querySelector('#beaguTierNoticeBody')?.textContent==='레벨 검증 공지';
   },tier);
   assert.equal(await noticePage.locator('.light-touch-visit,[data-stat]').count(),0);
   assert.equal(await noticePage.locator('.minimal-notice-toggle').count(),0,'no collapsed notice');
   assert.equal(await noticePage.locator('#beaguHomeNoticeBody').isVisible(),true,'common notice visible without click');
   assert.equal(await noticePage.locator('#beaguTierNotice').isVisible(),true,'authorized tier notice visible without click');
   assert.equal(await noticePage.locator('#beaguTierNotice').getAttribute('data-level'),String(tier),'only authenticated tier notice');
   assert.equal(await noticePage.locator('#beaguTierNoticeBody').innerText(),'레벨 검증 공지');
   if(regionFeed)assert.ok(noticeReads.some(r=>r.level===tier&&r.hasSession===(tier>0)),'real notice request used the expected signed fixture session');
  }catch(error){
   console.error('Notice fixture diagnostic',JSON.stringify({width,tier,regionFeed,path:new URL(noticePage.url()).pathname,reads:noticeReads,dom:await noticePage.evaluate(()=>({visibility:document.visibilityState,badge:document.querySelector('#beaguLevelState')?.dataset.level,notice:document.querySelector('.beagu-home-notice')?.dataset.noticeState,error:document.querySelector('#beaguNoticeError')?.textContent,hasSession:!!localStorage.getItem('beagu-level-session-v1')})).catch(()=>null)}));
   throw error;
  }finally{if(regionFeed){await noticePage.close();await page.bringToFront();}}
  console.log('PASS minimal public home, '+(personalSchoolFeed?'personal feed and preserved nonregional notice':'ten rising schools and relocated notice'),width,tier);
 }
 await page.goto(fixtureHome);
 await page.waitForFunction(()=>document.querySelectorAll('#beaguTodaySchools .beagu-home-school-name').length===2);
 await page.waitForFunction(()=>document.querySelector('#beaguHomeNoticeBody').textContent==='공통 검증 공지');
  // Public homepage must not render the deferred TOP10. Preserve the original
  // podium regression in a separate, offline fixture page only.
  assert.equal(await page.locator('#beagu2026Ranking').isHidden(),true);
  assert.equal(await page.locator('#beagu2026Ranking [data-ranking-list] li').count(),0);
  const rankPage=await context.newPage();
  try{
   await rankPage.route(origin+'/home.html?ranking_fixture=1',async route=>{
    const html=legacyHome??await fs.readFile('home.html','utf8');
    assert.ok(html.includes('id="beagu2026Ranking" hidden'));
    return route.fulfill({contentType:'text/html',body:html.replace('id="beagu2026Ranking" hidden','id="beagu2026Ranking"')});
   });
   await rankPage.clock.setFixedTime(new Date('2026-11-26T14:59:00Z'));
   await rankPage.goto(origin+'/home.html?ranking_fixture=1');
 await rankPage.waitForFunction(()=>document.querySelectorAll('#beagu2026Ranking [data-ranking-list] li').length===10);
 assert.equal(await rankPage.locator('#beagu2026Ranking').isVisible(),true);
 assert.deepEqual(await rankPage.locator('#beagu2026Ranking [data-ranking-list] li > strong:first-child').allTextContents(),['1','2','3','4','4','6','7','8','8','10']);
 const podium=rankPage.locator('#beagu2026Ranking [data-ranking-list] li');
 const podiumRows=await podium.evaluateAll(nodes=>nodes.map(n=>({rank:n.dataset.rank,height:n.getBoundingClientRect().height,top:n.getBoundingClientRect().top,bg:getComputedStyle(n).backgroundColor,strong:n.querySelectorAll('strong').length,href:n.querySelector('a')?.getAttribute('href')})));
 assert.deepEqual(podiumRows.map(x=>x.rank),['1','2','3','4','4','6','7','8','8','10']);
 assert.ok(podiumRows.slice(0,3).every(x=>x.height>0));
 assert.ok(podiumRows[0].top<podiumRows[1].top&&podiumRows[1].top<podiumRows[2].top);
 assert.equal(new Set(podiumRows.slice(0,3).map(x=>x.bg)).size,3);
 assert.ok(podiumRows.every(x=>x.strong===1&&x.href?.includes('school_id=')));
 assert.equal(await podium.nth(0).locator('strong').evaluate(n=>getComputedStyle(n,'::before').content),'"♛"');
  }finally{await rankPage.close();}
  assert.equal(await page.locator('#beagu2026Ranking').isHidden(),true);


 const ids=()=>page.locator('#beaguTodaySchools .beagu-home-school-name').evaluateAll(nodes=>nodes.map(n=>new URL(n.href).searchParams.get('school_id')));
 const today=await ids();assert.equal(new Set(today).size,2);
 const experienceLinks=()=>page.locator('#beaguTodaySchools .court-school-experience').evaluateAll(nodes=>nodes.map(n=>({id:new URL(n.href).searchParams.get('school_id'),path:new URL(n.href).pathname,text:n.textContent})));
 assert.deepEqual((await experienceLinks()).map(n=>n.id),today);assert.ok((await experienceLinks()).every(n=>n.path==='/teacher-volleyball.html'&&n.text==='학교체험'));
 assert.equal(await page.locator('#beaguTodaySchools .court-school-detail').count(),0);
 const detailLinks=()=>page.locator('#beaguTodaySchools .beagu-home-school-name').evaluateAll(nodes=>nodes.map(n=>({id:new URL(n.href).searchParams.get('school_id'),path:new URL(n.href).pathname,text:n.textContent})));
 assert.deepEqual((await detailLinks()).map(n=>n.id),today);assert.ok((await detailLinks()).every(n=>n.path===(tier?'/search-lv1.html':'/school-report.html')&&n.text.trim().length>0));
 const cardLayout=await page.locator('#beaguTodaySchools .beagu-home-school').evaluateAll(cards=>cards.map(card=>{const rect=s=>card.querySelector(s).getBoundingClientRect();const c=card.getBoundingClientRect(),y=rect('.beagu-home-school-year'),e=rect('.court-school-experience');return {year:card.querySelector('.beagu-home-school-year').textContent,inside:y.left>=c.left&&e.right<=c.right&&e.bottom<=c.bottom,right:e.left>=y.right,sameRow:y.top<e.bottom&&y.bottom>e.top}}));
 assert.ok(cardLayout.every(x=>x.year==='2025년 기준'&&x.inside&&x.right&&x.sameRow),JSON.stringify(cardLayout));
 assert.equal(await page.getByText('학교별 근무난이도 게임으로 확인하기',{exact:true}).count(),0);
 assert.equal(await page.getByText('새로고침마다 변경',{exact:true}).count(),0);
 if(await page.locator('#beagu-primary-nav').count()){
 const menu=page.locator('#beagu-primary-nav'),toggle=page.locator('#beagu-nav-toggle');
 await checkMenu(menu,toggle,width);
 }else{assert.equal(await page.locator('.beagu-core-nav a:visible').count(),6);}
 if(width>768)assert.equal(await page.locator('.beagu-core-nav .beagu-community-link').count(),0);
 else{
 assert.equal(await page.locator('.beagu-core-nav .beagu-community-link').getAttribute('href'),'https://www.youtube.com/@CaribeManatee/community');
 assert.equal(await page.locator('.beagu-core-nav .beagu-community-link').getAttribute('target'),'_blank');
 }
 assert.equal(await page.locator('.beagu-common-footer .light-touch-visit').count(),1);
 const layout=await page.evaluate(()=>{const box=s=>document.querySelector(s).getBoundingClientRect();return {actions:box('.beagu-home-actions').bottom,schools:box('#beaguTodaySchools').top,visits:box('.light-touch-visit').top,notice:box('.beagu-home-notice').bottom,columns:getComputedStyle(document.querySelector('.light-touch-visit>dl')).gridTemplateColumns.split(' ').length,scroll:document.documentElement.scrollWidth,width:innerWidth};});
 assert.ok(layout.actions<=layout.schools+1&&layout.notice<=layout.visits+1,JSON.stringify(layout));assert.equal(layout.columns,3);assert.ok(layout.scroll<=layout.width+1,JSON.stringify(layout));
 assert.equal(await page.locator('.minimal-notice-toggle').count(),0,'no collapsed notice');
  await page.waitForFunction(()=>document.querySelector('#beaguHomeNoticeBody')?.textContent==='공통 검증 공지');
  assert.equal(await page.locator('#beaguHomeNoticeBody').isVisible(),true,'common notice visible without click');
  assert.equal(await page.locator('#beaguTierNotice').isVisible(),true,'authorized tier notice visible without click');
  assert.equal(await page.locator('#beaguTierNotice').getAttribute('data-level'),String(tier),'only authenticated tier notice');
  assert.equal(await page.locator('#beaguTierNoticeBody').innerText(),'레벨 검증 공지');
 await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#beaguTodaySchools .beagu-home-school-name').length===2);
 const refreshed=await ids();assert.ok(refreshed.every((id,i)=>id!==today[i]),JSON.stringify({today,refreshed}));
 await page.clock.setFixedTime(new Date('2026-11-25T15:00:01Z'));
 await page.evaluate(()=>{window.dispatchEvent(new Event('pageshow'));window.dispatchEvent(new Event('beagu:level-state-updated'));});
 assert.deepEqual(await ids(),refreshed,'midnight and auth repaint do not resample');
 const again=await ids();
 await page.reload();await page.waitForFunction(()=>document.querySelectorAll('#beaguTodaySchools .beagu-home-school-name').length===2);
 const tomorrow=await ids();assert.ok(tomorrow.every((id,i)=>id!==again[i]),JSON.stringify({again,tomorrow}));
 assert.deepEqual((await experienceLinks()).map(n=>n.id),tomorrow);assert.deepEqual((await detailLinks()).map(n=>n.id),tomorrow);
 // Use the real game page and its existing school picker + Start button; all API calls are intercepted.
 const cardIndex=tier===1?1:0;
 selectedSchool={school_id:tomorrow[cardIndex],school_name:await page.locator('#beaguTodaySchools .beagu-home-school-name').nth(cardIndex).innerText(),region:'부산',eligible:true,difficulty:cardIndex?'extreme':'easy'};
 await page.locator('#beaguTodaySchools .court-school-experience').nth(cardIndex).click();
 await page.waitForFunction(s=>document.querySelector('#volley-ready-title')?.textContent===s.school_name,selectedSchool);
 assert.equal(new URL(page.url()).pathname,'/teacher-volleyball.html');assert.equal(new URL(page.url()).searchParams.get('school_id'),selectedSchool.school_id);
 assert.equal(await page.locator('#arcade-school-picker').getAttribute('data-school-id'),selectedSchool.school_id);
 assert.match(await page.locator('#volley-ready-detail').innerText(),new RegExp(selectedSchool.difficulty.toUpperCase()));
 assert.equal(await page.locator('#start').isEnabled(),true);
 await page.locator('#volley-school-choose').click();
 await page.waitForFunction(()=>document.querySelector('#start')?.textContent.includes('여기까지 기록'));
 assert.equal(startedSchool,selectedSchool.school_id);
 if(tier===0){
  assert.equal(await page.locator('#volley-joystick,#volley-spike,#volley-dash,#volley-attack').count(),0);
  assert.equal(await page.locator('.scoreboard').isVisible(),false);
  assert.equal(await page.locator('.volley-progress').isVisible(),false);
  assert.equal(await page.locator('.arcade-volley-fullscreen-hud').isVisible(),true);
  const boxes=await page.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect();return {court:r('.court').top,score:r('.arcade-volley-fullscreen-hud').top,canvas:r('#game').top}});assert.ok(boxes.score>=boxes.court&&boxes.score>=boxes.canvas,JSON.stringify(boxes));
  await page.evaluate(()=>{const canvas=document.querySelector('#game'),r=canvas.getBoundingClientRect();for(const type of ['pointerdown','pointermove','pointercancel'])canvas.dispatchEvent(new PointerEvent(type,{pointerId:32,pointerType:'touch',clientX:r.left+r.width*.25,clientY:r.top+r.height*.4,bubbles:true,cancelable:true}));});
  await page.waitForTimeout(5000);
  await page.locator('#start').click();
  await page.locator('.arcade-result-full').waitFor({state:'visible'});
  assert.match(await page.locator('.arcade-result-title').innerText(),/도전의 기록/);
  await page.waitForFunction(()=>!document.querySelector('.arcade-result-save').disabled);
  const brag=page.locator('.arcade-result-full .arcade-result-brag[href="https://indischool.com/tweets/channels/lounge"]');assert.equal(await brag.count(),1);assert.equal(await brag.getAttribute('href'),'https://indischool.com/tweets/channels/lounge');
  const links=await page.locator('.arcade-result-full .arcade-result-brag').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')));
  if(links.length>1)assert.deepEqual(links,['https://indischool.com/tweets/channels/lounge','/go/game-end/?src=game-volley','/go/?src=game-volley']);
 }
 await page.goto(origin+'/teacher-volleyball.html?school_id='+tomorrow[1-cardIndex]);
 await page.waitForFunction(()=>document.querySelector('#volley-ready-title')?.textContent==='조사 참여 필요');
 assert.equal(await page.locator('#start').isDisabled(),true);
 await page.goto(origin+(tier?'/search-lv1.html':'/search.html')+'?q='+encodeURIComponent('검증초'));
 if(personalSchoolFeed){assert.equal(await page.locator('#beaguInterest').count(),0);}else{
 await page.waitForFunction(()=>document.querySelectorAll('#beaguInterest li').length===10);
 assert.equal(await page.locator('#beaguInterest li').count(),10);assert.deepEqual(await page.locator('#beaguInterest .beagu-interest-rank').allTextContents(),Array.from({length:10},(_,i)=>String(i+1)));
 if(releaseContract.hasFeature('nationwideRankingSnapshot',require('../release-info.json').version)){
  assert.equal(await page.locator('#beaguInterest .beagu-interest-number,#beaguInterest [data-interest-updated]').count(),0);
  assert.match(await page.locator('#beaguInterest li a').first().getAttribute('href'),/^school-report\.html\?school_id=/);
  assert.ok(!(await page.locator('#beaguInterest').innerText()).includes('45분마다 갱신'));
 }
 }
 if(await page.locator('#beagu-primary-nav').count()){
 const menu=page.locator('#beagu-primary-nav'),toggle=page.locator('#beagu-nav-toggle');
 await checkMenu(menu,toggle,width);
 }else{assert.equal(await page.locator('.beagu-core-nav a:visible').count(),6);}
 if(width>768)assert.equal(await page.locator('.beagu-core-nav .beagu-community-link').count(),0);
 else{
 assert.equal(await page.locator('.beagu-core-nav .beagu-community-link').getAttribute('href'),'https://www.youtube.com/@CaribeManatee/community');
 assert.equal(await page.locator('.beagu-core-nav .beagu-community-link').getAttribute('target'),'_blank');
 }
 assert.equal(await page.locator('#beaguTodaySchools').count(),0);
 assert.equal(await page.getByText('2026 자료 공개 기준',{exact:true}).count(),0);
 if(!tier){assert.equal(await page.locator('.beagu-interest-number').count(),0);if(!personalSchoolFeed)assert.match(await page.locator('#beaguInterest li a').first().getAttribute('href'),/^school-report\.html\?school_id=/);}
 else{assert.equal(await page.locator('#searchInput').inputValue(),'검증초');await page.locator('#results .school-card').first().waitFor();assert.equal(await page.locator('#results .school-card').count(),7);
 // Use the actual results-grid content width, not the viewport or a parent that includes filters.
 const unifiedCards=require('node:fs').existsSync(require('node:path').join(__dirname,'../styles/beagu-school-card-unified-v1.css'));
 for(const w of unifiedCards?[360,390,640,768,1024,1280,1440,1600,1920,2560]:[360,390,768,1024,1440,1920]){
  await page.setViewportSize({width:w,height:900});
  const layout=await page.locator('#results').evaluate(el=>{const container=el.closest('#searchPanel')||el.closest('main');const available=container.getBoundingClientRect().width-parseFloat(getComputedStyle(container).paddingLeft)-parseFloat(getComputedStyle(container).paddingRight);const css=getComputedStyle(el),gridWidth=el.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight),gap=parseFloat(css.columnGap);const cards=[...el.querySelectorAll(':scope > .school-card')].map(c=>({width:c.getBoundingClientRect().width,scroll:c.scrollWidth,client:c.clientWidth}));return {available,gridWidth,gap,cards,columns:css.gridTemplateColumns.trim().split(/\s+/).length,scroll:document.documentElement.scrollWidth,width:innerWidth}});
  const expected=unifiedCards?(w<=640?1:Math.max(1,Math.floor((layout.gridWidth+layout.gap+.1)/(240+layout.gap)))):w>=1600?5:w>=1280?4:w>=1024?3:w>=769?2:layout.available>=600?2:1;
  assert.equal(layout.columns,expected,JSON.stringify(layout));assert.ok(layout.scroll<=layout.width+1,JSON.stringify(layout));
  if(unifiedCards){assert.ok(layout.cards.every(c=>c.width>0&&c.scroll<=c.client+2),'card overflow '+JSON.stringify(layout));if(w>=1920)assert.ok(layout.columns>=6,'wide desktop must show six or more columns '+JSON.stringify(layout));}
 }
 await page.setViewportSize({width,height:900});
 assert.equal(await page.locator('#results .school-card .court-school-experience').count(),7);
 assert.equal(await page.locator('#results .school-card .court-school-experience').first().getAttribute('href'),'teacher-run.html?school_id='+fixture[0].school_id);
  if(directReport){await checkDirectReport(page.locator('#results .school-card a.school-name-link').first());}else{await page.locator('.glory-detail-trigger').first().click();await page.waitForFunction(()=>document.querySelector('.glory-detail-trigger[aria-expanded="true"]'));await page.waitForFunction(()=>!!document.querySelector('#results .school-detail[data-loaded="1"]'));assert.equal(detailRequested,true);
 if(tier===1){await page.waitForFunction(()=>!document.querySelector('#results .school-year-details[aria-busy="true"]'));assert.equal(comparisonRequested,true);assert.equal(await page.locator('#searchPanel').isVisible(),true);}}
 await page.goto(origin+'/search-lv1.html');if(await page.locator('#beaguRegionPersonalFeed').count()){await page.locator('.region-feed-settings summary').click();await page.locator('[data-region-legacy]').waitFor({state:'visible'});await page.locator('[data-region-legacy]').click();}await page.locator('#regionPanel').waitFor({state:'visible'});assert.equal(await page.locator('#schoolPanel').isVisible(),false);await page.locator('#regionSelect').selectOption('부산');await page.locator('#results[data-search-mode="region"] .school-card').first().waitFor();assert.equal(await page.locator('#results .beagu-housing-preview').count(),0);
 assert.equal(await page.locator('#regionSort option[value="housing_price_won"]').isDisabled(),tier<2);
 assert.equal(await page.locator('#regionSort option[value="game_points"]').isDisabled(),false);
 assert.equal(await page.locator('#results .glory-fact[data-fact-key="housing_price_won"]').count(),tier===2?7:0);
 if(tier===2)assert.equal(await page.locator('#results .glory-fact[data-fact-key="housing_price_won"] .glory-fact-value').first().innerText(),'1.23억');
 await page.locator('#officeSelect').selectOption('동래교육지원청');await page.waitForTimeout(350);assert.equal(await page.locator('#searchPanel').isVisible(),true);
 if(tier===2){await page.locator('#regionSort').selectOption('housing_price_won');await page.waitForTimeout(600);assert.equal(sorted,true);assert.equal(await page.locator('#results [data-sort-key="housing_price_won"]').count(),0);}
 }
 const dims=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth}));assert.ok(dims.scroll<=dims.width+1,JSON.stringify(dims));
 if(tier){await page.locator('#beaguLevelState').click();await page.locator('#beaguParticipationLogout').click();await page.waitForURL('**/search.html');await page.waitForFunction(()=>document.querySelector('#beaguLevelState')?.dataset.level==='0');assert.equal(await page.locator('#searchPanel').count(),0);
 await page.locator('#beaguLevelState').click();await page.locator('#beaguParticipationCode').fill('FIXTURE01');await page.locator('#beaguParticipationSubmit').click();await page.waitForURL('**/search-lv1.html');await page.locator('#searchPanel').waitFor({state:'visible'});await page.goto(origin+'/home.html');await page.waitForFunction(level=>document.querySelector('#beaguLevelState')?.dataset.level===String(level),tier);await page.locator('#homeSchoolSearch').fill('검증초');await page.locator('#homeSchoolSearch').press('Enter');const embedded=page.frameLocator('#homeSchoolProtected');await embedded.locator('#results .school-card').first().waitFor({state:'visible'});if(await embedded.locator('.beagu-region-desktop-workspace').count()){assert.equal(await embedded.locator('.beagu-region-desktop-workspace').evaluate(e=>getComputedStyle(e).display),'contents','home embedded wrapper must not hide result cards');assert.equal(await embedded.locator('#regionPanel').isVisible(),false,'home embedded region controls remain hidden');}assert.equal(await embedded.locator('#results .school-card').count(),7);assert.equal(await embedded.locator('#results .school-card').first().getAttribute('data-access-level'),String(tier));assert.equal(new URL(page.url()).pathname,'/home.html');
 // Keep the full protected values and their ordered slots in the actual search
 // surface. Compact home recommendations deliberately omit these fields.
 const searchCard=embedded.locator('#results .school-card').first();
 assert.equal(await searchCard.getAttribute('data-feed-compact'),null,'search retains its full-card renderer');
 const subscribe=searchCard.locator('.school-subscribe');
 await subscribe.evaluate(b=>b.click());
 const notice=embedded.locator('#schoolSubscriptionNotice');await notice.waitFor({state:'attached',timeout:10000});
 assert.equal(await notice.textContent(),'학교 구독은 회원증(회원번호)으로 로그인하면 Lv.0부터 쓸 수 있어요. 회원번호로 로그인하거나, 회원번호가 없으면 회원번호 입력 창의 「회원번호가 없나요? Lv.0 바로 만들기」로 만들어 보세요.');
 assert.ok(Math.abs((await notice.boundingBox()).y-(await subscribe.boundingBox()).y)<2,'embedded result shows the notice at the active card');
 assert.equal(new URL(page.url()).pathname,'/home.html');
 // Full search has always kept MBTI in the action row, outside its fact grid.
 assert.equal(await searchCard.locator('.glory-actions > .glory-mbti-slot').count(),1);
 if(tier===2){
  await searchCard.locator('[data-beagu-september-participation] .glory-context-value').filter({hasText:/^0%$/}).waitFor({state:'visible'});
  // This fixture supplies no approved MBTI edition: the existing full-search
  // renderer must keep its slot empty rather than retain an unverified type.
  await searchCard.locator('.glory-actions > .glory-mbti-slot:empty').waitFor({state:'attached'});
  assert.equal(await searchCard.locator('[data-fact-key="housing_price_won"] .glory-fact-value').textContent(),'1.2억');
  assert.equal(await searchCard.locator('.beagu-promotion-meta [data-beagu-remote-designation]').textContent(),'벽지지역');
  const order=await searchCard.locator('.glory-facts').evaluate(el=>Array.from(el.children).sort((a,b)=>Number(getComputedStyle(a).order)-Number(getComputedStyle(b).order)).map(n=>n.classList.contains('glory-mbti-slot')?'mbti':n.classList.contains('glory-context')?'context':n.dataset.factKey==='junior_teacher_ratio'?'second_grade_teacher_ratio':n.dataset.factKey));
  assert.deepEqual(order,['student_count','teacher_total','second_grade_teacher_ratio','male_teacher_ratio','housing_price_won','context']);
 }else{
  assert.equal(await searchCard.locator('.glory-actions > .glory-mbti-slot').isVisible(),true);
  assert.equal(await searchCard.locator('[data-fact-key="housing_price_won"]').count(),0);
  for(const selector of ['.glory-price-locked .glory-fact-value','[data-beagu-september-participation] .glory-context-value'])assert.match(await searchCard.locator(selector).textContent(),/LV\.2/,'protected search fields remain locked at Lv.1');
  // v2.02.45(석담님 2027-01-01 22:50 지시): 승진 가산점 지정은 Lv.2부터 — Lv.0·Lv.1 에는 잠금만 보여 준다.
  assert.match(await searchCard.locator('.beagu-promotion-meta .glory-context-value').textContent(),/LV\.2/,'promotion designation is locked below Lv.2 (v2.02.45)');
 }
 if(directReport){const link=embedded.locator('#results .school-card a.school-name-link').first();assert.equal(await link.getAttribute('target'),'_top');await checkDirectReport(link);}else{await embedded.locator('.glory-detail-trigger').first().click();await embedded.locator('.school-detail[data-loaded="1"]').first().waitFor({state:'visible'});}assert.equal(await page.evaluate(()=>localStorage.getItem('beagu-level-session-v1')),'b'.repeat(64));}
 if(tier===2){
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  selectedSchool={...selectedSchool,difficulty:'easy',eligible:true};
  await page.goto(origin+'/teacher-run.html?school_id='+selectedSchool.school_id);
  await page.locator('#teacher-run-protected').waitFor({state:'visible'});
  // 2027-01-01 입장 통일: 주 시작 버튼은 별빛교직, 기존(4.0) 티쳐런은 작은 보조 링크로 시작한다.
  await page.getByRole('button',{name:'▶ 이 학교로 시작 · 별빛교직',exact:true}).waitFor();
  await page.locator('#classic-entry').waitFor();
  await page.locator('#classic-entry').click();
  await page.waitForFunction(()=>window.__run4Fixture?.snapshot().state==='playing');
  assert.equal(await page.locator('.hud').isVisible(),false);assert.equal(await page.locator('.arcade-survival-health').isVisible(),false);assert.equal(await page.locator('#run-fullscreen-health-progress').isVisible(),true);assert.equal(await page.locator('#run-fullscreen-situation').isVisible(),false);
  let result;
  let selections=0;
  for(let step=0;step<7;step++){
   result=await page.evaluate(()=>window.__run4Fixture.advance(189.99));
   if(result.state!=='between')break;
   assert.equal(result.defeated.length,selections+1,'Each growth selection follows a distinct defeated boss');
   selections++;assert.equal(await page.locator('#choices button').count(),3);
   await page.locator('#choices button').first().click();
  }
  assert.ok(selections<=5);
  assert.equal((await page.evaluate(()=>window.__run4Fixture.snapshot())).leave.pending[0].days,3);
  result=await page.evaluate(()=>window.__run4Fixture.advance(190));
  assert.equal(result.state,'over');assert.equal(result.clock,190);assert.match(await page.locator('#overlayTitle').innerText(),/정년퇴직/);
  assert.equal(await page.locator('#choices button').count(),2);assert.match(await page.locator('.arcade-result-metrics').innerText(),/보스 [0-5]\/5/);
  assert.match(await page.locator('#overlayDesc').innerText(),/62세 정년 달성/);assert.equal(await page.locator('.arcade-result-metrics span').count(),4);
  await page.waitForFunction(()=>!document.querySelector('.arcade-result-save').disabled);
  const brag=page.locator('.arcade-result-brag[href="https://indischool.com/tweets/channels/lounge"]');
  assert.equal(await brag.count(),1);assert.equal(await brag.getAttribute('href'),'https://indischool.com/tweets/channels/lounge');
  const resultLinks=await page.locator('.arcade-result-brag').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')));
  assert.equal(new URL(page.url()).pathname,'/teacher-run.html');assert.deepEqual(resultLinks,['https://indischool.com/tweets/channels/lounge','/go/game-end/?src=game-run','/go/?src=game-run']);
  await page.getByRole('button',{name:'↻ 다시 하기',exact:true}).click();
  await page.waitForFunction(()=>window.__run4Fixture.snapshot().state==='playing'&&window.__run4Fixture.snapshot().clock===0);
  assert.equal((await page.evaluate(()=>window.__run4Fixture.snapshot())).leave.used,0);
  assert.deepEqual(errors,[]);
  console.log('PASS 4.0 actual page lifecycle with fixture-only accelerated clock and restored HP (not natural-play balance)');
  const outcomes=[];
  for(const difficulty of ['easy','normal','hard','very_hard','extreme']){
   selectedSchool={...selectedSchool,difficulty};
   await page.goto(origin+'/teacher-run-4-preview.html?school_id='+selectedSchool.school_id);
   await page.locator('#teacher-run-protected').waitFor({state:'visible'});
   const start=page.locator('#classic-entry');await start.waitFor();
   await page.evaluate(()=>{let seed=20261125;Math.random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};});
   await start.click();await page.waitForFunction(()=>window.__run4Fixture?.snapshot().state==='playing');
   let run;
   for(let step=0;step<9;step++){
    run=await page.evaluate(()=>window.__run4Fixture.naturalAdvance(190));
    if(run.state==='over')break;
    assert.equal(run.state,'between',JSON.stringify({difficulty,step,state:run.state,clock:run.clock}));
    const buttons=page.locator('#choices button'),labels=await buttons.allTextContents();
    const priorities=['자기관리','생활지도','위기 대응','동료 관계','교육자의 신념','학급운영','수업 전문성','업무 능력','교직 경험','전문적 학습공동체'];
    const chosen=priorities.map(label=>labels.findIndex(x=>x.includes(label))).find(i=>i>=0);
    await buttons.nth(chosen??0).click();
   }
   assert.equal(run?.state,'over');
   assert.ok(Number.isFinite(run.score)&&run.score>=0&&run.life>=0&&run.life<=run.maxLife);
   outcomes.push({difficulty,seconds:Number(run.clock.toFixed(2)),bosses:run.defeated.length,score:run.score,retired:run.clock===190});
   console.log('RUN4_TIER_PROBE '+JSON.stringify(outcomes[outcomes.length-1]));
   await page.waitForFunction(()=>!document.querySelector('.arcade-result-save').disabled);
   const records=await page.evaluate(()=>JSON.parse(localStorage.getItem('beaguRun4LocalRecordsV1')||'[]'));
   assert.ok(records.length>0,'4.0 local results must actually persist');
   assert.ok(records.every(r=>r.game==='teacher_run_retirement_v4'&&r.version==='4.0'&&!('school_id'in r)&&!('school_name'in r)&&!('verified'in r)));
  }
  console.log('RUN4_NATURAL_BALANCE '+JSON.stringify(outcomes));
  // Run the actual game physics twice with identical input in two viewport sizes.
  selectedSchool={...selectedSchool,difficulty:'normal',eligible:true};
  const trace=[{tick:0,action:'move',x:.5,y:.85},{tick:120,action:'move',x:.25,y:.7},{tick:240,action:'release'},{tick:300,action:'stop'}];
  async function reproduce(viewport,events=trace){
   await page.setViewportSize(viewport);
   await page.goto(origin+'/teacher-run-4-preview.html?school_id='+selectedSchool.school_id+'&replay_fixture=1&recording=1');
   await page.locator('#teacher-run-protected').waitFor({state:'visible'});
   await page.getByRole('button',{name:'▶ 이 학교로 시작',exact:true}).waitFor();
   return replayInPage(page,{seed:42,difficulty:'normal',replay:events,elapsed:6});
  }
  const replayA=await reproduce({width:390,height:700});
  const replayB=await reproduce({width:1440,height:900});
  assert.deepEqual(replayA,replayB);assert.equal(replayA.victory,false);assert.equal(replayA.survivalSeconds,5);
  await assert.rejects(()=>reproduce({width:390,height:700},[{tick:0,action:'leave',choice:20},{tick:300,action:'stop'}]),/invalid_leave/);
  await assert.rejects(()=>reproduce({width:390,height:700},[{tick:0,action:'move',x:.5,y:.5,score:999999},{tick:300,action:'stop'}]),/invalid_replay/);
  // Real UI pointer/keyboard capture in the same deterministic practice mode.
  await page.goto(origin+'/teacher-run-4-preview.html?school_id='+selectedSchool.school_id+'&replay_fixture=1&recording=1');
  await page.locator('#teacher-run-protected').waitFor({state:'visible'});
  await page.getByRole('button',{name:'▶ 이 학교로 시작',exact:true}).waitFor();
  await page.evaluate(()=>window.__trustedRun4Replay.startSeed(42));
  const game=page.locator('#game');await game.scrollIntoViewIfNeeded();const rect=await game.boundingBox();
  await page.mouse.move(rect.x+rect.width*.5,rect.y+rect.height*.8);
  await page.mouse.down();await page.evaluate(()=>window.__trustedRun4Replay.stepTo(60));await page.mouse.up();
  await game.focus();await page.keyboard.down('ArrowRight');await page.evaluate(()=>window.__trustedRun4Replay.stepTo(120));await page.keyboard.up('ArrowRight');
  await page.locator('#pause').click();await page.getByRole('button',{name:'↩ 처음으로',exact:true}).click();
  await page.waitForFunction(()=>!!window.__trustedRun4Replay.envelope());
  const captured=await page.evaluate(()=>window.__trustedRun4Replay.envelope());
  assert.ok(captured.events.some(e=>e.action==='move')&&captured.events.some(e=>e.action==='keys')&&captured.events.at(-1).action==='stop');
  assert.deepEqual(await reproduce({width:1440,height:900},captured.events),captured.result);
  // Full legal-input EASY recording through all seven growth prompts, no HP resets.
  selectedSchool={...selectedSchool,difficulty:'easy'};
  await page.goto(origin+'/teacher-run-4-preview.html?school_id='+selectedSchool.school_id+'&replay_fixture=1&recording=1');
  await page.locator('#teacher-run-protected').waitFor({state:'visible'});
  await page.getByRole('button',{name:'▶ 이 학교로 시작',exact:true}).waitFor();
  await page.evaluate(()=>window.__trustedRun4Replay.startSeed(20261125));
  let full;
  for(let i=0;i<9;i++){
   full=await page.evaluate(()=>window.__trustedRun4Replay.autoAdvance());
   if(full.state==='over')break;
   assert.equal(full.state,'between');
   const buttons=page.locator('#choices button'),labels=await buttons.allTextContents();
   const preferred=['자기관리','생활지도','위기 대응','동료 관계','교육자의 신념','학급운영','수업 전문성','업무 능력','교직 경험','전문적 학습공동체'].map(label=>labels.findIndex(x=>x.includes(label))).find(i=>i>=0);
   await buttons.nth(preferred??0).click();
  }
  const fullCapture=await page.evaluate(()=>window.__trustedRun4Replay.envelope());
  assert.equal(full.state,'over');assert.ok(full.clock>0&&full.clock<=190);assert.equal(fullCapture.result.victory,full.clock===190);assert.ok(fullCapture.events.at(-1).tick<=11400);
  await page.setViewportSize({width:390,height:700});
  await page.goto(origin+'/teacher-run-4-preview.html?school_id='+selectedSchool.school_id+'&replay_fixture=1&recording=1');
  await page.locator('#teacher-run-protected').waitFor({state:'visible'});await page.getByRole('button',{name:'▶ 이 학교로 시작',exact:true}).waitFor();
  const fullReplay=await replayInPage(page,{seed:fullCapture.seed,difficulty:'easy',replay:fullCapture.events,elapsed:190});
  assert.deepEqual(fullReplay,fullCapture.result);
  console.log('PASS RUN4_FULL_REPLAY '+JSON.stringify({events:fullCapture.events.length,result:fullReplay}));
  // Actual replay engine through the server boundary (fixture auth/store only).
  const {createBoundary}=require('../docs/run4-ranking-preflight/server-boundary.cjs');
  const {createReplayVerifier}=require('../docs/run4-ranking-preflight/replay-worker.cjs');
  const vm=require('node:vm'),policyWindow={};
  vm.runInNewContext(await fs.readFile('js/teacher-run-4-records-v1.js','utf8'),{window:policyWindow});
  const policy=policyWindow.BeaguRun4Records,actorHash='a'.repeat(64);
  const sid='11111111-1111-4111-8111-111111111111';
  let serverTime=0,serverSession=null,verifiedResult=null,opened=0,closed=0;
  const verifier=createReplayVerifier({maxConcurrent:1,openTrustedPage:async difficulty=>{
   assert.equal(difficulty,'easy');opened++;
   const worker=await context.newPage();
   try{
    await worker.goto(origin+'/teacher-run-4-preview.html?school_id='+selectedSchool.school_id+'&replay_fixture=1&recording=1');
    await worker.locator('#teacher-run-protected').waitFor({state:'visible'});
    await worker.getByRole('button',{name:'▶ 이 학교로 시작',exact:true}).waitFor();
    return {page:worker,dispose:async()=>{closed++;await worker.close();}};
   }catch(e){closed++;await worker.close();throw e;}
  }});
  const boundary=createBoundary({policy,authenticate:async c=>c==='fixture-lv1'?{level:1,hash:actorHash}:null,
   resolveSchool:async id=>id===selectedSchool.school_id?{eligible:true,difficulty:'easy'}:null,
   store:{createIfBelowLimit:async session=>{if(serverSession)return false;serverSession=session;return true;},get:async id=>id===sid?serverSession:null,
    insertVerifiedOnce:async(session,result)=>{if(verifiedResult||session.id!==sid)return false;verifiedResult=result;serverSession.submitted=true;return true;}},
   replayVerifier:verifier,now:()=>serverTime,newId:()=>sid,seed:()=>fullCapture.seed});
  await assert.rejects(()=>boundary.start({credentials:'invalid',schoolId:selectedSchool.school_id}),/unauthorized/);
  const issued=await boundary.start({credentials:'fixture-lv1',schoolId:selectedSchool.school_id});assert.equal(issued.seed,fullCapture.seed);
  serverTime=190000;
  await assert.rejects(()=>boundary.submit({credentials:'fixture-lv1',sessionId:sid,replay:[{tick:0,action:'leave',choice:20},{tick:60,action:'stop'}]}),/invalid_leave/);
  assert.equal(verifiedResult,null);
  const accepted=await boundary.submit({credentials:'fixture-lv1',sessionId:sid,replay:fullCapture.events,score:999999,verified:true});
  assert.deepEqual(JSON.parse(JSON.stringify(verifiedResult)),fullCapture.result);
  assert.equal(accepted.score,fullCapture.result.score);assert.equal(accepted.retired,fullCapture.result.victory);
  await assert.rejects(()=>boundary.submit({credentials:'fixture-lv1',sessionId:sid,replay:fullCapture.events}),/session_expired/);
  assert.equal(opened,closed);assert.equal(opened,2);
  console.log('PASS RUN4_BOUNDARY_REAL_REPLAY '+JSON.stringify({score:accepted.score,retired:accepted.retired,workerOpened:opened,workerClosed:closed,store:'fixture-only'}));
  // Optional isolated workflow only. No production address or credentials can be supplied.
  if(process.env.RUN4_DISPOSABLE_POSTGRES==='1'){
   const {verifyPersistentReplay}=require('../docs/run4-ranking-preflight/persistent-replay-test.cjs');
   await verifyPersistentReplay({policy,verifier,schoolId:selectedSchool.school_id,capture:fullCapture});
   assert.equal(opened,closed);
  }


  await page.setViewportSize({width,height:900});
  console.log('PASS real game replay: deterministic five-second partial match, cross viewport, premature leave and forged fields denied '+JSON.stringify(replayA));

  // Default-disabled client: no official calls in prior fixtures.
  assert.equal(officialCalls.length,0);
  officialFixture=true;selectedSchool={...selectedSchool,difficulty:'normal'};
  await page.goto(origin+'/teacher-run-4-preview.html?school_id='+selectedSchool.school_id+'&replay_fixture=1&recording=1');
  await page.locator('#teacher-run-protected').waitFor({state:'visible'});
  await page.locator('#run4-official-mode').check();
  await page.getByRole('button',{name:'▶ 이 학교로 시작',exact:true}).click();
  await page.waitForFunction(()=>window.__trustedRun4Replay.snapshot().state==='playing');
  await page.evaluate(()=>window.__trustedRun4Replay.stepTo(120));
  await page.locator('#pause').click();await page.getByRole('button',{name:'↩ 처음으로',exact:true}).click();
  await page.waitForFunction(()=>!!window.__trustedRun4Replay.envelope());
  const officialTrace=await page.evaluate(()=>window.__trustedRun4Replay.envelope());assert.equal(officialTrace.seed,42);
  await page.waitForFunction(()=>document.querySelector('#run4-official-status').textContent.includes('공식 기록 승인'));
  assert.equal(officialCalls.filter(x=>x.action==='submit').length,1,'An explicitly opted-in official game auto-submits once');
  assert.deepEqual(officialCalls.find(x=>x.action==='submit').replay,officialTrace.events);
  await page.locator('#run4-official-outcome').selectOption('retired');await page.locator('#run4-official-refresh').click();
  await page.waitForFunction(()=>document.querySelector('#run4-official-list').textContent.includes('17,626'));
  assert.equal(officialCalls.at(-1).outcome,'retired');officialFixture=false;
  console.log('PASS RUN4_OFFICIAL_UI server seed, opted-in automatic submission, trace only, separate filtered board (intercepted API)');
  assert.deepEqual(errors,[]);
  // This is a deterministic legal-input probe, not a human play session.
  // A failed tier remains a balance blocker, rather than being counted as complete.
  assert.ok(outcomes.every(r=>r.retired),'Natural-life balance probe: '+JSON.stringify(outcomes));
 }
 console.log('PASS fixture search width='+width+' tier='+tier);
 }finally{await context.close()}
 }}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
