'use strict';
// Use the checked-in pages and public directory, with synthetic API responses.
// Requests are intercepted in both engines, including frames and cross-origin resources.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'..');
const origin='https://service-menu.invalid';
const {routes:paths,labels}=require('./helpers/desktop-menu-contract.cjs');
// index.html (Bolly) and school-qa.html have their own chat side menu (no
// site header), so the shared site-menu cycle covers the remaining service
// pages while every menu on those pages still lists all routes.
const menuPages=paths.filter(p=>p!=='index.html'&&p!=='school-qa.html'),homeRoute='home.html';
const pages=[...menuPages,'search.html?q=인천부현','school-report.html?school_id=7331195','search.html?from=unified#region-detail=national'];
const widths=[1920,1440,1280,1024,769,768,390];
const school={school_id:'7331195',school_name:'인천부현초등학교',sido:'인천',sido_standard:'인천',support_office:'인천광역시북부교육지원청',establishment:'공립',status:'운영'};
function offlineClient(school){
 window.supabase={createClient:()=>({
  from(table){
   let rows=table==='schools'?[school]:[];
   const query=new Proxy({
    then(resolve,reject){return Promise.resolve({data:rows,count:rows?.length||0,error:null}).then(resolve,reject);},
    single(){rows=rows[0]||null;return query;},
    maybeSingle(){return query.single();}
   },{get:(target,key)=>key in target?target[key]:()=>query});
   return query;
  },
  rpc:async()=>({data:[],error:null})
 })};
}
// Resolve mock API reads locally. WebKit cancels queued cross-origin batches
// when a reload starts, even after the current page reaches network idle.
function fixtureApi(school){
 const original=window.fetch;
 window.fetch=async function(input,options){
  const url=new URL(input instanceof Request?input.url:input,location.href);
  if(!url.hostname.endsWith('.supabase.co'))return original.call(window,input,options);
  if(url.pathname.endsWith('/beagu-level-api')&&options?.method==='POST'){
   const args=JSON.parse(options.body);
   if(args.action==='school_like_state'){
    return Response.json({canLike:false,schools:args.schoolIds.map(school_id=>({school_id,likes:27,liked:false}))});
   }
   if(args.action==='public_home_feed_means'){
    const rows=(ids,schoolCount)=>ids.map((id,i)=>({id,mean:40+i%45,years:[2024,2025],schoolCount,status:'ready'}));
    return Response.json({schema:1,period:[2023,2026],method:'available-year-mean-then-school-mean',schools:rows(args.schoolIds,1),regions:rows(args.regionIds,5)});
   }
  }
  if(url.pathname.endsWith('/beagu-notice-audience-v1'))return Response.json({level:0,notices:[]});
  if(url.searchParams.get('school_rank_snapshot')==='1'){
   const categories=Object.fromEntries(['total','volleyFastest','volleyScore','runScore'].map(key=>[key,[
    {rank:1,schoolId:school.school_id,schoolName:school.school_name,value:15}
   ]]));
   return Response.json({scope:'verified_complete',basis:'retained_official_records',categories});
  }
  if(url.pathname.endsWith('/beagu_home_cumulative_stats'))return Response.json([{participation2026:{
   year:2026,scope:'public_valid_school_participation_v1',status:'complete',revision:'0'.repeat(32),schoolIds:[school.school_id]
  }}]);
  return Response.json([]);
 };
}
const intercept=route=>serveFixture(route,school);
async function serveFixture(route,fixtureSchool){
 const req=route.request(),url=new URL(req.url());
 if(url.hostname==='fonts.googleapis.com')return route.fulfill({contentType:'text/css',body:''});
 if(url.origin===origin){
  const file=path.resolve(root,'.'+url.pathname);
  if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file});
  return route.fulfill({status:404,body:'No local resource'});
 }
 if(url.hostname==='cdn.jsdelivr.net'&&url.pathname.includes('supabase-js'))return route.fulfill({contentType:'application/javascript',body:'('+offlineClient.toString()+')('+JSON.stringify(fixtureSchool)+')'});
 if(url.hostname==='cdn.jsdelivr.net'&&url.pathname.includes('html2canvas'))return route.fulfill({path:require.resolve('html2canvas/dist/html2canvas.min.js')});
 return route.abort();
}
const settle=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
// Run checks on both initially loaded pages and responsive transitions.
const nav='#beagu-primary-nav',toggle='#beaguHomeSidebarToggle',pocket='#beagu-pocket-toggle',drawer='#beaguPocketDrawer';
const out=process.env.BEAGU_MENU_CAPTURES;
async function capture(page,name){
 if(!out)return;
 fs.mkdirSync(out,{recursive:true});
 await page.mouse.move(0,0);
 await page.screenshot({path:path.join(out,'menu-'+name+'.png'),animations:'disabled'});
}
async function ready(page,file){
 await page.locator('main').first().waitFor({state:'visible'});
 if(file.startsWith('search.html?q='))await page.locator('#results .school-card[data-school-id="7331195"]').first().waitFor();
 if(file.startsWith('school-report'))await page.locator('#reportBasicCard').waitFor();
 if(file.endsWith('=national'))await page.locator('.region-detail-tabs').waitFor();
 if(file===homeRoute){
  await page.locator('#beaguFeedStart, #beaguUnifiedCards .school-card').filter({visible:true}).first().waitFor();
  if(await page.locator('#beaguFeedStart').isVisible())assert.equal(await page.locator('#beaguUnifiedCards .school-card').count(),0);
 }
 await settle(page);
}
async function desktop(page,file,reference){
 const control=page.locator(toggle),links=page.locator(nav+' a[data-home-service]:visible');
 await control.waitFor();
 const target=await control.boundingBox();
 assert.ok(target.x>=0&&target.x<=20&&target.width===44&&target.height===44,JSON.stringify(target));
 assert.equal(await page.locator('#beagu-nav-toggle:visible,'+pocket+':visible').count(),0,'only the hamburger is visible');
 assert.equal(await page.locator(toggle+' svg path').getAttribute('d'),'M4 6h16M4 12h16M4 18h16');
 assert.equal(await page.locator(nav).count(),1);
 assert.deepEqual(await links.allTextContents(),labels);
 assert.deepEqual(await links.evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href'))),paths);
 assert.equal(await page.locator(nav+' a[aria-current="page"]:visible').getAttribute('href'),paths.includes(file)?file:homeRoute);
 assert.equal(await page.locator(nav+' summary:visible,'+nav+' hr:visible,#beaguUnifiedSettings:visible').count(),0);
 const initial=await control.getAttribute('aria-expanded');
 async function size(expand){
  const expected=String(expand);
  if(await control.getAttribute('aria-expanded')!==expected)await control.click();
  assert.equal(await control.getAttribute('aria-expanded'),expected);
  await settle(page);
  const geometry=await page.evaluate(sel=>{
   const side=document.querySelector(sel).getBoundingClientRect(),main=document.querySelector('main').getBoundingClientRect();
   return {left:side.left,width:side.width,end:side.right,content:main.left,right:main.right,overflow:document.documentElement.scrollWidth-innerWidth,screen:innerWidth};
  },nav);
  assert.equal(geometry.width,expand?208:72,JSON.stringify(geometry));
  assert.ok(geometry.left>=-1&&geometry.end<=geometry.content+1&&geometry.right<=geometry.screen+1&&geometry.overflow<=1,JSON.stringify(geometry));
 }
 await size(false);
 await size(true);
 const style=await links.evaluateAll(nodes=>{
  const design=el=>{const s=getComputedStyle(el);return [s.color,s.backgroundColor,s.fontWeight,s.fontFamily,s.fontSize,s.lineHeight,s.gap,s.padding,s.borderRadius];};
  return {
   plain:design(nodes.find(n=>!n.hasAttribute('aria-current'))),
   active:design(nodes.find(n=>n.hasAttribute('aria-current'))),
   marks:nodes.map(n=>n.querySelector('svg path')?.getAttribute('d')),
   rows:nodes.map(n=>{const b=n.getBoundingClientRect();return [b.height,b.left,b.width,n.querySelector('svg')?.getBoundingClientRect().width,n.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)),b.top-n.closest("nav").getBoundingClientRect().top];})
  };
 });
 assert.ok(style.marks.every(Boolean)&&new Set(style.marks).size===paths.length);
 assert.deepEqual(await page.locator(nav+' h3').allTextContents(),['나의 페이지','구독']);
 assert.equal((await page.locator(nav+' .beagu-subscription-section a.beagu-sub-lock').innerText()).trim(),'🔒 Lv.1');assert.equal(await page.locator(nav+' .beagu-subscription-section p').count(),0);
 const userStart=await page.locator(nav+' > h3').evaluate(n=>n.getBoundingClientRect().bottom-n.closest('nav').getBoundingClientRect().top+3);
 const moreStart=await page.locator(nav+' .beagu-subscription-section').evaluate(n=>n.getBoundingClientRect().bottom-n.closest('nav').getBoundingClientRect().top+3);
 assert.ok(style.rows.every((r,i)=>r[0]===44&&r[3]===21&&r[4]&&Math.abs(r[5]-(i<2?14+47*i:i<4?userStart+47*(i-2):moreStart+47*(i-4)))<1),JSON.stringify(style.rows));
 assert.notEqual(style.plain[1],style.active[1]);
 const hover=page.locator(nav+' a:not([aria-current]):visible').first();
 await hover.hover();
 await hover.evaluate(n=>Promise.allSettled(n.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished)));
 assert.equal(await hover.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(241, 245, 250)','hover effect');
 await page.mouse.move(0,0);
 if(reference)assert.deepEqual(style,reference,'all menu styles and icons match home');
 await links.first().focus();
 await page.keyboard.press('Escape');
 assert.equal(await control.getAttribute('aria-expanded'),'false','Escape collapses the menu');
 assert.ok(await control.evaluate(n=>document.activeElement===n),'Escape restores focus');
 if(initial==='true')await size(true);
 return style;
}
async function mobile(page,file,save){
 await page.locator(pocket).waitFor();
 assert.equal(await page.locator(nav+':visible,'+toggle+':visible,#beagu-nav-toggle:visible').count(),0);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow on mobile');
 const button=page.locator(pocket),sheet=page.locator(drawer);
 if(file===homeRoute){
  const icon=button.locator('svg:visible');
  assert.equal(await icon.count(),1,'mobile home hamburger remains visible after resizing');
  assert.equal(await icon.locator('path').getAttribute('d'),'M4 6h16M4 12h16M4 18h16');
 }
 await button.click();
 await sheet.waitFor();
 assert.equal(await button.getAttribute('aria-expanded'),'true');
 assert.ok(await sheet.evaluate(n=>n.matches(':modal')));
 assert.deepEqual(await sheet.locator('nav h3').allTextContents(),['나의 페이지','구독']);
 assert.equal((await sheet.locator('nav .beagu-subscription-section a.beagu-sub-lock').innerText()).trim(),'🔒 Lv.1');assert.equal(await sheet.locator('nav .beagu-subscription-section p').count(),0);
 const routes=paths;
 assert.deepEqual(await sheet.locator('nav a').evaluateAll(nodes=>nodes.filter(n=>!n.closest('.beagu-subscription-section')).map(n=>n.getAttribute('href'))),routes);
 if(save)await capture(page,'mobile-drawer');
 await page.keyboard.press('Escape');
 await sheet.waitFor({state:'hidden'});
 assert.equal(await button.getAttribute('aria-expanded'),'false');
}
// Sample the first styled frame, intermediate navigation and BFCache restores
// under an OS dark preference and a stale preference from an old installation.
function watchLight(){
 localStorage.setItem('beagu-ui-theme-v1','dark');
 window.themeFrames={samples:0,failures:[]};
 function sample(){
  const html=document.documentElement,body=document.body,header=document.querySelector('.beagu-unified-header');
  if(!body||!header)return;
  const frame=window.themeFrames;
  const dark=[html,body,header].some(node=>{
   const values=getComputedStyle(node).backgroundColor.match(/[0-9.]+/g)?.map(Number);
   return values&&values[3]!==0&&Math.max(...values.slice(0,3))<120;
  });
  frame.samples++;
  if(dark||html.dataset.beaguTheme!=='light'||!getComputedStyle(html).colorScheme.includes('light')){
   if(frame.failures.length<3)frame.failures.push([location.pathname,frame.samples,html.dataset.beaguTheme,dark]);
  }
 }
 function tick(){sample();if(document.readyState!=='complete')requestAnimationFrame(tick);}
 requestAnimationFrame(tick);
 for(const e of ['pageshow','popstate','resize','pagehide'])addEventListener(e,sample);
}
async function checkLight(page){
 const frame=await page.evaluate(()=>window.themeFrames);
 assert.ok(frame.samples>0);assert.deepEqual(frame.failures,[]);
}
async function checkHonors(browser){
 // Use the shipped 2023/24 records. The synthetic 2026 and game data in
 // fixtureApi belong to a different school.
 const daeheung={school_id:'7441058',school_name:'대전대흥초등학교',sido:'대전',sido_standard:'대전',support_office:'대전광역시동부교육지원청',establishment:'공립',status:'운영'};
 const context=await browser.newContext({serviceWorkers:'block',reducedMotion:'reduce',hasTouch:true});
 try{
  await context.route('**/*',r=>serveFixture(r,daeheung));
  await context.addInitScript(fixtureApi,school);
  const page=await context.newPage();
  page.setDefaultTimeout(10000);
  for(const [file,selector] of [['search.html?q=대전대흥','#results [data-school-id="7441058"] .school-name'],['school-report.html?school_id=7441058','.beagu-report-name-row']]){
   await page.goto(origin+'/'+file);
   const row=page.locator(selector).first();
   await row.locator('.beagu-first-participation-badge').waitFor();
   await row.locator('.beagu-honor-medal.honor-bronze').waitFor();
   for(const width of [320,390,1440,390]){
    await page.setViewportSize({width,height:900});await settle(page);
    const marks=await row.locator(':scope > [data-honor-family]:visible').evaluateAll(items=>items.map(el=>{
     const r=el.getBoundingClientRect();return {kind:el.dataset.honorFamily,x:r.x,end:r.right,cy:r.top+r.height/2};
    }));
    assert.deepEqual(marks.map(m=>m.kind),['first','participation']);
    const [a,b]=marks;
    const metrics=await page.locator('.school-subscribe').first().evaluate(button=>{
     const host=button.closest('.school-card-heading,.hero-top'),rect=selector=>host.querySelector(selector).getBoundingClientRect();
     const sub=button.getBoundingClientRect(),heart=rect('.school-like-button'),eye=rect('.school-view-count'),title=rect('.school-name-text,#schoolName');
     return {above:sub.bottom<=Math.min(heart.top,eye.top),right:sub.left>=title.right-1&&Math.abs(sub.top-title.top)<12,
      aligned:heart.right<=eye.left+1&&Math.abs(heart.top+heart.height/2-eye.top-eye.height/2)<2,
      sameSize:getComputedStyle(host.querySelector('.school-like-count')).fontSize===getComputedStyle(host.querySelector('.school-view-number')).fontSize};
    });
    assert.ok(Object.values(metrics).every(Boolean),JSON.stringify({file,width,metrics}));
    assert.ok(b.x>=a.end&&b.x-a.end<=8&&Math.abs(a.cy-b.cy)<=1&&b.end<=width,JSON.stringify({file,width,marks}));
   }
  }
  console.log('PASS 대전대흥초등학교 first and bronze honor alignment');
 }finally{await context.close();}
}
async function run(browser){
 await checkHonors(browser);
 const context=await browser.newContext({viewport:{width:1440,height:960},colorScheme:'dark',serviceWorkers:'block',reducedMotion:'reduce'});
 const page=await context.newPage(),errors=[];
 await context.route('**/*',intercept);
 await context.addInitScript(fixtureApi,school);
 await context.addInitScript(watchLight);
 page.setDefaultTimeout(20000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status());});
 page.on('requestfailed',r=>{if(['document','stylesheet','script','image'].includes(r.resourceType()))errors.push(r.url()+' '+r.failure()?.errorText);});
 let count=0,ref;
 try{
  for(const file of pages){
   console.log('CHECK',file);
   if(!paths.includes(file)||file===homeRoute)await page.goto(origin+'/'+file);
   assert.equal(page.url(),new URL(file,origin).href);
   await ready(page,file);
   // Allow asynchronous search/detail reads to finish before refreshing.
   if(!paths.includes(file)||file===homeRoute)await page.waitForLoadState('networkidle');
   await checkLight(page);
   await page.reload();
   await ready(page,file);
   for(const width of widths){
    await page.setViewportSize({width,height:width===390?844:960});
    await settle(page);
    try{
     if(width>768){
      const style=await desktop(page,file,ref);
      if(!ref)ref=style;
      if(width===1440&&['index.html','survey.html','games.html'].includes(file))await capture(page,file.replace('.html',''));
     }else{
      const save=file===homeRoute&&width===390;
      if(save)await capture(page,'mobile');
      await mobile(page,file,save);
     }
     await checkLight(page);
     if(file.startsWith('school-report')){
      const rail=page.locator('#reportSimilarSchools');
      await rail.locator('.school-card').first().waitFor();
      assert.equal(await rail.count(),1);
      assert.equal(await rail.locator('.school-card:not(.beagu-feed-card[data-feed-compact="1"])').count(),0);
      assert.equal(await rail.locator('.beagu-feed-card').first().locator('.beagu-feed-metric').count(),4);
      assert.doesNotMatch(await rail.innerText(),/구독/);
      if(width===1920)assert.equal(await rail.locator('.school-card').count(),6,'six recommendations before scrolling');
      assert.ok(await rail.evaluate(e=>{
       const b=e.getBoundingClientRect(),main=document.querySelector('#mainContent').getBoundingClientRect();
       const ids=[...e.querySelectorAll('.school-card')].map(c=>c.dataset.schoolId);
       return new Set(ids).size===ids.length&&(innerWidth>=1024?b.left>=main.right-1:b.top>=main.bottom-1);
      }),'single related list at '+width);
      if(width===1440){
       await rail.evaluate(e=>e.scrollIntoView({block:'start',behavior:'instant'}));
       await rail.locator('.discovery-sentinel').evaluate(e=>e.scrollIntoView({block:'end',behavior:'instant'}));
       await rail.locator('.school-card').nth(6).waitFor();
       assert.equal(await rail.locator('.school-card').count(),12,'one six-card page appended after scrolling the right panel');
      }
     }
     assert.deepEqual(errors,[]);
    }catch(e){console.error('FAIL',file,width,errors);throw e;}
    count++;
   }
   await page.setViewportSize({width:1440,height:960});
   await settle(page);
   if(menuPages.includes(file)){
    const next=menuPages[(menuPages.indexOf(file)+1)%menuPages.length];
    const link=page.locator(nav+' a[href="'+next+'"]:visible');
    await Promise.all([page.waitForURL(origin+'/'+next),link.click()]);
    if(next===homeRoute){
     // The last navigation mounts home. Let its dynamic feed finish before
     // replacing the document with the independent search scenario.
     await ready(page,next);
     await page.waitForLoadState('networkidle');
    }
   }
  }
  for(const width of [390,1440]){
   await page.setViewportSize({width,height:900});
   await page.goto(origin+'/search.html?q=인천부현');
   for(let cycle=0;cycle<2;cycle++){
    const card=page.locator('#results .school-card[data-school-id="7331195"] a.view-button').first();
    await card.waitFor();await checkLight(page);
    await Promise.all([page.waitForURL('**/school-report.html*'),card.click()]);
    await ready(page,'school-report.html');await checkLight(page);
    await page.reload();await ready(page,'school-report.html');await checkLight(page);
    await page.goBack();await settle(page);await checkLight(page);
   }
  }
  assert.equal(count,pages.length*widths.length);
  assert.deepEqual(errors,[]);
  console.log('PASS',count,'service menu checks,',menuPages.length,'native link navigations, reload and viewport changes');
 }finally{await context.close();}
}
module.exports=run;
module.exports.fixture={school,origin,serveFixture,fixtureApi,settle};
if(require.main===module)(async()=>{
 const webkit=process.argv.includes('--webkit');
 const engine=webkit?require('playwright').webkit:require('playwright').chromium;
 const browser=await engine.launch(webkit?{}:{executablePath:process.env.BEAGU_CHROMIUM_PATH});
 try{await run(browser);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
