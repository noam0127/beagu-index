'use strict';
/*
 * v2.02.28g 로컬 배치 6차 — 계약 검증 (정적 + 작은 VM, 네트워크·브라우저 없음)
 *  백로그 61: home.html #beaguMemberFixPopup 문구 통일
 *   - 회원번호 분실: 일반 대화에 학교/날짜 단서를 남기게 하는 문구 제거 → 전용 재발급 입력란(답변 아래 카드) 안내
 *   - 「볼리에게 물어보기」 링크 school-qa.html → index.html (첫 화면 볼리 대화)
 *   - 적립코드: 회원당 1회·Lv.1까지 부족분만·비로그인 자동 회원번호 문구로 통일
 *  백로그 62: statistics.html 비교표 잠금 vs 미공개 구분 + methodology.html 문구 통일
 *   - 2026 문항 행(공개 전)은 「미공개」, 레벨 잠금은 「🔒 Lv.1부터」/「🔒 Lv.2부터」
 *   - methodology 6절·하단 「학교를 줄 세우지 마세요」 → 확대 해석 금지 문구
 *  실행 검증: statistics-compare.js 의 renderTable 을 가짜 DOM 으로 돌려 셀 문구 확인
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const home = read('home.html');
const helper = read('tests/helpers/unified-discovery-contract.cjs');
const stats = read('statistics.html');
const cmp = read('js/statistics-compare.js');
const meth = read('methodology.html');

// ── 1. home.html 회원 안내 팝업 (백로그 61) ────────────────────────────────
const dialogStart = home.indexOf('<dialog id="beaguMemberFixPopup"');
const dialogEnd = home.indexOf('</dialog>', dialogStart);
check('popup dialog present once', (home.match(/<dialog id="beaguMemberFixPopup"/g) || []).length === 1 && dialogStart > 0 && dialogEnd > dialogStart);
const dialog = home.slice(dialogStart, dialogEnd + '</dialog>'.length);

check('popup body paragraph still removed', !dialog.includes('beagu-fix-popup-body') && !dialog.includes('설문을 마쳐도 회원증이'));
check('popup h2 kept', dialog.includes('<h2 id="beaguMemberFixPopupTitle">회원증이 안 보이던 문제, 회원번호가 안 보이던 문제 해결했어요</h2>'));
check('popup brand kept', dialog.includes('<p class="beagu-fix-popup-brand">BAEGU<b>INDEX</b></p>'));
check('two guide items kept', (dialog.match(/<li>/g) || []).length === 2 && dialog.includes('<strong>회원번호가 기억나지 않을 때</strong>') && dialog.includes('<strong>설문할 때 받은 참여코드(적립코드)를 기억하고 있을 때</strong>'));

// ① 회원번호 분실 — 일반 대화에 식별 단서 남기기 유도 제거
check('lost: old general-chat clue wording gone', !dialog.includes('대략적인 날짜를 알려 주세요') && !dialog.includes('학교 이름도 함께 알려 주시면'));
check('lost: directs to reissue input card', dialog.includes('「설문 후 받은 회원번호를 잊어버렸어」') && dialog.includes('답변 아래에 재발급 입력란'));
check('lost: card-only anonymous intake, not general chat', dialog.includes('그 입력란에만 적으면 되고') && dialog.includes('질문 기록과 따로 익명으로 접수돼요'));

// ② 적립코드 — 회원증 선생성 필수·추가 100개처럼 읽히던 문구 교체
const accrualExact = '적립코드를 등록하면 Lv.2까지 부족한 배구공을 채울 수 있어요. 만약 회원번호가 없다면 구글폼즈 설문에 응하고 받은 적립코드를 입력하면 자동으로 레벨2 회원증이 발급돼요.';
check('accrual: unified sentence present', dialog.includes(accrualExact));
check('accrual: old pre-create / add-100 wording gone', !dialog.includes('회원증 메뉴에서 회원증을 만들고') && !dialog.includes('배구공 100개, 레벨 1이 됩니다'));

// 링크·버튼
check('ask link -> index.html', dialog.includes('<a id="beaguMemberFixPopupAsk" href="index.html">볼리에게 물어보기</a>'));
check('no school-qa.html link in popup', !dialog.includes('school-qa.html'));
check('member-card link kept', dialog.includes('<a id="beaguMemberFixPopupGo" href="member-card.html">회원증 보기</a>'));
check('dismiss/close buttons kept', dialog.includes('<button id="beaguMemberFixPopupDismissDay" type="button">오늘 하루 닫기</button>') && dialog.includes('<button id="beaguMemberFixPopupClose" type="button">닫기</button>'));
check('popup css rev unchanged (v202227)', home.includes('<link rel="stylesheet" href="styles/beagu-member-fix-popup-v1.css?v=20261226-v202227">'));
check('popup js rev unchanged', home.includes('<script defer src="js/beagu-member-fix-popup-v1.js?v=20261225-v20205"></script>'));
check('popup js loads once', (home.match(/js\/beagu-member-fix-popup-v1\.js\?v=/g) || []).length === 1);

// 계약 도우미 exact 되돌리기 문자열 동기화
const exactDialog = '<dialog id="beaguMemberFixPopup" aria-labelledby="beaguMemberFixPopupTitle">\n'
  + '  <p class="beagu-fix-popup-brand">BAEGU<b>INDEX</b></p>\n'
  + '  <h2 id="beaguMemberFixPopupTitle">회원증이 안 보이던 문제, 회원번호가 안 보이던 문제 해결했어요</h2>\n'
  + '  <ul class="beagu-fix-popup-list">\n'
  + '    <li><strong>회원번호가 기억나지 않을 때</strong> — 볼리 대화창에서 「설문 후 받은 회원번호를 잊어버렸어」라고 물어보면 답변 아래에 재발급 입력란이 열려요. 학교와 대략적인 시기는 그 입력란에만 적으면 되고, 질문 기록과 따로 익명으로 접수돼요.</li>\n'
  + '    <li><strong>설문할 때 받은 참여코드(적립코드)를 기억하고 있을 때</strong> — ' + accrualExact + '</li>\n'
  + '  </ul>\n'
  + '  <div class="beagu-fix-popup-actions">\n'
  + '    <a id="beaguMemberFixPopupGo" href="member-card.html">회원증 보기</a>\n'
  + '    <a id="beaguMemberFixPopupAsk" href="index.html">볼리에게 물어보기</a>\n'
  + '  </div>\n'
  + '  <div class="beagu-fix-popup-dismiss">\n'
  + '    <button id="beaguMemberFixPopupDismissDay" type="button">오늘 하루 닫기</button>\n'
  + '    <button id="beaguMemberFixPopupClose" type="button">닫기</button>\n'
  + '  </div>\n'
  + '</dialog>\n<script defer src="js/beagu-member-fix-popup-v1.js?v=20261225-v20205"></script>\n';
check('dialog exact occurs once in home', home.split(exactDialog).length === 2);
check('helper contains exact dialog (escaped newlines)', helper.includes(exactDialog.replace(/\n/g, '\\n')));
check('helper old popup wording gone', !helper.includes('대략적인 날짜를 알려 주세요') && !helper.includes('회원증 메뉴에서 회원증을 만들고') && !helper.includes('beaguMemberFixPopupAsk" href="school-qa.html"'));

// ── 2. methodology.html 문구 통일 (백로그 62) ───────────────────────────────
const unified = '같은 기준으로 정렬·비교할 수 있지만, 그 순위를 학교나 교직원 전체의 좋고 나쁨으로 확대 해석하지 마세요.';
check('methodology old "줄 세우지 마세요" gone', !meth.includes('줄 세우지 마세요'));
check('methodology 6절 heading unified', meth.includes('<li><strong>' + unified + '</strong> 백분위는 그해 조사값의 상대 위치예요.</li>'));
check('methodology bottom aside unified', meth.includes(unified + '</p></aside>'));
check('methodology unified phrase appears 3 times', meth.split(unified).length - 1 === 3);
check('methodology section 5 keeps lock vs unpublished terms', meth.includes('🔒 잠금은 위 네 가지와 달라요') && meth.includes('<td>미공개</td>'));

// ── 3. statistics.html · statistics-compare.js (백로그 62) ──────────────────
check('stats compare script rev bumped', stats.includes('<script src="js/statistics-compare.js?v=20261228-v202233b"></script>'));
check('stats old compare rev gone', !stats.includes('statistics-compare.js?v=20261223-menu-unify-r2'));
check('stats ai level locked label', stats.includes('<small id="compareAiLevel">🔒 Lv.2부터</small>'));
check('stats legend distinguishes 미공개 vs lock', stats.includes('「미공개」로') && stats.includes('「🔒 Lv.1부터」·「🔒 Lv.2부터」'));
check('stats no "상세 인증 후 열람"', !stats.includes('상세 인증 후 열람'));

check('compare old "상세 인증 후 열람" gone', !cmp.includes('상세 인증 후 열람'));
check('compare 2026 question rows -> 미공개', cmp.includes("if(year===2026) return make('span','미공개','compare-unavailable');"));
check('compare level lock -> 🔒 Lv.1부터', cmp.includes("'🔒 Lv.1부터'"));
check('compare level lock -> 🔒 Lv.2부터', cmp.includes("'🔒 Lv.2부터'"));
check('compare legacy LV lock labels gone', !cmp.includes("'🔒 LV.1'") && !cmp.includes("'🔒 LV.2'"));
check('compare AI locked label -> Lv.2부터', cmp.includes("$('compareAiLevel').textContent=allowed?'LV.2':'🔒 Lv.2부터';"));
check('compare still shows 승인된 값 없음 when logged in without value', cmp.includes("'승인된 값 없음'"));
check('compare never widens visibility: approved 2026 values still rendered from approved data only', cmp.includes("if(approved?.items?.[year]?.[item.id]!==undefined)"));

// ── 4. renderTable 실행 검증 (가짜 DOM) ────────────────────────────────────
function fakeNode(tag) {
  const node = {
    nodeType: 1, tagName: String(tag).toUpperCase(), children: [], dataset: {}, style: {}, attrs: {},
    className: '', _text: '', hidden: false, disabled: false, value: '', type: '',
    classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
    append(...kids) { for (const k of kids) this.children.push(k); },
    appendChild(k) { this.children.push(k); return k; },
    replaceChildren(...kids) { this.children = kids.slice(); },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener() {}, removeEventListener() {}, focus() {}, select() {},
    querySelector() { return null; }, querySelectorAll() { return []; }, closest() { return null; },
    getBoundingClientRect() { return { top: 0, bottom: 0, height: 0, width: 0, left: 0 }; }
  };
  Object.defineProperty(node, 'textContent', {
    get() { return node._text; },
    set(v) { node._text = String(v); node.children = []; }
  });
  return node;
}
function nodeText(n) {
  if (!n) return '';
  if (n.children && n.children.length) return n.children.map(nodeText).join('');
  return n.textContent || '';
}
function sliceBetween(src, from, to) {
  const a = src.indexOf(from), b = src.indexOf(to, a + 1);
  assert.ok(a >= 0 && b > a, 'slice ' + from + ' .. ' + to);
  return src.slice(a, b);
}
const makeSrc = sliceBetween(cmp, '  function make(tag', '  function currentYear()');
const percentileSrc = sliceBetween(cmp, '  function percentile(', '  function createHeader()');
const tableSrc = sliceBetween(cmp, '  function createHeader()', '  const stickyHeader=');
const factSrc = sliceBetween(cmp, '  const basicFactLabels=[', '  // Consistent circled option indexes');
const choiceSrc = sliceBetween(cmp, '  function circledChoiceIndex(', '  // Lv.2 only: copy the already rendered');
const renderSrc = sliceBetween(cmp, '  function renderTable()', '  async function loadPublicQuestions()');

const nodesById = new Map();
const tableEl = fakeNode('table');
const elements = { panel: fakeNode('div'), results: fakeNode('section'), empty: fakeNode('div'), table: tableEl };
const state = {
  directory: new Map([['1111111', { school_id: '1111111', school_name: '가람초등학교', sido_standard: '서울', support_office: '강남교육지원청' }]]),
  schools: [], snapshot: new Map(), snapshotReady: false, ready: true, restored: false,
  selected: [{ id: '1111111', year: 2025 }, { id: '1111111', year: 2026 }],
  questionCatalog: { years: {
    2025: { items: [{ id: 'Q01', label: '업무', group: '복무·업무' }, { id: 'Q02', label: '회식', group: '복무·업무' }] },
    2026: { items: [{ id: 'Q01', label: '친목·체육·회식 불참이 받아들여지는가', group: '수직성·조직의 선택권' }, { id: 'Q02', label: '연가·조퇴 시 관리자 대면보고', group: '수직성·조직의 선택권' }] }
  } },
  public2026: new Map(), public2026Checked: new Set(), public2026Loading: new Set(), public2026Error: new Set(),
  approvedBySchool: new Map(), approvedLoading: new Set(), sessionToken: '', authLevel: 0, authProvisional: false, authEpoch: 0
};
const ctx = {
  state, elements,
  $: (id) => (id === 'compareSectionJumps' ? null : nodesById.get(id) || null),
  stickyHeader: { root: null }, updateCompareAi() {}, ensureStickyHeader() {}, refreshStickyHeader() {},
  document: { createElement: (tag) => fakeNode(tag) },
  window: { BeaguSchoolSearchCard: { formatHousingPrice: (v) => String(v) } }
};
vm.runInNewContext(makeSrc + percentileSrc + tableSrc + factSrc + choiceSrc + renderSrc + '\nthis.__renderTable=renderTable;', ctx);
const renderTable = ctx.__renderTable;

function rows() {
  const out = [];
  let group = '';
  for (const tr of tableEl.children[1].children) {
    if (tr.children.length === 1) { group = nodeText(tr.children[0]).trim(); continue; }
    out.push({ group, label: nodeText(tr.children[0]).trim(), cells: tr.children.slice(1).map(nodeText) });
  }
  return out;
}
const cellOf = (groupPart, labelPrefix, col) => {
  const r = rows().find((x) => x.group.includes(groupPart) && x.label.startsWith(labelPrefix));
  assert.ok(r, 'row ' + groupPart + ' / ' + labelPrefix);
  return r.cells[col];
};

// Lv.0 (비로그인): 2026 문항은 미공개, 2025 문항·기본사항은 Lv.1부터, 공시가격은 Lv.2부터
renderTable();
check('Lv.0 2026 Q01 -> 미공개', cellOf('2026년', 'Q01 ·', 1) === '미공개');
check('Lv.0 2026 Q02 -> 미공개', cellOf('2026년', 'Q02 ·', 1) === '미공개');
check('Lv.0 2025 Q01 -> 🔒 Lv.1부터', cellOf('2025년', 'Q01 ·', 0) === '🔒 Lv.1부터');
check('Lv.0 other-year column -> —', cellOf('2026년', 'Q01 ·', 0) === '—' && cellOf('2025년', 'Q01 ·', 1) === '—');
check('Lv.0 기본사항 학생수 -> 🔒 Lv.1부터', cellOf('기본사항', '학생수', 0) === '🔒 Lv.1부터' && cellOf('기본사항', '학생수', 1) === '🔒 Lv.1부터');
const housing0 = cellOf('기본사항', '공동주택 평균 공시가격', 0);
check('Lv.0 공시가격 -> masked + 🔒 Lv.2부터', housing0 === '₩ •••,•••,•••🔒 Lv.2부터');

// Lv.1 로그인 + 승인값 로드: 2026 문항은 여전히 미공개, 없는 2025 문항은 승인된 값 없음
state.sessionToken = 'tok'; state.authLevel = 1;
state.approvedBySchool.set('1111111', {
  items: { 2023: {}, 2024: {}, 2025: { Q01: '값 A' }, 2026: {} },
  summaries: { 2023: [], 2024: [], 2025: [], 2026: [] },
  basicFacts: { 2024: {}, 2025: {} }
});
renderTable();
check('Lv.1 2026 Q01 still 미공개 (not 승인된 값 없음)', cellOf('2026년', 'Q01 ·', 1) === '미공개');
check('Lv.1 2025 Q01 shows approved value', cellOf('2025년', 'Q01 ·', 0) === '값 A');
check('Lv.1 2025 Q02 missing -> 승인된 값 없음', cellOf('2025년', 'Q02 ·', 0) === '승인된 값 없음');
check('Lv.1 공시가격 still 🔒 Lv.2부터', cellOf('기본사항', '공동주택 평균 공시가격', 0) === '₩ •••,•••,•••🔒 Lv.2부터');

// Lv.2: 기본사항·공시가격 잠금 해제
state.authLevel = 2;
state.approvedBySchool.set('1111111', {
  items: { 2023: {}, 2024: {}, 2025: { Q01: '값 A' }, 2026: {} },
  summaries: { 2023: [], 2024: [], 2025: [], 2026: [] },
  basicFacts: { 2024: { students: { value: '100', referenceYear: 2024 }, district_housing_price_mean: { value: '123456789', referenceYear: 2024 } }, 2025: {} }
});
renderTable();
check('Lv.2 기본사항 학생수 shows value', cellOf('기본사항', '학생수', 0) === '1002024년 기준');
check('Lv.2 공시가격 unlocked', cellOf('기본사항', '공동주택 평균 공시가격', 0) === '1234567892024년 기준');
check('Lv.2 2026 Q01 still 미공개', cellOf('2026년', 'Q01 ·', 1) === '미공개');

console.log(`PASS: v202228g popup wording unified / compare lock-vs-unpublished labels / methodology wording (${passed} checks)`);
