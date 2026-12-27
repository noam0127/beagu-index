/* Lv.2 game visibility gate (teacher-bolly-toss.html). Uses the existing server-verified session.
 * - Lv.2 미만이면 게임을 마운트하지 않는다: 이 스크립트는 잠금 안내만 보여 주고,
 *   화면 상태를 window CustomEvent('beagu:bolly-toss-gate', {detail:{unlocked}})로 알린다.
 *   게임 페이지의 인라인 스크립트가 unlocked일 때만 window.BeaguBollyToss.mount(...)를 부른다.
 * - 레벨 판정은 서버(beagu-level-api verify)가 권위다. level >= 2이고 provisional(옛 임시 Lv.2)이 아닐 때만 연다.
 * - 회원번호는 URL·로그·저장소에 남기지 않는다. 서버가 확인한 뒤 세션 토큰만 저장한다.
 */
(() => {
  'use strict';
  const game = document.getElementById('teacher-bolly-toss-protected');
  const gate = document.getElementById('teacher-bolly-toss-lv2-gate');
  if (!game || !gate) return;

  const sessionKey = 'beagu-level-session-v1';
  const endpoint = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
  const feedback = gate.querySelector('[data-lv2-gate-message]');
  let serial = 0;
  let verifiedToken = '';
  let unlocked = null;

  const loginForm = gate.querySelector('[data-game-lv2-form]');
  const codeInput = loginForm?.querySelector('[data-game-lv2-code]');
  const loginButton = loginForm?.querySelector('[data-game-lv2-submit]');
  const loginMessage = loginForm?.querySelector('[data-game-lv2-message]');
  let loginPending = false;

  const getToken = () => {
    try { return localStorage.getItem(sessionKey) || ''; }
    catch (_) { return ''; }
  };

  function display(open, message) {
    game.hidden = !open;
    gate.hidden = open;
    if (feedback) feedback.textContent = message || 'Lv.2 인증 후 이용할 수 있습니다.';
    if (unlocked === open) return;
    unlocked = open;
    try {
      window.dispatchEvent(new CustomEvent('beagu:bolly-toss-gate', { detail: { unlocked: open } }));
    } catch (_) {}
  }

  async function verify() {
    const request = ++serial;
    const token = getToken();
    if (token !== verifiedToken) display(false, token ? 'Lv.2 인증 상태를 확인하고 있습니다.' : 'Lv.2 인증 후 이용할 수 있습니다.');
    if (!token) { verifiedToken = ''; display(false); return; }
    try {
      const response = typeof window.BeaguVerifyLevelSession === 'function'
        ? await window.BeaguVerifyLevelSession(token)
        : await fetch(endpoint, {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json', 'X-Beagu-Session': token },
          body: JSON.stringify({ action: 'verify' })
        });
      if (request !== serial || getToken() !== token) return;
      if (response.status === 401 || response.status === 403) {
        try { if (getToken() === token) localStorage.removeItem(sessionKey); } catch (_) {}
        verifiedToken = '';
        display(false, 'Lv.2 인증이 만료되었습니다. 다시 인증해 주세요.');
        window.dispatchEvent(new Event('beagu:level-state-change'));
        return;
      }
      if (!response.ok) throw new Error('VERIFY_UNAVAILABLE');
      const result = await response.json();
      if (request !== serial || getToken() !== token) return;
      const level = Number(result?.level);
      if (Number.isInteger(level) && level >= 2 && result?.provisional !== true) {
        verifiedToken = token;
        display(true);
      } else {
        verifiedToken = '';
        display(false, 'Lv.2 인증 후 이용할 수 있습니다.');
      }
    } catch (_) {
      if (request === serial) {
        verifiedToken = '';
        display(false, '인증 상태를 확인할 수 없습니다. 연결 상태를 확인해 주세요.');
      }
    }
  }

  // Keep access codes out of URLs, logs, analytics, and persistent storage.
  // The server returns a short-lived session token only after a valid code is checked.
  loginForm?.addEventListener('submit', async event => {
    event.preventDefault();
    if (loginPending || !codeInput || !loginButton) return;
    const code = codeInput.value.trim();
    if (code.length < 8 || code.length > 120) {
      if (loginMessage) loginMessage.textContent = '회원번호를 8자 이상 입력해 주세요.';
      codeInput.focus();
      return;
    }
    loginPending = true;
    loginButton.disabled = true;
    if (loginMessage) loginMessage.textContent = '인증번호를 확인하고 있습니다.';
    try {
      const response = await fetch(endpoint, {
        method: 'POST', cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'login', code })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || Number(data.level) < 2 || data.provisional === true ||
          typeof data.token !== 'string' || !data.token) throw new Error('LOGIN_FAILED');
      localStorage.setItem(sessionKey, data.token);
      verifiedToken = '';
      void verify();
      codeInput.value = '';
      if (loginMessage) loginMessage.textContent = '인증되었습니다. 게임을 열고 있습니다.';
      window.dispatchEvent(new Event('beagu:level-state-change'));
    } catch (_) {
      if (loginMessage) loginMessage.textContent = 'Lv.2 회원번호를 확인하지 못했습니다. 회원번호 또는 연결 상태를 확인해 주세요.';
    } finally {
      loginPending = false;
      loginButton.disabled = false;
    }
  });

  const verifyIfVisible = () => { if (!document.hidden) void verify(); };
  window.addEventListener('beagu:level-state-change', verify);
  window.addEventListener('beagu:participation-authenticated', verify);
  window.addEventListener('beagu:participation-logged-out', verify);
  window.addEventListener('beagu:challenge-access-granted', verify);
  window.addEventListener('beagu:challenge-access-revoked', verify);
  window.addEventListener('pageshow', event => { if (event.persisted) void verify(); });
  window.addEventListener('focus', verifyIfVisible);
  document.addEventListener('visibilitychange', verifyIfVisible);
  void verify();
})();
