'use strict';
// Exercise actual navigation and all public dialogs without contacting a live API.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright');
const {school,origin,serveFixture,fixtureApi,settle}=require('./desktop-service-menu-browser.cjs').fixture;
const out=process.env.BEAGU_TOGETHER_CAPTURES;
const sample={...school,school_id:'7441058',school_name:'대전대흥초등학교',sido:'대전',sido_standard:'대전',support_office:'대전광역시동부교육지원청',address:'대전광역시 중구 대흥길 3'};
async function verifySheet(page,width){
 const menu=page.locator('#reportDockMoreDialog'),trigger=page.locator('#reportDockMore');
 const y=await page.evaluate(()=>{scrollTo({top:310,behavior:'instant'});return scrollY;});
 assert.ok(y>0);
 const closed=async()=>{
  await menu.waitFor({state:'hidden'});await settle(page);
  assert.equal(await trigger.getAttribute('aria-expanded'),'false');
  assert.ok(await trigger.evaluate(e=>document.activeElement===e),'focus returns to More');
  assert.ok(Math.abs(await page.evaluate(()=>scrollY)-y)<=1,'restore scroll after closing the sheet');
 };
 await trigger.tap();
 const items=await menu.locator('.report-dock-more-list :is(a,button):visible').evaluateAll(links=>links.map(a=>{
  const b=a.getBoundingClientRect(),icon=a.querySelector('svg');
  return {label:a.innerText.trim(),x:b.left,y:b.top,fit:b.width>=44&&b.height>=44&&b.bottom<=innerHeight-10&&a.scrollWidth<=a.clientWidth+1,icon:icon?.getBoundingClientRect().width};
 }));
 assert.deepEqual(items.map(x=>x.label),['27','비교','Q&A','공유','학교찾기','챌린지','조사 QR','배구게임','종합비교','지표해석','오류신고']);
 for(const [i,item] of items.entries()){
  assert.ok(item.icon>=20&&item.fit,JSON.stringify(item));
  assert.equal(item.x,items[i%3].x);
  assert.equal(item.y,items[i-i%3].y);
 }
 await page.keyboard.press('Escape');await closed();
 await trigger.tap();await page.touchscreen.tap(12,100);await closed();
 await trigger.tap();
 const handle=await page.locator('#reportDockHandle').boundingBox();
 const x=Math.floor(width/2),top=Math.floor(handle.y+handle.height/2);
 const drag=async distance=>{
  if(page.context().browser().browserType().name()==='chromium'){
   const session=await page.context().newCDPSession(page);
   const touch=(type,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
   await touch('touchStart',top);
   for(let i=1;i<=4;i++)await touch('touchMove',top+distance*i/4);
   await touch('touchEnd');await session.detach();
   await settle(page);
  }else{
   await page.mouse.move(x,top);await page.mouse.down();await page.mouse.move(x,top+distance,{steps:4});await page.mouse.up();
  }
 };
 await drag(18);await settle(page);
 assert.ok(await menu.isVisible(),'a small movement must not dismiss the menu');
 await drag(100);await closed();
 await trigger.press('Enter');await page.locator('#reportDockLike button').tap();await closed();
 assert.match(await page.locator('#beaguSchoolLikeGuide').innerText(),/레벨 1/);
 await page.locator('#beaguSchoolLikeGuide button').tap();
 await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
}
async function verifyHome(page,width,check){
 const mobile=width<=768;
 await page.goto(origin+'/home.html');
 await page.evaluate(id=>{
  if(!localStorage.getItem('beagu-visitor-v1'))localStorage.setItem('beagu-visitor-v1','11111111-1111-4111-8111-111111111111');
  BeaguPersonalFeedHistory.recordSchool(id);
  BeaguRecentViews.record('school',id);
 },sample.school_id);
 const cards=page.locator('#beaguUnifiedCards .school-card');
 await cards.first().waitFor();
 await page.waitForFunction(()=>document.querySelector('#beaguUnifiedCards .school-like-count')?.textContent==='27');
 await page.evaluate(()=>document.fonts.ready);
 await check('home');
 assert.equal(await page.locator('#beaguRecentViews,.recent-row,.beagu-home-report-link,main a[href="culture-reports.html"]').count(),0);
 // v2.02.25: 「나의 기록」은 회원번호 로그인(Lv.0부터) 회원에게만 보인다 — 비회원 홈에서는 링크가 감춰진다.
 assert.equal(await page.locator('#beaguHomeHistoryLink').count(), 1);
 assert.equal(await page.locator('#beaguHomeHistoryLink').isVisible(), false);
 const gap=await page.evaluate(()=>document.querySelector('#beaguUnifiedCards').getBoundingClientRect().top-document.querySelector('#beaguUnifiedToolbar').getBoundingClientRect().bottom);
 assert.ok(gap>=-1&&gap<=16,'feed below toolbar '+gap);
 if(!mobile)return;
 const drawer=page.locator('#beaguPocketDrawer'),launcher=page.locator('#beagu-pocket-toggle');
 const surface=()=>page.evaluate(()=>{
  const b=document.querySelector('main').getBoundingClientRect();
  return [b.x,b.width,scrollY,document.documentElement.scrollWidth];
 });
 const open=async()=>{
  // Tap the sticky control in place. locator.tap() scrolls the header's
  // original flow box to the top before delivering the pointer event.
  const before=await surface(),box=await launcher.boundingBox();
  await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
  await drawer.waitFor();await settle(page);
  assert.deepEqual(await surface(),before);
  assert.equal(await page.locator('#beaguHomeSidebarToggle:visible,#beagu-primary-nav:visible').count(),0);
  assert.equal(await drawer.locator('nav a svg:visible').count(),11);
  assert.deepEqual(await drawer.locator('nav h3').allTextContents(),['나의 페이지','구독']);
 };
 await open();await check('drawer');
 await page.touchscreen.tap(width-10,200);
 await drawer.waitFor({state:'hidden'});
 await page.evaluate(()=>scrollTo({top:320,behavior:'instant'}));await settle(page);
 const before=await surface();await open();await page.keyboard.press('Escape');await settle(page);
 assert.deepEqual(await surface(),before);
 assert.ok(await launcher.evaluate(el=>document.activeElement===el));
 if(width===390){
  await page.setViewportSize({width:844,height:390});await settle(page);
  await open();await check('landscape');
  await page.reload();await launcher.waitFor();
  await open();await page.keyboard.press('Escape');
  await page.setViewportSize({width:390,height:844});await settle(page);
  await open();
  await drawer.locator('a[data-pocket-route="recent"]').tap();
  await page.waitForURL(origin+'/recent-schools.html');
  await page.locator('.recent-row').first().waitFor();
  await page.goBack();await launcher.waitFor();await settle(page);
  assert.equal(await drawer.isVisible(),false);
 }
}
async function verify(browser,width){
 const mobile=width<=768,errors=[];
 const page=await browser.newPage({viewport:{width,height:mobile?844:960},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'});
 page.setDefaultTimeout(30000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>{errors.push(d.type());void d.dismiss();});
 const el=s=>page.locator(s),click=s=>mobile?el(s).tap():el(s).click();
 const more=()=>click('#reportDockMore');
 const action=async id=>{if(mobile)await more();await click('#reportDock'+id);};
 async function check(name){
  await settle(page);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&
   [...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth+1)),width+' '+name);
  if(out){
   fs.mkdirSync(out,{recursive:true});
   await page.mouse.move(0,0);
   await page.screenshot({path:path.join(out,width+'-'+name+'.png'),animations:'disabled'});
  }
 }
 try{
  await page.route('**/*',route=>serveFixture(route,sample));
  await page.addInitScript(fixtureApi,sample);
  await page.goto(origin+'/school-report.html?school_id='+sample.school_id);
  await el('#reportSimilarSchools .school-card').nth(5).waitFor();
  await el('#reportSchoolBasics .school-subscribe').waitFor();
  await el('#reportPublicBasics2026 .beagu-metric-link').first().waitFor();
  await page.waitForFunction(()=>document.querySelector('#reportSchoolLikes .school-like-count')?.textContent==='27');
  await check('detail');
  if(mobile)await verifySheet(page,width);
  await more();
  assert.equal(await el('#reportDockMoreTitle').textContent(),sample.school_name);
  const menu=el('#reportDockMoreDialog');
  assert.equal(await menu.locator('a:visible,button:visible').count(),mobile?11:8);
  assert.equal(await el('#reportDockMoreParticipation').getAttribute('href'),mobile?'challenge.html':'/go/survey/');
  assert.equal(await el('#reportDockMoreGame').getAttribute('href'),'teacher-volleyball.html?school_id='+sample.school_id);
  const comparison=new URL(await el('#reportDockMoreCompare').getAttribute('href'),origin);
  assert.equal(comparison.pathname,'/statistics.html');
  assert.match(comparison.searchParams.get('compare'),/^7441058:202[3-6]$/);
  await check('more');
  await click('#reportDockMoreFlag');
  await el('dialog.beagu-civic-panel').waitFor();
  await el('dialog.beagu-civic-panel select').selectOption({label:'학교 시설'});
  await check('report');
  await click('dialog.beagu-civic-panel [data-close]');
  await more();await click('#reportDockMoreHelp');
  await click('#infoDialog details:first-of-type summary');
  await check('guide');await click('#closeDialog');
  await action('Compare');await el('.beagu-metric-dialog select').first().waitFor();
  await check('comparison');
  await el('.beagu-metric-dialog').getByRole('button',{name:'닫기',exact:true}).click();
  await action('Share');await el('#schoolShareDialog').waitFor();
  await check('share');await click('#schoolShareDialog header button');
  await more();await click('#reportDockMoreSearch');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'schoolInput');
  await el('#schoolInput').blur();
  await action('Question');
  await page.waitForURL(origin+'/faq.html');
  const faq=el('#schoolFaq details');
  assert.equal(await faq.count(),7);
  for(let i=0;i<7;i++){
   const item=faq.nth(i),summary=item.locator('summary');
   await summary.click();assert.equal(await item.locator('p').isVisible(),true);
   if(i===0)await check('faq');
   await summary.click();assert.equal(await item.locator('p').isVisible(),false);
  }
  assert.equal(await el('main[data-editorial-paused="true"]').count(),1);
  assert.equal(await el('main form,main textarea').count(),0);
  await verifyHome(page,width,check);
  assert.deepEqual(errors,[]);
  console.log('PASS school menus, dialogs, FAQ',width);
 }finally{await page.close();}
}
(async()=>{
 const safari=process.argv.includes('--webkit');
 const browser=await (safari?webkit:chromium).launch(safari?{}:{executablePath:process.env.BEAGU_CHROMIUM_PATH||undefined});
 try{for(const width of [390,1440,320,375,430])await verify(browser,width);}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
