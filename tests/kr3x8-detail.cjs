'use strict';
// Only the HTTP replies and host shell are fixtures. No outbound traffic.
const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const html=fs.readFileSync('school-report.html','utf8');
const slice=(first,last)=>{
  const a=html.indexOf(first),b=html.indexOf(last,a+1);
  assert(a>=0&&b>a,first);
  return html.slice(a,b);
};
const report=[
  slice('  let yearScope=null;','  const state = '),
  slice('  function currentReportAuthProblem(','  function tierUI('),
  slice('  const schoolOverviewLabels=','  function clearTierItems('),
  slice('  function verifiedReportTier(','  async function protectedHistory('),
  slice('  async function protectedReport(','  async function loadJSON('),
  slice('  function reportAnalysisContext(','  function renderReportHistoryChart('),
  slice('  function withinYear(','  function refreshYear(')
].join('\n');
const school='Z000001',formula='KR-3x8-C1-20261227-1643';
const approved=(key,value)=>({key,value,status:'APPROVED'});
const scores={year:2026,school_id:school,status:'APPROVED',access_level:1,formula,variant:'B',edition:'2026:3847:1188',
 computed_on:'2026-12-27',method:'B-2026-EDIT-20261227-v1',batch:'af8b'.repeat(16),
 items:[approved('D08',70.5),approved('D01',22),approved('T',0),approved('P',100)]};
const full={...scores,items:['T','J','P','D01','D02','D03','D04','D05','D06','D07','D08'].map((key,i)=>approved(key,10*i))};
const legacy={year:2026,school_id:school,status:'APPROVED',access_level:1,
 formula:'2026-DOMAIN-Q50-BURDEN-R4',items:[approved('D26R4_02',47.3)]};
const enrollment=`
 const state={school:{school_id:'Z000001'},tier:0,authLevel:0,authToken:'',demo:false,selected:2026,
   approvedSummary:{},years:{2026:{items:{}}},reportSerial:1};
 const geographyComparisonCache={},canonicalRegion=v=>v,clearHonorMembership=()=>{},tierUI=()=>{},publicYearDB=()=>{};
 let stored='offline',response,verification,request,resolveLate;
 const remembered=()=>stored,saveToken=t=>{stored=t;};
 function clearTierItems(){
   ++state.reportSerial;
   clearReportEnhancements();
   state.reportAuthProblem=null;
 }
 const render=()=>{
   if(state.tier===0){lockedDomain26($('lock'));return;}
   for(const panel of yearPanels.values())withinYear(panel,summaryUI);
 };
 for(const year of [2025,2026])yearPanels.set(year,{year,nodes:new Map([['approvedSummary',$('approvedSummary-'+year)]])});
 const protectedHistory=async()=>{};
 async function tierCall(action,body){
   if(action==='verify')return verification;
   if(action!=='school'||body.scope!=='latest')throw Error('unexpected action');
   request=body;
   if(response.throwStatus)throw Object.assign(Error('denied'),{status:response.throwStatus});
   const reply={scope:'latest',edited2026:true,editedPercentile:52,school_id:body.schoolId,
     schoolQuestionResults2026:[],level:body.viewLevel,...response};
   return response.late?new Promise(done=>{resolveLate=()=>done(reply);}):reply;
 }
 window.show=async({payload,level,kind,lifetime,provisional})=>{
   stored='offline';
   verification={level,authKind:kind,provisional,expires_at:new Date(Date.now()+lifetime).toISOString()};
   response=payload;request=null;
   await restoreReportTier();
   return request;
 };
 window.switchSchool=async payload=>{
   response={...payload,late:true};
   const inFlight=protectedReport(state.school.school_id,true);
   state.school={school_id:'Z000002'};
   ++state.reportSerial;
   response={};await protectedReport(state.school.school_id,true);
   resolveLate();await inFlight;
 };
`;
(async()=>{
 const browser=await chromium.launch(fs.existsSync('/usr/bin/chromium')?{executablePath:'/usr/bin/chromium'}:{});
 try{
  const page=await browser.newPage({viewport:{width:390,height:840}});
  page.setDefaultTimeout(3800);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>r.abort());
  const box=html.match(/<section class="approved-summary" id="approvedSummary".*?<\/section>/s)[0];
  await page.setContent('<body class="beagu-page-report"><div id="reportHistorySummary"></div><div id="tierError"></div><div id="tierCodePanel"></div><div id="reportDetailJumps"></div><div id="lock"></div>'+
    [2025,2026].map(y=>box.replace('id="approvedSummary"','id="approvedSummary-'+y+'"')).join('')+'</body>');
  await page.addStyleTag({path:'styles/beagu-report-year-plot-v1.css'});
  await page.addStyleTag({content:slice('<style id="report-domain-q50">','</style>').split('>\n').slice(1).join('>\n')});
  for(const path of ['js/beagu-card-report-analysis-v1.js','js/2026-approved-question-results.js'])await page.addScriptTag({path});
  await page.addScriptTag({content:report+enrollment});
  assert.deepEqual(errors,[]);
  const show=(payload,level=1,kind='personal',lifetime=60000,provisional=false)=>page.evaluate(x=>show(x),{payload,level,kind,lifetime,provisional});
  const panel=page.locator('#approvedSummary-2026'),chart=panel.locator('[data-kr3x8]');
  const absent=async()=>assert.equal(await panel.locator('[data-domain26]').count(),0);
  for(const [width,level,variant] of [[320,1,'B'],[390,1,'B'],[1365,2,'B']]){
    await page.setViewportSize({width,height:850});
    const request=await show({kr3x8:{...scores,variant}},level);
    assert.equal(request.kr3x8Formula,formula);
    assert.equal(request.domainFormula,legacy.formula);
    assert.equal(await panel.locator('h4').innerText(),'Lv.1 추가 분석');
    assert.equal(await page.locator('[data-kr3x8]').count(),1);
    assert.deepEqual(await chart.locator('strong').allTextContents(),
      ['0.0점','—','100.0점','22.0점','—','—','—','—','—','—','70.5점']);
    assert.equal(await chart.locator('[role=meter]').count(),4);
    assert.match(await chart.locator('h5').innerText(),/2026년 교사 부담 지수 · B안/);
    assert.match(await chart.innerText(),/일부 지표만 표시/);
    assert.match(await chart.innerText(),/공정하고 투명한 운영/);
    assert.doesNotMatch(await chart.innerText(),/설명 가능한 규칙과 절차/);
    assert.equal(await chart.locator('time').innerText(),scores.computed_on);
    const meta=chart.locator('details');
    assert.equal(await meta.locator('p').isVisible(),false);
    await meta.locator('summary').press('Enter');
    assert.match(await meta.innerText(),/분야마다 가중치 합을 100%/);
    for(const value of [formula,scores.method,scores.edition])assert((await meta.innerText()).includes(value));
    assert(!(await chart.innerHTML()).includes(scores.batch));
    assert.equal(await chart.locator('.db-refs,.db-legend').count(),0);
    assert.doesNotMatch(await chart.innerText(),/총점|백분위|전국|응답 수|학교규모|R4|Z000001/);
    assert(await chart.evaluate(c=>c.scrollWidth<=c.clientWidth+1&&c.getBoundingClientRect().right<=innerWidth));
    assert.equal(await page.evaluate(()=>state.years[2026].percentile),52);
    await show({kr3x8:full},level);
    assert.equal(await chart.locator('[role=meter]').count(),11);
    assert.doesNotMatch(await chart.innerText(),/일부 지표|—|총점|R4/);
    assert.equal(await page.locator('#approvedSummary-2025 [data-kr3x8]').count(),0);
    console.log('PASS',width,'px Lv.'+level,variant);
  }
  await show({domains26:legacy});
  assert.match(await panel.innerText(),/47.3점/);
  // #140(석담님 2027-01-02 20:46 「분야별 지수 r4에서 r4를 삭제해」): 제목에서 R4 표기를 지운다.
  assert.equal((await panel.locator('h5').innerText()).trim(),'분야별 지수');
  assert.doesNotMatch(await panel.innerText(),/· R4/);
  assert.doesNotMatch(await panel.innerText(),/B안/);
  assert.equal(await chart.count(),0);
  for(const change of [{status:'WITHDRAWN'},{school_id:'Z000002'},{year:2025},{access_level:2},
      {formula:legacy.formula},{variant:'A'},{variant:'AB'},{edition:'old'},
      {computed_on:'2026-02-29'},{computed_on:'2026-2-02'},{computed_on:'2026-12-27T01:02:03Z'},
      {computed_on:null},{computed_on:'2026-12-26'},{batch:'a'.repeat(63)},{batch:'a'.repeat(65)},
      {batch:'0'.repeat(64)},{batch:scores.batch.toUpperCase()},
      {method:'C1-967-ONEPASS-v1'},{cohort:'ONE'},{items:[{...approved('J',8),n:1}]},
      {batch:[scores.batch]},{batch:undefined},{method:'C1-967-ONEPASS-v2'},{method:null},{items:[]},{comparison:{}},
      {items:[...scores.items,approved('J',null)]},{items:[approved('D09',30)]},
      {items:[approved('T',-1)]},{items:[approved('T','22')]},{items:[approved('T',101)]},
      {items:[...scores.items,approved('D01',32)]},{items:[...scores.items,approved('D26R4_01',80)]},
      {items:[...scores.items,{...approved('J',8),status:'PENDING'}]}]){
    await show({kr3x8:{...scores,...change}});await absent();
  }
  for(const payload of [{domains26:legacy,kr3x8:scores},{domains26:null,kr3x8:scores},
       {domains26:legacy,kr3x8:null},{kr3x8:scores,editedPercentile:null},{kr3x8:scores,scope:'history'}]){
    await show(payload);await absent();
  }
  assert.equal((await show({kr3x8:scores},2,'shared')).kr3x8Formula,undefined);await absent();
  assert.equal((await show({kr3x8:scores},2,'personal',60000,true)).kr3x8Formula,undefined);await absent();
  assert.equal((await show({kr3x8:scores},1,null)).kr3x8Formula,undefined);await absent();
  assert.equal((await show({kr3x8:scores},1,'personal',60000,null)).kr3x8Formula,undefined);await absent();
  assert.equal(await show({kr3x8:scores},1,'personal',-1000),null);await absent();
  await show({kr3x8:scores});await show({});await absent();
  await show({kr3x8:scores});await show({throwStatus:401});await absent();
  assert.equal(await page.locator('[data-domain26-locked]').count(),1);
  assert.equal(await page.locator('[data-domain26-locked] [data-beagu-lock-level]').textContent(),'🔒 LV.1');
  await show({kr3x8:scores},1,'personal',450);
  await chart.waitFor({state:'visible'});await chart.waitFor({state:'detached'});
  await show({kr3x8:scores});await page.evaluate(()=>{stored='changed';render();});await absent();
  await show({kr3x8:scores});await page.evaluate(kr3x8=>switchSchool({kr3x8}),scores);await absent();
  assert.deepEqual(errors,[]);
  console.log('PASS B-only, strict date/method/batch, hidden digest, R4 isolation, expiry/withdrawal and school change');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1;});
