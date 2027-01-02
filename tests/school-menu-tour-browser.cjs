'use strict';
// Run with BEAGU_ALL_MENU_PAGES=1 for every root document that ships the tour.
// All external calls are intercepted by the existing tour fixture.
const {openPage,server}=require('./v20270101-tourfix-browser.cjs');
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const main=['member','home','region','compare','chat','ask','stats','report','recent','guide','more'];
const extra=['challenge','play','honor','mbti','store'];
const keys=[...main,...extra];
const targets=['member-card','home','region-finder','statistics','index','participate','survey','culture-reports',
 'recent-schools','guide',null,'challenge','games','honor-hall','school-mbti','store'];
const labels=['회원증','학교 찾기','지역별 학교 목록','학교·지역 비교','볼리에게 묻기','설문 참여','설문 결과·참여 현황',
 '교직문화 리포트','내 기록','이용 안내','더보기','참여 인증·동료 초대','미니게임','학교 훈장·게임 순위','재미로 보는 학교 유형','배구공 상점'];
const pages=fs.readdirSync(root).filter(x=>x.endsWith('.html')&&fs.readFileSync(path.join(root,x),'utf8').includes('beagu-first-visit-tour-v1.js?v=')).map(x=>x.slice(0,-5));
let browser,origin,passes=0;
const shot=async(page,id)=>{if(process.env.BEAGU_SHOTS)await page.screenshot({path:path.join(process.env.BEAGU_SHOTS,id+'.png')});};
const errors=[];
async function check({name,width,height=width<600?596:780,login=false,level=2,replay=false,rotate=false}){
 const mobile=width<=768;
 const {page,context,errors:log}=await openPage(browser,origin,{width,height,mobile,reducedMotion:true,tourSeen:true,login,level});
 const id=name+'-'+width+(login?'-lv'+level:'-guest');
 page.setDefaultTimeout(12000);
 try{
  await page.goto(origin+'/'+name+'.html',{waitUntil:'domcontentloaded',timeout:30000});
  const nav=page.locator('[data-school-menu]');
  await nav.waitFor({state:'attached'});
  const toggle=page.locator('#beagu-pocket-toggle,#bollyMenuToggle');
  if(mobile){
   assert.ok(await toggle.isVisible(),'visible menu button');
   if(replay)await toggle.click();else await toggle.evaluate(b=>b.click());
  }
  await nav.waitFor({state:'visible'});
  if(login&&name!=='index'&&name!=='school-qa'){
   await page.waitForFunction(()=>document.documentElement.dataset.beaguMember==='1');
   assert.equal(await nav.locator('.bsm-level').innerText(),'Lv.'+level);
  }
  const data=await nav.evaluate(n=>{
   const rows=[...n.querySelectorAll('[data-school-route]')];
   const panel=n.closest('.beagu-pocket-panel')||n;
   return {labels:rows.map(a=>a.querySelector('.bsm-label').textContent),keys:rows.map(a=>a.dataset.schoolRoute),
    paths:rows.map(a=>a.getAttribute('href')),recent:n.querySelector('[data-school-route=recent]').hidden,
    hidden:rows.filter(a=>a.offsetHeight===0).map(a=>a.dataset.schoolRoute),active:n.querySelector('[aria-current=page]')?.dataset.schoolRoute,
    overflow:panel.scrollWidth-panel.clientWidth,width:panel.getBoundingClientRect().width,more:n.querySelector('details').open,
    sections:n.querySelectorAll('.beagu-subscription-section').length,
    moreBottom:n.querySelector('summary').getBoundingClientRect().bottom,
    // 헤더 줄: 「배구지수」 글자가 회원증 알약 밑으로 깔리지 않고, 닫기 버튼이 늘어나지 않는다.
    brandRight:(()=>{const b=n.querySelector('.bsm-brand');if(!b)return null;const rg=document.createRange();rg.selectNodeContents(b);return rg.getBoundingClientRect().right;})(),
    memberLeft:n.querySelector('.bsm-member')?.getBoundingClientRect().left??null,
    memberOverflow:(()=>{const m=n.querySelector('.bsm-member');return m?m.scrollWidth-m.clientWidth:0;})(),
    closeW:n.querySelector('.bsm-close')?.getBoundingClientRect().width??null};
  });
  assert.deepEqual(data.keys,keys);assert.deepEqual(data.labels,labels);assert.deepEqual(data.paths,targets.map(t=>t&&t+'.html'));
  assert.equal(data.sections,0);assert.equal(data.recent,!login,'member gate');
  assert.deepEqual(data.hidden,[...(login?[]:['recent']),...(data.more?[]:extra)]);
  const expected=keys[targets.indexOf(name)]||(name==='school-qa'?'chat':undefined);
  if(expected)assert.equal(data.active,expected,'active');
  assert.ok(data.overflow<2,'horizontal overflow '+data.overflow);
  assert.ok(data.brandRight==null||data.memberLeft==null||data.brandRight<=data.memberLeft+0.5,'brand overlaps member '+data.brandRight+' '+data.memberLeft);
  assert.ok(data.memberOverflow<1,'member label clipped '+data.memberOverflow);
  if(mobile)assert.ok(Math.abs(data.closeW-44)<1,'close button width '+data.closeW);
  assert.ok(Math.abs(data.width-(mobile?Math.min(width*.82,320):232))<1,'panel width '+data.width);
  if(width===360&&!data.more)assert.ok(data.moreBottom<=height,'more offscreen '+data.moreBottom);
  if(replay)await shot(page,id);
  if(!data.more){
   if(replay)await nav.locator('summary').click();else await nav.locator('summary').evaluate(b=>b.click());
  }
  assert.equal(await nav.locator('.bsm-extra .bsm-row:visible').count(),5);
  if(mobile){
   await nav.locator('.bsm-close').click();
   assert.ok(await nav.isHidden(),'close');
   await page.waitForFunction(()=>document.activeElement.matches('#beagu-pocket-toggle,#bollyMenuToggle'),null,{timeout:1800});
  }
  if(replay){
   await replayTour(page,{name,id,login,rotate});
   if(name==='guide'){
    assert.ok(await replayButtonFocused(page),'return focus to replay button');
    await toggle.click();
    await nav.locator('[data-school-route=recent]').click();
    await page.waitForURL(origin+'/recent-schools.html');
    await page.locator('#myRecordsTabSubscribed').click();
    assert.equal(await page.locator('#myRecordsTabSubscribed').getAttribute('aria-selected'),'true');
   }
  }
  assert.deepEqual(log.filter(m=>m.startsWith('PAGEERR')),[],'page exceptions '+log.filter(m=>m.startsWith('PAGEERR')).join(' ').slice(0,160));
  passes++;
 }catch(e){errors.push([id,e.message.slice(0,280),e.stack.split('\n').find(l=>l.includes(' at check'))]);console.error('FAIL',errors.at(-1));await shot(page,'error-'+id).catch(()=>{});}
 finally{await context.close();}
}
const replayButtonFocused=page=>page.evaluate(()=>document.activeElement.matches('button[data-beagu-tour-open]'));
async function replayTour(page,{name,id,login,rotate}){
 const replay=page.locator('button[data-beagu-tour-open]');
 if(await replay.count())await replay.click();else await page.evaluate(()=>window.BeaguFirstVisitTour.open());
 await page.locator('.beagu-tour-layer[open] .beagu-tour-lead[hidden]').waitFor({state:'attached'});
 const order=['home','region','compare','chat','ask','stats','report','member',...(login?['recent']:[]),'guide','more',...extra];
 assert.deepEqual(await page.evaluate(()=>window.BeaguFirstVisitTour.steps.map(s=>s.key)),order);
 for(const [i,key] of order.entries()){
  if(rotate&&i===1){await page.setViewportSize({width:844,height:390});await page.waitForTimeout(250);}
  if(rotate&&i===3){await page.setViewportSize({width:360,height:596});await page.waitForTimeout(250);}
  const label=labels[keys.indexOf(key)];
  const probe=await page.evaluate(key=>{
   const rect=s=>document.querySelector(s).getBoundingClientRect(),spot=rect('.beagu-tour-spot'),card=rect('.beagu-tour-card'),
    target=rect('[data-school-menu] [data-school-route="'+key+'"]'),next=rect('.beagu-tour-next');
   return {label:document.querySelector('.beagu-tour-step').textContent,within:target.y>=0&&target.bottom<=innerHeight&&card.y>=0&&card.bottom<=innerHeight+1&&card.x>=0&&card.right<=innerWidth+1,
    aligned:Math.abs(spot.y-target.y+3)<1&&Math.abs(spot.x-target.x+3)<1&&!document.querySelector('.beagu-tour-arrow').hidden,
    disjoint:card.y>target.bottom||card.bottom<target.y||card.x>target.right,
    controls:next.bottom<=card.bottom+1&&next.right<=card.right+1};
  },key);
  assert.equal(probe.label,(i+1)+' / '+order.length+' · '+label);
  assert.ok(probe.aligned&&probe.within&&probe.disjoint&&probe.controls,JSON.stringify(probe));
  if(i===2||key==='store')await shot(page,id+'-'+key);
  if(i===3){await page.keyboard.press('ArrowLeft');await page.keyboard.press('ArrowRight');}
  await page.locator('.beagu-tour-next').click();
 }
 assert.equal(await page.locator('.beagu-tour-layer,#beaguPocketDrawer[open]').count(),0);
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.beagu_first_visit_tour_v1).reason),'done');
}
async function lateNotice(){
 const {context,page}=await openPage(browser,origin,{width:360,height:596,mobile:true,tourSeen:true,reducedMotion:true});
 let release;
 const wait=new Promise(r=>{release=r;});
 try{
  await page.route('**/functions/v1/beagu-notice-audience-v1',async route=>{
   await wait;
   await route.fulfill({json:{notices:[{audience:'popup',revision:5,body:'확인용 안내'}]}});
  });
  await page.goto(origin+'/home.html',{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>window.BeaguFirstVisitTour.open());
  await page.locator('#beaguPocketDrawer[open]').waitFor();
  release();
  await page.waitForFunction(()=>document.getElementById('beaguGuidePopupBody').textContent==='확인용 안내');
  assert.equal(await page.locator('#beaguGuidePopup').isVisible(),false);
  await page.keyboard.press('Escape');
  await page.locator('#beaguGuidePopup[open]').waitFor();
  assert.equal(await page.locator('dialog[open]').count(),1);
  await page.locator('#beaguGuidePopupClose').click();
  const deadlines=await page.evaluate(()=>{
   const original=Date.now;
   try{return ['2027-02-15T23:59:59+09:00','2027-02-16T00:00:00+09:00'].map(time=>{
    Date.now=()=>Date.parse(time);window.BeaguSchoolMenu.refresh();
    return document.querySelector('.bsm-until').hidden;
   });}finally{Date.now=original;window.BeaguSchoolMenu.refresh();}
  });
  assert.deepEqual(deadlines,[false,true]);
  const chips=await page.evaluate(()=>['학교 찾기','지역별 학교 목록','학교·지역 비교','설문 결과','미니게임','학교 훈장','참여 인증','배구공 상점'].map(q=>window.BeaguBollyWidget.menuLinksForText(q)[0]?.href));
  assert.deepEqual(chips,['home.html','region-finder.html','statistics.html','survey.html','games.html','honor-hall.html','challenge.html','store.html']);
  await page.locator('#beagu-pocket-toggle').click();
  await page.locator('#beaguPocketDrawer .bsm-more summary').click();
  await page.locator('#beaguPocketDrawer [data-school-route=play]').click();
  await page.waitForURL(origin+'/games.html');
  await page.locator('#beagu-pocket-toggle').click();
  assert.equal(await page.locator('#beaguPocketDrawer .bsm-more').getAttribute('open'),'');
  assert.ok(await page.locator('#beaguPocketDrawer [data-school-route=play][aria-current=page]').isVisible());
  await page.locator('.beagu-pocket-dismiss').click();
  assert.ok(await page.locator('#beaguPocketDrawer').isHidden());
  passes++;
 }finally{release();await context.close();}
}

(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({args:['--no-sandbox','--disable-gpu','--disable-dev-shm-usage'],executablePath:process.env.BEAGU_CHROMIUM_PATH||undefined});
 const queue=[{name:'guide',width:360,login:true,replay:true},{name:'index',width:360,replay:true},
  {name:'school-qa',width:1280,login:true,replay:true},{name:'about',width:1152,height:560,replay:true},
  {name:'survey',width:360,login:true,level:0,replay:true,rotate:true},{name:'home',width:320,height:568,replay:true}];
 if(process.env.BEAGU_ALL_MENU_PAGES)for(const name of pages)for(const width of [360,1280])queue.push({name,width});
 // 4 동시 Chromium 에서 렌더러가 메모리로 죽는 환경(about 1152×560)이 있어 2개씩 돈다.
 await Promise.all(Array.from({length:2},async()=>{while(queue.length)await check(queue.shift());}));
 await lateNotice();
 console.log('School menu & tour:',passes,'passed,',errors.length,'failed.',pages.length,'root pages.');
 if(errors.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();server.close();});
