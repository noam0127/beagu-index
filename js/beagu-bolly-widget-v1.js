/* v2.02.15 · 상시 볼리 위젯 — 우측 하단 안경 쓴 연필 볼리(둥둥) + 「어떤 것이든 물어보세요」
 * v2.02.21: ① 입력칸 Enter는 한글 IME 조합 중(isComposing·keyCode 229)에는 보내지 않는다(조합이 끝난 뒤 Enter만 전송).
 *   ② 닫기·새 대화마다 대화 세대(chatGen)를 올려, 늦게 도착한 이전 요청 응답은 이전 질문(lastQuestion)·대화·busy를 건드리지 못한다.
 *   ③ 이전 답변의 👍/👎 투표처럼 기존 내용만 바뀔 때는 읽던 스크롤 위치와 투표 영역 포커스를 지키고, 새 질문·답변이 붙을 때만 맨 아래로 내린다.
 * v2.02.19: 볼리 토스 게임은 위젯 대화창 하나에 게임 하나 — 답 대기(wait) · 직접 요청(manual) · 회원번호 재발급
 *   대기(lost)가 모두 같은 게임 창 하나를 쓴다(이미 열려 있으면 새로 만들지 않고 이어 간다).
 *   답이나 재발급 결과가 도착해도 게임은 끊지 않고, 사용자가 「종료하기」를 누를 때만 닫힌다.
 *   직접 게임 요청(「배구토스게임」「게임하고 싶어」)은 Edge(ask) 호출 없이 게임 창을 띄운다.
 *   재발급 접수 응답이 issued면 바로 새 회원번호를, pending이면 2.5초 간격으로 상태를 확인해
 *   issued가 되면 새 회원번호 결과를 바로 보여 준다(게임은 그대로).
 * 기본 채팅방(index.html·school-qa.html)·게임 화면 4종(games·teacher-run·teacher-volleyball-duel·teacher-volleyball)과 관리자·종료·리다이렉트 화면에는 넣지 않는다(v2.02.28f).
 * - 최대한 기본 채팅창처럼: 볼리 첫 말풍선 → 빠른 선택 칩(회원번호 재발급 / 웹 불편 접수 / 내 접수 상태 / 예시 질문)
 *   → 사용자 말풍선 → 볼리 말풍선. 학교·배구지수 질문은 beagu-school-qa-v1(ask)로 답+후속 질문 칩.
 * - 회원번호 재발급(학교·시기)·웹 불편은 대화 안의 입력 카드로 받아 beagu-web-feedback-v1 로 익명 접수(public.web_feedback_v1).
 * - 예전 참여코드나 적립코드를 아는데 회원번호를 모르는 경우: 대화 안 코드 입력 → beagu-level-api login/member_number 로 회원번호 확인·세션 저장.
 * - 같은 브라우저(localStorage 익명 device_id)에서만 내 접수 상태 조회(대기/발급+새 회원번호). 남의 번호 조회 경로 없음.
 * - 개인 기록 저장 없음: 위젯을 닫으면 대화를 비운다(대화를 localStorage 등에 저장하지 않는다).
 */
(() => {
  'use strict';
  if (window.__beaguBollyWidgetV1) return;
  window.__beaguBollyWidgetV1 = true;
  if (window.self !== window.top) return;
  const path = String(location.pathname || '').toLowerCase();
  // v2.02.28f: 게임 화면 4종은 우측 하단 FAB가 모바일 조작부를 가리지 않도록 위젯을 띄우지 않는다.
  if (path === '/' || /^\/(index|school-qa|admin|admin-updates|admin-enroll|games|teacher-run|teacher-volleyball-duel|teacher-volleyball)\.html$/.test(path)) return;

  const API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-web-feedback-v1';
  const QA_API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-school-qa-v1';
  /* v2.02.22 질문 실패 대안 — 답을 받지 못해도 공개 자료로 이어지는 길을 함께 보여 준다. */
  const QA_FAILURE_LINKS = [
    { label: '지역검색', href: '/search.html' },
    { label: '학교 비교', href: '/statistics.html' },
    { label: '둘러보기', href: '/home.html' },
  ];
  const LEVEL_API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
  const DEVICE_KEY = 'beagu-widget-device-v1';
  const SCRIPT_SRC = (document.currentScript && document.currentScript.src) || '';
  const CSS_HREF = SCRIPT_SRC
    ? SCRIPT_SRC.replace(/\/js\/beagu-bolly-widget-v1\.js.*$/, '/styles/beagu-bolly-widget-v1.css?v=20261226-v202228')
    : 'styles/beagu-bolly-widget-v1.css?v=20261226-v202228';
  // v2.02.07: 답을 기다리는 말풍선(작은 창) 안에서 도는 볼리 토스 미니게임 엔진·스타일(필요할 때만 불러온다)
  const TOSS_JS_SRC = SCRIPT_SRC
    ? SCRIPT_SRC.replace(/\/js\/beagu-bolly-widget-v1\.js.*$/, '/js/beagu-bolly-toss-v1.js?v=20261226-v202228i')
    : 'js/beagu-bolly-toss-v1.js?v=20261226-v202228i';
  const TOSS_CSS_HREF = SCRIPT_SRC
    ? SCRIPT_SRC.replace(/\/js\/beagu-bolly-widget-v1\.js.*$/, '/styles/beagu-bolly-toss-v1.css?v=20261226-v202228i')
    : 'styles/beagu-bolly-toss-v1.css?v=20261226-v202228i';
  function ensureTossCss() {
    try {
      if (document.querySelector('link[data-beagu-bolly-toss-css]')) return;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = TOSS_CSS_HREF;
      link.setAttribute('data-beagu-bolly-toss-css', '1');
      document.head.appendChild(link);
    } catch (_) { /* CSS 없이도 게임은 동작 */ }
  }

  function ensureCss() {
    try {
      if (document.querySelector('link[data-beagu-bolly-widget-css]')) return;
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = CSS_HREF;
      link.setAttribute('data-beagu-bolly-widget-css', '1');
      document.head.appendChild(link);
    } catch (_) { /* CSS 없이도 동작 */ }
  }

  function memoryDeviceId() {
    if (!memoryDeviceId.value) {
      const arr = new Uint8Array(16);
      crypto.getRandomValues(arr);
      memoryDeviceId.value = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
    }
    return memoryDeviceId.value;
  }
  function deviceId() {
    try {
      let id = localStorage.getItem(DEVICE_KEY) || '';
      if (!/^[a-f0-9]{16,64}$/.test(id)) {
        const arr = new Uint8Array(16);
        crypto.getRandomValues(arr);
        id = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
        localStorage.setItem(DEVICE_KEY, id);
      }
      return id;
    } catch (_) {
      return memoryDeviceId();
    }
  }

  const MASCOT = `
  <svg viewBox="0 0 120 124" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="beaguBwBodyGrad" cx="38%" cy="30%" r="80%">
        <stop offset="0%" stop-color="#fffaf0"/><stop offset="55%" stop-color="#f7ecd9"/><stop offset="100%" stop-color="#ecdcc0"/>
      </radialGradient>
    </defs>
    <ellipse cx="58" cy="116" rx="26" ry="4" fill="#2f3a4a" opacity=".12"/>
    <circle cx="58" cy="58" r="46" fill="url(#beaguBwBodyGrad)" stroke="#e3d3b4" stroke-width="2"/>
    <g fill="none" stroke="#d9c8a6" stroke-width="2.2" stroke-linecap="round" opacity=".55">
      <path d="M16 38 Q46 54 42 104"/><path d="M44 14 Q62 34 98 28"/>
    </g>
    <ellipse cx="40" cy="32" rx="13" ry="7.5" fill="#fff" opacity=".5" transform="rotate(-24 40 32)"/>
    <g fill="none" stroke="#2f3a4a" stroke-width="3">
      <circle cx="43" cy="58" r="11.5" fill="#ffffffd9"/><circle cx="72" cy="58" r="11.5" fill="#ffffffd9"/>
      <path d="M54.5 58 h6"/><path d="M31.5 56 l-6.5 -2.6"/><path d="M83.5 56 l6.5 -2.6"/>
    </g>
    <circle cx="43" cy="58" r="3" fill="#2f3a4a"/><circle cx="72" cy="58" r="3" fill="#2f3a4a"/>
    <circle cx="44.2" cy="56.8" r="1" fill="#fff"/><circle cx="73.2" cy="56.8" r="1" fill="#fff"/>
    <path d="M52 75 Q58 80.5 64 75" fill="none" stroke="#2f3a4a" stroke-width="2.6" stroke-linecap="round"/>
    <ellipse cx="31" cy="72" rx="5" ry="3.3" fill="#f4b8c4" opacity=".8"/>
    <ellipse cx="84" cy="72" rx="5" ry="3.3" fill="#f4b8c4" opacity=".8"/>
    <g transform="rotate(24 96 84)">
      <rect x="90" y="50" width="11" height="44" rx="3" fill="#ffcf4d" stroke="#c99a1f" stroke-width="1.6"/>
      <path d="M90 50 l5.5 -10 l5.5 10 z" fill="#f3d9b0" stroke="#c99a1f" stroke-width="1.6"/>
      <path d="M93.5 43 l2 4 l2 -4 z" fill="#2f3a4a"/>
      <rect x="90" y="88" width="11" height="7" rx="2" fill="#f08a8a" stroke="#c99a1f" stroke-width="1.4"/>
    </g>
    <circle cx="91" cy="86" r="7" fill="#fffaf0" stroke="#e3d3b4" stroke-width="2"/>
  </svg>`;
  const MASCOT_MINI = `
  <svg viewBox="0 0 120 124" aria-hidden="true" focusable="false">
    <circle cx="58" cy="58" r="46" fill="#fff7e6" stroke="#e3d3b4" stroke-width="5"/>
    <g fill="none" stroke="#2f3a4a" stroke-width="5">
      <circle cx="43" cy="58" r="12" fill="#ffffffd9"/><circle cx="72" cy="58" r="12" fill="#ffffffd9"/>
      <path d="M55 58 h5"/>
    </g>
    <circle cx="43" cy="58" r="3.6" fill="#2f3a4a"/><circle cx="72" cy="58" r="3.6" fill="#2f3a4a"/>
    <path d="M51 76 Q58 82 65 76" fill="none" stroke="#2f3a4a" stroke-width="4" stroke-linecap="round"/>
  </svg>`;

  const root = document.createElement('div');
  root.className = 'beagu-bw-root';
  root.id = 'beaguBwRoot';
  root.innerHTML = `
    <section class="beagu-bw-panel" id="beaguBwPanel" role="dialog" aria-modal="false" aria-labelledby="beaguBwTitle" hidden>
      <div class="beagu-bw-head">
        <span class="beagu-bw-head-avatar" aria-hidden="true">${MASCOT_MINI}</span>
        <div class="beagu-bw-head-copy"><strong id="beaguBwTitle">볼리</strong><small>회원증 · 웹 불편 문의 접수</small></div>
        <button type="button" class="beagu-bw-close" id="beaguBwClose" aria-label="볼리 창 닫기">✕</button>
      </div>
      <div class="beagu-bw-body" id="beaguBwBody" role="log" aria-live="polite"></div>
      <div class="beagu-bw-composer">
        <input class="beagu-bw-input" id="beaguBwAsk" type="text" maxlength="200" autocomplete="off" placeholder="예: 회원번호를 잊어버렸어요 / 화면이 안 열려요" aria-label="볼리에게 할 말">
        <button type="button" class="beagu-bw-send" id="beaguBwSend" aria-label="보내기" title="보내기">➤</button>
      </div>
    </section>
    <div class="beagu-bw-fabwrap">
      <span class="beagu-bw-bubble" aria-hidden="true">회원증 · 웹 불편 문의</span>
      <button type="button" class="beagu-bw-fab" id="beaguBwFab" aria-haspopup="dialog" aria-expanded="false" aria-controls="beaguBwPanel" aria-label="볼리에게 물어보기 — 회원증 · 웹 불편 문의">
        <span class="beagu-bw-anim" aria-hidden="true">${MASCOT}</span>
        <span class="beagu-bw-fab-text">회원증 · 웹 불편 문의</span>
      </button>
      <span class="beagu-bw-flag" id="beaguBwFlag" hidden></span>
    </div>`;
  const panel = root.querySelector('#beaguBwPanel');
  const body = root.querySelector('#beaguBwBody');
  const fab = root.querySelector('#beaguBwFab');
  const closeBtn = root.querySelector('#beaguBwClose');
  const flag = root.querySelector('#beaguBwFlag');
  const askInput = root.querySelector('#beaguBwAsk');

  const state = { open: false, chat: [], busy: false, askText: '', items: null, itemsError: false, statusLoaded: false, seq: 0 };
  // v2.02.21 대화 세대 — 닫기·새 대화마다 하나씩 올린다. 세대가 다른 늦은 응답은 lastQuestion·대화·busy에 반영하지 않는다.
  let chatGen = 0;

  /* ---------- v2.02.19 볼리 토스 게임 하나로 통일 (위젯) ----------
   * 답 대기(wait) · 직접 요청(manual) · 회원번호 재발급 대기(lost) 모두 이 관리자 하나를 거친다.
   * 게임 창 호스트(.beagu-bw-toss-host)는 대화 영역(body)의 DOM을 다시 그려도 지워지지 않게
   * render()가 body 맨 끝에 다시 붙여 둔다(언제나 하나만, 대화 맨 아래).
   * 답이 도착해도 게임은 끊지 않고, 「종료하기」를 누를 때만 닫힌다. */
  let tossEnginePromise = null;
  let widgetTossHost = null;
  let widgetTossCtrl = null;
  let widgetTossMode = '';
  let widgetTossLabelEl = null;
  let widgetTossDotsEl = null;
  function ensureTossEngine() {
    if (window.BeaguBollyToss && typeof window.BeaguBollyToss.mount === 'function') return Promise.resolve(window.BeaguBollyToss);
    if (tossEnginePromise) return tossEnginePromise;
    ensureTossCss();
    tossEnginePromise = new Promise((resolve) => {
      const done = () => resolve(window.BeaguBollyToss && typeof window.BeaguBollyToss.mount === 'function' ? window.BeaguBollyToss : null);
      try {
        const s = document.createElement('script');
        s.src = TOSS_JS_SRC; s.async = true;
        s.onload = done; s.onerror = done;
        document.head.appendChild(s);
      } catch (_) { resolve(null); }
    });
    return tossEnginePromise;
  }
  function widgetTossActive() {
    if (!widgetTossCtrl) return false;
    try {
      const st = typeof widgetTossCtrl.getState === 'function' ? widgetTossCtrl.getState() : null;
      return !st || (!st.stopped && !st.exiting);
    } catch (_) { return false; }
  }
  function widgetTossRemove() {
    if (widgetTossCtrl) { try { widgetTossCtrl.stop(); } catch (_) {} }
    widgetTossCtrl = null;
    widgetTossMode = '';
    widgetTossLabelEl = null;
    widgetTossDotsEl = null;
    if (widgetTossHost) { try { widgetTossHost.remove(); } catch (_) {} }
    widgetTossHost = null;
  }
  function widgetTossLabel(text, waiting) {
    if (widgetTossLabelEl && typeof text === 'string') widgetTossLabelEl.textContent = text;
    if (widgetTossDotsEl && widgetTossDotsEl.style) widgetTossDotsEl.style.display = waiting === true ? '' : 'none';
  }
  function widgetTossEnded() {
    const endedMode = widgetTossMode;
    widgetTossCtrl = null;
    widgetTossMode = '';
    widgetTossLabelEl = null;
    widgetTossDotsEl = null;
    if (widgetTossHost) { try { widgetTossHost.remove(); } catch (_) {} }
    widgetTossHost = null;
    if (endedMode === 'manual') {
      pushBot({ text: '토스 게임을 마쳤어요. 또 하고 싶으면 「토스게임」이라고 말해 주세요.' });
    }
    if (state.open) render();
  }
  function widgetTossOpen(opts) {
    const o = opts || {};
    const mode = o.mode || 'manual';
    const label = typeof o.label === 'string' ? o.label : '';
    if (widgetTossActive()) {
      // 이미 진행 중인 게임은 그대로 이어 간다 — 새 게임을 만들지 않는다.
      widgetTossMode = mode;
      widgetTossLabel(label, mode === 'wait');
      if (state.open && widgetTossHost) panel.appendChild(widgetTossHost);
      return;
    }
    widgetTossRemove();
    const host = document.createElement('div');
    host.className = 'beagu-bw-toss-host';
    host.setAttribute('data-bw-toss-host', '1');
    const slot = document.createElement('div');
    slot.className = 'beagu-bw-toss-slot';
    host.appendChild(slot);
    const line = document.createElement('div');
    line.className = 'pending-line';
    widgetTossLabelEl = document.createElement('span');
    widgetTossLabelEl.className = 'pending-stage';
    widgetTossLabelEl.textContent = label;
    widgetTossDotsEl = document.createElement('span');
    widgetTossDotsEl.className = 'pending-dots';
    widgetTossDotsEl.setAttribute('aria-hidden', 'true');
    widgetTossDotsEl.append(document.createElement('i'), document.createElement('i'), document.createElement('i'));
    widgetTossDotsEl.style.display = mode === 'wait' ? '' : 'none';
    line.append(widgetTossLabelEl, widgetTossDotsEl);
    widgetTossHost = host;
    widgetTossMode = mode;
    if (state.open) panel.appendChild(host);
    ensureTossEngine().then((engine) => {
      if (!engine || widgetTossHost !== host) return;
      try {
        // v2.02.28: 위젯도 작은 사각형 창이 아니라 대화 패널 전체를 배경으로 하는 투명 오버레이에서 자동 시작한다.
        widgetTossCtrl = engine.mount(slot, {
          variant: 'overlay',
          overlay: true,
          autoStart: true,
          stageLine: line,
          waiting: mode === 'wait',
          returnTarget: () => fab || null,
          onEnd: () => { widgetTossEnded(); },
        });
      } catch (_) { widgetTossCtrl = null; }
    });
  }
  function widgetTossFinish() {
    // v2.02.28: 답이 도착하면 볼리가 미니볼리 아이콘(fab) 자리로 날아가 안착한 뒤 닫힌다.
    if (!widgetTossCtrl) { widgetTossRemove(); return; }
    const ctrl = widgetTossCtrl;
    widgetTossMode = 'finishing';
    if (typeof ctrl.finish !== 'function') { widgetTossRemove(); return; }
    try {
      Promise.resolve(ctrl.finish()).then(() => {
        if (widgetTossCtrl === ctrl) widgetTossRemove();
      }).catch(() => { if (widgetTossCtrl === ctrl) widgetTossRemove(); });
    } catch (_) { widgetTossRemove(); }
  }
  function widgetTossWaitDone() {
    // v2.02.28: 답이 도착하면 게임 오버레이를 닫고 바로 답을 읽을 수 있게 한다.
    widgetTossFinish();
  }

  const esc = (s) => String(s == null ? '' : s);
  const pageLabel = () => { try { return (location.pathname || '/') + (location.search || ''); } catch (_) { return ''; } };
  const shortDate = (iso) => {
    const t = Date.parse(iso || '');
    if (!Number.isFinite(t)) return '';
    const d = new Date(t);
    return (d.getMonth() + 1) + '/' + d.getDate();
  };
  const STATUS = {
    pending: { cls: 'pending', label: '대기중' },
    issued: { cls: 'issued', label: '발급 완료' },
    fixed: { cls: 'fixed', label: '해결됨' },
    wontfix: { cls: 'wontfix', label: '안내' }
  };
  const KIND = { member_lost: '회원번호 재발급', web_issue: '웹 불편' };

  async function api(payload) {
    const res = await fetch(API, { method: 'POST', cache: 'no-store', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data: data || {} };
  }

  // v2.02.20 — 접수 한도(RATE_LIMITED)는 서버 폭주가 아니라 같은 기기의 짧은 시간 접수 제한이다.
  function rateLimitWaitLabel(seconds) {
    const sec = Math.max(1, Math.round(Number(seconds) || 0));
    if (sec < 60) return '약 ' + sec + '초';
    if (sec < 3600) { const m = Math.floor(sec / 60), s = sec % 60; return '약 ' + m + '분' + (s ? ' ' + s + '초' : ''); }
    const h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
    return '약 ' + h + '시간' + (m ? ' ' + m + '분' : '');
  }
  function rateLimitNotice(res) {
    const data = (res && res.data) || {};
    const sec = Number(data.retry_after_seconds);
    const limit = Number(data.limit_count) > 0
      ? '같은 기기에서 ' + (data.limit_window === '1d' ? '하루 ' : '10분에 ') + data.limit_count + '건까지 접수할 수 있어요. '
      : '';
    return '짧은 시간에 접수를 여러 번 보내 잠시 쉬어요. ' + limit +
      (sec > 0 ? rateLimitWaitLabel(sec) + ' 뒤에 다시 시도해 주세요.' : '몇 분 뒤에 다시 시도해 주세요.');
  }

  async function loadStatus() {
    try {
      const res = await api({ action: 'status', device_id: deviceId() });
      if (res.ok && Array.isArray(res.data.items)) { state.items = res.data.items; state.itemsError = false; }
      else state.itemsError = true;
    } catch (_) { state.itemsError = true; }
    state.statusLoaded = true;
    const pendingIssue = Array.isArray(state.items) && state.items.some((it) => it.kind === 'member_lost' && (it.status === 'issued' || it.status === 'fixed'));
    flag.hidden = !pendingIssue;
  }

  // v2.02.10: 기본대화와 같은 기준의 회원번호 분실·재발급 문형(참여코드를 잊어버렸어 포함).
  function memberLostText(text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t) return false;
    if (/적립\s*코드|공통\s*참여\s*코드|응답자|선생님\s*이름/.test(t)) return false;
    if (/(회원\s*번호|번호).{0,8}(기억|모르|잃|분실|까먹)|기억이\s*안\s*나|기억\s*안\s*나|기억이\s*안나|회원번호\s*분실|회원번호\s*재발급/.test(t)) return true;
    if (/(?:회원\s*번호|참여\s*코드|개인\s*참여\s*코드|코드).{0,12}(?:잊|기억이?\s*안|기억\s*나지|생각이?\s*안|분실|못\s*찾)/.test(t)) return true;
    if (/코드[가를은는이가]?.{0,6}(?:기억이?\s*안|잊|분실|생각이?\s*안)/.test(t)) return true;
    if (/회원\s*번호\s*재발급|(?:회원\s*번호|회원증).{0,8}(?:다시\s*(?:발급|받)|새로\s*(?:발급|받))/.test(t)) return true;
    return false;
  }
  // v2.02.25: 위젯 불편 접수 카드에 채울 본문. 「불편사항 관리자 …」는 접두사 뒤, 문장 끝의 「… 불편접수야 /
  // 불편ㄴ접수 / 방금은 불편접수였어」는 표지만 떼고 남은 내용을 쓴다. 남는 내용이 없으면 ''(→ 직전 발화 사용).
  function issueBodyFromText(text) {
    const raw = String(text || '').replace(/\s+/g, ' ').trim();
    const t = raw.replace(/([가-힣])[ㄱ-ㅎㅏ-ㅣ]+([가-힣])/g, '$1$2');
    const manager = t.match(/^["'‘’“”「」]?\s*불편\s*사항\s*관리자\s*["'‘’“”「」]?\s*[:,]?\s*(.*)$/);
    if (manager) return manager[1].replace(/^["'‘’“”「」]\s*/, '').replace(/["'‘’“”「」]\s*$/, '').trim().slice(0, 1000);
    const trailing = /(?:^|[\s.!?~,])(?:웹\s*)?(?:불편|오류|버그|건의|문의|제보)\s*(?:사항\s*)?(?:접수|신고|제보|등록)\s*(?:로)?\s*(?:야|이야|이었어|였어|이다|이에요|예요|해\s*줘|해\s*주세요|해줘|해주세요|해\s*줄래|할래|할게|해\s*놔|부탁(?:해|해요|드려|드릴게)?)?\s*[.!?~]*\s*$/;
    const m = t.match(trailing);
    if (!m) return raw.slice(0, 1000);
    const body = t.slice(0, m.index).replace(/(?:방금은|방금|아까는|아까|지금은|지금)\s*$/, '').replace(/[.!?~,]+$/, '').trim();
    return body.replace(/\s+/g, '').length >= 4 ? body.slice(0, 1000) : '';
  }
  function previousUserText() {
    for (let i = state.chat.length - 2; i >= 0; i -= 1) {
      const m = state.chat[i];
      if (m && m.role === 'user' && typeof m.text === 'string' && m.text.trim()) return m.text.trim().slice(0, 1000);
    }
    return '';
  }
  function classify(text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t) return 'empty';
    // v2.02.25: 접두사를 정하는 선언(「'불편사항 관리자' 라고 시작할게」)은 접수 카드가 아니라 볼리에게 묻는다.
    if (/^["'‘’“”「」]?\s*불편\s*사항\s*관리자\s*["'‘’“”「」]?\s*[:,]?\s*/.test(t) && /(?:라고|이라고)\s*(?:치면|하면|부르면|시작|외치|말하|쓰면|생각)|명령이라고/.test(t)) return 'school';
    // v2.02.10: 참여코드를 아는데 회원번호를 모르는 경우(참여코드 확인 카드)가 먼저다.
    if (needsCodeLookup(t)) return 'school';
    // v2.02.10: 회원번호 분실·재발급은 참여코드 규칙보다 먼저 재발급 카드로 간다(「설문 후 참여코드를 잊어버렸어」 포함).
    if (memberLostText(t)) return 'member_lost';
    if (/참여\s*코드|적립\s*코드/.test(t) && !/등록이\s*안|안\s*돼|안돼|오류|버그/.test(t)) return 'school';
    if (/회원증|적립코드|로그인|로그아웃|오류|버그|안\s*보|안보|안\s*떠|안떠|안\s*돼|안돼|안\s*열|안열|깨져|이상해|불편|비어|빈칸|사라|눌러|클릭|메뉴|화면|글씨|글자가|잘려|멈춰|느려|로딩|저장이\s*안|등록이\s*안/.test(t)) return 'web_issue';
    return 'school';
  }
  function needsCodeLookup(text) {
    const t = String(text || '').replace(/\s+/g, ' ');
    if (!/참여\s*코드|적립\s*코드/.test(t)) return false;
    if (/잊|분실/.test(t) && !/아는데|알고/.test(t)) return false;
    return /아는데|알고|회원\s*번호|모르|확인|찾/.test(t);
  }

  /* ---------- v2.02.15 직접 게임 요청 · 회원번호 재발급 대기 ↔ 토스 게임 ---------- */
  const LOST_POLL_MS = 2500;
  const LOST_POLL_MAX_MS = 5 * 60 * 1000;
  function widgetAutoNote(note) {
    if (!note) return '';
    return note === 'auto_matched' ? '설문 참여 자동 확인' : String(note);
  }
  // 「배구토스게임」「토스게임」「게임하고 싶어」「대기중 게임하고 싶어」 등 게임 실행 의도 — Edge(ask)를 부르지 않는다.
  function tossGameIntentText(text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t || t.length > 40) return false;
    if (/(초등학교|중학교|고등학교|전보|승진|급여|월급|설문)/.test(t)) return false;
    if (/배구\s*토스/.test(t) || /토스\s*(게임|미니|연습|놀이)/.test(t)) return true;
    if (/(게임|토스).{0,6}(하고\s*싶|하고싶|할래|할\s?래|하자|해\s?줘|해줘|켜\s?줘|켜줘|시작|있어|있나|돼|될까)/.test(t)) return true;
    if (/(하고\s*싶|하고싶|할래|하자|해줘|켜줘|놀고\s*싶).{0,6}(게임|토스)/.test(t)) return true;
    if (/(대기\s*중|기다리(면|는|면서|는\s*동안|는\s*중)).{0,8}(게임|토스)/.test(t)) return true;
    if (/^(게임|토스)$/.test(t)) return true;
    return false;
  }
  function updateWidgetCardStatus(index, c) {
    try {
      const el = body.querySelector('[data-bw-status="' + index + '"]');
      if (!el) return;
      el.textContent = String(c.status || '');
      el.classList.toggle('is-error', !!c.error);
    } catch (_) {}
  }
  function showWidgetLostIssued(m, data, duplicate) {
    if (!m) return;
    m.card.done = true; m.card.busy = false;
    m.lostIssued = { code: data.result_code, id: data.id, duplicate: !!duplicate };
    m.text = duplicate ? '회원번호 재발급 결과예요.' : '회원번호 재발급이 처리됐어요.';
  }
  // v2.02.15: 재발급 대기 중 2.5초 간격으로 상태를 확인한다. issued가 되면 결과를 바로 띄운다(v2.02.19: 게임은 끊지 않는다).
  function pollWidgetLost(m, index, c) {
    const startedAt = Date.now();
    const gen = chatGen;
    const timer = setInterval(async () => {
      try {
        if (gen !== chatGen || !state.open || !state.chat.includes(m) || c.done) { clearInterval(timer); return; }
        if (Date.now() - startedAt > LOST_POLL_MAX_MS) {
          clearInterval(timer);
          if (!c.done) {
            c.status = '확인 중이에요. 확인되는 대로 「📋 내 접수 상태」에서 새 회원번호를 보여 드려요.';
            updateWidgetCardStatus(index, c);
          }
          return;
        }
        const res = await api({ action: 'status', device_id: deviceId() });
        if (gen !== chatGen || !state.open || !state.chat.includes(m)) { clearInterval(timer); return; }
        if (!res.ok || !Array.isArray(res.data.items)) return;
        const it = res.data.items.find((x) => x && x.id === c.pendingId);
        if (it && it.status === 'issued' && it.result_code) {
          clearInterval(timer);
          if (c.done) return;
          widgetTossFinish();
          showWidgetLostIssued(m, it, false);
          pushBot({ text: '이 번호로 회원증에서 로그인하면 배구공 200개와 Lv.2 혜택을 바로 받을 수 있어요. 내 접수 상태에서도 다시 볼 수 있어요.', chips: [{ label: '📋 내 접수 상태', act: 'mine' }] });
          void loadStatus();
          if (state.open) render();
        }
      } catch (_) {}
    }, LOST_POLL_MS);
    return timer;
  }

  /* ---------- 말풍선 본문(표 지원) ---------- */
  function splitTableRow(line) {
    return String(line).trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  }
  function botTextHtml(text) {
    const lines = String(text || '').split('\n');
    const out = [];
    const isRow = (s) => /^\s*\|.*\|\s*$/.test(s);
    const isSep = (s) => /^\s*\|?[\s:|-]+\|?\s*$/.test(s) && s.includes('-');
    let i = 0;
    while (i < lines.length) {
      if (isRow(lines[i]) && i + 1 < lines.length && isSep(lines[i + 1])) {
        const head = splitTableRow(lines[i]);
        i += 2;
        const rows = [];
        while (i < lines.length && isRow(lines[i])) { rows.push(splitTableRow(lines[i])); i++; }
        out.push('<div class="beagu-bw-table-wrap"><table class="beagu-bw-table"><thead><tr>' + head.map((c) => '<th>' + esc(c) + '</th>').join('') + '</tr></thead><tbody>' + rows.map((r) => '<tr>' + r.map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>');
        continue;
      }
      out.push(esc(lines[i]));
      i++;
    }
    return out.join('\n');
  }

  /* ---------- 렌더 ---------- */
  function mineCardsHtml() {
    if (state.itemsError) return '<p class="beagu-bw-warn">접수 상태를 불러오지 못했어요. 잠시 후 다시 물어봐 주세요.</p>';
    if (state.items === null) return '<p class="beagu-bw-sub">불러오는 중이에요…</p>';
    if (!state.items.length) return '<p class="beagu-bw-sub">이 브라우저에서 접수한 내용이 없어요.</p>';
    return state.items.map((it) => {
      const st = STATUS[it.status] || STATUS.pending;
      const title = it.kind === 'member_lost'
        ? esc(it.school_text || '') + (it.date_text ? ' · ' + esc(it.date_text) : '')
        : esc(it.body || '');
      const result = it.status === 'issued' && it.result_code
        ? `<div class="beagu-bw-result">새 회원번호 <b>${esc(it.result_code)}</b>${it.admin_note ? ' — ' + esc(widgetAutoNote(it.admin_note)) : ''}</div>`
        : (it.admin_note ? `<div class="beagu-bw-result">${esc(widgetAutoNote(it.admin_note))}</div>` : '');
      return `<div class="beagu-bw-card">
        <div class="beagu-bw-card-head"><span class="beagu-bw-card-kind">${KIND[it.kind] || '접수'} · #${esc(it.id)}</span><span class="beagu-bw-card-date">${esc(shortDate(it.created_at))}</span></div>
        <p class="beagu-bw-card-text">${title}</p>
        <div style="margin-top:6px"><span class="beagu-bw-badge ${st.cls}">${st.label}</span></div>
        ${result}
      </div>`;
    }).join('');
  }

  function cardHtml(m, i) {
    if (!m.card || m.card.done) return '';
    const c = m.card;
    const status = `<p class="beagu-bw-status${c.error ? ' is-error' : ''}" data-bw-status="${i}" role="status" aria-live="polite">${esc(c.status || '')}</p>`;
    if (c.type === 'lost') {
      return `<div class="beagu-bw-inline-card" data-card="lost">
        <label class="beagu-bw-field"><span>① 설문에 참여한 학교</span><input class="beagu-bw-input" data-lost-school="${i}" type="text" maxlength="80" autocomplete="off" placeholder="예: 서울 OO초등학교" value="${esc(c.school || '')}"></label>
        <label class="beagu-bw-field"><span>② 대략적인 시기</span><input class="beagu-bw-input" data-lost-date="${i}" type="text" maxlength="60" autocomplete="off" placeholder="예: 12월 3일 · 12월 · 12월 첫째 주" value="${esc(c.date || '')}"></label>
        <p class="beagu-bw-note">회원번호와 설문 학교·응답은 서로 연결되지 않아요. 이번에 대조한 내용은 발급 확인 용도로만 쓰이고 따로 기록되지 않아요.</p>
        <button type="button" class="beagu-bw-btn primary" data-card-submit="${i}" ${c.busy ? 'disabled' : ''}>재발급 접수</button>
        ${status}
      </div>`;
    }
    if (c.type === 'issue') {
      const chips = ['회원증이 안 보여요', '적립코드 등록이 안 돼요', '버튼이 안 눌러져요'];
      return `<div class="beagu-bw-inline-card" data-card="issue">
        <div class="beagu-bw-chips">${chips.map((t) => `<button type="button" class="beagu-bw-chip" data-issue-chip="${i}" data-text="${esc(t)}">${esc(t)}</button>`).join('')}</div>
        <textarea class="beagu-bw-textarea" data-issue-text="${i}" maxlength="1000" placeholder="어떤 점이 불편했나요?">${esc(c.body || '')}</textarea>
        <p class="beagu-bw-fine">지금 화면: ${esc(pageLabel())} · 이 화면 주소도 함께 남아요.</p>
        <button type="button" class="beagu-bw-btn primary" data-card-submit="${i}" ${c.busy ? 'disabled' : ''}>접수하기</button>
        ${status}
      </div>`;
    }
    return '';
  }

  function messageHtml(m, i) {
    if (m.role === 'user') return `<div class="beagu-bw-row-user"><div class="beagu-bw-msg user"><p>${esc(m.text)}</p></div></div>`;
    const chips = (m.chips || []).length
      ? `<div class="beagu-bw-followups" aria-label="빠른 선택">${m.chips.map((c, j) => (c.act
        ? `<button type="button" class="beagu-bw-chip" data-quick="${esc(c.act)}">${esc(c.label)}</button>`
        : `<button type="button" class="beagu-bw-chip" data-question="${esc(c.question || c)}" data-followup-index="${i}">${esc(c.label || c.question)}</button>`)).join('')}</div>` : '';
    const links = (m.links || []).length
      ? `<div class="beagu-bw-links">${m.links.map((l) => `<a class="beagu-bw-link" href="${esc(l.href)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`).join('')}</div>` : '';
    const card = cardHtml(m, i);
    const codeCard = m.codeAsk && !m.codeDone
      ? `<div class="beagu-bw-code-card"><p>예전 참여코드나 적립코드를 입력하면 회원번호를 바로 확인해 드려요.</p><div class="beagu-bw-row"><input class="beagu-bw-input" data-code-input="${i}" type="text" maxlength="120" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="회원번호·적립코드 입력" aria-label="회원번호 또는 적립코드" value="${esc(m.codeDraft || '')}"><button type="button" class="beagu-bw-btn small primary" data-code-submit="${i}" ${m.codePending ? 'disabled' : ''}>회원번호 확인</button></div><p class="beagu-bw-code-status${m.codeError ? ' is-error' : ''}" role="status" aria-live="polite">${esc(m.codeStatus || '')}</p></div>` : '';
    const codeDone = m.codeResult ? `<div class="beagu-bw-code-result">회원번호 <b>${esc(m.codeResult)}</b> — 꼭 적어 두거나 기억해 주세요.</div>` : '';
    const mineBlock = m.mine ? `<div class="beagu-bw-mine">${mineCardsHtml()}</div>` : '';
    // v2.02.19: 토스 게임 창은 말풍선 안이 아니라 대화 영역 맨 끝의 .beagu-bw-toss-host 하나에 산다(render() 참고).
    // v2.02.15: 자동 대조로 받은 새 회원번호 결과(재발급 카드가 결과로 바뀔 때)
    const lostIssued = m.lostIssued
      ? `<div class="beagu-bw-result beagu-bw-issued"><div class="beagu-bw-issued-head">${m.lostIssued.duplicate ? '이미 발급된 회원번호가 있어요 ✅' : '설문 참여가 확인돼서 새 회원번호를 바로 발급했어요 ✅'} (접수 #${esc(m.lostIssued.id)}번)</div><div>새 회원번호 <b>${esc(m.lostIssued.code)}</b> · 누적 배구공 200개 · Lv.2</div><div class="beagu-bw-issued-next">이 번호로 회원증에서 로그인하면 배구공 200개와 Lv.2 혜택을 바로 받을 수 있어요. 꼭 적어 두거나 기억해 주세요. 회원번호와 설문 학교·응답은 서로 연결되지 않아요.</div></div>`
      : '';
    return `<div class="beagu-bw-row-bot"><span class="beagu-bw-avatar" aria-hidden="true">${MASCOT_MINI}</span><div class="beagu-bw-bubble-col"><div class="beagu-bw-msg bot${m.pending ? ' is-pending' : ''}"><div class="beagu-bw-bot-text">${m.pending ? esc(m.text) : botTextHtml(m.text)}</div>${card}${lostIssued}${codeCard}${codeDone}${mineBlock}${links}</div>${chips}${feedbackHtml(m, i)}</div></div>`;
  }

  /* ---------- v2.02.11 답변 실전 반응 지표 — 👍 도움 됐어요 / 👎 아쉬워요 · 후속 질문 클릭 ---------- */
  const FB_STATUSES = ['answered', 'service_answer', 'clarify', 'tie_hold', 'private'];
  function widgetQaFeedbackIsTest() {
    try {
      if (typeof navigator !== 'undefined' && navigator.webdriver === true) return true;
      if (localStorage.getItem('beagu-owner-device-v1') === '1') return true;
    } catch (_) {}
    return false;
  }
  function sendQaFeedback(payload) {
    try {
      const body = Object.assign({ action: 'qa_feedback', device_id: deviceId(), source_kind: 'widget', is_test: widgetQaFeedbackIsTest() }, payload || {});
      // v2.02.28f: 시험 요청(is_test)에는 X-Beagu-Test: 1 헤더도 함께 보낸다(beagu-web-feedback-v1 CORS가 x-beagu-test를 허용한다).
      const fbHeaders = { 'Content-Type': 'application/json' };
      if (body.is_test === true) fbHeaders['X-Beagu-Test'] = '1';
      return fetch(API, { method: 'POST', cache: 'no-store', keepalive: true, credentials: 'omit', headers: fbHeaders, body: JSON.stringify(body) })
        .then((res) => res.json().catch(() => ({})).then((data) => ({ ok: res.ok, status: res.status, data: data || {} })))
        .catch(() => ({ ok: false, status: 0, data: {} }));
    } catch (_) { return Promise.resolve({ ok: false, status: 0, data: {} }); }
  }
  function feedbackHtml(m, i) {
    if (!m || m.role !== 'bot' || !m.answerMeta) return '';
    const chosen = m.fbVote || '';
    const locked = chosen ? ' disabled' : '';
    const upCls = 'beagu-bw-fb-btn' + (chosen === 'up' ? ' is-chosen' : '');
    const downCls = 'beagu-bw-fb-btn' + (chosen === 'down' ? ' is-chosen' : '');
    const status = chosen ? '<span class="beagu-bw-fb-status" role="status" aria-live="polite">고마워요!</span>'
      : (m.fbError ? '<span class="beagu-bw-fb-status is-error" role="status" aria-live="polite">잠시 후 다시 시도해 주세요.</span>' : '');
    // v2.02.21: 투표 뒤 다시 그려도 읽던 자리와 키보드 초점을 되찾도록 이 영역을 포커스 대상(tabindex=-1)으로 둔다.
    return `<div class="beagu-bw-feedback" data-feedback="${i}" tabindex="-1" aria-label="이 답변에 대한 의견"><button type="button" class="${upCls}" data-fb-vote="up" data-fb-index="${i}" aria-pressed="${chosen === 'up'}"${locked}>👍 도움 됐어요</button><button type="button" class="${downCls}" data-fb-vote="down" data-fb-index="${i}" aria-pressed="${chosen === 'down'}"${locked}>👎 아쉬워요</button>${status}</div>`;
  }
  async function voteFeedback(index, vote) {
    const m = state.chat[index];
    if (!m || !m.answerMeta || m.fbVote || m.fbBusy) return;
    if (vote !== 'up' && vote !== 'down') return;
    const gen = chatGen;
    m.fbBusy = true; m.fbError = false;
    const res = await sendQaFeedback({
      event_type: 'vote', vote,
      question_text: m.answerMeta.question || '',
      answer_preview: m.answerMeta.answerPreview || '',
      outcome: m.answerMeta.outcome || null,
      matched_by: m.answerMeta.matchedBy || null,
      intent: m.answerMeta.intent || null,
    });
    m.fbBusy = false;
    if (gen !== chatGen) return;
    if (res && res.ok && res.data && res.data.ok !== false) { m.fbVote = vote; m.fbError = false; }
    else m.fbError = true;
    // v2.02.21: 투표는 기존 답변의 상태만 바꾼다 — 맨 아래로 튀지 않고 읽던 스크롤 위치·투표 영역 포커스를 유지한다.
    if (state.open) render({ keepScroll: true });
  }
  function trackWidgetFollowup(index, followupText) {
    const m = state.chat[index];
    const text = String(followupText || '').replace(/\s+/g, ' ').trim().slice(0, 200);
    if (!m || !m.answerMeta || !text) return null;
    return sendQaFeedback({
      event_type: 'followup_click', vote: null,
      question_text: m.answerMeta.question || '',
      answer_preview: m.answerMeta.answerPreview || '',
      followup_text: text,
      outcome: m.answerMeta.outcome || null,
      matched_by: m.answerMeta.matchedBy || null,
      intent: m.answerMeta.intent || null,
    });
  }

  function render(opts) {
    if (!state.open) return;
    const o = opts || {};
    const keepScroll = o.keepScroll === true;
    let prevTop = 0, prevLeft = 0, focusFb = null;
    if (keepScroll) {
      try {
        prevTop = body.scrollTop || 0; prevLeft = body.scrollLeft || 0;
        const ae = document.activeElement;
        const fb = ae && typeof ae.closest === 'function' ? ae.closest('[data-feedback]') : null;
        if (fb && body.contains(fb)) focusFb = fb.getAttribute('data-feedback');
      } catch (_) { prevTop = 0; prevLeft = 0; focusFb = null; }
    }
    body.innerHTML = state.chat.map((m, i) => messageHtml(m, i)).join('');
    // v2.02.19: 게임 창은 언제나 대화 맨 아래에 하나만 — 다시 그린 뒤에도 같은 게임 창을 맨 끝에 다시 붙인다.
    if (widgetTossHost) panel.appendChild(widgetTossHost);
    // v2.02.21: 새 질문·답변이 붙을 때만 맨 아래로. 기존 답변의 투표 결과처럼 상태만 바뀔 때는 읽던 위치와 초점을 지킨다.
    if (keepScroll) {
      body.scrollTop = prevTop; body.scrollLeft = prevLeft;
      if (focusFb !== null) {
        try {
          const target = body.querySelector('[data-feedback="' + focusFb + '"]');
          if (target && typeof target.focus === 'function') target.focus({ preventScroll: true });
        } catch (_) {}
      }
    } else {
      body.scrollTop = body.scrollHeight;
    }
  }

  function pushBot(fields) {
    const m = Object.assign({ role: 'bot', text: '' }, fields || {});
    state.chat.push(m);
    return m;
  }
  function pushUser(text) { state.chat.push({ role: 'user', text }); }

  const QUICK_CHIPS = [
    { label: '🪪 회원번호 재발급', act: 'lost' },
    { label: '🔑 회원번호 찾기', act: 'code' },
    { label: '🛠️ 웹 불편·문의 남기기', act: 'issue' },
    { label: '📋 내 접수 상태', act: 'mine' }
  ];

  function startChat() {
    chatGen += 1;
    state.busy = false;
    state.chat = [{ role: 'bot', text: '웹사이트를 이용하다 불편한 점이나 회원증 문제가 있으면 저에게 바로 알려 주세요! (학교·배구지수 질문도 여기서 바로 답해 드려요)', chips: QUICK_CHIPS.slice() }];
  }

  /* ---------- 대화 동작 ---------- */
  function openLostFlow(prefillSchool) {
    const m = pushBot({
      text: '회원번호가 기억나지 않으시군요. 설문에 참여한 학교와 대략적인 시기를 알려 주시면 확인해서 새 회원번호를 발급해 드려요.',
      card: { type: 'lost', school: prefillSchool || '', date: '', status: '', error: false, busy: false, done: false }
    });
    return m;
  }
  function openIssueFlow(prefillBody) {
    const m = pushBot({
      text: '불편했던 점을 알려 주세요. 아래에 적어 주시면 확인해서 고쳐 볼게요.',
      card: { type: 'issue', body: prefillBody || '', status: '', error: false, busy: false, done: false }
    });
    return m;
  }
  function openMineFlow() {
    const m = pushBot({ text: '내 접수 상태를 불러오고 있어요…', mine: true, pending: true });
    return m;
  }

  async function sendUserText(raw) {
    const text = String(raw == null ? '' : raw).trim().slice(0, 200);
    if (!text || state.busy) return;
    const gen = chatGen;
    state.busy = true;
    pushUser(text);
    render();
    const kind = classify(text);
    try {
      // v2.02.19: 「배구토스게임」「게임하고 싶어」 등 직접 게임 요청 — Edge(ask)·일일 한도 차감 없이
      // 하나뿐인 볼리 토스 게임 창을 바로 띄운다(이미 열린 게임이 있으면 그 게임을 이어 간다).
      if (tossGameIntentText(text)) {
        pushBot({ text: '좋아요! 볼리와 배구 토스 게임하면서 기다려요. 🏐 떨어지는 볼리를 쳐서 띄우고, 하단 채팅창에 닿으면 져요. 끝내고 싶을 때는 「종료하기」를 누르면 돼요.' });
        render();
        widgetTossOpen({ mode: 'manual', label: '끝내려면 오른쪽 위 「종료하기」를 눌러요' });
      } else if (kind === 'member_lost') {
        openLostFlow('');
        render();
      } else if (kind === 'web_issue') {
        // v2.02.25: 문장에 본문이 있으면 그 본문을, 없으면(「방금은 불편접수였어」·「불편접수야」) 직전 내 발화를 채운다.
        openIssueFlow(issueBodyFromText(text) || previousUserText());
        render();
      } else {
        const botMsg = pushBot({ text: '볼리가 생각하는 중이에요…', pending: true });
        render();
        widgetTossOpen({ mode: 'wait', label: '볼리가 답을 찾고 있어요' });
        await askBolly(text, botMsg, gen);
        // v2.02.21: 닫기·새 대화 뒤 늦게 끝난 이전 질문은 새 대화의 게임 표시를 건드리지 않는다.
        if (gen !== chatGen) return;
        // v2.02.19: 답이 도착해도 토스 게임은 끊지 않는다 — 같은 게임을 그대로 이어 간다.
        widgetTossWaitDone();
      }
    } finally {
      // v2.02.21: 이전 세대의 늦은 응답이 새 대화의 busy를 풀거나 다시 그리지 않게 세대를 확인한다.
      if (gen === chatGen) { state.busy = false; render(); }
    }
  }

  let lastQuestion = '';
  // v2.02.28f: 시험 요청(is_test)에는 X-Beagu-Test: 1 헤더도 함께 보낸다. beagu-school-qa-v1 CORS 허용 헤더에
  // x-beagu-test가 아직 없으면 브라우저가 차단(TypeError)하므로 그때는 헤더 없이 다시 보낸다(Edge CORS에 추가되면 자동으로 실린다).
  let qaTestHeaderState = '';
  async function qaAskFetch(headers, payload) {
    const init = (h) => ({ method: 'POST', cache: 'no-store', credentials: 'omit', headers: h, body: JSON.stringify(payload) });
    if (!(payload && payload.is_test === true) || qaTestHeaderState === 'unsupported') return fetch(QA_API, init(headers));
    try {
      return await fetch(QA_API, init(Object.assign({}, headers, { 'X-Beagu-Test': '1' })));
    } catch (error) {
      if (error && error.name === 'AbortError') throw error;
      qaTestHeaderState = 'unsupported';
      return fetch(QA_API, init(headers));
    }
  }
  function qaSessionToken() {
    try {
      const t = localStorage.getItem('beagu-level-session-v1') || localStorage.getItem('beagu-member-login-session-v2') || '';
      return /^[a-f0-9]{64}$/.test(t) ? t : '';
    } catch (_) { return ''; }
  }
  // v2.02.06: 운영자 기기(beagu-owner-device-v1=1)·자동화 브라우저(navigator.webdriver)의 질문은
  // 실제 이용자 질문과 분리해 기록하도록 is_test·source_kind를 함께 보낸다.
  function qaTestSource() {
    try {
      if (typeof navigator !== 'undefined' && navigator.webdriver === true) return 'ai_test';
      if (localStorage.getItem('beagu-owner-device-v1') === '1') return 'owner';
    } catch (_) {}
    return '';
  }
  async function askBolly(question, botMsg, gen) {
    try {
      const headers = { 'Content-Type': 'application/json' };
      try { if (window.SUPABASE_PUBLISHABLE_KEY) headers.apikey = window.SUPABASE_PUBLISHABLE_KEY; } catch (_) {}
      const token = qaSessionToken();
      if (token) headers['X-Beagu-Session'] = token;
      const payload = { action: 'ask', question, ai_level: 'basic' };
      const testSource = qaTestSource();
      if (testSource) { payload.is_test = true; payload.source_kind = testSource; }
      if (lastQuestion) payload.previous_question = lastQuestion;
      const res = await qaAskFetch(headers, payload);
      const data = await res.json().catch(() => null);
      // v2.02.21: 닫기·새 대화(세대 증가) 뒤 도착한 이전 질문의 응답은 버린다 — lastQuestion·대화에 남기지 않는다.
      if (gen !== chatGen) return;
      lastQuestion = question;
      botMsg.pending = false;
      if (!data) { botMsg.text = '답을 받지 못했어요. 잠시 후 다시 물어보거나 아래에서 직접 찾아보세요.'; botMsg.links = QA_FAILURE_LINKS; }
      else if (res.status === 429 || data.status === 'limit_exceeded' || data.status === 'burst_limited') { botMsg.text = data.message || '질문이 너무 빠르거나 오늘 한도를 모두 사용했어요. 잠시 뒤에 다시 물어봐 주세요.'; botMsg.links = QA_FAILURE_LINKS; }
      else if (res.status === 403 && data.error === 'level_required') botMsg.text = data.message || '이 정보는 더 높은 레벨에서 열려요.';
      else {
        botMsg.text = String(data.message || data.answer || data.assistant_reply || '').trim() || '지금은 답을 찾지 못했어요. 질문을 조금 바꿔 다시 물어보거나 아래에서 직접 찾아보세요.';
        botMsg.chips = Array.isArray(data.follow_ups) ? data.follow_ups.filter((f) => f && typeof f.question === 'string' && f.question && (f.label || f.question)).map((f) => ({ label: String(f.label || f.question), question: String(f.question) })).slice(0, 4) : [];
        botMsg.links = Array.isArray(data.answer_links) ? data.answer_links.filter((l) => l && typeof l.href === 'string' && typeof l.label === 'string').slice(0, 3) : [];
        // v2.02.22: 서버가 답을 만들지 못한 실패(provider_unavailable·빈 답)에는 공개 자료 대안 링크를 함께 붙인다.
        if (!botMsg.links.length && (data.status === 'provider_unavailable' || data.status === 'error' || !String(data.message || data.answer || data.assistant_reply || '').trim())) botMsg.links = QA_FAILURE_LINKS;
        // v2.02.11 답변 실전 반응 — 답변인 응답에만 투표 버튼 문맥을 남긴다(한도·오류·잠금 안내 제외).
        if (FB_STATUSES.includes(data.status) && botMsg.text) {
          botMsg.answerMeta = {
            question: String(question || '').replace(/\s+/g, ' ').trim().slice(0, 300),
            answerPreview: String(botMsg.text).replace(/\s+/g, ' ').trim().slice(0, 120),
            outcome: data.status,
            matchedBy: (typeof data.matched_by === 'string' && data.matched_by) || null,
            intent: typeof data.intent === 'string' ? data.intent : null,
          };
        }
        if (needsCodeLookup(question)) { botMsg.codeAsk = true; botMsg.codeStatus = ''; botMsg.codeError = false; botMsg.codeDraft = ''; }
      }
    } catch (_) {
      if (gen !== chatGen) return;
      botMsg.pending = false;
      botMsg.text = '연결이 잠시 끊겼어요. 잠시 후 다시 물어보거나 아래에서 직접 찾아보세요.';
      botMsg.links = QA_FAILURE_LINKS;
    }
  }

  async function submitCard(index) {
    const m = state.chat[index];
    if (!m || !m.card || m.card.busy || m.card.done) return;
    const c = m.card;
    const gen = chatGen;
    if (c.type === 'lost') {
      const school = String(c.school || '').trim();
      const date = String(c.date || '').trim();
      if (school.length < 2) { c.status = '설문에 참여한 학교 이름을 두 글자 이상 적어 주세요.'; c.error = true; render(); return; }
      if (!date) { c.status = '대략적인 시기(예: 12월, 12월 첫째 주)를 적어 주세요.'; c.error = true; render(); return; }
      c.busy = true; c.error = false; c.status = '접수하고 있어요…';
      c.pendingId = null;
      // v2.02.19: 접수·확인을 기다리는 동안 하나뿐인 토스 게임 창을 쓴다. 결과가 와도 게임은 끊지 않는다.
      render();
      widgetTossOpen({ mode: 'lost', label: '설문 참여를 확인하고 있어요 — 끝내려면 「종료하기」' });
      try {
        const res = await api({ action: 'submit', device_id: deviceId(), kind: 'member_lost', page: pageLabel().slice(0, 200), school_text: school, date_text: date });
        if (gen !== chatGen) return;
        c.busy = false;
        if (res.ok && res.data.ok !== false) {
          const data = res.data;
          // ① 서버 자동 대조 성공(또는 이미 발급된 회원번호) → 새 회원번호를 바로 보여 준다(게임은 그대로 이어진다).
          if (data.status === 'issued' && data.result_code) {
            widgetTossFinish();
            showWidgetLostIssued(m, data, !!data.duplicate || !!data.already_issued);
            pushBot({ text: '이 번호로 회원증에서 로그인하면 배구공 200개와 Lv.2 혜택을 바로 받을 수 있어요. 내 접수 상태에서도 다시 볼 수 있어요.', chips: [{ label: '📋 내 접수 상태', act: 'mine' }] });
            void loadStatus();
            if (state.open) render();
            return;
          }
          // ② 같은 학교·시기로 이미 접수된 건 → 기존 안내.
          if (data.duplicate) {
            widgetTossFinish();
            c.done = true;
            m.text = '이미 접수한 내용이에요 (# ' + data.id + ' 번). 같은 내용은 한 번만 접수돼요.';
            pushBot({ text: '확인되는 대로 이 대화의 「📋 내 접수 상태」에서 새 회원번호와 상태를 보여 드려요. 같은 브라우저에서 이 창을 다시 열어 확인할 수 있어요.', chips: [{ label: '📋 내 접수 상태', act: 'mine' }] });
            void loadStatus();
            if (state.open) render();
            return;
          }
          // ③ 대조 실패·확인 대기 → 토스 게임 창을 둔 채 2.5초마다 상태를 확인한다.
          c.pendingId = data.id;
          c.status = '설문 참여를 확인하고 있어요… 확인되는 대로 새 회원번호를 여기에 바로 보여 드려요. 토스 게임하면서 기다려도 돼요.';
          updateWidgetCardStatus(index, c);
          void pollWidgetLost(m, index, c);
          void loadStatus();
          return;
        } else {
          widgetTossLabel('접수하지 못했어요 — 계속 토스하거나 「종료하기」로 닫아요', false);
          const err = String(res.data && res.data.error || '');
          c.status = err === 'RATE_LIMITED' ? rateLimitNotice(res) : (res.status === 503 || !res.status ? '지금은 접수할 수 없어요. 잠시 후 다시 시도해 주세요.' : '접수하지 못했어요. 입력한 내용을 확인하고 다시 시도해 주세요.');
          c.error = true; render();
        }
      } catch (_) {
        if (gen !== chatGen) return;
        c.busy = false;
        widgetTossLabel('연결이 잠시 불안해요 — 계속 토스하거나 「종료하기」로 닫아요', false);
        c.status = '연결을 확인하고 다시 시도해 주세요.'; c.error = true; render();
      }
      return;
    }
    if (c.type === 'issue') {
      const text = String(c.body || '').trim();
      if (text.length < 2) { c.status = '어떤 점이 불편했는지 두 글자 이상 적어 주세요.'; c.error = true; render(); return; }
      c.busy = true; c.error = false; c.status = '접수하고 있어요…'; render();
      try {
        const res = await api({ action: 'submit', device_id: deviceId(), kind: 'web_issue', page: pageLabel().slice(0, 200), body: text });
        if (gen !== chatGen) return;
        c.busy = false;
        if (res.ok && res.data.ok !== false) {
          c.done = true;
          m.text = '접수됐어요 ✅ 웹 불편 #' + res.data.id + '번으로 받았어요. 확인해서 고치면 「📋 내 접수 상태」에서 알려 드릴게요.';
          pushBot({ text: '같은 브라우저에서 이 창을 다시 열면 「📋 내 접수 상태」에서 진행 상황을 볼 수 있어요.', chips: [{ label: '📋 내 접수 상태', act: 'mine' }] });
          void loadStatus();
          render();
        } else {
          const err = String(res.data && res.data.error || '');
          c.status = err === 'RATE_LIMITED' ? rateLimitNotice(res) : (res.status === 503 || !res.status ? '지금은 접수할 수 없어요. 잠시 후 다시 시도해 주세요.' : '접수하지 못했어요. 입력한 내용을 확인하고 다시 시도해 주세요.');
          c.error = true; render();
        }
      } catch (_) {
        if (gen !== chatGen) return;
        c.busy = false; c.status = '연결을 확인하고 다시 시도해 주세요.'; c.error = true; render();
      }
    }
  }

  /* ---------- 참여코드 → 회원번호 확인 ---------- */
  function widgetSurveyToken() {
    try {
      let v = localStorage.getItem('beagu_self_survey_token_v1') || '';
      if (/^[a-f0-9]{64}$/.test(v)) return v;
      const arr = new Uint8Array(32);
      crypto.getRandomValues(arr);
      v = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem('beagu_self_survey_token_v1', v);
      return v;
    } catch (_) { return ''; }
  }
  async function lookupMemberByCode(codeRaw) {
    const code = String(codeRaw || '').trim();
    if (!/^[A-Za-z0-9-]{8,120}$/.test(code)) return { ok: false, message: '입력한 코드 형식을 확인해 주세요.' };
    const post = async (payload, token) => {
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['X-Beagu-Session'] = token;
      const res = await fetch(LEVEL_API, { method: 'POST', cache: 'no-store', credentials: 'omit', headers, body: JSON.stringify(payload) });
      const data = await res.json().catch(() => null);
      return { status: res.status, ok: res.ok, data: data || {} };
    };
    try {
      const surveyToken = widgetSurveyToken();
      const cur = qaSessionToken();
      const headers = { 'Content-Type': 'application/json' };
      if (surveyToken) headers['X-Beagu-Survey-Token'] = surveyToken;
      if (cur) headers['X-Beagu-Session'] = cur;
      const res = await fetch(LEVEL_API, { method: 'POST', cache: 'no-store', credentials: 'omit', headers, body: JSON.stringify({ action: 'login', code }) });
      const data = (await res.json().catch(() => null)) || {};
      if (!res.ok) {
        const msg = res.status === 401 || res.status === 403 ? '코드를 확인할 수 없어요. 회원번호나 적립코드를 다시 확인해 주세요.'
          : res.status === 429 ? '요청이 많아요. 잠시 후 다시 시도해 주세요.' : '지금은 확인할 수 없어요. 잠시 후 다시 시도해 주세요.';
        return { ok: false, message: msg };
      }
      const token = typeof data.token === 'string' && /^[a-f0-9]{64}$/.test(data.token) ? data.token : '';
      let personalCode = data.coupon && typeof data.coupon.personal_code === 'string' ? data.coupon.personal_code : '';
      let verified = null;
      if (token) {
        const v = await post({ action: 'verify' }, token);
        if (v.ok) verified = v.data;
        if (!personalCode) {
          const n = await post({ action: 'member_number' }, token);
          if (n.ok && n.data && typeof n.data.personal_code === 'string') personalCode = n.data.personal_code;
        }
        const level = verified && Number.isFinite(Number(verified.level)) ? Number(verified.level) : (data.coupon ? Number(data.coupon.level) || 1 : Number(data.level) || 1);
        try {
          if (level >= 1) { localStorage.setItem('beagu-level-session-v1', token); localStorage.removeItem('beagu-member-login-session-v2'); }
          else { localStorage.setItem('beagu-member-login-session-v2', token); localStorage.removeItem('beagu-level-session-v1'); }
        } catch (_) {}
        try {
          window.dispatchEvent(new Event('beagu:level-state-change'));
          window.dispatchEvent(new CustomEvent('beagu:participation-authenticated', { detail: { token, level, authKind: (verified && verified.authKind) || 'personal' } }));
        } catch (_) {}
      }
      if (!personalCode) return { ok: false, message: '회원번호를 확인하지 못했어요. 회원증 메뉴에서 회원번호를 발급받아 주세요.' };
      return { ok: true, personalCode, level: verified ? Number(verified.level) : null };
    } catch (_) {
      return { ok: false, message: '연결을 확인하고 다시 시도해 주세요.' };
    }
  }
  async function submitCodeForMessage(index, raw) {
    const msg = state.chat[index];
    if (!msg || msg.codePending) return;
    const gen = chatGen;
    const code = String(raw == null ? '' : raw).trim();
    msg.codeDraft = code;
    if (!/^[A-Za-z0-9-]{8,120}$/.test(code)) { msg.codeStatus = '입력한 코드 형식을 확인해 주세요.'; msg.codeError = true; render(); return; }
    msg.codePending = true; msg.codeError = false; msg.codeStatus = '회원번호를 확인하고 있어요…';
    render();
    const result = await lookupMemberByCode(code);
    if (gen !== chatGen) return;
    msg.codePending = false;
    if (result.ok && result.personalCode) {
      msg.codeAsk = false; msg.codeDone = true; msg.codeResult = result.personalCode;
      msg.text = '확인됐어요! 회원번호는 ' + result.personalCode + ' 입니다. 이 번호로 로그인·회원증 확인이 가능하니 꼭 적어 두세요.';
      msg.chips = []; msg.links = [];
    } else {
      msg.codeStatus = result.message || '확인하지 못했어요.';
      msg.codeError = true;
    }
    if (state.open) { render(); }
  }

  /* ---------- 빠른 선택 동작 ---------- */
  async function runQuick(act) {
    if (state.busy) return;
    if (act === 'lost') { pushUser('회원번호 재발급'); openLostFlow(''); render(); return; }
    if (act === 'code') {
      pushUser('회원번호 찾기');
      pushBot({ text: '예전 참여코드나 적립코드를 알고 계시면 아래에 입력해 주세요. 바로 회원번호를 확인해 드려요.', codeAsk: true, codeStatus: '', codeError: false, codeDraft: '' });
      render();
      return;
    }
    if (act === 'issue') { pushUser('웹 불편 접수'); openIssueFlow(''); render(); return; }
    if (act === 'mine') {
      pushUser('내 접수 상태');
      const gen = chatGen;
      const m = openMineFlow();
      render();
      await loadStatus();
      if (gen !== chatGen) return;
      m.pending = false;
      m.text = '내 접수 상태예요.';
      render();
      return;
    }
  }

  function askFromComposer() {
    const text = askInput.value.trim();
    if (!text) { askInput.focus(); return; }
    askInput.value = '';
    state.askText = '';
    void sendUserText(text);
  }

  body.addEventListener('click', (event) => {
    const codeSubmit = event.target.closest('[data-code-submit]');
    if (codeSubmit) {
      const idx = Number(codeSubmit.dataset.codeSubmit);
      const inp = body.querySelector('[data-code-input="' + idx + '"]');
      void submitCodeForMessage(idx, inp ? inp.value : (state.chat[idx] && state.chat[idx].codeDraft) || '');
      return;
    }
    const cardSubmit = event.target.closest('[data-card-submit]');
    if (cardSubmit) { void submitCard(Number(cardSubmit.dataset.cardSubmit)); return; }
    const issueChip = event.target.closest('[data-issue-chip]');
    if (issueChip) {
      const idx = Number(issueChip.dataset.issueChip);
      const m = state.chat[idx];
      if (m && m.card) { m.card.body = issueChip.dataset.text || ''; render(); }
      return;
    }
    const quick = event.target.closest('[data-quick]');
    if (quick) { void runQuick(quick.dataset.quick); return; }
    const fbBtn = event.target.closest('[data-fb-vote]');
    if (fbBtn) { void voteFeedback(Number(fbBtn.dataset.fbIndex), fbBtn.dataset.fbVote); return; }
    const question = event.target.closest('[data-question]');
    if (question) {
      if (state.busy) return;
      if (question.dataset.followupIndex !== undefined) trackWidgetFollowup(Number(question.dataset.followupIndex), question.dataset.question);
      void sendUserText(question.dataset.question);
      return;
    }
  });
  body.addEventListener('input', (event) => {
    const t = event.target;
    if (!t || !t.dataset) return;
    if (t.dataset.lostSchool !== undefined) { const m = state.chat[Number(t.dataset.lostSchool)]; if (m && m.card) m.card.school = t.value; }
    else if (t.dataset.lostDate !== undefined) { const m = state.chat[Number(t.dataset.lostDate)]; if (m && m.card) m.card.date = t.value; }
    else if (t.dataset.issueText !== undefined) { const m = state.chat[Number(t.dataset.issueText)]; if (m && m.card) m.card.body = t.value; }
    else if (t.dataset.codeInput !== undefined) { const m = state.chat[Number(t.dataset.codeInput)]; if (m) m.codeDraft = t.value; }
  });
  body.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    // v2.02.21: 한글 IME 조합 중 Enter(isComposing·keyCode 229)는 입력 확정용이라 보내지 않는다.
    if (event.isComposing || event.keyCode === 229) return;
    const t = event.target;
    if (!t || !t.dataset) return;
    if (t.dataset.codeInput !== undefined) { event.preventDefault(); void submitCodeForMessage(Number(t.dataset.codeInput), t.value); }
  });
  askInput.addEventListener('input', () => { state.askText = askInput.value; });
  // v2.02.21: 한글 IME 조합 중 Enter는 전송하지 않는다(메인 index.html·school-qa.html과 같은 기준).
  // 조합이 끝난 뒤의 Enter만 전송한다.
  askInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    if (event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    askFromComposer();
  });
  root.querySelector('#beaguBwSend').addEventListener('click', askFromComposer);

  function open() {
    if (state.open) return;
    state.open = true;
    root.classList.add('is-used');
    panel.hidden = false;
    fab.setAttribute('aria-expanded', 'true');
    if (!state.chat.length) startChat();
    render();
    void loadStatus();
    try { askInput.focus({ preventScroll: true }); } catch (_) {}
  }
  function close() {
    if (!state.open) return;
    state.open = false;
    panel.hidden = true;
    fab.setAttribute('aria-expanded', 'false');
    // 개인 기록을 남기지 않는다: 창을 닫으면 대화를 비운다.
    widgetTossRemove();
    chatGen += 1; // v2.02.21: 닫기 전에 보낸 요청의 늦은 응답이 새 대화에 섞이지 않게 세대를 올린다.
    state.chat = [];
    state.busy = false;
    lastQuestion = '';
    state.askText = '';
    askInput.value = '';
    try { fab.focus({ preventScroll: true }); } catch (_) {}
  }
  fab.addEventListener('click', () => (state.open ? close() : open()));
  closeBtn.addEventListener('click', close);
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && state.open) close(); });
  document.addEventListener('click', (event) => {
    if (!state.open) return;
    const p = typeof event.composedPath === 'function' ? event.composedPath() : [];
    if (root.contains(event.target) || p.includes(root)) return;
    close();
  });

  ensureCss();
  const mount = () => {
    if (!document.body) return;
    document.body.appendChild(root);
    // v2.02.28: 적용한 볼리 캐릭터 스킨을 미니볼리 위젯 아이콘에도 입힌다.
    try {
      if (window.BeaguBollySkins) window.BeaguBollySkins.applyToDocument();
      else {
        const sk = document.createElement('script');
        sk.src = 'js/beagu-bolly-skins-v1.js?v=20261226-v202228'; sk.async = true;
        sk.onload = () => { try { window.BeaguBollySkins && window.BeaguBollySkins.applyToDocument(); } catch (_) {} };
        document.head.appendChild(sk);
      }
    } catch (_) {}
    // 팝업(dialog)·모달이 열려 있는 동안 위젯이 배경 탭을 가로채지 않도록 inert 처리.
    const syncDialogs = () => {
      const hasDialog = !!document.querySelector('dialog[open]');
      root.style.pointerEvents = hasDialog ? 'none' : '';
      try { root.inert = hasDialog; } catch (_) {}
    };
    try {
      new MutationObserver(syncDialogs).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ['open'] });
      syncDialogs();
    } catch (_) {}
  };
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount, { once: true });
})();
