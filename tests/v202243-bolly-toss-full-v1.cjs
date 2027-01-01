'use strict';
/*
 * v2.02.43 로컬 배치 — 볼리 토스 풀세트(학교 선택 · 난이도 · 학교 순위표 · 트로피) 계약 검증 (브라우저·네트워크 없음)
 *  석담님 지시: 「플레이의 볼리토스 학교선택 만들고 난이도 만들어 학교순위표도 만들고 트로피도 만들고 다른 게임과 같이 구색을 맞춰」
 *  + 「설명을 반복하지마 / 최대한 텍스트를 없애 / 직관적으로 / 화면을 많이 확보해」
 *  1) teacher-bolly-toss.html — 한 줄 HUD(시간·토스·트로피·난이도·학교·↻) · 나머지 화면은 무대 · 시트(dialog) 4종
 *  2) 엔진 난이도 3단계(easy·normal·hard) — 중력·속도·바람·세이브 판정 폭이 실제로 다르고, 기본(classic)은 위젯 물리 그대로
 *  3) 풀세트 모듈 — 난이도 추천·저장 · 학교별 순위표(이 기기 기록 우선, 서버는 초안) · 트로피 9종
 *  4) 위젯 호환 — 엔진 키만 올리고 CSS·기본 마운트 계약은 그대로
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, detail) => { assert.ok(cond, name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : '')); passed += 1; };

const KEY = '20270101-gamefun1';
const UI_KEY = '20270101-gamefun1';
const ENTRY_KEY = '20270101-gameentry1';
const page = read('teacher-bolly-toss.html');
const engine = read('js/beagu-bolly-toss-v1.js');
const full = read('js/beagu-bolly-toss-full-v1.js');
const fullCss = read('styles/beagu-bolly-toss-full-v1.css');
const tossCss = read('styles/beagu-bolly-toss-v1.css');
const widget = read('js/beagu-bolly-widget-v1.js');
const indexHtml = read('index.html');
const schoolQa = read('school-qa.html');
const hist = read('arcade-history.html');
const histJs = read('js/arcade-history-v1.js');

// ── 1. 페이지 계약 ────────────────────────────────────────────────────────────
check('페이지: 풀세트 CSS·모듈 새 키 ' + ENTRY_KEY + ' · 엔진 키 ' + KEY + ' · 스킨 연결 스크립트', page.includes('styles/beagu-bolly-toss-full-v1.css?v=' + ENTRY_KEY) && page.includes('js/beagu-bolly-toss-full-v1.js?v=' + ENTRY_KEY) && page.includes('js/beagu-bolly-toss-v1.js?v=' + KEY) && page.includes('js/beagu-bolly-skin-v1.js?v=' + UI_KEY) && page.includes('styles/beagu-bolly-toss-v1.css?v=20261228-v202231c'));
check('페이지: 학교 선택 첫 팝업 안내 한 줄', page.includes('<p class="btf-school-note" id="btfSchoolNote">학교를 고르면 기록이 순위표에 쌓여요</p>'));
check('페이지: 다른 게임과 같은 공용 학교 선택기·Lv.2 게이트', page.includes('styles/arcade-school-picker-v1.css?v=20261218-entry1') && page.includes('js/arcade-school-picker-v1.js?v=20261218-entry1') && page.includes('js/beagu-game-lv2-gate-v1.js?v=20261227-v202230d') && page.includes('<section id="btfSchoolPicker" aria-label="학교 선택"></section>'));
check('페이지: 한 줄 HUD — 시간·토스·🏆·난이도·🏫·↻', ['id="btfTime"', 'id="btfHits"', 'id="btfBest"', 'id="btfDiffBtn"', 'id="btfSchoolBtn"', 'id="btfSchoolName"', 'id="btfRestart"'].every((s) => page.includes(s)));
check('페이지: 시트 4종(학교·난이도·보관함·종료)', ['id="btfSchoolDlg"', 'id="btfDiffDlg"', 'id="btfHallDlg"', 'id="btfEndDlg"', 'id="btfTrophyGrid"', 'id="btfRankList"', 'id="btfEndScore"', 'id="btfAgain"', 'id="btfEndRank"'].every((s) => page.includes(s)));
check('페이지: 난이도 3단계 버튼 · 순위표 난이도 필터 · 보관함 탭 2개', ['data-btf-diff="easy"', 'data-btf-diff="normal"', 'data-btf-diff="hard"', 'data-btf-rank-filter=""', 'data-btf-rank-filter="easy"', 'data-btf-rank-filter="normal"', 'data-btf-rank-filter="hard"', 'data-btf-tab="trophy"', 'data-btf-tab="rank"'].every((s) => page.includes(s)));
check('페이지: 반복 설명·가짜 제목줄·하단 안내·큰 다시하기 버튼 없음', !page.includes('볼리가 생각하는 동안') && !page.includes('볼리를 쳐서 띄워 보세요') && !page.includes('10초를 넘기면') && !page.includes('bolly-toss-note') && !page.includes('bolly-toss-actions') && !page.includes('bolly-toss-hall') && !page.includes('toss-titlebar'));
check('페이지: 마크업 짝 — section/main/form/script/dialog/div 수 일치', (() => {
  const n = (re) => (page.match(re) || []).length;
  return n(/<section\b/g) === n(/<\/section>/g) && n(/<main\b/g) === n(/<\/main>/g) && n(/<form\b/g) === n(/<\/form>/g) && n(/<script\b/g) === n(/<\/script>/g) && n(/<dialog\b/g) === n(/<\/dialog>/g) && n(/<div\b/g) === n(/<\/div>/g);
})());
check('페이지: 게이트 잠금 블록 유지(Lv.2 · 인라인 회원번호 폼)', page.includes('id="teacher-bolly-toss-lv2-gate"') && page.includes('Lv.2 인증이 필요합니다') && page.includes('data-game-lv2-form') && page.includes('data-game-lv2-code') && page.includes('data-game-lv2-submit') && page.includes('data-game-lv2-message') && page.includes('<main id="teacher-bolly-toss-protected" class="bolly-toss-shell btf" hidden>'));
check('페이지: 사이트 머리글·내비·레벨 배지·공통 위젯 스크립트 유지', page.includes('<header class="beagu-unified-header">') && page.includes('<a href="games.html" aria-current="page">플레이</a>') && page.includes('id="beaguLevelState"') && page.includes('js/beagu-bolly-widget-v1.js?v=20270101-bollyfold1') && page.includes('js/visit-stats.js?v=20261220-owner1'));

// ── 2. CSS 계약 — 화면 확보·최소 텍스트 ─────────────────────────────────────────
check('CSS: 무대가 화면 전체(.btf 고정 · .btf-mount flex 1 · .toss-arena height 100%)', fullCss.includes('.btf {\n  position: fixed;') && fullCss.includes('.btf-mount {\n  flex: 1 1 auto;') && fullCss.includes('.btf-mount .toss-arena {\n  flex: 1 1 auto;\n  width: 100%;\n  max-width: none;\n  height: 100%;'));
check('CSS: 글로 쓴 껍데기 숨김(제목줄·말풍선·하단 HUD·바닥 글자)', fullCss.includes('.btf .toss-titlebar,\n.btf .toss-top,\n.btf .toss-bottom,\n.btf .toss-floor-label { display: none !important; }'));
check('CSS: 상단 한 줄(≤46px 시작) · 시트·트로피·순위표·종료·토스트·좁은 화면 규칙', fullCss.includes('min-height: 46px;') && fullCss.includes('.btf-dlg {') && fullCss.includes('.btf-trophy-grid {') && fullCss.includes('.btf-rank-row {') && fullCss.includes('.btf-end {') && fullCss.includes('.btf-toast {') && fullCss.includes('@media (max-width: 370px)'));
check('CSS: 공용 토스 CSS 는 손대지 않음(위젯·오버레이 그대로)', tossCss.includes('.toss-arena--overlay{--toss-overlay-top:0px;--toss-overlay-bottom:0px;') && tossCss.includes('.toss-arena--compact { --toss-ball: 80px;'));

// ── 3. 엔진 — 난이도 프리셋 ──────────────────────────────────────────────────
check('엔진: TOSS_DIFFICULTY classic·easy·normal·hard + resolveTossDifficulty 공개', engine.includes('const TOSS_DIFFICULTY = {') && engine.includes('function resolveTossDifficulty(value) {') && engine.includes('TOSS_DIFFICULTY, resolveTossDifficulty };'));
check('엔진: classic 은 기존 위젯 물리 그대로(430 · ×1 · 바람 0 · 0.28 · +4%×5 · 천장 0.45)', engine.includes('classic: { key: "classic", label: "", gravity: 430, speed: 1, wind: 0, windFreq: 0.55, saveRatio: TOSS_SAVE_RATIO, tempoStep: TOSS_TEMPO_STEP, tempoMaxSteps: TOSS_TEMPO_MAX_STEPS, ceiling: 0.45, riseScale: 1 }'));
check('엔진: 난이도별 물리 — easy(340·0.8·바람0·판정 0.36) normal(430·1·바람60·0.28) hard(530·1.18·바람140·0.22)', engine.includes('easy: { key: "easy", label: "쉬움", gravity: 340, speed: 0.8, wind: 0, windFreq: 0.5, saveRatio: 0.36,') && engine.includes('normal: { key: "normal", label: "보통", gravity: 430, speed: 1, wind: 60, windFreq: 0.55, saveRatio: 0.28,') && engine.includes('hard: { key: "hard", label: "어려움", gravity: 530, speed: 1.18, wind: 140, windFreq: 0.75, saveRatio: 0.22,'));
check('엔진: opts.difficulty · opts.autoRestart · opts.onLose 결과 전달', engine.includes('const diff = resolveTossDifficulty(opts.difficulty);') && engine.includes('const allowAutoRestart = opts.autoRestart !== false;') && engine.includes('if (!allowAutoRestart) return;') && engine.includes('opts.onLose(recordedResult);'));
check('엔진: getState 에 난이도·중력·속도·바람 추가', engine.includes('difficulty: diff.key, gravity: diff.gravity, speed: diff.speed, wind: Math.round(windNow),'));

// ── 4. VM 시뮬레이션 — 난이도가 실제 물리를 바꾸는가 ───────────────────────────
function makeNode(tag, clientH) {
  const node = {
    tagName: String(tag || 'div').toUpperCase(), children: [], attrs: {}, dataset: {}, style: {}, listeners: {}, _text: '', _className: '',
    offsetWidth: 0, offsetTop: 0, clientWidth: 0, clientHeight: clientH || 0, isConnected: true, parentNode: null,
  };
  const set = new Set();
  node.classList = {
    add: (...c) => { for (const x of c) set.add(x); },
    remove: (...c) => { for (const x of c) set.delete(x); },
    contains: (c) => set.has(c),
    toggle: (c, f) => { if (f === undefined) { if (set.has(c)) set.delete(c); else set.add(c); } else if (f) set.add(c); else set.delete(c); },
  };
  Object.defineProperty(node, 'className', { get: () => node._className, set: (v) => { node._className = String(v); set.clear(); String(v).split(/\s+/).filter(Boolean).forEach((x) => set.add(x)); } });
  Object.defineProperty(node, 'textContent', { get: () => node._text + node.children.map((x) => x.textContent || '').join(''), set: (v) => { node._text = String(v); node.children = []; } });
  node.setAttribute = (k, v) => { node.attrs[k] = String(v); };
  node.getAttribute = (k) => (Object.prototype.hasOwnProperty.call(node.attrs, k) ? node.attrs[k] : null);
  node.appendChild = (child) => { child.parentNode = node; node.children.push(child); return child; };
  node.append = (...nodes) => { for (const n of nodes) { if (n && typeof n === 'object') n.parentNode = node; node.children.push(n); } };
  node.removeChild = (child) => { node.children = node.children.filter((c) => c !== child); child.parentNode = null; };
  node.remove = () => { if (node.parentNode) node.parentNode.removeChild(node); };
  node.addEventListener = (type, fn) => { (node.listeners[type] ||= []).push(fn); };
  node.querySelector = () => null;
  return node;
}
const hasCls = (node, cls) => String(node.className || '').split(/\s+/).includes(cls) || node.classList.contains(cls);

function runEngine(options) {
  const created = [];
  const make = (tag) => { const n = makeNode(tag); created.push(n); return n; };
  const docStub = { createElement: make, createElementNS: (ns, tag) => make(tag), createTextNode: (t) => ({ textContent: String(t) }) };
  let now = 1000;
  let rafSeq = 0;
  const rafs = new Map();
  const storage = new Map([['beagu-level-session-v1', 'a'.repeat(64)]]);
  const winStub = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, matchMedia: () => ({ matches: false }), PointerEvent: function PointerEvent() {} };
  // 타이머는 직접 불 수 있게 모아 둔다(자동 재시작 확인용).
  const timers = new Map(); let timerSeq = 0;
  const fakeSetTimeout = (cb) => { timerSeq += 1; timers.set(timerSeq, cb); return timerSeq; };
  const fakeClearTimeout = (id) => { timers.delete(id); };
  const fireTimers = () => { const cbs = [...timers.values()]; timers.clear(); for (const cb of cbs) { try { cb(); } catch (_) {} } };
  const ctx = vm.createContext({
    window: winStub, document: docStub, console, setTimeout: fakeSetTimeout, clearTimeout: fakeClearTimeout,
    performance: { now: () => now },
    requestAnimationFrame: (cb) => { rafSeq += 1; rafs.set(rafSeq, cb); return rafSeq; },
    cancelAnimationFrame: (id) => { rafs.delete(id); },
    getComputedStyle: () => ({ getPropertyValue: (p) => (p === '--toss-ball' ? '88px' : '') }),
    localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) }),
    crypto: webcrypto,
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    Event: class Event { constructor(type) { this.type = type; } },
    Date,
  });
  vm.runInContext(engine, ctx, { filename: 'beagu-bolly-toss-v1.js' });
  const container = makeNode('div');
  const ctrl = winStub.BeaguBollyToss.mount(container, options || {});
  const ball = created.find((n) => hasCls(n, 'toss-ball'));
  const step = (ms) => { now += ms; const cbs = [...rafs.values()]; rafs.clear(); for (const cb of cbs) cb(now); };
  const click = () => (ball.listeners.click || []).forEach((fn) => fn({ pointerType: 'mouse', preventDefault() {} }));
  return { ctrl, step, click, storage, fireTimers };
}

{
  // 기본(classic) = 위젯이 쓰던 그대로
  const env = runEngine({});
  const s = env.ctrl.getState();
  check('VM: 옵션 없으면 classic — 중력 430 · 속도 1 · 바람 0 · 세이브 판정 25px(88px의 28%)', s.difficulty === 'classic' && s.gravity === 430 && s.speed === 1 && s.wind === 0 && s.saveZone === 25, s);
  env.ctrl.stop();
}
{
  // 가운데 떨어지는 볼리를 같은 자리에서 쳐서: 한 프레임 중력 증가량과 세이브 판정 폭 비교
  const measure = (difficulty) => {
    const env = runEngine({ difficulty });
    env.click();
    env.step(16); // 첫 프레임은 시계만 맞춘다(dt 0)
    const before = env.ctrl.getState();
    env.step(16);
    const after = env.ctrl.getState();
    let maxWind = 0;
    for (let i = 0; i < 90 && env.ctrl.getState().state === 'live'; i += 1) { env.step(16); maxWind = Math.max(maxWind, Math.abs(env.ctrl.getState().wind)); }
    const out = { gravity: before.gravity, speed: before.speed, saveZone: before.saveZone, dv: after.balls[0].vy - before.balls[0].vy, maxWind };
    env.ctrl.stop();
    return out;
  };
  const easy = measure('easy');
  const normal = measure('normal');
  const hard = measure('hard');
  check('VM: 중력이 실제로 다르다 — easy < normal < hard, 한 프레임 vy 증가량도 easy < hard', easy.gravity < normal.gravity && normal.gravity < hard.gravity && easy.dv < normal.dv && normal.dv < hard.dv, { easy, normal, hard });
  check('VM: 세이브 판정 폭 easy > normal > hard', easy.saveZone > normal.saveZone && normal.saveZone > hard.saveZone, { easy: easy.saveZone, normal: normal.saveZone, hard: hard.saveZone });
  check('VM: 바람 — easy 0 · normal·hard 는 좌우로 흔들린다(hard > normal)', easy.maxWind === 0 && normal.maxWind > 0 && hard.maxWind > normal.maxWind, { easy: easy.maxWind, normal: normal.maxWind, hard: hard.maxWind });
}
{
  // 한 판 종료 → autoRestart:false 면 멈춰서 종료 화면을 기다리고 onLose 로 결과를 넘긴다
  let lost = null;
  const env = runEngine({ difficulty: 'normal', autoRestart: false, onLose: (r) => { lost = r; } });
  env.click();
  for (let i = 0; i < 600 && env.ctrl.getState().state !== 'lost'; i += 1) env.step(16);
  const st = env.ctrl.getState();
  check('VM: 바닥에 닿으면 lost · onLose 결과(명예의 전당 결과 포함)', st.state === 'lost' && st.hits === 1 && lost && lost.best === 1 && Array.isArray(lost.hall), { lost });
  env.fireTimers();
  check('VM: autoRestart:false — 타이머가 지나도 lost 그대로(자동 재시작 없음)', env.ctrl.getState().state === 'lost');
  env.ctrl.stop();
}
{
  // 기본(위젯)은 자동 재시작 그대로 — 회귀 방지
  const env = runEngine({});
  env.click();
  for (let i = 0; i < 600 && env.ctrl.getState().state !== 'lost'; i += 1) env.step(16);
  check('VM: 자동 재시작 전에는 lost', env.ctrl.getState().state === 'lost');
  env.fireTimers();
  check('VM: 옵션을 주지 않으면(위젯) 실패 뒤 자동 재시작 그대로', env.ctrl.getState().state !== 'lost');
  env.ctrl.stop();
}

// ── 5. 풀세트 모듈 — VM(가짜 DOM 없이 함수만) ────────────────────────────────────
function loadModule(storage) {
  const win = {};
  const doc = { getElementById: () => null, addEventListener() {} };
  const ctx = vm.createContext({
    window: win, document: doc, console, setTimeout, clearTimeout, Date,
    localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
    fetch: async () => { throw new Error('offline'); },
  });
  ctx.window = ctx;
  vm.runInContext(full, ctx, { filename: 'beagu-bolly-toss-full-v1.js' });
  return ctx.BeaguBollyTossFull;
}
{
  const store = new Map();
  const mod = loadModule(store);
  check('모듈: 트로피 9종 — 첫 토스·동·은·금·전설(20/40/70/100) + 세이브왕·10초·불꽃(어려움 30)·우리 학교 1위', mod.TROPHIES.length === 9 && ['first', 'bronze', 'silver', 'gold', 'legend', 'save5', 'stay10', 'hard30', 'school1'].every((id) => mod.TROPHIES.some((t) => t.id === id)));
  check('모듈: 난이도 3단계(쉬움·보통·어려움)', mod.DIFFS.length === 3 && mod.DIFFS.map((d) => d.label).join(',') === '쉬움,보통,어려움');
  const a = mod.awardTrophies({ hits: 20, seconds: 10, saves: 5, difficulty: 'hard', schoolRank: 1 });
  check('모듈: 조건 달성 트로피 동시 획득(첫 토스·동메달·세이브왕·10초·우리 학교 1위)', a.length === 5 && ['first', 'bronze', 'save5', 'stay10', 'school1'].every((id) => a.some((t) => t.id === id)), a.map((t) => t.id));
  check('모듈: 이미 받은 트로피는 다시 주지 않는다', mod.awardTrophies({ hits: 20, seconds: 10, saves: 5, difficulty: 'hard', schoolRank: 1 }).length === 0);
  check('모듈: 불꽃 토스는 어려움 30토스에만', mod.awardTrophies({ hits: 30, seconds: 2, saves: 0, difficulty: 'normal', schoolRank: 0 }).length === 0 && mod.awardTrophies({ hits: 30, seconds: 2, saves: 0, difficulty: 'hard', schoolRank: 0 }).some((t) => t.id === 'hard30'));
  check('모듈: 저장 키 — 난이도·점수·트로피·힌트', mod.KEYS.difficulty === 'beagu-bolly-toss-difficulty-v1' && mod.KEYS.scores === 'beagu-bolly-toss-scores-v1' && mod.KEYS.trophies === 'beagu-bolly-toss-trophies-v1' && mod.KEYS.hint === 'beagu-bolly-toss-hint-v1');
  store.set('beagu-bolly-toss-scores-v1', JSON.stringify([
    { school_id: '7003915', school_name: '검증초등학교', difficulty: 'normal', hits: 12, seconds: 8, saves: 1, at: '2026-12-31T10:00:00Z' },
    { school_id: '7003915', school_name: '검증초등학교', difficulty: 'normal', hits: 30, seconds: 20, saves: 2, at: '2026-12-31T11:00:00Z' },
    { school_id: '7003916', school_name: '한결초등학교', difficulty: 'hard', hits: 20, seconds: 10, saves: 0, at: '2026-12-31T12:00:00Z' },
    { school_id: 'BAD', school_name: '이상한 학교', difficulty: 'normal', hits: 99, seconds: 1, saves: 0, at: 'x' },
    { school_id: '7003917', school_name: '난이도없음', difficulty: 'ultra', hits: 5, seconds: 1, saves: 0, at: 'x' }
  ]));
  const all = mod.schoolBoard('');
  check('모듈: 학교 순위표 — 학교별 최고 토스·판 수, 잘못된 기록 제외, 높은 토스 순', all.length === 2 && all[0].school_id === '7003915' && all[0].best === 30 && all[0].plays === 2 && all[1].best === 20 && all[1].plays === 1, all);
  const hard = mod.schoolBoard('hard');
  check('모듈: 난이도 필터(어려움) — 그 난이도 기록만', hard.length === 1 && hard[0].school_id === '7003916' && hard[0].difficulty === 'hard');
}

check('모듈: 학교 난이도(조사 자료 EASY~EXTREME) → 3단계 추천', full.includes('const SCHOOL_TIER_TO_DIFF = { easy: "easy", normal: "normal", hard: "hard", very_hard: "hard", extreme: "hard" };') && full.includes('const suggested = SCHOOL_TIER_TO_DIFF[school.difficulty] || "normal";'));
check('모듈: 공용 학교 선택기 ArcadeSchoolPicker 를 시트 안에 쓴다(?school_id=·저장은 선택기가 담당)', full.includes('new window.ArcadeSchoolPicker("#btfSchoolPicker")') && full.includes('picker.onChange = (next) => {') && full.includes('window.addEventListener("load", () => { ensurePicker(); syncTop(); });'));
check('모듈: 서버는 초안 — school_rank_snapshot 의 categories.bollyToss 로 지원 여부만 확인(모르는 서버엔 400 요청 없음)', full.includes('async function serverSupportsBollyToss() {') && full.includes('data.categories.bollyToss') && full.includes('if (remoteReady)') === false && full.includes('if (!remoteReady || !school || !/^[A-Z0-9]{7}$/.test(String(school.school_id || ""))) return false;'));
check('모듈: 한 판 종료 → 점수 저장 · 트로피 토스트 · 종료 화면 · 서버 제출은 지원할 때만', full.includes('function handleLose() {') && full.includes('recordScore({ school_id: school.school_id, school_name: school.school_name, difficulty, hits, seconds, saves, at });') && full.includes('const fresh = awardTrophies({ hits, seconds, saves, difficulty, schoolRank });') && full.includes('void submitRemote(school, difficulty, { hits, seconds, saves });') && full.includes('showEnd({ hits, isRecord, isFirst, fresh, bestCombo, perfects, prevHits });'));
check('모듈: 게이트 이벤트 — unlocked 일 때만 시작, 아니면 정지', full.includes('window.addEventListener("beagu:bolly-toss-gate", (event) => {') && full.includes('const unlocked = !!(event && event.detail && event.detail.unlocked);') && full.includes('if (unlocked) {') && full.includes('} else {') && full.includes('stop();'));
check('모듈: 게임 전 화면 — 인라인 학교 선택기 → 「▶ 이 학교로 시작」·「🏫 학교 없이 연습하기」, 자동 첫 팝업 없음', full.includes('function showStart() {') && full.includes('function beginFromStart(withSchool) {') && full.includes('function paintStart() {') && full.includes('window.ArcadeGameEntry') && full.includes('function movePickerTo(target) {') && !full.includes('openSchoolFirst') && page.includes('id="btfStart"') && page.includes('<section id="btfSchoolPicker" aria-label="학교 선택"></section>') && page.includes('id="btfStartBtn"') && page.includes('id="btfStartPractice"') && page.includes('id="btfStartDetail"'));
check('페이지: 게임 전 화면과 게임 화면 분리(#btfGame) · 시작 안내 한 줄', page.includes('<div id="btfGame" class="btf-game" hidden>') && page.includes('떨어지는 볼리를 쳐서 계속 띄워요.') && page.includes('게임 난이도는 고른 학교가 정합니다.'));
check('모듈: 학교를 고르지 않고 닫으면 「학교를 고르면 기록이 순위표에 쌓여요」 한 번 안내 · 고르면 바로 시작 흐름', full.includes('schoolDlg.addEventListener("close", () => {') && full.includes('notify("학교를 고르면 기록이 순위표에 쌓여요");') && full.includes('schoolDismissToastShown = true;'));
check('모듈: 스킨이 바뀌면 첫 타격 전인 판은 새 스킨 볼리로 다시 그린다', full.includes('window.addEventListener("beagu:bolly-skin-change", () => {') && full.includes('st.state === "ready" && (st.hits | 0) === 0) restartGame();'));

// ── 6. 명예의 전당(arcade-history) — 학교별 TOP 10 상시 펼침·?game= 자동 선택·볼리 토스 축 ────────────────
check('arcade-history: 군더더기 삭제 — 제목/부제·게임 탭·난이도 카드·페이저·장문 안내 없음', !hist.includes('history-head') && !hist.includes('history-tabs') && !hist.includes('id="difficulty"') && !hist.includes('history-pages') && !hist.includes('history-privacy'));
check('arcade-history: 학교별 TOP 10 은 details 접기 없이 항상 펼침(section) · 스크립트 새 키 ' + UI_KEY, hist.includes('<section id="schoolRankPanel" class="history-toolbar" aria-labelledby="schoolRankTitle">') && hist.includes('🏫 학교별 TOP 10') && !hist.includes('<details id="schoolRankPanel"') && hist.includes('js/beagu-game-rank-panel-v12304.js?v=' + UI_KEY) && hist.includes('js/arcade-history-v1.js?v=' + UI_KEY) && hist.includes('js/arcade-bolly-toss-history-v1.js?v=' + UI_KEY));
check('arcade-history: 볼리 토스 축 스크립트가 기록 스크립트보다 먼저 온다', hist.indexOf('js/arcade-bolly-toss-history-v1.js') < hist.indexOf('js/arcade-history-v1.js'));
check('arcade-history-v1: ?game= 으로 그 게임 TOP 10 분야 자동 선택(배구→volleyScore · 교직→runScore · 볼리 토스→bollyToss)', histJs.includes('const GAME_RANK={volleyball_25:"volleyScore",teacher_run_retirement:"runScore",bolly_toss:"bollyToss"};') && histJs.includes('const initial=requested&&validKeys.includes(requested)?requested:(preferred&&validKeys.includes(preferred)?preferred:"total");') && histJs.includes('panel.classList.add("is-auto-focus")'));
check('arcade-history-v1: 볼리 토스는 기기 기록 카드·페이저를 그리지 않고 목록을 숨긴다', histJs.includes('if(game==="bolly_toss"){list.hidden=true;list.replaceChildren();return;}') && !histJs.includes('loadTossHall') && !histJs.includes('tossHall'));
check('arcade-history: TOP10 행 정리 CSS — 밑줄·막대·트로피/메달 줄 없음', !hist.includes('.toss-board-list{') && !hist.includes('.toss-board-row{') && read('styles/beagu-game-rank-panel-v12304.css').includes('.beagu-rank-body>a{overflow-wrap:anywhere;font-weight:700;font-size:13px;color:#1b3048;text-decoration:none}') && !read('styles/beagu-game-rank-panel-v12304.css').includes('.beagu-rank-meter{'));
check('공용 순위 패널: 행은 순위 번호·학교명·점수만 · extra 분야(볼리 토스) 지원 · 메달/막대 미생성', read('js/beagu-game-rank-panel-v12304.js').includes('extraCat?api.categories.concat([extraCat]):api.categories') && read('js/beagu-game-rank-panel-v12304.js').includes('function rowFor(row,color,valueText){') && !read('js/beagu-game-rank-panel-v12304.js').includes('beagu-rank-meter') && !read('js/beagu-game-rank-panel-v12304.js').includes('beagu-rank-awards') && !read('js/beagu-game-rank-panel-v12304.js').includes('BeaguGameMedals'));
const histToss = read('js/arcade-bolly-toss-history-v1.js');
check('arcade-bolly-toss-history-v1: 볼리 토스 최고기록 축 — 공식 스냅샷 categories.bollyToss 우선, 없으면 이 기기 학교별 최고 토스 TOP 10', histToss.includes('key: "bollyToss"') && histToss.includes('label: "볼리 토스 최고기록"') && histToss.includes('raw.categories.bollyToss') && histToss.includes('beagu-bolly-toss-scores-v1') && histToss.includes('볼리 토스 최고기록 · 이 기기 기록') && histToss.includes('볼리 토스 최고기록 · 공식 기록 · 익명') && histToss.includes('extraCategory: extraCategory'));
check('arcade-bolly-toss-history-v1: 이 기기 기록은 학교별 최고 토스·판 수 우선 정렬 · 상위 10교', (() => {
  const vm2 = require('node:vm');
  const store = new Map([['beagu-bolly-toss-scores-v1', JSON.stringify([
    { school_id: '7003915', school_name: '무궁화초등학교', difficulty: 'hard', hits: 42, seconds: 30, saves: 2, at: 'a' },
    { school_id: '7003915', school_name: '무궁화초등학교', difficulty: 'normal', hits: 31, seconds: 20, saves: 1, at: 'b' },
    { school_id: '7003916', school_name: '샘모루초등학교', difficulty: 'normal', hits: 38, seconds: 25, saves: 0, at: 'c' },
    { school_id: 'BAD', school_name: '이상한 학교', difficulty: 'normal', hits: 99, seconds: 1, saves: 0, at: 'd' },
    { school_id: '7003917', school_name: '난이도없음', difficulty: 'ultra', hits: 5, seconds: 1, saves: 0, at: 'e' }
  ])]]);
  const win = { localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null) } };
  vm2.runInNewContext(histToss, { window: win, localStorage: win.localStorage });
  const mod = win.BeaguBollyTossHistory;
  const local = mod.localRows();
  const off = mod.board({ scope: 'verified_complete', categories: { bollyToss: [{ schoolId: '7003915', schoolName: '무궁화초등학교', rank: 1, value: 77 }] } });
  return local.length === 2 && local[0].schoolId === '7003915' && local[0].value === 42 && local[1].value === 38 && off.rows.length === 1 && off.rows[0].value === 77 && off.scope.includes('공식 기록');
})());

// ── 7. 위젯 호환 · 캐시 키 ──────────────────────────────────────────────────────
check('위젯: 지연 로더가 새 엔진 키를 쓴다 · 마운트 옵션은 그대로(overlay·autoStart)', widget.includes('/js/beagu-bolly-toss-v1.js?v=' + KEY) && widget.includes("'js/beagu-bolly-toss-v1.js?v=" + KEY + "'") && widget.includes("variant: 'overlay',\n          overlay: true,\n          autoStart: true,") && widget.includes('/styles/beagu-bolly-toss-v1.css?v=20261228-v202231c'));
check('캐시 키: index·school-qa·teacher-bolly-toss 모두 새 엔진 키 · 옛 키 없음', [indexHtml, schoolQa, page].every((h) => h.includes('js/beagu-bolly-toss-v1.js?v=' + KEY) && !h.includes('js/beagu-bolly-toss-v1.js?v=20261228-v202233d')));
check('게임 카드: 볼리 토스 카드 명예의 전당 링크 유지(다른 게임과 같은 구색)', /data-game="bollytoss"[\s\S]*?<a class="playground-secondary" aria-label="볼리 토스 명예의 전당" href="arcade-history\.html\?game=bolly_toss">🏆 명예의 전당<\/a>/.test(read('games.html')));
// ── 7b. 볼리 캐릭터 스킨 연결(2027-01-01 지시 B) ───────────────────────────────
const gamesHtml = read('games.html');
check('게임 카드 그림: 볼리 토스 카드의 배구 이모지 🏐 를 data-bolly-art(기본 볼리 캐릭터)로 교체', /data-game="bollytoss"[\s\S]*?<div class="playground-art" aria-hidden="true" data-bolly-art="idle"><\/div>/.test(gamesHtml) && !/data-game="bollytoss"[\s\S]*?<div class="playground-art" aria-hidden="true">🏐<\/div>/.test(gamesHtml));
check('게임 카드 그림: 스킨 모듈·공용 스킨 연결 스크립트를 games.html 에 싣는다', gamesHtml.includes('js/beagu-bolly-skins-v1.js?v=20261231-v202243') && gamesHtml.includes('js/beagu-bolly-skin-v1.js?v=' + UI_KEY));
const bridge = read('js/beagu-bolly-skin-v1.js');
check('스킨 연결: 스킨 그림은 BeaguBollySkins.svgString · 상태 단일 원천은 서버 equipped_bolly_skin(store_summary) → setSkin', bridge.includes("action: 'store_summary'") && bridge.includes('equipped_bolly_skin') && bridge.includes('s.setSkin(eq)') && bridge.includes('beagu:bolly-skin-change') && bridge.includes('s.svgString(validId(id) ? id : current(), expression'));
check('스킨 연결: 비로그인·실패는 기본 볼리 유지, 스킨 모듈이 없을 때만 이모지 폴백', bridge.includes('!s || typeof s.setSkin !== \'function\' || !token || typeof root.fetch !== \'function\') return Promise.resolve(false);') && bridge.includes("eq = validId(raw) ? raw : 'bolly_base'") && bridge.includes("el.textContent = '🏐'"));
check('스킨 연결: 대화방(index·school-qa)·게임 페이지(teacher-bolly-toss)·스토어에 공용 스킨 연결을 싣는다', [indexHtml, schoolQa, page, read('store.html')].every((h) => h.includes('js/beagu-bolly-skin-v1.js?v=' + UI_KEY)));
check('토스 공: 엔진이 적용 스킨을 svgString(id, 표정)으로 그리고 기본은 볼리 얼굴(배구 이모지 아님)', page.includes('js/beagu-bolly-skins-v1.js?v=20261231-v202243') && read('js/beagu-bolly-toss-v1.js').includes('wrap.innerHTML = skins.svgString(id, expr);'));

// ── 8. 서버 초안(실DB·실Edge 미적용) ───────────────────────────────────────────
check('초안: SQL 후보(bolly_toss game_key · 학교 순위 RPC · 스냅샷 카테고리) 와 Edge 패치 문서가 저장소에 있다', fs.existsSync(path.join(root, 'sql/drafts/20261231_bolly_toss_arcade_v1.sql')) && fs.existsSync(path.join(root, 'docs/bolly-toss-arcade-edge-draft.md')) && read('sql/drafts/20261231_bolly_toss_arcade_v1.sql').includes("'bolly_toss'") && read('docs/bolly-toss-arcade-edge-draft.md').includes('scoreFromBollyToss'));
check('초안은 실DB/Edge 를 건드리지 않았다 — arcade-leaderboard/index.ts 의 VALID_GAMES 는 두 게임 그대로', read('supabase/functions/arcade-leaderboard/index.ts').includes('const VALID_GAMES = new Set(["volleyball_25","teacher_run_retirement"]);'));

console.log('PASS v2.02.43 bolly toss full contract (' + passed + ' checks)');
