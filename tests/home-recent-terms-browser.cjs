'use strict';
// Real home search, suggestion, menu and card modules. Only synthetic rows;
// local page interception never contacts the public site or a data service.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),site='https://home-search.invalid';
const rows=[['A000101','가상바다초등학교','부산','부산광역시동래교육지원청','공립'],
 ['A000102','동명가상초등학교','강원','강릉교육지원청','공립'],
 ['A000103','동명가상초등학교','부산','동래교육지원청','공립']];
const scripts=['beagu-communication-court-v11406','beagu-pocket-court-v2','personal-discovery-v1',
 'school-search-card-v1','unified-discovery-v1','beagu-home-navigation-v1','beagu-home-school-search-v1'];
const html=fs.readFileSync(path.join(root,'index.html'),'utf8')
 .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
 .replace('</body>',scripts.map(name=>'<script src="js/'+name+'.js"></script>').join('')+'</body>');
const key='beagu-home-search-terms-v1';
async function run(browser,width){
 const page=await browser.newPage({viewport:{width,height:840},hasTouch:width<768,serviceWorkers:'block'});
 try{
  const errors=[],unexpected=[];
  page.setDefaultTimeout(4500);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
   window.BeaguPublic={buildIndex:()=>new Map(),values:()=>[]};
   window.BeaguHonorUI={readPublicHistory:async()=>({schoolIdsByYear:{}}),historicalCard(){}};
   window.BeaguPublicSchoolBasics2026={render(){},load:async()=>({})};
   window.confirms=0;
   document.addEventListener('submit',e=>{if(e.target.matches('.beagu-home-school-search'))window.confirms++;},true);
   localStorage.setItem('beagu-visitor-v1','11111111-1111-4111-8111-111111111111');
  });
  await page.route('**/*',r=>{
   const u=new URL(r.request().url()),f=u.pathname.slice(1);
   if(u.origin===site){
    if(f==='index.html')return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
    if(f==='data/public-compare-school-directory-v1.json')return r.fulfill({json:{
     schema_version:2,source:'public.schools',generated_at:'2026-12-20',count:rows.length,rows}});
    if(f==='data/public-lv0-percentiles-v1.2.json')return r.fulfill({json:{}});
    if(f==='search-lv1.html')return r.fulfill({contentType:'text/html',body:'<script>parent.postMessage({type:"beagu-home-search-page",page:0},location.origin)</script>'});
    if(/^(?:js|styles|css)\/[\w.-]+\.(?:css|js)$/.test(f)&&fs.existsSync(path.join(root,f)))return r.fulfill({path:path.join(root,f)});
   }
   if(['xhr','fetch'].includes(r.request().resourceType()))unexpected.push(f);
   return r.abort();
  });
  await page.goto(site+'/index.html');
  const input=page.locator('#homeSchoolSearch'),list=page.locator('#beaguUnifiedSuggestions');
  const history=list.locator('[data-kind=history]'),stored=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'[]'),key);
  const select=option=>width<768?option.tap():option.click();
  const summary=page.locator('#homeSchoolResultCount');
  await input.focus();
  assert.equal(await list.isVisible(),false);
  await input.fill('가상바');
  assert.deepEqual(await stored(),[]);
  await select(list.locator('[data-kind=school]'));
  await page.locator('#beaguUnifiedCards > [data-unified-source=search]').waitFor();
  assert.equal(await input.inputValue(),rows[0][1]);
  assert.equal(await page.evaluate(()=>window.confirms),1);
  assert.equal(await list.isVisible(),false);
  assert.equal(await page.locator('#beaguUnifiedDiscovery').isVisible(),true);
  assert.equal((await stored())[0].q,rows[0][1]);
  await input.fill('가상바');
  assert.equal(await list.getByRole('option').count(),1,'same public school is not duplicated');
  assert.match(await list.innerText(),/지난 검색어/);
  await input.fill('가상없는학교');
  await input.press('Enter');
  await summary.filter({hasText:'검색 결과가 없습니다'}).waitFor();
  assert.equal((await stored())[0].q,'가상없는학교');
  await page.reload();
  await input.focus();
  assert.equal(await list.isVisible(),false,'empty focus never lists history');
  await input.fill('없는');
  assert.equal(await history.count(),1);
  await select(history);
  await summary.filter({hasText:'검색 결과가 없습니다'}).waitFor();
  assert.equal(await input.inputValue(),'가상없는학교');
  assert.equal(await page.evaluate(()=>window.confirms),1);
  assert.equal((await stored()).length,2);
  await input.fill('동명가상');
  assert.equal(await list.locator('[data-kind=school]').count(),2);
  await input.fill('대한');
  await input.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#beaguRegionQuery').inputValue(),'대한민국');
  assert.equal(await page.locator('#beaguUnifiedDiscovery').isVisible(),true);
  assert.equal((await stored())[0].q,'대한민국');
  if(width>768){
   await page.evaluate(k=>{
    const now=Date.now();
    localStorage.setItem(k,JSON.stringify([{q:'만료',at:now-90*86400000},...Array.from({length:29},(_,n)=>({q:'보관'+n,at:now-n}))]));
   },key);
   await input.fill('만');
   assert.equal(await history.count(),0);
   assert.equal((await stored()).length,29);
   await page.evaluate(()=>document.getElementById('beaguLevelState').dataset.level='1');
   for(const q of ['새학교','다른학교']){
    await input.fill(q);await input.press('Enter');
    await page.waitForFunction(([k,t])=>JSON.parse(localStorage.getItem(k))[0]?.q===t,[key,q]);
   }
   const saved=await stored();
   assert.equal(saved.length,30);
   assert.ok(saved.every(x=>x.q!=='보관28'&&Object.keys(x).sort().join(',')==='at,q'));
   await page.evaluate(()=>BeaguPersonalFeedHistory.setPaused(true));
   await input.fill('다른');
   assert.equal(await history.count(),0);
   await input.fill('대한민국');await input.press('Enter');
   assert.deepEqual(await stored(),saved);
   page.once('dialog',d=>d.accept());
   await page.locator('[data-unified-clear]').evaluate(b=>b.click());
   assert.deepEqual(await stored(),[]);
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(unexpected,[]);
  console.log(width+'px home suggestions and local history PASS');
 }finally{await page.close();}
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.BEAGU_CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{for(const width of [1365,390])await run(browser,width);}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
