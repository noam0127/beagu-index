'use strict';
// Use the shipped pages, directory and medal renderer with offline API replies.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {origin,serveFixture,fixtureApi,school}=require('./desktop-service-menu-browser.cjs').fixture;
async function compare(browser,width){
 const page=await browser.newPage({viewport:{width,height:920},reducedMotion:'reduce'});
 try{
  await page.route('**/*',route=>serveFixture(route,school));
  await page.addInitScript(fixtureApi,school);
  await page.goto(origin+'/search.html?from=unified');
  const feed=page.locator('#beaguRegionPersonalFeed .beagu-feed-card');
  await feed.first().waitFor();
  for(const kind of ['office','province','national']){
   await page.locator('.region-scope-chip[data-scope="'+kind+'"]').click();
   const card=feed.first();
   assert.equal(await card.getAttribute('data-feed-kind'),kind);
   assert.equal(await card.locator('.beagu-feed-mean-value').textContent(),'Lv.1부터');
   await card.locator('.region-honor-stack').waitFor();
   assert.equal(await card.locator('.region-honor-stack>*').count(),kind==='national'?3:2);
   const badge=card.locator('.region-honor-badge');
   const art=await badge.innerHTML(),href=await badge.getAttribute('href');
   await card.locator('summary').click();
   assert.ok(await card.locator('[data-coverage-basis]').isVisible());
   await card.locator('summary').click();
   await card.locator('.beagu-feed-name').click();
   const detail=page.locator('.region-detail-header .region-honor-badge');
   await detail.locator('.region-honor-stack').waitFor();
   assert.equal(await detail.innerHTML(),art);
   assert.equal(await detail.getAttribute('href'),href);
   await page.goto(origin+'/search.html?from=unified');
   await feed.first().waitFor();
  }
  await page.evaluate(()=>{
   window.BeaguVerifyLevelSession=async()=>Response.json({level:1,expires_at:'2099-01-01T00:00:00Z'});
   localStorage.setItem('beagu-level-session-v1','a'.repeat(64));
   window.dispatchEvent(new Event('beagu:level-state-change'));
  });
  await page.locator('#beaguRegionPersonalFeed [data-access-level="1"]').first().waitFor();
  await page.evaluate(()=>location.hash='region-detail='+encodeURIComponent('대전\x1f대전광역시동부교육지원청'));
  const grid=page.locator('.region-related-schools .discovery-card-grid');
  await grid.locator('[data-feed-kind=office]').first().waitFor();
  await grid.evaluate(g=>g.scrollIntoView({block:'start',behavior:'instant'}));
  await page.evaluate(()=>document.fonts.ready);
  const [schoolBox,regionBox]=await grid.evaluate(g=>['school','office'].map(kind=>{
   const card=g.querySelector('[data-feed-kind='+kind+']'),box=card.getBoundingClientRect(),style=getComputedStyle(card);
   const rows=['.beagu-feed-name','.beagu-feed-affiliation','.beagu-feed-metrics','.beagu-feed-metric-value','.beagu-feed-footer'].map(q=>{
    const e=card.querySelector(q),r=e.getBoundingClientRect();
    return [Math.round(r.top-box.top),Math.round(r.height),getComputedStyle(e).fontSize];
   });
   return {width:box.width,height:box.height,padding:style.padding,radius:style.borderRadius,rows,overflow:card.scrollWidth>card.clientWidth+1};
  }));
  assert.deepEqual(schoolBox,regionBox);
  assert.equal(schoolBox.overflow,false);
  console.log('PASS',width,schoolBox.width,schoolBox.height,'shared geometry, medals and links');
 }finally{await page.close();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BEAGU_CHROMIUM_PATH||undefined});
 try{for(const width of [390,1440,320])await compare(browser,width);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
