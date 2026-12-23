'use strict';
// node tests/menu-unify.cjs
// Menu composition is identical on the mobile drawer (pocket), the desktop
// sidebar (communication) and the Bolly side menu (index/school-qa), and
// lock surfaces open the shared participation dialog.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const ROUTES=['index.html','home.html','recent-schools.html','challenge.html','statistics.html','survey.html','honor-hall.html','school-mbti.html','games.html','culture-reports.html','guide.html'];
const LABELS=['볼리','둘러보기','나의 기록','챌린지','비교','참여통계','명예의 전당','학교 MBTI','플레이','리포트','안내'];

const pocket=read('js/beagu-pocket-court-v2.js');
assert.deepEqual([...pocket.matchAll(/\['(chat|home|recent|compare|stats|honor|mbti|play|challenge|report|guide)','([^']+)','([^']+)'/g)].map(x=>x[3]),ROUTES,'pocket routes');
assert.deepEqual([...pocket.matchAll(/\['(chat|home|recent|compare|stats|honor|mbti|play|challenge|report|guide)','([^']+)','([^']+)'/g)].map(x=>x[2]),LABELS,'pocket labels');
assert.match(read('styles/beagu-pocket-court-v2.css'),/#beaguPocketDrawer nav section\{padding:0;margin:0;background:transparent;border:0/,'drawer groups flat on reading pages');

const comm=read('js/beagu-communication-court-v11406.js');
const routesLine=comm.split('\n').find(l=>l.startsWith('const routes='));
assert.deepEqual([...routesLine.matchAll(/\["([^"]+)", "([^"]+)",/g)].map(x=>x[1]),ROUTES,'desktop routes');
assert.deepEqual([...routesLine.matchAll(/\["([^"]+)", "([^"]+)",/g)].map(x=>x[2]),LABELS,'desktop labels');
const fallbackLine=comm.split('\n').find(l=>l.startsWith('var mobileRoutes='));
assert.deepEqual([...fallbackLine.matchAll(/\['([^']+)','([^']+)'\]/g)].map(x=>x[1]),
 ['index.html','home.html','recent-schools.html','statistics.html','games.html','challenge.html','survey.html','culture-reports.html','guide.html'],'fallback card routes');
assert.deepEqual([...fallbackLine.matchAll(/\['([^']+)','([^']+)'\]/g)].map(x=>x[2]),
 ['볼리','둘러보기','나의 기록','비교','게임','챌린지','참여•통계','리포트','안내'],'fallback card labels');
assert.match(read('styles/beagu-harmonious-court-v11500.css'),/#beagu-primary-nav\.beagu-home-service-nav section\{padding:0;margin:0;background:transparent;border:0/,'sidebar groups flat on reading pages');

for(const page of ['index.html','school-qa.html']){
 const html=read(page);
 const nav=html.match(/<nav class="bolly-side"[\s\S]*?<\/nav>/)?.[0];
 assert.ok(nav,page+' bolly menu exists');
 assert.deepEqual([...nav.matchAll(/<a class="item" href="([^"]+)"/g)].map(x=>x[1]),ROUTES,page+' bolly routes');
 assert.deepEqual([...nav.matchAll(/<a class="item"[^>]*>(?:<svg[\s\S]*?<\/svg>)([^<]+)<\/a>/g)].map(x=>x[1]),LABELS,page+' bolly labels');
 assert.ok(!/[💬🧭🕘☑]/.test(nav),page+' no emoji menu icons');
 assert.match(nav,/<h3>나의 페이지<\/h3>/,page+' group title');
 assert.match(nav,/<h3>구독<\/h3>/,page+' subscription group');
 assert.equal((nav.match(/<svg /g)||[]).length,ROUTES.length,page+' line icons');
}

// Bolly header: no back link, lock (history) at left, Bolly centered via grid.
for(const page of ['index.html','school-qa.html']){
 const html=read(page);
 assert.doesNotMatch(html,/aria-label="배구지수 홈으로 돌아가기"/,page+' no back link');
 assert.match(html,/grid-template-columns: 1fr auto 1fr/,page+' centered header grid');
 assert.match(html,/#history-toggle \{ justify-self: start; \}/,page+' lock at left');
}
console.log('PASS: unified menu composition and Bolly header');
