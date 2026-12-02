'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const origin='http://127.0.0.1:8128';
const originText='초등학교에서는 근무 중 직장 스포츠 활동으로 배구를 즐기고, 지역별 대회도 열리는 독특한 문화가 있습니다. 이러한 초등학교 교직문화의 특징을 상징하는 이름으로 배구지수를 선택했습니다.';
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 await fs.mkdir('artifacts/landing',{recursive:true});
 try{
  for(const width of [320,390,768,1365]){
   for(const colorScheme of ['light','dark']){
    const ctx=await browser.newContext({viewport:{width,height:900},colorScheme,serviceWorkers:'block',deviceScaleFactor:1});
    await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
    const page=await ctx.newPage();
    const failed=[];page.on('response',r=>{if(r.url().includes('/assets/fonts/pretendard/')&&r.status()>=400)failed.push(r.url())});
    await page.goto(origin+'/index.html',{waitUntil:'domcontentloaded'});
    const hero=page.locator('.beagu-landing-hero');
    await hero.waitFor({state:'visible'});
    const compact=await hero.locator('.beagu-home-quicklinks').count()>0;
    assert.equal(await hero.locator('h1').innerText(),compact?'나에게 맞는 학교를 찾으세요.':'전보를 앞두고 어느 학교로 가야 할지 고민하고 있으신가요?');
    const fonts=await page.evaluate(async()=>{const faces=await Promise.all([400,600,700].map(w=>document.fonts.load(w+' 20px Pretendard','선생님 학교')));return faces.map(f=>f.some(x=>x.status==='loaded'))});
    assert.deepEqual(fonts,[true,true,true]);assert.deepEqual(failed,[]);
    const metrics=await page.evaluate(compact=>{
     const selectors=compact?['#beaguLandingTitle','.beagu-home-quicklinks a:nth-child(1)','.beagu-home-quicklinks a:nth-child(2)','.beagu-home-quicklinks a:nth-child(3)','.beagu-home-quicklinks a:nth-child(4)']:['#beaguLandingTitle','.beagu-landing-lead','.beagu-landing-description','.beagu-landing-primary','#beaguQ50Title','.beagu-q50-question','.beagu-name-origin summary'];
     return selectors.map(selector=>{const el=document.querySelector(selector),s=getComputedStyle(el),b=el.getBoundingClientRect();return {selector,size:parseFloat(s.fontSize),family:s.fontFamily,x:b.x,right:b.right,scroll:el.scrollWidth,client:el.clientWidth,height:b.height}});
    },compact);
    for(const m of metrics){assert(m.x>=-1&&m.right<=width+1,JSON.stringify(m));assert(m.scroll<=m.client+2,JSON.stringify(m));assert(m.family.includes('Pretendard'),JSON.stringify(m))}
    assert(metrics[0].size>=26);if(compact){for(const m of metrics.slice(1))assert(m.height>=44&&m.size>=14,JSON.stringify(m));assert.deepEqual(await hero.locator('.beagu-home-quicklinks a').evaluateAll(a=>a.map(x=>x.getAttribute('href'))),['search.html','statistics.html','culture-reports.html','faq.html']);assert.equal(await page.locator('.beagu-q50-bars li').count(),0);assert.equal(await page.locator('.beagu-survey-purpose').count(),0);}else{assert(metrics[1].size>=15);assert(metrics[2].size>=15);assert(metrics[3].size>=20);assert(metrics[3].height>=48);assert.equal(await page.locator('.beagu-q50-bars li').count(),11);}
    // v1.14.04: validate the new explanation links and enlarged purpose heading
    if (!compact && await page.locator('#beagu-home-reading-v11404').count()) {
      const purpose=page.locator('.beagu-q50-purpose h3');
      assert.equal(await purpose.innerText(),'그래서 배구지수가 필요합니다.');
      const reading=await page.evaluate(()=>{
        const p=document.querySelector('.beagu-q50-purpose h3');
        const cards=[...document.querySelectorAll('.beagu-explain-card')];
        const measure=e=>{const b=e.getBoundingClientRect(),s=getComputedStyle(e);return {left:b.left,right:b.right,width:b.width,height:b.height,scroll:e.scrollWidth,client:e.clientWidth,size:parseFloat(s.fontSize)}};
        return {purpose:measure(p),cards:cards.map(e=>({href:e.getAttribute('href'),title:e.querySelector('strong')?.textContent,description:e.querySelector('span:not(.beagu-card-arrow)')?.textContent,...measure(e)}))};
      });
      assert(reading.purpose.size>=29,JSON.stringify(reading.purpose));
      assert.equal(reading.cards.length,16);
      for(const m of [reading.purpose,...reading.cards]){
        assert(m.left>=-1&&m.right<=width+1,JSON.stringify(m));
        assert(m.scroll<=m.client+2,JSON.stringify(m));
      }
      for(const m of reading.cards){assert(m.href&&m.title&&m.description&&m.height>=44,JSON.stringify(m));}
      const destinations=['search.html','statistics.html','games.html','challenge.html','about.html','school-culture.html','teacher-transfer.html','teacher-transfer.html','work-environment.html','democratic-culture.html','research.html','methodology.html','faq.html','ai-guide.html'];
      assert.deepEqual(reading.cards.filter(c=>!c.href.startsWith('https://')).map(c=>c.href).sort(),destinations.sort());
      const keyboardCard=page.locator('.beagu-explain-card[href="about.html"]');
      await keyboardCard.focus();
      await Promise.all([page.waitForURL(origin+'/about.html'),keyboardCard.press('Enter')]);
      await page.goto(origin+'/index.html',{waitUntil:'domcontentloaded'});
      console.log('PASS v1.14.04 reading cards',width,colorScheme,JSON.stringify(reading));
    }

    if(compact){await page.goto(origin+'/about.html');assert.equal(await page.getByText(originText,{exact:true}).count(),1);await page.goto(origin+'/index.html');}else{const faq=page.locator('.beagu-name-origin');assert.equal(await faq.getAttribute('open'),null);await faq.locator('summary').click();assert.equal(await faq.locator('p').innerText(),originText);assert.equal(await faq.locator('p').count(),1);await faq.locator('summary').click();}
    for(const selector of ['#beaguLevelState','[data-beagu-xp]','[data-cumulative="responses"]','#beaguTodaySchools','#beagu2026Ranking','[data-stat="today"]','.survey-access-link'])assert.equal(await page.locator(selector).count(),1,selector);
    const footer=await page.locator('.beagu-common-footer').evaluate(el=>{const b=el.getBoundingClientRect();return {left:b.left,right:b.right,columns:getComputedStyle(el.querySelector('dl')).gridTemplateColumns.split(' ').length,noticeBeforeVisits:el.querySelector('.beagu-home-notice').getBoundingClientRect().bottom<=el.querySelector('.light-touch-visit').getBoundingClientRect().top+1}});assert(footer.left>=-1&&footer.right<=width+1&&footer.columns===3&&footer.noticeBeforeVisits,JSON.stringify(footer));
    await page.screenshot({path:'artifacts/landing/'+width+'-'+colorScheme+'.png',fullPage:true,animations:'disabled'});
    const cta=hero.locator('a.beagu-landing-primary');assert.equal(await cta.getAttribute('href'),'search.html');
    await Promise.all([page.waitForURL(origin+'/search.html'),cta.click()]);
    if(compact&&width===390){assert.equal(await page.locator('#regionPanel').isVisible(),true);assert.equal(await page.locator('#schoolPanel').isVisible(),false);await page.goto(origin+'/index.html');const input=page.locator('#homeSchoolSearch');await input.fill('서울개원초등학교');await input.press('Enter');await page.locator('#homeSchoolCards .school-card').first().waitFor({state:'visible'});assert.equal(new URL(page.url()).pathname,'/index.html');assert.match(await page.locator('#homeSchoolResultCount').innerText(),/검색 결과/);assert.match(await page.locator('#homeSchoolCards .view-button').first().getAttribute('href'),/^school-report\.html\?school_id=/);}
    await ctx.close();console.log('PASS',width,colorScheme,JSON.stringify(metrics));
   }
  }

  // Static presentation across the remaining pages: no application scripts or
  // external traffic. Authentication and dynamic state use the separate E2E suite.
  const pages=[
   ['search.html','#searchTitle'],
   ['search-lv1.html','#searchTitle'],
   ['statistics.html','#headingTitle'],
   ['school-report.html','.page-heading h1'],
   ['challenge.html','#challengeAccessTitle'],
   ['games.html','#playground-title'],
   ['levels.html','.beagu-level-guide-hero h1']
  ];
  for(const width of [320,390,768,1365]){
   for(const colorScheme of ['light','dark']){
    const ctx=await browser.newContext({viewport:{width,height:900},colorScheme,javaScriptEnabled:false,serviceWorkers:'block'});
    await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
    const page=await ctx.newPage();
    for(const [path,heading] of pages){
     await page.goto(origin+'/'+path,{waitUntil:'load'});
     const result=await page.evaluate(async heading=>{
      const h=document.querySelector(heading),nav=document.querySelector('.beagu-unified-nav.beagu-core-nav');
      const style=document.querySelector('link[href*="beagu-public-typography-v11208.css"]');
      const fonts=await document.fonts.load('700 20px Pretendard','선생님 학교');
      const hs=h?getComputedStyle(h):null;
      return {linked:!!style?.sheet,fonts:fonts.some(f=>f.status==='loaded'),family:getComputedStyle(document.body).fontFamily,heading:!!h,headingSize:hs?parseFloat(hs.fontSize):0,nav:nav?[...nav.querySelectorAll('a')].filter(a=>a.getClientRects().length).map(a=>{const b=a.getBoundingClientRect();return {left:b.left,right:b.right,height:b.height}}):[]};
     },heading);
     assert(result.linked&&result.fonts&&result.family.includes('Pretendard')&&result.heading,JSON.stringify({path,width,colorScheme,result}));
     if(path!=='challenge.html')assert(result.headingSize>=28,JSON.stringify({path,result}));
     for(const n of result.nav)assert(n.left>=-1&&n.right<=width+1&&n.height>=36,JSON.stringify({path,width,n}));
     await page.screenshot({path:'artifacts/landing/'+path.replace('.html','')+'-'+width+'-'+colorScheme+'.png',fullPage:false,animations:'disabled'});
     console.log('PASS static public page',path,width,colorScheme,JSON.stringify(result));
    }
    if (width===320||width===1365) {
      for(const path of ['about.html','school-culture.html','teacher-transfer.html','work-environment.html','democratic-culture.html','research.html','methodology.html','faq.html','ai-guide.html']){
        await page.goto(origin+'/'+path,{waitUntil:'load'});
        const info=await page.evaluate(()=>({h1:!!document.querySelector('h1'),width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
        assert(info.h1&&info.scroll<=info.width+2,JSON.stringify({path,width,colorScheme,info}));
        console.log('PASS public guide layout',path,width,colorScheme,JSON.stringify(info));
      }
    }
    await ctx.close();
   }
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
