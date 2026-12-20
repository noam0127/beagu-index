'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  const page=await browser.newPage();
  page.setDefaultTimeout(4000);
  await page.route('**/*',route=>route.abort());
  await page.setContent('<div id="adminAuto2026"></div>');
  await page.evaluate(()=>{
   window.BEAGU_GOOGLE_SHEETS_CLIENT_ID='fixture.apps.googleusercontent.com';
   window.google={accounts:{oauth2:{initTokenClient:opts=>({requestAccessToken(){
    if(opts.scope!=='https://www.googleapis.com/auth/spreadsheets.readonly'||opts.include_granted_scopes!==false)throw Error('scope');
    opts.callback({scope:opts.scope,access_token:'local-test'});
   }})}}};
   window.supabaseClient={auth:{getSession:async()=>({data:{session:{access_token:'local-admin'}}})}};
   window.SUPABASE_URL='https://admin.invalid';
   window.actions=[];window.ranges=[];
   window.fetch=async(url,opts)=>{
    if(opts.method==='POST'){
     const body=JSON.parse(opts.body);actions.push(body.action);
     if(body.action==='open_court_status')return Response.json({status:{version:2}});
     if(body.action==='edited_2026_publish_snapshot'&&body.matrix?.length===3)return Response.json({ok:true,schools:2});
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
    if(window.fault==='key')meta.push(['official',official]);
    if(window.fault==='total')meta.at(-1)[1]++;
    if(window.fault==='wait')await new Promise(resolve=>{window.resumeRead=resolve;});
    return Response.json({spreadsheetId:source.pathname.split('/').at(-1),sheets:[
     grid('등록검증',79,[row('school_id','matched_response_count'),row('TEST001',1),row(window.fault==='id'?'TEST001':'TEST002',matched-1)]),
     grid('등록정보',2,meta)]});
   };
  });
  for(const file of ['beagu-edited-sheet-v1','beagu-2026-edited-admin-v1'])await page.addScriptTag({path:'js/'+file+'.js'});
  await page.evaluate(()=>Beagu2026ReviewAdmin.mount('viewer'));
  assert.equal(await page.locator('#adminAuto2026 button').count(),0);
  await page.evaluate(()=>Beagu2026ReviewAdmin.mount('owner'));
  await page.getByText('비상 복구용 수동 편집본 등록').click();
  const link=page.getByLabel('2026 최종 스프레드시트 링크'),preview=page.getByRole('button',{name:'편집본 집계 미리보기'}),
   publish=page.getByRole('button',{name:'2026 편집본 등록 및 공개'}),output=page.getByLabel('편집본 응답 집계');
  const url='https://docs.google.com/spreadsheets/d/abcdefghijklmnopqrstuv/edit';
  await link.fill(url);await page.getByRole('checkbox').check();
  for(const [n,expected] of [[1499,'1,000건 경계 도달 · 다음 1,500건까지 1건'],[1500,'1,500건 경계 도달 · 다음 2,000건까지 500건'],[1792,'1,500건 경계 도달 · 다음 2,000건까지 208건'],[2000,'2,000건 경계 도달 · 다음 2,500건까지 500건']]){
   await page.evaluate(v=>{window.total=v;},n);await preview.click();await output.waitFor();
   const result=await output.innerText();assert.ok(result.includes(expected),result);
   assert.match(result,/응답 1건인 학교 1개교/);
   if(n===1792)assert.match(result,/학교 매칭 1,604건 · 미배정 188건/);
   assert.doesNotMatch(await page.locator('body').innerText(),/TEST001|SYNTHETIC_PRIVATE|local-test/);
   await link.fill(url+'#gid='+n);assert.ok(await output.isHidden());
  }
  for(const fault of ['key','id','total']){
   await page.evaluate(v=>{window.fault=v;},fault);await preview.click();
   await page.getByText(/형식 또는 합계가 맞지/).waitFor();assert.ok(await output.isHidden());
  }
  assert.deepEqual(await page.evaluate(()=>actions),['open_court_status']);
  for(const ranges of await page.evaluate(()=>window.ranges))assert.deepEqual(ranges,["'등록검증'","'등록정보'"]);
  await page.getByRole('checkbox').uncheck();await page.evaluate(()=>{window.fault='';});
  await publish.click();await page.getByText(/2개교 편집본 등록 완료/).waitFor();
  assert.deepEqual(await page.evaluate(()=>actions),['open_court_status','edited_2026_publish_snapshot','open_court_status']);
  await page.evaluate(()=>{window.fault='wait';});await preview.click();await page.waitForFunction(()=>!!window.resumeRead);
  assert.ok(await publish.isDisabled());await page.evaluate(()=>{Beagu2026ReviewAdmin.reset();window.resumeRead();});
  assert.equal(await page.locator('#adminAuto2026').innerText(),'');
  console.log('PASS offline Chromium | official 1499/1500/1792/2000 | duplicate keys/IDs and mismatched totals rejected | only two read-only tabs | no preview publication or school details | explicit mock publication and reset');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
