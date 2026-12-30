'use strict';
/*
 * v2.02.37g 로컬 배치 44차 계약 검증 (2026-12-30 · 로컬 커밋만, 정오 통합 배포 대기)
 *
 * 석담님 지시(#62559): ① 웹에서 항상 보이는 비서 볼리(위젯 FAB · 기본대화·학교QA 상단 아바타)에 안경
 *   ② 노트북 보는 모습(생각 중/대기)을 피클 이미지(IMG_7767)처럼 — 노트북 뒤에 몸을 살짝 숨기고
 *      눈만 빼꼼히 내밀고 노트북을 내려다보는 구도(은색 뚜껑 뒷면 + 오른쪽 키보드 덱 + 앞 받침 립)
 *   ③ 스토어에서 파는 볼리 스킨 4종(+기본)의 미리보기도 안경 쓴 비서 볼리 · 피클식 노트북 구도로 함께 갱신
 *
 * 검증 범위
 *  1) 스킨 모듈 VM — 5종 × 5표정 모두 안경(렌즈 2개) + 피클식 노트북(뚜껑 뒷면·로고·키보드 줄 3개), 옛 파란 화면 0
 *     · 눈높이(54)와 안경 아래끝(64.2)이 뚜껑 윗선(68)보다 위에 있어 눈·안경만 빼꼼히 보인다
 *  2) 위젯 JS·CSS — MASCOT·MASCOT_MINI·LAPTOP_SVG / FAB 는 대기·생각 중 모두 노트북, 작은 대화 아바타는 숨김,
 *     스토어·인벤토리·볼리 디자인·아바타 고르기 미리보기에 노트북 표시, 흔들림은 생각 중에만
 *  3) index.html · school-qa.html — 얼굴 3종 안경 · 아바타 노트북 · 뚜껑 그라디언트 · 미리보기 CSS
 *  4) 스토어 — 카탈로그 버전 · 표정 라벨(다정한 눈빛) · 안내 문구 · 캐시 키(스킨 v202237g · 위젯 CSS v202237g)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => { if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); } passed += 1; };

const skins = read('js/beagu-bolly-skins-v1.js');
const widget = read('js/beagu-bolly-widget-v1.js');
const widgetCss = read('styles/beagu-bolly-widget-v1.css');
const storeJs = read('js/beagu-store-v1.js');
const catalogJs = read('js/beagu-store-catalog-v1.js');
const storeHtml = read('store.html');
const pages = { 'index.html': read('index.html'), 'school-qa.html': read('school-qa.html') };
const NEW_SKIN_KEY = '20261230-v202237g';
const NEW_WIDGET_CSS_KEY = '20261230-v202237g';

// ── 1. 스킨 모듈 정적 + VM ────────────────────────────────────────────────────
check('스킨: 안경 함수 glasses(skin) — 둥근 렌즈 2개(r 10.2 · 눈높이 54) + 다리 + 반짝임', skins.includes('function glasses(skin) {') && skins.includes('<circle cx="47" cy="54" r="10.2" fill="#ffffff" fill-opacity=".30"/>') && skins.includes('<circle cx="73" cy="54" r="10.2" fill="#ffffff" fill-opacity=".30"/>') && skins.includes('<path d="M57.2 54h5.6"/>') && skins.includes('<path d="M36.8 52.3l-4.6-1.7"/><path d="M83.2 52.3l4.6-1.7"/>'));
check('스킨: 5종 모두 glasses 색 지정(기본 먹색 #2f3a4a · 골드만 금색 #a97f1f)', (skins.match(/glasses: '#2f3a4a'/g) || []).length === 4 && (skins.match(/glasses: '#a97f1f'/g) || []).length === 1);
check('스킨: 눈높이를 54 로 올렸다(생각 중 눈썹은 안경 위 39~40)', skins.includes('<circle cx="47" cy="54" r="3.8"') && skins.includes('<path d="M39.5 40 Q46.5 36 53.5 39"') && skins.includes('<path d="M66.5 39 Q73.5 36 80.5 40"'));
check('스킨: 피클식 노트북 laptopSvg(lidFill, wrap) — 뚜껑 뒷면(68~102.4) · 타원 로고 · 오른쪽 키보드 덱 · 앞 받침 립', skins.includes('function laptopSvg(lidFill, wrap) {') && skins.includes('<path d="M33.5 68H86.5Q91.4 68 91.9 72.9L94.6 97.4Q95.1 102.4 90.1 102.4H29.9Q24.9 102.4 25.4 97.4L28.1 72.9Q28.6 68 33.5 68Z" fill="') && skins.includes('<ellipse cx="60" cy="84.6" rx="6.4" ry="3.6" fill="none" stroke="#8c9bb0" stroke-width="1.8"/>') && skins.includes('M89 80.5 L104.4 88.7') && skins.includes('M24 102.4H101Q104.6 102.4 105.4 106.4'));
check('스킨: 노트북 뚜껑 금속 그라디언트 bs-lid-<스킨id> · 노트북은 표정·장식 뒤 맨 앞에 그린다', skins.includes('<linearGradient id="bs-lid-' + "' + s.id + '" + '" x1="0" y1="0" x2="0" y2="1"') && skins.includes("ornament(s) + laptopSvg('url(#bs-lid-' + s.id + ')') + '</svg>'"));
check('스킨: 장식(꽃잎·달 점)이 노트북에 가리지 않게 위쪽으로 옮겼다(세이지 cy=88 꽃 없음 · 달 점 cy=44)', !skins.includes('<circle cx="96" cy="88" r="4"/>') && skins.includes('<circle cx="21" cy="44" r="2.2"') && skins.includes('<circle cx="95" cy="35" r="3.6"/>'));

{
  // VM 에서 스킨 모듈을 그대로 실행해 5종 × 5표정 마크업을 검사한다(문서 없음 → applyToDocument 는 건너뜀).
  const sandbox = { console };
  sandbox.globalThis = sandbox; sandbox.window = undefined;
  vm.createContext(sandbox);
  vm.runInContext(skins, sandbox, { filename: 'beagu-bolly-skins-v1.js' });
  const B = sandbox.BeaguBollySkins;
  check('VM 스킨 모듈: SKINS 5종 · EXPRESSIONS 5종', !!B && B.SKINS.length === 5 && B.EXPRESSIONS.length === 5 && B.SKINS.map((s) => s.id).join(',') === 'bolly_base,bolly_rose,bolly_lavender,bolly_sage,bolly_gold');
  let n = 0, glasses = 0, lens = 0, laptop = 0, keys = 0, old = 0, lid = 0;
  for (const s of B.SKINS) {
    for (const e of B.EXPRESSIONS) {
      const h = B.svgString(s.id, e);
      n += 1;
      if (h.includes('<g class="bolly-glasses" fill="none" stroke="' + (s.glasses || '#2f3a4a') + '"')) glasses += 1;
      if ((h.match(/<circle cx="(47|73)" cy="54" r="10.2" fill="#ffffff" fill-opacity="\.30"\/>/g) || []).length === 2) lens += 1;
      if (h.includes('<g class="bolly-laptop" aria-hidden="true">') && h.includes('<g class="beagu-bw-laptop-inner bolly-laptop-inner"><g transform="rotate(3 60 90)">')) laptop += 1;
      if (h.includes('class="beagu-bw-code-line bolly-code-line b1"') && h.includes('class="beagu-bw-code-line bolly-code-line b2"') && h.includes('class="beagu-bw-code-line bolly-code-line b3"')) keys += 1;
      if (h.includes('fill="url(#bs-lid-' + s.id + ')"')) lid += 1;
      if (h.includes('#e6f4ff') || h.includes('M45 72.5h11') || h.includes('#3b5578')) old += 1;
    }
  }
  check('VM: 5종 × 5표정 = 25개 모두 안경(테+렌즈 2개) · 피클식 노트북(뚜껑 그라디언트·키 줄 3개) · 옛 파란 화면 노트북 0', n === 25 && glasses === 25 && lens === 25 && laptop === 25 && keys === 25 && lid === 25 && old === 0, { n, glasses, lens, laptop, keys, lid, old });
  const g = B.svgString('bolly_gold', 'idle');
  check('VM: 금테 스킨(bolly_gold)은 금색 안경 테 #a97f1f · 기본은 먹색 #2f3a4a', g.includes('<g class="bolly-glasses" fill="none" stroke="#a97f1f"') && B.svgString('bolly_base', 'idle').includes('<g class="bolly-glasses" fill="none" stroke="#2f3a4a"'));
  // 기하: 안경 아래끝(눈높이 54 + 렌즈 10.2 + 테 두께 절반 1.2 = 65.4) < 뚜껑 윗선(68) → 눈·안경만 뚜껑 위로 빼꼼
  const eyeBottom = 54 + 10.2 + 2.4 / 2;
  const v = B.svgString('bolly_base', 'idle');
  const lidTop = Number((v.match(/M33\.5 (\d+(?:\.\d+)?)H86\.5Q/) || [])[1]);
  check('VM 기하: 안경 아래끝(65.4)이 뚜껑 윗선(68)보다 위 → 눈·안경만 빼꼼히 내민다', eyeBottom < lidTop && lidTop === 68, { eyeBottom, lidTop });
  check('VM 기하: 입(69~75)·볼터치(61) — 입은 뚜껑에 가리고 볼터치는 뚜껑 위로 보인다', v.includes('<path d="M54 69 Q60 74.5 66 69"') && v.includes('<ellipse cx="32" cy="61" rx="5.4" ry="3.6"') && 61 + 3.6 < lidTop);
  const box = v.match(/viewBox="0 0 120 120"/);
  check('VM 기하: 노트북 아래끝(받침 113 + 기울기)까지 120 상자 안 — 그림자가 바닥(115.6)에 깔린다', !!box && v.includes('<ellipse cx="60" cy="115.6" rx="33" ry="3" fill="#2f3a4a" opacity=".12"/>'));
  // 표정: 생각 중(thinking)은 눈썹 + 눈동자 낮춤(내려다봄)
  const think = B.svgString('bolly_base', 'thinking');
  check('VM: 생각 중(thinking)은 눈썹 + 눈동자를 살짝 내려 노트북을 내려다본다', think.includes('<circle cx="49" cy="55.4" r="3.8"') && think.includes('<circle cx="73" cy="55.4" r="3.8"') && !B.svgString('bolly_base', 'idle').includes('cy="55.4"'));
}

// ── 2. 위젯 JS · CSS ─────────────────────────────────────────────────────────
const lapBlock = (widget.match(/const LAPTOP_SVG = `([\s\S]*?)`;/) || [])[1] || '';
check('위젯: LAPTOP_SVG = 피클식 노트북(플랫 실버 #dde3ec · 뚜껑 뒷면·타원 로고·키보드 덱·받침 립)', lapBlock.includes('<g class="bolly-laptop" aria-hidden="true">') && lapBlock.includes('<g class="beagu-bw-laptop-inner bolly-laptop-inner"><g transform="rotate(3 60 90)">') && lapBlock.includes('" fill="#dde3ec" stroke="#4a5b74" stroke-width="2.4" stroke-linejoin="round"/>') && lapBlock.includes('class="beagu-bw-code-line bolly-code-line b1" d="M96 88.4 l7 3.1"') && lapBlock.includes('<ellipse cx="60" cy="84.6" rx="6.4" ry="3.6"') && !lapBlock.includes('#e6f4ff'), lapBlock.slice(0, 120));
const mascotBlock = (widget.match(/const MASCOT = `([\s\S]*?)`;\n/) || [])[1] || '';
check('위젯: MASCOT(최초 그림) — 기본 스킨과 같은 안경 쓴 볼리 + ${LAPTOP_SVG}', mascotBlock.includes('class="bolly-glasses"') && mascotBlock.includes('cx="47" cy="54" r="10.2"') && mascotBlock.includes('cx="73" cy="54" r="10.2"') && mascotBlock.includes('${LAPTOP_SVG}') && !mascotBlock.includes('beaguBwLidGrad'));
const miniBlock = (widget.match(/const MASCOT_MINI = `([\s\S]*?)`;/) || [])[1] || '';
check('위젯: MASCOT_MINI(머리·대화 아바타) — 안경(.bolly-glasses) + 0.9배로 줄인 ${LAPTOP_SVG}', miniBlock.includes('<g class="bolly-glasses" fill="none" stroke="#2f3a4a" stroke-width="3.2"') && miniBlock.includes('<circle cx="42" cy="52" r="12.6" fill="#ffffffd9"/>') && miniBlock.includes('<circle cx="73" cy="52" r="12.6" fill="#ffffffd9"/>') && miniBlock.includes('<g transform="translate(58 90) scale(.9) translate(-58 -90)">${LAPTOP_SVG}</g>'));
check('위젯: ${LAPTOP_SVG} 두 곳(MASCOT·MASCOT_MINI) 공용', (widget.match(/\$\{LAPTOP_SVG\}/g) || []).length === 2);
check('위젯 CSS: FAB 는 대기·생각 중 모두 노트북 · 머리 아바타는 is-thinking 때만 · 작은 대화 아바타는 숨김', widgetCss.includes('.bolly-laptop{display:none}') && widgetCss.includes('.beagu-bw-fabbox .bolly-laptop,') && widgetCss.includes('.beagu-bw-root.is-thinking .beagu-bw-head-avatar .bolly-laptop,') && widgetCss.includes('.beagu-bw-avatar .bolly-laptop{display:none!important}'));
check('위젯 CSS: 스토어·인벤토리·아바타 고르기·볼리 디자인 미리보기에도 노트북 표시', widgetCss.includes('.beagu-store-bolly-preview .bolly-laptop,') && widgetCss.includes('.beagu-store-inventory-preview .bolly-laptop,') && widgetCss.includes('.beagu-bolly-pick-art .bolly-laptop,') && widgetCss.includes('.beagu-bw-design-face .bolly-laptop{display:block}'));
check('위젯 CSS: 노트북 흔들림은 생각 중에만(.5s) · 대기엔 가만히', widgetCss.includes('.beagu-bw-laptop-inner{transform-box:fill-box;transform-origin:50% 100%}') && widgetCss.includes('.beagu-bw-root.is-thinking .beagu-bw-fabbox .beagu-bw-laptop-inner,') && widgetCss.includes('.beagu-bw-root.is-thinking .beagu-bw-head-avatar .beagu-bw-laptop-inner{animation:beaguBwLaptopBob .5s ease-in-out infinite}'));

// ── 3. index.html · school-qa.html ───────────────────────────────────────────
for (const [page, h] of Object.entries(pages)) {
  check(page + ': 얼굴 3종(인사·생각·웃음) 모두 안경(.bolly-glasses) · 눈높이 54', (h.match(/<g class="bolly-glasses" fill="none" stroke="#2f3a4a" stroke-width="2\.4"/g) || []).length === 3 && h.includes('<circle cx="47" cy="54" r="3.4" fill="#4a3f30"/><circle cx="73" cy="54" r="3.4" fill="#4a3f30"/>') && h.includes('<path d="M39.5 40 Q46.5 36 53.5 39"') && h.includes('<path d="M41 54 Q47 47 53 54"'));
  check(page + ': 아바타 인라인 노트북 = 피클식(뚜껑 그라디언트 bolly-lid · 타원 로고 · 키보드 줄 3개 · 받침 립) — 옛 파란 화면 없음', h.includes('<linearGradient id="bolly-lid" x1="0" y1="0" x2="0" y2="1">') && h.includes('<use id="bolly-face" href="#face-hello"/><g class="bolly-laptop" aria-hidden="true"><ellipse cx="60" cy="115.6" rx="33" ry="3" fill="#2f3a4a" opacity=".12"/><g class="bolly-laptop-inner"><g transform="rotate(3 60 90)">') && h.includes('fill="url(#bolly-lid)" stroke="#4a5b74" stroke-width="2.4" stroke-linejoin="round"/>') && h.includes('<path class="bolly-code-line b1" d="M96 88.4 l7 3.1"/><path class="bolly-code-line b2" d="M95.4 91.9 l7.6 3.4"/><path class="bolly-code-line b3" d="M94.8 95.4 l7.8 3.5"/>') && !h.includes('fill="#e6f4ff"') && !h.includes('M45 72.5h11'));
  check(page + ': 생각 중에만 노트북 표시 규칙 유지 + 아바타 고르기 미리보기에 노트북 표시', h.includes('.topbar.bolly-thinking .bolly-laptop, .topbar.is-thinking .bolly-laptop { display: block; }') && h.includes('.beagu-bolly-pick-art .bolly-laptop{display:block}'));
  check(page + ': 스킨 로더 키 ' + NEW_SKIN_KEY, h.includes('js/beagu-bolly-skins-v1.js?v=' + NEW_SKIN_KEY) && !h.includes('js/beagu-bolly-skins-v1.js?v=20261229-v202234a'));
  check(page + ': 공개 페이지에 운영자 이름(석담) 없음', !h.includes('석담'));
}

// ── 4. 스토어 · 캐시 키 ──────────────────────────────────────────────────────
check('스토어: 표정 라벨 idle = 「다정한 눈빛」(노트북에 입이 가려짐) · 나머지 4종 유지', storeJs.includes("const exprNames = { idle: '다정한 눈빛', thinking: '고민·집중', happy: '반짝·윙크', toss: '놀람·화이팅', comfort: '따뜻한 위로' };"));
check('스토어: 카탈로그 버전 v2.02.37g', catalogJs.includes("version: 'v2.02.37g'") && catalogJs.includes("{ id: 'bolly_gold', name: '골드 문라이트 볼리', tagline: '크림·샴페인 골드 · 초승달과 우아한 안경', price_points: 150 }"));
check('스토어: 안내 문구에 안경 쓴 비서 볼리 · 노트북 구도 설명', storeHtml.includes('안경 쓴 비서 볼리 — 모든 디자인이 노트북 뒤에서 눈만 빼꼼히 내미는 모습이에요.'));
check('스토어: 스킨 로더 키 ' + NEW_SKIN_KEY, storeHtml.includes('js/beagu-bolly-skins-v1.js?v=' + NEW_SKIN_KEY) && read('teacher-bolly-toss.html').includes('js/beagu-bolly-skins-v1.js?v=' + NEW_SKIN_KEY));
check('위젯 지연 로더 키 ' + NEW_SKIN_KEY + ' · 위젯 CSS 키 ' + NEW_WIDGET_CSS_KEY + '(2곳)', widget.includes("sk.src = 'js/beagu-bolly-skins-v1.js?v=" + NEW_SKIN_KEY + "'") && widget.includes('/styles/beagu-bolly-widget-v1.css?v=' + NEW_WIDGET_CSS_KEY) && widget.includes("'styles/beagu-bolly-widget-v1.css?v=" + NEW_WIDGET_CSS_KEY + "'"));
const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
check('옛 스킨 키(20261229-v202234a) HTML 잔존 0', !htmlFiles.some((f) => read(f).includes('js/beagu-bolly-skins-v1.js?v=20261229-v202234a')));
check('위젯 JS 로더 키(20261230-v202237c)는 그대로 — 45쪽', htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=20261230-v202237c')).length === 45);

console.log('PASS v202237g local batch 44 (' + passed + ' checks)');
