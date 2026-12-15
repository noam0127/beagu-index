'use strict';
// Exercise actual navigation and all public dialogs without contacting a live API.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,webkit}=require('playwright');
const {school,origin,serveFixture,fixtureApi,settle}=require('./desktop-service-menu-browser.cjs').fixture;
const out=process.env.BEAGU_TOGETHER_CAPTURES;
const sample={...school,school_id:'7441058',school_name:'대전대흥초등학교',sido:'대전',sido_standard:'대전',support_office:'대전광역시동부교육지원청',address:'대전광역시 중구 대흥길 3'};
async function verify(browser,width){
 const mobile=width<=768,errors=[];
 const page=await browser.newPage({viewport:{width,height:mobile?844:960},hasTouch:mobile,reducedMotion:'reduce'});
 page.setDefaultTimeout(15000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('dialog',d=>{errors.push(d.type());void d.dismiss();});
 const el=s=>page.locator(s),click=s=>mobile?el(s).tap():el(s).click();
 const more=()=>click('#reportDockMore');
 const action=async id=>{if(mobile)await more();await click('#reportDock'+id);};
 async function check(name){
  await settle(page);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&
   [...document.querySelectorAll('dialog[open]')].every(d=>d.scrollWidth<=d.clientWidth+1)),width+' '+name);
  if(out){
   fs.mkdirSync(out,{recursive:true});
   await page.mouse.move(0,0);
   await page.screenshot({path:path.join(out,width+'-'+name+'.png'),animations:'disabled'});
  }
 }
 try{
  await page.route('**/*',route=>serveFixture(route,sample));
  await page.addInitScript(fixtureApi,sample);
  await page.goto(origin+'/school-report.html?school_id='+sample.school_id);
  await el('#reportSimilarSchools .school-card').nth(5).waitFor();
  await el('#reportSchoolBasics .school-subscribe').waitFor();
  await el('#reportPublicBasics2026 .beagu-metric-link').first().waitFor();
  await check('detail');
  await more();
  assert.equal(await el('#reportDockMoreTitle').textContent(),sample.school_name);
  const menu=el('#reportDockMoreDialog');
  assert.equal(await menu.locator('a:visible,button:visible').count(),mobile?12:8);
  assert.equal(await el('#reportDockMoreParticipation').getAttribute('href'),'/go/survey/');
  assert.equal(await el('#reportDockMoreGame').getAttribute('href'),'teacher-volleyball.html?school_id='+sample.school_id);
  const comparison=new URL(await el('#reportDockMoreCompare').getAttribute('href'),origin);
  assert.equal(comparison.pathname,'/statistics.html');
  assert.match(comparison.searchParams.get('compare'),/^7441058:202[3-6]$/);
  await check('more');
  await click('#reportDockMoreFlag');
  await el('dialog.beagu-civic-panel').waitFor();
  await el('dialog.beagu-civic-panel select').selectOption({label:'학교 시설'});
  await check('report');
  await click('dialog.beagu-civic-panel [data-close]');
  await more();await click('#reportDockMoreHelp');
  await click('#infoDialog details:first-of-type summary');
  await check('guide');await click('#closeDialog');
  await action('Compare');await el('.beagu-metric-dialog select').first().waitFor();
  await check('comparison');
  await page.getByRole('button',{name:'닫기',exact:true}).filter({visible:true}).first().click();
  await action('Share');await el('#schoolShareDialog').waitFor();
  await check('share');await click('#schoolShareDialog header button');
  await more();await click('#reportDockMoreSearch');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'schoolInput');
  await el('#schoolInput').blur();
  await action('Question');
  await page.waitForURL(origin+'/faq.html');
  const faq=el('#schoolFaq details');
  assert.equal(await faq.count(),7);
  for(let i=0;i<7;i++){
   const item=faq.nth(i),summary=item.locator('summary');
   await summary.click();assert.equal(await item.locator('p').isVisible(),true);
   if(i===0)await check('faq');
   await summary.click();assert.equal(await item.locator('p').isVisible(),false);
  }
  assert.equal(await el('main[data-editorial-paused="true"]').count(),1);
  assert.equal(await el('main form,main textarea').count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS school menus, dialogs, FAQ',width);
 }finally{await page.close();}
}
(async()=>{
 const safari=process.argv.includes('--webkit');
 const browser=await (safari?webkit:chromium).launch(safari?{}:{executablePath:process.env.BEAGU_CHROMIUM_PATH||undefined});
 try{for(const width of [390,1440,320])await verify(browser,width);}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
