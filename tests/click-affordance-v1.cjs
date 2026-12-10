/* Real-browser checks for the existing shared hover CSS; reuse browser-ui CI. */
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
module.exports=async function checkClickAffordance(browser,root){
 const read=p=>fs.readFileSync(path.join(root,p),'utf8');
 const extract=s=>s.match(/\/\* BEGIN beagu-click-affordance-v1:[\s\S]*?\/\* END beagu-click-affordance-v1 \*\/\n/)[0];
 const shared=read('styles/beagu-harmonious-court-v11500.css'),layout=read('styles/beagu-page-layout-v1.css');
 assert.equal(extract(shared),extract(layout),'shared hover rules must remain identical, no extra network request');
 const pages=fs.readdirSync(root).filter(p=>p.endsWith('.html')).concat(['go/index.html','go/survey/index.html','go/archive/index.html','go/game-end/index.html','go/game/index.html','go/legacy/index.html','r/index.html','js/challenge.html']);
 for(const p of pages)assert.match(read(p),/styles\/beagu-(?:harmonious-court-v11500|page-layout-v1)\.css/,'click affordance stylesheet for '+p);
 const fixture='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px sans-serif;margin:20px}a{text-decoration:none;color:#344d78}button,select,input{cursor:default}#svgpath{stroke:#ccc;stroke-width:1}#svgpath:hover,#svgpath:focus-visible{stroke:#173c91;stroke-width:2.4}article{padding:15px;margin:10px 0;border:1px solid #ddd}#static{display:inline-block}#metric{border:0;background:transparent}#locked{cursor:default}p{margin:14px 0}</style><p><a id="link" href="#ok">학교 이름</a></p><p><button id="metric" class="beagu-metric-link">28.9%</button> <strong id="static">17명</strong></p><p><button id="action">열람</button> <button id="disabled" disabled>비활성</button> <a id="locked" href="#ok" aria-disabled="true">잠금</a></p><article id="card" class="school-card-clickable"><p id="cardText">학교 정보</p><button id="inner">별도 버튼</button><section class="school-detail" id="excluded">상세 내부 비클릭</section></article><article id="plain">일반 상자</article><p><span id="role" role="link" tabindex="0">이동</span></p><details><summary id="summary">자료 해석</summary></details><p id="dynamicHost"></p><p><select id="select"><option>규모</option></select><input id="check" type="checkbox"><input id="radio" type="radio"></p><section aria-disabled="true"><a id="disabledChild" href="#ok">잠긴 링크</a></section><article role="button" id="roleBox" tabindex="0"><p id="roleText">상자</p><a id="nestedLink" href="#ok">별도 이동</a></article><nav id="reportDetailJumps" style="display:flex;overflow:hidden"><a id="rail" href="#ok">기본정보</a></nav><svg width="50" height="50" viewBox="0 0 50 50"><path id="svgpath" role="button" tabindex="0" d="M2 2H48V48H2Z"/></svg>';
 const style=el=>el.evaluate(e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return {cursor:s.cursor,outline:s.outlineStyle,width:s.outlineWidth,offset:s.outlineOffset,stroke:s.strokeWidth,underline:s.textDecorationLine,rect:[r.width,r.height]};});
 for(const [width,touch] of [[1280,false],[390,true]]){
  const context=await browser.newContext({viewport:{width,height:900},hasTouch:touch,isMobile:touch});
  try{
   await context.route('**/*',route=>route.abort());
   const page=await context.newPage();await page.setContent(fixture);
   // Both exact production entry points load on many screens. Test the full CSS cascade.
   await page.addStyleTag({content:shared});await page.addStyleTag({content:layout});
   assert.equal(await page.evaluate(()=>matchMedia('(hover:hover) and (pointer:fine)').matches),!touch);
   await page.evaluate(()=>{const b=document.createElement('button');b.id='dynamic';b.textContent='동적 버튼';document.querySelector('#dynamicHost').append(b);});
   if(!touch){
    for(const sel of ['#link','#metric','#action','#role','#summary','#dynamic','#select','#check','#radio','#rail']){
     const el=page.locator(sel),before=await style(el);await el.hover();const after=await style(el);
     assert.equal(after.cursor,'pointer',sel);assert.equal(after.outline,'solid',sel);assert.equal(after.width,'2px',sel);assert.deepEqual(after.rect,before.rect,'hover must not reflow '+sel);
     if(['#link','#metric'].includes(sel))assert.match(after.underline,/underline/,sel);
    }
    for(const sel of ['#static','#plain','#disabled','#locked','#disabledChild']){
     const el=page.locator(sel);await el.hover();const after=await style(el);
     assert.notEqual(after.cursor,'pointer',sel);assert.equal(after.outline,'none',sel);
    }
    await page.locator('#cardText').hover();assert.equal((await style(page.locator('#card'))).outline,'solid');
    await page.locator('#inner').hover();assert.equal((await style(page.locator('#card'))).outline,'none');assert.equal((await style(page.locator('#inner'))).outline,'solid');
    await page.locator('#excluded').hover();assert.equal((await style(page.locator('#card'))).outline,'none');
    await page.locator('#roleText').hover();assert.equal((await style(page.locator('#roleBox'))).outline,'solid');
    await page.locator('#nestedLink').hover();assert.equal((await style(page.locator('#roleBox'))).outline,'none');assert.equal((await style(page.locator('#nestedLink'))).outline,'solid');
    await page.locator('#rail').hover();assert.equal((await style(page.locator('#rail'))).offset,'-2px','rail cue remains inside scrollport');
    await page.locator('#svgpath').hover();assert.equal((await style(page.locator('#svgpath'))).outline,'none');assert.equal((await style(page.locator('#svgpath'))).stroke,'2.4px','map stroke preserved');
    await page.mouse.move(width-2,2);await page.locator('#link').focus();assert.equal((await style(page.locator('#link'))).outline,'solid');
   }else{
    await page.locator('#metric').tap();assert.equal((await style(page.locator('#metric'))).underline,'none','no sticky mouse hover on touch');
    assert.equal((await style(page.locator('#plain'))).outline,'none');
   }
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }finally{await context.close();}
 }
 console.log('PASS shared clickable hover: '+pages.length+' HTML entry points, desktop semantics, dynamic buttons, disabled/static, nested cards, keyboard, touch');
};
