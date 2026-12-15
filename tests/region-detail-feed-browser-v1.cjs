'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const read=path=>fs.readFileSync(path,'utf8');

// A pool larger than two pages proves progressive discovery and finite exhaustion.
// All inputs are synthetic and every request is fulfilled locally or rejected.
module.exports=async function regionDetailFeedBrowser(browser){
 const offices=Array.from({length:30},(_,i)=>'강원특별자치도확인'+i+'교육지원청');
 const rows=offices.flatMap((office,i)=>Array.from({length:6},(_,j)=>[String(7100000+i*6+j),'확인학교 '+i+'-'+j,'강원',office,'공립']));
 const target='강원'+String.fromCharCode(31)+offices[0];
 const html=read('search-lv1.html'),markup=html.match(/<section id="beaguRegionPersonalFeed"[\s\S]*?<\/section>/)[0];
 for(const [width,automatic,mixed] of [[390,true],[1280,true],[1440,false],[375,true,true]]){
  const page=await browser.newPage({viewport:{width,height:844}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  try{
   await page.route('**/*',route=>route.request().url().startsWith('https://region-detail-feed.invalid/')?route.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body class="beagu-ui-page beagu-page-search"><main id="main-content" class="container"><div class="beagu-region-desktop-workspace"><section id="regionPanel"><div class="field-group"><select id="regionSelect"><option value="">선택</option><option>강원</option></select><select id="officeSelect"></select></div></section><div id="resultCount"></div><div id="results"></div><div id="pager" hidden></div></div>'+markup+'</main></body></html>'}):route.abort());
   await page.goto('https://region-detail-feed.invalid/#region-detail='+encodeURIComponent(target));
   await page.addStyleTag({content:'*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif}.container{max-width:1240px;margin:auto;padding:12px}.school-card{border:1px solid #ccd5e0;border-radius:12px;padding:12px}[hidden]{display:none!important}'+read('styles/beagu-wide-workspaces-v1.css')+read('styles/region-personal-feed-v1.css')});
   await page.evaluate(({rows,automatic})=>{
    localStorage.setItem('beagu-visitor-v1','11111111-1111-4111-8111-111111111111');
    localStorage.setItem('beagu-level-session-v1','a'.repeat(64));window.fixtureTier=1;window.fixtureObservers=[];
    if(automatic){
     const Native=window.IntersectionObserver;
     window.IntersectionObserver=class{
      constructor(callback,options){this.callback=callback;this.nodes=[];this.native=new Native(callback,options);window.fixtureObservers.push(this);}
      observe(node){this.nodes.push(node);this.native.observe(node);}
      unobserve(node){this.native.unobserve(node);}
      disconnect(){this.native.disconnect();}
     };
    }else window.IntersectionObserver=undefined;
    window.BeaguVerifyLevelSession=async()=>({ok:true,json:async()=>({level:window.fixtureTier,provisional:false,expires_at:'2099-01-01T00:00:00Z'})});
    window.BeaguPublicSchoolBasics2026={index:async()=>new Map(rows.map((r,i)=>[r[0],{student_count:100+i,teacher_total:10,male_teacher_ratio:20,second_grade_teacher_ratio:10}]))};
    window.BeaguHomeFeedMeans={loadRegions:async ids=>new Map(ids.map(id=>[id,{status:'ready',mean:42,schoolCount:6,years:[2023,2024,2025,2026]}]))};
    window.BeaguPublic={buildIndex:data=>new Map(data.rows.map(r=>[r.school_id,r]))};
    window.fetch=async url=>{
     if(String(url).includes('public-compare-school-directory'))return {ok:true,json:async()=>({schema_version:2,source:'public.schools',generated_at:'2026-12-14',count:rows.length,rows})};
     if(String(url).includes('public-lv0-percentiles'))return {ok:true,json:async()=>({updated:'2026-12-14',rows:rows.map(r=>({school_id:r[0],percentiles:[20,40,60]}))})};
     throw Error('Unexpected request '+url);
    };
    document.getElementById('regionSelect').addEventListener('change',event=>{
     const office=document.getElementById('officeSelect'),target=event.detail?.rankingOffice||'';
     office.replaceChildren(new Option('전체',''),...[...new Set(rows.map(r=>r[3]))].map(o=>new Option(o,o)));office.value=target;
     document.getElementById('results').textContent='소속 학교 목록';
    });
   },{rows,automatic});
   await page.addScriptTag({content:read('js/personal-discovery-v1.js')});
   if(mixed){
    await page.evaluate(()=>{
     window.SUPABASE_URL='https://region-detail-feed.invalid';
     window.schoolBatches=[];
     const read=window.fetch;
     window.fetch=async(url,opts)=>{
      if(!String(url).endsWith('/beagu-level-api'))return read(url,opts);
      const query=JSON.parse(opts.body);
      if(query.action!=='percentiles')throw Error('Unexpected action');
      schoolBatches.push(query.schoolIds);
      return Response.json({values:{}});
     };
     window.BeaguSchoolSearchCard={
      percentiles(){const section=document.createElement('section');section.className='percentile-panel';return section;},
      createCard(school,{percentile}){
       const card=document.createElement('article'),open=document.createElement('button');card.className='school-card';
       card.dataset.schoolId=school.school_id;open.textContent=school.school_name;card.append(open,percentile);
       return {card,open};
      },
      currentResult(){return {status:'missing'};}
     };
    });
    await page.addScriptTag({content:read('js/school-discovery-v1.js')});
   }
   await page.addScriptTag({content:read('js/region-personal-feed-v1.js')});
   if(mixed){
    const grid=page.locator('.region-related-schools .discovery-card-grid'),sentinel=page.locator('.region-related-schools .discovery-sentinel');
    for(const total of [6,12,18,24,30,35]){
     if(total>6)await sentinel.evaluate(el=>scrollTo(0,scrollY+el.getBoundingClientRect().top-innerHeight-100));
     await page.waitForFunction(count=>{
      const list=document.querySelector('.region-related-schools .discovery-card-grid');
      return list?.childElementCount===count&&list.getAttribute('aria-busy')==='false';
     },total);
     assert.equal(await grid.locator(':scope > .region-feed-card').count(),total-Math.min(total/2,6));
    }
    const ids=await grid.evaluate(el=>[...el.children].map(c=>c.dataset.schoolId||c.dataset.regionId));
    assert.equal(new Set(ids).size,35);assert.ok(!ids.includes(target));
    assert.deepEqual(await page.evaluate(()=>schoolBatches.map(a=>a.length)),[3,3]);
    assert.equal(await sentinel.isVisible(),false);
    assert.equal(await page.locator('.region-related-schools .discovery-more').isVisible(),false);
    await page.evaluate(()=>{
     localStorage.removeItem('beagu-level-session-v1');window.fixtureTier=0;
     window.dispatchEvent(new Event('beagu:participation-logged-out'));
    });
    await page.locator('.region-related-schools .region-detail-upgrade').waitFor();
    assert.equal(await grid.locator('.region-feed-card').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS 375px combined feed: 6 schools + 29 peers, partial final batch, no duplicate reads, logout');
    continue;
   }
   const grid=page.locator('.region-detail-similar-grid'),cards=grid.locator('> .region-feed-card'),more=page.locator('.region-detail-similar-content .region-feed-more'),sentinel=page.locator('.region-detail-similar-sentinel');
   await cards.first().waitFor({state:'visible'});
   assert.equal(await cards.count(),12,'initial DOM is bounded to one batch');
   assert.equal(await cards.first().locator('.region-feed-score-value').textContent(),'42.0%','verified cumulative score is present before revocation');
   assert.deepEqual(await page.locator('.region-detail-tabs [role=tab]').allTextContents(),['소속학교','지역분석']);
   assert.equal(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1,'single responsive list');
   const geometry=()=>page.evaluate(()=>{
    const left=document.querySelector('.region-detail-header').getBoundingClientRect(),right=document.querySelector('.region-detail-similar-content').getBoundingClientRect();
    return document.querySelectorAll('.region-detail-similar-content').length===1&&(innerWidth>=1024?right.left>=left.right&&Math.abs(right.top-left.top)<2&&getComputedStyle(document.querySelector('.region-detail-similar-content')).position==='static':right.top>=left.bottom);
   });
   assert.ok(await geometry());
   await page.setViewportSize({width:width===390?1280:390,height:844});assert.ok(await geometry());
   await page.setViewportSize({width,height:844});assert.ok(await geometry());
   assert.equal(await cards.count(),12);
   for(const count of [24,29]){
    if(automatic)await sentinel.scrollIntoViewIfNeeded();else{await more.focus();await more.press('Enter');}
    await page.waitForFunction(expected=>document.querySelectorAll('.region-detail-similar-grid > .region-feed-card').length===expected,count);
   }
   const ids=await cards.evaluateAll(es=>es.map(e=>e.dataset.regionId));
   assert.equal(new Set(ids).size,29,'every eligible peer appears once');assert.ok(!ids.includes(target),'selected region is not recommended to itself');
   assert.equal(await more.isVisible(),false);assert.equal(await sentinel.isVisible(),false);
   assert.match(await page.locator('.region-detail-similar-content > .region-feed-status').textContent(),/29곳을 모두/);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'no horizontal page overflow');
   const afterLogout=await page.evaluate(()=>{
    const previous=window.fixtureObservers.findLast(o=>o.nodes.some(n=>n.classList.contains('region-detail-similar-sentinel'))),sentinel=previous?.nodes.find(n=>n.classList.contains('region-detail-similar-sentinel'));
    localStorage.removeItem('beagu-level-session-v1');window.fixtureTier=0;window.dispatchEvent(new Event('beagu:participation-logged-out'));
    // A queued callback from a retired observer must never repaint protected cards.
    if(previous)previous.callback([{target:sentinel,isIntersecting:true}]);
    return {count:document.querySelectorAll('.region-detail-similar-grid .region-feed-card').length,tail:document.querySelector('.region-detail-tail').textContent};
   });
   assert.equal(afterLogout.count,0);assert.doesNotMatch(afterLogout.tail,/(?:40|42)(?:\.0)?%/);
   await page.locator('.region-detail-similar-content').getByText('Lv.1부터 닮은 지역 추천을 볼 수 있어요.').waitFor({state:'visible'});
   assert.equal(await cards.count(),0,'logout retains the public detail but clears protected recommendations');
   assert.deepEqual(errors,[]);
   console.log('PASS region bottom feed '+width+'px '+(automatic?'observer':'keyboard fallback')+': 12 → 24 → 29, unique peers, finite end, stale observer and logout');
  }finally{await page.close();}
 }
};
