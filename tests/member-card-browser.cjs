'use strict';
const fs=require('node:fs');
const assert=require('node:assert/strict');
const read=file=>fs.readFileSync(file,'utf8');

// Use the shipped card and its authorization events. Synthetic credentials
// stay in the page. Check the PNG in memory without saving a private fixture.
module.exports=async function checkMemberCard(browser){
 const html=read('challenge.html').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
 const origin='https://membership.invalid';
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:940},isMobile:width===390,hasTouch:width===390});
  let leaks=0,errors=0;
  page.setDefaultTimeout(10000);
  page.on('pageerror',()=>errors++);
  page.on('console',m=>{if(/K7M9Q2X4T8|MEMBERTEST|PERSONAL1TEST|data:image/.test(m.text()))leaks++;});
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),file=url.pathname.slice(1);
   if(/K7M9Q2X4T8|MEMBERTEST|PERSONAL1TEST|data:image/.test(req.url()+(req.postData()||'')))leaks++;
   if(url.origin===origin&&file==='challenge.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
   if(url.origin===origin&&/^styles\/[\w.-]+\.css$/.test(file)&&fs.existsSync(file))return route.fulfill({contentType:'text/css',body:read(file)});
   return route.abort();
  });
  try{
   await page.goto(origin+'/challenge.html');
   assert.equal(await page.locator('#togetherIdentityDetails').isVisible(),false);
   await page.evaluate(()=>{
    window.SUPABASE_URL=location.origin;
    window.beaguVisitor='11111111-1111-4111-8111-111111111111';
    window.calls=0;window.publicSafe=true;
    window.fetch=async (url,init={})=>{
     calls++;
     const bound=window.tier===2;
     if(init.body&&JSON.parse(init.body).action==='lv1_personal_member_code')return Response.json(window.personalLv1?{available:true,code:'PERSONAL1TEST'}:{available:false});
     return Response.json(url.includes('identity')?
      {participantNo:777,identityCode:'K7M9Q2X4T8',visitorId:beaguVisitor,lv2Access:bound}:
      {link:'https://baeguindex.com/survey.html?ref='+'a'.repeat(64),shortLink:'https://baeguindex.com/r/#Sample12',validReferrals:window.earned?1:0,level:window.earned?2:1,provisional:window.earned});
    };
    window.html2canvas=async root=>{
     publicSafe=publicSafe&&root.id==='certificate'&&!/MEMBERTEST|K7M9Q2X4T8|PERSONAL1TEST/.test(root.textContent);
     return document.createElement('canvas');
    };
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{
     if(window.denyCopy)throw Error('denied');
     window.copied=value;
    }},configurable:true});
    const paint=CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText=function(text,...args){
     if(this.canvas.width===1200)window.privateFields.push(text);
     return paint.call(this,text,...args);
    };
   });
   for(const file of ['challenge-clean-court-v12303','challenge','challenge-referral-v1'])await page.addScriptTag({content:read('js/'+file+'.js')});
   for(const kind of ['pending','personalLv1','earned','login','missing','provisional','masked']){
    await page.evaluate(kind=>{
     const access=document.querySelector('#challengeAccessPanel');
     window.tier=['pending','personalLv1','earned'].includes(kind)?1:2;window.personalLv1=kind==='personalLv1';
     window.earned=!['pending','personalLv1'].includes(kind);window.privateFields=[];window.denyCopy=false;window.copied='';
     const token='b'.repeat(64);
     localStorage.setItem('beagu-level-session-v1',token);
     sessionStorage.setItem('beagu-login-code-mask-v1',JSON.stringify({level:tier,token:kind==='missing'?'stale':token,code:'MEMBERTEST'}));
     Object.assign(access.dataset,{challengeVerifiedLevel:String(tier),authLevel:String(tier),accountLevel:kind==='masked'?'3':String(tier),provisional:String(kind==='provisional')});
     document.querySelector('#challengeProtected').hidden=false;
     dispatchEvent(new Event('beagu:challenge-access-granted'));
    },kind);
    if(kind!=='provisional')await page.waitForFunction(()=>/건/.test(document.getElementById('challengeReferralCount').textContent));
    else await page.waitForFunction(()=>!document.getElementById('retry').hidden);
    const holder=['earned','login','personalLv1'].includes(kind);
    if(kind==='personalLv1')await page.waitForFunction(()=>document.getElementById('challengeLoginCode').textContent==='PERSONAL1TEST');
    const member=page.locator('#togetherIdentityDetails'),copy=member.getByRole('button',{name:'참여코드 복사하기'});
    assert.ok(await member.isVisible());
    assert.equal(await member.locator('summary').count(),0);
    assert.equal(await page.locator('#memberCodeNotice').isVisible(),!holder);
    assert.equal(await member.locator('button:enabled:visible').count(),holder?2:1);
    assert.equal(await member.locator('.member-transition').getByText('2027년, 배구지수가 새롭게 시작됩니다.',{exact:true}).count(),1);
    assert.ok(await member.evaluate(el=>el.scrollWidth<=el.clientWidth+2&&el.getBoundingClientRect().right<=innerWidth+1));
    const calls=await page.evaluate(()=>window.calls);
    if(holder){
     await copy.click();
     assert.ok(await page.evaluate(kind=>copied===(kind==='earned'?'K7M9Q2X4T8':kind==='personalLv1'?'PERSONAL1TEST':'MEMBERTEST'),kind));
     assert.match(await page.locator('#identityCopyFeedback').innerText(),/복사했습니다/);
     await page.evaluate(()=>{window.denyCopy=true;});await copy.click();
     assert.match(await page.locator('#identityCopyFeedback').innerText(),/복사하지 못했습니다/);
    }else assert.ok(await member.evaluate(el=>!(/MEMBERTEST|K7M9Q2X4T8|PERSONAL1TEST/.test(el.textContent))));
    const pending=page.waitForEvent('download');
    await page.locator('#saveMemberCard').click();
    const download=await pending;
    assert.ok(!/MEMBERTEST|K7M9Q2X4T8|PERSONAL1TEST/.test(download.suggestedFilename()));
    const bytes=fs.readFileSync(await download.path());
    assert.ok(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex'))&&bytes.readUInt32BE(16)===1200&&bytes.length>4000);
    await download.delete();
    assert.ok(await page.evaluate(kind=>{
     const code=kind==='earned'?'K7M9Q2X4T8':kind==='login'?'MEMBERTEST':kind==='personalLv1'?'PERSONAL1TEST':'참여코드 없음';
     return publicSafe&&privateFields.includes('배구지수 회원증')&&privateFields.includes(['pending','personalLv1'].includes(kind)?'Lv.1':'Lv.2')&&
      privateFields.includes(code)&&(kind==='provisional'||privateFields.includes('행운의 별'))&&
      !privateFields.some(text=>text!==code&&/MEMBERTEST|K7M9Q2X4T8|PERSONAL1TEST/.test(text))&&!/MEMBERTEST|K7M9Q2X4T8|PERSONAL1TEST/.test(location.href);
    },kind));
    if(kind==='login'&&width===390){
     await page.evaluate(()=>{
      Object.defineProperty(navigator,'userAgent',{configurable:true,value:'iPhone'});
      navigator.canShare=({files})=>files.length===1&&files[0].type==='image/png';
      navigator.share=async data=>{
       window.shared=Object.keys(data).length===1&&data.files[0].size>1000&&data.files[0].name==='배구지수-회원증.png';
       if(window.cancelShare)throw new DOMException('cancelled','AbortError');
      };
     });
     await page.locator('#saveMemberCard').click();
     await page.getByText('회원증 저장 메뉴를 닫았습니다.',{exact:true}).waitFor();
     assert.ok(await page.evaluate(()=>window.shared));
     await page.evaluate(()=>{window.cancelShare=true;});
     await page.locator('#saveMemberCard').click();
     await page.getByText('회원증 저장을 취소했습니다.',{exact:true}).waitFor();
     await page.evaluate(()=>{delete navigator.userAgent;delete navigator.share;delete navigator.canShare;});
    }
    assert.equal(await page.evaluate(()=>window.calls),calls);
    await page.evaluate(()=>{
     localStorage.removeItem('beagu-level-session-v1');
     dispatchEvent(new Event('beagu:challenge-access-revoked'));
    });
    assert.equal(await page.locator('#saveMemberCard').isDisabled(),true);
    assert.ok(await member.evaluate(el=>!(/MEMBERTEST|K7M9Q2X4T8|PERSONAL1TEST/.test(el.textContent))));
   }
   assert.equal(leaks,0);assert.equal(errors,0);
   console.log('PASS member card',width,'private PNG, honors, copy/denial, seven session states and logout');
  }finally{await page.close();}
 }
};
