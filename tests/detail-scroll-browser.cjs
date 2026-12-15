'use strict';
// Public directory, synthetic API replies. Navigation and all scroll observations
// run on the actual pages. The captures are optional and contain no user state.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright');
const {origin,serveFixture,fixtureApi,settle}=require('./desktop-service-menu-browser.cjs').fixture;
const sample={school_id:'7441058',school_name:'대전대흥초등학교',sido:'대전',sido_standard:'대전',support_office:'대전광역시동부교육지원청',address:'대전광역시 중구 대흥길 3',establishment:'공립',status:'운영'};
const targets={office:'대전\x1f'+sample.support_office,province:'대전\x1f',national:'national'};
const out=process.env.BEAGU_TOGETHER_CAPTURES;
async function check(browser,width){
 const mobile=width<769,errors=[];
 const page=await browser.newPage({viewport:{width,height:mobile?844:960},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
 const snap=async name=>{
  await page.evaluate(()=>document.fonts.ready);await settle(page);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+' '+name+' overflow');
  if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,width+'-'+name+'.png'),animations:'disabled'});}
 };
 const all='.region-related-schools .discovery-card-grid',cards=page.locator(all+' > .school-card');
 const batch=async count=>{
  await page.waitForFunction(({all,count})=>{
   const grid=document.querySelector(all);
   return grid?.childElementCount===count&&grid.getAttribute('aria-busy')==='false';
  },{all,count});
  const ids=await cards.evaluateAll(nodes=>nodes.map(n=>n.dataset.schoolId));
  assert.equal(new Set(ids).size,count);assert.ok(ids.every(Boolean));
 };
 try{
  page.on('pageerror',error=>errors.push(String(error)));
  await page.route('**/*',route=>serveFixture(route,sample));await page.addInitScript(fixtureApi,sample);
  await page.addInitScript(()=>{
   const original=window.fetch;
   window.reads=[];
   window.fetch=(url,init)=>{
    if(typeof init?.body==='string'&&init.body.startsWith('{')){
     const args=JSON.parse(init.body);
     if(args.action==='school_like_state'&&args.schoolIds.length>1)window.reads.push(args.schoolIds);
    }
    return original(url,init);
   };
  });
  for(const [name,key] of Object.entries(targets)){
   // Start each direct visit at the top, independent of the last hash route.
   await page.goto('about:blank');
   await page.goto(origin+'/search.html?from=unified#region-detail='+encodeURIComponent(key));
   const national=name==='national',select=national?'#beaguAggregateSort':'#publicSort';
   const sort=national?'.region-aggregate-sort':'#regionPanel .beagu-search-sort',list=national?'.region-detail-school-list':'#results';
   await page.locator(list+' > *').first().waitFor();await batch(6);
   await page.locator('.region-feed-participation .glory-fact-value').first().waitFor();
   await snap(name);
   const layout=await page.evaluate(({sort,list})=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect(),main=rect('.region-detail-header'),side=rect('.region-detail-similar-content');
    const scrollers=[];
    for(const s of [sort,'.region-related-schools .discovery-card-grid']){
     for(let e=document.querySelector(s);e&&e!==document.body;e=e.parentElement){
      const style=getComputedStyle(e);
      if(['sticky','fixed'].includes(style.position)||['scroll','auto'].includes(style.overflowY)&&e.scrollHeight>e.clientHeight+1)scrollers.push(e.id||e.className);
     }
    }
    return {scrollers,sort:rect(sort).bottom<=rect(list).top+1,aligned:Math.abs(rect(sort).left-main.left)<2&&Math.abs(rect(sort).width-main.width)<2,
     placement:innerWidth>=1024?side.left>=main.right&&Math.abs(side.top-main.top)<2:side.top>=rect(list).bottom-1&&Math.abs(side.width-main.width)<2};
   },{sort,list});
   assert.deepEqual(layout,{scrollers:[],sort:true,aligned:true,placement:true},width+' '+name+' '+JSON.stringify(layout));
   assert.equal(await page.locator('.discovery-reason').count(),0);
   assert.equal(await cards.first().getAttribute('data-feed-kind'),'school');
   assert.equal(await cards.first().locator('.beagu-feed-metric').count(),4);
   assert.equal(await cards.first().locator('.beagu-feed-mean-value').textContent(),'Lv.1부터');
   const game=cards.first().locator('.court-school-experience');
   assert.equal(await game.textContent(),'트로피 받기');
   assert.match(await game.getAttribute('aria-label'),/트로피 받기/);
   assert.equal(await game.getAttribute('href'),'teacher-volleyball.html?school_id='+await cards.first().getAttribute('data-school-id'));
   assert.equal(await page.locator(select+' option').count(),13);
   assert.equal(await page.locator(select+' option:disabled').count(),10);
   await page.locator(sort).evaluate(e=>scrollTo({top:scrollY+e.getBoundingClientRect().top-90,behavior:'instant'}));
   if(name==='office')await snap('sort');
   await page.locator(select).selectOption('school_name');
   const direction=page.locator(national?'.region-aggregate-direction':'#publicSortDirection');
   const initial=await direction.innerText();await direction.click();await settle(page);assert.notEqual(await direction.innerText(),initial);
   if(name!=='office')continue;
   await page.locator('.region-related-schools').evaluate(e=>scrollTo({top:scrollY+e.getBoundingClientRect().top-80,behavior:'instant'}));
   await snap('related');
   await page.evaluate(()=>window.originalCard=document.querySelector('.region-related-schools .school-card'));
   for(const count of [12,18]){
    // The shorter cards can trigger the second batch while sorting on desktop.
    if(await cards.count()<count)await page.locator('.region-related-schools .discovery-sentinel').evaluate(e=>scrollTo({top:scrollY+e.getBoundingClientRect().top-innerHeight-80,behavior:'instant'}));
    await batch(count);await settle(page);
    if(count===18)assert.ok(await page.locator(sort).evaluate(e=>e.getBoundingClientRect().bottom<0));
   }
   await page.locator('[data-region-tab=analysis]').click();await page.locator('[data-region-tab=schools]').click();
   await batch(18);assert.ok(await page.evaluate(()=>window.originalCard===document.querySelector('.region-related-schools .school-card')));
   const requests=await page.evaluate(()=>window.reads);
   assert.deepEqual(requests.map(a=>a.length),[6,6,6]);assert.equal(new Set(requests.flat()).size,18);
  }
  await page.goto(origin+'/school-report.html?school_id='+sample.school_id);
  const rail=page.locator('#reportSimilarSchools');
  await rail.locator('.school-card').nth(5).waitFor();
  await page.waitForFunction(()=>document.querySelector('.beagu-home-notice')?.dataset.noticeState==='empty');
  const trophy=page.locator('#reportExperienceLink');
  assert.equal(await trophy.textContent(),'트로피 받기');
  assert.equal(await trophy.getAttribute('href'),'teacher-volleyball.html?school_id='+sample.school_id);
  const notice=page.locator('.beagu-home-notice');
  assert.equal(await notice.count(),1);
  assert.ok(await rail.evaluate(el=>{
   const css=getComputedStyle(el),main=document.querySelector('#mainContent').getBoundingClientRect(),box=el.getBoundingClientRect(),notice=document.querySelector('.beagu-home-notice').getBoundingClientRect();
   return !['sticky','fixed'].includes(getComputedStyle(document.querySelector('.school-report-column')).position)&&css.position==='static'&&css.overflowY==='visible'&&Math.abs(notice.width-main.width)<2&&
    (innerWidth>=1024?box.left>=main.right&&Math.abs(box.top-main.top)<2:box.top>=notice.bottom-1&&Math.abs(box.width-main.width)<2);
  }),'notice stays with main and list uses document scrolling');
  assert.equal(await rail.locator('.school-card').count(),6);
  if(mobile)await notice.evaluate(e=>scrollTo({top:scrollY+e.getBoundingClientRect().top-190,behavior:'instant'}));
  else await page.evaluate(()=>scrollTo({top:210,behavior:'instant'}));
  await snap('notice');
  await rail.locator('.discovery-sentinel').evaluate(e=>scrollTo({top:scrollY+e.getBoundingClientRect().top-innerHeight-80,behavior:'instant'}));
  await rail.locator('.school-card').nth(11).waitFor();assert.equal(await rail.locator('.school-card').count(),12);
  assert.deepEqual(errors,[]);
  console.log('PASS',browser.browserType().name(),width,'office/province/national/school, sort, page scroll 6 → 12 → 18, unique requests, tabs, notice');
 }finally{await page.close();}
}
(async()=>{
 const safari=process.argv.includes('--webkit');
 const browser=await (safari?webkit:chromium).launch(safari?{}:{executablePath:process.env.BEAGU_CHROMIUM_PATH||undefined});
 try{for(const width of [390,1440,320,375,430])await check(browser,width);}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
