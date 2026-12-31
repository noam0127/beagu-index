'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const {startPreview}=require('./helpers/member-stage2-preview.cjs');
(async()=>{
 const fixture=await startPreview(process.env.BEAGU_MEMBER_LOGIN_DATABASE_URL);
 let browser;
 try{
  browser=await chromium.launch({headless:true,...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});
  for(const width of [390,1440]){
   const contexts=await Promise.all([0,1,2].map(()=>browser.newContext({viewport:{width,height:940}})));
   const pages=await Promise.all(contexts.map(c=>c.newPage()));const errors=[],identities=[];
   for(const page of pages){
    page.on('pageerror',e=>errors.push(e.message));
    page.on('request',r=>assert.ok(!/M0-|[a-f0-9]{64}/.test(r.url()),'no credentials in URL'));
    page.on('response',async r=>{if(r.url().endsWith('/beagu-level-api')){const j=await r.json().catch(()=>({}));if(j.token)identities.push({memberId:j.memberId,level:j.level,kind:j.authKind});}});
    await page.addInitScript(()=>{try{localStorage.setItem('beagu_first_visit_tour_v1',JSON.stringify({done:true,reason:'fixture'}));}catch(e){}});await page.route('**/*',r=>r.request().url().startsWith(fixture.origin)?r.continue():r.abort());await page.goto(fixture.origin+'/member-card.html');
   }
   const login=async(page,code,level)=>{
    await page.locator('#beaguLevelState').click();await page.locator('#beaguParticipationCode').fill(code);await page.locator('#beaguParticipationSubmit').click();
    await page.waitForFunction(level=>document.getElementById('beaguParticipationOverlay').hidden&&document.getElementById('beaguLevelState').textContent.startsWith('Lv.'+level),level);
   };
   const logout=async page=>{await page.locator('#beaguLevelState').click();await page.locator('#beaguParticipationLogout').click();await page.waitForFunction(()=>!localStorage.getItem('beagu-level-session-v1')&&!localStorage.getItem('beagu-member-login-session-v2'));};
   const count=async()=>Number((await fixture.pool.query('select count(*) n from beagu_private.members_v1')).rows[0].n);
   // The common code now issues a personal Lv.1 code when the member server
   // is current. Blocking only issue_lv1 reproduces the graceful fallback
   // to a live shared session when that server half is still old.
   let blockIssue=false;
   await pages[2].route('**/functions/v1/beagu-member-v1',async route=>{
    let action='';try{action=route.request().postDataJSON()?.action||'';}catch(_){}
    if(blockIssue&&action==='issue_lv1')return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'ISSUE_UNAVAILABLE'})});
    return route.fallback();
   });
   const loginSharedIssued=async page=>{
    await page.locator('#beaguLevelState').click();await page.locator('#beaguParticipationCode').fill('SharedLv1Fixture');await page.locator('#beaguParticipationSubmit').click();
    const dialog=page.locator('.beagu-level1-issued');await dialog.waitFor({state:'visible'});
    await dialog.locator('.bl1-skip').click();
    const issuedCode=(await dialog.locator('.bl1-codebox code').innerText()).trim();
    assert.match(issuedCode,/^[A-HJ-NP-Z2-9]{10}$/);
    assert.match(await dialog.locator('h2').innerText(),/Lv\.1 회원번호가 발급됐어요/);
    await dialog.locator('.bl1-close').click();await dialog.waitFor({state:'detached'});
    await page.waitForFunction(()=>document.getElementById('beaguParticipationOverlay').hidden&&document.getElementById('beaguLevelState').textContent==='Lv.1'&&document.getElementById('beaguLevelState').dataset.authKind==='personal');
    return issuedCode;
   };
   const loginSharedFallback=async page=>{
    await page.locator('#beaguLevelState').click();await page.locator('#beaguParticipationCode').fill('SharedLv1Fixture');await page.locator('#beaguParticipationSubmit').click();
    await page.waitForFunction(()=>document.getElementById('beaguParticipationMessage').textContent.includes('적립코드로 들어왔어요')&&document.getElementById('beaguLevelState').textContent==='Lv.1'&&document.getElementById('beaguLevelState').dataset.authKind==='shared');
    await page.locator('[data-beagu-close]').click();
    await page.waitForFunction(()=>document.getElementById('beaguParticipationOverlay').hidden);
   };
   // v2.02.28n: Lv.0 회원번호는 새 생성기(#issueLv0Btn → issue_lv0)로 만들고, Lv.0 도 #memberCardApp 으로 열린다.
   const before=await count();await pages[0].locator('#issueLv0Btn').waitFor({state:'visible'});assert.equal(await count(),before);
   await pages[0].locator('#issueLv0Btn').click();await pages[0].locator('#memberCardApp').waitFor({state:'visible'});
   const code=(await pages[0].locator('#memberCardNumber').innerText()).trim();assert.match(code,/^[A-HJ-NP-Z2-9]{10}$/);
   await pages[0].waitForFunction(()=>document.getElementById('beaguLevelState').textContent==='Lv.0');
   assert.equal(await pages[0].evaluate(()=>localStorage.getItem('beagu-level-session-v1')),null);
   await pages[0].reload();await pages[0].locator('#memberCardApp').waitFor({state:'visible'});
   assert.equal((await pages[0].locator('#memberCardNumber').innerText()).trim(),code,'reload reuses the issued Lv.0 membership');
   assert.equal(await count(),before+1);
   await login(pages[1],code,0);await pages[1].locator('#memberCardApp').waitFor({state:'visible'});
   assert.equal((await pages[1].locator('#memberCardNumber').innerText()).trim(),code);assert.equal(await count(),before+1);
   for(const p of pages.slice(0,2)){assert.ok(await p.locator('#memberCardApp').isVisible(),'Lv0 personal login opens the member card app');assert.ok(await p.locator('#memberCardGuest').isHidden());assert.ok(await p.locator('#memberCardEmptyPreview').isHidden());}
   await logout(pages[1]);await login(pages[1],code,0);assert.equal(await count(),before+1);
   await pages[1].reload();await pages[1].locator('#memberCardApp').waitFor({state:'visible'});assert.equal((await pages[1].locator('#memberCardNumber').innerText()).trim(),code);
   await pages[2].locator('#beaguLevelState').click();await pages[2].locator('#beaguParticipationCode').fill('INVALID99X');await pages[2].locator('#beaguParticipationSubmit').click();
   await pages[2].waitForFunction(()=>document.getElementById('beaguParticipationMessage').textContent.includes('확인해 주세요'));
   assert.equal(await pages[2].evaluate(()=>localStorage.getItem('beagu-level-session-v1')),null);await pages[2].locator('[data-beagu-close]').click();
   const membersBeforeIssue=await count();
   const issuedCode=await loginSharedIssued(pages[2]);
   assert.equal(await count(),membersBeforeIssue+1,'common-code entry creates exactly one personal member');
   const issuedMemberId=(await fixture.pool.query('select member_id from beagu_private.member_short_codes_v2 where participation_code=$1',[issuedCode])).rows[0].member_id;
   await pages[2].locator('#memberCardApp').waitFor({state:'visible'});
   assert.equal((await pages[2].locator('#memberCardNumber').innerText()).trim(),issuedCode,'member card shows the issued personal code');
   await pages[2].locator('#beaguLevelState').click();assert.match(await pages[2].locator('#beaguParticipationTier').innerText(),/Lv\.1 회원번호/);
   await pages[2].locator('#beaguParticipationLogout').click();
   await pages[2].waitForFunction(()=>!localStorage.getItem('beagu-level-session-v1')&&!localStorage.getItem('beagu-member-login-session-v2'));
   await login(pages[2],issuedCode,1);assert.equal(identities.at(-1).memberId,issuedMemberId);assert.equal(identities.at(-1).kind,'personal');await logout(pages[2]);
   await login(pages[2],'K7M9Q2X4T8',1);const first=identities.at(-1);assert.equal(first.kind,'personal');await logout(pages[2]);
   await login(pages[2],'K7M9Q2X4T8',1);assert.equal(identities.at(-1).memberId,first.memberId);await logout(pages[2]);
   // With issuance unavailable, both routes must replace the fallback live
   // shared Lv.1 session with the same personal identity.
   blockIssue=true;
   const page=pages[2];
   const waitKind=authKind=>page.waitForFunction(kind=>document.getElementById('beaguLevelState').dataset.authKind===kind&&
    document.getElementById('beaguParticipationOverlay').hidden,authKind);
   for(const useCard of [false,true]){
    await loginSharedFallback(page);await waitKind('shared');
    await page.locator('#beaguLevelState').click();
    await page.locator('#beaguParticipationCode').waitFor({state:'visible'});
    if(useCard){
     assert.ok(await page.locator('#beaguParticipationCardButton').isVisible());
     const before=fixture.requests.filter(r=>r.action==='login').length;
     const png=await page.evaluate(async()=>{
      const image=await window.BeaguMemberCardImage({level:1,code:'K7M9Q2X4T8',medals:['test']});
      return Array.from(new Uint8Array(await image.arrayBuffer()));
     });
     await page.locator('#beaguParticipationCardUpload').setInputFiles({name:'member.png',mimeType:'image/png',buffer:Buffer.from(png)});
     await page.waitForFunction(()=>document.getElementById('beaguParticipationCode').value==='K7M9Q2X4T8',null,{timeout:8000});
     assert.equal(await page.locator('#beaguParticipationCode').getAttribute('type'),'password');
     assert.equal(fixture.requests.filter(r=>r.action==='login').length,before,'PNG selection never logs in automatically');
    }else await page.locator('#beaguParticipationCode').fill('K7M9Q2X4T8');
    await page.locator('#beaguParticipationSubmit').click();await waitKind('personal');
    assert.equal(identities.at(-1).memberId,first.memberId);
    await page.reload();await waitKind('personal');
    assert.equal(await page.locator('#beaguLevelState').textContent(),'Lv.1');
    await logout(page);
   }
   blockIssue=false;
   console.log('PASS personal login '+width+' common-code issuance, shared fallback to personal, code and member PNG, reload');
   await login(pages[2],'BG26-ABCDEF-GHJKLM',2);assert.equal(identities.at(-1).level,2);assert.match(await pages[2].locator('#beaguLevelState').textContent(),/^Lv\.2/);await logout(pages[2]);
   await login(pages[2],'ZZZZZZZZZ3',3);assert.ok(await pages[2].locator('#memberCardApp').isHidden(),'fixture Lv3 cannot activate existing protected services');await logout(pages[2]);
   // v2.02.29: .beagu-mc-card::after 장식 원(right:-70px, overflow:hidden 으로 잘림)이 scrollWidth 에 잡히므로
   // member-card-browser 와 같은 기준(카드 오른쪽 경계와 문서 가로 넘침)으로 확인한다.
   assert.ok(await pages[0].locator('#memberCardCapture').evaluate(e=>{const r=e.getBoundingClientRect();return r.right<=innerWidth+1&&r.left>=-1&&document.documentElement.scrollWidth<=innerWidth+2;}));
   assert.deepEqual(errors,[]);for(const c of contexts)await c.close();
   console.log('PASS member stage2 browser '+width+': real UI/API/PostgreSQL; 10-char code; separate devices; same member; logout/relogin; invalid/common-code-issued Lv1/shared fallback/Lv2/isolated Lv3; no level grant or URL leak');
  }
 }finally{await browser?.close();await fixture.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
