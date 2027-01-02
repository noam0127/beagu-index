'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const { chromium }=require('playwright');
const executablePath=[process.env.CULTURE_CHROMIUM_PATH,chromium.executablePath(),'/usr/lib/chromium/chromium'].find(p=>p&&fs.existsSync(p));
const browserTest=(name,fn)=>test(name,{skip:!executablePath?'Chromium binary unavailable':false},fn);
const files=path.join(__dirname,'..');
const script=fs.readFileSync(path.join(files,'js/beagu-culture-magazine-v1.js'),'utf8');
const css=fs.readFileSync(path.join(files,'styles/beagu-culture-board-v1.css'),'utf8');
const html=fs.readFileSync(path.join(files,'culture-reports.html'),'utf8').replace(/<script\b[^>]*src="[^"]+"[^>]*><\/script>/g,'').replace(/<link\b[^>]*rel="stylesheet"[^>]*>/g,'').replace('</head>','<style>'+css+'</style></head>').replace('</body>','<script>const SUPABASE_URL="https://test.supabase.co";const SUPABASE_PUBLISHABLE_KEY="mock-publishable";</script><script>'+script+'</script></body>');
const items=[
 {slug:'r001',audience:'human',category:'report',title:'정본 첫 보고서',published_at:'2026-12-01',updated_at:'2026-12-01'},
 {slug:'r002',audience:'human',category:'report',title:'정본 둘째 보고서',published_at:'2026-12-01',updated_at:'2026-12-01'},
 {slug:'r003',audience:'human',category:'report',title:'갱신된 정본',published_at:'2026-12-01',updated_at:'2026-12-03'},
 {slug:'r004',audience:'agent',category:'report',title:'비공개 문서',published_at:'2026-12-01'},
];
const studies=[
 {id:'ext-one',kind:'study',title:'확인된 연구',teaser:'소개 글입니다',conclusion:'공식 문서에서 확인한 실제 결론입니다.',conclusion_basis:'공식 초록',publisher:'공식 기관',type:'외부연구',source_title:'연구 원제',source_url:'https://example.org/source',source_date:'2025-03-01',posted_at:'2026-12-08'},
 {id:'ext-two',kind:'study',title:'미확인 연구',teaser:'소개 글입니다',publisher:'공식 기관',type:'외부연구',source_title:'다른 연구 원제',source_url:'https://example.org/other',source_date:'2024',posted_at:'2026-12-08'},
 {id:'ext-unsafe',kind:'study',title:'위험한 링크',source_url:'https://user:pass@example.org',posted_at:'2026-12-08'},
];
const cmsRows=[
 {issue:31,title:'[외부 연구] CMS 외부 연구',published_at:'2026-12-26T01:00:00.000Z'},
 {issue:32,title:'[연구 리포트] CMS 리포트',published_at:'2026-12-25T01:00:00.000Z'},
 {issue:33,title:'분류되지 않은 자료',published_at:'2026-12-25T01:00:00.000Z'},
];
const staticCounts={r001:{views:0,hearts:0},r002:{views:511,hearts:18},r003:{views:-4,hearts:-2},'ext-one':{views:100,hearts:2}};
const cmsCounts={r031:{views:9,hearts:1},r032:{views:0,hearts:0},r033:{views:12,hearts:0}};
async function setup(browser,route='',width=1200,opts={}){
 const page=await browser.newPage({viewport:{width,height:800}});
 const requests=[];
 await page.route('**/*',async r=>{
  const u=new URL(r.request().url());requests.push({url:u.href,method:r.request().method()});
  if(u.hostname==='baeguindex.com'){
   if(u.pathname==='/culture-reports.html')return r.fulfill({status:200,contentType:'text/html',body:html});
   if(u.pathname==='/publications/human/index.json')return r.fulfill({json:{audience:'human',items}});
   if(u.pathname==='/data/culture-magazine-v1.json')return r.fulfill({json:{visibility:'human-public-only',studies,teasers:{},editorial_dates:{r001:'2026-12-20',r002:'2026-02-30'}}});
   if(u.pathname==='/data/guide-index-v1.json')return r.fulfill({json:{items:[{slug:'test',title:'가이드',url:'guide-test.html',description:'일반 가이드'}]}});
   if(u.pathname==='/publications/human/r001.json')return r.fulfill({json:{audience:'human',category:'report',visibility:'public',slug:'r001',body:'## 본문\n이 내용은 정본입니다.',source:'정본 원자료',limitations:'기준연도 확인'}});
   if(u.pathname==='/publications/human/r002.json')return r.fulfill({json:{audience:'human',category:'report',visibility:'private',slug:'r002',body:'기밀 데이터',source:'기밀',limitations:'기밀'}});
  }
  if(u.hostname==='test.supabase.co'){
   if(u.pathname.includes('board-v1')){
    if(u.searchParams.get('action')==='reports')return r.fulfill({json:{items:cmsRows}});
    const issue=Number(u.searchParams.get('issue'));
    if(issue===31){return r.fulfill({json:{item:{...cmsRows[0],body:'## 연구 배경\n배경\n## 결론\nCMS 검증된 결론입니다.\n## 방법\n분석방법',source:'원문 https://official.example.org/report\n원문 https://user:pass@bad.example.org/fake',limitations:'일반화 범위'}}});}
    return r.fulfill({status:404,body:'{}'});
   }
   if(u.pathname.includes('engagement-v1')){
    const cms=u.pathname.includes('cms-engagement-v1');
    if(r.request().method()==='POST'){const body=r.request().postDataJSON();return r.fulfill({json:{views:(cms?cmsCounts:staticCounts)[body.key]?.views||0,hearts:(cms?cmsCounts:staticCounts)[body.key]?.hearts||0,liked:false}});}
    if(opts.unavailable&&!cms)return r.fulfill({status:503,body:'{}'});
    return r.fulfill({json:{counts:cms?cmsCounts:staticCounts}});
   }
  }
  return r.abort();
 });
 await page.goto('https://baeguindex.com/culture-reports.html'+route);
 return {page,requests};
}
browserTest('public list: actual zero, known counts, missing/invalid distinct, editorial and publication dates separate; sorting unknown last; public-only and safe links',async()=>{
 const browser=await chromium.launch({executablePath,args:['--no-sandbox']});
 try{
  const {page,requests}=await setup(browser);
  const row=title=>page.locator('.culture-row').filter({has:page.getByRole('link',{name:title,exact:true})});
  await row('정본 둘째 보고서').getByText('조회 511').waitFor();
  await row('[외부 연구] CMS 외부 연구').getByText('조회 9').waitFor();
  assert.match(await row('정본 첫 보고서').innerText(),/발행 2026\. 12\. 1\./);
  assert.match(await row('정본 첫 보고서').innerText(),/편집 기준 2026\. 12\. 20\./);
  assert.match(await row('정본 첫 보고서').innerText(),/조회 0[\s\S]*좋아요 0/);
  assert.doesNotMatch(await row('정본 둘째 보고서').innerText(),/편집 기준/);
  assert.match(await row('갱신된 정본').innerText(),/편집 기준 2026\. 12\. 3\.[\s\S]*조회 미확인/);
  assert.match(await row('미확인 연구').innerText(),/조회 미확인[\s\S]*좋아요 미확인/);
  assert.match(await row('확인된 연구').innerText(),/공식 문서에서 확인한 실제 결론/);
  assert.match(await row('확인된 연구').innerText(),/원자료 발표 2025\. 3\. 1\./);
  assert.equal(await row('확인된 연구').getByRole('link',{name:'원문 보기'}).getAttribute('href'),'https://example.org/source');
  assert.equal(await row('비공개 문서').count(),0);
  assert.equal(await row('위험한 링크').count(),0);
  assert.equal(await row('분류되지 않은 자료').count(),1);
  assert.doesNotMatch(await row('가이드').innerText(),/조회|좋아요/);
  await page.locator('#culture-sort').selectOption('views');
  const titles=await page.locator('.culture-row-title').allTextContents();
  assert.equal(titles[0],'정본 둘째 보고서');
  assert.ok(titles.indexOf('정본 첫 보고서')<titles.indexOf('미확인 연구'));
  assert.equal(requests.filter(r=>r.method==='POST').length,0);
 }finally{await browser.close();}
});
browserTest('external study detail: actual conclusion and source link above explanation, missing not invented',async()=>{
 const browser=await chromium.launch({executablePath,args:['--no-sandbox']});
 try{
  const {page}=await setup(browser,'?source=ext-one',375);
  await page.getByRole('heading',{name:'연구의 핵심 결론'}).waitFor();
  assert.match(await page.locator('.culture-research-conclusion').innerText(),/공식 문서에서 확인한 실제 결론/);
  assert.equal(await page.getByRole('link',{name:'공식 원문 보기'}).getAttribute('rel'),'noopener noreferrer');
  assert.ok(await page.locator('.culture-source-top').evaluate(e=>e.getBoundingClientRect().top) < await page.locator('.culture-research-conclusion').evaluate(e=>e.getBoundingClientRect().top));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  const second=await setup(browser,'?source=ext-two');
  await second.page.getByRole('heading',{name:'연구의 핵심 결론'}).waitFor();
  assert.match(await second.page.locator('.culture-research-conclusion').innerText(),/아직 등록되지 않았습니다/);
 }finally{await browser.close();}
});
browserTest('CMS detail: existing conclusion and official URL surfaced; unsafe URLs not linked, untouched body retained',async()=>{
 const browser=await chromium.launch({executablePath,args:['--no-sandbox']});
 try{
  const {page}=await setup(browser,'?issue=31');
  await page.getByRole('heading',{name:'연구의 핵심 결론'}).waitFor();
  assert.match(await page.locator('.culture-research-conclusion').innerText(),/CMS 검증된 결론/);
  assert.equal(await page.locator('.culture-source-top a').count(),1);
  assert.equal(await page.locator('.culture-source-top a').getAttribute('href'),'https://official.example.org/report');
  assert.equal(await page.getByRole('heading',{name:'방법',exact:true}).count(),1);
  assert.equal(await page.locator('a[href*=bad]').count(),0);
 }finally{await browser.close();}
});
browserTest('detail guard: private static body is never shown; metric failure never fakes zeros',async()=>{
 const browser=await chromium.launch({executablePath,args:['--no-sandbox']});
 try{
  const {page}=await setup(browser,'?article=r002');
  await page.getByRole('heading',{name:'공개된 글을 찾을 수 없습니다.'}).waitFor();
  assert.doesNotMatch(await page.locator('body').innerText(),/기밀 데이터/);
  const list=await setup(browser,'',375,{unavailable:true});
  await list.page.getByRole('link',{name:'정본 첫 보고서'}).waitFor();
  const one=list.page.locator('.culture-row').filter({has:list.page.getByRole('link',{name:'정본 첫 보고서'})});
  assert.match(await one.innerText(),/조회 미확인[\s\S]*좋아요 미확인/);
  assert.ok(await list.page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
 }finally{await browser.close();}
});
