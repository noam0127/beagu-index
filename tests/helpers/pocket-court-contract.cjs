'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'../..',p),'utf8');
const SCRIPT='<script defer src="js/beagu-pocket-court-v2.js?v=20261225-v20204"></script>',STYLE='<link rel="stylesheet" href="styles/beagu-pocket-court-v2.css?v=20261223-menu-unify-r1">';
const ROUTES=['index.html','home.html','participate.html','recent-schools.html','challenge.html','member-card.html','store.html','statistics.html','region-finder.html','survey.html','honor-hall.html','school-mbti.html','games.html','culture-reports.html','guide.html'];
const LABELS=['기본대화','둘러보기','설문참여','나의 기록','챌린지','회원증','스토어','지역·학교비교','지역찾기','통계','명예의 전당','학교 MBTI','플레이','리포트','안내'];
// Undo only the reviewed navigation cache revision before historical HTML checks.
// The home used a distinct revision; all other root pages used 13115-light.
function restoreRecentMenuRevision(html){
 const asset='js/beagu-communication-court-v11406.js';
 const rev=['20261227-v202228m','20261227-v202228l','20261226-v202228i','20261226-v202228c','20261230-v202238p','20261226-v202220','20261225-v20204','20261224-v20159','20261223-menu-unify-r1'].find(v=>html.includes(asset+'?v='+v+'"'));
 const current=asset+'?v='+(rev||'20261223-menu-unify-r1')+'"';
 if(!rev)return html;
 assert.equal(html.split(asset+'?').length,2,'one reviewed communication loader');
 assert.equal(html.split(current).length,2,'one exact desktop menu cache revision');
 const style='styles/beagu-harmonious-court-v11500.css';
 assert.equal(html.split(style+'?').length,2,'one shared navigation stylesheet');
 const styleRev=['20261226-v202220','20261223-menu-unify-r1'].find(v=>html.includes(style+'?v='+v+'"'));
 assert.ok(styleRev,'one exact desktop menu style revision');
 assert.equal(html.split(style+'?v='+styleRev+'"').length,2,'one exact desktop menu style revision');
 html=html.replace(style+'?v='+styleRev+'"',style+'?v=13115-light"');
 const prior=html.includes('id="beaguUnifiedDiscovery"')?'20261210-compact-feed1':'13115-light';
 return html.replace(current,asset+'?v='+prior+'"');
}
// Undo ONLY the exact two reviewed presentation assets for pre-existing historical contracts.
function stripPocketAssets(html){
 html=restoreRecentMenuRevision(html);
 // DEV-0728: reverse exact new layout-only asset links for historical contracts.
 for(const tag of ["<link rel=\"stylesheet\" href=\"styles/beagu-quiet-home-v1.css?v=20261211-dev0728-r1\">","<script defer src=\"js/beagu-quiet-home-v1.js?v=20261211-dev0728-r2\"></script>", "<link rel=\"stylesheet\" href=\"styles/beagu-quiet-home-v1.css?v=20261214-feed-first-r3\">","<script defer src=\"js/beagu-quiet-home-v1.js?v=20261214-feed-first-r1\"></script>"]){if(html.includes(tag)){assert.equal(html.split(tag).length,2,'one quiet home asset');html=html.replace(tag+'\n','');}}
 // DEV-0721: reverse only the exact new presentation stylesheet for historical HTML contracts.
 const edgeKey=html.includes('js/unified-discovery-v1.js?v=dev0799-r2"')?'20261211-dev0721-edge1':'20261216-together-r3';
 const edge="<link rel=\"stylesheet\" href=\"styles/beagu-card-edge-v1.css?v="+edgeKey+"\">";
 if(html.includes('beagu-card-edge-v1.css')){assert.equal(html.split('styles/beagu-card-edge-v1.css?').length,2,'one card edge reference');assert.equal(html.split(edge).length,2,'one exact card edge stylesheet');html=html.replace(edge+'\n','');}
 if(!html.includes('beagu-pocket-court-v2'))return html;
 // v2.02.04 bumped the pocket loader cache key; earlier auth reversals may still hand us the v20159 key.
 const pocketScriptRe=/<script defer src="js\/beagu-pocket-court-v2\.js\?v=(?:20261227-v202228l|20261226-v202228i|20261226-v202228c|20261230-v202238p|20261225-v20204|20261224-v20159)"><\/script>/g;
 const pocketScripts=html.match(pocketScriptRe)||[];
 assert.equal(pocketScripts.length,1,'one exact reviewed pocket JS asset');
 const pocketScript=pocketScripts[0];
 assert.equal(html.split(STYLE).length,2,'one exact reviewed pocket CSS asset');
 assert.ok(html.indexOf(pocketScript)>html.indexOf('js/beagu-communication-court-v11406.js'),'drawer after original navigation');
 const js=read('js/beagu-pocket-court-v2.js');
 assert.doesNotMatch(js,/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|localStorage|sessionStorage|sendBeacon|innerHTML|outerHTML|postMessage|supabase|eval)\b|document\.cookie|\bimport\s*\(/i,'presentation-only script has no data transport, storage or HTML injection');
 assert.match(js,/window\.self!==window\.top/);
 assert.match(js,/matchMedia\('\(max-width: 768px\)'\)/);
 assert.deepEqual([...js.matchAll(/\['(chat|home|recent|compare|region|ask|stats|honor|mbti|play|challenge|member|store|report|guide)','([^']+)','([^']+)'/g)].map(x=>x[3]),ROUTES);
assert.deepEqual([...js.matchAll(/\['(chat|home|recent|compare|region|ask|stats|honor|mbti|play|challenge|member|store|report|guide)','([^']+)','([^']+)'/g)].map(x=>x[2]),LABELS);
 return html.replace('\n'+pocketScript,'').replace(STYLE+'\n','');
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
 const surface=()=>page.evaluate(()=>{const main=document.querySelector('main');return {mainWidth:main?.getBoundingClientRect().width,x:main?.getBoundingClientRect().x??0,y:scrollY,width:document.documentElement.scrollWidth,client:document.documentElement.clientWidth,focus:document.activeElement?.id||document.activeElement?.tagName,translated:[...document.body.children].filter(e=>getComputedStyle(e).translate!=='none'&&getComputedStyle(e).translate!=='0px').map(e=>({tag:e.tagName,id:e.id,translate:getComputedStyle(e).translate,right:e.getBoundingClientRect().right}))};});
 await toggle.scrollIntoViewIfNeeded();
 const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 const position=async(label,expected)=>{
  await settle();
  const actual=await surface();
  assert.ok(Math.abs(actual.y-expected.y)<=1,label+' scroll expected='+expected.y+' actual='+actual.y+' width='+width+' url='+page.url()+' geometry='+JSON.stringify({expected,actual}));
 };
 // School report has a deliberately blocking loading surface during startup.
 // Wait for the same real pointer actionability a user needs; never hide an
 // auth/loading overlay, force-click or dispatch a synthetic menu event.
 const pressToggle=async()=>{
  await page.locator('.beagu-loading-screen:not([hidden])').waitFor({state:'hidden',timeout:35000});
  await page.waitForFunction(()=>!document.documentElement.classList.contains('beagu-report-boot'),null,{timeout:35000});
  await toggle.click({trial:true,timeout:35000});
  await settle();
  const prior=await surface(),b=await toggle.boundingBox();
  assert.ok(b,'menu has a pointer target');
  const hit=await page.evaluate(({x,y})=>{const el=document.elementFromPoint(x,y);return {hit:!!el?.closest('#beagu-pocket-toggle'),tag:el?.tagName,id:el?.id,classes:String(el?.className||'')};},{x:b.x+b.width/2,y:b.y+b.height/2});
  assert.ok(hit.hit,'menu must receive real pointer input '+JSON.stringify(hit));
  await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
  await drawer.waitFor({state:'visible'});return prior;
 };
 const before=await pressToggle();
 assert.equal(await toggle.getAttribute('aria-expanded'),'true');
 await require('./desktop-menu-contract.cjs').checkSubscriptionMenu(page,drawer.locator('nav .beagu-subscription-section'));
 assert.deepEqual(await drawer.locator('nav h3').allTextContents(),['나의 페이지','구독']);
 // v2.01.17: exclude the subscription section's level-guide link from route links.
 assert.deepEqual(await drawer.locator('nav a').evaluateAll(a=>a.filter(e=>!e.closest('.beagu-subscription-section')).map(e=>e.getAttribute('href'))),ROUTES);
 assert.deepEqual(await drawer.locator('nav a').evaluateAll(a=>a.filter(e=>!e.closest('.beagu-subscription-section')).map(e=>e.textContent)),LABELS);
 assert.ok(await drawer.locator('[aria-current="page"]').count()<=1);
 if(active)assert.equal(await drawer.locator('[aria-current="page"]').getAttribute('data-pocket-route'),active);
 assert.equal(await drawer.locator('nav a svg').count(),ROUTES.length);
 await drawer.locator('.beagu-pocket-panel').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
  assert.ok(await page.evaluate(({x,mainWidth})=>{
   const current=document.querySelector('main').getBoundingClientRect();
   return Math.abs(current.x-x)<=1&&Math.abs(current.width-mainWidth)<=1&&document.documentElement.scrollWidth<=innerWidth+1;
  },before),'the drawer overlays a stationary page without horizontal overflow');
 await position('opened',before);
 assert.ok(await page.evaluate(()=>document.querySelector('#beaguPocketDrawer').matches(':modal')));
 await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});
 assert.equal(await toggle.getAttribute('aria-expanded'),'false');
 assert.ok(await toggle.evaluate(e=>e===document.activeElement));
 await position('escape dismissal',before);
 const second=await pressToggle();await position('reopened',second);
 const b=await drawer.locator('.beagu-pocket-dismiss').boundingBox();assert.ok(b&&b.width>0);
 await page.mouse.click(b.x+b.width/2,b.y+b.height/2);await drawer.waitFor({state:'hidden'});
 await page.waitForFunction(x=>Math.abs((document.querySelector('main')?.getBoundingClientRect().x??0)-x)<=2,second.x);
 await position('pointer dismissal',second);
 const closed=await surface();assert.ok(closed.width<=width+2,'closed drawer does not introduce horizontal overflow '+JSON.stringify({before,second,closed,viewport:width,url:page.url()}));
 if(resize){
  await pressToggle();
  const oldViewport=page.viewportSize();await page.setViewportSize({width:1280,height:oldViewport.height});
  await drawer.waitFor({state:'detached'});assert.equal(await toggle.count(),0);
  await require('./desktop-menu-contract.cjs').checkDesktopMenu(page);
  await page.setViewportSize(oldViewport);await toggle.waitFor({state:'visible'});assert.equal(await drawer.isVisible(),false);
 }
 return true;
}
module.exports={stripPocketAssets,restoreRecentMenuRevision,checkPocketMenu,ROUTES,LABELS};
