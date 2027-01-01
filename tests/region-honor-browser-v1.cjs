'use strict';
// DEV-0777: intercepted public fixtures; no external network or real credentials.
const assert=require('node:assert/strict'),fs=require('node:fs');
const read=p=>fs.readFileSync(p,'utf8');
module.exports=async function regionHonorBrowser(browser){
 const origin='https://region-honor-fixture.invalid';
 const markup='<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><body><main class="honor-page"><nav class="region-honor-tabs"><a data-region-honor-tab="province" href="?scope=province">지역</a><a data-region-honor-tab="office" href="?scope=office">교육지원청</a></nav><div id="region-honor-live"></div></main></body></html>';
 let checks=0;const check=(v,m)=>{assert.ok(v,m);checks++;};
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:844}});
  try{
   const errors=[];page.on('pageerror',e=>errors.push(String(e)));
   await page.route('**/*',r=>r.request().isNavigationRequest()&&new URL(r.request().url()).origin===origin?r.fulfill({contentType:'text/html; charset=utf-8',body:markup}):r.abort());
   async function boot(query='',fail=false,cards=false){
    await page.goto(origin+'/region-honor-hall.html'+query);
    await page.addStyleTag({content:'*{box-sizing:border-box}body{margin:0;padding:12px}main{max-width:760px;margin:auto}'+read('styles/beagu-honor-v12311.css')+read('styles/beagu-region-honor-v1.css')});
    await page.evaluate(({fail,cards})=>{
     window.honorReads=0;window.honorFail=fail;window.honorDirectory=new Map();
     const names=['동래교육지원청','서부교육지원청','북부교육지원청','남부교육지원청','동부교육지원청'];
     for(let i=0;i<25;i++){const id='A'+String(i).padStart(6,'0');honorDirectory.set(id,{id,region:'부산',office:names[Math.floor(i/5)]});}
     window.BeaguPersonalFeedCore={directoryIndex:()=>honorDirectory};
     window.BeaguHonorUI={readPublicHistory:async()=>{honorReads++;},publicParticipation:id=>({complete:!honorFail,years:Number(id.slice(1))%5<Math.floor(Number(id.slice(1))/5)?[2023,2026]:[]}),previewSprout:()=>{const s=document.createElement('span');s.textContent='🌱';s.title='학교 연도';return s;},previewMedal:i=>{const s=document.createElement('span');s.textContent=['','📜','🥉','🥈','🥇'][i];s.title='학교 연도';return s;}};
     window.fetch=async()=>({ok:true,json:async()=>({})});
     if(cards){document.getElementById('region-honor-live').remove();document.querySelector('main').insertAdjacentHTML('beforeend','<div id="card1"></div><div id="card2"></div><div id="card3"></div>');}
    },{fail,cards});
    await page.addScriptTag({content:read('js/beagu-honor-core-v12310.js')});
    await page.addScriptTag({content:read('js/beagu-region-honor-v1.js')});
   }
   await boot('?scope=office');await page.locator('.region-honor-row').first().waitFor();
   // v20270101 명예의 전당 정리: 보유 기관이 있는 최상위 훈장(금메달)을 기본 선택, 명단은 접기 상자.
   check(await page.locator('.region-honor-overview-card').count()===5,'one card per medal grade');
   check(await page.locator('[data-grade=gold]').getAttribute('aria-pressed')==='true','highest medal (gold) selected by default');
   check(await page.locator('.region-honor-row:visible').count()===1,'default gold list shows the gold office');
   check((await page.locator('#region-honor-live .honor-panel p').first().innerText()).includes('역대 한 번 이상 조사에 참여한 고유 학교의 비율'),'overview criterion line');
   check((await page.locator('#region-honor-live .honor-panel p').nth(1).innerText()).includes('5개 교육지원청'),'scope count summary line');
   check(await page.locator('#region-honor-live details.region-honor-fold').first().evaluate(n=>n.open)===true,'selected grade list starts open');
   check(await page.locator('#region-honor-live details.region-honor-fold').nth(1).evaluate(n=>n.open)===false,'all-institution list starts folded');
   check(await page.locator('[data-region-honor-tab=office]').getAttribute('aria-current')==='page','scope tab');
   for(const g of ['sprout','certificate','bronze','silver','gold']){
    await page.locator('[data-grade='+g+']').click();
    check(await page.locator('.region-honor-row:visible').count()===1,'one actual region '+g);
    check(await page.locator('[data-grade='+g+']').getAttribute('aria-pressed')==='true','filter state '+g);
   }
   await page.locator('[data-grade=gold]').click();check(await page.locator('.region-honor-row:visible').count()===1,'reselect keeps the grade list');
   await page.locator('[data-grade=bronze]').click();check(await page.locator('.region-honor-row:visible').count()===1,'bronze office list');
   check(await page.evaluate(()=>honorReads)===1,'filter reuses one public read');
   const href=await page.locator('.region-honor-row:visible').first().getAttribute('href');await boot('?'+href.split('?')[1]);
   await page.locator('.region-honor-selected').waitFor();
   check(await page.locator('.region-honor-big').innerText()==='40.0%','selected exact grade');
   check((await page.locator('.region-honor-selected').innerText()).includes('1개교 더 참여'),'next goal');
   check(await page.locator('.region-honor-annual > div').count()===4,'four years');
   check((await page.locator('a.honor-action').first().getAttribute('href')).startsWith('search.html#region-detail='),'detail link');
   check(!/트로피|포인트/.test(await page.locator('#region-honor-live').innerText()),'no points or trophies');
   await boot('?scope=province&id='+encodeURIComponent('부산\u001f북부교육지원청'));
   await page.getByText('관할 명부에서 요청한 지역을 확인할 수 없습니다.').waitFor();check(await page.locator('.region-honor-selected').count()===0,'scope mismatch');
   await boot('?scope=office',true);await page.getByRole('button',{name:'다시 확인'}).waitFor();check(await page.locator('.region-honor-row').count()===0,'no false medal');
   await page.evaluate(()=>{window.honorFail=false;});await page.getByRole('button',{name:'다시 확인'}).click();await page.locator('.region-honor-row').first().waitFor();
   check(await page.locator('.region-honor-row:visible').count()===1,'retry success shows default gold list');check(await page.evaluate(()=>honorReads)===2,'one retry');
   await boot('',false,true);
   await page.evaluate(()=>{const H=BeaguRegionHonor,p={id:H.key('부산','북부교육지원청'),kind:'office',name:'부산 북부',count:5},one=document.getElementById('card1');H.mountBadge(one,p,honorDirectory);H.mountBadge(one,p,honorDirectory);H.mountBadge(document.getElementById('card2'),{...p,count:4},honorDirectory);H.mountBadge(document.getElementById('card3'),{id:'national',kind:'national',name:'대한민국',count:25},honorDirectory);});
   await page.locator('#card1 [data-state=ready]').waitFor();await page.locator('#card2 [data-state=unavailable]').waitFor();
   check(await page.locator('#card1 a').count()===1,'no duplicate medal');
   check((await page.locator('#card1 a').getAttribute('aria-label')).includes('동메달'),'verified badge');
   await page.locator('#card3 [data-state=ready]').waitFor();check(await page.locator('#card3 .region-honor-stack').count()===1,'national collective medal');check(await page.locator('#card3 .region-honor-stack > *').count()===3,'national triple artwork');check(await page.locator('#card1 .region-honor-stack > *').count()===2,'office double artwork');
   check(await page.evaluate(()=>honorReads)===1,'card read coalesced');
   check(await page.locator('#card1 .region-honor-stack [title]').count()===0,'old school year labels removed');
   await page.evaluate(()=>{const H=BeaguRegionHonor,main=document.querySelector('main');const overview=document.createElement('section');overview.id='overview';main.append(overview);H.mountOverview(overview,'office',honorDirectory);const preview=document.createElement('button');preview.id='preview';main.append(preview);H.mountPreview(preview,{scope:'national'},honorDirectory);const summary=document.createElement('div');summary.id='summary';main.append(summary);H.mountScopeSummary(summary,'national','national',honorDirectory);});
   await page.locator('#overview .region-honor-overview-card').first().waitFor();
   check(await page.locator('#overview .region-honor-overview-card').count()===5,'all medal tiers with institutions');
   check(await page.locator('#overview [data-grade=gold]').getAttribute('aria-pressed')==='true','overview defaults to gold');
   await page.locator('#overview .region-honor-overview-card').nth(2).click();
   check(await page.locator('#overview .region-honor-row:visible').count()===1,'overview matching grade');
   await page.locator('#preview .region-honor-stack').waitFor();
   check(await page.locator('#preview .region-honor-stack > *').count()===3,'national suggestion uses same art');
   await page.locator('#summary .region-honor-row').waitFor();
   check((await page.locator('#summary .region-honor-row').innerText()).includes('대한민국'),'scope summary');
   check(errors.length===0,'no page errors');
  }finally{await page.close();}
 }
 console.log('PASS DEV-0777 regional honor browser '+checks+' checks');
};
