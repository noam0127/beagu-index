'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const read=file=>fs.readFileSync(file,'utf8');

// v2.01.59: 회원증은 member-card.html 독립 메뉴로 옮겼다.
// 회원번호·배구공·훈장·회원증 PNG가 공개 인증서(challenge.html)에 새지 않고,
// 회원증 화면이 저장·복사·공유·로그아웃 상태에서 안전하게 동작하는지 확인한다.
module.exports=async function checkMemberCard(browser){
 const html=read('member-card.html').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
 const origin='https://membership.invalid';
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:940},isMobile:width===390,hasTouch:width===390});
  let leaks=0,errors=0;
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>{errors++;console.log('PAGEERROR',e.message)});
  page.on('console',m=>{if(/K7M9Q2X4T8|data:image/.test(m.text()))leaks++;});
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),file=url.pathname.slice(1);
   if(/K7M9Q2X4T8/.test(req.url()+(req.postData()||'')))leaks++;
   if(url.origin===origin&&file==='member-card.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
   if(url.origin===origin&&/^styles\/[\w.-]+\.css$/.test(file)&&fs.existsSync(file))return route.fulfill({contentType:'text/css',body:read(file)});
   return route.abort();
  });
  try{
   await page.goto(origin+'/member-card.html');
   await page.evaluate(()=>{
    window.calls=0;
    const summary=(level,total,code)=>({total_points:total,level,next_level:level<2?level+1:null,points_to_next:level===0?100-total:level===1?200-total:0,personal_code:code,
     policy:{lv1_threshold:100,lv2_threshold:200},stages:[],ledger:[{reason_code:'COUPON_LV1',points:100,created_at:'2026-12-24T02:00:00Z'}],
     subjective:{max_points:120,min_chars:30,max_chars:2000,tiers:[]},referral_code:level>=1?'R2X9K4M7Q1':null,
     referrals:{code:level>=1?'R2X9K4M7Q1':null,valid_count:0,daily_remaining:null,yearly_remaining:null,unlimited:true,points_per_valid:100}});
    window.state={level:1,total:100,code:'K7M9Q2X4T8',valid:true,issueFail:false,issueCode:'NEWCODE1234'};
    window.fetch=async (url,opts)=>{
     calls++;
     const body=JSON.parse((opts&&opts.body)||'{}');const token=((opts&&opts.headers)||{})['X-Beagu-Session']||'';
     if(!state.valid||token!=='b'.repeat(64))return Response.json({error:'AUTH_REQUIRED'},{status:401});
     if(body.action==='verify')return Response.json({level:state.level,provisional:false,authKind:'personal',memberId:'11111111-1111-4111-8111-111111111111',accountLevel:state.level});
     if(body.action==='points_summary')return Response.json(summary(state.level,state.total,state.code));
     if(body.action==='member_number'){
      window.memberNumberCalls=(window.memberNumberCalls||0)+1;
      if(state.issueFail)return Response.json({error:'MEMBER_NUMBER_UNAVAILABLE'},{status:503});
      return Response.json({ok:true,member_id:'11111111-1111-4111-8111-111111111111',personal_code:state.issueCode,earned_points:state.total,level:state.level});
     }
     if(body.action==='referral_code')return Response.json({code:'R2X9K4M7Q1'});
     if(body.action==='login')return Response.json({token:'b'.repeat(64),coupon:{outcome:'already_coupon',level_up:false,level:1,total_points:100,personal_code:'K7M9Q2X4T8'}});
     if(body.action==='logout')return Response.json({ok:true});
     return Response.json({error:'UNKNOWN'},{status:404});
    };
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{if(window.denyCopy)throw Error('denied');window.copied=value;}},configurable:true});
    window.privateFields=[];
    const paint=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,...args){if(this.canvas.width===1200)window.privateFields.push(String(text));return paint.call(this,text,...args);};
   });
   await page.addScriptTag({content:read('js/beagu-levelup-celebration-v1.js')});
   // v2.02.28i #110: 회원증 바로 아래 디자인 5개 한 줄은 쇼핑 카탈로그(BeaguStoreCatalog)로 그린다.
   await page.addScriptTag({content:read('js/beagu-store-catalog-v1.js')});
   await page.addScriptTag({content:read('js/beagu-member-card-v1.js')});

   // 1) 로그인 전: 회원증 대신 안내 + 적립코드 등록 UI
   await page.waitForFunction(()=>!document.getElementById('memberCardGuest').hidden);
   assert.equal(await page.locator('#memberCardGuest').isVisible(),true,'guest guidance visible');
   assert.equal(await page.locator('#couponPanel').isVisible(),true,'coupon registration stays available');
   assert.equal(await page.locator('#couponPanel').getAttribute('open'),null,'coupon toggle closed by default');
   assert.equal(await page.locator('#memberCardBenefits').getAttribute('open'),null,'benefits toggle closed by default');
   assert.equal(await page.locator('#memberCardTerms').getAttribute('open'),null,'terms toggle closed by default');
   // v2.02.04: 비회원은 「회원증 만들기」 상자가 페이지 맨 위(첫 본문 요소)에 온다.
   // v2.02.28n 배치 13차: 비회원에게는 그 바로 위에 빈 회원증 미리보기(#memberCardEmptyPreview)가 먼저 보인다.
   assert.equal(await page.evaluate(()=>{const m=document.querySelector('main');const vis=[...m.children].filter(el=>!el.hidden&&!el.classList.contains('beagu-mc-sr-only')&&el.getBoundingClientRect().height>0);return vis[0]?.id;}),'memberCardEmptyPreview','empty card preview is the first visible block for guests');
   assert.equal(await page.locator('#memberCardEmptyPreview').isVisible(),true,'empty card preview visible before issuing a member number');
   assert.equal(await page.evaluate(()=>{const m=document.querySelector('main');const vis=[...m.children].filter(el=>!el.hidden&&!el.classList.contains('beagu-mc-sr-only')&&el.getBoundingClientRect().height>0);return vis[1]?.id;}),'memberCardGuest','member card creation box sits right below the empty preview');
   assert.equal(await page.evaluate(()=>!!document.querySelector('main > .beagu-mc-sr-only h1')),true,'page heading stays for screen readers');
   await page.locator('#memberCardTerms summary').click();
   assert.match(await page.locator('#memberCardTerms').innerText(),/기존 개인참여코드 → 「회원번호」/,'terminology notice explains the renamed code');

   // 2) Lv.1 회원: 회원번호·배구공·적립 내역·초대 링크·훈장
   await page.evaluate(()=>{localStorage.setItem('beagu-level-session-v1','b'.repeat(64));window.state={level:1,total:100,code:'K7M9Q2X4T8',valid:true};});
   await page.evaluate(()=>window.dispatchEvent(new Event('beagu:level-state-updated')));
   await page.waitForFunction(()=>document.getElementById('memberCardNumber').textContent==='K7M9Q2X4T8');
   assert.equal(await page.locator('#memberCardApp').isVisible(),true,'member card visible after verification');
   assert.equal(await page.locator('#memberCardGuest').isHidden(),true);
   assert.equal(await page.locator('#memberCardEmptyPreview').isHidden(),true,'empty preview hides when the member card opens');
   // v2.02.04: 로그인 회원은 회원증 카드가 페이지 첫 눈에 보이는 블록이고, 나머지 메뉴는 접힌 토글·기본 닫힘이다.
   assert.equal(await page.evaluate(()=>{const m=document.querySelector('main');const vis=[...m.children].filter(el=>!el.hidden&&!el.classList.contains('beagu-mc-sr-only')&&el.getBoundingClientRect().height>0);return vis[0]?.id;}),'memberCardApp','member card is the first visible block for members');
   assert.equal(await page.locator('#memberCardApp').evaluate(el=>el.querySelector('.beagu-mc-card-wrap').firstElementChild.id),'memberCardCapture','card is first inside app');
   assert.equal(await page.evaluate(()=>document.getElementById('memberCardCapture').getBoundingClientRect().top < document.getElementById('memberCardToggles').getBoundingClientRect().top),true,'toggles are below the card');
   for(const id of ['memberCardLedgerDetails','memberCardInvitePanel','memberCardAuthPanel']){
    assert.equal(await page.locator('#'+id).getAttribute('open'),null,id+' toggle closed by default');
   }
   // v2.02.28o: 현재 위치·레벨업 방법 수직막대는 접지 않고 항상 펼쳐 둔다.
   assert.equal(await page.locator('#memberCardPosition').isVisible(),true,'position panel always visible without toggle');
   assert.equal(await page.locator('#memberCardPosition summary').count(),0,'position panel no longer a details toggle');
   assert.equal(await page.locator('#memberCardCapture .beagu-mc-card-foot').count(),0,'card foot text removed');
   assert.equal(await page.locator('#memberCardCapture #memberHonors').count(),1,'v2.02.28i #110: honors sit inside the card on the right');
   assert.equal(await page.locator('#memberCardHonorsPanel, #memberCardDesigns').count(),0,'v2.02.28i #110: honors/design toggle boxes removed');
   assert.equal(await page.locator('#memberCardDesignList button').count(),5,'v2.02.28i #110: five design boxes in one row');
   assert.equal((await page.locator('#memberCardBalls').innerText()).trim(),'100개');
   assert.equal((await page.locator('#memberCardEarned').innerText()).trim(),'100 EXP','v2.02.28p: 경험치(EXP) 표시');
   // v2.02.30a #1935: 회원증 카드 아래 설명 텍스트(#memberCardBallsNote) 삭제.
   assert.equal(await page.locator('#memberCardBallsNote').count(),0,'v2.02.30a #1935: EXP explanation text removed');
   assert.match(await page.locator('#memberCardLevelTag').innerText(),/^Lv\.1$/);
   assert.equal(await page.locator('#memberCardLedgerDetails').getAttribute('open'),null,'ledger collapsed by default');
   await page.locator('#memberCardLedgerDetails summary').click();
   assert.match(await page.locator('#memberCardLedger').innerText(),/적립코드 등록/);
   assert.equal(await page.locator('#memberCardChallengeLink').isVisible(),true,'challenge link visible in the always-open position panel');
   assert.equal(await page.locator('#memberCardBenefits').isVisible(),true,'level benefits toggle is present');
   assert.match(await page.locator('#memberHonors').innerText(),/Lv\.1 회원/);
   assert.ok((await page.locator('#memberCardInviteLink').inputValue()).includes('participate.html?ref=R2X9K4M7Q1'));
   assert.ok(await page.locator('#memberCardCapture').evaluate(el=>el.getBoundingClientRect().right<=innerWidth+1&&document.documentElement.scrollWidth<=innerWidth+2),'member card fits viewport');

   // 3) 회원번호 복사와 거부 안내
   await page.locator('#copyMemberNumber').click();
   assert.ok(await page.evaluate(()=>window.copied==='K7M9Q2X4T8'));
   assert.match(await page.locator('#memberCardStatus').innerText(),/복사했습니다/);
   await page.evaluate(()=>{window.denyCopy=true;});
   await page.locator('#copyMemberNumber').click();
   assert.match(await page.locator('#memberCardStatus').innerText(),/복사하지 못했습니다/);

   // 4) 회원증 PNG 저장: 파일명에 비밀값 없음, 1200px PNG, 회원증에 담긴 필드 확인
   const pending=page.waitForEvent('download');
   await page.locator('#saveMemberCardPNG').click();
   const download=await pending;
   assert.equal(download.suggestedFilename(),'배구지수-회원증.png');
   const bytes=fs.readFileSync(await download.path());
   assert.ok(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))&&bytes.readUInt32BE(16)===1200&&bytes.length>4000,'member card PNG');
   await download.delete();
   // v2.02.28o/p: PNG에는 보유 배구공과 경험치(EXP)를 나란히 — 「보유 배구공 100개 · 경험치(EXP) 100」 한 줄로 그린다.
   assert.ok(await page.evaluate(()=>['배구지수 회원증','Lv.1','K7M9Q2X4T8','보유 배구공 100개 · 경험치(EXP) 100','🏅 Lv.1 회원','🎟️ 적립코드 등록'].every(t=>privateFields.includes(t))),'PNG draws member number, balls, level and honor');
   assert.ok(!/K7M9Q2X4T8/.test(page.url()),'no member number in URL');

   // 5) iPhone: 공유 시트로 저장, 취소하면 취소 안내
   if(width===390){
    await page.evaluate(()=>{
     Object.defineProperty(navigator,'userAgent',{configurable:true,value:'iPhone'});
     navigator.canShare=({files})=>files.length===1&&files[0].type==='image/png';
     navigator.share=async data=>{window.shared=Object.keys(data).length===1&&data.files[0].size>1000&&data.files[0].name==='배구지수-회원증.png';if(window.cancelShare)throw new DOMException('cancelled','AbortError');};
    });
    await page.locator('#saveMemberCardPNG').click();
    await page.getByText('회원증 저장 메뉴를 닫았습니다.',{exact:true}).waitFor();
    assert.ok(await page.evaluate(()=>window.shared));
    await page.evaluate(()=>{window.cancelShare=true;});
    await page.locator('#saveMemberCardPNG').click();
    await page.getByText('회원증 저장을 취소했습니다.',{exact:true}).waitFor();
    await page.evaluate(()=>{delete navigator.userAgent;delete navigator.share;delete navigator.canShare;});
   }

   // 6) Lv.2: 카드 등급과 PNG 문구 변화
   await page.evaluate(()=>{window.state={level:2,total:200,code:'K7M9Q2X4T8',valid:true};window.privateFields=[];});
   await page.evaluate(()=>window.dispatchEvent(new Event('beagu:level-state-updated')));
   await page.waitForFunction(()=>document.getElementById('memberCardLevelTag').textContent==='Lv.2');
   assert.equal(await page.locator('#memberCardCapture').getAttribute('data-level'),'2');
   const pending2=page.waitForEvent('download');
   await page.locator('#saveMemberCardPNG').click();
   await (await pending2).delete();
   assert.ok(await page.evaluate(()=>privateFields.includes('Lv.2')),'Lv.2 PNG');

   // 6b) v2.02.04 회원번호가 비어 있을 때: 자동 1회 member_number → 실패하면 카드 안 「회원번호 발급받기」 → 누르면 다시 호출·재렌더
   await page.evaluate(()=>{window.state={level:1,total:100,code:'',valid:true,issueFail:true,issueCode:'NEWCODE1234'};window.memberNumberCalls=0;});
   await page.evaluate(()=>window.dispatchEvent(new Event('beagu:level-state-updated')));
   await page.locator('#memberNumberIssueBtn').waitFor({state:'visible'});
   assert.equal(await page.evaluate(()=>window.memberNumberCalls),1,'auto member_number called once when personal_code is empty');
   assert.equal((await page.locator('#memberCardLevelTag').innerText()).trim(),'Lv.1','level stays as before');
   assert.equal((await page.locator('#memberCardBalls').innerText()).trim(),'100개','balls stay as before');
   assert.equal(await page.locator('#memberCardNumber').isHidden(),true,'empty number slot is replaced by the issue button');
   assert.match(await page.locator('#memberCardStatus').innerText(),/회원번호/,'failure reason shown with the issue button');
   await page.evaluate(()=>{window.state.issueFail=false;});
   await page.locator('#memberNumberIssueBtn').click();
   await page.waitForFunction(()=>document.getElementById('memberCardNumber').textContent==='NEWCODE1234');
   assert.equal(await page.evaluate(()=>window.memberNumberCalls),2,'pressing the button calls member_number again');
   assert.equal(await page.locator('#memberNumberIssueBtn').isHidden(),true,'issue button hides after success');
   assert.equal((await page.locator('#memberCardBalls').innerText()).trim(),'100개','balls unchanged after issuing');
   assert.match(await page.locator('#memberCardStatus').innerText(),/발급받았어요/,'success status after re-render');
   // 같은 세션에서 다시 불러올 때는 자동 호출을 반복하지 않는다.
   await page.evaluate(()=>window.dispatchEvent(new Event('beagu:level-state-updated')));
   await page.waitForFunction(()=>document.getElementById('memberCardNumber').textContent==='NEWCODE1234');
   assert.equal(await page.evaluate(()=>window.memberNumberCalls),2,'auto member_number does not repeat for the same session');
   await page.evaluate(()=>{window.state={level:2,total:200,code:'K7M9Q2X4T8',valid:true,issueFail:false,issueCode:'NEWCODE1234'};});

   // 7) 로그아웃: 회원증을 감추고 안내로 돌아간다
   await page.evaluate(()=>{window.state.valid=false;localStorage.removeItem('beagu-level-session-v1');});
   await page.evaluate(()=>window.dispatchEvent(new Event('beagu:participation-logged-out')));
   await page.waitForFunction(()=>!document.getElementById('memberCardGuest').hidden&&document.getElementById('memberCardApp').hidden);
   assert.equal(await page.locator('#memberCardGuest').isVisible(),true,'logged-out member card is hidden');

   assert.equal(leaks,0);assert.equal(errors,0);
   console.log('PASS member card',width,'guest/verified/Lv2, member number copy, PNG save & iOS share, honors, logout');
  }finally{await page.close();}
 }
};
