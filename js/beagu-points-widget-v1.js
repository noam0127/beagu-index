(() => {
  'use strict';

  const API_URL = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
  const KEY = 'beagu-level-session-v1';
  const MEMBER_KEY = 'beagu-member-login-session-v2';

  const panel = document.getElementById('beaguPointsPanel');
  if (!panel) return;

  const totalEl = document.getElementById('beaguPointsTotal');
  // v2.02.28o: 보유 배구공(total_points)과 누적 배구공(earned_points)을 나란히 기록한다.
  const earnedEl = document.getElementById('beaguPointsEarned');
  const barEl = document.getElementById('beaguPointsProgressBar');
  const fillEl = document.getElementById('beaguPointsProgressFill');
  const hintEl = document.getElementById('beaguPointsHint');
  const ledgerWrap = document.getElementById('beaguPointsLedgerWrap');
  const ledgerList = document.getElementById('beaguPointsLedgerList');
  const copyBtn = document.getElementById('beaguPointsCopyInvite');
  const loginBtn = document.getElementById('beaguPointsLoginBtn');

  let currentReferralCode = '';
  let currentLevel = 0;

  const getToken = () => {
    try {
      return localStorage.getItem(KEY) || localStorage.getItem(MEMBER_KEY) || '';
    } catch (_) {
      return '';
    }
  };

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
    COUPON_LV1: '적립코드 등록 (Lv.2 배구공)',
    TWEET: '트윗 작성', REPLY: '댓글 작성', HEART: '하트', HEART_UNDO: '하트 취소',
    GAME_BALL: '게임 적립 (배구공 찾기·볼리 토스)',
    STORE_SPEND: '스토어 배구공 사용',
    ARCADE_PLAY: '플레이 게임 적립 (배구공만)',
    SITE_INVITE: '사이트 입장 초대 (1명당 +10)',
    STAY_CATCH: '배구공 잡기 (배구공만)',
    REISSUE_LV2: '회원번호 재발급',
    survey_stage_1: '1스테이지 설문 완료',
    survey_stage_2: '2스테이지 설문 완료',
    survey_stage_3: '3스테이지 설문 완료',
    survey_stage_4: '4스테이지 설문 완료',
    survey_stage_5: '5스테이지 설문 완료',
    survey_stage_6: '6스테이지 주관식 서술 보상',
    referral_reward: '유효 초대 보상',
    legacy_lv1_grant: '기존 Lv.1 회원 소급',
    legacy_lv2_grant: '기존 Lv.2 회원 소급',
  };

  // 6스테이지 주관식('현장의 목소리', Q51) 차등 고포인트 기준
  const SUBJECTIVE_TIERS = [
    { key: 'invalid', label: '무효·성의 없음', points: 0, desc: '20자 미만 · 같은 글자·단어 반복 · 의미 없는 나열' },
    { key: 'basic', label: '기본 참여', points: 30, desc: '공백 제외 30자 이상 + 의미 있는 문장' },
    { key: 'faithful', label: '충실 서술', points: 70, desc: '100자 이상 + 학교 분위기·업무·관리자·동료 등 구체적 맥락' },
    { key: 'deep', label: '심층·고품질', points: 120, desc: '250자 이상 + 구체 사례·원인·장단점·신규·전입 교사 조언' },
  ];

  function renderSubjectiveTiers() {
    const list = document.getElementById('beaguPointsTierList');
    if (!list) return;
    list.innerHTML = SUBJECTIVE_TIERS.map((t) =>
      `<li class="beagu-points-tier" data-tier="${t.key}">` +
      `<span class="beagu-points-tier-label">${t.label}</span>` +
      `<span class="beagu-points-tier-desc">${t.desc}</span>` +
      `<strong class="beagu-points-tier-points">${t.points === 0 ? '0' : `+${t.points} EXP·🏐`}</strong>` +
      `</li>`,
    ).join('');
  }

  // v2.02.28p 이원화: 진행 막대와 레벨업 잔여는 경험치(EXP=exp_points, 호환 earned_points) 기준, 큰 숫자는 보유 배구공(total).
  // 2027-01-01: Lv.3(경험치 400 EXP)까지 열려 진행 막대 기준을 400 EXP로 올렸다(회원증 진행 막대와 같은 기준).
  function setPoints(totalPoints, earnedPoints, maxPoints = 400) {
    const total = Math.max(0, Number(totalPoints) || 0);
    const earned = Math.max(0, Number(earnedPoints) || 0);
    const pct = Math.min(100, Math.round((earned / maxPoints) * 100));
    if (totalEl) totalEl.textContent = total.toLocaleString('ko-KR');
    if (earnedEl) earnedEl.textContent = earned.toLocaleString('ko-KR');
    if (fillEl) fillEl.style.width = `${pct}%`;
    if (barEl) {
      barEl.setAttribute('aria-valuenow', String(earned));
      barEl.setAttribute('aria-valuetext', `경험치(EXP) ${earned} (Lv.3 기준 400 EXP 중 ${pct}%)`);
    }
  }

  // Lv.1 이상으로 올라가려면 설문 1스테이지 완료 또는 적립코드 등록(예외)이 필요하다.
  const LEVEL_GATE_REASONS = new Set(['SURVEY_STAGE1', 'COUPON_LV1', 'LEGACY_LV1_GRANT', 'LEGACY_LV2_UPGRADE']);
  function levelGateOpen(data, effLevel) {
    if (Number(effLevel) >= 1) return true;
    const ledger = Array.isArray(data && data.ledger) ? data.ledger : [];
    return ledger.some((item) => LEVEL_GATE_REASONS.has(String(item && (item.reason_code || item.reason) || '')));
  }

  function renderLedger(entries) {
    if (!ledgerWrap || !ledgerList) return;
    if (!Array.isArray(entries) || entries.length === 0) {
      ledgerWrap.hidden = true;
      ledgerList.innerHTML = '';
      return;
    }
    ledgerList.innerHTML = '';
    for (const item of entries.slice(0, 6)) {
      const li = document.createElement('li');
      li.className = 'beagu-points-ledger-item';
      const label = document.createElement('span');
      const reasonKey = item.reason || item.reason_code || '';
      const reason = REASON_LABELS[reasonKey] || reasonKey || '배구공 적립';
      label.textContent = item.created_at
        ? `${reason} · ${String(item.created_at).slice(0, 10)}`
        : reason;
      const delta = document.createElement('span');
      delta.className = 'beagu-points-ledger-delta';
      const pts = Number(item.points ?? item.delta ?? 0);
      const expPts = Number(item.exp_points ?? 0);
      delta.textContent = pts < 0
        ? `${pts} 🏐`
        : (expPts > 0 ? `+${expPts} EXP · +${pts} 🏐` : `+${pts} 🏐`);
      li.appendChild(label);
      li.appendChild(delta);
      ledgerList.appendChild(li);
    }
    ledgerWrap.hidden = false;
  }

  function renderGuest(level) {
    currentLevel = Number(level) || 0;
    const fallback = level === 3 ? 400 : level === 2 ? 200 : level === 1 ? 100 : 0;
    setPoints(fallback, fallback);
    renderLedger([]);
    currentReferralCode = '';
    if (copyBtn) copyBtn.hidden = currentLevel < 1;
    if (loginBtn) loginBtn.hidden = Boolean(getToken());
    if (hintEl) {
      if (level === 3) {
        hintEl.textContent = 'Lv.3(경험치 400 기준) 상태예요. 네온 회원증 디자인(네온 스매시)과 학교 상세 하단의 역대 주관식 정보까지 모든 자료를 이용할 수 있어요.';
      } else if (level === 2) {
        hintEl.textContent = 'Lv.2(경험치 200 기준) 권한이 활성화되어 있어요. 경험치(EXP) 400을 모으면 Lv.3이 열려 네온 회원증 디자인(네온 스매시)과 학교 상세 하단의 역대 주관식 정보를 쓸 수 있어요. 6스테이지 주관식 「현장의 목소리」에 참여하면 최대 +120 EXP를 더 받을 수 있어요.';
      } else if (level === 1) {
        hintEl.textContent = 'Lv.1(경험치 100 기준) 상태예요. 설문 2~6스테이지를 채우거나 유효 초대 1명(+100 EXP)으로 Lv.2에 도달할 수 있어요. 유효 초대는 횟수 제한 없이 1명당 +100 EXP·배구공 100개씩 누적됩니다. 6스테이지 주관식은 입력량·구체성에 따라 최대 +120 EXP! 경험치 400을 모으면 Lv.3이 열려요.';
      } else {
        hintEl.textContent = '1스테이지 설문(13문항)만 마쳐도 경험치 +100 EXP와 배구공 +100개로 바로 Lv.1이 열려요. 설문 2~6스테이지에 이어 참여해 경험치 200을 모으거나 동료 1명을 초대하면 Lv.2로 올라갑니다. 경험치 400을 모으면 Lv.3(네온 회원증·역대 주관식 정보)이 열려요. 적립코드는 회원당 1회, 경험치가 200 미만이면 Lv.2 기준 200까지 부족분만 적립돼요. 게임·화면 배구공은 경험치 없이 배구공만 늘어요. 6스테이지 주관식 「현장의 목소리」는 최대 +120 EXP!';
      }
    }
  }

  async function syncPointsSummary(detail) {
    const token = getToken();
    const level = typeof detail?.level === 'number' ? detail.level : null;
    if (!token) {
      renderGuest(0);
      return;
    }
    if (loginBtn) loginBtn.hidden = true;
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'X-Beagu-Session': token,
        },
        body: JSON.stringify({ action: 'points_summary' }),
      });
      if (!res.ok) {
        renderGuest(level ?? 0);
        return;
      }
      const data = await res.json();
      if (!data || data.ok === false) {
        renderGuest(level ?? 0);
        return;
      }
      const totalPoints = Number(data.total_points ?? data.points ?? (level === 3 ? 400 : level === 2 ? 200 : level === 1 ? 100 : 0));
      const earnedPoints = Number.isFinite(Number(data.exp_points)) ? Number(data.exp_points)
        : (Number.isFinite(Number(data.earned_points)) ? Number(data.earned_points) : totalPoints);
      setPoints(totalPoints, earnedPoints);
      const effLevel = Number(data.effective_level ?? data.level ?? level ?? 0);
      if (hintEl) {
        if (effLevel >= 3) {
          hintEl.textContent = `현재 Lv.${effLevel}(보유 배구공 ${totalPoints}개 · 경험치(EXP) ${earnedPoints})이에요. 네온 회원증 디자인(네온 스매시)과 학교 상세 하단의 역대 주관식 정보까지 모든 자료를 이용할 수 있어요. 유효 초대는 횟수 제한 없이 1명당 +100 EXP·배구공 100개씩 누적됩니다.`;
        } else if (effLevel === 2) {
          const remain = Math.max(0, 400 - earnedPoints);
          hintEl.textContent = `현재 Lv.2(보유 배구공 ${totalPoints}개 · 경험치(EXP) ${earnedPoints})이에요. Lv.3까지 경험치 ${remain} EXP 남았어요. 6스테이지 주관식 「현장의 목소리」로 최대 +120 EXP를 더 받을 수 있고, 유효 초대는 횟수 제한 없이 1명당 +100 EXP·배구공 100개씩 누적됩니다.`;
        } else if (effLevel === 1) {
          const remain = Math.max(0, 200 - earnedPoints);
          hintEl.textContent = `현재 Lv.1(보유 배구공 ${totalPoints}개 · 경험치(EXP) ${earnedPoints})이에요. Lv.2까지 경험치 ${remain} EXP 남았어요(설문 2~6스테이지 추가 참여 또는 유효 초대 1명). 유효 초대는 횟수 제한 없이 +100 EXP씩 누적되고, 6스테이지 주관식은 최대 +120 EXP!`;
        } else if (earnedPoints >= 100 && !levelGateOpen(data, effLevel)) {
          hintEl.textContent = `현재 Lv.0(보유 배구공 ${totalPoints}개 · 경험치(EXP) ${earnedPoints})이에요. 경험치는 100을 넘었지만, Lv.1이 되려면 설문 1스테이지를 마치거나 적립코드를 등록해야 해요(적립코드 등록은 예외).`;
        } else {
          const remain = Math.max(0, 100 - earnedPoints);
          hintEl.textContent = `현재 Lv.0(보유 배구공 ${totalPoints}개 · 경험치(EXP) ${earnedPoints})이에요. 1스테이지 완료 시 ${remain} EXP를 채워 Lv.1이 바로 열립니다. 적립코드는 회원당 1회, 경험치가 200 미만이면 Lv.2 기준 200까지 부족분만 적립돼요. 게임·화면 배구공은 경험치 없이 배구공만 늘어요. 6스테이지 주관식은 최대 +120 EXP!`;
        }
      }
      currentLevel = effLevel;
      if (typeof data.personal_code === 'string' && data.personal_code && hintEl) {
        const head = `내 회원번호 ${data.personal_code} · `;
        if (!hintEl.textContent.startsWith('내 회원번호 ')) hintEl.textContent = head + hintEl.textContent;
      }
      currentReferralCode = typeof data.referral_code === 'string' ? data.referral_code : '';
      if (copyBtn) {
        // 2027-01-02: 회원번호가 있으면 Lv.0부터 초대 링크를 만들 수 있다(서버 RPC 기준) — 레벨로 버튼을 숨기지 않는다.
        copyBtn.hidden = false;
        copyBtn.textContent = currentReferralCode ? '내 초대 링크 복사' : '내 초대 링크 만들기';
      }
      renderLedger(data.ledger || data.entries || []);
    } catch (_) {
      renderGuest(level ?? 0);
    }
  }

  async function ensureReferralCode() {
    if (currentReferralCode) return currentReferralCode;
    const token = getToken();
    if (!token) return '';
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-Beagu-Session': token },
        body: JSON.stringify({ action: 'referral_code', issue: true }),
      });
      if (!res.ok) return '';
      const data = await res.json();
      if (data && typeof data.code === 'string' && data.code) {
        currentReferralCode = data.code;
        return data.code;
      }
    } catch (_) {
      // ignore
    }
    return '';
  }

  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const code = await ensureReferralCode();
      if (!code) {
        copyBtn.textContent = '초대 링크를 만들지 못했어요. 잠시 후 다시 시도해 주세요.';
        setTimeout(() => { copyBtn.textContent = currentReferralCode ? '내 초대 링크 복사' : '내 초대 링크 만들기'; }, 2200);
        return;
      }
      const shareUrl = `${window.location.origin}/participate.html?ref=${encodeURIComponent(code)}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        copyBtn.textContent = '초대 링크 복사됨';
        setTimeout(() => { copyBtn.textContent = '내 초대 링크 복사'; }, 2200);
      } catch (_) {
        copyBtn.textContent = `초대 코드: ${code}`;
      }
    });
  }

  if (loginBtn) {
    loginBtn.addEventListener('click', (event) => {
      event.preventDefault();
      window.dispatchEvent(new CustomEvent('beagu:participation-open', { detail: { targetLevel: 1 } }));
    });
  }

  window.addEventListener('beagu:level-state-updated', (event) => {
    void syncPointsSummary(event?.detail);
  });

  renderSubjectiveTiers();
  renderGuest(0);
})();
