/* Isolated actual Chromium layout for the exact dock assets; synthetic school and handlers.
 * No access to production. Also called by the existing browser suite. */
'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=read('school-report.html'),start=html.indexOf('<nav id="reportActionDock"'),end=html.indexOf('<dialog id="infoDialog"',start);
assert.ok(start>=0&&end>start);
const markup=html.slice(start,end),css=read('styles/beagu-report-action-dock-v1.css'),js=read('js/beagu-report-action-dock-v1.js');
const tabs=html.match(/<nav class="beagu-detail-jumps" id="reportDetailJumps"[^>]*>[\s\S]*?<\/nav>/)[0];
const fixture='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,sans-serif;color:#172b4d;background:#fff}main{max-width:960px;margin:auto;padding:16px}section{margin:18px 0}input{max-width:100%}button{font:inherit}#reportDockLike .school-like-glyph{color:#c94768}#space{height:900px}#end{height:44px}h1{font-size:22px}</style><style>'+css+'</style></head><body class="beagu-page-report"><main id="mainContent"><h1>학교 상세 메뉴 격리 검증</h1><p>합성 학교 · 실제 서비스 화면 아님</p><input id="schoolInput" placeholder="학교 검색"><div class="beagu-report-sticky-group"><section id="reportSchoolBasics"><div id="reportPublicBasics2026"><button class="beagu-metric-link">학생 수</button></div></section>'+tabs+'</div><section id="schoolAiTools"><details id="schoolAiQuestions"><summary>AI 상담 안내</summary></details></section><a id="reportParticipationCta" href="/go/survey/">참여</a><a id="reportExperienceLink" href="teacher-volleyball.html?school_id=A000001">게임기록훈장 받기</a><section id="schoolRecordShare"><button id="schoolRecordShareButton">조사 공유</button><button id="schoolRecordQrButton">QR</button></section><button id="comparisonHelp">자료 해석</button><div id="reportDataFlag"><button class="school-data-report">신고</button></div><div id="space"></div><div id="end">본문 마지막</div></main>'+markup+'<script>'+js+'</script><script>window.log=[];window.ctx={schoolId:"A000001",demo:false,pending:false,mainVisible:true,documentHidden:false,aiAllowed:false,schoolName:"봄초등학교",year:2025};for(const id of ["schoolRecordShareButton","schoolRecordQrButton","comparisonHelp"])document.getElementById(id).addEventListener("click",()=>log.push(id));document.querySelector(".beagu-metric-link").addEventListener("click",()=>log.push("metric"));document.querySelector(".school-data-report").addEventListener("click",()=>log.push("flag"));window.dock=BeaguReportActionDock.mount({doc:document,sharing:{open:()=>log.push("share"),openQr:()=>log.push("qr")},readContext:()=>ctx,selectPanel:a=>log.push(a.hash),likes:{create:id=>{const b=document.createElement("button");b.className="school-like-button";b.setAttribute("aria-label","좋아요 123456개");b.innerHTML="<span class=school-like-glyph>♡</span><strong class=school-like-count>123,456</strong>";b.addEventListener("click",()=>log.push("like"));return b;}}});dock.prepareLike(ctx.schoolId,false);dock.sync();</script></body></html>';
(async()=>{
 const browser=await chromium.launch({...(process.env.BEAGU_CHROMIUM_PATH?{executablePath:process.env.BEAGU_CHROMIUM_PATH}:{}),args:['--no-sandbox']});
 let assertions=0;const check=(ok,label)=>{assert.ok(ok,label);assertions++};
 try{for(const width of [320,375,390,430,768,1024,1440,1920]){
  const page=await browser.newPage({viewport:{width,height:width<=768?844:900}}),at=label=>width+'px '+label;
  try{
   await page.route('**/*',route=>route.abort());await page.setContent(fixture);
   if(width<=768){
    const dock=page.locator('#reportActionDock');
    check(await dock.locator('a:visible,button:visible').count()===4,at('four mobile actions'));
    check(await dock.evaluate(el=>getComputedStyle(el).position==='fixed'&&el.scrollWidth<=el.clientWidth+1&&[...el.querySelectorAll('button')].every(a=>a.offsetHeight>=44&&a.offsetWidth>=44)),at('fixed and accessible'));
    await page.click('#reportDockMore');
    check(await page.locator('#reportDockMoreDialog .report-dock-more-list').evaluate(n=>getComputedStyle(n).gridTemplateColumns.split(' ').length===3),at('three columns'));
    await page.click('#reportDockMoreQr');
    check(await page.evaluate(()=>log.includes('qr')),at('survey QR delegation'));
    await page.click('#reportDockMore');
    check(await page.locator('#reportDockMoreTitle').textContent()==='봄초등학교',at('school title'));
    check(await page.locator('#reportDockMoreCompare').getAttribute('href')==='statistics.html?compare=A000001%3A2025',at('comparison target'));
    await page.click('#reportDockShare');
    check(await page.evaluate(()=>log.includes('share')),at('mobile share delegation'));
    await page.locator('#schoolInput').focus();check(await dock.isHidden(),at('input hides dock'));
    await page.locator('#schoolInput').blur();
    await page.setViewportSize({width,height:400});
    check(await dock.evaluate(el=>Math.abs(el.getBoundingClientRect().bottom-innerHeight)<=1),at('short viewport'));
    await page.setViewportSize({width:1024,height:900});
    await dock.locator('#reportDockCompare').waitFor({state:'visible'});
    await page.setViewportSize({width,height:844});
    await dock.locator('#reportDockCompare').waitFor({state:'detached'});
    continue;
   }
   const s=await page.evaluate(()=>{const dock=document.querySelector('#reportActionDock'),r=dock.getBoundingClientRect(),buttons=[...dock.querySelectorAll('a,button')];return {document:document.documentElement.scrollWidth,position:getComputedStyle(dock).position,left:r.left,right:r.right,minWidth:Math.min(...buttons.map(b=>b.getBoundingClientRect().width)),minHeight:Math.min(...buttons.map(b=>b.getBoundingClientRect().height)),labels:buttons.every(b=>{const l=b.querySelector('.report-dock-label');return !l||l.getBoundingClientRect().width<=b.clientWidth}),count:buttons.length}});
   check(s.count===8,at('eight actions'));check(s.document<=width+1,at('document overflow'));check(s.left>=-1&&s.right<=width+1,at('viewport bounds'));check(s.minWidth>=44&&s.minHeight>=44,at('44px targets'));check(s.labels,at('labels fit'));check(await page.locator('#reportDockLike .school-like-count').evaluate(n=>n.scrollWidth<=n.clientWidth+1&&n.scrollHeight<=n.clientHeight+1&&getComputedStyle(n).textOverflow!=='ellipsis'),at('full count visible'));check(s.position==='fixed',at('fixed dock'));
   await page.locator('#reportDockCompare').click();check(await page.evaluate(()=>log.includes('metric')&&log.includes('#reportSchoolBasics')),at('compare delegation'));
   await page.locator('#reportDockAI').click();check(await page.evaluate(()=>log.includes('#schoolAiTools')),at('AI delegation'));
   await page.locator('#reportDockShare').click();check(await page.evaluate(()=>log.includes('share')),at('share delegation'));
   await page.locator('#reportDockMore').click();check(await page.locator('#reportDockMoreDialog').isVisible(),at('dialog opens'));
   await page.keyboard.press('Escape');await page.locator('#reportDockMoreDialog').waitFor({state:'hidden'});await page.waitForFunction(()=>document.querySelector('#reportDockMore').getAttribute('aria-expanded')==='false');check(true,at('Escape closes'));
   await page.evaluate(()=>scrollTo(0,document.body.scrollHeight));check(await page.evaluate(()=>document.querySelector('#end').getBoundingClientRect().bottom<=document.querySelector('#reportActionDock').getBoundingClientRect().top+1),at('last content clear'));
   await page.evaluate(()=>{ctx.pending=true;dock.sync()});check(!await page.locator('#reportActionDock').isVisible(),at('school transition'));
   await page.evaluate(()=>{ctx.pending=false;dock.sync()});check(await page.locator('#reportDockShare').isEnabled(),at('public sharing enabled year-round'));
   await page.evaluate(()=>{ctx.aiAllowed=true;dock.sync();scrollTo(0,0)});check(await page.locator('#reportDockAI').getAttribute('data-locked')==='false',at('AI lock sync'));
   if(process.env.BEAGU_DOCK_SCREENSHOTS){fs.mkdirSync(process.env.BEAGU_DOCK_SCREENSHOTS,{recursive:true});await page.screenshot({path:path.join(process.env.BEAGU_DOCK_SCREENSHOTS,'dock-'+width+'.png')});}
   await page.setViewportSize({width,height:400});check(await page.locator('#reportActionDock').evaluate(n=>getComputedStyle(n).position)==='fixed',at('short viewport fixed'));
   console.log('PASS isolated dock '+width+'px');
  }finally{await page.close();}
 }console.log('PASS '+assertions+' isolated Chromium assertions across 8 widths');}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
