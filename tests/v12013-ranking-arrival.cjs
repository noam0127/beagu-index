/* Isolated browser fixtures: real production ranking renderers and stylesheet; no network. */
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
module.exports=async(browser,root)=>{
 const css=path.join(root,'styles/beagu-school-interest-v1.css');
 for(const width of [390,1280])for(const reducedMotion of ['no-preference','reduce'])for(const kind of ['school','region']){
  const ctx=await browser.newContext({viewport:{width,height:900},reducedMotion});
  try{
   await ctx.route('**/*',r=>r.abort());
   const page=await ctx.newPage();
   const school=kind==='school';
   await page.setContent(school?'<div id="beaguLevelState" data-level="0"></div><section id="beaguInterest" class="beagu-interest" data-interest-top-ten="true"><ol class="beagu-interest-list" data-interest-list></ol><p data-interest-status></p><span data-interest-updated></span></section>':'<div id="regionPanel"></div><select id="regionSelect"></select><select id="officeSelect"></select><section id="beaguRegionInterest" class="beagu-interest"><h2 id="beaguRegionInterestTitle"></h2><ol class="beagu-interest-list" data-region-interest-list></ol><p data-region-interest-status></p></section>');
   await page.addStyleTag({path:css});
   await page.evaluate(school=>{
    window.rankCalls=0;window.rankFail=false;window.rankTicks=[];
    window.setInterval=(fn,ms)=>{if(ms===900000)window.rankTicks.push(fn);return 1};
    const make=()=>Array.from({length:10},(_,i)=>school?{school_id:String(1000000+i),school_name:'학교 '+(i+1),region:'경기'}:{region:'경기',office:'경기도테스트'+(i+1)+'교육지원청'});
    window.fetch=async()=>{window.rankCalls++;return {ok:!window.rankFail,status:window.rankFail?500:200,json:async()=>({rising:make()})}};
    window.supabaseClient={rpc:async()=>{window.rankCalls++;return {data:make(),error:window.rankFail?{code:'500'}:null}}};
   },school);
   await page.addScriptTag({path:path.join(root,'js',school?'beagu-school-interest-v1.js':'beagu-region-interest-v1.js')});
   const rows=page.locator('.beagu-interest-item');
   await page.waitForFunction(()=>document.querySelectorAll('.beagu-interest-item').length===10);
   const check=async()=>{
    const v=await rows.evaluateAll(es=>es.map(e=>({rank:e.querySelector('.beagu-interest-rank').textContent,name:getComputedStyle(e).animationName,delay:parseFloat(getComputedStyle(e).animationDelay),duration:parseFloat(getComputedStyle(e).animationDuration),marked:e.classList.contains('beagu-rank-arrival')})));
    assert.deepEqual(v.map(x=>x.rank),Array.from({length:10},(_,i)=>String(i+1)));
    if(reducedMotion==='reduce')assert.ok(v.every(x=>x.name==='none'&&!x.marked),'reduced motion');
    else{assert.ok(v.every((x,i)=>x.name==='beaguRankArrival'&&Math.abs(x.delay-i*.06)<.001&&Math.abs(x.duration-.2)<.001&&x.marked),'stagger '+JSON.stringify(v));}
   };
   await check();
   await page.evaluate(()=>{window.firstRank=document.querySelector('.beagu-interest-item');for(const e of document.querySelectorAll('.beagu-rank-arrival'))for(const a of e.getAnimations())a.finish();});
   if(reducedMotion==='no-preference')assert.ok(await rows.evaluateAll(es=>es.every(e=>getComputedStyle(e).transform==='none'&&getComputedStyle(e).opacity==='1')),'settled cards retain static layout');
   if(school){await page.evaluate(()=>window.dispatchEvent(new Event('beagu:level-state-updated')));assert.ok(await rows.evaluateAll(es=>es.every(e=>!e.classList.contains('beagu-rank-arrival'))),'auth rerender does not replay');}
   await page.evaluate(()=>{window.firstRank=document.querySelector('.beagu-interest-item');window.rankTicks[0]()});
   await page.waitForFunction(()=>window.rankCalls===2&&document.querySelector('.beagu-interest-item')!==window.firstRank);
   await check();
   if(school){for(const level of ['0','1','2']){await page.evaluate(level=>{document.getElementById('beaguLevelState').dataset.level=level;window.dispatchEvent(new Event('beagu:level-state-updated'));},level);assert.equal(await rows.first().locator('a').getAttribute('href'),'school-report.html?school_id=1000000');}}else{await page.evaluate(()=>{const select=document.getElementById('regionSelect');select.add(new Option('경기','경기'));select.addEventListener('change',e=>{window.clickedRegion={region:select.value,office:e.detail?.rankingOffice};});});await rows.first().locator('button').click();assert.deepEqual(await page.evaluate(()=>window.clickedRegion),{region:'경기',office:'경기도테스트1교육지원청'});}
   await page.evaluate(()=>{window.rankFail=true;window.firstRank=document.querySelector('.beagu-interest-item');window.rankTicks[0]()});
   await page.waitForFunction(()=>window.rankCalls===3);
   if(school){await page.waitForFunction(()=>document.querySelector('[data-interest-updated]').textContent.includes('못했습니다'));assert.equal(await page.evaluate(()=>document.querySelector('.beagu-interest-item')===window.firstRank),true,'failed refresh retains existing school rows');}
   else await page.waitForFunction(()=>document.querySelectorAll('.beagu-interest-item').length===0);
   if(!school){
    await page.evaluate(()=>{document.body.className='beagu-page-lv1';const badge=document.createElement('div');badge.id='beaguLevelState';badge.dataset.level='1';document.body.append(badge);window.rankFail=false;window.rankCalls=0;Object.defineProperty(window,'sessionStorage',{configurable:true,value:{getItem:()=> 'a'.repeat(64)}});window.fetch=async()=>({ok:true,json:async()=>({rising:[{region:'경기',office:'경기도테스트1교육지원청',selections:8,growth:3}]})});window.dispatchEvent(new Event('beagu:level-state-change'));});
    await page.locator('.beagu-interest-number').waitFor();assert.equal(await page.locator('.beagu-interest-number').textContent(),'최근 8회 · ↑ +3회');
    assert.equal(await page.locator('[data-region-interest-list]').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),width<=768?2:5);
    await page.evaluate(()=>{document.getElementById('beaguLevelState').dataset.level='2';window.dispatchEvent(new Event('beagu:level-state-change'));});assert.equal(await page.locator('.beagu-interest-number').count(),1);
    await page.evaluate(()=>{document.getElementById('beaguLevelState').dataset.level='0';window.dispatchEvent(new Event('beagu:level-state-change'));});assert.equal(await page.locator('.beagu-interest-number').count(),0);
   }
   console.log('PASS rank arrival '+kind+' '+width+' '+reducedMotion);
  }finally{await ctx.close()}
 }
};
