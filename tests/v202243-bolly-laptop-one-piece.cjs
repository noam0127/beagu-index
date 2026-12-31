'use strict';
/*
 * v2.02.43 로컬 볼리 노트북 재디자인 계약 검증 (2026-12-31 · 석담님 IMG_7836 · 로컬 커밋만, 자정 통합 배포 대기)
 *
 *  「너무 다르잖아. 볼리의 키보드와 모니터가 분리됐어. 피클에게 아예 노트북을 가져와서 디자인해」
 *   → 뚜껑(화면 뒷판) 아랫변(경첩)에서 받침(키보드 덱)이 한 덩어리로 이어지는 피클식 3/4 노트북.
 *
 *  · 위젯 JS LAPTOP_SVG · 스킨 JS laptopSvg() · school-qa.html · index.html 인라인 아바타의 4곳이 같은 그림이어야 한다.
 *  · 위치·트리거(생각 중일 때만 · 위젯 FAB·머리 아바타·본문 thinking 표정)와 안경·코드 클래스는 그대로.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); }
  passed += 1;
};

const KEY = '20261231-v202243';
const widget = read('js/beagu-bolly-widget-v1.js');
const skins = read('js/beagu-bolly-skins-v1.js');
const widgetCss = read('styles/beagu-bolly-widget-v1.css');
const indexHtml = read('index.html');
const schoolQaHtml = read('school-qa.html');

// 한 덩어리 노트북의 식별 좌표 — 뚜껑(TL·TR·BR·BL) · 받침 경첩(BL→BR) · 받침 앞변(FL→FR)
const LID = 'M17.2 66.1 Q17.5 63.5 20.1 63.7 L60.4 66.8 Q63.0 67.0 63.3 69.6 L66.2 94.9 Q66.5 97.5 63.9 97.6 L16.1 99.9 Q13.5 100.0 13.8 97.4 Z';
const DECK = 'M15.6 101.2 Q13.5 100.0 15.9 99.9 L64.1 97.6 Q66.5 97.5 68.6 98.7 L79.9 105.3 Q82.0 106.5 79.6 106.6 L31.4 108.9 Q29.0 109.0 26.9 107.8 Z';
const BASE = 'M14.8 99.9 Q13.5 100.0 14.6 100.7 L27.9 108.3 Q29.0 109.0 29.0 110.3 L29.0 110.9 Q29.0 112.2 30.3 112.1 L80.7 109.8 Q82.0 109.7 82.0 108.4 L82.0 107.8 Q82.0 106.5 80.9 105.8 L67.6 98.2 Q66.5 97.5 65.2 97.6 Z';
const LOGO = 'translate(40.1 82.0) rotate(-4)';
const SHADOW = '<ellipse cx="50" cy="112.8" rx="35" ry="3.2" fill="#2f3a4a" opacity=".13"/>';
// 옛 그림(떨어진 두 조각: 기울어진 뚜껑 + 오른쪽으로 삐져나온 얇은 판)의 좌표 — 실웹 화면·자산 어디에도 남지 않는다
const OLD_PARTS = ['M17 62.5 L70.5 69 L76.5 100.8 L12.5 101.8 Z', 'M75.2 98.6 L103.6 100.6', 'M78.2 108.8 L109 108.2', 'cx="54" cy="113.6" rx="42" ry="3.8"'];

// ── ① 위젯 JS: LAPTOP_SVG (MASCOT · MASCOT_MINI 공용) ──────────────────────
{
  const m = widget.match(/const LAPTOP_SVG = `([\s\S]*?)`;/);
  check('위젯 JS: LAPTOP_SVG 존재', !!m);
  const s = m ? m[1] : '';
  check('위젯 JS: 뚜껑·받침(실루엣+윗면)·로고·그림자 = 한 덩어리 노트북', s.includes(LID) && s.includes(DECK) && s.includes(BASE) && s.includes(LOGO) && s.includes(SHADOW));
  check('위젯 JS: 뚜껑 fill #dde3ec · 클래스(beagu-bw-laptop-inner bolly-laptop-inner) · 코드 줄 3개(b1/b2/b3) 유지',
    s.includes(`<path d="${LID}" fill="#dde3ec" stroke="#46566e" stroke-width="2.4"` ) &&
    s.includes('class="beagu-bw-laptop-inner bolly-laptop-inner"') &&
    s.includes('class="beagu-bw-code-line bolly-code-line b1"') && s.includes('class="beagu-bw-code-line bolly-code-line b2"') && s.includes('class="beagu-bw-code-line bolly-code-line b3"'));
  check('위젯 JS: 옛 분리형 노트북 좌표 0', OLD_PARTS.every((p) => !s.includes(p)));
  check('위젯 JS: MASCOT · MASCOT_MINI 두 곳 공용 ${LAPTOP_SVG} · 안경 유지', (widget.match(/\$\{LAPTOP_SVG\}/g) || []).length === 2 && widget.includes('class="bolly-glasses"'));
  // 경첩 공유: 뚜껑 아랫변(BL 13.5,100 → BR 66.5,97.5)과 받침 윗면의 뒤변(13.5,100 → 66.5,97.5)이 같은 두 점
  check('위젯 JS: 경첩 두 점(BL 13.5 100 · BR 66.5 97.5)을 뚜껑과 받침이 함께 쓴다 → 이어진 한 덩어리',
    s.includes('Q13.5 100.0 13.8 97.4 Z') && s.includes('Q66.5 97.5 63.9 97.6') && s.includes('M15.6 101.2 Q13.5 100.0') && s.includes('Q66.5 97.5 68.6 98.7'));
}

// ── ② 스킨 JS: VM 실행 — laptopSvg() 가 같은 한 덩어리 노트북을 그린다 ─────────
{
  const sandbox = { console };
  sandbox.globalThis = sandbox; sandbox.window = undefined;
  vm.createContext(sandbox);
  vm.runInContext(skins, sandbox, { filename: 'beagu-bolly-skins-v1.js' });
  const B = sandbox.BeaguBollySkins;
  let plainLaptop = 0, thinkLaptop = 0, thinkOn = 0, widgetLaptop = 0, widgetOn = 0, newLid = 0, oldLid = 0;
  for (const s of B.SKINS) for (const e of B.EXPRESSIONS) {
    const h = B.svgString(s.id, e);
    if (h.includes('class="bolly-laptop')) plainLaptop += 1;
    if (e === 'thinking' && h.includes('class="bolly-laptop bolly-laptop--on"')) thinkOn += 1;
    if (e === 'thinking' && h.includes(LID.replace('M17.2 66.1', 'M17.2 66.1')) && h.includes(`fill="url(#bs-lid-${s.id})"`)) thinkLaptop += 1;
    if (h.includes(OLD_PARTS[0])) oldLid += 1;
    const w = B.widgetSvgString(s.id, e);
    if (w.includes('class="bolly-laptop" aria-hidden="true"') && w.includes(LID) && w.includes(DECK)) widgetLaptop += 1;
    if (w.includes('bolly-laptop--on')) widgetOn += 1;
    if (h.includes(LID)) newLid += 1;
  }
  check('VM: 스킨 5종×표현 5종 — 일반 그림 노트북은 thinking 만 · --on 클래스 유지', plainLaptop === 5 && thinkOn === 5 && thinkLaptop === 5 && newLid === 5, { plainLaptop, thinkOn, thinkLaptop, newLid });
  check('VM: 위젯 그림은 25개 모두 laptop 요소 + 뚜껑·받침(한 덩어리) · --on 없음', widgetLaptop === 25 && widgetOn === 0, { widgetLaptop, widgetOn });
  check('VM: 옛 분리형 노트북 좌표 0 · idle 에는 노트북 없음', oldLid === 0 && !B.svgString('bolly_base', 'idle').includes('bolly-laptop') && !B.svgString('bolly_rose', 'idle').includes('bolly-laptop'));
  check('스킨 JS: laptopSvg(lidFill, onClass) · 스킨 뚜껑 그라디언트(bs-lid-*) 유지', skins.includes('function laptopSvg(lidFill, onClass) {') && skins.includes("ornament(s) + (useLaptop ? laptopSvg('url(#bs-lid-' + s.id + ')', laptopOn) : '') + '</svg>'"));
  check('스킨 JS: 옛 분리형 노트북 좌표 0', OLD_PARTS.every((p) => !skins.includes(p)) && !skins.includes('translate(41 85.5) rotate(-7)'));
  check('스킨 JS: 그림자·로고·키 줄(b1/b2/b3) 클래스 유지', skins.includes(SHADOW) && skins.includes(LOGO) && skins.includes('class="beagu-bw-code-line bolly-code-line b1"'));
}

// ── ③ 페이지 인라인 아바타(school-qa.html · index.html) ─────────────────────
for (const [p, h] of [['index.html', indexHtml], ['school-qa.html', schoolQaHtml]]) {
  check(p + ': 인라인 노트북 = 한 덩어리 노트북(뚜껑 url(#bolly-lid) + 받침 + 로고 + 그림자)', h.includes(`<path d="${LID}" fill="url(#bolly-lid)"`) && h.includes(DECK) && h.includes(BASE) && h.includes(LOGO) && h.includes(SHADOW));
  check(p + ': 옛 분리형 노트북 좌표 0', OLD_PARTS.every((x) => !h.includes(x)) && !h.includes('translate(41 85.5) rotate(-7)'));
  check(p + ': 노트북은 생각 중(bolly-thinking/is-thinking)에만 표시 규칙 그대로', h.includes('.bolly-laptop { display: none; }') && h.includes('.topbar.bolly-thinking .bolly-laptop, .topbar.is-thinking .bolly-laptop { display: block; }'));
  check(p + ': 스킨 JS 캐시 키 ' + KEY, h.includes('js/beagu-bolly-skins-v1.js?v=' + KEY));
  // 그룹 열림·닫힘 짝이 맞는다
  const g = h.match(/<g class="bolly-laptop" aria-hidden="true">[\s\S]*?<\/g><\/g><\/svg><\/button>/);
  check(p + ': 인라인 노트북 그룹 4열림/4닫힘', !!g && (g[0].match(/<g/g) || []).length === 4 && (g[0].match(/<\/g>/g) || []).length === 4);
}

// ── ④ 위젯 CSS 표시 규칙(그대로) · 캐시 키 갱신 ──────────────────────────────
check('위젯 CSS: 노트북은 .bolly-laptop--on · is-thinking FAB/머리 아바타에만 · FAB 대기엔 숨김 (변경 없음)',
  widgetCss.includes('.bolly-laptop{display:none}') &&
  widgetCss.includes('.bolly-laptop--on,\n.beagu-bw-root.is-thinking .beagu-bw-fabbox .bolly-laptop,\n.beagu-bw-root.is-thinking .beagu-bw-head-avatar .bolly-laptop{display:block}') &&
  widgetCss.includes('.beagu-bw-avatar .bolly-laptop{display:none!important}') &&
  widgetCss.includes('.beagu-bw-root.is-thinking .beagu-bw-fabbox .beagu-bw-laptop-inner,') &&
  widgetCss.includes('@keyframes beaguBwLaptopBob'));

const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
const widgetRefs = htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=' + KEY));
const skinsRefs = htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-skins-v1.js?v=' + KEY));
const stale = htmlFiles.filter((f) => /js\/beagu-bolly-(widget|skins)-v1\.js\?v=(?!20261231-v202243)/.test(read(f)));
check('캐시 키 ' + KEY + ': 위젯 JS ' + widgetRefs.length + '쪽 · 스킨 JS ' + skinsRefs.length + '쪽 · 옛 키 남은 쪽 0', widgetRefs.length >= 45 && skinsRefs.length >= 3 && stale.length === 0, { widgetRefs: widgetRefs.length, skinsRefs: skinsRefs.length, stale });
check('위젯 JS 내부 로더(스킨 스크립트)도 새 키', widget.includes("sk.src = 'js/beagu-bolly-skins-v1.js?v=" + KEY + "';"));

console.log('PASS v202243 bolly laptop one-piece (' + passed + ' checks)');
