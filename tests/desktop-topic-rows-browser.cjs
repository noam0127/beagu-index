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
 'js/beagu-school-subscription-v1.js','js/beagu-communication-court-v11406.js','js/beagu-pocket-court-v2.js','js/personal-discovery-v1.js',
 'js/school-search-card-v1.js','js/unified-discovery-v1.js','js/beagu-home-navigation-v1.js',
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
const recommendationIds=page=>page.evaluate(()=>Object.fromEntries(['school','region'].map(source=>[source,
 [...document.querySelectorAll('#beaguUnifiedCards [data-unified-source="'+source+'"]')].map(card=>source==='school'?card.dataset.schoolId:card.dataset.regionId)
])));
const storedHistory=page=>page.evaluate(()=>({
 history:BeaguPersonalFeedHistory.read(),
 storage:Object.fromEntries(Object.keys(localStorage).sort().map(key=>[key,localStorage.getItem(key)]))
}));
async function holdVerification(page){
 await page.evaluate(()=>{window.fixtureVerifyWaiters=0;window.fixtureVerifyGate=new Promise(resolve=>{window.fixtureReleaseVerification=resolve;});});
}
async function releaseVerification(page){
 await page.evaluate(()=>{window.fixtureVerifyGate=null;window.fixtureReleaseVerification?.();});
}
async function waitForRefresh(page,sources=['school','region']){
 await page.waitForFunction(sources=>document.querySelector('#beaguUnifiedToolbar [aria-pressed="true"]')?.getAttribute('aria-busy')==='false'&&
  sources.every(source=>document.querySelector('#beaguUnifiedCards [data-unified-source="'+source+'"]')),sources,{timeout:10000});
 await settle(page);
}
// Refreshing a narrow subject can exhaust that subject's finite fixture pool.
// Every available unseen candidate must precede a repeated candidate; broad
// rows still require a completely fresh page when their pools permit it.
function eligibleIds(source,topic){
 if(source==='school')return rows.flatMap((r,i)=>{
  if(!i)return [];
  const provinces='서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' ');
  const province=topic?.startsWith('school-province-')?provinces[Number(topic.slice('school-province-'.length))]:null;
  const keep=topic==='school-interest'?r[2]===rows[0][2]&&r[3]===rows[0][3]:topic==='school-small'?students(i)<200:topic==='school-medium'?students(i)>=200&&students(i)<600:topic==='school-large'?students(i)>=600:province?r[2]===province:true;
  return keep?[r[0]]:[];
 });
 const offices=[...new Set(rows.map(r=>r[2]+'\u001f'+r[3]))],provinces=[...new Set(rows.map(r=>r[2]+'\u001f'))];
 if(topic==='region-interest'||topic==='region-similar')return offices.slice(1);
 if(topic==='region-offices')return offices;
 if(topic==='region-provinces')return provinces;
 if(topic==='region-national')return ['national'];
 return offices.concat(provinces,'national');
}
async function assertFreshRecommendations(page,before,sources,label){
 const state=await page.evaluate(()=>{
  const identity=c=>c.dataset.unifiedSource==='school'?c.dataset.schoolId:c.dataset.regionId;
  return {ids:Object.fromEntries(['school','region'].map(source=>[source,[...document.querySelectorAll('#beaguUnifiedCards [data-unified-source="'+source+'"]')].map(identity)])),rows:[...document.querySelectorAll('[data-row-topic]')].map(row=>({source:row.dataset.topicSource,topic:row.dataset.rowTopic,ids:[...row.querySelectorAll('[data-unified-source]')].map(identity)}))};
 });
 const after=state.ids;
 for(const source of sources){
  assert.ok(after[source].length>0,label+': '+source+' recommendations are populated');
  assert.ok(after[source].every(Boolean),label+': '+source+' cards retain canonical IDs');
  assert.equal(new Set(after[source]).size,after[source].length,label+': '+source+' cards are unique');
  assert.notDeepEqual([...after[source]].sort(),[...before[source]].sort(),label+': '+source+' identities change, not only their order');
  const previous=new Set(before[source]),drawn=new Set();
  const topics=state.rows.filter(row=>row.source===source);
  for(const current of topics.length?topics:[{topic:null,ids:after[source]}]){
   // Ranked and signal shelves are deterministic by design: refreshing keeps
   // their top schools instead of rotating to unseen candidates.
   if(/^(school-beagu-|school-male-|school-second-|school-likes$|school-views$|school-sprout$|school-heart-similar$|school-subscription-similar$)/.test(current.topic||'')){current.ids.forEach(id=>drawn.add(id));continue;}
   const pool=eligibleIds(source,current.topic),wanted=Math.min(pool.filter(id=>!previous.has(id)&&!drawn.has(id)).length,current.ids.length);
   assert.ok(current.ids.every(id=>pool.includes(id)),label+': only eligible candidates in '+current.topic);
   assert.equal(current.ids.filter(id=>!previous.has(id)).length,wanted,label+': all available unseen candidates are used in '+current.topic);
   assert.ok(current.ids.slice(0,wanted).every(id=>!previous.has(id)),label+': unseen candidates precede repeats in '+current.topic);
   current.ids.forEach(id=>drawn.add(id));
  }
 }
 return after;
}
async function captureFailure(page,label,error,extra){
 try{
  fs.mkdirSync(captureDir,{recursive:true});
  const state=await page.evaluate(()=>({width:innerWidth,scrollX,scrollY,documentWidth:document.documentElement.scrollWidth,flags:{...document.documentElement.dataset},rows:[...document.querySelectorAll('[data-row-topic]')].map(row=>({topic:row.dataset.rowTopic,text:row.innerText.slice(0,600),cards:row.querySelectorAll('[data-unified-source]').length})),statuses:[...document.querySelectorAll('[data-feed-status],.unified-refresh-status')].map(n=>n.textContent),body:document.body.innerText.slice(0,2000)}));
  fs.writeFileSync(path.join(captureDir,label+'.json'),JSON.stringify({message:String(error),stack:error.stack,url:page.url(),state},null,2));
  console.log('::error title='+label+'::'+JSON.stringify({flags:state.flags,rows:state.rows.map(r=>({topic:r.topic,cards:r.cards})),statuses:state.statuses,extra}).replace(/%/g,'%25').replace(/\r/g,'%0D').replace(/\n/g,'%0A'));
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
  try{localStorage.setItem('beagu_first_visit_tour_v1',JSON.stringify({done:true,reason:'fixture'}));}catch(e){}
  const visitor='11111111-1111-4111-8111-111111111111';
  localStorage.setItem('beagu-visitor-v1',visitor);
  if(tier)localStorage.setItem('beagu-level-session-v1','a'.repeat(64));
  if(seed)localStorage.setItem('beagu-personal-feed-v1:'+visitor,JSON.stringify({schema:1,paused:false,schools:[{id:rows[0][0],at:Date.now()}],regions:[{id:rows[0][2]+'\u001f'+rows[0][3],at:Date.now()}]}));
  window.fixtureTier=tier;
  window.SUPABASE_URL='http://desktop-topic-fixture.invalid';
  window.fixtureVerifyWaiters=0;
  window.BeaguVerifyLevelSession=async()=>{
   if(window.fixtureVerifyGate){window.fixtureVerifyWaiters++;await window.fixtureVerifyGate;}
   return {ok:true,json:async()=>({level:window.fixtureTier,provisional:false,expires_at:'2099-01-01T00:00:00Z'})};
  };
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
 const html=read('home.html').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
  .replace(/<\/body>/i,scripts.map(p=>'<script src="/'+p+'"></script>').join('\n')+'</body>');
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),p=url.pathname.slice(1);
  // v2.02.28 사이드 메뉴 구독 자동 로드: 로그인 회원의 구독 목록 조회(고정 운영 엔드포인트)만 받아 준다.
  if(url.hostname==='snvzwrexuqavnfvzgxqj.supabase.co'&&url.pathname.endsWith('/beagu-level-api')){
   const cors={'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS','content-type':'application/json'};
   if(request.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
   const b=request.postDataJSON();
   if(b?.action==='school_subscription_list')return route.fulfill({status:200,headers:cors,body:JSON.stringify({schools:[]})});
   return route.fulfill({status:401,headers:cors,body:'{}'});
  }
  if(url.origin!==origin){if(['script','fetch','xhr'].includes(request.resourceType()))unexpected.push(url.href);return route.abort();}
  if(p==='home.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
  if(scripts.includes(p))return route.fulfill({contentType:'application/javascript; charset=utf-8',body:read(p)});
  if(/^(styles|css)\/[a-zA-Z0-9._/-]+\.css$/.test(p)&&!p.includes('..')&&fs.existsSync(path.join(root,p)))return route.fulfill({contentType:'text/css; charset=utf-8',body:read(p)});
  if(p==='data/public-compare-school-directory-v1.json'){requests.push({kind:'directory'});return route.fulfill({json:directory});}
  if(p==='data/public-lv0-percentiles-v1.2.json'){requests.push({kind:'history'});return route.fulfill({json:historyData});}
  if(p.startsWith('functions/v1/')){
   const body=request.postDataJSON();requests.push({kind:'api',body});
   if(body.action==='percentiles'){
    if(holdPercentiles&&!didHold){didHold=true;await held;}
    if(denyPercentiles)return route.fulfill({status:403,json:{error:'denied'}});
    // As on the signed endpoint, omit schools without a published value.
    // An explicitly supplied null or a nonnumeric field is a malformed response.
    return route.fulfill({json:{values:Object.fromEntries(body.schoolIds.flatMap((id,i)=>i===1?[]:[[id,i===0?0:97.3]]))}});
   }
   if(body.action==='region_engagement_state')return route.fulfill({json:{status:'ready',regions:[]}});
   unexpected.push(p+':'+body.action);return route.fulfill({status:500,json:{error:'unexpected fixture action'}});
  }
  if(['script','fetch','xhr'].includes(request.resourceType()))unexpected.push(p);
  return route.abort();
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&m.text().includes('personal discovery refresh failed'))errors.push(m.text());});
 try{
  await page.goto(origin+'/home.html');
  if(!seed){
   await page.locator('#beaguFeedStart strong').waitFor({state:'visible'});
   return {context,page,errors,unexpected,requests};
  }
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
  const cold=await fixture(browser,{seed:false,tier:0});
  try{
   const p=cold.page,empty=async()=>{
    await p.waitForFunction(()=>document.documentElement.dataset.feedReadiness==='empty');
    assert.equal(await p.locator('#beaguFeedStart strong').textContent(),'검색을 시작하세요');
    assert.ok((await p.locator('#beaguFeedStart').innerText()).includes('관심 있는 학교와 지역을 찾아보세요.'));
    assert.equal(await p.locator('#beaguUnifiedCards [data-feed-card]').count(),0);
   };
   await empty();
   assert.deepEqual(cold.requests,[],'cold start skips directory, history and ranking requests');
   let release;
   const held=new Promise(resolve=>{release=resolve;});
   await p.route('**/data/public-compare-school-directory-v1.json*',async r=>{await held;await r.fulfill({status:503});},{times:1});
   await p.evaluate(id=>BeaguPersonalFeedHistory.recordSchool(id),rows[0][0]);
   await p.waitForFunction(()=>document.documentElement.dataset.feedReadiness==='loading');
   release();
   await p.waitForFunction(()=>document.documentElement.dataset.feedReadiness==='failed');
   await p.locator('#beaguFeedStart button').click();
   await cards(p,'school-size').first().waitFor();
   await p.evaluate(()=>BeaguPersonalFeedHistory.setPaused(true));await empty();
   await p.evaluate(()=>BeaguPersonalFeedHistory.setPaused(false));
   await cards(p,'school-size').first().waitFor();
   await p.evaluate(()=>BeaguPersonalFeedHistory.clear());await settle(p);await empty();
   assert.deepEqual(cold.errors,[]);assert.deepEqual(cold.unexpected,[]);
  }finally{await cold.context.close();}
  const f=await fixture(browser),{page}=f;
  try{
   const initial=await page.locator('[data-row-topic]').evaluateAll(es=>es.map(e=>e.dataset.rowTopic));
   assert.deepEqual(initial.slice(0,4),['school-size','school-culture','school-beagu-high','region-interest'],'first rows follow the requested subject order');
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
   const toolbar=page.locator('#beaguUnifiedToolbar'),refresh=toolbar.locator('[data-discovery-mode][aria-pressed="true"]'),refreshStatus=page.locator('#beaguUnifiedRefreshStatus');
   assert.equal(await page.locator('#beaguUnifiedRefresh').count(),0,'no separate discovery refresh button');
   assert.deepEqual(await toolbar.locator('button').allTextContents(),['발견','학교','지역'],'one three-choice home menu');
   assert.equal(await refresh.count(),1,'exactly one selected menu doubles as refresh');
   assert.equal(await refresh.isVisible(),true,'selected menu is visible above desktop topic rows');
   assert.equal(await refresh.getAttribute('type'),'button','refresh never submits the search form');
   assert.equal(await toolbar.getByRole('button',{name:'발견',exact:true}).count(),1,'discovery retains a concise accessible name');
   assert.match(await refresh.getAttribute('title'),/한 번 더.*학교·지역/);
   assert.equal(await refresh.locator('svg[aria-hidden="true"]').count(),1,'decorative SVG is paired with the accessible button name');
   assert.equal(await refreshStatus.getAttribute('role'),'status','completion uses a live status region');
   const refreshGeometry=await refresh.evaluate(button=>{
    const b=button.getBoundingClientRect(),tabs=[...document.querySelectorAll('#beaguUnifiedToolbar button')].map(n=>n.getBoundingClientRect()),h=document.getElementById('beaguUnifiedHeading').getBoundingClientRect();
    return {width:b.width,height:b.height,singleRow:tabs.every(r=>Math.abs(r.top-b.top)<1&&r.width>=44&&r.height>=44),equalWidths:Math.max(...tabs.map(r=>r.width))-Math.min(...tabs.map(r=>r.width))<1.1,headingHidden:h.width<=1&&h.height<=1};
   });
   assert.ok(refreshGeometry.width>=44&&refreshGeometry.height>=44&&refreshGeometry.singleRow&&refreshGeometry.equalWidths&&refreshGeometry.headingHidden,'three equal 44px menu choices replace the heading and separate refresh: '+JSON.stringify(refreshGeometry));
   assert.equal(await page.locator('#beaguUnifiedSubfilters').isVisible(),false,'no second filter row');
   assert.equal(await page.locator('.beagu-feed-topics').isVisible(),false,'no competing topic tabs');
   // Wait for initial hydration so only the two refresh producers can enter
   // this gate; a second activation must not enqueue another pair of reads.
   await page.waitForFunction(()=>{
    const values=[...document.querySelectorAll('[data-topic-source="school"] [data-year="2026"] .glory-year-value')];
    return values.length>=16&&values.every(value=>value.textContent!=='확인 중');
   });
   const beforeRefresh=await recommendationIds(page),historyBeforeRefresh=await storedHistory(page);
   await holdVerification(page);
   await refresh.click();
   await page.waitForFunction(()=>fixtureVerifyWaiters>=2);
   assert.equal(await refresh.getAttribute('aria-busy'),'true');
   assert.equal(await refresh.getAttribute('aria-disabled'),'true');
   assert.equal(await refresh.evaluate(button=>button===document.activeElement&&!button.disabled),true,'refresh retains keyboard focus while busy');
   await refresh.evaluate(button=>button.click());await settle(page);
   assert.equal(await page.evaluate(()=>fixtureVerifyWaiters),2,'double activation starts only one school refresh and one region refresh');
   await releaseVerification(page);await waitForRefresh(page);
   await assertFreshRecommendations(page,beforeRefresh,['school','region'],'desktop refresh');
   assert.deepEqual(await storedHistory(page),historyBeforeRefresh,'refresh preserves personalization, identity and all local records');
   assert.equal(await refreshStatus.innerText(),'추천을 새로 바꿨어요.');
   assert.equal(await refresh.evaluate(button=>button===document.activeElement),true,'refresh completion does not move focus');
   const freshSizes=await orderedIds('school-size'),freshCultures=await orderedIds('school-culture');
   const freshSizeDistances=freshSizes.map(id=>Math.abs(Math.log((students(Number(id)-7100000)+25)/(students(0)+25))));
   const freshCultureDistances=freshCultures.map(id=>Math.abs(percentile(Number(id)-7100000)-percentile(0)));
   assert.ok(freshSizeDistances.every((v,i)=>!i||v>=freshSizeDistances[i-1]-1e-8),'fresh size candidates retain their similarity order');
   assert.ok(freshCultureDistances.every((v,i)=>!i||v>=freshCultureDistances[i-1]-1e-8),'fresh culture candidates retain authorized similarity order');
   for(const width of [769,1024,1280,1440,1920,2560]){
    await page.setViewportSize({width,height:900});await page.evaluate(()=>{scrollTo(0,0);for(const rail of document.querySelectorAll('[data-topic-viewport]'))rail.scrollLeft=0;});await settle(page);
    const geometry=await track(page,'school-size').evaluate(el=>{
     const r=el.getBoundingClientRect(),children=[...el.querySelectorAll('[data-unified-source]')];
     return {width:r.width,full:children.filter(c=>{const b=c.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1;}).length,visible:children.filter(c=>{const b=c.getBoundingClientRect();return b.left<r.right-1&&b.right>r.left+1;}).length,overflow:document.documentElement.scrollWidth-innerWidth,cardTop:children[0].getBoundingClientRect().top,header:document.querySelector('.beagu-unified-header').getBoundingClientRect().top};
    });
    assert.ok(geometry.full>=2&&geometry.full<=4&&geometry.visible<=4,'at most four cards visible at '+width+': '+JSON.stringify(geometry));
    if(width>=1024)assert.equal(geometry.full,width>=1280?4:3,'desktop cards at '+width);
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
   assert.deepEqual(expanded.slice(0,6),['school-size','school-culture','school-beagu-high','region-interest','bolly-questions','school-beagu-low'],'expanded rows keep the subject order');
   {const bolly=row(page,'bolly-questions');
    assert.equal(await bolly.locator('.home-topic-title').textContent(),'볼리에게 물어보기');
    assert.equal(await bolly.locator('.home-topic-link').getAttribute('href'),'school-qa.html');
    assert.equal(await bolly.getAttribute('data-topic-source'),'bolly');
    const items=await bolly.locator('.beagu-editorial-card').evaluateAll(es=>es.map(e=>({id:e.dataset.bollyQuestion,kind:e.querySelector('.beagu-editorial-kind').textContent,title:e.querySelector('.beagu-editorial-title').textContent,cta:e.querySelector('a.beagu-editorial-link').textContent,href:e.querySelector('a.beagu-editorial-link').getAttribute('href')})));
    assert.equal(items.length,8,'Bolly shelf shows all eight question cards horizontally');
    for(const item of items){assert.equal(item.kind,'배구지수 · 볼리에게 물어보기');assert.equal(item.cta,'볼리에게 묻기');
     const url=new URL(item.href,'https://baeguindex.com/');assert.equal(url.pathname,'/school-qa.html');assert.equal(url.searchParams.get('auto'),'1');assert.equal(url.searchParams.get('q'),item.title);}
    assert.equal(new Set(items.map(x=>x.id)).size,8);
    assert.ok(await track(page,'bolly-questions').evaluate(el=>el.scrollWidth>el.clientWidth),'Bolly shelf scrolls horizontally');
   }
   const sticky=await page.locator('.beagu-unified-header').boundingBox();assert.ok(Math.abs(sticky.y)<=2,'search remains fixed at top while reading later rows');
   assert.equal(await page.locator('#homeSchoolSearch').count(),1,'one original search input');
   assert.equal(await page.evaluate(()=>{const ids=[...document.querySelectorAll('[id]')].map(e=>e.id);return new Set(ids).size===ids.length;}),true,'no duplicate DOM IDs');
   if(captureDir){
    fs.mkdirSync(captureDir,{recursive:true});
    await page.evaluate(()=>scrollTo(0,0));await settle(page);
    await page.screenshot({path:path.join(captureDir,'desktop-topic-rows-1440.png')});
   }
   await page.locator('[data-discovery-mode="school"]').click();
   await page.waitForFunction(()=>document.documentElement.dataset.homeTopicRows==='1'&&document.documentElement.dataset.unifiedMode==='school');
   await page.locator('[data-row-topic] [data-unified-source="school"]').first().waitFor({state:'visible'});
   assert.ok(await page.locator('[data-row-topic]').evaluateAll(nodes=>nodes.length>=2&&nodes.every(n=>n.dataset.topicSource==='school')),'school mode retains only school topic rows');
   assert.equal(await page.locator('[data-row-topic="bolly-questions"]').count(),0,'Bolly shelf stays in discovery mode only');
   const schoolOnlyBefore=await recommendationIds(page);
   await refresh.click();await waitForRefresh(page,['school']);
   await assertFreshRecommendations(page,schoolOnlyBefore,['school'],'school-only refresh');
   assert.equal((await recommendationIds(page)).region.length,0,'school-only refresh does not revive the hidden region source');
   assert.equal(await refreshStatus.innerText(),'추천을 새로 바꿨어요.','inactive region producer is not included in refresh completion');
   await page.locator('[data-discovery-mode="region"]').click();
   await page.locator('[data-row-topic] [data-unified-source="region"]').first().waitFor({state:'visible'});
   assert.ok(await page.locator('[data-row-topic]').evaluateAll(nodes=>nodes.length>=2&&nodes.every(n=>n.dataset.topicSource==='region')),'region mode retains only region topic rows');
   assert.equal(await page.locator('[data-row-topic="bolly-questions"]').count(),0,'Bolly shelf is not a school or region source');
   const regionOnlyBefore=await recommendationIds(page);
   await refresh.focus();await refresh.press('Enter');await waitForRefresh(page,['region']);
   await assertFreshRecommendations(page,regionOnlyBefore,['region'],'region-only keyboard refresh');
   assert.equal((await recommendationIds(page)).school.length,0,'region-only refresh does not revive the hidden school source');
   assert.equal(await refreshStatus.innerText(),'추천을 새로 바꿨어요.','inactive school producer is not included in refresh completion');
   await page.locator('[data-discovery-mode="all"]').click();
   await page.waitForFunction(()=>document.documentElement.dataset.homeTopicRows==='1');
   await cards(page,'school-size').first().waitFor({state:'visible'});
   await page.locator('[data-topic-load-more]').click();
   await page.waitForFunction(()=>document.querySelectorAll('[data-row-topic="bolly-questions"] .beagu-editorial-card').length===8);
   await page.locator('#homeSchoolSearch').fill('대한민국');
   assert.equal(await refresh.isVisible(),false,'clean search hides the menu while typing');
   const typingIds=await recommendationIds(page),typingSeed=await page.evaluate(()=>BeaguUnifiedDiscovery.recommendationSeed('typing-guard'));
   await refresh.evaluate(el=>el.click());await settle(page);
   assert.deepEqual(await recommendationIds(page),typingIds,'reselecting a menu cannot replace an unsubmitted search');
   assert.equal(await page.evaluate(()=>BeaguUnifiedDiscovery.recommendationSeed('typing-guard')),typingSeed,'typing blocks a recommendation refresh generation');
   await page.locator('#homeSchoolSearch').press('Enter');
   await page.waitForFunction(()=>document.documentElement.dataset.unifiedQuery==='1'&&document.documentElement.dataset.homeTopicRows!=='1');
   assert.equal(await page.locator('[data-row-topic]').count(),0,'submitted search does not retain recommendation cards');
   assert.equal(await refresh.isVisible(),true,'the menu remains available during search');
   const searchIds=await recommendationIds(page),searchSeed=await page.evaluate(()=>BeaguUnifiedDiscovery.recommendationSeed('search-guard'));
   await refresh.focus();await refresh.press('Enter');await settle(page);
   assert.equal(await page.locator('#homeSchoolSearch').inputValue(),'대한민국');
   assert.equal(await page.evaluate(()=>document.documentElement.dataset.unifiedQuery),'1');
   assert.deepEqual(await recommendationIds(page),searchIds,'same-menu Enter cannot replace submitted search results');
   assert.equal(await page.evaluate(()=>BeaguUnifiedDiscovery.recommendationSeed('search-guard')),searchSeed,'submitted search blocks a recommendation refresh generation');
   await page.locator('#homeSchoolSearch').fill('');
   await page.waitForFunction(()=>document.documentElement.dataset.homeTopicRows==='1');
   await cards(page,'school-size').first().waitFor({state:'visible'});
   await page.locator('#homeSchoolSearch').blur();await settle(page);
   await page.setViewportSize({width:390,height:844});
   await page.waitForFunction(()=>document.documentElement.dataset.homeTopicRows!=='1');
   await page.locator('#beaguUnifiedCards > [data-unified-source="school"]').first().waitFor({state:'visible'});
   assert.equal(await page.locator('[data-row-topic]').count(),0,'mobile uses the existing ordinary feed');
   assert.equal(await page.locator('#beaguUnifiedCards').evaluate(el=>getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length),1,'mobile single-column contract');
   assert.equal(await page.locator('main #homeSchoolSearch').count(),1,'original mobile search restored');
   await page.locator('#beaguUnifiedCards > [data-unified-source="region"]').first().waitFor({state:'visible'});
   assert.equal(await refresh.isVisible(),true,'the same selected menu refreshes on mobile');
   const mobileButton=await refresh.boundingBox();assert.ok(mobileButton.width>=44&&mobileButton.height>=44,'mobile menu keeps its 44px touch target');
   const mobileBefore=await recommendationIds(page),mobileHistory=await storedHistory(page);
   await refresh.click();await waitForRefresh(page);
   await assertFreshRecommendations(page,mobileBefore,['school','region'],'mobile refresh');
   assert.deepEqual(await storedHistory(page),mobileHistory,'mobile refresh neither deletes history nor records recommendation exposure as a visit');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'mobile refresh causes no horizontal page overflow');
   if(captureDir){await page.evaluate(()=>scrollTo(0,0));await settle(page);await page.screenshot({path:path.join(captureDir,'mobile-feed-390.png')});}
   await page.setViewportSize({width:1440,height:900});
   await page.waitForFunction(()=>document.documentElement.dataset.homeTopicRows==='1');
   await cards(page,'school-size').first().waitFor({state:'visible'});
   await page.waitForFunction(()=>[...document.querySelectorAll('[data-row-topic="school-size"] [data-year="2026"] .glory-year-value')].some(e=>e.textContent==='97.3%'));
   assert.ok((await row(page,'school-size').locator('[data-year="2026"] .glory-year-value').allTextContents()).includes('0.0%'),'a confirmed zero remains a numeric value');
   assert.ok((await row(page,'school-size').locator('[data-year="2026"] .glory-year-value').allTextContents()).some(s=>s==='미참여'),'missing authorized values are not manufactured as zero');
   const immediate=await page.evaluate(()=>{
    fixtureTier=0;localStorage.removeItem('beagu-level-session-v1');dispatchEvent(new StorageEvent('storage',{key:'beagu-level-session-v1'}));
    return document.querySelectorAll('[data-access-level="1"],[data-access-level="2"]').length;
   });
   assert.equal(immediate,0,'logout removes all verified cards synchronously, including nested rails');
   await cards(page,'school-size').first().waitFor({state:'visible'});
   assert.equal(await page.locator('[data-access-level="1"],[data-access-level="2"]').count(),0);
   assert.doesNotMatch(await page.locator('#beaguUnifiedCards').innerText(),/97\.3%/,'late verified values cannot survive logout');
   // v2.02.08: 주제 설명은 평소 숨긴 호버·탭 말풍선(.home-topic-info) 안에 있으므로 textContent로 확인한다.
   assert.ok(await row(page,'school-culture').evaluate(el=>({visible:el.innerText,desc:el.querySelector('.home-topic-description')?.textContent||''})).then(x=>/Lv\.1|인증|참여/.test(x.desc+(x.visible||''))),'unavailable culture similarity has an honest access state');
   assert.ok(await page.locator('[data-row-topic] .region-feed-score').evaluateAll(es=>es.every(e=>e.dataset.cardScoreState==='status')),'locked region averages stay missing, not zero');
   assert.equal(f.requests.filter(x=>x.kind==='directory').length,1,'shared school directory stays a single request');
   assert.deepEqual(f.errors,[],'no uncaught browser errors');assert.deepEqual(f.unexpected,[],'no unintended network actions');
   console.log('DESKTOP TOPIC ROWS PASS: real school/region refresh, unchanged history, double activation and keyboard guards, distinct similarity, 6 widths, both scrolling axes, sticky search, search/mobile fallback and immediate logout cleanup');
  }catch(error){await captureFailure(page,'desktop-topic-failure',error,{errors:f.errors,unexpected:f.unexpected,requests:f.requests.slice(-8)});throw error;}finally{await f.context.close();}
  const delayed=await fixture(browser,{holdPercentiles:true});
  try{
   await delayed.page.waitForFunction(()=>document.querySelector('[data-access-level="1"]'));
   assert.ok(delayed.didHold(),'a protected card response is held in flight');
   await holdVerification(delayed.page);
   await delayed.page.locator('#beaguUnifiedToolbar [data-discovery-mode][aria-pressed="true"]').click();
   await delayed.page.waitForFunction(()=>fixtureVerifyWaiters>=2);
   assert.equal(await delayed.page.locator('#beaguUnifiedToolbar [data-discovery-mode][aria-pressed="true"]').getAttribute('aria-busy'),'true','manual refresh has an actual in-flight verification');
   await delayed.page.locator('[data-discovery-mode="region"]').click();
   await delayed.page.evaluate(()=>{fixtureTier=0;localStorage.removeItem('beagu-level-session-v1');dispatchEvent(new Event('beagu:participation-logged-out'));});
   delayed.releaseProtected();await releaseVerification(delayed.page);await waitForRefresh(delayed.page,['region']);
   assert.equal((await recommendationIds(delayed.page)).school.length,0,'a canceled all-source refresh cannot restore schools after switching to regions');
   assert.equal(await delayed.page.locator('#beaguUnifiedToolbar [data-discovery-mode][aria-pressed="true"]').getAttribute('aria-disabled'),'false','mode/auth change releases refresh controls');
   assert.doesNotMatch(await delayed.page.locator('#beaguUnifiedRefreshStatus').textContent(),/준비하고/,'completed cancellation cannot leave a stale loading announcement');
   await delayed.page.locator('[data-discovery-mode="all"]').click();
   await cards(delayed.page,'school-size').first().waitFor({state:'visible'});await settle(delayed.page);
   assert.equal(await delayed.page.locator('[data-access-level="1"],[data-access-level="2"]').count(),0);
   assert.doesNotMatch(await delayed.page.locator('#beaguUnifiedCards').innerText(),/97\.3%/,'late response after logout cannot restore protected rows');
   assert.deepEqual(delayed.errors,[]);assert.deepEqual(delayed.unexpected,[]);
   console.log('DESKTOP TOPIC RACE PASS: delayed authorized responses discarded across refresh, scope change and logout');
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
run().catch(e=>{console.error(e);console.log('::error title=desktop-topic-rows-browser::'+String(e?.stack||e).replace(/%/g,'%25').replace(/\r/g,'%0D').replace(/\n/g,'%0A'));process.exitCode=1;});
