'use strict';
// v2.01.41: 교직문화 리포트 UI 개선의 정적 계약(메뉴 항목·활성 표시·서랍·본문 링크·다음에 볼 글·목록).
// 실제 화면·클릭 검증은 Playwright 검증 스크립트와 후보 PR 본문에 기록한다.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

// 1. 데스크톱·모바일 공통 좌측 메뉴: '플레이' 아래 최하단 '리포트'
const court = read('js/beagu-communication-court-v11406.js');
const pocket = read('js/beagu-pocket-court-v2.js');
assert.ok(court.includes('["games.html", "플레이", "play"], ["culture-reports.html", "리포트", "report"]];'), 'desktop route: report last after play');
assert.ok(pocket.includes("['report','리포트','culture-reports.html','M5 3h14v18H5zM8 7h8M8 11h8M8 15h5']"), 'mobile drawer route: report after play');
assert.ok(court.indexOf('games.html') < court.indexOf('culture-reports.html'), 'desktop order');
assert.ok(pocket.indexOf("['play'") < pocket.indexOf("['report'"), 'drawer order');
// 리포트(안내글) 메뉴만 활성화: culture-reports.html과 그 가이드 글만 리포트로 매핑한다.
assert.ok(court.includes("if(/^guide(?:-[a-z-]+)?\\.html$/.test(file))return 'culture-reports.html';"), 'guide pages map to the report menu');
const guideLine = pocket.slice(pocket.indexOf('const page='), pocket.indexOf('const page=') + 400);
assert.ok(guideLine.includes('/^guide(?:-[a-z-]+)?') && guideLine.includes("?'report':"), 'guide pages map to the report menu on mobile');
assert.match(court, /if\(href===serviceFor\(page\)\)link\.setAttribute\('aria-current','page'\)/);

// 2. 리포트 페이지와 홈의 공통 메뉴 서랍이 같아 보이도록: 페이지의 section 카드 규칙이 서랍에 새지 않는다.
const pocketCss = read('styles/beagu-pocket-court-v2.css');
assert.ok(pocketCss.includes('#beaguPocketDrawer nav section{display:grid;gap:3px;padding:0!important;margin:0!important;border:0!important;border-radius:0!important;background:transparent!important;box-shadow:none!important}'), 'drawer section reset');
assert.ok(pocketCss.includes('font-size:16px;letter-spacing:-.015em;animation:pocket-enter'), 'drawer text metrics aligned with home');
const transferCss = read('styles/beagu-transfer-court-v11405.css');
assert.ok(transferCss.includes(':where(html[data-beagu-reading-page]) article :is(section,aside){padding:18px 22px;'), 'reading section cards scoped to article');
assert.ok(!transferCss.includes(':where(html[data-beagu-reading-page]) :is(section,aside){'), 'no unscoped reading section cards');
const reports = read('culture-reports.html');
assert.ok(reports.includes('main section,main aside{padding:18px 22px;'), 'report page section cards scoped to main');
assert.ok(!reports.includes('}section,aside{') && !reports.includes('main,header,footer{'), 'no unscoped report header/section cards');
assert.ok(reports.includes('styles/beagu-culture-magazine-v1.css?v=20261222-report-ui-v20141'), 'report CSS cache key');

// 3. 리포트 본문 링크(둥근 링크 칩)와 '다음에 볼 글' 가로형 카드(제목 + 오른쪽 화살표)
const linkRule = ':where(html[data-beagu-reading-page]) article :is(p,li,blockquote,figcaption,td,th,dd) a:not(.cta)';
assert.ok(transferCss.includes(linkRule + '{color:#174ca1;font-weight:650;text-decoration:none;border-radius:.5em;'), 'reading prose link chip');
assert.ok(transferCss.includes(linkRule + ':hover{background:#dce9fb;color:#123f86;text-decoration:underline;'), 'reading prose link hover');
assert.ok(transferCss.includes('article h2#다음에-볼-글 + ul{list-style:none;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));'), 'next-article cards grid');
assert.ok(transferCss.includes('article h2#다음에-볼-글 + ul > li > a{display:flex;align-items:center;justify-content:space-between;'), 'next-article horizontal card');
assert.ok(transferCss.includes('article h2#다음에-볼-글 + ul > li > a::after{content:"→";'), 'next-article right arrow');
assert.ok(transferCss.includes('@media(max-width:600px){\n :where(html[data-beagu-reading-page]) article h2#다음에-볼-글 + ul{grid-template-columns:minmax(0,1fr)}'), 'next-article mobile single column');

// 4. 리포트 목록(목록 카드·제목·하트·조회수 유지)과 작고 정돈된 출처 링크, 상세에서는 안내 보드 숨김
const cultureCss = read('styles/beagu-culture-magazine-v1.css');
assert.ok(cultureCss.includes('.culture-magazine #culture-list-guide{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;'), 'report guide cards grid');
assert.ok(cultureCss.includes('.culture-magazine .culture-card{display:flex;flex-direction:column;gap:8px;'), 'report guide card');
assert.ok(cultureCss.includes('.culture-magazine .culture-card-link::after{content:"→";'), 'report guide CTA arrow');
assert.ok(cultureCss.includes('.culture-magazine:has(#culture-detail:not([hidden])) :is(.guide-quicknav,#guide-board){display:none!important}'), 'detail view hides the board');
assert.ok(cultureCss.includes('.culture-magazine .culture-source-link{display:inline-flex;align-items:center;gap:6px;margin:12px 0 4px;padding:7px 12px;border:1px solid #cfdcec;border-radius:10px;background:#f6f9fe;'), 'small tidy source link');
assert.ok(cultureCss.includes('.culture-magazine .culture-source-link::after{content:"↗";'), 'source link external arrow');
// 목록 동작(제목·하트·조회수)은 JS를 바꾸지 않았다: 목록 렌더러와 집계 문구가 그대로 있다.
const magazineJs = read('js/beagu-culture-magazine-v1.js');
assert.ok(magazineJs.includes("likeButton(item),shareButton(item),loungeButton()"), 'list hearts kept');
assert.ok(magazineJs.includes("el('span','조회 '+countText(item,'views'))"), 'list views kept');
assert.ok(magazineJs.includes("link(item.title,localPostUrl(item),'culture-item-title')"), 'list titles kept');
assert.ok(!magazineJs.includes('v2.01.41'), 'list script untouched by v2.01.41');

// 홈 피드 메뉴 추천·검색은 이전과 같은 메뉴 집합을 쓴다(리포트 메뉴 링크 제외).
const discovery = read('js/beagu-home-discovery-plus-v1.js');
assert.ok(discovery.includes("filter(a=>a.getAttribute('href')!=='culture-reports.html').map(a=>({"), 'home discovery excludes the report menu link');

// 5. 메뉴 계약 도우미가 새 라우트를 담는다.
const desk = require('./helpers/desktop-menu-contract.cjs');
const pocketContract = require('./helpers/pocket-court-contract.cjs');
assert.deepEqual(desk.routes, ['school-qa.html', 'index.html', 'recent-schools.html', 'challenge.html', 'statistics.html', 'survey.html', 'honor-hall.html', 'school-mbti.html', 'games.html', 'culture-reports.html']);
assert.deepEqual(desk.labels, ['기본 채팅 beta', '둘러보기', '나의 기록', '챌린지', '비교', '참여통계', '명예의 전당', '학교 MBTI', '플레이', '리포트']);
assert.deepEqual(pocketContract.ROUTES, desk.routes);
assert.deepEqual(pocketContract.LABELS, desk.labels);
console.log('PASS: culture-reports UI v2.01.41 static contract (menu, drawer parity, link chips, next cards, source link)');
