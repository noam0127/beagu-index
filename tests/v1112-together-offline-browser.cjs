'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require('playwright');
const origin='http://127.0.0.1:8124';
const publicLink='https://baeguindex.com/r/#AbCd1234';
const fullLink='https://baeguindex.com/survey.html?ref='+'c'.repeat(64);
const ownerVisitor='aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', otherVisitor='bbbbbbbb-cccc-4ddd-8eee-ffffffffffff';
const code='K7M9Q2X4T8', common='FIXTURE01', token1='a'.repeat(64),token2='b'.repeat(64);
const school={school_id:'1234567',school_name:'검증초등학교',sido:'부산',sido_standard:'부산',support_office:'동래',address:'검증 주소',establishment:'공립',status:'운영',housing_price_won:123456789,student_count:123};
const renderer=require.resolve('html2canvas/dist/html2canvas.min.js');
const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET, POST, OPTIONS','access-control-allow-headers':'*','content-type':'application/json'};
function fixtureClient(school){
 const from=name=>{
  let proxy;
  const result=()=>({data:name==='schools'?[school]:[],count:name==='schools'?1:0,error:null});
  proxy=new Proxy({}, {get(_,k){
   if(k==='then')return (resolve,reject)=>Promise.resolve(result()).then(resolve,reject);
   if(k==='maybeSingle'||k==='single')return async()=>({data:school,error:null});
   return ()=>proxy;
  }});
  return proxy;
 };
 const auth={getSession:async()=>({data:{session:null},error:null}),getUser:async()=>({data:{user:null},error:null}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})};
 window.supabase={createClient:()=>({from,auth,rpc:async name=>({data:name==='beagu_get_challenge_progress'?800:[],error:null}),functions:{invoke:async()=>({data:{today:1,month:1,total:1,rising:[]},error:null})}})};
}
async function routes(page,tracker){
 await page.addInitScript(fixtureClient,{...school,housing_price_won:undefined});
 // Model an existing registered device; shared login plus UUID alone is insufficient.
 await page.addInitScript(visitor=>{
  localStorage.setItem('beagu-visitor-v1',visitor);
  localStorage.setItem('beagu-referral-device-secret-v1','e'.repeat(64));
  // v2.02.40 첫 방문 둘러보기: 자동 노출을 닫힌 상태로 두고 함께하기 화면만 검증한다.
  try{localStorage.setItem('beagu_first_visit_tour_v1',JSON.stringify({done:true,reason:'fixture'}));}catch(e){}
 },tracker.crossDevice?otherVisitor:ownerVisitor);
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.origin===origin){
   if(u.pathname==='/data/public-compare-school-directory-v1.json')return route.fulfill({status:404,body:'fixture DB fallback'});
   return route.continue();
  }
  if(u.protocol==='data:'||u.protocol==='blob:')return route.continue();
  if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('html2canvas'))return route.fulfill({path:renderer,contentType:'application/javascript'});
  if(u.hostname==='cdn.jsdelivr.net'&&u.pathname.includes('supabase-js'))return route.fulfill({contentType:'application/javascript',body:'/* fixture client */'});
  const name=u.pathname.split('/').at(-1);
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
  let body={};try{body=req.postDataJSON()||{}}catch{}
  const respond=(status,data)=>route.fulfill({status,headers,body:JSON.stringify(data)});
  const token=req.headers()['x-beagu-session']||'';
  const tier=token===token1?(tracker.sessionPromoted?2:1):token===token2&&tracker.allowLv2?2:0;
  if(name==='beagu-level-api'){
   if(body.action==='login'){
    if(body.code===common)return respond(200,{token:token1,level:1,provisional:false});
    if(body.code===code&&tracker.allowLv2)return respond(200,{token:token2,level:2,provisional:false});
    return respond(401,{error:'INVALID_CODE'});
   }
   if(body.action==='verify')return tier?respond(200,{level:tier,provisional:false,expires_at:new Date(Date.now()+30*86400000).toISOString()}):respond(401,{error:'AUTH_REQUIRED'});
   if(body.action==='logout'){tracker.sessionPromoted=false;return respond(200,{ok:true});}
   if(!tier)return respond(401,{error:'AUTH_REQUIRED'});
   if(body.action==='points_summary'){
     // v2.01.59: 회원증은 member-card.html에서 points_summary(personal_code 포함)를 읽는다.
     const level=tier,total=level>=2?200:level===1?100:0;
     const otherDevice=tracker.crossDevice&&token===token1&&level===1;
     const referralCode=level>=2?'OWNR2CODE':otherDevice?'OTHR1CODE':'OWNR1CODE';
     return respond(200,{level,effective_level:level,total_points:total,earned_points:total,personal_code:otherDevice?'B2C3D4E5F6':code,ledger:[],referral_code:level>=1?referralCode:null,referrals:{code:level>=1?referralCode:null,valid_count:tracker.count,daily_remaining:null,yearly_remaining:null,unlimited:true,points_per_valid:100}});
   }
   if(body.action==='referral_code')return respond(200,{code:token===token1?(tracker.crossDevice?'OTHR1CODE':'OWNR1CODE'):'OWNR2CODE'});
   if(body.action==='ranked_schools'){tracker.searchTiers.push(tier);return respond(200,{schools:[{...school,housing_price_won:tier>=1?school.housing_price_won:null}],total:1});}
   if(body.action==='school')return respond(200,{rows:[],schoolQuestionModes:[],questionResults2026:[]});
   return respond(200,{rows:[],schools:[]});
  }
  if(name==='beagu-challenge-identity'){
   if(!tier)return respond(401,{error:'AUTH_REQUIRED'});
   tracker.identityRequests++;
   if(tier===2){assert.equal(Object.hasOwn(body,'visitor'),false,'Bound identity is determined by session');return respond(200,{participantNo:777,identityCode:code,visitorId:ownerVisitor,lv2Access:true,personalCode:true});}
   assert.equal(body.visitor,tracker.crossDevice?otherVisitor:ownerVisitor);
   assert.equal(body.deviceSecret,'e'.repeat(64),'registered device proof accompanies the locator');
   if(tracker.crossDevice&&token===token1)return respond(200,{participantNo:888,identityCode:'B2C3D4E5F6',visitorId:otherVisitor,lv2Access:false,personalCode:true});
   return respond(200,{participantNo:777,identityCode:code,visitorId:ownerVisitor,lv2Access:false,personalCode:true});
  }
  if(name==='beagu-referral-link-v1'){
   if(!tier)return respond(401,{error:'AUTH_REQUIRED'});
   if(tracker.crossDevice&&token===token1){
     assert.equal(body.visitor,otherVisitor);assert.equal(body.identityCode,'B2C3D4E5F6');
     return respond(200,{link:'https://baeguindex.com/survey.html?ref='+'d'.repeat(64),shortLink:'https://baeguindex.com/r/#Other123',validReferrals:0,level:1,provisional:false});
   }
   if(tier===2){
     assert.equal(body.visitor,ownerVisitor);assert.equal(body.identityCode,code);
     assert.equal(Object.hasOwn(body,'deviceSecret'),false,'Bound referral must not use device secret');
     const count=tracker.crossDevice?3:tracker.count;
     if(count<1)return respond(403,{error:'OWNERSHIP_VERIFICATION_FAILED'});
     return respond(200,{link:fullLink,shortLink:publicLink,validReferrals:count,level:2,provisional:true});
   }
   assert.equal(body.identityCode,code);tracker.referralRequests++;if(tracker.promoted&&tracker.count>=1&&token===token1)tracker.sessionPromoted=true;
   return respond(200,{link:fullLink,shortLink:publicLink,validReferrals:tracker.count,level:tracker.promoted?2:1,provisional:tracker.promoted});
  }
  return route.abort('blockedbyclient');
 });
}
async function goto(page,file){await page.goto(origin+'/'+file,{waitUntil:'domcontentloaded',timeout:30000});}
async function waitText(page,sel,text){await page.waitForFunction(({sel,text})=>document.querySelector(sel)?.textContent.includes(text),{sel,text},{timeout:20000});}
async function login(page,value,level){
 if(!await page.locator('#beaguParticipationOverlay').isVisible()) await page.locator('#beaguLevelState').click();
 await page.locator('#beaguParticipationCode').fill(value);
 await page.locator('#beaguParticipationSubmit').click();
 await page.locator('#beaguParticipationOverlay').waitFor({state:'hidden',timeout:15000});
 await page.waitForFunction(level=>document.querySelector('#beaguLevelState')?.dataset.level===String(level),level,{timeout:15000});
}
async function fit(page){
 const dim=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth}));
 assert.ok(dim.scroll<=dim.width+2,'Horizontal overflow: '+JSON.stringify(dim));
}
async function png(page,filename){
 await page.waitForFunction(()=>!document.querySelector('#capture')?.disabled,null,{timeout:40000});
 const certificate=page.locator('#certificate'),bound=await certificate.boundingBox(),source=await certificate.innerText();
 assert.ok(!source.includes(code)&&!source.includes(token1)&&!source.includes(token2)&&!source.includes(publicLink),'Private material in capture root');
 const pending=page.waitForEvent('download',{timeout:15000});
 await page.locator('#capture').click();
 const d=await pending;await d.saveAs(filename);
 const bytes=await fs.readFile(filename);
 assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 const width=bytes.readUInt32BE(16),height=bytes.readUInt32BE(20);
 assert.ok(Math.abs(width-bound.width*2)<=4&&Math.abs(height-bound.height*2)<=4,'Unexpected image dimensions: '+width+'x'+height+' vs '+JSON.stringify(bound));
 return bytes;
}
async function search(page,level){
 await goto(page,'home.html');
 await page.waitForFunction(level=>document.querySelector('#beaguLevelState')?.dataset.level===String(level),level,{timeout:15000});
 await page.locator('#homeSchoolSearch').waitFor({state:'visible'});
 await page.locator('#homeSchoolSearch').fill('검증초등학교');await page.locator('#homeSchoolSearch').press('Enter');
 const unified=await page.locator('#beaguUnifiedDiscovery').count()===1;
 const scope=level===0?page.locator(unified?'#beaguUnifiedCards':'#homeSchoolCards'):page.frameLocator('#homeSchoolProtected');
 if(unified&&level===0){
  await scope.locator('[data-unified-source="search"][data-school-id="1234567"]').waitFor({state:'visible',timeout:20000});
  assert.equal(await page.locator('#homeSchoolCards .school-card').count(),0,'public search uses the shared card list');
 }
 if(unified&&level>0){
  assert.equal(await page.locator('#beaguUnifiedCards > [data-unified-source="search"]').count(),0,'protected results remain isolated in the authorized frame');
 }
 assert.equal(new URL(page.url()).pathname,'/home.html');
 await scope.locator('.school-card[data-school-id="1234567"][data-access-level="'+level+'"]').waitFor({state:'visible',timeout:20000});
  assert.equal(await scope.locator('.school-card[data-school-id="1234567"] .court-school-experience').getAttribute('href'),(level===0?'teacher-volleyball.html':'teacher-run.html')+'?school_id=1234567');
 if(level===0)assert.equal(await scope.locator('.school-card .beagu-housing-preview').count(),0);
}
(async()=>{
 const out=path.resolve('artifacts/v1112');await fs.mkdir(out,{recursive:true});
 const browser=await chromium.launch({headless:true,executablePath:process.env.BEAGU_CHROMIUM_PATH||undefined,args:['--no-sandbox']});
 try{
 for(const cfg of [{name:'desktop',width:1365,height:900,mobile:false},{name:'mobile',width:390,height:844,mobile:true}]){
  const ctx=await browser.newContext({viewport:{width:cfg.width,height:cfg.height},isMobile:cfg.mobile,hasTouch:cfg.mobile,acceptDownloads:true});
  await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',err=>errors.push(err.message));
  const tracker={count:0,promoted:false,allowLv2:false,identityRequests:0,referralRequests:0,searchTiers:[]};
  await routes(page,tracker);
  await goto(page,'challenge.html');
  await page.locator('#challengePublicPreview .clean-public-actions a').waitFor({state:'visible'});
  assert.equal(await page.locator('#beaguParticipationOverlay').isHidden(),true,'Lv0 welcome must remain unobstructed');
  await page.locator('#challengePublicAuth').click();
  await page.locator('#beaguParticipationOverlay').waitFor({state:'visible'});
  await page.locator('#beaguParticipationCode').waitFor({state:'visible'});
  await page.keyboard.press('Escape');
  await page.locator('#beaguParticipationOverlay').waitFor({state:'hidden'});
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  assert.equal(await page.locator('#beaguParticipationOverlay').isHidden(),true);
  assert.equal(await page.locator('#challengeProtected').isHidden(),true);
  assert.equal(tracker.identityRequests,0);
  await fit(page);
  await login(page,common,1);
  await waitText(page,'#participantNo','777');
  await waitText(page,'#challengeReferralCount','0건');
  assert.equal(await page.locator('#certificate').getAttribute('data-level'),'1');
  assert.equal(await page.locator('#certificateMilestone').isVisible(),true);
  assert.equal(await page.locator('#identityCode, #copyIdentityCode, #togetherIdentityDetails, #challengeLoginCodePanel, #challengeIdentityPanel').count(),0,'member card panels moved to member-card.html');
  assert.equal(await page.locator('#goMemberCard').isVisible(),true,'challenge links to the member card');
  assert.equal(await page.locator('#goMemberCard').getAttribute('href'),'member-card.html');
  assert.equal(await page.locator('#loungeLink').getAttribute('href'),'https://indischool.com/tweets/channels/lounge');
  assert.equal(await page.locator('#loungeLink').getAttribute('target'),'_blank');
  const lv1=await png(page,path.join(out,cfg.name+'-lv1.png'));
  await page.locator('#copyChallengeReferral').click();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),publicLink);
  await page.locator('#shareChallengeReferral').click();
  const copied=await page.evaluate(()=>navigator.clipboard.readText());
  assert.ok(copied.includes(publicLink)&&!copied.includes(code)&&!copied.includes(token1));
  await fit(page);
  await page.screenshot({path:path.join(out,cfg.name+'-challenge-lv1.png'),fullPage:true});
  // v2.01.59: 회원번호·배구공·초대 링크는 회원증(member-card.html)에서 확인한다.
  await goto(page,'member-card.html');
  await waitText(page,'#memberCardNumber',code);
  assert.equal(await page.locator('#memberCardLevelTag').innerText(),'Lv.1');
  assert.equal((await page.locator('#memberCardBalls').innerText()).trim(),'100개');
  // v2.02.28l 배치 11차: 회원증 설문 초대 링크는 participate.html?ref= 로 만든다.
  assert.equal(await page.locator('#memberCardInviteLink').inputValue(),origin+'/participate.html?ref=OWNR1CODE');
  await fit(page);
  await page.screenshot({path:path.join(out,cfg.name+'-member-card-lv1.png'),fullPage:true});
  await goto(page,'challenge.html');
  await waitText(page,'#challengeReferralCount','0건');
  tracker.count=1;tracker.promoted=false;
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await waitText(page,'#togetherReferralState','권한 활성화 확인 중');
  assert.equal(await page.locator('#certificate').getAttribute('data-level'),'1');
  tracker.promoted=true;tracker.allowLv2=true;
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await waitText(page,'#togetherReferralState','Lv.2 인증 완료');
  await waitText(page,'#certificateLevelBanner','Lv.2 챌린지 달성');
  assert.equal(await page.locator('#beaguLevelState').getAttribute('data-level'),'2','Server-confirmed session promotion must be visible');
  const lv2=await png(page,path.join(out,cfg.name+'-lv2.png'));
  assert.ok(!lv1.equals(lv2),'PNG must change when certificate tier changes');
  assert.equal(await page.locator('#identityCode, #togetherIdentityDetails').count(),0,'member card panels moved to member-card.html');
  assert.equal(await page.locator('#goMemberCard').isVisible(),true,'challenge links to the member card');
  tracker.count=3;
  await goto(page,'challenge.html');
  await waitText(page,'#challengeReferralCount','3건');
  assert.equal(await page.locator('#participantNo').innerText(),'777번째');
  assert.equal(await page.locator('#togetherBenefitsState').count(),0);
  await fit(page);
  await page.screenshot({path:path.join(out,cfg.name+'-challenge-lv2.png'),fullPage:true});
  await goto(page,'member-card.html');
  await waitText(page,'#memberCardNumber',code);
  assert.equal(await page.locator('#memberCardLevelTag').innerText(),'Lv.2');
  assert.equal((await page.locator('#memberCardBalls').innerText()).trim(),'200개');
  await fit(page);
  await page.screenshot({path:path.join(out,cfg.name+'-member-card-lv2.png'),fullPage:true});
  await search(page,2);
  assert.ok(tracker.searchTiers.includes(2));
  await goto(page,'statistics.html');
  await page.locator('#searchInput').fill('검증초등학교');
  await page.locator('#compareSuggestions .compare-suggestion').first().waitFor({state:'visible',timeout:15000});
  await page.locator('#compareSuggestions .compare-suggestion').first().click();
  await waitText(page,'#compareCounter','1 / 2');
  await page.locator('#compareResults').waitFor({state:'visible'});
  assert.ok((await page.locator('#compareSelections').innerText()).includes('검증초등학교'));
  await page.locator('#beaguLevelState').click();
  await page.locator('#beaguParticipationLogout').click();
  await page.waitForFunction(()=>document.querySelector('#beaguLevelState')?.dataset.level==='0');
  await search(page,0);
  await goto(page,'challenge.html');
  assert.equal(await page.locator('#challengeProtected').isHidden(),true);
  assert.equal(await page.locator('#challengeReferralLink').inputValue(),'');
  // Independent no-credit fixture: an earned visitor would correctly auto-promote on re-login.
  tracker.count=0;tracker.promoted=false;tracker.sessionPromoted=false;
  await login(page,common,1);
  await search(page,1);
  assert.ok(tracker.searchTiers.includes(1));
  tracker.count=0;tracker.promoted=false;
  await goto(page,'challenge.html');
  await page.waitForFunction(()=>document.querySelector('#beaguLevelState')?.dataset.level==='1');
  assert.equal(await page.locator('#beaguParticipationOverlay').isHidden(),true);
  tracker.count=1; // Personal Lv2 must have an earned referral on the server.
  await login(page,code,2);
  await waitText(page,'#challengeReferralCount','1건');
  assert.equal(await page.locator('#identityCode, #togetherIdentityDetails, #challengeLoginCodePanel, #challengeIdentityPanel').count(),0,'member card panels live on member-card.html');
  assert.ok(!(await page.locator('#certificate').innerText()).includes(code),'member number must never appear in the public certificate');
  await goto(page,'member-card.html');
  await waitText(page,'#memberCardNumber',code);
  assert.equal(await page.locator('#memberCardLevelTag').innerText(),'Lv.2');
  assert.equal(await page.locator('#memberCardCapture').getAttribute('data-level'),'2');
  assert.ok(!(await page.locator('#memberCardCapture').innerText()).includes(token1)&&!(await page.locator('#memberCardCapture').innerText()).includes(token2),'session tokens never rendered');
  await page.reload();await waitText(page,'#memberCardNumber',code);
  assert.equal(await page.locator('#memberCardLevelTag').innerText(),'Lv.2');
  await goto(page,'challenge.html');
  await waitText(page,'#challengeReferralCount','1건');
  await waitText(page,'#togetherReferralState','Lv.2 인증 완료');
  assert.equal(await page.locator('#certificate').getAttribute('data-level'),'2');
  await fit(page);
  // Separate browser context with unrelated, unearned device identity. After
  // authenticating the owner's personal code, all visible values must switch.
  const other=await browser.newContext({viewport:{width:cfg.width,height:cfg.height}});
  try{
    const second=await other.newPage();const cross={count:0,promoted:false,allowLv2:true,identityRequests:0,referralRequests:0,searchTiers:[],crossDevice:true};
    await routes(second,cross);await goto(second,'challenge.html');await login(second,common,1);
    await waitText(second,'#participantNo','888번째');await waitText(second,'#challengeReferralCount','0건');
    assert.equal(await second.locator('#challengeReferralLink').inputValue(),'https://baeguindex.com/r/#Other123');
    await login(second,code,2);
    await waitText(second,'#participantNo','777번째');await waitText(second,'#challengeReferralCount','3건');
    assert.equal(await second.locator('#challengeReferralLink').inputValue(),publicLink);
    assert.equal(await second.locator('#identityCode, #togetherIdentityDetails, #challengeLoginCodePanel, #challengeIdentityPanel').count(),0,'member card panels live on member-card.html');
    await goto(second,'member-card.html');
    await waitText(second,'#memberCardNumber',code);
    assert.equal(await second.locator('#memberCardLevelTag').innerText(),'Lv.2');
    assert.equal(await second.locator('#memberCardInviteLink').inputValue(),origin+'/participate.html?ref=OWNR2CODE');
    await goto(second,'challenge.html');
    await second.waitForFunction(()=>document.querySelector('#beaguLevelState')?.dataset.level==='2');
    await second.locator('#beaguLevelState').click();await second.locator('#beaguParticipationLogout').click();
    await second.waitForFunction(()=>document.querySelector('#beaguLevelState')?.dataset.level==='0');
    assert.equal(await second.locator('#challengeReferralLink').inputValue(),'');
    assert.equal(await second.evaluate(()=>sessionStorage.getItem('beagu-login-code-mask-v1')),null);
  }finally{await other.close();}
  assert.deepEqual(errors,[],'Unhandled page exceptions');
  console.log('PASS '+cfg.name+': Lv0/1/2, referral 0/1/3, legacy Lv2, actual PNG downloads, clipboard, special ordinal 777, search and compare; all external requests blocked.');
  await ctx.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
