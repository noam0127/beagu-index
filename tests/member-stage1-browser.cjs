'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const {startPreview}=require('./helpers/member-stage1-preview.cjs');
(async()=>{
 const fixture=await startPreview(process.env.BEAGU_MEMBER_TEST_DATABASE_URL);
 const browser=await chromium.launch({headless:true,...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});
 try{
  for(const width of [390,1440]){
   const context=await browser.newContext({viewport:{width,height:940},isMobile:width===390,hasTouch:width===390,acceptDownloads:true});
   const pages=[await context.newPage(),await context.newPage()];let leaked=false;const errors=[];
   for(const page of pages){
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',msg=>{if(/M0-[A-F0-9]{32}/.test(msg.text()))leaked=true;});
    page.on('request',req=>{if(/M0-|beagu-member-card-credential/.test(req.url()))leaked=true;});
    await page.route('**/*',route=>route.request().url().startsWith(fixture.origin)?route.continue():route.abort());
    await page.addInitScript(()=>{
     Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>{window.fixtureCopied=value;}}});
    });
   }
   const before=Number((await fixture.pool.query('select count(*) n from beagu_private.members_v1')).rows[0].n);
   await Promise.all(pages.map(page=>page.goto(fixture.origin+'/member-card.html')));
   for(const page of pages)await page.waitForFunction(()=>!document.getElementById('createMemberCode').disabled);
   assert.equal(Number((await fixture.pool.query('select count(*) n from beagu_private.members_v1')).rows[0].n),before,'visit must not issue');
   // Both tabs dispatch repeated clicks simultaneously. Web Locks + DB uniqueness agree.
   await Promise.all(pages.map(page=>page.evaluate(()=>{const b=document.getElementById('createMemberCode');b.click();b.click();b.click();})));
   for(const page of pages)await page.locator('#lv0MemberCard').waitFor({state:'visible'});
   const first=await pages[0].locator('#lv0MemberCode').innerText();
   assert.match(first,/^M0-[A-F0-9]{32}$/);assert.equal(await pages[1].locator('#lv0MemberCode').innerText(),first);
   assert.equal(Number((await fixture.pool.query('select count(*) n from beagu_private.members_v1')).rows[0].n),before+1);
   for(const page of pages){
    assert.ok(await page.locator('#createMemberCode').isHidden());
    assert.ok(await page.locator('#memberGuestNotice').isHidden());
    assert.ok(await page.locator('#memberCardApp').isHidden(),'Lv0 does not unlock the verified member card app or school level access');
    assert.equal(await page.evaluate(()=>localStorage.getItem('beagu-level-session-v1')),null);
    assert.ok(await page.evaluate(()=>!Object.values(localStorage).some(value=>/^M0-/.test(value))));
    assert.ok(await page.locator('#lv0MemberCard').evaluate(el=>el.scrollWidth<=el.clientWidth+2&&el.getBoundingClientRect().right<=innerWidth+1),'responsive card');
   }
   await pages[0].locator('#copyLv0MemberCode').click();
   assert.equal(await pages[0].evaluate(()=>window.fixtureCopied),first);
   const downloaded=pages[0].waitForEvent('download');await pages[0].locator('#saveLv0MemberCard').click();const download=await downloaded;
   const png=fs.readFileSync(await download.path());assert.ok(png.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')));assert.equal(png.readUInt32BE(16),1200);
   assert.equal(download.suggestedFilename(),'배구지수-회원증.png');await download.delete();
   await pages[0].reload();await pages[0].locator('#lv0MemberCard').waitFor({state:'visible'});
   assert.equal(await pages[0].locator('#lv0MemberCode').innerText(),first,'reload reuses same membership');
   if(process.env.BEAGU_MEMBER_SCREENSHOTS){
    fs.mkdirSync(process.env.BEAGU_MEMBER_SCREENSHOTS,{recursive:true});
    await pages[0].locator('#lv0MemberCard').screenshot({path:path.join(process.env.BEAGU_MEMBER_SCREENSHOTS,'member-'+width+'.png'),mask:[pages[0].locator('#lv0MemberCode')]});
   }
   await pages[0].evaluate(()=>dispatchEvent(new Event('beagu:participation-logged-out')));
   await pages[0].waitForFunction(()=>document.getElementById('lv0MemberCard').hidden);
   await pages[1].reload();await pages[1].waitForFunction(()=>document.getElementById('memberEnrollmentFeedback').textContent.includes('인증 기간'));
   assert.ok(await pages[1].locator('#lv0MemberCard').isHidden());
   assert.equal(Number((await fixture.pool.query('select count(*) n from beagu_private.members_v1')).rows[0].n),before+1,'logout does not create another membership');
   assert.equal(leaked,false);assert.deepEqual(errors,[]);
   await context.close();console.log('PASS member stage1 browser '+width+': guest, click, simultaneous tabs, reload, private copy/PNG, no level grant, logout and no URL/console leak');
  }
 }finally{await browser.close();await fixture.close();}
})().catch(error=>{console.error(error.message);process.exitCode=1;});
