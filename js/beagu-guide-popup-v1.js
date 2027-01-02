/* Guide popup (v2.00.47): body comes only from the published "popup" notice.
   No session is sent; the endpoint returns published bodies only, and this
   script reads nothing but the popup entry. Unpublished or failed reads
   show nothing. */
(() => {
  'use strict';
  if (window.self !== window.top) return;
  const dialog = document.getElementById('beaguGuidePopup');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  const num = document.getElementById('beaguGuidePopupNum');
  const sub = document.getElementById('beaguGuidePopupSub');
  const title = document.getElementById('beaguGuidePopupTitle');
  const body = document.getElementById('beaguGuidePopupBody');
  const foot = document.getElementById('beaguGuidePopupFoot');
  const go = document.getElementById('beaguGuidePopupGo');
  const dismissDay = document.getElementById('beaguGuidePopupDismissDay');
  const close = document.getElementById('beaguGuidePopupClose');
  if (!num || !sub || !title || !body || !foot || !go || !dismissDay || !close) return;
  const endpoint = SUPABASE_URL + '/functions/v1/beagu-notice-audience-v1';
  const dismissKey = 'beagu-guide-popup-dismissed-v1';
  const today = () => {
    const now = new Date();
    return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') +
      '-' + String(now.getDate()).padStart(2, '0');
  };
  const dismissedToday = revision => {
    try {
      const saved = JSON.parse(localStorage.getItem(dismissKey) || 'null');
      return saved && saved.date === today() && saved.revision === revision;
    } catch { return false; }
  };
  let revision = null;
  const shut = () => { if (dialog.open) dialog.close(); };
  close.addEventListener('click', shut);
  dismissDay.addEventListener('click', () => {
    try { localStorage.setItem(dismissKey, JSON.stringify({ date: today(), revision })); } catch {}
    shut();
  });
  go.addEventListener('click', shut);
  // v2.02.05: 배경(바깥) 탭으로도 닫는다 — 팝업이 뒤의 링크 탭을 가로채지 않도록.
  dialog.addEventListener('click', (event) => { if (event.target === dialog) shut(); });
  const start = async () => {
    try {
      const response = await fetch(endpoint, {
        method: 'POST', cache: 'no-store', credentials: 'omit',
        signal: AbortSignal.timeout(8000),
        headers: { apikey: SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'public_read' })
      });
      if (!response.ok) return;
      const data = await response.json();
      const popup = Array.isArray(data.notices)
        ? data.notices.find(n => n.audience === 'popup' && typeof n.body === 'string' && n.body.trim())
        : null;
      if (!popup || !Number.isSafeInteger(popup.revision)) return;
      revision = popup.revision;
      if (dismissedToday(revision)) return;
      const lines = popup.body.split('\n').map(line => line.trim()).filter(Boolean);
      if (lines.length >= 7) {
        const splitAt = lines[0].lastIndexOf(' ');
        num.textContent = splitAt > 0 ? lines[0].slice(0, splitAt) : lines[0];
        if (splitAt > 0) {
          const tail = document.createElement('span');
          tail.textContent = lines[0].slice(splitAt);
          num.appendChild(tail);
        }
        sub.textContent = lines[1];
        title.textContent = lines[2];
        body.textContent = lines.slice(3, 5).join('\n');
        foot.textContent = lines.slice(5).join('\n');
      } else {
        title.textContent = '안내';
        body.textContent = popup.body;
      }
      // A slow public notice must not cover the menu or the first-visit tour.
      const showWhenReady = () => {
        const active = document.querySelector('.beagu-tour-layer[open],#beaguPocketDrawer[open]');
        if (active) {
          active.addEventListener('close', showWhenReady, {once:true});
          return;
        }
        if (dialog.isConnected && !dialog.open && !dismissedToday(revision)) dialog.showModal();
      };
      showWhenReady();
    } catch { /* 안내 팝업은 실패 시 조용히 표시하지 않는다. */ }
  };
  // v2.02.05: 홈 팝업 2단 — 회원증 오류 해결 안내(beaguMemberFixPopup)가 닫힌 뒤에 이 팝업을 띄운다.
  // beagu-member-fix-popup-v1.js가 먼저 실행(defer 순서)되어 __beaguMemberFixPopupPending을 남긴다.
  if (window.__beaguMemberFixPopupPending === true) window.addEventListener('beagu:member-fix-popup-done', () => { void start(); }, { once: true });
  else void start();
})();
