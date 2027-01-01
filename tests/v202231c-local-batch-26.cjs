'use strict';
/*
 * v2.02.31c 로컬 배치 26차 계약 검증 — 볼리 토스 손맛·표정·최고기록 업그레이드 (브라우저·네트워크 없음)
 *  「심플함을 깨지 않는 선에서 얇게」 — 조작은 터치/클릭 한 번 그대로, 새 버튼·아이템·방해물 없음.
 *  1) 아슬아슬 세이브 + 서서히 빨라지는 템포
 *     - 바닥 경계 코앞(볼 지름의 28% 이내)에서 받아내면 「나이스 세이브!」 한 줄이 볼리 위에 잠깐(saveEl.is-show)
 *     - 랠리 타수 10타마다 +4%, 최대 +20% 상한 — 중력·가로 속도만 완만하게(상승 속도는 √배로 높이 유지)
 *  2) 타격 순간 찌부·늘임 + 표정 변화(idle → happy, 세이브는 toss) · 10초 생존/20타 이상 빛 테두리(is-glow)
 *     - BeaguBollySkins 스킨이 있으면 skins.svgString(id, 표정)으로 같은 스킨·표정을 그린다
 *  3) HUD 「최고 N회」 한 줄(localStorage 저장) + 기존 최고(1회 이상)를 처음 넘을 때만 「신기록!」 배지
 *  4) 캐시 키 20261228-v202231c (index·school-qa·teacher-bolly-toss·widget) · 기존 계약(한 공·입력 분리·10초 toss_award) 유지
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

const engine = read('js/beagu-bolly-toss-v1.js');
const css = read('styles/beagu-bolly-toss-v1.css');
const widget = read('js/beagu-bolly-widget-v1.js');
const page = read('teacher-bolly-toss.html');
const indexHtml = read('index.html');
const schoolQa = read('school-qa.html');

// ── 1. 정적 계약 — 손맛 상수·연출 ─────────────────────────────────────────────
check('엔진: 세이브·템포·글로우·최고기록 상수(상한 있음)', engine.includes('const TOSS_TEMPO_STEP_HITS = 10;') && engine.includes('const TOSS_TEMPO_STEP = 0.04;') && engine.includes('const TOSS_TEMPO_MAX_STEPS = 5;') && engine.includes('const TOSS_SAVE_RATIO = 0.28;') && engine.includes('const TOSS_GLOW_HITS = 20;') && engine.includes('const TOSS_BEST_KEY = "beagu-bolly-toss-best-v1";'));
check('엔진: 「나이스 세이브!」 한 줄 요소(toss-save)와 위치 지정', engine.includes('saveEl.className = "toss-save";') && engine.includes('saveEl.textContent = "나이스 세이브!";') && engine.includes('const isSave = wasLive && (floorY - doll.y) <= saveZone();') && engine.includes('showSave(doll.x + ballSize / 2)'));
check('엔진: 템포 = 10타마다 +4% · 상한 5단계(+20%) · 중력/가로에만 적용', engine.includes('function tempoScale() {') && engine.includes('Math.floor(hits / TOSS_TEMPO_STEP_HITS)') && engine.includes('doll.vy += TOSS_GRAVITY * tempoScale() * dt;') && engine.includes('doll.vx *= tempo;') && engine.includes('doll.vy *= Math.sqrt(tempo);'));
check('엔진: 빛 테두리 — 20타 이상 또는 10초 생존이면 is-glow', engine.includes('if (hits >= TOSS_GLOW_HITS && !glowLit) setGlow(true);') && engine.includes('if (!glowLit && (hits >= TOSS_GLOW_HITS || survive >= TOSS_SURVIVE_MS)) setGlow(true);') && engine.includes('doll.el.classList.add("is-glow")') && engine.includes('doll.el.classList.remove("is-glow")'));
check('엔진: 표정 3종(idle·happy·toss) — 기본 볼리 그림 + 스킨 svgString(id, expr) 호환', engine.includes('function bollySvg(mood)') && engine.includes('wrap.innerHTML = skins.svgString(id, expr);') && engine.includes('const expr = mood === "happy" ? "happy" : (mood === "toss" ? "toss" : "idle");') && engine.includes('M65 60 Q73 52 81 60') && engine.includes('cx: 60, cy: 73, rx: 5, ry: 6'));
check('엔진: 타격 순간 표정 전환(happy, 세이브는 toss) → 잠시 뒤 idle', engine.includes('if (isSave) { showSave(doll.x + ballSize / 2); setMood("toss"); }') && engine.includes('else setMood("happy");') && engine.includes('}, isSave ? 520 : 300);') && engine.includes('setMood("idle");'));
check('엔진: 최고 기록 HUD 한 줄(최고 N회) + 신기록 배지(기존 최고 1회 이상일 때만)', engine.includes('bestEl.className = "toss-best";') && engine.includes('bestEl.textContent = "최고 " + best + "회";') && engine.includes('recordEl.className = "toss-record";') && engine.includes('recordEl.textContent = "신기록!";') && engine.includes('if (hits > best) {') && engine.includes('if (best >= 1 && !recordShown) { recordShown = true; showRecord(); }') && engine.includes('localStorage.setItem(TOSS_BEST_KEY, String(best))') && engine.includes('localStorage.getItem(TOSS_BEST_KEY)'));
check('엔진: 기존 계약 유지 — 한 공·입력 분리·10초 toss_award·다시 도전·종료하기', engine.includes('const doll = { el: null, x: 0, y: 0, vx: 0, vy: 0 };') && engine.includes('const TOSS_SURVIVE_MS = 10000;') && engine.includes('action: "toss_award"') && engine.includes('if (touchMode) {') && engine.includes('addEventListener("pointerdown"') && engine.includes('if (doll.y >= floorY) { doll.y = floorY; place(); lose(); return; }') && engine.includes('restartBtn.textContent = "다시 도전"') && engine.includes('endBtn.textContent = "종료하기"'));
check('엔진: opts 호환(floorLabel 기본 하단 채팅창·overlay·autoStart·finish·returnTarget 그대로)', engine.includes('const floorWord = typeof opts.floorLabel === "string" && opts.floorLabel ? opts.floorLabel : "하단 채팅창";') && engine.includes('const overlay = opts.overlay === true;') && engine.includes('if (opts.autoStart === true) {') && engine.includes('returnTarget') && indexHtml.includes('overlay: true,\n      autoStart: true,') && schoolQa.includes('overlay: true,\n      autoStart: true,') && read('js/beagu-bolly-toss-full-v1.js').includes("floorLabel: '바닥'") && widget.includes("variant: 'overlay',\n          overlay: true,\n          autoStart: true,"));
check('CSS: 찌부·늘임(키프레임 · is-bumped .3s)', css.includes('@keyframes tossBollyBump {') && css.includes('0% { transform: scale(1.16, .8); }') && css.includes('38% { transform: scale(.93, 1.12); }') && css.includes('.toss-ball.is-bumped svg { animation: tossBollyBump .3s cubic-bezier(.3, .7, .4, 1); }'));
check('CSS: 글로우 테두리·세이브 한 줄·최고 기록/신기록 배지·reduced-motion', css.includes('.toss-ball.is-glow::before {') && css.includes('@keyframes tossGlowSpin { to { transform: rotate(360deg); } }') && css.includes('.toss-save {') && css.includes('.toss-save.is-show { visibility: visible; animation: tossSavePop .9s ease-out both; }') && css.includes('@keyframes tossSavePop {') && css.includes('.toss-best {') && css.includes('.toss-record {') && css.includes('.toss-record.is-show { display: inline-flex; animation: tossRecordPop 1.5s ease-out both; }') && css.includes('@keyframes tossRecordPop {') && css.includes('.toss-ball.is-glow::before, .toss-save.is-show, .toss-record.is-show { animation: none !important; }'));
check('캐시 키 20261228-v202231c — 3쪽(index·school-qa·teacher-bolly-toss) + 위젯 로더(js·css) · 옛 토스 키 없음', [indexHtml, schoolQa, page].every((h) => h.includes('js/beagu-bolly-toss-v1.js?v=20270101-gamefun1') && h.includes('styles/beagu-bolly-toss-v1.css?v=20261228-v202231c') && !h.includes('beagu-bolly-toss-v1.js?v=20261227-v202230d') && !h.includes('beagu-bolly-toss-v1.css?v=20261227-v202228o')) && widget.includes("'/js/beagu-bolly-toss-v1.js?v=20270101-gamefun1'") && widget.includes("'js/beagu-bolly-toss-v1.js?v=20270101-gamefun1'") && widget.includes('/styles/beagu-bolly-toss-v1.css?v=20261228-v202231c') && widget.includes("'styles/beagu-bolly-toss-v1.css?v=20261228-v202231c'"));
check('단일 인스턴스 관리자(기본대화·위젯) 그대로 — 마운트는 tossGameOpen 안 1곳', indexHtml.includes('function tossGameOpen(opts)') && (indexHtml.match(/engine\.mount\(/g) || []).length === 1 && widget.includes('function widgetTossOpen(opts)') && widget.includes("variant: 'overlay',\n          overlay: true,\n          autoStart: true,"));
check('오버레이 안전 영역 — 기본대화·AI대화 상단바/입력창 사이로 게임판·HUD·신기록 배지·게임 끄기 배치', [indexHtml, schoolQa].every((h) => h.includes('.toss-host .toss-arena--overlay { --toss-overlay-top: calc(128px + env(safe-area-inset-top, 0px)); --toss-overlay-bottom: calc(140px + env(safe-area-inset-bottom, 0px)); }')) && css.includes('--toss-overlay-top:0px;--toss-overlay-bottom:0px;') && css.includes('.toss-arena--overlay .toss-stage{position:absolute;inset:var(--toss-overlay-top) 0 var(--toss-overlay-bottom) 0;min-height:0;overflow:hidden}') && css.includes('.toss-arena--overlay .toss-bottom{position:absolute;left:50%;bottom:calc(8px + var(--toss-overlay-bottom));') && css.includes('.toss-arena--overlay .toss-record{top:auto;bottom:84px}') && engine.includes('stage.append(recordEl);') && engine.includes('bottom.append(hud, status, restartBtn);'));

// ── 2. VM 시뮬레이션 — 가짜 DOM ────────────────────────────────────────────────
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
  node.append = (...nodes) => { for (const n of nodes) { if (n && typeof n === 'object') { n.parentNode = node; } node.children.push(n); } };
  node.removeChild = (child) => { node.children = node.children.filter((c) => c !== child); child.parentNode = null; };
  node.remove = () => { if (node.parentNode) node.parentNode.removeChild(node); };
  node.addEventListener = (type, fn) => { (node.listeners[type] ||= []).push(fn); };
  node.querySelector = (sel) => {
    const want = sel.startsWith('.') ? sel.slice(1) : null;
    const all = [];
    const visit = (n) => { for (const c of n.children || []) { if (c && c.tagName) { all.push(c); visit(c); } } };
    visit(node);
    return all.find((c) => want && (String(c.className).split(/\s+/).includes(want) || c.classList.contains(want))) || null;
  };
  return node;
}
const hasCls = (node, cls) => String(node.className || '').split(/\s+/).includes(cls) || node.classList.contains(cls);

function runEngine({ touch = false, seed = null, stageHeight = 0 } = {}) {
  const created = [];
  const make = (tag) => { const n = makeNode(tag); created.push(n); return n; };
  const docStub = { createElement: make, createElementNS: (ns, tag) => make(tag), createTextNode: (t) => ({ textContent: String(t) }) };
  let now = 1000;
  let rafSeq = 0;
  const rafs = new Map();
  const fetches = [];
  const storage = new Map([['beagu-level-session-v1', 'a'.repeat(64)]]);
  if (seed && seed.best !== undefined) storage.set('beagu-bolly-toss-best-v1', String(seed.best));
  const winListeners = {};
  const winStub = {
    addEventListener: (t, fn) => { (winListeners[t] ||= []).push(fn); },
    removeEventListener: (t, fn) => { winListeners[t] = (winListeners[t] || []).filter((x) => x !== fn); },
    dispatchEvent() {},
    matchMedia: (q) => ({ matches: q.includes('pointer: coarse') || q.includes('hover: none') ? touch : false }),
    PointerEvent: function PointerEvent() {},
  };
  const ctx = vm.createContext({
    window: winStub, document: docStub, console, setTimeout, clearTimeout,
    performance: { now: () => now },
    requestAnimationFrame: (cb) => { rafSeq += 1; rafs.set(rafSeq, cb); return rafSeq; },
    cancelAnimationFrame: (id) => { rafs.delete(id); },
    getComputedStyle: () => ({ getPropertyValue: (p) => (p === '--toss-ball' ? '88px' : '') }),
    localStorage: { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k) },
    fetch: async (url, opts) => {
      fetches.push({ url, body: JSON.parse((opts && opts.body) || '{}') });
      return { ok: true, status: 200, json: async () => ({ ok: true, awarded: true, daily_used: 1, daily_limit: 5 }) };
    },
    crypto: webcrypto,
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    Event: class Event { constructor(type) { this.type = type; } },
    Date,
  });
  vm.runInContext(engine, ctx, { filename: 'beagu-bolly-toss-v1.js' });
  const container = makeNode('div');
  const ctrl = winStub.BeaguBollyToss.mount(container, { stageLabel: '테스트' });
  if (stageHeight) {
    // measure()는 stage.clientHeight를 읽는다 — 큰 화면(데스크탑 1440)을 흉내 낸다.
    const stageEl = created.find((n) => hasCls(n, 'toss-stage'));
    stageEl.clientHeight = stageHeight;
    (winListeners.resize || []).forEach((fn) => fn());
  }
  const find = (cls) => created.find((n) => hasCls(n, cls));
  const ball = find('toss-ball');
  const saveEl = find('toss-save');
  const bestEl = find('toss-best');
  const recordEl = find('toss-record');
  const step = (ms) => {
    now += ms;
    const cbs = [...rafs.values()];
    rafs.clear();
    for (const cb of cbs) cb(now);
  };
  const click = () => (ball.listeners[touch ? 'pointerdown' : 'click'] || []).forEach((fn) => fn({ pointerType: touch ? 'touch' : 'mouse', preventDefault() {} }));
  return { ctrl, created, ball, saveEl, bestEl, recordEl, fetches, storage, step, click, get now() { return now; } };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // 2-1) 최고 기록 — 저장값 불러오기 · 경신 저장 · 기존 최고(1회 이상)를 처음 넘을 때만 「신기록!」
  {
    const env = runEngine({ touch: false, seed: { best: 3 } });
    const s0 = env.ctrl.getState();
    check('시작: HUD 「최고 3회」·best 3 불러옴 · tempo 1 · glow false · saves 0 · mood idle', env.bestEl.textContent === '최고 3회' && s0.best === 3 && s0.tempo === 1 && s0.glow === false && s0.saves === 0 && s0.mood === 'idle' && env.recordEl.textContent === '신기록!');
    env.click(); // hits 1 — 최고 3 아래
    check('1타: 최고 3회 유지 · 배지 없음(신기록 아님)', env.ctrl.getState().hits === 1 && env.ctrl.getState().best === 3 && env.bestEl.textContent === '최고 3회' && !hasCls(env.recordEl, 'is-show'));
    env.click(); // 2
    env.click(); // 3 — 기존 최고와 같음(경신 아님)
    check('3타(기존 최고와 같음): 배지 없음', env.ctrl.getState().hits === 3 && env.ctrl.getState().best === 3 && !hasCls(env.recordEl, 'is-show'));
    env.click(); // 4 — 기존 최고(3) 경신!
    const s4 = env.ctrl.getState();
    check('4타: 기존 최고 경신 → 「신기록!」 배지 · HUD 최고 4회 · localStorage 4 저장', s4.hits === 4 && s4.best === 4 && s4.recordShown === true && env.bestEl.textContent === '최고 4회' && hasCls(env.recordEl, 'is-show') && env.storage.get('beagu-bolly-toss-best-v1') === '4');
    env.click(); // 5 — 배지는 한 판에 한 번만
    check('5타: 기록은 계속 올라가지만 배지는 한 판 한 번', env.ctrl.getState().best === 5 && env.storage.get('beagu-bolly-toss-best-v1') === '5' && env.bestEl.textContent === '최고 5회' && env.ctrl.getState().recordShown === true);
    env.ctrl.stop();
  }
  // 2-2) 첫 판(저장 최고 없음): 1타는 배지 없음, 2타에서 「신기록!」
  {
    const env = runEngine({ touch: true });
    check('첫 방문: 최고 0회 · 저장값 없음', env.bestEl.textContent === '최고 0회' && env.ctrl.getState().best === 0);
    env.click(); // hits 1 — 기존 최고 0이었으니 배지 없음
    check('첫 1타: 최고 1회 저장 · 신기록 배지 없음(기존 최고 1회 이상일 때만)', env.ctrl.getState().best === 1 && env.storage.get('beagu-bolly-toss-best-v1') === '1' && !hasCls(env.recordEl, 'is-show'));
    env.click(); // hits 2 — 기존 최고 1 경신
    check('2타: 이제 「신기록!」 배지 · 최고 2회', env.ctrl.getState().best === 2 && hasCls(env.recordEl, 'is-show') && env.bestEl.textContent === '최고 2회');
    env.ctrl.stop();
  }
  // 2-3) 아슬아슬 세이브 — 바닥 경계 코앞에서 받아내면 「나이스 세이브!」 + 놀란 표정(toss)
  {
    const env = runEngine({ touch: false });
    env.click(); // 첫 타격 → live
    const st = env.ctrl.getState();
    check('세이브 전: 안전 구간(볼 지름 28% ≈ 25px) · mood happy(타격 순간)', st.saveZone === 25 && st.mood === 'happy' && !hasCls(env.saveEl, 'is-show'));
    // 공이 하단 경계 코앞(saveZone 안)까지 떨어질 때까지 프레임을 돌린다
    let guard = 0;
    while (guard < 600 && env.ctrl.getState().state === 'live') {
      guard += 1;
      const b = env.ctrl.getState().balls[0];
      if (b.y >= env.ctrl.getState().floorY - env.ctrl.getState().saveZone + 10) break;
      env.step(16);
    }
    const near = env.ctrl.getState();
    check('공이 바닥 경계 코앞까지 내려옴(아직 live)', near.state === 'live' && near.balls[0].y >= near.floorY - near.saveZone && near.balls[0].y < near.floorY);
    env.click(); // 아슬아슬 세이브!
    const sv = env.ctrl.getState();
    check('세이브: saves 1 · 「나이스 세이브!」 표시 · 놀란 표정(toss) · 볼 위로 뜸', sv.saves === 1 && hasCls(env.saveEl, 'is-show') && env.saveEl.textContent === '나이스 세이브!' && sv.mood === 'toss' && parseInt(env.saveEl.style.top, 10) > 0 && parseInt(env.saveEl.style.left, 10) >= 48);
    // 세이브 뒤 공이 하늘로 떠오른 뒤, 잠시 뒤 세이브 한 줄이 사라진다
    for (let i = 0; i < 20; i += 1) env.step(16);
    await sleep(1100);
    check('세이브 한 줄은 잠깐 떴다 사라짐(1초 뒤 is-show 해제)', !hasCls(env.saveEl, 'is-show'));
    // 높은 곳에서 치면 세이브 아님(happy)
    env.click();
    const hi = env.ctrl.getState();
    check('높은 곳 타격: saves 그대로 · happy 표정', hi.saves === 1 && hi.mood === 'happy');
    env.ctrl.stop();
  }
  // 2-4) 템포 — 10타마다 +4%, 최대 +20% 상한
  {
    const env = runEngine({ touch: false });
    env.click(); // 1타 → live
    const seen = {};
    for (let n = 2; n <= 65; n += 1) {
      env.click();
      if ([10, 20, 30, 40, 50, 60, 65].includes(n)) seen[n] = env.ctrl.getState().tempo;
    }
    check('템포: 10타 1.04 · 20타 1.08 · 30타 1.12 · 40타 1.16 · 50타 1.20 상한 고정', seen[10] === 1.04 && seen[20] === 1.08 && seen[30] === 1.12 && seen[40] === 1.16 && seen[50] === 1.2 && seen[60] === 1.2 && seen[65] === 1.2, seen);
    env.ctrl.stop();
  }
  // 2-5) 빛 테두리 — 20타 이상 · 놓치면 꺼짐 · 「다시 도전」이면 처음부터
  {
    const env = runEngine({ touch: false });
    env.click();
    for (let n = 2; n <= 19; n += 1) env.click();
    check('19타: 아직 글로우 없음', env.ctrl.getState().glow === false && !hasCls(env.ball, 'is-glow'));
    env.click(); // 20타
    check('20타: 볼리 둘레 빛 테두리(is-glow)', env.ctrl.getState().glow === true && hasCls(env.ball, 'is-glow'));
    for (let i = 0; i < 400 && env.ctrl.getState().state === 'live'; i += 1) env.step(16);
    check('놓치면(패배) 글로우 꺼짐 · is-glow 제거', env.ctrl.getState().state === 'lost' && env.ctrl.getState().glow === false && !hasCls(env.ball, 'is-glow'));
    const restartBtn = env.created.find((n) => hasCls(n, 'toss-restart'));
    (restartBtn.listeners.click || []).forEach((fn) => fn({ preventDefault() {} }));
    const r = env.ctrl.getState();
    check('「다시 도전」: 토스 0회 · tempo 1 · glow false · mood idle · recordShown 초기화', r.state === 'ready' && r.hits === 0 && r.tempo === 1 && r.glow === false && r.mood === 'idle' && r.recordShown === false);
    env.ctrl.stop();
  }
  // 2-6) 10초 생존(배구공 기준)에도 빛 테두리 — 20타 전에 켜진다(큰 화면)
  {
    const env = runEngine({ touch: false, stageHeight: 560 });
    env.click(); // live
    let glowAtHits = -1;
    let guard = 0;
    while (guard < 2500 && env.fetches.length === 0) {
      guard += 1;
      const st = env.ctrl.getState();
      if (st.state === 'lost') { // 실패하면 「다시 도전」
        const restartBtn = env.created.find((n) => hasCls(n, 'toss-restart'));
        (restartBtn.listeners.click || []).forEach((fn) => fn({ preventDefault() {} }));
        env.click();
      }
      if (st.state === 'live' && st.balls[0].y > st.floorY * 0.72) env.click();
      env.step(16);
      if (glowAtHits < 0 && env.ctrl.getState().glow) glowAtHits = env.ctrl.getState().hits;
    }
    const sa = env.ctrl.getState();
    check('10초 생존: toss_award 1회 · 글로우는 20타 전(시간 조건)에 켜짐', env.fetches.length === 1 && env.fetches[0].body.action === 'toss_award' && sa.glow === true && glowAtHits > 0 && glowAtHits < 20, { glowAtHits, hits: sa.hits, fetch: env.fetches.length });
    env.ctrl.stop();
  }
  // 2-7) 표정 — 타격 순간 happy였다가 잠시 뒤 idle로 돌아온다(실제 타이머)
  {
    const env = runEngine({ touch: false });
    env.click();
    check('타격 직후: happy 표정', env.ctrl.getState().mood === 'happy');
    await sleep(380);
    check('~0.3초 뒤: idle 표정으로 돌아옴', env.ctrl.getState().mood === 'idle');
    env.ctrl.stop();
  }
  console.log('PASS v202231c local batch 26 — 볼리 토스 손맛·표정·최고기록 (' + passed + ' checks)');
})().catch((e) => { console.error(e); process.exit(1); });
