'use strict';
// v2.02.07 볼리 토스 미니게임 작은 창 리뉴얼 — 정적 계약 검증 (브라우저·네트워크 없음)
//  · 게임판은 대기 말풍선(작은 창) 안에만 붙고 전체 화면·좌측 메뉴를 덮지 않는다
//  · 배구공 크기: 지름 80~88px (기존 34px의 2.3배 이상 = 면적 약 5.6~6.7배)
//  · 귀여운 양손(장갑) SVG + 토스할 때 굽혔다 펴지는 모션
//  · 입력 분리: 데스크탑 click만 / 모바일 pointerdown(터치)만, hover·mousemove 규칙 없음
//  · 위젯 말풍선 안 compact 게임, school-qa·index 모두 엔진을 불러온다
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const engine = read('js/beagu-bolly-toss-v1.js');
const css = read('styles/beagu-bolly-toss-v1.css');
const widget = read('js/beagu-bolly-widget-v1.js');
const widgetCss = read('styles/beagu-bolly-widget-v1.css');
const pages = ['school-qa.html', 'index.html'];

for (const file of pages) {
  const html = read(file);
  check(file + ' loads shared toss css', html.includes('styles/beagu-bolly-toss-v1.css?v=20261225-v202215'));
  check(file + ' loads toss engine before inline app', html.indexOf('js/beagu-bolly-toss-v1.js?v=20261225-v202215') > 0 && html.indexOf('js/beagu-bolly-toss-v1.js?v=20261225-v202215') < html.indexOf('<script>\n"use strict";'));
  check(file + ' no old fullscreen toss css', !/\.toss-arena\s*\{\s*position:\s*absolute;\s*inset:\s*0/.test(html) && !html.includes('tossHandSvg'));
  check(file + ' wrapper mounts engine into pending window', html.includes('engine.mount(container, { stageLine })'));
  check(file + ' pending message is the game container', html.includes('createTossGame(line, pending)'));
  check(file + ' no createTossGame(line) full-screen call', !html.includes('createTossGame(line);'));
  // 데스크탑뿐 아니라 모바일에서도 이 게임판이 창 안에 붙는다 (body/main에 absolute로 덧붙이지 않는다)
  check(file + ' no arena appended to main.app', !html.includes('appendChild(arena)'));
}
check('index.html ask carries is_test/source_kind like school-qa', read('index.html').includes('askPayload.source_kind = askTestSource'));

// 엔진: 작은 창 컨테이너 안에만 붙인다
check('engine mounts into given container only', engine.includes('container.appendChild(arena)') && !/document\.body\.appendChild|querySelector\("main/.test(engine));
check('engine keeps daily-limit server policy via toss_award', engine.includes('action: "toss_award"') && engine.includes('beagu-level-api'));
const stripJs = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const stripCss = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '');
check('engine has no hover/mousemove handlers', !/mousemove|mouseover|mouseenter|pointermove|onmousemove/.test(stripJs(engine)) && !/\.toss-(ball|stage|hands)[^{]*:hover/.test(stripCss(css)));
// 입력 분리: 데스크탑 click만, 터치 기기 pointerdown(터치)만
const touchBranch = engine.slice(engine.indexOf('if (touchMode) {'), engine.indexOf('} else {', engine.indexOf('if (touchMode) {'))).replace(/\/\/.*$/gm, '');
const clickBranch = engine.slice(engine.indexOf('} else {', engine.indexOf('if (touchMode) {')), engine.indexOf('stage.appendChild(el);')).replace(/\/\/.*$/gm, '');
check('touch mode uses pointerdown only', touchBranch.includes('addEventListener("pointerdown"') && touchBranch.includes('event.pointerType === "mouse"') && !touchBranch.includes('"click"'));
check('desktop mode uses click only', clickBranch.includes('addEventListener("click"') && clickBranch.includes('event.pointerType === "touch"') && !clickBranch.includes('pointerdown'));
check('engine uses SVG ball and mitten pair hands', engine.includes('function ballSvg()') && engine.includes('function handsSvg()') && engine.includes('#ffe6cc') && engine.includes('function handsSvg') && engine.includes('clipPath'));
check('hands bump animation hook exists', engine.includes('is-bumping') && css.includes('.toss-hands.is-bumping') && css.includes('@keyframes tossHandsBump'));
check('ball svg replaces emoji text', !engine.includes('textContent = "🏐"') && !engine.includes('textContent = "⚽"'));

// 공 크기: 기존 34px의 2.2배(지름) 이상, 면적 5배 이상
const basePx = Number((css.match(/\.toss-arena\s*\{[^}]*--toss-ball:\s*(\d+)px/) || [])[1]);
const compactPx = Number((css.match(/\.toss-arena--compact\s*\{[^}]*--toss-ball:\s*(\d+)px/) || [])[1]);
const mobilePx = Number((css.match(/@media \(max-width: 480px\)\s*\{\s*\.toss-arena\s*\{[^}]*--toss-ball:\s*(\d+)px/) || [])[1]);
for (const px of [basePx, compactPx, mobilePx]) {
  check('ball size ' + px + 'px is at least 2.2x diameter and 5x area of 34px', px >= 75 && px / 34 >= 2.2 && Math.pow(px / 34, 2) >= 5);
}
check('arena is an in-flow small window (not absolute fullscreen)', /\.toss-arena\s*\{[^}]*position:\s*relative/.test(css) && !/\.toss-arena\s*\{[^}]*inset:\s*0;/.test(css));
check('arena height is a small window', /height:\s*clamp\(38\dpx,\s*52vh,\s*440px\)/.test(css));
check('shared css keeps retry button style', css.includes('.toss-retry'));

// 위젯: 대기 말풍선 안 compact 게임
check('widget loads engine lazily', widget.includes('beagu-bolly-toss-v1.js?v=20261225-v202215') && widget.includes('beagu-bolly-toss-v1.css?v=20261225-v202215'));
check('widget pending ask shows toss game', widget.includes("pending: true, toss: true") && widget.includes("variant: 'compact'") && widget.includes('finishWidgetToss'));
check('widget render syncs toss slot', widget.includes('syncWidgetToss()') && widget.includes('data-bw-toss='));
check('widget stops game on close', widget.includes('stopWidgetTossRecord(rec)'));
check('widget css makes room for compact toss window', widgetCss.includes('.beagu-bw-msg.bot.has-toss') && widgetCss.includes('.beagu-bw-toss-slot'));
check('widget script version bumped across pages', read('home.html').includes('beagu-bolly-widget-v1.js?v=20261225-v202215') && read('member-card.html').includes('beagu-bolly-widget-v1.js?v=20261225-v202215'));

// school-qa 인라인 스크립트는 innerHTML 금지 계약 유지 (기존 테스트와 같은 기준)
for (const file of pages) {
  const m = read(file).match(/<script>\n"use strict";([\s\S]*?)<\/script>/);
  check(file + ' inline app has no html sinks', !!m && !/innerHTML|outerHTML|insertAdjacentHTML/.test(m[1]));
}

console.log('PASS: bolly toss small-window v2.02.07 (' + passed + ' checks)');
