const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const read=p=>fs.readFileSync(p,'utf8'),origin='https://likes-fixture.invalid',key='beagu-level-session-v1';
const a='a'.repeat(64),b='b'.repeat(64),c='c'.repeat(64),d='d'.repeat(64);
const schools=Array.from({length:25},(_,i)=>({school_id:String(i+1).padStart(7,'0'),school_name:'검증학교 '+String(i+1).padStart(2,'0')}));
const votes=new Map(schools.map(s=>[s.school_id,new Set()]));
const owner=t=>t===a||t===b?'owner':t===c?'other':t===d?'lv1':null;
(async()=>{const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});try{
let writes=0,hold=null,failNext=false,day='2026-12-15',history=0;const requests=[];
const route=async r=>{
 const u=new URL(r.request().url());
 if(u.origin===origin)return r.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width,initial-scale=1"><div id="cards"></div><div id="sort"></div>'});
 if(!u.pathname.endsWith('/beagu-level-api'))return r.abort();
 const headers={'access-control-allow-origin':origin,'access-control-allow-headers':'*','access-control-allow-methods':'POST,OPTIONS','content-type':'application/json'};
 if(r.request().method()==='OPTIONS')return r.fulfill({status:204,headers});
 const body=r.request().postDataJSON(),token=r.request().headers()['x-beagu-session']||'',who=owner(token);requests.push({action:body.action,token});
 const state=ids=>({day,canLike:!!who,schools:ids.map(school_id=>({school_id,likes:history+votes.get(school_id).size,liked:!!who&&votes.get(school_id).has(who)}))});
 const reply=(data,status=200)=>r.fulfill({status,headers,body:JSON.stringify(data)});
 if(body.action==='school_like_state'){const snapshot=state(body.schoolIds);if(hold&&token===a){const gate=hold;hold=null;await gate.wait;}return reply(snapshot);}
 if(body.action==='school_like_set'){
  if(!who)return reply({error:'LV1_REQUIRED'},403);
  assert.deepEqual(Object.keys(body).sort(),['action','day','liked','schoolId']);assert.equal(body.day,day);
  writes++;votes.get(body.schoolId)[body.liked?'add':'delete'](who);
  if(failNext){failNext=false;return r.abort();}
  return reply(state([body.schoolId]));
 }
 if(body.action==='public_school_like_search'){const ordered=schools.map(s=>({...s,like_count:votes.get(s.school_id).size})).sort((x,y)=>(body.direction==='asc'?1:-1)*(x.like_count-y.like_count)||x.school_id.localeCompare(y.school_id));return reply({schools:ordered.slice(body.page*20,body.page*20+20),total:25});}
 return r.abort();
};
async function open(t,mobile=false,existing){
 const ctx=existing||await browser.newContext({viewport:{width:mobile?390:1100,height:800},hasTouch:mobile,isMobile:mobile});if(!existing)await ctx.route('**/*',route);
 const p=await ctx.newPage();p.setDefaultTimeout(6500);await p.goto(origin);await p.evaluate(({t,key})=>{if(t)localStorage.setItem(key,t)},{t,key});
 for(const path of ['js/school-likes-v1.js','js/school-search-card-v1.js'])await p.addScriptTag({content:read(path)});
 for(const path of ['styles/school-search-card-v1.css','styles/school-view-counts-v1.css','styles/school-glory-v1.css','styles/school-likes-v1.css'])await p.addStyleTag({content:read(path)});
 await p.evaluate(s=>{for(const item of [s,s]){const card=document.createElement('article');document.querySelector('#cards').append(card);BeaguSchoolSearchCard.addHeader(card,item);}return BeaguSchoolLikes.refreshCards()},schools[24]);
 assert.equal(await p.locator('.school-card-heading .school-data-report').count(),0);
 await p.evaluate(s=>{const footer=document.createElement('div');footer.className='school-report-footer';footer.append(BeaguSchoolSearchCard.createReportFlag(s));document.querySelector('#cards').append(footer)},schools[24]);
 assert.equal(await p.locator('.school-report-footer button').innerText(),'자료 오류 신고');
 const hearts=p.locator('[data-school-like-id]');assert.equal(await hearts.count(),2);
 const subscriptions=p.locator('.school-card-controls > .school-subscribe');
 assert.deepEqual(await subscriptions.allTextContents(),['+ 구독','+ 구독']);
 const browserState=()=>p.evaluate(()=>[location.href,JSON.stringify(localStorage),JSON.stringify(sessionStorage)]);
 const before=await browserState(),requestCount=requests.length;
 if(mobile)await subscriptions.first().tap();else await subscriptions.first().press('Enter');
 assert.equal(await p.locator('#schoolSubscriptionNotice:visible').innerText(),'구독 기능을 불러오지 못했습니다. 새로고침해 주세요.');
 assert.deepEqual(await browserState(),before,'subscription never navigates or persists a record');
 assert.equal(requests.length,requestCount,'subscription does not use the heart transport');
 assert.deepEqual(await p.locator('.school-card-heading .school-count-pair').first().evaluate(n=>[...n.children].map(x=>x.className)),['school-like-button','school-view-count']);
 // Actual CSS geometry at narrow and wide sizes, including long school name and six-digit counters.
 await p.evaluate(()=>{for(const card of document.querySelectorAll('#cards article')){card.className='school-card school-glory-card';card.style.width='min(100%, 220px)';card.querySelector('.school-name-text').textContent='아주긴검증용초등학교이름';card.querySelector('.school-view-number').textContent='123,456';}});
 const geometry=await p.locator('.school-count-pair').first().evaluate(n=>{const h=n.querySelector('.school-like-button').getBoundingClientRect(),v=n.querySelector('.school-view-count').getBoundingClientRect();return {sameLine:Math.abs((h.top+h.bottom)/2-(v.top+v.bottom)/2)<2,ordered:h.right<=v.left+1,wrap:getComputedStyle(n).flexWrap,direction:getComputedStyle(n).flexDirection}});assert.deepEqual(geometry,{sameLine:true,ordered:true,wrap:'nowrap',direction:'row'});
 return {ctx,p,hearts};
}
const first=await open('',true);assert.equal(await first.hearts.first().isEnabled(),true);assert.equal(await first.hearts.first().getAttribute('data-like-locked'),'true');assert.equal(await first.p.locator('.school-like-count').first().innerText(),'0');
const expectState=(page,pressed,count)=>page.waitForFunction(([pressed,count])=>{
 const nodes=[...document.querySelectorAll('[data-school-like-id]')];
 return nodes.length>0&&nodes.every(b=>b.getAttribute('aria-pressed')===String(pressed)&&!b.disabled&&b.querySelector('.school-like-count').textContent===String(count));
},[pressed,count]);
await first.hearts.first().tap();
assert.match(await first.p.locator('#beaguSchoolLikeGuide').innerText(),/레벨 1/);
assert.equal(await first.p.locator('#beaguSchoolLikeGuide a').getAttribute('href'),'/go/survey/');
const desktopLower=await open('');await desktopLower.hearts.first().hover();
assert.match(await desktopLower.p.locator('#beaguSchoolLikeHoverGuide').innerText(),/레벨 1/);
assert.equal(await desktopLower.hearts.first().getAttribute('title'),null);
await desktopLower.hearts.first().click();assert.equal(writes,0);await desktopLower.p.keyboard.press('Escape');
assert.equal(await desktopLower.p.locator('#beaguSchoolLikeGuide').isVisible(),false);
const lower=await open(d,true),tab=await open(d,true,lower.ctx);
await lower.hearts.first().evaluate(b=>{b.click();b.click();});
await expectState(tab.p,true,1);await expectState(lower.p,true,1);assert.equal(writes,1);
await tab.hearts.last().tap();await expectState(lower.p,false,0);await expectState(tab.p,false,0);
failNext=true;await lower.hearts.first().tap();await expectState(lower.p,true,1);await expectState(tab.p,true,1);
await tab.p.reload();
await tab.p.addScriptTag({content:read('js/school-likes-v1.js')});
await tab.p.evaluate(()=>{document.body.append(BeaguSchoolLikes.create('0000025'));return BeaguSchoolLikes.refreshCards();});
await expectState(tab.p,true,1);
await tab.p.locator('[data-school-like-id]').click();await expectState(lower.p,false,0);
assert.equal(writes,4);const prior=writes;
const earned=await open(a,true);assert.equal(await earned.hearts.first().isEnabled(),true);
await earned.hearts.first().tap();await earned.p.waitForFunction(()=>[...document.querySelectorAll('[data-school-like-id]')].every(b=>b.getAttribute('aria-pressed')==='true'&&!b.disabled&&b.querySelector('.school-like-count').textContent==='1'));
assert.equal(writes,prior+1);
const second=await open(b);assert.equal(await second.hearts.first().isEnabled(),true);assert.equal(await second.hearts.first().getAttribute('aria-pressed'),'true');assert.equal(writes,prior+1);
const different=await open(c);assert.equal(await different.hearts.first().isEnabled(),true);await different.hearts.first().click();await different.p.waitForFunction(()=>document.querySelector('.school-like-count').textContent==='2');assert.equal(writes,prior+2);
await first.p.evaluate(()=>BeaguSchoolLikes.refreshCards());assert.equal(await first.p.locator('.school-like-count').first().innerText(),'2');assert.equal(await first.hearts.first().getAttribute('aria-pressed'),'false');
for(const actor of [first,lower]){const result=await actor.p.evaluate(()=>BeaguSchoolLikes.search({searchText:'',region:'부산',office:'',direction:'desc',page:0}));assert.equal(result.schools[0].school_id,'0000025');assert.equal(result.schools.length,20);assert.equal(result.total,25);assert.equal(requests.filter(r=>r.action==='public_school_like_search').at(-1).token,'');}
const ordered=await earned.p.evaluate(()=>BeaguSchoolLikes.search({searchText:'',region:'부산',office:'',direction:'desc',page:0}));assert.equal(ordered.schools[0].school_id,'0000025');assert.equal(ordered.schools.length,20);assert.equal(ordered.total,25);
const next=await earned.p.evaluate(()=>BeaguSchoolLikes.search({searchText:'',region:'부산',office:'',direction:'desc',page:1}));assert.equal(next.schools.length,5);assert(!next.schools.some(s=>s.school_id==='0000025'));
let release;hold={wait:new Promise(r=>release=r)};const before=requests.length;
await earned.p.evaluate(()=>{void BeaguSchoolLikes.refreshCards()});await earned.p.waitForTimeout(150);assert(requests.length>before);
await earned.p.evaluate(key=>{localStorage.removeItem(key);window.dispatchEvent(new Event('beagu:level-state-change'))},key);
await earned.p.waitForFunction(()=>document.querySelector('[data-school-like-id]').getAttribute('aria-pressed')==='false');
release();await earned.p.waitForTimeout(100);assert.equal(await earned.hearts.first().getAttribute('aria-pressed'),'false');assert.equal(await earned.hearts.first().isEnabled(),true);assert.equal(await earned.hearts.first().getAttribute('data-like-locked'),'true');await earned.hearts.first().tap();assert.equal(await earned.p.locator('#beaguSchoolLikeGuide').isVisible(),true);assert.equal(writes,prior+2);
// The KST boundary invalidates today's state, never yesterday's total.
await second.p.clock.setFixedTime(new Date('2026-12-15T15:00:00.050Z'));
day='2026-12-16';history=2;votes.get('0000025').clear();
await second.p.evaluate(()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
await expectState(second.p,false,2);await second.hearts.first().click();await expectState(second.p,true,3);
await second.hearts.first().click();await expectState(second.p,false,2);
for(const item of [first,desktopLower,lower,earned,second,different])await item.ctx.close();
console.log('PASS hearts layout, Lv0 survey, verified daily state, taps, two tabs, reload, lost response, sorting, stale logout, next KST day');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
