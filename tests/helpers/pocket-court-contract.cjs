'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'../..',p),'utf8');
const SCRIPT='<script defer src="js/beagu-pocket-court-v2.js?v=20261211-dev0706-r1"></script>',STYLE='<link rel="stylesheet" href="styles/beagu-pocket-court-v2.css?v=20261211-dev0706-r1">';
const ROUTES=['index.html','statistics.html','survey.html','honor-hall.html','school-mbti.html','games.html','challenge.html'];
const LABELS=['홈','비교','참여통계','명예의 전당','학교MBTI','플레이','챌린지'];
// Undo ONLY the exact two reviewed presentation assets for pre-existing historical contracts.
function stripPocketAssets(html){
 if(!html.includes('beagu-pocket-court-v2'))return html;
 assert.equal(html.split(SCRIPT).length,2,'one exact reviewed pocket JS asset');
 assert.equal(html.split(STYLE).length,2,'one exact reviewed pocket CSS asset');
 assert.ok(html.indexOf(SCRIPT)>html.indexOf('js/beagu-communication-court-v11406.js'),'drawer after original navigation');
 const js=read('js/beagu-pocket-court-v2.js');
 assert.doesNotMatch(js,/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|localStorage|sessionStorage|sendBeacon|innerHTML|outerHTML|postMessage|supabase|eval)\b|document\.cookie|\bimport\s*\(/i,'presentation-only script has no data transport, storage or HTML injection');
 assert.match(js,/window\.self!==window\.top/);
 assert.match(js,/matchMedia\('\(max-width: 768px\)'\)/);
 assert.deepEqual([...js.matchAll(/\['(home|compare|stats|honor|mbti|play|challenge)','([^']+)','([^']+)'/g)].map(x=>x[3]),ROUTES);
 return html.replace('\n'+SCRIPT,'').replace(STYLE+'\n','');
}
async function checkPocketMenu(page,width,{resize=false,active}={}){
 const toggle=page.locator('#beagu-pocket-toggle'),drawer=page.locator('#beaguPocketDrawer'),legacy=page.locator('#beagu-nav-toggle'),nav=page.locator('#beagu-primary-nav');
 if(width>768||!await toggle.count())return false;
 const overlay=page.locator('#beaguParticipationOverlay');
 if(await overlay.isVisible())await page.keyboard.press('Escape');
 await toggle.waitFor({state:'visible'});
 assert.equal(await legacy.isVisible(),false);
 assert.equal(await nav.isVisible(),false);
 for(const href of ['index.html','search.html','statistics.html','games.html','challenge.html','survey.html'])assert.equal(await nav.locator('a[href="'+href+'"]').count(),1,'original navigation remains available: '+href);
 assert.equal(await drawer.isVisible(),false);
 const geometry=await toggle.boundingBox();assert.ok(geometry&&geometry.x>=0&&geometry.x<32&&geometry.width>=44&&geometry.height>=44,'left menu touch target');
 const surface=()=>page.evaluate(()=>{const main=document.querySelector('main');return {x:main?.getBoundingClientRect().x??0,y:scrollY,width:document.documentElement.scrollWidth};});
 await toggle.scrollIntoViewIfNeeded();
 const before=await surface();
 await toggle.click();await drawer.waitFor({state:'visible'});
 assert.equal(await toggle.getAttribute('aria-expanded'),'true');
 assert.deepEqual(await drawer.locator('nav h3').allTextContents(),['탐색','함께하기']);
 assert.deepEqual(await drawer.locator('nav a').evaluateAll(a=>a.map(e=>e.getAttribute('href'))),ROUTES);
 assert.deepEqual(await drawer.locator('nav a').allTextContents(),LABELS);
 assert.ok(await drawer.locator('[aria-current="page"]').count()<=1);
 if(active)assert.equal(await drawer.locator('[aria-current="page"]').getAttribute('data-pocket-route'),active);
 assert.equal(await drawer.locator('nav a svg').count(),7);
 await page.waitForFunction(x=>document.querySelector('main')?.getBoundingClientRect().x>=x+Math.min(innerWidth*.82,320)-2,before.x);
 await page.waitForFunction(y=>Math.abs(window.scrollY-y)<=1,before.y);
 assert.ok(await page.evaluate(()=>document.querySelector('#beaguPocketDrawer').matches(':modal')));
 await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});
 assert.equal(await toggle.getAttribute('aria-expanded'),'false');
 assert.ok(await toggle.evaluate(e=>e===document.activeElement));
 await toggle.click();await drawer.waitFor({state:'visible'});await drawer.locator('.beagu-pocket-dismiss').click();await drawer.waitFor({state:'hidden'});
 await page.waitForFunction(x=>Math.abs((document.querySelector('main')?.getBoundingClientRect().x??0)-x)<=2,before.x);
 await page.waitForFunction(y=>Math.abs(window.scrollY-y)<=1,before.y);
 assert.ok((await surface()).width<=width+2,'closed drawer does not introduce horizontal overflow');
 if(resize){
  await toggle.click();await drawer.waitFor({state:'visible'});
  const oldViewport=page.viewportSize();await page.setViewportSize({width:1280,height:oldViewport.height});
  await drawer.waitFor({state:'detached'});assert.equal(await toggle.count(),0);await legacy.waitFor({state:'visible'});
  await legacy.click();await nav.waitFor({state:'visible'});await page.keyboard.press('Escape');await nav.waitFor({state:'hidden'});
  await page.setViewportSize(oldViewport);await toggle.waitFor({state:'visible'});assert.equal(await drawer.isVisible(),false);
 }
 return true;
}
module.exports={stripPocketAssets,checkPocketMenu,ROUTES,LABELS};
