/* v2.02.32 (석담님 2026-12-28 11:54~11:56) · v2.02.32b(2026-12-28 IMG_7756) · 「회원번호 찾기」 전용 창
 * 공지사항의 링크([회원번호 찾기 →](beagu:member-finder))·home.html 첫 팝업·볼리 위젯의 「회원번호 찾기」에서 이 창을 연다.
 * 석담님 확정 3갈래 — 초대링크가 아니면 찾아주는 게 아니라 새 발급이다.
 *  ① 적립코드(2로 시작 · 구글폼즈 설문 후 번호)를 아는 경우: 적립코드 입력 → 바로 로그인(beagu-level-api login).
 *     서버가 개인 회원번호를 새로 발급하면(coupon) 바로 그 번호를 보여 주고 세션을 저장한다.
 *  ② 옛 초대링크 + 같은 기기·브라우저(visitor UUID · beagu-visitor-v1)일 때만 기존 회원번호를 찾는다
 *     (beagu_legacy_invite_recover_v1 · legacy_recover). 조건이 맞지 않으면 「설문에 응했던 기기와 브라우저로 접속해 주세요.」
 *  ③ 적립코드를 잊었거나 배구지수웹 설문에 참여한 경우: 참여 학교·시기 입력 → 확인 후 **새 Lv.2 회원번호 발급**
 *     (기존 번호 찾기가 아니다) — 볼리 대화창의 재발급 흐름으로 연결.
 * 이 스크립트는 공지 스크립트·home 팝업 스크립트·볼리 위젯이 필요할 때 동적으로 불러온다(모든 페이지에 <script> 를 더하지 않는다).
 */
(function (root) {
  'use strict';
  if (root.__beaguMemberFinderV1) return;
  root.__beaguMemberFinderV1 = true;
  var doc = root.document;
  if (!doc) return;

  var LEVEL_API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
  var KEY = 'beagu-level-session-v1', MEMBER_KEY = 'beagu-member-login-session-v2';
  var CSS = [
    '.beagu-mf-backdrop{position:fixed;inset:0;z-index:2147482000;display:flex;align-items:center;justify-content:center;padding:14px;background:rgba(12,28,52,.48)}',
    '.beagu-mf-backdrop[hidden]{display:none!important}',
    '.beagu-mf-dialog{box-sizing:border-box;width:min(420px,100%);max-height:min(90dvh,720px);overflow:auto;border-radius:20px;border:2.5px solid #17325c;background:#fffdf4;color:#17325c;box-shadow:5px 6px 0 rgba(23,50,92,.22);font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",sans-serif;line-height:1.5;text-align:left}',
    '.beagu-mf-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:14px 16px 10px;border-bottom:2px solid #17325c}',
    '.beagu-mf-head h2{margin:0;font-size:18px;letter-spacing:-.02em}',
    '.beagu-mf-close{flex:none;width:32px;height:32px;box-sizing:border-box;padding:0;border-radius:50%;border:1.5px solid #17325c;background:#fff;color:#17325c;font-size:15px;font-weight:800;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;appearance:none}',
    '.beagu-mf-body{padding:12px 14px 16px;display:grid;gap:10px}',
    '.beagu-mf-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}',
    // v2.02.33a(석담님 2026-12-28): 활성 탭 강조가 흐려 보이지 않도록 탭은 전환 효과 없이 즉시 바꾸고, 1·2·3번 탭 모두 같은 진한 파랑으로 강조한다.
    '.beagu-mf-tab{min-height:44px;padding:6px 4px;border-radius:11px;border:1.5px solid #c9d9f5;background:#fff;color:#1d3f72;font:inherit;font-size:12px;font-weight:800;line-height:1.25;cursor:pointer;word-break:keep-all;transition:none!important}',
    '.beagu-mf-tab small{display:block;margin-top:2px;font-size:9.5px;font-weight:700;line-height:1.2;opacity:.78}',
    '.beagu-mf-tab[aria-selected="true"]{background:#18499b!important;border-color:#17325c!important;color:#fff!important;box-shadow:2px 2px 0 rgba(23,50,92,.22)}',
    '.beagu-mf-tab[aria-selected="true"] small{opacity:.92}',
    '.beagu-mf-pane{display:grid;gap:8px;padding:12px;border-radius:14px;border:1.5px solid #d6e4f8;background:#f8fbff}',
    '.beagu-mf-pane[hidden]{display:none!important}',
    '.beagu-mf-pane p{margin:0;font-size:13px;line-height:1.6;color:#31506f;word-break:keep-all}',
    '.beagu-mf-pane label{display:grid;gap:4px;font-size:12px;font-weight:800;color:#27476c}',
    '.beagu-mf-pane input{box-sizing:border-box;width:100%;min-height:46px;padding:10px 12px;border:1.5px solid #b9cdee;border-radius:11px;background:#fff;color:#17325c;font:inherit;font-size:15px}',
    '.beagu-mf-pane input:focus-visible{outline:3px solid #7fb0ff;outline-offset:1px}',
    '.beagu-mf-btn{min-height:46px;padding:10px 14px;border-radius:12px;border:1.5px solid #17325c;background:#18499b;color:#fff;font:inherit;font-size:14px;font-weight:800;cursor:pointer}',
    '.beagu-mf-btn[disabled]{opacity:.55;cursor:default}',
    '.beagu-mf-status{margin:0;min-height:1.1em;font-size:12.5px;font-weight:800;color:#18499b}',
    '.beagu-mf-status.is-error{color:#b42318}',
    '.beagu-mf-result{margin:0;padding:9px 11px;border-radius:11px;border:1.5px solid #9fd9bd;background:#e6f7ec;color:#0f5132;font-size:13px;line-height:1.55;word-break:keep-all}',
    '.beagu-mf-result b{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:16px;letter-spacing:.03em}',
    '.beagu-mf-result[hidden]{display:none!important}',
    '.beagu-mf-links{display:flex;flex-wrap:wrap;gap:8px}',
    '.beagu-mf-links a{font-size:12.5px;font-weight:800;color:#18499b;text-decoration:underline}',
    '.beagu-mf-fine{margin:0;font-size:11.5px;line-height:1.5;color:#5b6b84;word-break:keep-all}',
    // v2.02.37f(로컬 배치 43차): '2학기'·'3월'처럼 넓게 적었을 때만 열리는 참여 주차 질문 상자
    '.beagu-mf-week{display:grid;gap:6px;padding:10px;border-radius:11px;border:1.5px solid #b9cdee;background:#fff}',
    '.beagu-mf-week[hidden]{display:none!important}',
    '.beagu-mf-week .beagu-mf-btn{min-height:40px;padding:8px 12px;font-size:13px;background:#fff;color:#18499b;border-color:#b9cdee}',
    '@media (max-width:360px){.beagu-mf-tab{font-size:11px}}'
  ].join('\n');

  var dialog = null, lastFocus = null, busy = false, weekAsked = false;
  var els = {};

  function ensureStyle() {
    if (doc.getElementById('beaguMfStyle')) return;
    var style = doc.createElement('style');
    style.id = 'beaguMfStyle';
    style.textContent = CSS;
    (doc.head || doc.documentElement).appendChild(style);
  }

  function el(tag, cls, text) {
    var n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function build() {
    if (dialog) return dialog;
    ensureStyle();
    dialog = el('div', 'beagu-mf-backdrop');
    dialog.id = 'beaguMemberFinder';
    dialog.hidden = true;
    dialog.innerHTML =
      '<section class="beagu-mf-dialog" role="dialog" aria-modal="true" aria-labelledby="beaguMemberFinderTitle">' +
        '<div class="beagu-mf-head"><h2 id="beaguMemberFinderTitle">회원번호 찾기</h2>' +
          '<button type="button" class="beagu-mf-close" data-mf-close aria-label="회원번호 찾기 닫기">✕</button></div>' +
        '<div class="beagu-mf-body">' +
          '<div class="beagu-mf-tabs" role="tablist" aria-label="회원번호를 찾는 방법">' +
            '<button type="button" class="beagu-mf-tab" role="tab" id="beaguMfTabCode" aria-controls="beaguMfPaneCode" aria-selected="true">① 적립코드<small>확인·로그인</small></button>' +
            '<button type="button" class="beagu-mf-tab" role="tab" id="beaguMfTabLegacy" aria-controls="beaguMfPaneLegacy" aria-selected="false">② 옛 초대링크<small>같은 기기에서만 기존 번호</small></button>' +
            '<button type="button" class="beagu-mf-tab" role="tab" id="beaguMfTabSchool" aria-controls="beaguMfPaneSchool" aria-selected="false">③ 새 회원번호<small>참여 학교·시기 · 새 발급</small></button>' +
          '</div>' +

          '<div class="beagu-mf-pane" id="beaguMfPaneCode" role="tabpanel" aria-labelledby="beaguMfTabCode">' +
            '<p><b>① 적립코드로 확인·로그인</b> — <b>구글폼즈로 설문에 참여한 뒤 받은 적립코드(2로 시작하는 번호)</b>를 입력하면 바로 로그인되고, 내 회원번호를 확인할 수 있어요. (배구지수웹 설문에서 받은 적립코드도 사용할 수 있어요.)</p>' +
            '<label for="beaguMfCode">적립코드<input id="beaguMfCode" type="text" inputmode="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="120" placeholder="예: 2************"></label>' +
            '<button type="button" class="beagu-mf-btn" id="beaguMfCodeSubmit">적립코드로 바로 로그인</button>' +
            '<p class="beagu-mf-status" id="beaguMfCodeStatus" role="status" aria-live="polite"></p>' +
            '<p class="beagu-mf-result" id="beaguMfCodeResult" hidden></p>' +
            '<div class="beagu-mf-links" id="beaguMfCodeLinks" hidden><a href="member-card.html">회원증 보기 →</a></div>' +
          '</div>' +

          '<div class="beagu-mf-pane" id="beaguMfPaneLegacy" role="tabpanel" aria-labelledby="beaguMfTabLegacy" hidden>' +
            '<p><b>② 옛 초대링크 + 같은 기기 — 기존 회원번호 찾기</b><br>예전 회원번호는 <b>설문에 응했던 이 기기·브라우저</b>에서, 그때 보냈던 옛 초대링크를 함께 입력할 때만 되찾을 수 있어요. 기기를 바꿨거나 기록이 없으면 기존 번호는 찾을 수 없어요.</p>' +
            '<label for="beaguMfLegacy">옛 초대링크 주소 또는 8자리 코드<input id="beaguMfLegacy" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="300" placeholder="예: https://baeguindex.com/r/#AbCd1234"></label>' +
            '<button type="button" class="beagu-mf-btn" id="beaguMfLegacySubmit">예전 회원번호 찾기</button>' +
            '<p class="beagu-mf-status" id="beaguMfLegacyStatus" role="status" aria-live="polite"></p>' +
            '<p class="beagu-mf-result" id="beaguMfLegacyResult" hidden></p>' +
            '<p class="beagu-mf-fine">기기 기록이 없거나 링크가 일치하지 않으면 예전 회원번호는 되찾을 수 없어요. ③ 새 회원번호(참여 학교·시기)로 발급받아 주세요.</p>' +
          '</div>' +

          '<div class="beagu-mf-pane" id="beaguMfPaneSchool" role="tabpanel" aria-labelledby="beaguMfTabSchool" hidden>' +
            '<p><b>③ 참여 학교·시기 — 새 Lv.2 회원번호 발급</b><br>적립코드를 잊었거나 <b>배구지수웹 설문</b>에 참여하셨다면, 참여한 학교와 시기를 적어 볼리에게 물어보세요. 확인해서 <b>새 Lv.2 회원번호를 발급</b>해 드려요. (기존 번호를 찾는 것이 아니라 새로 발급해요.)</p>' +
            '<label for="beaguMfSchool">참여 학교<input id="beaguMfSchool" type="text" autocomplete="off" maxlength="80" placeholder="예: 서울 OO초등학교"></label>' +
            '<label for="beaguMfWhen">참여 시기<input id="beaguMfWhen" type="text" autocomplete="off" maxlength="60" placeholder="예: 2025년 3월 · 3월 둘째 주 · 지난 학기"></label>' +
            '<p class="beagu-mf-fine" id="beaguMfWhenHint">대략적인 참여 주차(예: ○월 ○째 주)라도 함께 적어 주세요.</p>' +
            // v2.02.37f(로컬 배치 43차): '2학기'·'3월'처럼 넓게 적었을 때만 열리는 참여 주차 질문 상자
            '<div class="beagu-mf-week" id="beaguMfWeekBox" hidden>' +
              '<label for="beaguMfWeek">대략 몇 월 몇째 주쯤 참여하셨나요? (기억나지 않으시면 \'모름\'을 입력해 주세요)<input id="beaguMfWeek" type="text" autocomplete="off" maxlength="30" placeholder="예: 3월 둘째 주 · 모름"></label>' +
              '<button type="button" class="beagu-mf-btn" id="beaguMfWeekUnknown" aria-label="기억나지 않아요 — 모름으로 답하기">모름</button>' +
            '</div>' +
            '<button type="button" class="beagu-mf-btn" id="beaguMfSchoolSubmit">볼리에게 물어보기</button>' +
            '<p class="beagu-mf-status" id="beaguMfSchoolStatus" role="status" aria-live="polite"></p>' +
          '</div>' +
        '</div>' +
      '</section>';
    doc.body.appendChild(dialog);
    els = {
      tabs: { code: dialog.querySelector('#beaguMfTabCode'), school: dialog.querySelector('#beaguMfTabSchool'), legacy: dialog.querySelector('#beaguMfTabLegacy') },
      panes: { code: dialog.querySelector('#beaguMfPaneCode'), school: dialog.querySelector('#beaguMfPaneSchool'), legacy: dialog.querySelector('#beaguMfPaneLegacy') },
      code: dialog.querySelector('#beaguMfCode'), codeSubmit: dialog.querySelector('#beaguMfCodeSubmit'), codeStatus: dialog.querySelector('#beaguMfCodeStatus'), codeResult: dialog.querySelector('#beaguMfCodeResult'), codeLinks: dialog.querySelector('#beaguMfCodeLinks'),
      school: dialog.querySelector('#beaguMfSchool'), when: dialog.querySelector('#beaguMfWhen'), schoolSubmit: dialog.querySelector('#beaguMfSchoolSubmit'), schoolStatus: dialog.querySelector('#beaguMfSchoolStatus'),
      weekBox: dialog.querySelector('#beaguMfWeekBox'), week: dialog.querySelector('#beaguMfWeek'), weekUnknown: dialog.querySelector('#beaguMfWeekUnknown'),
      legacy: dialog.querySelector('#beaguMfLegacy'), legacySubmit: dialog.querySelector('#beaguMfLegacySubmit'), legacyStatus: dialog.querySelector('#beaguMfLegacyStatus'), legacyResult: dialog.querySelector('#beaguMfLegacyResult')
    };
    dialog.querySelector('[data-mf-close]').addEventListener('click', close);
    dialog.addEventListener('click', function (e) { if (e.target === dialog) close(); });
    els.tabs.code.addEventListener('click', function () { selectTab('code'); });
    els.tabs.school.addEventListener('click', function () { selectTab('school'); });
    els.tabs.legacy.addEventListener('click', function () { selectTab('legacy'); });
    els.codeSubmit.addEventListener('click', function () { void submitCode(); });
    els.schoolSubmit.addEventListener('click', function () { askBolly(); });
    els.weekUnknown.addEventListener('click', function () { els.week.value = '모름'; askBolly(); });
    els.week.addEventListener('keydown', function (e) { if (e.key === 'Enter') { if (e.isComposing || e.keyCode === 229) return; e.preventDefault(); askBolly(); } });
    els.legacySubmit.addEventListener('click', function () { void recoverLegacy(); });
    els.code.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); void submitCode(); } });
    els.legacy.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); void recoverLegacy(); } });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && dialog && !dialog.hidden) close(); });
    return dialog;
  }

  function selectTab(name) {
    if (!dialog) return;
    ['code', 'school', 'legacy'].forEach(function (k) {
      var on = k === name;
      els.tabs[k].setAttribute('aria-selected', String(on));
      els.panes[k].hidden = !on;
    });
    if (name === 'code') try { els.code.focus(); } catch (_) {}
    if (name === 'school') try { els.school.focus(); } catch (_) {}
    if (name === 'legacy') try { els.legacy.focus(); } catch (_) {}
  }

  function open(tab) {
    build();
    lastFocus = doc.activeElement;
    dialog.hidden = false;
    weekAsked = false;
    if (els.weekBox) els.weekBox.hidden = true;
    selectTab(tab === 'school' || tab === 'legacy' ? tab : 'code');
    try { (doc.body || doc.documentElement).style.overflow = 'hidden'; } catch (_) {}
  }

  function close() {
    if (!dialog || dialog.hidden) return;
    dialog.hidden = true;
    try { (doc.body || doc.documentElement).style.overflow = ''; } catch (_) {}
    if (lastFocus && typeof lastFocus.focus === 'function') try { lastFocus.focus(); } catch (_) {}
  }

  function setStatus(node, text, isError) {
    if (!node) return;
    node.textContent = text || '';
    if (isError) node.classList.add('is-error'); else node.classList.remove('is-error');
  }

  function storeSession(token, level) {
    try {
      if (level >= 1) { root.localStorage.setItem(KEY, token); root.localStorage.removeItem(MEMBER_KEY); }
      else { root.localStorage.setItem(MEMBER_KEY, token); root.localStorage.removeItem(KEY); }
    } catch (_) {}
    try {
      root.dispatchEvent(new Event('beagu:level-state-change'));
      root.dispatchEvent(new CustomEvent('beagu:participation-authenticated', { detail: { token: token, level: level, authKind: 'personal' } }));
    } catch (_) {}
  }

  function levelApi(payload, token, extraHeaders) {
    var headers = { 'Content-Type': 'application/json' };
    if (token) headers['X-Beagu-Session'] = token;
    if (extraHeaders) for (var k in extraHeaders) if (Object.prototype.hasOwnProperty.call(extraHeaders, k)) headers[k] = extraHeaders[k];
    return fetch(LEVEL_API, { method: 'POST', cache: 'no-store', credentials: 'omit', headers: headers, body: JSON.stringify(payload) })
      .then(function (res) { return res.json().catch(function () { return null; }).then(function (data) { return { ok: res.ok, status: res.status, data: data || {} }; }); });
  }

  function surveyToken() {
    try {
      var v = root.localStorage.getItem('beagu_self_survey_token_v1') || '';
      if (/^[a-f0-9]{64}$/.test(v)) return v;
      var arr = new Uint8Array(32); root.crypto.getRandomValues(arr);
      v = Array.from(arr, function (b) { return b.toString(16).padStart(2, '0'); }).join('');
      root.localStorage.setItem('beagu_self_survey_token_v1', v);
      return v;
    } catch (_) { return ''; }
  }

  function currentToken() {
    try { return root.localStorage.getItem(KEY) || root.localStorage.getItem(MEMBER_KEY) || ''; } catch (_) { return ''; }
  }

  /* ① 적립코드(2로 시작) → 바로 로그인 · 개인 회원번호 즉시 발급 */
  async function submitCode() {
    if (busy || !els.code) return;
    var code = String(els.code.value || '').trim().toUpperCase();
    els.code.value = code;
    els.codeResult.hidden = true; els.codeLinks.hidden = true;
    if (!code) { setStatus(els.codeStatus, '적립코드를 입력해 주세요.', true); return; }
    if (!/^[A-Z0-9-]{8,120}$/.test(code)) { setStatus(els.codeStatus, '입력한 코드 형식을 확인해 주세요.', true); return; }
    busy = true; els.codeSubmit.disabled = true;
    setStatus(els.codeStatus, '적립코드를 확인하고 있어요…', false);
    try {
      var extra = {};
      var st = surveyToken(); if (st) extra['X-Beagu-Survey-Token'] = st;
      var cur = currentToken(); if (cur) extra['X-Beagu-Session'] = cur;
      var res = await levelApi({ action: 'login', code: code }, '', extra);
      if (!res.ok) {
        setStatus(els.codeStatus, res.status === 401 || res.status === 403 ? '적립코드를 확인할 수 없어요. 2로 시작하는 번호인지 다시 확인해 주세요.' : res.status === 429 ? '요청이 많아요. 잠시 후 다시 시도해 주세요.' : '지금은 확인할 수 없어요. 잠시 후 다시 시도해 주세요.', true);
        return;
      }
      var data = res.data || {};
      if (data.ok === false || data.error) {
        setStatus(els.codeStatus, data.error === 'RATE_LIMITED' ? '요청이 많아요. 잠시 후 다시 시도해 주세요.' : '적립코드를 확인할 수 없어요. 2로 시작하는 번호인지 다시 확인해 주세요.', true);
        return;
      }
      var token = typeof data.token === 'string' && /^[a-f0-9]{64}$/.test(data.token) ? data.token : '';
      var personal = data.coupon && typeof data.coupon.personal_code === 'string' ? data.coupon.personal_code : '';
      var level = data.coupon ? Number(data.coupon.level) || 0 : Number(data.level) || 0;
      if (token) {
        var verified = await levelApi({ action: 'verify' }, token);
        if (verified.ok && verified.data && Number.isFinite(Number(verified.data.level))) level = Number(verified.data.level);
        var info = verified.data || {};
        if (info.authKind === 'personal' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(info.memberId || '')) {
          // 개인 회원번호로 로그인됨 — 세션 저장.
          storeSession(token, level);
          if (!personal) {
            var n = await levelApi({ action: 'member_number' }, token);
            if (n.ok && n.data && typeof n.data.personal_code === 'string') personal = n.data.personal_code;
          }
        } else if (data.coupon) {
          // 적립코드 세션은 개인 회원번호가 아니므로 세션으로 저장하지 않고 발급된 번호만 안내한다.
          setStatus(els.codeStatus, '적립코드가 확인됐어요. 발급된 개인 회원번호로 회원증에서 로그인해 주세요.', false);
        } else {
          storeSession(token, level);
        }
      }
      if (!personal) { setStatus(els.codeStatus, '회원번호를 확인하지 못했어요. 적립코드를 다시 확인해 주세요.', true); return; }
      setStatus(els.codeStatus, '확인됐어요!', false);
      els.codeResult.hidden = false;
      els.codeResult.replaceChildren(doc.createTextNode('내 회원번호 '), el('b', '', personal), doc.createTextNode(' — 이 번호로 바로 로그인됐어요. 꼭 적어 두거나 기억해 주세요.'));
      els.codeLinks.hidden = false;
    } catch (_) {
      setStatus(els.codeStatus, '연결을 확인하고 다시 시도해 주세요.', true);
    } finally {
      busy = false; els.codeSubmit.disabled = false;
    }
  }

  /* v2.02.37f 로컬 배치 43차(2026-12-30): 참여 시기가 '2학기'·'3월'처럼 넓을 때 참여 주차를 폼에서 한 번 더 묻는다.
   *  · lostDateNeedsWeek — 구체적인 날짜·주차·초/중/말·모름 표현이 없으면 true(질문 필요).
   *  · lostWeekCombine — 원래 시기와 답한 주차를 합쳐 date_text(60자 제한, beagu-web-feedback-v1)로 보낸다. */
  function lostDateNeedsWeek(text) {
    var t = String(text || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
    if (!t) return false;
    if (/\d{1,2}\s*일/.test(t)) return false;
    if (/\d{4}\s*[.\-\/년]\s*\d{1,2}\s*[.\-\/월]\s*\d{1,2}/.test(t)) return false;
    if (/(^|[^\d])\d{1,2}\s*[\/.]\s*\d{1,2}($|[^\d])/.test(t)) return false;
    if (/(첫째|둘째|셋째|넷째|다섯째|마지막|\d{1,2})\s*째?\s*주/.test(t)) return false;
    if (/주\s*차/.test(t)) return false;
    if (/(월|학기)\s*(초|초순|초반|중|중순|중반|하순|말|끝)/.test(t)) return false;
    if (/어제|오늘|그제|그저께|방금|최근|요즘|지난\s*주|이번\s*주|저번\s*주|전\s*주|\d{1,2}\s*(일|주|개월|달)\s*전|한\s*달\s*전/.test(t)) return false;
    if (/모름|모르|기억\s*(?:이\s*)?(?:안|나지)|생각\s*(?:이\s*)?(?:안|나지)|잘\s*모르|없음/.test(t)) return false;
    return true;
  }
  function lostWeekCombine(date, week) {
    var base = String(date || '').trim();
    var w = String(week || '').trim().slice(0, 24);
    if (!w) return base.slice(0, 60);
    var suffix = ' ' + w;
    var room = Math.max(0, 60 - suffix.length);
    return ((base.length > room ? base.slice(0, room).trim() : base) + suffix).trim();
  }

  /* ② 적립코드를 잊었거나 배구지수웹 설문 참여 → 참여 학교·시기로 볼리 재발급 흐름 연결 */
  function askBolly() {
    if (!els.school) return;
    var school = String(els.school.value || '').trim();
    var when = String(els.when.value || '').trim();
    if (school.length < 2) { setStatus(els.schoolStatus, '참여한 학교 이름을 두 글자 이상 적어 주세요.', true); return; }
    // v2.02.37f(로컬 배치 43차): '2학기'·'3월'처럼 넓게 적었으면 제출을 한 번 멈추고 참여 주차를 묻는다(답은 date_text에 함께 저장).
    var needWeek = lostDateNeedsWeek(when);
    if (!needWeek) { weekAsked = false; els.weekBox.hidden = true; }
    if (needWeek && !weekAsked) {
      weekAsked = true;
      els.weekBox.hidden = false;
      setStatus(els.schoolStatus, '대략적인 참여 주차를 한 번만 더 여쭤볼게요.', false);
      try { els.week.focus(); } catch (_) {}
      try { els.weekBox.scrollIntoView({ block: 'nearest' }); } catch (_) {}
      return;
    }
    if (needWeek) {
      var week = String(els.week.value || '').trim();
      if (!week) { setStatus(els.schoolStatus, "대략적으로라도 참여한 주차를 적어 주시거나 '모름'을 눌러 주세요.", true); try { els.week.focus(); } catch (_) {} return; }
      when = lostWeekCombine(when, week);
    }
    setStatus(els.schoolStatus, '', false);
    var question = '회원번호를 잃어버렸어요. 참여 학교: ' + school + (when ? ', 참여 시기: ' + when : '');
    close();
    // 볼리 위젯이 있는 페이지: 위젯을 열고 재발급(학교·시기) 카드를 미리 채운다.
    // (클릭 이벤트가 아직 퍼지는 중에 열면 위젯 바깥클릭 닫기가 바로 닫아 버리므로 다음 틱에 연다.)
    if (root.BeaguBollyWidget && typeof root.BeaguBollyWidget.open === 'function') {
      try {
        root.setTimeout(function () {
          try {
            root.dispatchEvent(new CustomEvent('beagu:bolly-open-lost', { detail: { school: school, date: when } }));
            root.BeaguBollyWidget.open();
          } catch (_) {}
        }, 0);
        return;
      } catch (_) {}
    }
    // 위젯이 없는 기본대화 화면: 질문을 미리 채워 자동 전송한다.
    try { root.location.href = 'index.html?q=' + encodeURIComponent(question) + '&auto=1'; } catch (_) {}
  }

  /* ③ 예전 회원번호 찾기 — 옛 초대링크 + 이 기기 visitor UUID 가 모두 일치할 때만 */
  function visitorId() {
    try {
      var v = String(root.localStorage.getItem('beagu-visitor-v1') || '').trim().toLowerCase();
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v) ? v : '';
    } catch (_) { return ''; }
  }
  function extractLegacyInvite(text) {
    var raw = String(text || '').trim().slice(0, 400);
    if (!raw) return '';
    var m = raw.match(/[?&](?:ref|invite)=([A-Za-z0-9_-]{8}|[a-fA-F0-9]{64})(?![A-Za-z0-9_-])/);
    if (m) return m[1];
    m = raw.match(/#([A-Za-z0-9_-]{8}|[a-fA-F0-9]{64})(?![A-Za-z0-9_-])/);
    if (m) return m[1];
    m = raw.match(/\/(?:r|ref)\/(?:index\.html)?#?([A-Za-z0-9_-]{8})(?![A-Za-z0-9_-])/);
    if (m) return m[1];
    m = raw.match(/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/);
    if (m) return m[0].toLowerCase();
    m = raw.match(/\b[a-fA-F0-9]{64}\b/);
    if (m) return m[0].toLowerCase();
    if (/^[A-Za-z0-9_-]{8}$/.test(raw) && /[0-9]/.test(raw) && /[A-Za-z]/.test(raw)) return raw;
    return '';
  }
  var DEVICE_MISMATCH = '설문에 응했던 기기와 브라우저로 접속해 주세요.';
  async function recoverLegacy() {
    if (busy || !els.legacy) return;
    els.legacyResult.hidden = true;
    var raw = String(els.legacy.value || '').trim();
    var ref = extractLegacyInvite(raw) || raw;
    if (!ref) { setStatus(els.legacyStatus, '옛 초대링크 주소나 8자리 코드를 입력해 주세요.', true); return; }
    var visitor = visitorId();
    if (!visitor) { setStatus(els.legacyStatus, DEVICE_MISMATCH, true); return; }
    busy = true; els.legacySubmit.disabled = true;
    setStatus(els.legacyStatus, '예전 기록을 찾고 있어요…', false);
    try {
      var res = await levelApi({ action: 'legacy_recover', ref: ref, visitor_id: visitor }, '');
      var data = res.data || {};
      if (!res.ok || data.ok !== true || typeof data.token !== 'string' || !/^[a-f0-9]{64}$/.test(data.token) || !data.member_number) {
        var err = String(data.error || '');
        if (err === 'RATE_LIMITED' || res.status === 429) setStatus(els.legacyStatus, '요청이 많아요. 잠시 후 다시 시도해 주세요.', true);
        else if (err === 'REF_NOT_FOUND' || err === 'REF_REQUIRED' || res.status === 401 || res.status === 403 || res.status === 404 || res.status === 409) setStatus(els.legacyStatus, DEVICE_MISMATCH, true);
        else setStatus(els.legacyStatus, DEVICE_MISMATCH, true);
        return;
      }
      var level = Number(data.level) || 0;
      storeSession(data.token, level);
      setStatus(els.legacyStatus, '예전 회원번호를 되찾았어요!', false);
      els.legacyResult.hidden = false;
      els.legacyResult.replaceChildren(doc.createTextNode('내 회원번호 '), el('b', '', String(data.member_number)), doc.createTextNode(' — 이 번호로 바로 로그인됐어요. 꼭 적어 두거나 기억해 주세요.'));
    } catch (_) {
      setStatus(els.legacyStatus, '연결을 확인하고 다시 시도해 주세요.', true);
    } finally {
      busy = false; els.legacySubmit.disabled = false;
    }
  }

  root.BeaguMemberFinder = Object.freeze({ open: open, close: close, DEVICE_MISMATCH: DEVICE_MISMATCH, extractLegacyInvite: extractLegacyInvite });
})(window);
