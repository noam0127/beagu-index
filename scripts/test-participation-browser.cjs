/* Desktop/mobile browser flow for the real public pages, with a
 * network-intercepted fake AUTH API. Never reads or writes actual codes. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {chromium}=require('playwright');
const origin='http://127.0.0.1:8124';
const endpoint='https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
const LV1='LV1TESTCODE12',LV2='BG26-ABCD-ABCD-ABCD-ABCD-ABCD';
const TOKEN1='a'.repeat(64),TOKEN2='b'.repeat(64);
const cors={
 'access-control-allow-origin':origin,
 'access-control-allow-methods':'POST, OPTIONS',
 'access-control-allow-headers':'content-type, x-beagu-session, apikey',
 'content-type':'application/json'
};
const fulfill=(route,status,data)=>route.fulfill({status,headers:cors,body:JSON.stringify(data)});
async function fixture(page,tracker){
 // All unhandled production calls are blocked before specific fixture routes.
 await page.route(url=>url.hostname.endsWith('.supabase.co')||url.hostname==='baeguindex.com'||url.hostname==='www.baeguindex.com',route=>route.abort());
 await page.route(endpoint,route=>{
  const req=route.request();
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  let body={};try{body=req.postDataJSON()}catch{}
  const tok=req.headers()['x-beagu-session']||'';
  if(body.action==='login'){
   if(body.code===LV1){tracker.accountLevel=0;tracker.level=1;tracker.token=TOKEN1;return fulfill(route,200,{token:TOKEN1,level:1,authKind:'personal',memberId:'01234567-89ab-cdef-0123-456789abcdef',provisional:false})}
   if(body.code===LV2){tracker.accountLevel=0;tracker.level=2;tracker.token=TOKEN2;return fulfill(route,200,{token:TOKEN2,level:2,authKind:'personal',memberId:'01234567-89ab-cdef-0123-456789abcdef',provisional:false})}
   return fulfill(route,401,{error:'INVALID_CODE'});
  }
  if(body.action==='verify'){
   if(tracker.verifyFailure)return fulfill(route,tracker.verifyFailure,{error:'AUTH_CHECK_UNAVAILABLE'});
   if(tok&&tok===tracker.token)return fulfill(route,200,{level:tracker.level,accountLevel:tracker.accountLevel||tracker.level,authKind:'personal',memberId:'01234567-89ab-cdef-0123-456789abcdef',provisional:false,expires_at:new Date(Date.now()+30*86400000).toISOString()});
   return fulfill(route,401,{error:'AUTH_REQUIRED'});
  }
  if(body.action==='claim_level2_welcome'){
   const first=body.welcomeVersion===1&&tok===TOKEN2&&tok===tracker.token&&tracker.level===2&&!tracker.welcomeClaimed;
   if(first)tracker.welcomeClaimed=true;
   tracker.welcomeClaims=(tracker.welcomeClaims||0)+1;
   return fulfill(route,200,{firstLevelUp:first});
  }
  if(body.action==='logout'){
   (tracker.logoutTokens??=[]).push(tok);
   // Revocation is scoped to the presented token, not the newly issued session.
   if(tok===tracker.token){tracker.token='';tracker.level=0;tracker.accountLevel=0;}
   return fulfill(route,200,{ok:true});
  }
  return fulfill(route,403,{error:'ACCESS_DENIED'});
 });
 const base=endpoint.replace('beagu-level-api','');
 // Keep the actual audience request offline and verify its projected result.
 await page.route(base+'beagu-notice-audience-v1',route=>{
  const req=route.request();if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  const tok=req.headers()['x-beagu-session']||'';
  assert.deepEqual(req.postDataJSON(),{action:'public_read'});
  const level=tok&&tok===tracker.token?tracker.level:0;
  if(tok&&tok!==tracker.token)return fulfill(route,401,{error:'AUTH_REQUIRED'});
  return fulfill(route,200,{level,notices:[{audience:'all',body:'공통 검증 공지'},{audience:String(level),body:'레벨 검증 공지'}]});
 });
 await page.route(base+'beagu-challenge-identity',route=>{
  const req=route.request();if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  const personal=tracker.level===2&&req.headers()['x-beagu-session']===TOKEN2;
  if(personal)assert.equal(Object.hasOwn(req.postDataJSON(),'visitor'),false,'Personal identity must come from server session');
  return fulfill(route,200,{participantNo:17,identityCode:'K7M9Q2X4T8',visitorId:'01234567-89ab-cdef-0123-456789abcdef',lv2Access:personal,personalCode:true});
 });
 await page.route(base+'beagu-referral-link-v1',route=>{
  const req=route.request();if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  const personal=tracker.level===2&&req.headers()['x-beagu-session']===TOKEN2;
  const count=tracker.referrals??1;
  if(personal){
   const body=req.postDataJSON();assert.equal(Object.hasOwn(body,'deviceSecret'),false,'Bound referral must be device-independent');
   assert.equal(body.visitor,'01234567-89ab-cdef-0123-456789abcdef');assert.equal(body.identityCode,'K7M9Q2X4T8');
   if(count<1)return fulfill(route,403,{error:'OWNERSHIP_VERIFICATION_FAILED'});
  }
  return fulfill(route,200,{link:'https://baeguindex.com/survey.html?ref='+'f'.repeat(64),shortLink:'https://baeguindex.com/r/#aB3_dE-9',level:personal?2:1,validReferrals:personal?count:0,provisional:personal});
 });
 await page.route('https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js',route=>route.fulfill({path:require.resolve('html2canvas/dist/html2canvas.min.js'),contentType:'application/javascript'}));
}
async function view(page,path){
 await page.goto(origin+'/'+path,{waitUntil:'domcontentloaded',timeout:22000});
 await page.locator('#beaguLevelState').waitFor({state:'visible',timeout:10000});
}
async function open(page){
 await page.locator('#beaguLevelState').click({timeout:8000});
 await page.locator('#beaguParticipationOverlay').waitFor({state:'visible'});
 assert.match(await page.locator('#beaguParticipationTitle').innerText(),/^회원번호(?: 입력| 인증 정보)?$/);
 const fit=await page.locator('.beagu-participation-dialog').boundingBox();
 const size=page.viewportSize();
 assert(fit&&fit.x>=-1&&fit.x+fit.width<=size.width+1,'Modal must fit mobile width');
 assert(fit.y>=-1&&fit.y+fit.height<=size.height+1,'Modal must fit viewport height');
}
async function headerState(page,level){
 assert.equal(await page.locator('.beagu-header-code').count(),0,'No duplicate header code form');
 // Observe both properties in the same DOM snapshot, not across an async recheck.
 await page.waitForFunction(n=>{const badge=document.getElementById('beaguLevelState');return badge?.dataset.level===String(n)&&badge.innerText===(n===0?'비회원':'Lv.'+n)||badge.innerText==='Lv.'+n+' 적립코드'||badge.innerText==='Lv.'+n+' 회원번호';},level);
 const badge=await page.locator('#beaguLevelState').boundingBox(),size=page.viewportSize();
 assert(badge&&badge.x>=0&&badge.x+badge.width<=size.width+1,'Level badge fits viewport');
}
async function ensureOpen(page){
 if(await page.locator('#beaguParticipationOverlay').isHidden())await open(page);
 await page.locator('#beaguParticipationCode').waitFor({state:'visible'});
 assert.equal(await page.locator('#beaguParticipationCode:visible').count(),1);
}
async function login(page,code,expected,expectWelcome=false){
 await ensureOpen(page);
 await page.locator('#beaguParticipationCode').fill(code);
 const claimResponse=expected===2?page.waitForResponse(r=>r.url()===endpoint&&r.request().method()==='POST'&&r.request().postDataJSON()?.action==='claim_level2_welcome'):null;
 await page.locator('#beaguParticipationSubmit').click();
 if(claimResponse){const response=await claimResponse;assert.equal((await response.json()).firstLevelUp,expectWelcome,'Actual claim response matches first/repeat visit');}
 await page.locator('#beaguParticipationOverlay').waitFor({state:'hidden'});
 await headerState(page,expected);
 if(expectWelcome){
  const welcome=page.locator('dialog.beagu-level2-welcome');await welcome.waitFor({state:'visible'});
  await welcome.locator('.bl2-guide').waitFor({state:'visible'});
  const labels=await welcome.locator('li strong').allTextContents();assert.equal(labels.length,5);assert.equal(labels.at(-1),'학교에 좋아요 누르기');assert(!labels.includes('학교 비교'));
  assert.match(await welcome.innerText(),/학교 MBTI/);
  const box=await welcome.boundingBox(),viewport=page.viewportSize();assert.ok(box&&box.x>=-1&&box.x+box.width<=viewport.width+1&&box.y>=-1&&box.y+box.height<=viewport.height+1);
  await welcome.locator('.bl2-continue').click();await welcome.waitFor({state:'detached'});
 }
}
async function resultSave(page,compact){
 await page.addScriptTag({url:origin+'/js/arcade-result-share-v1.js'});
 await page.evaluate(compact=>{
  const canvas=document.createElement('canvas');canvas.width=320;canvas.height=200;
  canvas.getContext('2d').fillRect(0,0,320,200);
  const host=document.createElement('div');host.id='result-save-fixture';host.style.cssText='position:fixed;inset:0;z-index:9999;background:#183751;color:white;';document.body.append(host);
  window.BeaguArcadeResult.create(host,canvas,{compact}).show({game:'테스트',title:'게임 결과',detail:'',metrics:['점수 2500']});
 },compact);
 const button=page.locator('#result-save-fixture .arcade-result-save');await button.waitFor({state:'visible'});
 assert.equal(await button.innerText(),'💾 게임결과 저장');
 await page.waitForFunction(()=>!document.querySelector('#result-save-fixture .arcade-result-save').disabled);
 assert.equal(await page.locator('#result-save-fixture .arcade-result-copy,#result-save-fixture .arcade-result-download').count(),0);
 const [download]=await Promise.all([page.waitForEvent('download'),button.click()]);
 assert.equal(download.suggestedFilename(),'baegu-game-result.png');
 const bytes=await fs.readFile(await download.path());
 assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 await page.locator('#result-save-fixture').evaluate(n=>n.remove());
}
async function hiddenCards(page){
 for(const card of await page.locator('#lv1QuickAuth,#loginPanel,#compareLv1AuthPanel,#challengeAccessPanel,#lv2UpgradeCard,#compareLv2Upgrade,#playLv2Upgrade').all())assert.equal(await card.isVisible(),false,'Retired body code card must be hidden');
}
async function transientRecovery(page,tracker,level){
 for(const [route,selector] of [['search-lv1.html','#loginPanel'],['statistics.html','#compareLv1AuthPanel'],['challenge.html','#challengeAccessPanel']]){
  tracker.verifyFailure=503;
  await view(page,route);
  const card=page.locator(selector);
  await card.waitFor({state:'visible'});
  await card.getByRole('button',{name:'인증 다시 확인',exact:true}).waitFor({state:'visible'});
  assert.equal(await card.getAttribute('data-beagu-auth-recovery'),'true');
  assert.equal(await card.locator('form').isVisible(),false,'Recovery exposes the retry, not retired sign-in forms');
  assert.equal(await page.evaluate(()=>localStorage.getItem('beagu-level-session-v1')),tracker.token,'Temporary failure preserves the existing synthetic session');
  tracker.verifyFailure=0;
  await card.getByRole('button',{name:'인증 다시 확인',exact:true}).click();
  await headerState(page,level);
  await card.waitFor({state:'hidden'});
 }
 tracker.verifyFailure=503;
 await page.locator('#beaguLevelState').click();
 const retry=page.locator('#beaguParticipationRetry');
 await retry.waitFor({state:'visible'});
 assert.equal(await page.locator('#beaguParticipationForm').isVisible(),false);
 tracker.verifyFailure=0;await retry.evaluate(e=>e.click());
 await headerState(page,level);await retry.waitFor({state:'hidden'});
 await page.locator('[data-beagu-close]').click();
 await page.locator('#beaguParticipationOverlay').waitFor({state:'hidden'});
}
async function referralRecovery(page){
 const checkin=endpoint.replace('beagu-level-api','beagu-referral-checkin-v1');
 const proof='BR1.'+'f'.repeat(64)+'.cccccccc-cccc-4ccc-8ccc-cccccccccccc.1700000000.'+'e'.repeat(64);
 const expected=new URL('https://docs.google.com/forms/d/e/1FAIpQLSf3fY3b4amMyIpBLpU4tK69Bf3ZNVQ2r7eH2vBUUn0gxz7lYQ/viewform');
 expected.searchParams.set('usp','pp_url');expected.searchParams.set('entry.2096012680',proof);
 let active;
 await page.route(checkin,route=>{
  const req=route.request();if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
  const body=req.postDataJSON();
  if(body.action==='handoff'){assert.equal(body.proof,proof);return fulfill(route,200,{ok:true});}
  assert.equal(body.action,'checkin');assert.equal(body.ref,active.ref);
  active.calls.push(body);
  if(active.calls.length===1){active.held=route;return;}
  assert.equal(active.calls.length,2,'Only an explicit retry starts another check-in');
  assert.equal(body.respondent,active.calls[0].respondent,'Retry preserves the same visitor');
  return fulfill(route,200,{proof});
 });
 // Intercept the destination document too: no Google Form is opened or submitted.
 await page.route(url=>url.hostname==='docs.google.com',route=>{
  if(!route.request().isNavigationRequest())return route.abort();
  assert.equal(route.request().method(),'GET');
  assert.equal(route.request().url(),expected.toString());
  return route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Local referral fixture</title><p id="referralFormFixture">Signed referral handoff received by the local fixture.</p>'});
 });
 for(const [path,ref,statusSelector] of [
  ['r/#aB3_dE-9','aB3_dE-9','#referralSubmitFeedback'],
  ['survey.html?ref='+'f'.repeat(64),'f'.repeat(64),'#referralNotice']
 ]){
  active={ref,calls:[],held:null};
  const started=page.waitForRequest(req=>req.url()===checkin&&req.method()==='POST'&&req.postDataJSON()?.action==='checkin');
  await page.goto(origin+'/'+path,{waitUntil:'domcontentloaded',timeout:22000});await started;
  const status=page.locator(statusSelector),retry=page.locator('#referralRetry');
  await status.waitFor({state:'visible'});
  assert.match(await status.innerText(),/추천 설문으로 연결하고 있어요/);
  assert.equal(await page.locator('body').isVisible(),true,'Pending referral must not blank the page');
  assert.equal(await retry.isHidden(),true);
  assert.ok(active.held,'First check-in remains pending while the message is visible');
  await fulfill(active.held,503,{error:'CHECKIN_UNAVAILABLE'});
  await retry.waitFor({state:'visible'});
  assert.match(await status.innerText(),/다시 확인/);
  await retry.scrollIntoViewIfNeeded();
  const box=await retry.boundingBox(),size=page.viewportSize();
  assert(box&&box.width>0&&box.height>=40&&box.x>=-1&&box.x+box.width<=size.width+1&&box.y>=-1&&box.y+box.height<=size.height+1,'Referral retry fits the desktop/mobile viewport');
  await Promise.all([page.waitForURL(url=>url.hostname==='docs.google.com',{waitUntil:'domcontentloaded'}),retry.click()]);
  await page.locator('#referralFormFixture').waitFor({state:'visible'});
  assert.equal(page.url(),expected.toString());
  assert.equal(active.calls.length,2);
 }
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 await fs.mkdir('artifacts/participation-auth',{recursive:true});
 try{
  for(const cfg of [
   {name:'desktop',width:1365,height:900,mobile:false},
   {name:'mobile',width:390,height:844,mobile:true}
  ]){
   const ctx=await browser.newContext({
    viewport:{width:cfg.width,height:cfg.height},isMobile:cfg.mobile,
    deviceScaleFactor:1,hasTouch:cfg.mobile,serviceWorkers:'block'
   });
   const page=await ctx.newPage();
   // Keep this browser E2E fully offline with respect to real account Auth.
   // Only a local mock client is needed to render the Lv2 dialog; no signup is sent.
   await page.addInitScript(()=>{
    window.supabase={createClient:()=>({auth:{
      getSession:async()=>({data:{session:null},error:null}),
      getUser:async()=>({data:{user:null},error:null}),
      onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})
    }})};
    // v2.02.40 첫 방문 둘러보기: 자동 노출을 닫힌 상태로 두고 참여 인증 화면만 검증한다.
    try{localStorage.setItem('beagu_first_visit_tour_v1',JSON.stringify({done:true,reason:'fixture'}));}catch(e){}
   });
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   const tracker={level:0,token:''};
   await fixture(page,tracker);
   await view(page,'home.html');await headerState(page,0);
   // The survey overview now has a permanent public research section.
   await page.goto(origin+'/research.html',{waitUntil:'domcontentloaded'});
   const q50=page.locator('#q50-2026-11-27');
   await q50.waitFor({state:'visible'});
   assert.equal(await q50.locator('li').count(),11);
   assert.match(await q50.innerText(),/유효 응답 785건/);
   assert.match(await q50.innerText(),/전체 교원의 의견을 대표하지 않습니다/);
   await view(page,'home.html');await headerState(page,0);
   const minimal=await page.locator('body.beagu-minimal-home').count()>0;
   if(minimal){
    assert.equal(await page.locator('.minimal-notice-toggle,#beagu2026Ranking,[data-stat]').count(),0);
    await view(page,'search.html');await headerState(page,0);
    if(await page.locator('#beaguRegionPersonalFeed').count()){
     // v2.02.26 — 지역검색 첫 화면 최하단에도 공지사항을 둔다(#107·백로그 38). 옛 순위 목록은 그대로 없다.
     assert.equal(await page.locator('#beaguRegionInterest').count(),0,'old ranking intentionally removed');
     assert.equal(await page.locator('.beagu-home-notice[data-notice-state]').count(),1,'regional notice restored at the first-screen bottom');
     const homeSource=await fs.readFile('home.html','utf8');
     await view(page,homeSource.includes('id="beaguHomeNoticeBody"')?'home.html':'search.html');await headerState(page,0);
    }
   }
   const notice=page.locator('.beagu-home-notice[data-notice-state]');
   await notice.waitFor({state:'visible'});
   assert.equal(await notice.locator('.minimal-notice-toggle').count(),0,'notice must not require expansion');
   assert.equal(await notice.locator('h2').innerText(),'공지사항');
   await page.waitForFunction(()=>{const n=document.querySelector('.beagu-home-notice[data-notice-state]');return n&&n.dataset.noticeState==='published'&&n.querySelector('#beaguHomeNoticeBody')?.textContent==='공통 검증 공지'&&n.querySelector('#beaguTierNoticeBody')?.textContent==='레벨 검증 공지';});
   assert.equal(await notice.locator('#beaguHomeNoticeBody').isVisible(),true,'common notice is visible');
   assert.equal(await notice.locator('#beaguTierNotice').getAttribute('data-level'),'0','actual audience is Lv0');
   assert.equal(await notice.locator('#beaguTierNotice:not([hidden])[data-level]:not([data-level="0"])').count(),0,'Lv0 must not see another tier notice');
   if(minimal){await view(page,'home.html');await headerState(page,0);}else{const rankNotice=page.locator('#beagu2026Ranking .beagu-survey-fold');await rankNotice.waitFor({state:'attached'});assert.equal(await rankNotice.getAttribute('open'),null);}
   await ensureOpen(page);await page.locator('#beaguParticipationCode').fill('INVALIDCODE12');
   await page.locator('#beaguParticipationSubmit').click();
   await page.waitForFunction(()=>document.querySelector('#beaguParticipationMessage')?.textContent.includes('회원번호를 확인해'));
   await headerState(page,0);
   await login(page,LV1,1);
   for(const route of ['search-lv1.html','statistics.html','games.html','challenge.html']){
    await view(page,route);await headerState(page,1);await hiddenCards(page);
   }
   await transientRecovery(page,tracker,1);
   await ensureOpen(page);await page.locator('#beaguParticipationCode').fill(LV1);
   await page.locator('#beaguParticipationSubmit').click();
   await page.waitForFunction(()=>document.querySelector('#beaguParticipationMessage')?.textContent.includes('기존 Lv.1 인증은 유지'));
   await headerState(page,1);
   await login(page,LV2,2,true);
   assert.equal(tracker.welcomeClaims,1);
   assert.ok(tracker.logoutTokens?.includes(TOKEN1),'Upgrade revokes the old token');
   assert.equal(tracker.token,TOKEN2,'Old-token logout must preserve the new session');
   for(const route of ['home.html','search-lv1.html','statistics.html','games.html','challenge.html']){
    await view(page,route);await headerState(page,2);await hiddenCards(page);
   }
   assert.equal(await page.locator('#challengeMemberOverlay').count(),0);
   await view(page,'challenge.html');await headerState(page,2);
   await open(page);
   assert.equal(await page.locator('#beaguParticipationDetail').isVisible(),true);
   assert.equal(await page.locator('#beaguParticipationForm').isHidden(),true);
   await page.screenshot({path:'artifacts/participation-auth/'+cfg.name+'-lv2.png',fullPage:false});
   await page.keyboard.press('Escape');
   // v2.01.59: 회원증(회원번호 카드)은 member-card.html로 분리 — 챌린지에는 회원증 배너만 남는다.
   assert.equal(await page.locator('#goMemberCard').isVisible(),true,'member card banner links to member-card.html');
   assert.equal(await page.locator('#goMemberCard').getAttribute('href'),'member-card.html');
   await page.getByText('레벨별 혜택',{exact:true}).click();
   assert.doesNotMatch(await page.locator('#togetherBenefitsList').innerText(),/좋아요 누르기/);
   assert.equal(await page.locator('#level3-account').count(),0);
   assert.equal(await page.locator('#beaguAccountEntry').count(),0);
   assert.equal(await page.locator('#certificate').getAttribute('data-level'),'2');
   assert.equal(await page.locator('#certificateLevelBanner').innerText(),'Lv.2 챌린지 달성');
   assert.equal(await page.locator('#togetherBenefitsTitle').innerText(),'Lv.2 전용 혜택');
   assert.deepEqual(await page.locator('#togetherBenefitsList li').allTextContents(),['확장 학교 상세자료 열람','최신 조사자료 열람','행정동 공동주택 평균 공시가격 열람']);
   assert.equal(await page.locator('#challengeIdentityPanel').isHidden(),true);
   assert(!((await page.locator('#certificate').innerText()).includes(LV2)));
   assert.equal(await page.locator('#challengeReferralPanel').getAttribute('data-html2canvas-ignore'),'true');
   assert.equal(tracker.accountLevel,0);
   await page.waitForFunction(()=>document.querySelector('#certificateColleagueTitle')?.textContent==='첫 인연');
   assert.equal(await page.locator('#certificateColleagueCount').innerText(),'1명');
   assert.equal(await page.locator('#certificateMilestoneTitle .clean-ordinal-medal').count(),1);
   const starPath=await page.locator('#certificateColleagueIconPath').getAttribute('d');
   assert.ok(starPath&&starPath.startsWith('M'));
   tracker.referrals=200;
   await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
   await page.waitForFunction(()=>document.querySelector('#certificateColleagueTitle')?.textContent==='감사와 존경');
   assert.equal(await page.locator('#certificateColleagueCount').innerText(),'200명');
   assert.notEqual(await page.locator('#certificateColleagueIconPath').getAttribute('d'),starPath);
   const ordinal=await page.locator('#participantNo').boundingBox(),colleagues=await page.locator('#certificateColleagueCount').boundingBox();
   assert.ok(ordinal&&colleagues&&ordinal.x<colleagues.x,'Ordinal appears before colleagues');
   const certText=await page.locator('#certificate').innerText();
   for(const secret of [LV2,'K7M9Q2X4T8',TOKEN2,'https://baeguindex.com/survey.html?ref='])assert.ok(!certText.includes(secret));
   await page.waitForFunction(()=>!document.querySelector('#capture')?.disabled,{},{timeout:45000});
   await page.locator('#certificate').screenshot({path:'artifacts/participation-auth/'+cfg.name+'-certificate-200.png'});
   const [certificateDownload]=await Promise.all([page.waitForEvent('download'),page.locator('#capture').click()]);
   const certificateBytes=await fs.readFile(await certificateDownload.path());
   assert.equal(certificateBytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
   await fs.writeFile('artifacts/participation-auth/'+cfg.name+'-certificate-download-200.png',certificateBytes);
   tracker.referrals=0;
   await view(page,'challenge.html');await headerState(page,2);
   await page.waitForFunction(()=>document.querySelector('#challengeReferralStatus')?.textContent.includes('소유자를 확인하지 못했습니다'));
   assert.equal(await page.locator('#challengeReferralCount').innerText(),'확인 중');
   assert.equal(await page.locator('#capture').isDisabled(),true,'Revoked referral cannot produce a personal certificate');
   assert.equal(await page.locator('#certificateColleagues').isHidden(),true);
   assert.equal(await page.locator('#certificateThanks').isHidden(),true);
   assert.equal(await page.locator('#certificateColleagueIconPath').getAttribute('d'),'');
   assert.equal(await page.locator('#goMemberCard').isVisible(),true,'member card banner remains after referral revoke');
   await open(page);
   await page.locator('#beaguParticipationLogout').click();
   await headerState(page,0);await hiddenCards(page);
   assert.equal(await page.evaluate(()=>sessionStorage.getItem('beagu-login-code-mask-v1')),null);
   assert.equal(await page.evaluate(()=>localStorage.getItem('beagu-level-session-v1')),null);
   await page.waitForFunction(()=>!document.querySelector('#challengeLoginCode')?.textContent);
   for(const route of ['search.html','statistics.html','games.html','challenge.html']){
    await view(page,route);await headerState(page,0);await hiddenCards(page);
    const overlay=page.locator('#beaguParticipationOverlay');
    if(route==='challenge.html'){
     await page.locator('#challengePublicPreview').waitFor({state:'visible'});
     assert.equal(await overlay.isHidden(),true,'Lv0 welcome is not covered by an automatic modal');
     assert.equal(await page.locator('#certificate').isHidden(),true);
     await page.locator('#challengePublicAuth').click();
     await overlay.waitFor({state:'visible'});
     await page.locator('#beaguParticipationCode').waitFor({state:'visible'});
     await page.keyboard.press('Escape');
     await overlay.waitFor({state:'hidden'});
    }else assert.equal(await overlay.isHidden(),true);
   }
   await page.screenshot({path:'artifacts/participation-auth/'+cfg.name+'-lv0.png',fullPage:false});
   await login(page,LV2,2);
   await page.waitForFunction(()=>!document.querySelector('dialog.beagu-level2-welcome'));
   assert.equal(tracker.welcomeClaims,2,'Reauthentication requests a claim but never repeats the grant');
   await open(page);await page.keyboard.press('Escape');
   assert.equal(await page.locator('#beaguParticipationOverlay').isHidden(),true);
   await resultSave(page,false);await resultSave(page,true);
   await referralRecovery(page);
   const authErrors=errors.filter(e=>e.includes('beagu-participation-auth-v2'));
   assert.deepEqual(authErrors,[],'No shared UI exceptions');
   await ctx.close();
  }
  console.log('PASS: desktop/mobile Lv0 rejection, Lv1/Lv2 auth, no retired Lv3 entry, server-proven personal-code card, private PNG, always-visible notice, persistence, revoke and visible referral retry with mocked signed handoff');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
