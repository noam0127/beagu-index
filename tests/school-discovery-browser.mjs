import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import fs from 'node:fs';
const script=fs.readFileSync('js/school-discovery-v1.js','utf8');
const style=fs.readFileSync('styles/school-discovery-v1.css','utf8');
const feed=fs.readFileSync('js/today-school-feed-v1.js','utf8');
for(const engine of [chromium,webkit]){
 const b=await engine.launch({headless:true,...(engine===chromium&&process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});
 try{
 const page=await b.newPage({viewport:{width:390,height:844}});
 await page.route('**/*',route=>route.request().url()==='https://fixture.invalid/'?route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><main id="mainContent"><section id="reportSimilarSchools" hidden></section><section id="beaguTodaySchoolFeed"><h2>오늘의 학교</h2><p class="discovery-description"></p><ul class="discovery-list"></ul><p class="discovery-status"></p></section></main>'}):route.abort());
 await page.goto('https://fixture.invalid/');
 await page.addStyleTag({content:style});
 await page.evaluate(()=>{
  const ids=Array.from({length:6000},(_,i)=>String(1000000+i));
  const data={schema_version:2,source:'public.schools',count:ids.length,generated_at:'2026-12-09T00:00:00Z',rows:ids.map((id,i)=>[id,'테스트학교 '+i,'지역','긴 이름의 교육지원청 예시','unused'])};
  window.SUPABASE_URL='https://fixture.invalid';window.calls=[];window.pending=[];
  window.ctx={id:ids[0],demo:false,index:new Map(ids.slice(0,7).map((id,i)=>[id,{percentiles:[40+i,50+i,60+i]}])),level:0,token:'',generation:1};
  window.BeaguPublicSchoolBasics2026={index:async()=>new Map(ids.slice(0,7).map((id,i)=>[id,{student_count:320+i}]))};
  window.fetch=async(url,opt)=>{
   if(url.startsWith('data/'))return {ok:true,json:async()=>data};
   if(url.includes('feed=today')){calls.push('feed');return {ok:true,json:async()=>({status:'ready',asOf:new Date(Date.now()+9*3600000).toISOString().slice(0,10),window:'previous7',rows:[{school_id:ids[1],school_name:'피드학교',region:'지역',visitors:999,visitor_digest:'must-not-render'}]})};}
   const body=JSON.parse(opt.body);calls.push(body.action);return new Promise(resolve=>pending.push(()=>resolve({ok:true,json:async()=>({status:'ready',level:2,year:2026,schoolId:body.schoolId,target:50,type:'ENFJ',edition:'2026:1:12',matches:[{schoolId:ids[1],value:51,type:'ENFJ'}]})})));
  };
  window.setLevel=level=>{ctx.level=level;ctx.token=level?'a'.repeat(64):'';ctx.generation++;if(level)localStorage.setItem('beagu-level-session-v1',ctx.token);else localStorage.removeItem('beagu-level-session-v1');BeaguSchoolDiscovery.update(()=>ctx);};
 });
 await page.addScriptTag({content:script});
 await page.addScriptTag({content:feed});
 await page.evaluate(()=>setLevel(0));
 const root=page.locator('#reportSimilarSchools'),tabs=root.locator('.discovery-tabs button'),rows=root.locator('.discovery-list li'),reveal=root.locator('.discovery-reveal');
 const show=async()=>{await reveal.waitFor();await reveal.click();await root.locator('.discovery-list li:visible').waitFor();assert.equal(await root.locator('.discovery-list li:visible').count(),1);};
 await show();assert.equal(await rows.count(),5);await reveal.click();assert.match(await root.locator('.discovery-progress').innerText(),/2 \/ 5/);
 for(let i=1;i<4;i++){await tabs.nth(i).click();assert.equal(await rows.count(),0);}
 assert.deepEqual(await page.evaluate(()=>calls.filter(x=>x!=='feed')),[]);
 await page.evaluate(()=>setLevel(1));await tabs.nth(1).click();await show();await root.locator('select').selectOption('2024');await show();
 await tabs.nth(2).click();assert.equal(await rows.count(),0);assert.deepEqual(await page.evaluate(()=>calls.filter(x=>x!=='feed')),[]);
 await page.evaluate(()=>setLevel(2));await page.waitForFunction(()=>pending.length===1);await page.evaluate(()=>pending.shift()());await show();assert.match(await rows.first().innerText(),/51백분위/);
 await tabs.nth(3).click();await page.waitForFunction(()=>pending.length===1);await page.evaluate(()=>pending.shift()());await show();assert.match(await rows.first().innerText(),/ENFJ/);
 await tabs.nth(2).click();await page.waitForFunction(()=>pending.length===1);await page.evaluate(()=>{setLevel(0);pending.shift()();});assert.equal(await rows.count(),0);
 await page.evaluate(()=>setLevel(1));await tabs.nth(1).click();await show();
 for(const width of [390,1280]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));for(const btn of await tabs.all())assert.ok((await btn.boundingBox()).height>=44);}
 const home=page.locator('#beaguTodaySchoolFeed');await home.locator('li').first().waitFor();assert.match(await home.innerText(),/최근 7일/);assert.doesNotMatch(await home.innerText(),/999|must-not-render/);
 await page.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow')));assert.equal(await page.evaluate(()=>calls.filter(x=>x==='feed').length),1);
 console.log('PASS discovery '+engine.name()+': actual DOM, 390/1280 layout, levels, delayed response and aggregate-only feed');
 }finally{await b.close();}
}
