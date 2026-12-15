const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require('playwright');
const base='https://survey-fixture.invalid';
const directory=require('../data/public-compare-school-directory-v1.json');
const [id,name]=directory.rows.find(r=>r[1]==='유천초등학교'&&r[2]==='강원');
const read=p=>fs.readFileSync(p,'utf8');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});
 try{for(const width of [320,390,1440]){
  const page=await browser.newPage({viewport:{width,height:900},acceptDownloads:true});
  try{
   await page.route('**/*',route=>{
    const u=new URL(route.request().url());if(u.origin!==base)return route.abort();
    if(u.pathname.startsWith('/data/'))return route.fulfill({contentType:'application/json',body:read(u.pathname.slice(1))});
    return route.fulfill({contentType:'text/html',body:'<!doctype html><html><body><a id="surveyFormLink" href="/go/survey/">설문</a><p id="schoolSurveyPrefillStatus" hidden></p></body></html>'});
   });
   await page.goto(base+'/survey.html?school='+id);
   await page.addScriptTag({content:read('js/beagu-school-survey-qr-v13508.js')});
   await page.addScriptTag({content:read('js/beagu-school-survey-prefill-v1.js')});
   await page.addScriptTag({content:read('js/beagu-school-survey-dialog-v1.js')});
   await page.waitForFunction(()=>document.getElementById('surveyFormLink').href.startsWith('https://docs.google.com'));
   const href=await page.locator('#surveyFormLink').getAttribute('href');
   assert.equal(new URL(href).searchParams.get('entry.1590062005'),name);
   await page.evaluate(id=>{window.valid=true;Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>window.copied=value}});return BeaguSchoolSurveyDialog.open(document,id,()=>window.valid)},id);
   const dialog=page.getByRole('dialog',{name:'조사 QR코드'});
   assert.ok(await dialog.isVisible());assert.equal(await dialog.locator('canvas').count(),1);
   assert.ok(await dialog.evaluate(el=>el.getBoundingClientRect().left>=0&&el.getBoundingClientRect().right<=innerWidth&&el.scrollWidth<=el.clientWidth+1));
   await dialog.getByRole('button',{name:'조사 링크 복사'}).click();
   assert.equal(await page.evaluate(()=>copied),'https://baeguindex.com/survey.html?school='+id);
   const event=page.waitForEvent('download');await dialog.getByRole('button',{name:'QR 이미지 저장'}).click();
   const file=await event,bytes=fs.readFileSync(await file.path());
   assert.ok(bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')));assert.equal(bytes.readUInt32BE(16),720);assert.equal(bytes.readUInt32BE(20),810);await file.delete();
   await dialog.getByRole('button',{name:'닫기'}).click();await dialog.waitFor({state:'hidden'});
   await page.evaluate(()=>BeaguSchoolSurveyDialog.open(document,'ZZZZZZZ',()=>true));
   assert.ok(await dialog.isVisible());assert.equal(await dialog.locator('canvas').count(),0);assert.ok(await dialog.getByRole('button',{name:'QR 이미지 저장'}).isDisabled());
   await page.evaluate(()=>BeaguSchoolSurveyDialog.invalidate());await dialog.waitFor({state:'hidden'});
   console.log('PASS QR dialog '+width+'px: prefill, local image, copy, download, unavailable, close');
  }finally{await page.close();}
 }}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
