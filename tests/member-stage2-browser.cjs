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
    await page.route('**/*',r=>r.request().url().startsWith(fixture.origin)?r.continue():r.abort());await page.goto(fixture.origin+'/challenge.html');
   }
   const login=async(page,code,level)=>{
    await page.locator('#beaguLevelState').click();await page.locator('#beaguParticipationCode').fill(code);await page.locator('#beaguParticipationSubmit').click();
    await page.waitForFunction(level=>document.getElementById('beaguParticipationOverlay').hidden&&document.getElementById('beaguLevelState').textContent==='Lv.'+level,level);
   };
   const logout=async page=>{await page.locator('#beaguLevelState').click();await page.locator('#beaguParticipationLogout').click();await page.waitForFunction(()=>!localStorage.getItem('beagu-level-session-v1')&&!localStorage.getItem('beagu-member-login-session-v2'));};
   const count=async()=>Number((await fixture.pool.query('select count(*) n from beagu_private.members_v1')).rows[0].n);
   const before=await count();await pages[0].waitForFunction(()=>!document.getElementById('createMemberCode').disabled);assert.equal(await count(),before);
   await pages[0].locator('#createMemberCode').click();await pages[0].locator('#lv0MemberCard').waitFor({state:'visible'});
   const code=await pages[0].locator('#lv0MemberCode').innerText();assert.match(code,/^[A-HJ-NP-Z2-9]{10}$/);
   await pages[0].waitForFunction(()=>document.getElementById('beaguLevelState').textContent==='Lv.0');
   assert.equal(await pages[0].evaluate(()=>localStorage.getItem('beagu-level-session-v1')),null);
   await pages[0].reload();await pages[0].locator('#lv0MemberCard').waitFor({state:'visible'});
   assert.equal(await pages[0].locator('#lv0MemberCode').innerText(),code,'initial creation capability survives reload without issuing again');
   assert.equal(await count(),before+1);
   await login(pages[1],code,0);await pages[1].locator('#lv0MemberCard').waitFor({state:'visible'});
   assert.equal(await pages[1].locator('#lv0MemberCode').innerText(),code);assert.equal(await count(),before+1);
   for(const p of pages.slice(0,2)){assert.ok(await p.locator('#challengeProtected').isHidden());assert.ok(await p.locator('#createMemberCode').isHidden());}
   await logout(pages[1]);await login(pages[1],code,0);assert.equal(await count(),before+1);
   await pages[1].reload();await pages[1].locator('#lv0MemberCard').waitFor({state:'visible'});assert.equal(await pages[1].locator('#lv0MemberCode').innerText(),code);
   await pages[2].locator('#beaguLevelState').click();await pages[2].locator('#beaguParticipationCode').fill('INVALID99X');await pages[2].locator('#beaguParticipationSubmit').click();
   await pages[2].waitForFunction(()=>document.getElementById('beaguParticipationMessage').textContent.includes('확인해 주세요'));
   assert.equal(await pages[2].evaluate(()=>localStorage.getItem('beagu-level-session-v1')),null);await pages[2].locator('[data-beagu-close]').click();
   await login(pages[2],'SharedLv1Fixture',1);await pages[2].locator('#beaguLevelState').click();assert.match(await pages[2].locator('#beaguParticipationTier').innerText(),/공통 참여코드/);
   assert.equal(identities.at(-1).memberId,null);assert.ok(await pages[2].locator('#lv0MemberCard').isHidden());await pages[2].locator('#beaguParticipationLogout').click();
   await login(pages[2],'K7M9Q2X4T8',1);const first=identities.at(-1);assert.equal(first.kind,'personal');await logout(pages[2]);
   await login(pages[2],'K7M9Q2X4T8',1);assert.equal(identities.at(-1).memberId,first.memberId);await logout(pages[2]);
   // Both routes must replace a live shared Lv.1 session with the same personal identity.
   const page=pages[2];
   const waitKind=authKind=>page.waitForFunction(kind=>document.getElementById('beaguLevelState').dataset.authKind===kind&&
    document.getElementById('beaguParticipationOverlay').hidden,authKind);
   for(const useCard of [false,true]){
    await login(page,'SharedLv1Fixture',1);await waitKind('shared');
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
   console.log('PASS personal login '+width+' shared to personal, code and member PNG, reload');
   await login(pages[2],'BG26-ABCDEF-GHJKLM',2);assert.equal(identities.at(-1).level,2);assert.ok(await pages[2].locator('#challengeProtected').isVisible());await logout(pages[2]);
   await login(pages[2],'ZZZZZZZZZ3',3);assert.ok(await pages[2].locator('#challengeProtected').isHidden(),'fixture Lv3 cannot activate existing protected services');await logout(pages[2]);
   assert.ok(await pages[0].locator('#memberEnrollment').evaluate(e=>e.scrollWidth<=e.clientWidth+2&&e.getBoundingClientRect().right<=innerWidth+1));
   assert.deepEqual(errors,[]);for(const c of contexts)await c.close();
   console.log('PASS member stage2 browser '+width+': real UI/API/PostgreSQL; 10-char code; separate devices; same member; logout/relogin; invalid/shared/Lv1/Lv2/isolated Lv3; no level grant or URL leak');
  }
 }finally{await browser?.close();await fixture.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
