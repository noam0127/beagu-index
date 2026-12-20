'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  const page=await browser.newPage();
  page.setDefaultTimeout(4000);
  const fileId='SyntheticFixtureOnly00000001';
  const admin='https://baeguindex.com/admin.html';
  const html=require('node:fs').readFileSync('admin.html','utf8');
  assert.ok(html.indexOf('src="js/beagu-2026-edited-admin-v1.js')<html.indexOf('src="https://cdn.jsdelivr.net/'));
  const fragment=process.env.DEMO_LINK||admin+'#adminReview2026Section/ww500/2000/'+fileId+'/'+'a'.repeat(64);
  assert.equal(fragment,admin+'#adminReview2026Section/ww500/2000/'+fileId+'/'+'a'.repeat(64));
  let requests=0;
  await page.route('**/*',r=>{
   if(r.request().url()===admin&&requests++===0)return r.fulfill({contentType:'text/html',body:'<html></html>'});
   return r.abort();
  });
  await page.goto(fragment);
  await page.setContent('<div id="adminAuto2026"></div>');
  await page.evaluate(()=>{
   window.BEAGU_GOOGLE_SHEETS_CLIENT_ID='fixture.apps.googleusercontent.com';
   window.google={accounts:{oauth2:{initTokenClient:opts=>({requestAccessToken(){
    if(opts.scope!=='https://www.googleapis.com/auth/spreadsheets.readonly'||opts.include_granted_scopes!==false)throw Error('scope');
    opts.callback({scope:opts.scope,access_token:'local-test'});
   }})}}};
   window.supabaseClient={auth:{getSession:async()=>({data:{session:{access_token:'local-admin'}}})}};
   window.SUPABASE_URL='https://admin.invalid';
   window.actions=[];window.ranges=[];window.total=2000;
   window.fetch=async(url,opts)=>{
    if(opts.method==='POST'){
     const body=JSON.parse(opts.body);actions.push(body.action);
     if(body.action==='open_court_status')return Response.json({status:{version:2}});
     if(body.action==='edited_2026_publish_snapshot'&&body.matrix?.length===3){
      window.comparisons=!!(body.national||body.regional||body.comparisonReview);
      return Response.json({ok:true,schools:2});
     }
     throw Error('unexpected action');
    }
    const source=new URL(url);
    if(source.host!=='sheets.googleapis.com'||opts.method!=='GET')throw Error('unexpected request');
    ranges.push(source.searchParams.getAll('ranges'));
    const grid=(title,width,rows)=>({properties:{title,sheetType:'GRID',gridProperties:{columnCount:width,rowCount:rows.length}},
     data:[{rowData:rows.map(row=>({values:row.map(v=>v==null?{}:{userEnteredValue:typeof v==='number'?{numberValue:v}:{stringValue:v}})}))}]});
    const row=(id,n)=>{const r=Array(79).fill(null);r[0]=id;r[10]=n;r[3]='SYNTHETIC_PRIVATE';return r;};
    const official=window.total,matched=official-188;
    const meta=[['key','value'],['schema_version','BEAGU_2026_EDITED_V1'],['survey_year',2026],
     ['vi13_method','VERTICAL_EXACT_VI13_MIN9_A4_P2_R1_V1'],['status','PRIVATE_VALIDATION_ONLY'],['publication','NOT_REGISTERED'],
     ['official',official],['pre',1],['submitted',official+1],['source_end_row',official+2],['schools',2],['matched',matched],['unmatched',188]];
    meta.push(['manifest_sha256',(window.fault==='pin'?'b':'a').repeat(64)]);
    if(window.fault==='key')meta.push(['official',official]);
    if(window.fault==='total')meta.at(-1)[1]++;
    if(window.fault==='wait')await new Promise(resolve=>{window.resumeRead=resolve;});
    return Response.json({spreadsheetId:source.pathname.split('/').at(-1),sheets:[
     grid('등록검증',79,[row('school_id','matched_response_count'),row('TEST001',1),row(window.fault==='id'?'TEST001':'TEST002',matched-1)]),
     grid('등록정보',2,meta)]});
   };
  });
  await page.addScriptTag({path:'js/beagu-2026-edited-admin-v1.js'});
  assert.equal(page.url(),admin+'#adminReview2026Section');
  await page.addScriptTag({path:'js/beagu-edited-sheet-v1.js'});
  const link=page.getByLabel('2026 최종 스프레드시트 링크');
  assert.equal(await link.count(),0);
  await page.evaluate(()=>Beagu2026ReviewAdmin.mount('owner'));
  const publish=page.getByRole('button',{name:'2026 편집본 등록 및 공개'});
  assert.equal(await link.inputValue(),'https://docs.google.com/spreadsheets/d/'+fileId+'/edit');
  assert.ok(await publish.isVisible());
  const writes=()=>page.evaluate(()=>actions.filter(a=>a==='edited_2026_publish_snapshot').length);
  assert.equal(await writes(),0);
  assert.equal(await page.evaluate(()=>ranges.length),0);
  await page.evaluate(()=>window.fault='pin');
  await publish.click();
  await page.getByText('선택한 편집본의 경계 또는 등록정보가 달라 공개를 중단했습니다.').waitFor();
  assert.equal(await writes(),0);
  await page.evaluate(()=>window.fault='');
  await publish.click();
  await page.getByText(/편집본 등록 완료/).waitFor();
  assert.equal(await writes(),1);
  assert.equal(await page.evaluate(()=>window.comparisons),false);
  await page.evaluate(()=>Beagu2026ReviewAdmin.reset());
  await page.evaluate(()=>Beagu2026ReviewAdmin.mount('viewer'));
  assert.equal(await link.count(),0);
  assert.equal(requests,1);
  console.log('PASS owner-only fragment removed, no auto-write, mismatch blocked, single simulated click, comparisons OFF');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
