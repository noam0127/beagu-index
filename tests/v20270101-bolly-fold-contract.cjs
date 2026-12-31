'use strict';
/*
 * v2.02.45b 로컬 후보(2027-01-01) — 석담님 승인 #69122 · #69147 「위젯 볼리 접기 토글」 3단계 시안 정적 계약.
 *   ① 펼침(기본): FAB 우상단 22px 원형 「−」 버튼(.beagu-bw-fold-btn · aria-label/title 「볼리 접기」 · stopPropagation)뿐.
 *   ② 접힘(localStorage 'beagu_bolly_folded_v1' = '1'): 말풍선·자동 안내·FAB·HUD·패널이 우측 밖으로 쏙 숨고
 *      화면 오른쪽 끝 28×64 얇은 탭(.beagu-bw-edge-tab · ‹ + 볼리 색 점 · aria-label 「볼리 펼치기」)만 남는다.
 *   ③ 배구공 채 갈 때 쏙: 접힌 채 announceGain(...) 또는 peekForBall(ms = 1500) → 1.5초 쏙 나왔다가 다시 접힘.
 *      말풍선·자동 안내는 접힌 동안 0건. prefers-reduced-motion 존중. js/beagu-dwell-ball-v1.js 는 건드리지 않는다.
 * 브라우저 실측은 tests/v20270101-bolly-fold-browser.cjs.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 500))); assert.ok(cond, name); }
  passed += 1;
};

const WIDGET_KEY = '20270101-bollyfold1';
const OLD_WIDGET_KEY = '20270101-v202244b';
const DWELL_KEY = '20270101-v202244a';
const SKINS_KEY = '20261231-v202243';

const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith('.html')).sort();
const widgetJs = read('js/beagu-bolly-widget-v1.js');
const widgetCss = read('styles/beagu-bolly-widget-v1.css');
const dwellJs = read('js/beagu-dwell-ball-v1.js');

// ── 0. 캐시 키 — 위젯 JS·CSS 로더만 새 키, 나머지 키·z-index 유지 ────────────────────────
{
  const widgetTag = 'js/beagu-bolly-widget-v1.js?v=' + WIDGET_KEY;
  const withWidget = htmlFiles.filter((f) => read(f).includes(widgetTag));
  check('위젯 JS 새 캐시 키 ' + WIDGET_KEY + ' — 46쪽 모두 정확히 1번', withWidget.length === 46 && withWidget.every((f) => read(f).split(widgetTag).length === 2), withWidget.length);
  check('옛 위젯 키(' + OLD_WIDGET_KEY + ') 잔존 0 (HTML·JS·계약)', !htmlFiles.some((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=' + OLD_WIDGET_KEY)) && !widgetJs.includes('beagu-bolly-widget-v1.css?v=' + OLD_WIDGET_KEY) && !widgetJs.includes('/styles/beagu-bolly-widget-v1.css?v=' + OLD_WIDGET_KEY));
  check('위젯 JS 안의 CSS 로더 키도 ' + WIDGET_KEY + ' (2곳)', widgetJs.includes('/styles/beagu-bolly-widget-v1.css?v=' + WIDGET_KEY) && widgetJs.includes("'styles/beagu-bolly-widget-v1.css?v=" + WIDGET_KEY + "'"));
  check('체류 배구공 키는 그대로 ' + DWELL_KEY, htmlFiles.filter((f) => read(f).includes('js/beagu-dwell-ball-v1.js?v=' + DWELL_KEY)).length === 48);
  check('스킨 키는 그대로 ' + SKINS_KEY, widgetJs.includes("sk.src = 'js/beagu-bolly-skins-v1.js?v=" + SKINS_KEY + "';"));
  const z = (widgetCss.match(/\.beagu-bw-root\{[^}]*z-index:(\d+)/) || [])[1];
  check('위젯 루트 z-index 2000 그대로', Number(z) === 2000, z);
  check('새 마이그레이션 없음(운영 DB 변경 없음)', !fs.readdirSync(path.join(root, 'supabase/migrations')).some((f) => /20270101|bollyfold/.test(f)));
  check('머리 주석에 v2.02.45b 접기 토글 기록', widgetJs.includes('v2.02.45b') && widgetCss.includes('v2.02.45b'));
  check('CSS 머리 주석 한 덩어리(중간에 */ 로 먼저 닫히지 않음) — .beagu-bw-root 핵심 규칙 보호', widgetCss.indexOf('*/') > widgetCss.indexOf('dialog가 열리면') && widgetCss.indexOf('*/') < widgetCss.indexOf('.beagu-bw-root{position:fixed'));
}

// ── 1. 펼침 상태 — FAB 우상단 22px 「−」 접기 버튼 ─────────────────────────────────────
{
  const fabBoxStart = widgetJs.indexOf('<div class="beagu-bw-fabbox">');
  const fabBoxEnd = widgetJs.indexOf('<div class="beagu-bw-hud"');
  const fabBox = widgetJs.slice(fabBoxStart, fabBoxEnd);
  check('마크업: fabbox 안에 <button type="button" id="beaguBwFoldBtn" aria-label="볼리 접기" title="볼리 접기">−</button>', fabBox.includes('<button type="button" class="beagu-bw-fold-btn" id="beaguBwFoldBtn" aria-label="볼리 접기" title="볼리 접기">−</button>'));
  check('접기 버튼은 FAB(#beaguBwFab) 뒤·바구니(#beaguBwCatch) 뒤 fabbox 안 — FAB 의 자식이 아니다', fabBox.indexOf('id="beaguBwFab"') < fabBox.indexOf('id="beaguBwCatch"') && fabBox.indexOf('id="beaguBwCatch"') < fabBox.indexOf('id="beaguBwFoldBtn"'));
  check('접기 버튼은 button 요소로 분리 · type=button', /<button type="button" class="beagu-bw-fold-btn"/.test(fabBox));
  check('CSS: .beagu-bw-fold-btn 22px 원형 · 절대 배치 우상단 · z-index 8(FAB·바구니 6 보다 위)', /\.beagu-bw-fold-btn\{[^}]*position:absolute[^}]*top:-3px[^}]*right:-4px[^}]*z-index:8[^}]*width:22px;height:22px[^}]*border-radius:50%/.test(widgetCss));
  check('CSS: 접기 버튼 hover·active·focus-visible', /\.beagu-bw-fold-btn:hover\{/.test(widgetCss) && /\.beagu-bw-fold-btn:active\{/.test(widgetCss) && /\.beagu-bw-fold-btn:focus-visible\{/.test(widgetCss));
  check('접기 클릭: preventDefault + stopPropagation (FAB 열기로 버블링 금지) + foldWidget()', /foldBtn\.addEventListener\('click', \(event\) => \{\s*event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*foldWidget\(\);\s*\}\);/.test(widgetJs));
  check('기존 말풍선·채팅·HUD·바로가기 칩 마크업 유지(불변)', widgetJs.includes('<div class="beagu-bw-bubble" id="beaguBwBubble" hidden>') && widgetJs.includes('<section class="beagu-bw-panel" id="beaguBwPanel" role="dialog" aria-modal="false" aria-labelledby="beaguBwTitle" hidden>') && widgetJs.includes('id="beaguBwChat"') === false && widgetJs.includes('id="beaguBwBody" role="log" aria-live="polite"') && widgetJs.includes('beagu-bw-link'));
}

// ── 2. 접힘 상태 — localStorage · 우측 끝 28×64 탭 ─────────────────────────────────────
{
  check('저장 키: localStorage FOLD_KEY = beagu_bolly_folded_v1', widgetJs.includes("const FOLD_KEY = 'beagu_bolly_folded_v1';") && widgetJs.includes("folded = localStorage.getItem(FOLD_KEY) === '1'"));
  check('접기: localStorage.setItem(FOLD_KEY, \'1\') · 펼치기: removeItem(FOLD_KEY)', widgetJs.includes("localStorage.setItem(FOLD_KEY, '1')") && widgetJs.includes('localStorage.removeItem(FOLD_KEY)'));
  check('syncFoldUi: root.is-folded 토글 · 접힘이 아니면 is-peeking 제거 · edgeTab.hidden = !folded', /function syncFoldUi\(\) \{\s*root\.classList\.toggle\('is-folded', folded\);\s*if \(!folded\) root\.classList\.remove\('is-peeking'\);\s*if \(edgeTab\) edgeTab\.hidden = !folded;\s*\}/.test(widgetJs));
  check('mount: syncFoldUi() 를 appendChild 전에 불러 첫 화면 깜빡임 없음', /syncFoldUi\(\);\s*document\.body\.appendChild\(root\);/.test(widgetJs));
  check('접힘 마크업: right 끝 edge tab — aria-label/title 「볼리 펼치기」 · hidden · ‹ + 볼리 색 점', widgetJs.includes('<button type="button" class="beagu-bw-edge-tab" id="beaguBwEdgeTab" aria-label="볼리 펼치기" title="볼리 펼치기" hidden><span class="beagu-bw-edge-chevron" aria-hidden="true">‹</span><span class="beagu-bw-edge-dot" aria-hidden="true"></span></button>'));
  check('edge tab 은 fabwrap 밖(root 직계) — HUD 다음 · root 닫힘 전', widgetJs.indexOf('id="beaguBwHudCopyStatus"') < widgetJs.indexOf('id="beaguBwEdgeTab"') && widgetJs.indexOf('id="beaguBwEdgeTab"') < widgetJs.lastIndexOf('</div>`;'));
  const cssTab = (widgetCss.match(/\.beagu-bw-edge-tab\{[^}]*\}/) || [])[0] || '';
  check('CSS: .beagu-bw-edge-tab 28px × 64px · right:0 · 왼쪽 모서리 둥글게 · pointer-events:auto', /width:28px;height:64px/.test(cssTab) && /right:0/.test(cssTab) && /border-radius:14px 0 0 14px/.test(cssTab) && /pointer-events:auto/.test(cssTab), cssTab);
  check('CSS: edge tab hover·active·focus-visible · 볼리 색 점(.beagu-bw-edge-dot)', /\.beagu-bw-edge-tab:hover\{/.test(widgetCss) && /\.beagu-bw-edge-tab:active\{/.test(widgetCss) && /\.beagu-bw-edge-tab:focus-visible\{/.test(widgetCss) && /\.beagu-bw-edge-dot\{[^}]*border-radius:50%[^}]*radial-gradient/.test(widgetCss));
  check('CSS 접힘: fabbox 우측 밖으로(translateX + opacity:0 + visibility:hidden + pointer-events:none)', /\.beagu-bw-root\.is-folded:not\(\.is-peeking\) \.beagu-bw-fabbox\{[^}]*opacity:0;transform:translateX\(110px\);visibility:hidden;pointer-events:none/.test(widgetCss));
  check('CSS 접힘: 우측 밖으로 나간 FAB·패널이 페이지 가로 스크롤을 만들지 않게 root overflow:hidden', /\.beagu-bw-root\.is-folded\{overflow:hidden\}/.test(widgetCss));
  check('CSS 접힘: HUD 숨김(display:none!important) · 말풍선·gain 숨김 · 패널 숨김', /\.beagu-bw-root\.is-folded \.beagu-bw-hud\{display:none!important\}/.test(widgetCss) && /\.beagu-bw-root\.is-folded:not\(\.is-peeking\) \.beagu-bw-bubble,\s*\.beagu-bw-root\.is-folded:not\(\.is-peeking\) \.beagu-bw-gain\{opacity:0!important;visibility:hidden!important;pointer-events:none!important\}/.test(widgetCss) && /\.beagu-bw-root\.is-folded \.beagu-bw-panel\{[^}]*visibility:hidden/.test(widgetCss));
  check('자동 말풍선 0건: showProactiveBubble·scheduleProactive 모두 folded 면 중단', widgetJs.includes('if (quiet || state.open || folded || !bubble || !bubbleText) return;') && widgetJs.includes('if (quiet || state.open || folded) return;'));
  check('접힘 동안 is-peeking edge tab 은 우측으로 숨김', /\.beagu-bw-root\.is-peeking \.beagu-bw-edge-tab\{[^}]*opacity:0;transform:translateX\(28px\);pointer-events:none/.test(widgetCss));
  check('탭 클릭 → unfoldWidget() 즉시 펼침 · localStorage 해제 · FAB 로 포커스', /edgeTab\.addEventListener\('click', \(event\) => \{\s*event\.preventDefault\(\);\s*event\.stopPropagation\(\);\s*unfoldWidget\(\);\s*try \{ if \(fab\) fab\.focus\(\{ preventScroll: true \}\); \} catch \(_\) \{\}\s*\}\);/.test(widgetJs));
  check('펼침: 저장 삭제 → is-folded 제거 → 조용하지 않으면 자동 말풍선 예약 재개', /function unfoldWidget\(opts\)[\s\S]{0,500}localStorage\.removeItem\(FOLD_KEY\)[\s\S]{0,200}syncFoldUi\(\);[\s\S]{0,200}scheduleProactive\(2600\);/.test(widgetJs));
  check('open(): 접혀 있으면 먼저 펼친다(수동 펼침으로 간주)', /function open\(\) \{\s*\/\/ v2\.02\.45b[^\n]*\n\s*if \(folded\) unfoldWidget\(\{ schedule: false \}\);\s*if \(state\.open\) return;/.test(widgetJs));
}

// ── 3. 배구공 채 갈 때 쏙! — announceGain · peekForBall(ms = 1500) ─────────────────────
{
  check('announceGain: 접힌 상태면 peek(FOLD_PEEK_MS) 먼저 — 바구니·+N 🏐 를 보여 준다', /if \(folded\) peek\(FOLD_PEEK_MS\);/.test(widgetJs) && /function announceGain\(payload\) \{[\s\S]{0,500}if \(folded\) peek\(FOLD_PEEK_MS\);[\s\S]{0,400}playCatch\(balls\);/.test(widgetJs));
  check('PEEK 기본값 1500ms 상수 · peekForBall(ms = FOLD_PEEK_MS)', widgetJs.includes('const FOLD_PEEK_MS = 1500;') && widgetJs.includes('function peekForBall(ms = FOLD_PEEK_MS) { return peek(ms); }'));
  check('peek: 접힌 상태에서만 is-peeking 추가 · 타이머 뒤 is-peeking 제거(다른 상태 변경 없음)', /function peek\(ms\) \{\s*if \(!folded\) return false;[\s\S]{0,300}root\.classList\.add\('is-peeking'\);[\s\S]{0,500}root\.classList\.remove\('is-peeking'\);/.test(widgetJs));
  check('peek 종료: localStorage·is-folded 유지(다시 접힘 복귀)', !/peekTimer = setTimeout\([\s\S]{0,400}removeItem\(FOLD_KEY\)/.test(widgetJs));
  check('공개 훅: isFolded · isPeeking · fold · unfold · peekForBall', widgetJs.includes('isFolded: () => folded,') && widgetJs.includes("isPeeking: () => root.classList.contains('is-peeking'),") && widgetJs.includes('fold: () => foldWidget(),') && widgetJs.includes('unfold: () => unfoldWidget(),') && widgetJs.includes('    peekForBall,'));
  check('CSS 한가운데 쏙 나오기: is-folded.is-peeking 이면 fabbox 숨김 규칙 해제(transform/visibility 기본으로 트랜지션)', /\.is-folded:not\(\.is-peeking\) \.beagu-bw-fabbox/.test(widgetCss) && !/\.is-folded \.beagu-bw-fabbox\{/.test(widgetCss));
  check('prefers-reduced-motion: reduce → 접기 트랜지션 끔', /@media \(prefers-reduced-motion:reduce\)\{\s*\.beagu-bw-fabbox,\.beagu-bw-edge-tab,\.beagu-bw-fold-btn,\.beagu-bw-bubble,\.beagu-bw-gain,\.beagu-bw-panel\{transition:none!important\}/.test(widgetCss));
  check('체류 배구공 모듈 연동: js/beagu-dwell-ball-v1.js 는 그대로 · 잡으면 위젯 announceGain({balls:1, exp:0}) 호출 → 자동 peek', dwellJs.includes("window.BeaguBollyWidget.announceGain({ balls: 1, exp: 0 })") && dwellJs.includes("typeof window.BeaguBollyWidget.announceGain === 'function'"));
}

console.log('PASS: v2.02.45b bolly fold contract (' + passed + ' checks)');
