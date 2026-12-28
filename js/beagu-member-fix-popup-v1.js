/* v2.02.32 (석담님 2026-12-28 11:54) · home 첫 팝업을 「회원번호 찾기」 입구로 개편.
 * 기존 긴 안내 목록을 없애고, 팝업에서 바로 「회원번호 찾기」 전용 창을 연다.
 * 회원번호 찾기 창(js/beagu-member-finder-v1.js)은 이 스크립트가 필요할 때 동적으로 불러온다.
 * 닫히면 beagu:member-fix-popup-done 이벤트로 guide popup에 순서를 넘긴다.
 * '오늘 하루 닫기'는 기존 안내 팝업과 같은 localStorage 날짜 방식으로 기억한다.
 * 자동 표시는 실제 서비스(baeguindex.com)에서만. 시험·미리보기에서는
 * localStorage['beagu-member-fix-popup-force'] = '1'일 때만 보인다. */
(() => {
  'use strict';
  if (window.self !== window.top) return;
  const dialog = document.getElementById('beaguMemberFixPopup');
  if (!dialog || typeof dialog.showModal !== 'function') { window.__beaguMemberFixPopupPending = false; return; }
  // v2.02.32: 팝업 내용을 「회원번호 찾기」 입구로 바꾼다(기존 긴 목록 안내 제거).
  const FINDER_SRC = 'js/beagu-member-finder-v1.js?v=20261228-v202232b';
  dialog.setAttribute('aria-labelledby', 'beaguMemberFixPopupTitle');
  dialog.innerHTML =
    '<p class="beagu-fix-popup-brand">BAEGU<b>INDEX</b></p>' +
    '<h2 id="beaguMemberFixPopupTitle">회원번호를 잊으셨나요?</h2>' +
    '<p class="beagu-fix-popup-body">적립코드 · 참여 학교와 시기 · 옛 초대링크 중 아는 방법으로 회원번호를 찾아드려요.</p>' +
    '<div class="beagu-fix-popup-actions">' +
      '<button type="button" id="beaguMemberFixPopupFind" style="display:flex;align-items:center;justify-content:center;min-height:52px;padding:12px 16px;border-radius:14px;border:0;background:#173858;color:#fff;font:inherit;font-size:15px;font-weight:850;cursor:pointer;text-decoration:none">회원번호 찾기 →</button>' +
    '</div>' +
    '<div class="beagu-fix-popup-dismiss">' +
      '<button id="beaguMemberFixPopupDismissDay" type="button">오늘 하루 닫기</button>' +
      '<button id="beaguMemberFixPopupClose" type="button">닫기</button>' +
    '</div>';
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
  let finished = false, openingFinder = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    window.__beaguMemberFixPopupPending = false;
    // v2.02.33: 「회원번호 찾기 →」로 닫을 때는 다음 안내 팝업(beaguGuidePopup)을 겹쳐 띄우지 않는다.
    if (openingFinder) return;
    window.dispatchEvent(new Event('beagu:member-fix-popup-done'));
  };
  const shut = () => { if (dialog.open) dialog.close(); };
  const dismissDay = document.getElementById('beaguMemberFixPopupDismissDay');
  const close = document.getElementById('beaguMemberFixPopupClose');
  const find = document.getElementById('beaguMemberFixPopupFind');
  close?.addEventListener('click', shut);
  dismissDay?.addEventListener('click', () => {
    try { localStorage.setItem(dismissKey, JSON.stringify({ date: today() })); } catch { /* ignore */ }
    shut();
  });
  // 「회원번호 찾기 →」: 이 팝업을 닫고 전용 창을 연다. 스크립트는 그때 처음 불러온다.
  let finderLoader = null;
  function openFinder() {
    if (window.BeaguMemberFinder) { try { window.BeaguMemberFinder.open(); } catch { /* ignore */ } return; }
    if (!finderLoader) {
      finderLoader = document.createElement('script');
      finderLoader.src = FINDER_SRC;
      finderLoader.defer = true;
      finderLoader.setAttribute('data-beagu-member-finder', '1');
      finderLoader.onload = () => { if (window.BeaguMemberFinder) window.BeaguMemberFinder.open(); };
      document.head.appendChild(finderLoader);
    } else {
      setTimeout(openFinder, 120);
    }
  }
  find?.addEventListener('click', () => { openingFinder = true; shut(); openFinder(); });
  dialog.addEventListener('close', finish);
  // 배경(바깥) 탭으로도 닫는다 — 팝업이 뒤의 링크 탭을 가로채지 않도록.
  dialog.addEventListener('click', (event) => { if (event.target === dialog) shut(); });
  dialog.querySelectorAll('a[href]').forEach((a) => a.addEventListener('click', () => shut()));
  try { dialog.showModal(); } catch { window.__beaguMemberFixPopupPending = false; finish(); }
})();
