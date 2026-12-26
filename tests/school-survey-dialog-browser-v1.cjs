'use strict';
// Exercise real canvas, image downloads, QR anchors and the candidate's own survey landing.
// Clipboard and Web Share payloads are intercepted. No external traffic or form submission.
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const base='https://baeguindex.com';
const directory=require('../data/public-compare-school-directory-v1.json');
const config=require('../assets/school-survey-prefill-2026-v1.json');
const {resolve}=require('../js/beagu-school-survey-prefill-v1.js');
const qr=require('../js/beagu-school-survey-qr-v13508.js');
const read=p=>fs.readFileSync(p,'utf8'),out=process.env.BEAGU_SHARE_CAPTURES;
const now=Date.parse('2026-12-15T12:00:00+09:00');
const scripts=new Set(['beagu-honor-core-v12310','beagu-honor-ui-v12311','beagu-first-participation-v1',
 'beagu-game-medals-v12304','beagu-honor-photo-v1290601',
 'beagu-game-rank-ui-v12304','beagu-game-rank-snapshot-v12304','beagu-game-medal-placement-v12304',
 'beagu-region-honor-v1','school-search-card-v1','master-percentiles-v1.2','beagu-card-report-analysis-v1',
 'beagu-report-action-dock-v1','beagu-detail-rails-v1','beagu-rotary-picker-v1',
 '2026-approved-question-results','2026-questionnaire-options-v1.2','public-school-basics-2026-v1','beagu-survey-fold-v1','beagu-school-survey-qr-v13508',
 'beagu-school-survey-prefill-v1','beagu-school-share-v1','beagu-school-survey-dialog-v1']);
const report=read('school-report.html');
const html=report.replace(/<script [^>]*src="([^"?]+)[^"]*"[^>]*><\/script>/gi,
 (tag,path)=>scripts.has(path.slice(3,-3))?tag:'');
async function run(browser,width,id){
 const mobile=width<600,ctx=await browser.newContext({viewport:{width,height:mobile?680:900},acceptDownloads:true,hasTouch:mobile,isMobile:mobile});
 const page=await ctx.newPage(),errors=[],attempts=[];
 page.on('pageerror',error=>errors.push(error.message));page.setDefaultTimeout(18000);
 const school=resolve(id,directory,config,now),name=school.name;
 const publicURL=qr.schoolURL(id),reportURL=base+'/school-report.html?school_id='+id;
 const button=(dialog,name)=>dialog.getByRole('button',{name,exact:true});
 const fit=async dialog=>assert.ok(await dialog.evaluate(el=>el.getBoundingClientRect().left>=0&&el.getBoundingClientRect().right<=innerWidth&&el.scrollWidth<=el.clientWidth+1));
 async function save(dialog,label,kind,w){
  const event=page.waitForEvent('download');await button(dialog,label).click();
  const file=await event,bytes=fs.readFileSync(await file.path());
  assert.ok(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')));assert.equal(bytes.readUInt32BE(16),w);
  if(out)await file.saveAs(out+'/'+kind+'-'+width+'.png');
  await file.delete();
 }
 try{
  await ctx.addInitScript(({now,school})=>{
   Date.now=()=>now;
   const id=school.id;
   const row={school_id:id,school_name:school.name,sido:school.region,support_office:school.office,status:'운영',establishment:'공립'};
   window.supabaseClient={from:table=>{
    const data=table==='schools'?row:table==='beagu_2025_empirical_percentiles'?{national_percentile:67}:[];
    const query=new Proxy({then:resolve=>resolve({data,error:null})},{get:(t,key)=>key in t?t[key]:()=>query});return query;
   }};
   window.BeaguSchoolLikes={create:()=>document.createElement('button'),refreshCards(){}};
   window.BeaguSchoolViewCounts={refreshOne(){}};
   window.BeaguSchoolGamePoints={readTotals:async()=>new Map([[id,750]])};
   window.BeaguOfficialSchoolRankReader=async()=>({scope:'verified_complete',categories:{
    total:[{schoolId:id,schoolName:'PRIVATE_FIXTURE',rank:1,value:70000}],volleyScore:[],volleyFastest:[],runScore:[]
   }});
  },{now,school});
  await ctx.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname.slice(1);
   if(req.method()!=='GET'){attempts.push(req.method());return route.abort();}
   if(u.origin==='https://docs.google.com'){
    attempts.push(u.href);assert.equal(req.headers().referer,undefined);
    return route.fulfill({contentType:'text/html',body:'<p>Form destination</p>'});
   }
   if(u.origin!==base)return route.abort();
   if(p==='school-report.html')return route.fulfill({contentType:'text/html',body:html});
   if(p==='participate.html'||p==='survey.html')return route.fulfill({contentType:'text/html',body:read(p)});
   if(p.startsWith('js/')&&!scripts.has(p.slice(3,-3)))return route.fulfill({contentType:'application/javascript',body:''});
   if(/^(js|styles|data|assets)\//.test(p)&&fs.existsSync(p))return route.fulfill({path:p});
   return route.abort();
  });
  await page.goto(reportURL+'&ref=private&uuid=private&token=PRIVATE_FIXTURE#private');
  await page.waitForSelector('#reportActionDock:not([hidden])');
  await page.evaluate(()=>{
   document.querySelector('#mainContent').append('PRIVATE_FIXTURE');window.paint=[];window.copied='';window.shared=null;
   Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>window.copied=value}});
   Object.defineProperty(navigator,'share',{configurable:true,value:async value=>window.shared=value});
   const fill=CanvasRenderingContext2D.prototype.fillText;
   CanvasRenderingContext2D.prototype.fillText=function(...args){window.paint.push(args[0]);return fill.apply(this,args);};
  });
  if(mobile)await page.locator('#reportDockMore').tap();
  await page.locator('#reportDockShare').click();
  const sheet=page.locator('#schoolShareDialog');
  await fit(sheet);
  assert.deepEqual(await sheet.locator('.school-share-actions button').allTextContents(),['학교 링크 복사','학교 정보 이미지 저장','학교 정보 공유','조사 참여 링크 복사','조사 QR코드']);
  await button(sheet,'학교 링크 복사').click();assert.equal(await page.evaluate(()=>copied),reportURL);
  await button(sheet,'학교 정보 공유').click();
  assert.deepEqual(await page.evaluate(()=>shared),{title:name+' 학교정보',url:reportURL,text:'우리 학교의 교직문화를 살펴보세요.\n'+name+'의 학교정보와 역대 교직문화 기록을\n배구지수에서 확인하실 수 있습니다.\n\nBAEGU INDEX\n교사들의 사회가 미래 사회가 됩니다.'});
  await button(sheet,'조사 참여 링크 복사').click();assert.equal(await page.evaluate(()=>copied),publicURL);
  await save(sheet,'학교 정보 이미지 저장','school',1170);
  const labels=await page.evaluate(()=>paint.join(' '));
  assert.ok(labels.includes(name)&&labels.includes('게임기록훈장'));
  if(id==='7441058')assert.ok(labels.includes('첫참여훈장'));
  assert.doesNotMatch(labels,/PRIVATE|70000|private|ref=|uuid|token/);
  await button(sheet,'조사 QR코드').click();
  const dialog=page.locator('#schoolSurveyQrDialog'),canvas=dialog.locator('canvas');
  await canvas.waitFor();await fit(dialog);
  assert.ok(await dialog.evaluate(el=>el.scrollHeight<=el.clientHeight+1));
  assert.equal(await canvas.locator('..').getAttribute('href'),qr.schoolURL(id,true)); // v2.02.26: 구글 폼이 아니라 자체설문(survey.html?school=ID&qr)
  if(out){await page.screenshot({path:out+'/screen-'+width+'.png'});await canvas.screenshot({path:out+'/canvas-'+width+'.png'});}
  await button(dialog,'조사 링크 복사').click();assert.equal(await page.evaluate(()=>copied),publicURL);
  await button(dialog,'공유').click();
  assert.deepEqual(await page.evaluate(()=>shared),{title:name+' 교직문화 조사',url:publicURL,text:'우리가 함께 만들어가는 교직문화.\n선생님의 경험이 우리 학교의 기록이 되고,\n그 기록이 더 나은 교육의 내일을 만듭니다.\n\n'+name+' 교직문화 조사에 함께해 주세요.'});
  await save(dialog,'QR 이미지 저장','qr',720);
  const popup=page.waitForEvent('popup');
  if(mobile)await canvas.tap();else await canvas.click();
  const target=await popup;await target.waitForLoadState();assert.equal(target.url(),qr.schoolURL(id,true));await target.close();
  await page.bringToFront();
  await page.evaluate(()=>{delete navigator.share;window.copied='';});
  await button(dialog,'공유').click();assert.equal(await page.evaluate(()=>copied),publicURL);
  await button(dialog,'닫기').click();
  await page.locator('#reportDockMore').click();await page.locator('#reportDockMoreQr').click();
  await canvas.waitFor();assert.equal(await canvas.locator('..').getAttribute('href'),qr.schoolURL(id,true)); // v2.02.26: 구글 폼이 아니라 자체설문(survey.html?school=ID&qr)
  await button(dialog,'닫기').click();
  if(mobile)await page.locator('#reportDockMore').click();
  await page.locator('#reportDockShare').click();
  await button(sheet,'학교 정보 공유').click();assert.equal(await page.evaluate(()=>copied),reportURL);
  await page.evaluate(()=>{Object.defineProperty(navigator,'clipboard',{value:undefined});});await button(sheet,'학교 링크 복사').click();
  assert.equal(await sheet.locator('input').inputValue(),reportURL);
  await page.evaluate(()=>{BeaguSchoolShare.invalidate();return BeaguSchoolSurveyDialog.open(document,'ZZZZZZZ',()=>true);});
  assert.equal(await canvas.count(),0);assert.ok(await button(dialog,'QR 이미지 저장').isDisabled());
  await page.evaluate(()=>{Date.now=()=>Date.parse('2027-02-16T00:00:00+09:00');return BeaguSchoolShare.openQr();});
  assert.match(await dialog.innerText(),/조사가 종료/);assert.equal(await canvas.count(),0);
  await page.evaluate(()=>BeaguSchoolShare.open());await button(sheet,'학교 정보 공유').click();
  assert.equal(await sheet.locator('input').inputValue(),reportURL);
  assert.ok(await button(sheet,'조사 참여 링크 복사').isDisabled());
  await page.goto(publicURL);
  await page.waitForFunction(()=>document.getElementById('surveyFormLink').href.startsWith('https://docs.google.com'));
  assert.equal(await page.locator('#surveyFormLink').getAttribute('href'),school.url);
  await page.waitForFunction(()=>document.getElementById('schoolSurveyPrefillStatus').textContent.includes('학교 정보가 미리 입력됩니다'));
  assert.ok((await page.locator('#schoolSurveyPrefillStatus').innerText()).includes(name),'prefill status names the school');
  const prefillDetail=await page.evaluate(()=>BeaguSchoolSurveyPrefill.landingInfo().then(v=>v&&{id:v.school.id,qr:v.qr}));
  assert.deepEqual(prefillDetail,{id,qr:false});
  // v2.02.26: QR(&qr)는 구글 폼으로 이동하지 않고 자체설문 주소에 그대로 머문다(자체설문 JS가 학교를 미리 채운다).
  await page.goto(qr.schoolURL(id,true));
  await page.waitForTimeout(700);
  assert.equal(page.url(),qr.schoolURL(id,true));
  const qrDetail=await page.evaluate(()=>BeaguSchoolSurveyPrefill.landingInfo().then(v=>v&&{id:v.school.id,qr:v.qr}));
  assert.deepEqual(qrDetail,{id,qr:true});
  assert.deepEqual(attempts,[]);
  assert.deepEqual(errors,[]);
  console.log('PASS report sharing, real PNGs, QR click/tap, candidate routing, errors, privacy, closure '+width+'px '+id);
 }finally{await ctx.close();}
}
(async()=>{
 if(out)fs.mkdirSync(out,{recursive:true});
 const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});
 try{for(const [width,id] of [[320,'7832070'],[390,'8911032'],[1440,'7441058']])await run(browser,width,id);}
 finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
