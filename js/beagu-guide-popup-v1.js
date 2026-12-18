/* Guide popup (v2.00.46): body comes only from the published "popup" notice.
   No session is sent; the endpoint returns published bodies only, and this
   script reads nothing but the popup entry. Unpublished or failed reads
   show nothing. */
(() => {
  'use strict';
  if (window.self !== window.top) return;
  const dialog = document.getElementById('beaguGuidePopup');
  if (!dialog || typeof dialog.showModal !== 'function') return;
  const body = document.getElementById('beaguGuidePopupBody');
  const go = document.getElementById('beaguGuidePopupGo');
  const dismissDay = document.getElementById('beaguGuidePopupDismissDay');
  const close = document.getElementById('beaguGuidePopupClose');
  if (!body || !go || !dismissDay || !close) return;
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
  (async () => {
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
      body.textContent = popup.body;
      if (!dialog.open) dialog.showModal();
    } catch { /* 안내 팝업은 실패 시 조용히 표시하지 않는다. */ }
  })();
})();
