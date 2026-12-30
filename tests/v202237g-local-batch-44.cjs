'use strict';
/*
 * v2.02.37g → v2.02.38p 로컬 배치 44차 계약 검증 (2026-12-30, 배치 45차 지시로 그림 규칙 갱신)
 *
 * 석담님 지시(배치 45차 steer):
 *  · 안경은 우측 하단 위젯 볼리(위젯 FAB·위젯 머리/대화 아바타)만 — 본문·스토어 스킨 미리보기에는 안경 없음
 *  · 노트북은 '생각 중(thinking / loading)'일 때만 — 평소(idle) 위젯 FAB·본문 볼리·스토어 기본 상태에는 없음
 *  · 피클 사진(IMG_7767)처럼 왼쪽 앞에 비스듬히(3/4 원근) 놓인 입체 노트북 — 은색 뚜껑 뒷면 + 배구공 로고
 *    + 오른쪽 아래로 뻗은 키보드 덱(옆면 두께·바닥 그림자), 볼리는 노트북 뒤에서 눈만 빼꼼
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

const skins = read('js/beagu-bolly-skins-v1.js');
const widget = read('js/beagu-bolly-widget-v1.js');
const widgetCss = read('styles/beagu-bolly-widget-v1.css');
const storeJs = read('js/beagu-store-v1.js');
const catalogJs = read('js/beagu-store-catalog-v1.js');
const storeHtml = read('store.html');
const pages = { 'index.html': read('index.html'), 'school-qa.html': read('school-qa.html') };
const KEY = '20261230-v202238p';
const LID_PATH = '<path d="M17 62.5 L70.5 69 L76.5 100.8 L12.5 101.8 Z"';

// ── 1. 스킨 모듈 정적 + VM ────────────────────────────────────────────────────
check('스킨: 안경 함수 glasses(skin) 는 남아 있고 위젯 전용으로만 쓰인다', skins.includes('function glasses(skin) {') && skins.includes('showGlasses ? glasses(s) : \'\'') && skins.includes('glasses: true, laptop: \'always\''));
check('스킨: 금테 스킨(bolly_gold)만 금색 테 #a97f1f · 나머지 먹색 #2f3a4a', (skins.match(/glasses: '#2f3a4a'/g) || []).length === 4 && (skins.match(/glasses: '#a97f1f'/g) || []).length === 1);
check('스킨: 위젯 전용 widgetSvgString(skinId, expression) 공개', skins.includes('function widgetSvgString(skinId, expression) {') && skins.includes('widgetSvgString: widgetSvgString, glasses: glasses'));
check('스킨: 옛 평면 노트북(rotate(3 60 90) · 뚜껑 68~102.4 · 타원 로고 60,84.6) 제거', !skins.includes('rotate(3 60 90)') && !skins.includes('M33.5 68H86.5') && !skins.includes('<ellipse cx="60" cy="84.6"'));
check('스킨: 새 입체 노트북 laptopSvg(lidFill, onClass) — 왼쪽 앞 비스듬한 뚜껑 + 배구공 로고 + 키보드 덱/옆면/그림자', skins.includes('function laptopSvg(lidFill, onClass) {') && skins.includes(LID_PATH) && skins.includes('translate(41 85.5) rotate(-7)') && skins.includes('M75.2 98.6 L103.6 100.6') && skins.includes('<ellipse cx="54" cy="113.6" rx="42" ry="3.8"'));

{
  const sandbox = { console };
  sandbox.globalThis = sandbox; sandbox.window = undefined;
  vm.createContext(sandbox);
  vm.runInContext(skins, sandbox, { filename: 'beagu-bolly-skins-v1.js' });
  const B = sandbox.BeaguBollySkins;
  check('VM: SKINS 5종 · EXPRESSIONS 5종 · widgetSvgString 존재', !!B && B.SKINS.length === 5 && B.EXPRESSIONS.length === 5 && typeof B.widgetSvgString === 'function');
  let n = 0, g = 0, lap = 0, lapOn = 0, keys = 0, old = 0, wg = 0, wl = 0;
  for (const s of B.SKINS) for (const e of B.EXPRESSIONS) {
    const h = B.svgString(s.id, e);
    n += 1;
    if (h.includes('bolly-glasses')) g += 1;
    if (h.includes('class="bolly-laptop')) lap += 1;
    if (h.includes('bolly-laptop--on')) lapOn += 1;
    if (h.includes('class="beagu-bw-code-line bolly-code-line b1"') && h.includes('class="beagu-bw-code-line bolly-code-line b3"')) keys += 1;
    if (h.includes('#e6f4ff') || h.includes('M45 72.5h11') || h.includes('#3b5578')) old += 1;
    const w = B.widgetSvgString(s.id, e);
    if (w.includes('class="bolly-glasses"')) wg += 1;
    if (w.includes('class="bolly-laptop" aria-hidden="true"')) wl += 1;
  }
  check('VM: 스킨 5종×5표정(25) — 안경 0 · 노트북은 thinking 5개만(--on) · 키 줄 3개 · 옛 파란 화면 0', n === 25 && g === 0 && lap === 5 && lapOn === 5 && keys === 5 && old === 0, { n, g, lap, lapOn, keys, old });
  check('VM: 위젯용 widgetSvgString 은 25개 모두 안경 + 노트북 요소(--on 없음 → CSS is-thinking 때만 표시)', wg === 25 && wl === 25);
  const think = B.svgString('bolly_base', 'thinking');
  check('VM: thinking — 눈썹 + 눈동자(49/73, 55.4)가 뚜껑 윗선(62.5~69) 위로 빼꼼 · 입은 뚜껑에 가림', think.includes('<circle cx="49" cy="55.4" r="3.8"') && think.includes('<circle cx="73" cy="55.4" r="3.8"') && 55.4 + 3.8 < 62.5 && think.includes('<path d="M56 70.5 Q60 72.5 64 70.5"'));
  check('VM: idle — 노트북 없음(본문·스토어 기본 상태)', !B.svgString('bolly_base', 'idle').includes('bolly-laptop') && !B.svgString('bolly_rose', 'idle').includes('bolly-laptop'));
  check('VM: applyToDocument FAB = widgetSvgString(안경 + 노트북 요소) · 스킨 기본 ', skins.includes("fabAnim.innerHTML = widgetSvgString(skin === 'bolly_base' ? 'bolly_base' : skin, 'idle')"));
}

// ── 2. 위젯 JS · CSS ─────────────────────────────────────────────────────────
const lapBlock = (widget.match(/const LAPTOP_SVG = `([\s\S]*?)`;/) || [])[1] || '';
check('위젯: LAPTOP_SVG = 새 입체 노트북(왼쪽 비스듬 뚜껑 #dde3ec + 로고 + 키보드 덱/옆면/그림자)', lapBlock.includes('<g class="bolly-laptop" aria-hidden="true">') && lapBlock.includes(LID_PATH + ' fill="#dde3ec"') && lapBlock.includes('translate(41 85.5) rotate(-7)') && lapBlock.includes('M75.2 98.6 L103.6 100.6') && lapBlock.includes('<ellipse cx="54" cy="113.6" rx="42" ry="3.8"') && !lapBlock.includes('#e6f4ff'));
const mascotBlock = (widget.match(/const MASCOT = `([\s\S]*?)`;\n/) || [])[1] || '';
check('위젯: MASCOT(최초 그림) — 안경 + ${LAPTOP_SVG}(노트북 요소는 CSS 로 thinking 때만)', mascotBlock.includes('class="bolly-glasses"') && mascotBlock.includes('cx="47" cy="54" r="10.2"') && mascotBlock.includes('cx="73" cy="54" r="10.2"') && mascotBlock.includes('${LAPTOP_SVG}'));
const miniBlock = (widget.match(/const MASCOT_MINI = `([\s\S]*?)`;/) || [])[1] || '';
check('위젯: MASCOT_MINI(머리·대화 아바타) — 안경 유지 + 0.9배 ${LAPTOP_SVG}', miniBlock.includes('<g class="bolly-glasses" fill="none" stroke="#2f3a4a" stroke-width="3.2"') && miniBlock.includes('<g transform="translate(58 90) scale(.9) translate(-58 -90)">${LAPTOP_SVG}</g>'));
check('위젯: ${LAPTOP_SVG} 두 곳(MASCOT·MASCOT_MINI) 공용', (widget.match(/\$\{LAPTOP_SVG\}/g) || []).length === 2);
check('위젯 CSS: 노트북은 .bolly-laptop--on · is-thinking FAB/머리 아바타에만 · 작은 대화 아바타는 숨김', widgetCss.includes('.bolly-laptop{display:none}') && widgetCss.includes('.bolly-laptop--on,\n.beagu-bw-root.is-thinking .beagu-bw-fabbox .bolly-laptop,\n.beagu-bw-root.is-thinking .beagu-bw-head-avatar .bolly-laptop{display:block}') && widgetCss.includes('.beagu-bw-avatar .bolly-laptop{display:none!important}'));
check('위젯 CSS: 예전 "FAB 는 대기·생각 중 모두 노트북" 규칙·스토어 미리보기 강제 표시 규칙 제거', !/(?:^|\n)\.beagu-bw-fabbox \.bolly-laptop,/.test(widgetCss) && !widgetCss.includes('.beagu-store-bolly-preview .bolly-laptop') && !widgetCss.includes('.beagu-bolly-pick-art .bolly-laptop'));
check('위젯 CSS: 노트북 흔들림은 생각 중에만(.5s)', widgetCss.includes('.beagu-bw-root.is-thinking .beagu-bw-fabbox .beagu-bw-laptop-inner,') && widgetCss.includes('.beagu-bw-root.is-thinking .beagu-bw-head-avatar .beagu-bw-laptop-inner{animation:beaguBwLaptopBob .5s ease-in-out infinite}'));

// ── 3. index.html · school-qa.html ───────────────────────────────────────────
for (const [page, h] of Object.entries(pages)) {
  check(page + ': 얼굴 3종(인사·생각·웃음)에서 안경 제거(bolly-glasses 0)', !h.includes('bolly-glasses'));
  check(page + ': 본문 아바타 인라인 노트북 = 새 입체 노트북 · 옛 평면 그림 0', h.includes(LID_PATH + ' fill="url(#bolly-lid)"') && h.includes('translate(41 85.5) rotate(-7)') && !h.includes('rotate(3 60 90)') && !h.includes('M33.5 68H86.5') && !h.includes('fill="#e6f4ff"'));
  check(page + ': 노트북은 생각 중(.bolly-thinking)에만 표시 규칙 유지', h.includes('.bolly-laptop { display: none; }') && h.includes('.topbar.bolly-thinking .bolly-laptop, .topbar.is-thinking .bolly-laptop { display: block; }'));
  check(page + ': 스킨 로더 키 ' + KEY + ' · 공개 페이지에 운영자 이름(석담) 없음', h.includes('js/beagu-bolly-skins-v1.js?v=' + KEY) && !h.includes('석담'));
}

// ── 4. 스토어 · 캐시 키 ──────────────────────────────────────────────────────
check('스토어: 표정 라벨 idle = 「다정한 눈빛」 유지', storeJs.includes("const exprNames = { idle: '다정한 눈빛', thinking: '고민·집중', happy: '반짝·윙크', toss: '놀람·화이팅', comfort: '따뜻한 위로' };"));
check('스토어: 카탈로그 버전 v2.02.38p · 골드 문라이트 스킨 안내에서 안경 문구 제거', catalogJs.includes("version: 'v2.02.38p'") && !catalogJs.includes('초승달과 우아한 안경') && !skins.includes('초승달과 우아한 안경'));
check('스토어: 안내문 — 생각 중일 때만 노트북 · 안경은 우측 하단 위젯만', storeHtml.includes('생각 중(고민·집중)일 때는 왼쪽 앞에 비스듬히 놓인 노트북 뒤로 눈이 빼꼼히 내다봐요. 안경은 화면 우측 하단의 비서 볼리 위젯이 쓰고 있어요.'));
check('스토어 스킨 로더 키 ' + KEY + ' · 위젯 지연 로더 키 ' + KEY, storeHtml.includes('js/beagu-bolly-skins-v1.js?v=' + KEY) && read('teacher-bolly-toss.html').includes('js/beagu-bolly-skins-v1.js?v=' + KEY) && widget.includes("sk.src = 'js/beagu-bolly-skins-v1.js?v=" + KEY + "'"));
const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
check('옛 스킨 키(20261229-v202234a) HTML 잔존 0 · 위젯 JS 키 ' + KEY + ' 45쪽', !htmlFiles.some((f) => read(f).includes('js/beagu-bolly-skins-v1.js?v=20261229-v202234a')) && htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=' + KEY)).length === 45);

console.log('PASS v202237g local batch 44 (' + passed + ' checks, updated for batch 45 art rules)');
