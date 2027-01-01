'use strict';
/* v20270101-volleyfun · 선생님배구 재미 개선 계약(브라우저·네트워크 없음)
 *  1) WebAudio 합성 효과음 모듈(js/volley-fx-v1.js)이 외부 파일·네트워크 없이 13종 소리를 합성하고,
 *     🔊/🔇 토글(localStorage 새 키 beagu-volley-duel-sound-v1)과 close 를 제공한다.
 *  2) 컴퓨터 대결: 같은 소리·판정/파티클/점수 팝/스트릭·매치포인트 배너/랠리 수 — 그림·소리만 바꾼다.
 *  3) 1:1 대결: sfx 모듈·효과음 토글 버튼·impact/점수/단계 소리 — 엔진(r15)·공식 기록(r16)·전송(r12)은 무변경.
 *  4) 렌더러(r11): 가짜 캔버스로 스냅샷을 그려 배지·팝·배너·랠리 글자가 실제로 그려지고 스냅샷을 바꾸지 않는다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { pathToFileURL } = require('node:url');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, detail) => { assert.ok(cond, name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 500) : '')); passed += 1; };
const FUN_KEY = '20270101-volleyfun1';

const fx = read('js/volley-fx-v1.js');
const solo = read('teacher-volleyball.html');
const duel = read('teacher-volleyball-duel.html');
const page = read('js/volleyball-pvp/r21/page.mjs');
const renderer = read('js/volleyball-pvp/r11/renderer.mjs');

// ── 1. 효과음 모듈(VM에서 실제로 소리를 만든다) ────────────────────────────
function loadFx(storage, hidden=false) {
  const log = { osc: 0, buffer: 0, freq: [], closed: 0 };
  class FakeAudioContext {
    constructor() { this.state = 'running'; this.currentTime = 0; this.sampleRate = 48000; this.destination = {}; }
    resume() { this.state = 'running'; return Promise.resolve(); }
    close() { log.closed += 1; this.state = 'closed'; return Promise.resolve(); }
    createOscillator() { const o = { type: 'sine', frequency: { setValueAtTime: (f) => { log.osc += 1; log.freq.push(Math.round(f)); }, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }; return o; }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    createBuffer(ch, len) { return { getChannelData() { return new Float32Array(len); } }; }
    createBufferSource() { return { buffer: null, connect() {}, start() { log.buffer += 1; } }; }
    createBiquadFilter() { return { type: '', frequency: { setValueAtTime() {} }, connect() {} }; }
  }
  const sandbox = { window: { AudioContext: FakeAudioContext }, document: { hidden }, localStorage: storage, Math, console };
  sandbox.window.document = sandbox.document;
  vm.createContext(sandbox);
  vm.runInContext(fx, sandbox, { filename: 'volley-fx-v1.js' });
  return { api: sandbox.window.BeaguVolleySfx, log };
}
{
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const { api, log } = loadFx(storage);
  check('효과음 모듈: BeaguVolleySfx.create · 저장 키 beagu-volley-duel-sound-v1', typeof api.create === 'function' && api.STORAGE_KEY === 'beagu-volley-duel-sound-v1' && fx.includes('beagu-volley-duel-sound-v1'));
  check('효과음 모듈: 외부 파일·네트워크 없음(합성만)', !/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|Audio\s*\(|new\s+Image)\b/.test(fx) && !/\.(?:mp3|wav|ogg|m4a)\b/.test(fx));
  const names = ['serve', 'receive', 'toss', 'perfect', 'spike', 'super', 'block', 'net', 'point', 'against', 'warn', 'win', 'lose', 'item'];
  const s = api.create({});
  check('효과음 모듈: unlock 이 AudioContext 를 깨우고(suspended→resume), 재생은 참/거짓을 돌려준다', typeof s.unlock === 'function' && s.unlock() !== null && typeof s.play('serve') === 'boolean');
  s.unlock();
  for (const name of names) { const before = log.osc + log.buffer; assert.equal(s.play(name), true, name); assert.ok(log.osc + log.buffer > before, name + ' 소리 없음'); }
  check('효과음 모듈: 14종 레시피 모두 소리를 만든다(오실레이터·노이즈)', log.osc >= 20 && log.buffer >= 4, log);
  check('효과음 모듈: 모르는 이름은 false', s.play('nope') === false);
  check('효과음 모듈: 🔊/🔇 토글 → localStorage 0/1', s.toggle() === false && storage.getItem('beagu-volley-duel-sound-v1') === '0' && s.isEnabled() === false && s.toggle() === true && storage.getItem('beagu-volley-duel-sound-v1') === '1');
  s.setEnabled(false); const paused = log.osc + log.buffer; s.play('point'); check('효과음 모듈: 끄면 소리를 만들지 않는다', log.osc + log.buffer === paused);
  const restored = api.create({}); check('효과음 모듈: 저장된 끔 상태를 복원', restored.isEnabled() === false); restored.setEnabled(true);
  // document.hidden 이면 조용하다
  const hiddenBox = loadFx(storage, true); const hfx = hiddenBox.api.create({}); hfx.unlock(); hfx.play('serve');
  check('효과음 모듈: 페이지가 숨겨져 있으면 소리를 내지 않는다', hiddenBox.log.osc === 0);
  s.close(); check('효과음 모듈: close 가 AudioContext 를 닫는다', log.closed >= 1);
}

// ── 2. 컴퓨터 대결(teacher-volleyball.html) ─────────────────────────────────
check('컴퓨터 대결: 효과음 모듈을 새 키로 싣고 기존 엔진·BGM 키는 그대로',
  solo.includes('<script src="js/volley-fx-v1.js?v=' + FUN_KEY + '"></script>') &&
  solo.includes('js/beagu-bolly-toss-v1.js') === false &&
  solo.includes('js/arcade-fire-court-bgm-v1.js?v=11119-audio') && solo.includes('js/volley-diamond-special-v1.js?v=13300') && solo.includes('js/volley-touch-v1.js?v=11111'));
check('컴퓨터 대결: 같은 소리 모듈을 기존 🔊 상태(soundOn)에 연결 · unlock · pagehide close',
  solo.includes('const volleySfx=window.BeaguVolleySfx?window.BeaguVolleySfx.create({getContext:()=>bgm.getContext(),isEnabled:()=>soundOn,persist:false}):null;') &&
  solo.includes('if(volleySfx)volleySfx.unlock();') && solo.includes('if(volleySfx)volleySfx.close();'));
check('컴퓨터 대결: 서브·리시브·토스·퍼펙트·스파이크/슈퍼·블록·네트·득점/실점·경고·승리/패배 소리',
  solo.includes('resetPositions();playSfx("serve");') && solo.includes('playSfx(p.side==="left"?"receive":"toss");') &&
  solo.includes('playSfx("perfect");spawnSparks(ball.x,ball.y,"perfect");') && solo.includes('if(bossStrike)playSfx("super");') &&
  solo.includes('playSfx(incoming?"block":"toss");') && solo.includes('if(state.phase==="playing")playSfx("net");') &&
  solo.includes('playSfx(leftWins?"point":"against");') && solo.includes('if(state.leftScore===24||state.rightScore===24)playSfx("warn");') &&
  solo.includes('playSfx(won?"win":"lose");') && solo.includes('playSfx("warn");') && solo.includes('volleySfx.play(superSpike?"super":"spike")'));
check('컴퓨터 대결: 타격 파티클·화면 흔들림(기존 impact 위에 배지·색)',
  solo.includes('function spawnSparks(x,y,kind){') && solo.includes('spawnSparks(ball.x,ball.y,bossStrike?"super":"spike");') &&
  solo.includes('spawnSparks(ball.x,ball.y,"super")') && solo.includes('for(const spark of state.sparks){'));
check('컴퓨터 대결: 스트릭 배너·매치포인트 배너·점수 팝·랠리 수·승패 배너',
  solo.includes('setBanner("🔥 "+state.winStreak+"연속 득점!","streak")') && solo.includes('setBanner("🏁 매치포인트!","match")') &&
  solo.includes('setBanner("⚠ 상대 매치포인트!","warn")') && solo.includes('state.scorePop=leftWins?"+"+POINT_GAIN:"−"+POINT_LOSS;state.scorePopFrames=48;') &&
  solo.includes('state.rallyHits+=1;') && solo.includes('"🔥 랠리 "+state.rallyHits+"회"') &&
  solo.includes('setBanner(won?"🏆 승리!":"💪 아쉬운 패배 — 다음 판에!",won?"win":"lose");state.bannerFrames=110;') &&
  solo.includes('"🔥 랠리 "+rally.toFixed(1)+"초"') === false);
check('컴퓨터 대결: 연출 타이머는 step 머리에서만 줄고 점수 계산식·판정식은 그대로',
  solo.includes('if(state.bannerFrames>0)state.bannerFrames--;') && solo.includes('if(state.scorePopFrames>0)state.scorePopFrames--;') &&
  solo.includes('state.leftScore++;') && solo.includes('if(precise){') && solo.includes('state.hitStopFrames=bossStrike?4:3;') &&
  solo.includes('hitBall.vx=(incoming?(state.rescueUsed?8.3:10.2):') && solo.includes('state.winStreak++;'));

// ── 3. 1:1 대결(선생님배구 1.0) ─────────────────────────────────────────────
check('대결: 효과음 토글(🔊) 버튼·효과음 모듈 태그 · 캐시 키 ' + FUN_KEY,
  duel.includes('<div class="duel-head"><h1>🏐 선생님 배구</h1><button type="button" id="duel-sound" class="duel-sound" aria-label="효과음 끄기" aria-pressed="true">🔊</button></div>') &&
  duel.includes('<script src="js/volley-fx-v1.js?v=' + FUN_KEY + '"></script>') && duel.includes('styles/volleyball-duel-v1.css?v=' + FUN_KEY));
check('대결 page: 같은 소리 모듈 · 토글(localStorage) · 첫 포인터/키에 unlock · dispose 에서 close',
  page.includes('const sfx=win.BeaguVolleySfx?win.BeaguVolleySfx.create({}):null;') && page.includes('soundBtn?.addEventListener("click",()=>{if(!sfx)return;sfx.toggle();paintSound();') &&
  page.includes('doc.addEventListener("pointerdown",unlockSfx,{capture:true});doc.addEventListener("keydown",unlockSfx,{capture:true});') && page.includes('if(sfx)sfx.close();'));
check('대결 page: impact(charged→super·spike→spike·precise→perfect·그 외 리시브/토스) · onEffect(ally_hit→block·super_ready→warn·item)',
  page.includes('playSfx(e?.charged?"super":e?.spike?"spike":e?.precise?"perfect":e?.side==="left"?"receive":"toss");') &&
  page.includes('onEffect:e=>{playSfx(e?.kind==="ally_hit"?"block":e?.kind==="super_ready"?"warn":"item");}'));
check('대결 page: 점수·단계 변화에서만 소리(득점/실점·매치포인트 경고·서브·승리/패배)',
  page.includes('function fxFromState(s){') && page.includes('playSfx(s.leftScore===24?"warn":"point")') && page.includes('playSfx(s.rightScore===24?"warn":"against")') &&
  page.includes('if(s.phase==="playing"&&prev.phase!=="playing")playSfx("serve");') && page.includes('if(s.phase==="finished"&&prev.phase!=="finished")playSfx(s.leftScore===25?"win":"lose");'));
check('대결: 엔진(r15)·전송(r12)·공식기록(r16)·로비(r27) 무변경(소리·그림만)',
  ['js/volleyball-pvp/r15/engine.mjs', 'js/volleyball-pvp/r15/features.mjs', 'js/volleyball-pvp/r15/match.mjs', 'js/volleyball-pvp/r15/contract.mjs', 'js/volleyball-pvp/r12/transport.mjs', 'js/volleyball-pvp/r16/duel-api.mjs', 'js/volleyball-pvp/r27/gateway-http.mjs']
    .every((p) => !read(p).includes('BeaguVolleySfx') && !read(p).includes('playSfx') && !read(p).includes('volley-fx')) &&
  read('js/volleyball-pvp/r15/engine.mjs').includes('export function engine({onPoint=()=>{},onFinish=()=>{},onImpact=()=>{},onEffect=()=>{},random=Math.random}={})') &&
  read('js/volleyball-pvp/r15/match.mjs').includes('const local=makeEngine({onImpact:e=>{impact(e);if(role==="host"&&validImpact(e))send("point",{type:"impact",...e});}});') &&
  read('js/volleyball-pvp/r15/engine.mjs').includes('onImpact({side:p.side,spike,precise,charged,x:b.x,y:b.y});'));
check('대결 renderer: 파티클·판정 배지·점수 팝·스트릭/매치포인트/승패 배너·랠리 — 상태를 바꾸지 않는다',
  renderer.includes('function spawnImpact(e){') && renderer.includes('particles.push(') && renderer.includes('impactBadge={text:"⚡ SUPER SPIKE!",kind}') &&
  renderer.includes('"✨ PERFECT!"') && renderer.includes('pops.push({text:(mine?"+":"−")+gained,mine,frame:s.frame});') &&
  renderer.includes('"🔥 "+streakCount+"연속 득점!"') && renderer.includes('"🏁 매치포인트!"') && renderer.includes('"⚠ 상대 매치포인트!"') &&
  renderer.includes('"🔥 랠리 "+rally.toFixed(1)+"초"') && renderer.includes('s.leftScore===25?"🏆 승리!":"💪 아쉬운 패배…"') &&
  !/[^.\w]s\.(leftScore|rightScore|phase|balls|frame)\s*=(?!=)/.test(renderer) && renderer.includes('export function makeRenderer'));

// ── 4. 렌더러를 가짜 캔버스로 실제로 그려 본다 ──────────────────────────────
function fakeCtx() {
  const labels = [];
  const grad = { addColorStop() {} };
  const ctx = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: '', globalAlpha: 1, shadowColor: '', shadowBlur: 0, shadowOffsetY: 0,
    fillRect() {}, clearRect() {}, beginPath() {}, ellipse() {}, fill() {}, arc() {}, moveTo() {}, lineTo() {}, stroke() {}, save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, quadraticCurveTo() {}, roundRect() {}, createLinearGradient: () => grad,
    fillText(text) { labels.push(String(text)); }
  };
  return { ctx, labels };
}
function snapshot(over) {
  return { frame: 0, phase: 'playing', leftScore: 0, rightScore: 0, left: { x: 210, y: 420, mini: false }, right: { x: 690, y: 420, mini: false }, balls: [{ x: 450, y: 250, vx: 2, vy: -2, spin: 0, trail: [] }], effects: null, ...over };
}
(async () => {
  const { makeRenderer } = await import(pathToFileURL(path.join(root, 'js/volleyball-pvp/r11/renderer.mjs')).href);
  const { ctx, labels } = fakeCtx();
  const r = makeRenderer(ctx);
  let f = 1;
  const draw = (over) => { r.draw(snapshot({ frame: f++, ...over })); };
  draw({});
  // 슈퍼 스파이크 impact → 배지 + 파티클 + 화면 흔들림
  r.impact({ side: 'left', spike: true, precise: false, charged: true, x: 320, y: 300 });
  draw({});
  draw({});
  check('렌더러: charged impact → 「⚡ SUPER SPIKE!」 배지·파티클', labels.includes('⚡ SUPER SPIKE!'));
  // 퍼펙트 리시브
  r.impact({ side: 'left', spike: false, precise: true, charged: false, x: 240, y: 330 });
  draw({});
  check('렌더러: precise impact → 「✨ PERFECT!」 배지', labels.includes('✨ PERFECT!'));
  r.impact({ side: 'right', spike: true, precise: false, charged: false, x: 640, y: 300 });
  draw({});
  check('렌더러: spike impact → 「⚡ SPIKE!」 배지', labels.includes('⚡ SPIKE!'));
  // 내 점수 1점 → 점수 팝 +1
  r.impact({ side: 'left', spike: true, precise: false, charged: false, x: 400, y: 280 });
  draw({ leftScore: 1, rightScore: 0, phase: 'point' });
  check('렌더러: 득점 → 점수 팝 「+1」·득점 표시', labels.includes('+1') && labels.includes('득점! 1 : 0'));
  draw({ leftScore: 1, rightScore: 0, phase: 'playing' });
  for (let i = 0; i < 6; i++) draw({ leftScore: 1, rightScore: 0, phase: 'playing' });
  draw({ leftScore: 2, rightScore: 0, phase: 'point' });
  check('렌더러: 2연속 득점 → 「🔥 2연속 득점!」 배너', labels.includes('🔥 2연속 득점!'));
  // 상대 득점 → 실점 팝(−) + 스트릭 리셋
  draw({ leftScore: 2, rightScore: 1, phase: 'point' });
  check('렌더러: 실점 → 점수 팝 「−1」', labels.includes('−1'));
  draw({ leftScore: 2, rightScore: 1, phase: 'playing' });
  draw({ leftScore: 24, rightScore: 1, phase: 'point' });
  check('렌더러: 24점 → 「🏁 매치포인트!」 배너', labels.includes('🏁 매치포인트!'));
  draw({ leftScore: 24, rightScore: 1, phase: 'playing' });
  draw({ leftScore: 24, rightScore: 24, phase: 'point' });
  check('렌더러: 상대 24점 → 「⚠ 상대 매치포인트!」 배너', labels.includes('⚠ 상대 매치포인트!'));
  draw({ leftScore: 24, rightScore: 24, phase: 'playing' });
  // 랠리가 1.5초 넘게 이어지면 랠리 수 표시
  for (let i = 0; i < 130; i++) draw({ leftScore: 24, rightScore: 24, phase: 'playing' });
  check('렌더러: 긴 랠리 → 「🔥 랠리 N.N초」 표시', labels.some((t) => /^🔥 랠리 \d+\.\d초$/.test(t)));
  draw({ leftScore: 25, rightScore: 24, phase: 'finished' });
  check('렌더러: 경기 종료 → 「🏆 승리!」 오버레이 · 점수', labels.includes('🏆 승리!') && labels.includes('25 : 24'));
  draw({ leftScore: 20, rightScore: 25, phase: 'finished' });
  check('렌더러: 패배 오버레이', labels.includes('💪 아쉬운 패배…'));
  // 스냅샷 불변
  const snap = snapshot({ leftScore: 1, rightScore: 0, phase: 'playing' });
  const copy = JSON.stringify(snap); r.impact({ side: 'left', spike: true, precise: false, charged: false, x: 300, y: 200 }); r.draw(snap);
  check('렌더러: draw/impact 가 스냅샷 객체를 바꾸지 않는다', JSON.stringify(snap) === copy);

  // 대결 page.mjs 의 소리·그리기 배선이 만든 엔진을 바꾸지 않는지(정적)
  check('대결 page: onEffect 래퍼는 원래 engine 옵션을 그대로 넘긴다', page.includes('makeEngine:opts=>$engine({...opts,onEffect:e=>') && page.includes('renderer.impact(e);playSfx('));
  console.log('PASS v20270101 volleyfun contract (' + passed + ' checks)');
})().catch((e) => { console.error(e); process.exit(1); });
