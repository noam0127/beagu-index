'use strict';
// Actual home markup, source CSS and shared lane/card modules, with synthetic
// public directory and representative region producers. No production network.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const exists=p=>fs.existsSync(path.join(root,p));
const mode=process.argv[2]||'--integrated';
assert.ok(['--layout','--integrated','--ci'].includes(mode),'explicit test mode');
const html=read('home.html');
const shared=['js/beagu-school-menu-v1.js','js/beagu-communication-court-v11406.js','js/beagu-pocket-court-v2.js','js/personal-discovery-v1.js','js/school-search-card-v1.js','js/unified-discovery-v1.js','js/beagu-home-navigation-v1.js'];
const additions=['js/beagu-recent-views-v1.js','js/beagu-mixed-home-feed-v1.js'];
const featureFiles=[...additions,'styles/beagu-mixed-home-feed-v1.css','tests/card-design-system-v1.test.cjs'];
const integrated=featureFiles.every(exists)&&html.includes('id="beaguHomeHistoryLink"')&&!html.includes('id="beaguRecentViews"')&&additions.every(p=>html.includes(p))&&read('js/school-search-card-v1.js').includes('yearChange');
if(mode==='--integrated')assert.ok(integrated,'NOT INTEGRATED: #776 + #804 + #807 must all be present and wired');
const strict=mode!=='--layout'&&integrated;
if(mode==='--ci'&&!strict)console.log('INTEGRATED GATE PENDING: #776/#804/#807 not all wired; only independent home layout is being tested. Do not claim integration PASS.');
const scripts=[...shared,...(strict?additions:[])];
const origins='http://home-feed-fixture.invalid';
const rows=Array.from({length:24},(_,i)=>[String(7001000+i),'검증초등학교 '+i,i%2?'부산':'강원',i%2?'동래교육지원청':'강릉교육지원청','공립']);
const directory={schema_version:2,source:'public.schools',generated_at:'2026-12-13T00:00:00Z',count:rows.length,rows};
const widths=[320,375,390,430,768,769,1023,1024,1279,1280,1440,1535,1536,1656,1920,2560];
const settle=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const mainHtml=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'')
 .replace(/<\/body>/i,scripts.map(p=>'<script src="/'+p+'"></script>').join('\n')+'</body>');
const columns=w=>w<=768?1:w<1024?null:4;
const gridSelector='#beaguUnifiedCards';
const editorial=gridSelector+' > [data-editorial-id]';
const BOLLY=require('../js/beagu-mixed-home-feed-v1.js').BOLLY_QUESTIONS;
const expectedEditorials=[['bolly-transfer',BOLLY[0].href],['compare','statistics.html'],['bolly-school',BOLLY[1].href],['method','methodology.html'],['bolly-index-meaning',BOLLY[2].href],['play','games.html']];
const currentOrder=page=>page.locator(gridSelector).evaluate(el=>[...el.children].filter(x=>['school','region'].includes(x.dataset.unifiedSource)).map(x=>x.dataset.fixtureIdentity));
async function run(){
 const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});
 try{
  const ctx=await browser.newContext({viewport:{width:1280,height:900}});
  try{
   // Resize and earlier media listeners may flush styles before the shell's
   // matchMedia handler reparents the search form. The old container must stay
   // rendered until that move completes, or native focus repair can blur input.
   await ctx.addInitScript(()=>{
    try{localStorage.setItem('beagu_first_visit_tour_v1',JSON.stringify({done:true,reason:'fixture'}));}catch(e){}
    window.homeSearchTransitionChecks=[];
    const inspect=()=>{
     const input=document.getElementById('homeSchoolSearch'),form=input?.closest('form'),hero=form?.parentElement;
     if(document.documentElement.dataset.homeNavigation!=='1'||innerWidth<769||!hero?.classList.contains('beagu-landing-hero'))return;
     const rect=input.getBoundingClientRect();
     window.homeSearchTransitionChecks.push({display:getComputedStyle(hero).display,visible:rect.width>0&&rect.height>0});
    };
    window.addEventListener('resize',inspect);
    matchMedia('(min-width:769px)').addEventListener('change',inspect);
   });
   let directoryReads=0,releaseDirectory;
   const directoryReady=new Promise(resolve=>{releaseDirectory=resolve;});
   const unexpected=[],errors=[];
   await ctx.route('**/*',async route=>{
    const u=new URL(route.request().url()),p=u.pathname.slice(1);
    if(u.origin!==origins){if(['fetch','xhr','script'].includes(route.request().resourceType()))unexpected.push(u.origin+u.pathname);return route.abort();}
    if(p==='home.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:mainHtml});
    if(p==='data/public-compare-school-directory-v1.json'){directoryReads++;await directoryReady;return route.fulfill({json:directory});}
    if(scripts.includes(p))return route.fulfill({contentType:'application/javascript; charset=utf-8',body:read(p)});
    if(/^(styles|css)\/[a-zA-Z0-9._/-]+\.css$/.test(p)&&!p.includes('..')&&exists(p))return route.fulfill({contentType:'text/css; charset=utf-8',body:read(p)});
    if(['fetch','xhr','script'].includes(route.request().resourceType()))unexpected.push(p);
    return route.abort();
   });
   const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
   await page.goto(origins+'/home.html');
   await page.waitForFunction(()=>document.documentElement.dataset.unifiedReady==='1');
   assert.equal(await page.locator('#beaguUnifiedDiscovery > #beaguUnifiedCards').count(),1);
   assert.equal(await page.locator('#homeSchoolSearch').count(),1);
   const search=page.locator('#homeSchoolSearch'),suggestions=page.locator('#beaguUnifiedSuggestions');
   await search.fill('검증');
   await search.press('Escape');
   releaseDirectory();
   await page.evaluate(()=>BeaguUnifiedDiscovery.directory().then(()=>true));
   await settle(page);
   assert.equal(await suggestions.isVisible(),false,'a late directory cannot reopen a dismissed menu');
   await search.fill('검증초');
   await suggestions.waitFor({state:'visible'});
   assert.equal(await page.getByRole('combobox',{name:'학교 또는 지역 검색'}).count(),1);
   assert.equal(await page.getByRole('listbox',{name:'검색 후보'}).count(),1);
   const options=suggestions.getByRole('option');
   assert.equal(await options.count(),await suggestions.locator('button').count());
   assert.ok(await options.count()>0&&await options.count()<=8);
   assert.equal(await suggestions.locator('.school-card,.glory-facts,.glory-percentile').count(),0);
   assert.ok(await options.evaluateAll(bs=>bs.every(b=>b.getBoundingClientRect().height>=44)));
   await search.dispatchEvent('keydown',{key:'ArrowDown',isComposing:true});
   assert.ok(await search.evaluate(n=>n===document.activeElement),'IME retains arrow keys');
   await search.press('ArrowDown');
   assert.ok(await options.first().evaluate(n=>n===document.activeElement));
   await page.keyboard.press('Escape');
   assert.equal(await suggestions.isVisible(),false);
   assert.equal(await search.getAttribute('aria-expanded'),'false');
   await search.fill('');
   assert.equal(directoryReads,1);
   assert.equal(await page.locator('#beaguFeedStart strong').textContent(),'검색을 시작하세요');
   await search.blur();await settle(page);
   await page.evaluate(()=>{
    localStorage.setItem('beagu-visitor-v1','11111111-1111-4111-8111-111111111111');
    BeaguPersonalFeedHistory.recordRegion('부산');
   });
   await page.locator('#beaguFeedStart').waitFor({state:'hidden'});
   // A single producer must still become visible if the other one fails.
   await page.evaluate(()=>{
    const node=document.createElement('article');node.textContent='검증 지역';
    node.dataset.fixtureSolo='1';BeaguUnifiedDiscovery.lane('region').append(node);
   });
   await page.locator('[data-fixture-solo]').waitFor({state:'visible',timeout:2000});
   await page.evaluate(()=>BeaguUnifiedDiscovery.lane('region').replaceChildren());
   // Use the real shared school card renderer and actual unified lanes. Region
   // samples stand in for the separate region producer, not its own browser test.
   await page.evaluate(rows=>{
    const S=window.BeaguSchoolSearchCard,U=window.BeaguUnifiedDiscovery;
    if(!S||!U)throw Error('shared modules missing');
    for(let i=0;i<24;i++){
     if(i%2===0){
      const s=rows[i],school={school_id:s[0],school_name:s[1],sido_standard:s[2],support_office:s[3],establishment:s[4],student_count:100,teacher_total:10};
      const percentile=S.percentiles({publicValues:[20,40,60],value2026:93.7,viewerTier:0,locked:true});
      const {card}=S.createCard(school,{level:0,percentile,directDetail:true,compactFacts:true});
      card.dataset.fixtureIdentity='school-'+i;U.lane('school').append(card);
     }else{
      const card=document.createElement('article');
      card.className='school-card school-glory-card region-feed-card';
      card.dataset.regionFeedCard='1';card.dataset.regionScope=['office','province','national'][Math.floor(i/2)%3];
      card.dataset.fixtureIdentity='region-'+i;card.textContent='검증 지역 '+i;U.lane('region').append(card);
     }
    }
    window.fixtureEntityNodes=[...document.getElementById('beaguUnifiedCards').children].filter(x=>['school','region'].includes(x.dataset.unifiedSource));
    // This representative-card fixture owns the source DOM itself. Register
    // bounded no-network refresh providers to exercise the shared menu action
    // without replacing these identity-preservation samples.
    window.fixtureRefreshCounts={school:0,region:0};
    for(const source of ['school','region'])U.registerRefresh(source,{
     snapshot:()=>window.fixtureEntityNodes.filter(n=>n.dataset.unifiedSource===source).map(n=>n.dataset.fixtureIdentity),
     refresh:()=>{window.fixtureRefreshCounts[source]++;return true;}
    });
   },rows);
   const order=await currentOrder(page);assert.equal(order.length,24);assert.equal(new Set(order).size,24);
   // In the real app producers clear their own cards. Retain the nodes here
   // to prove that CSS also excludes stale cards during an asynchronous switch.
   for(const type of ['school','region','all']){
    await page.locator('[data-discovery-mode="'+type+'"]').click();
    for(const source of ['school','region']){
     const count=await page.locator(gridSelector+' > [data-unified-source="'+source+'"]:visible').count();
     assert.equal(count,type==='all'||type===source?12:0,source+' cards in '+type+' mode');
    }
    assert.deepEqual(await currentOrder(page),order);
   }
   await search.focus();
   const originalControls=await page.evaluate(()=>{window.originalHomeNodes=['beaguLandingTitle','homeSchoolSearch','beaguUnifiedToolbar'].map(id=>document.getElementById(id));return window.originalHomeNodes.length;});assert.equal(originalControls,3);
   await search.evaluate(n=>{n.value='검색 입력 유지';n.setSelectionRange(2,5);});
   for(const width of [768,769,768,769]){
    await page.setViewportSize({width,height:900});await settle(page);
    const editing=await search.evaluate(n=>({focused:n===document.activeElement,value:n.value,start:n.selectionStart,end:n.selectionEnd}));
    assert.deepEqual(editing,{focused:true,value:'검색 입력 유지',start:2,end:5},'breakpoint keeps original search editing state at '+width);
   }
   const transitionChecks=await page.evaluate(()=>window.homeSearchTransitionChecks);
   assert.ok(transitionChecks.length>=2,'exercise layout reads before both desktop reparentings');
   assert.ok(transitionChecks.every(check=>check.display!=='none'&&check.visible),'focused search container remains rendered until reparenting completes');
   await search.fill('');await search.blur();await settle(page);
   for(const width of widths){
    await page.setViewportSize({width,height:900});await settle(page);
    assert.equal(await page.locator('h1#beaguLandingTitle').count(),1);assert.equal(await page.locator('#homeSchoolSearch').count(),1);assert.equal(await page.locator('#beaguUnifiedToolbar').count(),1);
    assert.ok(await page.evaluate(()=>window.originalHomeNodes.every(n=>document.getElementById(n.id)===n)),'resize must preserve control node identity');
    if(width>=769){
     const geometry=await page.evaluate(()=>{const rect=s=>document.querySelector(s).getBoundingClientRect();const h=rect('.beagu-unified-header'),b=rect('#beaguLandingTitle'),i=rect('#homeSchoolSearch'),m=rect('#beaguHomeSidebarToggle'),lv=rect('#beaguLevelState'),t=rect('#beaguUnifiedToolbar'),g=rect('#beaguUnifiedCards');return {mode:document.documentElement.dataset.homeFeedFirst,h:h.height,top:h.top,headerBottom:h.bottom,logoLeft:b.left,logoRight:b.right,searchLeft:i.left,searchRight:i.right,menuRight:m.right,levelLeft:lv.left,levelRight:lv.right,aligned:Math.abs((b.top+b.bottom-i.top-i.bottom)/2)<=4,toolbarTop:t.top,gridTop:g.top};});
     if(width>=1100){
      const centered=await page.locator('.beagu-home-school-search').evaluate(form=>{const r=form.getBoundingClientRect(),bar=form.parentElement,b=bar.getBoundingClientRect(),title=document.getElementById('beaguLandingTitle').getBoundingClientRect(),gap=parseFloat(getComputedStyle(bar).columnGap)||0;return Math.abs((r.left+r.right)/2-(title.right+gap+b.right)/2)<2;});
      assert.ok(centered,'search centered in the available header space at '+width);
     }
     assert.equal(geometry.mode,'1');assert.ok(geometry.h>=44&&geometry.h<=80&&geometry.aligned,'compact top bar '+JSON.stringify(geometry));
     assert.ok(geometry.menuRight<=geometry.logoLeft&&geometry.logoRight<=geometry.searchLeft&&geometry.searchRight<=geometry.levelLeft&&geometry.levelRight<=width+1,'one-row controls '+JSON.stringify(geometry));
     assert.ok(geometry.toolbarTop>=geometry.headerBottom-2&&geometry.toolbarTop<=geometry.headerBottom+30,'filters immediately below header');
     assert.ok(geometry.gridTop<=300,'first cards visible without scrolling: '+JSON.stringify(geometry));
     assert.equal(await page.locator('.beagu-unified-header .beagu-home-school-search').count(),1);
    }else{
     assert.equal(await page.locator('main .beagu-home-school-search').count(),1);assert.equal(await page.locator('.beagu-unified-header #beaguLandingTitle').count(),1);assert.equal(await page.locator('.beagu-landing-hero #beaguUnifiedToolbar').count(),1);
    }
    const dims=await page.locator(gridSelector).evaluate(el=>({cols:getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length,overflow:document.documentElement.scrollWidth-innerWidth,gridOverflow:el.scrollWidth-el.clientWidth,visible:el.getBoundingClientRect().width>0}));
    assert.ok(dims.visible,'visible grid at '+width);
    if(columns(width)!==null)assert.equal(dims.cols,columns(width),'home columns at '+width);
    else assert.ok(dims.cols>=2&&dims.cols<=4,'narrow desktop remains adaptive at '+width);
    assert.ok(dims.cols<=4,'never five or more columns at '+width);
    assert.ok(dims.overflow<=2&&dims.gridOverflow<=2,'horizontal overflow at '+width+': '+JSON.stringify(dims));
    assert.deepEqual(await currentOrder(page),order,'resizing must preserve card order');
   }
   await page.setViewportSize({width:320,height:640});await settle(page);
   const wordmark=page.locator('#beaguLandingTitle .beagu-unified-name');
   const fits=await wordmark.evaluate(el=>{
    const previous=el.style.fontSize;
    el.style.setProperty('font-size',parseFloat(getComputedStyle(el).fontSize)*2+'px','important');
    const ok=document.documentElement.scrollWidth<=innerWidth+2&&el.scrollWidth<=el.clientWidth+2;
    el.style.removeProperty('font-size');
    if(previous)el.style.fontSize=previous;
    return ok;
   });
   assert.ok(fits,'200% mobile wordmark reflows without clipping');
   await page.setViewportSize({width:1280,height:768});await settle(page);
   const link=page.locator(gridSelector+' .school-name-link').first();
   await link.evaluate(a=>{a.scrollIntoView({block:'start'});a.focus({preventScroll:true});});
   await settle(page);
   const filter=await page.locator('#beaguUnifiedToolbar').boundingBox();
   assert.ok((await link.boundingBox()).y>=filter.y+filter.height,'sticky rows must not cover the focused school');
   await page.evaluate(()=>window.scrollTo(0,600));await settle(page);
   const sticky=await page.evaluate(()=>{const h=document.querySelector('.beagu-unified-header').getBoundingClientRect(),t=document.getElementById('beaguUnifiedToolbar').getBoundingClientRect();return {scroll:scrollY,header:h.top,headerBottom:h.bottom,toolbar:t.top};});
   assert.ok(sticky.scroll>=500&&Math.abs(sticky.header)<=2&&Math.abs(sticky.toolbar-sticky.headerBottom)<=3,'search and filter remain visible on scroll '+JSON.stringify(sticky));
   await page.locator('#homeSchoolSearch').fill('대한민국');await page.locator('#homeSchoolSearch').press('Enter');await page.waitForFunction(()=>document.documentElement.dataset.unifiedQuery==='1'&&scrollY<=2);await page.locator('#homeSchoolSearch').fill('');await settle(page);
   console.log('HOME LAYOUT PASS: '+widths.length+' widths (320–2560), above-fold cards, sticky search/filters, source order and overflow');
   if(strict){
    for(const p of [...additions,'styles/beagu-mixed-home-feed-v1.css']){
     assert.equal(html.split(p).length,2,'exactly one reference: '+p);
    }
    assert.equal(await page.locator('#beaguRecentViews,.beagu-home-report-link,main a[href="culture-reports.html"]').count(),0);
    await page.waitForFunction(()=>document.querySelectorAll('#beaguUnifiedCards > [data-editorial-id]').length===6);
    assert.deepEqual(await page.locator(editorial).evaluateAll(es=>es.map(e=>[e.dataset.editorialId,e.querySelector('a').getAttribute('href')])),expectedEditorials);
    assert.deepEqual(await page.locator(gridSelector).evaluate(el=>{let n=0;return [...el.children].flatMap(x=>x.dataset.editorialId?[n]:(n++,[]));}),[9,11,15,17,21,23]);
    const identities=()=>page.evaluate(()=>window.fixtureEntityNodes.every(n=>n.parentNode===document.getElementById('beaguUnifiedCards')));
    assert.ok(await identities(),'editorial insertion must not replace shared cards');
    assert.equal(await page.locator('#beaguRecentViews').isVisible(),false,'empty history hidden');
    assert.equal(await page.evaluate(()=>BeaguRecentViews.read().rows.length),0,'feed exposure is not a detail visit');
    const scores=await page.evaluate(()=>{
      const S=BeaguSchoolSearchCard;
      const p=(viewerTier,locked,value2026)=>S.percentiles({publicValues:[20,40,60],viewerTier,locked,value2026});
      const lv0=p(0,true,93.7),lv1=p(1,false,93.7),lv2=p(2,false,0);
      return {lv0:lv0.textContent,years:lv0.dataset.publishedYears||'',lv1Delta:!!lv1.querySelector('.glory-year-change'),lv2Zero:lv2.querySelector('[data-year="2026"] .glory-year-value')?.textContent};
    });
    assert.doesNotMatch(scores.lv0,/93\.7/,'locked score cannot leak into text');
    assert.ok(!scores.years.split(',').includes('2026'),'locked 2026 cannot leak into published-year metadata');
    assert.equal(scores.lv1Delta,false);assert.equal(scores.lv2Zero,'0.0%','zero is a valid score, not missing');
    // Inject a detail-visit signal through the real history API, not through
    // card exposure. The separate recent/region browser tests cover detail hooks.
    await page.bringToFront();
    assert.equal(await page.evaluate(()=>BeaguRecentViews.record('school','7001000')),true);
    assert.equal(await page.evaluate(()=>BeaguRecentViews.record('region','national')),true);
    await settle(page);
    assert.equal(await page.evaluate(()=>BeaguRecentViews.read().rows.length),2);
    assert.equal(await page.locator('#beaguRecentViews,.recent-row,main a[href="culture-reports.html"]').count(),0);
    assert.equal(await page.locator('#beaguHomeHistoryLink').getAttribute('href'),'recent-schools.html');
    await page.locator('#homeSchoolSearch').blur();await settle(page);
    for(const width of [320,375,390,430,1280,1656,2560]){
     await page.setViewportSize({width,height:900});
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
     assert.deepEqual(await currentOrder(page),order);
     assert.equal(await page.locator(editorial).count(),6);
     await page.evaluate(()=>scrollTo(0,0));await settle(page);await page.evaluate(()=>scrollTo(0,0));await settle(page);
     const gap=await page.evaluate(()=>document.querySelector('#beaguUnifiedCards').getBoundingClientRect().top-document.querySelector('#beaguUnifiedToolbar').getBoundingClientRect().bottom);
     assert.ok(gap>=-1&&gap<=16,'feed follows mode toolbar at '+width+'px, gap '+gap);
    }
    for(const type of ['school','region']){
     await page.locator('[data-discovery-mode="'+type+'"]').click();
     await page.waitForFunction(()=>document.querySelectorAll('#beaguUnifiedCards > [data-editorial-id]').length===0);
     const excluded=type==='school'?'region':'school';
     assert.equal(await page.locator(gridSelector+' > [data-unified-source="'+excluded+'"]:visible').count(),0);
     assert.ok(await page.locator(gridSelector+' > [data-unified-source="'+type+'"]:visible').count()>0);
     assert.ok(await identities());
    }
    await page.locator('[data-discovery-mode="all"]').click();
    await page.waitForFunction(()=>document.querySelectorAll('#beaguUnifiedCards > [data-editorial-id]').length===6);
    const input=page.locator('#homeSchoolSearch');
    await input.fill('대한민국');
    assert.equal(await page.locator('#beaguUnifiedDiscovery').isVisible(),false,'clean search hides the feed while typing');
    await input.press('Enter');
    await page.waitForFunction(()=>document.documentElement.dataset.unifiedQuery==='1');
    assert.equal(await page.locator('#beaguRecentViews').isVisible(),false,'hide history during submitted search');
    assert.equal(await page.locator(editorial+':visible').count(),0);
    const searchRefreshCounts=await page.evaluate(()=>({...window.fixtureRefreshCounts}));
    await page.locator('#beaguUnifiedToolbar [aria-pressed="true"]').press('Enter');await settle(page);
    assert.equal(await page.evaluate(()=>document.documentElement.dataset.unifiedQuery),'1','same-menu activation preserves submitted search');
    assert.equal(await input.inputValue(),'대한민국');
    assert.deepEqual(await page.evaluate(()=>({...window.fixtureRefreshCounts})),searchRefreshCounts,'search never starts source refreshes');
    assert.deepEqual(await currentOrder(page),order);assert.ok(await identities());
    await input.fill('');
    await page.waitForFunction(()=>document.querySelectorAll('#beaguUnifiedCards > [data-editorial-id]').length===6);
    assert.equal(await page.locator('#beaguRecentViews').count(),0);
    assert.equal(await page.locator('.beagu-feed-topics').isVisible(),false,'a second topic menu is absent');
    assert.equal(await page.locator('.beagu-topic-panel').isVisible(),false,'single-menu home has no separate topic panel');
    assert.deepEqual(await page.locator('#beaguUnifiedToolbar button').allTextContents(),['발견','학교','지역']);
    assert.equal(await page.locator(gridSelector).isVisible(),true,'editorial discovery content remains in the main feed');
    const refreshBefore=await page.evaluate(()=>({...window.fixtureRefreshCounts})),historyBefore=await page.evaluate(()=>JSON.stringify(BeaguRecentViews.read()));
    await page.locator('#beaguUnifiedToolbar').getByRole('button',{name:'발견',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('#beaguUnifiedToolbar [aria-pressed="true"]').getAttribute('aria-busy')==='false'&&document.querySelectorAll('#beaguUnifiedCards > [data-editorial-id]').length===6);
    assert.deepEqual(await page.evaluate(()=>({...window.fixtureRefreshCounts})),{school:refreshBefore.school+1,region:refreshBefore.region+1},'selected discovery refreshes both source providers once');
    assert.equal(await page.evaluate(()=>JSON.stringify(BeaguRecentViews.read())),historyBefore,'reselecting the menu is not a history visit');
    assert.ok(await identities());assert.deepEqual(await currentOrder(page),order);
    await page.evaluate(()=>{BeaguRecentViews.setPaused(true);});
    assert.equal(await page.evaluate(()=>BeaguRecentViews.record('school','7001002')),false);
    await page.evaluate(()=>BeaguRecentViews.clear());
    assert.equal(await page.evaluate(()=>BeaguRecentViews.read().rows.length),0);
    assert.deepEqual(await currentOrder(page),order);assert.equal(await page.locator(editorial).count(),6);
    assert.ok(await identities());
    assert.equal(directoryReads,1,'history and suggestions share a single directory load');
    console.log('HOME INTEGRATION PASS: same-DOM shared card + history + mixed feed; single menu, search, editorial cards, privacy, record deletion and one directory read');
   }
   assert.deepEqual(errors,[],'uncaught browser errors');
   assert.deepEqual(unexpected,[],'no unintended data or external JS requests');
  }finally{await ctx.close();}
 }finally{await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
