import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import fs from 'node:fs';
const read=p=>fs.readFileSync(p,'utf8');
const html=read('school-report.html'),start=html.indexOf('  function ordinalChoicePosition('),end=html.indexOf('  // Repeated',start);
const visual=html.slice(start,html.indexOf('  // 반복된 응답 방법',start));
const style=Array.from(html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g),m=>m[1]).join('\n');
for(const engine of [chromium,webkit]){
 const b=await engine.launch({headless:true,...(engine===chromium&&process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});
 try{
 const page=await b.newPage({viewport:{width:390,height:844}});
 await page.route('**/*',r=>r.abort());
 await page.setContent('<!doctype html><meta charset="utf-8"><main id="fixture"></main><div id="adminAuto2026" hidden></div>');
 await page.addStyleTag({content:style});
 await page.addScriptTag({content:visual+'\nwindow.visual=questionComparisonVisual;'});
 await page.evaluate(()=>{document.querySelector('#fixture').append(visual({nation:'그렇다',regional:'보통이다',school:'매우 그렇다',kindNation:'ordinal_mean',kindRegion:'ordinal_mean',options:['전혀 그렇지 않다','그렇지 않다','보통이다','그렇다','매우 그렇다'],year:2026,area:'부산'}));});
 assert.match(await page.locator('.question-visual-values').innerText(),/전국 평균 보기/);
 for(const width of [390,1280]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);}
 await page.evaluate(()=>{window.SUPABASE_URL='https://fixture.invalid';window.supabaseClient={auth:{getSession:async()=>({data:{session:{access_token:'synthetic-admin'}}})}};window.payloads=[];window.calls=[];window.BeaguEditedSheet={validClientId:()=>true,prepare:async()=>{},source:()=>({id:'fixture'}),authorize:async()=> 'synthetic-google',read:async(ref,token,include)=>{calls.push(include);return [[['header'],['row']],[['key','value']],[['national']],[['regional']]];}};window.fetch=async(url,o)=>{payloads.push(JSON.parse(o.body));return Response.json({ok:true,schools:1})};});
 await page.addScriptTag({content:read('js/beagu-2026-edited-admin-v1.js')});
 await page.evaluate(()=>Beagu2026ReviewAdmin.mount('viewer'));assert.equal(await page.locator('#adminAuto2026').isVisible(),false);
 await page.evaluate(()=>Beagu2026ReviewAdmin.mount('owner'));
 await page.locator('#adminAuto2026 details summary').filter({hasText:'비상 복구용 수동 편집본 등록'}).click();
 await page.locator('#adminAuto2026 input[type=url]').fill('https://docs.google.com/spreadsheets/d/fixture/edit');
 await page.locator('#adminAuto2026 input[type=checkbox]').check();
 await page.getByRole('button',{name:'2026 편집본 등록 및 공개'}).click();
 await page.getByText(/1개교 편집본 등록 완료/).waitFor();
 const result=await page.evaluate(()=>({payloads,calls}));assert.equal(result.calls[0],true);assert.equal(result.payloads.find(p=>p.action==='edited_2026_publish_snapshot')?.comparisonReview,'CONFIRM_REVIEWED_COMPARISONS');assert(!JSON.stringify(result.payloads).includes('synthetic-google'));
 await page.evaluate(()=>Beagu2026ReviewAdmin.reset());assert.equal(await page.locator('#adminAuto2026').isVisible(),false);

 // Use the same browser and page; verify actual shared hero markup and CSS without
 // any authentication, external requests, extra browsers or new CI workflows.
 const heroCss=read('styles/beagu-aligned-heroes-v1290900.css');
 if(heroCss.includes('min-height:10rem!important')){
  const compactPages=['search.html','search-lv1.html'];
  const heroPages=['statistics.html','games.html'];
  const fragments=heroPages.map(file=>{
   const source=read(file);
   const match=source.match(/<section[^>]*\bdata-aligned-hero\b[^>]*>[\s\S]*?<\/section>/);
   assert.ok(match,file+' existing semantic hero');
   assert.match(source,/beagu-aligned-heroes-v1290900\.css\?v=13109-adaptive-heroes/);
   return match[0];
  });
  for(const width of [320,390,1280]){
   await page.setViewportSize({width,height:844});
   for(const colorScheme of ['light','dark']){
    await page.emulateMedia({colorScheme});
    await page.setContent('<!doctype html><meta charset="utf-8"><style>body{margin:0}main{width:100%}</style><body class="beagu-ui-page"><main>'+fragments.join('')+'</main></body>');
    await page.addStyleTag({content:heroCss});
    for(const size of [16,32]){
     const boxes=await page.evaluate(size=>{
      document.documentElement.style.fontSize=size+'px';
      const w=innerWidth;
      return {w,scroll:document.documentElement.scrollWidth,boxes:Array.from(document.querySelectorAll('[data-aligned-hero]'),el=>{
       const box=el.getBoundingClientRect(),copy=el.querySelector('.beagu-hero-copy').getBoundingClientRect(),title=el.querySelector('h1').getBoundingClientRect(),lead=el.querySelector('.beagu-hero-lead').getBoundingClientRect(),icon=el.querySelector('svg').getBoundingClientRect();
       return {h:box.height,fit:copy.left>=box.left-1&&copy.right<=box.right+1&&copy.top>=box.top-1&&copy.bottom<=box.bottom+1&&lead.bottom<=box.bottom+1&&title.bottom<=lead.top+1&&icon.left>=copy.right-1&&icon.right<=box.right+1,leadFont:parseFloat(getComputedStyle(el.querySelector('.beagu-hero-lead')).fontSize)};
      })};
     },size);
     assert.equal(boxes.boxes.length,heroPages.length);
     assert.ok(boxes.scroll<=boxes.w+1,'no horizontal overflow '+width+'/'+colorScheme+'/'+size);
     for(const box of boxes.boxes){
      assert.ok(box.fit,'text and icon fit '+width+'/'+colorScheme+'/'+size+' '+JSON.stringify(box));
      assert.ok(box.h>=(width<=720?8.75:10)*size-1,'shared minimum height');
      assert.ok(box.leadFont>=size*.875,'readable scalable lead');
     }
     if(size===16&&width>=390)assert.ok(Math.max(...boxes.boxes.map(x=>x.h))-Math.min(...boxes.boxes.map(x=>x.h))<=1,'equal normal-height heroes');
    }
   }
  }
  // Search retains a semantic H1 but no visible duplicate header or survey callout.
  for(const file of compactPages){
   const source=read(file),hero=source.match(/<section[^>]*\bdata-region-compact-heading\b[^>]*>[\s\S]*?<\/section>/),survey=source.match(/<section[^>]*\bdata-region-removed-survey\b[^>]*>[\s\S]*?<\/section>/);
   assert.ok(hero&&survey,file+' exact compact markup');assert.match(hero[0],/<h1 id="searchTitle" aria-label="지역검색">/);assert.doesNotMatch(hero[0],/svg|beagu-hero-lead/);
   for(const width of [320,390,1280]){
    await page.setViewportSize({width,height:844});
    await page.setContent('<!doctype html><meta charset="utf-8"><body class="beagu-ui-page '+(file==='search.html'?'beagu-page-search':'beagu-page-lv1')+'"><main id="main-content">'+survey[0]+hero[0]+'<div id="after">검색</div></main></body>');
    await page.addStyleTag({content:heroCss});await page.addStyleTag({content:read('styles/region-personal-feed-v1.css')});
    const compact=await page.evaluate(()=>{const h=document.querySelector('[data-region-compact-heading]'),s=document.querySelector('[data-region-removed-survey]'),r=h.getBoundingClientRect();return {w:r.width,h:r.height,position:getComputedStyle(h).position,survey:getComputedStyle(s).display,overflow:document.documentElement.scrollWidth>innerWidth+1};});
    assert.ok(compact.w<=1&&compact.h<=1&&compact.position==='absolute'&&compact.survey==='none'&&!compact.overflow,JSON.stringify({file,width,compact}));
   }
  }
  console.log('PASS shared hero geometry, compact search, dark/light and 200% text in '+engine.name());
 }


 // Reuse this existing local fixture/browser for search presentation regressions.
 const regionSource=read('js/beagu-region-explore-v11510.js');
 if(regionSource.includes('dataset.beaguExploreState')){
  const regionCss=read('styles/beagu-region-explore-v11510.css');
  await page.setViewportSize({width:320,height:844});
  await page.setContent('<!doctype html><meta charset="utf-8"><style>body{margin:0}</style><select id="regionSelect"><option value="부산">부산</option><option value="재외한국학교">재외한국학교</option></select><select id="officeSelect"><option value="">전체</option><option value="A" selected>지원청 A</option></select><div id="fixture"></div>');
  await page.addStyleTag({content:regionCss});
  await page.addScriptTag({content:regionSource});
  await page.evaluate(()=>{window.retries=0;window.expands=0;BeaguRegionExplore.loading(document.querySelector('#fixture'))});
  assert.equal(await page.locator('[data-beagu-explore-state="loading"] .beagu-explore-skeleton').count(),3);
  assert.equal(await page.locator('.beagu-explore-skeleton-group').getAttribute('aria-hidden'),'true');
  assert.match(await page.locator('.beagu-explore-state-title').innerText(),/검색하고 있습니다/);
  await page.evaluate(()=>BeaguRegionExplore.empty(document.querySelector('#fixture'),'region',()=>window.expands++));
  assert.equal(await page.locator('[data-beagu-explore-state="empty"]').count(),1);
  assert.equal(await page.locator('[role=status]').innerText(),'검색 결과가 없습니다.');
  await page.getByRole('button',{name:'전체 교육지원청 검색',exact:true}).click();
  assert.equal(await page.evaluate(()=>window.expands),1);
  await page.selectOption('#regionSelect','재외한국학교');
  await page.evaluate(()=>BeaguRegionExplore.empty(document.querySelector('#fixture'),'region',()=>window.expands++));
  assert.equal(await page.getByRole('button',{name:'전체 국가 검색',exact:true}).count(),1);
  await page.evaluate(()=>BeaguRegionExplore.empty(document.querySelector('#fixture'),'name',()=>window.expands++));
  assert.equal(await page.locator('#fixture button').count(),0);
  await page.evaluate(()=>BeaguRegionExplore.error(document.querySelector('#fixture'),()=>window.retries++));
  assert.equal(await page.locator('[data-beagu-explore-state="error"]').count(),1);
  const retry=page.getByRole('button',{name:'다시 시도',exact:true});
  assert.ok((await retry.boundingBox()).height>=44);
  await retry.focus();await page.keyboard.press('Enter');await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>window.retries),1);
  for(const colorScheme of ['light','dark']){
   await page.emulateMedia({colorScheme});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   const bg=await page.locator('[data-beagu-explore-state="error"]').evaluate(e=>getComputedStyle(e).backgroundColor);
   assert.equal(bg,colorScheme==='dark'?'rgb(57, 43, 34)':'rgb(255, 247, 237)');
  }
  await page.evaluate(()=>BeaguRegionExplore.loading(document.querySelector('#fixture')));
  assert.equal(await page.locator('[data-beagu-explore-state="error"]').count(),0);
  console.log('PASS distinct search states, unchanged expand/retry actions and mobile contrast in '+engine.name());
  // Real browser hit testing and native link activation, reusing this engine.
  // The complete link including slogan and padding must activate, not only the arrow.
  const regionalFixture='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="https://fixture.invalid/"><style>body{margin:0;padding:8px}#regionPanel{--court-subtle:#f1f5fb;--court-accent:#2458d3}</style><div id="regionPanel" class="beagu-region-explore"><select id="regionSelect"><option value="경기">경기</option></select><select id="officeSelect"><option value="">전체</option></select></div>';
  const destination='https://fixture.invalid/survey.html?region='+encodeURIComponent('경기')+'#tc-region-stories';
  const mountBanner=async(p)=>{
   await p.setContent(regionalFixture);
   await p.addStyleTag({content:regionCss});
   await p.addScriptTag({content:regionSource});
   await p.evaluate(()=>BeaguRegionExplore.sync());
   await p.locator('#beaguEducationMotto').waitFor({state:'visible'});
   return p.locator('#beaguEducationMotto');
  };
  const registerDestination=async(p)=>p.route('https://fixture.invalid/survey.html?*',r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><section id="tc-region-stories">지역 특징 근거</section>'}));
  await registerDestination(page);
  await page.emulateMedia({colorScheme:'light'});
  await page.setViewportSize({width:1280,height:844});
  let banner=await mountBanner(page);
  const initial=await banner.evaluate(e=>({bg:getComputedStyle(e).backgroundColor,cursor:getComputedStyle(e).cursor,arrow:getComputedStyle(e.firstElementChild,'::after').content,rect:e.getBoundingClientRect().toJSON(),href:e.href}));
  assert.equal(initial.cursor,'pointer');assert.ok(initial.arrow.includes('›'));assert.equal(initial.href,destination);assert.ok(initial.rect.height>=44);
  await banner.hover({position:{x:3,y:3}});
  const hovered=await banner.evaluate(e=>({bg:getComputedStyle(e).backgroundColor,outline:getComputedStyle(e).outlineStyle,rect:e.getBoundingClientRect().toJSON(),full:getComputedStyle(e.lastElementChild).cursor,hit:document.elementFromPoint(e.getBoundingClientRect().left+3,e.getBoundingClientRect().top+3)?.closest('a')===e}));
  assert.notEqual(hovered.bg,initial.bg);assert.equal(hovered.outline,'solid');assert.deepEqual(hovered.rect,initial.rect);assert.equal(hovered.full,'pointer');assert.ok(hovered.hit);
  await Promise.all([page.waitForURL(destination),banner.click({position:{x:3,y:3}})]);
  assert.equal(await page.locator('#tc-region-stories').textContent(),'지역 특징 근거');
  await page.goto('about:blank');banner=await mountBanner(page);
  await page.locator('#officeSelect').focus();await page.keyboard.press('Tab');
  assert.equal(await banner.evaluate(e=>document.activeElement===e),true);
  assert.ok(await banner.evaluate(e=>e.matches(':focus-visible')&&parseFloat(getComputedStyle(e).outlineWidth)>=3));
  await Promise.all([page.waitForURL(destination),page.keyboard.press('Enter')]);
  const touchContext=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  try{
   const touch=await touchContext.newPage();await touch.route('**/*',r=>r.abort());await registerDestination(touch);
   const touchBanner=await mountBanner(touch);const rect=await touchBanner.boundingBox();
   assert.equal(await touch.evaluate(()=>innerWidth),390,'mobile fixture uses device viewport, not the default 980px layout viewport');
   assert.ok(rect.height>=44);assert.ok(await touchBanner.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&document.elementFromPoint(e.getBoundingClientRect().left+3,e.getBoundingClientRect().bottom-3)?.closest('a')===e));
   await Promise.all([touch.waitForURL(destination),touchBanner.tap({position:{x:3,y:rect.height-3}})]);
   assert.equal(await touch.locator('#tc-region-stories').textContent(),'지역 특징 근거');
  }finally{await touchContext.close();}
  console.log('PASS regional whole-card click, hover, arrow, keyboard focus/Enter and mobile tap in '+engine.name());
 }


 // #596: reuse existing Chromium/WebKit for real dialog DOM and 390px, no live API.
 const comparison=await b.newPage({viewport:{width:390,height:844}});
 try{
  await comparison.route('**/*',r=>r.abort());
  await comparison.setContent('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><span id="metric-fixture">901명</span>');
  await comparison.addStyleTag({content:read('styles/public-metric-compare-v1.css')});
  const baseFiles=['data/public-compare-school-directory-v1.json','data/public-school-basics-2026-v1.json','data/public-lv0-percentiles-v1.2.json'];
  const addressFile='data/public-school-address-groups-v1.json',officeFile='data/public-office-jurisdiction-pilot-v1.json';
  const publicFiles=[...baseFiles,addressFile,officeFile];
  await comparison.evaluate(payload=>{window.metricRequests=[];window.failAddress=true;window.unexpectedRequests=[];window.fetch=async input=>{const path=String(input).split('?')[0];window.metricRequests.push(path);if(!Object.hasOwn(payload,path)){window.unexpectedRequests.push(path);throw Error('UNEXPECTED_FETCH');}if(path==='data/public-school-address-groups-v1.json'&&window.failAddress)return new Response('',{status:503});return Response.json(payload[path]);};},Object.fromEntries(publicFiles.map(p=>[p,JSON.parse(read(p))])));
  await comparison.addScriptTag({content:read('js/public-metric-drilldown-v1.js')});
  await comparison.addScriptTag({content:read('js/public-office-jurisdiction-v1.js')});
  await comparison.addScriptTag({content:read('js/public-metric-compare-v1.js')});
  assert.equal(await comparison.evaluate(()=>{const h=document.createElement('span');h.textContent='1';return BeaguPublicMetricCompare.linkValue(h,'7832070','private_answers',2026,1);}),false);
  assert.deepEqual(await comparison.evaluate(()=>window.metricRequests),[]);
  assert.equal(await comparison.evaluate(()=>BeaguPublicMetricCompare.linkValue(document.getElementById('metric-fixture'),'7832070','student_count',2026,901)),true);
  await comparison.getByRole('button',{name:'학생 수 901명 · 지역 및 학교별 비교'}).click();
  await comparison.getByText('선택 학교 · 현재 표시 범위 밖 (정렬 순서 유지)',{exact:true}).waitFor();
  const dialog=comparison.locator('dialog[open]');
  assert.match(await dialog.locator('.metric-summary').innerText(),/204\.16명.*37.*37/);
  assert.match(await dialog.locator('[data-metric-definition="school"]').innerText(),/학교별 재학생 수/);
  assert.match(await dialog.locator('[data-metric-definition="aggregate"]').innerText(),/유효 학교 수 \(37교\)/);
  assert.match(await dialog.innerText(),/자료 없음 0교.*공시 기준일 미확인/);
  assert.equal(await dialog.locator('[aria-label="선택 학교"] [aria-current="true"]').count(),1);
  assert.equal(await dialog.getByRole('button',{name:'행정구역',exact:true}).count(),1);
  assert.deepEqual((await comparison.evaluate(()=>window.metricRequests)).sort(),baseFiles.slice().sort());
  assert.equal(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+2),true,'390px dialog has no horizontal overflow');
  await dialog.getByRole('button',{name:'더 보기 (25 / 37)'}).click();
  assert.equal(await dialog.locator('[aria-current="true"]').count(),1);
  assert.equal(await dialog.locator('[aria-label="선택 학교"]').count(),0);
  await dialog.getByLabel('자료 연도').selectOption('2025');
  assert.match(await dialog.innerText(),/현재값으로 대체하지 않습니다/);
  assert.equal(await dialog.locator('.metric-list').count(),0);
  await dialog.getByLabel('자료 연도').selectOption('2026');
  await dialog.getByRole('button',{name:'전국',exact:true}).click();
  assert.match(await dialog.innerText(),/결측 [0-9]+교/);
  await dialog.getByRole('button',{name:'강원',exact:true}).click();
  await dialog.getByRole('button',{name:'강원특별자치도강릉교육지원청',exact:true}).click();
  assert.match(await dialog.locator('.metric-summary').innerText(),/204\.16명/);
  // Address requests are deferred, failure is recoverable, and cached data stays in its own hierarchy.
  await dialog.getByRole('button',{name:'행정구역',exact:true}).click();
  await dialog.getByText(/주소 자료를 불러오거나 검증하지 못했습니다/).waitFor();
  await dialog.getByRole('button',{name:'교육행정으로 돌아가기',exact:true}).click();
  assert.match(await dialog.locator('.metric-summary').innerText(),/204\.16명/);
  await comparison.evaluate(()=>{window.failAddress=false;});
  await dialog.getByRole('button',{name:'행정구역',exact:true}).click();
  await dialog.getByText(/주소 기반 시범 자료 · 전국 집계 아님/).waitFor();
  assert.match(await dialog.locator('.metric-summary').innerText(),/204\.16명/);
  assert.match(await dialog.innerText(),/6330교 연결, 39교/);
  await dialog.getByRole('button',{name:'전국 행정구역',exact:true}).click();
  await dialog.getByRole('button',{name:'강원특별자치도',exact:true}).click();
  assert.equal(await dialog.getByRole('button',{name:'속초시',exact:true}).count(),1);
  assert.equal(await dialog.getByRole('button',{name:'양양군',exact:true}).count(),1);
  await dialog.getByRole('button',{name:'강릉시',exact:true}).click();
  assert.match(await dialog.locator('.metric-summary').innerText(),/204\.16명/);
  await dialog.getByRole('button',{name:'교육행정',exact:true}).click();
  await dialog.getByRole('button',{name:'행정구역',exact:true}).click();
  assert.equal((await comparison.evaluate(()=>window.metricRequests)).filter(p=>p===addressFile).length,2);
  await dialog.getByLabel('자료 연도').selectOption('2025');
  assert.match(await dialog.innerText(),/현재값으로 대체하지 않습니다/);
  assert.equal(await dialog.locator('.metric-list').count(),0);
  await dialog.getByLabel('자료 연도').selectOption('2026');
  for(const width of [390,1280]){
   await comparison.setViewportSize({width,height:844});
   assert.ok(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+2),'address dialog fits '+width+'px');
  }
  await dialog.getByRole('button',{name:'닫기',exact:true}).click();
  await comparison.locator('dialog[open]').waitFor({state:'hidden'});
  await comparison.waitForFunction(()=>document.activeElement===document.querySelector('#metric-fixture button'));

  // Real DOM for the independent people panel; static menu order uses the actual committed markup.
  const nav=html.match(/<nav[^>]*id="reportDetailJumps"[^>]*>[\s\S]*?<\/nav>/)?.[0];
  assert.ok(nav,'existing report detail rail');
  await comparison.evaluate(nav=>{const fixture=document.createElement('div');fixture.id='people-fixture';fixture.innerHTML=nav;const host=document.createElement('section');host.id='people-test';host.className='beagu-education-people';fixture.append(host);document.body.append(fixture);},nav);
  assert.deepEqual(await comparison.locator('#reportDetailJumps a').evaluateAll(links=>links.map(a=>a.getAttribute('href'))),['#reportSchoolBasics','#reportHistory','#schoolAiTools','#reportSimilarSchools','#reportEducationPeople']);
  const people=comparison.locator('#people-test');
  await comparison.evaluate(()=>BeaguPublicMetricCompare.syncPeople(document.getElementById('people-test'),'7832070',false));
  assert.equal((await comparison.evaluate(()=>window.metricRequests)).filter(p=>p===officeFile).length,0);
  await comparison.evaluate(()=>BeaguPublicMetricCompare.syncPeople(document.getElementById('people-test'),'7832070',true));
  await people.getByText(/강장혁/).first().waitFor();
  assert.match(await people.locator('[data-people-group="province"]').innerText(),/강삼영/);
  assert.match(await people.locator('[data-people-group="local"]').innerText(),/김기현/);
  assert.deepEqual(await people.locator('details').evaluateAll(nodes=>nodes.map(n=>[n.getAttribute('data-people-group'),n.open])),[['national',false],['province',true],['local',true]]);
  await people.locator('[data-people-group="national"] summary').click();
  await people.locator('[data-people-group="province"] summary').click();
  await people.getByLabel('자료 연도').selectOption('2024');
  await people.getByText(/정태범/).first().waitFor();
  assert.match(await people.locator('[data-people-group="local"]').innerText(),/김기현/);
  assert.doesNotMatch(await people.textContent(),/강장혁/);
  assert.deepEqual(await people.locator('details').evaluateAll(nodes=>nodes.map(n=>n.open)),[true,false,true]);
  // Force native clicks and year changes into one task, before queued toggle events are dispatched.
  await people.evaluate(host=>{
   host.querySelector('[data-people-group="national"] summary').click();
   host.querySelector('[data-people-group="province"] summary').click();
   host.querySelector('[data-people-group="local"] summary').click();
   const year=host.querySelector('select');
   year.value='2025';year.dispatchEvent(new Event('change',{bubbles:true}));
   year.value='2024';year.dispatchEvent(new Event('change',{bubbles:true}));
  });
  await people.getByText(/정태범/).first().waitFor({state:'attached'});
  assert.deepEqual(await people.locator('details').evaluateAll(nodes=>nodes.map(n=>n.open)),[false,true,false]);
  assert.doesNotMatch(await people.textContent(),/강장혁/);
  assert.ok(await people.locator('a').evaluateAll(links=>links.length>0&&links.every(a=>a.href.startsWith('https://')&&a.rel.includes('noopener'))));
  for(const width of [390,1280]){
   await comparison.setViewportSize({width,height:844});
   assert.ok(await people.evaluate(e=>e.scrollWidth<=e.clientWidth+2),'people panel fits '+width+'px');
  }
  await comparison.evaluate(()=>{const h=document.getElementById('people-test');BeaguPublicMetricCompare.syncPeople(h,'7832070',false);BeaguPublicMetricCompare.syncPeople(h,'7832070',true);});
  assert.match(await people.textContent(),/정태범/);
  await comparison.evaluate(()=>BeaguPublicMetricCompare.syncPeople(document.getElementById('people-test'),'ZZZZZZZ',true));
  await people.getByText(/공개 명부에서 학교를 확인하지 못했습니다/).waitFor();
  await comparison.evaluate(()=>BeaguPublicMetricCompare.syncPeople(document.getElementById('people-test'),'',false));
  assert.equal(await people.textContent(),'');
  assert.deepEqual((await comparison.evaluate(()=>window.metricRequests)).sort(),[...publicFiles,addressFile].sort());
  assert.deepEqual(await comparison.evaluate(()=>window.unexpectedRequests),[]);
  console.log('PASS #596 real dialog and independent people DOM, 390/1280, address retry/cache, past-year fail-closed, no protected requests '+engine.name());
 }finally{await comparison.close();}
 }finally{await b.close();}
}
console.log('PASS Chromium/WebKit 390/1280 display and owner review submission');

// Reuse the existing browser toolchain for the new candidate; no installation.
if (fs.existsSync('tests/v12801-mbti-browser.mjs')) await import('./v12801-mbti-browser.mjs');

// DEV-0612: actual Chromium/WebKit DOM, fixture API only.
if (fs.existsSync('tests/school-discovery-browser.mjs')) await import('./school-discovery-browser.mjs');

// Public-only comparison regression, using existing CI and committed fixtures.
await import('./public-metric-drilldown-v1.cjs');
await import('./public-metric-compare-v1.cjs');
