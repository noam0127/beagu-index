'use strict';
// Exercise the public and signed search pages with a local, synthetic directory. All routes are intercepted.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const origin = 'https://school-search.invalid';
const assets = new Set(['search.html','search-lv1.html', 'js/master-percentiles-v1.2.js', 'js/level-search.js', 'js/school-search-card-v1.js']);
const samples = [
  [[0, 20, 40], 100, '40.0%'],
  [[null, 20, 40], undefined, '30.0%'], // registered, no percentile
  [[null, null, null], 65, '65.0%'],
  [[null, null, null], 0, '0.0%'],
  [[null, null, null], undefined, '백분위 없음'], // public participation only
  [[null, 25, null], undefined, '25.0%'], // no 2026 participation
  [[null, 15, 10], '90', '조회 실패'] // malformed signed field
];
const schools = samples.map((_, i) => ({school_id:'T00000'+i, school_name:'검증'+i+'초등학교',
  sido_standard:'강원', support_office:'검증교육지원청', beagu_percentile_mean:99}));
const snapshot = {
  data_version:'public-lv0-20261120-all-regions-verified-percentiles-v1.4',
  publication_status:'LV0_EXISTING_PUBLIC_SCOPE',
  rows:samples.map(([percentiles],i)=>({school_id:schools[i].school_id,percentiles,
    statuses:percentiles.map(v=>v===null?'NO_PUBLISHED_VALUE':'EXISTING_PUBLIC_VALUE_PRESERVED')}))
};
const current = '[data-year="2026"] .glory-year-value';
const average = '[data-card-score-kind="average"]';
const cards = '#results .school-card';
const first = cards+'[data-school-id="T000000"] ';
function gate() {
  let release;
  const promise = new Promise(resolve => {release = resolve;});
  return {promise, release};
}
async function checkPage(browser,level) {
  const page = await browser.newPage({viewport:{width:1280,height:900},serviceWorkers:'block'});
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(10000);
  const pending = gate();
  let batch=0, fail=false, lastSort;
  await page.addInitScript(({level,rows}) => {
    window.SUPABASE_URL=location.origin;
    if(level>0)localStorage.setItem('beagu-level-session-v1','test-session');
    else{
      window.BeaguRegionExplore={sync(){},loading(){}};
      window.supabaseClient={from(table){
        if(table!=='schools')throw Error('Unexpected public read: '+table);
        return {select(){return this;},eq(){return this;},ilike(){return this;},order(){return this;},
          range:async()=>({data:rows,count:rows.length})};
      }};
    }
    window.BeaguPublicSchoolBasics2026={index:async()=>new Map([['T000000',{student_count:100}]]),decorateTeacherDecile(){},render(){},load:async()=>({})};
    window.BeaguHonorUI={
      readPublicHistory:async()=>({schoolIdsByYear:{2023:[],2024:[],2025:[]}}),
      publicParticipation:id=>({complete:true,years:['T000000','T000002','T000003','T000004'].includes(id)||(level===1&&id==='T000001')?[2026]:[]}),
      historicalCard(){},authorizedCards(){}
    };
  },{level,rows:schools});
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),file=url.pathname.slice(1);
    if(url.origin!==origin)return route.abort();
    if(assets.has(file)||(/^styles\/[\w.-]+\.css$/.test(file)&&fs.existsSync(path.join(root,file))))
      return route.fulfill({path:path.join(root,file)});
    if(file==='data/public-lv0-percentiles-v1.2.json'){
      if(level===2)await pending.promise;
      return route.fulfill({json:snapshot});
    }
    if(file==='functions/v1/beagu-level-api'){
      const body=req.postDataJSON();
      if(!level)errors.push('Unexpected signed call at Lv.0: '+body.action);
      if(body.action==='verify')return route.fulfill({json:{level}});
      if(body.action==='offices')return route.fulfill({json:{offices:['검증교육지원청']}});
      if(body.action==='ranked_schools'){lastSort=body.sort;return route.fulfill({json:{schools,total:schools.length}});}
      if(body.action==='percentiles'){
        batch++;
        if(level===1)await pending.promise;
        if(fail)return route.fulfill({status:500,json:{error:'test'}});
        const values=Object.fromEntries(samples.map(([,v],i)=>[schools[i].school_id,v]));
        const honorParticipation2026=level===2?{
          scope:'approved_registered_edition_membership_v1',basis:'current_approved_visible_edition',
          level,year:2026,status:'complete_batch',schools:schools.map(({school_id},i)=>({schoolId:school_id,participated:i<4}))
        }:undefined;
        return route.fulfill({json:{values,common2026:{T000000:3},honorParticipation2026,
          septemberParticipationStatus:'OK',septemberParticipationRate2023:{T000000:33},
          remoteSchoolDesignations2026:{T000000:'도서'}}});
      }
      errors.push('unexpected request '+body.action);
      return route.abort();
    }
    return route.fulfill({status:200,body:'',contentType:req.resourceType()==='stylesheet'?'text/css':'application/javascript'});
  });
  const waitText = (selector,text)=>page.waitForFunction(([sel,t])=>document.querySelector(sel)?.textContent===t,[selector,text]);
  try{
    const file=level?'search-lv1.html':'search.html';
    await page.goto(origin+'/'+file+'?q=검증',{waitUntil:'domcontentloaded'});
    if(!level){
      await waitText(first+'.glory-score','40.0%');
      assert.equal(await page.locator(cards+'[data-access-level="0"]').count(),schools.length);
      assert.equal(await page.locator(cards+' .beagu-record-locked-2026').count(),schools.length);
      assert.equal(await page.locator(cards+' '+current).count(),0);
      assert.equal(await page.locator(cards+' '+average).count(),0);
      assert.equal(batch,0);
      assert.deepEqual(errors,[]);
      return;
    }
    await waitText(first+current,level===2?'100.0%':'확인 중');
    const before=await page.locator(first+average).textContent();
    pending.release();
    await waitText(first+average,'40.0%');
    assert.equal(before,'확인 중','Do not paint an incomplete average while the other source is pending');
    assert.equal(batch,1);
    const labels=await page.locator(cards+' .percentile-heading').allTextContents();
    assert.equal(labels.length,schools.length);
    assert.equal(new Set(labels).size,1);
    assert.match(labels[0],/2023~2026/);
    assert.deepEqual(await page.locator(cards+' '+average).allTextContents(),samples.map(s=>s[2]));
    const shown=await page.locator(cards+' '+current).allTextContents();
    assert.deepEqual(shown.slice(0,5),['100.0%','조사 기록 있음 · 지수 없음','65.0%','0.0%','조사 기록 있음 · 지수 없음']);
    assert.equal(shown[5],'미참여');
    assert.equal(shown[6],'조회 실패');
    assert.equal(await page.locator(cards+' .glory-year-row').count(),(level===2?4:1)*schools.length);
    assert.equal(await page.locator(cards+' .glory-year-change').count(),level===2?schools.length:0);
    assert.equal(await page.locator(cards+' .glory-context-row:visible').count(),schools.length*2);
    assert.equal(await page.locator(first+'[data-beagu-september-participation] .glory-context-value').textContent(),level===2?'33%':'🔒 Lv.2+');
    assert.equal(await page.locator(first+'[data-beagu-remote-designation]:visible').count(),level===2?1:0);
    const records=await page.locator(cards+' .beagu-record-text').allTextContents();
    for(const i of [0,1,2,3,4])assert.match(records[i],/2026/);
    assert.doesNotMatch(records[5],/2026/);
    for(const width of [1280,390,320]){
      await page.setViewportSize({width,height:900});
      const clipped=await page.locator(cards).evaluateAll(list=>list.flatMap(card=>{
        const rect=card.getBoundingClientRect();
        const rows=card.querySelectorAll('.percentile-heading,.glory-score,.glory-year-value');
        return [...rows].filter(row=>{
          const r=row.getBoundingClientRect();
          return !r.width||r.left<Math.max(0,rect.left)-1||r.right>Math.min(innerWidth,rect.right)+1||
            row.scrollWidth>row.clientWidth+1||
            (getComputedStyle(row).overflowY!=='visible'&&row.scrollHeight>row.clientHeight+1);
        }).map(row=>[card.dataset.schoolId,row.textContent]);
      }));
      assert.deepEqual(clipped,[],'score clipping at width '+width);
    }
    // Switch to a region sort. Its historical server metric must not override the cumulative score.
    await page.evaluate(()=>{
      document.querySelector('#regionTab').click();
      document.querySelector('#regionSort').value='beagu_percentile_mean';
      const region=document.querySelector('#regionSelect');
      region.value='강원';region.dispatchEvent(new Event('change'));
    });
    await page.waitForSelector('#results[data-search-mode="region"] .school-card');
    await waitText(first+average,'40.0%');
    assert.equal(batch,2);
    assert.equal(lastSort,'beagu_percentile_mean');
    assert.match(await page.locator('#resultCount .beagu-mean-sort-note').textContent(),/2023~2025.*정렬.*2026/);
    fail=true;
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await waitText(first+current,'조회 실패');
    assert.equal(await page.locator(first+average).textContent(),'조회 실패','do not retain a stale average after failure');
    assert.equal(batch,3);
    assert.deepEqual(errors,[]);
  }catch(error){
    console.error('Lv.'+level,errors,await page.locator(cards+' .percentile-panel').allTextContents());
    throw error;
  }finally{pending.release();await page.close();}
}
async function run(browser) {
  for(const level of [0,1,2])await checkPage(browser,level);
  console.log('PASS search cards: Lv.0 lock, Lv.1/2, 2023~2026 mean, late history and late current, missing/zero/error, sort, refresh, 1280/390/320');
}
module.exports=run;
if(require.main===module)(async()=>{
  const browser=await chromium.launch({headless:true,executablePath:process.env.BEAGU_CHROMIUM_PATH,args:['--no-sandbox']});
  try{await run(browser);}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
