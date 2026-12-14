'use strict';
// Exercise the real desktop row manager, source producers and canonical cards.
// Synthetic public assets and signed-response fixtures never contact production.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const captureDir=process.env.BEAGU_TOPIC_CAPTURE_DIR||path.join(root,'artifacts/topic-rows');
const origin='http://desktop-topic-fixture.invalid';
const scripts=[
 'js/beagu-communication-court-v11406.js','js/personal-discovery-v1.js',
 'js/school-search-card-v1.js','js/unified-discovery-v1.js','js/beagu-quiet-home-v1.js',
 'js/beagu-home-topic-rows-v1.js','js/beagu-mixed-home-feed-v1.js',
 'js/personal-discovery-ui-v1.js','js/region-personal-feed-v1.js'
];
const provinces=['부산','강원','충북','경북','경기','전남'];
const prefixes=['부산광역시','강원특별자치도','충청북도','경상북도','경기도','전라남도'];
const rows=Array.from({length:288},(_,i)=>{
 const office=Math.floor(i/8),province=Math.floor(office/6);
 return [String(7100000+i),'탐색검증초등학교 '+i,provinces[province],prefixes[province]+'검증'+office+'교육지원청','공립'];
});
const students=i=>i===0?500:80+(i*73)%1600;
const percentile=i=>i===0?50:(i*19)%101;
const directory={schema_version:2,source:'public.schools',generated_at:'2026-12-14T00:00:00Z',count:rows.length,rows};
const historyData={updated:'2026-12-14',rows:rows.map((r,i)=>({school_id:r[0],percentiles:[percentile(i),percentile(i),percentile(i)]}))};
const schoolId=n=>String(7100000+n);
const settle=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const row= (page,id)=>page.locator('[data-row-topic="'+id+'"]');
const track=(page,id)=>row(page,id).locator('[data-topic-viewport]');
const cards=(page,id)=>track(page,id).locator('[data-unified-source]');
async function captureFailure(page,label,error){
 try{
  fs.mkdirSync(captureDir,{recursive:true});
  const state=await page.evaluate(()=>({width:innerWidth,scrollX,scrollY,documentWidth:document.documentElement.scrollWidth,flags:{...document.documentElement.dataset},rows:[...document.querySelectorAll('[data-row-topic]')].map(row=>({topic:row.dataset.rowTopic,text:row.innerText.slice(0,600),cards:row.querySelectorAll('[data-unified-source]').length})),body:document.body.innerText.slice(0,2000)}));
  fs.writeFileSync(path.join(captureDir,label+'.json'),JSON.stringify({message:String(error),stack:error.stack,url:page.url(),state},null,2));
  await page.screenshot({path:path.join(captureDir,label+'.png')});
 }catch(captureError){console.error('Capture unavailable:',String(captureError));}
}

async function fixture(browser,{tier=1,seed=true,holdPercentiles=false,denyPercentiles=false}={}){
 const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 const errors=[],unexpected=[],requests=[];
 let releaseProtected;
 const held=new Promise(resolve=>{releaseProtected=resolve;});
 let didHold=false;
 await context.addInitScript(({rows,tier,seed})=>{
  const visitor='11111111-1111-4111-8111-111111111111';
  localStorage.setItem('beagu-visitor-v1',visitor);
  if(tier)localStorage.setItem('beagu-level-session-v1','a'.repeat(64));
  if(seed)localStorage.setItem('beagu-personal-feed-v1:'+visitor,JSON.stringify({schema:1,paused:false,schools:[{id:rows[0][0],at:Date.now()}],regions:[{id:rows[0][2]+'\u001f'+rows[0][3],at:Date.now()}]}));
  window.fixtureTier=tier;
  window.SUPABASE_URL='http://desktop-topic-fixture.invalid';
  window.BeaguVerifyLevelSession=async()=>({ok:true,json:async()=>({level:window.fixtureTier,provisional:false,expires_at:'2099-01-01T00:00:00Z'})});
  const profiles=new Map(rows.map((r,i)=>[r[0],{student_count:i===0?500:80+(i*73)%1600,teacher_total:20+(i%20),male_teacher_ratio:20,second_grade_teacher_ratio:25}]));
  window.BeaguPublicSchoolBasics2026={
   index:async()=>profiles,
   render:(host,profile)=>{
    const facts=document.createElement('div');facts.className='glory-facts';
    for(const [label,key] of [['학생 수','student_count'],['교원 수','teacher_total']]){
     const fact=document.createElement('div');fact.className='glory-fact';fact.dataset.factKey=key;
     const title=document.createElement('span');title.className='glory-fact-label';title.textContent=label;
     const value=document.createElement('strong');value.className='glory-fact-value';value.textContent=typeof profile?.[key]==='number'?profile[key].toLocaleString('ko-KR')+'명':'자료 없음';
     fact.append(title,value);facts.append(fact);
    }
    host.replaceChildren(facts);
   }
  };
  window.BeaguPublic={buildIndex:data=>new Map(data.rows.map(r=>[r.school_id,r])),values:entry=>entry?.percentiles||[]};
  window.BeaguHonorUI={
   readPublicHistory:async()=>({schoolIdsByYear:{2023:rows.map(r=>r[0]),2024:rows.map(r=>r[0]),2025:rows.map(r=>r[0])}}),
   historicalCard:()=>{},publicParticipation:()=>({complete:true,years:[2023,2024,2025],count:3})
  };
 },{rows,tier,seed});
 const html=read('index.html').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
  .replace(/<\/body>/i,scripts.map(p=>'<script src="/'+p+'"></script>').join('\n')+'</body>');
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),p=url.pathname.slice(1);
  if(url.origin!==origin){if(['script','fetch','xhr'].includes(request.resourceType()))unexpected.push(url.href);return route.abort();}
  if(p==='index.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
  if(scripts.includes(p))return route.fulfill({contentType:'application/javascript; charset=utf-8',body:read(p)});
  if(/^(styles|css)\/[a-zA-Z0-9._/-]+\.css$/.test(p)&&!p.includes('..')&&fs.existsSync(path.join(root,p)))return route.fulfill({contentType:'text/css; charset=utf-8',body:read(p)});
  if(p==='data/public-compare-school-directory-v1.json'){requests.push({kind:'directory'});return route.fulfill({json:directory});}
  if(p==='data/public-lv0-percentiles-v1.2.json'){requests.push({kind:'history'});return route.fulfill({json:historyData});}
  if(p.startsWith('functions/v1/')){
   const body=request.postDataJSON();requests.push({kind:'api',body});
   if(body.action==='percentiles'){
    if(holdPercentiles&&!didHold){didHold=true;await held;}
    if(denyPercentiles)return route.fulfill({status:403,json:{error:'denied'}});
    return route.fulfill({json:{values:Object.fromEntries(body.schoolIds.map((id,i)=>[id,i===0?0:i===1?null:97.3]))}});
   }
   if(body.action==='region_engagement_state')return route.fulfill({json:{status:'ready',regions:[]}});
   unexpected.push(p+':'+body.action);return route.fulfill({status:500,json:{error:'unexpected fixture action'}});
  }
  if(['script','fetch','xhr'].includes(request.resourceType()))unexpected.push(p);
  return route.abort();
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(origin+'/index.html');
  await page.waitForFunction(()=>document.documentElement.dataset.homeTopicRows==='1'&&document.querySelectorAll('[data-row-topic]').length>=4);
  await cards(page,'school-size').first().waitFor({state:'visible'});
  await cards(page,'region-interest').first().waitFor({state:'visible'});
  await settle(page);
  return {context,page,errors,unexpected,requests,releaseProtected,didHold:()=>didHold};
 }catch(error){await captureFailure(page,'startup-failure',error);releaseProtected();await context.close();throw error;}
}

async function run(){
 const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});
 try{
  const f=await fixture(browser),{page}=f;
  try{
   const initial=await page.locator('[data-row-topic]').evaluateAll(es=>es.map(e=>e.dataset.rowTopic));
   assert.deepEqual(initial.slice(0,4),['school-size','school-culture','region-interest','region-similar'],'first rows follow the requested subject order');
   assert.equal(new Set(initial).size,initial.length,'no duplicate row topics');
   const orderedIds=async topic=>cards(page,topic).evaluateAll(es=>es.map(e=>e.dataset.schoolId));
   const sizes=await orderedIds('school-size'),cultures=await orderedIds('school-culture');
   assert.ok(sizes.length>=4&&cultures.length>=4,'both seeded school subjects contain real cards');
   assert.notDeepEqual(sizes.slice(0,4),cultures.slice(0,4),'different subjects genuinely change school ranking');
   const sizeDistances=sizes.map(id=>Math.abs(Math.log((students(Number(id)-7100000)+25)/(students(0)+25))));
   const cultureDistances=cultures.map(id=>Math.abs(percentile(Number(id)-7100000)-percentile(0)));
   assert.ok(sizeDistances.every((v,i)=>!i||v>=sizeDistances[i-1]-1e-8),'size row sorted by similarity to the visited school');
   assert.ok(cultureDistances.every((v,i)=>!i||v>=cultureDistances[i-1]-1e-8),'culture row sorted by authorized historical similarity');
   assert.ok(!sizes.includes(schoolId(0))&&!cultures.includes(schoolId(0)),'recommendations exclude the seed school');
   for(const width of [769,1024,1280,1440,1920,2560]){
    await page.setViewportSize({width,height:900});await page.evaluate(()=>{scrollTo(0,0);for(const rail of document.querySelectorAll('[data-topic-viewport]'))rail.scrollLeft=0;});await settle(page);
    const geometry=await track(page,'school-size').evaluate(el=>{
     const r=el.getBoundingClientRect(),children=[...el.querySelectorAll('[data-unified-source]')];
     return {width:r.width,full:children.filter(c=>{const b=c.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1;}).length,visible:children.filter(c=>{const b=c.getBoundingClientRect();return b.left<r.right-1&&b.right>r.left+1;}).length,overflow:document.documentElement.scrollWidth-innerWidth,cardTop:children[0].getBoundingClientRect().top,header:document.querySelector('.beagu-unified-header').getBoundingClientRect().top};
    });
    assert.ok(geometry.full>=2&&geometry.full<=4&&geometry.visible<=4,'at most four cards visible at '+width+': '+JSON.stringify(geometry));
    if(width>=1024)assert.equal(geometry.full,4,'four desktop cards at '+width);
    assert.ok(geometry.overflow<=2,'no page horizontal overflow at '+width);
    assert.ok(geometry.cardTop<=320,'first themed cards are directly beneath search at '+width);
    assert.ok(Math.abs(geometry.header)<=2,'search header begins at viewport top');
   }
   await page.setViewportSize({width:1440,height:900});await settle(page);
   const rail=track(page,'school-size');
   const before=await cards(page,'school-size').count();
   assert.ok(await rail.evaluate(el=>el.scrollWidth>el.clientWidth),'native horizontal scroll available before pressing an arrow');
   await rail.evaluate(el=>{el.scrollLeft=el.scrollWidth-el.clientWidth;});
   await page.waitForFunction(n=>document.querySelectorAll('[data-row-topic="school-size"] [data-unified-source]').length>n,before);
   const after=await cards(page,'school-size').count();
   assert.ok(after>before&&after<=before+12,'horizontal scrolling appends a bounded next page');
   const ids=await orderedIds('school-size');assert.equal(new Set(ids).size,ids.length,'horizontal pages never repeat a school within a row');
   const right=await rail.evaluate(el=>el.scrollLeft);
   await row(page,'school-size').locator('[data-topic-prev]').click();
   await page.waitForFunction(x=>document.querySelector('[data-row-topic="school-size"] [data-topic-viewport]').scrollLeft<x,right);
   await rail.focus();await rail.press('ArrowRight');
   await page.waitForFunction(()=>document.querySelector('[data-row-topic="school-size"] [data-topic-viewport]').scrollLeft>0);
   await page.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight));
   await page.waitForFunction(n=>document.querySelectorAll('[data-row-topic]').length>n,initial.length);
   const expanded=await page.locator('[data-row-topic]').evaluateAll(es=>es.map(e=>e.dataset.rowTopic));
   assert.equal(new Set(expanded).size,expanded.length,'vertical progression adds unique subjects');
   assert.ok(expanded.length>initial.length,'vertical scroll discovers more rows');
   const sticky=await page.locator('.beagu-unified-header').boundingBox();assert.ok(Math.abs(sticky.y)<=2,'search remains fixed at top while reading later rows');
   assert.equal(await page.locator('#homeSchoolSearch').count(),1,'one original search input');
   assert.equal(await page.evaluate(()=>{const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);return new Set(ids).size===ids.length;}),true,'no duplicate DOM IDs');
   if(captureDir){
    fs.mkdirSync(captureDir,{recursive:true});
    await page.evaluate(()=>scrollTo(0,0));await settle(page);
    await page.screenshot({path:path.join(captureDir,'desktop-topic-rows-1440.png')});
   }
   await page.locator('[data-discovery-mode="school"]').click();
   await page.waitForFunction(()=>document.documentElement.dataset.homeTopicRows!=='1');
   await page.locator('#beaguUnifiedCards > [data-unified-source="school"]').first().waitFor({state:'visible'});
   assert.equal(await page.locator('[data-row-topic]').count(),0,'filter transitions remove row surfaces');
   await page.locator('[data-discovery-mode="all"]').click();
   await page.waitForFunction(()=>document.documentElement.dataset.homeTopicRows==='1');
   await cards(page,'school-size').first().waitFor({state:'visible'});
   await page.locator('#homeSchoolSearch').fill('대한민국');await page.locator('#homeSchoolSearch').press('Enter');
   await page.waitForFunction(()=>document.documentElement.dataset.unifiedQuery==='1'&&document.documentElement.dataset.homeTopicRows!=='1');
   assert.equal(await page.locator('[data-row-topic]').count(),0,'submitted search does not retain recommendation cards');
   await page.locator('#homeSchoolSearch').fill('');
   await page.waitForFunction(()=>document.documentElement.dataset.homeTopicRows==='1');
   await cards(page,'school-size').first().waitFor({state:'visible'});
   await page.setViewportSize({width:390,height:844});
   await page.waitForFunction(()=>document.documentElement.dataset.homeTopicRows!=='1');
   await page.locator('#beaguUnifiedCards > [data-unified-source="school"]').first().waitFor({state:'visible'});
   assert.equal(await page.locator('[data-row-topic]').count(),0,'mobile uses the existing ordinary feed');
   assert.equal(await page.locator('#beaguUnifiedCards').evaluate(el=>getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length),1,'mobile single-column contract');
   assert.equal(await page.locator('main #homeSchoolSearch').count(),1,'original mobile search restored');
   if(captureDir){await page.evaluate(()=>scrollTo(0,0));await settle(page);await page.screenshot({path:path.join(captureDir,'mobile-feed-390.png')});}
   await page.setViewportSize({width:1440,height:900});
   await page.waitForFunction(()=>document.documentElement.dataset.homeTopicRows==='1');
   await cards(page,'school-size').first().waitFor({state:'visible'});
   await page.waitForFunction(()=>[...document.querySelectorAll('[data-row-topic="school-size"] [data-year="2026"] .glory-year-value')].some(e=>e.textContent==='97.3%'));
   assert.ok((await row(page,'school-size').locator('[data-year="2026"] .glory-year-value').allTextContents()).includes('0.0%'),'a confirmed zero remains a numeric value');
   assert.ok((await row(page,'school-size').locator('[data-year="2026"] .glory-year-value').allTextContents()).some(s=>/미공개|자료 없음|백분위 없음/.test(s)),'missing authorized values are not manufactured as zero');
   const immediate=await page.evaluate(()=>{
    fixtureTier=0;localStorage.removeItem('beagu-level-session-v1');dispatchEvent(new StorageEvent('storage',{key:'beagu-level-session-v1'}));
    return document.querySelectorAll('[data-access-level="1"],[data-access-level="2"]').length;
   });
   assert.equal(immediate,0,'logout removes all verified cards synchronously, including nested rails');
   await cards(page,'school-size').first().waitFor({state:'visible'});
   assert.equal(await page.locator('[data-access-level="1"],[data-access-level="2"]').count(),0);
   assert.doesNotMatch(await page.locator('#beaguUnifiedCards').innerText(),/97\.3%/,'late verified values cannot survive logout');
   assert.ok(await row(page,'school-culture').innerText().then(s=>/Lv\.1|인증|참여/.test(s)),'unavailable culture similarity has an honest access state');
   assert.ok(await page.locator('[data-row-topic] .region-feed-score').evaluateAll(es=>es.every(e=>e.dataset.cardScoreState==='status')),'locked region averages stay missing, not zero');
   assert.equal(f.requests.filter(x=>x.kind==='directory').length,1,'shared school directory stays a single request');
   assert.deepEqual(f.errors,[],'no uncaught browser errors');assert.deepEqual(f.unexpected,[],'no unintended network actions');
   console.log('DESKTOP TOPIC ROWS PASS: real school/region producers, distinct similarity, 6 widths, both scrolling axes, sticky search, search/mobile fallback and immediate logout cleanup');
  }catch(error){await captureFailure(page,'desktop-topic-failure',error);throw error;}finally{await f.context.close();}
  const delayed=await fixture(browser,{holdPercentiles:true});
  try{
   await delayed.page.waitForFunction(()=>document.querySelector('[data-access-level="1"]'));
   assert.ok(delayed.didHold(),'a protected card response is held in flight');
   await delayed.page.evaluate(()=>{fixtureTier=0;localStorage.removeItem('beagu-level-session-v1');dispatchEvent(new Event('beagu:participation-logged-out'));});
   delayed.releaseProtected();
   await cards(delayed.page,'school-size').first().waitFor({state:'visible'});await settle(delayed.page);
   assert.equal(await delayed.page.locator('[data-access-level="1"],[data-access-level="2"]').count(),0);
   assert.doesNotMatch(await delayed.page.locator('#beaguUnifiedCards').innerText(),/97\.3%/,'late response after logout cannot restore protected rows');
   assert.deepEqual(delayed.errors,[]);assert.deepEqual(delayed.unexpected,[]);
   console.log('DESKTOP TOPIC RACE PASS: delayed authorized response discarded after logout');
  }catch(error){await captureFailure(delayed.page,'delayed-topic-failure',error);throw error;}finally{delayed.releaseProtected();await delayed.context.close();}
  const denied=await fixture(browser,{denyPercentiles:true});
  try{
   await denied.page.waitForFunction(()=>document.querySelector('[data-row-topic="school-size"] [data-access-level="0"]'));
   assert.equal(await denied.page.locator('[data-topic-source="school"] [data-access-level="1"],[data-topic-source="school"] [data-access-level="2"]').count(),0,'a denied school batch clears every school row');
   assert.ok(denied.requests.some(r=>r.kind==='api'&&r.body.action==='percentiles'),'the denial fixture reached the signed endpoint');
   assert.doesNotMatch(await denied.page.locator('[data-topic-source="school"]').allTextContents().then(x=>x.join(' ')),/97\.3%/);
   assert.deepEqual(denied.errors,[]);assert.deepEqual(denied.unexpected,[]);
   console.log('DESKTOP TOPIC DENIAL PASS: denied batch rebuilds school shelves at public access');
  }catch(error){await captureFailure(denied.page,'denied-topic-failure',error);throw error;}finally{await denied.context.close();}
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
