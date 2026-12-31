import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium,webkit} from 'playwright';
import desktopMenu from './helpers/desktop-menu-contract.cjs';
// Existing browser CI toolchain only. All requests are intercepted; no live data.
const read=p=>fs.readFileSync(p,'utf8');
const mergedDiscovery=read('home.html').includes('id="beaguUnifiedDiscovery"');
const files=new Set(['school-mbti.html','styles/beagu-communication-court-v11406.css','styles/beagu-harmonious-court-v11500.css','styles/beagu-level-state-v1.css','styles/beagu-mbti-guide-v12311.css','js/beagu-mbti-guide-v12311.js','js/mbti-evidence-page-v12801.mjs','js/mbti-evidence-controller-v12801.mjs','js/mbti-evidence-view-v12801.mjs']);
const pageSource=read('js/mbti-evidence-page-v12801.mjs');
assert.equal(pageSource.split('const ENABLE_REVIEW_VIEW=true;').length,2);
const sample={status:'ready',level:2,edition:'2026:1001:30',asOf:'2026-01-01',source:'registered_2026_edited_sheet',classifiedSchools:30,types:{ISFP:{schools:15,satisfaction:{schools:12,mean:4},retention:null,features:[{questionId:'Q01',row:-1,question:'가상 문항',choice:'그렇다',kind:'school_weighted_choice_rate',schools:12,mean:60,overall:50}]}}};
for(const engine of [chromium,webkit]){
 const browser=await engine.launch({headless:true,...(engine===chromium&&process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});
 try{
  for(const width of [390,1280]){
   const page=await browser.newPage({viewport:{width,height:844},colorScheme:'dark'});
   await page.clock.install();
   await page.addInitScript(({sample})=>{
    localStorage.setItem('beagu-ui-theme-v1','dark');
    localStorage.setItem('beagu-level-session-v1','a'.repeat(64));
    try{localStorage.setItem('beagu_first_visit_tour_v1',JSON.stringify({done:true,reason:'fixture'}));}catch(e){}
    window.fixtureCalls=0;window.fixtureLevel=2;
    window.BeaguVerifyLevelSession=async()=>Response.json({level:window.fixtureLevel,provisional:false});
    window.fetch=async(url,opts)=>{
     if(String(url).endsWith('/functions/v1/beagu-school-culture-v1')&&JSON.parse(opts.body).action==='aggregate'){
      window.fixtureCalls++;return Response.json(sample);
     }
     throw Error('network disabled');
    };
   },{sample});
   await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='http://fixture.invalid')return route.abort();
    const path=url.pathname.slice(1);
    if(path==='js/beagu-level-state-v1.js')return route.fulfill({contentType:'application/javascript',body:"const b=document.getElementById('beaguLevelState');b.dataset.level='2';b.dataset.provisional='false';"});
    if(path==='js/beagu-communication-court-v11406.js')return route.fulfill({contentType:'application/javascript',body:read(path)});
    if(path==='assets/baegu-mbti-teachers-v1290602.webp')return route.fulfill({contentType:'image/webp',body:fs.readFileSync(path)});
    if(!files.has(path))return route.abort();
    const body=read(path);
    return route.fulfill({contentType:path.endsWith('.html')?'text/html; charset=utf-8':path.endsWith('.css')?'text/css; charset=utf-8':'application/javascript; charset=utf-8',body});
   });
   const errors=[];page.on('pageerror',e=>errors.push(String(e)));await page.goto('http://fixture.invalid/school-mbti.html#ISFP');
   assert.equal(await page.locator('.mbti-grid details[id]').count(),16,JSON.stringify(errors));
   assert.equal(await page.locator('.mbti-grid summary svg image').count(),16);
   assert.equal(await page.locator('.beagu-unified-brand.beagu-wordmark').count(),1);
   assert.equal(await page.locator('.beagu-unified-brand .beagu-unified-name').textContent(),'BAEGUINDEX');
   assert.equal(await page.locator('.mbti-brand-mark svg').count(),0);
   assert.equal(await page.locator('.mbti-action-link').count(),0);
   assert.equal(await page.locator('.mbti-tagline').count(),16);
   assert.equal(await page.locator('#mbtiEvidenceRefresh').count(),0);
   const sprite=await page.evaluate(async()=>{const img=new Image();img.src='assets/baegu-mbti-teachers-v1290602.webp';await img.decode();return [img.naturalWidth,img.naturalHeight]});
   assert.deepEqual(sprite,[1024,704]);
   assert.deepEqual(await page.locator('.mbti-grid details').evaluateAll(cards=>cards.map(c=>c.id)),["INTJ","INTP","ENTJ","ENTP","INFJ","INFP","ENFJ","ENFP","ISTJ","ISFJ","ESTJ","ESFJ","ISTP","ISFP","ESTP","ESFP"]);
   assert.equal(await page.locator('#beaguThemeMode,.beagu-theme-setting').count(),0);
   assert.equal(await page.locator('html').getAttribute('data-beagu-theme'),'light');
   assert.equal(await page.locator('html').getAttribute('data-beagu-theme-preference'),'light');
   if(width>768)await desktopMenu.checkDesktopMenu(page);
   else{
   await page.locator('#beagu-nav-toggle').click();assert.equal(await page.locator('#beagu-nav-toggle').getAttribute('aria-expanded'),'true');
   assert.deepEqual(await page.locator('#beagu-primary-nav a:visible').evaluateAll(a=>a.map(x=>x.getAttribute('href'))),['index.html','home.html','participate.html','recent-schools.html',...(mergedDiscovery?[]:['search.html']),'region-finder.html','statistics.html','games.html','challenge.html','member-card.html','store.html','survey.html','culture-reports.html','guide.html','https://www.youtube.com/@CaribeManatee/community']);
   assert.deepEqual(await page.locator('#beagu-primary-nav a[data-v120-menu=card]').allTextContents(),[...(mergedDiscovery?['기본대화','둘러보기','설문참여','나의 기록']:['기본대화','둘러보기','설문참여','학교검색','나의 기록','지역검색']),'지역찾기','지역·학교비교','플레이','챌린지','회원증','스토어','통계','리포트','안내']);
   await page.locator('#beagu-nav-toggle').click();
   }
   assert.equal(await page.locator('.mbti-match-tags span').count(),48);
   assert.equal(await page.locator('.mbti-grid details[id] summary strong').count(),16);
   assert.deepEqual(errors,[]);
   await page.locator('#mbtiBrowseAll').waitFor({state:'visible'});
   assert.equal(await page.locator('.mbti-grid details').count(),16);
   await page.waitForFunction(()=>document.getElementById('ISFP').open);
   await page.waitForFunction(()=>document.querySelector('#ISFP .mbti-kpis dd')?.textContent==='15개교');
   assert.deepEqual(await page.locator('#ISFP .mbti-kpis dd').allTextContents(),['15개교','50.0%','4.00 / 5','—']);
   assert.equal(await page.locator('.mbti-stat-lock').count(),0);
   assert.match(await page.locator('#ISTJ .mbti-evidence .mbti-note').first().textContent(),/자료 부족/);
   assert.match(await page.locator('#ISFP [data-mbti-live]').last().innerText(),/가상 문항/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   // Fresh data is shared across all 16 cards without another read.
   const freshCalls=await page.evaluate(()=>window.fixtureCalls);
   await page.locator('#mbtiBrowseAll').click();
   await page.locator('#INTP summary').click();
   await page.locator('#mbtiBrowseAll').waitFor({state:'visible'});
   await page.waitForTimeout(100);
   assert.equal(await page.evaluate(()=>window.fixtureCalls),freshCalls);
   // Expiry clears protected values; it never polls or extends their lifetime.
   await page.clock.fastForward(300001);
   assert.deepEqual(await page.locator('#ISFP .mbti-kpis dd').allTextContents(),['—','—','—','—']);
   assert.equal(await page.evaluate(()=>window.fixtureCalls),freshCalls);
   // One deliberate reopening requests a fresh authorized aggregate.
   await page.locator('#mbtiBrowseAll').click();
   await page.locator('#ISFP summary').click();
   await page.waitForFunction(()=>document.querySelector('#ISFP .mbti-kpis dd')?.textContent==='15개교');
   assert.equal(await page.evaluate(()=>window.fixtureCalls),freshCalls+1);
   await page.evaluate(()=>{window.fixtureLevel=1;document.getElementById('beaguLevelState').dataset.level='1';window.dispatchEvent(new CustomEvent('beagu:level-state-updated',{detail:{level:1}}));});
   assert.deepEqual(await page.locator('.mbti-stat-lock').allTextContents(),Array(64).fill('🔒 LV.2'));
   assert.equal(await page.locator('.mbti-stat-lock[aria-label="LV.2 전용 잠금"]').count(),64);
   assert.equal(await page.getByText('레벨 2부터 열람할 수 있습니다.',{exact:true}).count(),0);
   assert.equal(await page.locator('[data-mbti-live]').count(),0);
   await page.evaluate(()=>{window.fixtureLevel=0;document.getElementById('beaguLevelState').dataset.level='0';window.dispatchEvent(new CustomEvent('beagu:level-state-updated',{detail:{level:0}}));});
   assert.deepEqual(await page.locator('.mbti-stat-lock').allTextContents(),Array(64).fill('🔒 LV.2'));
   assert.equal(await page.locator('[data-mbti-live]').count(),0);
   assert.equal(await page.getByText('레벨 2부터 열람할 수 있습니다.',{exact:true}).count(),0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   const before=await page.evaluate(()=>window.fixtureCalls);
   await page.locator('#mbtiBrowseAll').click();
   assert.equal(await page.locator('.mbti-grid details[open]').count(),0);
   assert.equal(await page.locator('.mbti-grid details:visible').count(),16);
   assert.equal(await page.evaluate(()=>location.hash),'');
   await page.locator('#INTP summary').click();
   await page.waitForFunction(()=>document.getElementById('INTP').open);
   // Native details toggle is delivered asynchronously; wait for the rendered control.
   await page.locator('#mbtiBrowseAll').waitFor({state:'visible'});
   assert.equal(await page.locator('.mbti-grid details[open]').count(),1);
   assert.equal(await page.locator('#mbtiBrowseAll').isVisible(),true);
   await page.waitForTimeout(100);
   assert.equal(await page.evaluate(()=>window.fixtureCalls),before);
   await page.close();
  }
 }finally{await browser.close();}
}
console.log('PASS R13 MBTI actual page Chromium/WebKit 390/1280, authenticated projection, no polling, expiry recovery and downgrade');
