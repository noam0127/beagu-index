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
 for(const robot of [false,true])for(const width of (robot?[1280,375]:[1280,320,360,375,390,430,768])){
  const context=await browser.newContext({viewport:{width,height:900},javaScriptEnabled:!robot});
  await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  const page=await context.newPage();
  for(const file of pages){
   current=(robot?'robot':'human')+' '+width+'px '+file;visited++;
   try{
   await page.goto(origin+'/'+file,{waitUntil:'domcontentloaded'});
   const nav=page.locator('#beagu-primary-nav');
   assert.equal(await nav.count(),1,file+' single semantic nav');
   const wordmark=page.locator('.beagu-unified-brand.beagu-wordmark');
   assert.equal(await wordmark.count(),1,file+' one wordmark');
   assert.equal(await wordmark.innerText(),'BAEGUINDEX',file+' English wordmark');
   assert.equal(await wordmark.getAttribute('href'),'index.html',file+' home link');
   assert.ok((await wordmark.getAttribute('aria-label')).includes('배구지수'),file+' Korean accessible label');
   const brandBounds=await wordmark.evaluate(a=>{const b=a.getBoundingClientRect(),s=a.querySelector('.beagu-unified-name').getBoundingClientRect();return {left:b.left,right:b.right,height:b.height,textLeft:s.left,textRight:s.right};});
   assert.ok(brandBounds.left>=-1&&brandBounds.right<=width+1&&brandBounds.height>=44&&brandBounds.textLeft>=brandBounds.left-1&&brandBounds.textRight<=brandBounds.right+1,file+' readable wordmark '+JSON.stringify(brandBounds));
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
     const geometry=await page.evaluate(()=>{
      const header=document.querySelector('.beagu-unified-header'),brand=header.querySelector('.beagu-unified-brand'),toggle=header.querySelector('#beagu-nav-toggle'),badge=header.querySelector('#beaguLevelState');
      const rect=e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height,width:r.width,center:r.top+r.height/2}};
      return {header:rect(header),brand:rect(brand),toggle:rect(toggle),badge:badge?rect(badge):null,viewport:innerWidth,scroll:document.documentElement.scrollWidth,icon:getComputedStyle(toggle,'::before').content,order:badge?!!(badge.compareDocumentPosition(toggle)&Node.DOCUMENT_POSITION_FOLLOWING):true};
     });
     assert.ok(geometry.header.height>=44&&geometry.header.height<=66,file+' compact header '+JSON.stringify(geometry));
     assert.ok(Math.abs(geometry.brand.center-geometry.toggle.center)<=2,file+' brand/menu on one row');
     assert.ok(geometry.toggle.width>=44&&geometry.toggle.height>=44,file+' 44px menu tap target');
     assert.ok(geometry.brand.left>=0&&geometry.toggle.right<=width+1&&geometry.brand.right<=geometry.toggle.left,file+' controls within viewport');
     assert.equal(geometry.icon,'""',file+' menu icon');
     if(geometry.badge){assert.ok(Math.abs(geometry.badge.center-geometry.toggle.center)<=2&&geometry.badge.height>=44&&geometry.badge.width>=44,file+' level on one row');assert.ok(geometry.brand.right<=geometry.badge.left&&geometry.badge.right<=geometry.toggle.left,file+' no overlapping header controls');assert.ok(geometry.order,file+' level before menu in keyboard order');}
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
   current='school detail '+width+'px';try{
   await page.goto(origin+'/school-report.html?demo=1',{waitUntil:'domcontentloaded'});
   await page.locator('#mainContent').waitFor({state:'visible'});
   const jumps=page.locator('#reportDetailJumps');
   assert.equal(await jumps.locator('a').count(),3);
   assert.deepEqual(await jumps.locator('a').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),['#reportSchoolBasics','#reportHistory','#reportSurvey']);
   const layout=await jumps.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,heights:[...el.querySelectorAll('a')].map(a=>a.getBoundingClientRect().height)}));assert.ok(layout.scroll<=layout.width+2&&layout.heights.every(h=>h>=44),'detail navigation geometry');
   await jumps.getByRole('link',{name:'연도별 기록'}).click();assert.equal(new URL(page.url()).hash,'#reportHistory');
   const tabs=page.locator('#yearGrid [role="tab"]');assert.equal(await tabs.count(),4);assert.equal(await page.locator('#yearGrid [aria-selected="true"]').count(),1);
   await tabs.first().click();await page.keyboard.press('ArrowRight');assert.equal(await tabs.nth(1).getAttribute('aria-selected'),'true');assert.equal(await tabs.nth(1).evaluate(el=>el===document.activeElement),true);
   assert.equal(await page.locator('#schoolAiQuestions').getAttribute('open'),'');assert.equal(await page.locator('#copyCurrentSchool').isVisible(),true);assert.equal(await page.locator('#schoolAiQuestions button[data-ai-question]').count(),4);
   assert.equal(await page.locator('#sections .question-row').count(),0,'demo Lv0 no protected questions');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'school detail viewport overflow');
   console.log('PASS detail navigation, keyboard year selection, AI entry and demo access '+width+'px');
   }catch(e){record(e)}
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
   const prompt=page.locator('#publicSortLevelHelp');assert.equal(await prompt.isVisible(),true);assert.ok((await prompt.innerText()).includes('Lv.1 정렬 6종 추가'));assert.equal(await prompt.locator('a').getAttribute('href'),'search-lv1.html');assert.equal(await page.locator('#publicSort option:disabled').count(),6);
   const compact=await prompt.evaluate(el=>({height:el.getBoundingClientRect().height,padding:getComputedStyle(el).paddingTop,border:getComputedStyle(el).borderTopWidth,font:parseFloat(getComputedStyle(el).fontSize)}));assert.ok(compact.height<=64&&compact.padding==='0px'&&compact.border==='0px'&&compact.font>=12,'compact upgrade '+JSON.stringify(compact));
   const layout=await page.locator('#regionPanel').evaluate(el=>({cols:getComputedStyle(el).gridTemplateColumns.split(' ').length,width:el.clientWidth,scroll:el.scrollWidth}));assert.equal(layout.cols,width>768?2:1);assert.ok(layout.scroll<=layout.width+2);
   await page.locator('#beaguRegionReset').click();assert.equal(await page.locator('#regionSelect').inputValue(),'');assert.equal(await page.locator('#officeSelect').isDisabled(),true);assert.equal(await page.locator('#publicSort').inputValue(),'school_name');assert.equal(await page.locator('#publicSortDirection').innerText(),'↑');assert.equal(await page.locator('#beaguRegionSelection').innerText(),'시·도를 선택해 주세요.');
   await page.locator('#beaguSortUpgrade').click();await page.locator('#beaguParticipationOverlay').waitFor({state:'visible'});await page.keyboard.press('Escape');await page.locator('#beaguParticipationOverlay').waitFor({state:'hidden'});
   await page.evaluate(()=>{const h=document.createElement('div');h.id='fixtureExplore';document.body.append(h);window.BeaguRegionExplore.loading(h);});assert.equal(await page.locator('#fixtureExplore .beagu-explore-skeleton').count(),3);await page.evaluate(()=>{const h=document.getElementById('fixtureExplore');window.BeaguRegionExplore.error(h,()=>{h.textContent='retried'});});await page.locator('#fixtureExplore button').click();assert.equal(await page.locator('#fixtureExplore').innerText(),'retried');
   await Promise.all([page.waitForURL(origin+'/index.html'),page.locator('.beagu-wordmark').click()]);
   assert.equal(new URL(page.url()).pathname,'/index.html','wordmark actually returns home');
   }catch(e){record(e)}
  }
  await context.close();
  console.log((robot?'robot (JavaScript disabled)':'human (interactive Chromium)')+' '+width+'px: '+pages.length+' pages checked');
 }
 strictAssert.equal(visited,189,'all page configurations attempted');
 if(failures.length)throw new Error(failures.length+' failures across '+visited+' page configurations:\n'+failures.join('\n'));
 console.log('PASS all '+visited+' page configurations and interactive auth regressions');
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1});
