'use strict';
// Synthetic directory and public participation responses. Do not contact production.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
const rows=[
 ['7331195','인천부현초등학교','인천','인천광역시서부교육지원청','공립'],
 ['B000001','인천동명초등학교','인천','인천광역시서부교육지원청','공립'],
 ['B000002','인천동명초등학교','강원','강릉교육지원청','공립'],
 ['B000003','인천학교이름이긴초등학교','인천','인천광역시서부교육지원청','공립'],
 ['7441058','대전대흥초등학교','대전','대전광역시동부교육지원청','공립']
];
const directory={schema_version:2,source:'public.schools',generated_at:'2026-12-15',count:rows.length,rows};
const html=`<style>*{box-sizing:border-box}body{margin:0;padding:8px}form{width:100%;max-width:540px}</style>
 <body class="beagu-ui-page beagu-minimal-home"><form class="beagu-home-school-search"><input id="homeSchoolSearch"></form>
 <div id="beaguUnifiedToolbar"></div><div id="beaguUnifiedCards"></div>
 <div id="beaguUnifiedSuggestions" hidden></div><div id="beaguUnifiedHeading"></div>
 <div id="beaguUnifiedSettings"></div><div id="beaguUnifiedSubfilters"></div>
 <div id="beaguUnifiedProtected"></div><div id="beaguRegionPersonalFeed"><input data-region-query></div>`;
async function run(browser,width,failures){
 const page=await browser.newPage({viewport:{width,height:780},hasTouch:width<768});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.route('**/*',r=>r.abort());
  await page.setContent(html);
  for(const file of ['beagu-honor-v12311','beagu-game-medals-v12304','beagu-first-participation-v1','unified-discovery-v1','beagu-region-honor-v1']){
   await page.addStyleTag({content:read('styles/'+file+'.css')});
  }
  await page.evaluate(({directory,failures})=>{
   window.SUPABASE_URL='https://public-fixture.invalid';window.SUPABASE_PUBLISHABLE_KEY='fixture';
   window.reads=0;window.staticReads=0;
   window.fetch=async(url,options)=>{
    if(url.includes('public-compare-school-directory'))return {ok:true,json:async()=>directory};
    if(url.includes('public-2023-2025')){
     window.staticReads++;
     return {ok:true,json:async()=>({schoolIdsByYear:{2023:['7331195','B000001','7441058'],2024:['7331195'],2025:['7331195','B000001']}})};
    }
    if(url.includes('beagu_home_cumulative_stats')&&options.credentials==='omit'){
     const n=++window.reads;
     await new Promise(resolve=>setTimeout(resolve,50));
     return {ok:n>failures,json:async()=>[{participation2026:{year:2026,scope:'public_valid_school_participation_v1',status:'complete',revision:'0'.repeat(32),schoolIds:['7331195','B000003']}}]};
    }
    throw Error('unexpected request');
   };
   const categories=Object.fromEntries(['total','volleyFastest','volleyScore','runScore'].map(key=>[key,[{schoolId:'7331195',schoolName:'인천부현초등학교',rank:1,value:20}]]));
   window.BeaguOfficialSchoolRankReader=async()=>({scope:'verified_complete',categories});
  },{directory,failures});
  for(const file of ['beagu-honor-core-v12310','beagu-honor-ui-v12311','beagu-first-participation-v1','beagu-game-medals-v12304','beagu-game-rank-snapshot-v12304','personal-discovery-v1','beagu-region-honor-v1','unified-discovery-v1']){
   await page.addScriptTag({content:read('js/'+file+'.js')});
  }
  const input=page.locator('#homeSchoolSearch'),box=page.locator('#beaguUnifiedSuggestions');
  await input.fill('강원');
  await page.evaluate(()=>{window.old=window.document.querySelector('.region-honor-preview');});
  await input.fill('인천');
  const state=failures>1?'unavailable':'ready';
  await page.waitForFunction(state=>document.querySelectorAll('#beaguUnifiedSuggestions .region-honor-preview[data-state='+state+']').length===6,state,{timeout:3000});
  assert.deepEqual(await page.evaluate(()=>[window.reads,window.staticReads]),[Math.min(failures+1,2),1]);
  assert.ok(await page.evaluate(()=>!window.old.isConnected));
  assert.equal(await box.locator('button button,button a').count(),0);
  async function checkFirst(id,kind){
   const mark=box.locator('.honor-preview-first');
   assert.equal(await mark.count(),1);
   assert.equal(await mark.getAttribute('data-first-kind'),kind);
   assert.equal(await mark.innerText(),'');
   assert.ok(await mark.evaluate((el,id)=>{
    const first=window.BeaguFirstParticipation.get(id);
    return el.title.includes(first.title)&&el.title.includes(first.description)&&el.parentNode.getAttribute('aria-label').includes(first.description);
   },id));
   return mark.locator('svg').evaluate(el=>el.outerHTML);
  }
  const annualIcon=await checkFirst('7331195','first-year');
  assert.equal(await box.locator('.honor-preview-trophy').count(),4);
  assert.equal(await box.locator('.unified-suggestion-context').count(),2);
  assert.ok(await box.locator('button').evaluateAll(xs=>xs.every(x=>x.scrollWidth<=x.clientWidth+1&&x.querySelector('.region-honor-preview').getBoundingClientRect().width>=42&&document.getElementById(x.getAttribute('aria-describedby'))?.getAttribute('aria-label'))));
  if(failures>1){
   assert.equal(await box.locator('.beagu-honor-medal').count(),0);
   assert.equal(await box.locator('.honor-preview-participation').allTextContents().then(xs=>xs.filter(x=>x==='미확인').length),6);
  }else{
   assert.equal(await box.locator('[data-kind=school] .beagu-honor-medal').count(),4);
   assert.equal(await box.locator('[data-kind=region] .region-honor-stack').count(),2);
   for(const m of ['sprout','certificate','bronze','gold'])assert.equal(await box.locator('[data-kind=school] .honor-'+m).count(),1);
   await input.fill('대전대흥');
   assert.notEqual(await checkFirst('7441058','first-ever'),annualIcon);
   await input.fill('대한민국');
   await box.locator('[data-scope=national] .region-honor-stack').waitFor();
   assert.equal(await box.locator('.region-honor-stack > *').count(),3);
  }
  if(failures===0){
   // Revoke the actual shared loader in flight, then simulate a transient failure
   // during restore and an older response that resolves last.
   await page.evaluate(()=>{
    let resolve;
    const stale=new Promise(done=>resolve=done);
    window.ranksRead=0;window.completeOld=resolve;
    const loader=BeaguGameRankSnapshot.createLoader(async()=>{
     const n=++window.ranksRead;
     if(n===1)await stale;
     if(n===2)throw Error('TRANSIENT');
     return window.BeaguOfficialSchoolRankReader();
    });
    window.BeaguGameRankUI={loader};
    for(const type of ['pagehide','beagu:level-state-change','beagu:participation-logged-out'])window.addEventListener(type,loader.clear);
   });
   await input.fill('인천부현');
   await page.waitForFunction(()=>window.ranksRead===1);
   await page.evaluate(()=>{
    window.dispatchEvent(new Event('pagehide'));
    window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
   });
   await page.waitForFunction(()=>document.querySelectorAll('#beaguUnifiedSuggestions .honor-preview-trophy').length===4);
   assert.equal(await page.evaluate(()=>window.ranksRead),3);
   await page.evaluate(()=>{
    window.completeOld();
    for(const event of ['beagu:participation-logged-out','beagu:participation-authenticated','beagu:level-state-change'])
     window.dispatchEvent(new Event(event));
    document.dispatchEvent(new Event('visibilitychange'));
   });
   await page.waitForFunction(()=>window.ranksRead>=4);
   await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
   assert.equal(await box.locator('.honor-preview-trophy').count(),4);
   assert.equal(await box.locator('.beagu-honor-medal').count(),1);
   await checkFirst('7331195','first-year');
   const tip=page.locator('.beagu-first-participation-tooltip');
   await input.press('ArrowDown');
   await tip.waitFor({state:'visible'});
   assert.match(await tip.innerText(),/2026년/);
   await page.keyboard.press('Escape');
   assert.ok(await box.isHidden()&&await tip.isHidden());
   await input.fill('대전대흥');
   const glyph=box.locator('.honor-preview-first');
   if(width<768)await glyph.tap();else await glyph.hover();
   await tip.waitFor({state:'visible'});
   assert.match(await tip.innerText(),/2023년/);
   assert.ok(await box.isVisible(),'touching a medal does not choose a school');
   await input.fill('대한민국');
   await tip.waitFor({state:'hidden'});
  }
  await input.press('ArrowDown');
  assert.equal(await box.locator('button:focus').count(),1);
  await page.keyboard.press('Escape');
  assert.ok(await box.isHidden());
  assert.deepEqual(errors,[]);
 }finally{await page.close();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
 try{
  for(const width of [320,390,1280])for(const failures of [0,1,2])await run(browser,width,failures);
  console.log('PASS school/region suggestion honors, 9 viewport and recovery cases');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
