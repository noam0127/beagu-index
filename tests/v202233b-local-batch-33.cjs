'use strict';
/*
 * v2.02.33b 로컬 배치 33차 계약 검증 — 대화 문맥(history·last_school) · 신규 스토어 3종 · 비교 칸 확장 · 은은한 카드 꾸미기 · SQL/Edge 후보
 *  (정적 계약만 — 네트워크·브라우저 없음)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const schoolQa = read('school-qa.html');
const indexHtml = read('index.html');
const widget = read('js/beagu-bolly-widget-v1.js');
const statsCmp = read('js/statistics-compare.js');
const regionCmp = read('js/beagu-region-compare-v1.js');
const slotsJs = read('js/beagu-compare-slots-v1.js');
const statisticsHtml = read('statistics.html');
const catalog = read('js/beagu-store-catalog-v1.js');
const storeHtml = read('store.html');
const storeJs = read('js/beagu-store-v1.js');
const decoCss = read('styles/beagu-feed-card-deco-v1.css');
const decoJs = read('js/beagu-feed-card-deco-v1.js');
const storeCss = read('styles/beagu-store-v1.css');
const statsCss = read('styles/statistics-compare.css');
const regionCss = read('styles/beagu-region-compare-v1.css');
const sql = read('supabase/migrations/20261228150000_batch33_store3_v1.sql');
const levelIdx = fs.readFileSync('/workspace/work/v202228/server/batch33/level-api/index.ts', 'utf8');
const levelPts = fs.readFileSync('/workspace/work/v202228/server/batch33/level-api/_shared/points-system-v1.mjs', 'utf8');
const qaIdx = fs.readFileSync('/workspace/work/v202228/server/batch33/school-qa/index.ts', 'utf8');

// ── 1. 볼리 대화 문맥 (school-qa.html · index.html) ─────────────────────────────────────────────
for (const [file, html] of [['school-qa.html', schoolQa], ['index.html', indexHtml]]) {
  check(file + ': 대화 문맥 메모리 선언(최근 6턴 · 360자 · lastResolvedSchool)', html.includes('let chatTurnHistory = [];') && html.includes('let lastResolvedSchool = null;') && html.includes('const CHAT_HISTORY_MAX_TURNS = 6;') && html.includes('const CHAT_HISTORY_TEXT_MAX = 360;'));
  check(file + ': pushChatTurn·resetChatContextMemory·resolvedSchoolFromPayload', html.includes('function resetChatContextMemory() { chatTurnHistory = []; lastResolvedSchool = null; }') && html.includes('function pushChatTurn(role, text) {') && html.includes('function resolvedSchoolFromPayload(data) {'));
  check(file + ': ask payload 에 history(최대 6턴·길이 제한)와 last_school_id/name/sido', html.includes('if (chatTurnHistory.length) askPayload.history = chatTurnHistory.slice(-CHAT_HISTORY_MAX_TURNS).map((turn) => ({ role: turn.role, text: turn.text.slice(0, CHAT_HISTORY_TEXT_MAX) }));') && html.includes('askPayload.last_school_id = lastResolvedSchool.id;') && html.includes('askPayload.last_school_name = lastResolvedSchool.name;') && html.includes('if (lastResolvedSchool.sido) askPayload.last_sido = lastResolvedSchool.sido;'));
  check(file + ': 응답 resolved_school_* 에서 확정 학교 저장 · question/answer 를 history 에 쌓음', html.includes('const resolvedSchool = resolvedSchoolFromPayload(data);') && html.includes('if (resolvedSchool) lastResolvedSchool = resolvedSchool;') && html.includes('pushChatTurn("user", question);') && html.includes('if (assistantText) pushChatTurn("assistant", assistantText);'));
  check(file + ': clearConversation 이 대화 문맥 메모리를 비운다', html.includes('function clearConversation() {') && html.includes('resetChatContextMemory();'));
  check(file + ': v2.02.18 계약 유지 — lastAskedQuestion 바로 뒤 thread_id 블록', html.includes('lastAskedQuestion = question;\n    if (historyAllowed && data && typeof data.thread_id === "string" && data.thread_id) {'));
}
check('widget: chatTurnHistory·lastResolvedSchool·resetChatContextMemory', widget.includes('let chatTurnHistory = [];') && widget.includes('let lastResolvedSchool = null;') && widget.includes('function resetChatContextMemory() { chatTurnHistory = []; lastResolvedSchool = null; }'));
check('widget: ask payload 에 history·last_school_id/name/sido', widget.includes('if (chatTurnHistory.length) payload.history = chatTurnHistory.slice(-CHAT_HISTORY_MAX_TURNS).map((turn) => ({ role: turn.role, text: turn.text.slice(0, CHAT_HISTORY_TEXT_MAX) }));') && widget.includes('payload.last_school_id = lastResolvedSchool.id;') && widget.includes('payload.last_school_name = lastResolvedSchool.name;') && widget.includes('if (lastResolvedSchool.sido) payload.last_sido = lastResolvedSchool.sido;'));
check('widget: startChat·close 에서 초기화', widget.includes('function startChat() {\n    chatGen += 1;\n    state.busy = false;\n    state.issue = null;\n    resetChatContextMemory();') && widget.includes('lastQuestion = \'\';\n    resetChatContextMemory();\n    state.askText = \'\';'));
check('widget: 응답 resolved_school_* 저장', widget.includes('const resolvedSchool = resolvedSchoolFromPayload(data);') && widget.includes('if (resolvedSchool) lastResolvedSchool = resolvedSchool;'));

// ── 2. 비교 칸 확장권 (기본 2 · 최대 5 · 공용) ─────────────────────────────────────────────────
check('slots 모듈: BASE 2 · MAX 5 · store_summary 호출 · beagu:compare-slots 이벤트 · 기본 fail-closed', slotsJs.includes('var BASE = 2, MAX = 5;') && slotsJs.includes("action: 'store_summary'") && slotsJs.includes("new CustomEvent('beagu:compare-slots'") && slotsJs.includes('apply(BASE, 0)'));
check('slots 모듈: compare_slots·compare_slot_unlocks 읽기 + 두 세션 키', slotsJs.includes("typeof r.data.compare_slots === 'number'") && slotsJs.includes('compare_slot_unlocks') && slotsJs.includes("'beagu-level-session-v1', 'beagu-member-login-session-v2'"));
check('statistics-compare: BASE_LIMIT 2 · MAX_LIMIT 5 · slotLimit() 가 BeaguCompareSlots.slots 사용', statsCmp.includes('const BASE_LIMIT = 2;') && statsCmp.includes('const MAX_LIMIT = 5;') && statsCmp.includes('const api=window.BeaguCompareSlots;') && statsCmp.includes('return Number.isFinite(n)?Math.max(BASE_LIMIT,Math.min(MAX_LIMIT,n)):BASE_LIMIT;'));
check('statistics-compare: 잠긴 3~5칸 카드 + store.html#storeSlots + 3번째 추가 차단 안내', statsCmp.includes("'compare-selection compare-selection-locked'") && statsCmp.includes("link.href='store.html#storeSlots';") && statsCmp.includes("비교표는 지금 '+slotLimit()+'칸까지예요. '+slotStoreHint()") && statsCmp.includes("스토어의 「비교 칸 확장권」(1칸 80개)으로 최대 5칸까지 늘릴 수 있어요."));
check('statistics-compare: URL 토큰은 칸 수만큼만 되살리고 확장되면 이어서', statsCmp.includes('state.pendingUrlTokens = raw.split(\',\').filter(Boolean).slice(0,MAX_LIMIT);') && statsCmp.includes('function applyPendingUrlTokens(){') && statsCmp.includes("window.addEventListener('beagu:compare-slots'"));
check('region compare: BASE_LIMIT 2 · MAX_LIMIT 5 · slotLimit() · 잠긴 칸 카드 + store 링크', regionCmp.includes('const BASE_LIMIT = 2;') && regionCmp.includes('const MAX_LIMIT = 5;') && regionCmp.includes('function slotLimit() {') && regionCmp.includes("'region-pick-card region-pick-locked'") && regionCmp.includes("link.href = 'store.html#storeSlots';") && regionCmp.includes('잠긴 \' + slot + \'번째 비교 칸'));
check('region compare: Lv.0 공개 계약 유지(네트워크·저장소·fetch 2회·🔒 없음)', !/beagu-level-api|authLevel|localStorage|sessionStorage|supabase/i.test(regionCmp) && !regionCmp.includes('🔒') && (regionCmp.match(/\bfetch\(/g) || []).length === 2);
check('statistics.html: slots 모듈을 비교 스크립트 앞에 로드 · 새 문구 · 카운터 0 / 2', statisticsHtml.indexOf('js/beagu-compare-slots-v1.js?v=20261228-v202233b') > 0 && statisticsHtml.indexOf('js/beagu-compare-slots-v1.js?v=20261228-v202233b') < statisticsHtml.indexOf('js/statistics-compare.js?v=20261228-v202233d') && statisticsHtml.includes('기본 2쌍부터 시작해 스토어의 「비교 칸 확장권」으로 한 칸씩 늘려 최대 5쌍까지') && statisticsHtml.includes('기본 2개부터 스토어의 「비교 칸 확장권」으로 한 칸씩 늘려 최대 5개까지') && statisticsHtml.includes('id="compareCounter" class="compare-counter" aria-live="polite">0 / 2 선택') && statisticsHtml.includes('id="regionCounter" class="compare-counter" aria-live="polite">0 / 2 선택'));
check('비교 CSS: 잠긴 칸 카드 스타일(학교·지역)', statsCss.includes('.compare-selection.compare-selection-locked{') && regionCss.includes('.region-pick-card.region-pick-locked{'));

// ── 3. 신규 스토어 3종 — 카탈로그 · 화면 · 동작 ──────────────────────────────────────────────────
check('catalog: 비교 칸 확장권(80 · 최대 3회) · 볼리 질문권(30 · +5) · 꾸미기 3종(50/50/80 · 7일)', catalog.includes("id: 'compare_slot'") && catalog.includes('price_points: 80, max_unlocks: 3') && catalog.includes("id: 'question_ticket'") && catalog.includes('price_points: 30, bonus: 5') && catalog.includes("id: 'feed_deco_ribbon'") && catalog.includes("id: 'feed_deco_sparkle'") && catalog.includes("id: 'feed_deco_gold'") && (catalog.match(/days: 7/g) || []).length === 3);
check('catalog: 아이템 id 가 기존 카드·볼리 분류 접두사(card_·bolly_)와 충돌하지 않는다', !/id: 'card_deco_|id: 'bolly_question/.test(catalog) && storeJs.includes("inventoryIsCard(item)") );
check('store.html: 신규 3종 섹션 + #storeSlots anchor + 인벤토리 그룹(비교 칸·질문권·꾸미기) + 학교 검색', ['storeExtras', 'storeSlots', 'storeCompareSlotGrid', 'storeTicketGrid', 'storeDecoGrid', 'storeInventorySlotGroup', 'storeInventoryTicketGroup', 'storeInventoryDecoGroup', 'storeDecoApplyPanel', 'storeDecoSearchInput', 'storeDecoSearchResults', 'storeDecoActiveList'].every((id) => storeHtml.includes('id="' + id + '"')));
check('store.html: 은은한 꾸미기 CSS 도 연결(미리보기 카드 상자 장식)', storeHtml.includes('<link rel="stylesheet" href="styles/beagu-feed-card-deco-v1.css?v=20261228-v202233b">'));
check('store JS: 구매(request_id 멱등 키) · 질문권 사용 · 꾸미기 학교 적용 API', storeJs.includes("api('store_purchase', { item_id: itemId, request_id: newRequestId() })") && storeJs.includes("api('store_use_question_ticket', {})") && storeJs.includes("api('store_apply_card_deco', { item_id: itemId, school_id: schoolId })"));
check('store JS: 비교 칸 최대 3회 · 볼리 질문권 보관/사용 안내 · 꾸미기 검색(data/public-compare-school-directory-v1.json)', storeJs.includes('compareSlotUnlocks() >= 3') && storeJs.includes('오늘 볼리 질문 한도가 +5회 늘어났어요') && storeJs.includes("const SCHOOL_DIRECTORY_URL = 'data/public-compare-school-directory-v1.json';") && storeJs.includes("decoSearchInput.addEventListener('input'"));
check('store JS: 3종 렌더 함수와 인벤토리 확장이 초기화에 연결', storeJs.includes('function renderExtras() {') && storeJs.includes('function renderInventoryExtras() {') && storeJs.includes('renderExtras();\n  renderInventory();\n  void load();'));
check('store CSS: 신규 3종 섹션 · 미리보기 · 검색 · 활성 목록 스타일', storeCss.includes('.beagu-store-extras-grid{') && storeCss.includes('.beagu-store-slot-pip.is-open') && storeCss.includes('.beagu-store-deco-search{') && storeCss.includes('.beagu-store-deco-active-row{'));

// ── 4. 은은한 카드 꾸미기 — 2차 시안 톤 · 피드/기본/상세 카드 ─────────────────────────────────────
check('deco CSS: 데이터 속성으로 카드 상자 자체 장식(리본 새틴 띠 · 4각 별 포인트 · 빛 결 테두리)', decoCss.includes('[data-card-deco="feed_deco_ribbon"]') && decoCss.includes('[data-card-deco="feed_deco_sparkle"]') && decoCss.includes('[data-card-deco="feed_deco_gold"]') && decoCss.includes('linear-gradient(135deg') && decoCss.includes('clip-path:polygon(50% 0, 58% 42%, 100% 50%, 58% 58%, 50% 100%, 42% 58%, 0 50%, 42% 42%)'));
check('deco CSS: 학교명 왼쪽 별(.beagu-feed-name::before · #schoolName::before) · 4초 간격 은은한 빛 · 움직임 최소화 존중', decoCss.includes('.beagu-feed-name::before') && decoCss.includes('#schoolName::before') && decoCss.includes('animation:beaguCardDecoGlow 4s ease-in-out infinite') && decoCss.includes('prefers-reduced-motion: reduce'));
check('deco CSS: 피드카드·상세카드 !important 테두리 덮어쓰기(은은한 로즈/블루/샴페인 골드)', decoCss.includes('.school-card.beagu-feed-card[data-card-deco="feed_deco_ribbon"]') && decoCss.includes('#reportSchoolBasics.school-hero[data-card-layout][data-card-deco="feed_deco_ribbon"]') && decoCss.includes('border-top-color:#ecdcdf!important') && decoCss.includes('border-top-color:#d6def2!important') && decoCss.includes('border-top-color:#eadfc4!important'));
check('deco JS: public_feed_card_decos 공개 조회 · 피드/기본카드(article.school-card[data-school-id])·상세카드(#reportSchoolBasics) 적용', decoJs.includes("action: 'public_feed_card_decos'") && decoJs.includes("article.school-card[data-school-id], [data-feed-card=\"school\"][data-school-id], #reportSchoolBasics") && decoJs.includes("card.setAttribute('data-card-deco', d.deco_id)") && decoJs.includes("span.className = 'beagu-card-deco'"));
check('deco JS: 텍스트 이모지가 아니라 카드 상자 장식(span .beagu-card-deco)만 · 횟수 제한·실패해도 조용히', decoJs.includes('new MutationObserver(scheduleScan)') && decoJs.includes('.catch(function () {') && !decoJs.includes('🎀') && !decoJs.includes('✨'));
for (const page of ['home.html', 'search.html', 'search-lv1.html', 'school-report.html', 'recent-schools.html']) {
  const html = read(page);
  check(page + ': 꾸미기 CSS·JS 로드(v20261228-v202233b)', html.includes('<link rel="stylesheet" href="styles/beagu-feed-card-deco-v1.css?v=20261228-v202233b">') && html.includes('js/beagu-feed-card-deco-v1.js?v=20261228-v202233b'));
}

// ── 5. SQL 후보 · Edge 스테이징 후보 ───────────────────────────────────────────────────────────
check('SQL: 상품 5종 + kind CHECK + 신규 테이블 4종', sql.includes("'compare_slot',      'compare_slot'") && sql.includes("'question_ticket',   'question_ticket'") && sql.includes("'feed_deco_ribbon'") && sql.includes("'compare_slot','question_ticket','feed_card_deco'") && ['member_compare_slots_v1', 'member_question_tickets_v1', 'qa_question_bonus_v1', 'feed_card_deco_placements_v1'].every((t) => sql.includes('create table if not exists beagu_private.' + t) || sql.includes('create table if not exists public.' + t)));
check('SQL: 요약 확장 · 구매 4인자(p_request_id) · 질문권 사용 · 꾸미기 적용 · 공개 조회 · 보너스 RPC', sql.includes('beagu_store_summary_v1') && sql.includes("'compare_slots', 2 + v_extra") && sql.includes('p_request_id text default null') && sql.includes('function public.beagu_store_use_question_ticket_v1') && sql.includes('function public.beagu_store_apply_card_deco_v1') && sql.includes('function public.beagu_public_feed_card_decos_v1') && sql.includes('function public.qa_get_question_bonus_v1'));
check('SQL: 3인자 구 purchase drop · service_role 전용 · 7일 만료 · 되돌리기 절', sql.includes('drop function if exists public.beagu_store_purchase_v1(uuid, text, text);') && (sql.match(/grant execute on function/g) || []).length >= 6 && !/grant execute[^;]*to (anon|authenticated)/.test(sql) && sql.includes("interval '7 days'") && sql.includes('13) 되돌리기'));
check('Edge level-api 후보: public_feed_card_decos 공개 액션 + 신규 points 액션', levelIdx.includes("body.action === 'public_feed_card_decos'") && levelIdx.includes('beagu_public_feed_card_decos_v1') && levelPts.includes('"store_use_question_ticket", "store_apply_card_deco"') && levelPts.includes('p_request_id: requestId'));
check('Edge school-qa 후보: 질문권 보너스 한도(qa_get_question_bonus_v1) + resolved_school_* + history/last_school 문맥', qaIdx.includes('async function questionBonusFor(caller: Caller)') && qaIdx.includes('const dailyLimit = dailyLimitFor(caller) + await questionBonusFor(caller);') && qaIdx.includes('const finalResponse = await withResolvedSchoolMeta(dubeolsikResponse);') && qaIdx.includes('payload.resolved_school_id = id;') && qaIdx.includes('body["history"]') && qaIdx.includes('lastSchoolName'));
check('후보 산출물 존재: 통합 테스트 · README · verify 스크립트', fs.existsSync('/workspace/work/v202228/server/batch33/integration_test.mjs') && fs.existsSync('/workspace/work/v202228/server/batch33/README.md') && fs.existsSync('/workspace/work/v202228/verify_batch33.cjs'));

// ── 6. 캐시 키 — 바뀐 파일은 새 키(20261228-v202233b)로 올렸고 옛 키 없음 ─────────────────────────
// v2.02.33c(배치 34차): 스토어 JS/CSS 키는 v202233c, 카탈로그는 v202233b 유지.
check('캐시 키: store.html — 스토어 JS v20261230-v202238p · CSS v20261231-store-rail1 · 카탈로그 v20261228-v202233b', storeHtml.includes('js/beagu-store-v1.js?v=20261230-v202238p') && storeHtml.includes('js/beagu-store-catalog-v1.js?v=20261228-v202233b') && storeHtml.includes('styles/beagu-store-v1.css?v=20261231-store-rail1'));
check('캐시 키: statistics.html — 비교 스크립트·CSS v20261228-v202233b', statisticsHtml.includes('js/statistics-compare.js?v=20261228-v202233d') && statisticsHtml.includes('js/beagu-region-compare-v1.js?v=20261228-v202233b') && statisticsHtml.includes('styles/statistics-compare.css?v=20261228-v202233b') && statisticsHtml.includes('styles/beagu-region-compare-v1.css?v=20261228-v202233b'));
check('캐시 키: 위젯 v20261228-v202233b (home·statistics·store·search)', [read('home.html'), statisticsHtml, storeHtml, read('search.html')].every((h) => h.includes('js/beagu-bolly-widget-v1.js?v=20261230-v202238p')));
check('캐시 키: 옛 키(20261228-v202233a · 20261228-v202231a · 20261226-v202228h) 잔존 없음', !/20261228-v202233a|20261228-v202231a|20261226-v202228h/.test(storeHtml + statisticsHtml + schoolQa + indexHtml + widget));

// ── 7. JS 구문 ───────────────────────────────────────────────────────────────────────────────
for (const f of ['js/statistics-compare.js', 'js/beagu-region-compare-v1.js', 'js/beagu-compare-slots-v1.js', 'js/beagu-store-catalog-v1.js', 'js/beagu-store-v1.js', 'js/beagu-feed-card-deco-v1.js', 'js/beagu-bolly-widget-v1.js']) {
  check('JS 구문: ' + f, (() => { new vm.Script(read(f)); return true; })());
}

console.log(`PASS v202233b local batch 33 — 대화 문맥 · 비교 칸 확장권 · 스토어 3종 · 은은한 카드 꾸미기 · SQL/Edge 후보 (${passed} checks)`);
