/* v2.02.42d · 체류 배구공 — 배구지수 전체 화면(공개 48쪽) 공통
 *  · 배구지수 어느 화면에든 머문 시간을 sessionStorage 에 누적한다(탭이 숨김이면 멈춤, 페이지를 옮겨도 이어짐).
 *  · 누적 90초(dwell_first로 조정 가능)가 되면 화면 위에서 배구공이 중력으로 떨어져
 *    보이는 상자(카드) 윗면에 착지·바운스한 뒤 테두리를 따라 굴러가다가, 모서리를 지나
 *    아래로 톡 떨어지거나 다시 통통 튄다. 44×44px 버튼(aria-label)을 클릭·터치하면 잡힌다.
 *  · v2.02.44(로컬 후보 · 2027-01-01) 모바일에서 공이 안 잡히던 원인과 수정:
 *    ① 공이 rAF로 계속 움직이는데(굴러가기 165px/s) 잡기가 click 뿐이었다. 손가락을 누르고 떼는
 *       사이(80~200ms) 공이 13~33px 옮겨 가 touchend 순간의 hit-test가 아래 페이지 요소에 닿아
 *       click 이 공이 아닌 페이지 버튼·링크로 갔다(밑에 있던 요소가 눌리기까지 했다).
 *       → 누르는 순간(pointerdown · 구형 터치는 touchstart)에 바로 잡는다. click 은 키보드 활성화용으로 남긴다.
 *    ② z-index 870 이 페이지 요소(회원증 버튼 881 · 레벨 배지 900 · 참여 바 1000 · 툴팁 1100)보다
 *       낮아 그 위를 지날 때 공이 뒤에 깔려 눌리지 않았다. → 1900(페이지 콘텐츠 위 · 위젯 2000 아래 · 모달 2100+ 아래).
 *    ③ 모바일 바닥 굴러가기는 화면 맨 아래 10px 에 붙어 손가락이 닿기 어려웠다. → 휴대폰에서는 30px 띄운다.
 *    ④ 잡히면 🧺 바구니 받기 연출(위젯 announceGain)과 「배구공 획득!」 토스트를 함께 알린다.
 *  · 잡으면 beagu-level-api stay_ball_award(round_id) → 배구공 +1(EXP 0, STAY_CATCH).
 *    서버가 최소 4분 30초 간격·하루 12개를 확인한다(정책 변경 없음).
 *  · 비회원에게도 떨어져 굴러가는 연출은 보여 주고, 잡을 때는 회원증 로그인 안내만 한다.
 *  · prefers-reduced-motion 이면 떨어지지 않고 카드 윗면 고정 위치에 부드럽게 나타난다.
 *  · 어뷰징 방지: 한 번에 공 1개 · 같은 탭 세션에서 중복 탭은 소유권 1개 탭만 · 새로고침하면
 *    이미 지나간 등장 횟수(spawns)를 이어받아 곧바로 다시 띄우지 않는다 · round_id 멱등.
 *  · 기존 위젯(beagu-bolly-widget-v1.js) 안의 옛 체류 배구공(.beagu-sb-ball)은 이 모듈로 대체하며
 *    숨기고 즉시 걷어 낸다(위젯 스크립트·캐시 키는 그대로 둔다).
 *  · v2.02.44(로컬 후보 · 2027-01-01 dwell2) 스크롤 상자 걸림 물리(석담님 #68889):
 *    화면을 아래로 스크롤해 상자(카드) 윗면이 화면 아래에서 올라오면, 공의 가로 위치를 지나는 상자 윗면에
 *    공이 걸려 함께 위로 밀려 올라간다(살짝 튀는 스프링 bob). 상자 윗면이 화면 위쪽 안전선(headers+
 *    공 높이, 최소 84px)을 넘어가면 공은 툭 떨어져(중력+작은 바운스) 다음 상자나 바닥 레인에 내려앉고,
 *    스크롤을 올리면 지지면이 내려가며 공도 중력으로 따라 내려온다. 상자 후보는 로드·리사이즈·DOM 변동
 *    때만 다시 고르고, 위치 측정은 scroll(passive)+rAF 안에서만 한다.
 *  · v2.02.44(로컬 후보 · 2027-01-01 dwell2) 위젯 볼리가 공을 채 가는 연출(석담님 #68911):
 *    공을 잡는 순간 우측 하단 위젯 볼리(#beaguBwFab)가 보이면 복제 공이 살짝 튀어 올랐다가 포물선으로
 *    위젯 볼리에게 빨려 들어가고(0.44s · z-index 2050 · pointer-events none), 도착 무렵 위젯 버튼이
 *    「채 가기」 튕김(scale 1→1.18→0.95→1)을 한다. 적립 요청(stay_ball_award)은 애니를 기다리지 않고 즉시.
 *    위젯이 없거나 prefers-reduced-motion 이면 제자리 +1 🏐 팝·토스트로 폴백한다.
 *  · v2.02.44(로컬 후보 · 2027-01-01 dwell3) 바구니 도착 시점 +1 연출(석담님 #69044):
 *    공을 잡는 즉시 서버 적립 요청(requestAward)을 발사하되, 화면의 +1 🏐 팝·위젯 🧺 바구니 연출
 *    (announceGain)·토스트는 비행 도착(FLY_MS = 0.44s)과 서버 응답이 모두 끝난 뒤
 *    Promise.all([flightDone, awardPromise]) 로 한꺼번에 터뜨린다(비행 도중 +1 이 미리 떠 있지 않다).
 *    서버 실패·한도·로그인 안내도 비행이 있으면 도착 뒤에 표시하고, 비행이 없는 페이지
 *    (위젯 없음·prefers-reduced-motion)는 응답 즉시 제자리 표시한다.
 *  · v2.02.44(로컬 후보 · 2027-01-01 dwell4) 획득 토스트 한 줄(석담님 #69323):
 *    잡아서 적립되면 하단 토스트는 「배구공 획득!」 한 줄만 띄운다(경험치·체류·+1·남은 공 문구 없음).
 *    버튼 이름표(aria-label·title)·로그인 안내·일일 한도 안내도 '체류 배구공' 대신 '배구공'으로만 표현한다.
 *  · 시험 훅: window.__beaguDwellBall = { spawn(), catchBall(), remove(), addDwell(ms), tick(), reset(), state() }
 *    주소 파라미터: ?dwell_first=5(초) ?dwell_every=20(초) ?dwell_now=1(즉시 등장) ?dwell_off=1(끔)
 */
(() => {
  'use strict';
  if (window.__beaguDwellBallV1) return;
  window.__beaguDwellBallV1 = true;
  if (window.self !== window.top) return;

  const LEVEL_API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
  const SESSION_KEY = 'beagu-dwell-ball-v1';
  const TAB_KEY = 'beagu-dwell-ball-tab-v1';
  const FIRST_MS_DEFAULT = 90 * 1000;   // 누적 90초 체류 뒤 첫 배구공
  const EVERY_MS_DEFAULT = 300 * 1000;  // 그 뒤 5분(300초)마다 (서버 최소 간격 270초보다 김)
  const TAB_STALE_MS = 12000;
  const RIDE_MS = 26000;                // 떨어져 굴러다니는 시간(지나면 사라짐)
  const FLY_MS = 440;                   // 위젯 볼리에게 채 가는 비행 길이 — +1 팝·바구니 연출·토스트는 이 도착 뒤에
  const STILL_MS = 30000;               // 감소 모션 고정 등장 유지 시간
  const BALL = 44;                      // 터치 판정 44×44px 이상
  const ROLL_R = 20;                    // 굴러가는 회전 반지름(px)
  const GRAVITY = 2400;                 // px/s^2
  const ROLL_SPEED = 165;               // px/s
  const DEFAULT_DAILY_LIMIT = 12;

  let params;
  try { params = new URLSearchParams(String(location.search || '')); } catch (_) { params = new URLSearchParams(''); }
  if (params.get('dwell_off') === '1') return;
  const secParam = (k, fallback) => {
    const raw = params.get(k);
    if (raw === null || raw === '') return fallback;
    const v = Number(raw);
    return Number.isFinite(v) && v >= 0 ? Math.round(v * 1000) : fallback;
  };
  const FIRST_MS = secParam('dwell_first', FIRST_MS_DEFAULT);
  const EVERY_MS = secParam('dwell_every', EVERY_MS_DEFAULT);
  const SPAWN_NOW = params.get('dwell_now') === '1';
  const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---------- 스타일(한 번만 주입) ---------- */
  const CSS_TEXT = [
    '.beagu-sb-ball{display:none!important}',
    '.beagu-db-ball{position:fixed;left:0;top:0;width:44px;height:44px;padding:2px;margin:0;border:0;border-radius:50%;background:radial-gradient(circle at 34% 28%,#ffffff 0%,#fff6d5 58%,#f1c232 100%);box-shadow:0 6px 16px rgba(18,45,83,.36),inset 0 0 0 2px rgba(23,50,92,.9);cursor:pointer;z-index:1900;pointer-events:auto;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;will-change:transform;display:flex;align-items:center;justify-content:center;box-sizing:border-box}',
    '.beagu-db-ball svg{display:block;width:38px;height:38px;pointer-events:none}',
    // #140(석담님 2027-01-02 20:47 「체류 배구공 주변을 클릭해도 배구공을 줍게 해줘」): 보이는 공(44×44) 사방으로
    // 14px 투명 히트박스를 펼쳐 총 72×72px 안의 누름·클릭도 공으로 잡는다(::before도 누르면 원래 버튼의 몫).
    // 공을 못 맞추고 빗나간 클릭이 아래 페이지 버튼·링크로 새는 것도 이 영역 안에서는 막는다.
    '.beagu-db-ball::before{content:"";position:absolute;inset:-14px;border-radius:50%;background:transparent;pointer-events:auto}',
    '.beagu-db-ball:hover{box-shadow:0 8px 20px rgba(18,45,83,.42),inset 0 0 0 2px rgba(23,50,92,.95)}',
    '.beagu-db-ball:focus-visible{outline:3px solid #7fb0ff;outline-offset:2px}',
    '.beagu-db-ball.is-still{animation:beaguDbStillIn .55s ease both}',
    '.beagu-db-ball.is-still svg{animation:beaguDbWiggle 2.4s ease-in-out infinite}',
    '.beagu-db-ball.is-caught{animation:beaguDbPop .26s ease forwards;pointer-events:none}',
    '.beagu-db-ball.is-flown{opacity:0;pointer-events:none}',
    '.beagu-db-ball.is-leaving{animation:beaguDbLeave .34s ease forwards;pointer-events:none}',
    '.beagu-db-fly{position:fixed;left:0;top:0;width:44px;height:44px;padding:2px;margin:0;border-radius:50%;background:radial-gradient(circle at 34% 28%,#ffffff 0%,#fff6d5 58%,#f1c232 100%);box-shadow:0 6px 16px rgba(18,45,83,.36),inset 0 0 0 2px rgba(23,50,92,.9);z-index:2050;pointer-events:none;box-sizing:border-box;display:flex;align-items:center;justify-content:center;will-change:transform,opacity}',
    '.beagu-db-fly svg{display:block;width:38px;height:38px;pointer-events:none}',
    '.beagu-db-fab-grab{animation:beaguDbFabGrab .42s cubic-bezier(.3,1.5,.5,1) both}',
    '@keyframes beaguDbFabGrab{0%{transform:scale(1)}38%{transform:scale(1.18)}66%{transform:scale(.95)}100%{transform:scale(1)}}',
    '@keyframes beaguDbStillIn{from{opacity:0;scale:.78}to{opacity:1;scale:1}}',
    '@keyframes beaguDbWiggle{0%,100%{rotate:-6deg}50%{rotate:10deg}}',
    '@keyframes beaguDbPop{0%{opacity:1;scale:1}60%{opacity:1;scale:1.35}100%{opacity:0;scale:1.6}}',
    '@keyframes beaguDbLeave{to{opacity:0;scale:.8}}',
    '.beagu-db-toast{position:fixed;left:50%;bottom:calc(26px + env(safe-area-inset-bottom,0px));z-index:1900;max-width:min(430px,calc(100vw - 24px));padding:10px 16px;border-radius:999px;background:#17325c;color:#fff;font:800 14px/1.4 "Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif;text-align:center;box-shadow:0 10px 26px rgba(18,45,83,.32);opacity:0;transform:translate(-50%,10px);transition:opacity .2s ease,transform .2s ease;pointer-events:none;box-sizing:border-box}',
    '.beagu-db-toast.is-show{opacity:1;transform:translate(-50%,0)}',
    '.beagu-db-toast.is-note{background:#fff;color:#17325c;border:1px solid #cfdcf2;border-radius:16px;font-size:13px;box-shadow:0 8px 22px rgba(18,45,83,.22)}',
    '.beagu-db-toast a{color:#1d4ed8;font-weight:900;text-decoration:underline;margin-left:6px;pointer-events:auto}',
    '.beagu-db-pop{position:fixed;z-index:1900;pointer-events:none;font:900 22px/1 "Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif;color:#1d4ed8;text-shadow:0 2px 0 #fff,0 0 12px rgba(255,255,255,.95);animation:beaguDbRise .95s ease-out forwards;white-space:nowrap}',
    '@keyframes beaguDbRise{0%{opacity:0;transform:translate(-50%,-30%) scale(.6)}18%{opacity:1;transform:translate(-50%,-70%) scale(1.15)}100%{opacity:0;transform:translate(-50%,-230%) scale(1)}}',
    '.beagu-db-spark{position:fixed;z-index:1899;width:8px;height:8px;border-radius:50%;background:#fbbf24;box-shadow:0 0 8px rgba(251,191,36,.8);pointer-events:none;animation:beaguDbSpark .6s ease-out forwards}',
    '@keyframes beaguDbSpark{0%{opacity:1;transform:translate(-50%,-50%) scale(1)}100%{opacity:0;transform:translate(calc(-50% + var(--dx)),calc(-50% + var(--dy))) scale(.2)}}',
    '@media (prefers-reduced-motion:reduce){.beagu-db-fly{display:none}.beagu-db-fab-grab{animation:none}.beagu-db-ball.is-still svg{animation:none}.beagu-db-pop{animation-duration:.01s}.beagu-db-spark{display:none}}'
  ].join('\n');
  function ensureStyle() {
    try {
      if (document.querySelector('style[data-beagu-dwell-ball-css]')) return;
      const st = document.createElement('style');
      st.setAttribute('data-beagu-dwell-ball-css', '1');
      st.textContent = CSS_TEXT;
      (document.head || document.documentElement).appendChild(st);
    } catch (_) {}
  }

  const BALL_SVG = '<svg viewBox="0 0 48 48" width="38" height="38" aria-hidden="true" focusable="false">'
    + '<defs><radialGradient id="beaguDbBallFill" cx="34%" cy="26%" r="82%">'
    + '<stop offset="0" stop-color="#ffffff"/><stop offset="0.62" stop-color="#fff8e1"/><stop offset="1" stop-color="#efc03c"/>'
    + '</radialGradient></defs>'
    + '<circle cx="24" cy="24" r="21" fill="url(#beaguDbBallFill)" stroke="#17325c" stroke-width="2.6"/>'
    + '<path d="M24 3.2c5.6 5 8.6 11.6 8.6 20.8S28.1 39.4 21.2 44.8" fill="none" stroke="#1d4ed8" stroke-width="2.3" stroke-linecap="round"/>'
    + '<path d="M4.8 18.4c6.7 1.2 12.6 4.7 17.2 10.6 2.5 3.2 4.4 7 5.6 11.4" fill="none" stroke="#1d4ed8" stroke-width="2.3" stroke-linecap="round"/>'
    + '<path d="M43.2 17.6c-6.9 1.6-12.9 5.3-17.5 11.4-2.3 3-4 6.5-5 10.4" fill="none" stroke="#1d4ed8" stroke-width="2.3" stroke-linecap="round"/>'
    + '<path d="M6.2 30.8c4.8-2.2 10-2.6 15.6-1.2 4.2 1.1 8 3.2 11.4 6.2" fill="none" stroke="#e8a300" stroke-width="2" stroke-linecap="round" opacity=".9"/>'
    + '</svg>';

  /* ---------- 저장소(없으면 메모리 폴백) ---------- */
  const mem = { accum: 0, spawns: 0, dailyDone: '' };
  function kstDay() {
    try { return new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10).replace(/-/g, ''); } catch (_) { return ''; }
  }
  function loadState() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return;
      mem.accum = Math.max(0, Math.round(Number(d.accum) || 0));
      mem.spawns = Math.max(0, Math.floor(Number(d.spawns) || 0));
      mem.dailyDone = typeof d.dailyDone === 'string' ? d.dailyDone : '';
    } catch (_) {}
  }
  function persist() {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ accum: Math.round(dwellMs()), spawns: mem.spawns, dailyDone: mem.dailyDone }));
    } catch (_) {}
  }

  /* ---------- 탭 소유권(같은 브라우저의 여러 탭이 한꺼번에 띄우지 않는다) ----------
   *  tabId 는 sessionStorage 에 남아 페이지를 옮겨도 같은 탭으로 이어진다.
   *  docId 는 페이지마다 새로 만들고, pagehide 때 잠금을 '놓음(released)'으로 적어
   *  다음 페이지가 곧바로 이어받는다. 복제된 탭은 같은 tabId·다른 docId 이며
   *  살아 있는 원래 탭의 잠금(released=false)이 보여 소유자가 되지 못한다. */
  function randomId() {
    try {
      if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
        const a = new Uint8Array(8); window.crypto.getRandomValues(a);
        return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (_) {}
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }
  const TAB_ID_KEY = 'beagu-dwell-ball-tabid-v1';
  const tabId = (() => {
    try { const t = sessionStorage.getItem(TAB_ID_KEY); if (t && /^[a-z0-9-]{6,40}$/.test(t)) return t; } catch (_) {}
    const t = randomId();
    try { sessionStorage.setItem(TAB_ID_KEY, t); } catch (_) {}
    return t;
  })();
  const docId = randomId();
  let owner = false, lastBeat = 0;
  function lockRead() {
    try { const d = JSON.parse(localStorage.getItem(TAB_KEY) || 'null'); return d && typeof d.id === 'string' ? d : null; } catch (_) { return null; }
  }
  function lockWrite(now, released) {
    lastBeat = now;
    try { localStorage.setItem(TAB_KEY, JSON.stringify({ id: tabId, doc: released ? '' : docId, ts: now, released: !!released })); } catch (_) {}
  }
  function canTake(cur, now) {
    if (!cur || !cur.ts || now - Number(cur.ts) > TAB_STALE_MS) return true;
    if (cur.released) return true;
    if (cur.id !== tabId) return false;
    return cur.doc === docId || !cur.doc;
  }
  function refreshOwner() {
    const now = Date.now();
    if (canTake(lockRead(), now)) {
      owner = true;
      if (now - lastBeat > 4000) lockWrite(now, false);
    } else if (owner) {
      owner = false;
    }
    return owner;
  }

  /* ---------- 체류 시간 누적 ---------- */
  let accum = 0;
  let since = 0;
  function dwellMs() { return accum + (since ? Math.max(0, Date.now() - since) : 0); }
  function pause() {
    if (since) { accum += Math.max(0, Date.now() - since); since = 0; }
  }
  function resume() {
    if (!since && !document.hidden && owner) since = Date.now();
  }

  /* ---------- 화면 상자(카드) 찾기 ---------- */
  const CARD_SEL = [
    'main section', 'main article', 'main table', 'main form',
    'main .card', 'main .home-card', 'main .beagu-card', 'main [class*="card"]', 'main > div', 'main',
    'section', 'article', 'table', '.card', '.home-card', '.beagu-card', '[class*="card"]'
  ].join(',');
  const SKIP_ANCESTOR = '.beagu-bw-root, .beagu-db-ball, .beagu-db-toast, .beagu-db-pop, .beagu-db-spark, #bollySideMenu, .bolly-side, nav, header, footer, dialog, [role="dialog"], script, style, noscript, template';
  // 화면 전체를 감싸는 껍데기(컨테이너·레이아웃)는 '상자'로 치지 않는다 — 실제 내용 카드 위를 굴려야 한다.
  const WRAPPER_RE = /(^|[\s_-])(container|layout|workspace|wrapper|main-content|page-shell|pagewrap)([\s_-]|$)/i;
  function viewport() {
    const de = document.documentElement || {};
    return { vw: Math.max(280, window.innerWidth || de.clientWidth || 0), vh: Math.max(320, window.innerHeight || de.clientHeight || 0) };
  }
  function fixedHeaderBottom(vw) {
    let bottom = 0;
    try {
      for (const el of document.querySelectorAll('header, .topbar, .beagu-topbar, .site-header, [class*="topbar"], [class*="header"]')) {
        const cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
        if (!cs || !(cs.position === 'fixed' || cs.position === 'sticky')) continue;
        const r = el.getBoundingClientRect();
        if (r.top <= 2 && r.height > 20 && r.height < 120 && r.width > vw * 0.6) bottom = Math.max(bottom, r.bottom);
      }
    } catch (_) {}
    return Math.min(110, Math.round(bottom));
  }
  function hasWidgetFab() { try { return !!document.querySelector('.beagu-bw-fabwrap, .beagu-bw-fab'); } catch (_) { return false; } }
  function isCardLike(el) {
    try { return el.matches('section, article, table, form, .card, .home-card, .beagu-card, [class*="card"]'); } catch (_) { return false; }
  }
  function collectSurfaces() {
    const { vw, vh } = viewport();
    const headerBottom = fixedHeaderBottom(vw);
    const minTop = Math.max(vw < 600 ? 72 : 56, headerBottom + 6);
    const raw = [];
    const seen = new Set();
    let nodes = [];
    try { nodes = Array.from(document.querySelectorAll(CARD_SEL)); } catch (_) { nodes = []; }
    for (const el of nodes) {
      if (seen.has(el)) continue; seen.add(el);
      try { if (el.closest(SKIP_ANCESTOR)) continue; } catch (_) {}
      try { if (el.tagName === 'MAIN') continue; } catch (_) {}
      const cls = typeof el.className === 'string' ? el.className : '';
      if (WRAPPER_RE.test(cls)) continue;
      const cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0)) continue;
      const r = el.getBoundingClientRect();
      if (!r || r.width < 200 || r.height < 72) continue;
      if (r.bottom < 48 || r.top > vh - 64) continue;
      const left = Math.max(0, r.left);
      const right = Math.min(vw, r.right);
      if (right - left < 200) continue;
      const top = r.top;
      if (top < minTop || top > vh * 0.72) continue; // 윗면이 화면 안(상단 고정 바 아래)에 있어야 그 위에 떨어져 굴러간다
      raw.push({ left, right, top, bottom: Math.min(vh, r.bottom), card: isCardLike(el), el });
    }
    raw.sort((a, b) => a.top - b.top || Number(b.card) - Number(a.card) || (b.right - b.left) - (a.right - a.left));
    const list = [];
    for (const s of raw) {
      let dup = -1;
      for (let i = 0; i < list.length; i += 1) {
        const k = list[i];
        if (Math.abs(k.top - s.top) <= 4 && Math.min(k.right, s.right) - Math.max(k.left, s.left) > 0.7 * Math.min(k.right - k.left, s.right - s.left)) { dup = i; break; }
      }
      if (dup < 0) { list.push(s); continue; }
      if (s.card && !list[dup].card) list[dup] = s; // 같은 윗면이면 카드 쪽을 남긴다
    }
    let primary = null, best = -1;
    for (const s of list) {
      if (s.top < minTop || s.top > vh * 0.62) continue;
      if (!s.card && list.some((c) => c.card && c.top >= minTop && c.top <= vh * 0.62)) continue; // 카드가 있으면 껍데기 대신 카드
      const w = s.right - s.left;
      const hVis = Math.max(0, s.bottom - s.top);
      const score = w * Math.min(hVis, 720) * (s.card ? 1.2 : 1) * (s.top > vh * 0.45 ? 0.85 : 1);
      if (score > best) { best = score; primary = s; }
    }
    if (!primary) {
      const pad = Math.max(16, Math.round(vw * 0.05));
      primary = { left: pad, right: vw - pad, top: Math.max(minTop + 40, Math.round(vh * 0.2)), bottom: vh - 80, card: false, el: null, fallback: true };
      list.push(primary);
    }
    return { list, primary };
  }

  /* ---------- 스크롤 상자 걸림(riding)용 동적 지지면 (v2.02.44 dwell2) ----------
   *  collectSurfaces() 는 등장 순간의 낙하·착지 자리를 한 번 고르고,
   *  스크롤에 따라 화면 아래에서 올라오는 상자는 아래 후보 목록을 매 프레임(측정한 프레임만) 읽어 쫓는다. */
  const RIDE_SEL = [
    'main section', 'main article', 'main details', 'main table', 'main form',
    'main .card', 'main .home-card', 'main .beagu-card', 'main [class*="card"]', 'main [class*="panel"]', 'main [class*="box"]', 'main [role="region"]',
    'section', 'article', 'details', 'table',
    '.card', '.home-card', '.beagu-card', '[class*="card"]', '[class*="panel"]', '[class*="box"]', '[role="region"]',
    '.beagu-home-notice', 'footer'
  ].join(',');
  // 고정 머리글·메뉴·위젯·모달·토스트·오버레이·숨김 요소는 지지면이 아니다.
  const RIDE_SKIP = '.beagu-bw-root, .beagu-db-ball, .beagu-db-fly, .beagu-db-toast, .beagu-db-pop, .beagu-db-spark, #bollySideMenu, .bolly-side, nav, header, dialog, [role="dialog"], script, style, noscript, template, [hidden], [aria-hidden="true"], [class*="modal"], [class*="overlay"], [class*="popup"], [class*="toast"], [class*="fab"], .beagu-tour-layer, .beagu-pw-root';
  // 후보 목록은 로드·리사이즈·DOM 변동 때만 다시 고른다(스크롤로는 다시 고르지 않는다 — 위치만 매 프레임 잰다).
  function collectRideCandidates() {
    const { vw, vh } = viewport();
    const out = [];
    const seen = new Set();
    let nodes = [];
    try { nodes = Array.from(document.querySelectorAll(RIDE_SEL)); } catch (_) { nodes = []; }
    for (const el of nodes) {
      if (seen.has(el)) continue; seen.add(el);
      try {
        const tag = el.tagName;
        if (tag === 'MAIN' || tag === 'BODY' || tag === 'HTML') continue;
        if (el.closest(RIDE_SKIP)) continue;
      } catch (_) { continue; }
      const cls = typeof el.className === 'string' ? el.className : '';
      if (WRAPPER_RE.test(cls)) continue;
      const cs = window.getComputedStyle ? window.getComputedStyle(el) : null;
      if (!cs || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      if (cs.position === 'fixed' || cs.position === 'sticky') continue; // 스크롤로 움직이지 않는 것은 걸려 올라갈 수 없다
      const r = el.getBoundingClientRect();
      if (!r || r.width < Math.min(220, vw * 0.5) || r.height < 44) continue;
      if (r.height > vh * 0.92) continue; // 화면 전체를 덮는 껍데기(래퍼)는 상자로 치지 않는다
      out.push(el);
    }
    return out;
  }
  // 후보들의 이번 프레임 윗면·좌우와 직전 프레임 윗면(prevTops)을 읽는다. 읽기만 하므로 레이아웃을 다시 그리게 하지 않는다.
  function measureRideSurfaces(cands, vw, vh, safeTop, prevTops) {
    const raw = [];
    for (const el of cands) {
      if (!el || !el.isConnected) continue;
      let r;
      try { r = el.getBoundingClientRect(); } catch (_) { continue; }
      if (!r || r.width <= 0 || r.height <= 0) continue;
      const top = r.top;
      const prevTop = prevTops.has(el) ? prevTops.get(el) : top;
      prevTops.set(el, top);
      if (top < safeTop) continue;       // 헤더 위로 지나간 상자는 지지면에서 뺀다
      if (top > vh + 320) continue;      // 아주 먼 아래(화면 밖)는 이번 프레임 지지면 후보가 아니다
      const left = Math.max(0, r.left);
      const right = Math.min(vw, r.right);
      if (right - left < 140) continue;
      raw.push({ el, top, prevTop, left, right, bottom: Math.min(vh, r.bottom), card: isCardLike(el) });
    }
    raw.sort((a, b) => a.top - b.top || Number(b.card) - Number(a.card) || (b.right - b.left) - (a.right - a.left));
    const list = [];
    for (const s of raw) {
      let dup = -1;
      for (let i = 0; i < list.length; i += 1) {
        const k = list[i];
        if (Math.abs(k.top - s.top) <= 4 && Math.min(k.right, s.right) - Math.max(k.left, s.left) > 0.7 * Math.min(k.right - k.left, s.right - s.left)) { dup = i; break; }
      }
      if (dup < 0) list.push(s);
      else if (s.card && !list[dup].card) list[dup] = s; // 같은 윗면이면 카드 쪽 하나만
    }
    return list;
  }

  /* ---------- 토스트·효과 ---------- */
  let toastEl = null, toastTimer = 0;
  function ensureToast() {
    if (toastEl && toastEl.isConnected) return toastEl;
    toastEl = document.createElement('div');
    toastEl.className = 'beagu-db-toast';
    toastEl.setAttribute('role', 'status');
    toastEl.setAttribute('aria-live', 'polite');
    toastEl.dataset.dwellBallToast = '1';
    document.body.appendChild(toastEl);
    return toastEl;
  }
  function showToast(text, opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const el = ensureToast();
    while (el.firstChild) el.removeChild(el.firstChild);
    el.className = 'beagu-db-toast' + (o.note ? ' is-note' : '');
    el.appendChild(document.createTextNode(String(text || '')));
    if (o.link && o.link.href) {
      const a = document.createElement('a');
      a.href = String(o.link.href);
      a.textContent = String(o.link.label || '열기');
      el.appendChild(a);
    }
    // 다시 표시 애니메이션
    void el.offsetWidth;
    el.classList.add('is-show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { try { el.classList.remove('is-show'); } catch (_) {} }, Math.max(1200, Number(o.holdMs) || 3200));
  }
  function burst(cx, cy) {
    if (REDUCED) return;
    try {
      for (let i = 0; i < 8; i += 1) {
        const sp = document.createElement('span');
        sp.className = 'beagu-db-spark';
        const ang = (Math.PI * 2 * i) / 8 + 0.4;
        const dist = 34 + (i % 3) * 12;
        sp.style.left = Math.round(cx) + 'px';
        sp.style.top = Math.round(cy) + 'px';
        sp.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px');
        sp.style.setProperty('--dy', Math.round(Math.sin(ang) * dist) + 'px');
        sp.style.background = i % 2 ? '#fbbf24' : '#60a5fa';
        document.body.appendChild(sp);
        setTimeout(() => { try { sp.remove(); } catch (_) {} }, 700);
      }
    } catch (_) {}
  }
  function popGain(cx, cy) {
    try {
      const p = document.createElement('span');
      p.className = 'beagu-db-pop';
      p.textContent = '+1 🏐';
      p.style.left = Math.round(cx) + 'px';
      p.style.top = Math.round(cy - 18) + 'px';
      document.body.appendChild(p);
      setTimeout(() => { try { p.remove(); } catch (_) {} }, 1100);
    } catch (_) {}
  }

  /* ---------- 위젯 볼리가 공을 채 가는 연출 (v2.02.44 dwell2 · 석담님 #68911) ----------
   *  위젯 파일(beagu-bolly-widget-v1.js)은 건드리지 않고, 그 FAB DOM(#beaguBwFab)의 좌표만 읽어
   *  복제 공(.beagu-db-fly)을 포물선으로 날린 뒤, 위젯 버튼에 우리 CSS 클래스(.beagu-db-fab-grab)로 튕김을 준다. */
  function widgetFabTarget() {
    try {
      const fab = document.querySelector('#beaguBwFab') || document.querySelector('.beagu-bw-fab');
      if (!fab) return null;
      const root = fab.closest ? fab.closest('.beagu-bw-root') : null;
      const rs = root && window.getComputedStyle ? window.getComputedStyle(root) : null;
      if (rs && (rs.display === 'none' || rs.visibility === 'hidden' || Number(rs.opacity) === 0)) return null;
      const cs = window.getComputedStyle ? window.getComputedStyle(fab) : null;
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0)) return null;
      const r = fab.getBoundingClientRect();
      const { vw, vh } = viewport();
      if (!r || r.width < 12 || r.height < 12) return null;
      if (r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) return null; // 화면 밖이면 채 갈 곳이 안 보인다
      return { el: fab, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
    } catch (_) { return null; }
  }
  function bounceWidgetFab(fabEl) {
    if (!fabEl || REDUCED) return;
    try {
      fabEl.classList.remove('beagu-db-fab-grab');
      void fabEl.offsetWidth;
      fabEl.classList.add('beagu-db-fab-grab');
      setTimeout(() => { try { fabEl.classList.remove('beagu-db-fab-grab'); } catch (_) {} }, 620);
    } catch (_) {}
  }
  function flyBallToWidget(cx, cy, rot, target) {
    if (!target || REDUCED) return false;
    try {
      const el = document.createElement('span');
      el.className = 'beagu-db-fly';
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML = BALL_SVG;
      el.style.left = Math.round(cx - BALL / 2) + 'px';
      el.style.top = Math.round(cy - BALL / 2) + 'px';
      document.body.appendChild(el);
      const dx = target.cx - cx, dy = target.cy - cy;
      // 살짝 튀어 오른 뒤(위로 볼록한 2차 베지어) 위젯 볼리로 빨려 들어가는 포물선
      const lift = Math.max(64, Math.min(150, Math.hypot(dx, dy) * 0.3));
      const x1 = dx * 0.34, y1 = Math.min(-lift, dy * 0.5);
      const N = 14, frames = [];
      for (let i = 0; i <= N; i += 1) {
        const p = i / N;
        const u = Math.pow(p, 1.45); // 처음엔 살짝 뜨고 갈수록 빠르게 빨려든다
        const b = 2 * (1 - u) * u, c = u * u;
        const px = b * x1 + c * dx;
        const py = b * y1 + c * dy;
        const scale = 1 - 0.56 * u;
        frames.push({ transform: 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0) rotate(' + (rot + 320 * u).toFixed(1) + 'deg) scale(' + scale.toFixed(3) + ')', opacity: i >= N ? 0 : 1 });
      }
      let done = false;
      const clean = () => { if (done) return; done = true; try { el.remove(); } catch (_) {} };
      if (typeof el.animate === 'function') {
        const anim = el.animate(frames, { duration: FLY_MS, easing: 'linear', fill: 'forwards' });
        try { anim.onfinish = clean; } catch (_) {}
      } else {
        el.style.transition = 'transform .44s cubic-bezier(.45,.05,.7,1),opacity .44s linear';
        requestAnimationFrame(() => { el.style.transform = 'translate3d(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px,0) rotate(' + (rot + 320) + 'deg) scale(.44)'; el.style.opacity = '0'; });
      }
      // 공이 위젯 볼리에 닿는 무렵(≈0.40s) 위젯 버튼이 「채 가기」 튕김을 하고, 늦어도 0.9s 뒤에는 걷어 낸다.
      setTimeout(() => bounceWidgetFab(target.el), 400);
      setTimeout(clean, 900);
      return true;
    } catch (_) { return false; }
  }

  /* ---------- 서버 적립 ---------- */
  function sessionToken() {
    try {
      const t = localStorage.getItem('beagu-level-session-v1') || localStorage.getItem('beagu-member-login-session-v2') || '';
      return /^[a-f0-9]{64}$/.test(t) ? t : '';
    } catch (_) { return ''; }
  }
  function newRoundId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID().toLowerCase();
    } catch (_) {}
    return 'dwell-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }
  /* v2.02.44 dwell3 (석담님 #69044): 적립 요청(requestAward)과 화면 피드백(presentAward)을 나눈다.
   *  · 요청은 공을 잡는 즉시 발사하고, 화면의 +1 🏐 팝·위젯 🧺 바구니 연출·토스트는
   *    비행 도착(FLY_MS 0.44s)과 응답이 모두 끝난 뒤 한꺼번에 터뜨린다(onCatch 의 Promise.all).
   *  · 비행이 없는 페이지(위젯 없음·prefers-reduced-motion)는 응답 즉시 제자리 표시. */
  async function requestAward(roundId) {
    const token = sessionToken();
    if (!token) return { kind: 'noauth' };
    try {
      const res = await fetch(LEVEL_API, {
        method: 'POST', cache: 'no-store', credentials: 'omit',
        headers: { 'Content-Type': 'application/json', 'X-Beagu-Session': token },
        body: JSON.stringify({ action: 'stay_ball_award', round_id: roundId }),
      });
      const d = await res.json().catch(() => null);
      return { kind: 'response', res, d };
    } catch (_) {
      return { kind: 'neterr' };
    }
  }
  function presentAward(r, cx, cy) {
    if (!r) return;
    if (r.kind === 'noauth') {
      showToast('회원번호로 로그인하면 배구공을 모을 수 있어요 🏐', { note: true, holdMs: 4600, link: { href: 'member-card.html', label: '회원증에서 로그인' } });
      return;
    }
    if (r.kind === 'neterr') {
      showToast('연결이 잠시 끊겼어요. 잠시 후 다시 시도해 주세요.', { note: true });
      return;
    }
    const res = r.res, d = r.d;
    if (res.ok && d && d.ok !== false && d.awarded === true) {
      popGain(cx, cy);
      /* v2.02.44: 잡힘 피드백 — 위젯 볼리가 🧺 바구니로 공을 받는 연출(+1 🏐 말풍선)을 함께 보여 준다. */
      try { if (window.BeaguBollyWidget && typeof window.BeaguBollyWidget.announceGain === 'function') window.BeaguBollyWidget.announceGain({ balls: 1, exp: 0 }); } catch (_) {}
      /* v2.02.44 dwell4 (석담님 #69323): 획득 토스트는 「배구공 획득!」 한 줄만 — 경험치·체류·+1·남은 공 문구 없음. */
      showToast('배구공 획득!', { holdMs: 3000 });
      try { if (window.BeaguBollyWidget && typeof window.BeaguBollyWidget.syncPoints === 'function') window.BeaguBollyWidget.syncPoints(false); } catch (_) {}
    } else if (res.ok && d && d.ok !== false && d.awarded === false) {
      if (d.outcome === 'daily_limit_reached') {
        mem.dailyDone = kstDay();
        persist();
        showToast('오늘은 배구공을 다 모았어요 (하루 ' + (Number(d.daily_limit) || DEFAULT_DAILY_LIMIT) + '개)', { note: true, holdMs: 4200 });
      } else if (d.outcome === 'too_soon') {
        showToast('배구공이 아직 준비 중이에요. 잠시 뒤에 다시 만나요!', { note: true });
      } else {
        showToast('이미 받은 배구공이에요 🏐', { note: true });
      }
    } else {
      showToast(res.status === 401 ? '로그인이 만료됐어요. 회원증에서 다시 로그인해 주세요.' : '배구공을 담지 못했어요. 잠시 후 다시 시도해 주세요.', { note: true });
    }
  }

  /* ---------- 배구공: 떨어지고 → 튕기고 → 상자 테두리를 굴러가고 → 모서리에서 떨어진다 ---------- */
  let activeBall = null; // { el, roundId, caught, raf, timers: [] }
  /* v2.02.44: 누르는 순간 잡았을 때, 손을 떼며 브라우저가 만드는 click 이 그 순간 공 아래(공이 지나간 자리)의
     페이지 버튼·링크로 가 버리지 않도록 그 tap 의 click 하나만 삼킨다. */
  let clickGuardUntil = 0;
  function armClickGuard() {
    const now = () => Date.now();
    const extend = () => { clickGuardUntil = now() + 350; };
    extend();
    window.addEventListener('pointerup', extend, { once: true, capture: true });
    window.addEventListener('touchend', extend, { once: true, capture: true });
    window.addEventListener('touchcancel', extend, { once: true, capture: true });
  }
  function onDocClickCapture(ev) {
    if (!clickGuardUntil) return;
    if (Date.now() > clickGuardUntil) { clickGuardUntil = 0; return; }
    clickGuardUntil = 0;
    try { ev.preventDefault(); ev.stopPropagation(); if (ev.stopImmediatePropagation) ev.stopImmediatePropagation(); } catch (_) {}
  }

  function removeBall(state) {
    const s = state || activeBall;
    if (!s) return;
    if (s.cleanup) { try { s.cleanup(); } catch (_) {} }
    if (s.raf) { try { cancelAnimationFrame(s.raf); } catch (_) {} s.raf = 0; }
    for (const t of s.timers || []) { try { clearTimeout(t); } catch (_) {} }
    s.timers = [];
    try { if (s.el && s.el.parentNode) s.el.parentNode.removeChild(s.el); } catch (_) {}
    if (activeBall === s) activeBall = null;
  }
  function leaveBall(state) {
    if (activeBall !== state || state.caught) return;
    try { state.el.classList.add('is-leaving'); } catch (_) {}
    state.timers.push(setTimeout(() => { if (activeBall === state) removeBall(state); }, 380));
  }

  function spawnBall(opts) {
    if (activeBall) return activeBall.el;
    if (!document.body) return null;
    ensureStyle();
    const o = opts && typeof opts === 'object' ? opts : {};
    const { vw, vh } = viewport();
    const surfaces = collectSurfaces();
    const primary = surfaces.primary;
    // 휴대폰은 화면 맨 아래에 손가락이 닿기 어려워(브라우저·제스처 바) 바닥을 30px 띄운다.
    const floor = { left: 4, right: vw - (hasWidgetFab() ? 96 : 8), top: vh - (vw < 600 ? 30 : 10), bottom: vh, floor: true };
    if (floor.right - floor.left < 240) floor.right = vw - 8;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'beagu-db-ball';
    btn.dataset.dwellBall = '1';
    btn.setAttribute('aria-label', '배구공 잡기');
    btn.setAttribute('title', '배구공 잡기 🏐');
    btn.innerHTML = BALL_SVG;
    document.body.appendChild(btn);

    const state = { el: btn, roundId: o.roundId || newRoundId(), caught: false, raf: 0, timers: [] };
    activeBall = state;
    const r = BALL / 2;
    let x = 0, y = 0, rot = 0;
    let bob = 0, bobV = 0; // 시각적 스프링(상자에 걸려 올라올 때 살짝 튀는 느낌) — 물리 높이 y에는 넣지 않는다
    const place = () => {
      btn.style.transform = 'translate3d(' + (x - r).toFixed(1) + 'px,' + (y + bob - r).toFixed(1) + 'px,0) rotate(' + rot.toFixed(1) + 'deg)';
    };
    const clampX = (v) => Math.min(Math.max(v, r + 4), vw - r - 4);
    const onCatch = (ev) => {
      try { if (ev) { ev.preventDefault(); ev.stopPropagation(); } } catch (_) {}
      if (state.caught || activeBall !== state) return;
      if (ev && ev.type && ev.type !== 'click') armClickGuard();
      state.caught = true;
      const cx = x, cy = y + bob;
      // v2.02.44 dwell2 (석담님 #68911): 잡은 공이 우측 하단 위젯 볼리에게 포물선으로 빨려 들어간다.
      //  · 위젯 볼리가 보이면 복제 공이 날아가고 도착 무렵 위젯 버튼이 채 가기 튕김을 한다.
      //  · 적립 요청은 애니를 기다리지 않고 바로 보낸다. 위젯이 없거나 감소 모션이면 제자리 팡·+1 팝.
      const target = REDUCED ? null : widgetFabTarget();
      const flying = !!(target && flyBallToWidget(cx, cy, rot, target));
      if (flying) {
        try { btn.classList.add('is-flown'); } catch (_) {}
      } else {
        try { btn.classList.add('is-caught'); } catch (_) {}
        burst(cx, cy);
      }
      state.timers.push(setTimeout(() => { if (activeBall === state) removeBall(state); }, 260));
      /* v2.02.44 dwell3 (석담님 #69044): 서버 적립 요청은 잡는 즉시 발사(비행을 기다리지 않는다).
       * 화면의 +1 🏐 팝·위젯 🧺 바구니 연출·토스트는 비행 도착(FLY_MS 0.44s)과 서버 응답이
       * 모두 끝난 뒤 Promise.all 로 한꺼번에 터뜨린다. 비행이 없으면 응답 즉시 제자리 표시. */
      const awardPromise = requestAward(state.roundId);
      const flightDone = flying ? new Promise((resolve) => { setTimeout(resolve, FLY_MS); }) : Promise.resolve();
      Promise.all([flightDone, awardPromise]).then((pair) => {
        presentAward(pair[1], flying ? target.cx : cx, flying ? target.cy - 26 : cy);
      });
    };
    /* v2.02.44: 공이 움직이는 동안 손가락으로 누르면 떼는 순간 공이 이미 지나가 click 이 아래 페이지로
       가 버린다(모바일에서 안 잡히던 실제 원인). 그래서 누르는 순간(pointerdown·터치 touchstart)에 잡고,
       click 은 키보드 활성화(Enter·Space, detail 0)와 구형 브라우저용으로 남겨 둔다. */
    const onPress = (ev) => {
      if (ev && ev.type === 'mousedown' && ev.button !== 0) return;
      if (ev && typeof ev.button === 'number' && ev.pointerType !== 'touch' && ev.button !== 0) return;
      onCatch(ev);
    };
    btn.addEventListener('click', onCatch);
    if (typeof window.PointerEvent !== 'undefined') btn.addEventListener('pointerdown', onPress);
    else { btn.addEventListener('touchstart', onPress, { passive: false }); btn.addEventListener('mousedown', onPress); }

    if (REDUCED) {
      // 감소 모션: 떨어지지 않고 카드 윗면 가운데에 부드럽게 나타나 잠시 머문다.
      const mid = primary.left + (primary.right - primary.left) / 2;
      x = clampX(mid);
      y = Math.min(Math.max(primary.top - r, r + 8), vh - r - 16);
      rot = 0;
      place();
      btn.classList.add('is-still');
      state.timers.push(setTimeout(() => { if (activeBall === state && !state.caught) removeBall(state); }, STILL_MS));
      return btn;
    }

    // 화면 위쪽에서 낙하 시작 — 카드 윗면의 왼쪽 1/3 지점 위
    const span = Math.max(1, primary.right - primary.left);
    x = clampX(primary.left + span * 0.3);
    y = -r - 10;
    rot = 0;
    place();

    let phase = 'drop';
    let cur = null;
    let skip = null;
    let bounces = 0;
    let dir = 1;
    let vx = 0, vy = 0;
    let elapsed = 0;
    let last = (window.performance && performance.now) ? performance.now() : Date.now();

    /* v2.02.44(2027-01-01 dwell2 · 석담님 #68889) 스크롤 상자 걸림 물리
     *  · 화면 아래에서 올라오는 상자 윗면이 공 바닥을 넘어서면, 공이 그 윗면에 걸려 함께 위로 밀려 올라간다.
     *  · 상자 윗면이 화면 맨 위 안전선(헤더 아래 + 공 높이, 최소 84px)을 넘어가면 공은 중력으로 툭 떨어져
     *    (작은 바운스) 다음 상자나 바닥 레인에 내려앉는다 — 화면 밖으로 사라지지 않는다.
     *  · 스크롤을 올리면 지지면이 내려가며 공도 중력으로 따라 내려온다. 가로 굴러가기·회전은 그대로.
     *  · 상자 후보는 로드·리사이즈·DOM 변동 때만 다시 고르고, 위치 측정은 scroll(passive) 신호를 받아
     *    rAF 안에서만 한다(스크롤 중 매 프레임 · 멈춰 있으면 4프레임마다). 읽기만 하므로 레이아웃 스래싱 없음. */
    const headerBottom = fixedHeaderBottom(vw);
    const SAFE_TOP = Math.max(84, Math.min(170, headerBottom + BALL));
    let rideCands = collectRideCandidates();
    let rideCollectedAt = Date.now();
    let collectDirty = false, scrollDirty = false, frameNo = 0, lastPop = -1e9;
    let surf = null;
    const prevTops = new Map();
    let mo = null;
    const onScroll = () => { scrollDirty = true; };
    const onResize = () => { collectDirty = true; scrollDirty = true; };
    try {
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onResize, { passive: true });
      mo = new MutationObserver(() => { collectDirty = true; });
      mo.observe(document.body, { childList: true, subtree: true });
    } catch (_) {}
    state.cleanup = () => {
      try { window.removeEventListener('scroll', onScroll); } catch (_) {}
      try { window.removeEventListener('resize', onResize); } catch (_) {}
      if (mo) { try { mo.disconnect(); } catch (_) {} }
      mo = null;
    };

    const frame = (now) => {
      if (activeBall !== state) return;
      let dt = (now - last) / 1000;
      last = now;
      if (!(dt > 0)) dt = 0.016;
      if (dt > 0.05) dt = 0.05;
      elapsed += dt * 1000;
      if (elapsed >= RIDE_MS) { leaveBall(state); return; }
      frameNo += 1;

      // 상자 후보 목록은 드물게(500ms 간격)만 다시 고르고, 윗면 측정은 rAF 안에서만 한다.
      if (collectDirty && Date.now() - rideCollectedAt > 500) {
        rideCands = collectRideCandidates();
        rideCollectedAt = Date.now();
        collectDirty = false;
        scrollDirty = true;
      }
      if (!surf || scrollDirty || frameNo % 4 === 0) {
        surf = measureRideSurfaces(rideCands, vw, vh, SAFE_TOP, prevTops);
        scrollDirty = false;
      }

      if (phase === 'roll' && cur) {
        // 지지면 갱신 — 상자면 이번 프레임 측정값으로 윗면·좌우를 따라간다(스크롤로 상자가 움직인다).
        if (!cur.floor) {
          let fresh = null;
          for (const s of surf) if (s.el === cur.el) { fresh = s; break; }
          if (!fresh) {
            // 상자가 사라졌거나 윗면이 안전선(headers 아래) 위로 지나갔다 → 툭 떨어진다(중력)
            phase = 'drop'; skip = null; bounces = 0; cur = null; vx = dir * 120; vy = 30;
          } else {
            cur.prevTop = fresh.prevTop; cur.top = fresh.top; cur.left = fresh.left; cur.right = fresh.right;
          }
        }
        if (phase === 'roll' && cur) {
          // 가로 굴러가기(회전 그대로)
          const dx = dir * ROLL_SPEED * dt;
          x += dx;
          rot += (dx / ROLL_R) * (180 / Math.PI);
          const rightLimit = cur.floor ? cur.right - r : Math.min(cur.right - 2, vw - r - 2);
          const leftLimit = cur.floor ? cur.left + r : Math.max(cur.left + 2, r + 2);
          if (cur.floor) {
            if (dir > 0 && x >= rightLimit) { x = rightLimit; dir = -1; }
            else if (dir < 0 && x <= leftLimit) { x = leftLimit; dir = 1; }
          } else if (dir > 0 && x >= rightLimit) {
            // 오른쪽 모서리를 지나 아래로 톡 떨어진다
            x = rightLimit; phase = 'drop'; skip = cur; vx = dir * 150; vy = 40; bounces = 0; cur = null;
          } else if (dir < 0 && x <= leftLimit) {
            x = leftLimit; phase = 'drop'; skip = cur; vx = dir * 150; vy = 40; bounces = 0; cur = null;
          }
        }
        // 윗면 접촉(중력) — 상자가 올라오면 공도 밀려 올라가고, 내려가면 중력으로 따라 내려간다.
        if (phase === 'roll' && cur) {
          // 상자 윗면이 바닥 레인 아래로 내려앉으면 바닥이 받쳐 준다(화면 밖 아래로 빠지지 않는다).
          if (!cur.floor && cur.top > floor.top - 0.5 && x >= floor.left + 2 && x <= vw - r - 2) { cur = floor; }
          vy += GRAVITY * dt;
          y += vy * dt;
          const supportTop = cur.floor ? floor.top : Math.min(cur.top, floor.top);
          if (y + r >= supportTop) {
            const impact = vy;
            y = supportTop - r;
            if (impact > 300) { vy = -impact * 0.32; } else { vy = 0; }
            if (!cur.floor && cur.prevTop !== undefined && supportTop < cur.prevTop - 0.5) {
              // 걸려 올라오는 순간 살짝 튀어 오르는 스프링(시각적 bob 만, 물리 높이는 윗면 그대로)
              const liftV = (cur.prevTop - supportTop) / dt;
              if (liftV > 70 && now - lastPop > 420) { bobV = Math.min(bobV, -Math.min(200, liftV * 0.24)); lastPop = now; }
            }
          } else if (supportTop - (y + r) > 1.5) {
            // 지지면이 아래로 빠져나갔다(스크롤 위로) → 떨어지기 시작
            phase = 'drop'; skip = null; bounces = 0; vx = dir * ROLL_SPEED * 0.5; cur = null;
          }
        }
        // 아래에서 새 상자가 올라와 공 바닥을 넘어서면 그 윗면으로 갈아탄다(바닥 레인 위에서도 상자에 걸려 오른다).
        if (phase === 'roll' && cur) {
          const nbRoll = y + r;
          let takeover = null;
          for (const s of surf) {
            if (cur.el && s.el === cur.el) continue;
            if (x < s.left + r * 0.2 || x > s.right - r * 0.2) continue;
            if (s.top > nbRoll + 0.5 || s.top < SAFE_TOP) continue;
            if (!(s.prevTop >= nbRoll - 1.5)) continue; // 직전 측정 때 공 바닥보다 아래 있다가 올라와 추월한 상자만
            if (!takeover || s.top > takeover.top) takeover = s;
          }
          if (takeover) { cur = takeover; y = takeover.top - r; vy = 0; bounces = 0; }
        }
      } else {
        // 자유 낙하 — 중력·바운스, 이번 프레임에 지나갔거나 상자가 추월한 윗면에 착지
        vy += GRAVITY * dt;
        const prevBottom = y + r;
        x += vx * dt;
        y += vy * dt;
        rot += (vx * dt / ROLL_R) * (180 / Math.PI) * 0.6;
        if (x < r + 2) { x = r + 2; vx = Math.abs(vx) * 0.4; }
        if (x > vw - r - 2) { x = vw - r - 2; vx = -Math.abs(vx) * 0.4; }
        if (vy > 0) {
          const nb = y + r;
          let land = null;
          for (const s of surf) {
            if (skip && s.el === skip.el) continue;
            if (x < s.left + r * 0.2 || x > s.right - r * 0.2) continue;
            if (s.top > nb) continue;
            // 공 바닥이 이번 프레임에 윗면을 지나갔거나(교차), 상자 윗면이 공 바닥을 추월했다(빠른 스크롤)
            const crossed = s.top >= prevBottom - 1.5 || s.prevTop >= prevBottom - 1.5;
            if (!crossed) continue;
            if (!land || s.top > land.top) land = s;
          }
          if (!land && nb >= floor.top && x >= floor.left && x <= vw - r - 2) land = floor;
          if (land) {
            y = land.top - r;
            if (vy > 430 && bounces < 3) {
              // 통통 바운스
              vy = -vy * 0.42; bounces += 1; vx *= 0.9;
            } else {
              const wasVx = vx;
              phase = 'roll'; cur = land; bounces = 0; skip = null; vy = 0; vx = 0;
              if (land.floor) dir = x < (land.left + land.right) / 2 ? 1 : -1;
              else dir = wasVx < -8 ? -1 : wasVx > 8 ? 1 : (x < (land.left + land.right) / 2 ? 1 : -1);
              if (dir > 0 && land.right - x < r) dir = -1;
              if (dir < 0 && x - land.left < r) dir = 1;
            }
          }
        }
      }
      // 시각적 스프링(bob) 감쇠
      if (bob !== 0 || bobV !== 0) {
        bobV += (-bob * 150 - bobV * 17) * dt;
        bob += bobV * dt;
        if (bob < -12) { bob = -12; bobV = Math.max(bobV, 0); }
        if (Math.abs(bob) < 0.05 && Math.abs(bobV) < 0.6) { bob = 0; bobV = 0; }
      }
      place();
      state.dbg = { phase, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, vy: Math.round(vy), dir, cur: cur ? (cur.floor ? 'floor' : (typeof cur.el.className === 'string' ? cur.el.className : cur.el.tagName)) : '', curTop: cur ? Math.round(cur.top * 10) / 10 : null, floor: cur ? !!cur.floor : false, safeTop: SAFE_TOP, cands: rideCands.length, surf: surf ? surf.length : 0 };
      state.raf = requestAnimationFrame(frame);
    };
    state.raf = requestAnimationFrame(frame);
    return btn;
  }

  /* ---------- 주기 확인 ---------- */
  function tick() {
    if (document.hidden) return;
    refreshOwner();
    if (!owner) { pause(); return; }
    resume();
    if (!activeBall) {
      const due = FIRST_MS + EVERY_MS * mem.spawns;
      const doneToday = mem.dailyDone && mem.dailyDone === kstDay();
      if (!doneToday && dwellMs() >= due) {
        mem.spawns += 1;
        spawnBall({});
      }
    }
    persist();
  }

  function bind() {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { pause(); persist(); }
      else { refreshOwner(); resume(); tick(); }
    });
    window.addEventListener('pagehide', () => { pause(); persist(); if (owner) lockWrite(Date.now(), true); });
    window.addEventListener('beforeunload', () => { pause(); persist(); if (owner) lockWrite(Date.now(), true); });
    window.addEventListener('pageshow', () => { refreshOwner(); resume(); tick(); });
    document.addEventListener('click', onDocClickCapture, true);
    // 모달(dialog)이 열려 있으면 배구공을 접는다 — 모달을 가리지 않는다.
    try {
      let hadDialog = !!document.querySelector('dialog[open]');
      new MutationObserver(() => {
        const has = !!document.querySelector('dialog[open]');
        if (has && !hadDialog && activeBall && !activeBall.caught) removeBall(activeBall);
        hadDialog = has;
      }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'] });
    } catch (_) {}
    // 옛 위젯 체류 배구공(.beagu-sb-ball)은 이 모듈이 대신하므로 즉시 걷어 낸다.
    try {
      new MutationObserver((muts) => {
        for (const m of muts) for (const n of m.addedNodes) {
          if (n && n.nodeType === 1 && n.classList && n.classList.contains('beagu-sb-ball')) { try { n.remove(); } catch (_) {} }
        }
      }).observe(document.documentElement, { childList: true });
    } catch (_) {}
    setInterval(tick, 1000);
  }

  /* ---------- 시험·미리보기 훅 ---------- */
  const api = {
    spawn: (opts) => spawnBall(opts || {}),
    trigger: (opts) => spawnBall(opts || {}),
    catchBall: () => { if (activeBall) { try { activeBall.el.click(); } catch (_) {} return true; } return false; },
    remove: () => { if (activeBall) removeBall(activeBall); },
    addDwell: (ms) => { accum += Math.max(0, Number(ms) || 0); persist(); return dwellMs(); },
    tick: () => { tick(); return api.state(); },
    reset: () => { accum = 0; since = (document.hidden || !owner) ? 0 : Date.now(); mem.accum = 0; mem.spawns = 0; mem.dailyDone = ''; try { sessionStorage.removeItem(SESSION_KEY); } catch (_) {} removeBall(activeBall); return api.state(); },
    state: () => ({
      active: !!activeBall, dwellMs: dwellMs(), spawns: mem.spawns, firstMs: FIRST_MS, everyMs: EVERY_MS,
      owner, hidden: !!document.hidden, reduced: REDUCED, dailyDone: mem.dailyDone,
      ball: activeBall ? { x: activeBall.el.style.transform, roundId: activeBall.roundId, dbg: activeBall.dbg || null } : null,
    }),
  };
  window.__beaguDwellBall = api;
  // 옛 시험 훅 이름도 같은 모듈을 가리키게 한다.
  try { window.__beaguStayBallTest = api; } catch (_) {}

  function boot() {
    ensureStyle();
    loadState();
    accum = mem.accum;
    refreshOwner();
    resume();
    bind();
    tick();
    if (SPAWN_NOW) setTimeout(() => { if (!activeBall) spawnBall({}); }, 350);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
