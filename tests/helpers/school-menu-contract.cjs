'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..');
const routes=['member-card.html','home.html','region-finder.html','statistics.html','index.html','participate.html','survey.html','culture-reports.html','recent-schools.html','guide.html','challenge.html','games.html','honor-hall.html','school-mbti.html','store.html'];
const labels=['회원증','학교 찾기','지역별 학교 목록','학교·지역 비교','볼리에게 묻기','설문 참여','설문 결과·참여 현황','교직문화 리포트','내 기록','이용 안내','참여 인증·동료 초대','미니게임','학교 훈장·게임 순위','재미로 보는 학교 유형','배구공 상점'];
const rev='20270102-menu2';
const modelTag='<script defer src="js/beagu-school-menu-v1.js?v='+rev+'"></script>';
function checkModel(){
 const src=fs.readFileSync(path.join(root,'js/beagu-school-menu-v1.js'),'utf8');
 const items=[...src.matchAll(/^    \['(\w+)', '([^']+)', '([^']+\.html)'/gm)];
 assert.deepEqual(items.map(m=>m[3]),routes);
 assert.deepEqual(items.map(m=>m[2]),labels);
 for(const route of routes)assert.ok(fs.existsSync(path.join(root,route)),route);
 assert.doesNotMatch(src,/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|localStorage|sessionStorage|sendBeacon|innerHTML|outerHTML|postMessage|supabase|eval)\b|document\.cookie|\bimport\s*\(/i);
 const pages=fs.readdirSync(root).filter(p=>p.endsWith('.html')).map(p=>[p,fs.readFileSync(path.join(root,p),'utf8')]).filter(([,h])=>h.includes('js/beagu-first-visit-tour-v1.js?'));
 assert.equal(pages.length,48);
 for(const [file,h] of pages){
  const at=asset=>h.indexOf(asset+'?v='+rev+'"');
  const pocket=at('js/beagu-pocket-court-v2.js'),comm=at('js/beagu-communication-court-v11406.js');
  assert.equal(h.split(modelTag).length,2,file);
  assert.ok(h.indexOf(modelTag)<pocket&&pocket<at('js/beagu-first-visit-tour-v1.js'),file+' menu before tour');
  assert.ok(at('styles/beagu-pocket-court-v2.css')>=0&&at('styles/beagu-first-visit-tour-v1.css')>=0,file);
  if(!['index.html','school-qa.html'].includes(file))assert.ok(h.indexOf(modelTag)<comm&&comm<pocket,file+' launcher before drawer');
 }
}
// Historical snapshots compare exact asset tags after rewinding only known revisions.
// The current tags and order are independently validated in checkModel().
function beforeMenu(html){
 if(!html.includes(modelTag))return html;
 const prior={
  'js/beagu-communication-court-v11406.js':'20261227-v202228m',
  'js/beagu-pocket-court-v2.js':'20261227-v202228l',
  'styles/beagu-pocket-court-v2.css':html.includes('id="region-honor-live"')?'20261216-together-r2':'20261223-menu-unify-r1',
  'js/beagu-first-visit-tour-v1.js':'20270101-tour2',
  'styles/beagu-first-visit-tour-v1.css':'20270101-tour2',
  'js/beagu-school-subscription-v1.js':'20261227-v202228m',
  'js/beagu-home-navigation-v1.js':'20261216-together-r2',
  'js/beagu-guide-popup-v1.js':'20261225-v20205',
  'js/beagu-bolly-widget-v1.js':'20270101-copy1'
 };
 for(const [asset,old] of Object.entries(prior))html=html.replace(asset+'?v='+rev+'"',asset+'?v='+old+'"');
 return html.replace(modelTag+'\n','');
}
module.exports={routes,labels,checkModel,beforeMenu};
