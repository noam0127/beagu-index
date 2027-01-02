/* v2.01.59 · 나의 페이지 › 회원증
 * 회원번호(구 개인참여코드) · 현재 레벨 · 보유 배구공 · 적립 내역 · 초대 링크 · 훈장 · 회원증 PNG 저장.
 * 서버(beagu-level-api verify / points_summary / referral_code, 적립코드는 login)가 권위이며,
 * 이 화면은 확인·표시만 한다. 토큰·회원번호는 URL에 싣지 않는다.
 */
(() => {
  'use strict';
  const byId = (id) => document.getElementById(id);
  const app = byId('memberCardApp');
  if (!app) return;

  const API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
  const KEY = 'beagu-level-session-v1';
  const MEMBER_KEY = 'beagu-member-login-session-v2';
  const SURVEY_TOKEN_KEY = 'beagu_self_survey_token_v1';

  const guest = byId('memberCardGuest');
  // v2.02.28n: 회원증이 없을 때만 보이는 빈 회원증 미리보기(#memberCardEmptyPreview)
  const emptyPreview = byId('memberCardEmptyPreview');
  const guestText = byId('memberCardGuestText');
  const loginBtn = byId('memberCardLoginBtn');
  const statusEl = byId('memberCardStatus');
  const levelTag = byId('memberCardLevelTag');
  const numberEl = byId('memberCardNumber');
  const issueBtn = byId('memberNumberIssueBtn');
  // v2.02.28m: Lv.0 회원번호 즉시 만들기(회원번호 생성기) — beagu-level-api issue_lv0
  const issueLv0Btn = byId('issueLv0Btn');
  const issueLv0Feedback = byId('issueLv0Feedback');
  const ballsEl = byId('memberCardBalls');
  // v2.02.28o: 보유 배구공(total_points)과 누적 배구공(earned_points)을 나란히 기록한다.
  const earnedEl = byId('memberCardEarned');
  const progressEl = byId('memberCardProgress');
  const fillEl = byId('memberCardFill');
  const honorsEl = byId('memberHonors');
  const honorsWrap = byId('memberCardHonorsWrap');
  const hintEl = byId('memberCardHint');
  const levelAxisEl = byId('memberCardLevelAxis');
  const ledgerEl = byId('memberCardLedger');
  const ledgerEmpty = byId('memberCardLedgerEmpty');
  const inviteLink = byId('memberCardInviteLink');
  const copyInviteBtn = byId('copyMemberInvite');
  const inviteFeedback = byId('memberCardInviteFeedback');
  // v2.02.28i: 초대 링크를 둘로 나눈다 — 설문 참여 초대(survey) / 사이트 입장 초대(site_invite)
  const siteInviteLink = byId('memberCardSiteInviteLink');
  const copySiteInviteBtn = byId('copyMemberSiteInvite');
  const siteInviteFeedback = byId('memberCardSiteInviteFeedback');
  const captureEl = byId('memberCardCapture');
  const saveBtn = byId('saveMemberCardPNG');
  const copyNumberBtn = byId('copyMemberNumber');
  // v2.02.18 회원번호 강조 + 바로 복사 — 카드 안 회원번호 옆 복사 버튼과 「복사됨」 피드백
  const numberBox = byId('memberCardNumberBox');
  const inlineCopyBtn = byId('copyMemberNumberInline');
  const inlineCopyText = byId('copyMemberNumberInlineText');
  const copyToast = byId('memberCardCopyToast');
  // 2027-01-03 석담님 지시: 회원번호를 카카오톡 '나에게' 보내 보관하는 버튼·안내 토스트
  const kakaoRow = byId('memberCardKakaoRow');
  const kakaoSaveBtn = byId('saveMemberCardKakao');
  const kakaoToast = byId('memberCardKakaoToast');
  const couponInput = byId('couponCodeInput');
  const couponBtn = byId('couponRedeemBtn');
  const couponStatus = byId('couponStatus');
  const skinNameEl = byId('memberCardSkinName');
  const designList = byId('memberCardDesignList');
  const designStatus = byId('memberCardDesignStatus');
  const designTip = byId('memberCardDesignTip');
  // v2.02.05 공용코드(공유) 세션 → 회원 전환 상자
  const guestTitle = byId('memberCardGuestTitle');
  const guestIssueNote = byId('memberCardGuestIssueNote');
  const guestSteps = byId('memberCardGuestSteps');
  const guestFoot = byId('memberCardGuestFoot');
  const sharedBox = byId('memberCardSharedBox');
  const convertBtn = byId('memberCardConvertBtn');
  const convertStatus = byId('memberCardConvertStatus');
  const catalog = window.BeaguStoreCatalog || null;

  const REASON_LABELS = {
    SURVEY_STAGE1: '1스테이지 설문 완료',
    SURVEY_STAGE2: '2스테이지 설문 완료',
    SURVEY_STAGE3: '3스테이지 설문 완료',
    SURVEY_STAGE4: '4스테이지 설문 완료',
    SURVEY_STAGE5: '5스테이지 설문 완료',
    SURVEY_STAGE6: '6스테이지 주관식 서술 보상',
    INVITE_VALID: '유효 초대 보상',
    LEGACY_LV1_GRANT: '기존 Lv.1 회원 소급',
    LEGACY_LV2_UPGRADE: '기존 Lv.1 → Lv.2 일괄 승급',
    ADMIN_ADJUST: '관리자 배구공 조정',
    COUPON_LV1: '적립코드 등록',
    TWEET: '트윗 작성', REPLY: '댓글 작성', HEART: '하트', HEART_UNDO: '하트 취소',
    GAME_BALL: '게임 적립 (배구공 찾기·볼리 토스)',
    STORE_SPEND: '스토어 배구공 사용',
    ARCADE_PLAY: '플레이 게임 적립 (배구공만)',
    SITE_INVITE: '사이트 입장 초대',
    STAY_CATCH: '배구공 잡기 (배구공만)',
    REISSUE_LV2: '회원번호 재발급',
  };
  // v2.02.28o: Lv.1 이상으로 올라가려면 설문 1스테이지 완료 또는 적립코드 등록(예외)이 필요하다.
  // 서버(beagu_member_level_v1 등)가 먼저 거르고, 화면은 그 결과를 그대로 보여 준다.
  const LEVEL_GATE_REASONS = new Set(['SURVEY_STAGE1', 'COUPON_LV1', 'LEGACY_LV1_GRANT', 'LEGACY_LV2_UPGRADE']);
  function levelGateOpen(summary, level) {
    if (Number(level) >= 1) return true;
    const ledger = Array.isArray(summary && summary.ledger) ? summary.ledger : [];
    return ledger.some((item) => LEVEL_GATE_REASONS.has(String(item && (item.reason_code || item.reason) || '')));
  }

  const state = { token: '', verified: null, summary: null, store: null, referralCode: '', siteInviteCode: '', busy: false, designBusy: false, generation: 0, level: 0, shareOpen: false,
    memberNumberCodes: new Map(), memberNumberAutoTried: new Set(), memberNumberBusy: false, memberNumberShowIssue: false, issueLv0Busy: false, kakaoBusy: false };
  let designTipTimer = 0;
  let designTipOpen = null;
  const getToken = () => { try { return localStorage.getItem(KEY) || localStorage.getItem(MEMBER_KEY) || ''; } catch (_) { return ''; } };
  const setToken = (token, level) => {
    try {
      localStorage.setItem(level === 0 ? MEMBER_KEY : KEY, token);
      localStorage.removeItem(level === 0 ? KEY : MEMBER_KEY);
    } catch (_) { /* storage may be unavailable */ }
  };
  const fmt = (n) => Number(n || 0).toLocaleString('ko-KR');
  const surveyToken = () => {
    try {
      const saved = localStorage.getItem(SURVEY_TOKEN_KEY);
      if (/^[a-f0-9]{64}$/.test(saved || '')) return saved;
      const arr = new Uint8Array(32);
      crypto.getRandomValues(arr);
      const made = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(SURVEY_TOKEN_KEY, made);
      return made;
    } catch (_) { return ''; }
  };

  async function api(action, payload = {}, token = state.token) {
    const headers = { 'Content-Type': 'application/json' };
    if (/^[a-f0-9]{64}$/.test(token || '')) headers['X-Beagu-Session'] = token;
    const res = await fetch(API, { method: 'POST', cache: 'no-store', headers, body: JSON.stringify({ action, ...payload }) });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  const GUEST_TITLE_TEXT = '회원증 만들기';
  // v2.02.28i: 「회원번호만 받으면~ 아래 두 단계만 보면 돼요.」 안내문 삭제 — 상태 문구가 있을 때만 보여 준다.
  const GUEST_GUIDE_TEXT = '';
  function showGuest(text) {
    state.summary = null;
    state.memberNumberBusy = false;
    state.shared = false;
    app.hidden = true;
    guest.hidden = false;
    if (emptyPreview) emptyPreview.hidden = false;
    if (kakaoRow) kakaoRow.hidden = true;
    if (guestTitle) guestTitle.textContent = GUEST_TITLE_TEXT;
    const message = text || GUEST_GUIDE_TEXT;
    if (guestText) {
      guestText.textContent = message;
      guestText.hidden = !message;
    }
    if (guestIssueNote) guestIssueNote.hidden = false;
    if (guestSteps) guestSteps.hidden = false;
    if (guestFoot) guestFoot.hidden = false;
    if (sharedBox) sharedBox.hidden = true;
    statusEl.textContent = '';
  }
  // v2.02.05: 공용코드(공유) Lv.1 세션으로 회원증 페이지에 오면 「회원번호 만들기」로 회원 전환.
  function showShared() {
    showGuest('');
    state.shared = true;
    if (guestTitle) guestTitle.textContent = '회원번호 만들기';
    guestText.textContent = '지금은 적립코드(공용코드)로 들어온 세션이에요.';
    if (guestIssueNote) guestIssueNote.hidden = true;
    if (guestSteps) guestSteps.hidden = true;
    if (guestFoot) guestFoot.hidden = true;
    if (sharedBox) sharedBox.hidden = false;
    if (convertStatus) convertStatus.textContent = '';
    if (convertBtn) { convertBtn.disabled = false; convertBtn.textContent = '회원번호 만들기'; }
  }

  function showApp() {
    guest.hidden = true;
    if (emptyPreview) emptyPreview.hidden = true;
    app.hidden = false;
    const statusPanel = byId('memberStatusPanel');
    if (statusPanel) statusPanel.hidden = true;
  }

  /* ---- v2.02.04 회원번호 보장(beagu-level-api v119 member_number) ---- */
  async function requestMemberNumber(token) {
    try {
      const res = await api('member_number', {}, token);
      const code = res.ok && res.data && typeof res.data.personal_code === 'string' ? res.data.personal_code : '';
      if (code) return { ok: true, code };
      const err = String(res.data?.error || '');
      let message = '회원번호를 발급하지 못했어요. 잠시 후 다시 시도해 주세요.';
      if (res.status === 401 || err === 'AUTH_REQUIRED') message = '인증이 만료됐어요. 회원번호로 다시 로그인해 주세요.';
      else if (res.status === 403 || err === 'MEMBER_REQUIRED') message = '이 세션에서는 회원번호를 발급할 수 없어요. 회원번호로 다시 로그인해 주세요.';
      else if (res.status === 503 || err === 'MEMBER_NUMBER_UNAVAILABLE') message = '회원번호 발급이 잠시 지연되고 있어요. 잠시 후 다시 시도해 주세요.';
      return { ok: false, status: res.status, error: err, message };
    } catch (_) {
      return { ok: false, status: 0, error: 'NETWORK', message: '연결을 확인하고 다시 시도해 주세요.' };
    }
  }

  function paintNumber(code) {
    const hasCode = typeof code === 'string' && code.length > 0;
    resetCopyFeedback();
    // 2027-01-03: 「카톡 나에게 저장」은 회원번호가 있을 때만 보인다(빈 번호를 보내지 않는다).
    if (kakaoRow) kakaoRow.hidden = !hasCode;
    if (kakaoSaveBtn) kakaoSaveBtn.disabled = !hasCode || state.kakaoBusy;
    if (hasCode) {
      if (numberBox) numberBox.hidden = false;
      numberEl.hidden = false;
      numberEl.classList.remove('is-checking');
      numberEl.textContent = code;
      if (inlineCopyBtn) { inlineCopyBtn.hidden = false; inlineCopyBtn.disabled = false; }
      if (issueBtn) { issueBtn.hidden = true; issueBtn.disabled = false; issueBtn.textContent = '회원번호 발급받기'; }
      return;
    }
    const checking = state.memberNumberBusy && !state.memberNumberShowIssue;
    if (numberBox) numberBox.hidden = !checking;
    numberEl.hidden = !checking;
    numberEl.classList.toggle('is-checking', checking);
    numberEl.textContent = checking ? '회원번호 확인 중' : '';
    if (inlineCopyBtn) { inlineCopyBtn.hidden = true; inlineCopyBtn.disabled = true; }
    if (issueBtn) {
      issueBtn.hidden = checking;
      issueBtn.disabled = !!state.memberNumberBusy;
      issueBtn.textContent = state.memberNumberBusy ? '회원번호 발급 중…' : '회원번호 발급받기';
    }
  }

  /* ---- v2.02.28m Lv.0 회원번호 즉시 만들기(회원번호 생성기) ----
   * 설문 참여 전이라도 버튼 한 번으로 Lv.0 개인 회원번호와 30일 세션을 발급받는다.
   * 서버(beagu-level-api issue_lv0)가 회원번호를 정하고, 이 화면은 받은 토큰을 Lv.0 세션 키에 저장해
   * 곧바로 회원증을 연다(학교 구독 같은 개인 기능을 Lv.0부터 쓸 수 있다). */
  async function issueLv0Member() {
    if (state.issueLv0Busy) return;
    state.issueLv0Busy = true;
    if (issueLv0Btn) { issueLv0Btn.disabled = true; issueLv0Btn.textContent = '회원번호를 만드는 중…'; }
    if (issueLv0Feedback) issueLv0Feedback.textContent = '회원번호를 만들고 있어요…';
    let issuedToken = '';
    try {
      const res = await fetch(API, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'issue_lv0' }) });
      const data = await res.json().catch(() => ({}));
      const code = typeof data.member_number === 'string' ? data.member_number : '';
      if (!res.ok || data.error || data.level !== 0 || !/^[a-f0-9]{64}$/.test(data.token || '') || !/^[A-HJ-NP-Z2-9]{10}$/.test(code)) {
        const err = String(data.error || '');
        if (issueLv0Feedback) issueLv0Feedback.textContent = res.status === 429 || err === 'RATE_LIMITED'
          ? '잠시 요청이 많아요. 1분 뒤에 다시 시도해 주세요.'
          : res.status === 503 || err === 'MEMBER_ISSUE_UNAVAILABLE' ? '지금은 회원번호를 만들 수 없어요. 잠시 후 다시 시도해 주세요.'
          : '회원번호를 만들지 못했어요. 연결을 확인하고 다시 시도해 주세요.';
        return;
      }
      issuedToken = data.token;
      setToken(issuedToken, 0);
      state.token = issuedToken;
      state.memberNumberCodes.set(issuedToken, code);
      state.statusNote = '회원번호를 만들었어요. Lv.0 회원번호 ' + code + ' — 꼭 적어 두거나 기억해 주세요.';
      window.dispatchEvent(new Event('beagu:level-state-change'));
      window.dispatchEvent(new CustomEvent('beagu:participation-authenticated', { detail: { token: issuedToken, level: 0, authKind: 'personal', accountLevel: 0, provisional: false, memberNumber: code, createdLv0: true } }));
      if (issueLv0Feedback) issueLv0Feedback.textContent = '';
      await load(true);
    } catch (_) {
      if (issueLv0Feedback) issueLv0Feedback.textContent = '연결을 확인하고 다시 시도해 주세요.';
    } finally {
      if (issuedToken && getToken() !== issuedToken) { try { await fetch(API, { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-Beagu-Session': issuedToken }, body: JSON.stringify({ action: 'logout' }) }); } catch (_) { /* 저장하지 못한 토큰은 조용히 버린다 */ } }
      state.issueLv0Busy = false;
      if (issueLv0Btn) { issueLv0Btn.disabled = false; issueLv0Btn.textContent = '회원번호 즉시 만들기 (Lv.0)'; }
    }
  }
  issueLv0Btn?.addEventListener('click', () => { void issueLv0Member(); });

  /* ---- v2.02.18 회원번호 복사 — 카드 안 버튼과 아래 「회원번호 복사」 버튼이 같은 동작을 쓴다 ---- */
  let copyFeedbackTimer = 0;
  function resetCopyFeedback() {
    if (copyFeedbackTimer) { clearTimeout(copyFeedbackTimer); copyFeedbackTimer = 0; }
    if (inlineCopyBtn) {
      inlineCopyBtn.classList.remove('is-copied', 'is-failed');
      inlineCopyBtn.setAttribute('aria-label', '회원번호 복사');
    }
    if (inlineCopyText) inlineCopyText.textContent = '복사';
    if (copyToast) copyToast.textContent = '';
  }
  function paintCopyFeedback(ok) {
    if (copyFeedbackTimer) clearTimeout(copyFeedbackTimer);
    if (inlineCopyBtn) {
      inlineCopyBtn.classList.toggle('is-copied', ok === true);
      inlineCopyBtn.classList.toggle('is-failed', ok !== true);
      inlineCopyBtn.setAttribute('aria-label', ok ? '회원번호가 복사됨' : '회원번호 복사 실패');
    }
    if (inlineCopyText) inlineCopyText.textContent = ok ? '복사됨 ✓' : '복사 실패';
    if (copyToast) {
      copyToast.textContent = ok
        ? '복사됨 · 회원번호를 클립보드에 담았어요. 본인만 보관해 주세요.'
        : '복사하지 못했어요. 회원번호를 길게 눌러 직접 선택해 복사해 주세요.';
    }
    copyFeedbackTimer = setTimeout(() => { copyFeedbackTimer = 0; resetCopyFeedback(); }, ok ? 2400 : 3200);
  }
  async function copyMemberNumber() {
    const code = (state.summary && typeof state.summary.personal_code === 'string' && state.summary.personal_code)
      || (numberEl && !numberEl.hidden ? String(numberEl.textContent || '').trim() : '');
    if (!code || code === '—' || code === '회원번호 확인 중') return;
    try {
      await navigator.clipboard.writeText(code);
      paintStatus('회원번호를 복사했습니다. 본인만 보관해 주세요.');
      paintCopyFeedback(true);
    } catch (_) {
      paintStatus('복사하지 못했습니다. 회원번호를 길게 눌러 직접 복사해 주세요.');
      paintCopyFeedback(false);
    }
  }

  /* ---- 2027-01-03 「카톡 나에게 저장」 — 회원번호를 본인 카카오톡 '나와의 채팅'에 보관 ----
   * 이 저장소에는 검증된 카카오 JS SDK 앱키가 없다(가짜 키를 넣지 않는다). 그래서
   * ① 페이지에 이미 초기화된 Kakao JS SDK가 있을 때만 Kakao.Share.sendDefault를 쓰고,
   * ② 모바일은 OS 공유 시트(navigator.share)로 카카오톡 '나와의 채팅'에 바로 보낼 수 있게 하며,
   * ③ 데스크탑이나 공유 미지원·실패 때는 클립보드에 복사하고 짧은 안내 토스트를 띄운다.
   * 보내는 글에는 회원번호·사이트 주소·보관 안내만 담는다(초대 링크·토큰·세션 비밀값 없음). ---- */
  const KAKAO_SAVE_URL = 'https://baeguindex.com/';
  const KAKAO_SAVE_TITLE = '배구지수 내 회원번호 보관용';
  const KAKAO_SAVE_GUIDE = "다른 기기에서 배구지수 회원증의 '회원번호 로그인'에 입력하면 내 회원증을 불러올 수 있어요. 나에게만 보관하고 남에게 공유하지 마세요.";
  function kakaoSaveShareText(code) {
    return ['🏐 배구지수 내 회원번호 보관용', '회원번호: ' + code, KAKAO_SAVE_GUIDE].join('\n');
  }
  function kakaoSaveClipboardText(code) {
    return ['🏐 배구지수 내 회원번호 보관용', '회원번호: ' + code, KAKAO_SAVE_URL, KAKAO_SAVE_GUIDE].join('\n');
  }
  function currentMemberCode() {
    const fromSummary = state.summary && typeof state.summary.personal_code === 'string' ? state.summary.personal_code.trim() : '';
    if (fromSummary && fromSummary !== '—') return fromSummary;
    if (numberEl && !numberEl.hidden) {
      const shown = String(numberEl.textContent || '').trim();
      if (shown && shown !== '—' && shown !== '회원번호 확인 중') return shown;
    }
    return '';
  }
  let kakaoToastTimer = 0;
  function showKakaoToast(text, tone) {
    if (!kakaoToast) return;
    if (kakaoToastTimer) clearTimeout(kakaoToastTimer);
    kakaoToast.textContent = text;
    kakaoToast.dataset.tone = tone || 'ok';
    kakaoToast.hidden = false;
    kakaoToast.classList.remove('is-show');
    void kakaoToast.offsetWidth;
    kakaoToast.classList.add('is-show');
    kakaoToastTimer = setTimeout(() => { kakaoToastTimer = 0; kakaoToast.hidden = true; kakaoToast.classList.remove('is-show'); }, 4500);
  }
  function isMobileShareDevice() {
    const ua = String(navigator.userAgent || '');
    if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return true;
    try { return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); } catch (_) { return false; }
  }
  async function writeClipboardText(text) {
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) { /* 클립보드 API가 막혀 있으면 아래 옛 방식으로 */ }
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      document.body.append(area);
      area.select();
      const ok = typeof document.execCommand === 'function' && document.execCommand('copy');
      area.remove();
      return !!ok;
    } catch (_) { return false; }
  }
  async function saveMemberNumberToKakao(code, options = {}) {
    const memberCode = String(code || '').trim();
    if (!memberCode || memberCode === '—' || memberCode === '회원번호 확인 중') return false;
    const feedback = options && options.feedbackEl ? options.feedbackEl : null;
    const announce = (text, toastText, tone) => {
      if (feedback) feedback.textContent = text;
      else paintStatus(text);
      if (toastText) showKakaoToast(toastText, tone);
    };
    // ① 페이지에 이미 초기화된 카카오 JS SDK가 있을 때만(앱키가 따로 없다 — 새로 부르지 않는다)
    const kakao = window.Kakao;
    if (kakao && kakao.Share && typeof kakao.Share.sendDefault === 'function'
      && typeof kakao.isInitialized === 'function' && kakao.isInitialized()) {
      try {
        kakao.Share.sendDefault({
          objectType: 'text',
          text: kakaoSaveShareText(memberCode),
          link: { mobileWebUrl: KAKAO_SAVE_URL, webUrl: KAKAO_SAVE_URL },
        });
        announce('카카오톡 보내기 창을 열었어요. 받을 곳을 골라 저장해 주세요.', '카카오톡 보내기 창에서 받을 곳을 골라 저장하세요.', 'ok');
        return true;
      } catch (_) { /* SDK 호출 실패 → 아래 공유·복사 경로 */ }
    }
    // ② 모바일: OS 공유 시트(카카오톡 '나와의 채팅' 바로 선택 가능)
    if (isMobileShareDevice() && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: KAKAO_SAVE_TITLE, text: kakaoSaveShareText(memberCode), url: KAKAO_SAVE_URL });
        announce("카카오톡 '나와의 채팅' 등 보낼 곳으로 저장했어요.", "카카오톡 '나와의 채팅' 등 보낼 곳으로 저장했어요.", 'ok');
        return true;
      } catch (error) {
        if (error && error.name === 'AbortError') {
          announce('저장을 취소했어요.', '', 'ok');
          return false;
        }
        /* 공유 시트 실패 → 클립보드 복사로 이어서 */
      }
    }
    // ③ 데스크탑 또는 공유 미지원·실패: 클립보드 자동 복사 + 짧은 안내 토스트
    const copied = await writeClipboardText(kakaoSaveClipboardText(memberCode));
    if (copied) {
      announce("회원번호를 복사했어요. 카카오톡 '나와의 채팅'에 붙여 넣어 저장하세요.", "회원번호를 복사했어요. 카카오톡 '나와의 채팅'에 붙여 넣어 저장하세요!", 'ok');
      return true;
    }
    announce('복사하지 못했어요. 회원번호를 길게 눌러 직접 복사해 주세요.', '복사하지 못했어요. 회원번호를 길게 눌러 직접 복사해 주세요.', 'error');
    return false;
  }
  kakaoSaveBtn?.addEventListener('click', async () => {
    if (state.kakaoBusy) return;
    const code = currentMemberCode();
    if (!code) return;
    state.kakaoBusy = true;
    kakaoSaveBtn.disabled = true;
    try {
      await saveMemberNumberToKakao(code);
    } finally {
      state.kakaoBusy = false;
      kakaoSaveBtn.disabled = !currentMemberCode();
    }
  });
  // Lv.0 레거시 회원증(beagu-member-stage1-v1.js)도 같은 저장 동작을 쓴다.
  window.BeaguMemberKakaoSave = (options = {}) => saveMemberNumberToKakao(options.code, { feedbackEl: options.feedbackEl || null });

  /* ---- v2.02.13 레벨 축(수직선): 현재 레벨 눈금에 「지금 여기」 마커, 지나온 눈금은 채운다 ---- */
  function paintLevelAxis(level) {
    if (!levelAxisEl) return;
    const current = Math.max(0, Math.min(3, Number(level) || 0));
    levelAxisEl.dataset.currentLevel = String(current);
    levelAxisEl.querySelectorAll('.beagu-mc-axis-stop').forEach((stop) => {
      const stopLevel = Number(stop.dataset.level);
      const isCurrent = stopLevel === current;
      stop.classList.toggle('is-reached', stopLevel <= current);
      stop.classList.toggle('is-current', isCurrent);
      if (isCurrent) stop.setAttribute('aria-current', 'step');
      else stop.removeAttribute('aria-current');
    });
  }

  function honorsFor(summary) {
    const out = [];
    const level = Number(summary.level ?? summary.effective_level ?? 0);
    if (level >= 1) out.push('🏅 Lv.' + level + ' 회원');
    const ledger = Array.isArray(summary.ledger) ? summary.ledger : [];
    const reasons = new Set(ledger.map((item) => item.reason_code || item.reason || ''));
    if (reasons.has('SURVEY_STAGE1')) out.push('📝 2026 조사 1스테이지');
    // v2.02.37c(설문 6단계 분할): 6스테이지(Q51)가 주관식 「현장의 목소리」. 예전 5단계(Q51) 주관식 기록(SURVEY_STAGE5, 30점 이상)은 그대로 인정한다.
    if (reasons.has('SURVEY_STAGE6') || ledger.some((item) => (item.reason_code || item.reason) === 'SURVEY_STAGE5' && Number(item.points ?? 0) >= 30)) out.push('🎙️ 현장의 목소리');
    if (reasons.has('COUPON_LV1')) out.push('🎟️ 적립코드 등록');
    const invites = Number(summary.referrals?.valid_count || 0);
    if (invites > 0) out.push('🤝 유효 초대 ' + invites + '명');
    return out;
  }

  function render(summary, verified, store) {
    state.summary = summary;
    state.verified = verified;
    state.store = store || null;
    showApp();
    const level = Number(summary.effective_level ?? summary.level ?? verified?.level ?? 0);
    const balls = Number(summary.total_points ?? 0);
    // v2.02.28p 이원화: level 기준은 경험치(EXP=exp_points, 호환 earned_points), 보유 배구공은 total_points.
    const earned = Number.isFinite(Number(summary.exp_points)) ? Number(summary.exp_points)
      : (Number.isFinite(Number(summary.earned_points)) ? Number(summary.earned_points) : balls);
    state.level = level;
    const code = (typeof summary.personal_code === 'string' && summary.personal_code) ? summary.personal_code : (state.memberNumberCodes.get(state.token) || '');
    captureEl.dataset.level = String(level >= 2 ? 2 : 1);
    levelTag.textContent = 'Lv.' + level;
    paintNumber(code);
    ballsEl.textContent = fmt(balls) + '개';
    if (earnedEl) earnedEl.textContent = fmt(earned) + ' EXP';

    // v2.02.31a: Lv.3(경험치 400 EXP)이 열려 진행 막대 기준을 400 EXP로 올렸다.
    const pct = Math.min(100, Math.round((earned / 400) * 100));
    fillEl.style.width = pct + '%';
    progressEl.setAttribute('aria-valuemax', '400');
    progressEl.setAttribute('aria-valuenow', String(earned));
    progressEl.setAttribute('aria-valuetext', '경험치(EXP) ' + earned + ' (Lv.3 기준 400 EXP 중 ' + pct + '%)');

    // v2.02.13: 긴 문단 대신 레벨 축(수직선)에 현재 위치를 찍고 한 줄 요약만 보여 준다.
    // v2.02.28p: 축은 항상 펼쳐 두고, 경험치(EXP) 기준으로 다음 레벨까지 남은 EXP를 보여 준다.
    paintLevelAxis(level);
    if (hintEl) {
      const lv = Math.max(0, Math.min(3, Number(level) || 0));
      const nextThreshold = lv === 0 ? 100 : lv === 1 ? 200 : 400;
      let nextNote;
      if (lv >= 3) nextNote = '최고 레벨(Lv.3)이에요 · 네온 회원증 디자인과 역대 주관식 정보가 열려 있어요.';
      else if (lv === 0 && earned >= 100 && !levelGateOpen(summary, level)) nextNote = 'Lv.1까지 경험치는 모았지만, 설문 1스테이지를 마치거나 적립코드를 등록해야 Lv.1이 열려요.';
      else nextNote = 'Lv.' + (lv + 1) + '까지 ' + fmt(Math.max(0, nextThreshold - earned)) + ' EXP 남았어요.';
      hintEl.textContent = '지금 Lv.' + lv + ' · 경험치(EXP) ' + fmt(earned) + ' · ' + nextNote;
    }

    const honors = honorsFor(summary);
    if (honorsEl) {
      honorsEl.replaceChildren(...honors.map((label) => {
        const span = document.createElement('span');
        span.textContent = label;
        return span;
      }));
    }
    if (honorsWrap) honorsWrap.hidden = honors.length === 0;

    const ledger = Array.isArray(summary.ledger) ? summary.ledger : [];
    ledgerEl.replaceChildren(...ledger.slice(0, 20).map((item) => {
      const li = document.createElement('li');
      const reasonKey = item.reason_code || item.reason || '';
      const reason = document.createElement('span');
      reason.className = 'beagu-mc-ledger-reason';
      reason.textContent = REASON_LABELS[reasonKey] || reasonKey || '배구공 적립';
      if (item.created_at) {
        const date = document.createElement('span');
        date.className = 'beagu-mc-ledger-date';
        date.textContent = String(item.created_at).slice(0, 10);
        reason.appendChild(date);
      }
      const delta = document.createElement('span');
      const pts = Number(item.points ?? 0);
      const expPts = Number(item.exp_points ?? 0);
      delta.className = 'beagu-mc-ledger-delta' + (pts < 0 ? ' is-negative' : '');
      delta.textContent = pts < 0
        ? fmt(pts) + ' 🏐'
        : (expPts > 0 ? '+' + fmt(expPts) + ' EXP · +' + fmt(pts) + ' 🏐' : '+' + fmt(pts) + ' 🏐');
      li.append(reason, delta);
      return li;
    }));
    ledgerEmpty.hidden = ledger.length > 0;

    state.referralCode = typeof summary.referral_code === 'string' ? summary.referral_code : '';
    paintInvite(level);
    paintDesign();
    // v2.02.05: 전환 직후처럼 재렌더 뒤에도 남겨야 하는 상태 문구는 한 번만 보여 준다.
    paintStatus(state.statusNote || '');
    state.statusNote = '';
  }

  /* ---- v2.02.01 회원증 디자인(스토어에서 구매한 4종 중 적용)
   * v2.02.28i: 회원증 바로 아래 한 줄에 5개(기본 + 4종) 작은 상자 · 맨 오른쪽 스토어 아이콘.
   * 이름·설명·상태 글자는 상자 안에 두지 않고, 커서를 올리거나 초점·터치하면 툴팁으로 보여 준다.
   * 상태는 상자 모양으로만 구분한다 — 적용 중=테두리 강조, 보유 중=활성 상자, 미보유=비활성 상자. ---- */
  function equippedDesign() {
    const id = state.store && state.store.equipped_item_id;
    return id && catalog ? catalog.design(id) : null;
  }
  function designNote(text) {
    if (designStatus) designStatus.textContent = text;
    else paintStatus(text);
  }
  function showDesignTip(button) {
    if (!designTip || !button) return;
    const text = button.dataset.tip || button.getAttribute('aria-label') || '';
    if (!text) return;
    designTip.textContent = text;
    designTip.hidden = false;
    designTip.dataset.designFor = button.dataset.designId || 'base';
    clearTimeout(designTipTimer);
    designTipTimer = setTimeout(hideDesignTip, 2800);
  }
  function hideDesignTip() {
    clearTimeout(designTipTimer);
    designTipTimer = 0;
    if (!designTip) return;
    designTip.hidden = true;
    designTip.textContent = '';
    delete designTip.dataset.designFor;
  }
  function designOption({ id, name, tip, background, stateKey, unavailable }) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'beagu-mc-design-option';
    btn.dataset.designId = id || '';
    btn.dataset.state = stateKey;
    btn.dataset.tip = name + ' · ' + tip;
    btn.setAttribute('aria-pressed', String(stateKey === 'equipped'));
    btn.setAttribute('aria-label', name + ' · ' + tip);
    if (unavailable || stateKey === 'unowned') btn.setAttribute('aria-disabled', 'true');
    const swatch = document.createElement('span');
    swatch.className = 'beagu-mc-design-swatch';
    swatch.style.background = background;
    swatch.setAttribute('aria-hidden', 'true');
    btn.append(swatch);
    return btn;
  }
  function paintDesign() {
    const design = equippedDesign();
    if (design) {
      captureEl.dataset.skin = design.id;
      if (skinNameEl) { skinNameEl.hidden = false; skinNameEl.textContent = '✨ ' + design.name + ' 디자인'; }
    } else {
      delete captureEl.dataset.skin;
      if (skinNameEl) { skinNameEl.hidden = true; skinNameEl.textContent = ''; }
    }
    if (!designList || !catalog) return;
    const items = Array.isArray(state.store && state.store.items) ? state.store.items : [];
    const itemById = {};
    items.forEach((item) => { if (item && typeof item.item_id === 'string') itemById[item.item_id] = item; });
    const options = [];
    // 기본 디자인(구매 없이 쓰는 기존 회원증)
    options.push(designOption({
      id: '', name: '기본 디자인',
      tip: '구매 없이 쓰는 기본 회원증 · ' + (!design ? '적용 중' : '눌러서 적용'),
      background: 'linear-gradient(135deg, #17305a, #2b62b3)',
      stateKey: !design ? 'equipped' : 'owned',
      unavailable: state.designBusy || !state.store,
    }));
    const ordered = catalog.sortedDesigns().map((d) => {
      const item = itemById[d.id];
      return item ? { design: d, owned: !!item.owned, equipped: !!item.equipped, price: Number(item.price_points) } : { design: d, owned: false, equipped: false, price: Number(d.price_points) };
    });
    ordered.forEach(({ design: d, owned, equipped, price }) => {
      const tip = (equipped ? '적용 중' : owned ? '보유 중 · 눌러서 적용' : '미보유 · 스토어에서 ' + fmt(price) + '개') + ' · ' + (d.tagline || '');
      options.push(designOption({
        id: d.id, name: d.name, tip,
        background: 'linear-gradient(135deg, ' + d.png.bg[0] + ', ' + d.png.bg[1] + ')',
        stateKey: equipped ? 'equipped' : owned ? 'owned' : 'unowned',
        unavailable: state.designBusy || !state.store,
      }));
    });
    designList.replaceChildren(...options);
  }
  async function applyDesign(designId) {
    if (state.designBusy || !state.store) return;
    state.designBusy = true;
    designNote('회원증에 적용하고 있어요…');
    paintDesign();
    try {
      const res = await api('store_equip', { item_id: designId || null });
      if (res.ok && res.data && res.data.ok !== false) {
        const d = designId && catalog ? catalog.design(designId) : null;
        designNote(d ? ('「' + d.name + '」을(를) 회원증에 적용했어요. PNG 저장에도 그대로 담겨요.') : '기본 디자인으로 되돌렸어요.');
        await refreshStore();
      } else {
        designNote('적용하지 못했어요. 잠시 후 다시 시도해 주세요.');
      }
    } catch (_) {
      designNote('적용하지 못했어요. 연결을 확인하고 다시 시도해 주세요.');
    } finally {
      state.designBusy = false;
      paintDesign();
    }
  }
  async function refreshStore() {
    try {
      const res = await api('store_summary', {}, state.token);
      if (res.ok && res.data && res.data.ok !== false) state.store = res.data;
    } catch (_) { /* 상점 요약을 못 읽어도 회원증은 그대로 보여 준다 */ }
  }
  designList?.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-design-id]');
    if (!button) return;
    showDesignTip(button);
    if (button.dataset.state === 'unowned' || button.getAttribute('aria-disabled') === 'true') return;
    void applyDesign(button.dataset.designId || null);
  });
  designList?.addEventListener('pointerover', (event) => {
    if (event.pointerType === 'touch') return;
    const button = event.target.closest('button[data-design-id]');
    if (button) showDesignTip(button);
  });
  designList?.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'touch') return;
    hideDesignTip();
  });
  designList?.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    const button = event.target.closest('button[data-design-id]');
    if (button) showDesignTip(button);
  });
  designList?.addEventListener('focusin', (event) => {
    const button = event.target.closest('button[data-design-id]');
    if (button) showDesignTip(button);
  });
  designList?.addEventListener('focusout', (event) => {
    if (!designList.contains(event.relatedTarget)) hideDesignTip();
  });

  function inviteUrl(code) {
    return code ? window.location.origin + '/participate.html?ref=' + encodeURIComponent(code) : '';
  }
  // v2.02.28i: 사이트 입장 초대 링크 — 스토어의 site_invite 동선과 같은 주소·형식을 쓴다.
  function siteInviteUrl(code) {
    return code ? 'https://baeguindex.com/?site_ref=' + encodeURIComponent(code) : '';
  }

  function paintInvite(level) {
    if (inviteLink && copyInviteBtn) {
      if (state.referralCode) {
        inviteLink.value = inviteUrl(state.referralCode);
        inviteLink.hidden = false;
        copyInviteBtn.hidden = false;
        copyInviteBtn.disabled = false;
        copyInviteBtn.textContent = '설문 초대 링크 복사';
      } else {
        // v2.02.33c(로컬 배치 34차 #117·#120): 초대 조건 철회 — 회원번호가 있으면 Lv.0부터 누구나 만들 수 있다.
        inviteLink.hidden = true;
        copyInviteBtn.hidden = false;
        copyInviteBtn.disabled = false;
        copyInviteBtn.textContent = '설문 초대 링크 만들기';
      }
    }
    if (siteInviteLink && copySiteInviteBtn) {
      if (state.siteInviteCode) {
        siteInviteLink.value = siteInviteUrl(state.siteInviteCode);
        siteInviteLink.hidden = false;
        copySiteInviteBtn.hidden = false;
        copySiteInviteBtn.disabled = false;
        copySiteInviteBtn.textContent = '사이트 초대 링크 복사';
      } else {
        siteInviteLink.hidden = true;
        copySiteInviteBtn.hidden = false;
        copySiteInviteBtn.disabled = false;
        copySiteInviteBtn.textContent = '사이트 초대 링크 만들기';
      }
    }
  }

  function paintStatus(text) {
    if (statusEl) statusEl.textContent = text || '';
  }

  async function load(showLoading = false) {
    const mine = ++state.generation;
    const token = getToken();
    state.token = token;
    if (!/^[a-f0-9]{64}$/.test(token)) {
      showGuest();
      return;
    }
    if (showLoading) paintStatus('회원증을 불러오고 있어요…');
    try {
      const verifiedRes = await api('verify', {}, token);
      if (mine !== state.generation) return;
      if (!verifiedRes.ok) {
        showGuest('회원번호 인증이 만료되었어요. 다시 로그인해 주세요.');
        return;
      }
      const verified = verifiedRes.data || {};
      if (verified.authKind === 'shared') {
        if (Number(verified.level) === 1) showShared();
        else showGuest('지금은 적립코드로 들어온 세션이에요. 회원증에서 적립코드를 등록하거나 회원번호로 로그인해 주세요.');
        return;
      }
      const summaryRes = await api('points_summary', {}, token);
      if (mine !== state.generation) return;
      if (!summaryRes.ok || summaryRes.data?.ok === false) {
        showGuest('회원번호로 로그인하면 내 회원증을 볼 수 있어요.');
        return;
      }
      let store = null;
      try {
        const storeRes = await api('store_summary', {}, token);
        if (mine !== state.generation) return;
        if (storeRes.ok && storeRes.data && storeRes.data.ok !== false) store = storeRes.data;
      } catch (_) { /* 스토어 요약 실패는 회원증 표시를 막지 않는다 */ }
      let summary = summaryRes.data || {};
      let code = typeof summary.personal_code === 'string' ? summary.personal_code : '';
      if (!code && state.memberNumberCodes.has(token)) code = state.memberNumberCodes.get(token);
      if (!code && !state.memberNumberAutoTried.has(token)) {
        // ① 회원번호가 비어 있으면 세션당 1회 자동으로 member_number를 호출한다. 레벨·배구공은 그대로.
        state.memberNumberAutoTried.add(token);
        state.memberNumberBusy = true;
        state.memberNumberShowIssue = false;
        render(summary, verified, store);
        const issued = await requestMemberNumber(token);
        if (mine !== state.generation) return;
        state.memberNumberBusy = false;
        if (issued.code) {
          state.memberNumberCodes.set(token, issued.code);
          summary = Object.assign({}, summary, { personal_code: issued.code });
          render(summary, verified, store);
        } else {
          // ② 그래도 안 나오면 카드 안 그 자리에 「회원번호 발급받기」 버튼을 보여 준다.
          render(summary, verified, store);
          paintStatus(issued.message);
        }
        return;
      }
      if (code && code !== summary.personal_code) summary = Object.assign({}, summary, { personal_code: code });
      render(summary, verified, store);
    } catch (_) {
      if (mine !== state.generation) return;
      paintStatus('회원증 정보를 불러오지 못했어요. 연결을 확인하고 다시 시도해 주세요.');
    }
  }

  /* ---- 회원증 PNG 저장 (기존 challenge.js memberPng 이식) ---- */
  function memberPng(card) {
    const canvas = document.createElement('canvas');
    const code = card.code || '';
    const lines = code ? (code.match(/.{1,24}/g) || [code]) : ['회원번호 확인 중'];
    const honors = Array.isArray(card.honors) ? card.honors : [];
    const earned = Number.isFinite(Number(card.earned)) ? Number(card.earned) : Number(card.balls || 0);
    // v2.02.28o: 보유·누적 배구공과 구별 안내 두 줄을 담는다.
    const height = 340 + lines.length * 40 + honors.length * 42 + 34;
    canvas.width = 1200; canvas.height = height * 2;
    const ctx = canvas.getContext('2d');
    ctx.scale(2, 2);
    const premium = Number(card.level) >= 2;
    // v2.02.01 회원증 디자인(스토어 구매)이 적용되어 있으면 그 색으로 그린다.
    const skin = card.skin && Array.isArray(card.skin.bg) ? card.skin : null;
    const fallback = (catalog && catalog.defaultPng) ? catalog.defaultPng(card.level) : null;
    const bgFrom = skin ? skin.bg[0] : (fallback ? fallback.bg[0] : (premium ? '#302049' : '#153667'));
    const bgTo = skin ? skin.bg[1] : (fallback ? fallback.bg[1] : (premium ? '#61388c' : '#265bbb'));
    const bg = ctx.createLinearGradient(0, 0, 600, height);
    bg.addColorStop(0, bgFrom);
    bg.addColorStop(1, bgTo);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, 600, height);
    const gold = skin ? skin.accent : (fallback ? fallback.accent : '#ffe09a');
    const textMain = skin ? skin.text : '#fff';
    const textSub = skin ? skin.sub : '#ffffffcc';
    const label = (value, x, y, size, color = textMain, weight = 700, font = 'system-ui, "Apple SD Gothic Neo", "Noto Sans CJK KR", sans-serif') => {
      ctx.font = weight + ' ' + size + 'px ' + font;
      ctx.fillStyle = color;
      ctx.fillText(value, x, y, 510);
    };
    label('BAEGU INDEX', 40, 54, 16, gold);
    label('배구지수 회원증', 40, 108, 34, textMain);
    label('Lv.' + Number(card.level), 470, 108, 30, gold);
    if (skin && skin.name) label(skin.name, 40, 132, 15, gold, 700);
    ctx.fillStyle = '#ffffff38'; ctx.fillRect(40, 137, 520, 1);
    label('회원번호', 40, 178, 17, gold);
    lines.forEach((line, i) => label(line, 40, 220 + i * 40, 30, textMain, 700, code ? 'monospace' : undefined));
    const ballsY = 232 + lines.length * 40;
    label('보유 배구공 ' + fmt(card.balls) + '개 · 경험치(EXP) ' + fmt(earned), 40, ballsY, 22, gold, 800);
    label('보유 배구공: 스토어에서 쓸 수 있는 현재 잔액', 40, ballsY + 24, 12, textSub, 500);
    label('경험치(EXP): 레벨 기준 · 스토어에서 써도 줄지 않음', 40, ballsY + 42, 12, textSub, 500);
    honors.forEach((title, i) => {
      const y = ballsY + 84 + i * 42;
      ctx.fillStyle = gold; ctx.beginPath(); ctx.arc(54, y - 7, 12, 0, 2 * Math.PI); ctx.fill();
      label('★', 46, y - 1, 16, skin ? skin.ink : '#704614'); label(title, 80, y, 20, textMain);
    });
    label('회원번호는 다른 사람에게 공개하지 마세요.', 40, height - 30, 16, textSub, 500);
    return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG'))), 'image/png'));
  }

  // 기존 Lv.0 회원증 저장 버튼(beagu-member-stage1-v1.js)이 쓰는 이미지 생성기를 그대로 제공한다.
  window.BeaguMemberCardImage = (card = {}) => memberPng({
    level: Number(card.level) || 0,
    code: String(card.code || card.personal_code || ''),
    balls: Number(card.balls ?? card.total_points ?? 0),
    earned: Number(card.earned ?? card.exp_points ?? card.earned_points ?? card.balls ?? card.total_points ?? 0),
    honors: Array.isArray(card.medals) ? card.medals.filter(Boolean).map(String) : [],
  });

  saveBtn?.addEventListener('click', async () => {
    const summary = state.summary;
    if (!summary || saveBtn.disabled) return;
    saveBtn.disabled = true;
    paintStatus('회원증을 준비하고 있어요…');
    try {
      const applied = equippedDesign();
      const card = {
        level: Number(summary.effective_level ?? summary.level ?? state.level ?? 0),
        code: typeof summary.personal_code === 'string' ? summary.personal_code : '',
        balls: Number(summary.total_points ?? 0),
        earned: Number.isFinite(Number(summary.exp_points)) ? Number(summary.exp_points) : (Number.isFinite(Number(summary.earned_points)) ? Number(summary.earned_points) : Number(summary.total_points ?? 0)),
        honors: honorsFor(summary),
        skin: applied ? Object.assign({ name: applied.name }, applied.png) : null,
      };
      if (document.fonts) await document.fonts.ready.catch(() => {});
      const blob = await memberPng(card);
      const name = '배구지수-회원증.png';
      if (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
        const files = [new File([blob], name, { type: 'image/png' })];
        if (navigator.share && navigator.canShare?.({ files })) {
          try { await navigator.share({ files }); paintStatus('회원증 저장 메뉴를 닫았습니다.'); return; }
          catch (error) { if (error && error.name === 'AbortError') { paintStatus('회원증 저장을 취소했습니다.'); return; } }
        }
      }
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      try { link.href = url; link.download = name; link.hidden = true; document.body.append(link); link.click(); }
      finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000); }
      paintStatus('회원증을 저장했어요.');
    } catch (_) {
      paintStatus('회원증을 저장하지 못했습니다. 다시 시도해 주세요.');
    } finally {
      saveBtn.disabled = false;
    }
  });

  copyNumberBtn?.addEventListener('click', () => { void copyMemberNumber(); });
  inlineCopyBtn?.addEventListener('click', () => { void copyMemberNumber(); });

  copyInviteBtn?.addEventListener('click', async () => {
    let code = state.referralCode;
    if (!code) {
      copyInviteBtn.disabled = true;
      inviteFeedback.textContent = '설문 초대 링크를 만드는 중이에요…';
      try {
        const res = await api('referral_code', { issue: true });
        if (res.ok && typeof res.data?.code === 'string' && res.data.code) {
          code = res.data.code;
          state.referralCode = code;
          paintInvite(state.level);
        } else {
          inviteFeedback.textContent = '설문 초대 링크를 만들지 못했어요. 잠시 후 다시 시도해 주세요.';
          copyInviteBtn.disabled = false;
          return;
        }
      } catch (_) {
        inviteFeedback.textContent = '설문 초대 링크를 만들지 못했어요. 잠시 후 다시 시도해 주세요.';
        copyInviteBtn.disabled = false;
        return;
      }
    }
    const url = inviteUrl(code);
    try { await navigator.clipboard.writeText(url); inviteFeedback.textContent = '설문 초대 링크를 복사했습니다.'; }
    catch (_) { inviteLink.focus(); inviteLink.select(); inviteFeedback.textContent = '링크를 선택했습니다. 직접 복사해 주세요.'; }
  });

  // v2.02.28i: 사이트 입장 초대 링크 — 스토어의 site_invite 동선을 그대로 쓴다.
  copySiteInviteBtn?.addEventListener('click', async () => {
    let code = state.siteInviteCode;
    if (!code) {
      copySiteInviteBtn.disabled = true;
      siteInviteFeedback.textContent = '사이트 초대 링크를 만드는 중이에요…';
      try {
        const res = await api('site_invite', {});
        const next = res.ok && res.data && res.data.ok !== false && typeof res.data.code === 'string' ? res.data.code : '';
        if (next) {
          code = next;
          state.siteInviteCode = code;
          paintInvite(state.level);
        } else {
          siteInviteFeedback.textContent = '사이트 초대 링크를 만들지 못했어요. 잠시 후 다시 시도해 주세요.';
          copySiteInviteBtn.disabled = false;
          return;
        }
      } catch (_) {
        siteInviteFeedback.textContent = '사이트 초대 링크를 만들지 못했어요. 잠시 후 다시 시도해 주세요.';
        copySiteInviteBtn.disabled = false;
        return;
      }
    }
    const url = siteInviteUrl(code);
    try { await navigator.clipboard.writeText(url); siteInviteFeedback.textContent = '사이트 초대 링크를 복사했습니다.'; }
    catch (_) { siteInviteLink.focus(); siteInviteLink.select(); siteInviteFeedback.textContent = '링크를 선택했습니다. 직접 복사해 주세요.'; }
  });

  /* ---- 적립코드 등록(구 공통참여코드) ---- */
  function handleCouponResult(result, token) {
    const coupon = result.coupon || {};
    if (token && /^[a-f0-9]{64}$/.test(token)) {
      const level = Number(coupon.level) || 0;
      setToken(token, level >= 1 ? level : 1);
      state.token = token;
      window.dispatchEvent(new Event('beagu:level-state-change'));
    }
    const total = Number(coupon.total_points) || 0;
    const personalCode = coupon.personal_code || '';
    if (coupon.level_up === true) {
      window.BeaguLevelUp?.celebrate({ from: Number(coupon.level_before) || 0, to: Number(coupon.level) || 1, total, personalCode, reason: 'coupon' });
    } else if (coupon.coupon_granted === true) {
      window.BeaguLevelUp?.notice({
        tone: 'levelup', title: '적립코드가 등록됐어요 🎟️',
        message: '배구공 ' + fmt(coupon.awarded_points) + '개를 받았어요. 지금 보유 배구공은 ' + fmt(total) + '개예요.',
        total, personalCode,
      });
    } else if (coupon.outcome === 'already_coupon') {
      window.BeaguLevelUp?.notice({
        title: '이미 등록한 적립코드예요', message: '적립코드는 회원당 1회만 적립돼요. 지금 보유 배구공은 ' + fmt(total) + '개예요.',
        total, personalCode,
      });
    } else {
      window.BeaguLevelUp?.notice({
        title: '이미 Lv.' + (coupon.level || 1) + ' 이상이에요',
        message: '적립코드는 중복 적립되지 않아요. 지금 보유 배구공은 ' + fmt(total) + '개예요.',
        total, personalCode,
      });
    }
  }

  couponBtn?.addEventListener('click', async () => {
    if (state.busy) return;
    const code = (couponInput.value || '').trim();
    if (!/^[A-Za-z0-9-]{8,120}$/.test(code)) {
      couponStatus.textContent = '적립코드 형식을 확인해 주세요.';
      return;
    }
    state.busy = true;
    couponBtn.disabled = true;
    couponStatus.textContent = '적립코드를 확인하고 있어요…';
    try {
      const token = getToken();
      const headers = { 'Content-Type': 'application/json', 'X-Beagu-Survey-Token': surveyToken() };
      if (/^[a-f0-9]{64}$/.test(token)) headers['X-Beagu-Session'] = token;
      const res = await fetch(API, { method: 'POST', cache: 'no-store', headers, body: JSON.stringify({ action: 'login', code }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        couponStatus.textContent = res.status === 401 || res.status === 403
          ? '적립코드를 확인해 주세요.'
          : res.status === 429 ? '요청이 많습니다. 잠시 후 다시 시도해 주세요.' : '서버에 연결할 수 없습니다. 다시 시도해 주세요.';
        return;
      }
      if (!data.coupon) {
        couponStatus.textContent = '적립코드가 확인되지 않았어요. 회원번호라면 위의 회원번호 로그인을 이용해 주세요.';
        return;
      }
      couponInput.value = '';
      couponStatus.textContent = '';
      handleCouponResult(data, data.token || '');
      await load();
    } catch (_) {
      couponStatus.textContent = '서버에 연결할 수 없습니다. 다시 시도해 주세요.';
    } finally {
      state.busy = false;
      couponBtn.disabled = false;
    }
  });

  /* ---- v2.02.05 공용코드(공유) Lv.1 세션 → 회원 전환(새 회원번호, Lv.1·배구공 100 유지) ---- */
  const CRED_KEY = 'beagu-member-card-credential-v1';
  const getCred = () => { try { return localStorage.getItem(CRED_KEY) || ''; } catch (_) { return ''; } };
  function freshCred() {
    const arr = new Uint8Array(32);
    crypto.getRandomValues(arr);
    const value = Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem(CRED_KEY, value); } catch (_) { /* 저장 불가하면 이번 요청에만 쓴다 */ }
    return value;
  }
  async function convertSharedToMember() {
    if (state.busy) return;
    const token = state.token;
    if (!/^[a-f0-9]{64}$/.test(token)) return;
    state.busy = true;
    if (convertBtn) { convertBtn.disabled = true; convertBtn.textContent = '회원번호를 만들고 있어요…'; }
    if (convertStatus) convertStatus.textContent = '';
    try {
      let cred = getCred();
      if (!/^[a-f0-9]{64}$/.test(cred)) cred = freshCred();
      let res = await api('shared_to_member', { credential: cred }, token);
      if (!res.ok && res.status === 401 && String(res.data?.error || '') === 'MEMBER_AUTH_EXPIRED') {
        cred = freshCred();
        res = await api('shared_to_member', { credential: cred }, token);
      }
      if (state.token !== token) { state.busy = false; return; }
      if (res.ok && res.data && res.data.ok !== false && typeof res.data.personal_code === 'string' && res.data.personal_code) {
        // 같은 세션 토큰이 개인 회원 세션으로 결속됐다. 이제 회원증을 그린다.
        setToken(token, 1);
        state.busy = false;
        const note = '회원번호를 만들었어요. 새 회원번호 ' + res.data.personal_code + ' — 꼭 적어 두거나 기억해 주세요.';
        state.statusNote = note;
        setTimeout(() => { if (state.statusNote === note) state.statusNote = ''; }, 12000);
        window.dispatchEvent(new Event('beagu:level-state-change'));
        window.dispatchEvent(new Event('beagu:participation-authenticated'));
        await load();
        paintStatus(state.statusNote || note);
        return;
      }
      state.busy = false;
      const err = String(res.data?.error || '');
      let msg = '회원번호를 만들지 못했어요. 잠시 후 다시 시도해 주세요.';
      if (res.status === 401 || err === 'AUTH_REQUIRED') msg = '적립코드 세션이 만료됐어요. 적립코드를 다시 입력하거나 회원번호로 로그인해 주세요.';
      else if (res.status === 429 || err === 'RATE_LIMITED') msg = '잠시 요청이 많아요. 1분 뒤에 다시 시도해 주세요.';
      else if (res.status === 503 || err === 'CONVERT_UNAVAILABLE' || !res.status) msg = '지금은 회원번호를 만들 수 없어요. 잠시 후 다시 시도해 주세요.';
      if (convertStatus) convertStatus.textContent = msg;
      if (convertBtn) { convertBtn.disabled = false; convertBtn.textContent = '회원번호 만들기'; }
    } catch (_) {
      if (state.token !== token) { state.busy = false; return; }
      state.busy = false;
      if (convertStatus) convertStatus.textContent = '연결을 확인하고 다시 시도해 주세요.';
      if (convertBtn) { convertBtn.disabled = false; convertBtn.textContent = '회원번호 만들기'; }
    }
  }
  convertBtn?.addEventListener('click', () => { void convertSharedToMember(); });

  issueBtn?.addEventListener('click', async () => {
    if (state.memberNumberBusy) return;
    const token = state.token;
    if (!/^[a-f0-9]{64}$/.test(token)) { paintStatus('회원번호로 다시 로그인해 주세요.'); return; }
    state.memberNumberBusy = true;
    state.memberNumberShowIssue = true;
    if (state.summary) render(state.summary, state.verified, state.store);
    paintStatus('회원번호를 발급하고 있어요…');
    const issued = await requestMemberNumber(token);
    if (token !== state.token) { state.memberNumberBusy = false; return; }
    state.memberNumberBusy = false;
    if (issued.code) {
      // ③ 성공하면 회원번호를 담아 회원증을 다시 그린다.
      state.memberNumberCodes.set(token, issued.code);
      if (state.summary) state.summary.personal_code = issued.code;
      if (state.summary) render(state.summary, state.verified, state.store);
      paintStatus('회원번호를 발급받았어요. 본인만 보관해 주세요.');
    } else {
      if (state.summary) render(state.summary, state.verified, state.store);
      paintStatus(issued.message);
    }
  });

  const switchBtn = byId('memberCardSwitchBtn');
  switchBtn?.addEventListener('click', () => window.dispatchEvent(new Event('beagu:participation-open')));
  const logoutBtn = byId('memberCardLogoutBtn');
  logoutBtn?.addEventListener('click', () => {
    const feedback = byId('memberCardAuthFeedback');
    window.dispatchEvent(new Event('beagu:participation-open'));
    const logout = document.getElementById('beaguParticipationLogout');
    if (logout) { logout.click(); if (feedback) feedback.textContent = '이 브라우저의 인증을 해제했어요.'; }
    else if (feedback) feedback.textContent = '상단 회원번호 배지에서 인증을 해제할 수 있어요.';
  });

  loginBtn?.addEventListener('click', () => window.dispatchEvent(new Event('beagu:participation-open')));
  window.addEventListener('beagu:level-state-updated', (event) => {
    if (event?.detail?.status === 'checking') return;
    void load();
  });
  window.addEventListener('beagu:participation-authenticated', () => { void load(); });
  window.addEventListener('beagu:attendance-awarded', () => { void load(); });
  window.addEventListener('beagu:participation-logged-out', () => { void load(); });
  window.addEventListener('pageshow', (event) => { if (event.persisted) void load(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && state.summary) void load(); });

  // v2.02.30d(석담님 지시): 회원증 아래 「경험치 모으는 방법」 버튼 — 해당 안내 칸(접힌 details)을 열고 그 자리로 이동한다.
  document.querySelectorAll('[data-mc-earn-open]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const panel = byId(btn.dataset.mcEarnOpen);
      if (!panel) return;
      if (panel.tagName === 'DETAILS') panel.open = true;
      const focus = btn.dataset.mcEarnFocus ? byId(btn.dataset.mcEarnFocus) : null;
      (focus || panel).scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  });
  // 첫 상태 확인: 토큰이 있으면 배지 검증 이벤트를 기다리지 않고 바로 불러온다.
  void load(true);
})();
