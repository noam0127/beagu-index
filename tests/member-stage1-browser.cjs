'use strict';
/* v2.02.28n(로컬 배치 13차) 현행화 — v2.02.28m 에서 Turnstile 「회원번호 만들기」(#createMemberCode) 가 없어지고
 * 회원증 3번 단계의 「회원번호 즉시 만들기 (Lv.0)」(#issueLv0Btn → beagu-level-api issue_lv0 → beagu_member_issue_lv0_v1)로
 * 바뀌었다. Lv.0 회원증도 #memberCardApp 으로 열리고(구독 등 개인화 가능), 회원증이 없을 때만
 * 빈 회원증 미리보기(#memberCardEmptyPreview)와 「회원증 만들기」(#memberCardGuest)가 보인다.
 * 격리 픽스처(member-stage2-preview)가 운영 RPC·Edge 핸들러를 그대로 호출한다.
 */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const {startPreview}=require('./helpers/member-stage2-preview.cjs');
(async()=>{
 const fixture=await startPreview(process.env.BEAGU_MEMBER_TEST_DATABASE_URL);
 const browser=await chromium.launch({headless:true,...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});
 try{
  for(const width of [390,1440]){
   const context=await browser.newContext({viewport:{width,height:940},isMobile:width===390,hasTouch:width===390,acceptDownloads:true});
   const page=await context.newPage();const errors=[];let leaked=false;
   page.on('pageerror',error=>errors.push(error.message));
   page.on('console',msg=>{if(/M0-[A-F0-9]{32}|[a-f0-9]{64}/.test(msg.text()))leaked=true;});
   page.on('request',req=>{if(/M0-|beagu-member-card-credential/.test(req.url()))leaked=true;});
   await page.route('**/*',route=>route.request().url().startsWith(fixture.origin)?route.continue():route.abort());
   await page.addInitScript(()=>{
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.fixtureCopied=value;}}});
    // v2.02.40 첫 방문 둘러보기: 자동 노출을 닫힌 상태로 두고 회원증 화면만 검증한다.
    try{localStorage.setItem('beagu_first_visit_tour_v1',JSON.stringify({done:true,reason:'fixture'}));}catch(e){}
   });
   const count=async()=>Number((await fixture.pool.query('select count(*) n from beagu_private.members_v1')).rows[0].n);
   const issueCalls=()=>fixture.requests.filter(r=>r.action==='issue_lv0').length;
   const issueBase=issueCalls(); // 한 fixture 를 너비(390→1440)마다 함께 쓰므로 이전 반복의 발급 호출은 빼고 센다
   const before=await count();
   await page.goto(fixture.origin+'/member-card.html');
   // 비회원: 빈 회원증 미리보기 + 「회원증 만들기」 3단계(새 Lv.0 생성기)가 보이고 실제 회원증 앱은 숨겨진다.
   await page.locator('#memberCardGuest').waitFor({state:'visible'});
   await page.locator('#memberCardEmptyPreview').waitFor({state:'visible'});
   assert.ok(await page.locator('#memberCardApp').isHidden(),'guest has no member card app');
   assert.equal(await page.locator('#createMemberCode').count(),0,'old Turnstile create button is removed');
   await page.locator('#issueLv0Btn').waitFor({state:'visible'});
   assert.equal(await page.locator('#issueLv0Btn').isDisabled(),false,'Lv.0 generator is enabled for guests');
   assert.equal(issueCalls()-issueBase,0,'visit must not issue');
   assert.equal(await count(),before,'visit must not create a member');
   // 한 번 누르면 Lv.0 회원번호가 발급되고 회원증이 열린다.
   await page.locator('#issueLv0Btn').click();
   await page.locator('#memberCardApp').waitFor({state:'visible'});
   assert.equal(issueCalls()-issueBase,1,'one issue_lv0 call');
   assert.equal(await count(),before+1,'one Lv.0 member created');
   await page.locator('#memberCardGuest').waitFor({state:'hidden'});
   assert.ok(await page.locator('#memberCardEmptyPreview').isHidden(),'empty preview hides once the member card is open');
   const code=(await page.locator('#memberCardNumber').innerText()).trim();
   assert.match(code,/^[A-HJ-NP-Z2-9]{10}$/);
   assert.equal(await page.locator('#memberCardLevelTag').innerText(),'Lv.0');
   const stored=await page.evaluate(()=>({member:localStorage.getItem('beagu-member-login-session-v2'),level:localStorage.getItem('beagu-level-session-v1')}));
   assert.match(stored.member||'',/^[a-f0-9]{64}$/,'Lv.0 session stored in beagu-member-login-session-v2');
   assert.equal(stored.level,null,'Lv.0 does not use the verified Lv.1+ session key');
   assert.ok(await page.evaluate(()=>!Object.values(localStorage).some(value=>/^M0-/.test(value))),'no legacy M0- credential stored');
   await page.waitForFunction(()=>document.getElementById('beaguLevelState').textContent==='Lv.0');
   // 회원번호 복사(카드 안 인라인 버튼)·PNG 저장
   await page.locator('#copyMemberNumberInline').click();
   await page.waitForFunction(()=>window.fixtureCopied&&window.fixtureCopied.length>0);
   assert.equal(await page.evaluate(()=>window.fixtureCopied),code);
   const downloaded=page.waitForEvent('download');await page.locator('#saveMemberCardPNG').click();const download=await downloaded;
   const png=fs.readFileSync(await download.path());assert.ok(png.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')));assert.equal(png.readUInt32BE(16),1200);
   assert.equal(download.suggestedFilename(),'배구지수-회원증.png');await download.delete();
   // 새로고침해도 같은 회원증(다시 발급하지 않는다)
   await page.reload();await page.locator('#memberCardApp').waitFor({state:'visible'});
   assert.equal((await page.locator('#memberCardNumber').innerText()).trim(),code,'reload reuses same membership');
   assert.equal(issueCalls()-issueBase,1,'reload must not issue again');
   assert.equal(await count(),before+1);
   assert.ok(await page.locator('#memberCardEmptyPreview').isHidden());
   // 로그아웃하면 다시 비회원 화면(빈 회원증 미리보기 + 회원증 만들기)으로 돌아간다.
   await page.locator('#memberCardAuthPanel summary').click();
   await page.locator('#memberCardLogoutBtn').click();
   await page.locator('#memberCardGuest').waitFor({state:'visible'});
   await page.locator('#memberCardEmptyPreview').waitFor({state:'visible'});
   assert.ok(await page.locator('#memberCardApp').isHidden());
   assert.equal(await count(),before+1,'logout does not create another membership');
   if(process.env.BEAGU_MEMBER_SCREENSHOTS){
    fs.mkdirSync(process.env.BEAGU_MEMBER_SCREENSHOTS,{recursive:true});
    await page.screenshot({path:path.join(process.env.BEAGU_MEMBER_SCREENSHOTS,'member-guest-'+width+'.png'),fullPage:true});
   }
   assert.equal(leaked,false);assert.deepEqual(errors,[]);
   await context.close();
   console.log('PASS member stage1 browser '+width+': guest empty preview + Lv.0 generator(issue_lv0), member card app opens at Lv.0, reload, copy/PNG, logout returns to guest');
  }
 }finally{await browser.close();await fixture.close();}
})().catch(error=>{console.error(error.stack||error.message);process.exitCode=1;});
