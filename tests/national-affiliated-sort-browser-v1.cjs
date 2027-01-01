'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');

// Exercise the shipped renderer with synthetic records. No request can leave
// this fixture, and no live school, account, or publication data is modified.
const offices=['강원특별자치도강릉교육지원청','강원특별자치도원주교육지원청','강원특별자치도춘천교육지원청','부산광역시동래교육지원청','부산광역시해운대교육지원청','부산광역시서부교육지원청'];
const rows=Array.from({length:45},(_,i)=>[String(7500000+i),'검증 '+String(i===18?17:i).padStart(2,'0')+'초등학교',i<24?'강원':'부산',offices[Math.floor(i/8)],'공립']);
const overseas=['7599999','국외 검증초등학교','재외한국학교','국외교육원','사립'];
const target='강원'+String.fromCharCode(31)+offices[0];
const id=i=>String(7500000+i);
// v2.02.28o 배치 14차: 승진 가산점 지정은 비회원 포함 전 레벨 공개 — 정렬 기준 잠금 레벨 2 → 0.
// v2.02.45(석담님 2027-01-01 22:50 지시): 승진 가산점(도서·벽지·접적 포함)은 Lv.2부터 — 정렬 최소 레벨 2.
const criteria={school_name:0,address:0,like_count:0,student_count:1,male_teacher_ratio:1,junior_teacher_ratio:1,beagu_percentile_mean:1,view_count:1,game_points:1,beagu_percentile_2026:2,housing_price_won:2,september_participation_rate:2,promotion_designation:2};

async function schools(page){return page.locator('.region-detail-school-list > div').evaluateAll(es=>es.map(e=>e.dataset.schoolId||new URL(e.querySelector('a').href).searchParams.get('school_id')));}
async function waitFirst(page,expected){await page.waitForFunction(value=>new URL(document.querySelector('.region-detail-school-list a')?.href||location.href).searchParams.get('school_id')===value,expected);}
async function sortedPages(page){
 const ids=[];
 for(let i=0;i<4;i++){
  ids.push(...await schools(page));
  const next=page.locator('.region-detail-page').getByRole('button',{name:'다음',exact:true});
  if(await next.isDisabled())return ids;
  await next.click();
 }
 throw Error('Fixture pagination did not end');
}
async function navigateRegion(page,regionId){
 await page.evaluate(value=>{const url=new URL(location.href);url.hash='region-detail='+encodeURIComponent(value);history.pushState(null,'',url);dispatchEvent(new PopStateEvent('popstate'));},regionId);
}
async function resolvePending(page,index){
 await page.evaluate(async n=>{const pending=window.fixturePending[n];if(!pending)throw Error('Missing deferred ranking '+n);pending.resolve(pending.response);await Promise.resolve();await Promise.resolve();},index);
}
async function deferSort(page,sort){
 const index=await page.evaluate(()=>{window.fixtureHold=true;return window.fixturePending.length;});
 await page.locator('#beaguAggregateSort').selectOption(sort);
 await page.waitForFunction(n=>window.fixturePending.length===n+1,index);
 return index;
}

module.exports=async function nationalAffiliatedSortBrowser(browser){
 for(const [width,tier] of [[390,0],[1280,0],[390,1],[1280,1],[390,2],[1280,2]]){
  const html=read(tier?'search-lv1.html':'search.html'),markup=html.match(/<section id="beaguRegionPersonalFeed"[\s\S]*?<\/section>/)[0];
  const page=await browser.newPage({viewport:{width,height:844}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  try{
   await page.route('**/*',route=>route.request().url().startsWith('https://national-affiliated-sort.invalid/')?route.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body class="beagu-ui-page beagu-page-search"><main id="main-content" class="container"><div class="beagu-region-desktop-workspace"><section id="regionPanel"><div class="field-group"><select id="regionSelect"><option value="">선택</option><option>강원</option><option>부산</option></select><select id="officeSelect"></select></div></section><div id="resultCount"></div><div id="results"></div><div id="pager" hidden></div></div>'+markup+'</main></body></html>'}):route.abort());
   await page.goto('https://national-affiliated-sort.invalid/#region-detail=national');
   await page.addStyleTag({content:'*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif}.container{max-width:1240px;margin:auto;padding:12px}.school-card{border:1px solid #ccd5e0;border-radius:12px;padding:12px}[hidden]{display:none!important}'+read('styles/beagu-wide-workspaces-v1.css')+read('styles/region-personal-feed-v1.css')});
   await page.evaluate(({rows,overseas,tier})=>{
    localStorage.setItem('beagu-visitor-v1','11111111-1111-4111-8111-111111111111');
    if(tier)localStorage.setItem('beagu-level-session-v1','a'.repeat(64));
    window.fixtureTier=tier;window.fixtureRequests=[];window.fixturePending=[];window.fixtureHold=false;window.fixtureFailNext=false;window.fixtureBadNext=false;
    window.BeaguVerifyLevelSession=async()=>({ok:true,json:async()=>({level:window.fixtureTier,provisional:false,expires_at:'2099-01-01T00:00:00Z'})});
    window.BeaguPublicSchoolBasics2026={index:async()=>new Map(rows.map((r,i)=>[r[0],{
     student_count:i===3?null:i===41?0:i===44?999:i===17||i===18?33:i+1,
     teacher_total:10,male_teacher_ratio:i===3?null:i===44?99:i%40,
     second_grade_teacher_ratio:i===3?null:i===44?88:i%20
    }]))};
    window.BeaguPublic={buildIndex:data=>new Map(data.rows.map(r=>[r.school_id,r]))};
    window.fetch=async url=>{
     if(String(url).includes('public-compare-school-directory'))return {ok:true,json:async()=>({schema_version:2,source:'public.schools',generated_at:'2026-12-15',count:rows.length+1,rows:[...rows,overseas]})};
     if(String(url).includes('public-lv0-percentiles'))return {ok:true,json:async()=>({updated:'2026-12-15',rows:rows.map((r,i)=>({school_id:r[0],percentiles:i===3?[null,null,null]:i===41?[0,0,0]:i===44?[90,null,90]:[i,i+1,i+2]}))})};
     throw Error('Unexpected external request '+url);
    };
    // The mock service has predetermined global ordering. The browser receives
    // one page at a time, so a page-local re-sort cannot pass these assertions.
    function response(sort,direction,page){
     const n=rows.length,all=Array.from({length:n},(_,i)=>i),descending=sort==='view_count'?all:[...all].reverse();
     let order=direction==='asc'?[...descending].reverse():descending;
     if(sort==='address')order=direction==='asc'?all:[...all].reverse();
     if(sort==='promotion_designation')order=[...all.filter(i=>i%2===0),...all.filter(i=>i%2!==0)];
     const value=i=>sort==='address'?'확인시 확인로 '+String(i).padStart(3,'0'):sort==='like_count'?i:sort==='view_count'?n-1-i:sort==='game_points'?3000+i:sort==='beagu_percentile_2026'||sort==='september_participation_rate'?i*2:sort==='housing_price_won'?100000000+i*1000:sort==='promotion_designation'?(i%2===0?1:null):null;
     return {scope:'national',sort,direction,page,total:n,valid:sort==='promotion_designation'?Math.ceil(n/2):n,schools:order.slice(page*20,page*20+20).map(i=>({id:rows[i][0],name:rows[i][1],region:rows[i][2],office:rows[i][3],value:value(i)}))};
    }
    function ranked(sort,direction,page,source,args){
     const entry={sort,direction,page,source,...(args?{args}:{})};window.fixtureRequests.push(entry);
     if(window.fixtureFailNext){window.fixtureFailNext=false;return Promise.reject(Error('FIXTURE_UNAVAILABLE'));}
     const result=response(sort,direction,page);
     if(window.fixtureBadNext){window.fixtureBadNext=false;result.page=page+1;}
     if(window.fixtureHold)return new Promise(resolve=>window.fixturePending.push({entry,response:result,resolve}));
     return Promise.resolve(result);
    }
    window.BeaguSchoolLikes={search:args=>ranked(args.sort,args.direction,args.page,'public',args)};
    window.BeaguNationalRank={read:(sort,direction,page)=>ranked(sort,direction,page,'signed')};
    document.getElementById('regionSelect').addEventListener('change',event=>{
     const office=document.getElementById('officeSelect'),selected=event.detail?.rankingOffice||'',region=event.target.value;
     office.replaceChildren(new Option('전체',''),...[...new Set(rows.filter(r=>r[2]===region).map(r=>r[3]))].map(o=>new Option(o,o)));office.disabled=false;office.value=selected;
     document.getElementById('results').textContent='해당 지역 소속학교';event.detail?.onSelected?.();
    });
   },{rows,overseas,tier});
   for(const script of ['js/personal-discovery-v1.js','js/beagu-recent-views-v1.js','js/region-personal-feed-v1.js'])await page.addScriptTag({content:read(script)});
   await waitFirst(page,id(0));
   const select=page.locator('#beaguAggregateSort'),direction=page.locator('.region-aggregate-direction'),count=page.locator('.region-aggregate-count'),aggregate=page.locator('#beaguRegionDetailSchoolList'),tail=page.locator('.region-detail-tail');
   assert.equal(await select.inputValue(),'school_name');
   assert.match(await count.textContent(),/45개교/,'national listing excludes the overseas record');
   assert.deepEqual(await schools(page),Array.from({length:20},(_,i)=>id(i)),'default Korean name ordering uses stable IDs for identical names');
   const options=await select.locator('option').evaluateAll(es=>es.map(e=>({value:e.value,disabled:e.disabled})));
   assert.equal(options.length,13);assert.deepEqual(new Set(options.map(o=>o.value)),new Set(Object.keys(criteria)));
   for(const option of options)assert.equal(option.disabled,criteria[option.value]>tier,'level gate for '+option.value);
   assert.deepEqual(await page.locator('.region-detail-tabs [role=tab]').allTextContents(),['소속학교','소속 시·도교육청','소속 교육지원청','지역분석'],'national school and authority lists stay separate from analysis');
   assert.equal(await tail.locator('.region-detail-similar-content').count(),1,'current bottom recommendation section survives');
   const recent=await page.evaluate(()=>BeaguRecentViews.read().rows);
   assert.equal(recent.length,1);assert.equal(recent[0].id,'national');
   assert.equal(await page.locator('label[for="beaguAggregateSort"]').count(),1);
   assert.equal(await count.getAttribute('aria-live'),'polite');

   if(tier>=1){
    await page.locator('.region-detail-page').getByRole('button',{name:'다음',exact:true}).click();
    assert.match(await page.locator('.region-detail-page').textContent(),/2\s*\/\s*3/);
    await select.focus();await select.selectOption('student_count');await waitFirst(page,id(44));
    assert.match(await page.locator('.region-detail-page').textContent(),/1\s*\/\s*3/,'criterion changes restart at page one');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'beaguAggregateSort','criterion change retains keyboard focus');
    assert.equal(await page.locator('.region-aggregate-rank-value').first().textContent(),'999','maximum outside the original first page is globally first');
    assert.match(await count.textContent(),/44개교/,'null is not counted as an observed value');
    const descending=await sortedPages(page);
    assert.equal(descending.length,45);assert.equal(new Set(descending).size,45,'pagination contains every domestic school exactly once');
    assert.equal(descending.at(-1),id(3),'missing value is last in descending order');
    assert.equal(descending.at(-2),id(41),'zero remains a real value ahead of missing');
    assert.ok(descending.indexOf(id(17))<descending.indexOf(id(18)),'tied values and school names have stable school-code order');
    await direction.focus();await direction.press('Enter');await waitFirst(page,id(41));
    assert.match(await page.locator('.region-detail-page').textContent(),/1\s*\/\s*3/,'direction change restarts at page one');
    assert.equal(await page.locator('.region-aggregate-rank-value').first().textContent(),'0');
    assert.equal(await page.evaluate(()=>document.activeElement.classList.contains('region-aggregate-direction')),true,'direction button retains keyboard focus');
    const ascending=await sortedPages(page);
    assert.equal(ascending.at(-1),id(3),'missing value is also last in ascending order');
    assert.equal(ascending.at(-2),id(44));
    await select.selectOption('junior_teacher_ratio');await waitFirst(page,id(44));
    assert.equal(await page.locator('.region-aggregate-rank-value').first().textContent(),'88%','native 2정교사비 key uses the official second-grade ratio');
    await select.selectOption('beagu_percentile_mean');await waitFirst(page,id(44));
    assert.equal(await page.locator('.region-aggregate-rank-value').first().textContent(),'90%','historical mean uses available years without treating null as zero');
    assert.equal(await page.evaluate(()=>fixtureRequests.length),0,'static sorts do not trigger remote school-rank requests');
   }

   await select.selectOption('like_count');await waitFirst(page,id(44));
   let latest=await page.evaluate(()=>fixtureRequests.at(-1));
   assert.equal(latest.source,tier?'signed':'public');assert.equal(latest.page,0);assert.equal(latest.direction,'desc');
   if(!tier){assert.equal(latest.args.scope,'national');assert.equal(latest.args.summary,false);}
   await page.locator('.region-detail-page').getByRole('button',{name:'다음',exact:true}).click();await waitFirst(page,id(24));
   latest=await page.evaluate(()=>fixtureRequests.at(-1));assert.equal(latest.page,1,'server pagination requests the next national page');
   await select.selectOption('address');await waitFirst(page,id(0));
   latest=await page.evaluate(()=>fixtureRequests.at(-1));assert.equal(latest.page,0);assert.equal(latest.direction,'asc');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'national controls and school rows fit the viewport');
   assert.ok(await select.evaluate(e=>e.getBoundingClientRect().height>=43.5),'sort control is a usable touch target');
   assert.deepEqual(await page.evaluate(()=>BeaguRecentViews.read().rows),recent,'sorts and pagination do not record extra detail visits');

   if(tier===2){
    await select.selectOption('beagu_percentile_2026');await waitFirst(page,id(44));
    assert.equal(await page.locator('.region-aggregate-rank-value').first().textContent(),'88%');
    await select.selectOption('promotion_designation');await waitFirst(page,id(0));
    assert.equal(await direction.isDisabled(),true,'designation prioritizes verified evidence instead of a fictitious magnitude');
    await select.selectOption('school_name');await waitFirst(page,id(0));
    await page.evaluate(()=>{fixtureFailNext=true;});
    await select.selectOption('view_count');
    await aggregate.getByRole('button',{name:'다시 시도',exact:true}).waitFor({state:'visible'});
    assert.equal(await aggregate.locator('.region-detail-school').count(),0,'failed ranking does not leave obsolete school rows');
    await aggregate.getByRole('button',{name:'다시 시도',exact:true}).click();await waitFirst(page,id(0));
    await select.selectOption('school_name');
    await page.evaluate(()=>{fixtureBadNext=true;});await select.selectOption('view_count');
    await aggregate.getByRole('button',{name:'다시 시도',exact:true}).waitFor({state:'visible'});
    assert.equal(await aggregate.locator('.region-detail-school').count(),0,'a mismatched response page is rejected');
    await aggregate.getByRole('button',{name:'다시 시도',exact:true}).click();await waitFirst(page,id(0));

    // A slower old request must not replace a newer selected ranking.
    const old=await deferSort(page,'like_count'),newer=await deferSort(page,'view_count');
    await resolvePending(page,newer);await waitFirst(page,id(0));const currentText=await aggregate.textContent();
    await resolvePending(page,old);assert.equal(await aggregate.textContent(),currentText,'older sorting response is ignored');
    await page.evaluate(()=>{fixtureHold=false;});

    // Switching detail tabs invalidates in-flight ranking work without removing
    // the current region-analysis panel or the lower recommendation section.
    const tabPending=await deferSort(page,'game_points');
    await page.locator('[data-region-tab="analysis"]').click();
    await tail.locator('.region-analysis-grid').waitFor({state:'visible'});
    const analysisText=await tail.textContent();await resolvePending(page,tabPending);
    assert.equal(await aggregate.isVisible(),false);assert.equal(await tail.textContent(),analysisText);
    await page.evaluate(()=>{fixtureHold=false;});await page.locator('[data-region-tab="schools"]').click();await waitFirst(page,id(44));
    assert.equal(await tail.locator('.region-detail-similar-content').isVisible(),true);

    // Navigation to an ordinary office must retain its existing bottom
    // feed. v2.00.52: the office schools tab uses the same aggregate
    // list, scoped to the office, instead of hiding it for #results.
    const routePending=await deferSort(page,'view_count');
    await navigateRegion(page,target);await page.locator('.region-detail-similar-grid .region-feed-card').first().waitFor({state:'visible'});
    const routedText=await aggregate.textContent(),peerIds=await page.locator('.region-detail-similar-grid .region-feed-card').evaluateAll(es=>es.map(e=>e.dataset.regionId));
    assert.equal(peerIds.length,5);assert.equal(new Set(peerIds).size,5);assert.ok(!peerIds.includes(target));
    assert.equal(await aggregate.isVisible(),true,'office affiliated-school list is visible');
    assert.match(routedText,/전체 8개교/,'office list is scoped to its eight schools');
    assert.deepEqual(await schools(page),Array.from({length:8},(_,i)=>id(i)),'office list contains only its schools in name order');
    await resolvePending(page,routePending);assert.equal(await aggregate.textContent(),routedText);assert.equal(await aggregate.isVisible(),true);
    assert.deepEqual(await page.locator('.region-detail-similar-grid .region-feed-card').evaluateAll(es=>es.map(e=>e.dataset.regionId)),peerIds,'national delayed response leaves region recommendations intact');
    await page.evaluate(()=>{fixtureHold=false;});await navigateRegion(page,'national');await waitFirst(page,id(0));
    assert.equal(await select.inputValue(),'school_name','entering a different detail resets its ranking');
    assert.deepEqual(new Set(await page.evaluate(()=>BeaguRecentViews.read().rows.map(r=>r.id))),new Set(['national',target]));

    // Logout hides protected rows synchronously; an already queued response may
    // resolve afterwards but cannot paint them back into the public view.
    const logoutPending=await deferSort(page,'beagu_percentile_2026');
    const synchronous=await page.evaluate(()=>{localStorage.removeItem('beagu-level-session-v1');fixtureTier=0;dispatchEvent(new Event('beagu:participation-logged-out'));return document.querySelectorAll('.region-aggregate-rank-value').length;});
    assert.equal(synchronous,0);await resolvePending(page,logoutPending);await page.evaluate(()=>{fixtureHold=false;});
    await waitFirst(page,id(0));assert.equal(await select.inputValue(),'school_name');
    assert.equal(await select.locator('option[value="beagu_percentile_2026"]').isDisabled(),true);
    assert.equal(await aggregate.locator('.region-aggregate-rank-value').count(),0,'late protected results stay absent after logout');
    assert.equal(await tail.locator('.region-detail-similar-content').isVisible(),true);
   }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
   assert.deepEqual(errors,[]);
   console.log('PASS national affiliated sort '+width+'px Lv.'+tier+': level controls, global order/pages, keyboard, current detail preserved'+(tier===2?', error/retry and stale sort/tab/route/logout':''));
  }finally{await page.close();}
 }
};

if(require.main===module){
 const {chromium}=require('playwright');
 (async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.BEAGU_CHROMIUM_PATH||(fs.existsSync(chromium.executablePath())?chromium.executablePath():'/usr/bin/chromium'),args:['--no-sandbox']});try{await module.exports(browser);}finally{await browser.close();}})().catch(error=>{console.error(error);process.exitCode=1;});
}
