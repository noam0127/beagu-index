'use strict';
// Exercise the shipped report and its event handlers. Requests never leave this fixture.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..'),origin='https://preview.invalid';
const allow=new Set(['beagu-game-rank-ui-v12304','beagu-game-rank-snapshot-v12304','beagu-game-medal-placement-v12304','beagu-game-medals-v12304','beagu-honor-core-v12310','beagu-honor-ui-v12311','beagu-first-participation-v1','beagu-region-honor-v1','school-search-card-v1',
 'master-percentiles-v1.2','beagu-card-report-analysis-v1','beagu-report-action-dock-v1','beagu-detail-rails-v1','beagu-rotary-picker-v1',
 '2026-approved-question-results','2026-questionnaire-options-v1.2','public-school-basics-2026-v1','beagu-survey-fold-v1']);
const out=process.env.BEAGU_REPORT_CAPTURES;
const capture=async(page,name)=>{if(out){fs.mkdirSync(out,{recursive:true});await page.screenshot({path:path.join(out,name+'.png')});}};
const name='가상봄초등학교',school_id='X123456',school={school_id,school_name:name,address:'강원특별자치도 가상시 봄길 12',support_office:'가상솔교육지원청',sido:'강원',establishment:'공립',status:'운영'};
const axis=[54,62,74];
const data={
 'data/public-school-basics-2026-v1.json':{version:'schoolinfo-2026-certified-v1',source_year:2026,rows:Array.from({length:6277},(_,i)=>[i?'Z'+String(i).padStart(6,'0'):school_id,312,28,8,4])},
 'data/public-school-reports-v1.json':{},
 'data/public-2023-2025-school-records-v2.json':{schoolIdsByYear:{2023:[school_id],2024:[school_id],2025:[school_id]}},
 'data/public-lv0-percentiles-v1.2.json':{data_version:'public-lv0-20261120-all-regions-verified-percentiles-v1.4',publication_status:'LV0_EXISTING_PUBLIC_SCOPE',rows:[{school_id,percentiles:axis,statuses:axis.map(()=>'EXISTING_PUBLIC_VALUE_PRESERVED')}]},
 'rest/v1/beagu_home_cumulative_stats':[{participation2026:{year:2026,scope:'public_valid_school_participation_v1',status:'complete',revision:'1'.repeat(32),schoolIds:[school_id]}}]
};
async function run(browser,width,level=2,score=86,participation='public'){
 const mobile=width<=768;
 const page=await browser.newPage({viewport:{width,height:width===320?640:844},deviceScaleFactor:out&&width===390?2:1,hasTouch:mobile,reducedMotion:'reduce'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,210));});
 page.setDefaultTimeout(35000);
 await page.addInitScript(({school,level,axis})=>{
  if(level)localStorage.setItem('beagu-level-session-v1','test-token');
  window.SUPABASE_URL='https://preview.invalid';window.SUPABASE_PUBLISHABLE_KEY='fixture';
  window.supabaseClient={from:table=>{
   const data=table==='schools'?school:table==='beagu_2025_empirical_percentiles'?{national_percentile:axis[2]}:table==='beagu_school_report_yearly'?axis.map((percentile,i)=>({survey_year:2023+i,percentile})):[];
   const query=new Proxy({then:resolve=>resolve({data,error:null})},{get:(t,key)=>key in t?t[key]:()=>query});return query;
  }};
  window.BeaguSchoolLikes={create(){const b=document.createElement('button');b.innerHTML='<span class="school-like-glyph">♡</span><span class="school-like-count">0</span>';b.className='school-like-button';return b;},refreshCards(){}};
  window.BeaguSchoolViewCounts={refreshOne(b){b.querySelector('strong').textContent='6';}};
  window.BeaguOfficialSchoolRankReader=async()=>({scope:'verified_complete',categories:{
   total:[{schoolId:school.school_id,schoolName:school.school_name,rank:1,value:520}],volleyFastest:[],volleyScore:[],runScore:[]
  }});
  window.BeaguSchoolGamePoints={readTotals:async()=>new Map([[school.school_id,520]]),refreshCards(){},refreshOne(){}};
 },{school,level,axis});
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname.slice(1);
  const json=data=>route.fulfill({json:data});
  if(url.origin!==origin)return route.fulfill({status:200,body:'',contentType:req.resourceType()==='stylesheet'?'text/css':'text/plain'});
  if(p==='school-report.html'){
   const read=file=>fs.readFileSync(path.join(root,file),'utf8');
   const html=read(p).replace(/<link [^>]*href="(styles\/[.\w-]+\.css)[^"]*"[^>]*>/gi,(tag,css)=>'<style>'+read(css)+'</style>')
     .replace(/<script [^>]*src="([^"?]+)[^"]*"[^>]*><\/script>/gi,(tag,file)=>allow.has(path.basename(file,'.js'))?tag:'');
   return route.fulfill({body:html,contentType:'text/html; charset=utf-8'});
  }
  if(p==='rest/v1/beagu_home_cumulative_stats'&&participation!=='public'){
   return json([{participation2026:{...data[p][0].participation2026,schoolIds:['Z765432']}}]);
  }
  if(Object.hasOwn(data,p))return json(data[p]);
  if(p.startsWith('functions/v1/')){
   const body=req.postDataJSON();
   if(body.action==='school_subscription_list')return route.fulfill({status:403,headers:{'access-control-allow-origin':'*'},json:{error:'PERSONAL_LEVEL_REQUIRED'}});
   if(body.action==='verify')return json({level,provisional:false,expires_at:'2099-01-01T00:00:00Z'});
   if(body.action==='school')return json({scope:body.scope,school_id,level:body.viewLevel??level,edited2026:true,editedPercentile:score,schoolQuestionResults2026:[],schoolQuestionModes:[],historyStatus:'OK',rows:[],participationYears:[2025]});
   if(body.action==='percentiles')return json({honorParticipation2026:{
    scope:'approved_registered_edition_membership_v1',basis:'current_approved_visible_edition',level:2,year:2026,
    status:'complete_batch',schools:[{schoolId:school_id,participated:participation==='signed'}]
   },housingPricesStatus:'OK',housingPrices:{[school_id]:203000000},remoteSchoolDesignations2026:{},septemberParticipationRate2023:{[school_id]:80},septemberParticipationStatus:'OK',values:{}});
   return json({});
  }
  if(/^(styles|js)\/[.\w-]+\.(css|js)$/.test(p)&&fs.existsSync(path.join(root,p))&&(!p.endsWith('.js')||allow.has(path.basename(p,'.js'))))return route.fulfill({path:path.join(root,p)});
  return route.fulfill({body:'',contentType:p.endsWith('.js')?'application/javascript':'text/plain'});
 });
 try{
  await page.goto(origin+'/school-report.html?school_id='+school_id);
  const nav=page.locator('#reportDetailJumps');
  if(errors.length)throw Error(errors.join(', '));
  await page.waitForFunction(level=>document.querySelector('#tier'+level)?.getAttribute('aria-pressed')==='true'&&!document.querySelector('#mainContent').hidden,level);
  if(level){
   const expected=score===86?'69.0%':score===null?'63.3%':score===0?'47.5%':'조회 실패';
   await page.waitForFunction(expected=>document.querySelector('#reportBasicCard [data-card-score-kind="average"]')?.textContent===expected,expected);
   assert.match(await page.locator('#reportBasicCard').innerText(),/2023~2026/);
  }
  if(mobile)await page.evaluate(()=>document.getElementById('tierPanel').scrollIntoView({block:'start',behavior:'instant'}));
  const save=score===86&&[390,1280].includes(width)&&level===2;
  const check=async selected=>{
   assert.equal(await nav.locator('a[aria-expanded="true"]').count(),1);
   assert.equal(await nav.locator('a[aria-expanded="true"]').getAttribute('href'),selected);
   const dock=page.locator('#reportActionDock');
   assert.equal(await nav.isVisible(),false);
   assert.equal(await dock.isVisible(),true);
   const b=await dock.boundingBox();
   assert.ok(Math.abs(b.y+b.height-page.viewportSize().height)<2,JSON.stringify(b));
   const pos=await dock.locator('.report-dock-inner > *').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().x));
   assert.equal(pos.length,mobile?4:8);
   assert.ok(pos.every((x,i)=>!i||x>pos[i-1]));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  };
  await check('#reportSchoolBasics');
  if(save)await capture(page,'detail-basics-'+width);
  await page.locator('#reportDockMore').click();
  await page.locator('#reportDockMoreHelp').click();
  const guide=page.getByRole('dialog',{name:'지표 해석 가이드'});
  assert.ok(await guide.isVisible());
  assert.equal(await guide.locator('[data-guide-year]').count(),4);
  const older=guide.locator('[data-guide-year="2023"]');
  await older.locator('summary').click();
  assert.match(await older.innerText(),/2,807개교/);
  assert.ok(await guide.evaluate(d=>d.scrollWidth<=d.clientWidth+1&&d.getBoundingClientRect().bottom<=innerHeight));
  await page.keyboard.press('Escape');
  assert.ok(await guide.isHidden());
  if(level){
   await page.locator('#reportDockHistory').click();
   await check('#reportHistory');
   assert.ok(await page.locator('#reportHistory').isVisible());
   if(score===null){
    const label=participation==='absent'?'미참여':'조사 기록 있음 · 지수 없음';
    await page.waitForFunction(text=>document.querySelector('#reportBasicCard [data-year="2026"] .glory-year-value')?.textContent===text,label);
    assert.ok((await page.locator('#historyYears [data-year="2026"]>summary').textContent()).includes(label));
   }
   assert.equal(await page.locator('#reportBasicCard').isVisible(),true);
   assert.equal(await page.locator('#historyYears .report-body').count(),0);
   assert.deepEqual(await page.locator('#historyYears>details').evaluateAll(rows=>rows.map(r=>r.dataset.year)),['2026','2025','2024','2023']);
   assert.equal(await page.locator('#latestYearMessage,#reportYearPlotNote').count(),0);
   const chart=page.locator('#beaguYearGraph');
   assert.equal(await chart.isVisible(),level===2);
   if(level===2){
    assert.equal(await chart.count(),1);
    assert.ok(await chart.evaluate(g=>{
     const summary=document.querySelector('#reportHistorySummary').getBoundingClientRect(),box=g.getBoundingClientRect();
     return summary.height>0&&summary.bottom<=box.top&&Math.abs(box.width-document.querySelector('#historyYears').getBoundingClientRect().width)<2;
    }));
    assert.equal(await chart.evaluate(g=>g.getBoundingClientRect().bottom<=document.querySelector('#historyYears').getBoundingClientRect().top),true);
    assert.deepEqual(await chart.locator('[data-plot-year]').evaluateAll(rows=>rows.map(r=>r.dataset.plotYear)),['2023','2024','2025','2026']);
    assert.deepEqual(await chart.locator('rect[data-year-value]').evaluateAll(bars=>bars.map(r=>Number(r.getAttribute('height')))),score===86?[...axis,score]:axis);
    assert.equal(await chart.locator('line[data-year-value="2026"]').count(),score===0?1:0);
    if(score===null)assert.match(await chart.locator('svg').getAttribute('aria-label'),participation==='absent'?/2026년 미참여/:/2026년 조사 기록 있음/);
    if(score===102)assert.match(await chart.locator('svg').getAttribute('aria-label'),/2026년 조회 실패/);
    if(save||width===320)await capture(page,'detail-chart-'+width);
   }else assert.equal(await chart.locator('svg').count(),0);
   for(const year of [2026,2025])await page.locator('#historyYears [data-year="'+year+'"]>summary').click();
   await page.waitForFunction(()=>document.querySelectorAll('#historyYears details[open]>.report-body').length===2);
   assert.ok(await page.locator('#historyYears').evaluate(years=>[...years.querySelectorAll('details[open]')].every(d=>
    d.offsetWidth>=years.clientWidth-2&&[...d.querySelectorAll('.report-body,.category-nav,.category-nav button,.question-visual,.data-status')].every(el=>el.scrollWidth<=el.clientWidth+2)
   )),'open year reports use the full width without clipping labels or questions');
   await page.locator('#questionSearch-2025').fill('교사');
   await page.locator('#questionSearch-2025').blur();
   assert.equal(await page.locator('#questionSearch-2026').inputValue(),'');
   if(save)await capture(page,'detail-history-'+width);
   await page.locator('#reportDockAI').click();
   await check('#schoolAiTools');assert.equal(await page.locator('#schoolAiEnabled').isVisible(),level===2);
   if(save)await capture(page,'detail-ai-'+width);
   await page.locator('#reportDockBasic').click();
   await check('#reportSchoolBasics');
   assert.equal(await chart.isVisible(),level===2,'open history retains the authorized chart alongside basic information');
  }else{
   await page.locator('#reportGameRow .beagu-game-medal').first().waitFor();
   assert.equal(await page.locator('#reportGamePoints').textContent(),'520 P');
   await page.locator('#reportDockHistory').click();
   await check('#reportSchoolBasics');
   assert.equal(await page.locator('#reportHistory').isVisible(),false);
  }
  const subscribe=page.locator('#reportSchoolBasics .school-subscribe');
  assert.equal(await subscribe.textContent(),'+ 구독');
  const before=await page.evaluate(()=>[location.href,JSON.stringify(localStorage),JSON.stringify(sessionStorage)]);
  if(mobile)await subscribe.tap();else await subscribe.click();
  assert.equal(await page.locator('#schoolSubscriptionNotice:visible').innerText(),'Lv.1 이상 개인 참여코드로 로그인해 주세요.');
  assert.deepEqual(await page.evaluate(()=>[location.href,JSON.stringify(localStorage),JSON.stringify(sessionStorage)]),before);
  await check('#reportSchoolBasics');
  assert.deepEqual(errors,[]);
 }catch(e){
  console.log('report error',width,level,errors,await page.locator('#reportBasicCard').innerText().catch(()=>'-'),await page.locator('#searchHelp').innerText().catch(()=>'-'));
  throw e;
 }finally{await page.close();}
}
(async()=>{const browser=await chromium.launch({executablePath:process.env.BEAGU_CHROMIUM_PATH||undefined,args:['--no-sandbox']});try{
 for(const config of [[390],[320],[768],[1024],[1280],[390,1,null],[390,2,null,'signed'],[390,2,null,'absent'],[390,2,0],[390,2,102],[390,0]])await run(browser,...config);
 console.log('PASS school detail layout, three panels, access gates and period coverage');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1;});
