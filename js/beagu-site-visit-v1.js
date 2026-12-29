/* v2.02.28n · 사이트 입장 초대(?site_ref=CODE) 방문 기록
 * https://baeguindex.com/?site_ref=CODE 로 들어오면 beagu-level-api site_visit 을 호출한다.
 * v2.02.33c(로컬 배치 34차 · 석담님 지시 #120): 홍보 확산 방지 장치(기기 중복 전송 차단 · 방문자 1명 1회) 철회 —
 * - localStorage 의 '이미 보낸 코드' 기억(기기 중복 차단)을 없애고 들어올 때마다 보낸다.
 * - 자동화/테스트 브라우저(navigator.webdriver)와 형식이 맞지 않는 코드는 조용히 무시한다.
 * - 실패해도 화면·대화를 막지 않는다.
 */
(() => {
  'use strict';
  const API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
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
  function sessionToken() {
    try {
      const token = localStorage.getItem('beagu-level-session-v1') || localStorage.getItem('beagu-member-login-session-v2') || '';
      return HEX64.test(token) ? token : '';
    } catch (_) { return ''; }
  }

  const code = siteRefCode();
  if (!code) return;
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
