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
 for(const width of [320,390,1280]){
  const page=await browser.newPage({viewport:{width,height:844}});
  const errors=[];page.on('pageerror',e=>errors.push(String(e)));
  try{
   await page.route('**/*',r=>r.request().isNavigationRequest()&&new URL(r.request().url()).origin===origin?r.fulfill({contentType:'text/html; charset=utf-8',body:markup}):r.abort());
   async function boot(query='',complete=true){
    await page.goto(origin+'/honor-hall.html'+query);
    await page.addStyleTag({content:'*{box-sizing:border-box}body{margin:0;padding:10px}main{max-width:760px;margin:auto}'+['styles/beagu-honor-v12311.css','styles/beagu-game-medals-v12304.css','styles/beagu-region-honor-v1.css','styles/beagu-honor-explorer-v1.css','styles/beagu-first-participation-v1.css'].map(read).join('\n')});
    for(const path of ['js/beagu-first-participation-v1.js','js/beagu-game-medals-v12304.js','js/beagu-honor-core-v12310.js','js/beagu-honor-ui-v12311.js','js/personal-discovery-v1.js','js/beagu-game-rank-snapshot-v12304.js','js/challenge-clean-court-v12303.js','js/beagu-honor-item-guide-v12603.js'])await page.addScriptTag({content:read(path)});
    await page.evaluate(({directory,grades,categories,complete})=>{
     const map=new Map(grades),H=window.BeaguHonorUI;
     window.testRankReads=0;window.testDirectoryReads=0;
     window.BeaguHonorUI=Object.freeze({...H,readPublicHistory:async()=>true,publicParticipation:id=>{const count=map.get(id);return count===undefined?null:{complete,count,years:[2023,2024,2025,2026].slice(0,count)};}});
     window.fetch=async path=>{if(String(path).includes('public-compare-school-directory-v1.json')){window.testDirectoryReads++;return {ok:true,json:async()=>directory};}throw Error('UNEXPECTED_TEST_NETWORK');};
     window.BeaguOfficialSchoolRankReader=async()=>{window.testRankReads++;return {scope:'verified_complete',categories};};
    },{directory,grades,categories,complete});
    for(const path of ['js/beagu-region-honor-v1.js','js/beagu-honor-explorer-v1.js'])await page.addScriptTag({content:read(path)});
    await page.locator('#honor-explorer .hex-card').first().waitFor();
    await page.locator('#honor-item-guide .honor-guide-group').first().waitFor();
   }
   await boot();
   const school=page.locator('#honor-explorer'),schoolCards=school.locator('.hex-card');
   check(await page.locator('#honor-first-participation,[data-beagu-first-hall]').count()===0,'no separate special award section');
   const catalog=page.locator('#honor-item-guide .honor-guide-group').first();
   check(await catalog.locator('summary').innerText()==='첫참여훈장','school award guide');
   check((await catalog.locator('.honor-catalog-copy strong').allTextContents()).join('|')==='역대 최초|연도별 최초','first awards lead the guide');
   const medals=catalog.locator('.honor-catalog-item').filter({hasText:/역대 최초|연도별 최초/});
   for(const [i,condition] of ['배구지수 첫 조사에 가장 먼저 참여한 학교에 수여합니다.','매년 배구지수 조사에 가장 먼저 참여한 학교에 수여합니다.'].entries()){
    const medal=medals.nth(i);
    const art=medal.locator('.honor-catalog-art svg');
    check(await art.isVisible()&&await art.getAttribute('data-first-kind')===(i?'first-year':'first-ever'),'matching special medal artwork');
    check(await medal.locator('.honor-catalog-copy p').innerText()===condition,'first participation condition');
    check(await medal.locator('a,button').count()===0,'static medal guide');
    check(await medal.evaluate(n=>n.scrollWidth<=n.clientWidth&&n.getBoundingClientRect().right<=innerWidth),'medal fits viewport');
   }
   const participation=page.locator('#honor-item-guide .honor-guide-group').nth(1);
   check((await participation.locator('.honor-catalog-copy strong').allTextContents()).join('|')==='금메달|은메달|동메달|상장|새싹','highest grades first');
   const gold=await participation.locator('.honor-catalog-item').filter({hasText:'금메달'}).boundingBox();
   check((await medals.first().boundingBox()).y<gold.y,'distinctions above gold');
   check(await page.locator('.region-honor-tabs [data-region-honor-tab="national"]').count()===1,'national tab preserved');
   await school.locator('.hex-scope-summary .region-honor-row').waitFor();
   check((await school.locator('.hex-scope-summary').innerText()).includes('대한민국'),'national summary preserved at top');
   check(await school.locator('.hex-scope-summary .region-honor-stack > *').count()===3,'top national summary artwork');
   await schoolCards.nth(4).locator('strong').filter({hasText:'14개교'}).waitFor();
   check(await schoolCards.count()===9,'five school medals and four trophy categories');
   check(await schoolCards.nth(0).locator('.beagu-honor-medal').count()===1,'school uses real glyph');
   check(await schoolCards.nth(5).locator('.beagu-game-medal').count()===1,'official trophy art');
   check(await school.locator('.hex-detail').first().locator('li').count()===10,'sample at most ten');
   const medalFold=school.locator('.hex-detail').first().locator('details.hex-fold');
   check(await medalFold.evaluate(n=>!n.open),'ten-school list starts folded');
   check(!(await medalFold.locator('li').first().isVisible()),'folded list hidden until expanded');
   await medalFold.locator('summary').click();
   check(await medalFold.evaluate(n=>n.open)&&await medalFold.locator('li').first().isVisible(),'summary expands the list');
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
   check(await school.locator('.hex-detail').last().locator('details.hex-fold').evaluate(n=>!n.open),'trophy list starts folded');
   await school.locator('.hex-detail').last().locator('details.hex-fold summary').click();
   check(await school.locator('.hex-detail').last().locator('li').nth(1).isVisible(),'trophy list expands');
   check((await school.locator('.hex-detail').last().locator('li').nth(1).innerText()).includes('2위'),'national rank preserved');
   // v2.02.25: 명예의 전당 상단 「대한민국」 상자(#honor-collective-national)는 삭제됐다 — 지역·교육지원청만 검사한다.
   for(const kind of ['province','office']){
    const box=page.locator('#honor-collective-'+kind);await box.locator('.region-honor-overview-card').first().waitFor();
    check(await box.locator('.region-honor-overview-card').count()===5,'collective medal tiers '+kind);
    check(await box.locator('.region-honor-overview-card').first().locator('.region-honor-stack > *').count()===(kind==='national'?3:2),'collective artwork '+kind);
    const nonempty=box.locator('.region-honor-overview-card').filter({hasNotText:'0곳'}).first();
    if(await nonempty.count()){await nonempty.click();check(await box.locator('details.region-honor-fold').evaluate(n=>!n.open),'collective ten-place list starts folded '+kind);}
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
   await page.evaluate(()=>{
    const original=window.BeaguOfficialSchoolRankReader;
    const pause=new Promise(resolve=>{window.finishRank=resolve;});
    window.BeaguOfficialSchoolRankReader=async()=>{await pause;return original();};
   });
   for(const [id,kind] of [['7441058','first-ever'],['7331195','first-year'],['A000001',null]]){
    await page.evaluate(id=>{history.replaceState(null,'','?school_id='+id);BeaguHonorUI.setHallStatus('checking',false);},id);
    const panel=page.locator('#honor-live .honor-school-panel');
    check(await panel.locator('.honor-photo-action').isVisible(),'existing selected-school photo action');
    if(id==='7441058'){
     check(await panel.locator('.honor-photo-action').isDisabled(),'no premature photo while trophy lookup is pending');
     await page.evaluate(()=>window.finishRank());
     await panel.locator('.honor-photo-action:enabled').waitFor();
    }
    const first=panel.locator('.honor-selected-awards .honor-first-award');
    check(await first.count()===(kind?1:0),'only awarded schools get special medal');
    if(kind){
     check(await first.getAttribute('data-first-kind')===kind&&await first.locator('svg').isVisible(),'appropriate medal in selected school');
     check((await first.innerText()).trim()==='첫참여훈장 · '+(kind==='first-ever'?'역대 최초':'연도별 최초')&&await first.getAttribute('title'),'only medal name visible, description on hover');
    }
   }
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
   check(await page.locator('#honor-collective-national').count()===0,'national collective box removed from honor-hall (v2.02.25)');
   check(await page.locator('#honor-collective-province .region-honor-overview-card, #honor-collective-office .region-honor-overview-card').count()===0,'incomplete collective not graded');
   check(await medals.count()===2,'medal guide independent of history load');
   check(errors.length===0,'no browser errors');
  }finally{await page.close();}
 }
 console.log('PASS DEV-0799 combined hall browser '+checks+' checks');
};
