'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
const contract=require('./helpers/region-feed-contract.cjs');
const mergedDiscovery=read('index.html').includes('id="beaguUnifiedDiscovery"');
const officeNames=['부산광역시동래교육지원청','강원특별자치도강릉교육지원청','충청북도충주교육지원청','충청북도제천교육지원청','경상북도경주교육지원청','경상북도안동교육지원청'];
const provinces=['부산','강원','충북','충북','경북','경북'];
const rows=Array.from({length:36},(_,i)=>[String(7001000+i),'검증학교 '+i,provinces[Math.floor(i/6)],officeNames[Math.floor(i/6)],'공립']);
module.exports=async function regionFeedBrowser(browser){
 for(const [width,tier] of [[390,0],[1280,0],[390,1],[1280,1],[390,2],[1280,2]]){
  const sourceName=tier?'search-lv1.html':'search.html',html=read(sourceName);
  assert.ok(contract(html,sourceName));
  const markup=html.match(/<section id="beaguRegionPersonalFeed"[\s\S]*?<\/section>/)[0];
  const page=await browser.newPage({viewport:{width,height:844}});
  try{
   const errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.route('**/*',r=>r.request().url()==='https://region-feed-fixture.invalid/'?r.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body class="beagu-ui-page beagu-page-search"><main id="main-content" class="container"><div class="beagu-region-desktop-workspace"><section id="regionPanel"><div class="field-group"><select id="regionSelect"><option value="">선택</option>'+[...new Set(provinces)].map(x=>'<option>'+x+'</option>').join('')+'</select></div><div class="field-group"><select id="officeSelect"></select></div><div class="beagu-region-selection"></div><div class="beagu-search-sort">기존 정렬</div></section><div id="resultCount"></div><div id="results"></div><div id="pager" hidden></div></div>'+markup+'</main></body></html>'}):r.abort());
   await page.goto('https://region-feed-fixture.invalid/');
   assert.equal(await page.evaluate(()=>document.characterSet),'UTF-8','fixture must decode Korean options as UTF-8');
   assert.deepEqual(await page.locator('#regionSelect option').evaluateAll(es=>es.map(e=>e.value)),['',...new Set(provinces)],'fixture province options must match canonical values');
   await page.addStyleTag({content:'*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif}.container{max-width:600px;margin:auto;padding:12px}.school-card{border:1px solid #ccd5e0;border-radius:12px;padding:12px}[hidden]{display:none!important}'+read('styles/beagu-wide-workspaces-v1.css')+read('styles/beagu-region-navigator-v1.css') +read('styles/region-personal-feed-v1.css')+read('styles/beagu-region-honor-v1.css')});
   await page.evaluate(({rows,tier,stories})=>{
    localStorage.setItem('beagu-visitor-v1','11111111-1111-4111-8111-111111111111');if(tier)localStorage.setItem('beagu-level-session-v1','a'.repeat(64));
    window.fixtureTier=tier;window.fixtureExpiry='2099-01-01T00:00:00Z';window.fixtureCalls=[];window.fixtureRegionEvents=[];window.fixtureVerifyCalls=0;
    window.BeaguVerifyLevelSession=async()=>{window.fixtureVerifyCalls++;return {ok:true,json:async()=>({level:window.fixtureTier,provisional:false,expires_at:window.fixtureExpiry})};};
    window.BeaguPublicSchoolBasics2026={index:async()=>new Map(rows.map((r,i)=>[r[0],{student_count:100+i,teacher_total:10,male_teacher_ratio:0,second_grade_teacher_ratio:20}]))};
    window.BeaguPublic={buildIndex:d=>new Map(d.rows.map(r=>[r.school_id,r]))};
    window.fixtureHonorReads=0;window.BeaguHonorUI={readPublicHistory:async()=>{window.fixtureHonorReads++;},publicParticipation:id=>{const years=(Number(id)-7001000)%6<3?[2023,2026]:[];return {complete:true,years,count:years.length};}};
    window.fetch=async (url,options)=>{window.fixtureCalls.push(String(url));
     if(String(url).includes('functions/v1/beagu-level-api')){
      const body=JSON.parse(options.body);
      if(!tier||body.action!=='public_home_feed_means'||body.schoolIds.length||body.regionIds.length>6||options.credentials!=='omit')throw Error('unexpected period request');
      return {ok:true,json:async()=>({schema:1,period:[2023,2026],method:'available-year-mean-then-school-mean',schools:[],regions:body.regionIds.map(id=>({id,status:'ready',mean:42,schoolCount:6,years:[2023,2024,2025,2026]}))})};
     }
     if(stories&&String(url).includes('regional-culture-stories-v1.json'))return {ok:true,json:async()=>stories};if(String(url).includes('public-compare-school-directory'))return {ok:true,json:async()=>({schema_version:2,source:'public.schools',generated_at:'2026-12-10',count:rows.length,rows})};if(String(url).includes('public-lv0-percentiles'))return {ok:true,json:async()=>({updated:'2026-12-10',rows:rows.map(r=>({school_id:r[0],percentiles:[20,40,60]}))})};throw Error('unexpected fetch '+url);};
    const region=document.getElementById('regionSelect'),office=document.getElementById('officeSelect');
    region.addEventListener('change',e=>{
     const target=e.detail?.rankingOffice||'',current=region.value;window.fixtureRegionEvents.push({phase:'change',region:current,target});
     office.disabled=true;office.replaceChildren(new Option('확인 중',''));
     setTimeout(()=>{if(region.value!==current){window.fixtureRegionEvents.push({phase:'stale',region:region.value,target});return;}office.replaceChildren(new Option('전체',''),...[...new Set(rows.filter(r=>r[2]===current).map(r=>r[3]))].map(o=>new Option(o,o)));office.disabled=false;office.value=target;
      document.getElementById('results').textContent='학교 결과 '+current+' '+target;
      document.getElementById('resultCount').textContent='학교 목록';window.fixtureRegionEvents.push({phase:'selected',region:region.value,target,office:office.value});e.detail?.onSelected?.();},20);
    });
   },{rows,tier,stories:JSON.parse(read('data/regional-culture-stories-v1.json'))});
   await page.addStyleTag({content:read('styles/beagu-report-year-plot-v1.css')});
   await page.addScriptTag({content:read('js/beagu-card-report-analysis-v1.js')});
   async function checkHistory(){
    const chart=page.locator('.region-history-plot');
    assert.equal(await chart.count(),tier===2?1:0);
    if(tier!==2)return;
    assert.deepEqual(await chart.locator('[data-year-value]').evaluateAll(bars=>bars.map(b=>Number(b.getAttribute('height')))),[20,40,60]);
    assert.match(await chart.locator('svg').getAttribute('aria-label'),/2026년 자료 없음/);
    if(new URLSearchParams(new URL(page.url()).hash.slice(1)).get('region-detail')!=='national'){
     assert.equal(await chart.locator('.beagu-chart-changes').count(),0);
     const counts=await chart.locator('.region-annual-counts dd').allTextContents();
     assert.deepEqual(counts,['6개교','6개교','6개교','자료 없음']);
     assert.equal(await chart.locator('[data-year-value="2026"]').count(),0);
    }
    assert.ok(await chart.evaluate(e=>e.previousElementSibling.getBoundingClientRect().bottom<=e.getBoundingClientRect().top&&e.getBoundingClientRect().bottom<=e.nextElementSibling.getBoundingClientRect().top&&e.nextElementSibling.textContent==='2026년 자료'));
   }
   await page.addScriptTag({content:read('js/home-feed-percentile-mean-v1.js')});
   await page.addScriptTag({content:read('js/beagu-regional-stories-v2.js')});
   await page.addScriptTag({content:read('js/beagu-region-explore-v11510.js')});
   await page.addScriptTag({content:read('js/beagu-office-roster-v1.js')});
   // Limit the official roster to this fixture's six offices.
   await page.evaluate(names=>{
    const catalog=window.BeaguOfficeRoster;
    window.BeaguOfficeRoster={...catalog,byRegion:r=>catalog.byRegion(r).filter(x=>names.includes(x.office))};
   },officeNames);
   await page.addScriptTag({content:read('js/personal-discovery-v1.js')});await page.addScriptTag({content:read('js/beagu-recent-views-v1.js')});await page.addScriptTag({content:read('js/region-strengths-177-v1.js')});await page.addScriptTag({content:read('js/beagu-honor-core-v12310.js')});await page.addScriptTag({content:read('js/beagu-region-honor-v1.js')});await page.addScriptTag({content:read('js/region-personal-feed-v1.js')});
   const feed=page.locator('#beaguRegionPersonalFeed'),chips=feed.locator('.region-scope-chip'),grid=feed.locator('.region-feed-grid');
   await grid.locator('.region-feed-card').first().waitFor({state:'visible'});
   assert.deepEqual(await chips.locator('span').allTextContents(),['교육지원청','교육청','대한민국']);
   assert.equal(await chips.first().getAttribute('aria-pressed'),'true');
   assert.equal(await grid.locator('.region-feed-card').count(),6);
   await grid.locator('.region-honor-badge[data-state="ready"]').first().waitFor({state:'visible'});
   assert.equal(await grid.locator('.region-honor-badge[data-state="ready"]').count(),6,'all office cards have verified medals');
   assert.ok((await grid.locator('.region-honor-badge').evaluateAll(es=>es.every(e=>e.getAttribute('aria-label').includes('동메달')&&new URL(e.href).searchParams.get('scope')==='office'))),'50% fixture bronze and correct scope links');
   assert.equal(await grid.locator('[data-region-coverage-id]').count(),0,'cumulative participation slot is replaced by affiliated-school game points');
   const gamePoints=grid.locator('[data-region-game-points] .glory-fact-value');
   await gamePoints.filter({hasText:/^불러오기 실패$/}).first().waitFor({state:'visible'});
   assert.deepEqual(await gamePoints.allTextContents(),Array(6).fill('불러오기 실패'),'office cards show the game-point total slot (unavailable without the RPC fixture)');
   assert.ok((await grid.locator('[data-region-game-points] .glory-fact-label').allTextContents()).every(x=>x==='🏆 게임포인트'),'game-point label is unified on office cards');
   assert.equal(await page.evaluate(()=>fixtureHonorReads),1,'one shared public honor read for all cards');
   assert.equal(await page.evaluate(()=>BeaguRecentViews.read().rows.length),0,'browsing is not a detail visit');
   assert.equal(await feed.locator('.region-search-wordmark').innerText(),'BAEGUINDEX');
   assert.equal(await feed.locator('label[for="beaguRegionQuery"]').innerText(),'지역검색');
   assert.equal(await feed.locator('[data-region-search-form] button[type="submit"]').innerText(),'검색');
   assert.equal(await grid.locator('.region-feed-motto').count(),0);assert.ok(await grid.locator('.region-feed-card').evaluateAll(es=>es.every(e=>getComputedStyle(e).borderTopColor==='rgb(67, 164, 119)')),'office cards green');
   assert.equal(await grid.locator('.region-feed-score').count(),6,'one historical score per card');
   assert.ok((await grid.locator('.region-feed-score-label').allTextContents()).every(x=>x==='역대 평균 배구지수 백분위 (2023~2026)'));
   assert.doesNotMatch(await grid.innerText(),/2026 평균 배구지수|집계 준비 중/);
   assert.equal(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),width===390?1:3);
   assert.ok(await chips.evaluateAll(es=>es.every(e=>e.getBoundingClientRect().height>=43.5&&e.firstElementChild.getBoundingClientRect().height<=25)));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
   assert.equal(await grid.locator('button').count(),12,'exactly title and like actions per card');
   assert.equal(await grid.locator('.region-feed-card-title').count(),6,'all original title actions preserved');
   assert.equal(await grid.locator('.region-engagement button.school-like-button').count(),6,'one independent region like control per card');
   assert.equal(await grid.locator('.region-engagement .school-view-number').count(),6,'one region view count per card');
   assert.ok((await grid.locator('.region-engagement .school-like-count').allTextContents()).every(s=>s==='—'),'no invented counts when engagement server is unavailable');
   const beforeLikeRoute=await page.evaluate(()=>location.hash);
   await grid.locator('.region-engagement button.school-like-button').first().click();
   assert.equal(await page.evaluate(()=>location.hash),beforeLikeRoute,'like does not open regional detail');
   assert.match(await grid.locator('.region-like-feedback').first().textContent(),tier>=1?/하트 권한/:/레벨 1/);
   assert.doesNotMatch(await grid.innerText(),/교육감|교육장|닮은 지역|지역분석/);
   assert.equal(await grid.locator('.region-feed-strength-text').count(),6,'six reviewed office stories');
   assert.ok(await grid.locator('.region-feed-strength-text').evaluateAll(es=>es.every(e=>e.scrollWidth<=e.clientWidth+2)),'strength text wraps without clipping');
   assert.equal(await page.locator('#regionPanel').isVisible(),false);
   assert.equal(await page.locator('.beagu-region-desktop-workspace').isVisible(),false,'existing workspace hidden while browsing');
   assert.equal(await feed.evaluate(el=>!!el.closest('.beagu-region-desktop-workspace')),false,'feed uses full-width row outside legacy workspace');
   if(!tier){assert.equal(await page.evaluate(()=>fixtureCalls.some(x=>x.includes('public-lv0-percentiles')||x.includes('functions/v1/beagu-level-api'))),false);assert.match(await grid.innerText(),/Lv\.1부터/);}
   else assert.equal(await grid.locator('.region-feed-score-value').first().innerText(),'42.0%');
   await chips.nth(1).click();assert.equal(await grid.locator('.region-feed-card').count(),4);assert.equal(await grid.locator('.region-feed-score').count(),4);assert.doesNotMatch(await grid.innerText(),/2026 평균 배구지수|집계 준비 중/);assert.ok((await grid.locator('.region-feed-card-title').allTextContents()).every(x=>x.endsWith(' 전체')));
   if(mergedDiscovery){
    assert.equal(await grid.locator('.region-feed-motto').count(),4,'each province has a sourced official motto');
    assert.ok(await grid.locator('.region-feed-card').evaluateAll(es=>es.every(e=>getComputedStyle(e).borderTopColor==='rgb(210, 100, 105)')),'province cards have red borders');
    const gangwon=grid.locator('.region-feed-card').filter({hasText:'강원 전체'});
    // content-visibility:auto can defer an off-screen card's layout. Require
    // the actual rendered text after scrolling, not a transient empty innerText.
    await gangwon.scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>{
     const card=[...document.querySelectorAll('[data-region-feed-grid] > [data-region-scope=province]')].find(c=>c.querySelector('.region-feed-card-title')?.textContent==='강원 전체');
     const feature=card?.querySelector('.region-feed-strength'),value=feature?.querySelector('.region-feed-strength-text');
     return !!value&&!feature.hidden&&value.getClientRects().length>0&&value.innerText==='어려운 학생지도에 함께 대응하는 강원';
    });
    assert.equal(await gangwon.locator('.region-feed-strength-text').innerText(),'어려운 학생지도에 함께 대응하는 강원');
    assert.equal(await gangwon.locator('.region-feed-motto-text').innerText(),'모두가 빛나는 강원교육');
    assert.match(await gangwon.locator('.region-feed-motto-source').getAttribute('href'),/^https:\/\//);
   }
   await chips.nth(2).click();assert.equal(await grid.locator('.region-feed-card').count(),1);assert.equal(await grid.locator('.region-feed-score').count(),1);assert.doesNotMatch(await grid.innerText(),/2026 평균 배구지수|집계 준비 중/);assert.equal(await grid.locator('.region-feed-rank').count(),0);assert.equal(await grid.locator('.region-feed-strength').count(),0,'no invented national feature');
   const nation=grid.locator('.region-feed-card');await nation.scrollIntoViewIfNeeded();assert.equal(await nation.locator('.region-feed-card-title').textContent(),'대한민국');assert.equal(await nation.evaluate(e=>getComputedStyle(e).borderTopColor),'rgb(147, 100, 215)');
   // DEV-0799: the national participation medal is now an explicit feature.
   const nationalBadge=nation.locator('.region-honor-badge[data-state="ready"]');
   await nationalBadge.waitFor({state:'visible'});
   assert.equal(await grid.locator('.region-honor-badge').count(),1,'exactly one national participation medal');
   assert.match(await nationalBadge.getAttribute('aria-label'),/동메달.*50\.0%/,'national 18/36 fixture bronze');
   assert.equal(await nationalBadge.locator('.region-honor-stack > *').count(),3,'national collective uses three glyphs');
   assert.equal(await nationalBadge.locator('.region-honor-stack').getAttribute('data-collective'),'national');
   const nationalHref=new URL(await nationalBadge.getAttribute('href'),'https://region-feed-fixture.invalid/');
   assert.equal(nationalHref.searchParams.get('scope'),'national');assert.equal(nationalHref.searchParams.get('id'),'national');
   await grid.locator('.region-feed-card-title').click();await page.locator('.region-detail-school-list').waitFor({state:'visible'});assert.match(await page.locator('.region-detail-aggregate').innerText(),/36개교/);
   const nationalDetailBadge=page.locator('.region-detail-header .region-honor-badge[data-state="ready"]');
   await nationalDetailBadge.waitFor({state:'visible'});
   assert.match(await nationalDetailBadge.getAttribute('aria-label'),/동메달.*50\.0%/,'same national medal on detail');
   assert.equal(await nationalDetailBadge.locator('.region-honor-stack > *').count(),3,'same national detail glyph');
   assert.equal(await nationalDetailBadge.getAttribute('href'),nationalHref.pathname.slice(1)+nationalHref.search);
   assert.equal(await page.evaluate(()=>fixtureHonorReads),1,'national basic/detail share one public read');
   assert.deepEqual(await page.evaluate(()=>BeaguRecentViews.read().rows.map(x=>[x.kind,x.id])),[['region','national']],'national detail records exactly one visit');
   const nationalTabs=page.locator('.region-detail-tabs [role="tab"]');
   assert.equal(await nationalTabs.first().getAttribute('aria-selected'),'true');
   assert.equal(await page.locator('.region-feed-motto').count(),0);
   assert.deepEqual(await nationalTabs.allTextContents(),['소속학교','소속 시·도교육청','소속 교육지원청','지역분석']);
   await page.locator('[data-region-tab="provinces"]').click();
   assert.equal(await page.locator('#beaguOfficeResults a').count(),new Set(rows.map(x=>x[2])).size);
   await page.locator('[data-region-tab="offices"]').click();
   assert.equal(await page.locator('#beaguOfficeResults a').count(),officeNames.length);
   await page.locator('[data-region-tab="analysis"]').click();assert.equal(await page.locator('.region-detail-aggregate').isVisible(),false);
   await checkHistory();
   if(tier===2){assert.equal(await page.locator('.region-analysis-metric').count(),5);assert.equal(await page.locator('.region-analysis-reference').count(),0,'national analysis has no self-comparison');}
   await nationalTabs.first().click();assert.equal(await page.locator('.region-detail-school-list').isVisible(),true);
   await page.goBack();await grid.locator('.region-feed-card').first().waitFor({state:'visible'});assert.equal(await chips.nth(2).getAttribute('aria-pressed'),'true');
   await chips.first().click();const query=feed.locator('[data-region-query]');await query.fill('강');
   assert.equal(await feed.locator('[data-region-suggestions]').isVisible(),true);
   assert.match(await feed.locator('[data-region-suggestions]').innerText(),/강원 전체/);assert.match(await feed.locator('[data-region-suggestions]').innerText(),/강원 · 강릉/);
   const provinceSuggestion=feed.locator('[data-region-suggestions] [role="option"]').filter({hasText:'강원 전체'});
   await provinceSuggestion.locator('.region-honor-stack').waitFor({state:'visible'});
   assert.equal(await provinceSuggestion.locator('.region-honor-stack > *').count(),2,'province suggestion uses collective glyph');
   assert.match(await provinceSuggestion.locator('.region-honor-preview').getAttribute('title'),/동메달.*50\.0%/);
   await query.press('ArrowDown');await query.press('Enter');assert.equal(await query.inputValue(),'강원');assert.equal(await feed.locator('[data-region-suggestions]').isVisible(),false);
   await query.fill('강원');assert.equal(await chips.nth(1).getAttribute('aria-pressed'),'true');assert.deepEqual(await grid.locator('.region-feed-card-title').allTextContents(),['강원 전체']);
   await grid.locator('.region-feed-card-title').click();
   // v2.00.52: province detail gains the affiliated-offices tab and a
   // breadcrumb; its schools use the same aggregate list as national.
   assert.deepEqual(await page.locator('.region-detail-tabs [role="tab"]').allTextContents(),['소속학교','소속 교육지원청','지역분석']);
   assert.match(await page.locator('.region-detail-breadcrumb').innerText(),/대한민국[\s\S]*강원교육청/);
   assert.match(await page.locator('.region-detail-aggregate').innerText(),/전체 6개교/,'province affiliated schools are scoped to the province');
   await page.locator('[data-region-tab="offices"]').click();
   assert.equal(await page.locator('.region-detail-office-card').count(),1);
   assert.equal(await page.locator('.region-detail-office-card').isVisible(),true);
   await page.selectOption('#beaguOfficeSort','desc');
   assert.match(await page.locator('.region-detail-office-card').innerText(),/강원특별자치도강릉교육지원청[\s\S]*소속 6개교/);
   await page.locator('[data-region-tab="analysis"]').click();
   await checkHistory();
   await page.goBack();await grid.locator('.region-feed-card').first().waitFor({state:'visible'});
   await query.fill('부산');assert.deepEqual(await grid.locator('.region-feed-card-title').allTextContents(),['부산 전체']);
   await query.fill('강릉');assert.equal(await grid.locator('.region-feed-card').count(),1);
   await query.press('Escape');assert.equal(await query.inputValue(),'강릉','Escape only dismisses suggestions');assert.deepEqual(await grid.locator('.region-feed-card-title').allTextContents(),['강원 · 강릉']);
   await query.fill('동래');await feed.locator('[data-region-suggestions] [role="option"]').filter({hasText:'부산 · 동래'}).click();assert.equal(await query.inputValue(),'부산 동래');assert.deepEqual(await grid.locator('.region-feed-card-title').allTextContents(),['부산 · 동래']);
   await query.fill('강릉');await feed.locator('[data-region-search-form] button[type="submit"]').click();
   assert.equal(await feed.locator('[data-region-suggestions]').isVisible(),false);
   await grid.locator('.region-feed-card .region-feed-score-label').first().click();
   await page.locator('.region-detail-header .region-feed-detail-name').waitFor({state:'visible'});
   assert.equal(await page.locator('.region-detail-header .region-feed-score').count(),1);
   const honorDetail=page.locator('.region-detail-header .region-honor-badge[data-state="ready"]');await honorDetail.waitFor({state:'visible'});
   assert.match(await honorDetail.getAttribute('aria-label'),/동메달/);assert.equal(await page.evaluate(()=>fixtureHonorReads),1,'detail reuses shared public read');
   assert.equal(await page.locator('.region-detail-header .region-feed-motto').count(),0,'office detail has analysis but no provincial slogan');
   assert.equal(await page.locator('#regionPanel #beaguEducationMotto:visible').count(),0,'no duplicate lower motto');
   assert.doesNotMatch(await page.locator('.region-detail-header').innerText(),/2026 평균 배구지수|집계 준비 중/);
   // v2.00.52: office detail no longer drives the legacy #results list
   // through selectRegion; affiliated schools render in the aggregate
   // list with the shared sort controls, scoped to this office.
   try{await page.waitForFunction(()=>document.querySelectorAll('.region-detail-aggregate .region-detail-school-list > *').length===6);}catch(error){
     const diagnostic=await page.evaluate(()=>({hash:location.hash,view:document.documentElement.dataset.regionFeedView,tab:document.documentElement.dataset.regionDetailTab,aggregate:document.querySelector('.region-detail-aggregate')?.textContent,results:document.getElementById('results').textContent,events:window.fixtureRegionEvents.slice(-12)}));
     throw new Error('region detail school fixture failed width='+width+' tier='+tier+' '+JSON.stringify(diagnostic)+' pageErrors='+JSON.stringify(errors),{cause:error});
    }
    assert.match(await page.locator('.region-detail-aggregate').innerText(),/전체 6개교/,'office affiliated schools are scoped to the office');
    assert.match(await page.locator('.region-detail-breadcrumb').innerText(),/대한민국[\s\S]*강원교육청[\s\S]*강원특별자치도강릉교육지원청/,'breadcrumb links national and province above the office');
    assert.equal(await page.locator('#results').isVisible(),false,'legacy external school list stays hidden in office detail');
    assert.equal(await page.locator('#regionSelect').inputValue(),'','legacy region select is not driven by office detail');
    assert.equal(await page.locator('#officeSelect').inputValue(),'','legacy office select is not driven by office detail');
    const detailKey='강원'+String.fromCharCode(31)+officeNames[1];
    const recentIds=await page.evaluate(()=>BeaguRecentViews.read().rows.map(x=>x.id));assert.equal(recentIds.length,3);assert.ok(recentIds.includes('강원'+String.fromCharCode(31)));assert.ok(recentIds.includes(detailKey),'actual education office detail recorded');
   const tabs=page.locator('.region-detail-tabs [role="tab"]');
   await page.evaluate(()=>{window.fixtureDetailCard=document.querySelector('.region-detail-header .region-feed-card');window.fixtureDetailRail=document.querySelector('.region-detail-tabs');window.fixtureDetailMotto=document.querySelector('.region-detail-header .region-feed-motto');});
   const stableDetail=()=>page.evaluate(()=>window.fixtureDetailCard===document.querySelector('.region-detail-header .region-feed-card')&&window.fixtureDetailRail===document.querySelector('.region-detail-tabs')&&window.fixtureDetailMotto===document.querySelector('.region-detail-header .region-feed-motto'));
   assert.deepEqual(await tabs.allTextContents(),['소속학교','지역분석']);
   assert.equal(await tabs.first().getAttribute('aria-selected'),'true');
   assert.equal(await page.locator('.region-detail-tail').isVisible(),true,'recommendations follow the school list');
   assert.equal(await page.locator('.region-detail-aggregate').isVisible(),true,'affiliated-school aggregate list is the schools tab');
   assert.equal(await page.locator('.region-detail-header .region-feed-strength-text').innerText(),require('../js/region-strengths-177-v1.js').lookup('강원','강릉').text);
   assert.equal(await page.locator('#regionPanel .field-group').first().isVisible(),false);
   await tabs.nth(1).click();assert.equal(await page.locator('.region-detail-aggregate').isVisible(),false);assert.equal(await page.locator('#results').isVisible(),false);assert.equal(await tabs.nth(1).getAttribute('aria-selected'),'true');
   assert.ok(await stableDetail(),'analysis switch leaves card, rail and motto mounted');
   await checkHistory();
   const analysis=page.locator('.region-analysis-grid');
   assert.equal(await analysis.count(),tier===2?1:0);
   if(tier===2){
    assert.equal(await analysis.locator('.region-analysis-metric').count(),5);
    assert.equal(await analysis.locator('.region-analysis-reference').count(),10);
    assert.match(await analysis.innerText(),/대한민국/);
    assert.match(await analysis.innerText(),/강원 전체/);
    assert.ok((await analysis.locator('.region-analysis-value').allTextContents()).includes('42.0%'),'analysis shows the fixture cumulative percentile');
    assert.ok(await analysis.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
   }
   assert.ok(await page.locator('.region-detail-tail').evaluate(el=>el.lastElementChild.classList.contains('region-detail-similar-content')),'recommendation cards follow analysis');
   await tabs.nth(1).press('Home');assert.equal(await tabs.first().getAttribute('aria-selected'),'true');assert.equal(await page.locator('.region-detail-aggregate').isVisible(),true);assert.equal(await page.locator('.region-detail-tail').isVisible(),true);
   assert.ok(await stableDetail(),'school tab restore leaves card mounted');
   assert.ok(await stableDetail(),'bottom recommendations leave card mounted');assert.equal(await analysis.count(),0);assert.equal(await page.locator('.region-detail-similar-button').count(),0);
   if(tier){
    assert.equal(await page.locator('.region-detail-similar-content .region-detail-section-title').count(),1);
    assert.equal(await page.locator('.region-detail-similar-grid .region-detail-peer').count(),0,'same direct basic-card layout as browse');
    assert.equal(await page.locator('.region-detail-similar-grid > .region-feed-card').count(),5,'all comparable peers, not only the previous four');
    assert.equal(await page.locator('.region-detail-similar-content .region-feed-more').isVisible(),false,'finite peers stop cleanly');
    assert.ok(await page.locator('.region-detail-similar-grid').evaluate(el=>{
     const ids=[...el.children].map(c=>c.dataset.regionId);return new Set(ids).size===ids.length&&!ids.includes(new URLSearchParams(location.hash.slice(1)).get('region-detail'));
    }),'no duplicate or self region in the feed');
    await page.evaluate(key=>BeaguRecentViews.remove('region',key),detailKey);
    const immediateDetail=await page.evaluate(()=>{window.fixtureTier=0;window.fixtureExpiry='2000-01-01T00:00:00Z';localStorage.removeItem('beagu-level-session-v1');window.dispatchEvent(new Event('beagu:participation-logged-out'));return {view:document.documentElement.dataset.regionFeedView,schoolsVisible:!!document.querySelector('.region-detail-aggregate').getClientRects().length,header:document.querySelector('.region-detail-header').textContent,tail:document.querySelector('.region-detail-tail').textContent};});
    assert.equal(immediateDetail.view,'loading','detail invalidation sets loading before async refresh');
    assert.equal(immediateDetail.schoolsVisible,false,'old affiliated-school list hidden immediately');
    assert.doesNotMatch(immediateDetail.header+immediateDetail.tail,/(?:40|42)(?:\.0)?%/,'old protected score removed immediately');
    await page.locator('.region-detail-tail').getByText('Lv.1부터 닮은 지역 추천을 볼 수 있어요.').waitFor({state:'visible'});
    assert.equal(await page.locator('.region-detail-similar-grid').count(),0);assert.equal(await page.locator('.region-analysis-grid').count(),0,'analysis removed after logout');assert.match(await page.locator('.region-detail-header').innerText(),/Lv\.1부터/);
    assert.equal(await page.evaluate(key=>BeaguRecentViews.read().rows.some(x=>x.id===key),detailKey),false,'auth refresh does not resurrect deleted visit');
   }
   await page.goBack();await grid.locator('.region-feed-card').first().waitFor({state:'visible'});assert.equal(await feed.locator('[data-region-query]').inputValue(),'강릉');
   if(tier){
    const before=await page.evaluate(()=>window.fixtureVerifyCalls);
     const immediate=await page.evaluate(()=>{localStorage.setItem('beagu-level-session-v1','b'.repeat(64));window.fixtureTier=2;window.fixtureExpiry='2000-01-01T00:00:00Z';window.dispatchEvent(new Event('beagu:level-state-change'));return document.querySelector('[data-region-feed-grid]').textContent;});
     assert.doesNotMatch(immediate,/(?:40|42)(?:\.0)?%/,'no stale protected score immediately after session change');
     // Require the rendered lock, not an intermediate textContent snapshot.
     const locked=await page.waitForFunction(n=>{
      const el=document.querySelector('[data-region-feed-grid]'),card=el?.querySelector('.region-feed-card'),value=card?.querySelector('.region-feed-score-value');
      if(window.fixtureVerifyCalls<=n||!value||!value.getClientRects().length||document.documentElement.dataset.regionFeedView!=='browse')return false;
      const rendered=value.innerText,all=el.textContent;
      if(!rendered.includes('Lv.1부터')||/(?:40|42)(?:\.0)?%/.test(all))return false;
      return {rendered,all};
     },before);
     const snapshot=await locked.jsonValue();
     assert.match(snapshot.rendered,/Lv\.1부터/,'expired signed response stays locked');
     assert.doesNotMatch(snapshot.all,/(?:40|42)(?:\.0)?%/,'expired session cannot show protected historical score');
   }
   await feed.locator('.region-feed-settings summary').click();await feed.locator('[data-region-legacy]').click();assert.equal(await page.locator('#regionPanel').isVisible(),true);
   assert.deepEqual(errors,[]);
   console.log('PASS region replacement UI '+sourceName+' '+width+'px Lv.'+tier);
  }finally{await page.close();}
 }
 await require('./region-detail-feed-browser-v1.cjs')(browser);
};
