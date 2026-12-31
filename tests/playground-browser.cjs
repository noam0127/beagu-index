/* Real Chromium, exact candidate assets, intercepted network only. No deployed test website. */
const assert=require('node:assert/strict');
const {checkPocketMenu}=require('./helpers/pocket-court-contract.cjs');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const uiHotfix=require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.18.00')>=0;
const mobileIntegrated=require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.20.10')>=0;
const unifiedMenu=require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.29.07.02')>=0;
const desktopCommunity=require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.29.07.04')>=0;
const entryUnified=require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.29.07.08')>=0;
const touchCourt=require('./helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.29.07.05')>=0;
const surveyMenuLabel=require('./helpers/release-contract.cjs').hasFeature('surveyParticipationDetail',require('../release-info.json').version)?'통계':'조사 참여';
const mergedDiscovery=require('node:fs').readFileSync('home.html','utf8').includes('id="beaguUnifiedDiscovery"');
const origin='http://playground.invalid';
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json'};
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});
 try{
  for(const width of [320,390,768,1440]){
   for(const tier of [0,1,2,3]){
    // tier 3은 서버 verify의 expLevel 3(경험치 400 EXP → Lv.3) 응답으로 연출한다.
    const context=await browser.newContext({viewport:{width,height:900},deviceScaleFactor:1});
    try{
     await context.addInitScript(({origin,tier})=>{if(location.origin===origin&&tier)localStorage.setItem('beagu-level-session-v1','a'.repeat(64));try{localStorage.setItem('beagu_first_visit_tour_v1',JSON.stringify({done:true,reason:'fixture'}));}catch(e){}},{origin,tier});
     await context.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.pathname.endsWith('/functions/v1/beagu-level-api')&&url.hostname.endsWith('.supabase.co')){
       const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'content-type,x-beagu-session','access-control-allow-methods':'POST,OPTIONS','content-type':'application/json'};
       if(route.request().method()==='OPTIONS')return route.fulfill({status:204,headers});
       const action=route.request().postDataJSON()?.action;
       if(action==='verify'&&tier&&route.request().headers()['x-beagu-session']==='a'.repeat(64))return route.fulfill({status:200,headers,body:JSON.stringify(tier===3?{level:2,accountLevel:3,expLevel:3,provisional:false}:{level:tier,provisional:false})});
       return route.fulfill({status:401,headers,body:'{}'});
      }
      if(url.pathname.endsWith('/functions/v1/arcade-leaderboard')&&url.hostname.endsWith('.supabase.co')){
       const headers={'access-control-allow-origin':origin,'content-type':'application/json'};
       return route.fulfill({status:200,headers,body:JSON.stringify({school:{school_id:'7003915',school_name:'검증초등학교',region:'부산',eligible:true,difficulty:'normal'}})});
      }
      if(url.origin==='https://cdn.jsdelivr.net'&&url.pathname==='/npm/@supabase/supabase-js@2.58.0/dist/umd/supabase.js')return route.fulfill({contentType:mime['.js'],body:`window.supabase={createClient(){return {functions:{invoke:async(name,{body}={})=>{if(name!=='beagu-telemetry-v2')throw Error('Unexpected fixture function '+name);return {data:body?.action==='visit'?{today:12,month:34,total:56}:{ok:true},error:null};}}}}};`});
      if(url.origin!==origin)return route.abort();
      const relative=decodeURIComponent(url.pathname).replace(/^\/+/, '');
      if(!relative||relative.includes('..'))return route.abort();
      // Actual hub and all its local dependencies; target navigation is intercepted
      // as a harmless landing marker to avoid executing existing games or services.
      if(relative.endsWith('.html')&&relative!=='games.html')return route.fulfill({contentType:mime['.html'],body:'<!doctype html><title>Navigation fixture</title><p>Target reached</p><div id="picker"></div><script src="js/arcade-school-picker-v1.js"></script><script>window.picker=new ArcadeSchoolPicker("#picker");window.selected=null;picker.onChange=s=>window.selected=s;</script>'});
      try{return route.fulfill({status:200,contentType:mime[path.extname(relative)]||'application/octet-stream',body:await fs.readFile(path.join(process.cwd(),relative))})}catch{return route.fulfill({status:404,body:''})}
     });
     const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
     const ready=()=>page.waitForFunction(({level,expLevel})=>{const d=document.querySelector('#beaguLevelState')?.dataset;return !!d&&d.level===String(level)&&d.expLevel===String(expLevel)},{level:tier===3?2:tier,expLevel:tier===3?3:0});
     await page.goto(origin+'/games.html');
     await ready();
     // v2.02.31b: 자신의 레벨보다 높은 게임은 🔒 잠금·비활성, 레벨 이하는 ▶️ PLAY 활성, 학급일지는 Lv.3 전용 개발 중 비활성 카드다.
     const currentLevel=tier===3?3:tier;
     const locked={survival:currentLevel<1,bollytoss:currentLevel<2};
     assert.equal(await page.locator('article[data-game]').count(),5);
     assert.equal(await page.locator('article[data-game]:visible').count(),4);
     if(entryUnified){assert.deepEqual(await page.locator('.playground-primary:visible').allTextContents(),['▶️ PLAY',locked.survival?'🔒 Lv.1 필요':'▶️ PLAY',locked.bollytoss?'🔒 Lv.2 필요':'▶️ PLAY']);assert.deepEqual(await page.locator('.playground-secondary:visible').allTextContents(),['🏆 명예의 전당','🏆 명예의 전당','🏆 명예의 전당']);assert.equal(await page.locator('[data-game="volleyball"] .playground-multiplayer').innerText(),'다른 사람과 대결');assert.equal(await page.locator('[data-game="survival"] .playground-multiplayer').count(),0);}
     for(const [game,req,route] of [['volleyball',0,touchCourt?'teacher-volleyball-duel.html':'teacher-volleyball.html'],['survival',1,'teacher-run.html'],['bollytoss',2,'teacher-bolly-toss.html']]){
      const card=page.locator('[data-game="'+game+'"]'),isLocked=req>currentLevel;
      assert.equal(await card.locator('.playground-primary').getAttribute('aria-disabled'),isLocked?'true':null,'lock aria-disabled '+game);
      assert.equal(await card.locator('.playground-primary').getAttribute('href'),route,'lock href '+game);
      assert.equal(await card.locator('.playground-lock-hint').count(),isLocked?1:0,'lock hint '+game);
      assert.equal(await card.locator('.playground-lock-icon').count(),isLocked?1:0,'lock icon '+game);
     }
     assert.equal(await page.locator('article[data-game="diary"]').count(),0);
     assert.equal(await page.locator('article[data-status="coming-soon"] a,article[data-status="coming-soon"] button:not([disabled])').count(),0);
     {const diary=page.locator('[data-game="classdiary"]');assert.equal(await diary.locator('.playground-level.level3').innerText(),'Lv.3 이상');assert.equal(await diary.locator('button').isDisabled(),true);assert.equal(await diary.locator('a').count(),0);assert.match(await diary.innerText(),/나의 학급일지[\s\S]*개발 중 · 입장 불가/);}
     if(width>768)await require('./helpers/desktop-menu-contract.cjs').checkDesktopMenu(page);
     else if(await checkPocketMenu(page,width,{active:'play',resize:width===390&&tier===0})){/* new mobile navigation exercised by the shared contract */}
     else if(await page.locator('#beagu-primary-nav').count()){
       const menu=page.locator('#beagu-primary-nav'),toggle=page.locator('#beagu-nav-toggle');
       const links=['home.html','search.html','statistics.html','culture-reports.html','faq.html','challenge.html','games.html','about.html','ai-guide.html','https://www.youtube.com/@CaribeManatee/community'];
       const mobile=mobileIntegrated&&width<=768;
       const mobileVisible=['index.html',links[0],...(mergedDiscovery?[]:[links[1]]),links[2],links[6],links[5],'survey.html',links[3],'guide.html',links[9]];
       const menuNames=[...(mergedDiscovery?['기본대화','둘러보기','나의 기록']:['기본대화','둘러보기','학교검색','나의 기록','지역검색']),'비교','플레이','챌린지',surveyMenuLabel,'리포트','안내'];
       const hiddenLinks=[...(mergedDiscovery?[links[1]]:[]),links[4],links[7],links[8]];
       assert.deepEqual(await menu.locator('a').evaluateAll(a=>a.map(e=>e.getAttribute('href'))),(mobile||unifiedMenu)?[...hiddenLinks,...mobileVisible]:uiHotfix?[links[0],links[2],links[6],links[5],links[9],links[1],links[3],links[4],links[7],links[8]]:links);
       if(await toggle.isVisible()){await menu.waitFor({state:'hidden'});await toggle.click();await menu.waitFor({state:'visible'});if(mobile){assert.deepEqual(await menu.locator('a:visible').evaluateAll(a=>a.map(e=>e.getAttribute('href'))),mobileVisible);assert.deepEqual(await menu.locator('a[data-v120-menu=card]').evaluateAll(a=>a.map(e=>e.textContent.trim())),menuNames);for(const href of hiddenLinks)assert.equal(await menu.locator('a[href="'+href+'"]').isVisible(),false);}if(uiHotfix){assert.equal(await menu.locator('a[href="games.html"]').isVisible(),true);assert.equal(await menu.locator('a[href="games.html"]').innerText(),'게임');}await page.keyboard.press('Escape');await menu.waitFor({state:'hidden'});}
       else {await menu.waitFor({state:'visible'});if(unifiedMenu){assert.deepEqual(await menu.locator('a:visible').evaluateAll(a=>a.map(e=>e.getAttribute('href'))),(desktopCommunity?mobileVisible:mobileVisible.slice(0,-1)));assert.deepEqual(await menu.locator('a:visible').allTextContents(),(desktopCommunity?[...menuNames,'커뮤니티카리브해매너티 · YouTube']:menuNames));}}
     }else{if(await page.locator('.beagu-drawer-toggle').count()){assert.equal(await page.locator('.beagu-core-nav a:visible').count(),0);await page.locator('.beagu-drawer-toggle').click();const menu=page.locator('#beagu-site-drawer');await menu.waitFor({state:'visible'});for(const href of ['index.html','search.html','statistics.html','games.html','challenge.html','culture-reports.html','faq.html'])assert.equal(await menu.locator('a[href="'+href+'"]').count(),1);assert.equal(await menu.locator('a[href="https://www.youtube.com/@CaribeManatee/community"]').getAttribute('target'),'_blank');await page.keyboard.press('Escape');await menu.waitFor({state:'hidden'});}else{assert.equal(await page.locator('.beagu-core-nav a:visible').count(),6);}}
 if(width>768)assert.equal(await page.locator('.beagu-core-nav .beagu-community-link').count(),0);
 else{
 assert.equal(await page.locator('.beagu-core-nav .beagu-community-link').getAttribute('href'),'https://www.youtube.com/@CaribeManatee/community');
 assert.equal(await page.locator('.beagu-core-nav .beagu-community-link').getAttribute('target'),'_blank');
 }
     const dims=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,columns:getComputedStyle(document.querySelector('.playground-grid')).gridTemplateColumns.split(' ').length}));
     assert.ok(dims.scroll<=dims.width+1,'horizontal overflow '+JSON.stringify(dims));assert.equal(dims.columns,width<=600?1:2);
     await page.locator('#beaguLevelState').click();
     await page.locator('#beaguParticipationOverlay').waitFor({state:'visible'});
     assert.equal(await page.locator('#beaguParticipationTitle').innerText(),(tier===2||tier===3)?'회원번호 인증 정보':'회원번호 입력');
     await page.keyboard.press('Escape');
     await page.locator('#beaguParticipationOverlay').waitFor({state:'hidden'});
     for(const [game,route,history,minTier] of [['volleyball',touchCourt?'teacher-volleyball-duel.html':'teacher-volleyball.html','volleyball_25',0],['survival','teacher-run.html','teacher_run_retirement',1]]){
      const card=page.locator('[data-game="'+game+'"]');
      if(tier<minTier)await card.locator('.playground-primary').click({force:true});else await card.locator('.playground-primary').click();assert.equal(new URL(page.url()).pathname,tier>=minTier?'/'+route:'/games.html');
      await page.goto(origin+'/games.html');await ready();
      await page.locator('[data-game="'+game+'"] .playground-secondary').click();assert.equal(new URL(page.url()).searchParams.get('game'),history);
      await page.goto(origin+'/games.html');await ready();
     }
     if(tier<2)await page.locator('[data-game="bollytoss"] .playground-primary').click({force:true});else await page.locator('[data-game="bollytoss"] .playground-primary').click();assert.equal(new URL(page.url()).pathname,tier>=2?'/teacher-bolly-toss.html':'/games.html');
     await page.goto(origin+'/games.html');await ready();
     await page.goto(origin+'/games.html?school_id=7003915');
     await ready();
     await page.waitForFunction(()=>document.querySelector('#courtExperienceSchool').textContent==='선택 학교 · 검증초등학교');
     for(const game of ['volleyball',...(tier>=1?['survival']:[])]){
      const card=page.locator('[data-game="'+game+'"]');
      await card.locator('.playground-primary').click();assert.equal(new URL(page.url()).searchParams.get('school_id'),'7003915');
      await page.waitForFunction(()=>window.selected?.school_id==='7003915');
      assert.equal(await page.locator('#picker').getAttribute('data-school-id'),'7003915');
      await page.goto(origin+'/games.html?school_id=7003915');await ready();
     }
     await page.goto(origin+'/games.html?school_id=invalid');await ready();
     assert.equal(await page.locator('#courtExperienceSchool').isVisible(),false);
     assert.equal(new URL(await page.locator('[data-game="volleyball"] .playground-primary').getAttribute('href'),origin).searchParams.has('school_id'),false);
     assert.deepEqual(errors,[]);console.log('PASS viewport='+width+' tier='+tier);
    }finally{await context.close()}
   }
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
