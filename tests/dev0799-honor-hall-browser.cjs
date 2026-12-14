'use strict';
// DEV-0799: real client scripts and rendered UI, synthetic public data only.
const assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
module.exports=async function honorHallBrowser(browser){
 const origin='https://honor-hall-fixture.invalid';
 const markup=read('honor-hall.html').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<link\b[^>]*rel="stylesheet"[^>]*>/gi,'');
 const rows=Array.from({length:40},(_,i)=>['A'+String(i+1).padStart(6,'0'),i===0||i===20?'동명초등학교':'검증초등학교 '+(i+1),i<20?'부산':'강원',i<20?'동래교육지원청':'강릉교육지원청','공립']);
 const directory={schema_version:2,source:'public.schools',generated_at:'2026-12-12T00:00:00Z',count:rows.length,rows};
 const grades=rows.map((r,i)=>[r[0],i<14?0:i<20?1:i<26?2:i<32?3:4]);
 const categories=Object.fromEntries(['total','volleyFastest','volleyScore','runScore'].map(k=>[k,[0,20,39].map((i,j)=>({schoolId:rows[i][0],schoolName:rows[i][1],rank:j+1,value:k==='volleyFastest'?100+j:100-j}))]));
 let checks=0;const check=(v,m)=>{assert.ok(v,m);checks++;};
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  try{
   await page.route('**/*',r=>r.request().isNavigationRequest()&&new URL(r.request().url()).origin===origin?r.fulfill({contentType:'text/html; charset=utf-8',body:markup}):r.abort());
   async function boot(query='',complete=true){
    await page.goto(origin+'/honor-hall.html'+query);
    await page.addStyleTag({content:'*{box-sizing:border-box}body{margin:0;padding:10px}main{max-width:760px;margin:auto}'+['styles/beagu-honor-v12311.css','styles/beagu-game-medals-v12304.css','styles/beagu-region-honor-v1.css','styles/beagu-honor-explorer-v1.css','styles/beagu-first-participation-v1.css'].map(read).join('\n')});
    for(const path of ['js/beagu-first-participation-v1.js','js/beagu-game-medals-v12304.js','js/beagu-honor-core-v12310.js','js/beagu-honor-ui-v12311.js','js/personal-discovery-v1.js','js/beagu-game-rank-snapshot-v12304.js'])await page.addScriptTag({content:read(path)});
    await page.evaluate(({directory,grades,categories,complete})=>{
     const map=new Map(grades),H=window.BeaguHonorUI;
     window.testRankReads=0;window.testDirectoryReads=0;
     window.BeaguHonorUI=Object.freeze({...H,readPublicHistory:async()=>true,publicParticipation:id=>{const count=map.get(id);return count===undefined?null:{complete,count,years:[2023,2024,2025,2026].slice(0,count)};}});
     window.fetch=async path=>{if(String(path).includes('public-compare-school-directory-v1.json')){window.testDirectoryReads++;return {ok:true,json:async()=>directory};}throw Error('UNEXPECTED_TEST_NETWORK');};
     window.BeaguOfficialSchoolRankReader=async()=>{window.testRankReads++;return {scope:'verified_complete',categories};};
    },{directory,grades,categories,complete});
    for(const path of ['js/beagu-region-honor-v1.js','js/beagu-honor-explorer-v1.js'])await page.addScriptTag({content:read(path)});
    await page.locator('#honor-explorer .hex-card').first().waitFor();
    await page.locator('#honor-first-participation-list [data-beagu-first-school]').first().waitFor();
   }
   await boot();
   const school=page.locator('#honor-explorer'),schoolCards=school.locator('.hex-card');
   const firstHall=page.locator('#honor-first-participation-list'),firstSchools=firstHall.locator('[data-beagu-first-school]');
   check(await firstSchools.count()===4,'four first-participation award records');
   for(const [id,name,year,rings] of [['7441058','대전대흥초등학교',2023,3],['9151139','가양초등학교',2024,1],['7321046','인천용현남초등학교',2025,1],['7331195','인천부현초등학교',2026,2]]){
    const record=firstHall.locator('[data-beagu-first-school="'+id+'"]');
    check((await record.innerText()).includes(name),'recipient school name '+year);
    check(await record.getAttribute('data-beagu-first-participation')===String(year),'award survey year '+year);
    check(await record.getAttribute('data-beagu-first-rings')===String(rings),'award border count '+year);
    check(await record.locator('.beagu-first-participation-badge').count()===1,'one special badge '+year);
   }
   check(await firstHall.locator('[data-beagu-first-school="7832044"]').count()===0,'excluded Gangdong is not awarded');
   check(await page.locator('#honor-collective-national').count()===0,'duplicate lower national section removed');
   check(await page.locator('.region-honor-tabs [data-region-honor-tab="national"]').count()===1,'national tab preserved');
   await school.locator('.hex-scope-summary .region-honor-row').waitFor();
   check((await school.locator('.hex-scope-summary').innerText()).includes('대한민국'),'national summary preserved at top');
   check(await school.locator('.hex-scope-summary .region-honor-stack > *').count()===3,'top national summary artwork');
   await schoolCards.first().locator('strong').filter({hasText:'14개교'}).waitFor();
   check(await schoolCards.count()===9,'five school medals and four trophy categories');
   check(await schoolCards.nth(0).locator('.beagu-honor-medal').count()===1,'school uses real glyph');
   check(await schoolCards.nth(5).locator('.beagu-game-medal').count()===1,'official trophy art');
   check(await school.locator('.hex-detail').first().locator('li').count()===10,'sample at most ten');
   const links=await school.locator('.hex-detail').first().locator('li a').evaluateAll(xs=>xs.map(x=>x.getAttribute('href')));
   check(new Set(links).size===10,'sample unique school IDs');
   await school.getByRole('button',{name:'전체 학교 보기',exact:true}).click();
   check(await school.locator('.hex-detail').first().locator('li').count()===14,'full grade group');
   await school.getByRole('button',{name:'다시 뽑기',exact:true}).click();
   check(await school.locator('.hex-detail').first().locator('li').count()===10,'reshuffle returns ten');
   await schoolCards.nth(1).click();
   check(await school.locator('.hex-detail').first().locator('li').count()===6,'short grade shows all');
   await schoolCards.nth(6).click();
   check(await school.locator('.hex-detail').last().locator('li').count()===3,'official trophy school list');
   check((await school.locator('.hex-detail').last().locator('li').nth(1).innerText()).includes('2위'),'national rank preserved');
   for(const kind of ['province','office']){
    const box=page.locator('#honor-collective-'+kind);await box.locator('.region-honor-overview-card').first().waitFor();
    check(await box.locator('.region-honor-overview-card').count()===5,'collective medal tiers '+kind);
    check(await box.locator('.region-honor-overview-card').first().locator('.region-honor-stack > *').count()===2,'collective artwork '+kind);
   }
   const input=page.locator('#honor-search-panel input');
   await input.fill('동명초등학교');const matches=page.locator('#hex-results .hex-suggestion');
   await matches.first().locator('.honor-preview-trophy').first().waitFor();
   check(await matches.count()===2,'same school name separate rows');
   check((await matches.first().getAttribute('href'))!==(await matches.last().getAttribute('href')),'exact school destination');
   check(await matches.last().locator('.honor-preview-participation .beagu-honor-medal').count()===1,'school participation badge visible');
   check(await page.evaluate(()=>testRankReads)===1,'official snapshot shared across search and list');
   await input.press('ArrowDown');check(await page.evaluate(()=>document.activeElement?.classList.contains('hex-suggestion')),'keyboard opens candidate');
   await page.keyboard.press('Escape');check(await page.locator('#hex-results .hex-suggestion').count()===0,'keyboard closes candidate list');
   await input.fill('대한민국');await matches.first().locator('.region-honor-stack').waitFor();
   check(await matches.first().locator('.region-honor-stack > *').count()===3,'national search preview');
   check(await page.evaluate(()=>testDirectoryReads)===1,'public directory read once');
   await boot('?hall_scope=office&hall_region=부산&hall_office=동래교육지원청');
   await school.locator('.hex-scope-summary .region-honor-row').waitFor();
   check((await school.locator('.hex-scope-summary').innerText()).includes('동래교육지원청'),'selected collective summary');
   await schoolCards.nth(5).locator('strong').filter({hasText:'1개교'}).waitFor();
   check(await school.locator('.hex-detail').last().locator('li').count()===1,'office filters global trophy without reranking');
   await boot('',false);
   await schoolCards.first().locator('strong').filter({hasText:'미확인'}).waitFor();
   check(await school.locator('.hex-detail').first().locator('li').count()===0,'incomplete history cannot create sprout schools');
   await school.locator('.hex-scope-summary').getByText('선택 범위의 집단 훈장 미확인',{exact:true}).waitFor();
   check(await school.locator('.hex-scope-summary .region-honor-row').count()===0,'incomplete national summary not graded');
   check(await page.locator('#honor-collective-national').count()===0,'lower national section stays absent on refresh');
   check(await page.locator('#honor-first-participation-list [data-beagu-first-school]').count()===4,'verified special awards independent of history load');
   check(errors.length===0,'no browser errors');
  }finally{await page.close();}
 }
 console.log('PASS DEV-0799 combined hall browser '+checks+' checks');
};
