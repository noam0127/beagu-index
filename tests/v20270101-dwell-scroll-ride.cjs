'use strict';
/*
 * v2.02.44(로컬 후보 · 2027-01-01 dwell3) 체류 배구공 정적 계약 —
 *  A. 스크롤 상자 걸림 물리(석담님 #68889) : 화면 아래에서 올라오는 상자 윗면에 공이 걸려 위로 밀려 올라가고,
 *     윗면이 화면 위쪽 안전선을 넘으면 중력으로 떨어져 다음 상자·바닥 레인에 내려앉는다. 스크롤 업이면 따라 내려온다.
 *     scroll(passive) + rAF 안에서만 측정, 상자 후보는 로드·리사이즈·DOM 변동 때만 다시 고른다. 기존 잡기·적립 규칙 불변.
 *  B. 위젯 볼리가 공을 채 가는 연출(석담님 #68911) : 잡는 순간 위젯 FAB(#beaguBwFab) 좌표로 복제 공이 포물선 비행
 *     (z-index 2050 · pointer-events none · 0.44s) → 도착 무렵 FAB 「채 가기」 튕김. 적립 요청은 애니를 기다리지 않고 즉시.
 *     위젯이 없거나 reduced-motion 이면 제자리 팝 폴백. 위젯 파일(beagu-bolly-widget-v1.js)은 건드리지 않는다.
 *  C. 바구니 도착 시점 +1 연출(석담님 #69044 · dwell3) : 적립 요청(requestAward)은 잡는 즉시 발사하되,
 *     화면의 +1 🏐 팝·위젯 🧺 바구니 연출(announceGain)·토스트는 비행 도착(FLY_MS 0.44s)과 서버 응답이
 *     모두 끝난 뒤 Promise.all([flightDone, awardPromise]) 로 한꺼번에 터뜨린다(presentAward).
 *     비행이 없는 페이지(위젯 없음·reduced-motion)는 응답 즉시 제자리 표시.
 *  D. 획득 토스트 한 줄(석담님 #69323 · dwell4) : 잡아서 적립되면 하단 토스트는 「배구공 획득!」 한 줄만.
 *     경험치·체류·+1·남은 공 문구 없음. 버튼 이름표·로그인 안내·일일 한도 안내도 '배구공'으로만.
 * 브라우저 실측은 tests/v20270101-dwell-scroll-ride-browser.cjs.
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

const KEY = '20270101-dwell4';
const TOUR_KEY = '20270101-tour2';
const WIDGET_KEY = '20270101-bollyfold1';
const SCRIPT = 'js/beagu-dwell-ball-v1.js';
const TAG = '<script defer src="' + SCRIPT + '?v=' + KEY + '"></script>';
const js = read(SCRIPT);
const htmlFiles = fs.readdirSync(root).filter((x) => x.endsWith('.html')).sort();
const withTag = htmlFiles.filter((f) => read(f).includes(SCRIPT));
const withTour = htmlFiles.filter((f) => read(f).includes('js/beagu-first-visit-tour-v1.js'));

// ── 1. 캐시 키 ───────────────────────────────────────────────────────────────
{
  check('체류 배구공 새 캐시 키 ' + KEY + ' — 공개 48쪽 정확히 1번', withTag.length === 48 && withTag.every((f) => read(f).split(TAG).length === 2));
  check('둘러보기 태그 바로 뒤에 체류 배구공 태그', withTag.length === withTour.length && withTour.every((f) => read(f).includes('<script defer src="js/beagu-first-visit-tour-v1.js?v=' + TOUR_KEY + '"></script>\n' + TAG)));
  check('옛 체류 배구공 키(20270101-v202244a) 잔존 0', !htmlFiles.some((f) => read(f).includes('js/beagu-dwell-ball-v1.js?v=20270101-v202244a')));
  check('볼리 위젯 키는 그대로 ' + WIDGET_KEY + '(다른 브랜치 수정 영역 — HTML/위젯 파일 건드리지 않음)', htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=' + WIDGET_KEY)).length === 46);
}

// ── 2. 스크롤 상자 걸림 물리 ──────────────────────────────────────────────────
{
  check('scroll·resize 는 passive 리스너로 표시만 하고, 측정은 rAF frame 안에서만', js.includes("window.addEventListener('scroll', onScroll, { passive: true });") && js.includes("window.addEventListener('resize', onResize, { passive: true });") && js.includes('if (!surf || scrollDirty || frameNo % 4 === 0) {') && js.includes('surf = measureRideSurfaces(rideCands, vw, vh, SAFE_TOP, prevTops);'));
  check('공이 사라질 때 scroll·resize 리스너·MutationObserver 정리(state.cleanup)', js.includes('state.cleanup = () => {') && js.includes("window.removeEventListener('scroll', onScroll);") && js.includes('mo.disconnect();') && js.includes('if (s.cleanup) { try { s.cleanup(); } catch (_) {} }'));
  check('상자 후보는 500ms 간격으로만 다시 고르고(DOM 변동·리사이즈 때만), 스크롤로는 다시 고르지 않는다', js.includes('if (collectDirty && Date.now() - rideCollectedAt > 500) {') && js.includes('rideCands = collectRideCandidates();') && js.includes('new MutationObserver(() => { collectDirty = true; })'));
  check('후보 선택자: section·article·details·table·card/panel/box·region·공지·footer', js.includes("'main section', 'main article', 'main details', 'main table', 'main form',") && js.includes("'[class*=\"card\"]', '[class*=\"panel\"]', '[class*=\"box\"]', '[role=\"region\"]'") && js.includes("'.beagu-home-notice', 'footer'"));
  check('제외: 투명·숨김·fixed/sticky·위젯·모달·오버레이·토스트·웹투어 + 껍데기(WRAPPER_RE)·MAIN·화면 높이 92% 초과', js.includes("if (tag === 'MAIN' || tag === 'BODY' || tag === 'HTML') continue;") && js.includes('if (el.closest(RIDE_SKIP)) continue;') && js.includes("if (cs.position === 'fixed' || cs.position === 'sticky') continue;") && js.includes('if (r.height > vh * 0.92) continue;') && js.includes('if (WRAPPER_RE.test(cls)) continue;'));
  check('윗면 측정: 직전 프레임 윗면(prevTops) 기억 · 헤더 위로 간 상자(top < safeTop)는 지지면에서 뺀다 · 같은 윗면 카드 우선', js.includes('const prevTop = prevTops.has(el) ? prevTops.get(el) : top;') && js.includes('prevTops.set(el, top);') && js.includes('if (top < safeTop) continue;') && js.includes('else if (s.card && !list[dup].card) list[dup] = s;'));
  check('안전선 SAFE_TOP: 헤더 아래 + 공 높이, 최소 84px', js.includes('const SAFE_TOP = Math.max(84, Math.min(170, headerBottom + BALL));') && js.includes('const headerBottom = fixedHeaderBottom(vw);'));
  check('걸려 올라가기: 지지면 윗면을 그대로 따라 올라간다(y = supportTop - r, 위로 밀리면 접촉 클램프)', js.includes('const supportTop = cur.floor ? floor.top : Math.min(cur.top, floor.top);') && js.includes('if (y + r >= supportTop) {') && js.includes('y = supportTop - r;'));
  check('올라올 때 살짝 튀는 스프링(시각적 bob): liftV>70 · 420ms 간격 제한 · 스프링 감쇠', js.includes('const liftV = (cur.prevTop - supportTop) / dt;') && js.includes('if (liftV > 70 && now - lastPop > 420) { bobV = Math.min(bobV, -Math.min(200, liftV * 0.24)); lastPop = now; }') && js.includes('bobV += (-bob * 150 - bobV * 17) * dt;') && js.includes("translate3d(' + (x - r).toFixed(1) + 'px,' + (y + bob - r).toFixed(1) + 'px,0) rotate(' + rot.toFixed(1) + 'deg)'"));
  check('안전선 위로 지나가면 툭 떨어짐: 지지면 상실 → drop + 중력 · 착지 임팩트>300 이면 작은 바운스(-impact*0.32)', js.includes("// 상자가 사라졌거나 윗면이 안전선(headers 아래) 위로 지나갔다 → 툭 떨어진다(중력)") && js.includes("phase = 'drop'; skip = null; bounces = 0; cur = null; vx = dir * 120; vy = 30;") && js.includes('if (impact > 300) { vy = -impact * 0.32; } else { vy = 0; }'));
  check('스크롤 업: 지지면이 아래로 빠져나가면(>1.5px) 중력 낙하로 전환', js.includes("} else if (supportTop - (y + r) > 1.5) {") && js.includes('phase = \'drop\'; skip = null; bounces = 0; vx = dir * ROLL_SPEED * 0.5; cur = null;'));
  check('아래에서 올라온 새 상자가 공 바닥을 추월하면 그 윗면으로 갈아탄다(바닥 레인 → 상자)', js.includes('const takeover = null;') === false && js.includes('let takeover = null;') && js.includes('if (!(s.prevTop >= nbRoll - 1.5)) continue;') && js.includes('if (takeover) { cur = takeover; y = takeover.top - r; vy = 0; bounces = 0; }'));
  check('자유 낙하 착지: 이번 프레임 교차(top >= prevBottom-1.5) 또는 빠른 스크롤에 상자가 추월(prevTop >= prevBottom-1.5) · 가장 가까운 윗면', js.includes('const crossed = s.top >= prevBottom - 1.5 || s.prevTop >= prevBottom - 1.5;') && js.includes('if (!land || s.top > land.top) land = s;') && js.includes('y = land.top - r;'));
  check('바닥 레인은 화면 전체 폭으로 받쳐 화면 밖으로 떨어지지 않는다 · 굴러갈 때는 FAB 자리(96px) 비켜 부딪히면 방향 전환', js.includes('if (!land && nb >= floor.top && x >= floor.left && x <= vw - r - 2) land = floor;') && js.includes('if (dir > 0 && x >= rightLimit) { x = rightLimit; dir = -1; }') && js.includes('if (!cur.floor && cur.top > floor.top - 0.5 && x >= floor.left + 2 && x <= vw - r - 2) { cur = floor; }') && js.includes('const floor = { left: 4, right: vw - (hasWidgetFab() ? 96 : 8)'));
  check('가로 굴러가기·회전·모서리 낙하 그대로(ROLL_SPEED·rot·rightLimit/leftLimit·skip=cur)', js.includes('const ROLL_SPEED = 165;') && js.includes('rot += (dx / ROLL_R) * (180 / Math.PI);') && js.includes('const rightLimit = cur.floor ? cur.right - r : Math.min(cur.right - 2, vw - r - 2);') && js.includes('x = rightLimit; phase = \'drop\'; skip = cur; vx = dir * 150; vy = 40;'));
  check('prefers-reduced-motion: 물리·걸림 없이 카드 윗면 고정(.is-still) 그대로', js.includes("if (REDUCED) {") && js.includes("btn.classList.add('is-still');") && js.indexOf("if (REDUCED) {") < js.indexOf('const SAFE_TOP = Math.max(84'));
  check('기존 잡기 계약 그대로: pointerdown·click·click 삼킴 가드·44px·aria-label·z-index 1900·적립 규칙(90초·5분·하루 12·EXP 0)', js.includes("if (typeof window.PointerEvent !== 'undefined') btn.addEventListener('pointerdown', onPress);") && js.includes("btn.addEventListener('click', onCatch);") && js.includes("if (ev && ev.type && ev.type !== 'click') armClickGuard();") && js.includes('const BALL = 44;') && js.includes('const FIRST_MS_DEFAULT = 90 * 1000;') && js.includes('const EVERY_MS_DEFAULT = 300 * 1000;') && js.includes("action: 'stay_ball_award', round_id: roundId") && js.includes('z-index:1900;pointer-events:auto;touch-action:none;'));
  check('시험용 상태 훅에 물리 디버그(db.phase·curTop·safeTop)·정리 함수 추가 · 네트워크는 beagu-level-api 하나', js.includes('state.dbg = { phase, x:') && js.includes('curTop: cur ? Math.round(cur.top * 10) / 10 : null') && js.includes('safeTop: SAFE_TOP') && (js.match(/fetch\(/g) || []).length === 1);
}

// ── 3. 위젯 볼리가 공을 채 가는 연출 ──────────────────────────────────────────
{
  check('위젯 FAB DOM(#beaguBwFab /.beagu-bw-fab) 좌표만 읽는다 — 위젯 파일 수정 없음', js.includes("const fab = document.querySelector('#beaguBwFab') || document.querySelector('.beagu-bw-fab');") && !js.includes('beaguBwFab.style') && !js.includes('BeaguBollyWidget.fly'));
  check('FAB 이 보이는지(display·visibility·opacity·화면 안) 확인 후 중심 좌표 반환', js.includes('function widgetFabTarget() {') && js.includes("if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0)) return null;") && js.includes("if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return null;") && js.includes('return { el: fab, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };'));
  check('복제 공(.beagu-db-fly) 포물선 비행: 위로 뜬 2차 베지어 · 14키프레임 · 0.44s(FLY_MS) · scale 1→0.44 · rotate', js.includes("el.className = 'beagu-db-fly';") && js.includes('const x1 = dx * 0.34, y1 = Math.min(-lift, dy * 0.5);') && js.includes('const N = 14, frames = [];') && js.includes("const u = Math.pow(p, 1.45);") && js.includes('const scale = 1 - 0.56 * u;') && js.includes('const FLY_MS = 440;') && js.includes("{ duration: FLY_MS, easing: 'linear', fill: 'forwards' }") && js.includes('setTimeout(clean, 900);'));
  check('비행 요소 CSS: fixed · z-index 2050(위젯 2000 위 · 모달 2100 아래) · pointer-events none · will-change', js.includes("'.beagu-db-fly{position:fixed;left:0;top:0;width:44px;height:44px;") && js.includes('z-index:2050;pointer-events:none;') && js.includes('will-change:transform,opacity}'));
  check('도착 무렵 위젯 버튼 「채 가기」 튕김(.beagu-db-fab-grab): scale 1→1.18→0.95→1 (0.42s) — 400ms 뒤 부착·620ms 뒤 제거', js.includes('setTimeout(() => bounceWidgetFab(target.el), 400);') && js.includes("fabEl.classList.add('beagu-db-fab-grab');") && js.includes("'.beagu-db-fab-grab{animation:beaguDbFabGrab .42s cubic-bezier(.3,1.5,.5,1) both}'") && js.includes('@keyframes beaguDbFabGrab{0%{transform:scale(1)}38%{transform:scale(1.18)}66%{transform:scale(.95)}100%{transform:scale(1)}}'));
  check('잡는 순간 즉시 발사: 적립 요청(requestAward)은 비행을 기다리지 않는다 · 비행 중 원래 공은 .is-flown(투명·pointer-events none)', js.includes('const flying = !!(target && flyBallToWidget(cx, cy, rot, target));') && js.includes("try { btn.classList.add('is-flown'); } catch (_) {}") && js.includes('const awardPromise = requestAward(state.roundId);') && !js.includes('void award(') && js.includes("'.beagu-db-ball.is-flown{opacity:0;pointer-events:none}'"));
  check('바구니 도착 시점 +1(석담님 #69044): 비행 도착(0.44s)과 서버 응답을 Promise.all 로 기다린 뒤 +1 팝·🧺 바구니 연출·토스트를 한꺼번에(presentAward) · 비행 없으면 응답 즉시', js.includes('const flightDone = flying ? new Promise((resolve) => { setTimeout(resolve, FLY_MS); }) : Promise.resolve();') && js.includes('Promise.all([flightDone, awardPromise]).then((pair) => {') && js.includes('presentAward(pair[1], flying ? target.cx : cx, flying ? target.cy - 26 : cy);') && js.includes('async function requestAward(roundId) {') && js.includes('function presentAward(r, cx, cy) {') && js.indexOf('popGain(cx, cy);') > js.indexOf('function presentAward(r, cx, cy) {') && js.indexOf("announceGain({ balls: 1, exp: 0 })") > js.indexOf('function presentAward(r, cx, cy) {') && js.indexOf("showToast('배구공 획득!', { holdMs: 3000 })") > js.indexOf('function presentAward(r, cx, cy) {'));
  check('실패·한도·로그인 안내도 presentAward 안에서만 표시(비행 중 미리 뜨지 않는다) · requestAward 는 fetch·파싱만', js.indexOf('async function requestAward(roundId) {') < js.indexOf('function presentAward(r, cx, cy) {') && !js.slice(js.indexOf('async function requestAward(roundId) {'), js.indexOf('function presentAward(r, cx, cy) {')).includes('showToast(') && js.includes("if (r.kind === 'noauth')") && js.includes("if (r.kind === 'neterr')") && js.includes("action: 'stay_ball_award', round_id: roundId"));
  check('폴백: 위젯이 없거나 REDUCED 면 제자리 팡·+1 🏐 팝(burst·is-caught) + 기존 announceGain 연결 유지', js.includes('const target = REDUCED ? null : widgetFabTarget();') && js.includes("try { btn.classList.add('is-caught'); } catch (_) {}") && js.includes('burst(cx, cy);') && js.includes("window.BeaguBollyWidget.announceGain({ balls: 1, exp: 0 })") && js.includes('function popGain(cx, cy)'));
  check('reduced-motion CSS: 비행·FAB 튕김 애니 없음', js.includes('@media (prefers-reduced-motion:reduce){.beagu-db-fly{display:none}.beagu-db-fab-grab{animation:none}') && js.includes('if (!fabEl || REDUCED) return;') && js.includes('if (!target || REDUCED) return false;'));
  check('획득 토스트 한 줄(석담님 #69323): 「배구공 획득!」만 · 경험치·체류·+1·남은 공 문구 없음 · 서버 정책 변경 없음', js.includes("showToast('배구공 획득!', { holdMs: 3000 })") && !js.includes('경험치 없음') && !js.includes('오늘 남은 공') && !js.includes('체류 배구공 +1') && !js.includes('leftToday') && !fs.readdirSync(path.join(root, 'supabase/migrations')).some((f) => /dwell|scroll_ride|fly/.test(f)));
  check('버튼 이름표·안내 문구 정리(#69323): aria-label·title 「배구공 잡기」 · 로그인 안내 「배구공을 모을 수 있어요」 · 일일 한도 「오늘은 배구공을 다 모았어요」', js.includes("btn.setAttribute('aria-label', '배구공 잡기')") && js.includes("btn.setAttribute('title', '배구공 잡기 🏐')") && js.includes("회원번호로 로그인하면 배구공을 모을 수 있어요 🏐") && js.includes("'오늘은 배구공을 다 모았어요 (하루 '") && !js.includes('체류 배구공 잡기') && !js.includes('체류 배구공을'));
}

console.log('PASS: v2.02.44 dwell scroll-ride + fly-to-widget contract (' + passed + ' checks)');
