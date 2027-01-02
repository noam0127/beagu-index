/* v2.02.15 · 상시 볼리 위젯 — 우측 하단 안경 쓴 연필 볼리(둥둥) + 「어떤 것이든 물어보세요」
 * v2.02.45b(2027-01-01 · 석담님 승인 #69122·#69147 · 접기 토글 3단계 시안): 펼침 상태 FAB 우상단 22px 「−」 버튼으로 접으면
 *   말풍선·자동 안내·캐릭터 버튼·HUD·채팅 패널이 우측 밖으로 쏙 숨고 화면 오른쪽 끝에 얇은 탭(28×64 · ‹ + 볼리 색 점)만 남는다.
 *   접힘 상태는 localStorage 'beagu_bolly_folded_v1' = '1' 로 다음 페이지에서도 유지된다. 탭을 누르면 즉시 펼쳐지고 저장을 지운다.
 *   접힌 채로 체류 배구공 announceGain({balls:1, exp:0}) 또는 공개 훅 peekForBall(ms = 1500) 이 오면 볼리가 1.5초 동안 쏙 튀어나와
 *   바구니·+1 🏐 연출만 보여 주고(말풍선·자동 안내는 여전히 0건) 사용자가 수동으로 펼치지 않았으면 다시 접힌다(prefers-reduced-motion 존중).
 * v2.02.45(2027-01-01 · 석담님 지시 #68455·#68493): HUD 의 「EXP %」·「🏐 보유 배구공」을 누르면 그 항목이 무엇이고 어디에 쓰이는지
 *   대화창에 자세히 답한다. 메뉴·화면을 설명하는 답(결정적 안내·HUD 설명·FAQ/AI 답)에는 답 말풍선 아래 그 메뉴로 가는 링크 칩을
 *   함께 붙인다(menuLinksForText — 최대 2개 · 이미 링크가 있으면 중복 금지).
 * v2.02.21: ① 입력칸 Enter는 한글 IME 조합 중(isComposing·keyCode 229)에는 보내지 않는다(조합이 끝난 뒤 Enter만 전송).
 *   ② 닫기·새 대화마다 대화 세대(chatGen)를 올려, 늦게 도착한 이전 요청 응답은 이전 질문(lastQuestion)·대화·busy를 건드리지 못한다.
 *   ③ 이전 답변의 👍/👎 투표처럼 기존 내용만 바뀔 때는 읽던 스크롤 위치와 투표 영역 포커스를 지키고, 새 질문·답변이 붙을 때만 맨 아래로 내린다.
 * v2.02.19: 볼리 토스 게임은 위젯 대화창 하나에 게임 하나 — 답 대기(wait) · 직접 요청(manual) · 회원번호 재발급
 *   대기(lost)가 모두 같은 게임 창 하나를 쓴다(이미 열려 있으면 새로 만들지 않고 이어 간다).
 *   답이나 재발급 결과가 도착해도 게임은 끊지 않고, 사용자가 「종료하기」를 누를 때만 닫힌다.
 *   직접 게임 요청(「배구토스게임」「게임하고 싶어」)은 Edge(ask) 호출 없이 게임 창을 띄운다.
 *   재발급 접수 응답이 issued면 바로 새 회원번호를, pending이면 2.5초 간격으로 상태를 확인해
 *   issued가 되면 새 회원번호 결과를 바로 보여 준다(게임은 그대로).
 * 기본 채팅방(index.html·school-qa.html)·게임 화면 5종(games·teacher-run·teacher-volleyball-duel·teacher-volleyball·teacher-bolly-toss)과 관리자·종료·리다이렉트 화면에는 넣지 않는다(v2.02.28f).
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
  // v2.02.28f: 게임 화면(5종, teacher-bolly-toss 포함)은 우측 하단 FAB가 모바일 조작부를 가리지 않도록 위젯을 띄우지 않는다.
  if (path === '/' || /^\/(index|school-qa|admin|admin-updates|admin-enroll|games|teacher-run|teacher-volleyball-duel|teacher-volleyball|teacher-bolly-toss)\.html$/.test(path)) return;

  const API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-web-feedback-v1';
  const QA_API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-school-qa-v1';
  /* v2.02.22 질문 실패 대안 — 답을 받지 못해도 공개 자료로 이어지는 길을 함께 보여 준다. */
  const QA_FAILURE_LINKS = [
    { label: '지역 검색', href: '/search.html' },
    { label: '학교·지역 비교', href: '/statistics.html' },
    { label: '학교 찾기', href: '/home.html' },
  ];
  const LEVEL_API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
  const DEVICE_KEY = 'beagu-widget-device-v1';
  const SCRIPT_SRC = (document.currentScript && document.currentScript.src) || '';
  const CSS_HREF = SCRIPT_SRC
    ? SCRIPT_SRC.replace(/\/js\/beagu-bolly-widget-v1\.js.*$/, '/styles/beagu-bolly-widget-v1.css?v=20270102-menu2')
    : 'styles/beagu-bolly-widget-v1.css?v=20270102-menu2';
  // v2.02.32b(석담님 steer 2026-12-28 IMG_7756): 「회원번호 찾기」 전용 창(#beaguMemberFinder)을 위젯에서도 필요할 때만 불러온다.
  const FINDER_JS_SRC = SCRIPT_SRC
    ? SCRIPT_SRC.replace(/\/js\/beagu-bolly-widget-v1\.js.*$/, '/js/beagu-member-finder-v1.js?v=20261230-v202238p')
    : 'js/beagu-member-finder-v1.js?v=20261230-v202238p';
  // v2.02.07: 답을 기다리는 말풍선(작은 창) 안에서 도는 볼리 토스 미니게임 엔진·스타일(필요할 때만 불러온다)
  const TOSS_JS_SRC = SCRIPT_SRC
    ? SCRIPT_SRC.replace(/\/js\/beagu-bolly-widget-v1\.js.*$/, '/js/beagu-bolly-toss-v1.js?v=20270101-gamefun1')
    : 'js/beagu-bolly-toss-v1.js?v=20270101-gamefun1';
  const TOSS_CSS_HREF = SCRIPT_SRC
    ? SCRIPT_SRC.replace(/\/js\/beagu-bolly-widget-v1\.js.*$/, '/styles/beagu-bolly-toss-v1.css?v=20261228-v202231c')
    : 'styles/beagu-bolly-toss-v1.css?v=20261228-v202231c';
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

  // v2.02.43(로컬 배치 47차 · 석담님 2026-12-31 IMG_7767): 피클 노트북과 같은 3/4 은색 알루미늄 노트북 — 밝은 매트 은색 뚜껑(살짝 사다리꼴 원근)
  //  · 뚜껑 가운데 로고는 깔끔한 동그라미 하나(피클 표시 대신) · 짙은 경첩 · 오른쪽 아래로 비스듬히 뻗은 얇은 받침(어두운 키보드 웨지 + 은색 테두리)
  //  · 받침 앞 접지 그림자·뚜껑 그늘·화면 반사광 · 생각 중(is-thinking)일 때만 CSS 로 보이고, 그때 눈동자·안경이 좌측 하단 노트북을 향한다.
  const LAPTOP_SVG = `<g class="bolly-laptop" aria-hidden="true"><ellipse cx="44" cy="62.4" rx="26" ry="5.6" fill="#ffffff" opacity="0.26"/><ellipse cx="46" cy="63.4" rx="17" ry="3.4" fill="#ffffff" opacity="0.24"/><polygon points="71.0,68.6 74.5,103.3 76.7,102.7 73.8,68.4" fill="#3a2c1c" opacity="0.1"/><polygon points="74.5,103.3 98.3,91.7 99.0,93.7 75.0,105.3" fill="#3a2c1c" opacity="0.1"/><polygon points="74.5,103.3 98.3,91.7 99.8,95.9 75.5,107.5" fill="#3a2c1c" opacity="0.07"/><g class="beagu-bw-laptop-inner bolly-laptop-inner"><path d="M15.8 95.4 Q14.4 95.2 15.7 94.7 L36.9 86.2 Q38.2 85.7 39.6 85.9 L96.9 93.6 Q98.3 93.7 97.0 94.3 L75.8 102.8 Q74.5 103.3 73.1 103.1 Z" fill="#bcc1c9" stroke="#7c8390" stroke-width="1.2" stroke-linejoin="round"/><path d="M16.4 94.3 Q14.4 95.2 16.6 95.5 L72.3 103.0 Q74.5 103.3 76.5 102.3 L96.3 92.7 Q98.3 91.7 96.1 91.5 L40.4 84.0 Q38.2 83.7 36.2 84.6 Z" fill="#e8eaee" stroke="#7c8390" stroke-width="1.5" stroke-linejoin="round"/><polygon points="21.9,94.2 67.0,100.2 83.7,92.1 38.6,86.1" fill="#40444b" stroke="#2f3238" stroke-width="0.7" stroke-linejoin="round"/><g fill="none" stroke="#c6cbd4" stroke-width="1.35" stroke-linecap="round"><path class="beagu-bw-code-line bolly-code-line b1" d="M74.6 93.7 L78.7 91.8"/><path class="beagu-bw-code-line bolly-code-line b2" d="M74.7 94.8 L80.5 92.0"/><path class="beagu-bw-code-line bolly-code-line b3" d="M74.9 95.8 L82.3 92.3"/></g><path d="M9.5 66.4 Q9.0 63.6 11.8 63.8 L68.2 68.3 Q71.0 68.6 71.3 71.3 L74.2 100.5 Q74.5 103.3 71.7 102.9 L17.2 95.6 Q14.4 95.2 13.9 92.5 Z" fill="url(#beaguBwLidGrad)" stroke="#7c8390" stroke-width="1.7" stroke-linejoin="round"/><path d="M13.3 66.0 L69.1 70.5" fill="none" stroke="#ffffff" stroke-width="1.5" stroke-linecap="round" opacity="0.6"/><path d="M57.6 101.0 L74.5 103.3" fill="none" stroke="#54565b" stroke-width="2.2" stroke-linecap="round"/><g transform="translate(42.2 82.7) rotate(-3)" fill="none"><circle r="6.0" stroke="#858b95" stroke-width="1.6"/><path d="M-3.8 -3.6 A5.2 5.2 0 0 1 3.4 -4.1" stroke="#ffffff" stroke-width="1.05" stroke-linecap="round" opacity=".65"/></g></g></g>`;
  const MASCOT = `<svg viewBox="0 0 120 120" aria-hidden="true" focusable="false"><defs><radialGradient id="beaguBwBodyGrad" cx="38%" cy="30%" r="80%"><stop offset="0%" stop-color="#fffaf0"/><stop offset="55%" stop-color="#f7ecd9"/><stop offset="100%" stop-color="#ecdcc0"/></radialGradient><linearGradient id="beaguBwLidGrad" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0%" stop-color="#f1f2f4"/><stop offset="48%" stop-color="#cfd2d7"/><stop offset="100%" stop-color="#9aa0aa"/></linearGradient></defs><g class="bolly-body"><circle cx="60" cy="60" r="52" fill="url(#beaguBwBodyGrad)"/><path d="M12 42 Q46 58 42 114" fill="none" stroke="#d9c8a6" stroke-width="2.4" stroke-linecap="round" opacity=".55"/><path d="M46 8 Q64 34 108 28" fill="none" stroke="#d9c8a6" stroke-width="2.4" stroke-linecap="round" opacity=".55"/><ellipse cx="40" cy="34" rx="17" ry="10" fill="#ffffff" opacity=".55" transform="rotate(-24 40 34)"/><circle cx="60" cy="60" r="52" fill="none" stroke="#e3d3b4" stroke-width="2"/><ellipse cx="32" cy="61" rx="5.4" ry="3.6" fill="#f4b8c4" opacity=".8"/><ellipse cx="88" cy="61" rx="5.4" ry="3.6" fill="#f4b8c4" opacity=".8"/><g class="bolly-eye"><circle class="bolly-pupil" cx="47" cy="54" r="3.8" fill="#4a3f30"/><circle class="bolly-pupil" cx="73" cy="54" r="3.8" fill="#4a3f30"/><circle class="bolly-glint" cx="48.4" cy="52.5" r="1.3" fill="#fff"/><circle class="bolly-glint" cx="74.4" cy="52.5" r="1.3" fill="#fff"/></g><g class="bolly-glasses" fill="none" stroke="#2f3a4a" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="47" cy="54" r="10.2" fill="#ffffff" fill-opacity=".30"/><circle cx="73" cy="54" r="10.2" fill="#ffffff" fill-opacity=".30"/><path d="M57.2 54h5.6"/><path d="M36.8 52.3l-4.6-1.7"/><path d="M83.2 52.3l4.6-1.7"/></g><g class="bolly-glasses-glint" fill="none" stroke="#ffffff" stroke-width="1.7" stroke-linecap="round" opacity=".85"><path d="M42.6 50.4l2.3-2.3"/><path d="M68.6 50.4l2.3-2.3"/></g> <path d="M54 69 Q60 74.5 66 69" fill="none" stroke="#4a3f30" stroke-width="2.8" stroke-linecap="round"/></g>${LAPTOP_SVG}</svg>`;
  const MASCOT_MINI = `
  <svg viewBox="0 0 120 124" aria-hidden="true" focusable="false">
    <defs><linearGradient id="beaguBwLidGrad" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0%" stop-color="#f1f2f4"/><stop offset="48%" stop-color="#cfd2d7"/><stop offset="100%" stop-color="#9aa0aa"/></linearGradient></defs>
    <g class="bolly-body">
    <circle cx="58" cy="58" r="46" fill="#fff7e6" stroke="#e3d3b4" stroke-width="5"/>
    <g class="bolly-glasses" fill="none" stroke="#2f3a4a" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="42" cy="52" r="12.6" fill="#ffffffd9"/>
      <circle cx="73" cy="52" r="12.6" fill="#ffffffd9"/>
      <path d="M54.6 52h5.8"/>
      <path d="M29.4 50l-5.4-2.2"/><path d="M85.6 50l5.4-2.2"/>
    </g>
    <g class="bolly-glasses-glint" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".85"><path d="M37 46.4l2.6-2.6"/><path d="M68 46.4l2.6-2.6"/></g>
    <g class="bw-eye"><circle class="bolly-pupil" cx="42" cy="52.4" r="3.8" fill="#2f3a4a"/><circle class="bolly-pupil" cx="73" cy="52.4" r="3.8" fill="#2f3a4a"/><circle class="bolly-glint" cx="43.4" cy="51" r="1.1" fill="#fff"/><circle class="bolly-glint" cx="74.4" cy="51" r="1.1" fill="#fff"/></g>
    <path d="M50 71 Q58 77 66 71" fill="none" stroke="#2f3a4a" stroke-width="4" stroke-linecap="round"/>
    </g>
    <g transform="translate(58 90) scale(.9) translate(-58 -90)">${LAPTOP_SVG}</g>
  </svg>`;

  // v2.02.30d(#53799): 이모지(🔔·✕)가 원 밖으로 삐져나오던 문제 — 선으로 그린 SVG 아이콘으로 바꾼다(원 안에 꼭 맞게).
  const ICON_BELL = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 9.5a5.5 5.5 0 0 1 11 0c0 3.7 1.2 5.3 2.2 6.3H4.3c1-1 2.2-2.6 2.2-6.3z"/><path d="M10 19a2 2 0 0 0 4 0"/></svg>';
  const ICON_BELL_OFF = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 9.5a5.5 5.5 0 0 1 11 0c0 3.7 1.2 5.3 2.2 6.3H4.3c1-1 2.2-2.6 2.2-6.3z"/><path d="M10 19a2 2 0 0 0 4 0"/><path d="M4 3.5l16 17"/></svg>';
  const ICON_X = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19"/></svg>';
  // v2.02.32b(석담님 2026-12-28): 전송 버튼의 유니코드 ➤ 는 baseline 때문에 동그라미 안에서 쏠려 보였다 —
  // 정중앙에 꼭 맞는 인라인 SVG 종이비행기로 바꾼다(.beagu-bw-send inline-flex + SVG display:block).
  const ICON_SEND = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M22 2 15 22 11 13 2 9Z"/><path d="M22 2 11 13"/></svg>';
  const root = document.createElement('div');
  root.className = 'beagu-bw-root';
  root.id = 'beaguBwRoot';
  root.innerHTML = `
    <section class="beagu-bw-panel" id="beaguBwPanel" role="dialog" aria-modal="false" aria-labelledby="beaguBwTitle" hidden>
      <div class="beagu-bw-head">
        <span class="beagu-bw-head-avatar" aria-hidden="true">${MASCOT_MINI}</span>
        <div class="beagu-bw-head-copy"><strong id="beaguBwTitle">볼리</strong><small>비서 볼리 · 회원증 · 웹 불편 문의</small></div>
        <button type="button" class="beagu-bw-quiet-toggle" id="beaguBwQuietToggle" aria-pressed="false" aria-label="볼리 말풍선 안내 끄기" title="말풍선 안내 끄기">${ICON_BELL}</button>
        <button type="button" class="beagu-bw-close" id="beaguBwClose" aria-label="볼리 창 닫기">${ICON_X}</button>
      </div>
      <div class="beagu-bw-status-line" id="beaguBwStatusLine" role="status" aria-live="polite" hidden></div>
      <div class="beagu-bw-body" id="beaguBwBody" role="log" aria-live="polite"></div>
      <div class="beagu-bw-design" id="beaguBwDesign" hidden>
        <div class="beagu-bw-design-head"><strong>볼리 디자인</strong><button type="button" class="beagu-bw-design-close" id="beaguBwDesignClose" aria-label="디자인 닫기">${ICON_X}</button></div>
        <div class="beagu-bw-design-list" id="beaguBwDesignList" role="list"></div>
        <p class="beagu-bw-design-note" id="beaguBwDesignNote" role="status" aria-live="polite"></p>
      </div>
      <div class="beagu-bw-composer">
        <input class="beagu-bw-input" id="beaguBwAsk" type="text" maxlength="200" autocomplete="off" placeholder="예: 회원번호를 잊어버렸어요 / 화면이 안 열려요" aria-label="볼리에게 할 말">
        <button type="button" class="beagu-bw-send" id="beaguBwSend" aria-label="보내기" title="보내기">${ICON_SEND}</button>
      </div>
    </section>
    <div class="beagu-bw-fabwrap">
      <div class="beagu-bw-bubble" id="beaguBwBubble" hidden>
        <button type="button" class="beagu-bw-bubble-text" id="beaguBwBubbleText"></button>
      </div>
      <div class="beagu-bw-gain" id="beaguBwGain" role="status" aria-live="polite" hidden></div>
      <div class="beagu-bw-fabbox">
        <button type="button" class="beagu-bw-fab" id="beaguBwFab" aria-haspopup="dialog" aria-expanded="false" aria-controls="beaguBwPanel" aria-label="비서 볼리에게 물어보기 — 회원증 · 웹 불편 문의">
          <span class="beagu-bw-anim" aria-hidden="true">${MASCOT}</span>
        </button>
        <span class="beagu-bw-flag" id="beaguBwFlag" hidden></span>
        <div class="beagu-bw-catch" id="beaguBwCatch" aria-hidden="true" hidden>
          <span class="beagu-bw-catch-basket">🧺</span>
        </div>
        <button type="button" class="beagu-bw-fold-btn" id="beaguBwFoldBtn" aria-label="볼리 접기" title="볼리 접기">−</button>
      </div>
      <div class="beagu-bw-hud" id="beaguBwHud" hidden aria-label="회원 HUD">
        <div class="beagu-bw-hud-top">
          <span class="beagu-bw-hud-lv" id="beaguBwHudLevel">Lv.0</span>
          <button type="button" class="beagu-bw-hud-member" id="beaguBwHudMember" title="회원번호 복사">
            <span class="beagu-bw-hud-member-label" data-hud-field="identity-label" id="beaguBwHudMemberLabel" hidden>회원번호</span>
            <strong class="beagu-bw-hud-member-value" data-hud-field="identity-value" id="beaguBwHudMemberValue">—</strong>
          </button>
        </div>
        <div class="beagu-bw-hud-exp">
          <button type="button" class="beagu-bw-hud-exp-text beagu-bw-hud-help" id="beaguBwHudExpText" data-hud-explain="exp" title="경험치 — 누르면 설명" aria-label="경험치 설명 보기">EXP 0%</button>
          <button type="button" class="beagu-bw-hud-balls beagu-bw-hud-help" id="beaguBwHudBalls" data-hud-explain="balls" title="보유 배구공 — 누르면 설명" aria-label="보유 배구공 설명 보기">🏐 <strong id="beaguBwHudBallsValue">0</strong></button>
          <a class="beagu-bw-hud-inv" id="beaguBwHudInventory" href="store.html#inventory" aria-label="배구공 상점에서 산 아이템을 보는 인벤토리로 이동">🎒 인벤토리</a>
        </div>
        <div class="beagu-bw-hud-exp-track" id="beaguBwHudExpBar" role="progressbar" aria-label="경험치" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <span class="beagu-bw-hud-exp-fill" id="beaguBwHudExpFill"></span>
        </div>
        <span class="beagu-bw-hud-copy-status" id="beaguBwHudCopyStatus" role="status" aria-live="polite"></span>
      </div>
    </div>
    <button type="button" class="beagu-bw-edge-tab" id="beaguBwEdgeTab" aria-label="볼리 펼치기" title="볼리 펼치기" hidden><span class="beagu-bw-edge-chevron" aria-hidden="true">‹</span><span class="beagu-bw-edge-dot" aria-hidden="true"></span></button>`;
  const panel = root.querySelector('#beaguBwPanel');
  const statusLineEl = root.querySelector('#beaguBwStatusLine');
  const body = root.querySelector('#beaguBwBody');
  const fab = root.querySelector('#beaguBwFab');
  const closeBtn = root.querySelector('#beaguBwClose');
  const flag = root.querySelector('#beaguBwFlag');
  const askInput = root.querySelector('#beaguBwAsk');
  const bubble = root.querySelector('#beaguBwBubble');
  const bubbleText = root.querySelector('#beaguBwBubbleText');
  const quietToggle = root.querySelector('#beaguBwQuietToggle');
  const gainEl = root.querySelector('#beaguBwGain');
  const catchEl = root.querySelector('#beaguBwCatch');
  const fabBox = root.querySelector('.beagu-bw-fabbox');
  const foldBtn = root.querySelector('#beaguBwFoldBtn');
  const edgeTab = root.querySelector('#beaguBwEdgeTab');
  const hud = root.querySelector('#beaguBwHud');
  const hudLevel = root.querySelector('#beaguBwHudLevel');
  const hudBallsValue = root.querySelector('#beaguBwHudBallsValue');
  const hudMember = root.querySelector('#beaguBwHudMember');
  const hudMemberLabel = root.querySelector('#beaguBwHudMemberLabel');
  const hudMemberValue = root.querySelector('#beaguBwHudMemberValue');
  const hudExpText = root.querySelector('#beaguBwHudExpText');
  const hudBalls = root.querySelector('#beaguBwHudBalls');
  const hudExpTrack = root.querySelector('#beaguBwHudExpBar');
  const hudExpFill = root.querySelector('#beaguBwHudExpFill');
  const hudCopyStatus = root.querySelector('#beaguBwHudCopyStatus');

  /* ---------- v2.02.32b(석담님 2026-12-28 IMG_7755) 위젯 생각 중 상태 ----------
   *  · 답을 기다리는 동안 root/panel 에 is-thinking → FAB·패널 머리 볼리가 노트북을 펼치고 타이핑한다(볼리 눈은 늘 깜빡인다).
   *  · 패널 머리 바로 아래 1줄 상태 요약(#beaguBwStatusLine): 「생각 중이에요」→「학교 기록을 찾고 있어요」→「사실과 예상을 구별하고 있어요」.
   *  · 답이 끝나면 stopWidgetThinking 이 숨긴다(기본 상태 문구는 없다). */
  const THINK_STAGES = [['생각 중이에요', 0], ['학교 기록을 찾고 있어요', 1500], ['사실과 예상을 구별하고 있어요', 4200], ['조금 더 걸리고 있어요', 9000]];
  let thinkTimers = [];
  function setWidgetStatusLine(text) {
    if (!statusLineEl) return;
    const t = String(text || '').trim();
    if (!t) { statusLineEl.hidden = true; statusLineEl.textContent = ''; return; }
    if (statusLineEl.textContent !== t) statusLineEl.textContent = t;
    statusLineEl.hidden = false;
  }
  function stopWidgetThinking() {
    thinkTimers.forEach(clearTimeout);
    thinkTimers = [];
    root.classList.remove('is-thinking');
    panel.classList.remove('is-thinking');
    setWidgetStatusLine('');
  }
  function startWidgetThinking(stages) {
    stopWidgetThinking();
    const list = Array.isArray(stages) && stages.length ? stages : THINK_STAGES;
    root.classList.add('is-thinking');
    panel.classList.add('is-thinking');
    setWidgetStatusLine(list[0][0]);
    list.slice(1).forEach(([text, delay]) => {
      thinkTimers.push(setTimeout(() => { if (root.classList.contains('is-thinking')) setWidgetStatusLine(text); }, delay));
    });
  }

  /* ---------- v2.02.28q 위젯 하단 HUD (로그인 회원 전용) ----------
   *  · 윗줄: Lv.X · 회원번호(복사) / 아랫줄: EXP NN% · 🏐 보유 배구공 · 🎒 인벤토리 + 구간별 EXP 바.
   *    v2.02.33a(석담님 2026-12-28 13:08 IMG_7757): 배구공을 EXP 와 인벤토리 사이로 옮기고,
   *    EXP 소수점을 없애(정수 %, Math.round) 가로 폭을 줄였다.
   *  · 비회원(points.loaded=false)은 HUD를 표시하지 않는다.
   *  · EXP 바 1안(누적 100 / 200 / 400 / 1,000, 구간별 0부터 표시):
   *      Lv.0 0/100 · Lv.1 0/100(100~200) · Lv.2 0/200(200~400) · Lv.3 0/600(400~1,000)
   *  · v2.02.31a Lv.3(경험치 400 EXP) 정식 오픈 — HUD_LV3_OPEN=true로 Lv.3 구간을 그대로 보여 주고
   *    옛 「Lv.3 준비」 안내 문구는 더 이상 쓰지 않는다(서버 verify 의 expLevel 0..3과 같음).
   *  · 추후 「회원번호 → 별칭(닉네임)」 전환 예정: 라벨(HUD_IDENTITY_LABEL)과 값(points.memberNumber)을
   *    data-hud-field 로 분리해 두어 표기·바인딩만 바꾸면 되게 두었다. */
  const HUD_IDENTITY_LABEL = '회원번호';
  const HUD_EXP_TIERS = [0, 100, 200, 400, 1000];
  const HUD_LV3_OPEN = true;
  function hudExpBar(exp, level) {
    const total = Math.max(0, Math.floor(Number(exp) || 0));
    const rawLevel = Math.max(0, Math.min(HUD_EXP_TIERS.length - 2, Math.floor(Number(level) || 0)));
    const lv = rawLevel >= 3 && !HUD_LV3_OPEN ? 2 : rawLevel;
    const start = HUD_EXP_TIERS[lv];
    const end = HUD_EXP_TIERS[lv + 1];
    const span = end - start;
    const within = total - start;
    const shown = Math.max(0, Math.min(span, within));
    const pct = Math.round((shown / span) * 100);
    const label = fmtNum(shown) + ' / ' + fmtNum(span) + ' EXP';
    // v2.02.30d(석담님 지시): 위젯 HUD 는 글자를 최대한 줄인다 — 화면에는 「34/100」만 보여 주고,
    // 전체 문장(label·note)은 aria-valuetext·title 에 남긴다.
    // v2.02.30d(석담님 지시): HUD 경험치 바는 메이플스토리처럼 「EXP 30.00%」 표기 + 노랑→초록 바.
    // v2.02.33a(석담님 2026-12-28 13:08 IMG_7757): 소수점을 없애 정수 %로만 표시한다 — 진행 바 pct 와 같은 Math.round 기준.
    const short = 'EXP ' + Math.round((shown / span) * 100) + '%';
    let note = '';
    if (lv === 0 && total >= 100) note = '설문 1단계 완료 시 Lv.1';
    const text = lv === 0 && note ? label + ' · ' + note : label;
    return { level: lv, start: start, end: end, span: span, shown: shown, total: total, pct: pct, label: label, note: note, short: short, text: text, full: shown >= span };
  }
  // v2.02.32(석담님 2026-12-28 11:46 IMG_7754): 모바일(≤640px)에서는 우측 하단 동그란 볼리 이미지만 띄우고
  // 하단 상태 박스(HUD · Lv · 배구공 · 회원번호 · EXP · 인벤토리)는 보여 주지 않는다. 데스크탑은 그대로.
  const HUD_MOBILE_MEDIA = '(max-width: 640px)';
  function hudHiddenOnMobile() {
    try { return typeof window.matchMedia === 'function' && window.matchMedia(HUD_MOBILE_MEDIA).matches; } catch (_) { return false; }
  }
  let hudCopyTimer = 0;
  function setHudCopyStatus(text) {
    if (!hudCopyStatus) return;
    hudCopyStatus.textContent = text || '';
  }
  function renderHud() {
    if (!hud) return;
    const show = !!(points.loaded && points.token) && !hudHiddenOnMobile();
    if (!show) {
      hud.hidden = true;
      root.classList.remove('has-hud');
      root.style.removeProperty('--beagu-bw-hud-h');
      return;
    }
    const bar = hudExpBar(points.exp, points.level);
    if (hudLevel) { hudLevel.textContent = 'Lv.' + bar.level; hudLevel.title = '레벨 — 경험치(EXP)로 정해져요. 경험치를 누르면 설명을 볼 수 있어요'; }
    if (hudBallsValue) hudBallsValue.textContent = fmtNum(points.balls);
    if (hudMemberLabel) hudMemberLabel.textContent = HUD_IDENTITY_LABEL;
    const memberId = String(points.memberNumber || '').trim();
    if (hudMemberValue) hudMemberValue.textContent = memberId || '—';
    if (hudMember) {
      hudMember.disabled = !memberId;
      hudMember.title = memberId ? HUD_IDENTITY_LABEL + ' 복사' : HUD_IDENTITY_LABEL + ' 없음';
      hudMember.setAttribute('aria-label', HUD_IDENTITY_LABEL + ' ' + (memberId || '없음') + ' 복사');
    }
    if (hudExpText) {
      hudExpText.textContent = bar.short;
      hudExpText.title = bar.text + ' — 누르면 경험치 설명을 더 자세히 보여 드려요';
      hudExpText.setAttribute('aria-label', '경험치 ' + bar.short + ' — 누르면 설명 보기');
    }
    if (hudBalls) {
      hudBalls.title = '보유 배구공 ' + fmtNum(points.balls) + '개 — 누르면 설명';
      hudBalls.setAttribute('aria-label', '보유 배구공 ' + fmtNum(points.balls) + '개 — 누르면 설명 보기');
    }
    if (hudExpFill) hudExpFill.style.width = bar.pct + '%';
    if (hudExpTrack) {
      hudExpTrack.setAttribute('aria-valuemin', '0');
      hudExpTrack.setAttribute('aria-valuemax', String(bar.span));
      hudExpTrack.setAttribute('aria-valuenow', String(bar.shown));
      hudExpTrack.setAttribute('aria-valuetext', bar.text);
    }
    hud.hidden = false;
    root.classList.add('has-hud');
    const syncHudHeight = () => {
      try { root.style.setProperty('--beagu-bw-hud-h', Math.ceil(hud.getBoundingClientRect().height + 6) + 'px'); } catch (_) {}
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(syncHudHeight); else syncHudHeight();
  }
  if (hudMember) hudMember.addEventListener('click', () => {
    const memberId = String(points.memberNumber || '').trim();
    if (!memberId) return;
    const done = (ok) => {
      setHudCopyStatus(ok ? HUD_IDENTITY_LABEL + '를 복사했어요' : '복사하지 못했어요');
      clearTimeout(hudCopyTimer);
      hudCopyTimer = setTimeout(() => setHudCopyStatus(''), 1800);
    };
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(memberId).then(() => done(true), () => done(false));
      } else done(false);
    } catch (_) { done(false); }
  });

  /* ---------- v2.02.45(석담님 지시 #68455 · #68493, 2027-01-01) HUD 클릭 설명 + 메뉴 바로가기 칩 ----------
   *  ① HUD 의 「EXP NN%」·「🏐 보유 배구공」을 버튼으로 바꿔 누르면(클릭·탭·Enter·Space)
   *     위젯 볼리 대화창에 그 항목이 무엇이고 어디에 쓰이는지 실제 정책 숫자로 자세히 답한다(대화 로그에 남는다).
   *  ② 위젯 볼리가 어떤 메뉴·화면을 설명하는 답(결정적 안내 · HUD 설명 · FAQ/AI 답 · pushBot 계열)에는
   *     그 메뉴로 바로 가는 링크 칩을 답 말풍선 아래에 함께 붙인다(menuLinksForText — 최대 2개).
   *     이미 링크가 붙은 답(QA answer_links·실패 대안 링크·HUD 설명)에는 중복으로 붙이지 않고,
   *     잡담·인사·오류 문구에는 붙이지 않는다. 없는 메뉴로는 칩을 만들지 않는다(모든 href 는 실제 페이지). */
  const MENU_LINK_RULES = [
    { label: '🏪 배구공 상점', href: 'store.html', re: /스토어|배구공\s*상점|인벤토리|볼리\s*스킨|회원증\s*디자인|질문권|비교\s*칸|피드\s*카드/ },
    { label: '📊 레벨·경험치', href: 'levels.html', re: /경험치|\bEXP\b|레벨/ },
    { label: '📊 설문 결과·참여 현황', href: 'survey.html', re: /설문\s*결과|참여\s*현황|참여\s*통계/ },
    { label: '📝 설문 참여', href: 'participate.html', re: /설문(?!\s*결과)/ },
    { label: '🪪 회원증', href: 'member-card.html', re: /회원증|회원\s*번호/ },
    { label: '🗺️ 지역별 학교 목록', href: 'region-finder.html', re: /지역\s*찾기|지역별\s*학교\s*목록/ },
    { label: '🔍 지역 검색', href: 'search.html', re: /지역\s*검색/ },
    { label: '🔍 학교 찾기', href: 'home.html', re: /둘러보기|학교\s*(?:찾기|검색)|학교를\s*찾/ },
    { label: '📊 학교·지역 비교', href: 'statistics.html', re: /지역\s*[·ㆍ,]?\s*학교\s*비교|학교\s*비교|지역\s*비교/ },
    { label: '📰 교직문화 리포트', href: 'culture-reports.html', re: /교직\s*문화\s*리포트|리포트/ },
    { label: '🏅 학교 훈장·게임 순위', href: 'honor-hall.html', re: /명예의\s*전당|학교\s*훈장|게임\s*순위/ },
    { label: '🎮 미니게임', href: 'games.html', re: /플레이|게임(?!\s*순위)/ },
    { label: '🧩 재미로 보는 학교 유형', href: 'school-mbti.html', re: /학교\s*(?:MBTI|유형)/i },
    { label: '💡 이용 안내', href: 'guide.html', re: /이용\s*(?:안내|가이드)|메뉴\s*안내/ },
    { label: '🏆 참여 인증·동료 초대', href: 'challenge.html', re: /챌린지|참여\s*인증|동료\s*초대|초대\s*링크/ },
    { label: '💬 볼리에게 묻기', href: 'index.html', re: /기본\s*대화|볼리에게\s*묻기/ },
  ];
  // 문장 하나에서 메뉴 바로가기 칩을 고른다 — 최대 2개. 인사·잡담·오류 문구에는 붙이지 않는다.
  function menuLinksForText(text) {
    const t = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!t) return [];
    if (/^(?:안녕|반가|하이|고마워|고맙|감사|잘\s*지내|뭐\s*해|누구)/.test(t)) return [];
    if (/(?:받지\s*못했|연결이\s*잠시\s*끊겼|잠시\s*후\s*다시\s*(?:시도|물어)|요청이\s*많아요|실패했어요|오류가\s*(?:났|발생)|처리하지\s*못했|접수하지\s*못했|확인하지\s*못했|찾지\s*못했|담지\s*못했|답을\s*찾지\s*못했)/.test(t)) return [];
    const out = [];
    for (const rule of MENU_LINK_RULES) {
      if (rule.re.test(t)) {
        out.push({ label: rule.label, href: rule.href });
        if (out.length >= 2) break;
      }
    }
    return out;
  }
  // 답 메시지에 메뉴 바로가기 칩을 붙인다 — 이미 링크가 있으면 중복으로 붙이지 않는다.
  function attachMenuLinks(m) {
    if (!m || m.role !== 'bot') return m;
    if (Array.isArray(m.links) && m.links.length) return m;
    const found = menuLinksForText(m.text);
    if (found.length) m.links = found;
    return m;
  }
  // HUD 항목 설명 — 코드에서 확인한 실제 정책 숫자만 쓴다(levels.html · store.html · beagu-points-widget-v1.js 기준).
  function hudExplainMessage(kind) {
    const logged = !!(points.loaded && points.token);
    const exp = Number(points.exp) || 0;
    const lv = Math.max(0, Math.min(3, Number(points.level) || 0));
    const balls = Number(points.balls) || 0;
    if (kind === 'balls') {
      const status = logged
        ? '지금 보유 배구공은 ' + fmtNum(balls) + '개예요. 「🎒 인벤토리」에서 산 아이템을 확인하고 바로 적용할 수 있어요.'
        : '회원번호로 로그인하면 모은 배구공을 배구공 상점에서 쓸 수 있어요. 회원증에서 회원번호를 만들거나 로그인해 주세요.';
      return {
        userText: '배구공은 뭐예요? 어디에 쓰여요?',
        text: '🏐 배구공은 배구지수 배구공 상점에서 쓰는 재화예요.\n' +
          '· 쓰는 곳: 볼리 캐릭터 스킨(60·90·120·150개), 회원증 디자인(60·90·120·150개), 볼리 질문권(30개 · 오늘 볼리 질문 +5회), 비교 칸 확장권(80개 · 학교·지역 비교 칸 +1칸, 최대 5칸), 피드카드 꾸미기(50·50·80개 · 7일)\n' +
          '· 배구공 상점에서 배구공을 써도 경험치(EXP)와 레벨은 줄지 않아요. 산 아이템은 「🎒 인벤토리」나 배구공 상점의 인벤토리에서 확인하고 바로 적용할 수 있어요.\n' +
          '· 모으는 곳: 설문 참여(1스테이지 완료 +100개, 6스테이지 주관식 「현장의 목소리」 최대 +120개), 동료 초대(1명당 +100개), 게임(1,000점당 +1개 · 경험치 없음), 체류 배구공(잡으면 +1개 · 하루 12개까지 · 경험치 없음)\n' +
          status,
        links: [{ label: '🏪 배구공 상점으로 가기', href: 'store.html' }],
      };
    }
    let status;
    if (!logged) {
      status = '회원번호로 로그인하면 내 경험치와 다음 레벨까지 남은 EXP를 보여 드려요. 회원증에서 회원번호를 만들거나 로그인해 주세요.';
    } else if (lv === 0) {
      status = '지금은 Lv.0 · 경험치 ' + fmtNum(exp) + ' EXP예요. Lv.1이 되려면 설문 1스테이지(13문항)를 마치거나 적립코드를 등록해야 해요(1스테이지 완료 시 +100 EXP·배구공 +100개).';
    } else if (lv === 3) {
      status = '지금은 Lv.3(최고 레벨) · 경험치 ' + fmtNum(exp) + ' EXP예요.';
    } else {
      const end = hudExpBar(exp, lv).end;
      const remain = Math.max(0, end - exp);
      status = '지금은 Lv.' + lv + ' · 경험치 ' + fmtNum(exp) + ' EXP예요. Lv.' + (lv + 1) + '까지 ' + fmtNum(remain) + ' EXP 남았어요.';
    }
    return {
      userText: '경험치는 뭐예요? 어디에 쓰여요?',
      text: '✨ 경험치(EXP)는 레벨을 정하는 기준이에요. 배구공 상점에서 배구공을 써도 경험치는 줄지 않아 레벨도 그대로예요.\n' +
        '· 레벨 기준: Lv.1 100 EXP · Lv.2 200 EXP · Lv.3 400 EXP\n' +
        '· 쌓이는 곳: 설문 6스테이지(1스테이지 완료 +100 EXP·배구공 +100개, 2~5스테이지 +30/+35/+15/+20, 6스테이지 주관식 「현장의 목소리」 최대 +120 EXP), 적립코드(회원당 1회 · Lv.2 기준 200까지 부족분), 동료 초대(1명당 +100 EXP·배구공 +100개)\n' +
        '· 게임(1,000점당 배구공 +1개)과 체류 배구공(+1개)은 경험치 없이 배구공만 늘어요\n' +
        status,
      links: [{ label: '📊 레벨·경험치 안내로 가기', href: 'levels.html' }],
    };
  }
  // HUD 항목을 누르면 위젯 볼리 대화창을 열고(닫혀 있으면) 그 항목 설명을 대화 로그에 남긴다.
  function explainHudItem(kind) {
    if (widgetTossActive()) return; // 게임 중에는 방해하지 않는다
    const which = kind === 'balls' ? 'balls' : 'exp';
    if (!state.open) open();
    if (!state.open) return;
    if (!state.chat.length) startChat();
    const info = hudExplainMessage(which);
    pushUser(info.userText);
    pushBot({ text: info.text, links: info.links, hudExplain: which });
    render();
  }
  if (hudExpText) hudExpText.addEventListener('click', () => explainHudItem('exp'));
  if (hudBalls) hudBalls.addEventListener('click', () => explainHudItem('balls'));
  if (hudExpTrack) hudExpTrack.addEventListener('click', () => explainHudItem('exp'));

  /* ---------- v2.02.28p 비서 볼리 — 살아있는 단문 말풍선 · 보상 획득 알림 ----------
   * 단문 풀은 여기 한 곳에서 고친다(전자책 홍보 한 줄 등 추가하기 쉽게).
   * 함수면 그 자리에서 문자열을 계산해 빈 값이면 건너뛴다(로그인 회원의 경험지·배구공 한 줄). */
  /* ---------- v2.02.30d(#53702·#53813) 볼리 첫 인삿말·스몰토크 100 ----------
   *  · 날짜(KST)에서 요일·주말·공휴일·절기·계절·시간대를 읽고, 날씨(wttr.in, 한국일 때만)와
   *    개인 상태(회원·레벨·배구공·경험치)를 얹어 그때 맞는 말만 고른다.
   *  · 문장은 번역투 없이 교사가 쓰는 말투로. 공휴일·절기 날짜는 2026~2027년(KASI 월력요항 기준). */
  const KR_HOLIDAYS = {
    '2026-01-01': '신정', '2026-02-16': '설 연휴', '2026-02-17': '설날', '2026-02-18': '설 연휴',
    '2026-03-01': '삼일절', '2026-03-02': '대체공휴일', '2026-05-05': '어린이날', '2026-05-24': '부처님오신날',
    '2026-05-25': '대체공휴일', '2026-06-03': '지방선거', '2026-06-06': '현충일', '2026-08-15': '광복절',
    '2026-08-17': '대체공휴일', '2026-09-24': '추석 연휴', '2026-09-25': '추석', '2026-09-26': '추석 연휴',
    '2026-10-03': '개천절', '2026-10-05': '대체공휴일', '2026-10-09': '한글날', '2026-12-25': '성탄절',
    '2027-01-01': '신정', '2027-02-06': '설 연휴', '2027-02-07': '설날', '2027-02-08': '설 연휴',
    '2027-02-09': '대체공휴일', '2027-03-01': '삼일절', '2027-05-03': '대체공휴일', '2027-05-05': '어린이날',
    '2027-05-13': '부처님오신날', '2027-06-06': '현충일', '2027-07-17': '제헌절', '2027-07-19': '대체공휴일',
    '2027-08-15': '광복절', '2027-08-16': '대체공휴일', '2027-09-14': '추석 연휴', '2027-09-15': '추석',
    '2027-09-16': '추석 연휴', '2027-10-03': '개천절', '2027-10-04': '대체공휴일', '2027-10-09': '한글날',
    '2027-10-11': '대체공휴일', '2027-12-25': '성탄절', '2027-12-27': '대체공휴일',
  };
  const KR_SOLAR_TERMS = [
    ['소한', 1, 5], ['대한', 1, 20], ['입춘', 2, 4], ['우수', 2, 19], ['경칩', 3, 5], ['춘분', 3, 20],
    ['청명', 4, 5], ['곡우', 4, 20], ['입하', 5, 5], ['소만', 5, 21], ['망종', 6, 6], ['하지', 6, 21],
    ['소서', 7, 7], ['대서', 7, 23], ['입추', 8, 7], ['처서', 8, 23], ['백로', 9, 7], ['추분', 9, 23],
    ['한로', 10, 8], ['상강', 10, 23], ['입동', 11, 7], ['소설', 11, 22], ['대설', 12, 7], ['동지', 12, 22],
  ];
  const EDU_TOPICS = [
    'AI 디지털교과서', '교권 보호', '늘봄학교', '학급당 학생 수', '기간제 교사 수업', '2027학년도 전보',
    '학생 맞춤형 교육', '학교 안전', '교육과정 개편', '돌봄 교실', '기초학력', '교원 연수',
  ];
  // 문자열과 조건만 넘기면 되는 도우미: 조건이 거짓이면 빈 문자열을 돌려 풀에서 빠진다.
  const ST = (cond, text) => (c) => (cond(c) ? (typeof text === 'function' ? text(c) : text) : '');

  function kstNow() {
    const now = new Date();
    return new Date(now.getTime() + (now.getTimezoneOffset() + 540) * 60000);
  }
  function buildDayContext() {
    const d = kstNow();
    const ymd = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const dow = d.getDay();
    const h = d.getHours();
    const month = d.getMonth() + 1;
    const dayOfYear = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 86400000);
    const c = {
      ymd, dow, month, slot: h < 6 ? 'dawn' : h < 11 ? 'morning' : h < 14 ? 'lunch' : h < 18 ? 'afternoon' : h < 22 ? 'evening' : 'night',
      isWeekend: dow === 0 || dow === 6, holiday: KR_HOLIDAYS[ymd] || '',
      season: (month >= 3 && month <= 5) ? 'spring' : (month >= 6 && month <= 8) ? 'summer' : (month >= 9 && month <= 11) ? 'autumn' : 'winter',
      term: '', nextTerm: '', daysToTerm: 99, weather: '', weatherKind: '',
      level: 0, balls: 0, exp: 0, hasMember: false, edu: EDU_TOPICS[dayOfYear % EDU_TOPICS.length],
    };
    // 절기: 오늘과 ±1일이면 그 절기, 아니면 다음 절기까지 남은 날
    let best = 99, bestName = '', nextName = '', nextDays = 99;
    for (const [name, m, dd] of KR_SOLAR_TERMS) {
      for (const yy of [d.getFullYear(), d.getFullYear() + 1]) {
        const t = Date.UTC(yy, m - 1, dd);
        const diff = Math.round((t - Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
        if (Math.abs(diff) <= 1 && Math.abs(diff) < best) { best = Math.abs(diff); bestName = name; }
        if (diff > 0 && diff < nextDays) { nextDays = diff; nextName = name; }
      }
    }
    c.term = bestName; c.nextTerm = nextName; c.daysToTerm = nextDays;
    return c;
  }
  const dayCtx = buildDayContext();
  function readMemberBits(c) {
    c.hasMember = !!(points.loaded && points.token);
    if (!c.hasMember) return;
    c.level = Number(points.level) || 0;
    c.balls = Number(points.balls) || 0;
    c.exp = Number(points.exp) || 0;
  }

  /* ---------- 스몰토크 100 ---------- */
  const SMALL_TALK = [
    // 아침 (8)
    ST(c => c.slot === 'morning' && !c.isWeekend && !c.holiday, '아침이에요. 오늘 하루도 무리하지 마시고요.'),
    ST(c => c.slot === 'morning' && c.isWeekend, '주말 아침이에요. 늦잠 자고 커피 한 잔 어때요?'),
    ST(c => c.slot === 'morning' && c.dow === 1 && !c.holiday, '월요일 아침이에요. 이번 주도 하나씩만 해요.'),
    ST(c => c.slot === 'morning' && c.dow === 5 && !c.holiday, '금요일 아침이에요. 오늘 하루만 넘기면 주말이에요.'),
    ST(c => c.slot === 'morning' && c.season === 'winter', '겨울 아침은 해가 늦게 떠요. 서두르지 마세요.'),
    ST(c => c.slot === 'morning' && !c.isWeekend, '출근길이면 따뜻하게 챙겨 입으세요.'),
    ST(c => c.slot === 'dawn', '새벽이에요. 아직은 주무셔도 좋아요.'),
    // 점심 (6)
    ST(c => c.slot === 'lunch', '점심시간이에요. 밥은 꼭 챙겨 드세요.'),
    ST(c => c.slot === 'lunch', '점심 드시고 잠깐 걸어 보면 오후가 한결 가벼워요.'),
    ST(c => c.slot === 'lunch' && c.season === 'winter', '추운 날 점심엔 뜨끈한 국물이 최고죠.'),
    ST(c => c.slot === 'lunch' && c.season === 'summer', '더운 날 점심엔 시원한 것도 좋아요.'),
    ST(c => c.slot === 'lunch' && !c.isWeekend, '오전 수업 잘 버티셨어요? 점심 맛있게 드세요.'),
    // 오후 (6)
    ST(c => c.slot === 'afternoon', '오후 수업은 유난히 길게 느껴지죠. 잠깐 숨 고르세요.'),
    ST(c => c.slot === 'afternoon', '오후 3시쯤엔 잠이 쏟아지더라고요. 찬물 한 모금 어때요?'),
    ST(c => c.slot === 'afternoon' && c.dow === 5, '금요일 오후예요. 맡은 일만 끝내고 일찍 들어가세요.'),
    ST(c => c.slot === 'afternoon' && !c.isWeekend, '수업 준비하다 지치면 잠깐 창밖도 봐 주세요.'),
    ST(c => c.slot === 'afternoon', '오후엔 커피보다 물 한 잔이 더 좋아요.'),
    // 저녁 (7)
    ST(c => c.slot === 'evening', '저녁이에요. 오늘 하루도 정말 수고 많으셨어요.'),
    ST(c => c.slot === 'evening', '집에 오시면 제일 먼저 손 씻고 쉬세요.'),
    ST(c => c.slot === 'evening', '저녁엔 가족과 밥 한 끼라도 같이 드시면 좋아요.'),
    ST(c => c.slot === 'evening' && c.isWeekend, '주말 저녁이에요. 내일 일 걱정은 잠깐 접어 둬요.'),
    ST(c => c.slot === 'evening', '오늘도 무사히 하루가 지나갔어요. 그거면 충분해요.'),
    ST(c => c.slot === 'evening' && c.season === 'winter', '퇴근길 어둡고 미끄러울 수 있어요. 천천히 걸으세요.'),
    ST(c => c.slot === 'evening', '저녁에 일기 한 줄 써 보는 것도 좋아요.'),
    // 늦은 밤 (7)
    ST(c => c.slot === 'night', '늦은 밤이에요. 내일 수업이 있으면 일찍 쉬세요.'),
    ST(c => c.slot === 'night', '밤새운 날은 다음 날이 더 힘들어요. 오늘은 여기까지!'),
    ST(c => c.slot === 'night', '잠이 안 오면 휴대폰을 조금 멀리 두고 쉬어 보세요.'),
    ST(c => c.slot === 'night', '밤에 드는 생각은 낮보다 무거워요. 내일 다시 봐요.'),
    ST(c => c.slot === 'night' && c.isWeekend, '주말 밤이에요. 밀린 드라마나 영화 한 편 어때요?'),
    ST(c => c.slot === 'night' && c.season === 'winter', '밤 공기가 차요. 창문 꼭 닫고 주무세요.'),
    ST(c => c.slot === 'night', '오늘 너무 애썼어요. 내일 일은 내일의 나에게 맡겨요.'),
    // 주말 (6)
    ST(c => c.isWeekend && !c.holiday, '주말이에요. 일과 상관없는 일 하나만 해 보세요.'),
    ST(c => c.dow === 6, '토요일이에요. 밀린 잠부터 채워요.'),
    ST(c => c.dow === 0 && c.slot === 'afternoon', '일요일 오후예요. 내일 준비는 조금만 하고 쉬세요.'),
    ST(c => c.isWeekend, '주말에 빨래 돌려 두면 다음 주가 편해요.'),
    ST(c => c.isWeekend, '주말엔 시장 한 번 돌아보는 것도 기분 전환이 돼요.'),
    ST(c => c.isWeekend, '주말 시간은 진짜 내 시간이에요. 아무것도 안 해도 괜찮아요.'),
    // 공휴일·명절 (8)
    ST(c => !!c.holiday, c => '오늘은 ' + c.holiday + copulaEoyo(c.holiday) + '. 푹 쉬세요.'),
    ST(c => !!c.holiday, '공휴일인데 일이 생각나면, 잠깐 미뤄도 괜찮아요.'),
    ST(c => c.holiday === '설날' || c.holiday === '설 연휴', '설이에요. 사람들 틈에선 잠깐 빠져나와 숨 돌리셔도 좋아요.'),
    ST(c => c.holiday === '추석' || c.holiday === '추석 연휴', '추석이에요. 오랜만에 뵌 분들과 이야기 많이 나눠요.'),
    ST(c => c.holiday === '어린이날', '어린이날이에요. 우리 반 아이들 얼굴도 한 번 그려 보세요.'),
    ST(c => c.holiday === '신정', '새해 첫날이에요. 올 한 해 부담 갖지 마세요.'),
    ST(c => c.holiday === '성탄절', '성탄절이에요. 따뜻한 하루 보내세요.'),
    ST(c => !!c.holiday && c.slot === 'evening', '내일이 평일이면 오늘은 일찍 마무리하세요.'),
    // 절기·계절 (12)
    ST(c => c.term === '동지' || c.term === '소한' || c.term === '대한', '한겨울이에요. 손발이 시리면 따뜻한 물 한 잔 어때요?'),
    ST(c => c.season === 'winter', '겨울엔 해가 짧아요. 오후도 금방 어두워져요.'),
    ST(c => c.season === 'spring', '봄이 오고 있어요. 봄은 짧으니 눈에 담아 두세요.'),
    ST(c => c.season === 'spring', '꽃 소식 들리면 가까운 공원이라도 한 번 걸어 보세요.'),
    ST(c => c.season === 'summer', '여름이에요. 물 자주 드시고 에어컨 바람에 감기 조심하세요.'),
    ST(c => c.season === 'summer' && c.month === 7, '장마철이에요. 우산 챙기시고 신발 젖지 않게 조심하세요.'),
    ST(c => c.season === 'autumn', '가을이에요. 하늘이 높아진 만큼 마음도 가벼워지면 좋겠어요.'),
    ST(c => c.season === 'autumn', '가을엔 걸음하기 좋아요. 점심 뒤 한 바퀴 어때요?'),
    ST(c => !!c.term, c => '오늘은 ' + c.term + ' 무렵이에요. 절기 한 번 챙겨 보세요.'),
    ST(c => !c.term && c.daysToTerm <= 7 && !!c.nextTerm, c => '다음 절기는 ' + c.nextTerm + copulaEoyo(c.nextTerm) + '. 계절이 또 한 걸음 옮겨 가요.'),
    ST(c => c.month === 2, '새 학년 준비는 2월부터 해도 늦지 않아요.'),
    ST(c => c.month === 4 || c.month === 9, '학기가 시작되고 한 달쯤 지나면 다들 지쳐요. 물 한 잔 챙기세요.'),
    // 날씨 (8, 날씨를 받았을 때만)
    ST(c => c.weatherKind === 'clear', '오늘 하늘 맑아요. 점심시간에 잠깐 나가 보세요.'),
    ST(c => c.weatherKind === 'cloud', '구름이 조금 있어요. 걷기 좋은 날이에요.'),
    ST(c => c.weatherKind === 'rain', '비가 와요. 우산 챙기셨어요? 길이 미끄러울 수 있어요.'),
    ST(c => c.weatherKind === 'snow', '눈이 와요. 미끄러지지 않게 천천히 다니세요.'),
    ST(c => c.weatherKind === 'cold', '오늘 꽤 추워요. 목도리 하나만 챙기세요.'),
    ST(c => c.weatherKind === 'hot', '오늘 더워요. 물 자주 드리세요.'),
    ST(c => c.weatherKind === 'snow', '눈 오는 날엔 아이들이 유난히 신나요. 잠깐 같이 나가 볼래요?'),
    // 교육 이슈 (10)
    ST(() => true, c => '요즘은 ' + c.edu + ' 얘기가 많이 들려요.'),
    ST(c => c.edu === '교권 보호', '교권 보호 얘기는 해가 바뀌어도 끝나지 않아요. 오늘은 푹 쉬세요.'),
    ST(c => c.edu === '늘봄학교', '늘봄학교 준비로 일손이 부족하시죠. 오늘은 하나만 내려놓으세요.'),
    ST(c => c.edu === '학급당 학생 수', '학급당 학생 수 얘기가 나오면 예전 학급이 생각나실 거예요.'),
    ST(c => c.edu === '기간제 교사 수업', '기간제 교사 수업 얘기까지 나오면 머리가 아프실 때가 있어요. 잠깐 숨 고르세요.'),
    ST(c => c.edu === '2027학년도 전보', '2027학년도 전보 준비는 조금씩 하고 계세요? 서류는 미리 챙겨 두면 마음이 놓여요.'),
    ST(c => c.edu === 'AI 디지털교과서', 'AI 디지털교과서 쓰시는 느낌은 어때요? 잘 안 맞으면 안 쓰셔도 돼요.'),
    ST(c => c.edu === '학교 안전', '학교 안전 소식은 마음이 무거워요. 오늘은 따뜻한 한 끼라도 챙기세요.'),
    ST(c => c.edu === '기초학력', '기초학력은 아이들마다 출발선이 달라요. 한 해에 다 채우지 않아도 괜찮아요.'),
    // 회원 개인화 (16)
    ST(c => !c.hasMember, '회원번호가 없어도 기본 정보는 다 볼 수 있어요. 회원증에서 바로 만들 수 있어요.'),
    ST(c => c.hasMember && c.level === 0, '회원번호를 만드셨네요. 설문 1스테이지를 마치면 Lv.1이 열려요.'),
    ST(c => c.hasMember && c.level === 1, 'Lv.1이에요. 역대자료가 열려 있어요. 궁금한 학교를 눌러 보세요.'),
    ST(c => c.hasMember && c.level === 2, 'Lv.2예요. AI 상담과 학교 비교 기능도 쓸 수 있어요.'),
    ST(c => c.hasMember && c.level === 0 && c.balls >= 100, '배구공이 100개나 모여 있어요. 설문 1스테이지와 함께 확인해 보세요.'),
    ST(c => c.hasMember, c => '지금 배구공은 ' + fmtNum(c.balls) + '개예요. 배구공 상점에서 쓸 수 있어요.'),
    ST(c => c.hasMember && c.exp > 0, c => '경험치는 ' + fmtNum(c.exp) + ' EXP예요.'),
    ST(c => c.hasMember, '오늘은 볼리와 이야기해 봤어요? 궁금한 건 언제든 물어보세요.'),
    ST(c => c.hasMember, '회원증 화면에서 내 회원번호와 받은 배구공을 볼 수 있어요.'),
    ST(c => c.hasMember, '동료에게 초대 링크를 보내면 1명당 배구공이 쌓여요.'),
    ST(c => c.hasMember && c.level === 2, '경험치가 400이 되면 Lv.3이 열려요.'),
    ST(c => c.hasMember && c.balls === 0, '배구공은 설문 1~6스테이지에서 모을 수 있어요.'),
    ST(c => c.hasMember, '구독한 학교는 ‘내 기록’의 ‘구독 학교’ 탭에서 한 번에 볼 수 있어요.'),
    ST(c => c.hasMember, '내 접수 상태는 볼리 창의 📋 칩에서 볼 수 있어요.'),
    ST(c => !c.hasMember, '회원증에서 회원번호를 만들면 구독과 저장이 열려요.'),
    // 선생님 응원 (12)
    ST(() => true, '오늘도 교실 버텨 내셨어요. 그거면 충분해요.'),
    ST(() => true, '수업 준비에 치이셨다면 잠깐 눈 감고 쉬세요.'),
    ST(() => true, '아이들보다 선생님이 먼저 지치면 안 돼요. 한숨 돌리세요.'),
    ST(() => true, '어제보다 오늘 조금만 덜 바빴으면 좋겠어요.'),
    ST(() => true, '일은 끝이 없어요. 오늘은 여기서 끝내기로 해요.'),
    ST(() => true, '누군가는 선생님 덕분에 학교에 갑니다.'),
    ST(() => true, '잘하고 계세요. 정말이에요.'),
    ST(() => true, '힘든 날은 볼리에게 한 말이라도 털어놓으세요.'),
    ST(() => true, '쉬는 것도 일의 일부예요.'),
    ST(() => true, '오늘 한 일 중에 잘한 것 하나만 꼽아 보세요.'),
    ST(() => true, '선생님 하루는 유난히 길어요. 스스로를 너무 몰아붙이지 마세요.'),
    ST(() => true, '비 오는 날도 맑은 날도 교실은 똑같이 돌아가요. 고생 많으세요.'),
  ];

  const SMALL_TALK_SEEN_KEY = 'beagu-bolly-smalltalk-seen-v1';
  let smallTalkCursor = Math.floor(Date.now() / 3600000);
  function smallTalkSeen() {
    try { const v = JSON.parse(localStorage.getItem(SMALL_TALK_SEEN_KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (_) { return []; }
  }
  function rememberSmallTalk(i) {
    try { const v = smallTalkSeen().filter(x => x !== i); v.push(i); localStorage.setItem(SMALL_TALK_SEEN_KEY, JSON.stringify(v.slice(-24))); } catch (_) {}
  }
  function pickSmallTalk(c) {
    const ctx = c || dayCtx;
    readMemberBits(ctx);
    const pool = [];
    SMALL_TALK.forEach((fn, i) => { let t = ''; try { t = String(fn(ctx) || '').trim(); } catch (_) { t = ''; } if (t) pool.push({ i, t }); });
    if (!pool.length) return '';
    const seen = smallTalkSeen();
    const fresh = pool.filter(p => !seen.includes(p.i));
    const pick = (fresh.length ? fresh : pool)[(smallTalkCursor++) % (fresh.length || pool.length)];
    rememberSmallTalk(pick.i);
    return pick.t;
  }

  /* ---------- 날씨(한국일 때만) — 실패하면 조용히 건너뛴다 ---------- */
  let weatherTried = false;
  async function loadWeatherBrief() {
    if (weatherTried) return;
    weatherTried = true;
    try {
      const res = await fetch('https://wttr.in/?format=j1', { cache: 'no-store' });
      if (!res.ok) return;
      const d = await res.json();
      const area = (d.nearest_area || [])[0] || {};
      const country = area.country && area.country[0] ? String(area.country[0].value) : '';
      if (!/korea|대한민국/i.test(country)) return;
      const cur = (d.current_condition || [])[0] || {};
      const t = Math.round(Number(cur.temp_C));
      if (!Number.isFinite(t)) return;
      const wc = Number(cur.weatherCode);
      const kind = wc === 113 ? 'clear' : wc === 116 ? 'cloud' : (wc === 119 || wc === 122) ? 'cloud' : (wc >= 176 && wc <= 302) ? 'rain' : (wc >= 326 && wc <= 395) ? 'snow' : (wc >= 200 && wc <= 232) ? 'rain' : '';
      const desc = kind === 'clear' ? '맑아요' : kind === 'cloud' ? '구름이 조금 있어요' : kind === 'rain' ? '비가 와요' : kind === 'snow' ? '눈이 와요' : '';
      dayCtx.weather = desc ? ('지금 바깥은 ' + t + '°C, ' + desc + '.') : ('지금 바깥은 ' + t + '°C예요.');
      dayCtx.weatherKind = kind || (t <= 0 ? 'cold' : t >= 30 ? 'hot' : '');
      if (state.open && state.chat.length === 1 && state.chat[0] && state.chat[0].role === 'bot') {
        state.chat[0].text = dailyGreeting();
        render();
      }
    } catch (_) {}
  }

  // 받침에 따라 「이에요/예요」를 고른다 — 받침이 없으면 '예요'(설 연휴예요 · 추석 연휴예요 · 지방선거예요).
  function copulaEoyo(word) {
    const last = String(word || '').slice(-1);
    const code = last.charCodeAt(0);
    const hasBatchim = code >= 0xAC00 && code <= 0xD7A3 && (code - 0xAC00) % 28 !== 0;
    return hasBatchim ? '이에요' : '예요';
  }

  // v2.02.30d(#54102): 첫 인사는 한 줄로 짧게 — 요일(공휴일·주말) 한 마디 + 날씨(있으면) 또는 절기 + 그날의 교육 이슈 한 마디.
  function dailyGreeting() {
    const c = dayCtx;
    const dowName = ['일', '월', '화', '수', '목', '금', '토'][c.dow];
    const head = c.holiday ? c.holiday : (c.isWeekend ? dowName + '요일 주말' : dowName + '요일');
    const bits = [head + copulaEoyo(head) + '.'];
    if (c.weather) bits.push(c.weather.replace('지금 바깥은 ', '').replace(/\.$/, '') + '.');
    else if (c.term) bits.push(c.term + ' 무렵이에요.');
    bits.push('요즘은 ' + c.edu + ' 얘기가 들려요.');
    return '안녕하세요, 선생님! ' + bits.join(' ');
  }

  // v2.02.33d(석담님 지시 #126): 회원번호를 보여 줄 때 함께 말하는 안내 — HUD(제 아래) 회원번호를 누르면 복사된다.
  const MEMBER_NUMBER_REMINDER = '회원번호를 꼭 기록해 주세요. 제 아래 회원번호를 클릭하면 복사할 수 있어요!';
  const PROACTIVE_LINES = [
    () => '선생님 곁에서 돕는 비서, 볼리예요!',
    () => pickSmallTalk(),
    () => (points.loaded && Number.isFinite(points.exp) && Number.isFinite(points.balls)
      ? '지금 경험치는 ' + points.exp.toLocaleString('ko-KR') + ' EXP, 배구공은 ' + points.balls.toLocaleString('ko-KR') + '개예요 🏐' : ''),
    // v2.02.33d(#126): 회원번호가 있는 로그인 회원에게 기록·클릭 복사 안내를 한 줄 더 말한다.
    () => (points.loaded && String(points.memberNumber || '').trim() ? MEMBER_NUMBER_REMINDER : ''),
    () => '더보기에서 ‘참여 인증·동료 초대’를 누르면 동료를 초대할 수 있어요!',
    () => '가끔 페이지를 떠도는 배구공을 잡아 모아 보세요!',
    () => '배구공 상점에서 산 아이템은 인벤토리에서 볼 수 있어요 🎒',
    () => '배구공 상점에서 전자책도 곧 만나요 📚',
    // v2.02.32(석담님 2026-12-28): 레벨이 높을수록 볼리가 더 똑똑해진다는 혼잣말 3줄.
    () => '레벨이 높을수록 저도 더 똑똑해져요!',
    () => '레벨이 오르면 제가 더 깊고 정확하게 답해 드려요 ✨',
    () => '설문에 참여하거나 동료를 초대하면 레벨이 올라요. 레벨이 높을수록 제 답도 깊어져요!',
  ];
  const QUIET_KEY = 'beagu-bolly-quiet-v1';
  const points = { token: null, exp: null, balls: null, level: null, memberNumber: '', loaded: false };
  let quiet = false;
  try { quiet = localStorage.getItem(QUIET_KEY) === '1'; } catch (_) {}
  let proactiveIndex = 0, bubbleTimer = 0, bubbleHideTimer = 0;
  function setQuiet(next) {
    quiet = next === true;
    try { if (quiet) localStorage.setItem(QUIET_KEY, '1'); else localStorage.removeItem(QUIET_KEY); } catch (_) {}
    if (quietToggle) {
      quietToggle.setAttribute('aria-pressed', String(quiet));
      quietToggle.innerHTML = quiet ? ICON_BELL_OFF : ICON_BELL;
      quietToggle.title = quiet ? '말풍선 안내 켜기' : '말풍선 안내 끄기';
      quietToggle.setAttribute('aria-label', quietToggle.title);
    }
    if (quiet) {
      clearTimeout(bubbleTimer); clearTimeout(bubbleHideTimer);
      if (bubble) { bubble.classList.remove('is-show'); bubble.hidden = true; }
    } else scheduleProactive(2400);
  }
  function showProactiveBubble() {
    if (quiet || state.open || folded || !bubble || !bubbleText) return;
    const pool = PROACTIVE_LINES.map((f) => { try { return String(typeof f === 'function' ? f() : f || '').trim(); } catch (_) { return ''; } }).filter(Boolean);
    if (!pool.length) return;
    const text = pool[proactiveIndex % pool.length];
    proactiveIndex += 1;
    bubbleText.textContent = text;
    bubble.hidden = false;
    bubble.classList.add('is-show');
    clearTimeout(bubbleHideTimer);
    bubbleHideTimer = setTimeout(() => { bubble.classList.remove('is-show'); bubble.hidden = true; }, 4600);
  }
  function scheduleProactive(delay) {
    clearTimeout(bubbleTimer);
    if (quiet || state.open || folded) return;
    bubbleTimer = setTimeout(() => {
      showProactiveBubble();
      scheduleProactive(12000 + Math.floor(Math.random() * 4000));
    }, Math.max(0, delay));
  }

  /* ---------- v2.02.45b(석담님 승인 #69122 · #69147, 2027-01-01 06:57) 위젯 볼리 접기 토글 ----------
   *  · 펼침(기본): FAB 우상단 22px 「−」 버튼(.beagu-bw-fold-btn) → 접기(클릭이 FAB 열기로 버블링되지 않게 stopPropagation).
   *  · 접힘(localStorage 'beagu_bolly_folded_v1' = '1'): 말풍선·자동 안내·FAB·HUD·채팅 패널은 우측 밖으로 쏙 숨고,
   *    화면 오른쪽 끝에 얇은 탭(.beagu-bw-edge-tab · 28×64 · ‹ + 볼리 색 점)만 남는다. 페이지를 옮겨도 유지.
   *  · 접힌 채 announceGain(...) 이 오면(체류 배구공 +1 등) peek() 로 볼리가 쏙 튀어나와 바구니·+N 🏐 만 보여 주고,
   *    1500ms 뒤 사용자가 수동으로 펼치지 않았으면 다시 접힌다(접힘 상태·localStorage 유지). 말풍선·자동 안내는 0건.
   *  · 공개 훅 BeaguBollyWidget.peekForBall(ms = 1500) — 다른 모듈(체류 배구공)이 직접 부를 수 있다. */
  const FOLD_KEY = 'beagu_bolly_folded_v1';
  const FOLD_PEEK_MS = 1500;
  let folded = false;
  try { folded = localStorage.getItem(FOLD_KEY) === '1'; } catch (_) {}
  let peekTimer = 0;
  function syncFoldUi() {
    root.classList.toggle('is-folded', folded);
    if (!folded) root.classList.remove('is-peeking');
    if (edgeTab) edgeTab.hidden = !folded;
  }
  function foldWidget() {
    // 대화창이 열려 있으면 먼저 닫는다(close 가 scheduleProactive 를 불러도 아래 folded=true 뒤에는 예약하지 않는다).
    if (state.open) close();
    clearTimeout(peekTimer); peekTimer = 0;
    clearTimeout(bubbleTimer); clearTimeout(bubbleHideTimer);
    if (bubble) { bubble.classList.remove('is-show'); bubble.hidden = true; }
    folded = true;
    try { localStorage.setItem(FOLD_KEY, '1'); } catch (_) {}
    syncFoldUi();
    // 키보드 포커스가 숨는 버튼 안에 남지 않게 접힘 탭으로 옮긴다.
    try { if (edgeTab && document.activeElement && root.contains(document.activeElement)) edgeTab.focus({ preventScroll: true }); } catch (_) {}
    return true;
  }
  function unfoldWidget(opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    clearTimeout(peekTimer); peekTimer = 0;
    const was = folded;
    folded = false;
    try { localStorage.removeItem(FOLD_KEY); } catch (_) {}
    syncFoldUi();
    if (was && !quiet && !state.open && o.schedule !== false) scheduleProactive(2600);
    return true;
  }
  function peek(ms) {
    if (!folded) return false;
    const n = Number(ms);
    const dur = Number.isFinite(n) && n >= 200 ? Math.min(6000, n) : FOLD_PEEK_MS;
    root.classList.add('is-peeking');
    clearTimeout(peekTimer);
    peekTimer = setTimeout(() => {
      peekTimer = 0;
      root.classList.remove('is-peeking');
      // 말풍선·자동 안내는 접힌 동안 조용히 — 혹시 떠 있었으면 닫는다.
      if (bubble) { bubble.classList.remove('is-show'); bubble.hidden = true; }
    }, dur);
    return true;
  }
  function peekForBall(ms = FOLD_PEEK_MS) { return peek(ms); }

  /* ---------- v2.02.28p 메이플식 보상 획득 말풍선 알림 (+N 🏐 / +N EXP) ----------
   *  · window.BeaguBollyWidget.announceGain({ balls, exp })
   *  · CustomEvent('beagu:reward-gain', { detail: { balls, exp } })
   *  · points_summary 증가분 자동 감지(설문·적립코드·초대·게임 등 어느 페이지에서든) */
  let gainTimer = 0;
  const gainQueue = [];
  function showGainQueue() {
    if (!gainEl || gainTimer) return;
    const next = gainQueue.shift();
    if (!next) return;
    if (bubble) { bubble.classList.remove('is-show'); bubble.hidden = true; }
    gainEl.textContent = next.text;
    gainEl.hidden = false;
    gainEl.classList.remove('is-show');
    void gainEl.offsetWidth;
    gainEl.classList.add('is-show');
    gainEl.classList.toggle('is-note', next.note === true);
    gainTimer = setTimeout(() => {
      gainEl.classList.remove('is-show'); gainEl.hidden = true; gainTimer = 0;
      if (gainQueue.length) showGainQueue();
    }, next.note === true ? 3400 : 2500);
  }
  /* ---------- v2.02.30d 바구니 받기 연출 (석담님 23:0x 지시) ----------
   * 배구공을 얻으면 볼리가 바구니(🧺)를 꺼내 아래로 떨어지는 배구공을 받는다.
   *  · 1~2개: 그 수만큼만 떨어져 바구니에 들어간다.
   *  · 수십~수백 개(초대 발동 등): 16개가 잇달아 쏟아지는 연출(겹쳐 그려 개수는 +N 말풍선이 알려 준다). */
  let catchTimer = 0;
  function playCatch(balls) {
    const n = Math.max(0, Math.floor(Number(balls) || 0));
    if (!catchEl || !n) return;
    let reduce = false;
    try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) {}
    if (reduce) return;
    catchEl.querySelectorAll('.beagu-bw-catch-ball').forEach((b) => b.remove());
    const shower = n > 2;
    const shown = shower ? (n > 10 ? 16 : n) : n;
    catchEl.hidden = false;
    if (fabBox) { fabBox.classList.remove('is-catching'); void fabBox.offsetWidth; fabBox.classList.add('is-catching'); }
    const basket = catchEl.querySelector('.beagu-bw-catch-basket');
    if (basket) { basket.style.animation = 'none'; void basket.offsetWidth; basket.style.animation = ''; }
    for (let i = 0; i < shown; i++) {
      const b = document.createElement('span');
      b.className = 'beagu-bw-catch-ball';
      b.textContent = '🏐';
      const dx = Math.round((Math.random() * 2 - 1) * (shower ? 44 : 12));
      const delay = shower ? i * 85 + Math.round(Math.random() * 60) : i * 340;
      const dur = shower ? 760 + Math.round(Math.random() * 180) : 700 + Math.round(Math.random() * 120);
      b.style.setProperty('--dx', dx + 'px');
      b.style.setProperty('--delay', delay + 'ms');
      b.style.setProperty('--dur', dur + 'ms');
      b.style.fontSize = (shower ? 15 + Math.round(Math.random() * 5) : 21) + 'px';
      catchEl.appendChild(b);
    }
    clearTimeout(catchTimer);
    const total = (shower ? (shown - 1) * 85 + 980 : (shown - 1) * 340 + 900) + 160;
    catchTimer = setTimeout(() => {
      catchEl.hidden = true;
      catchEl.querySelectorAll('.beagu-bw-catch-ball').forEach((b) => b.remove());
      if (fabBox) fabBox.classList.remove('is-catching');
    }, total);
  }
  function announceGain(payload) {
    const d = payload && typeof payload === 'object' ? payload : {};
    const balls = Math.max(0, Math.floor(Number(d.balls) || 0));
    const exp = Math.max(0, Math.floor(Number(d.exp) || 0));
    if (!balls && !exp) return false;
    // v2.02.45b: 접힌 상태에서도 볼리가 우측에서 쏙 튀어나와 바구니·+N 🏐 를 보여 준다(잠시 뒤 다시 접힘).
    if (folded) peek(FOLD_PEEK_MS);
    const parts = [];
    if (exp) parts.push('+ ' + exp.toLocaleString('ko-KR') + ' EXP');
    if (balls) parts.push('+ ' + balls.toLocaleString('ko-KR') + ' 🏐');
    gainQueue.push({ text: parts.join('   ') });
    showGainQueue();
    if (balls) playCatch(balls);
    return true;
  }
  function announceNote(text) {
    const t = String(text || '').trim();
    if (!t) return;
    gainQueue.push({ text: t.slice(0, 140), note: true });
    showGainQueue();
  }
  window.addEventListener('beagu:reward-gain', (event) => {
    try { announceGain(event && event.detail ? event.detail : {}); } catch (_) {}
  });

  function fmtNum(n) { const v = Number(n); return Number.isFinite(v) ? v.toLocaleString('ko-KR') : '0'; }
  async function fetchPointsSummary() {
    const token = qaSessionToken();
    if (!token) return null;
    try {
      const res = await fetch(LEVEL_API, { method: 'POST', cache: 'no-store', credentials: 'omit', headers: { 'Content-Type': 'application/json', 'X-Beagu-Session': token }, body: JSON.stringify({ action: 'points_summary' }) });
      if (!res.ok) return null;
      const d = await res.json().catch(() => null);
      if (!d || d.ok === false) return null;
      return {
        token,
        exp: Number.isFinite(Number(d.exp_points)) ? Number(d.exp_points) : Number(d.earned_points ?? 0),
        balls: Number(d.total_points ?? 0),
        level: Number(d.effective_level ?? d.level ?? 0),
        memberNumber: String(d.personal_code ?? d.member_number ?? '').trim(),
      };
    } catch (_) { return null; }
  }
  // 로그인 회원이면 경험치·배구공을同步해 동적 한 줄과 증가분 알림에 쓴다.
  let pointsSyncTimer = 0, pointsSyncWanted = false;
  async function syncPoints(announce) {
    pointsSyncWanted = false;
    const next = await fetchPointsSummary();
    if (!next) {
      if (!qaSessionToken()) { points.token = ''; points.loaded = false; points.exp = null; points.balls = null; points.memberNumber = ''; renderHud(); }
      return;
    }
    if (qaSessionToken() !== next.token) return;
    const prev = points.token === next.token && points.loaded ? points : null;
    const expGain = prev ? Math.max(0, next.exp - prev.exp) : 0;
    const ballGain = prev ? Math.max(0, next.balls - prev.balls) : 0;
    Object.assign(points, next, { loaded: true });
    renderHud();
    if (announce && prev && (expGain > 0 || ballGain > 0)) announceGain({ balls: ballGain, exp: expGain });
  }
  function queuePointsSync(announce) {
    if (announce) pointsSyncWanted = true;
    clearTimeout(pointsSyncTimer);
    pointsSyncTimer = setTimeout(() => { void syncPoints(pointsSyncWanted); }, 350);
  }
  for (const ev of ['beagu:level-state-change', 'beagu:level-state-updated', 'beagu:participation-authenticated', 'beagu:participation-logged-out']) {
    window.addEventListener(ev, () => queuePointsSync(true));
  }
  // v2.02.38p(로컬 배치 45차): 출석 체크(+5 🏐) 뒤 HUD 잔액만 조용히 갱신한다(중복 말풍선 알림 없음).
  window.addEventListener('beagu:attendance-awarded', () => queuePointsSync(false));
  window.addEventListener('beagu:points-refresh', () => queuePointsSync(true));
  window.addEventListener('focus', () => queuePointsSync(true));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) queuePointsSync(true); });

  const state = { open: false, chat: [], busy: false, askText: '', items: null, itemsError: false, statusLoaded: false, seq: 0,
    issue: null, threadId: '', historyMember: false, historyLoaded: false };
  // v2.02.33d(석담님 지시 #127): 위젯 입력창에 쓰던 글은 보내기 전까지 지우지 않는다.
  //   화면을 터치해 창이 닫히거나 페이지를 옮겨도 localStorage 에 남아 다시 열면 그대로 복원된다.
  const DRAFT_KEY = 'beagu-bw-draft-v1';
  function readDraft() {
    try { const v = String(localStorage.getItem(DRAFT_KEY) || ''); return v.length <= 200 ? v : v.slice(0, 200); } catch (_) { return ''; }
  }
  function writeDraft(v) {
    try { const t = String(v == null ? '' : v); if (t) localStorage.setItem(DRAFT_KEY, t.slice(0, 200)); else localStorage.removeItem(DRAFT_KEY); } catch (_) {}
  }
  state.askText = readDraft();
  askInput.value = state.askText;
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
    try { root.classList.remove('is-toss-full'); } catch (_) {}
    try { root.classList.remove('is-toss-on'); } catch (_) {}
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
    try { root.classList.remove('is-toss-on'); } catch (_) {}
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
      try { root.classList.add('is-toss-on'); } catch (_) {}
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
    try { root.classList.add('is-toss-on'); } catch (_) {}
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
  /* v2.02.30d(#54133) 위젯 볼리를 5초쯤 연달아 누르면 — 화면 전체에 위젯 볼리가 날아다니는 배구 토스.
   * 패널 안 오버레이(variant overlay)를 그대로 쓰되 호스트를 body 에 fixed 로 띄운다 — 무대가 뷰포트 전체다. */
  function startFullscreenToss() {
    if (widgetTossActive()) return;
    widgetTossRemove();
    try { closeDesign(); } catch (_) {}
    const host = document.createElement('div');
    host.className = 'beagu-bw-toss-host beagu-bw-toss-full';
    host.setAttribute('data-bw-toss-host', '1');
    host.setAttribute('data-bw-toss-fullscreen', '1');
    const dim = document.createElement('div');
    dim.className = 'beagu-bw-toss-full-dim';
    dim.setAttribute('aria-hidden', 'true');
    const slot = document.createElement('div');
    slot.className = 'beagu-bw-toss-slot';
    host.append(dim, slot);
    const line = document.createElement('div');
    line.className = 'pending-line beagu-bw-toss-full-line';
    widgetTossLabelEl = document.createElement('span');
    widgetTossLabelEl.className = 'pending-stage';
    widgetTossLabelEl.textContent = '화면을 눌러 볼리를 띄워요 · 그만하려면 오른쪽 위 「종료하기」';
    widgetTossDotsEl = document.createElement('span');
    widgetTossDotsEl.className = 'pending-dots';
    widgetTossDotsEl.setAttribute('aria-hidden', 'true');
    widgetTossDotsEl.style.display = 'none';
    line.append(widgetTossLabelEl, widgetTossDotsEl);
    host.appendChild(line);
    widgetTossHost = host;
    widgetTossMode = 'manual';
    document.body.appendChild(host);
    try { root.classList.add('is-toss-full'); } catch (_) {}
    ensureTossEngine().then((engine) => {
      if (!engine || widgetTossHost !== host) return;
      try {
        widgetTossCtrl = engine.mount(slot, {
          variant: 'overlay', overlay: true, autoStart: true, stageLine: line, waiting: false,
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

  // v2.02.30d(#53888): 회원 세션으로 beagu-level-api 를 부른다(볼리 디자인 목록·적용).
  async function authApi(payload) {
    const token = qaSessionToken();
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['X-Beagu-Session'] = token;
    const res = await fetch(LEVEL_API, { method: 'POST', cache: 'no-store', credentials: 'omit', headers, body: JSON.stringify(payload) });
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

  // A device-scoped, in-memory notice. No ticket text or issued credential goes to the inbox.
  let receiptSeq=0, lastReceiptState=null;
  async function loadStatus() {
    const seq=++receiptSeq;
    try {
      const res = await api({ action: 'status', device_id: deviceId() });
      if(seq!==receiptSeq)return;
      if (res.ok && Array.isArray(res.data.items)) {
        state.items = res.data.items; state.itemsError = false;
        const current=new Map(state.items.map(it=>[it.id,it.status]));
        if(lastReceiptState && state.items.some(it=>lastReceiptState.has(it.id)&&lastReceiptState.get(it.id)!==it.status))
          root.dispatchEvent(new Event('beagu:receipts-changed'));
        lastReceiptState=current;
      }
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
  // v2.02.32b(석담님 steer 2026-12-28 IMG_7756): 「회원번호 찾기」·「회원번호 확인」 같은 질문 — 단순 코드 입력 카드가 아니라
  // 3갈래(적립코드·옛 초대링크+같은 기기·참여 학교·시기 새 발급) 안내와 「회원번호 찾기」 전용 창으로 연결한다.
  function memberFindText(text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t) return false;
    if (memberLostText(t)) return false;
    if (/(?:회원\s*번호|내\s*번호|회원\s*번호가).{0,10}(?:찾기|찾아\s*(?:줘|주세요|볼래|볼게)?|찾고\s*싶|찾을\s*수|확인|뭐였|뭐지|기억이\s*안\s*나)/.test(t)) return true;
    if (/^(?:회원\s*번호\s*)?(?:찾기|확인)$/.test(t)) return true;
    return false;
  }
  function classify(text) {
    const t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t) return 'empty';
    // v2.02.25: 접두사를 정하는 선언(「'불편사항 관리자' 라고 시작할게」)은 접수 카드가 아니라 볼리에게 묻는다.
    if (/^["'‘’“”「」]?\s*불편\s*사항\s*관리자\s*["'‘’“”「」]?\s*[:,]?\s*/.test(t) && /(?:라고|이라고)\s*(?:치면|하면|부르면|시작|외치|말하|쓰면|생각)|명령이라고/.test(t)) return 'school';
    // v2.02.10: 참여코드를 아는데 회원번호를 모르는 경우(참여코드 확인 카드)가 먼저다.
    if (needsCodeLookup(t)) return 'school';
    // v2.02.28p: 옛 초대링크를 채팅 입력창에 붙여 넣으면 즉시 계정 복구로 간다.
    if (legacyInviteIntent(t)) return 'legacy_invite';
    // v2.02.10: 회원번호 분실·재발급은 참여코드 규칙보다 먼저 재발급 카드로 간다(「설문 후 참여코드를 잊어버렸어」 포함).
    if (memberLostText(t)) return 'member_lost';
    if (memberFindText(t)) return 'member_find';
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
        <p class="beagu-bw-note" data-lost-week-hint="1">대략적인 참여 주차(예: ○월 ○째 주)라도 함께 적어 주세요.</p>
        ${c.weekAsk ? `<div class="beagu-bw-note" data-lost-week-box="${i}"><label class="beagu-bw-field"><span>대략 몇 월 몇째 주쯤 참여하셨나요? (기억나지 않으시면 '모름'을 입력해 주세요)</span><input class="beagu-bw-input" data-lost-week="${i}" type="text" maxlength="30" autocomplete="off" placeholder="예: 3월 둘째 주 · 모름" value="${esc(c.week || '')}"></label><button type="button" class="beagu-bw-btn small" data-lost-week-unknown="${i}">모름</button></div>` : ''}
        <p class="beagu-bw-note">회원번호와 설문 학교·응답은 서로 연결되지 않아요. 이번에 대조한 내용은 발급 확인 용도로만 쓰이고 따로 기록되지 않아요.</p>
        <button type="button" class="beagu-bw-btn primary" data-card-submit="${i}" ${c.busy ? 'disabled' : ''}>재발급 접수</button>
        ${status}
      </div>`;
    }
    if (c.type === 'legacy') {
      const hasDevice = legacyVisitorId() !== '';
      return `<div class="beagu-bw-inline-card" data-card="legacy">
        <label class="beagu-bw-field"><span>옛 초대링크 주소 또는 8자리 코드</span><input class="beagu-bw-input" data-legacy-ref="${i}" type="text" maxlength="300" autocomplete="off" placeholder="예: https://baeguindex.com/r/#AbCd1234" value="${esc(c.ref || '')}"></label>
        <p class="beagu-bw-note">${hasDevice ? '같은 기기에 남아 있는 예전 참여 기록과 그때 동료에게 보냈던 옛 초대링크가 모두 일치할 때만 기존 회원번호와 추천 실적을 되찾아 드려요. 참여코드·학교 이름은 묻지 않아요.' : '이 기기에는 예전 참여 기록이 남아 있지 않아 예전 회원번호를 되찾을 수 없어요. 기기를 바꾸셨거나 기록을 지우셨다면 설문에 참여한 학교와 대략적인 시기로 새 회원번호를 발급받아 주세요.'}</p>
        ${hasDevice ? `<button type="button" class="beagu-bw-btn primary" data-card-submit="${i}" ${c.busy ? 'disabled' : ''}>회원번호 되찾기</button>` : `<button type="button" class="beagu-bw-btn primary" data-quick="lost">🪪 회원번호 재발급</button>`}
        ${status}
      </div>`;
    }
    return '';
  }

  function messageHtml(m, i) {
    if (m.role === 'user') return `<div class="beagu-bw-row-user"><div class="beagu-bw-msg user${m.restored ? ' is-restored' : ''}"><p>${esc(m.text)}</p></div></div>`;
    const chips = (m.chips || []).length
      ? `<div class="beagu-bw-followups" aria-label="빠른 선택">${m.chips.map((c, j) => (c.act
        ? `<button type="button" class="beagu-bw-chip" data-quick="${esc(c.act)}"${c.text ? ` data-quick-text="${esc(c.text)}"` : ''}>${esc(c.label)}</button>`
        : `<button type="button" class="beagu-bw-chip" data-question="${esc(c.question || c)}" data-followup-index="${i}">${esc(c.label || c.question)}</button>`)).join('')}</div>` : '';
    const links = (m.links || []).length
      ? `<div class="beagu-bw-links">${m.links.map((l) => `<a class="beagu-bw-link" href="${esc(l.href)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}</a>`).join('')}</div>` : '';
    const card = cardHtml(m, i);
    const restoredTag = m.restored ? `<span class="beagu-bw-restored-tag">이전 대화${m.at ? ' · ' + esc(shortDate(m.at)) : ''}</span>` : '';
    const codeCard = m.codeAsk && !m.codeDone
      ? `<div class="beagu-bw-code-card"><p>예전 참여코드나 적립코드를 입력하면 회원번호를 바로 확인해 드려요.</p><div class="beagu-bw-row"><input class="beagu-bw-input" data-code-input="${i}" type="text" maxlength="120" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="회원번호·적립코드 입력" aria-label="회원번호 또는 적립코드" value="${esc(m.codeDraft || '')}"><button type="button" class="beagu-bw-btn small primary" data-code-submit="${i}" ${m.codePending ? 'disabled' : ''}>회원번호 확인</button></div><p class="beagu-bw-code-status${m.codeError ? ' is-error' : ''}" role="status" aria-live="polite">${esc(m.codeStatus || '')}</p></div>` : '';
    const codeDone = m.codeResult ? `<div class="beagu-bw-code-result">회원번호 <b>${esc(m.codeResult)}</b> — 꼭 적어 두거나 기억해 주세요.<br>${MEMBER_NUMBER_REMINDER}</div>` : '';
    const mineBlock = m.mine ? `<div class="beagu-bw-mine">${mineCardsHtml()}</div>` : '';
    // v2.02.19: 토스 게임 창은 말풍선 안이 아니라 대화 영역 맨 끝의 .beagu-bw-toss-host 하나에 산다(render() 참고).
    // v2.02.15: 자동 대조로 받은 새 회원번호 결과(재발급 카드가 결과로 바뀔 때)
    const lostIssued = m.lostIssued
      ? `<div class="beagu-bw-result beagu-bw-issued"><div class="beagu-bw-issued-head">${m.lostIssued.duplicate ? '이미 발급된 회원번호가 있어요 ✅' : '설문 참여가 확인돼서 새 회원번호를 바로 발급했어요 ✅'} (접수 #${esc(m.lostIssued.id)}번)</div><div>새 회원번호 <b>${esc(m.lostIssued.code)}</b> · 누적 배구공 200개 · Lv.2</div><div class="beagu-bw-issued-next">이 번호로 회원증에서 로그인하면 배구공 200개와 Lv.2 혜택을 바로 받을 수 있어요. ${MEMBER_NUMBER_REMINDER} 회원번호와 설문 학교·응답은 서로 연결되지 않아요.</div></div>`
      : '';
    // v2.02.33e(석담님 지시 #2608): 답을 기다리는 동안 말은 볼리 머리 아래 상태 요약이 하고,
    // 말풍선에는 글자 없이 점(…) 애니메이션만 띄운다(같은 말이 두 곳에 동시에 보이지 않게).
    const botText = m.pending && m.thinking
      ? '<span class="beagu-bw-typing" aria-hidden="true"><i></i><i></i><i></i></span><span class="beagu-bw-sr-only">볼리가 답변을 준비하고 있어요</span>'
      : (m.pending ? esc(m.text) : botTextHtml(m.text));
    return `<div class="beagu-bw-row-bot"><span class="beagu-bw-avatar" aria-hidden="true">${MASCOT_MINI}</span><div class="beagu-bw-bubble-col">${restoredTag}<div class="beagu-bw-msg bot${m.pending ? ' is-pending' : ''}${m.restored ? ' is-restored' : ''}"><div class="beagu-bw-bot-text">${botText}</div>${card}${lostIssued}${codeCard}${codeDone}${mineBlock}${links}</div>${chips}${feedbackHtml(m, i)}</div></div>`;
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
    const f = fields || {};
    const m = Object.assign({ role: 'bot', text: '' }, f);
    const skipMenu = f.noMenuLinks === true;
    delete m.noMenuLinks;
    // v2.02.45: 메뉴·화면을 설명하는 답이면 말풍선 아래에 메뉴 바로가기 칩을 함께 붙인다(이미 링크가 있으면 그대로 둔다).
    if (skipMenu !== true) attachMenuLinks(m);
    state.chat.push(m);
    return m;
  }
  function pushUser(text) { state.chat.push({ role: 'user', text }); }

  const QUICK_CHIPS = [
    { label: '🪪 회원번호 재발급', act: 'lost' },
    { label: '🔗 옛 초대링크로 찾기', act: 'legacy' },
    { label: '🔑 회원번호 찾기', act: 'code' },
    { label: '🛠️ 웹 불편·문의 남기기', act: 'issue' },
    { label: '📋 내 접수 상태', act: 'mine' }
  ];

  function startChat() {
    chatGen += 1;
    state.busy = false;
    state.issue = null;
    resetChatContextMemory();
    const chips = QUICK_CHIPS.slice();
    state.chat = [{ role: 'bot', text: dailyGreeting(), chips }];
    void loadWeatherBrief();
  }

  /* ---------- v2.02.28p 옛 초대링크 · 같은 기기 기록으로 회원번호 되찾기 ----------
   *  · v2.02.31d(2026-12-28) 잠금: 같은 기기(localStorage 'beagu-visitor-v1' UUID)와 그때
   *    동료에게 보냈던 옛 초대링크(주소 전체 · 8자리 short_code · 64hex · UUID)가 모두 있고
   *    서버에서 같은 사람으로 확인될 때만 복구한다.
   *  · 기기를 바꿨거나 기록이 지워졌으면 옛 회원번호는 되찾을 수 없고,
   *    설문에 참여한 학교·대략적인 시기로 새 회원번호를 재발급받는다.
   *  · 복구 과정에서 설문 학교명·시기·참여코드는 묻지 않는다. */
  function legacyVisitorId() {
    try {
      const v = String(localStorage.getItem('beagu-visitor-v1') || '').trim().toLowerCase();
      return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v) ? v : '';
    } catch (_) { return ''; }
  }
  // 입력 문장에서 옛 초대링크(URL·#CODE · ?ref=CODE · 64hex · UUID · 8자리 코드)만 뽑아낸다.
  function extractLegacyInvite(text) {
    const raw = String(text || '').trim().slice(0, 400);
    if (!raw) return '';
    let m = raw.match(/[?&](?:ref|invite)=([A-Za-z0-9_-]{8}|[a-fA-F0-9]{64})(?![A-Za-z0-9_-])/);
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
  const LEGACY_LINK_HINT = /baeguindex\.com|\/r\/#|\?ref=|초대\s*링크|초대\s*코드|초대링크/;
  function legacyInviteIntent(text) {
    const t = String(text || '');
    if (!t) return false;
    if (extractLegacyInvite(t) && (LEGACY_LINK_HINT.test(t) || /^[A-Za-z0-9_-]{8}$/.test(t.trim()) || /^[0-9a-fA-F-]{32,36}$/.test(t.trim()) || /^[a-fA-F0-9]{64}$/.test(t.trim()))) return true;
    return /옛\s*초대|초대\s*링크로|초대링크로/.test(t);
  }
  async function legacyRecoverRequest(payload) {
    try {
      const res = await fetch(LEVEL_API, { method: 'POST', cache: 'no-store', credentials: 'omit', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ action: 'legacy_recover' }, payload || {})) });
      const data = await res.json().catch(() => null);
      return { ok: res.ok, status: res.status, data: data || {} };
    } catch (_) { return { ok: false, status: 0, data: {} }; }
  }
  // 복구 성공: 새 세션을 저장하고 화면에 로그인 상태를 알긴다(다른 스크립트들이 듣는 이벤트).
  function storeRecoveredSession(data) {
    const token = typeof data.token === 'string' && /^[a-f0-9]{64}$/.test(data.token) ? data.token : '';
    const level = Number(data.level) || 0;
    if (!token) return false;
    try {
      if (level >= 1) { localStorage.setItem('beagu-level-session-v1', token); localStorage.removeItem('beagu-member-login-session-v2'); }
      else { localStorage.setItem('beagu-member-login-session-v2', token); localStorage.removeItem('beagu-level-session-v1'); }
    } catch (_) {}
    try {
      window.dispatchEvent(new Event('beagu:level-state-change'));
      window.dispatchEvent(new CustomEvent('beagu:participation-authenticated', { detail: { token, level, authKind: 'personal' } }));
    } catch (_) {}
    return true;
  }
  function recoveredBubble(data, mode) {
    const via = mode === 'device_link' ? '이 기기의 예전 기록과 옛 초대링크가 일치해서' : mode === 'device' ? '이 기기에 남아 있던 예전 기록으로' : '옛 초대링크로';
    return {
      text: via + ' 회원번호를 되찾았어요 ✅\n새 회원번호 ' + String(data.member_number || '') + ' · 경험치 ' + fmtNum(data.exp_points ?? 0) + ' EXP · 배구공 ' + fmtNum(data.total_points ?? 0) + '개 · Lv.' + (Number(data.level) || 0) + '\n이 번호로 바로 로그인됐어요. ' + MEMBER_NUMBER_REMINDER + (data.valid_referrals ? '\n예전 초대 실적 ' + data.valid_referrals + '명도 함께 챙겼어요.' : ''),
      chips: [{ label: '📋 내 접수 상태', act: 'mine' }, { label: '🪪 회원증에서 보기', act: 'open-card' }],
      recovered: data.member_number || '',
    };
  }
  async function recoverLegacyFrom(payload, botMsg, gen) {
    botMsg.pending = true; botMsg.text = '예전 기록을 찾고 있어요…';
    render();
    const res = await legacyRecoverRequest(payload);
    if (gen !== chatGen) return;
    botMsg.pending = false;
    if (res.ok && res.data && res.data.ok === true && res.data.member_number) {
      storeRecoveredSession(res.data);
      Object.assign(botMsg, { text: '', chips: [] }, recoveredBubble(res.data, res.data.mode));
      queuePointsSync(false);
      return;
    }
    const err = String(res.data && res.data.error || '');
    botMsg.text = err === 'REF_NOT_FOUND' ? '그 링크로는 예전 기록을 찾지 못했어요. 옛 초대링크가 맞는지, 이 기기가 그때 쓰던 기기인지 확인해 주세요. 기기를 바꾸셨거나 기록을 지우셨다면 「🪪 회원번호 재발급」으로 설문에 참여한 학교와 시기를 알려 주세요.'
      : err === 'REF_REQUIRED' ? '옛 회원번호를 되찾으려면 옛 초대링크와 이 기기에 남아 있던 예전 참여 기록이 모두 있어야 해요. 기기를 바꾸셨다면 「🪪 회원번호 재발급」으로 새 회원번호를 발급받아 주세요.'
      : err === 'RATE_LIMITED' ? '잠시 요청이 많아요. 조금 뒤에 다시 시도해 주세요.'
      : res.status === 0 ? '연결이 잠시 끊겼어요. 잠시 후 다시 시도해 주세요.'
      : '지금은 예전 기록을 확인할 수 없어요. 잠시 후 다시 시도해 주세요.';
    botMsg.chips = [{ label: '🔗 옛 초대링크로 찾기', act: 'legacy' }, { label: '🪪 회원번호 재발급', act: 'lost' }];
  }

  /* ---------- v2.02.28p 말풍선 웹 불편 접수 — 볼리가 말풍선으로 묻고 말풍선으로 답한다 ----------
   *  · 기능(beagu-web-feedback-v1 submit · kind web_issue · 유형 선택 · 완료 안내)은 그대로 유지한다.
   *  · 입력 폼(긴 textarea) 대신 대화 말풍선 칩과 입력창으로 주고받는다. */
  const ISSUE_TYPE_CHIPS = ['회원증이 안 보여요', '적립코드 등록이 안 돼요', '버튼이 안 눌러져요', '화면이 잘려 보여요', '글자가 깨져 보여요'];
  function openIssueFlow(prefillBody) {
    const body0 = String(prefillBody || '').trim();
    if (body0) {
      state.issue = { step: 'detail', body: body0.slice(0, 900), detail: '', busy: false };
      return pushBot({
        text: '말풍선으로 받았어요. 「' + body0.slice(0, 160) + '」\n더 알려 주실 내용이 있으면 입력창에 적어 주세요. 바로 접수해도 돼요.',
        chips: [{ label: '이대로 접수하기', act: 'issue-submit' }, { label: '취소', act: 'issue-cancel' }],
        noMenuLinks: true
      });
    }
    state.issue = { step: 'describe', body: '', detail: '', busy: false };
    return pushBot({
      text: '불편했던 점을 말풍선으로 알려 주세요. 아래 말풍선을 고르거나, 입력창에 직접 적어도 돼요.',
      chips: ISSUE_TYPE_CHIPS.map((t) => ({ label: t, act: 'issue-pick', text: t })).concat([{ label: '✖ 취소', act: 'issue-cancel' }]),
      noMenuLinks: true
    });
  }
  function issueSetBody(text) {
    const body0 = String(text || '').trim().slice(0, 900);
    if (!body0) return;
    state.issue = { step: 'detail', body: body0, detail: '', busy: false };
    pushBot({
      text: '고마워요. 더 알려 주실 내용이 있으면 입력창에 적어 주세요. (예: 어느 화면에서 · 어떤 버튼을 눌렀을 때)\n지금 화면: ' + pageLabel(),
      chips: [{ label: '이대로 접수하기', act: 'issue-submit' }, { label: '취소', act: 'issue-cancel' }],
      noMenuLinks: true
    });
  }
  function issueAddDetail(text) {
    if (!state.issue) return;
    state.issue.step = 'confirm';
    state.issue.detail = String(text || '').trim().slice(0, 400);
    pushBot({
      text: '이렇게 접수할게요.\n· ' + state.issue.body.slice(0, 300) + (state.issue.detail ? '\n· ' + state.issue.detail : '') + '\n· 화면: ' + pageLabel(),
      chips: [{ label: '접수하기', act: 'issue-submit' }, { label: '취소', act: 'issue-cancel' }],
      noMenuLinks: true
    });
  }
  async function submitIssueFlow() {
    if (!state.issue || state.issue.busy) return;
    const bodyText = [state.issue.body, state.issue.detail].filter(Boolean).join('\n').slice(0, 1000);
    if (bodyText.trim().length < 2) {
      pushBot({ text: '어떤 점이 불편했는지 두 글자 이상 알려 주세요.', chips: ISSUE_TYPE_CHIPS.slice(0, 3).map((t) => ({ label: t, act: 'issue-pick', text: t })) });
      state.issue.step = 'describe'; state.issue.body = '';
      render();
      return;
    }
    state.issue.busy = true;
    const gen = chatGen;
    const botMsg = pushBot({ text: '접수하고 있어요…', pending: true });
    render();
    try {
      const res = await api({ action: 'submit', device_id: deviceId(), kind: 'web_issue', page: pageLabel().slice(0, 200), body: bodyText });
      if (gen !== chatGen) return;
      botMsg.pending = false;
      if (res.ok && res.data && res.data.ok !== false) {
        state.issue = null;
        botMsg.text = '접수됐어요 ✅ 웹 불편 #' + res.data.id + '번으로 받았어요. 확인해서 고치면 「📋 내 접수 상태」에서 알려 드릴게요.';
        botMsg.chips = [{ label: '📋 내 접수 상태', act: 'mine' }];
        void loadStatus();
      } else {
        if (state.issue) state.issue.busy = false;
        const err = String(res.data && res.data.error || '');
        botMsg.text = err === 'RATE_LIMITED' ? rateLimitNotice(res) : (res.status === 503 || !res.status ? '지금은 접수할 수 없어요. 잠시 후 다시 시도해 주세요.' : '접수하지 못했어요. 입력한 내용을 확인하고 다시 시도해 주세요.');
        botMsg.chips = [{ label: '다시 접수하기', act: 'issue-submit' }];
      }
    } catch (_) {
      if (gen !== chatGen) return;
      if (state.issue) state.issue.busy = false;
      botMsg.pending = false;
      botMsg.text = '연결이 잠시 끊겼어요. 잠시 후 다시 시도해 주세요.';
      botMsg.chips = [{ label: '다시 접수하기', act: 'issue-submit' }];
    }
    if (state.open) render();
  }

  /* ---------- 대화 동작 ---------- */
  /* v2.02.37f 로컬 배치 43차(2026-12-30): 참여 시기가 '2학기'·'3월'처럼 넓을 때 참여 주차를 폼에서 한 번 더 묻는다.
   *  · lostDateNeedsWeek — 구체적인 날짜·주차·초/중/말·모름 표현이 없으면 true(질문 필요).
   *  · lostWeekCombine — 원래 시기와 답한 주차를 합쳐 date_text(60자 제한, beagu-web-feedback-v1)로 보낸다. */
  function lostDateNeedsWeek(text) {
    const t = String(text || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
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
    const base = String(date || '').trim();
    const w = String(week || '').trim().slice(0, 24);
    if (!w) return base.slice(0, 60);
    const suffix = ' ' + w;
    const room = Math.max(0, 60 - suffix.length);
    return ((base.length > room ? base.slice(0, room).trim() : base) + suffix).trim();
  }

  function openLostFlow(prefillSchool, prefillDate) {
    const m = pushBot({
      text: '회원번호가 기억나지 않으시군요. 설문에 참여한 학교와 대략적인 시기를 알려 주시면 확인해서 새 Lv.2 회원번호를 발급해 드려요. 같은 기기에서 예전에 동료에게 보냈던 초대링크가 기억난다면, 이 기기에 남은 예전 기록과 링크가 일치할 때만 그 링크로 기존 회원번호를 되찾을 수도 있어요.',
      chips: [{ label: '🔗 옛 초대링크로 찾기', act: 'legacy' }],
      // v2.02.32: 「회원번호 찾기」 창(③ 참여 학교·시기)에서 넘어오면 학교·시기를 미리 채운다.
      card: { type: 'lost', school: prefillSchool || '', date: prefillDate || '', weekAsk: false, week: '', status: '', error: false, busy: false, done: false }
    });
    return m;
  }
  function openLegacyFlow(prefillRef) {
    const hasDevice = legacyVisitorId() !== '';
    const m = pushBot({
      text: hasDevice
        ? '같은 기기에 남아 있는 예전 참여 기록과 그때 동료에게 보냈던 옛 초대링크가 모두 일치할 때만 기존 회원번호를 되찾아 드려요. 링크 주소 전체를 그대로 붙여 넣어도 되고, 8자리 코드만 적어도 돼요.'
        : '이 기기에는 예전 참여 기록이 남아 있지 않아 예전 회원번호를 되찾을 수 없어요. 설문에 참여한 학교와 대략적인 시기를 알려 주시면 새 회원번호를 발급해 드려요.',
      chips: [{ label: '🪪 회원번호 재발급', act: 'lost' }],
      card: { type: 'legacy', ref: prefillRef || '', status: '', error: false, busy: false, done: false }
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
      // v2.02.28p 말풍선 웹 불편 접수: 진행 중이면 다음 말풍선을 본문·덧붙이기로 받는다.
      if (state.issue && (state.issue.step === 'describe' || state.issue.step === 'detail')) {
        if (state.issue.step === 'describe') issueSetBody(text);
        else issueAddDetail(text);
        render();
        return;
      }
      // v2.02.28p 옛 초대링크 URL·8자리 코드를 채팅 입력창에 그대로 붙여 넣으면 즉시 복구한다.
      if (kind === 'legacy_invite') {
        const ref = extractLegacyInvite(text);
        const visitor = legacyVisitorId();
        const botMsg = pushBot({ text: '예전 기록을 찾고 있어요…', pending: true });
        render();
        await recoverLegacyFrom({ ref, ...(visitor ? { visitor_id: visitor } : {}) }, botMsg, gen);
        render();
        return;
      }
      // v2.02.19: 「배구토스게임」「게임하고 싶어」 등 직접 게임 요청 — Edge(ask)·일일 한도 차감 없이
      // 하나뿐인 볼리 토스 게임 창을 바로 띄운다(이미 열린 게임이 있으면 그 게임을 이어 간다).
      if (tossGameIntentText(text)) {
        pushBot({ text: '좋아요! 볼리와 배구 토스 게임하면서 기다려요. 🏐 떨어지는 볼리를 쳐서 띄우고, 하단 채팅창에 닿으면 져요. 끝내고 싶을 때는 「종료하기」를 누르면 돼요.' });
        render();
        widgetTossOpen({ mode: 'manual', label: '끝내려면 오른쪽 위 「종료하기」를 눌러요' });
      } else if (kind === 'legacy') {
        openLegacyFlow(extractLegacyInvite(text));
        render();
      } else if (kind === 'member_find') {
        openMemberFindGuide();
        render();
        openMemberFinderWindow('code');
      } else if (kind === 'member_lost') {
        openLostFlow('');
        render();
      } else if (kind === 'web_issue') {
        // v2.02.25: 문장에 본문이 있으면 그 본문을, 없으면(「방금은 불편접수였어」·「불편접수야」) 직전 내 발화를 채운다.
        openIssueFlow(issueBodyFromText(text) || previousUserText());
        render();
      } else {
        const botMsg = pushBot({ text: '볼리가 생각하는 중이에요…', pending: true, thinking: true });
        render();
        widgetTossOpen({ mode: 'wait', label: '볼리가 생각하는 동안 볼리가 떨어지지 않게 토스해주세요' });
        startWidgetThinking();
        try {
          await askBolly(text, botMsg, gen);
        } finally {
          stopWidgetThinking();
        }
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
  // v2.02.33b(로컬 배치 33차) 같은 대화방 대화 문맥 — 최근 6턴(history)과 직전 확정 학교(last_school_*)를 ask 요청에 함께 보낸다.
  //  닫기·새 대화(close/startChat) 때 비우고, 창을 닫으면 메모리와 함께 사라진다.
  let chatTurnHistory = [];
  let lastResolvedSchool = null;
  const CHAT_HISTORY_MAX_TURNS = 6;
  const CHAT_HISTORY_TEXT_MAX = 360;
  function resetChatContextMemory() { chatTurnHistory = []; lastResolvedSchool = null; }
  function pushChatTurn(role, text) {
    const clean = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, CHAT_HISTORY_TEXT_MAX);
    if (!clean) return;
    chatTurnHistory.push({ role: role === 'assistant' ? 'assistant' : 'user', text: clean });
    if (chatTurnHistory.length > CHAT_HISTORY_MAX_TURNS) chatTurnHistory = chatTurnHistory.slice(-CHAT_HISTORY_MAX_TURNS);
  }
  function resolvedSchoolFromPayload(data) {
    if (!data || typeof data !== 'object') return null;
    const id = typeof data.resolved_school_id === 'string' ? data.resolved_school_id
      : (typeof data.school_id === 'string' ? data.school_id : '');
    const name = typeof data.resolved_school_name === 'string' ? data.resolved_school_name
      : (typeof data.school_name === 'string' ? data.school_name : '');
    const sido = typeof data.resolved_sido === 'string' ? data.resolved_sido
      : (typeof data.sido === 'string' ? data.sido : (typeof data.region === 'string' ? data.region : ''));
    if (!/^[A-Z0-9]{7}$/.test(id) || !name.trim()) return null;
    return { id, name: name.trim().slice(0, 80), sido: String(sido || '').trim().slice(0, 40) };
  }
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
      // v2.02.33b 같은 대화방 최근 4~6턴(history)과 직전 확정 학교(last_school_*)를 함께 보낸다 — 길이 제한으로 토큰 비대화 방지.
      if (chatTurnHistory.length) payload.history = chatTurnHistory.slice(-CHAT_HISTORY_MAX_TURNS).map((turn) => ({ role: turn.role, text: turn.text.slice(0, CHAT_HISTORY_TEXT_MAX) }));
      if (lastResolvedSchool) {
        payload.last_school_id = lastResolvedSchool.id;
        payload.last_school_name = lastResolvedSchool.name;
        if (lastResolvedSchool.sido) payload.last_sido = lastResolvedSchool.sido;
      }
      // v2.02.28p: 회원번호로 로그인한 개인 회원의 질문은 대화 기록에 저장한다(다음에 위젯을 열면 이전 대화 복원).
      // 시험 질문(ai_test·owner)과 비회원은 저장하지 않는다.
      const historyMember = state.historyMember === true && !!token && !testSource;
      if (historyMember) {
        payload.save_history = true;
        if (state.threadId) payload.thread_id = state.threadId;
      }
      const res = await qaAskFetch(headers, payload);
      const data = await res.json().catch(() => null);
      // v2.02.21: 닫기·새 대화(세대 증가) 뒤 도착한 이전 질문의 응답은 버린다 — lastQuestion·대화에 남기지 않는다.
      if (gen !== chatGen) return;
      if (data && typeof data.thread_id === 'string' && /^[0-9a-f-]{36}$/i.test(data.thread_id)) state.threadId = data.thread_id;
      lastQuestion = question;
      // v2.02.33b 대화 문맥 기억 — 이번 질문·답변을 history에 쌓고, 응답이 확정한 학교를 저장한다.
      pushChatTurn('user', question);
      {
        const resolvedSchool = resolvedSchoolFromPayload(data);
        if (resolvedSchool) lastResolvedSchool = resolvedSchool;
        const assistantText = data && typeof data === 'object' ? (data.message || data.answer || data.assistant_reply || '') : '';
        if (assistantText) pushChatTurn('assistant', assistantText);
      }
      botMsg.pending = false;
      if (!data) { botMsg.text = '답을 받지 못했어요. 잠시 후 다시 물어보거나 아래에서 직접 찾아보세요.'; botMsg.links = QA_FAILURE_LINKS; }
      else if (res.status === 429 || data.status === 'limit_exceeded' || data.status === 'burst_limited') { botMsg.text = data.message || '질문이 너무 빠르거나 오늘 한도를 모두 사용했어요. 잠시 뒤에 다시 물어봐 주세요.'; botMsg.links = QA_FAILURE_LINKS; }
      else if (res.status === 403 && data.error === 'level_required') { botMsg.text = data.message || '이 정보는 더 높은 레벨에서 열려요.'; attachMenuLinks(botMsg); }
      else {
        botMsg.text = String(data.message || data.answer || data.assistant_reply || '').trim() || '지금은 답을 찾지 못했어요. 질문을 조금 바꿔 다시 물어보거나 아래에서 직접 찾아보세요.';
        botMsg.chips = Array.isArray(data.follow_ups) ? data.follow_ups.filter((f) => f && typeof f.question === 'string' && f.question && (f.label || f.question)).map((f) => ({ label: String(f.label || f.question), question: String(f.question) })).slice(0, 4) : [];
        botMsg.links = Array.isArray(data.answer_links) ? data.answer_links.filter((l) => l && typeof l.href === 'string' && typeof l.label === 'string').slice(0, 3) : [];
        // v2.02.22: 서버가 답을 만들지 못한 실패(provider_unavailable·빈 답)에는 공개 자료 대안 링크를 함께 붙인다.
        if (!botMsg.links.length && (data.status === 'provider_unavailable' || data.status === 'error' || !String(data.message || data.answer || data.assistant_reply || '').trim())) botMsg.links = QA_FAILURE_LINKS;
        // v2.02.45: 서버가 링크를 주지 않은 안내 답이면 본문이 설명하는 메뉴의 바로가기 칩을 붙인다(이미 링크가 있으면 그대로).
        attachMenuLinks(botMsg);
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
      // v2.02.37f(로컬 배치 43차): '2학기'·'3월'처럼 넓게 적었으면 제출을 한 번 멈추고 참여 주차를 묻는다(답은 date_text에 함께 저장).
      const needWeek = lostDateNeedsWeek(date);
      if (!needWeek) c.weekAsk = false;
      if (needWeek && !c.weekAsk) {
        c.weekAsk = true; c.error = false;
        c.status = '대략적인 참여 주차를 한 번만 더 여쭤볼게요.';
        render();
        try { const w = body.querySelector('[data-lost-week="' + index + '"]'); if (w && typeof w.focus === 'function') w.focus(); } catch (_) {}
        return;
      }
      let dateText = date;
      if (needWeek) {
        const week = String(c.week || '').trim();
        if (!week) { c.status = "대략적으로라도 참여한 주차를 적어 주시거나 '모름'을 눌러 주세요."; c.error = true; render(); return; }
        dateText = lostWeekCombine(date, week);
      }
      c.busy = true; c.error = false; c.status = '접수하고 있어요…';
      c.pendingId = null;
      // v2.02.19: 접수·확인을 기다리는 동안 하나뿐인 토스 게임 창을 쓴다. 결과가 와도 게임은 끊지 않는다.
      render();
      widgetTossOpen({ mode: 'lost', label: '설문 참여를 확인하고 있어요 — 끝내려면 「종료하기」' });
      try {
        const res = await api({ action: 'submit', device_id: deviceId(), kind: 'member_lost', page: pageLabel().slice(0, 200), school_text: school, date_text: dateText });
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
    if (c.type === 'legacy') {
      const ref = extractLegacyInvite(c.ref || '') || String(c.ref || '').trim();
      const visitor = legacyVisitorId();
      if (!visitor) { c.status = '이 기기에는 예전 참여 기록이 남아 있지 않아 예전 회원번호를 되찾을 수 없어요. 「🪪 회원번호 재발급」으로 설문에 참여한 학교와 시기를 알려 주시면 새 회원번호를 발급해 드려요.'; c.error = true; render(); return; }
      if (!ref) { c.status = '옛 초대링크 주소나 8자리 코드를 알려 주세요. (예: https://baeguindex.com/r/#AbCd1234)'; c.error = true; render(); return; }
      c.busy = true; c.error = false; c.status = '예전 기록을 찾고 있어요…'; render();
      const res = await legacyRecoverRequest({ ref, visitor_id: visitor });
      if (gen !== chatGen) return;
      c.busy = false;
      if (res.ok && res.data && res.data.ok === true && res.data.member_number) {
        storeRecoveredSession(res.data);
        c.done = true;
        Object.assign(m, { text: '', chips: [] }, recoveredBubble(res.data, res.data.mode));
        queuePointsSync(false);
        render();
        return;
      }
      const err = String(res.data && res.data.error || '');
      c.error = true;
      c.status = err === 'REF_NOT_FOUND' ? '그 링크로는 예전 기록을 찾지 못했어요. 옛 초대링크가 맞는지, 이 기기가 그때 쓰던 기기인지 확인해 주세요. 기기를 바꾸셨다면 「🪪 회원번호 재발급」으로 새 회원번호를 발급받아 주세요.'
        : err === 'REF_REQUIRED' ? '옛 초대링크와 이 기기에 남아 있던 예전 참여 기록이 모두 있어야 되찾을 수 있어요. 기기를 바꾸셨다면 「🪪 회원번호 재발급」을 골라 주세요.'
        : err === 'RATE_LIMITED' ? '잠시 요청이 많아요. 조금 뒤에 다시 시도해 주세요.'
        : res.status === 0 ? '연결이 잠시 끊겼어요. 잠시 후 다시 시도해 주세요.'
        : '지금은 예전 기록을 확인할 수 없어요. 잠시 후 다시 시도해 주세요.';
      render();
      return;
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
      msg.text = '확인됐어요! 회원번호는 ' + result.personalCode + '예요. 이 번호로 로그인하고 회원증도 확인하니 꼭 적어 두세요. ' + MEMBER_NUMBER_REMINDER;
      msg.chips = []; msg.links = [];
    } else {
      msg.codeStatus = result.message || '확인하지 못했어요.';
      msg.codeError = true;
    }
    if (state.open) { render(); }
  }

  /* ---------- v2.02.32b(석담님 steer 2026-12-28 IMG_7756) 「회원번호 찾기」 3갈래 안내 + 전용 창 ----------
   *  석담님 지적: 「회원번호 찾기」를 눌렀을 때 「예전 참여코드나 적립코드를 알고 계시면…」 카드만 뜨는 건 틀렸다 —
   *  초대링크가 아니면 예전 번호를 찾아 주는 게 아니라 새로 발급하는 것이다. 그래서 세 길을 정확히 가른다.
   *   ① 적립코드(2로 시작) → 적립코드로 확인·로그인(전용 창 ① 탭)
   *   ② 옛 초대링크 + 같은 기기·브라우저 → 기존 회원번호 찾기(전용 창 ② 탭, 이 조건에서만 가능)
   *   ③ 참여 학교·시기 → 확인 후 새 Lv.2 회원번호 발급(전용 창 ③ 탭 · 볼리 재발급 카드) */
  let memberFinderPromise = null;
  function ensureMemberFinderScript() {
    if (window.BeaguMemberFinder && typeof window.BeaguMemberFinder.open === 'function') return Promise.resolve(true);
    if (!memberFinderPromise) {
      memberFinderPromise = new Promise((resolve) => {
        try {
          const s = document.createElement('script');
          s.src = FINDER_JS_SRC;
          s.async = true;
          s.setAttribute('data-beagu-member-finder', '1');
          s.onload = () => resolve(!!(window.BeaguMemberFinder && typeof window.BeaguMemberFinder.open === 'function'));
          s.onerror = () => { memberFinderPromise = null; resolve(false); };
          document.head.appendChild(s);
        } catch (_) { memberFinderPromise = null; resolve(false); }
      });
    }
    return memberFinderPromise;
  }
  function openMemberFinderWindow(tab) {
    const name = tab === 'school' || tab === 'legacy' ? tab : 'code';
    const openNow = () => { try { if (window.BeaguMemberFinder) window.BeaguMemberFinder.open(name); } catch (_) {} };
    if (window.BeaguMemberFinder && typeof window.BeaguMemberFinder.open === 'function') { openNow(); return; }
    ensureMemberFinderScript().then((ok) => { if (ok) openNow(); });
  }
  function openMemberFindGuide() {
    return pushBot({
      text: '회원번호를 찾는 방법은 세 가지예요.\n' +
        '① 적립코드(2로 시작하는 번호)를 알고 있다면 → 적립코드로 바로 로그인하고 내 회원번호를 확인해요.\n' +
        '② 예전 회원번호를 되찾는다면 → 그때 보낸 옛 초대링크를 같은 기기·브라우저에서 입력할 때만 기존 번호를 찾을 수 있어요.\n' +
        '③ 번호를 기억하지 못해 새로 받는다면 → 설문에 참여한 학교·시기를 확인한 뒤 새 Lv.2 회원번호를 발급해 드려요.',
      chips: [
        { label: '① 🔑 적립코드로 로그인', act: 'find-code' },
        { label: '② 🔗 옛 초대링크로 기존 번호 찾기', act: 'find-legacy' },
        { label: '③ 🪪 참여 학교·시기로 새 발급', act: 'find-school' }
      ]
    });
  }

  /* ---------- 빠른 선택 동작 ---------- */
  async function runQuick(act, extraText) {
    if (state.busy) return;
    if (act === 'lost') { pushUser('회원번호 재발급'); openLostFlow(''); render(); return; }
    if (act === 'legacy') { pushUser('옛 초대링크로 찾기'); openLegacyFlow(''); render(); return; }
    if (act === 'code') {
      pushUser('회원번호 찾기');
      openMemberFindGuide();
      render();
      openMemberFinderWindow('code');
      return;
    }
    if (act === 'find-code') { openMemberFinderWindow('code'); return; }
    if (act === 'find-legacy') { openMemberFinderWindow('legacy'); return; }
    if (act === 'find-school') { pushUser('참여 학교·시기로 새 회원번호 발급'); openLostFlow(''); render(); return; }
    if (act === 'issue') { pushUser('웹 불편 접수'); openIssueFlow(''); render(); return; }
    if (act === 'issue-pick') { pushUser(String(extraText || '')); issueSetBody(extraText); render(); return; }
    if (act === 'issue-submit') { await submitIssueFlow(); return; }
    if (act === 'issue-cancel') { state.issue = null; pushUser('취소'); pushBot({ text: '접수를 취소했어요. 다른 불편이 있으면 다시 말해 주세요.', chips: [{ label: '🛠️ 웹 불편·문의 남기기', act: 'issue' }] }); render(); return; }
    if (act === 'open-card') { try { location.href = 'member-card.html'; } catch (_) {} return; }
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

  // v2.02.32: 「회원번호 찾기」 창의 ③ 참여 학교·시기에서 볼리 대화창으로 바로 연결된다.
  window.addEventListener('beagu:bolly-open-lost', (event) => {
    const d = (event && event.detail) || {};
    if (!state.open) open();
    if (!state.open) return;
    pushUser('회원번호 재발급');
    openLostFlow(String(d.school || '').slice(0, 80), String(d.date || '').slice(0, 60));
    render();
  });

  function askFromComposer() {
    const text = askInput.value.trim();
    if (!text) { askInput.focus(); return; }
    askInput.value = '';
    state.askText = '';
    writeDraft('');
    void sendUserText(text);
  }

  body.addEventListener('click', (event) => {
    // v2.02.33e(석담님 지시 #2608): 토스 게임이 도는 동안 추천·후속 질문 칩은 잠근다.
    if (widgetTossActive() && event.target.closest('.beagu-bw-chip')) return;
    const codeSubmit = event.target.closest('[data-code-submit]');
    if (codeSubmit) {
      const idx = Number(codeSubmit.dataset.codeSubmit);
      const inp = body.querySelector('[data-code-input="' + idx + '"]');
      void submitCodeForMessage(idx, inp ? inp.value : (state.chat[idx] && state.chat[idx].codeDraft) || '');
      return;
    }
    const weekUnknown = event.target.closest('[data-lost-week-unknown]');
    if (weekUnknown) {
      const wi = Number(weekUnknown.dataset.lostWeekUnknown);
      const wm = state.chat[wi];
      if (wm && wm.card) { wm.card.week = '모름'; void submitCard(wi); }
      return;
    }
    const cardSubmit = event.target.closest('[data-card-submit]');
    if (cardSubmit) { void submitCard(Number(cardSubmit.dataset.cardSubmit)); return; }
    const quick = event.target.closest('[data-quick]');
    if (quick) { void runQuick(quick.dataset.quick, quick.dataset.quickText || ''); return; }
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
    else if (t.dataset.lostWeek !== undefined) { const m = state.chat[Number(t.dataset.lostWeek)]; if (m && m.card) m.card.week = t.value; }
    else if (t.dataset.legacyRef !== undefined) { const m = state.chat[Number(t.dataset.legacyRef)]; if (m && m.card) m.card.ref = t.value; }
    else if (t.dataset.codeInput !== undefined) { const m = state.chat[Number(t.dataset.codeInput)]; if (m) m.codeDraft = t.value; }
  });
  body.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    // v2.02.21: 한글 IME 조합 중 Enter(isComposing·keyCode 229)는 입력 확정용이라 보내지 않는다.
    if (event.isComposing || event.keyCode === 229) return;
    const t = event.target;
    if (!t || !t.dataset) return;
    if (t.dataset.codeInput !== undefined) { event.preventDefault(); void submitCodeForMessage(Number(t.dataset.codeInput), t.value); }
    if (t.dataset.legacyRef !== undefined) { event.preventDefault(); void submitCard(Number(t.dataset.legacyRef)); }
    if (t.dataset.lostWeek !== undefined) { event.preventDefault(); void submitCard(Number(t.dataset.lostWeek)); }
  });
  askInput.addEventListener('input', () => { state.askText = askInput.value; writeDraft(askInput.value); });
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
    // v2.02.45b: 접혀 있어도 열기 요청이 오면 펼친 뒤 연다(사용자가 수동으로 펼친 것으로 본다).
    if (folded) unfoldWidget({ schedule: false });
    if (state.open) return;
    state.open = true;
    // v2.02.33d(#127): 닫아 두었던 입력 초안을 다시 열 때 그대로 복원한다.
    if (!askInput.value) askInput.value = readDraft();
    state.askText = askInput.value;
    root.classList.add('is-used');
    panel.hidden = false;
    fab.setAttribute('aria-expanded', 'true');
    if (bubble) { bubble.classList.remove('is-show'); bubble.hidden = true; }
    clearTimeout(bubbleTimer); clearTimeout(bubbleHideTimer);
    if (!state.chat.length) startChat();
    render();
    void loadStatus();
    void loadHistoryIntoChat(chatGen);
    queuePointsSync(false);
    try { askInput.focus({ preventScroll: true }); } catch (_) {}
  }
  function close() {
    if (!state.open) return;
    if (typeof closeDesign === 'function') closeDesign();
    stopWidgetThinking();
    state.open = false;
    panel.hidden = true;
    fab.setAttribute('aria-expanded', 'false');
    // 개인 기록을 남기지 않는다: 창을 닫으면 대화를 비운다(로그인 회원의 이전 대화는 서버에서 다시 불러온다).
    widgetTossRemove();
    chatGen += 1; // v2.02.21: 닫기 전에 보낸 요청의 늦은 응답이 새 대화에 섞이지 않게 세대를 올린다.
    state.chat = [];
    state.busy = false;
    state.issue = null;
    state.historyLoaded = false;
    state.threadId = '';
    state.historyMember = false;
    lastQuestion = '';
    resetChatContextMemory();
    // v2.02.33d(#127): 창을 닫아도 입력 초안은 지우지 않고 저장해 둔다(전송 완료 때만 비움).
    writeDraft(askInput.value || state.askText || '');
    state.askText = '';
    askInput.value = '';
    scheduleProactive(2500);
    try { fab.focus({ preventScroll: true }); } catch (_) {}
  }
  /* ---------- v2.02.30d(#53888) 볼리를 두 번 누르면 디자인이 펼쳐진다 ----------
   * 한 번 누르면 대화, 두 번 누르면 볼리 디자인 목록(적용 가능한 것만 「적용」, 아니면 스토어로).
   * 여러 번 누르는 것으로 토스 게임이 시작되던 동작은 없앤다(게임은 말로 요청할 때만). */
  const designEl = root.querySelector('#beaguBwDesign');
  const designList = root.querySelector('#beaguBwDesignList');
  const designNote = root.querySelector('#beaguBwDesignNote');
  const designClose = root.querySelector('#beaguBwDesignClose');
  const designComposer = root.querySelector('.beagu-bw-composer');
  const designState = { open: false, busy: false, items: null };
  function designSkins() {
    const mod = window.BeaguBollySkins;
    return mod && Array.isArray(mod.SKINS) ? mod.SKINS : [];
  }
  function renderDesign() {
    if (!designEl || !designList) return;
    const mod = window.BeaguBollySkins;
    const cur = mod && typeof mod.current === 'function' ? mod.current() : 'bolly_base';
    const owned = designState.items;
    designList.textContent = '';
    designSkins().forEach((s) => {
      const row = document.createElement('div');
      row.className = 'beagu-bw-design-item'; row.setAttribute('role', 'listitem');
      const face = document.createElement('span'); face.className = 'beagu-bw-design-face'; face.setAttribute('aria-hidden', 'true');
      try { face.innerHTML = mod.svgString(s.id, 'idle'); } catch (_) { face.textContent = '🏐'; }
      const copy = document.createElement('span'); copy.className = 'beagu-bw-design-copy';
      const nm = document.createElement('strong'); nm.textContent = s.name || '볼리';
      const sub = document.createElement('small');
      const isOwned = s.id === 'bolly_base' || !!(owned && owned.has(s.id));
      sub.textContent = s.id === cur ? '지금 적용 중' : (isOwned ? (s.tagline || '가진 디자인') : ((Number(s.price_points) || 0) + ' 🏐 · 배구공 상점'));
      copy.appendChild(nm); copy.appendChild(sub);
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'beagu-bw-design-apply';
      btn.textContent = s.id === cur ? '적용 중' : (isOwned ? '적용' : '배구공 상점');
      btn.disabled = s.id === cur || designState.busy;
      btn.addEventListener('click', () => {
        if (isOwned) void applyDesign(s.id);
        else { closeDesign(); try { window.location.href = 'store.html#bolly-design'; } catch (_) {} }
      });
      row.appendChild(face); row.appendChild(copy); row.appendChild(btn);
      designList.appendChild(row);
    });
  }
  async function applyDesign(id) {
    if (designState.busy) return;
    designState.busy = true;
    if (designNote) designNote.textContent = '디자인을 바꾸는 중이에요…';
    try {
      const res = await authApi({ action: 'store_equip_bolly', item_id: id === 'bolly_base' ? null : id });
      if (res.ok && res.data && res.data.ok !== false) {
        if (window.BeaguBollySkins && typeof window.BeaguBollySkins.setSkin === 'function') window.BeaguBollySkins.setSkin(id);
        if (designNote) designNote.textContent = '바꿨어요. 홈·대화·위젯 볼리가 함께 바뀌어요.';
      } else if (res.status === 401 || res.data && res.data.error === 'AUTH_REQUIRED') {
        if (designNote) designNote.textContent = '회원번호로 로그인하면 디자인을 바꿀 수 있어요.';
      } else {
        if (designNote) designNote.textContent = '이 디자인은 아직 적용할 수 없어요. 배구공 상점에서 먼저 준비해 주세요.';
      }
    } catch (_) { if (designNote) designNote.textContent = '디자인을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.'; }
    designState.busy = false;
    renderDesign();
  }
  async function openDesign() {
    if (!designEl) return;
    if (designState.open) return;            // 이미 펼쳐져 있으면 다시 부르지 않는다(연타 때 요청 폭주 방지)
    if (!state.open) open();
    designState.open = true;
    if (body) body.hidden = true;
    if (designComposer) designComposer.hidden = true;
    designEl.hidden = false;
    if (designNote) designNote.textContent = '';
    renderDesign();
    try {
      const res = await authApi({ action: 'store_summary' });
      const items = res.ok && res.data && Array.isArray(res.data.items) ? res.data.items : [];
      designState.items = new Set(items.filter((it) => it && it.owned && /^bolly_/.test(String(it.item_id || ''))).map((it) => String(it.item_id)));
      renderDesign();
    } catch (_) {}
  }
  function closeDesign() {
    if (!designEl || !designState.open) return;
    designState.open = false; designEl.hidden = true; if (body) body.hidden = false; if (designComposer) designComposer.hidden = false;
  }
  if (designClose) designClose.addEventListener('click', closeDesign);

  // v2.02.30d(#53888·#54133) 한 번 누르면 대화, 두 번 누르면 디자인 목록,
  // 5초쯤 연달아 누르면 화면 전체에 위젯 볼리가 날아다니는 배구 토스가 시작된다.
  const fabStreak = { start: 0, last: 0, count: 0 };
  const TOSS_STREAK_MS = 5000;
  const TOSS_STREAK_GAP = 900;
  fab.addEventListener('click', (event) => {
    const d = Number(event && event.detail) || 0;
    const now = Date.now();
    if (now - fabStreak.last > TOSS_STREAK_GAP) { fabStreak.start = now; fabStreak.count = 0; }
    fabStreak.last = now;
    fabStreak.count += 1;
    if (now - fabStreak.start >= TOSS_STREAK_MS && fabStreak.count >= 6) {
      fabStreak.start = 0; fabStreak.last = 0; fabStreak.count = 0;
      startFullscreenToss();
      return;
    }
    if (d >= 2) { void openDesign(); return; }       // 두 번 누르면 디자인
    if (fabStreak.count >= 3) return;                   // 연타 중에는 열고 닫기를 반복하지 않고 세기만 한다
    if (state.open) { if (designState.open) closeDesign(); else close(); }
    else open();
  });
  closeBtn.addEventListener('click', close);
  if (bubbleText) bubbleText.addEventListener('click', () => { if (!state.open) open(); });
  if (foldBtn) foldBtn.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    foldWidget();
  });
  if (edgeTab) edgeTab.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    unfoldWidget();
    try { if (fab) fab.focus({ preventScroll: true }); } catch (_) {}
  });
  if (quietToggle) quietToggle.addEventListener('click', () => setQuiet(!quiet));
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !state.open) return;
    const finder = typeof document.getElementById === 'function' ? document.getElementById('beaguMemberFinder') : null;
    if (finder && !finder.hidden) return; // v2.02.32b: 「회원번호 찾기」 창이 열려 있으면 그 창만 닫는다
    close();
  });
  document.addEventListener('click', (event) => {
    if (!state.open) return;
    // v2.02.32b: 「회원번호 찾기」 전용 창(#beaguMemberFinder) 안의 클릭은 위젯 바깥 클릭으로 치지 않는다
    const finder = typeof document.getElementById === 'function' ? document.getElementById('beaguMemberFinder') : null;
    if (finder && finder.contains(event.target)) return;
    const p = typeof event.composedPath === 'function' ? event.composedPath() : [];
    if (root.contains(event.target) || p.includes(root)) return;
    close();
  });

  /* ---------- v2.02.28p 회원 이전 대화 자동 불러오기 ----------
   *  로그인 세션(회원번호)이 있으면 위젯을 열 때 beagu-level-api history 로
   *  본인의 최근 대화(질문·볼리 답변·링크 칩)를 불러와 대화창에 이어 보여 준다.
   *  비회원은 개인 기록을 저장하지 않고 닫으면 비운다. */
  async function loadHistoryIntoChat(gen) {
    const token = qaSessionToken();
    if (!token || state.historyLoaded) return;
    try {
      const res = await fetch(LEVEL_API, { method: 'POST', cache: 'no-store', credentials: 'omit', headers: { 'Content-Type': 'application/json', 'X-Beagu-Session': token }, body: JSON.stringify({ action: 'history' }) });
      if (!res.ok) return;
      const d = await res.json().catch(() => null);
      if (gen !== chatGen || !d || d.ok !== true) return;
      state.historyLoaded = true;
      state.historyMember = d.member === true;
      state.threadId = typeof d.thread_id === 'string' ? d.thread_id : '';
      const items = Array.isArray(d.items) ? d.items.slice(-12) : [];
      const restored = items.map((it) => {
        if (!(it && it.role === 'user')) {
          const bm = { role: 'bot', text: String((it && it.text) || ''), restored: true, at: it && it.at, links: Array.isArray(it && it.links) ? it.links : [], chips: Array.isArray(it && it.chips) ? it.chips.map((c) => ({ label: String(c.label || c.question), question: String(c.question || c.label) })) : [] };
          attachMenuLinks(bm);
          return bm;
        }
        return { role: 'user', text: String(it.text || ''), restored: true, at: it.at };
      }).filter((m) => m.text);
      if (!restored.length) return;
      const restoredIntro = { role: 'bot', text: '이전에 나눈 대화를 불러왔어요. 이어서 물어보셔도 돼요.' };
      const restoredOutro = { role: 'bot', text: '이어서 궁금한 점을 물어보세요!', chips: QUICK_CHIPS.slice() };
      // v2.02.45: 창을 연 직후(HUD 클릭 설명 등) 이미 새 말풍선이 붙었으면 그것을 지우지 않고 이전 대화 뒤에 이어 붙인다(방금 설명이 맨 아래에 남는다).
      if (state.chat.length > 1) state.chat = [restoredIntro, ...restored, restoredOutro, ...state.chat.slice(1)];
      else state.chat = [restoredIntro, ...restored, restoredOutro];
      if (state.open) render();
    } catch (_) {}
  }

  /* ---------- v2.02.28p 체류 배구공 잡기 (위젯이 있는 모든 페이지 공통) ----------
   *  · 페이지에 10분(600초) 이상 머무르면 그 뒤 5분(300초)마다 배구공이 한 번씩
   *    상자(카드·패널) 경계를 따라 위에서 아래로 굴러간다.
   *  · 클릭·터치로 잡으면 beagu-level-api stay_ball_award → 배구공 +1(EXP 0) · 비서 볼리 말풍선에 +1 🏐.
   *  · 비회원은 로그인 안내만. 서버가 최소 4분 30초 간격·하루 12개를 확인한다.
   *  · 시험 훅: window.__beaguStayBallTest.spawn() 으로 기다리지 않고 바로 띄운다. */
  const STAY_FIRST_MS = 600 * 1000;
  const STAY_EVERY_MS = 300 * 1000;
  let stayBallEl = null, stayRaf = 0, stayCatchBusy = false, staySpawns = 0, stayAccum = 0, staySince = Date.now(), stayTickTimer = 0;
  function stayDwellMs() { return stayAccum + (document.hidden ? 0 : Date.now() - staySince); }
  function stayTrackRect() {
    const vw = window.innerWidth || 0, vh = window.innerHeight || 0;
    const selectors = ['main section', 'main article', 'main .beagu-mc-card', 'main table', 'main form', 'main > div', 'main'];
    for (const sel of selectors) {
      let best = null, bestArea = 0;
      for (const el of document.querySelectorAll(sel)) {
        const r = el.getBoundingClientRect();
        if (r.width < 220 || r.height < 120) continue;
        if (r.bottom <= 4 || r.top >= vh - 4) continue;
        const area = Math.min(r.width, vw) * Math.min(r.height, vh);
        if (area > bestArea) { bestArea = area; best = r; }
      }
      if (best) return { left: Math.max(8, best.left), top: Math.max(8, best.top), right: Math.min(vw - 8, best.right), bottom: Math.min(vh - 8, best.bottom) };
    }
    return { left: 16, top: 80, right: Math.max(240, vw - 16), bottom: Math.max(220, vh - 90) };
  }
  function removeStayBall() {
    if (stayRaf) { try { cancelAnimationFrame(stayRaf); } catch (_) {} stayRaf = 0; }
    if (stayBallEl) { try { stayBallEl.remove(); } catch (_) {} stayBallEl = null; }
  }
  function spawnStayBall(opts) {
    if (stayBallEl) return stayBallEl;
    void opts;
    const r = stayTrackRect();
    const w = Math.max(120, r.right - r.left), h = Math.max(80, r.bottom - r.top), P = 2 * (w + h);
    const ball = document.createElement('button');
    ball.type = 'button';
    ball.className = 'beagu-sb-ball';
    ball.setAttribute('aria-label', '체류 배구공 잡기 — 누르면 배구공 +1');
    ball.setAttribute('title', '체류 배구공 잡기 🏐');
    ball.dataset.track = [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)].join(',');
    ball.innerHTML = '<span aria-hidden="true">🏐</span>';
    const size = 34;
    const place = (s, rot) => {
      let x, y;
      if (s <= w) { x = r.left + s; y = r.top; }
      else if (s <= w + h) { x = r.right; y = r.top + (s - w); }
      else if (s <= 2 * w + h) { x = r.right - (s - w - h); y = r.bottom; }
      else { x = r.left; y = r.bottom - (s - (2 * w + h)); }
      ball.style.transform = 'translate(' + Math.round(x - size / 2) + 'px,' + Math.round(y - size / 2) + 'px) rotate(' + Math.round(rot) + 'deg)';
    };
    place(0, 0);
    document.body.appendChild(ball);
    stayBallEl = ball;
    const speed = 150;
    const startedAt = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
    const maxMs = 20000;
    const frame = (now) => {
      if (stayBallEl !== ball) return;
      const t = Math.max(0, now - startedAt) / 1000;
      if (t * 1000 > maxMs) { removeStayBall(); return; }
      const s = (speed * t) % P;
      place(s, speed * t * 1.8);
      stayRaf = requestAnimationFrame(frame);
    };
    try { stayRaf = requestAnimationFrame(frame); } catch (_) {}
    ball.addEventListener('click', (event) => { event.preventDefault(); event.stopPropagation(); void catchStayBall(ball); });
    return ball;
  }
  async function catchStayBall(ball) {
    if (stayCatchBusy || !ball || stayBallEl !== ball) return;
    const token = qaSessionToken();
    if (!token) {
      removeStayBall();
      announceNote('회원번호로 로그인하면 체류 배구공을 모을 수 있어요 🏐 (회원증에서 로그인)');
      return;
    }
    stayCatchBusy = true;
    let roundId = '';
    try {
      roundId = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
        ? crypto.randomUUID().toLowerCase()
        : ('stay-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12)).toLowerCase();
    } catch (_) { roundId = 'stay-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12); }
    try {
      const res = await fetch(LEVEL_API, { method: 'POST', cache: 'no-store', credentials: 'omit', headers: { 'Content-Type': 'application/json', 'X-Beagu-Session': token }, body: JSON.stringify({ action: 'stay_ball_award', round_id: roundId }) });
      const d = await res.json().catch(() => null);
      if (res.ok && d && d.ok !== false && d.awarded === true) {
        ball.classList.add('is-caught');
        setTimeout(() => { if (stayBallEl === ball) removeStayBall(); }, 240);
        announceGain({ balls: 1, exp: 0 });
        if (typeof d.total_points === 'number') { points.balls = d.total_points; points.token = token; points.loaded = true; renderHud(); }
      } else if (res.ok && d && d.ok !== false && d.awarded === false) {
        removeStayBall();
        announceNote(d.outcome === 'daily_limit_reached' ? '오늘은 체류 배구공을 다 모았어요 (하루 ' + (Number(d.daily_limit) || 12) + '개)'
          : d.outcome === 'too_soon' ? '배구공이 아직 준비 중이에요. 잠시 뒤에 다시 만나요!'
          : '이미 받은 배구공이에요 🏐');
      } else {
        removeStayBall();
        announceNote(res.status === 401 ? '로그인이 만료됐어요. 회원증에서 다시 로그인해 주세요.' : '배구공을 담지 못했어요. 잠시 후 다시 시도해 주세요.');
      }
    } catch (_) {
      removeStayBall();
      announceNote('연결이 잠시 끊겼어요. 잠시 후 다시 시도해 주세요.');
    } finally { stayCatchBusy = false; }
  }
  function stayTick() {
    if (document.hidden) return;
    const due = STAY_FIRST_MS + STAY_EVERY_MS * staySpawns;
    if (stayDwellMs() >= due && !stayBallEl) { staySpawns += 1; spawnStayBall(); }
  }
  function initStayBall() {
    staySince = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { stayAccum += Date.now() - staySince; }
      else { staySince = Date.now(); stayTick(); }
    });
    clearInterval(stayTickTimer);
    stayTickTimer = setInterval(stayTick, 15000);
  }
  window.__beaguStayBallTest = {
    spawn: (opts) => spawnStayBall(opts || {}),
    remove: () => removeStayBall(),
    catchBall: () => (stayBallEl ? catchStayBall(stayBallEl) : false),
    getActive: () => stayBallEl,
    state: () => ({ active: !!stayBallEl, dwellMs: stayDwellMs(), spawns: staySpawns, firstMs: STAY_FIRST_MS, everyMs: STAY_EVERY_MS }),
  };
  window.BeaguBollyWidget = {
    playCatch,
    announceGain,
    announceNote,
    open: () => open(),
    close: () => close(),
    setQuiet,
    isQuiet: () => quiet,
    // v2.02.45b 접기 토글 — 접힘 상태·수동 접기/펼치기·배구공 잡았을 때 잠깐 쏙 나오기(ms 기본 1500).
    isFolded: () => folded,
    isPeeking: () => root.classList.contains('is-peeking'),
    fold: () => foldWidget(),
    unfold: () => unfoldWidget(),
    peekForBall,
    syncPoints: (announce) => queuePointsSync(announce === true),
    // v2.02.28p 시험·미리보기용: 지금 상태로 계산한 단문 말풍선 목록을 돌려준다.
    lines: () => PROACTIVE_LINES.map((f) => { try { return String(typeof f === 'function' ? f() : f || '').trim(); } catch (_) { return ''; } }).filter(Boolean),
    // v2.02.28q 위젯 HUD: 구간별 EXP 바 계산(1안)과 현재 HUD 상태(시험·미리보기용).
    hudExpBar: (exp, level) => hudExpBar(exp, level),
    // v2.02.45 시험·미리보기용: HUD 항목 클릭 설명과 메뉴 바로가기 칩 계산.
    explainHud: (kind) => explainHudItem(kind),
    menuLinksForText: (text) => menuLinksForText(text),
    hudExplainText: (kind) => hudExplainMessage(kind === 'balls' ? 'balls' : 'exp'),
    hudState: () => ({
      visible: !!(hud && !hud.hidden), level: hudExpBar(points.exp, points.level).level,
      bar: hudExpBar(points.exp, points.level), balls: points.balls, exp: points.exp,
      memberNumber: points.memberNumber, identityLabel: HUD_IDENTITY_LABEL,
      mobile: hudHiddenOnMobile(),
    }),
  };

  ensureCss();
  const mount = () => {
    if (!document.body) return;
    syncFoldUi();
    document.body.appendChild(root);
    setQuiet(quiet);
    renderHud();
    window.addEventListener('resize', () => { if (points.loaded) renderHud(); });
    queuePointsSync(false);
    initStayBall();
    // v2.02.28: 적용한 볼리 캐릭터 스킨을 미니볼리 위젯 아이콘에도 입힌다.
    try {
      if (window.BeaguBollySkins) window.BeaguBollySkins.applyToDocument();
      else {
        const sk = document.createElement('script');
        sk.src = 'js/beagu-bolly-skins-v1.js?v=20261231-v202243'; sk.async = true;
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
  // The optional panel uses the existing device-scoped flow only on an explicit click.
  root.addEventListener('beagu:check-receipts',()=>{if(state.open&&lastReceiptState?.size)void loadStatus()});
  root.addEventListener('beagu:open-receipts', () => { if (state.open) void runQuick('mine'); });
  if (document.body) mount();
  else document.addEventListener('DOMContentLoaded', mount, { once: true });
})();
