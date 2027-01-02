'use strict';
// Offline only. Exercise the real report readers and the scoped summary renderer.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const html=fs.readFileSync('school-report.html','utf8');
const section=(a,b)=>{
 const start=html.indexOf(a),end=html.indexOf(b,start+1);
 assert.ok(start>=0&&end>start,a);return html.slice(start,end);
};
const js=[
 section('  let yearScope=null;','  const state = '),
 section('  const schoolOverviewLabels=','  function clearTierItems('),
 section('  function projectRegistered2026(','  async function protectedHistory('),
 section('  async function protectedReport(','  async function loadJSON('),
 section('  function reportAnalysisContext(','  function renderReportHistoryChart('),
 section('  function withinYear(','  function refreshYear(')
].join('\n');
const box=html.match(/<section class="approved-summary" id="approvedSummary".*?<\/section>/s)[0];
const id='Z000001';
const years=[2023,2024,2025,2026];
const group={year:2026,school_id:id,access_level:1,status:'APPROVED',formula:'2026-DOMAIN-Q50-BURDEN-R4',
  items:[{key:'D26R4_02',value:37.2},{key:'D26R4_05',value:0},{key:'D26R4_08',value:100},{key:'D26R4_09',value:96}].map(item=>({...item,status:'APPROVED'})).concat([{key:'D26R4_03',status:'PENDING',value:99}])};
const latest={scope:'latest',level:2,school_id:id,edited2026:true,editedPercentile:53,schoolQuestionResults2026:[],domains26:group};
const historyData={scope:'history',level:2,school_id:id,historyStatus:'OK',schoolQuestionModes:[],
 rows:[{year:2025,access_level:1,summary:{metrics:[{group:'2025년 조사 영역별 점수 · 응답 표본 참고',
 label:'체험학습 관행',value:'45.4점',referenceYear:2025,comparisonKind:'average'}]}}],
};
(async()=>{
 const browser=await chromium.launch(fs.existsSync('/usr/bin/chromium')?{executablePath:'/usr/bin/chromium'}:{});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}});
  await page.route('**/*',r=>r.abort());
  await page.setContent('<body class="beagu-page-report"><div id="reportHistorySummary"></div><div id="tierError"></div><div id="tierCodePanel"></div>'+
   years.map(y=>box.replace('id="approvedSummary"','id="approvedSummary-'+y+'"')).join('')+'</body>');
  await page.addStyleTag({path:'styles/beagu-report-year-plot-v1.css'});
  for(const path of ['js/beagu-card-report-analysis-v1.js','js/2026-approved-question-results.js'])await page.addScriptTag({path});
  await page.addScriptTag({content:js+`
   const id='Z000001',buildYears=()=>Object.fromEntries([2023,2024,2025,2026].map(y=>[y,{items:{}}]));
   const state={school:{school_id:id},authLevel:2,authToken:'fixture',demo:false,years:buildYears(),approvedSummary:{},reportSerial:1};
   const geographyComparisonCache={},canonicalRegion=v=>v,clearHonorMembership=()=>{},remembered=()=>'fixture';
   for(const year of [2023,2024,2025,2026])yearPanels.set(year,{year,nodes:new Map([['approvedSummary',$('approvedSummary-'+year)]])});
   const render=()=>yearPanels.forEach(p=>withinYear(p,summaryUI));
   let latest;const tierCall=async()=>latest;
   window.paint=async({h,r,tier})=>{
    state.tier=state.authLevel=tier;latest={...r,level:tier};
    await protectedReport(id,true);
    applyReportHistory({...h,level:tier},tier,id);render();
   };`});
  const draw=async(tier,r=latest,h=historyData)=>{
   await page.evaluate(input=>window.paint(input),{h,r,tier});
   return page.locator('.approved-summary').evaluateAll(boxes=>boxes.map(b=>b.querySelector('[role=meter]')?.getAttribute('aria-valuenow')??null));
  };
  const panel=page.locator('#approvedSummary-2026');
  for(const width of [320,390,1280]){
   await page.setViewportSize({width,height:844});
   assert.deepEqual(await draw(1),[null,null,'45.4','37.2']);
   assert.deepEqual(await draw(2),[null,null,'45.4','37.2']);
   assert.equal(await panel.locator('h4').innerText(),'Lv.1 추가 분석');
   assert.equal(await panel.locator('[role=meter]').count(),3);
   assert.equal(await panel.locator('[aria-valuenow="0"],[aria-valuenow="100"]').count(),2);
   assert.equal(await page.locator('[data-domain26]').count(),1);
   // #140(2027-01-02): 「…높을수록 교사 부담…」·「연도별 문항과 산식…」 작은 안내문은 화면에서 지우고
   // js/beagu-report-a1-layout-v1.js 의 ⓘ 정보 팝오버로 옮겼다(문구는 그대로 보존). R4 표기도 삭제.
   assert.equal((await panel.locator('h5').innerText()).trim(),'분야별 지수');
   assert.doesNotMatch(await panel.innerText(),/R4|분야를 눌러 해석|높을수록 교사 부담/);
   {const a1=fs.readFileSync('js/beagu-report-a1-layout-v1.js','utf8');
    assert.ok(a1.includes('점수가 높을수록 교사 부담이 큽니다.'));}
   const fields=['교직 자율성과 역할','교직원 관계와 문화','근무와 휴가','수업과 업무 부담','업무분장과 학교 운영','교외 체험학습','교사 근무환경','학생·학부모 관계와 대응'];
   const prior=page.locator('#approvedSummary-2025');
   for(const card of [panel,prior]){
    assert.deepEqual(await card.locator('.db-name').allTextContents(),fields);
    assert.equal(await card.locator('.db-name svg[aria-hidden="true"]').count(),8);
    assert.equal(await card.locator('.db-ref').count(),24);
    assert.equal(await card.locator('.db-legend').count(),0);
    assert.doesNotMatch(await card.innerText(),/연도별 문항과 산식/);
   }
   const icons=card=>card.locator('.db-name svg path').evaluateAll(paths=>paths.map(p=>p.getAttribute('d')));
   assert.deepEqual(await icons(panel),await icons(prior));
   for(const card of [panel,prior]){
    assert.deepEqual(await card.locator('.db-topic').nth(2).locator('.db-number,.db-ref b').allTextContents(),['—','—','—','—']);
    assert.equal(await card.locator('.db-topic').nth(2).locator('[role=meter]').count(),0);
   }
   assert.doesNotMatch(await panel.innerText(),/99[.]0점/);
   assert.ok(await panel.evaluate(p=>p.scrollWidth<=p.clientWidth+1));
   assert.equal(await page.evaluate(()=>state.years['2026'].percentile),53);
  }
  for(const patch of [{year:2025},{status:'PENDING'},{school_id:'Z000002'},{access_level:2},
    {formula:'2026-DOMAIN-REFERENCE-01'},{formula:'2026-DOMAIN-Q50-R2'},{items:[{key:'D26R2_02',value:72,status:'APPROVED'}]},{items:[{key:'D26R1_01',value:72,status:'APPROVED'}]},{items:[{key:'D26R4_01',value:72}]},{items:[{key:'D26R4_01',status:'APPROVED',value:null}]},{formula:'other'},{items:[group.items[0],group.items[0]]},{items:[{key:'D26R4_02',status:'APPROVED',value:110}]}]){
   assert.deepEqual(await draw(2,{...latest,domains26:{...group,...patch}}),[null,null,'45.4',null]);
  }
  assert.deepEqual(await draw(1,{...latest,domains26:null}),[null,null,'45.4',null]);
  assert.deepEqual(await draw(2,{...latest,editedPercentile:null}),[null,null,'45.4',null]);
  assert.deepEqual(await draw(2,{...latest,domains26:null}),[null,null,'45.4',null]);
  assert.match(await panel.innerText(),/추가로 승인된 학교별 수치가 없습니다/);
  await draw(2);
  await page.evaluate(()=>clearReportEnhancements());
  assert.equal(await panel.locator('[data-domain26]').count(),0);
  await draw(2);
  await page.evaluate(()=>{state.authToken='expired';render()});
  assert.equal(await panel.locator('[data-domain26]').count(),0);
  console.log('PASS domain26 scoped summary, desktop/mobile, Lv1/2, withdrawal, incomplete, old scores');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
