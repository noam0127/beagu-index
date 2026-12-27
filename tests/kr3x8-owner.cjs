'use strict';
// Real panel, fake sessions and no network.
const {chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const p=await browser.newPage({viewport:{width:390,height:850}});p.setDefaultTimeout(3500);
  await p.setContent('<div id="adminAuto2026" hidden></div>');
  await p.evaluate(()=>{
   window.BeaguEditedSheet={prepare:async()=>{},validClientId:()=>false};
   window.supabaseClient={auth:{getSession:async()=>({data:{session:{access_token:"fixture"}}})}};
   window.SUPABASE_URL='https://fixture.invalid';window.calls=[];window.accept=false;window.changes=false;
   window.confirm=()=>window.accept;
   let state="READY";
   window.fetch=async(url,opts)=>{
    const b=JSON.parse(opts.body);
    if(b.action!=="kr3x8_owner")return new Response(null,{status:403});
    calls.push(b.step);
    if(b.step!=="preview"){
     if(b.digest!=="a".repeat(64)||b.step==="approve"&&b.review!=="b".repeat(64))return new Response(null,{status:409});
     state={register:'PENDING',approve:'APPROVED',retract:'RETRACTED'}[b.step];
    }
    return Response.json({state,schools:3,items:29,digest:changes&&b.step==='preview'?"c".repeat(64):"a".repeat(64),visible_after:state==='APPROVED'?'2026-12-28T00:00:00Z':null});
   };
  });
  await p.addScriptTag({path:'js/beagu-2026-edited-admin-v1.js'});
  const box=p.locator('#adminBurdenB2026'),btn=n=>box.getByRole('button',{name:n}),calls=()=>p.evaluate(()=>calls);
  await p.evaluate(()=>Beagu2026ReviewAdmin.mount('viewer'));assert.equal(await box.count(),0);
  await p.evaluate(()=>Beagu2026ReviewAdmin.mount('owner'));await box.locator('summary').click();
  assert.deepEqual(await calls(),[]);await btn('B안 상태 확인').click();
  await btn('B안 비공개 등록').click();assert.deepEqual(await calls(),['preview']);
  await p.evaluate(()=>window.accept=true);await btn('B안 비공개 등록').click();
  await box.getByText(/비공개 등록 · 승인 대기/).waitFor();assert.ok(await btn('B안 공개 승인').isDisabled());
  await box.locator('input').fill('b'.repeat(64));await btn('B안 공개 승인').click();
  await box.getByText(/열람 가능 시각/).waitFor();assert.deepEqual(await calls(),['preview','register','preview','approve','preview']);
  await p.evaluate(()=>window.changes=true);await btn('B안 철회').click();
  await box.getByText(/처리 결과를 확인하지 못했습니다/).waitFor();
  assert.equal(await box.locator('code').textContent(),'');
  await p.evaluate(()=>Beagu2026ReviewAdmin.reset());assert.equal(await box.count(),0);
  console.log('PASS owner-only B: no mount write, cancel, pending, proof, pin, readback, stale, reset');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message);process.exitCode=1});
