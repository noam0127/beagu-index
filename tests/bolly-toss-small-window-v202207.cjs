'use strict';
// v2.02.19 볼리 토스 미니게임 — 작은 창·한 공(볼리 이미지) 계약 검증 (브라우저·네트워크 없음)
//  · 게임판은 넘겨받은 작은 창(컨테이너) 안에만 붙고 전체 화면·좌측 메뉴를 덮지 않는다
//  · 배구공 크기: 지름 80~88px (기존 34px의 2.3배 이상 = 면적 약 5.6~6.7배)
//  · v2.02.19: 공은 하나(볼리 이미지 SVG). 학생(장갑 양손) 캐릭터 삭제. 하단 채팅창 경계에 닿으면 패배
//  · 입력 분리: 데스크탑 click만 / 모바일 pointerdown(터치)만, hover·mousemove 규칙 없음
//  · 위젯 대화 영역 끝의 compact 게임 호스트 하나, school-qa·index 모두 엔진을 불러온다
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
  check(file + ' loads shared toss css', html.includes('styles/beagu-bolly-toss-v1.css?v=20261228-v202231c'));
  check(file + ' loads toss engine before inline app', html.indexOf('js/beagu-bolly-toss-v1.js?v=20270101-gamefun1') > 0 && html.indexOf('js/beagu-bolly-toss-v1.js?v=20270101-gamefun1') < html.indexOf('<script>\n"use strict";'));
  check(file + ' no old fullscreen toss css', !/\.toss-arena\s*\{\s*position:\s*absolute;\s*inset:\s*0/.test(html) && !html.includes('tossHandSvg'));
  check(file + ' wrapper mounts engine into a toss host slot', html.includes('tossCtrl = engine.mount(slot, {'));
  check(file + ' toss host lives outside #messages (stream end)', html.includes('const hostParent = chatView || (messagesEl && messagesEl.parentNode) || messagesEl;'));
  check(file + ' no arena appended to main.app', !html.includes('appendChild(arena)'));
  check(file + ' old pending-bubble game container is gone', !html.includes('createTossGame(line, pending)') && !html.includes('function createTossGame('));
}
check('index.html ask carries is_test/source_kind like school-qa', read('index.html').includes('askPayload.source_kind = askTestSource'));

// 엔진: 작은 창 컨테이너 안에만 붙인다
check('engine mounts into given container only', engine.includes('container.appendChild(arena)') && !/document\.body\.appendChild|querySelector\("main/.test(engine));
check('engine keeps daily-limit server policy via toss_award', engine.includes('action: "toss_award"') && engine.includes('beagu-level-api'));
const stripJs = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const stripCss = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '');
check('engine has no hover/mousemove handlers', !/mousemove|mouseover|mouseenter|pointermove|onmousemove/.test(stripJs(engine)) && !/\.toss-(ball|stage|bolly)[^{]*:hover/.test(stripCss(css)));
// 입력 분리: 데스크탑 click만, 터치 기기 pointerdown(터치)만
const touchBranch = engine.slice(engine.indexOf('if (touchMode) {'), engine.indexOf('} else {', engine.indexOf('if (touchMode) {'))).replace(/\/\/.*$/gm, '');
const clickBranch = engine.slice(engine.indexOf('} else {', engine.indexOf('if (touchMode) {')), engine.indexOf('stage.appendChild(el);')).replace(/\/\/.*$/gm, '');
check('touch mode uses pointerdown and an assistive click fallback', touchBranch.includes('addEventListener("pointerdown"') && touchBranch.includes('event.pointerType === "mouse"') && touchBranch.includes('addEventListener("click"') && touchBranch.includes('event.detail > 0') && touchBranch.includes('TOSS_TOUCH_CLICK_GUARD_MS'));
check('desktop mode uses pointerdown(mouse) with keyboard click fallback (#131)', clickBranch.includes('addEventListener("pointerdown"') && clickBranch.includes('addEventListener("click"') && clickBranch.includes('event.pointerType === "touch"') && clickBranch.includes('event.detail > 0'));
// v2.02.19: 한 공(볼리 이미지) — 학생(장갑 양손) 캐릭터 삭제
check('engine draws one Bolly image svg (not hands)', engine.includes('function bollySvg(') && engine.includes('viewBox: "0 0 120 120"') && engine.includes('toss-bolly-body-'));
check('engine removed the two mitten-hand characters', !engine.includes('function handsSvg') && !engine.includes('toss-hands') && !engine.includes('#ffe6cc'));
check('engine keeps a single ball (no extra balls)', !engine.includes('TOSS_MAX_BALLS') && !engine.includes('TOSS_EXTRA_MS') && engine.includes('const doll = { el: null, x: 0, y: 0, vx: 0, vy: 0 };'));
check('engine has ready / live / lost states', engine.includes('let state = "ready";') && engine.includes('state === "lost"') && engine.includes('function lose()') && engine.includes('function restart()'));
check('engine loses at the bottom chat boundary', engine.includes('if (doll.y >= floorY) { doll.y = floorY; place(); lose(); return; }') && engine.includes('하단 채팅창'));
check('engine bounces irregularly off left/right walls and ceiling', engine.includes('doll.vx = dir * (70 + Math.random() * 180)') && engine.includes('if (doll.x <= 0)') && engine.includes('if (doll.y <= 0)'));
check('engine shows restart button after losing', engine.includes('restartBtn.textContent = "다시 도전"') && engine.includes('restartBtn.style.display = "";'));
check('engine always renders the end button', engine.includes('titlebar.append(dots, title, titleSub, endBtn);') && engine.includes('endBtn.textContent = "종료하기"'));
check('engine ball svg replaces emoji text', !engine.includes('textContent = "🏐"') && !engine.includes('textContent = "⚽"'));

// 공 크기: 기존 34px의 2.2배(지름) 이상, 면적 5배 이상
const basePx = Number((css.match(/\.toss-arena\s*\{[^}]*--toss-ball:\s*(\d+)px/) || [])[1]);
const compactPx = Number((css.match(/\.toss-arena--compact\s*\{[^}]*--toss-ball:\s*(\d+)px/) || [])[1]);
const mobilePx = Number((css.match(/@media \(max-width: 480px\)\s*\{\s*\.toss-arena\s*\{[^}]*--toss-ball:\s*(\d+)px/) || [])[1]);
for (const px of [basePx, compactPx, mobilePx]) {
  check('ball size ' + px + 'px is at least 2.2x diameter and 5x area of 34px', px >= 75 && px / 34 >= 2.2 && Math.pow(px / 34, 2) >= 5);
}
check('arena is an in-flow small window (not absolute fullscreen)', /\.toss-arena\s*\{[^}]*position:\s*relative/.test(css) && !/\.toss-arena\s*\{[^}]*inset:\s*0;/.test(css));
check('arena height is a small window', /height:\s*clamp\(38\dpx,\s*52vh,\s*440px\)/.test(css));
check('shared css styles the chat-boundary floor', css.includes('.toss-floor {') && css.includes('.toss-floor-label'));
check('shared css has no hand character styles', !css.includes('.toss-hands') && !css.includes('tossHandsBump'));
check('shared css keeps retry button style', css.includes('.toss-retry'));

// 위젯: 대화 영역 맨 끝의 compact 게임 호스트 하나
check('widget loads engine lazily', widget.includes('beagu-bolly-toss-v1.js?v=20270101-gamefun1') && widget.includes('beagu-bolly-toss-v1.css?v=20261228-v202231c'));
// v2.02.28: 위젯도 패널 전체를 덮는 투명 오버레이에서 자동 시작하고, 답이 도착하면 볼리가 fab으로 돌아간 뒤 닫힌다.
check('widget pending ask opens unified toss game', widget.includes("widgetTossOpen({ mode: 'wait', label: '볼리가 생각하는 동안 볼리가 떨어지지 않게 토스해주세요' })") && widget.includes("variant: 'overlay'") && widget.includes('overlay: true') && widget.includes('autoStart: true') && widget.includes('widgetTossWaitDone') && !widget.includes('finishWidgetToss'));
check('widget render re-attaches the single toss host', widget.includes('if (widgetTossHost) panel.appendChild(widgetTossHost);') && widget.includes('beagu-bw-toss-host'));
check('widget stops game on close', widget.includes('widgetTossRemove();'));
check('widget css makes room for toss host', widgetCss.includes('.beagu-bw-toss-host{') && widgetCss.includes('.beagu-bw-toss-host .beagu-bw-toss-slot{'));
check('widget script version bumped across pages', read('home.html').includes('beagu-bolly-widget-v1.js?v=20270101-bollyfold1') && read('member-card.html').includes('beagu-bolly-widget-v1.js?v=20270101-bollyfold1'));

// school-qa 인라인 스크립트는 innerHTML 금지 계약 유지 (기존 테스트와 같은 기준)
for (const file of pages) {
  const m = read(file).match(/<script>\n"use strict";([\s\S]*?)<\/script>/);
  check(file + ' inline app has no html sinks', !!m && !/innerHTML|outerHTML|insertAdjacentHTML/.test(m[1]));
}

console.log('PASS: bolly toss small-window v2.02.19 (' + passed + ' checks)');
