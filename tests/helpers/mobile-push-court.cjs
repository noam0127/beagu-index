/* v2.00.01: actual mobile browser contract, isolated from desktop legacy navigation. */
const assert=require('node:assert/strict');
const labels=['홈','검색','비교','참여통계','명예의 전당','학교MBTI','플레이','챌린지'];
const routes=['index.html','index.html?view=search','statistics.html','survey.html','honor-hall.html','school-mbti.html','games.html','challenge.html'];
async function enabled(page){return await page.locator('html.beagu-mobile-court-enabled').count()===1;}
async function check(page){
 const toggle=page.locator('#beagu-nav-toggle'),legacy=page.locator('#beagu-primary-nav'),drawer=page.locator('#beagu-mobile-court');
 await toggle.scrollIntoViewIfNeeded();await legacy.waitFor({state:'hidden'});
 const before=await page.evaluate(()=>({y:scrollY,bodyX:document.body.getBoundingClientRect().left}));
 await toggle.click();await drawer.waitFor({state:'visible'});
 assert.equal(await toggle.getAttribute('aria-controls'),'beagu-mobile-court');
 assert.equal(await toggle.getAttribute('aria-expanded'),'true');
 assert.deepEqual(await drawer.locator('.beagu-mobile-court-group h3').allTextContents(),['탐색','함께하기']);
 assert.deepEqual(await drawer.locator('.beagu-mobile-court-group a').allTextContents(),labels);
 assert.deepEqual(await drawer.locator('.beagu-mobile-court-group a').evaluateAll(as=>as.map(a=>a.getAttribute('href'))),routes);
 assert.equal(await drawer.locator('.beagu-mobile-court-group a svg').count(),8);
 assert.equal(await legacy.isVisible(),false);
 const current=await page.evaluate(()=>{const p=location.pathname.split('/').pop()||'index.html',s=new URLSearchParams(location.search);return p==='index.html'?(s.get('view')==='search'||s.get('q')?'index.html?view=search':'index.html'):['search.html','search-lv1.html','search-lv2.html','school-report.html'].includes(p)?'index.html?view=search':p;});
 assert.equal(await drawer.locator('[aria-current=page]').count(),routes.includes(current)?1:0);
 if(routes.includes(current))assert.equal(await drawer.locator('[aria-current=page]').getAttribute('href'),current);
 await page.waitForFunction(()=>Math.abs(new DOMMatrix(getComputedStyle(document.body).transform).m41-Math.min(innerWidth*.8,360))<2);
 const geometry=await drawer.evaluate(el=>{const r=el.getBoundingClientRect(),p=el.querySelector('.beagu-mobile-court-panel').getBoundingClientRect(),d=el.querySelector('.beagu-mobile-court-dismiss').getBoundingClientRect();return {x:r.left,w:r.width,h:r.height,p:p.width,d:d.width,viewport:innerWidth,y:scrollY};});
 assert.ok(Math.abs(geometry.x)<2&&Math.abs(geometry.w-geometry.viewport)<2&&Math.abs(geometry.p-Math.min(geometry.viewport*.8,360))<2&&geometry.d>=44,JSON.stringify(geometry));
 assert.equal(geometry.y,before.y,'opening preserves document scroll');
 await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});
 assert.equal(await toggle.getAttribute('aria-expanded'),'false');
 assert.equal(await toggle.evaluate(e=>e===document.activeElement),true);
 await page.waitForFunction(()=>Math.abs(new DOMMatrix(getComputedStyle(document.body).transform==='none'?'matrix(1,0,0,1,0,0)':getComputedStyle(document.body).transform).m41)<1);
 assert.equal(await page.evaluate(()=>scrollY),before.y,'closing preserves scroll');
 await toggle.click();await drawer.waitFor({state:'visible'});
 await drawer.locator('.beagu-mobile-court-dismiss').click();await drawer.waitFor({state:'hidden'});
 assert.equal(await toggle.getAttribute('aria-expanded'),'false');
 assert.equal(await toggle.evaluate(e=>e===document.activeElement),true);
 console.log('PASS v2.00.01 push drawer '+current+' '+geometry.viewport+'px');
}
module.exports={enabled,check};
