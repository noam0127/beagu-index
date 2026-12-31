'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium,webkit}=require('playwright');
const {changed,landingPlan}=require('../tests/helpers/browser-matrix-v122.cjs');
const useWebKit=process.argv.includes('--webkit');
const homeNoticeRestored=require('../tests/helpers/release-contract.cjs').hasFeature('homeNoticeRestored',require('../release-info.json').version);
const schoolDiscovery=require('../tests/helpers/release-contract.cjs').hasFeature('schoolDiscoveryFeed',require('../release-info.json').version);
const personalSchoolFeed=require('../tests/helpers/release-contract.cjs').hasFeature('personalSchoolFeed',require('../release-info.json').version);
const selected=landingPlan(changed(require('node:path').resolve(__dirname,'..')),useWebKit);
const artifactDir=useWebKit?'artifacts/landing-webkit':'artifacts/landing';
const origin='http://127.0.0.1:8128';
// v2.02.40 안내 허브 개편: about.html 「왜 이름이 배구지수인가요?」 짧은 문장으로 정리된 이름 유래.
const originText='초등학교에는 근무 중에 배구를 즐기고 지역별 대회도 열리는 문화가 있어요. 그 문화를 상징하는 이름으로 지었어요. 이름의 ‘지수’는 학교를 한 줄로 세우는 점수라는 뜻으로 읽지 마세요.';
async function checkSingleMenuDrawer(page,width){
 const toggle=page.locator('#beagu-pocket-toggle'),drawer=page.locator('#beaguPocketDrawer');
 const before=await page.evaluate(()=>({mainWidth:document.querySelector('main').getBoundingClientRect().width,x:document.querySelector('main').getBoundingClientRect().x,y:scrollY}));
 const b=await toggle.boundingBox();assert.ok(b&&b.x>=0&&b.width>=44&&b.height>=44,'accessible mobile menu');
 await toggle.click();await drawer.waitFor({state:'visible'});
 assert.equal(await toggle.getAttribute('aria-expanded'),'true');
 assert.equal(await drawer.evaluate(e=>e.matches(':modal')),true);
 assert.deepEqual(await drawer.locator('nav a').evaluateAll(as=>as.filter(a=>!a.closest('.beagu-subscription-section')).map(a=>a.getAttribute('href'))),require('../tests/helpers/pocket-court-contract.cjs').ROUTES);
 assert.equal(await drawer.locator('[data-pocket-route="recent"]').innerText(),'나의 기록');
 assert.equal(await drawer.locator('[aria-current="page"]').getAttribute('data-pocket-route'),'home');
 assert.equal(await drawer.locator('nav a svg').count(),require('../tests/helpers/pocket-court-contract.cjs').ROUTES.length);
 assert.equal(await drawer.locator('#beaguUnifiedSettings summary').isVisible(),true,'mobile keeps recommendation controls');
 await drawer.locator('.beagu-pocket-panel').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)));
 assert.ok(await page.evaluate(({x,mainWidth})=>{
  const b=document.querySelector('main').getBoundingClientRect();
  return Math.abs(b.x-x)<=1&&Math.abs(b.width-mainWidth)<=1&&document.documentElement.scrollWidth<=innerWidth+1;
 },before),'the drawer overlays a stationary page');
 assert.ok(Math.abs(await page.evaluate(()=>scrollY)-before.y)<=1,'drawer preserves scroll');
 await page.keyboard.press('Escape');await drawer.waitFor({state:'hidden'});
 assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.equal(await toggle.evaluate(e=>e===document.activeElement),true);
 await toggle.click();await drawer.waitFor({state:'visible'});await drawer.locator('.beagu-pocket-dismiss').click();await drawer.waitFor({state:'hidden'});
 await page.waitForFunction(x=>Math.abs(document.querySelector('main').getBoundingClientRect().x-x)<=2,before.x);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'drawer leaves no horizontal overflow');
}
(async()=>{
 const browser=await (useWebKit?webkit.launch({headless:true}):chromium.launch({headless:true,...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{}),args:['--no-sandbox']}));
 await fs.mkdir(artifactDir,{recursive:true});
 console.log('Landing matrix',useWebKit?'webkit':'chromium',selected.home.length+selected.static.length*7+selected.guides.length*9,'planned cases');
 try{
  for(const [width,colorScheme] of selected.home){
    const ctx=await browser.newContext({viewport:{width,height:900},colorScheme,serviceWorkers:'block',deviceScaleFactor:1});
    let directoryReads=0;
    await ctx.route('**/*',r=>{
      const url=r.request().url();
      if(url.split('?')[0]===origin+'/data/public-compare-school-directory-v1.json')directoryReads++;
      if(url.endsWith('/functions/v1/beagu-notice-audience-v1')){const headers={'access-control-allow-origin':'*','access-control-allow-headers':'apikey,content-type,x-beagu-session','access-control-allow-methods':'POST,OPTIONS'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});return r.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({level:0,notices:[{audience:'all',body:'홈 공지사항 검증'}]})});}
      if(url.endsWith('/functions/v1/beagu-ranking-snapshot-v2')){
        const headers={'access-control-allow-origin':'*','access-control-allow-headers':'content-type,x-beagu-session','access-control-allow-methods':'POST,OPTIONS'};
        if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
        const schools=Array.from({length:10},(_,i)=>({school_id:String(1000000+i),school_name:'검증용 긴 학교 이름 '+(i+1)+' 초등학교',region:'테스트 지역',is_new:i===1}));
        return r.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({schools,regions:[],window_hours:72,refresh_seconds:2700})});
      }
      if(url.endsWith('/functions/v1/beagu-school-interest-v1?feed=today')){
        const headers={'access-control-allow-origin':'*','access-control-allow-headers':'content-type','access-control-allow-methods':'POST,OPTIONS'};
        if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
        assert.equal(r.request().headers()['x-beagu-session'],undefined);
        assert.deepEqual(r.request().postDataJSON(),{});
        const asOf=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
        const rows=Array.from({length:5},(_,i)=>({school_id:String(1000000+i),school_name:'방문 집계 검증 학교 '+(i+1),region:'테스트 지역'}));
        return r.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({status:'ready',asOf,window:'previous7',rows})});
      }
      if(url.endsWith('/functions/v1/beagu-school-interest-v1')){const headers={'access-control-allow-origin':'*','access-control-allow-headers':'content-type,x-beagu-session','access-control-allow-methods':'POST,OPTIONS'};if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});const rows=Array.from({length:10},(_,i)=>({school_id:String(1000000+i),school_name:'검증용 긴 학교 이름 '+(i+1)+' 초등학교',region:'테스트 지역',visitors:100+i,growth:i}));return r.fulfill({status:200,headers,contentType:'application/json',body:JSON.stringify({rising:[rows[0],...rows]})});}
      return url.startsWith(origin+'/')?r.continue():r.abort();
    });
    const page=await ctx.newPage();
    // v2.02.40 첫 방문 둘러보기: 자동 노출을 닫힌 상태로 두고 랜딩 화면만 검증한다.
    await ctx.addInitScript(()=>{try{localStorage.setItem('beagu_first_visit_tour_v1',JSON.stringify({done:true,reason:'fixture'}));}catch(e){}});
    const failed=[];page.on('response',r=>{if(r.url().includes('/assets/fonts/pretendard/')&&r.status()>=400)failed.push(r.url())});
    await page.goto(origin+'/home.html',{waitUntil:'domcontentloaded'});
    const hero=page.locator('.beagu-landing-hero');const minimal=await page.locator('body.beagu-minimal-home').count()>0;
    const unified=await page.locator('#beaguUnifiedDiscovery').count()===1;
    const singleMenu=await page.locator('html').getAttribute('data-home-navigation')==='1';
    const schoolResultSelector=unified?'#beaguUnifiedCards > [data-unified-source="search"]':'#homeSchoolCards .school-card';
    const feedFirst=minimal&&unified&&width>=769;
    const landing=feedFirst||singleMenu?page.locator('.beagu-unified-header .beagu-home-topbar-content'):hero;
    await landing.waitFor({state:'visible'});
    if(feedFirst){
     assert.equal(await page.locator('html').getAttribute('data-home-feed-first'),'1');
     assert.equal(await hero.isVisible(),false);
     assert.equal(await page.locator('h1').count(),1);
     assert.equal(await landing.locator('#homeSchoolSearch').count(),1);
    }
    const rising=await page.locator('#beaguInterest[data-interest-home="true"]').count()>0;
    const schoolSearch=rising||personalSchoolFeed;
    const compact=schoolSearch||await hero.locator('.beagu-home-quicklinks').count()>0;
    assert.equal((await landing.locator('h1').innerText()).trim(),minimal?'BAEGUINDEX':compact?'나에게 맞는 학교를 찾으세요.':'전보를 앞두고 어느 학교로 가야 할지 고민하고 있으신가요?');
    const fonts=await page.evaluate(async()=>{const faces=await Promise.all([400,600,700].map(w=>document.fonts.load(w+' 20px Pretendard','선생님 학교')));return faces.map(f=>f.some(x=>x.status==='loaded'))});
    assert.deepEqual(fonts,[true,true,true]);assert.deepEqual(failed,[]);
    const metrics=await page.evaluate(({compact,schoolSearch})=>{
     const selectors=schoolSearch?['#beaguLandingTitle','#homeSchoolSearch','.beagu-home-search-row button[type=submit]']:compact?['#beaguLandingTitle','.beagu-home-quicklinks a:nth-child(1)','.beagu-home-quicklinks a:nth-child(2)','.beagu-home-quicklinks a:nth-child(3)','.beagu-home-quicklinks a:nth-child(4)']:['#beaguLandingTitle','.beagu-landing-lead','.beagu-landing-description','.beagu-landing-primary','#beaguQ50Title','.beagu-q50-question','.beagu-name-origin summary'];
     return selectors.map(selector=>{const el=document.querySelector(selector),s=getComputedStyle(el),b=el.getBoundingClientRect();return {selector,size:parseFloat(s.fontSize),family:s.fontFamily,x:b.x,right:b.right,scroll:el.scrollWidth,client:el.clientWidth,height:b.height}});
    },{compact,schoolSearch});
    for(const m of metrics){assert(m.x>=-1&&m.right<=width+1,JSON.stringify(m));assert(m.scroll<=m.client+2,JSON.stringify(m));assert(m.family.includes('Pretendard'),JSON.stringify(m))}
    if(singleMenu)assert.ok(metrics[0].size>=14&&metrics[0].size<=26,'compact responsive wordmark');
    else if(feedFirst)assert.equal(metrics[0].size,22,'compact desktop wordmark');
    else assert(metrics[0].size>=26);
    if(compact){for(const m of metrics.slice(1))assert(m.height>=44&&m.size>=14,JSON.stringify(m));if(rising){assert.equal(await hero.locator('.beagu-home-quicklinks a').count(),0);const nav=page.locator('#beagu-primary-nav');for(const href of ['search.html','statistics.html','culture-reports.html','faq.html'])assert.equal(await nav.locator('a[href="'+href+'"]').count(),1);await page.locator('#beaguInterest li').nth(9).waitFor({state:'visible'});await page.locator('#beaguInterest').evaluate(async el=>{await Promise.all(el.querySelector('ol').getAnimations({subtree:true}).filter(a=>a.animationName==='beaguRankArrival').map(a=>a.finished.catch(()=>{})));});const ranks=await page.locator('#beaguInterest').evaluate(el=>{const list=el.querySelector('ol'),items=[...list.children];return {columns:getComputedStyle(list).gridTemplateColumns.split(' ').length,rows:items.map(e=>{const r=e.getBoundingClientRect(),a=e.querySelector('a');return {top:r.top,left:r.left,right:r.right,height:a.getBoundingClientRect().height,scroll:a.scrollWidth,client:a.clientWidth,rank:e.querySelector('.beagu-interest-rank').textContent,href:a.getAttribute('href')}}),privateCounts:el.querySelectorAll('.beagu-interest-number').length};});assert.equal(ranks.columns,width<=768?2:5);assert.equal(ranks.rows.length,10);assert.equal(ranks.privateCounts,0);for(const [i,r] of ranks.rows.entries()){assert.equal(r.rank,String(i+1));assert.match(r.href,/^school-report\.html\?school_id=/);assert(r.left>=0&&r.right<=width+1&&r.height>=44&&r.scroll<=r.client+2,JSON.stringify(r));const columns=width<=768?2:5;if(i%columns)assert(Math.abs(r.top-ranks.rows[i-1].top)<=1,'ranks per row');else if(i)assert(r.top>ranks.rows[i-1].top,'next row');}if(require('../tests/helpers/release-contract.cjs').hasFeature('nationwideRankingSnapshot',require('../release-info.json').version)){assert.equal(await page.locator('#beaguInterest [data-interest-updated]').count(),0);assert.doesNotMatch(await page.locator('#beaguInterest').innerText(),/갱신/);assert.equal(await page.locator('#beaguInterest .beagu-interest-change.new').count(),1);assert.equal(await page.locator('#beaguInterest .beagu-interest-change.up,#beaguInterest .beagu-interest-change.down').count(),0);}else assert.equal(await page.locator('#beaguInterest [data-interest-updated]').count(),1);assert.equal(await page.locator('#beaguInterest').count(),1);assert.equal(new Set(ranks.rows.map(r=>r.href)).size,10);await page.evaluate(()=>{window.dispatchEvent(new Event('beagu:level-state-updated'));window.dispatchEvent(new Event('beagu:level-state-updated'));});assert.equal(await page.locator('#beaguInterest li').count(),10);assert.equal(await page.locator('#beaguInterest [data-interest-list]').count(),1);}else if(personalSchoolFeed){
      assert.equal(await hero.locator('.beagu-home-quicklinks a').count(),0);
      const feed=page.locator('#beaguPersonalFeed'),grid=page.locator(unified?'#beaguUnifiedCards':'#beaguPersonalFeed [data-feed-grid]'),cards=grid.locator('[data-feed-card="school"]');
      if(await page.locator('#beaguFeedStart').isVisible()){
       assert.equal(await page.locator('#beaguFeedStart strong').textContent(),'검색을 시작하세요');
       assert.equal(await page.locator('#beaguUnifiedCards .school-card').count(),0);
       await page.evaluate(()=>{
        if(!localStorage.getItem('beagu-visitor-v1'))localStorage.setItem('beagu-visitor-v1','11111111-1111-4111-8111-111111111111');
        BeaguPersonalFeedHistory.recordRegion('부산','부산광역시동래교육지원청');
       });
      }
      await cards.nth(11).waitFor({state:'attached',timeout:30000});
      const topicRows=await page.locator('html').getAttribute('data-home-topic-rows')==='1';
      if(topicRows){
       const rail=page.locator('[data-row-topic="school-size"] [data-topic-viewport]');
       await rail.evaluate(e=>{e.scrollLeft=0;});
       const layout=await rail.evaluate(e=>{const b=e.getBoundingClientRect(),cards=[...e.querySelectorAll('[data-feed-card="school"]')];return {full:cards.filter(c=>{const r=c.getBoundingClientRect();return r.left>=b.left-1&&r.right<=b.right+1;}).length,visible:cards.filter(c=>{const r=c.getBoundingClientRect();return r.left<b.right-1&&r.right>b.left+1;}).length,overflow:document.documentElement.scrollWidth-innerWidth,scrollable:e.scrollWidth>e.clientWidth+2};});
       assert.equal(layout.full,width>=1280?4:width>=1024?3:2,'responsive cards per themed row');
       assert.ok(layout.visible<=4&&layout.overflow<=2&&layout.scrollable,'bounded native horizontal shelf '+JSON.stringify(layout));
       const allTopics=await page.locator('[data-row-topic]').evaluateAll(es=>es.map(e=>e.dataset.rowTopic));
       assert.equal(new Set(allTopics).size,allTopics.length,'no duplicate row topics');
       // v2.02.30a #1936: 승진가산점 주제 행 상단고정 해제(order 5→51) — 첫 행부터 학교 주제 기본 순서.
       const expectedTopics=['school-size','school-culture','region-interest'];
       assert.deepEqual(allTopics.slice(0,3),expectedTopics,'topic rows keep the original subject order');
       assert.equal(allTopics.includes('school-promotion-points'),false,'승진가산점 주제 행은 초기 주제 행에 고정되지 않는다');
      }else{
       const columns=await grid.evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length);
       const gridWidth=await grid.evaluate(e=>e.clientWidth);
       const expected=unified
        ? width<=768?1:width<1024?Math.max(1,Math.floor((gridWidth+10)/230)):4
        : width<=640?1:Math.max(1,Math.floor((gridWidth+14)/254));
       assert.equal(columns,expected,'responsive card columns by available width');
      }
      if(unified){
       const toolbar=page.locator('#beaguUnifiedToolbar');
       await page.evaluate(()=>scrollTo(0,0));
       const fold=await page.evaluate(()=>({viewport:innerHeight,feed:document.getElementById('beaguUnifiedDiscovery').getBoundingClientRect().top,toolbarParent:document.getElementById('beaguUnifiedToolbar').parentElement.id||document.getElementById('beaguUnifiedToolbar').parentElement.className,title:document.getElementById('beaguLandingTitle').getBoundingClientRect().bottom,search:document.querySelector('.beagu-home-school-search').getBoundingClientRect().bottom}));
       if(feedFirst){
        const first=await cards.first().boundingBox(),bar=await toolbar.boundingBox();
        assert.equal(fold.toolbarParent,'beaguUnifiedDiscovery');
        assert.ok(fold.feed>=fold.search&&fold.title<=bar.y&&fold.search<=bar.y,JSON.stringify(fold));
        assert.equal(await page.locator('#beaguUnifiedDiscovery > #beaguDiscoveryPlus, #beaguUnifiedCards > #beaguDiscoveryPlus').count(),width<=768?0:1,'report row is not fixed above the grid; desktop keeps it as a mixed row, mobile uses an editorial card');
        await page.locator('#beaguUnifiedCards .discovery-plus-editorial').first().waitFor({state:'attached',timeout:10000});
        const mixed=await page.evaluate(()=>{
         const grid=document.getElementById('beaguUnifiedCards');
         const recs=[...grid.querySelectorAll('.discovery-plus-editorial')];
         const first=recs[0];
         const kind=first?.querySelector('.beagu-editorial-kind')?.textContent||'';
         const cta=first?.querySelector('.beagu-editorial-link');
         const row=grid.querySelector('.discovery-plus-mixed-row');
         const topicRows=[...grid.children].filter(n=>n.classList.contains('home-topic-row'));
         return {count:recs.length,kind,cta:cta?.textContent||'',
          underlined:cta?getComputedStyle(cta).textDecorationLine:'',
          directIndex:[...grid.children].findIndex(n=>n.classList.contains('discovery-plus-editorial')),
          rowAfterTopicRows:row?topicRows.filter(n=>n.compareDocumentPosition(row)&Node.DOCUMENT_POSITION_FOLLOWING).length:-1,
          rowIsFirst:row?grid.firstElementChild===row:false};
        });
        assert.ok(mixed.count>=1&&mixed.kind.startsWith('배구지수 · ')&&mixed.cta&&mixed.underlined.includes('underline'),'exploration-form menu/game recommendation in the feed '+JSON.stringify(mixed));
        if(topicRows)assert.ok(mixed.rowAfterTopicRows>=1&&!mixed.rowIsFirst,'desktop menu/game row sits among topic rows, not fixed on top '+JSON.stringify(mixed));
        else if(width<=768)assert.ok(mixed.directIndex>=3,'mobile menu/game card sits mid-feed, not on top '+JSON.stringify(mixed));
        else assert.ok(!mixed.rowIsFirst&&mixed.rowAfterTopicRows>=0,'desktop menu/game row is in the feed, not fixed on top '+JSON.stringify(mixed));
        assert.ok(first.y>=bar.y+bar.height-1,'first school below filters '+JSON.stringify({first,bar}));
        assert.equal(await page.locator('#beaguUnifiedCards a[href*="culture-reports.html?article="]').count(),0,'unpolished reports stay hidden in the home feed');
        if(width>768)assert.ok(await page.locator('#beaguUnifiedCards [data-discovery-plus-row="reports"] a[href^="guide-"]').count()>=1,'desktop report row shows polished guides only');
        // Survey-response regional features mixed into the feed: desktop a
        // 12-card row among topic rows, mobile one exploration card. Every
        // card shows evidence and the missing-region note.
        await page.locator('#beaguUnifiedCards [data-discovery-plus-rec="response"]').first().waitFor({state:'attached',timeout:10000});
        const responseFeed=await page.evaluate(()=>{
         const grid=document.getElementById('beaguUnifiedCards');
         const row=grid.querySelector('[data-discovery-plus-row="responses"]');
         const cards=[...grid.querySelectorAll('[data-discovery-plus-rec="response"]')];
         const topicRows=[...grid.children].filter(n=>n.classList.contains('home-topic-row'));
         return {cards:cards.length,rowCards:row?row.querySelectorAll('[data-discovery-plus-rec="response"]').length:0,
          rowAfterTopicRows:row?topicRows.filter(n=>n.compareDocumentPosition(row)&Node.DOCUMENT_POSITION_FOLLOWING).length:-1,
          rowIsFirst:row?grid.firstElementChild===row:false,
          evidence:cards.every(c=>/유효/.test(c.querySelector('.discovery-plus-evidence')?.textContent||'')&&
           /다른 지역/.test(c.querySelector('.discovery-plus-evidence')?.textContent||'')),
          note:cards.every(c=>(c.querySelector('.discovery-plus-note')?.textContent||'').startsWith('여기에 없는 지역이 낮다는 뜻은 아니다')),
          links:cards.every(c=>/^survey\.html\?region=.+#tc-region-stories$/.test(c.querySelector('.beagu-editorial-link')?.getAttribute('href')||''))};
        });
        assert.ok(responseFeed.evidence&&responseFeed.note&&responseFeed.links,'response cards carry evidence, missing note and region link '+JSON.stringify(responseFeed));
        if(width>768)assert.ok(responseFeed.rowCards===12&&responseFeed.rowAfterTopicRows>=1&&!responseFeed.rowIsFirst,'desktop response row of 12 among topic rows '+JSON.stringify(responseFeed));
        else assert.ok(responseFeed.cards===1&&responseFeed.rowCards===0,'one mobile response card between feed cards '+JSON.stringify(responseFeed));
       }else assert.match(fold.toolbarParent,/beagu-landing-hero/);
       assert.deepEqual(await toolbar.locator('button').allTextContents(),[singleMenu?'발견':'전체','학교','지역']);
       if(singleMenu){assert.equal(await toolbar.evaluate(e=>getComputedStyle(e).display),'grid');assert.equal(await toolbar.getAttribute('data-detail-rail'),null);}
       else{assert.equal(await toolbar.evaluate(e=>getComputedStyle(e).flexDirection),'row');assert.equal(await toolbar.evaluate(e=>getComputedStyle(e).flexWrap),'nowrap');}
       const rotary=await toolbar.getAttribute('data-detail-rail')==='feed';
       if(rotary)await toolbar.locator('[data-detail-position="center"]').waitFor({state:'visible'});
       const tabRects=await toolbar.locator('button').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {top:r.top,left:r.left,right:r.right,height:r.height,mode:e.dataset.discoveryMode,position:e.dataset.detailPosition,pressed:e.getAttribute('aria-pressed')};}));
       // Rotary menus preserve the DOM order while intentionally changing visual order.
       const visual=rotary?[...tabRects].sort((a,b)=>a.left-b.left):tabRects;
       assert.ok(visual.every((x,i)=>x.height>=43.5&&x.left>=-1&&x.right<=width+1&&(!i||Math.abs(x.top-visual[0].top)<=1&&x.left>=visual[i-1].right-1)),'horizontal accessible nonoverlapping filter tabs');
       if(rotary){
        assert.deepEqual(visual.map(t=>t.mode),['region','all','school'],'circular visual order at initial selection');
        assert.deepEqual(visual.map(t=>t.position),['previous','center','next']);
        assert.deepEqual(visual.map(t=>t.pressed),['false','true','false']);
        const bounds=await toolbar.boundingBox();
        assert.ok(Math.abs((visual[1].left+visual[1].right)/2-(bounds.x+bounds.width/2))<=4,'selected filter is centered');
       }
       assert.equal(await page.locator('#beaguUnifiedHeading').innerText(),'다른 학교 살펴보기');
       if(singleMenu)assert.ok(await page.locator('#beaguUnifiedHeading').evaluate(e=>e.getBoundingClientRect().width<=1&&getComputedStyle(e).clipPath!=='none'),'one visible discovery control without duplicate heading');
       else assert.equal(await page.locator('#beaguUnifiedHeading').isVisible(),!topicRows);
       if(topicRows)assert.equal(await page.locator('[data-row-topic="school-size"] .home-topic-title').isVisible(),true,'the row title labels the first recommendation subject');
       assert.equal(await page.locator('.unified-discovery-note').isVisible(),false);
       assert.equal(await page.locator('#beaguUnifiedSettings').isVisible(),false,'settings stay outside desktop navigation');
       assert.equal(await cards.first().locator('.glory-points').isVisible(),false);
       assert.equal(await cards.first().locator('.beagu-survey-limit').isVisible(),false);
       if(topicRows){
        // Province and national subjects are deliberately lazy below the first
        // four rows. Reveal them using the real continuation control before
        // checking the same regional card/color contracts.
        for(let attempt=0;attempt<16&&await grid.locator('[data-region-scope=national]').count()===0;attempt++){
         await page.locator('[data-topic-load-more]').evaluate(e=>e.click());
         await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
        }
       }
       assert.equal(await grid.locator('[data-region-scope=province] .region-feed-motto-source').first().isVisible(),false);
       assert.equal(await grid.locator('[data-region-scope=office] .region-feed-note').first().isVisible(),false);
       const compactCards=await cards.first().getAttribute('data-feed-compact')==='1';
       assert.equal(await cards.first().evaluate(e=>getComputedStyle(e)[e.dataset.feedCompact==='1'?'borderLeftColor':'borderTopColor']),compactCards?'rgb(71, 124, 231)':'rgb(103, 152, 223)','school cards are blue');
       for(const [kind,color] of compactCards?[['office','rgb(61, 155, 118)'],['province','rgb(208, 100, 118)'],['national','rgb(142, 106, 199)']]:[['office','rgb(67, 164, 119)'],['province','rgb(210, 100, 105)'],['national','rgb(147, 100, 215)']]){
        const card=grid.locator('[data-region-scope='+kind+']').first();
        await card.waitFor({state:'attached'});
        assert.equal(await card.evaluate(e=>getComputedStyle(e)[e.dataset.feedCompact==='1'?'borderLeftColor':'borderTopColor']),color,kind+' accent border');
       }
       assert.ok(await grid.evaluate(e=>e.scrollWidth<=e.clientWidth+2),'mixed cards fit the viewport');
       // The complete page includes the public teacher decile renderer too.
       // A random batch may contain no highlighted deciles.
       await cards.locator('[data-feed-metric="second_grade_teacher_ratio"] .beagu-feed-metric-value,[data-fact-key="second_grade_teacher_ratio"] .glory-fact-value').filter({hasText:/%/}).first().waitFor({state:'attached'});
       assert.equal(directoryReads,1,'one public directory shared by suggestions, feeds and teacher deciles');
      }
      const ids=await cards.evaluateAll(cs=>cs.map(c=>c.dataset.schoolId));
      assert.equal(new Set(ids).size,ids.length,'first feed cards unique');
      assert.equal(await (unified?page.locator('#beaguUnifiedSettings [data-unified-pause],#beaguUnifiedSettings [data-unified-clear]'):feed.locator('[data-feed-pause],[data-feed-clear]')).count(),2);
      assert.equal(await page.locator('#beaguInterest,#beaguHomeNoticeBody').count(),0);
      assert(await feed.evaluate(e=>e.scrollWidth<=e.clientWidth+2&&document.documentElement.scrollWidth<=innerWidth+2),'personal feed fits viewport');
      const detailLinks=await cards.locator('.school-name-link').evaluateAll(as=>as.map(a=>a.getAttribute('href')));
      assert.equal(detailLinks.length,ids.length);
      assert(detailLinks.every(x=>/^school-report\.html\?school_id=[A-Z0-9]{7}$/.test(x)),'direct school detail links');
      const nav=page.locator('#beagu-primary-nav');
      if(singleMenu&&width>=769){
       const {routes}=require('../tests/helpers/desktop-menu-contract.cjs');
       assert.deepEqual(await nav.locator('a').evaluateAll(as=>as.filter(a=>!a.closest('.beagu-subscription-section')&&!a.matches('.beagu-unified-brand,.beagu-menu-brand')).map(a=>a.getAttribute('href'))),routes);
      }else for(const href of ['search.html','statistics.html','faq.html'])assert.equal(await nav.locator('a[href="'+href+'"]').count(),1);
      if(singleMenu){
       const strayReport=await page.evaluate(()=>[...document.querySelectorAll('.beagu-home-report-link,#beaguRecentViews,main a[href="culture-reports.html"]')].filter(a=>!a.closest('nav')&&!a.classList.contains('beagu-editorial-link')).map(a=>a.outerHTML.slice(0,240)));
       assert.deepEqual(strayReport,[],'report stays in the unified menu only');
       // v2.02.25: 「나의 기록」은 회원번호 로그인(Lv.0부터) 회원에게만 보인다 — 비회원 랜딩에서는 링크가 감춰진다.
       assert.equal(await page.locator('#beaguHomeHistoryLink').count(), 1);
       assert.equal(await page.locator('#beaguHomeHistoryLink').isVisible(), false, 'guest cannot see 나의 기록 on home');
      }
      // Exercise actual incremental rendering in one representative mobile and desktop case.
      if((width===390||width===1280)&&colorScheme==='light'){
       const before=await cards.count();
       // The observer may append while scrolling; clicking a moving "more" button
       // races the append in WebKit. Test the actual sentinel scroll, not that race.
       await page.waitForFunction(({n,unified,topicRows})=>{
        const host=document.getElementById('beaguPersonalFeed');
        const grid=unified?document.getElementById('beaguUnifiedCards'):host;
        const count=grid.querySelectorAll('[data-feed-card="school"]').length;
        if(count>n)return true;
        if(topicRows){const rail=grid.querySelector('[data-row-topic="school-size"] [data-topic-viewport]');rail.scrollLeft=rail.scrollWidth-rail.clientWidth;}
        else host.querySelector('[data-feed-sentinel]').scrollIntoView({block:'center'});
        return false;
       },{n:before,unified,topicRows},{polling:250,timeout:20000});
       const after=await cards.count();
       assert(after>before&&(after-before)%(topicRows?4:12)===0,'append complete bounded card batches');
       const expanded=await cards.evaluateAll(cs=>cs.map(c=>c.dataset.schoolId));
       assert.equal(new Set(expanded).size,expanded.length,'no duplicate after scroll');
       await page.evaluate(()=>window.scrollTo(0,0));
       if(unified){
        const toolbar=page.locator('#beaguUnifiedToolbar');
        if(singleMenu){
         await toolbar.locator('[data-discovery-mode="school"]').click();
         await page.waitForFunction(()=>document.documentElement.dataset.unifiedMode==='school');
         assert.equal(await toolbar.locator('[data-discovery-mode="school"]').getAttribute('aria-pressed'),'true');
         await toolbar.locator('[data-discovery-mode="school"]').press('Tab');
         assert.equal(await toolbar.locator('[data-discovery-mode="region"]').evaluate(e=>e===document.activeElement),true,'native keyboard order follows visible menu');
         await page.keyboard.press('Enter');await page.waitForFunction(()=>document.documentElement.dataset.unifiedMode==='region');
         await toolbar.locator('[data-discovery-mode="all"]').click();await page.waitForFunction(()=>document.documentElement.dataset.unifiedMode==='all');
         assert.equal(await page.locator('#beaguUnifiedSubfilters').isVisible(),false,'no duplicate category row');
        }else if(await toolbar.getAttribute('data-detail-rail')==='feed'){
         const verifyMode=async(mode,order)=>{
          await page.waitForFunction(m=>document.documentElement.dataset.unifiedMode===m,mode);
          const tabs=await toolbar.locator('button').evaluateAll(es=>es.map(e=>({mode:e.dataset.discoveryMode,position:e.dataset.detailPosition,pressed:e.getAttribute('aria-pressed'),left:e.getBoundingClientRect().left})).sort((a,b)=>a.left-b.left));
          assert.deepEqual(tabs.map(t=>t.mode),order);
          assert.deepEqual(tabs.map(t=>t.position),['previous','center','next']);
          assert.deepEqual(tabs.map(t=>t.pressed),['false','true','false']);
         };
         await toolbar.locator('[data-discovery-mode="school"]').click();
         await verifyMode('school',['all','school','region']);
         const filters=page.locator('#beaguUnifiedSubfilters [data-feed-filters]');
         await filters.getByRole('button',{name:'추천',exact:true}).waitFor({state:'visible',timeout:15000});
         assert.equal((await filters.locator('button').allTextContents()).includes('이름'),false,'home name tag removed');
         assert.equal(await filters.getByRole('button',{name:'추천',exact:true}).getAttribute('aria-pressed'),'true');
         await toolbar.locator('[data-discovery-mode="school"]').press('ArrowRight');
         await verifyMode('region',['school','region','all']);
         await toolbar.evaluate(el=>{
          const send=(type,x)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,cancelable:true,pointerId:79,pointerType:'touch',isPrimary:true,button:0,clientX:x,clientY:100}));
          send('pointerdown',150);send('pointermove',65);send('pointerup',65);
         });
         await verifyMode('all',['region','all','school']);
        }
       }
      }
     }else assert.deepEqual(await hero.locator('.beagu-home-quicklinks a').evaluateAll(a=>a.map(x=>x.getAttribute('href'))),['search.html','statistics.html','culture-reports.html','faq.html']);assert.equal(await page.locator('.beagu-q50-bars li').count(),0);assert.equal(await page.locator('.beagu-survey-purpose').count(),0);}else{assert(metrics[1].size>=15);assert(metrics[2].size>=15);assert(metrics[3].size>=20);assert(metrics[3].height>=48);assert.equal(await page.locator('.beagu-q50-bars li').count(),11);}
    // v1.14.04: validate the new explanation links and enlarged purpose heading
    if (!compact && await page.locator('#beagu-home-reading-v11404').count()) {
      const purpose=page.locator('.beagu-q50-purpose h3');
      assert.equal(await purpose.innerText(),'그래서 배구지수가 필요합니다.');
      const reading=await page.evaluate(()=>{
        const p=document.querySelector('.beagu-q50-purpose h3');
        const cards=[...document.querySelectorAll('.beagu-explain-card')];
        const measure=e=>{const b=e.getBoundingClientRect(),s=getComputedStyle(e);return {left:b.left,right:b.right,width:b.width,height:b.height,scroll:e.scrollWidth,client:e.clientWidth,size:parseFloat(s.fontSize)}};
        return {purpose:measure(p),cards:cards.map(e=>({href:e.getAttribute('href'),title:e.querySelector('strong')?.textContent,description:e.querySelector('span:not(.beagu-card-arrow)')?.textContent,...measure(e)}))};
      });
      assert(reading.purpose.size>=29,JSON.stringify(reading.purpose));
      assert.equal(reading.cards.length,16);
      for(const m of [reading.purpose,...reading.cards]){
        assert(m.left>=-1&&m.right<=width+1,JSON.stringify(m));
        assert(m.scroll<=m.client+2,JSON.stringify(m));
      }
      for(const m of reading.cards){assert(m.href&&m.title&&m.description&&m.height>=44,JSON.stringify(m));}
      const destinations=['search.html','statistics.html','games.html','challenge.html','about.html','school-culture.html','teacher-transfer.html','teacher-transfer.html','work-environment.html','democratic-culture.html','research.html','methodology.html','faq.html','ai-guide.html','guide.html'];
      assert.deepEqual(reading.cards.filter(c=>!c.href.startsWith('https://')).map(c=>c.href).sort(),destinations.sort());
      const keyboardCard=page.locator('.beagu-explain-card[href="about.html"]');
      await keyboardCard.focus();
      await Promise.all([page.waitForURL(origin+'/about.html'),keyboardCard.press('Enter')]);
      await page.goto(origin+'/home.html',{waitUntil:'domcontentloaded'});
      console.log('PASS v1.14.04 reading cards',width,colorScheme,JSON.stringify(reading));
    }

    if(compact){await page.goto(origin+'/about.html');assert.equal(await page.getByText(originText,{exact:true}).count(),1);await page.goto(origin+'/home.html');}else{const faq=page.locator('.beagu-name-origin');assert.equal(await faq.getAttribute('open'),null);await faq.locator('summary').click();assert.equal(await faq.locator('p').innerText(),originText);assert.equal(await faq.locator('p').count(),1);await faq.locator('summary').click();}
    assert.equal(await page.locator('#beaguLevelState').count(),1);for(const selector of ['[data-beagu-xp]','[data-cumulative="responses"]','#beaguTodaySchools','#beagu2026Ranking','[data-stat="today"]','.survey-access-link'])assert.equal(await page.locator(selector).count(),minimal?0:1,selector);
    if(minimal){assert.equal(await page.locator('main > section').count(),personalSchoolFeed?(unified?1:2):(homeNoticeRestored?3:2)+(schoolDiscovery&&!personalSchoolFeed?1:0));assert.equal(await page.locator('main > #beaguTodaySchoolFeed').count(),schoolDiscovery&&!personalSchoolFeed?1:0);if(schoolDiscovery&&!personalSchoolFeed){const feed=page.locator('#beaguTodaySchoolFeed');await feed.locator('li').nth(4).waitFor({state:'visible'});assert.equal(await feed.locator('li').count(),5);assert.match(await feed.locator('.discovery-description').innerText(),/최근 7일 관심 학교/);assert.equal(await feed.locator('[data-visitor-id],[data-visitor-count],[data-session]').count(),0);const links=await feed.locator('a').evaluateAll(nodes=>nodes.map(a=>{const b=a.getBoundingClientRect();return {href:a.getAttribute('href'),left:b.left,right:b.right,height:b.height,scroll:a.scrollWidth,client:a.clientWidth};}));assert.equal(new Set(links.map(x=>x.href)).size,5);for(const a of links){assert.match(a.href,/^school-report\.html\?school_id=/);assert(a.left>=-1&&a.right<=width+1&&a.height>=44&&a.scroll<=a.client+2,JSON.stringify(a));}}if(homeNoticeRestored&&!personalSchoolFeed){const notice=page.locator('main > .beagu-home-notice');await notice.waitFor({state:'visible'});assert.equal(await notice.locator('h2').innerText(),'공지사항');if(require('../tests/helpers/release-contract.cjs').compare(require('../release-info.json').version,'v1.29.06.04')>=0){const message=notice.locator('#beaguHomeNoticeBody');await message.waitFor({state:'visible'});const layout=await notice.evaluate(el=>{const h=el.querySelector('h2').getBoundingClientRect(),b=el.querySelector('#beaguHomeNoticeBody').getBoundingClientRect(),s=getComputedStyle(el),m=getComputedStyle(el.querySelector('#beaguHomeNoticeBody'));return {stacked:b.top>=h.bottom-1,aligned:Math.abs(b.left-h.left)<2,bordered:parseFloat(s.borderLeftWidth)>0,rounded:parseFloat(s.borderTopLeftRadius)>0,wrap:m.whiteSpace,overflow:m.overflow,textOverflow:m.textOverflow}});assert(layout.stacked&&layout.aligned&&layout.bordered&&layout.rounded&&layout.wrap==='pre-wrap'&&layout.overflow==='visible'&&layout.textOverflow==='clip',JSON.stringify(layout));}const bounds=await notice.evaluate(el=>{const b=el.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,rankingBottom:document.querySelector('#beaguInterest').getBoundingClientRect().bottom,last:el===el.parentElement.lastElementChild}});assert(bounds.last&&bounds.left>=-1&&bounds.right<=width+1&&bounds.top>=bounds.rankingBottom-1,JSON.stringify(bounds));}assert.equal(await page.locator('.beagu-common-footer').count(),0);const pocket=await page.locator('#beagu-pocket-toggle').count()===1;if(pocket||!singleMenu||width<=768)await page.locator(pocket?'#beagu-pocket-toggle':'#beagu-nav-toggle').waitFor({state:'visible'});else await page.locator('#beaguHomeSidebarToggle').waitFor({state:'hidden'});await page.locator('#beagu-primary-nav').waitFor({state:singleMenu&&width>=769?'visible':'hidden'});if(pocket)await page.locator('#beaguPocketDrawer').waitFor({state:'hidden'});}else {const footer=await page.locator('.beagu-common-footer').evaluate(el=>{const b=el.getBoundingClientRect();return {left:b.left,right:b.right,columns:getComputedStyle(el.querySelector('dl')).gridTemplateColumns.split(' ').length,noticeBeforeVisits:el.querySelector('.beagu-home-notice').getBoundingClientRect().bottom<=el.querySelector('.light-touch-visit').getBoundingClientRect().top+1}});assert(footer.left>=-1&&footer.right<=width+1&&footer.columns===3&&footer.noticeBeforeVisits,JSON.stringify(footer));}
    await page.screenshot({path:artifactDir+'/'+width+'-'+colorScheme+'.png',fullPage:true,animations:'disabled'});
    // Capture the intended closed home, then open the actual menu after screenshot.
    // Full-page screenshot can trigger viewport/focus changes; do not test pointer navigation across that synthetic transition.
    const pocket=await page.locator('#beagu-pocket-toggle').count()===1;
    const navToggle=page.locator(pocket?'#beagu-pocket-toggle':singleMenu?'#beaguHomeSidebarToggle':'#beagu-nav-toggle'),activeMenu=page.locator(pocket?'#beaguPocketDrawer':'#beagu-primary-nav');
    if(minimal){if(pocket){if(singleMenu)await checkSingleMenuDrawer(page,width);else await require('../tests/helpers/pocket-court-contract.cjs').checkPocketMenu(page,width,{active:'home'});}if(!singleMenu||pocket){await activeMenu.waitFor({state:'hidden'});await navToggle.click();}else if(await navToggle.getAttribute('aria-expanded')!=='true')await navToggle.click();await activeMenu.waitFor({state:'visible'});assert.equal(await navToggle.getAttribute('aria-expanded'),'true');}
    else if(rising&&width<=768)await page.locator('#beagu-nav-toggle').click();
    const target=unified?'home.html':'search.html';
    const cta=schoolSearch?activeMenu.locator('a[href="'+target+'"]'):hero.locator('a.beagu-landing-primary');assert.equal(await cta.getAttribute('href'),target);
    if(unified){assert.equal(await cta.innerText(),'둘러보기');assert.equal(await page.locator('#beagu-primary-nav a[href="search.html"]').isVisible(),false);if(pocket)assert.equal(await activeMenu.locator('a[href="search.html"]').count(),0);}
    // Keep the real pointer click and navigation assertion; menu was opened after the screenshot.
    await cta.scrollIntoViewIfNeeded();await cta.waitFor({state:'visible'});
    if(minimal){assert.equal(await navToggle.getAttribute('aria-expanded'),'true');await cta.evaluate(el=>{el.addEventListener('click',()=>console.log('landing menu link activated: '+el.getAttribute('href')),{once:true});});}
    if(unified){
     await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),cta.click()]);
     assert.equal(new URL(page.url()).pathname,'/home.html');
     await page.waitForFunction(()=>window.BeaguPersonalFeedHistory);
     await page.evaluate(()=>{
      if(!localStorage.getItem('beagu-visitor-v1'))localStorage.setItem('beagu-visitor-v1','11111111-1111-4111-8111-111111111111');
      BeaguPersonalFeedHistory.recordRegion('부산','부산광역시동래교육지원청');
     });
     const themed=await page.locator('html').getAttribute('data-home-topic-rows')==='1';
     const office=page.locator(themed?'#beaguUnifiedCards [data-row-topic="region-interest"] [data-region-scope=office] :is(.beagu-feed-name,.region-feed-card-title)':'#beaguUnifiedCards > [data-region-scope=office] :is(.beagu-feed-name,.region-feed-card-title)').first();
     await office.waitFor({state:'attached'});
     await Promise.all([page.waitForURL(u=>u.pathname==='/search.html'&&u.searchParams.get('from')==='unified'&&u.hash.startsWith('#region-detail=')),office.click()]);
     // The pre-existing region URL must remain independently usable.
     await page.goto(origin+'/search.html',{waitUntil:'domcontentloaded'});
    }else await Promise.all([page.waitForURL(origin+'/search.html',{waitUntil:'domcontentloaded'}),cta.click()]);
    assert.equal(new URL(page.url()).pathname,'/search.html');
    if(compact&&(width===390||(schoolSearch&&width<=768))){if(await page.locator('#beaguRegionPersonalFeed').count()){const feed=page.locator('#beaguRegionPersonalFeed');await feed.waitFor({state:'visible'});await feed.locator('[data-region-feed-card="1"][data-feed-compact="1"]').first().waitFor({state:'visible'});assert.equal(await page.locator('#regionPanel').isVisible(),false);assert.equal(await feed.locator('.region-scope-chip[aria-pressed="true"] span').textContent(),'교육지원청');assert.ok(await feed.locator('.region-feed-grid').evaluate(el=>el.scrollWidth<=el.clientWidth+2));await feed.locator('.region-feed-settings summary').click();await feed.locator('[data-region-legacy]').click();}assert.equal(await page.locator('#regionPanel').isVisible(),true);assert.equal(await page.locator('#schoolPanel').isVisible(),false);await page.goto(origin+'/home.html');const input=page.locator('#homeSchoolSearch');await input.fill('서울개원초등학교');await input.press('Enter');await page.locator(schoolResultSelector).first().waitFor({state:'visible'});assert.equal(new URL(page.url()).pathname,'/home.html');assert.match(await page.locator('#homeSchoolResultCount').innerText(),/검색 결과/);assert.match(await page.locator(schoolResultSelector+' .view-button').first().getAttribute('href'),/^school-report\.html\?school_id=/);if(schoolSearch){await input.press('Enter');await page.locator(schoolResultSelector).first().waitFor({state:'visible'});const ids=await page.locator(schoolResultSelector).evaluateAll(cards=>cards.map(c=>c.dataset.schoolId));assert.equal(new Set(ids).size,ids.length);assert.equal(await page.locator('#homeSchoolResults').count(),1);}
      if(schoolSearch){
        const geometry=await page.locator(schoolResultSelector).first().evaluate(card=>{
          const head=card.querySelector('.school-card-heading');
          const rect=selector=>{
            const r=(selector?head.querySelector(selector):head).getBoundingClientRect();
            return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height,width:r.width,center:r.top+r.height/2};
          };
          return {head:rect(),name:rect('.school-name-text'),subscribe:rect('.school-subscribe'),
            pair:rect('.school-count-pair'),heart:rect('.school-like-button'),eye:rect('.school-view-count')};
        });
        const {head,name,subscribe,pair,heart,eye}=geometry;
        assert(name.right<=Math.min(pair.left,subscribe.left)+1&&Math.max(subscribe.right,pair.right)<=head.right+1&&
          subscribe.bottom<=pair.top+1&&Math.abs(heart.center-eye.center)<=1&&heart.width>=44-0.0001&&heart.height>=44-0.0001,JSON.stringify(geometry));
      }
    }
    await ctx.close();console.log('PASS',width,colorScheme,JSON.stringify(metrics));
  }

  // Static presentation across the remaining pages: no application scripts or
  // external traffic. Authentication and dynamic state use the separate E2E suite.
  const pages=[
   ['search.html','#searchTitle'],
   ['search-lv1.html','#searchTitle'],
   ['statistics.html','#headingTitle'],
   ['school-report.html','.page-heading h1'],
   ['challenge.html','#challengeAccessTitle'],
   ['games.html','#playground-title'],
   ['levels.html','.beagu-level-guide-hero h1']
  ];
  for(const [width,colorScheme] of selected.static){
    const ctx=await browser.newContext({viewport:{width,height:900},colorScheme,javaScriptEnabled:false,serviceWorkers:'block'});
    await ctx.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
    const page=await ctx.newPage();
    for(const [path,heading] of pages){
     await page.goto(origin+'/'+path,{waitUntil:'load'});
     if(path==='search.html'||path==='search-lv1.html'){
      const removed=await page.evaluate(()=>{const survey=document.querySelector('[data-region-removed-survey]'),hero=document.querySelector('[data-region-compact-heading]');const r=hero?.getBoundingClientRect();return {survey:!!survey&&getComputedStyle(survey).display==='none',heading:!!r&&r.width<=1&&r.height<=1&&getComputedStyle(hero).position==='absolute',copy:!document.querySelector('.beagu-search-hero-magnifier')};});
      assert(removed.survey&&removed.heading&&removed.copy,JSON.stringify({path,removed}));
     }
     const result=await page.evaluate(async heading=>{
      const h=document.querySelector(heading),nav=document.querySelector('.beagu-unified-nav.beagu-core-nav');
      const style=document.querySelector('link[href*="beagu-public-typography-v11208.css"]');
      const fonts=await document.fonts.load('700 20px Pretendard','선생님 학교');
      const hs=h?getComputedStyle(h):null;
      return {linked:!!style?.sheet,fonts:fonts.some(f=>f.status==='loaded'),family:getComputedStyle(document.body).fontFamily,heading:!!h,headingSize:hs?parseFloat(hs.fontSize):0,nav:nav?[...nav.querySelectorAll('a')].filter(a=>a.getClientRects().length).map(a=>{const b=a.getBoundingClientRect();return {left:b.left,right:b.right,height:b.height}}):[]};
     },heading);
     assert(result.linked&&result.fonts&&result.family.includes('Pretendard')&&result.heading,JSON.stringify({path,width,colorScheme,result}));
     if(path!=='challenge.html')assert(result.headingSize>=28,JSON.stringify({path,result}));
     for(const n of result.nav)assert(n.left>=-1&&n.right<=width+1&&n.height>=36,JSON.stringify({path,width,n}));
     await page.screenshot({path:artifactDir+'/'+path.replace('.html','')+'-'+width+'-'+colorScheme+'.png',fullPage:false,animations:'disabled'});
     console.log('PASS static public page',path,width,colorScheme,JSON.stringify(result));
    }
    if (selected.guides.some(([w,c])=>w===width&&c===colorScheme)) {
      for(const path of ['about.html','school-culture.html','teacher-transfer.html','work-environment.html','democratic-culture.html','research.html','methodology.html','faq.html','ai-guide.html']){
        await page.goto(origin+'/'+path,{waitUntil:'load'});
        const info=await page.evaluate(()=>({h1:!!document.querySelector('h1'),width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
        assert(info.h1&&info.scroll<=info.width+2,JSON.stringify({path,width,colorScheme,info}));
        console.log('PASS public guide layout',path,width,colorScheme,JSON.stringify(info));
      }
    }
    await ctx.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
