/* Real Chromium, four human/robot x desktop/mobile cases. All network except local fixtures is blocked. */
'use strict';
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),strictAssert=require('node:assert/strict');
const failures=[];let current='startup';let visited=0;
function record(e){const message=current+': '+(e?.message||String(e));failures.push(message);console.error('FAIL '+message);}
const assert=Object.fromEntries(['equal','deepEqual','ok'].map(k=>[k,(...args)=>{try{strictAssert[k](...args)}catch(e){record(e)}}]));
const root=path.resolve(__dirname,'..');
const pages=['index.html','search.html','statistics.html','games.html','challenge.html','school-report.html','faq.html','culture-reports.html','search-lv1.html','levels.html','survey.html','release-policy.html','about.html','ai-guide.html','research.html','methodology.html','school-culture.html','teacher-transfer.html','work-environment.html','democratic-culture.html','arcade-history.html'];
const links=['index.html','search.html','statistics.html','culture-reports.html','faq.html','challenge.html','games.html','about.html','ai-guide.html','https://www.youtube.com/@CaribeManatee/community'];
const labels=['홈','지역검색','학교비교','교직문화 리포트','Q&A','챌린지','플레이','안내','AI 활용','커뮤니티'];
const server=http.createServer((req,res)=>{
 const file=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}
 const ext=path.extname(file);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'})[ext]||'application/octet-stream');
 fs.createReadStream(file).pipe(res);
});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 for(const robot of [false,true])for(const width of [1280,375]){
  const context=await browser.newContext({viewport:{width,height:900},javaScriptEnabled:!robot});
  await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  const page=await context.newPage();
  for(const file of pages){
   current=(robot?'robot':'human')+' '+width+'px '+file;visited++;
   try{
   await page.goto(origin+'/'+file,{waitUntil:'domcontentloaded'});
   const nav=page.locator('#beagu-primary-nav');
   assert.equal(await nav.count(),1,file+' single semantic nav');
   assert.deepEqual(await nav.locator('a').evaluateAll(a=>a.map(x=>x.getAttribute('href'))),links,file+' static routes');
   assert.deepEqual(await nav.locator('a').evaluateAll(a=>a.map(x=>x.textContent.trim())),labels,file+' labels match');
   assert.ok(await nav.locator('[aria-current="page"]').count()<=1,file+' current page');
   // v1.15.06: computed style on all public pages in both rendering modes.
   const comfort=await page.evaluate(()=>{
    const body=getComputedStyle(document.body),main=document.querySelector('body > main, body > .survey-shell > main');
    const heading=main?.querySelector('h1');
    return {title:heading?parseFloat(getComputedStyle(heading).fontSize):null,
      line:heading?parseFloat(getComputedStyle(heading).lineHeight):null,
      h1Count:main?.querySelectorAll('h1').length||0,
      summaries:[...document.querySelectorAll('.beagu-inline-disclosure>summary')].filter(el=>el.getClientRects().length).map(el=>getComputedStyle(el).listStyleType),
      radius:body.getPropertyValue('--beagu-comfort-card-radius').trim(),
      button:body.getPropertyValue('--beagu-comfort-button-radius').trim(),
      mainWidth:main?(getComputedStyle(main).maxWidth.endsWith('%')?parseFloat(getComputedStyle(main).maxWidth)/100*main.parentElement.clientWidth:parseFloat(getComputedStyle(main).maxWidth)):null,
      inputFonts:[...document.querySelectorAll('.beagu-board-search,.search-box,.region-select,.beagu-search-sort select,.compare-search-field input')].filter(el=>el.getClientRects().length).map(el=>parseFloat(getComputedStyle(el).fontSize))};
   });
   assert.equal(comfort.h1Count,1,file+' one semantic H1 in main');
   for(const type of comfort.summaries)assert.ok(['disclosure-closed','disclosure-open','none'].includes(type),file+' disclosure marker '+type);
   assert.equal(comfort.radius,'12px',file+' card token');
   assert.equal(comfort.button,'8px',file+' button token');
   assert.ok(comfort.mainWidth>0&&comfort.mainWidth<=1200,file+' bounded main '+comfort.mainWidth);
   if(comfort.title!==null){assert.ok(comfort.title>=28&&comfort.title<=32,file+' title size '+comfort.title);assert.ok(comfort.line>=comfort.title*1.3,file+' readable heading line height');}
   for(const size of comfort.inputFonts)assert.ok(size>=16,file+' readable form control '+size);
   if(robot){
    assert.equal(await page.locator('#beagu-nav-toggle,#beaguParticipationOverlay,.beagu-release-panel').count(),0,file+' no generated UI');
    await nav.waitFor({state:'visible'});
   }else{
    const toggle=page.locator('#beagu-nav-toggle');
    await toggle.waitFor({state:width<=768?'visible':'hidden'});
    if(width<=768){
     await nav.waitFor({state:'hidden'});
     // Actual interaction on every page with the shared navigation.
     // The header may be under the automatic challenge-entry modal: close that first.
     const overlay=page.locator('#beaguParticipationOverlay');
     if(await overlay.isVisible())await page.keyboard.press('Escape');
     await toggle.click();
     await nav.waitFor({state:'visible'});
     assert.equal(await toggle.getAttribute('aria-expanded'),'true');
     await page.keyboard.press('Escape');
     await nav.waitFor({state:'hidden'});
     assert.equal(await toggle.evaluate(el=>el===document.activeElement),true,file+' Escape restores focus');
     // Dedicated interaction coverage on the home page, without changing its static links.
     if(file==='index.html'){
      await toggle.click();await nav.waitFor({state:'visible'});
      await page.locator('main h1').click();await nav.waitFor({state:'hidden'});
      await toggle.click();await nav.waitFor({state:'visible'});
      await nav.locator('a').first().focus();
      await page.setViewportSize({width:1280,height:900});await toggle.waitFor({state:'hidden'});await nav.waitFor({state:'visible'});
      await page.setViewportSize({width,height:900});await toggle.waitFor({state:'visible'});await nav.waitFor({state:'hidden'});
      assert.equal(await toggle.evaluate(el=>el===document.activeElement),true,'rotation restores focus when nav collapses');
     }
    }else await nav.waitFor({state:'visible'});
    assert.equal(await page.locator('.beagu-header-code').count(),0,file+' no duplicate inline form');
    assert.equal(await page.locator('.beagu-release-panel').count(),0,file+' no debug panel');
   }
   }catch(e){record(e)}
  }
  if(!robot){
   for(const file of ['index.html','search.html','statistics.html']){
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
   current='search interaction '+width+'px';try{
   await page.goto(origin+'/search.html',{waitUntil:'domcontentloaded'});
   const region=page.locator('#regionTab');
   assert.equal(await region.isVisible(),false);
   assert.equal(await page.locator('#regionPanel').isVisible(),true);
   assert.equal(await page.locator('#schoolPanel').isVisible(),false);
   assert.equal(await region.getAttribute('aria-selected'),'true');
   assert.equal(await page.locator('#schoolTab').getAttribute('aria-selected'),'false');
   assert.equal(await region.evaluate(el=>getComputedStyle(el).color),'rgb(255, 255, 255)');
   assert.equal(await region.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(36, 88, 211)');
   }catch(e){record(e)}
  }
  await context.close();
  console.log((robot?'robot (JavaScript disabled)':'human (interactive Chromium)')+' '+width+'px: '+pages.length+' pages checked');
 }
 strictAssert.equal(visited,84,'all page configurations attempted');
 if(failures.length)throw new Error(failures.length+' failures across '+visited+' page configurations:\n'+failures.join('\n'));
 console.log('PASS all '+visited+' page configurations and interactive auth regressions');
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
