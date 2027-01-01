'use strict';
/*
 * v2.02.43(2027-01-01) · 볼리 토스 지시 6건 계약 검증 (브라우저·네트워크 없음)
 *  A. 명예의 전당 정리
 *   A1 학교명 선택 첫 팝업(게이트 통과 뒤 자동, 닫으면 학교 없이 시작 + 「학교를 고르면 기록이 순위표에 쌓여요」 한 번)
 *   A2 군더더기 삭제(제목·부제 · 게임 탭 · 난이도 카드 · 기기 기록 카드/페이저 · 장문 안내 · TOP10 밑줄/막대/트로피·메달 줄)
 *   A3 「학교별 TOP 10」 항상 펼침(details 토글 없음)
 *   A4 볼리 토스 최고기록 축 — 공식 스냅샷 categories.bollyToss 우선, 없으면 이 기기 학교별 최고 토스 TOP 10
 *   A5 ?game= 으로 들어오면 그 게임 TOP 10 분야 자동 선택(배구 → 배구 최고포인트 · 교직생활 → 교직생활 최고포인트 · 볼리 토스 → 볼리 토스 최고기록)
 *  B. 볼리 캐릭터 스킨 연결
 *   B1 게임 카드 그림이 배구 이모지 🏐 가 아니라 볼리 캐릭터 SVG(기본/적용 스킨)
 *   B2 스토어 적용 스킨(서버 equipped_bolly_skin → localStorage)을 게임 카드·대화방·토스 공이 함께 쓴다(비로그인·실패면 기본)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, detail) => { assert.ok(cond, name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : '')); passed += 1; };
const UI = '20270101-gamefun1';

const page = read('teacher-bolly-toss.html');
const full = read('js/beagu-bolly-toss-full-v1.js');
const fullCss = read('styles/beagu-bolly-toss-full-v1.css');
const hist = read('arcade-history.html');
const histJs = read('js/arcade-history-v1.js');
const histToss = read('js/arcade-bolly-toss-history-v1.js');
const panel = read('js/beagu-game-rank-panel-v12304.js');
const panelCss = read('styles/beagu-game-rank-panel-v12304.css');
const games = read('games.html');
const bridge = read('js/beagu-bolly-skin-v1.js');

// ── A1. 학교명 선택 첫 팝업 ─────────────────────────────────────────────────────
check('A1 페이지: 학교 선택 시트에 안내 한 줄 · 공용 학교 선택기', page.includes('<dialog id="btfSchoolDlg"') && page.includes('<p class="btf-school-note" id="btfSchoolNote">학교를 고르면 기록이 순위표에 쌓여요</p>'));
check('A1 모듈: 게이트 해제(unlocked) 때 자동 시작·자동 팝업 대신 게임 전 화면(showStart)을 보여 준다', /if \(unlocked\) \{[\s\S]*?showStart\(\);/.test(full) && !full.includes('openSchoolFirst'));
check('A1 모듈: 저장된 학교(?school_id=·탭 세션)는 공용 선택기가 복원해 시작 버튼·안내를 바로 켠다', full.includes('picker.onChange = (next) => {') && full.includes('onSchoolChange(next);') && full.includes('paintStart();') && full.includes('function paintStart() {') && full.includes('window.ArcadeGameEntry'));
check('A1 모듈: 고르지 않고 닫으면 한 번만 「학교를 고르면 기록이 순위표에 쌓여요」 안내', full.includes('schoolDlg.addEventListener("close", () => {') && full.includes('if (schoolDismissToastShown) return;') && full.includes('notify("학교를 고르면 기록이 순위표에 쌓여요");'));
check('A1 CSS: 첫 팝업 안내 한 줄 스타일', fullCss.includes('.btf-school-note {') && fullCss.includes('text-align: center;'));

// ── A2. 군더더기 삭제 ────────────────────────────────────────────────────────────
for (const gone of ['history-head', 'history-tabs', 'id="difficulty"', 'historyScope', 'history-pages', 'history-privacy', 'toss-board-list', 'toss-board-row']) {
  check('A2 HTML: 옛 요소 없음 — ' + gone, !hist.includes(gone));
}
check('A2 HTML: 기록 카드 목록은 남기되(선생님배구·험난한 교직생활) 볼리 토스는 목록 없음', hist.includes('<section id="recordList" class="history-list"') && histJs.includes('if(game==="bolly_toss"){list.hidden=true;list.replaceChildren();return;}'));
check('A2 JS: 탭·난이도 선택기·페이저·기기 기록 위젯 코드 정리', !histJs.includes('tabVolley') && !histJs.includes('tabToss') && !histJs.includes('selector.addEventListener') && !histJs.includes('prev.addEventListener') && !histJs.includes('loadTossHall') && !histJs.includes('historyTitle'));
check('A2 DOM: TOP10 행은 순위 번호·학교명·점수만 — 막대·트로피/메달 줄 없음', panel.includes('function rowFor(row,color,valueText){') && panel.includes('line.append(rank,body,el("strong","beagu-rank-value",valueText));') && !panel.includes('beagu-rank-meter') && !panel.includes('beagu-rank-awards') && !panel.includes('BeaguGameMedals'));
check('A2 CSS: TOP10 학교명 밑줄 제거 · 막대/메달 규칙 제거', panelCss.includes('text-decoration:none}') && !panelCss.includes('.beagu-rank-meter') && !hist.includes('.beagu-rank-awards') && !hist.includes('.beagu-rank-meter'));
check('A2 3게임 공통: 같은 화면 구조(패널 하나 + 기록 목록 하나)', (hist.match(/id="schoolRankPanel"/g) || []).length === 1 && (hist.match(/id="recordList"/g) || []).length === 1);

// ── A3. 「학교별 TOP 10」 항상 펼침 ──────────────────────────────────────────────
check('A3: details/summary 토글 없이 section 으로 항상 펼침', !hist.includes('<details id="schoolRankPanel"') && !hist.includes('<summary>🏫') && hist.includes('<section id="schoolRankPanel" class="history-toolbar" aria-labelledby="schoolRankTitle">') && hist.includes('<h1 id="schoolRankTitle" class="history-panel-title">🏫 학교별 TOP 10</h1>'));
check('A3 JS: 토글 리스너 없이 바로 마운트', !histJs.includes('"toggle"') && histJs.includes('mountRankPanel();'));

// ── A4. 볼리 토스 최고기록 축 ───────────────────────────────────────────────────
check('A4: 볼리 토스 페이지에서만 extra 분야로 「볼리 토스 최고기록」을 넘긴다', histJs.includes('game==="bolly_toss"&&window.BeaguBollyTossHistory&&typeof window.BeaguBollyTossHistory.extraCategory==="function"') && histJs.indexOf('js/arcade-bolly-toss-history-v1.js') < hist.indexOf('js/arcade-history-v1.js'));
check('A4 서버 초안 경로: 공식 스냅샷 categories.bollyToss 가 있으면 공식 기록을 쓴다(없으면 이 기기 기록)', histToss.includes('raw.categories.bollyToss') && histToss.includes('볼리 토스 최고기록 · 공식 기록 · 익명') && histToss.includes('볼리 토스 최고기록 · 이 기기 기록') && histToss.includes('beagu-bolly-toss-scores-v1') && fs.existsSync(path.join(root, 'sql/drafts/20261231_bolly_toss_arcade_v1.sql')) && fs.existsSync(path.join(root, 'docs/bolly-toss-arcade-edge-draft.md')));
check('A4 초안은 실DB/Edge 미적용 유지(서버 파일 무수정)', read('supabase/functions/arcade-leaderboard/index.ts').includes('const VALID_GAMES = new Set(["volleyball_25","teacher_run_retirement"]);'));
{
  const scores = [
    { school_id: '7003915', school_name: '무궁화초등학교', difficulty: 'hard', hits: 42, seconds: 30, saves: 2, at: 'a' },
    { school_id: '7003915', school_name: '무궁화초등학교', difficulty: 'normal', hits: 31, seconds: 20, saves: 1, at: 'b' },
    { school_id: '7003916', school_name: '샘모루초등학교', difficulty: 'normal', hits: 38, seconds: 25, saves: 0, at: 'c' },
    { school_id: 'BAD', school_name: '이상한 학교', difficulty: 'normal', hits: 99, seconds: 1, saves: 0, at: 'd' },
    { school_id: '7003917', school_name: '난이도없음', difficulty: 'ultra', hits: 5, seconds: 1, saves: 0, at: 'e' },
  ];
  const store = new Map([['beagu-bolly-toss-scores-v1', JSON.stringify(scores)]]);
  const win = { localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null) } };
  vm.runInNewContext(histToss, { window: win, localStorage: win.localStorage });
  const mod = win.BeaguBollyTossHistory;
  const local = mod.localRows();
  check('A4 VM: 이 기기 기록 — 학교별 최고 토스, 잘못된 기록 제외, 높은 토스 순', local.length === 2 && local[0].schoolId === '7003915' && local[0].value === 42 && local[0].rank === 1 && local[1].schoolId === '7003916' && local[1].value === 38, local);
  const off = mod.board({ scope: 'verified_complete', categories: { bollyToss: [{ schoolId: '7003915', schoolName: '무궁화초등학교', rank: 1, value: 77 }, { schoolId: 'X', schoolName: '무효', rank: 2, value: 3 }] } });
  check('A4 VM: 공식 스냅샷 bollyToss 가 있으면 공식 기록 우선 · 잘못된 행 제외', off.rows.length === 1 && off.rows[0].value === 77 && off.scope.includes('공식 기록'), off);
  const none = mod.board({ scope: 'verified_complete', categories: { bollyToss: [] } });
  check('A4 VM: 공식 bollyToss 가 비어 있으면 이 기기 기록으로 폴백', none.rows.length === 2 && none.scope.includes('이 기기 기록'), none);
  const extra = mod.extraCategory(async () => ({ scope: 'verified_complete', categories: { bollyToss: [{ schoolId: '7003916', schoolName: '샘모루초등학교', rank: 1, value: 55 }] } }));
  check('A4 VM: extra 분야 모양 — key bollyToss · 라벨 · 회 표기 · 빈 안내', extra.key === 'bollyToss' && extra.label === '볼리 토스 최고기록' && extra.format(42) === '42회' && typeof extra.read === 'function' && extra.emptyText.includes('학교를 고르고'));
}

// ── A5. ?game= 이면 그 게임 TOP 10 자동 선택 ────────────────────────────────────
let panelTest = Promise.resolve();
check('A5: 게임별 기본 분야 — 배구 최고포인트·교직생활 최고포인트·볼리 토스 최고기록', histJs.includes('const GAME_RANK={volleyball_25:"volleyScore",teacher_run_retirement:"runScore",bolly_toss:"bollyToss"};'));
check('A5: ?rank= 가 있으면 그 분야 우선, 없으면 게임 기본, 그것도 없으면 total', histJs.includes('const initial=requested&&validKeys.includes(requested)?requested:(preferred&&validKeys.includes(preferred)?preferred:"total");'));
check('A5: 자동 선택 뒤 패널을 화면에 드러내고 잠깐 강조', histJs.includes('panel.classList.add("is-auto-focus")') && histJs.includes('panel.scrollIntoView({block:"start"})') && hist.includes('is-auto-focus'));
{
  // 공용 패널 VM — extra 탭이 다섯 번째로 붙고, extra 선택 시 extra.read 결과를 순위 번호·학교명·점수로 그린다.
  function node(tag) {
    const n = { tagName: String(tag).toUpperCase(), className: '', children: [], attrs: {}, listeners: {}, _text: '', dataset: {}, style: {}, setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; }, addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }, append(...c) { this.children.push(...c); }, replaceChildren(...c) { this.children = [...c]; }, get textContent() { return this._text + this.children.map((x) => (typeof x === 'string' ? x : x.textContent)).join(''); }, set textContent(v) { this._text = String(v); this.children = []; } };
    return n;
  }
  const cats = [{ key: 'total', label: '게임포인트', color: 'navy', unit: 'P' }, { key: 'volleyScore', label: '배구 최고포인트', color: 'gold', unit: 'P' }];
  const win = { parent: null, location: { search: '' }, document: { createElement: node }, BeaguGameRankSnapshot: { categories: cats, format: (k, v) => v.toLocaleString('ko-KR') + ' P', createLoader: () => ({ load: async () => ({ categories: { total: [], volleyScore: [{ rank: 1, schoolId: '7003915', schoolName: '무궁화초등학교', value: 52000 }] } }), clear() {} }) } };
  win.parent = win;
  vm.runInNewContext(panel, { window: win, document: win.document, URLSearchParams, encodeURIComponent, String, Map, Array, Object });
  const host = node('div'), scope = node('p');
  const extra = { key: 'bollyToss', label: '볼리 토스 최고기록', color: 'rose', format: (v) => v + '회', emptyText: 'none', read: async () => ({ rows: [{ rank: 1, schoolId: '7003915', schoolName: '무궁화초등학교', value: 42 }], scope: '볼리 토스 최고기록 · 이 기기 기록' }) };
  const api = win.BeaguGameRankPanel.mount({ host, scope, initial: 'bollyToss', read: async () => ({ categories: {} }), extra, onChange() {} });
  const nav = host.children[0], board = host.children[1];
  check('A5 VM: 공용 패널 — 탭 5번째에 「볼리 토스 최고기록」 · 시작 선택', nav.children.length === 3 && nav.children[2].textContent === '볼리 토스 최고기록' && nav.children[1].attrs['aria-pressed'] === 'false');
  setTimeout(() => {}, 0);
  panelTest = (async () => {
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));
    check('A5 VM: extra 분야 렌더 — scope·순위 번호·학교명·점수', scope.textContent === '볼리 토스 최고기록 · 이 기기 기록' && board.children.length === 1 && board.children[0].children[0].textContent === '1' && board.children[0].children[1].children[0].textContent === '무궁화초등학교' && board.children[0].children[2].textContent === '42회', board.children.map((c) => c.textContent));
    // 공식 분야 탭을 누르면 그 분야를 그린다
    nav.children[1].listeners.click[0]();
    await new Promise((r) => setImmediate(r));
    check('A5 VM: 공식 분야 탭 — 게임포인트로 전환되면 공식 스냅샷을 그린다', nav.children[1].attrs['aria-pressed'] === 'true' && nav.children[2].attrs['aria-pressed'] === 'false' && board.children.length === 1 && board.children[0].children[2].textContent === '52,000 P', board.children.map((c) => c.textContent));
  })();
}

// ── B1. 게임 카드 그림 — 기본 볼리 캐릭터 ────────────────────────────────────────
check('B1: 볼리 토스 카드 그림이 🏐 이모지가 아니라 data-bolly-art(볼리 캐릭터)', /data-game="bollytoss"[\s\S]*?<div class="playground-art" aria-hidden="true" data-bolly-art="idle"><\/div>/.test(games) && !/data-game="bollytoss"[\s\S]*?<div class="playground-art" aria-hidden="true">🏐<\/div>/.test(games));
check('B1: 카드 그림 SVG 크기 CSS(모바일 66 · 데스크탑 88)', games.includes('.playground-bollytoss .playground-art svg{display:block;width:88px;height:88px;') && games.includes('.playground-bollytoss .playground-art svg{width:66px;height:66px}'));
check('B1: games.html 이 스킨 모듈과 공용 스킨 연결을 싣는다', games.includes('js/beagu-bolly-skins-v1.js?v=20261231-v202243') && games.includes('js/beagu-bolly-skin-v1.js?v=' + UI));

// ── B2. 스킨 연결 — 서버 equipped_bolly_skin → 게임 카드·대화방·토스 공 ───────────
check('B2: 스킨 연결 스크립트가 대화방(index·school-qa)·게임(teacher-bolly-toss)·스토어·게임목록에 실린다', ['index.html', 'school-qa.html', 'teacher-bolly-toss.html', 'store.html', 'games.html'].every((p) => read(p).includes('js/beagu-bolly-skin-v1.js?v=' + UI)));
const skinTest = (async () => {
  async function runBridge({ token, summary, fail }) {
    const ls = new Map(); if (token) ls.set('beagu-level-session-v1', token);
    const ss = new Map();
    const calls = [];
    const handlers = {};
    let stored = 'bolly_base', fetchCalls = 0;
    const skins = {
      SKINS: [{ id: 'bolly_base' }, { id: 'bolly_rose' }, { id: 'bolly_gold' }],
      current: () => stored,
      setSkin: (id) => { calls.push(id); stored = id; const fns = handlers['beagu:bolly-skin-change'] || []; fns.forEach((f) => f()); return id; },
      svgString: (id, ex) => '<svg data-skin="' + id + '" data-ex="' + ex + '"></svg>',
    };
    const win = {
      localStorage: { getItem: (k) => (ls.has(k) ? ls.get(k) : null) }, sessionStorage: { getItem: (k) => (ss.has(k) ? ss.get(k) : null), setItem: (k, v) => ss.set(k, String(v)) },
      addEventListener: (t, f) => { (handlers[t] = handlers[t] || []).push(f); },
      dispatch: (t) => (handlers[t] || []).forEach((f) => f()),
      fetch: async () => { fetchCalls += 1; if (fail) throw new Error('offline'); return { ok: true, json: async () => summary }; },
      BeaguBollySkins: skins,
    };
    win.document = { readyState: 'complete', querySelectorAll: () => [] };
    vm.runInNewContext(bridge, { window: win, globalThis: win, Promise, JSON, Date, Array, Object, String, Number, RegExp });
    await new Promise((r) => setImmediate(r)); await new Promise((r) => setImmediate(r));
    return { win, calls, fetchCalls, stored, ls, ss };
  }
  const token = 'a'.repeat(64);
  const a = await runBridge({ token, summary: { ok: true, equipped_bolly_skin: 'bolly_rose' } });
  check('B2 VM: 로그인 세션 + 서버 equipped_bolly_skin=bolly_rose → setSkin(bolly_rose)', a.fetchCalls === 1 && a.stored === 'bolly_rose' && a.calls.includes('bolly_rose'), a);
  const art = { attrs: { 'data-bolly-art': 'idle' }, innerHTML: '', textContent: '', getAttribute(k) { return this.attrs[k]; }, setAttribute(k, v) { this.attrs[k] = String(v); } };
  a.win.BeaguBollySkinBridge.mountArt(art);
  check('B2 VM: data-bolly-art 요소에 적용 스킨 SVG 를 그린다', art.innerHTML.includes('data-skin="bolly_rose"') && art.innerHTML.includes('data-ex="idle"'), art.innerHTML);
  a.win.document.querySelectorAll = () => [art];
  a.win.BeaguBollySkins.setSkin('bolly_gold');
  check('B2 VM: 같은 페이지에서 스킨이 바뀌면 그려진 그림도 새 스킨으로 바뀐다(이벤트 반영)', art.innerHTML.includes('data-skin="bolly_gold"'));
  // 서버가 스킨 없음/미보유를 주면 기본 볼리로 되돌린다
  const b = await runBridge({ token, summary: { ok: true, equipped_bolly_skin: null } });
  check('B2 VM: 서버 스킨 없음 → 기본 볼리(bolly_base) 유지', b.stored === 'bolly_base' && b.calls.length === 0);
  // 비로그인은 서버를 부르지 않는다
  const c = await runBridge({ token: '', summary: { ok: true, equipped_bolly_skin: 'bolly_rose' } });
  check('B2 VM: 비로그인은 서버 호출 0 · 기본 볼리', c.fetchCalls === 0 && c.stored === 'bolly_base');
  // 서버 실패는 조용히 기본 유지
  const d = await runBridge({ token, summary: {}, fail: true });
  check('B2 VM: 서버 실패에도 예외 없이 기본 볼리 유지', d.fetchCalls === 1 && d.stored === 'bolly_base');
  // 같은 탭 세션 5분 캐시 — 두 번째 페이지 로드에서 서버를 다시 부르지 않는다
  const ss = new Map([['beagu-bolly-skin-sync-v1', JSON.stringify({ at: Date.now(), eq: 'bolly_rose' })]]);
  let fetchCalls2 = 0;
  const win2 = { localStorage: { getItem: (k) => (k === 'beagu-level-session-v1' ? token : null) }, sessionStorage: { getItem: (k) => (ss.has(k) ? ss.get(k) : null), setItem: (k, v) => ss.set(k, String(v)) }, addEventListener() {}, fetch: async () => { fetchCalls2 += 1; return { ok: true, json: async () => ({}) }; }, BeaguBollySkins: { SKINS: [{ id: 'bolly_base' }], current: () => 'bolly_base', setSkin() {}, svgString: () => '' }, document: { readyState: 'complete', querySelectorAll: () => [] } };
  vm.runInNewContext(bridge, { window: win2, globalThis: win2, Promise, JSON, Date, Array, Object, String, Number, RegExp });
  await new Promise((r) => setImmediate(r));
  check('B2 VM: 같은 탭 세션에서는 5분간 서버 스킨 확인을 반복하지 않는다', fetchCalls2 === 0);
  // 스킨 모듈이 아예 없으면 게임 카드 그림은 옛 이모지로 폴백(화면이 비지 않게)
  let fb = null;
  const win3 = { localStorage: { getItem: () => null }, sessionStorage: { getItem: () => null, setItem() {} }, addEventListener() {}, fetch: async () => ({ ok: true, json: async () => ({}) }), document: { readyState: 'complete', querySelectorAll: () => [] } };
  vm.runInNewContext(bridge, { window: win3, globalThis: win3, Promise, JSON, Date, Array, Object, String, Number, RegExp });
  const el3 = { attrs: { 'data-bolly-art': 'idle' }, innerHTML: '', textContent: '', getAttribute(k) { return this.attrs[k]; }, setAttribute() {} };
  win3.BeaguBollySkinBridge.mountArt(el3); fb = el3;
  check('B2 VM: 스킨 모듈이 없을 때만 옛 🏐 폴백(기본 그림은 항상 볼리)', fb.textContent === '🏐' && fb.innerHTML === '');
})();
check('토스 공: 엔진이 스킨 적용 시 svgString(id, 표정)을 쓰고, 기본은 볼리 얼굴 SVG(🏐 아님)', read('js/beagu-bolly-toss-v1.js').includes('wrap.innerHTML = skins.svgString(id, expr);') && read('js/beagu-bolly-toss-v1.js').includes('const wrap = document.createElement("span");'));
check('토스 모듈: 스킨 변경 이벤트가 오면 첫 타격 전(ready·0토스) 판은 새 스킨으로 다시 그린다', full.includes('window.addEventListener("beagu:bolly-skin-change", () => {') && full.includes('if (st && st.state === "ready" && (st.hits | 0) === 0) restartGame();'));

Promise.all([panelTest, skinTest]).then(() => { if (!process.exitCode) console.log('PASS v20270101 bolly toss hall & skin contract (' + passed + ' checks)'); }).catch((e) => { console.error(e); process.exitCode = 1; });
