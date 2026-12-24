/* v2.01.59 · 공통 레벨업 축하 + 회원증 이동 안내
 * 설문 완료, 적립코드 등록, 앞으로의 배구공 적립(배구공 찾기 게임 등) 어디서든
 * 레벨업(Lv.0→1, Lv.1→2)이 생기면 같은 축하 화면을 띄우고
 * "회원증에서 내 회원번호와 배구공을 확인하세요" 안내와 member-card.html 링크·버튼을 보여 준다.
 * 사용법: window.BeaguLevelUp.celebrate({from, to, total}) 또는
 *         window.dispatchEvent(new CustomEvent('beagu:level-up',{detail:{...}}))
 */
(() => {
  'use strict';
  if (typeof window === 'undefined' || window.BeaguLevelUp) return;

  const MEMBER_CARD_URL = 'member-card.html';
  const STYLE_HREF = 'styles/beagu-levelup-celebration-v1.css?v=20261224-v20159';

  function ensureStyle() {
    if (document.getElementById('beaguLevelUpStyle')) return;
    if (document.querySelector('link[href*="beagu-levelup-celebration-v1.css"]')) return;
    const link = document.createElement('link');
    link.id = 'beaguLevelUpStyle';
    link.rel = 'stylesheet';
    link.href = STYLE_HREF;
    document.head.appendChild(link);
  }

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function fmt(n) {
    const v = Number(n);
    return Number.isFinite(v) ? v.toLocaleString('ko-KR') : '';
  }

  function closeOverlay(overlay, restoreFocus) {
    if (!overlay || !overlay.parentNode) return;
    overlay.classList.remove('is-open');
    overlay.remove();
    document.documentElement.classList.remove('blv-open');
    if (restoreFocus && typeof restoreFocus.focus === 'function') {
      try { restoreFocus.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
    }
  }

  function mount({ tone = 'levelup', title = '', message = '', detail = '', from = null, to = null, total = null, personalCode = '' }) {
    ensureStyle();
    const previous = document.getElementById('beaguLevelUpOverlay');
    if (previous) previous.remove();
    const restoreFocus = document.activeElement;

    const overlay = document.createElement('div');
    overlay.id = 'beaguLevelUpOverlay';
    overlay.className = 'blv-overlay is-open';
    overlay.dataset.tone = tone;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'beaguLevelUpTitle');
    overlay.setAttribute('aria-describedby', 'beaguLevelUpMessage');

    const levelText = to !== null && to !== undefined ? `Lv.${esc(to)}` : '';
    const fromText = from !== null && from !== undefined && Number(from) !== Number(to) ? `Lv.${esc(from)} → ` : '';
    const totalText = total !== null && total !== undefined && Number.isFinite(Number(total))
      ? `<p class="blv-balls" aria-label="보유 배구공">🏐 배구공 <strong>${esc(fmt(total))}개</strong></p>` : '';
    const codeText = personalCode
      ? `<p class="blv-code">내 회원번호 <strong>${esc(personalCode)}</strong></p>` : '';
    const confetti = tone === 'levelup'
      ? Array.from({ length: 14 }, (_, i) => `<i class="blv-confetti" style="--i:${i}"></i>`).join('')
      : '';

    overlay.innerHTML = `
      <div class="blv-card" role="document">
        ${confetti}
        <div class="blv-ball" aria-hidden="true">🏐</div>
        <p class="blv-kicker">${tone === 'levelup' ? 'LEVEL UP' : 'BAEGU INDEX'}</p>
        <h2 id="beaguLevelUpTitle" class="blv-title">${esc(title)}</h2>
        <p id="beaguLevelUpMessage" class="blv-message">${esc(message)}</p>
        ${detail ? `<p class="blv-detail">${esc(detail)}</p>` : ''}
        ${totalText}
        ${codeText}
        <div class="blv-actions">
          <a class="blv-primary" id="beaguLevelUpMemberCardLink" href="${MEMBER_CARD_URL}">내 회원증 확인하기 →</a>
          <button type="button" class="blv-close" id="beaguLevelUpClose">닫기</button>
        </div>
        <p class="blv-note">회원증에서 내 회원번호와 배구공을 확인하세요.</p>
      </div>`;

    document.body.appendChild(overlay);
    document.documentElement.classList.add('blv-open');

    const closeBtn = overlay.querySelector('#beaguLevelUpClose');
    const link = overlay.querySelector('#beaguLevelUpMemberCardLink');
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) closeOverlay(overlay, restoreFocus);
    });
    closeBtn?.addEventListener('click', () => closeOverlay(overlay, restoreFocus));
    overlay.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { event.preventDefault(); closeOverlay(overlay, restoreFocus); }
      if (event.key === 'Tab') {
        const focusables = [link, closeBtn].filter(Boolean);
        if (focusables.length < 2) return;
        const first = focusables[0], last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });
    try { (link || closeBtn)?.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
    return overlay;
  }

  /** 레벨업 축하. detail: {from, to, total, personalCode, reason} */
  function celebrate(detail = {}) {
    const toRaw = Number(detail.to ?? detail.level);
    const to = Number.isFinite(toRaw) && toRaw > 0 ? toRaw : 1;
    const fromRaw = Number(detail.from ?? detail.levelBefore);
    const from = Number.isFinite(fromRaw) ? fromRaw : Math.max(0, to - 1);
    const total = detail.total ?? detail.total_points ?? detail.totalPoints ?? null;
    const personalCode = typeof detail.personalCode === 'string' ? detail.personalCode : (typeof detail.personal_code === 'string' ? detail.personal_code : '');
    return mount({
      tone: 'levelup',
      title: `축하합니다! Lv.${to} 달성 🎉`,
      message: `${from} → Lv.${to}로 올라갔어요. 회원증에서 내 회원번호와 배구공을 확인하세요.`,
      detail: detail.detail || '',
      from, to, total, personalCode,
    });
  }

  /** 레벨업이 아닌 결과(이미 등록된 적립코드, 이미 Lv.1 이상 등) 안내. */
  function notice(detail = {}) {
    return mount({
      tone: detail.tone || 'notice',
      title: detail.title || '안내',
      message: detail.message || '',
      detail: detail.detail || '',
      total: detail.total ?? null,
      personalCode: typeof detail.personalCode === 'string' ? detail.personalCode : '',
    });
  }

  window.BeaguLevelUp = Object.freeze({
    MEMBER_CARD_URL,
    celebrate,
    notice,
    close() { closeOverlay(document.getElementById('beaguLevelUpOverlay'), null); },
  });
  window.addEventListener('beagu:level-up', (event) => celebrate(event?.detail || {}));
  window.addEventListener('beagu:level-up-notice', (event) => notice(event?.detail || {}));
})();
