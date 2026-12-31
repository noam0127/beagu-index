'use strict';
// Fixture directory is 576 schools / 72 offices so refresh unseen-pool assertions have enough regions.
// Real home producers, compact renderer, public-mean reader and like controls.
// All data and API traffic is intercepted with explicit synthetic fixtures.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const origin='http://compact-home-fixture.invalid';
const output=process.env.BEAGU_COMPACT_CAPTURE_DIR||path.join(root,'artifacts/compact-feed');
const scripts=['js/beagu-school-subscription-v1.js','js/beagu-communication-court-v11406.js','js/personal-discovery-v1.js','js/school-search-card-v1.js','js/school-likes-v1.js','js/school-view-counts-v1.js','js/unified-discovery-v1.js','js/beagu-pocket-court-v2.js','js/beagu-home-navigation-v1.js','js/beagu-home-topic-rows-v1.js','js/beagu-mixed-home-feed-v1.js','js/home-feed-percentile-mean-v1.js','js/beagu-home-feed-card-v1.js','js/personal-discovery-ui-v1.js','js/region-personal-feed-v1.js'];
const provinces=['부산','강원','충북','경북','경기','전남'],prefixes=['부산광역시','강원특별자치도','충청북도','경상북도','경기도','전라남도'];
const schoolNames=['해솔','가온','늘봄','푸른','한빛','다솜','누리','새봄','솔빛','별숲','맑은','다온'],officeNames=['동부','서부','남부','북부','중앙','해솔'];
const rows=Array.from({length:576},(_,i)=>{const office=Math.floor(i/8),province=Math.floor(office/6)%6;return [String(7100000+i),'예시'+schoolNames[i%schoolNames.length]+(Math.floor(i/12)+1)+'초등학교',provinces[province],prefixes[province]+'예시'+officeNames[office%6]+(Math.floor(office/36)+1)+'교육지원청','공립'];});
const directory={schema_version:2,source:'public.schools',generated_at:'2026-12-15T00:00:00Z',count:rows.length,rows};
const historyData={updated:'2026-12-15',rows:rows.map((r,i)=>({school_id:r[0],percentiles:[(i*19)%101,(i*19)%101,(i*19)%101]}))};
const numberOf=id=>[...id].reduce((n,c)=>(n*31+c.charCodeAt(0))%10000,0);
function meanRow(id,school){return id==='7999999'?{id,mean:null,years:[],schoolCount:0,status:'missing'}:{id,mean:id==='7999998'?0:Math.round((35+numberOf(id)%600/10)*10)/10,years:[2023,2024,2025,2026],schoolCount:school?1:id==='national'?576:id.endsWith('\u001f')?48:8,status:'ready'};}
const settle=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const identities=page=>page.evaluate(()=>Object.fromEntries(['school','region'].map(source=>[source,[...document.querySelectorAll('#beaguUnifiedCards [data-unified-source="'+source+'"]')].map(c=>source==='school'?c.dataset.schoolId:c.dataset.regionId)])));
const means=page=>page.evaluate(()=>Object.fromEntries([...document.querySelectorAll('#beaguUnifiedCards [data-feed-compact="1"]')].map(c=>[c.dataset.feedKind+':'+(c.dataset.schoolId||c.dataset.regionId),{value:c.querySelector('.beagu-feed-mean-value').textContent,years:c.querySelector('[data-feed-mean]').dataset.meanYears}])));
async function ready(page){await page.waitForFunction(()=>document.querySelectorAll('#beaguUnifiedCards [data-feed-compact="1"]').length>=16&&[...document.querySelectorAll('#beaguUnifiedCards [data-feed-mean]')].every(n=>n.dataset.meanState==='ready'));await settle(page);}
async function notice(page){await page.evaluate(()=>{if(document.getElementById('compactPreviewNotice'))return;const note=document.createElement('div');note.id='compactPreviewNotice';note.textContent='개발 미리보기 · 예시 데이터 · 배포 전';note.style.cssText='position:fixed;z-index:2000;right:12px;bottom:12px;padding:8px 12px;border:1px solid #bfdbfe;border-radius:9px;background:#eff6ff;color:#1e40af;font:600 12px/1.4 system-ui,sans-serif;box-shadow:0 3px 12px #17355214;pointer-events:none';document.body.append(note);});}
async function capture(page,name){fs.mkdirSync(output,{recursive:true});await notice(page);await page.screenshot({path:path.join(output,name)});}
async function fixture(browser,{tier=1,width=1440,height=1100,meanFailure=false}={}){
 const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',isMobile:width<769,hasTouch:width<769});
 const errors=[],unexpected=[],requests=[];const likedSchools=new Set(),likedRegions=new Set();
 await context.addInitScript(({rows,tier})=>{
  try{localStorage.setItem('beagu_first_visit_tour_v1',JSON.stringify({done:true,reason:'fixture'}));}catch(e){}
  const visitor='11111111-1111-4111-8111-111111111111';localStorage.setItem('beagu-visitor-v1',visitor);
  if(tier)localStorage.setItem('beagu-level-session-v1','a'.repeat(64));
  localStorage.setItem('beagu-personal-feed-v1:'+visitor,JSON.stringify({schema:1,paused:false,schools:[{id:rows[0][0],at:Date.now()}],regions:[{id:rows[0][2]+'\u001f'+rows[0][3],at:Date.now()}]}));
  window.fixtureTier=tier;window.SUPABASE_URL='http://compact-home-fixture.invalid';
  window.supabaseClient={rpc:async(action,args)=>{if(action!=='beagu_school_view_counts')throw Error('Unexpected RPC '+action);return {data:args.p_school_ids.map(id=>({school_id:id,views:Number(id)%1000+100})),error:null};}};
  window.BeaguVerifyLevelSession=async()=>({ok:true,json:async()=>({level:window.fixtureTier,provisional:false,expires_at:'2099-01-01T00:00:00Z'})});
  const profiles=new Map(rows.map((r,i)=>[r[0],{student_count:i===0?500:80+(i*73)%1600,teacher_total:20+i%20,male_teacher_ratio:Math.round((14+i%35)*10)/10,second_grade_teacher_ratio:Math.round((5+i%29)*10)/10}]));
  window.BeaguPublicSchoolBasics2026={index:async()=>profiles,render:(host,profile)=>{const facts=document.createElement('div');facts.className='glory-facts';for(const [label,key]of [['학생 수','student_count'],['교원 수','teacher_total']]){const fact=document.createElement('div');fact.className='glory-fact';fact.dataset.factKey=key;const title=document.createElement('span');title.className='glory-fact-label';title.textContent=label;const value=document.createElement('strong');value.className='glory-fact-value';value.textContent=profile?.[key]===undefined?'자료 없음':profile[key]+'명';fact.append(title,value);facts.append(fact);}host.replaceChildren(facts);}};
  window.BeaguPublic={buildIndex:data=>new Map(data.rows.map(r=>[r.school_id,r])),values:entry=>entry?.percentiles||[]};
  const svg=(kind)=>{const ns='http://www.w3.org/2000/svg',s=document.createElementNS(ns,'svg');s.setAttribute('viewBox','0 0 24 28');s.setAttribute('aria-hidden','true');const p=document.createElementNS(ns,'path');p.setAttribute('d',kind==='trophy'?'M6 3h12v7c0 4-2 6-5 7v5h5v3H6v-3h5v-5c-3-1-5-3-5-7Zm0 2H3v5c0 3 2 5 5 5M18 5h3v5c0 3-2 5-5 5':'M5 1h5l2 8 2-8h5l-4 11H9ZM12 10a8 8 0 1 0 0 16 8 8 0 0 0 0-16');p.setAttribute('fill',kind==='trophy'?'#dc9e28':'#e7b43c');p.setAttribute('stroke','#bc8722');p.setAttribute('stroke-width','1');s.append(p);return s;};
  const medal=(className,label,kind='medal')=>{const a=document.createElement('a');a.className=className;a.href='honor.html';a.setAttribute('aria-label',label+' · 예시');a.title=label+' · 예시';a.append(svg(kind));return a;};
  window.BeaguHonorUI={readPublicHistory:async()=>({schoolIdsByYear:{2023:rows.map(r=>r[0]),2024:rows.map(r=>r[0]),2025:rows.map(r=>r[0])}}),publicParticipation:()=>({complete:true,years:[2023,2024,2025,2026],count:4}),historicalCard:card=>{if(card.querySelector('.beagu-honor-card-slot'))return;const h=card.querySelector('.school-name');if(h){const slot=document.createElement('span');slot.className='beagu-honor-card-slot';slot.append(medal('beagu-honor-medal','4개년 참여 금메달'));h.append(slot);}},publicListTrophies:(target,id)=>{target.replaceChildren(medal('beagu-game-medal','게임 우승 트로피','trophy'));}};
  window.BeaguRegionHonor={mountPreview:()=>{},mountBadge:(heading)=>{if(!heading.querySelector('.region-honor-badge'))heading.append(medal('region-honor-badge','지역 참여 금메달'));}};
 },{rows,tier});
 const html=read('home.html').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<\/body>/i,scripts.map(p=>'<script src="/'+p+'"></script>').join('\n')+'</body>');
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname.slice(1);
  if(p==='functions/v1/beagu-level-api'&&(url.origin===origin||url.origin==='https://snvzwrexuqavnfvzgxqj.supabase.co')){
   const body=req.postDataJSON();requests.push({body,headers:req.headers()});
   if(body.action==='school_subscription_list')return route.fulfill({json:{schools:[]}});
   if(body.action==='public_home_feed_means')return meanFailure?route.fulfill({status:503,json:{error:'HOME_FEED_MEANS_UNAVAILABLE'}}):route.fulfill({json:{schema:1,period:[2023,2026],method:'available-year-mean-then-school-mean',schools:body.schoolIds.map(id=>meanRow(id,true)),regions:body.regionIds.map(id=>meanRow(id,false))}});
   if(body.action==='school_like_state'||body.action==='school_like_set'){if(body.action==='school_like_set')likedSchools[body.liked?'add':'delete'](body.schoolId);const ids=body.schoolIds||[body.schoolId];return route.fulfill({json:{day:'2026-12-15',canLike:tier>=1,schools:ids.map(id=>({school_id:id,likes:12+numberOf(id)%87+(likedSchools.has(id)?1:0),liked:likedSchools.has(id)}))}});}
   if(body.action==='region_engagement_state'||body.action==='region_heart_set'){if(body.action==='region_heart_set')likedRegions[body.liked?'add':'delete'](body.regionId);const ids=body.regionIds||[body.regionId];return route.fulfill({json:{day:'2026-12-15',canLike:tier>=1,regions:ids.map(id=>({region_id:id,likes:8+numberOf(id)%80+(likedRegions.has(id)?1:0),views:100+numberOf(id),liked:likedRegions.has(id)}))}});}
   if(body.action==='public_school_like_search')return route.fulfill({json:{scope:'national',sort:'like_count',direction:'desc',page:0,total:20,valid:20,schools:rows.slice(1,21).map((r,i)=>({id:r[0],name:r[1],region:r[2],office:r[3],value:100-i}))}});
   if(body.action==='similar-pattern')return route.fulfill({json:{status:'ready',level:2,year:2026,schoolId:body.schoolId,scope:'bounded_shortlist',matches:[]}});
   unexpected.push(body.action);return route.fulfill({status:500,json:{error:'unexpected'}});
  }
  if(p==='functions/v1/beagu-school-culture-v1'&&url.origin===origin){const body=req.postDataJSON();requests.push({body,headers:req.headers()});if(body.action==='similar'||body.action==='similar-current')return route.fulfill({json:{status:'ready',level:2,schoolId:body.schoolId,year:2026,target:60,type:'ESTJ',edition:'2026:1:1',matches:[]}});unexpected.push(body.action);return route.fulfill({status:500,json:{error:'unexpected'}});}
  if(url.origin!==origin){if(['script','fetch','xhr'].includes(req.resourceType()))unexpected.push(url.href);return route.abort();}
  if(p==='home.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
  if(scripts.includes(p))return route.fulfill({contentType:'application/javascript; charset=utf-8',body:read(p)});
  if(/^(styles|css)\/[a-zA-Z0-9._/-]+\.css$/.test(p)&&!p.includes('..')&&fs.existsSync(path.join(root,p)))return route.fulfill({contentType:'text/css; charset=utf-8',body:read(p)});
  if(p==='data/public-compare-school-directory-v1.json'){requests.push({asset:'directory'});return route.fulfill({json:directory});}
  if(p==='data/public-lv0-percentiles-v1.2.json'){requests.push({asset:'history'});return route.fulfill({json:historyData});}
  if(['script','fetch','xhr'].includes(req.resourceType()))unexpected.push(p);return route.abort();
 });
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+'/home.html');
 await page.locator('#beaguUnifiedCards [data-feed-compact="1"]').first().waitFor({state:'visible'});
 if(meanFailure)await page.waitForFunction(()=>document.querySelectorAll('[data-mean-state="error"]').length>=8);else await ready(page);
 return {context,page,errors,unexpected,requests};
}
async function checkMetricWidths(page,label){
 const failures=await page.locator('.beagu-feed-metrics').evaluateAll(groups=>groups.flatMap(group=>{
  const groupBox=group.getBoundingClientRect(),card=group.closest('article'),cardBox=card.getBoundingClientRect(),gridStyle=getComputedStyle(group);
  return [...group.children].flatMap(metric=>{
   const value=metric.querySelector('strong'),range=document.createRange();range.selectNodeContents(value);
   const natural=range.getBoundingClientRect(),cell=metric.getBoundingClientRect(),style=getComputedStyle(value);
   if(natural.width<=cell.width+1&&natural.left>=cell.left-1&&natural.right<=cell.right+1&&cell.left>=groupBox.left-1&&cell.right<=groupBox.right+1)return [];
   return [{name:card.querySelector('.beagu-feed-name')?.textContent,kind:card.dataset.feedKind,metric:metric.dataset.feedMetric,text:value.textContent,cardWidth:cardBox.width,groupWidth:groupBox.width,cellWidth:cell.width,textWidth:natural.width,cellRight:cell.right-groupBox.left,columns:gridStyle.gridTemplateColumns,gap:gridStyle.columnGap,fontFamily:style.fontFamily,fontSize:style.fontSize,fontWeight:style.fontWeight,letterSpacing:style.letterSpacing}];
  });
 }));
 assert.equal(failures.length,0,'metric values fit their own cell at '+label+'; diagnostics: '+JSON.stringify(failures.slice(0,12)));
}
async function checkSurface(page){
 assert.equal(await page.locator('#beaguUnifiedCards .school-subscribe').count(),0,'no subscription in feed cards');
 const state=await page.locator('#beaguUnifiedCards [data-feed-compact="1"]').evaluateAll(cards=>cards.map(c=>({kind:c.dataset.feedKind,height:c.getBoundingClientRect().height,accent:getComputedStyle(c).borderLeftColor,metrics:[...c.querySelectorAll('[data-feed-metric]')].map(n=>n.dataset.feedMetric),mean:c.querySelector('[data-feed-mean]')?.dataset.meanState,likes:c.querySelector('.school-like-count')?.textContent,extra:!!c.querySelector('.percentile-panel,.glory-facts,.personal-reason,.region-feed-score,.glory-mbti-slot')})));
 assert.ok(state.some(c=>c.kind==='school')&&state.some(c=>c.kind==='office'));
 for(const card of state){assert.deepEqual(card.metrics,['student_count','teacher_total','male_teacher_ratio','second_grade_teacher_ratio']);assert.equal(card.extra,false,'old search/detail fields are absent from home compact cards');assert.ok(card.height>=190&&card.height<=270,'compact height: '+JSON.stringify(card));assert.equal(card.mean,'ready');const colors={school:'rgb(71, 124, 231)',office:'rgb(61, 155, 118)',province:'rgb(208, 100, 118)',national:'rgb(142, 106, 199)'};assert.equal(card.accent,colors[card.kind],'kind-specific compact card edge');}
 await page.waitForFunction(()=>[...document.querySelectorAll('#beaguUnifiedCards [data-feed-compact="1"] .school-like-count')].every(n=>/^\d/.test(n.textContent)));
 await page.waitForFunction(()=>[...document.querySelectorAll('#beaguUnifiedCards [data-feed-compact="1"]')].every(c=>/^\d/.test(c.querySelector('.school-view-number')?.textContent||'')));
 assert.ok(await page.locator('#beaguUnifiedCards [data-feed-compact="1"]').evaluateAll(cards=>cards.every(c=>{const a=c.querySelector('.school-like-button').getBoundingClientRect(),b=c.querySelector('.school-view-count').getBoundingClientRect();return b.left>=a.right-1&&Math.abs((b.top+b.bottom-a.top-a.bottom)/2)<=3&&c.querySelector('.beagu-feed-mean-label').firstChild.textContent==='역대 평균'&&c.querySelector('.beagu-feed-mean-period').textContent==='2023~2026';})));
 assert.ok(await page.locator('[data-feed-kind="school"] .beagu-honor-medal').count());assert.ok(await page.locator('[data-feed-kind="school"] .beagu-game-medal').count());assert.ok(await page.locator('[data-feed-kind="office"] .region-honor-badge').count());
 const metricLabels={student_count:'학생 수',teacher_total:'교원 수',male_teacher_ratio:'남교사 비율',second_grade_teacher_ratio:'2급 정교사 비율'};
 // v2.02.28: 지역 카드(교육지원청·시도·전국)는 학교별 같은 가중 평균임을 이름과 카드 라벨로 밝힌다.
 const regionMetricLabels={student_count:'학교당 평균 학생 수',teacher_total:'학교당 평균 초등 정교사 수',male_teacher_ratio:'학교별 비율 평균 남교사 비율',second_grade_teacher_ratio:'학교별 비율 평균 2급 정교사 비율'};
 assert.ok(await page.locator('[data-feed-kind="school"] .beagu-feed-basis').count()===0,'school cards keep no average basis label');
 assert.ok(await page.locator('[data-feed-kind="office"] .beagu-feed-basis').evaluateAll(nodes=>nodes.length>0&&nodes.every(n=>n.textContent==='학교당 평균(2026)')),'region cards label the school-average basis');
 assert.ok(await page.locator('[data-feed-kind="office"] .beagu-feed-affiliation').first().innerText().then(t=>t.includes('학교당 평균(2026)')),'basis label sits on the existing affiliation line');
 for(const metric of await page.locator('.beagu-feed-metric').evaluateAll(nodes=>nodes.map(n=>({kind:n.closest('article')?.dataset.feedKind,key:n.dataset.feedMetric,value:n.querySelector('strong').textContent,aria:n.getAttribute('aria-label'),explanation:n.dataset.feedExplanation})))){
  if(metric.value==='—')continue;
  const count=['student_count','teacher_total'].includes(metric.key),full=metric.value+(count?'명':'');
  if(count)assert.doesNotMatch(metric.value,/명/,'count units are explained without taking numeric column width');else assert.match(metric.value,/%$/,'percent units stay immediately visible');
  const labels=metric.kind==='school'?metricLabels:regionMetricLabels;
  assert.equal(metric.aria,labels[metric.key]+' '+full+' · 설명 보기','complete value and precision remain in the accessible label');assert.ok(metric.explanation.includes(full),'the explanation retains the complete value and unit');
  if(metric.kind!=='school')assert.ok(metric.explanation.startsWith(labels[metric.key]+' '),'region explanation opens with the school-average reading');
 }
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'no page overflow');
 const longName=await page.locator('[data-feed-kind="school"] .beagu-feed-name').first().evaluate(name=>{
  const original=name.textContent;
  // Force actual overflow even when CI uses narrow fallback Korean glyphs.
  name.textContent='예시'+('아주긴학교이름이계속이어지는').repeat(24)+'초등학교';
  try{const range=document.createRange();range.selectNodeContents(name);const style=getComputedStyle(name),r=name.getBoundingClientRect(),content=range.getBoundingClientRect();return {nowrap:style.whiteSpace,textOverflow:style.textOverflow,overflowX:style.overflowX,height:r.height,contentHeight:content.height,textWidth:content.width,availableWidth:name.clientWidth,fontFamily:style.fontFamily,line:parseFloat(style.lineHeight),padding:parseFloat(style.paddingTop)+parseFloat(style.paddingBottom),ellipsis:name.scrollWidth>name.clientWidth,inside:r.right<=name.closest('article').getBoundingClientRect().right};}finally{name.textContent=original;}
 });
 assert.equal(longName.nowrap,'nowrap');assert.equal(longName.textOverflow,'ellipsis');assert.equal(longName.overflowX,'hidden');assert.ok(longName.contentHeight<=longName.line+1&&longName.ellipsis&&longName.inside,'long school names stay one line with ellipsis: '+JSON.stringify(longName));
}
async function run(){
 const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});
 const levelResults=[];
 try{
  for(const tier of [0,1,2]){
   const f=await fixture(browser,{tier}),{page}=f;
   try{
    await checkSurface(page);levelResults.push(await means(page));
    const calls=f.requests.filter(r=>r.body?.action==='public_home_feed_means');assert.ok(calls.length);
    for(const r of calls){assert.equal(r.headers['x-beagu-session'],undefined,'common mean is sessionless at Lv.'+tier);assert.ok(r.body.schoolIds.length<=20&&r.body.regionIds.length<=6);}
    if(tier>=1){
     for(const selector of ['[data-feed-kind="office"] .school-like-button','[data-feed-kind="school"] [data-school-like-id]']){
      const heart=page.locator(selector).first(),counter=heart.locator('.school-like-count');
      const n=Number(await counter.textContent());
      for(const pressed of [true,false,true]){
       await heart.click();
       await page.waitForFunction(([selector,pressed,n])=>{
        const button=document.querySelector(selector);
        return !button.disabled&&button.getAttribute('aria-pressed')===String(pressed)&&Number(button.querySelector('.school-like-count').textContent)===n+Number(pressed);
       },[selector,pressed,n],{timeout:6500});
      }
     }
     await ready(page);await settle(page);assert.equal(await page.locator('[data-row-topic="school-heart-similar"],[data-row-topic="school-views"]').count(),0,'heart-similar and views shelves are not shown');
    }
    if(tier===1){
     await page.evaluate(()=>{scrollTo(0,0);document.activeElement?.blur();});await capture(page,'02-compact-desktop.png');
     const metric=page.locator('[data-row-topic="school-size"] [data-feed-metric="second_grade_teacher_ratio"]').first(),tip=page.locator('#beaguHomeFeedTooltip'),url=page.url();
     await metric.hover();await tip.waitFor({state:'visible'});assert.match(await tip.innerText(),/2급|정교사/);await capture(page,'02-compact-tooltip.png');
     await page.keyboard.press('Escape');assert.equal(await tip.isVisible(),false);
     await page.keyboard.press('Tab');await metric.focus();await tip.waitFor({state:'visible'});assert.equal(await metric.getAttribute('aria-describedby'),'beaguHomeFeedTooltip');
     await metric.press('Enter');assert.equal(await metric.getAttribute('aria-expanded'),'true');await page.mouse.move(0,0);await metric.press('Tab');assert.equal(await metric.getAttribute('aria-expanded'),'false','Tab away closes the Enter-pinned explanation on its old control');assert.equal(await metric.getAttribute('aria-describedby'),null);await page.locator('#beagu-primary-nav a[data-home-service="history"]').focus();assert.equal(await tip.isVisible(),false,'focusing a non-metric closes the tooltip');await metric.click();assert.equal(page.url(),url,'metric does not navigate to school detail');await page.keyboard.press('Escape');
     if(!await page.locator('[data-row-topic="region-interest"]').count()){await page.locator('.home-topics-more').click();await page.locator('[data-row-topic="region-interest"]').waitFor({timeout:10000});await ready(page);await settle(page);}
     const pre=await identities(page),records=await page.evaluate(()=>JSON.stringify({...localStorage}));await page.locator('#beaguUnifiedToolbar [aria-pressed="true"]').click();await page.waitForFunction(()=>document.querySelector('#beaguUnifiedToolbar [aria-pressed="true"]').getAttribute('aria-busy')==='false');await ready(page);const post=await identities(page);
     const primary=await page.evaluate(()=>Object.fromEntries(['school','region'].map(source=>[source,[...document.querySelectorAll('[data-row-topic="school-size"] [data-unified-source="'+source+'"],[data-row-topic="school-culture"] [data-unified-source="'+source+'"],[data-row-topic="region-interest"] [data-unified-source="'+source+'"],[data-row-topic="region-similar"] [data-unified-source="'+source+'"]')].map(c=>source==='school'?c.dataset.schoolId:c.dataset.regionId)])));
     for(const source of ['school','region']){assert.notDeepEqual(post[source],pre[source]);assert.equal(new Set(post[source]).size,post[source].length);assert.ok(primary[source].every(id=>!pre[source].includes(id)),'primary rows prefer unseen '+source+' when their fixture pools suffice');}
     assert.equal(await page.evaluate(()=>JSON.stringify({...localStorage})),records,'refresh leaves local history unchanged');
     for(const width of [769,1024,1280,1440,1920]){
      await page.setViewportSize({width,height:1100});await settle(page);
      const count=await page.locator('[data-row-topic="school-size"] [data-topic-viewport]').evaluate(el=>{const r=el.getBoundingClientRect();return [...el.children].filter(c=>{const b=c.getBoundingClientRect();return b.left>=r.left-1&&b.right<=r.right+1;}).length;});assert.equal(count,width<1024?2:width<1280?3:4,'visible desktop card count at '+width);await checkMetricWidths(page,width+'px default font');
      if(width===1024){
       const text=await page.locator('.beagu-feed-metric-value').allTextContents();
       for(const [name,font]of [['dejavu','"DejaVu Sans", sans-serif'],['noto','"Noto Sans CJK KR", sans-serif'],['arial','Arial, sans-serif']]){
        await page.locator('.beagu-feed-metric').evaluateAll((nodes,font)=>nodes.forEach(n=>n.style.setProperty('font-family',font,'important')),font);await page.evaluate(()=>document.fonts.ready);await settle(page);await checkMetricWidths(page,width+'px '+font);assert.deepEqual((await page.locator('.beagu-feed-metric-value').allTextContents()).slice(0,text.length),text,'font changes do not shorten values or decimal precision');
        if(name==='dejavu'){await capture(page,'compact-metrics-dejavu-1024.png');await page.locator('[data-row-topic="region-interest"]').screenshot({path:path.join(output,'compact-region-metrics-dejavu-1024.png')});}
       }
       await page.locator('.beagu-feed-metric').evaluateAll(nodes=>nodes.forEach(n=>n.style.removeProperty('font-family')));await settle(page);await capture(page,'compact-metrics-default-1024.png');
      }
     }
     await page.locator('#homeSchoolSearch').fill('부산');await page.locator('#homeSchoolSearch').press('Enter');await page.waitForFunction(()=>document.documentElement.dataset.unifiedQuery==='1'&&document.querySelector('#beaguUnifiedCards [data-region-feed-card]'));
     assert.equal(await page.locator('#beaguUnifiedCards [data-feed-compact="1"]').count(),0,'home search results retain full cards');assert.ok(await page.locator('#beaguUnifiedCards .region-feed-score').count());
     assert.equal(await page.locator('#beaguUnifiedRefresh').count(),0,'no separate refresh control');
     const full=await page.evaluate(()=>{const S=BeaguSchoolSearchCard,p=S.percentiles({publicValues:[20,40,60],value2026:70,viewerTier:1,locked:false});const {card}=S.createCard({school_id:'7100001',school_name:'예시학교초등학교',sido_standard:'부산',support_office:'예시교육지원청'},{level:1,percentile:p,directDetail:true,compactFacts:true});return {compact:card.dataset.feedCompact||'',panel:!!card.querySelector('.percentile-panel'),facts:!!card.querySelector('.glory-facts')};});assert.deepEqual(full,{compact:'',panel:true,facts:true});
     for(const file of ['search.html','search-lv1.html']){
      const html=read(file);
      assert.ok(html.includes('js/school-search-card-v1.js')&&html.indexOf('js/beagu-home-feed-card-v1.js')>0&&html.indexOf('js/beagu-home-feed-card-v1.js')<html.indexOf('js/school-discovery-v1.js'),file+' loads shared feed cards alongside full search cards');
      const mean='js/home-feed-percentile-mean-v1.js?v=20261215-compact-feed-r1';
      assert.equal(html.split(mean).length,2,file+' loads the shared cumulative mean once');
      assert.ok(html.indexOf(mean)<html.indexOf('js/region-personal-feed-v1.js'),file+' initializes the reader before rendering regions');
     }
    }
    assert.equal(f.requests.filter(r=>r.asset==='directory').length,1);assert.deepEqual(f.errors,[]);assert.deepEqual(f.unexpected,[]);
    const likeSearch=f.requests.filter(r=>r.body?.action==='public_school_like_search');
    assert.equal(likeSearch.length,1,'national like ranking is fetched once and cached across refreshes');
    assert.deepEqual({scope:likeSearch[0].body.scope,sort:likeSearch[0].body.sort,direction:likeSearch[0].body.direction,page:likeSearch[0].body.page,summary:likeSearch[0].body.summary},{scope:'national',sort:'like_count',direction:'desc',page:0,summary:false});
    assert.equal(likeSearch[0].headers['x-beagu-session'],undefined,'like ranking is a public aggregate without a session');
   }catch(e){await capture(page,'compact-failure-lv'+tier+'.png');throw e;}finally{await f.context.close();}
  }
  let shared=0;for(const key of Object.keys(levelResults[0]))if(levelResults.every(r=>r[key])){shared++;assert.deepEqual(levelResults[0][key],levelResults[1][key]);assert.deepEqual(levelResults[0][key],levelResults[2][key]);}assert.ok(shared>=8,'enough identical school/region identities compared at Lv.0/1/2');
  const mobile=await fixture(browser,{tier:1,width:390,height:1080});
  try{const {page}=mobile;await checkSurface(page);assert.equal(await page.locator('#beaguUnifiedCards').evaluate(el=>getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length),1);await page.evaluate(()=>scrollTo(0,0));await capture(page,'02-compact-mobile.png');const metric=page.locator('[data-feed-compact="1"] [data-feed-metric="male_teacher_ratio"]').first(),url=page.url();await metric.tap();await page.locator('#beaguHomeFeedTooltip').waitFor({state:'visible'});assert.match(await page.locator('#beaguHomeFeedTooltip').innerText(),/남성|남교사/);assert.equal(page.url(),url);const box=await page.locator('#beaguHomeFeedTooltip').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=390);await metric.tap();assert.equal(await page.locator('#beaguHomeFeedTooltip').isVisible(),false);// r3: real home mode and topic controls must not use rotary placement.
   for(const width of [320,390,430]){
    await page.setViewportSize({width,height:1080});
    const toolbar=page.locator('#beaguUnifiedToolbar'),subfilters=page.locator('#beaguUnifiedSubfilters');
    assert.deepEqual(await toolbar.locator('button span').allTextContents(),['발견','학교','지역']);
    assert.equal(await subfilters.isVisible(),false);
    for(const mode of ['school','region','all']){
     await toolbar.locator('[data-discovery-mode="'+mode+'"]').click();
     await page.waitForFunction(m=>document.documentElement.dataset.unifiedMode===m,mode);await settle(page);
     assert.equal(await subfilters.isVisible(),false);
     assert.equal(await page.locator('.beagu-feed-topics').isVisible(),false);
     assert.ok(await toolbar.locator('button').evaluateAll(nodes=>nodes.every(b=>{const r=b.getBoundingClientRect();return r.height>=44&&r.left>=0&&r.right<=innerWidth+1;})));
    }
    const tabs=await toolbar.locator('button').evaluateAll(nodes=>nodes.map(b=>b.getBoundingClientRect().width));assert.ok(Math.max(...tabs)-Math.min(...tabs)<1.1);
   }
   assert.deepEqual(mobile.errors,[]);assert.deepEqual(mobile.unexpected,[]);}finally{await mobile.context.close();}
  const failed=await fixture(browser,{tier:0,meanFailure:true});try{assert.ok(await failed.page.locator('[data-mean-state="error"]').count());assert.equal(await failed.page.locator('[data-mean-state="ready"]').count(),0,'unavailable 2023–26 endpoint is not replaced by old public mean');assert.match(await failed.page.locator('.beagu-feed-mean-value').first().innerText(),/^조회 실패$/);await failed.page.evaluate(()=>{for(const source of ['school','region'])BeaguUnifiedDiscovery.registerRefresh(source,{snapshot:()=>[],refresh:async()=>false});});
   await failed.page.locator('#beaguUnifiedToolbar [aria-pressed="true"]').click();
   await failed.page.waitForFunction(()=>document.querySelector('#beaguUnifiedRefreshStatus').classList.contains('has-error'));
   assert.ok(await failed.page.locator('#beaguUnifiedRefreshStatus').evaluate(n=>{const s=getComputedStyle(n),r=n.getBoundingClientRect();return r.width>200&&r.height>12&&s.clipPath==='none'&&s.display!=='none';}),'refresh failure guidance is visible and not permanently screen-reader-only');
   assert.match(await failed.page.locator('#beaguUnifiedRefreshStatus').innerText(),/다시 눌러/);
   assert.equal(await failed.page.locator('#beaguUnifiedToolbar [aria-pressed="true"]').getAttribute('aria-disabled'),'false','refresh can be retried after failure');assert.deepEqual(failed.errors,[]);}finally{await failed.context.close();}
  console.log('COMPACT HOME PASS: all-level sessionless means, real producer/like integration, 190–240px cards, 4-column desktop and 1-column mobile, hover/focus/tap explanations, unseen refresh and unchanged full search cards');
 }finally{await browser.close();}
}
if(require.main===module)run().catch(e=>{console.error(e);console.log('::error title=home-compact-feed-browser::'+String(e?.stack||e).replace(/%/g,'%25').replace(/\r/g,'%0D').replace(/\n/g,'%0A'));process.exitCode=1;});
module.exports={fixture,checkSurface,capture,notice,rows,meanRow};
