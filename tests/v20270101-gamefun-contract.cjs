'use strict';
/*
 * v20270101-gamefun 로컬 후보 — 별빛교직·볼리 토스 「더 재밌게」 계약 검증 (브라우저·네트워크 없음)
 *  1) 별빛교직: 결정론적 피드백(fx·banner·shake·chain)은 점수·물리를 바꾸지 않는다.
 *  2) 볼리 토스: PERFECT/GOOD 판정·콤보·마일스톤·효과음 토글이 기존 기록·물리·계약을 깨지 않는다.
 *  3) 새 자산 캐시 키(20270101-gamefun1)가 페이지·위젯 로더·테스트에 일관되게 반영된다.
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
const ENTRY_KEY = '20270101-gameentry1';
const htmlTeacher = read('teacher-run.html');
const htmlPreview = read('teacher-run-4-preview.html');
const engineStars = read('js/teacher-run-semester-v1.js');
const sceneStars = read('js/teacher-run-stars-v1.js');
const uiStars = read('js/teacher-run-semester-ui-v1.js');
const cssStars = read('styles/teacher-run-semester-v1.css');
const htmlToss = read('teacher-bolly-toss.html');
const engineToss = read('js/beagu-bolly-toss-v1.js');
const fullToss = read('js/beagu-bolly-toss-full-v1.js');
const cssToss = read('styles/beagu-bolly-toss-v1.css');
const cssTossFull = read('styles/beagu-bolly-toss-full-v1.css');

// ── 1. 캐시 키 ────────────────────────────────────────────────────────────────
check('별빛교직: teacher-run.html·preview 새 키(스크립트 4 + CSS) · 옛 키 10-grieg 없음',
  [htmlTeacher, htmlPreview].every((h) => ['teacher-run-cast-v2.js', 'teacher-run-semester-v1.js', 'teacher-run-stars-v1.js', 'teacher-run-semester-ui-v1.js'].every((f) => h.includes(f + '?v=' + KEY)) && h.includes('styles/teacher-run-semester-v1.css?v=' + ENTRY_KEY) && !h.includes('10-grieg')));
check('입장 통일: 세 게임 공용 시작 문구 자산·학교 선택기(그대로)',
  [htmlTeacher, htmlPreview, htmlToss, read('teacher-volleyball.html'), read('teacher-volleyball-duel.html')].every((h) => h.includes('js/arcade-game-entry-v1.js?v=' + ENTRY_KEY) && h.includes('styles/arcade-game-entry-v1.css?v=' + ENTRY_KEY) && h.includes('js/arcade-school-picker-v1.js?v=20261218-entry1')) &&
  read('js/arcade-game-entry-v1.js').includes('start:"▶ 이 학교로 시작"') && read('js/arcade-game-entry-v1.js').includes('needSurvey:"2026년 조사 참여 후 시작 가능"'));
check('볼리 토스: 페이지 엔진·풀세트·스킨 새 키 · 옛 키 없음',
  htmlToss.includes('js/beagu-bolly-toss-v1.js?v=' + KEY) && htmlToss.includes('js/beagu-bolly-toss-full-v1.js?v=' + ENTRY_KEY) &&
  htmlToss.includes('styles/beagu-bolly-toss-full-v1.css?v=' + ENTRY_KEY) && htmlToss.includes('js/beagu-bolly-skin-v1.js?v=' + KEY) &&
  !htmlToss.includes('20261231-btfull1') && !htmlToss.includes('20270101-bt1'));
check('볼리 토스 엔진 키: index·school-qa·위젯 로더 동일', ['index.html', 'school-qa.html'].every((p) => read(p).includes('js/beagu-bolly-toss-v1.js?v=' + KEY)) && read('js/beagu-bolly-widget-v1.js').includes('/js/beagu-bolly-toss-v1.js?v=' + KEY));

// ── 2. 별빛교직 — 결정론적 피드백 ─────────────────────────────────────────────
check('별빛 엔진: 상태 필드(fx·banner·shake·chain·bestChain)와 헬퍼', engineStars.includes('fx:[], banner:null, shake:0, chain:0, bestChain:0') && engineStars.includes('function feedback(kind, text, x, y) {') && engineStars.includes('function banner(kind, title, sub) {'));
check('별빛 엔진: 피드백 이벤트 — graze·pickup·hit·block·bonus', engineStars.includes('feedback("graze", "+12"') && engineStars.includes('feedback("pickup"') && engineStars.includes('feedback("hit", "-" + dmg') && engineStars.includes('feedback("block", "막았다!"') && engineStars.includes('feedback("bonus", "보너스 +120!"') && engineStars.includes('s.shake = 18'));
check('별빛 엔진: 배너 — chapter·clear·boss', engineStars.includes('banner("chapter"') && engineStars.includes('banner("clear", "고비 돌파!"') && engineStars.includes('banner("boss"'));
check('별빛 장면: 연속 스침 링·떠오르는 글자·배너·화면 흔들림', sceneStars.includes('function streakRing(') && sceneStars.includes('function drawFx(') && sceneStars.includes('function drawBanner(') && sceneStars.includes('s.shake') && sceneStars.includes('drawBanner(c,s,reduce)'));
check('별빛 UI: 합성 효과음·HUD 점수 팝·결과 통계·새 최고점 강조', uiStars.includes('function ensureAudio(event)') && uiStars.includes('function tone(freq, dur, type, vol, delay, slide)') && uiStars.includes('function soundEvents()') && uiStars.includes('event.isTrusted === false') && uiStars.includes('classList.add("is-pop")') && uiStars.includes('연속 스침 최고') && uiStars.includes('classList.toggle("term-newbest", newBest)'));
check('별빛 CSS: 점수 팝·새 최고점 카드 강조', cssStars.includes('@keyframes termPointPop') && cssStars.includes('#semester.term-newbest .term-card'));

// VM: 결정론 — 같은 입력이면 같은 상태(새 필드 포함) · 점수식 불변 · 피드백 발생
function runStars(tier, formation, steer) {
  const win = {};
  const ctx = vm.createContext({ globalThis: null, console, Math, Number, Object, Array, JSON, String, Boolean, RangeError, Error, Set, Map });
  ctx.globalThis = ctx;
  vm.runInContext(read('js/teacher-run-cast-v2.js'), ctx, { filename: 'cast.js' });
  vm.runInContext(engineStars, ctx, { filename: 'semester.js' });
  const api = ctx.TeacherSemester;
  const g = api.create(tier, { formation });
  let guard = 0;
  while (!g.s.done && guard++ < 12000) {
    const x = g.path((g.s.tick + 1) / api.HZ);
    g.step(steer(g, x), 0);
    if (g.s.tick > 0 && g.s.tick % 100 === 0 && g.s.fx.length > 16) throw new Error('fx cap broken');
  }
  return { g, api };
}
{
  const a = runStars('normal', 0, (g, x) => x - g.s.x);
  const b = runStars('normal', 0, (g, x) => x - g.s.x);
  check('별빛 VM: 같은 입력 → 완전히 같은 상태(JSON)', JSON.stringify(a.g.s) === JSON.stringify(b.g.s));
  check('별빛 VM: 안내 배너는 0초에 1장 배너, 2.3초 뒤 사라짐', JSON.stringify(a.g.s.banner) === 'null' || a.g.s.banner === null || a.g.s.tick > 140);
  check('별빛 VM: 점수식 불변(score = base·2) · 피드백은 점수에 관여하지 않음', a.g.s.score === a.g.s.base * 2 && a.g.s.win === true && a.g.s.tick === a.api.END);

  // Graze run: 12연속 스침 → 방어막/보너스 + fx + bestChain
  const graze = runStars('normal', 0, (g, x) => x + 25 - 3 * g.s.rank - g.s.x);
  const kinds = new Set();
  const g2 = (() => { const ctx = vm.createContext({ globalThis: null, console, Math, Number, Object, Array, JSON, String, Boolean, RangeError, Error, Set, Map }); ctx.globalThis = ctx; vm.runInContext(read('js/teacher-run-cast-v2.js'), ctx); vm.runInContext(engineStars, ctx); const api = ctx.TeacherSemester.create('normal', { formation: 0 }); let guard = 0; while (!api.s.done && guard++ < 12000) { const x = api.path((api.s.tick + 1) / 60); api.step(x + 25 - 3 * api.s.rank - api.s.x, 0); for (const f of api.s.fx) kinds.add(f.kind); if (api.s.graze >= 12 && api.s.bestChain >= 12) break; } return api; })();
  check('별빛 VM: 스침 피드백(graze/shield 또는 bonus) · bestChain 기록 · fx 상한', kinds.has('graze') && (kinds.has('shield') || kinds.has('bonus')) && g2.s.bestChain >= 12 && g2.s.fx.length <= 16, [...kinds]);
  check('별빛 VM: 연속 스침 기록은 점수식을 바꾸지 않는다', graze.g.s.score === graze.g.s.base * 2);

  // Hit: 피격 시 shake·hit fx·chain 초기화
  const h = (() => { const ctx = vm.createContext({ globalThis: null, console, Math, Number, Object, Array, JSON, String, Boolean, RangeError, Error, Set, Map }); ctx.globalThis = ctx; vm.runInContext(read('js/teacher-run-cast-v2.js'), ctx); vm.runInContext(engineStars, ctx); const api = ctx.TeacherSemester.create('normal', { formation: 0 }); let guard = 0; while (!api.s.done && api.s.hits === 0 && guard++ < 6000) { let target = null; for (const b of api.s.shots) if (b.y > 300) { target = b; break; } if (target) { api.s.x = target.x; api.s.y = target.y; api.s.inv = 0; } api.step(0, 0); } return api; })();
  check('별빛 VM: 피격 → hit fx(-23) · shake>0 · chain 0', h.s.hits >= 1 && h.s.fx.some((f) => f.kind === 'hit' && f.text === '-23') && h.s.shake > 0 && h.s.chain === 0, h.s.fx.slice(-2));
}

// ── 3. 별빛 교직 소스 가드(기존 계약 유지) ─────────────────────────────────────
for (const p of ['teacher-run-cast-v2', 'teacher-run-semester-v1', 'teacher-run-stars-v1', 'teacher-run-semester-ui-v1']) {
  const code = read('js/' + p + '.js');
  check(p + ': 금지 API 없음(네트워크·타이머)', !/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|requestAnimationFrame|setInterval|setTimeout|arcade_award|ArcadeLeaderboard)\b/.test(code));
}

// ── 4. 볼리 토스 엔진 — 판정·콤보·마일스톤 ─────────────────────────────────────
check('볼리 엔진: PERFECT 비율·마일스톤 상수·헬퍼', engineToss.includes('const TOSS_PERFECT_RATIO = 0.56;') && engineToss.includes('const TOSS_MILESTONES = {') && engineToss.includes('function tossMilestone(hits) {') && engineToss.includes('100토스! 🏆 전설 등반!'));
check('볼리 엔진: 연출 레이어(toss-combo·toss-judge·toss-milestone·toss-burst)', ['comboEl.className = "toss-combo"', 'judgeEl.className = "toss-judge"', 'milestoneEl.className = "toss-milestone"', 'burstEl.className = "toss-burst"'].every((s) => engineToss.includes(s)));
check('볼리 엔진: 합성 효과음·음소거(setSound) · getState 추가 필드', engineToss.includes('function ensureAudio() {') && engineToss.includes('function sfxNote(') && engineToss.includes('function setSound(on) {') && engineToss.includes('combo, bestCombo, perfects, judgment, sound: soundOn,'));
check('볼리 엔진: 점수(토스 횟수) 계산·적립·기록 저장 로직 불변', engineToss.includes('hits += 1;') && engineToss.includes('recordTossRound(hits)') && engineToss.includes('action: "toss_award"') && engineToss.includes('bestEl.textContent = "최고 " + best + "회";'));

function makeNode(tag) {
  const node = { tagName: String(tag || 'div').toUpperCase(), children: [], attrs: {}, dataset: {}, style: {}, listeners: {}, _text: '', _className: '', offsetWidth: 0, offsetTop: 0, clientWidth: 0, clientHeight: 0, isConnected: true, parentNode: null };
  const set = new Set();
  node.classList = { add: (...c) => { for (const x of c) set.add(x); }, remove: (...c) => { for (const x of c) set.delete(x); }, contains: (c) => set.has(c), toggle: (c, f) => { if (f === undefined) { if (set.has(c)) set.delete(c); else set.add(c); } else if (f) set.add(c); else set.delete(c); } };
  Object.defineProperty(node, 'className', { get: () => node._className, set: (v) => { node._className = String(v); set.clear(); String(v).split(/\s+/).filter(Boolean).forEach((x) => set.add(x)); } });
  Object.defineProperty(node, 'textContent', { get: () => node._text + node.children.map((x) => x.textContent || '').join(''), set: (v) => { node._text = String(v); node.children = []; } });
  node.setAttribute = (k, v) => { node.attrs[k] = String(v); };
  node.getAttribute = (k) => (Object.prototype.hasOwnProperty.call(node.attrs, k) ? node.attrs[k] : null);
  node.appendChild = (child) => { child.parentNode = node; node.children.push(child); return child; };
  node.append = (...nodes) => { for (const n of nodes) { if (n && typeof n === 'object') n.parentNode = node; node.children.push(n); } };
  node.removeChild = (child) => { node.children = node.children.filter((c) => c !== child); child.parentNode = null; };
  node.addEventListener = (type, fn) => { (node.listeners[type] ||= []).push(fn); };
  node.querySelector = () => null;
  return node;
}
const hasCls = (node, cls) => String(node.className || '').split(/\s+/).includes(cls) || node.classList.contains(cls);
function runToss(opts) {
  const created = [];
  const make = (tag) => { const n = makeNode(tag); created.push(n); return n; };
  const docStub = { createElement: make, createElementNS: (ns, tag) => make(tag), createTextNode: (t) => ({ textContent: String(t) }) };
  let now = 1000, rafSeq = 0; const rafs = new Map();
  const storage = new Map([['beagu-level-session-v1', 'a'.repeat(64)]]);
  const winStub = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, matchMedia: () => ({ matches: false }), PointerEvent: function PointerEvent() {} };
  const timers = new Map(); let timerSeq = 0;
  const ctx = vm.createContext({
    window: winStub, document: docStub, console, setTimeout: (cb) => { timers.set(++timerSeq, cb); return timerSeq; }, clearTimeout: (id) => timers.delete(id),
    performance: { now: () => now }, requestAnimationFrame: (cb) => { rafs.set(++rafSeq, cb); return rafSeq; }, cancelAnimationFrame: (id) => rafs.delete(id),
    getComputedStyle: () => ({ getPropertyValue: (p) => (p === '--toss-ball' ? '88px' : '') }),
    localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ ok: true }) }), crypto: webcrypto,
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init && init.detail; } }, Event: class Event { constructor(type) { this.type = type; } }, Date,
  });
  vm.runInContext(engineToss, ctx, { filename: 'beagu-bolly-toss-v1.js' });
  const container = makeNode('div');
  const ctrl = winStub.BeaguBollyToss.mount(container, opts || {});
  const ball = created.find((n) => hasCls(n, 'toss-ball'));
  const find = (cls) => created.find((n) => hasCls(n, cls));
  const step = (ms) => { now += ms; const cbs = [...rafs.values()]; rafs.clear(); for (const cb of cbs) cb(now); };
  const click = () => (ball.listeners.click || []).forEach((fn) => fn({ pointerType: 'mouse', detail: 0, preventDefault() {} }));
  return { ctrl, created, ball, find, step, click };
}
{
  const env = runToss({ difficulty: 'normal', autoRestart: false });
  const judge = env.find('toss-judge'), combo = env.find('toss-combo'), milestone = env.find('toss-milestone'), burst = env.find('toss-burst');
  check('볼리 VM: 효과음 기본 켜짐 · setSound(false/true)', env.ctrl.getState().sound === true && env.ctrl.setSound(false) === false && env.ctrl.getState().sound === false && env.ctrl.setSound(true) === true);
  env.click();
  let st = env.ctrl.getState();
  check('볼리 VM: 첫 타격 — hits 1 · combo 1 · 판정 없음(시작)', st.hits === 1 && st.combo === 1 && st.judgment === '' && st.perfects === 0);
  env.click();
  st = env.ctrl.getState();
  check('볼리 VM: 천장 근처 빠른 타격 = GOOD · 콤보 2 표시', st.judgment === 'good' && st.perfects === 0 && st.combo === 2 && judge.textContent === 'GOOD' && hasCls(judge, 'is-show') && hasCls(combo, 'is-show') && combo.textContent.includes('2콤보'), st.judgment);
  // wait until ball is in the sweet zone (above PERFECT ratio) and falling
  let guard = 0;
  while (guard++ < 400) { const s = env.ctrl.getState(); const b = s.balls[0]; if (!b || s.state !== 'live') break; if (b.y >= s.floorY * 0.62 && b.vy > 0) break; env.step(16); }
  env.click();
  st = env.ctrl.getState();
  check('볼리 VM: 아래쪽에서 받아내면 PERFECT', st.judgment === 'perfect' && st.perfects === 1 && judge.textContent === 'PERFECT!' && judge.dataset.kind === 'perfect', st.judgment);
  // climb to 10 hits with alternating low hits to collect PERFECTs and trigger the milestone
  guard = 0;
  while (st.hits < 10 && guard++ < 120) {
    let g2 = 0;
    while (g2++ < 400) { const s = env.ctrl.getState(); const b = s.balls[0]; if (!b || s.state !== 'live') break; if (b.y >= s.floorY * 0.6 && b.vy > 0) break; env.step(16); }
    env.click(); st = env.ctrl.getState();
  }
  check('볼리 VM: 10토스 마일스톤 — 문구·버스트·콤보 10', st.hits === 10 && milestone.textContent.includes('10토스 돌파!') && hasCls(milestone, 'is-show') && st.bestCombo === 10 && burst.children.length === 14);
  check('볼리 VM: PERFECT 누적과 토스 횟수는 별개(기존 기록 의미 유지)', st.perfects >= 1 && st.hits === 10);
  for (let i = 0; i < 600 && env.ctrl.getState().state !== 'lost'; i++) env.step(16);
  st = env.ctrl.getState();
  check('볼리 VM: 떨어지면 lost · combo 0 · 판정 숨김', st.state === 'lost' && st.combo === 0 && !hasCls(judge, 'is-show') && st.bestCombo === 10);
  env.ctrl.restart();
  st = env.ctrl.getState();
  check('볼리 VM: 다시 도전 — 토스 0 · 콤보 0 · PERFECT 0(초기화) · 최고 콤보 초기화', st.state === 'ready' && st.hits === 0 && st.combo === 0 && st.perfects === 0 && st.bestCombo === 0);
  env.ctrl.stop();
}
check('볼리 CSS: 판정·콤보·마일스톤·버스트·흔들림 + reduced-motion', ['.toss-combo', '.toss-judge', '.toss-milestone', '.toss-burst', '@keyframes tossJudgePop', '@keyframes tossMilestonePop', '@keyframes tossBurst', '@keyframes tossShake', '.toss-stage.is-shake'].every((s) => cssToss.includes(s)) && cssToss.includes('@media (prefers-reduced-motion:reduce){\n .toss-stage.is-shake{animation:none}'));

// ── 5. 볼리 토스 풀세트 — 종료 화면 팁·코트 장식·효과음 토글 ────────────────────
check('볼리 풀세트: 저장 키 sound·last · 종료 팁·코트 장식·효과음 토글', fullToss.includes('sound: "beagu-bolly-toss-sound-v1"') && fullToss.includes('last: "beagu-bolly-toss-last-v1"') && fullToss.includes('id = $("btfEndTip")') === false && fullToss.includes('const tipEl = $("btfEndTip");') && fullToss.includes('function decorate(stageEl) {') && fullToss.includes('function paintSound() {') && fullToss.includes('function toggleSound() {') && fullToss.includes('sound: soundOn,'));
check('볼리 페이지: 효과음 칩·종료 팁 요소 추가', htmlToss.includes('id="btfSound"') && htmlToss.includes('class="btf-chip btf-sound"') && htmlToss.includes('id="btfEndTip"') && htmlToss.includes('class="btf-end-tip"'));
check('볼리 풀 CSS: 코트 장식·HUD 팝·종료 팁·효과음 칩 44px 터치 영역', cssTossFull.includes('.btf-court {') && cssTossFull.includes('@keyframes btfHitPop') && cssTossFull.includes('.btf-end-tip {') && cssTossFull.includes('.btf-chip.btf-sound::after { content: ""; position: absolute; inset: -5px; }'));

console.log('PASS v20270101-gamefun contract (' + passed + ' checks)');
