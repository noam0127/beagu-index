/* v2.02.05 · 회원증 오류 해결 안내 팝업 (home.html 전용).
 * 회원증이 안 보이던 문제와 회원번호가 비어 있던 문제를 해결했다는 안내를
 * 기존 '응답 2만건 돌파' 안내 팝업(beaguGuidePopup)보다 먼저 띄운다.
 * 닫히면 beagu:member-fix-popup-done 이벤트로 guide popup에 순서를 넘긴다.
 * '오늘 하루 닫기'는 기존 안내 팝업과 같은 localStorage 날짜 방식으로 기억한다.
 * 배경(바깥) 탭으로도 닫는다 — 팝업이 뒤의 링크 탭을 가로채지 않도록.
 * 자동 표시는 실제 서비스(baeguindex.com)에서만. 시험·미리보기에서는
 * localStorage['beagu-member-fix-popup-force'] = '1'일 때만 보인다. */
(() => {
  'use strict';
  if (window.self !== window.top) return;
  const dialog = document.getElementById('beaguMemberFixPopup');
  if (!dialog || typeof dialog.showModal !== 'function') { window.__beaguMemberFixPopupPending = false; return; }
  let force = false;
  try { force = localStorage.getItem('beagu-member-fix-popup-force') === '1'; } catch { /* storage unavailable */ }
  const live = /(^|\.)baeguindex\.com$/i.test(location.hostname);
  if (!live && !force) { window.__beaguMemberFixPopupPending = false; return; }
  const dismissKey = 'beagu-member-fix-popup-dismissed-v1';
  const today = () => {
    const now = new Date();
    return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  };
  const dismissedToday = () => {
    try {
      const saved = JSON.parse(localStorage.getItem(dismissKey) || 'null');
      return !!saved && saved.date === today();
    } catch { return false; }
  };
  if (dismissedToday()) { window.__beaguMemberFixPopupPending = false; return; }
  window.__beaguMemberFixPopupPending = true;
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    window.__beaguMemberFixPopupPending = false;
    window.dispatchEvent(new Event('beagu:member-fix-popup-done'));
  };
  const shut = () => { if (dialog.open) dialog.close(); };
  const dismissDay = document.getElementById('beaguMemberFixPopupDismissDay');
  const close = document.getElementById('beaguMemberFixPopupClose');
  close?.addEventListener('click', shut);
  dismissDay?.addEventListener('click', () => {
    try { localStorage.setItem(dismissKey, JSON.stringify({ date: today() })); } catch { /* ignore */ }
    shut();
  });
  dialog.addEventListener('close', finish);
  // 배경(바깥) 탭으로도 닫는다 — 팝업이 뒤의 링크 탭을 가로채지 않도록.
  dialog.addEventListener('click', (event) => { if (event.target === dialog) shut(); });
  dialog.querySelectorAll('a[href]').forEach((a) => a.addEventListener('click', () => shut()));
  try { dialog.showModal(); } catch { window.__beaguMemberFixPopupPending = false; finish(); }
})();
