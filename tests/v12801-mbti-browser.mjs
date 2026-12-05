import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium,webkit} from 'playwright';
// Existing browser CI toolchain only. All requests are intercepted; no live data.
const read=p=>fs.readFileSync(p,'utf8');
const files=new Set(['school-mbti.html','styles/beagu-communication-court-v11406.css','styles/beagu-harmonious-court-v11500.css','styles/beagu-level-state-v1.css','styles/beagu-mbti-guide-v12311.css','js/beagu-mbti-guide-v12311.js','js/mbti-evidence-page-v12801.mjs','js/mbti-evidence-controller-v12801.mjs','js/mbti-evidence-view-v12801.mjs']);
const pageSource=read('js/mbti-evidence-page-v12801.mjs');
assert.equal(pageSource.split('const ENABLE_REVIEW_VIEW=false;').length,2);
const sample={status:'ready',level:2,edition:'2026:1001:30',asOf:'2026-01-01',source:'registered_2026_edited_sheet',classifiedSchools:30,types:{ISFP:{schools:15,satisfaction:{schools:12,mean:4},retention:null,features:[{questionId:'Q01',row:-1,question:'가상 문항',choice:'그렇다',kind:'school_weighted_choice_rate',schools:12,mean:60,overall:50}]}}};
for(const engine of [chromium,webkit]){
 const browser=await engine.launch({headless:true});
 try{
  for(const width of [390,1280]){
   const page=await browser.newPage({viewport:{width,height:844}});
   let enabled=false;
   await page.addInitScript(({sample})=>{
    localStorage.setItem('beagu-level-session-v1','a'.repeat(64));
    window.fixtureCalls=0;window.fixtureLevel=2;
    window.BeaguVerifyLevelSession=async()=>Response.json({level:window.fixtureLevel,provisional:false});
    window.fetch=async(url,opts)=>{
     if(String(url).endsWith('/functions/v1/beagu-school-culture-v1')&&JSON.parse(opts.body).action==='aggregate'){
      window.fixtureCalls++;return Response.json(sample);
     }
     throw Error('network disabled');
    };
   },{sample});
   await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='http://fixture.invalid')return route.abort();
    const path=url.pathname.slice(1);
    if(path==='js/beagu-level-state-v1.js')return route.fulfill({contentType:'application/javascript',body:"const b=document.getElementById('beaguLevelState');b.dataset.level='2';b.dataset.provisional='false';"});
    if(path==='js/beagu-communication-court-v11406.js')return route.fulfill({contentType:'application/javascript',body:''});
    if(!files.has(path))return route.abort();
    const body=path==='js/mbti-evidence-page-v12801.mjs'&&enabled?pageSource.replace('const ENABLE_REVIEW_VIEW=false;','const ENABLE_REVIEW_VIEW=true;'):read(path);
    return route.fulfill({contentType:path.endsWith('.html')?'text/html; charset=utf-8':path.endsWith('.css')?'text/css; charset=utf-8':'application/javascript; charset=utf-8',body});
   });
   await page.goto('http://fixture.invalid/school-mbti.html#ISFP');
   assert.equal(await page.locator('#mbtiEvidenceRefresh').isVisible(),false);
   assert.equal(await page.evaluate(()=>window.fixtureCalls),0);
   assert.equal(await page.locator('.mbti-grid details').count(),16);
   await page.waitForFunction(()=>document.getElementById('ISFP').open);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   enabled=true;
   await page.reload();await page.locator('#mbtiEvidenceRefresh').waitFor({state:'visible'});
   assert.equal(await page.evaluate(()=>window.fixtureCalls),0);
   await page.locator('#mbtiEvidenceRefresh').click();
   await page.waitForFunction(()=>document.querySelector('#ISFP .mbti-kpis dd')?.textContent==='15개교');
   assert.deepEqual(await page.locator('#ISFP .mbti-kpis dd').allTextContents(),['15개교','50.0%','4.00 / 5','—']);
   assert.match(await page.locator('#ISFP [data-mbti-live]').last().innerText(),/가상 문항/);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
   await page.evaluate(()=>{window.fixtureLevel=1;window.dispatchEvent(new CustomEvent('beagu:level-state-updated',{detail:{level:1}}));});
   assert.deepEqual(await page.locator('#ISFP .mbti-kpis dd').allTextContents(),['—','—','—','—']);
   assert.equal(await page.locator('[data-mbti-live]').count(),0);
   const before=await page.evaluate(()=>window.fixtureCalls);
   await page.locator('#mbtiEvidenceRefresh').click();
   await page.waitForTimeout(100);
   assert.equal(await page.evaluate(()=>window.fixtureCalls),before);
   await page.close();
  }
 }finally{await browser.close();}
}
console.log('PASS R13 MBTI actual page Chromium/WebKit 390/1280, default locked, synthetic projection and downgrade');
