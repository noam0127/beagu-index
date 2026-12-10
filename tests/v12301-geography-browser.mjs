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
  const heroPages=['search.html','search-lv1.html','statistics.html','games.html'];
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
     assert.equal(boxes.boxes.length,4);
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
  console.log('PASS shared hero geometry, dark/light and 200% text in '+engine.name());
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
 }

 // DEV-0626 authenticated-route regression: use the actual regionPanel markup,
 // declared asset links, and shared module with synthetic public school data.
 // Reuse the existing Chromium/WebKit page; no new browser or live auth request.
 if(read('search.html').includes('0626-authfix1')){
  const module=read('js/beagu-region-discovery-v1.js');
  const css=read('styles/beagu-region-discovery-v1.css');
  const officeA='광주광역시동부교육지원청',officeB='광주광역시서부교육지원청';
  for(const file of ['search.html','search-lv1.html']){
   const source=read(file);
   assert.equal((source.match(/js\/beagu-region-discovery-v1\.js\?v=0626-authfix1/g)||[]).length,1,file+' shared JS');
   assert.equal((source.match(/styles\/beagu-region-discovery-v1\.css\?v=/g)||[]).length,1,file+' shared CSS');
   assert.match(source,/js\/public-school-basics-2026-v1\.js\?v=/);
   const markup=source.match(/<section\b[^>]*\bid="regionPanel"[^>]*>[\s\S]*?<\/section>/)?.[0];
   assert.ok(markup,file+' actual region panel');
   const authenticated=file==='search-lv1.html';
   await page.setViewportSize({width:390,height:844});
   await page.setContent('<!doctype html><meta charset="utf-8"><style>body{margin:0}select{max-width:100%}</style><div id="searchPanel"'+(authenticated?' hidden':'')+'>'+markup+'</div>');
   await page.addStyleTag({content:css});
   await page.evaluate(({officeA,officeB})=>{
    const province=document.getElementById('regionSelect'),office=document.getElementById('officeSelect');
    const rows=Array.from({length:6},(_,i)=>[String(1000001+i),'합성학교','광주',i<3?officeA:officeB,'공립']);
    window.BeaguPublicSchoolBasics2026={index:async()=>new Map(rows.map(r=>[r[0],{student_count:120,teacher_total:10}]))};
    window.fetch=async url=>{if(!String(url).endsWith('data/public-compare-school-directory-v1.json'))throw Error('unexpected fixture request');return Response.json({schema_version:2,count:rows.length,rows});};
    province.addEventListener('change',event=>{
     const target=event.detail?.rankingOffice;
     office.disabled=true;office.replaceChildren(new Option('교육지원청 불러오는 중',''));
     setTimeout(()=>{office.replaceChildren(new Option('전체',''),new Option(officeA,officeA),new Option(officeB,officeB));office.disabled=false;
      if(target){office.value=target;event.detail?.onSelected?.();}
     },10);
    });
    document.getElementById('beaguRegionReset').addEventListener('click',()=>{province.value='';office.replaceChildren(new Option('시도를 먼저 선택하세요',''));office.disabled=true;});
   },{officeA,officeB});
   await page.addScriptTag({content:module});
   const host=page.locator('#beaguRegionDiscovery'),heading=host.locator('h3');
   assert.equal(await host.isVisible(),false);
   if(authenticated)await page.locator('#searchPanel').evaluate(e=>e.hidden=false);
   await page.selectOption('#regionSelect','광주');
   await heading.filter({hasText:'광주 · 지역 알아보기'}).waitFor();
   await page.selectOption('#officeSelect',officeA);
   await heading.filter({hasText:officeA+' · 지역 알아보기'}).waitFor();
   await host.getByRole('button',{name:'지역 분석',exact:true}).click();
   await host.getByText('학교 규모별 분포',{exact:true}).waitFor();
   await host.getByRole('button',{name:'닮은 지역',exact:true}).click();
   await host.getByRole('button',{name:'지역 보기',exact:true}).click();
   await heading.filter({hasText:officeB+' · 지역 알아보기'}).waitFor();
   // History restores select values without a native change event.
   await page.evaluate(({officeA,officeB})=>{const o=document.getElementById('officeSelect');o.replaceChildren(new Option('전체',''),new Option(officeA,officeA),new Option(officeB,officeB));o.value=officeA;},{officeA,officeB});
   await heading.filter({hasText:officeA+' · 지역 알아보기'}).waitFor();
   await page.setViewportSize({width:1280,height:844});assert.equal(await host.isVisible(),true);
   await page.locator('#beaguRegionReset').click();await host.waitFor({state:'hidden'});
  }
  console.log('PASS public/authenticated region discovery, asynchronous office selection and restoration in '+engine.name());
 }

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
