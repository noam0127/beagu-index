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
const record=(year,label,value)=>({year,school_id:id,access_level:2,status:'APPROVED',metrics:[{label,value}]});
const years=[2023,2024,2025,2026];
const latest={scope:'latest',level:2,school_id:id,edited2026:true,editedPercentile:53,schoolQuestionResults2026:[],
 schoolDomainIndices:[record(2026,'교직관행','37.2점')]};
const historyData={scope:'history',level:2,school_id:id,historyStatus:'OK',schoolQuestionModes:[],
 rows:[{year:2025,access_level:1,summary:{metrics:[{group:'2025년 조사 영역별 점수 · 응답 표본 참고',
 label:'체험학습 관행',value:'45.4점',referenceYear:2025,comparisonKind:'average'}]}}],
 schoolDomainIndices:[record(2023,'업무부하','0점'),record(2024,'학교환경','100점'),record(2026,'교직관행','99점')]};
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
    state.tier=tier;latest={...r,level:tier};
    await protectedReport(id,true);
    applyReportHistory({...h,level:tier},tier,id);render();
   };`});
  const draw=async(tier,r=latest,h=historyData)=>{
   await page.evaluate(input=>window.paint(input),{h,r,tier});
   return page.locator('.approved-summary').evaluateAll(boxes=>boxes.map(b=>b.querySelector('[role=meter]')?.getAttribute('aria-valuenow')??null));
  };
  const slot=page.locator('#approvedSummary-2025');
  const metric=historyData.rows[0].summary.metrics[0];
  const withMetrics=(metrics,access_level=1,year=2025)=>({...historyData,rows:[{year,access_level,summary:{metrics}}]});
  for(const tier of [1,2]){
   assert.deepEqual(await draw(tier),[null,null,'45.4',null]);
   assert.equal(await slot.locator('h4').innerText(),'Lv.1 추가 분석');
   assert.equal(await slot.locator('.summary-metric').count(),0);
   assert.ok(await slot.evaluate(s=>s.scrollWidth<=s.clientWidth+1));
   await page.evaluate(()=>clearReportEnhancements());
   assert.equal(await page.locator('[role=meter]').count(),0);
   await page.setViewportSize({width:1280,height:800});
  }
  const valid=['교직관행','교직원 문화','복무관행','업무부하','조직운영','체험학습 관행','학교환경','학생·학부모 문화']
   .map((label,i)=>({...metric,label,value:(i===7?100:i*10)+'점'}));
  await draw(1,latest,withMetrics([...valid,valid[0]]));
  assert.equal(await slot.locator('[role=meter]').count(),8);
  assert.equal(await slot.locator('[aria-valuenow="0"],[aria-valuenow="100"]').count(),2);
  for(const data of [withMetrics([metric,{...metric,value:'75점'}]),withMetrics([{...metric,group:'기타'}]),
    withMetrics([metric],2),withMetrics([metric],1,2024),withMetrics([{...metric,referenceYear:2024}]),
    withMetrics([{...metric,value:'101점'}]),withMetrics([])]){
   assert.deepEqual(await draw(2,latest,data),[null,null,null,null]);
   assert.doesNotMatch(await page.locator('body').innerText(),/점\s|체험학습 관행/);
   assert.match(await slot.innerText(),/추가로 승인된 학교별 수치가 없습니다/);
  }
  await draw(1);
  await page.evaluate(()=>{state.authToken='expired';render()});
  assert.equal(await page.locator('[role=meter]').count(),0);
  assert.doesNotMatch(await slot.innerText(),/45\.4점/);
  console.log('PASS approved 2025 domains · 390/1280 · year, role, boundaries, duplicate, conflict, missing, session');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
