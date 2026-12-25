/* v2.02.05 · 상시 볼리 위젯 — 우측 하단 안경 쓴 연필 볼리(둥둥) + 「어떤 것이든 물어보세요」
 * 기본 채팅방(index.html·school-qa.html)과 관리자 화면에는 넣지 않는다.
 * - 두 갈래: 🪪 회원증·웹 불편 / 🏫 학교·배구지수 질문(→ school-qa.html?q=&auto=1) + 자유 입력 자동 분류
 * - 웹 불편·회원번호 재발급은 beagu-web-feedback-v1 로 익명 접수(public.web_feedback_v1)
 * - 같은 브라우저(localStorage 익명 device_id)에서만 내 접수 상태 조회(대기/발급+새 회원번호)
 * - 기록·대화 내용 저장 없음. 남의 번호를 조회·노출하는 경로 없음(재발급은 항상 새 번호).
 */
(() => {
  'use strict';
  if (window.__beaguBollyWidgetV1) return;
  window.__beaguBollyWidgetV1 = true;
  if (window.self !== window.top) return;
  const path = String(location.pathname || '').toLowerCase();
  if (path === '/' || /^\/(index|school-qa|admin|admin-updates|admin-enroll)\.html$/.test(path)) return;

  const API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-web-feedback-v1';
  const DEVICE_KEY = 'beagu-widget-device-v1';
  const SCRIPT_SRC = (document.currentScript && document.currentScript.src) || '';
  const CSS_HREF = SCRIPT_SRC
    ? SCRIPT_SRC.replace(/\/js\/beagu-bolly-widget-v1\.js.*$/, '/styles/beagu-bolly-widget-v1.css?v=20261225-v20205')
    : 'styles/beagu-bolly-widget-v1.css?v=20261225-v20205';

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

  const root = document.createElement('div');
  root.className = 'beagu-bw-root';
  root.id = 'beaguBwRoot';
  root.innerHTML = `
    <section class="beagu-bw-panel" id="beaguBwPanel" role="dialog" aria-modal="false" aria-labelledby="beaguBwTitle" hidden>
      <div class="beagu-bw-head">
        <div><strong id="beaguBwTitle">볼리에게 물어보세요</strong><small>웹 불편 접수 · 회원번호 재발급 · 학교 질문 안내</small></div>
        <button type="button" class="beagu-bw-close" id="beaguBwClose" aria-label="볼리 창 닫기">✕</button>
      </div>
      <div class="beagu-bw-body" id="beaguBwBody"></div>
    </section>
    <div class="beagu-bw-fabwrap">
      <span class="beagu-bw-bubble" aria-hidden="true">어떤 것이든 물어보세요</span>
      <button type="button" class="beagu-bw-fab" id="beaguBwFab" aria-haspopup="dialog" aria-expanded="false" aria-controls="beaguBwPanel" aria-label="볼리에게 물어보기 — 어떤 것이든 물어보세요">
        <span class="beagu-bw-anim" aria-hidden="true">${MASCOT}</span>
        <span class="beagu-bw-fab-text">어떤 것이든 물어보세요</span>
      </button>
      <span class="beagu-bw-flag" id="beaguBwFlag" hidden></span>
    </div>`;
  const panel = root.querySelector('#beaguBwPanel');
  const body = root.querySelector('#beaguBwBody');
  const fab = root.querySelector('#beaguBwFab');
  const closeBtn = root.querySelector('#beaguBwClose');
  const flag = root.querySelector('#beaguBwFlag');

  const state = { open: false, screen: 'home', busy: false, items: null, itemsError: false, draft: '', askText: '', note: '' };

  const esc = (s) => String(s == null ? '' : s);
  const pageLabel = () => {
    try { return (location.pathname || '/') + (location.search || ''); } catch (_) { return ''; }
  };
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

  async function loadStatus() {
    try {
      const res = await api({ action: 'status', device_id: deviceId() });
      if (res.ok && Array.isArray(res.data.items)) { state.items = res.data.items; state.itemsError = false; }
      else state.itemsError = true;
    } catch (_) { state.itemsError = true; }
    const pendingIssue = Array.isArray(state.items) && state.items.some((it) => it.kind === 'member_lost' && (it.status === 'issued' || it.status === 'fixed'));
    flag.hidden = !pendingIssue;
    if (state.open && (state.screen === 'home' || state.screen === 'mine')) render();
  }

  function classify(text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t) return 'empty';
    if (/(회원\s*번호|번호).{0,8}(기억|모르|잃|분실|까먹)|기억이\s*안\s*나|기억\s*안\s*나|기억이\s*안나|회원번호\s*분실|회원번호\s*재발급/.test(t)) return 'member_lost';
    if (/회원증|적립코드|로그인|로그아웃|오류|버그|안\s*보|안보|안\s*떠|안떠|안\s*돼|안돼|안\s*열|안열|깨져|이상해|불편|비어|빈칸|사라|눌러|클릭|메뉴|화면|글씨|글자가|잘려|멈춰|느려|로딩|저장이\s*안|등록이\s*안/.test(t)) return 'web_issue';
    if (/학교|배구지수|전보|전근|지역|시도|교육청|비교|통계|설문|교직|근무|학급|학생|선생님|교사|추천|신규|승진|가산점|순위|분위기|분석|자료|백분위|평균|인원|학구|통학|방과후|수업|업무/.test(t)) return 'school';
    return 'unknown';
  }

  function goSchool(text) {
    const q = String(text || '').trim().slice(0, 300);
    location.href = q ? ('school-qa.html?q=' + encodeURIComponent(q) + '&auto=1') : 'school-qa.html';
  }

  function render() {
    if (!state.open) return;
    const scroll = body.scrollTop;
    body.innerHTML = TEMPLATES[state.screen] ? TEMPLATES[state.screen]() : '';
    body.scrollTop = screenChanged ? 0 : scroll;
    screenChanged = false;
  }
  let screenChanged = false;
  function show(screen) { state.screen = screen; screenChanged = true; render(); }

  function mineCards() {
    if (state.itemsError) return '<p class="beagu-bw-warn">접수 상태를 불러오지 못했어요. 잠시 후 새로고침해 주세요.</p>';
    if (state.items === null) return '<p class="beagu-bw-sub">불러오는 중이에요…</p>';
    if (!state.items.length) return '<p class="beagu-bw-sub">이 브라우저에서 접수한 내용이 없어요.</p>';
    return state.items.map((it) => {
      const st = STATUS[it.status] || STATUS.pending;
      const title = it.kind === 'member_lost'
        ? esc(it.school_text || '') + (it.date_text ? ' · ' + esc(it.date_text) : '')
        : esc(it.body || '');
      const result = it.status === 'issued' && it.result_code
        ? `<span class="beagu-bw-result">새 회원번호 <b>${esc(it.result_code)}</b>${it.admin_note ? ' — ' + esc(it.admin_note) : ''}</span>`
        : (it.admin_note ? `<span class="beagu-bw-result">${esc(it.admin_note)}</span>` : '');
      return `<div class="beagu-bw-card">
        <div class="beagu-bw-card-head"><span class="beagu-bw-card-kind">${KIND[it.kind] || '접수'} · #${esc(it.id)}</span><span class="beagu-bw-card-date">${esc(shortDate(it.created_at))}</span></div>
        <p class="beagu-bw-card-text">${title}</p>
        <div style="margin-top:6px"><span class="beagu-bw-badge ${st.cls}">${st.label}</span></div>
        ${result}
      </div>`;
    }).join('');
  }

  const TEMPLATES = {
    home: () => `
      <p class="beagu-bw-lead">어떤 것이든 물어보세요</p>
      <div class="beagu-bw-branch">
        <button type="button" class="beagu-bw-btn" data-act="web">🪪 회원증·웹 불편</button>
        <a class="beagu-bw-btn" href="school-qa.html" data-act="school-link">🏫 학교·배구지수 질문</a>
      </div>
      <div class="beagu-bw-row">
        <input class="beagu-bw-input" id="beaguBwAsk" type="text" maxlength="120" autocomplete="off" placeholder="예: 회원번호가 기억나지 않아요" aria-label="볼리에게 할 말" value="${esc(state.askText)}">
        <button type="button" class="beagu-bw-btn small primary" data-act="ask">물어보기</button>
      </div>
      ${state.note ? `<p class="beagu-bw-note">${esc(state.note)}</p>` : ''}
      <p class="beagu-bw-fine">웹 불편·회원번호 재발급은 이 창에서 접수하고, 학교·배구지수 질문은 기본대화(볼리)로 안내해요. 입력한 내용은 저장하지 않아요.</p>
      ${Array.isArray(state.items) && state.items.length ? `<div style="margin-top:12px"><button type="button" class="beagu-bw-btn plain" data-act="mine">내 접수 상태 보기 (${state.items.length}건)</button></div>` : ''}`,
    web: () => `
      <button type="button" class="beagu-bw-back" data-act="home">← 처음으로</button>
      <p class="beagu-bw-lead">무엇을 도와드릴까요?</p>
      <div class="beagu-bw-branch">
        <button type="button" class="beagu-bw-btn primary" data-act="lost">🔑 회원번호가 기억나지 않아요</button>
        <button type="button" class="beagu-bw-btn" data-act="issue">🛠️ 웹사이트 사용이 불편해요</button>
      </div>
      <p class="beagu-bw-sub">회원번호가 기억나지 않을 때 — 설문에 참여한 학교와 대략적인 시기를 남겨 주시면 확인해서 새 회원번호를 발급해 드려요.</p>
      ${state.note ? `<p class="beagu-bw-note">${esc(state.note)}</p>` : ''}`,
    issue: () => `
      <button type="button" class="beagu-bw-back" data-act="web">← 뒤로</button>
      <p class="beagu-bw-lead">웹사이트가 불편했던 점을 알려 주세요</p>
      <div class="beagu-bw-chips">
        <button type="button" class="beagu-bw-chip" data-chip="회원증이 안 보여요">회원증이 안 보여요</button>
        <button type="button" class="beagu-bw-chip" data-chip="적립코드 등록이 안 돼요">적립코드 등록이 안 돼요</button>
        <button type="button" class="beagu-bw-chip" data-chip="버튼이 안 눌러져요">버튼이 안 눌러져요</button>
      </div>
      <label class="beagu-bw-field"><span>어떤 점이 불편했나요?</span>
        <textarea class="beagu-bw-textarea" id="beaguBwIssueText" maxlength="1000" placeholder="예: 회원증 메뉴에서 저장 버튼을 눌렀는데 아무 반응이 없어요">${esc(state.draft)}</textarea>
        <small>지금 화면: <span id="beaguBwPageLbl">${esc(pageLabel())}</span> · 이 화면 주소도 함께 남아요.</small>
      </label>
      <button type="button" class="beagu-bw-btn primary" data-act="submit-issue" ${state.busy ? 'disabled' : ''}>접수하기</button>
      <p class="beagu-bw-status" id="beaguBwIssueStatus" role="status" aria-live="polite"></p>`,
    lost: () => `
      <button type="button" class="beagu-bw-back" data-act="web">← 뒤로</button>
      <p class="beagu-bw-lead">회원번호 재발급 접수</p>
      <label class="beagu-bw-field"><span>① 설문에 참여한 학교</span>
        <input class="beagu-bw-input" id="beaguBwSchool" type="text" maxlength="80" autocomplete="off" placeholder="예: 서울 OO초등학교"></label>
      <label class="beagu-bw-field"><span>② 대략적인 시기</span>
        <input class="beagu-bw-input" id="beaguBwDate" type="text" maxlength="60" autocomplete="off" placeholder="예: 12월 3일 · 12월 · 12월 첫째 주"></label>
      <p class="beagu-bw-note">회원번호와 설문 학교·응답은 서로 연결되지 않아요. 이번에 대조한 내용은 발급 확인 용도로만 쓰이고 따로 기록되지 않으며, 설문 응답 자체는 통계용으로 남아 있어요(지우지 않습니다).</p>
      <p class="beagu-bw-fine">확인되는 대로 새 회원번호를 발급해 드려요. 기존 번호를 다른 사람에게 알려 드리는 일은 없어요.</p>
      <button type="button" class="beagu-bw-btn primary" data-act="submit-lost" ${state.busy ? 'disabled' : ''}>접수하기</button>
      <p class="beagu-bw-status" id="beaguBwLostStatus" role="status" aria-live="polite"></p>`,
    chooser: () => `
      <button type="button" class="beagu-bw-back" data-act="home">← 처음으로</button>
      <p class="beagu-bw-lead">어떤 이야기인가요?</p>
      <p class="beagu-bw-sub">남겨 주신 말씀: “${esc(state.draft.slice(0, 80))}”</p>
      <div class="beagu-bw-branch">
        <button type="button" class="beagu-bw-btn" data-act="to-issue">🪪 회원증·웹 불편 접수로 보내기</button>
        <button type="button" class="beagu-bw-btn primary" data-act="to-school">🏫 학교·배구지수 질문 — 기본대화(볼리)로</button>
      </div>`,
    mine: () => `
      <button type="button" class="beagu-bw-back" data-act="home">← 처음으로</button>
      <p class="beagu-bw-lead">내 접수 상태</p>
      ${mineCards()}
      <div style="display:flex;gap:6px;margin-top:10px">
        <button type="button" class="beagu-bw-btn small" data-act="refresh">새로고침</button>
        <button type="button" class="beagu-bw-btn small primary" data-act="web">새로 접수하기</button>
      </div>
      <p class="beagu-bw-fine">이 브라우저에 저장된 익명 기기 번호로 접수한 내용만 보여요.</p>`,
    done: () => `
      <p class="beagu-bw-lead">접수됐어요 ✅</p>
      <p class="beagu-bw-sub">${esc(state.doneText || '')}</p>
      <p class="beagu-bw-note">${esc(state.doneNote || '')}</p>
      <div style="display:flex;gap:6px;margin-top:10px">
        <button type="button" class="beagu-bw-btn small primary" data-act="mine">내 접수 보기</button>
        <button type="button" class="beagu-bw-btn small plain" data-act="home">처음으로</button>
      </div>`
  };

  function setStatus(id, text, isError) {
    const el = body.querySelector('#' + id);
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-error', !!isError);
  }

  async function submitIssue() {
    if (state.busy) return;
    const area = body.querySelector('#beaguBwIssueText');
    const text = area ? area.value.trim() : '';
    if (text.length < 2) { setStatus('beaguBwIssueStatus', '어떤 점이 불편했는지 두 글자 이상 적어 주세요.', true); return; }
    if (text.length > 1000) { setStatus('beaguBwIssueStatus', '1000자까지 적을 수 있어요.', true); return; }
    state.busy = true; render();
    const area2 = body.querySelector('#beaguBwIssueText');
    if (area2) { area2.value = text; }
    setStatus('beaguBwIssueStatus', '접수하고 있어요…', false);
    try {
      const res = await api({ action: 'submit', device_id: deviceId(), kind: 'web_issue', page: pageLabel().slice(0, 200), body: text });
      if (res.ok && res.data.ok !== false) {
        state.draft = ''; state.busy = false;
        state.doneText = '웹 불편 #' + res.data.id + '번으로 받았어요. 확인해서 고치면 이 화면에서 알려 드릴게요.';
        state.doneNote = '같은 브라우저에서 이 창을 다시 열면 「내 접수 상태」에서 진행 상황을 볼 수 있어요.';
        await loadStatus();
        show('done'); return;
      }
      state.busy = false; render();
      const area3 = body.querySelector('#beaguBwIssueText'); if (area3) area3.value = text;
      const err = String(res.data && res.data.error || '');
      setStatus('beaguBwIssueStatus', err === 'RATE_LIMITED' ? '잠시 접수 요청이 많아요. 몇 분 뒤에 다시 시도해 주세요.' : (res.status === 503 || !res.status ? '지금은 접수할 수 없어요. 잠시 후 다시 시도해 주세요.' : '접수하지 못했어요. 입력한 내용을 확인하고 다시 시도해 주세요.'), true);
    } catch (_) {
      state.busy = false; render();
      const area3 = body.querySelector('#beaguBwIssueText'); if (area3) area3.value = text;
      setStatus('beaguBwIssueStatus', '연결을 확인하고 다시 시도해 주세요.', true);
    }
  }

  async function submitLost() {
    if (state.busy) return;
    const schoolEl = body.querySelector('#beaguBwSchool');
    const dateEl = body.querySelector('#beaguBwDate');
    const school = schoolEl ? schoolEl.value.trim() : '';
    const date = dateEl ? dateEl.value.trim() : '';
    const keep = () => {
      const s = body.querySelector('#beaguBwSchool'); const d = body.querySelector('#beaguBwDate');
      if (s) s.value = school; if (d) d.value = date;
    };
    if (school.length < 2) { setStatus('beaguBwLostStatus', '설문에 참여한 학교 이름을 두 글자 이상 적어 주세요.', true); return; }
    if (!date) { setStatus('beaguBwLostStatus', '대략적인 시기(예: 12월, 12월 첫째 주)를 적어 주세요.', true); return; }
    state.busy = true; render(); keep();
    setStatus('beaguBwLostStatus', '접수하고 있어요…', false);
    try {
      const res = await api({ action: 'submit', device_id: deviceId(), kind: 'member_lost', page: pageLabel().slice(0, 200), school_text: school, date_text: date });
      if (res.ok && res.data.ok !== false) {
        state.busy = false;
        const id = res.data.id;
        state.doneText = res.data.duplicate
          ? '이미 접수한 내용이에요 (# ' + id + '번). 같은 내용은 한 번만 접수돼요.'
          : '회원번호 재발급 접수 #' + id + '번을 받았어요. 학교와 시기를 확인한 뒤 새 회원번호를 발급해 드려요.';
        state.doneNote = '확인되는 대로 이 화면 「내 접수 상태」에 새 회원번호와 상태가 표시돼요. 같은 브라우저에서 이 창을 다시 열어 보세요.';
        await loadStatus();
        show('done'); return;
      }
      state.busy = false; render(); keep();
      const err = String(res.data && res.data.error || '');
      setStatus('beaguBwLostStatus', err === 'RATE_LIMITED' ? '잠시 접수 요청이 많아요. 몇 분 뒤에 다시 시도해 주세요.' : (err === 'SCHOOL_DATE_REQUIRED' ? '학교 이름과 대략적인 시기를 모두 적어 주세요.' : (res.status === 503 || !res.status ? '지금은 접수할 수 없어요. 잠시 후 다시 시도해 주세요.' : '접수하지 못했어요. 잠시 후 다시 시도해 주세요.')), true);
    } catch (_) {
      state.busy = false; render(); keep();
      setStatus('beaguBwLostStatus', '연결을 확인하고 다시 시도해 주세요.', true);
    }
  }

  // 비동기 상태 갱신으로 다시 그려도 입력 중인 글을 잃지 않게 한다.
  body.addEventListener('input', (event) => {
    const t = event.target;
    if (!t || !t.id) return;
    if (t.id === 'beaguBwAsk') state.askText = t.value;
    else if (t.id === 'beaguBwIssueText') state.draft = t.value;
  });

  function ask() {
    const input = body.querySelector('#beaguBwAsk');
    const text = (input ? input.value : state.askText).trim();
    if (!text) { show('web'); return; }
    const kind = classify(text);
    state.draft = text;
    state.askText = '';
    if (kind === 'school') { goSchool(text); return; }
    if (kind === 'school') { goSchool(text); return; }
    if (kind === 'member_lost') { show('lost'); return; }
    if (kind === 'web_issue') { show('issue'); return; }
    show('chooser');
  }

  body.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-chip]');
    if (chip) {
      const area = body.querySelector('#beaguBwIssueText');
      if (area) { area.value = chip.dataset.chip; area.focus(); }
      return;
    }
    const el = event.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'home') { state.note = ''; show('home'); }
    else if (act === 'web') { state.note = ''; show('web'); }
    else if (act === 'lost') { show('lost'); }
    else if (act === 'issue') { show('issue'); }
    else if (act === 'ask') { ask(); }
    else if (act === 'submit-issue') { void submitIssue(); }
    else if (act === 'submit-lost') { void submitLost(); }
    else if (act === 'to-issue') { show('issue'); }
    else if (act === 'to-school') { goSchool(state.draft); }
    else if (act === 'mine') { show('mine'); void loadStatus(); }
    else if (act === 'refresh') { state.items = null; render(); void loadStatus(); }
    else if (act === 'school-link') { /* anchor navigates */ }
  });
  body.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && event.target && event.target.id === 'beaguBwAsk') { event.preventDefault(); ask(); }
  });

  function open() {
    if (state.open) return;
    state.open = true;
    root.classList.add('is-used');
    panel.hidden = false;
    fab.setAttribute('aria-expanded', 'true');
    state.screen = 'home';
    screenChanged = true;
    render();
    void loadStatus();
    const input = body.querySelector('#beaguBwAsk');
    if (input) { try { input.focus({ preventScroll: true }); } catch (_) {} }
  }
  function close() {
    if (!state.open) return;
    state.open = false;
    panel.hidden = true;
    fab.setAttribute('aria-expanded', 'false');
    state.note = '';
    state.screen = 'home';
    screenChanged = true;
    try { fab.focus({ preventScroll: true }); } catch (_) {}
  }
  fab.addEventListener('click', () => (state.open ? close() : open()));
  closeBtn.addEventListener('click', close);
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && state.open) close(); });
  document.addEventListener('click', (event) => {
    if (!state.open) return;
    // 패널 내용을 다시 그리며 누른 버튼이 DOM에서 떨어져도 바깥 클릭으로 오인하지 않도록 경로로 판단한다.
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    if (root.contains(event.target) || path.includes(root)) return;
    close();
  });

  ensureCss();
  const mount = () => {
    if (!document.body) return;
    document.body.appendChild(root);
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
