'use strict';
// node tests/menu-unify.cjs
// Menu composition is identical on the mobile drawer (pocket), the desktop
// sidebar (communication) and the Bolly side menu (index/school-qa), and
// lock surfaces open the shared participation dialog.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const {routes:ROUTES,labels:LABELS,checkModel}=require('./helpers/school-menu-contract.cjs');
checkModel();
const pocket=read('js/beagu-pocket-court-v2.js');
assert.ok(pocket.includes("menu.build(nav,chat?'bolly':'pocket',close)"));
assert.ok(pocket.includes("menu.build(chat,'bolly')"));
const comm=read('js/beagu-communication-court-v11406.js');
assert.ok(comm.includes("menu.build(nav,'desktop')"));
assert.ok(comm.includes("var mobileRoutes=menu.routes.filter"));
assert.ok(!comm.includes('beagu-subscription-section')&&!pocket.includes('beagu-subscription-section'));
for(const page of ['index.html','school-qa.html']){
 const nav=read(page).match(/<nav class="bolly-side"[\s\S]*?<\/nav>/)?.[0];
 const links=[...nav.matchAll(/<a href="([^"]+)" data-menu-route="\w+"[^>]*>([^<]+)<\/a>/g)];
 assert.deepEqual(links.map(m=>m[1]),ROUTES,page+' fallback routes');
 assert.deepEqual(links.map(m=>m[2]),LABELS,page+' fallback labels');
 assert.ok(!nav.includes('#subscription-lv0')&&!nav.includes('나의 페이지'));
 assert.match(nav,/data-menu-route="recent" hidden/);
}

// Bolly header: no back link, Bolly centered via grid, history lock at right,
// menu toggle at left (it hides itself while the side menu is open).
for(const page of ['index.html','school-qa.html']){
 const html=read(page);
 assert.doesNotMatch(html,/aria-label="배구지수 홈으로 돌아가기"/,page+' no back link');
 assert.match(html,/grid-template-columns: 1fr auto 1fr/,page+' centered header grid');
 assert.match(html,/#history-toggle \{ grid-column: 3; grid-row: 1; justify-self: end; \}/,page+' lock at right');
 assert.match(html,/\.topbar-inner > \.bolly-center \{ grid-column: 2; grid-row: 1; \}/,page+' bolly center column');
 assert.ok(pocket.includes("toggle.classList.add('is-hidden')")&&pocket.includes("toggle.classList.remove('is-hidden')"));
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
