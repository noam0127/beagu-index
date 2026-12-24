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
    window.state={level:1,total:100,code:'K7M9Q2X4T8',valid:true};
    window.fetch=async (url,opts)=>{
     calls++;
     const body=JSON.parse((opts&&opts.body)||'{}');const token=((opts&&opts.headers)||{})['X-Beagu-Session']||'';
     if(!state.valid||token!=='b'.repeat(64))return Response.json({error:'AUTH_REQUIRED'},{status:401});
     if(body.action==='verify')return Response.json({level:state.level,provisional:false,authKind:'personal',memberId:'11111111-1111-4111-8111-111111111111',accountLevel:state.level});
     if(body.action==='points_summary')return Response.json(summary(state.level,state.total,state.code));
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
   await page.addScriptTag({content:read('js/beagu-member-card-v1.js')});

   // 1) 로그인 전: 회원증 대신 안내 + 쿠폰번호 등록 UI
   await page.waitForFunction(()=>!document.getElementById('memberCardGuest').hidden);
   assert.equal(await page.locator('#memberCardGuest').isVisible(),true,'guest guidance visible');
   assert.equal(await page.locator('#couponPanel').isVisible(),true,'coupon registration stays available');
   assert.match(await page.locator('#memberCardTerms').innerText(),/기존 개인참여코드 → 「회원번호」/,'terminology notice explains the renamed code');

   // 2) Lv.1 회원: 회원번호·배구공·적립 내역·초대 링크·훈장
   await page.evaluate(()=>{localStorage.setItem('beagu-level-session-v1','b'.repeat(64));window.state={level:1,total:100,code:'K7M9Q2X4T8',valid:true};});
   await page.evaluate(()=>window.dispatchEvent(new Event('beagu:level-state-updated')));
   await page.waitForFunction(()=>document.getElementById('memberCardNumber').textContent==='K7M9Q2X4T8');
   assert.equal(await page.locator('#memberCardApp').isVisible(),true,'member card visible after verification');
   assert.equal(await page.locator('#memberCardGuest').isHidden(),true);
   assert.equal((await page.locator('#memberCardBalls').innerText()).trim(),'100개');
   assert.match(await page.locator('#memberCardLevelTag').innerText(),/^Lv\.1$/);
   assert.equal(await page.locator('#memberCardLedgerDetails').getAttribute('open'),null,'ledger collapsed by default');
   await page.locator('#memberCardLedgerDetails summary').click();
   assert.match(await page.locator('#memberCardLedger').innerText(),/쿠폰번호 등록/);
   assert.equal(await page.locator('#memberCardChallengeLink').isVisible(),true,'challenge link visible');
   assert.equal(await page.locator('#memberCardBenefits').isVisible(),true,'level benefits always visible');
   assert.match(await page.locator('#memberHonors').innerText(),/Lv\.1 회원/);
   assert.ok((await page.locator('#memberCardInviteLink').inputValue()).includes('survey.html?ref=R2X9K4M7Q1'));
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
   assert.ok(await page.evaluate(()=>['배구지수 회원증','Lv.1','K7M9Q2X4T8','배구공 100개','🏅 Lv.1 회원'].every(t=>privateFields.includes(t))),'PNG draws member number, balls, level and honor');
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
