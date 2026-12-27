// Existing Playwright dependency, no additional workflow or server.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {chromium,webkit} from 'playwright';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const js=fs.readFileSync(new URL('../js/beagu-rotary-picker-v1.js',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../styles/beagu-rotary-picker-v1.css',import.meta.url),'utf8');
const browser=await chromium.launch({headless:true,...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});
try {
 for(const [width,touch,reduced] of [[390,true,false],[320,true,false],[1280,false,false],[1280,false,true]]){
  const context=await browser.newContext({viewport:{width,height:850},isMobile:touch,hasTouch:touch,deviceScaleFactor:1,reducedMotion:reduced?'reduce':'no-preference'});
  try{
   const page=await context.newPage(),errors=[];
   page.on('pageerror',e=>errors.push(String(e)));
   await page.setContent('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;font:16px system-ui}main{width:min(100% - 28px,1040px);margin:auto}section{padding:12px;margin:16px 0}.year-card{display:flex;flex-direction:column;border:1px solid #ddd;border-radius:12px}.year-label{display:flex;gap:5px}.compare-selection{width:185px;padding:12px;border:1px solid #ddd}</style><body class="beagu-page-report"><main><section id="report"><h2>연도별 기록</h2><div id="yearGrid" role="tablist"></div></section><section id="history"><select id="tc-ha-year"><option value="2025">2025년</option><option value="2024">2024년</option><option value="2023">2023년</option></select></section><section id="research"><div class="tc-rs-years"></div></section><section id="level"><span id="beaguLevelState" data-level="checking"></span><div class="beagu-level-guide-cards"><article class="beagu-level-guide-card" data-tier="0">Lv0</article><article class="beagu-level-guide-card" data-tier="1">Lv1</article><article class="beagu-level-guide-card" data-tier="2">Lv2</article></div></section><section id="compare"><article class="compare-selection"><label class="compare-selection-year">기준연도<select data-rotary-key="fixture"><option>2023</option><option disabled>2024</option><option selected>2025</option><option>2026</option></select></label></article></section><div style="height:1000px"></div></main></body>');
   await page.addStyleTag({content:css});
   await page.evaluate(()=>{
    window.calls=0;window.year=2026;
    window.drawYears=()=>{const host=document.querySelector('#yearGrid');host.replaceChildren();for(const y of [2023,2024,2025,2026]){
     const b=document.createElement('button');b.className='year-card';b.dataset.year=String(y);b.setAttribute('aria-selected',String(y===window.year));b.innerHTML='<span class="year-label">'+y+'</span><span>'+ (y===2026?'Lv.1 잠금':'자료 없음')+'</span>';
     b.addEventListener('click',()=>{window.calls++;window.year=y;window.drawYears()});host.append(b);
    }window.BeaguRotary?.attachButtons(host)};
    window.drawYears();
    const g=document.querySelector('.tc-rs-years');
    for(const y of [2023,2024,2025,2026]){const b=document.createElement('button');b.textContent=y;b.setAttribute('aria-pressed',String(y===2025));b.onclick=()=>{for(const c of g.children)c.setAttribute('aria-pressed',String(c===b));BeaguRotary.attachButtons(g)};g.append(b);}
   });
   await page.addScriptTag({content:js});
   const current=()=>page.locator('#yearGrid [aria-selected="true"]').getAttribute('data-year');
   const swipe=async(selector,dx,dy)=>{
    const el=page.locator(selector);await el.scrollIntoViewIfNeeded();const box=await el.boundingBox();
    const x=box.x+box.width/2,y=box.y+box.height/2,c=await context.newCDPSession(page);
    await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    for(let i=1;i<=6;i++){await c.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/6,y:y+dy*i/6}]});await page.waitForTimeout(15);}
    await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await c.detach();await page.waitForTimeout(220);
   };
   assert.equal(await current(),'2026');
   assert.equal(await page.locator('#report .beagu-rotary-arrow').first().isVisible(),!touch);
   if(touch){
    await swipe('#yearGrid',-70,0);assert.equal(await current(),'2023');assert.equal(await page.evaluate(()=>calls),1);
    await swipe('#yearGrid',70,0);assert.equal(await current(),'2026');assert.equal(await page.evaluate(()=>calls),2);
    await swipe('#yearGrid',0,-110);assert.equal(await current(),'2026');assert.equal(await page.evaluate(()=>calls),2);assert.ok(await page.evaluate(()=>scrollY>0));
   }else{
    await page.locator('#report .beagu-rotary-arrow').last().click();assert.equal(await current(),'2023');
    await page.locator('#report .beagu-rotary-arrow').first().click();assert.equal(await current(),'2026');
    await page.locator('#yearGrid [aria-selected="true"]').press('ArrowLeft');assert.equal(await current(),'2025');
   }
   if(touch)await swipe('#history .beagu-rotary-track',-60,0);else await page.locator('#history .beagu-rotary-arrow').last().click();
   assert.equal(await page.locator('#tc-ha-year').inputValue(),'2024');
   await page.evaluate(()=>{const g=document.querySelector('.tc-rs-years');g.hidden=true;BeaguRotary.attachButtons(g)});
   assert.equal(await page.locator('#research .beagu-rotary-shell').isVisible(),false);
   await page.evaluate(()=>{const g=document.querySelector('.tc-rs-years');g.hidden=false;BeaguRotary.attachButtons(g);document.querySelector('#beaguLevelState').dataset.level='2';window.dispatchEvent(new Event('beagu:level-state-updated'))});
   assert.equal(await page.locator('#level article[data-tier="2"]').isVisible(),true);
   if(touch)await swipe('#level .beagu-rotary-track',-60,0);else await page.locator('#level .beagu-rotary-arrow').last().click();
   assert.equal(await page.locator('#level article[data-tier="0"]').isVisible(),true);
   assert.equal(await page.locator('#beaguLevelState').getAttribute('data-level'),'2');
   await page.locator('#compare .beagu-rotary-arrow').first().click();
   assert.equal(await page.locator('#compare select').inputValue(),'2023');
   assert.equal(await page.locator('#compare [data-rotary-value="2024"]').count(),0);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth===innerWidth));
   if(reduced)assert.equal(await page.locator('#yearGrid [data-rotary-pos="next"]').evaluate(e=>getComputedStyle(e).transform),'none');
   assert.deepEqual(errors,[]);
   console.log('rotary Chromium fixture passed',width,touch,reduced);
  }finally{await context.close()}
 }
}finally{await browser.close()}

// Actual level-guide HTML and styles in WebKit. No external requests, no
// real session, and no mock claim of native iPhone hardware gesture testing.
const root=fileURLToPath(new URL('../',import.meta.url));
const fixtureOrigin='https://rotary-fixture.invalid';
const webkitBrowser=await webkit.launch({headless:true});
try{
 for(const width of [390,1280]){
  const touch=width===390;
  const context=await webkitBrowser.newContext({viewport:{width,height:844},hasTouch:touch,isMobile:touch});
  try{
   await context.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if(u.origin!==fixtureOrigin)return route.abort();
    const name=u.pathname.slice(1);
    const allowed=name==='levels.html'||/^styles\/[a-z0-9._-]+\.css$/i.test(name)||['js/beagu-level-guide-v1.js','js/beagu-rotary-picker-v1.js'].includes(name);
    if(!allowed||!fs.existsSync(path.join(root,name)))return route.fulfill({status:204,body:''});
    return route.fulfill({path:path.join(root,name),contentType:name.endsWith('.css')?'text/css':name.endsWith('.js')?'application/javascript':'text/html'});
   });
   const page=await context.newPage();
   await page.goto(fixtureOrigin+'/levels.html',{waitUntil:'domcontentloaded'});
   const shell=page.locator('.beagu-rotary-shell[data-rotary-kind="level"]');
   await shell.waitFor({state:'visible'});
   const cards=page.locator('.beagu-level-guide-card');
   assert.equal(await cards.count(),4); // v2.02.31: Lv.3(EXP 400) 안내 카드 추가로 4장
   // v2.02.28n(배치 13차) 레벨 안내 재정비: Lv.0 카드 제목이 「둘러보기」 → 「회원증 보유 · 기본 공개」.
   assert.equal(await cards.filter({hasText:'회원증 보유 · 기본 공개'}).isVisible(),true);
   await page.evaluate(()=>{document.getElementById('beaguLevelState').dataset.level='2';window.dispatchEvent(new Event('beagu:level-state-updated'));});
   assert.equal(await page.locator('.beagu-level-guide-card[data-tier="2"]').isVisible(),true);
   assert.equal(await page.locator('.beagu-level-guide-card[data-tier="0"]').isVisible(),false);
   assert.equal(await page.locator('.beagu-level-guide-card[data-tier="2"] .beagu-level-guide-action').getAttribute('href'),'challenge.html');
   // v2.02.31: 카드가 4장(Lv.0~3)이 되면서 회전창은 center·previous·next 3개만 보인다.
   // 현재 선택(2)에서 next(3) → next(0) 두 번 이동해 Lv.0으로 돌아온다(모바일은 화살표 숨김).
   for(let step=0;step<2;step++){
    if(touch){
      await shell.locator('.beagu-rotary-options > button[data-rotary-pos="next"]').first().tap();
    }else{
      await shell.locator('.beagu-rotary-arrow').last().click();
    }
    await page.waitForTimeout(300);
   }
   assert.equal(await page.locator('.beagu-level-guide-card[data-tier="0"]').isVisible(),true);
   assert.equal(await page.locator('#beaguLevelState').getAttribute('data-level'),'2');
   assert.equal(await page.locator('#levelGuideCurrent').innerText(),'현재 Lv.2');
   assert.equal(await page.locator('.beagu-level-guide-card[data-tier="0"] .beagu-level-guide-action').getAttribute('href'),'search.html');
   await page.evaluate(()=>{document.getElementById('beaguLevelState').dataset.level='1';window.dispatchEvent(new Event('beagu:level-state-updated'));});
   assert.equal(await page.locator('.beagu-level-guide-card[data-tier="0"]').isVisible(),true,'manual selection survives verified-state update');
   assert.equal(await page.locator('#levelGuideCurrent').innerText(),'현재 Lv.1');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
   console.log('rotary actual level-guide WebKit fixture',width);
  }finally{await context.close()}
 }
}finally{await webkitBrowser.close()}
