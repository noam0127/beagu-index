'use strict';
const { inlineAppsInSync } = require('./helpers/inline-app-sync.cjs');
/*
 * v2.02.19 「볼리를 띄우는 코트」 — 배구 토스 게임 리뉴얼·일원화 계약 검증 (브라우저·네트워크 없음)
 *  · 엔진 v2.02.19: 한 공(상단의 볼리 이미지) · 학생 두 명(장갑 양손) 캐릭터 삭제 ·
 *    볼리를 치면 좌·우·상단으로 불규칙하게 튕김 · 하단 채팅창 경계에 닿으면 패배 → 「다시 도전」 ·
 *    10초 생존 배구공 +1(toss_award 서버 정책 그대로) · 제목줄 「종료하기」(onEnd) ·
 *    데스크탑 click만 / 모바일 pointerdown만 (hover 없음)
 *  · 기본대화(index.html·school-qa.html): 채팅창 하나에 활성 게임 인스턴스 하나 —
 *    대기 자동 열림(wait)·직접 요청(manual)·재발급 대기(lost)가 모두 같은 게임을 쓰고,
 *    답이 도착해도 끊지 않으며, 「종료하기」 또는 새 대화에서만 닫힌다.
 *  · 상시 위젯: 같은 단일 게임 관리자(대화 영역 맨 끝 호스트, render마다 다시 붙임)
 *  · 캐시 키 v202219(토스 css/js · 위젯) · 개인 학교명 예시 없음 · innerHTML sink 없음
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const pages = ['index.html', 'school-qa.html'];
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const engineSrc = read('js/beagu-bolly-toss-v1.js');
const tossCss = read('styles/beagu-bolly-toss-v1.css');
const widget = read('js/beagu-bolly-widget-v1.js');
const widgetCss = read('styles/beagu-bolly-widget-v1.css');

// ── 1. 정적 계약: 한 공 · 볼리 이미지 · 학생 캐릭터 삭제 ─────────────────────────
check('engine is v2.02.21', engineSrc.includes('BeaguBollyToss = { version: "v2.02.28", mount, tossTrophy, readTossHall, recordTossRound'));
check('one falling doll only (no extra balls)', !engineSrc.includes('TOSS_MAX_BALLS') && !engineSrc.includes('TOSS_EXTRA_MS') && engineSrc.includes('const doll = { el: null, x: 0, y: 0, vx: 0, vy: 0 };'));
check('falling object is the Bolly image svg', engineSrc.includes('function bollySvg(') && engineSrc.includes('toss-bolly-body-') && engineSrc.includes('el.append(bollySvg())'));
check('student hand characters removed (engine + css)', !engineSrc.includes('handsSvg') && !engineSrc.includes('toss-hands') && !tossCss.includes('.toss-hands') && !engineSrc.includes('is-bumping'));
check('floor is the bottom chat boundary', engineSrc.includes('floorLabel.textContent = "하단 채팅창"') && engineSrc.includes('toss-floor-label') && tossCss.includes('.toss-floor {') && tossCss.includes('.toss-floor-label {'));
check('touching the bottom loses the game', engineSrc.includes('if (doll.y >= floorY) { doll.y = floorY; place(); lose(); return; }') && engineSrc.includes('패배! 볼리가 하단 채팅창에 닿았어요.'));
check('lost state offers 다시 도전 restart', engineSrc.includes('restartBtn.textContent = "다시 도전"') && engineSrc.includes('function restart()') && tossCss.includes('.toss-restart {'));
check('hits bounce irregularly up/left/right and off walls/ceiling', engineSrc.includes('const dir = Math.random() < 0.5 ? -1 : 1;') && engineSrc.includes('doll.vx = dir * (70 + Math.random() * 180);') && engineSrc.includes('if (doll.x <= 0)') && engineSrc.includes('if (doll.x >= maxX())') && engineSrc.includes('if (doll.y <= 0)') && engineSrc.includes('doll.vy = -Math.sqrt(2 * TOSS_GRAVITY * Math.max(24, rise));'));
check('ready state waits for first hit (no instant loss)', engineSrc.includes('let state = "ready"; /* ready → live → lost */') && engineSrc.includes('function serve()') && engineSrc.includes('if (state === "ready") startLive(nowMs());'));
check('hud counts tosses instead of ball count', engineSrc.includes('hitsEl.textContent = "토스 0회"') && engineSrc.includes('hitsEl.textContent = "토스 " + hits + "회"') && !engineSrc.includes('countEl.textContent = "공 "'));
check('end button sits in every game window', engineSrc.includes('titlebar.append(dots, title, titleSub, endBtn);') && engineSrc.includes('endBtn.textContent = "종료하기"'));
check('keeps strict click/touch input split', engineSrc.includes('if (touchMode) {') && engineSrc.includes('addEventListener("pointerdown"') && engineSrc.includes('addEventListener("click", (event) => {\n          if (event.pointerType === "touch") return;'));
check('keeps 10s survive → toss_award server policy', engineSrc.includes('const TOSS_SURVIVE_MS = 10000;') && engineSrc.includes('action: "toss_award"') && engineSrc.includes('survive >= TOSS_SURVIVE_MS && !awardedThisStretch'));
check('no hover/mousemove handlers', !/mousemove|mouseover|mouseenter|pointermove|onmousemove/.test(engineSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')));

// ── 2. 정적 계약: 채팅창 하나에 게임 하나 (대기·직접 요청·재발급 대기 모두 단일 관리자) ──
for (const file of pages) {
  const html = read(file);
  const js = html.match(/<script>\n"use strict";([\s\S]*?)<\/script>/)[1];
  check(file + ' has single toss manager', js.includes('function tossGameOpen(opts)') && js.includes('if (tossGameActive()) {') && js.includes('return tossCtrl;'));
  check(file + ' mounts engine only inside tossGameOpen', (js.match(/engine\.mount\(/g) || []).length === 1);
  check(file + ' wait / manual / lost all go through tossGameOpen', js.includes('tossGameOpen({ mode: "wait", label: "볼리가 생각하는 동안 볼리가 떨어지지 않게 토스해주세요" })') && js.includes('tossGameOpen({ mode: "manual", label: "끝내려면 오른쪽 위 「종료하기」를 눌러요" })') && js.includes('tossGameOpen({ mode: "lost", label: "설문 참여를 확인하고 있어요 — 끝내려면 「종료하기」" })'));
  // v2.02.28: 답이 도착하면 오버레이를 닫는다 — 볼리가 제자리로 날아가 안착(ctrl.finish)한 뒤 호스트를 지운다.
  check(file + ' answer arrival closes the overlay after bolly flies home (no manual exit)', js.includes('tossGameWaitDone();\n    stopPendingStages();\n    pending.remove();') && js.includes('function tossGameFinish()') && js.includes('ctrl.finish') && !js.includes('.exit?.()') && !js.includes('await toss.exit()'));
  check(file + ' end button closes host (manual adds done line)', js.includes('function tossGameEnded()') && js.includes('if (endedMode === "manual") {\n    addMessage("bot", "토스 게임을 마쳤어요. 또 하고 싶으면 「토스게임」이라고 말해 주세요.");'));
  check(file + ' new conversation closes the game', js.includes('messagesEl.textContent = "";\n  tossGameClose();'));
  // v2.02.28: 호스트는 #chat-view(채팅 화면 전체)를 덮는 투명 오버레이 — #messages 바깥.
  check(file + ' host overlays the chat view outside #messages', js.includes('const hostParent = chatView || (messagesEl && messagesEl.parentNode) || messagesEl;\n  hostParent.appendChild(tossHost);') && html.includes('.toss-host { position: absolute; inset: 0; z-index: 30; pointer-events: none; }'));
  check(file + ' loads v202219 toss assets', html.includes('styles/beagu-bolly-toss-v1.css?v=20261228-v202231c') && html.includes('js/beagu-bolly-toss-v1.js?v=20261231-btfull1'));
  check(file + ' no html sinks', !/innerHTML|outerHTML|insertAdjacentHTML/.test(js));
}
{
  // v2.02.45(지시 #69158): index.html 만 「오늘의 한 줄」 상자를 지워 school-qa.html 과 그 조각만큼 다르다 — 그 조각을 걷어 내고 나머지가 같은지 본다.
  check('index.html and school-qa.html inline apps stay in sync', inlineAppsInSync(read('index.html'), read('school-qa.html')));
}

// ── 3. 정적 계약: 상시 위젯 단일 게임 ──────────────────────────────────────────
check('widget unified toss manager', widget.includes('function widgetTossOpen(opts)') && widget.includes('function widgetTossActive()') && widget.includes('function widgetTossWaitDone()') && widget.includes('function widgetTossEnded()') && widget.includes('function widgetTossRemove()'));
check('widget reuses active game and never auto-exits on answer', widget.includes('if (widgetTossActive()) {') && !widget.includes('finishWidgetToss') && widget.includes("if (gen !== chatGen) return;\n        // v2.02.19: 답이 도착해도 토스 게임은 끊지 않는다 — 같은 게임을 그대로 이어 간다.\n        widgetTossWaitDone();"));
check('widget render re-attaches one toss host at the end', widget.includes("if (widgetTossHost) panel.appendChild(widgetTossHost);") && widget.includes("host.className = 'beagu-bw-toss-host'"));
check('widget v202219 cache keys', widget.includes('/js/beagu-bolly-toss-v1.js?v=20261231-btfull1') && widget.includes('/styles/beagu-bolly-toss-v1.css?v=20261228-v202231c') && widget.includes('/styles/beagu-bolly-widget-v1.css?v=20261230-v202238p'));
check('widget css styles toss host, old bubble slot css gone', widgetCss.includes('.beagu-bw-toss-host{') && !widgetCss.includes('.beagu-bw-msg.bot.has-toss'));
{
  let c = 0;
  for (const f of fs.readdirSync(root).filter((x) => x.endsWith('.html'))) if (read(f).includes('beagu-bolly-widget-v1.js?v=20261230-v202238p')) c += 1;
  check('45 pages carry v202219 widget key', c === 45); // v2.02.28f 41→43 · v2.02.28l participate 44 · v2.02.30d teacher-bolly-toss 45
}

// ── 4. VM: 토스 엔진 시뮬레이션 — 준비 → 타격 → 낙하 패배 → 다시 도전 → 생존 적립 → 종료 ──
function makeNode(tag) {
  const node = {
    tagName: String(tag || 'div').toUpperCase(),
    children: [], attrs: {}, dataset: {}, style: {}, listeners: {}, _text: '', _className: '',
    offsetWidth: 0, offsetTop: 0, clientWidth: 0, clientHeight: 0, isConnected: true, parentNode: null,
  };
  const set = new Set();
  node.classList = {
    add: (...c) => { for (const x of c) set.add(x); },
    remove: (...c) => { for (const x of c) set.delete(x); },
    contains: (c) => set.has(c),
    toggle: (c, f) => { if (f === undefined) { if (set.has(c)) set.delete(c); else set.add(c); } else if (f) set.add(c); else set.delete(c); },
  };
  Object.defineProperty(node, 'className', { get: () => node._className, set: (v) => { node._className = String(v); } });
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
function hasCls(node, cls) { return String(node.className || '').split(/\s+/).includes(cls) || node.classList.contains(cls); }

function runEngine({ touch = false } = {}) {
  const created = [];
  const docStub = {
    createElement: (tag) => { const n = makeNode(tag); created.push(n); return n; },
    createElementNS: (ns, tag) => { const n = makeNode(tag); created.push(n); return n; },
    createTextNode: (t) => ({ textContent: String(t) }),
  };
  let now = 1000;
  let rafSeq = 0;
  const rafs = new Map();
  const fetches = [];
  const storage = new Map([['beagu-level-session-v1', 'a'.repeat(64)]]);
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
  vm.runInContext(engineSrc, ctx, { filename: 'beagu-bolly-toss-v1.js' });
  const engine = winStub.BeaguBollyToss;
  const container = makeNode('div');
  let ended = 0;
  const ctrl = engine.mount(container, { stageLabel: '테스트', onEnd: () => { ended += 1; } });
  const find = (cls) => created.find((n) => hasCls(n, cls));
  const ball = find('toss-ball');
  const restartBtn = find('toss-restart');
  const endBtn = find('toss-end');
  const status = find('toss-status');
  const arena = find('toss-arena');
  const step = (ms) => {
    now += ms;
    const cbs = [...rafs.values()];
    rafs.clear();
    for (const cb of cbs) cb(now);
  };
  return { engine, ctrl, container, created, ball, restartBtn, endBtn, status, arena, fetches, step, get ended() { return ended; }, get now() { return now; } };
}

(async () => {
  // 4-1) 데스크탑(클릭) — 준비 상태에서 가만히 두면 지지 않는다.
  {
    const env = runEngine({ touch: false });
    const s0 = env.ctrl.getState();
    check('engine initial state is ready', s0.state === 'ready' && s0.lost === false && s0.hits === 0 && s0.balls.length === 1);
    check('engine has exactly one ball element', env.created.filter((n) => hasCls(n, 'toss-ball')).length === 1);
    check('engine has no hand elements', !env.created.some((n) => hasCls(n, 'toss-hands')));
    check('desktop attaches pointerdown (mouse) and keyboard click fallback (#131)', (env.ball.listeners.pointerdown || []).length === 1 && (env.ball.listeners.click || []).length === 1);
    check('engine always has the end button', !!env.endBtn && env.endBtn.textContent === '종료하기');
    for (let i = 0; i < 120; i += 1) env.step(16); // ~1.9초 방치
    check('idle ready state never loses', env.ctrl.getState().state === 'ready' && env.ctrl.getState().lost === false);
    // 첫 타격 → live
    const click = (type) => (env.ball.listeners[type] || []).forEach((fn) => fn({ pointerType: 'mouse', preventDefault() {} }));
    click('click');
    const s1 = env.ctrl.getState();
    check('first click starts play (live) and counts a toss', s1.state === 'live' && s1.hits === 1);
    // 프레임을 돌려 낙하 → 하단 채팅창에 닿으면 패배
    let sawBounceAfterHit = s1.balls[0].vy < 0;
    for (let i = 0; i < 400 && env.ctrl.getState().state === 'live'; i += 1) env.step(16);
    const s2 = env.ctrl.getState();
    check('bump sends the Bolly upward', sawBounceAfterHit);
    check('untouched Bolly falls to the bottom chat boundary and loses', s2.state === 'lost' && s2.lost === true);
    check('loss shows 패배 message and 다시 도전 button', env.status.textContent.includes('패배') && env.restartBtn.style.display === '' && hasCls(env.status, 'is-lost'));
    check('lost ball rests at the floor', s2.balls[0].y === s2.floorY);
    // 「다시 도전」
    (env.restartBtn.listeners.click || []).forEach((fn) => fn({ preventDefault() {} }));
    const s3 = env.ctrl.getState();
    check('restart returns to ready with a fresh count', s3.state === 'ready' && s3.hits === 0 && env.restartBtn.style.display === 'none');
    // 이번에는 계속 쳐서 10초를 넘긴다 → toss_award 1회
    let guard = 0;
    while (guard < 4000) {
      guard += 1;
      const st = env.ctrl.getState();
      if (st.state !== 'live') (env.ball.listeners.click || []).forEach((fn) => fn({ pointerType: 'mouse', preventDefault() {} }));
      // 바닥에 가까워지면 친다
      const b = env.ctrl.getState().balls[0];
      if (b.y > env.ctrl.getState().floorY * 0.55) (env.ball.listeners.click || []).forEach((fn) => fn({ pointerType: 'mouse', preventDefault() {} }));
      env.step(16);
      if (env.fetches.length >= 1 && env.ctrl.getState().state === 'live' && guard > 700) break;
    }
    check('surviving 10s awards via toss_award once', env.fetches.length === 1 && env.fetches[0].body.action === 'toss_award' && /^tr-/.test(env.fetches[0].body.round_id || ''));
    const sa = env.ctrl.getState();
    check('bounces stay inside stage walls', sa.balls[0].x >= 0 && sa.balls[0].x <= sa.stageW - sa.ballSize);
    // 「종료하기」 → exit → stop → onEnd
    (env.endBtn.listeners.click || []).forEach((fn) => fn({ preventDefault() {} }));
    await new Promise((r) => setTimeout(r, 520));
    const st4 = env.ctrl.getState();
    check('end button exits, stops and calls onEnd', st4.stopped === true && env.ended === 1 && !env.container.children.includes(env.arena));
  }

  // 4-2) 모바일(터치) — pointerdown(터치)로 토스, 외장 키보드·보조기기 click(detail=0)은 1회, 터치 뒤 호환 click은 무시 (v2.02.21)
  {
    const env = runEngine({ touch: true });
    check('touch device attaches pointerdown and an assistive click fallback', (env.ball.listeners.pointerdown || []).length === 1 && (env.ball.listeners.click || []).length === 1);
    (env.ball.listeners.pointerdown || []).forEach((fn) => fn({ pointerType: 'mouse', preventDefault() {} }));
    check('mouse pointerdown ignored on touch device', env.ctrl.getState().state === 'ready' && env.ctrl.getState().hits === 0);
    (env.ball.listeners.pointerdown || []).forEach((fn) => fn({ pointerType: 'touch', preventDefault() {} }));
    check('touch pointerdown bumps the Bolly', env.ctrl.getState().state === 'live' && env.ctrl.getState().hits === 1);
    // 터치 직후 따라오는 호환 click(포인터 종류 touch·detail 1)은 두 번 세지 않는다
    (env.ball.listeners.click || []).forEach((fn) => fn({ pointerType: 'touch', detail: 1, preventDefault() {} }));
    (env.ball.listeners.click || []).forEach((fn) => fn({ pointerType: '', detail: 1, preventDefault() {} }));
    check('compatibility click after touch does not double count', env.ctrl.getState().hits === 1);
    env.step(800);
    (env.ball.listeners.click || []).forEach((fn) => fn({ pointerType: '', detail: 0, preventDefault() {} }));
    check('assistive click (detail 0) bumps once even on touch device', env.ctrl.getState().hits === 2);
    env.ctrl.stop();
  }

  console.log('PASS: bolly toss single-bolly v2.02.19 (' + passed + ' checks)');
})().catch((e) => { console.error(e); process.exit(1); });
