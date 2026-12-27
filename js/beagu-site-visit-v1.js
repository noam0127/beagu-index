/* v2.02.28n · 사이트 입장 초대(?site_ref=CODE) 첫 방문 기록
 * https://baeguindex.com/?site_ref=CODE 로 들어오면 beagu-level-api site_visit 을 1회 호출한다.
 * - localStorage 로 기기 중복 전송을 막는다(이 기기에서 이미 보낸 코드는 다시 보내지 않음 · 최근 20개).
 * - 자동화/테스트 브라우저(navigator.webdriver)와 형식이 맞지 않는 코드는 조용히 무시한다.
 * - 실패해도 화면·대화를 막지 않는다. 적립·자기 초대·방문자 중복 차단의 권위는 서버다.
 */
(() => {
  'use strict';
  const API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
  const SEEN_KEY = 'beagu-site-ref-sent-v1';
  const VISITOR_KEY = 'beagu-site-visit-token-v1';
  const CODE_RE = /^[A-HJ-NP-Z2-9]{10}$/;
  const HEX64 = /^[a-f0-9]{64}$/;

  function siteRefCode() {
    try {
      if (typeof navigator !== 'undefined' && navigator.webdriver === true) return '';
      const params = new URLSearchParams(location.search);
      if (!params.has('site_ref')) return '';
      const code = String(params.get('site_ref') || '').trim().toUpperCase();
      return CODE_RE.test(code) ? code : '';
    } catch (_) { return ''; }
  }
  function randomHex64() {
    const arr = new Uint8Array(32);
    crypto.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  function visitorToken() {
    try {
      const saved = localStorage.getItem(VISITOR_KEY);
      if (HEX64.test(saved || '')) return saved;
    } catch (_) { /* 저장소를 못 쓰면 이번 방문만 보낸다 */ }
    const made = randomHex64();
    try { localStorage.setItem(VISITOR_KEY, made); } catch (_) {}
    return made;
  }
  function sentList() {
    try {
      const raw = localStorage.getItem(SEEN_KEY);
      const list = raw ? JSON.parse(raw) : [];
      return Array.isArray(list) ? list.filter((c) => typeof c === 'string' && CODE_RE.test(c)) : [];
    } catch (_) { return []; }
  }
  function markSent(code) {
    try {
      const next = sentList().slice(-19);
      next.push(code);
      localStorage.setItem(SEEN_KEY, JSON.stringify(next));
    } catch (_) {}
  }
  function sessionToken() {
    try {
      const token = localStorage.getItem('beagu-level-session-v1') || localStorage.getItem('beagu-member-login-session-v2') || '';
      return HEX64.test(token) ? token : '';
    } catch (_) { return ''; }
  }

  const code = siteRefCode();
  if (!code) return;
  if (sentList().includes(code)) return;
  markSent(code);
  const headers = { 'Content-Type': 'application/json' };
  const token = sessionToken();
  if (token) headers['X-Beagu-Session'] = token;
  try {
    void fetch(API, {
      method: 'POST', cache: 'no-store', keepalive: true, headers,
      body: JSON.stringify({ action: 'site_visit', code, visitor: visitorToken() }),
    }).catch(() => {});
  } catch (_) { /* 실패해도 조용히 무시 */ }
})();
