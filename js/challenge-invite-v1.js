/* v2.02.30d 로컬 배치 22차 — 챌린지 「나의 전용 초대 링크」 복구 (석담님 22:44 지시, 3.0까지 기다리지 않음)
 *
 * 회원증 화면의 사이트 입장 초대(site_invite)와 같은 beagu-level-api / beagu_site_invite_v1 을 쓴다.
 * Lv.1 이상 개인 회원: 1인 1코드(10자리) → https://baeguindex.com/?site_ref=CODE
 * 초대받은 동료가 그 링크로 처음 들어오면 1명당 +10 배구공(SITE_INVITE).
 */
(() => {
  'use strict';
  const block = document.getElementById('challengeSiteInvite');
  if (!block) return;
  const link = document.getElementById('challengeSiteInviteLink');
  const copyBtn = document.getElementById('copyChallengeSiteInvite');
  const feedback = document.getElementById('challengeSiteInviteFeedback');
  if (!link || !copyBtn || !feedback) return;

  const API = (typeof SUPABASE_URL === 'string' && SUPABASE_URL ? SUPABASE_URL : 'https://snvzwrexuqavnfvzgxqj.supabase.co') + '/functions/v1/beagu-level-api';
  const KEY = 'beagu-level-session-v1';
  let code = '';
  let loading = false;
  let lastToken = '';

  const siteInviteUrl = c => (c ? 'https://baeguindex.com/?site_ref=' + encodeURIComponent(c) : '');
  const token = () => { try { return localStorage.getItem(KEY) || ''; } catch (_) { return ''; } };

  function setBusy(on) { copyBtn.disabled = on || !code; }

  async function load() {
    const t = token();
    if (!/^[a-f0-9]{64}$/.test(t)) {
      code = '';
      link.value = '';
      link.placeholder = '회원번호로 로그인하면 만들어져요';
      copyBtn.disabled = true;
      feedback.textContent = '회원번호로 로그인하면 초대 링크가 만들어져요.';
      lastToken = '';
      return;
    }
    if (loading || (code && t === lastToken)) return;
    loading = true;
    setBusy(true);
    feedback.textContent = '초대 링크를 확인하고 있어요.';
    try {
      const res = await fetch(API, {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-Beagu-Session': t },
        body: JSON.stringify({ action: 'site_invite' }),
      });
      const data = await res.json().catch(() => ({}));
      if (data && typeof data.code === 'string' && /^[A-HJ-NP-Z2-9]{10}$/.test(data.code)) {
        code = data.code;
        lastToken = t;
        link.value = siteInviteUrl(code);
        copyBtn.disabled = false;
        feedback.textContent = '동료가 이 링크로 처음 들어오면 1명당 +10 🏐';
      } else {
        code = '';
        link.value = '';
        link.placeholder = '';
        copyBtn.disabled = true;
        const err = String((data && data.error) || '');
        if (err === 'MEMBER_REQUIRED') feedback.textContent = '내 회원번호로 로그인하면 초대 링크가 만들어져요.';
        else if (err === 'LV1_REQUIRED' || res.status === 403) feedback.textContent = '초대 링크는 Lv.1부터 만들 수 있어요.';
        else if (res.status === 401 || err === 'AUTH_REQUIRED') feedback.textContent = '로그인이 풀렸어요. 회원번호로 다시 로그인해 주세요.';
        else feedback.textContent = '초대 링크를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
      }
    } catch (_) {
      feedback.textContent = '초대 링크를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
      setBusy(false);
    } finally {
      loading = false;
    }
  }

  copyBtn.addEventListener('click', async () => {
    if (!code) return;
    const url = siteInviteUrl(code);
    try {
      await navigator.clipboard.writeText(url);
      feedback.textContent = '초대 링크를 복사했어요.';
    } catch (_) {
      link.focus();
      link.select();
      feedback.textContent = '링크를 선택했어요. 직접 복사해 주세요.';
    }
  });

  // details 를 처음 열 때 불러온다(접힌 상태에서 호출을 아낀다).
  block.addEventListener('toggle', () => { if (block.open) load(); });
  if (block.open) load();
  window.addEventListener('beagu:level-state-change', () => { code = ''; if (block.open) load(); });
})();
