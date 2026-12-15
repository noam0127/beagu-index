const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const root=path.resolve(__dirname,'..');const server=http.createServer((req,res)=>{let p=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);if(!p.startsWith(root+path.sep)||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.writeHead(404).end();return}res.setHeader('Content-Type',p.endsWith('.html')?'text/html; charset=utf-8':p.endsWith('.js')?'application/javascript; charset=utf-8':p.endsWith('.css')?'text/css; charset=utf-8':'application/octet-stream');fs.createReadStream(p).pipe(res)});await new Promise(r=>server.listen(0,'127.0.0.1',r));let b;try{b=await chromium.launch({headless:true,...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{})});
if(fs.readFileSync(path.join(root,'styles/beagu-transfer-court-v11405.css'),'utf8').includes('Shared reading pages: scoped')){
 const readingPages=['about.html','methodology.html','school-culture.html','teacher-transfer.html','work-environment.html','democratic-culture.html','research.html'];
 const context=await b.newContext({javaScriptEnabled:false,viewport:{width:320,height:840}});
 try{
  const page=await context.newPage(),origin='http://127.0.0.1:'+server.address().port;
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  for(const name of readingPages){
   await page.goto(origin+'/'+name,{waitUntil:'load'});
   assert.equal(await page.locator('html[data-beagu-reading-page]').count(),1);
   assert.equal(await page.locator('main article').count(),1);
   assert.equal(await page.locator('link[href="styles/beagu-transfer-court-v11405.css?v=20261215-season-r1"]').count(),1);
   for(const mode of ['light','dark']){
    await page.emulateMedia({colorScheme:mode});
    const result=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,font:parseFloat(getComputedStyle(document.documentElement).fontSize),ink:getComputedStyle(document.documentElement).getPropertyValue('--ink').trim(),lead:document.querySelector('article')?.textContent.trim().length}));
    assert.ok(result.scroll<=result.width+2,name+' mobile overflow '+JSON.stringify(result));
    assert.ok(result.font>=16&&result.lead>50,name+' reading text retained');
    assert.equal(result.ink,'#19334e',name+' fixed palette before scripts, OS '+mode);
   }
  }
  await page.emulateMedia({forcedColors:'active'});
  assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()),'CanvasText');
  console.log('PASS seven opt-in reading pages: mobile, light/dark, forced colors');
 }finally{await context.close()}
}
if(fs.readFileSync(path.join(root,'faq.html'),'utf8').includes('data-editorial-paused="true"')){if(!fs.readFileSync(path.join(root,'culture-reports.html'),'utf8').includes('data-editorial-paused="true"')){
 for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
  const context=await b.newContext({viewport});const page=await context.newPage(),origin='http://127.0.0.1:'+server.address().port;
  let metricsActions=0;
  await page.route('**/*',route=>{
   const u=route.request().url();
   if(u.includes('/functions/v1/beagu-culture-engagement-v1')){
    if(route.request().method()==='GET'){const keys=(new URL(u).searchParams.get('keys')||'').split(',').filter(Boolean),counts=Object.fromEntries(keys.map(k=>[k,{views:3,hearts:1,liked:false}]));return route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({counts})});}
    const data=route.request().postDataJSON();metricsActions++;
    return route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify({views:data.action==='view'?4:3,hearts:data.action==='heart'?2:1,liked:data.action==='heart'})});
   }
   return u.startsWith(origin+'/')?route.continue():route.abort();
  });
  await page.goto(origin+'/culture-reports.html');
  await page.locator('#culture-list-original .culture-item').first().waitFor();
  assert.equal(await page.locator('#culture-list-original .culture-item').count(),5,'five reviewed own posts');
  assert.equal(await page.locator('#culture-list-reading .culture-item').count(),5,'five linked external studies');
  assert.equal(await page.locator('.culture-item').count(),10);
  assert.equal(await page.getByRole('button',{name:/공유/}).count(),10,'share button for every post');
  assert.equal(await page.getByRole('link',{name:/인디스쿨 라운지로 이동/}).count(),10,'indischool link for every post');
  assert.equal(await page.locator('.culture-like:not([disabled])').count(),10,'heart enabled after real count API mock');
  assert.equal(await page.getByText('AI 전용 비공개 원고').count(),0,'no agent-only manuscript');
  await page.locator('#culture-sort').selectOption('views');
  await page.locator('#culture-sort').selectOption('hearts');
  await page.locator('#culture-sort').selectOption('published');
  const firstTitle=await page.locator('#culture-list-original .culture-item-title').first().innerText();
  await page.locator('#culture-list-original .culture-item-title').first().click();
  await page.locator('.culture-article-body').waitFor();
  assert.equal((await page.locator('#culture-detail h1').innerText()).trim(),firstTitle.trim());
  assert.ok((await page.locator('.culture-article-body').innerText()).length>80);
  assert.equal(await page.locator('.culture-detail-actions .culture-like').count(),1);
  await page.locator('.culture-detail-actions .culture-like').click();
  await page.getByRole('button',{name:/하트 취소/}).waitFor();
  assert.ok(metricsActions>=2,'real view and heart user actions requested');
  await page.goto(origin+'/culture-reports.html?source=ext-oecd-policy-korea');
  await page.getByRole('link',{name:'원문·발행기관에서 살펴보기'}).waitFor();
  assert.equal(await page.locator('#culture-detail h1').innerText(),'한국 학교의 변화, 세계의 경험에 비추어 보다');
  await page.goto(origin+'/culture-reports.html?article=robot-only');
  await page.getByText('공개된 글을 찾을 수 없습니다.',{exact:false}).waitFor();
  if(viewport.width===390){
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
   assert.ok(overflow<=3,'390px mobile overflow: '+overflow);
  }
  await page.goto(origin+'/faq.html');
  await page.getByText('이용자용 게시글은 현재 공개하지 않습니다.',{exact:true}).waitFor();
  await context.close();
 }
 console.log('PASS human magazine 2x5, research links, sort, safe detail, true metrics and mobile; FAQ remains paused');
 return;
 }for(const viewport of [{width:1280,height:800},{width:375,height:812}]){const context=await b.newContext({viewport});const page=await context.newPage(),origin='http://127.0.0.1:'+server.address().port;const attempted=[];await page.route('**/*',route=>{const u=route.request().url();if(/\/publications\/human\/|\/functions\/v1\/beagu-culture-board-v1/.test(u)){attempted.push(u);return route.abort();}return u.startsWith(origin+'/')?route.continue():route.abort();});for(const url of ['/culture-reports.html','/culture-reports.html?issue=7','/culture-reports.html?article=r001','/faq.html','/faq.html?article=q001']){await page.goto(origin+url);await page.getByText('이용자용 게시글은 현재 공개하지 않습니다.',{exact:true}).waitFor();assert.equal(await page.locator('[data-beagu-qna],#beagu-published-reports,#beagu-published-questions,.beagu-board-article,#beagu-question-form').count(),0);assert.equal(await page.locator('[data-stat]').count(),0);assert.equal(await page.locator('main h1').count(),1);}assert.deepEqual(attempted,[],'paused editorial pages do not request any human manuscripts or board API');await context.close();}console.log('PASS paused human report and Q&A lists/direct URLs, no public requests, desktop/mobile');return;}for(const viewport of [{width:1280,height:800},{width:375,height:812}]){const context=await b.newContext({viewport});const page=await context.newPage();const origin='http://127.0.0.1:'+server.address().port;await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());await page.goto(origin+'/index.html');await page.getByRole('heading',{name:'나에게 맞는 학교를 찾으세요.'}).waitFor();const homeNav=page.locator('#beagu-primary-nav');assert.equal(await homeNav.count(),1);for(const [href,label] of [['search.html','지역검색'],['statistics.html','학교비교'],['culture-reports.html','교직문화 리포트'],['faq.html','Q&A']]){const link=homeNav.locator('a[href="'+href+'"]');assert.equal(await link.count(),1);assert.equal((await link.textContent()).trim(),label);}const rising=page.locator('main #beaguInterest[data-interest-home="true"][data-interest-top-ten="true"]');if(await rising.count()){assert.equal(await rising.count(),1);assert.equal(await page.locator('main .beagu-home-quicklinks').count(),0);assert.equal(await rising.locator('[data-interest-list]').count(),1);assert.equal(await rising.locator('h2').textContent(),'실시간 급상승 학교 TOP10');assert.equal(await rising.locator('[data-interest-list]').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),viewport.width>768?5:2);}else{assert.equal(await page.locator('main .beagu-home-quicklinks a').count(),4);}assert.equal(await page.locator('main .beagu-survey-purpose').count(),0);await page.goto(origin+'/culture-reports.html');const menu=page.locator('#beagu-nav-toggle'),d=page.locator('#beagu-primary-nav');assert.equal(await d.count(),1);if(viewport.width>768){await menu.waitFor({state:'hidden'});await d.waitFor({state:'visible'});}else{await menu.waitFor({state:'visible'});await d.waitFor({state:'hidden'});await menu.click();await d.waitFor({state:'visible'});await page.keyboard.press('Escape');await d.waitFor({state:'hidden'});assert.equal(await menu.getAttribute('aria-expanded'),'false');await menu.click();}assert.equal(await d.locator('a[aria-current=page]').innerText(),'교직문화 리포트');assert.equal(await d.locator('a').first().innerText(),'홈');await d.getByRole('link',{name:'Q&A',exact:true}).click();await page.waitForURL('**/faq.html');await page.waitForFunction(()=>document.querySelectorAll('[data-beagu-qna]').length===28);assert.equal(await page.locator('[data-beagu-qna]').count(),28);await page.locator('#beagu-qna-search').fill('백분위');assert.ok(await page.locator('[data-beagu-qna]:visible').count()<28);await page.locator('#beagu-qna-search').fill('');assert.equal(await page.locator('[data-beagu-qna]:visible').count(),28);await page.locator('details[data-beagu-qna] summary').first().click();assert.equal(await page.locator('details[data-beagu-qna]').first().getAttribute('open'),'');await context.close();}const context=await b.newContext({viewport:{width:375,height:812}});const page=await context.newPage();const origin='http://127.0.0.1:'+server.address().port;let submitted=false;
await page.route('**/*',async route=>{const request=route.request(),u=new URL(request.url());if(u.pathname.endsWith('/functions/v1/beagu-culture-board-v1')){if(request.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'apikey, content-type'}});let payload;const action=u.searchParams.get('action');if(request.method()==='POST'){const data=request.postDataJSON();assert.deepEqual(Object.keys(data).sort(),['action','consent','question']);assert.equal(data.action,'submit_question');submitted=true;payload={accepted:true};}else if(action==='reports')payload={items:[{issue:7,title:'가상 리포트',published_at:'2026-12-01T00:00:00Z'}]};else if(action==='report')payload={item:{issue:7,title:'가상 리포트',body:'<img src=x onerror=alert(1)>',source:'가상 출처',limitations:'가상 한계',published_at:'2026-12-01T00:00:00Z'}};else payload={items:[{id:'test',public_question:'가상 공개 질문',answer:'가상 공개 답변',published_at:'2026-12-01T00:00:00Z'}]};return route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(payload)});}
if(u.origin===origin&&u.pathname==='/publications/human/index.json')return route.fulfill({json:{audience:'human',items:[{slug:'human-only',audience:'human',category:'report',title:'인간 전용 검증 원고',published_at:'2026-12-01'},{slug:'robot-only',audience:'agent',category:'report',title:'로봇 전용 비노출 검증'}]}});if(u.origin===origin&&u.pathname==='/publications/human/human-only.json')return route.fulfill({json:{slug:'human-only',audience:'human',category:'report',title:'인간 전용 검증 원고',body:'인간 본문',source:'출처',limitations:'한계',published_at:'2026-12-01'}});if(u.origin===origin)return route.continue();return route.abort();});
await page.goto(origin+'/culture-reports.html');await page.getByRole('link',{name:'인간 전용 검증 원고'}).waitFor();assert.equal(await page.getByText('로봇 전용 비노출 검증').count(),0);await page.getByRole('link',{name:'인간 전용 검증 원고'}).click();await page.getByText('인간 본문',{exact:true}).waitFor();await page.goto(origin+'/culture-reports.html?article=robot-only');await page.getByText('공개된 게시글을 찾을 수 없습니다.',{exact:true}).waitFor();await page.goto(origin+'/culture-reports.html');await page.getByRole('link',{name:/제007호.*가상 리포트/}).click();await page.getByRole('heading',{name:'가상 리포트'}).waitFor();assert.equal(await page.locator('.beagu-board-article img').count(),0);assert.ok((await page.locator('.beagu-board-article').innerText()).includes('<img src=x onerror=alert(1)>'));
const share=page.locator('.beagu-share-footer');await share.waitFor();await context.grantPermissions(['clipboard-read','clipboard-write'],{origin});await share.getByRole('button',{name:'원문 전체 복사'}).click();await share.getByText('복사했습니다.',{exact:true}).waitFor();const copied=await page.evaluate(()=>navigator.clipboard.readText());for(const expected of ['제007호','가상 리포트','가상 출처','가상 한계','https://baeguindex.com/culture-reports.html?issue=7','https://baeguindex.com/'])assert.ok(copied.includes(expected),expected);
await share.getByRole('button',{name:'주소 복사'}).click();await share.getByText('복사했습니다.',{exact:true}).waitFor();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'https://baeguindex.com/culture-reports.html?issue=7');const thread=new URL(await share.getByRole('link',{name:'Threads 공유 (새 탭)'}).getAttribute('href'));assert.equal(thread.origin,'https://www.threads.com');assert.equal(thread.searchParams.get('url'),'https://baeguindex.com/culture-reports.html?issue=7');assert.ok(thread.searchParams.get('text').includes('배구지수'));assert.equal(await share.getByRole('link',{name:'인디스쿨 열기 (새 탭)'}).getAttribute('href'),'https://indischool.com/');
await page.goto(origin+'/faq.html');await page.getByText('가상 공개 질문',{exact:true}).waitFor();assert.equal(await page.locator('#beagu-question-form,#beagu-question-text,#beagu-question-submit').count(),0);assert.equal(submitted,false);await context.close();
console.log('desktop direct/mobile disclosure, public list/detail, escaped rendering and private submission UI removed')}finally{if(b)await b.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});