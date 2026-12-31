'use strict';
// node tests/menu-unify.cjs
// Menu composition is identical on the mobile drawer (pocket), the desktop
// sidebar (communication) and the Bolly side menu (index/school-qa), and
// lock surfaces open the shared participation dialog.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const ROUTES=['index.html','home.html','participate.html','recent-schools.html','challenge.html','member-card.html','store.html','region-finder.html','statistics.html','survey.html','honor-hall.html','school-mbti.html','games.html','culture-reports.html','guide.html'];
const LABELS=['기본대화','둘러보기','설문참여','나의 기록','챌린지','회원증','스토어','지역찾기','지역·학교비교','통계','명예의 전당','학교 MBTI','플레이','리포트','안내'];

const pocket=read('js/beagu-pocket-court-v2.js');
assert.deepEqual([...pocket.matchAll(/\['(chat|home|recent|compare|region|ask|stats|honor|mbti|play|challenge|member|store|report|guide)','([^']+)','([^']+)'/g)].map(x=>x[3]),ROUTES,'pocket routes');
assert.deepEqual([...pocket.matchAll(/\['(chat|home|recent|compare|region|ask|stats|honor|mbti|play|challenge|member|store|report|guide)','([^']+)','([^']+)'/g)].map(x=>x[2]),LABELS,'pocket labels');
assert.match(read('styles/beagu-pocket-court-v2.css'),/#beaguPocketDrawer nav section\{padding:0;margin:0;background:transparent;border:0/,'drawer groups flat on reading pages');

const comm=read('js/beagu-communication-court-v11406.js');
const routesLine=comm.split('\n').find(l=>l.startsWith('const routes='));
assert.deepEqual([...routesLine.matchAll(/\["([^"]+)", "([^"]+)",/g)].map(x=>x[1]),ROUTES,'desktop routes');
assert.deepEqual([...routesLine.matchAll(/\["([^"]+)", "([^"]+)",/g)].map(x=>x[2]),LABELS,'desktop labels');
const fallbackLine=comm.split('\n').find(l=>l.startsWith('var mobileRoutes='));
assert.deepEqual([...fallbackLine.matchAll(/\['([^']+)','([^']+)'\]/g)].map(x=>x[1]),
 ['index.html','home.html','participate.html','recent-schools.html','region-finder.html','statistics.html','games.html','challenge.html','member-card.html','store.html','survey.html','culture-reports.html','guide.html'],'fallback card routes');
assert.deepEqual([...fallbackLine.matchAll(/\['([^']+)','([^']+)'\]/g)].map(x=>x[2]),
 ['기본대화','둘러보기','설문참여','나의 기록','지역찾기','지역·학교비교','플레이','챌린지','회원증','스토어','통계','리포트','안내'],'fallback card labels');
assert.match(read('styles/beagu-harmonious-court-v11500.css'),/#beagu-primary-nav\.beagu-home-service-nav section\{padding:0;margin:0;background:transparent;border:0/,'sidebar groups flat on reading pages');

for(const page of ['index.html','school-qa.html']){
 const html=read(page);
 const nav=html.match(/<nav class="bolly-side"[\s\S]*?<\/nav>/)?.[0];
 assert.ok(nav,page+' bolly menu exists');
 assert.deepEqual([...nav.matchAll(/<a class="item" href="([^"]+)"/g)].map(x=>x[1]),ROUTES,page+' bolly routes');
 assert.deepEqual([...nav.matchAll(/<a class="item"[^>]*>(?:<svg[\s\S]*?<\/svg>)([^<]+)<\/a>/g)].map(x=>x[1]),LABELS,page+' bolly labels');
 // v2.02.28m: 회원증(회원번호)이 있으면 Lv.0부터 구독한다 — 구독 잠금 항목만 「🔒 Lv.0」이고, 다른 메뉴 아이콘은 그대로 선 아이콘.
 assert.match(nav,/<a class="item bolly-sub-lock"[^>]*>🔒 Lv\.0<\/a>/,page+' subscription lock item');
 assert.ok(nav.includes('href="#subscription-lv0"') && nav.includes('aria-label="구독 · Lv.0 잠금 · 눌러서 회원번호 입력"'),page+' subscription lock Lv.0 label');
 assert.ok(!/[💬🧭🕘☑]/.test(nav.replace(/<a class="item bolly-sub-lock"[\s\S]*?<\/a>/,'')),page+' no emoji menu icons');
 assert.match(nav,/<h3>나의 페이지<\/h3>/,page+' group title');
 assert.match(nav,/<h3>구독<\/h3>/,page+' subscription group');
 assert.equal((nav.match(/<svg /g)||[]).length,ROUTES.length,page+' line icons');
}

// Bolly header: no back link, Bolly centered via grid, history lock at right,
// menu toggle at left (it hides itself while the side menu is open).
for(const page of ['index.html','school-qa.html']){
 const html=read(page);
 assert.doesNotMatch(html,/aria-label="배구지수 홈으로 돌아가기"/,page+' no back link');
 assert.match(html,/grid-template-columns: 1fr auto 1fr/,page+' centered header grid');
 assert.match(html,/#history-toggle \{ grid-column: 3; grid-row: 1; justify-self: end; \}/,page+' lock at right');
 assert.match(html,/\.topbar-inner > \.bolly-center \{ grid-column: 2; grid-row: 1; \}/,page+' bolly center column');
 assert.match(html,/t\.classList\.toggle\("is-hidden",o\)/,page+' menu toggle hides while menu open');
 assert.match(html,/\.bolly-menu-toggle\.is-hidden\{opacity:0;visibility:hidden;pointer-events:none\}/,page+' hidden menu toggle style');
}
// Lock surfaces: LV.X labels, card locks are buttons, delegated handler
// opens the existing participation dialog. The dialog field itself is
// unchanged in this candidate.
const card=read('js/school-search-card-v1.js');
assert.match(card,/function lockedValue\(cls,text,label\)\{\s+const level=\/Lv\\\.2\/\.test\(label\)\?2:1;\s+const n=el\('button',cls,text\);/,'card locks are buttons');
assert.match(card,/openParticipation\(level\)/,'card locks open the dialog');
assert.match(card,/🔒 LV\.1/,'card LV.1 label');assert.match(card,/🔒 LV\.2/,'card LV.2 label');
assert.doesNotMatch(card,/🔒 Lv\.[12]\+/,'no legacy plus lock label on card');
const auth=read('js/beagu-participation-auth-v2.js');
assert.match(auth,/\[data-beagu-lock-level\],\.d50-locked,\.tier-locked,\.compare-price-callout,\.report-reference-value/,'delegated lock handler');
assert.match(auth,/<h2 id="beaguParticipationTitle">회원번호 입력<\/h2>/,'unified participation field title');
assert.match(auth,/placeholder="회원번호 입력/,'unified participation field placeholder');
assert.match(auth,/Lv\.'\+level\+' 적립코드/,'shared badge shows common code');
assert.match(auth,/Lv\.'\+verifiedAccount\+' 회원번호/,'personal badge shows personal code');
assert.match(auth,/issue_lv1/,'Lv.1 issue path present');
assert.match(auth,/showLevel1Issued/,'Lv.1 issue window present');
assert.match(read('school-report.html'),/data-beagu-lock-level/,'report lock surfaces tagged');
assert.match(read('js/statistics-compare.js'),/beagu:participation-open',\{detail:\{targetLevel:2\}\}/,'compare AI lock opens dialog');
assert.match(read('js/mbti-evidence-page-v12801.mjs'),/🔒 LV\.2/,'mbti stat lock uses LV.X label');
assert.doesNotMatch(read('js/mbti-evidence-page-v12801.mjs'),/🔒 Lv\.2/,'no legacy Lv.X lock label on mbti page');
console.log('PASS: unified menu composition, Bolly header and lock-to-dialog surfaces');
const qa=read('school-qa.html');const idx=read('index.html');
for(const page of [qa,idx]){
 assert.doesNotMatch(page,/id="ai-level-button"/,'AI answer level picker removed');
 assert.doesNotMatch(page,/id="level-steps"/,'top-right level steps removed');
 assert.doesNotMatch(page,/id="privacy-toggle"/,'header 안내 button removed');
 assert.doesNotMatch(page,/id="level-panel"/,'level panel removed with level steps');
 assert.match(page,/id="history-toggle"/,'history toggle kept at right');
 assert.match(page,/id="bollyMenuToggle"/,'menu toggle kept at left');
 assert.match(page,/openParticipationForLevel/,'locked level opens participation');
}
