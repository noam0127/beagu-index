'use strict';
/*
 * v2.02.41 스토어 아이템 종류별 가로 레일 계약 검증 (2026-12-31 · 로컬 구현분, 자정 통합 배포 대기)
 *  · 석담님 지시: 「스토어 아이템 목록을 아이템종류별로 분류 추천피드처럼 횡스크롤로 변경」
 *  1) store.html — 종류 5가지(볼리 캐릭터 스킨 · 회원증 디자인 · 비교 칸 확장권 · 볼리 질문권 · 피드카드 꾸미기)가
 *     각각 [data-store-rail] 머리글(종류 이름 · 개수 배지 · 좌우 화살표) + [data-store-rail-track] 가로 트랙을 가진다.
 *  2) 기존 id·class 유지(#storeBollyGrid.beagu-store-bolly-grid · #storeDesignGrid.beagu-store-design-grid ·
 *     #storeCompareSlotGrid/#storeTicketGrid/#storeDecoGrid · #storeExtras · #storeSlots · 인벤토리 무변경).
 *  3) styles/beagu-store-v1.css — 추천피드 주제 행과 같은 횡스크롤(overflow-x:auto · scroll-snap-type:x proximity ·
 *     카드 scroll-snap-align:start · 좌우 화살표 · prefers-reduced-motion) + 새 캐시 키.
 *  4) js/beagu-store-rail-v1.js — 화살표 스크롤(page 단위) · 끝에서 비활성 · 키보드 · 카드 재렌더 감지 · 개수 배지.
 *  5) js/beagu-store-v1.js(카드 내용·가격·버튼·구매·인벤토리 로직)는 손대지 않았다(캐시 키 유지).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => { if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); } passed += 1; };
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const RAIL_KEY = '20261231-store-rail1';

const html = read('store.html');
const htmlCode = html.replace(/<!--[\s\S]*?-->/g, '');
const css = read('styles/beagu-store-v1.css');
const railJs = read('js/beagu-store-rail-v1.js');
const railCode = stripComments(railJs);
const storeJs = read('js/beagu-store-v1.js');
const storeCode = stripComments(storeJs);

// ── 1. 종류별 레일 5개 ─────────────────────────────────────────────────────────
{
  const rails = htmlCode.match(/data-store-rail data-store-rail-kind="[a-z_]+"/g) || [];
  check('store.html: 종류별 레일 5개 — bolly_skin · member_card_design · compare_slot · question_ticket · feed_card_deco',
    rails.length === 5 && ['bolly_skin', 'member_card_design', 'compare_slot', 'question_ticket', 'feed_card_deco'].every((k) => html.includes('data-store-rail data-store-rail-kind="' + k + '"')), rails);
  const tracks = htmlCode.match(/data-store-rail-track/g) || [];
  check('store.html: 가로 트랙 5개 · role=group · aria-labelledby · tabindex=0',
    tracks.length === 5 && (htmlCode.match(/data-store-rail-track role="group" aria-labelledby="[A-Za-z]+" tabindex="0"/g) || []).length === 5);
  const arrows = htmlCode.match(/class="beagu-store-rail-arrow"/g) || [];
  check('store.html: 좌우 화살표 버튼 10개(종류마다 2개) · type=button · aria-controls · aria-label · 처음엔 disabled',
    arrows.length === 10 &&
    (htmlCode.match(/<button type="button" class="beagu-store-rail-arrow" data-store-rail-(prev|next) aria-label="[^"]+" aria-controls="[A-Za-z]+" disabled>[‹›]<\/button>/g) || []).length === 10);
  check('store.html: 머리글에 종류 이름 + 개수 배지([data-store-rail-count]) 5개',
    (htmlCode.match(/data-store-rail-count hidden/g) || []).length === 5 && html.includes('<h2 id="storeBollyTitle">볼리 캐릭터 스킨</h2>') && html.includes('<h2 id="storeDesignsTitle">회원증 디자인</h2>') &&
    html.includes('<h3 class="beagu-store-inventory-group-title" id="storeCompareSlotTitle">비교 칸 확장권</h3>') && html.includes('<h3 class="beagu-store-inventory-group-title" id="storeTicketTitle">볼리 질문권</h3>') &&
    html.includes('<h3 class="beagu-store-inventory-group-title" id="storeDecoTitle">피드카드 꾸미기 (모두의 피드 7일)</h3>'));
}

// ── 2. 기존 id·class 유지(계약 테스트 참조) ────────────────────────────────────
{
  check('store.html: 볼리 트랙 = #storeBollyGrid.beagu-store-bolly-grid.beagu-store-rail-track',
    /<div class="beagu-store-bolly-grid beagu-store-rail-track" id="storeBollyGrid"/.test(html));
  check('store.html: 회원증 트랙 = #storeDesignGrid.beagu-store-design-grid.beagu-store-rail-track',
    /<div class="beagu-store-design-grid beagu-store-rail-track" id="storeDesignGrid"/.test(html));
  check('store.html: 확장 3종 트랙 = #storeCompareSlotGrid · #storeTicketGrid · #storeDecoGrid (.beagu-store-design-grid.beagu-store-rail-track)',
    ['storeCompareSlotGrid', 'storeTicketGrid', 'storeDecoGrid'].every((id) => new RegExp('<div class="beagu-store-design-grid beagu-store-rail-track" id="' + id + '"').test(html)));
  check('store.html: #storeExtras · #storeSlots · 그룹 id(storeCompareSlotGroup·storeTicketGroup·storeDecoGroup) 유지 · 세 그룹 모두 레일',
    ['storeExtras', 'storeSlots', 'storeCompareSlotGroup', 'storeTicketGroup', 'storeDecoGroup'].every((id) => html.includes('id="' + id + '"')) &&
    (html.match(/class="beagu-store-extras-group beagu-store-rail" id="store(CompareSlot|Ticket|Deco)Group" data-store-rail/g) || []).length === 3);
  check('store.html: 인벤토리 섹션·그리드 무변경(#storeInventoryCardGrid·#storeInventoryBollyGrid)', html.includes('id="storeInventoryCardGrid"') && html.includes('id="storeInventoryBollyGrid"') && html.includes('id="storeInventorySection"'));
  // v2.02.45(2027-01-01): 긴 상시 안내문은 카드 ⓘ 요약 설명 <template>으로 옮겼다.
  check('store.html: 섹션 안내문은 카드 ⓘ 요약 설명 <template>으로 이동 · 인벤토리 점프 링크 유지(2개 이상)',
    (html.match(/class="beagu-store-section-jump" href="#inventory"/g) || []).length >= 2 &&
    ['storeBollyHint', 'storeDesignHint', 'storeDesignNeonHint', 'storeCompareSlotHint', 'storeTicketHint', 'storeDecoHint', 'storeInventoryHint', 'storeDecoInventoryHint'].every((id) => html.includes('<template id="' + id + '">')) &&
    !html.includes('class="beagu-store-bolly-hint"') &&
    html.includes('표정을 누르면 그 표정으로 미리 볼 수 있어요.') && html.includes('「모두의 피드」'));
}

// ── 3. CSS — 추천피드식 횡스크롤 ───────────────────────────────────────────────
{
  const cssCode = stripComments(css);
  check('CSS: 트랙 = 가로 그리드(column) · overflow-x:auto · scroll-snap-type:x proximity · snap start',
    cssCode.includes('.beagu-store-design-grid.beagu-store-rail-track,') && cssCode.includes('.beagu-store-bolly-grid.beagu-store-rail-track {') &&
    cssCode.includes('grid-auto-flow: column') && cssCode.includes('overflow-x: auto') && cssCode.includes('scroll-snap-type: x proximity') && cssCode.includes('.beagu-store-rail-track > * { min-width: 0; scroll-snap-align: start; }'));
  check('CSS: 카드 폭 — 모바일 ~1.15장 · 640px+ 2장 · 1024px+ 3장',
    cssCode.includes('grid-auto-columns: calc(87% - 10px)') && cssCode.includes('grid-auto-columns: calc((100% - 14px) / 2)') && cssCode.includes('grid-auto-columns: calc((100% - 28px) / 3)'));
  check('CSS: 좌우 화살표(.beagu-store-rail-arrow) · 스크롤 없으면 숨김 · 639px 이하 숨김',
    cssCode.includes('.beagu-store-rail-arrow {') && cssCode.includes('.beagu-store-rail[data-store-rail-scrollable="0"] .beagu-store-rail-nav { display: none; }') && cssCode.includes('@media (max-width: 639px) { .beagu-store-rail-nav { display: none; } }'));
  check('CSS: 가장자리 페이드(data-can-scroll-left/right) · 포커스 안에서는 페이드 끔 · focus-visible',
    cssCode.includes('.beagu-store-rail-track[data-can-scroll-left="1"][data-can-scroll-right="1"]') && cssCode.includes(':focus-within { -webkit-mask-image: none; mask-image: none; }') && cssCode.includes('.beagu-store-rail-track:focus-visible {') && cssCode.includes('.beagu-store-rail-arrow:focus-visible {'));
  check('CSS: prefers-reduced-motion — 스냅 끔(같은 특이도 선택자) · 화살표 전환 끔',
    cssCode.includes('.beagu-store-design-grid.beagu-store-rail-track,\n  .beagu-store-bolly-grid.beagu-store-rail-track { scroll-snap-type: none; scroll-behavior: auto; }') && cssCode.includes('.beagu-store-rail-arrow { transition: none; }'));
  check('CSS: 확장 3종 종류 구분 — 구분선과 여백(.beagu-store-extras-group + .beagu-store-extras-group)',
    cssCode.includes('.beagu-store-extras-grid > .beagu-store-extras-group + .beagu-store-extras-group { padding-top: 16px; border-top: 1px solid #e3ebf6; }'));
  check('CSS: 기존 세로 그리드 규칙은 남아 있다(되돌리기 쉬움)', cssCode.includes('.beagu-store-design-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }') && cssCode.includes('.beagu-store-bolly-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}'));
}

// ── 4. JS — 화살표·키보드·재렌더·개수 배지 ──────────────────────────────────────
{
  check('rail JS 구문 유효(vm.Script)', (() => { new vm.Script(railJs); return true; })());
  check('rail JS: [data-store-rail] 마다 트랙·화살표·개수 배지 연결 · 화살표 클릭 → scrollBy',
    railCode.includes("doc.querySelectorAll('[data-store-rail]')") && railCode.includes("rail.querySelector('[data-store-rail-track]')") && railCode.includes("rail.querySelector('[data-store-rail-prev]')") && railCode.includes("rail.querySelector('[data-store-rail-next]')") && railCode.includes('track.scrollBy({ left: direction * amount'));
  check('rail JS: 스크롤 가능할 때만 화살표 표시(data-store-rail-scrollable) · 끝에 닿으면 disabled · 포커스 이동',
    railCode.includes("rail.dataset.storeRailScrollable = scrollableFlag") && railCode.includes('prev.disabled = !canLeft') && railCode.includes('next.disabled = !canRight') && railCode.includes("(next && !next.disabled ? next : track).focus({ preventScroll: true })"));
  check('rail JS: 키보드 ArrowLeft/Right/PageUp/PageDown/Home/End · prefers-reduced-motion 존중',
    railCode.includes("key !== 'ArrowLeft' && key !== 'ArrowRight' && key !== 'PageUp' && key !== 'PageDown' && key !== 'Home' && key !== 'End'") && railCode.includes("matchMedia('(prefers-reduced-motion: reduce)')") && railCode.includes("prefersReduced() ? 'auto' : 'smooth'"));
  check('rail JS: 카드 재렌더(MutationObserver) 감지 → 개수 배지("N종")·화살표 갱신 · 2장 미만은 배지 숨김',
    railCode.includes("new MutationObserver(function () { updateCount(); controls(); }).observe(track, { childList: true })") && railCode.includes("var text = n + '종'") && railCode.includes('if (n >= 2)') && railCode.includes('countEl.hidden = true'));
  check('rail JS: data-can-scroll-left/right 속성으로 가장자리 페이드 제어 · ResizeObserver·resize 재측정',
    railCode.includes("track.dataset.canScrollLeft = leftFlag") && railCode.includes("track.dataset.canScrollRight = rightFlag") && railCode.includes('new ResizeObserver') && railCode.includes("window.addEventListener('resize', controls)"));
}

// ── 5. 기존 카드·구매 로직 무변경 · 캐시 키 ────────────────────────────────────
{
  check('store-v1 JS: 카드 렌더·구매·인벤토리 로직 그대로(renderDesigns·renderBolly·renderExtras·renderInventory)',
    storeCode.includes('function renderDesigns()') && storeCode.includes('function renderBolly()') && storeCode.includes('function renderExtras()') && storeCode.includes('function renderInventory()') &&
    storeCode.includes("const compareSlotGrid = document.getElementById('storeCompareSlotGrid');") && storeCode.includes("const ticketGrid = document.getElementById('storeTicketGrid');") && storeCode.includes("const decoGrid = document.getElementById('storeDecoGrid');") &&
    storeCode.includes("const extrasGrid = document.getElementById('storeExtras');"));
  // v2.02.45(2027-01-01): 스토어 CSS·JS 키를 20270101-storecopy1 로, 설명 팝오버 스크립트를 새로 넣었다(레일·카탈로그 키는 그대로).
  const COPY_KEY = '20270101-storecopy1';
  check('store.html: 스토어 CSS·JS 새 키 ' + COPY_KEY + ' · 레일 스크립트 키는 그대로 · 설명 팝오버 스크립트 추가',
    html.includes('styles/beagu-store-v1.css?v=' + COPY_KEY) && html.includes('js/beagu-store-v1.js?v=' + COPY_KEY) && html.includes('js/beagu-store-info-v1.js?v=' + COPY_KEY) && html.includes('js/beagu-store-rail-v1.js?v=' + RAIL_KEY) &&
    !html.includes('beagu-store-v1.css?v=20261231-store-rail1') && !html.includes('js/beagu-store-v1.js?v=20261230-v202238p'));
  check('store.html: 카탈로그 키는 그대로 — 레일·설명 스크립트는 store-v1 뒤에 로드',
    html.includes('js/beagu-store-catalog-v1.js?v=20261228-v202233b') &&
    html.indexOf('js/beagu-store-v1.js?v=' + COPY_KEY) < html.indexOf('js/beagu-store-rail-v1.js?v=' + RAIL_KEY) &&
    html.indexOf('js/beagu-store-v1.js?v=' + COPY_KEY) < html.indexOf('js/beagu-store-info-v1.js?v=' + COPY_KEY));
  check('store.html: 인라인 스크립트 없음(모든 script 태그에 src) · 레일 스크립트는 defer',
    (html.match(/<script\b[^>]*>/g) || []).every((t) => /\bsrc=/.test(t)) && html.includes('<script defer src="js/beagu-store-rail-v1.js?v=' + RAIL_KEY + '"></script>'));
}

console.log(`PASS v202241 store rail contract (${passed} checks)`);
