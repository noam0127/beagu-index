'use strict';
/*
 * v2.02.43 로컬 배치 47차 볼리 노트북 v2 계약 검증 (2026-12-31 · 석담님 IMG_7767 · 로컬 커밋만, 자정 통합 배포 대기)
 *
 *  「볼리 노트북을 치클노트북과 동일하게 만들되 피클표시를 동그라미로만 바꿔줘
 *    볼이가 정면이 아닌 좌측하단 노트북을 보고있게 공간감있게 재구성」
 *
 *  · 뚜껑·받침(키보드 웨지)·경첩·동그라미 로고·접지 그림자·화면 반사광이 피클 노트북(IMG_7767)처럼 한 덩어리 3/4 은색 알루미늄.
 *  · 뚜껑 로고는 동그라미 하나뿐(배구공·피클 무늬 없음).
 *  · 생각 중(thinking)일 때만 노트북 노출(평상시 idle 규칙 그대로) + 그때 시선(눈동자·하이라이트)과 안경(위젯 볼리 전용)이 좌측 하단 노트북을 향한다.
 *  · 위젯 JS LAPTOP_SVG · 스킨 JS laptopSvg() · school-qa.html · index.html 인라인 아바타 4곳이 같은 그림이어야 한다.
 *  · v2.02.43b(로컬 배치 48차 · 석담님 「작업중에는 볼리크기를 조금 줄여」): 생각 중일 때만 몸통·얼굴(.bolly-body 묶음)을 86% 로 줄여
 *    오른쪽 위로 살짝 후퇴시키고, 노트북(.bolly-laptop)은 묶음 밖에 두어 크기·자리 그대로 앞에 남긴다(노트북=앞, 볼리=뒤). 평상시(idle) 크기·위치 불변.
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
const WIDGET_KEY = '20270101-bollyfold1';
const widget = read('js/beagu-bolly-widget-v1.js');
const skins = read('js/beagu-bolly-skins-v1.js');
const widgetCss = read('styles/beagu-bolly-widget-v1.css');
const indexHtml = read('index.html');
const schoolQaHtml = read('school-qa.html');

// 새 노트북(피클식 3/4 은색)의 식별 좌표 — viewBox 0 0 120 120
const LID = 'M9.5 66.4 Q9.0 63.6 11.8 63.8 L68.2 68.3 Q71.0 68.6 71.3 71.3 L74.2 100.5 Q74.5 103.3 71.7 102.9 L17.2 95.6 Q14.4 95.2 13.9 92.5 Z';
const DECK = 'M16.4 94.3 Q14.4 95.2 16.6 95.5 L72.3 103.0 Q74.5 103.3 76.5 102.3 L96.3 92.7 Q98.3 91.7 96.1 91.5 L40.4 84.0 Q38.2 83.7 36.2 84.6 Z';
const BASE = 'M15.8 95.4 Q14.4 95.2 15.7 94.7 L36.9 86.2 Q38.2 85.7 39.6 85.9 L96.9 93.6 Q98.3 93.7 97.0 94.3 L75.8 102.8 Q74.5 103.3 73.1 103.1 Z';
const KBD = '<polygon points="21.9,94.2 67.0,100.2 83.7,92.1 38.6,86.1" fill="#40444b" stroke="#2f3238" stroke-width="0.7" stroke-linejoin="round"/>';
const HINGE = '<path d="M57.6 101.0 L74.5 103.3" fill="none" stroke="#54565b" stroke-width="2.2" stroke-linecap="round"/>';
const HILITE = '<path d="M13.3 66.0 L69.1 70.5" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity="0.6"/>';
const LOGO_G = '<g transform="translate(42.2 82.7) rotate(-3)" fill="none"><circle r="6.0" stroke="#858b95" stroke-width="1.6"/><path d="M-3.8 -3.6 A5.2 5.2 0 0 1 3.4 -4.1" stroke="#ffffff" stroke-width="1.05" stroke-linecap="round" opacity=".65"/></g>';
const GLOW = '<ellipse cx="44" cy="62.4" rx="26" ry="5.6" fill="#ffffff" opacity="0.26"/><ellipse cx="46" cy="63.4" rx="17" ry="3.4" fill="#ffffff" opacity="0.24"/>';
const SHADE = '<polygon points="71.0,68.6 74.5,103.3 76.7,102.7 73.8,68.4" fill="#3a2c1c" opacity="0.1"/>';
const GROUND = '<polygon points="74.5,103.3 98.3,91.7 99.0,93.7 75.0,105.3" fill="#3a2c1c" opacity="0.1"/><polygon points="74.5,103.3 98.3,91.7 99.8,95.9 75.5,107.5" fill="#3a2c1c" opacity="0.07"/>';
const LID_STOPS = '<stop offset="0%" stop-color="#f1f2f4"/><stop offset="48%" stop-color="#cfd2d7"/><stop offset="100%" stop-color="#9aa0aa"/>';
// 옛 그림들(배치 45차 분리형 · 배치 46차 한 덩어리 배구공 로고) — 서빙 자산에 남지 않는다
const OLD_PARTS = [
  'M17 62.5 L70.5 69 L76.5 100.8 L12.5 101.8 Z',
  'M17.2 66.1 Q17.5 63.5 20.1 63.7',
  'M15.6 101.2 Q13.5 100.0 15.9 99.9',
  'cx="50" cy="112.8" rx="35" ry="3.2"',
  'translate(40.1 82.0) rotate(-4)',
  'M-5 -1.4 Q0 -3.5 5 -1',
];
// 생각 중 좌측 하단 응시 — 눈동자·하이라이트·안경 변위
const PUPIL_OFFSET = 'transform:translate(-2.6px,2.6px)';
const GLASSES_TILT = 'rotate(-4deg);transform-origin:60px 54px';
const THINK_EYES = '<g class="bolly-eye"><circle cx="44.4" cy="57.0" r="3.5" fill="#4a3f30"/><circle cx="70.4" cy="57.3" r="3.5" fill="#4a3f30"/>';

// ── ① 위젯 JS: LAPTOP_SVG (MASCOT · MASCOT_MINI 공용) ──────────────────────
{
  const m = widget.match(/const LAPTOP_SVG = `<g class="bolly-laptop" aria-hidden="true">([\s\S]*?)<\/g>`;/);
  check('위젯 JS: LAPTOP_SVG 존재', !!m);
  const s = m ? m[1] : '';
  check('위젯 JS: 뚜껑·받침 실루엣·받침 윗면·키보드 웨지·경첩·하이라이트·로고·화면 반사광·그림자 = 새 3/4 은색 노트북',
    s.includes(`<path d="${LID}" fill="url(#beaguBwLidGrad)" stroke="#7c8390" stroke-width="1.7" stroke-linejoin="round"/>`) &&
    s.includes(`<path d="${DECK}"`) && s.includes(`<path d="${BASE}"`) && s.includes(KBD) && s.includes(HINGE) && s.includes(HILITE) && s.includes(LOGO_G) && s.includes(GLOW) && s.includes(SHADE) && s.includes(GROUND));
  check('위젯 JS: 뚜껑 클래스(beagu-bw-laptop-inner bolly-laptop-inner) · 타이핑 키 줄 3개(b1/b2/b3) 유지',
    s.includes('<g class="beagu-bw-laptop-inner bolly-laptop-inner">') &&
    s.includes('class="beagu-bw-code-line bolly-code-line b1"') && s.includes('class="beagu-bw-code-line bolly-code-line b2"') && s.includes('class="beagu-bw-code-line bolly-code-line b3"'));
  check('위젯 JS: 로고는 동그라미 하나뿐(배구공·피클 무늬 없음) · 옛 노트북 좌표 0', !s.includes('M-5 -1.4') && !s.includes('M-4 -2.4') && OLD_PARTS.every((p) => !s.includes(p)));
  check('위젯 JS: MASCOT · MASCOT_MINI 두 곳 공용 ${LAPTOP_SVG} · 안경 유지', (widget.match(/\$\{LAPTOP_SVG\}/g) || []).length === 2 && widget.includes('class="bolly-glasses"'));
  check('위젯 JS: 은색 뚜껑 그라디언트(beaguBwLidGrad) 정의 2곳(MASCOT defs · MASCOT_MINI defs)',
    (widget.match(/<linearGradient id="beaguBwLidGrad" x1="0" y1="0" x2="0\.3" y2="1">/g) || []).length === 2 && (widget.match(new RegExp(LID_STOPS.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length === 2);
  check('위젯 JS: 생각 중 시선용 눈동자·하이라이트 클래스(bolly-pupil · bolly-glint)와 안경 반짝임 클래스(bolly-glasses-glint)',
    (widget.match(/class="bolly-pupil"/g) || []).length === 4 && (widget.match(/class="bolly-glint"/g) || []).length === 4 && (widget.match(/class="bolly-glasses-glint"/g) || []).length === 2);
  check('위젯 JS: 위젯 CSS 캐시 키도 ' + WIDGET_KEY, widget.includes('styles/beagu-bolly-widget-v1.css?v=' + WIDGET_KEY) && !/styles\/beagu-bolly-widget-v1\.css\?v=(?!20270101-bollyfold1)/.test(widget));
}

// ── ② 스킨 JS: VM 실행 — laptopSvg() · eyes('think') · glasses() ────────────
{
  const sandbox = { console };
  sandbox.globalThis = sandbox; sandbox.window = undefined;
  vm.createContext(sandbox);
  vm.runInContext(skins, sandbox, { filename: 'beagu-bolly-skins-v1.js' });
  const B = sandbox.BeaguBollySkins;
  let plainLaptop = 0, thinkLaptop = 0, thinkOn = 0, widgetLaptop = 0, widgetOn = 0, newLid = 0, oldLid = 0, thinkEyes = 0, idlePupil = 0, winkPupil = 0, widePupil = 0;
  for (const s of B.SKINS) for (const e of B.EXPRESSIONS) {
    const h = B.svgString(s.id, e);
    if (h.includes('class="bolly-laptop')) plainLaptop += 1;
    if (e === 'thinking' && h.includes('class="bolly-laptop bolly-laptop--on"')) thinkOn += 1;
    if (e === 'thinking' && h.includes(LID) && h.includes(`fill="url(#bs-lid-${s.id})"`) && h.includes(KBD) && h.includes(HINGE) && h.includes(LOGO_G)) thinkLaptop += 1;
    if (e === 'thinking' && h.includes(THINK_EYES)) thinkEyes += 1;
    if (e === 'idle' && h.includes('class="bolly-pupil" cx="47" cy="54" r="3.8"') && h.includes('class="bolly-glint" cx="48.4" cy="52.5" r="1.3"')) idlePupil += 1;
    if (e === 'happy' && h.includes('class="bolly-pupil" cx="47" cy="54" r="4"')) winkPupil += 1;
    if (e === 'toss' && h.includes('class="bolly-pupil" cx="46" cy="53" r="5.2"')) widePupil += 1;
    if (OLD_PARTS.some((p) => h.includes(p))) oldLid += 1;
    const w = B.widgetSvgString(s.id, e);
    if (w.includes('class="bolly-laptop" aria-hidden="true"') && w.includes(LID) && w.includes(DECK) && w.includes(KBD)) widgetLaptop += 1;
    if (w.includes('bolly-laptop--on')) widgetOn += 1;
    if (h.includes(LID)) newLid += 1;
  }
  check('VM: 스킨 5종×표현 5종 — 일반 그림은 thinking 만 노트북(뚜껑 그라디언트 bs-lid-<스킨> · 키보드 · 경첩 · 동그라미 로고) · --on 5개',
    plainLaptop === 5 && thinkOn === 5 && thinkLaptop === 5 && newLid === 5, { plainLaptop, thinkOn, thinkLaptop, newLid });
  check('VM: 위젯 그림 25개 모두 노트북 요소 · --on 없음', widgetLaptop === 25 && widgetOn === 0, { widgetLaptop, widgetOn });
  check('VM: 생각 중(thinking)은 좌측 하단 응시 눈동자 · 그 밖(idle·wink·wide)은 정면 눈동자에 bolly-pupil/bolly-glint 클래스(생각 중 CSS 이동용)',
    thinkEyes === 5 && idlePupil === 5 && winkPupil === 5 && widePupil === 5, { thinkEyes, idlePupil, winkPupil, widePupil });
  check('VM: 옛 노트북 좌표 0 · idle 에는 노트북 없음', oldLid === 0 && !B.svgString('bolly_base', 'idle').includes('bolly-laptop') && !B.svgString('bolly_rose', 'idle').includes('bolly-laptop'));
  check('스킨 JS: laptopSvg(lidFill, onClass) 가 LIDFILL 치환으로 4곳 같은 그림을 그린다', skins.includes('function laptopSvg(lidFill, onClass) {') && skins.includes(".replace('LIDFILL', lidFill)"));
  check('스킨 JS: 은색 뚜껑 그라디언트(bs-lid-*) 스톱 · 옛 좌표 0', skins.includes(LID_STOPS) && OLD_PARTS.every((p) => !skins.includes(p)));
  check('스킨 JS: 생각 중 눈동자·하이라이트·안경 반짝임 클래스', skins.includes('cx="44.4" cy="57.0" r="3.5"') && skins.includes('cx="43.0" cy="55.7" r="1.15"') && skins.includes('class="bolly-glasses-glint"') && skins.includes('class="bolly-pupil"') && skins.includes('class="bolly-glint"'));
}

// ── ③ 페이지 인라인 아바타(school-qa.html · index.html) ─────────────────────
for (const [p, h] of [['index.html', indexHtml], ['school-qa.html', schoolQaHtml]]) {
  check(p + ': 인라인 노트북 = 새 3/4 은색 노트북(뚜껑 url(#bolly-lid) + 받침 + 키보드 웨지 + 경첩 + 동그라미 로고 + 그림자 + 화면 반사광)',
    h.includes(`<path d="${LID}" fill="url(#bolly-lid)"`) && h.includes(DECK) && h.includes(BASE) && h.includes(KBD) && h.includes(HINGE) && h.includes(LOGO_G) && h.includes(GLOW) && h.includes(SHADE) && h.includes(GROUND));
  check(p + ': 옛 노트북 좌표 0 · 타이핑 키 줄 b1/b2/b3 유지', OLD_PARTS.every((x) => !h.includes(x)) && h.includes('class="bolly-code-line b1"') && h.includes('class="bolly-code-line b2"') && h.includes('class="bolly-code-line b3"'));
  check(p + ': 뚜껑 그라디언트 #bolly-lid 은색 스톱 · 대각선 방향',
    h.includes(`<linearGradient id="bolly-lid" x1="0" y1="0" x2="0.3" y2="1">${LID_STOPS}</linearGradient>`));
  check(p + ': 생각 중 얼굴(#face-think) 눈동자·하이라이트가 좌측 하단으로 옮겨졌다(안경 없는 상단 아바타)',
    h.includes('<g class="bolly-eye"><circle cx="44.4" cy="57.0" r="3.5" fill="#4a3f30"/><circle cx="70.4" cy="57.3" r="3.5" fill="#4a3f30"/>') &&
    h.includes('<circle cx="43.0" cy="55.7" r="1.15" fill="#fff"/><circle cx="69.0" cy="56.0" r="1.15" fill="#fff"/></g>') &&
    h.includes('<path d="M38.6 40.8 Q45.6 37.0 52.6 39.6"'));
  check(p + ': 평상시 얼굴(#face-hello)은 정면 그대로 — 건드리지 않음', h.includes('<circle cx="47" cy="54" r="3.4" fill="#4a3f30"/><circle cx="73" cy="54" r="3.4" fill="#4a3f30"/>'));
  check(p + ': 노트북은 생각 중(bolly-thinking/is-thinking)에만 표시 규칙 그대로', h.includes('.bolly-laptop { display: none; }') && h.includes('.topbar.bolly-thinking .bolly-laptop, .topbar.is-thinking .bolly-laptop { display: block; }'));
  check(p + ': 스킨 JS 캐시 키 ' + KEY, h.includes('js/beagu-bolly-skins-v1.js?v=' + KEY));
  // 그룹 열림·닫힘 짝이 맞는다 (바깥 g + 안쪽 g + 키 줄 g + 로고 g = 4)
  const g = h.match(/<g class="bolly-laptop" aria-hidden="true">[\s\S]*?<\/g><\/g><\/svg><\/button>/);
  check(p + ': 인라인 노트북 그룹 4열림/4닫힘', !!g && (g[0].match(/<g/g) || []).length === 4 && (g[0].match(/<\/g>/g) || []).length === 4);
}

// ── ④ 위젯 CSS: 표시 규칙 유지 + 생각 중 좌측 하단 응시 규칙 ───────────────
check('위젯 CSS: 노트북은 .bolly-laptop--on · is-thinking FAB/머리 아바타에만 · FAB 대기엔 숨김 (변경 없음)',
  widgetCss.includes('.bolly-laptop{display:none}') &&
  widgetCss.includes('.bolly-laptop--on,\n.beagu-bw-root.is-thinking .beagu-bw-fabbox .bolly-laptop,\n.beagu-bw-root.is-thinking .beagu-bw-head-avatar .bolly-laptop{display:block}') &&
  widgetCss.includes('.beagu-bw-avatar .bolly-laptop{display:none!important}') &&
  widgetCss.includes('.beagu-bw-root.is-thinking .beagu-bw-fabbox .beagu-bw-laptop-inner,') &&
  widgetCss.includes('@keyframes beaguBwLaptopBob'));
check('위젯 CSS: 생각 중 눈동자·하이라이트 좌측 하단 이동(FAB · 머리 아바타 · 대화 아바타)',
  widgetCss.includes('.beagu-bw-root.is-thinking .beagu-bw-fabbox .bolly-pupil,\n.beagu-bw-root.is-thinking .beagu-bw-fabbox .bolly-glint,\n.beagu-bw-root.is-thinking .beagu-bw-head-avatar .bolly-pupil,\n.beagu-bw-root.is-thinking .beagu-bw-head-avatar .bolly-glint,\n.beagu-bw-root.is-thinking .beagu-bw-avatar .bolly-pupil,\n.beagu-bw-root.is-thinking .beagu-bw-avatar .bolly-glint{' + PUPIL_OFFSET + '}'));
check('위젯 CSS: 생각 중 안경(위젯 볼리 전용)이 왼쪽 아래로 살짝 기울어 향한다(반짝임 함께)',
  widgetCss.includes('.beagu-bw-root.is-thinking .beagu-bw-fabbox .bolly-glasses,\n.beagu-bw-root.is-thinking .beagu-bw-fabbox .bolly-glasses-glint,\n.beagu-bw-root.is-thinking .beagu-bw-head-avatar .bolly-glasses,\n.beagu-bw-root.is-thinking .beagu-bw-head-avatar .bolly-glasses-glint,\n.beagu-bw-root.is-thinking .beagu-bw-avatar .bolly-glasses,\n.beagu-bw-root.is-thinking .beagu-bw-avatar .bolly-glasses-glint{transform:translate(-.8px,1.4px) ' + GLASSES_TILT + '}'));
check('위젯 CSS: 응시 규칙은 is-thinking 한정 · idle 규칙 없음', !/\.bolly-pupil\{/.test(widgetCss) && !/\.bolly-glasses\{transform/.test(widgetCss));

// ── ④-b(b) 생각 중 볼리 본체 축소(v2.02.43b · 로컬 배치 48차) ───────────────
{
  // 위젯 JS MASCOT(FAB) · MASCOT_MINI(머리·대화 아바타): 몸통을 <g class="bolly-body"> 로 감싸고 노트북은 묶음 밖
  const mMascot = widget.match(/const MASCOT = `([\s\S]*?)`;/);
  const mMini = widget.match(/const MASCOT_MINI = `([\s\S]*?)`;/);
  const mascotS = mMascot ? mMascot[1] : '';
  const miniS = mMini ? mMini[1] : '';
  check('위젯 JS: MASCOT(FAB) 몸통 = <g class="bolly-body"> … </g> 묶음, 노트북(${LAPTOP_SVG})은 묶음 밖',
    mascotS.includes('</defs><g class="bolly-body"><circle cx="60" cy="60" r="52" fill="url(#beaguBwBodyGrad)"/>') &&
    mascotS.includes('stroke-linecap="round"/></g>${LAPTOP_SVG}</svg>') &&
    (mascotS.match(/bolly-body/g) || []).length === 1);
  check('위젯 JS: MASCOT_MINI(머리·대화 아바타) 몸통 = <g class="bolly-body"> … </g> 묶음, 노트북은 묶음 밖',
    miniS.includes('<g class="bolly-body">\n    <circle cx="58" cy="58" r="46"') &&
    miniS.includes('</g>\n    <g transform="translate(58 90) scale(.9) translate(-58 -90)">${LAPTOP_SVG}</g>') &&
    (miniS.match(/bolly-body/g) || []).length === 1);
  // 스킨 JS VM: thinking 그림만 .bolly-body 묶음 + 루트 svg 에 bolly-thinking-on · 노트북은 묶음 밖
  const sb2 = { console };
  sb2.globalThis = sb2; sb2.window = undefined;
  vm.createContext(sb2);
  vm.runInContext(skins, sb2, { filename: 'beagu-bolly-skins-v1.js' });
  const B2 = sb2.BeaguBollySkins;
  let bodyThink = 0, onThink = 0, laptopOutside = 0, bodyIdle = 0, onIdle = 0, bodyWidget = 0;
  for (const s of B2.SKINS) for (const e of B2.EXPRESSIONS) {
    const h = B2.svgString(s.id, e);
    if (h.includes('<g class="bolly-body">') && (h.match(/bolly-body/g) || []).length === 1) bodyIdle += 1;
    if (e === 'thinking') {
      if (h.includes('class="bolly-body"') && h.includes('</g><g class="bolly-laptop bolly-laptop--on"')) laptopOutside += 1;
      if (h.startsWith('<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false" class="bolly-thinking-on">')) onThink += 1;
      bodyThink += 1;
    } else if (h.includes('bolly-thinking-on')) onIdle += 1;
    if (B2.widgetSvgString(s.id, e).includes('<g class="bolly-body">') && !B2.widgetSvgString(s.id, e).includes('bolly-thinking-on')) bodyWidget += 1;
  }
  check('VM: 스킨 5종×표현 5종 — 모든 그림에 .bolly-body 묶음 1개 · thinking 만 루트 svg 에 bolly-thinking-on · 노트북은 묶음 밖',
    bodyThink === 5 && laptopOutside === 5 && onThink === 5 && bodyIdle === 25 && onIdle === 0, { bodyThink, laptopOutside, onThink, bodyIdle, onIdle });
  check('VM: 위젯 그림 25개 모두 .bolly-body 묶음 · bolly-thinking-on 클래스 없음(A.class is-thinking 으로만 켜진다)', bodyWidget === 25);
  check('스킨 JS: bindAvatar 가 <g class="bolly-body"> 안쪽 #bolly-face 까지 찾는다(querySelector)', skins.includes("st.use = svgEl.querySelector('#bolly-face')"));
  // 페이지 인라인 아바타: <use href="#bolly-ball"/>·#bolly-face 를 <g class="bolly-body"> 로 감쌈
  for (const [p, h] of [['index.html', indexHtml], ['school-qa.html', schoolQaHtml]]) {
    check(p + ': 인라인 아바타 <use>(#bolly-ball·#bolly-face) 구조·노트북 그룹 그대로(평상시 모양 불변)',
      h.includes('<use href="#bolly-ball"/><use id="bolly-face" href="#face-hello"/><g class="bolly-laptop" aria-hidden="true">'));
    check(p + ': 생각 중 상단 아바타 축소 CSS — 몸통·인라인 use 두 원점 80px 44px(오른쪽 위로 살짝 후퇴) · 86% · topbar 생각 중에만',
      h.includes('.bolly-body, .bolly-avatar > svg > use { transform-box: view-box; transform-origin: 80px 44px; }') &&
      h.includes('.topbar.bolly-thinking .bolly-body, .topbar.is-thinking .bolly-body,\n  .topbar.bolly-thinking .bolly-avatar > svg > use, .topbar.is-thinking .bolly-avatar > svg > use { transform: scale(.86); }') &&
      !/(^|[\n}])\s*\.bolly-avatar > svg > use\s*\{[^}]*transform:\s*scale/.test(h) &&
      !/(^|[\n}])\s*\.bolly-body\s*\{[^}]*transform:\s*scale/.test(h));
  }
  // 위젯 CSS: 생각 중에만 축소 — FAB · 머리 아바타 · 매장 미리보기(.bolly-thinking-on), 86% · 원점 오른쪽 위
  const shrink = widgetCss.match(/\.bolly-thinking-on \.bolly-body\{transform:scale\((\.\d+)\)\}/);
  const scaleRaw = shrink ? shrink[1] : '';
  const scale = scaleRaw ? Number(scaleRaw) : 0;
  check('위젯 CSS: 축소 배율은 84~88% 범위(scale ' + scale + ')', scale >= 0.84 && scale <= 0.88, { scale });
  check('위젯 CSS: .bolly-body 원점 · 몸통이 오른쪽 위로 후퇴하도록 view-box 기준 80px 44px · 머리 아바타 76px 42px',
    widgetCss.includes('.bolly-body{transform-box:view-box;transform-origin:80px 44px}') &&
    widgetCss.includes('.beagu-bw-root .beagu-bw-head-avatar .bolly-body{transform-origin:76px 42px}'));
  check('위젯 CSS: 생각 중 축소 = FAB(is-thinking) · 머리 아바타(is-thinking) · 매장 미리보기(bolly-thinking-on) 세 곳뿐',
    widgetCss.includes('.beagu-bw-root.is-thinking .beagu-bw-fabbox .bolly-body,\n.beagu-bw-root.is-thinking .beagu-bw-head-avatar .bolly-body,\n.bolly-thinking-on .bolly-body{transform:scale(' + scaleRaw + ')}'));
  check('위젯 CSS: 대화 말풍선 아바타(.beagu-bw-avatar)에는 축소 규칙 없음 · 평상시(idle) .bolly-body transform 규칙 없음',
    !/\.beagu-bw-avatar[^{}]*\.bolly-body\{[^}]*transform:scale/.test(widgetCss) &&
    !/^\.bolly-body\{[^}]*transform:scale/m.test(widgetCss) &&
    (widgetCss.match(/^\.bolly-body\{[^}]*transform:scale/gm) || []).length === 0);
}

// ── ⑤ 스크립트 캐시 키 ──────────────────────────────────────────────────────
const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
const widgetRefs = htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=' + WIDGET_KEY));
const skinsRefs = htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-skins-v1.js?v=' + KEY));
const stale = htmlFiles.filter((f) => /js\/beagu-bolly-widget-v1\.js\?v=(?!20270101-bollyfold1)/.test(read(f)) || /js\/beagu-bolly-skins-v1\.js\?v=(?!20261231-v202243)/.test(read(f)));
check('캐시 키 ' + KEY + ': 위젯 JS ' + widgetRefs.length + '쪽 · 스킨 JS ' + skinsRefs.length + '쪽 · 옛 키 남은 쪽 0', widgetRefs.length >= 45 && skinsRefs.length >= 3 && stale.length === 0, { widgetRefs: widgetRefs.length, skinsRefs: skinsRefs.length, stale });
check('위젯 JS 내부 로더(스킨 스크립트)도 새 키', widget.includes("sk.src = 'js/beagu-bolly-skins-v1.js?v=" + KEY + "';"));

console.log('PASS v202243 bolly laptop v2 + thinking shrink v2.02.43b (' + passed + ' checks)');
