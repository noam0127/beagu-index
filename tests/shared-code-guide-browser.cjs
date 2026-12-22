'use strict';
// Actual header, participation dialog and member box. No external requests.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),origin='https://guide.invalid';
const scripts=new Set(['beagu-level-state-v1','beagu-participation-auth-v2','beagu-member-stage1-v1',
  'beagu-communication-court-v11406','beagu-home-navigation-v1','beagu-pocket-court-v2']);
async function check(browser, file, width, kind, level){
  const page=await browser.newPage({viewport:{width,height:810},serviceWorkers:'block'});
  page.setDefaultTimeout(4500);
  const errors=[],writes=[];
  page.on('pageerror',error=>errors.push(error.message));
  // Delay the status response to check that membership is never guessed at startup.
  let release;
  const ready=new Promise(resolve=>{release=resolve;});
  await page.addInitScript(kind=>{
    window.SUPABASE_URL=location.origin;
    if(kind!=='guest')localStorage.setItem('beagu-level-session-v1','offline-fixture');
  },kind);
  await page.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.pathname.startsWith('/functions/v1/')){
      const {action}=req.postDataJSON();
      if(action==='verify')return route.fulfill({json:{authKind:kind,level,accountLevel:level,
        memberId:kind==='personal'?'00000000-0000-4000-8000-000000000000':null,provisional:kind==='shared'&&level===2}});
      if(action!=='status'){writes.push(action);return route.abort();}
      await ready;
      const card=kind==='personal'&&level===0;
      return route.fulfill({json:card?{available:true,level:0,memberId:'00000000-0000-4000-8000-000000000000',code:'ABCDEFGHJK'}:
        {available:false,existing:kind==='personal',creationReady:true}});
    }
    const f=path.resolve(root,'.'+u.pathname);
    if(u.origin!==origin||!f.startsWith(root+path.sep)||!fs.existsSync(f)||!fs.statSync(f).isFile())return route.abort();
    if(f.endsWith('.js')&&!scripts.has(path.basename(f,'.js')))return route.fulfill({contentType:'text/javascript',body:''});
    return route.fulfill({path:f});
  });
  const badge=page.locator('#beaguLevelState'),dialog=page.locator('#beaguParticipationOverlay');
  const box=page.locator('#memberEnrollment'),guide=page.locator('#beaguSharedCodeGuide');
  await page.goto(origin+'/'+file,{waitUntil:'load'});
  await page.waitForFunction(k=>document.querySelector('#beaguLevelState').dataset.authKind===k,kind);
  assert(await box.isHidden(),'pending registration must not flash');
  release();
  if(file==='challenge.html'){
    await page.waitForFunction(()=>document.querySelector('#memberEnrollmentFeedback').textContent!=='회원 상태를 확인하고 있습니다.');
    assert.equal(await box.isVisible(),kind==='guest');
    assert.equal(await page.locator('#lv0MemberCard').isVisible(),kind==='personal'&&level===0);
  }
  assert(await dialog.isHidden(),'no automatic prompt');
  assert.equal(await badge.getAttribute('data-shared-hint'),kind==='shared'?'· 개인코드로 로그인':null);
  if(kind==='shared'){
    assert.equal(await page.getByRole('button',{name:'Lv.'+level+' · 개인코드로 로그인',exact:true}).count(),1);
    const metrics=await badge.evaluate(b=>{
      const rect=b.getBoundingClientRect();
      const brand=document.querySelector('#beaguLandingTitle .beagu-wordmark')||document.querySelector('.beagu-unified-brand');
      return {right:rect.right,scroll:b.scrollWidth-b.clientWidth,content:getComputedStyle(b,'::after').content,
        overlap:brand&&brand.getBoundingClientRect().right>rect.left+1};
    });
    assert.match(metrics.content,/개인코드로 로그인/);
    assert(metrics.right<=width+1&&metrics.scroll<=1&&!metrics.overlap,JSON.stringify(metrics));
    await badge.click();
    await guide.waitFor({state:'visible'});
    assert.equal(await guide.locator('li').count(),3);
    assert.match(await guide.locator('li').last().textContent(),/회원증 PNG/);
    assert.doesNotMatch(await guide.innerText(),/인증을 해제/);
    assert.equal(await guide.locator('a').getAttribute('href'),'challenge.html#togetherIdentityDetails');
    assert(await dialog.locator('[role="dialog"]').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    await page.keyboard.press('Escape');
    assert(await dialog.isHidden());
  }else assert(await guide.isHidden());
  assert.deepEqual(errors,[]);assert.deepEqual(writes,[]);
  await page.close();
  console.log('PASS',file,width,kind,level);
}
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});
  try{
    for(const [file,width,kind,level] of [
      ['challenge.html',320,'guest',0], ['challenge.html',390,'personal',0],
      ['challenge.html',390,'personal',1], ['challenge.html',1365,'personal',2],
      ['challenge.html',320,'shared',1], ['challenge.html',1365,'shared',2],
      ['index.html',320,'shared',2], ['index.html',1365,'shared',1]
    ])await check(browser,file,width,kind,level);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
