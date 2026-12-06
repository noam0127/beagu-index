import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import fs from 'node:fs';
const read=p=>fs.readFileSync(p,'utf8');
const html=read('school-report.html'),start=html.indexOf('  function ordinalChoicePosition('),end=html.indexOf('  // Repeated',start);
const visual=html.slice(start,html.indexOf('  // 반복된 응답 방법',start));
const style=Array.from(html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g),m=>m[1]).join('\n');
for(const engine of [chromium,webkit]){
 const b=await engine.launch({headless:true});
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

 }finally{await b.close();}
}
console.log('PASS Chromium/WebKit 390/1280 display and owner review submission');

// Reuse the existing browser toolchain for the new candidate; no installation.
if (fs.existsSync('tests/v12801-mbti-browser.mjs')) await import('./v12801-mbti-browser.mjs');
