/* v2.02.14 · 공통 레벨업 축하(레벨별 「지금부터 할 수 있는 것」 안내) + 회원증 안내
 * 설문 완료, 적립코드 등록, 앞으로의 배구공 적립(게임 등) 어디서든
 * 레벨업(Lv.0→1, Lv.1→2, Lv.2→3)이 생기면 같은 축하 화면을 띄우고
 * 그 레벨에서 새로 할 수 있는 것을 목록으로 보여 주며
 * 「회원증 확인」 버튼을 함께 제공한다.
 * 2027-01-01: Lv.3(경험치 400 EXP · 내게 맞는 배구지수) 현행화 — 회원증 혜택과 같은
 *   「네온 회원증 디자인(네온 스매시)」「역대 주관식 정보」만 안내한다.
 * 사용법: window.BeaguLevelUp.celebrate({from, to, total, personalCode}) 또는
 *         window.dispatchEvent(new CustomEvent('beagu:level-up',{detail:{...}}))
 */
(() => {
  'use strict';
  if (typeof window === 'undefined' || window.BeaguLevelUp) return;

  const MEMBER_CARD_URL = 'member-card.html';
  const STYLE_HREF = 'styles/beagu-levelup-celebration-v1.css?v=20270101-polish1';

  /* v2.02.26 — 설문 진행 중에는 축하 창을 띄우지 않고 모아 두었다가, 설문을 끝까지 마친 뒤
   * 차례대로(Lv.1 → Lv.2 → Lv.3) 연다. hold() 동안의 celebrate()와 닫힌 뒤 다음 차례는 pending에 쌓인다. */
  let holdDepth = 0;
  const pending = [];

  /* 레벨별 「지금부터 할 수 있는 것」 — 레벨업 축하 창 전용 문구.
   * 레벨 이름은 회원증·레벨 안내(Lv.1 깊이 보기 · Lv.2 함께 넓히기 · Lv.3 내게 맞는 배구지수)와
   * 맞춘다. 경험치 100=Lv.1, 200=Lv.2, 400=Lv.3. */
  const LEVEL_UNLOCKS = Object.freeze({
    1: Object.freeze({
      name: '깊이 보기',
      theme: 'blue',
      unlockTitle: '지금부터 할 수 있는 것',
      perks: Object.freeze([
        Object.freeze({ icon: '📍', title: '우리 지역 설문 결과', desc: '우리 시·군·구의 설문 결과를 볼 수 있어요.' }),
        Object.freeze({ icon: '🏫', title: '개별 학교 문항별 조사값 · 역대 자료', desc: '학교마다 문항별 조사값과 2023~2025 역대 자료까지.' }),
        Object.freeze({ icon: '📊', title: '2026 분야별 지수 8종 · 학교별 분석보고서', desc: '회원번호를 인증하면 열려요.' }),
        Object.freeze({ icon: '💬', title: '볼리 AI 하루 15회', desc: '하루 질문 한도가 5회에서 15회로 늘어요.' }),
      ]),
      nextLabel: '다음 단계 · Lv.2',
      nextText: '동료 1명을 초대하거나 설문을 완주해 배구공 200개를 모으면 ‘함께 넓히기’가 열려요.',
    }),
    2: Object.freeze({
      name: '함께 넓히기',
      theme: 'gold',
      unlockTitle: '지금부터 할 수 있는 것',
      perks: Object.freeze([
        Object.freeze({ icon: '📈', title: '2026 승인 상세자료 · 확장 지표', desc: '공개 가능한 2026 상세자료와 확장 지표까지.' }),
        Object.freeze({ icon: '🧭', title: '학교 MBTI ‘우리 학교 유형’', desc: '16가지 유형으로 우리 학교를 볼 수 있어요.' }),
        Object.freeze({ icon: '👍', title: '참여율 · 좋아요', desc: '학교별 참여율을 보고, 좋아요를 누를 수 있어요.' }),
        Object.freeze({ icon: '🤖', title: 'AI 상담', desc: '나에게 맞춘 AI 상담을 받을 수 있어요.' }),
        Object.freeze({ icon: '💬', title: '볼리 AI 하루 40회', desc: '하루 질문 한도가 15회에서 40회로 늘어요.' }),
      ]),
      nextLabel: '다음 단계 · Lv.3',
      nextText: '설문 1~6스테이지·동료 초대·적립코드로 경험치 400을 모으면 ‘내게 맞는 배구지수’가 열려요.',
    }),
    3: Object.freeze({
      name: '내게 맞는 배구지수',
      theme: 'neon',
      unlockTitle: '지금부터 할 수 있는 것',
      perks: Object.freeze([
        Object.freeze({ icon: '✨', title: '네온 회원증 디자인 ‘네온 스매시’', desc: '스토어에서 네온 회원증 디자인을 구매해 적용할 수 있어요.' }),
        Object.freeze({ icon: '📜', title: '역대 주관식 정보', desc: '학교 상세 하단에서 연도와 AI가 일반화한 한 문장으로 역대 주관식 정보를 읽을 수 있어요.' }),
        Object.freeze({ icon: '🏅', title: 'Lv.2 혜택 모두', desc: '확장 상세자료·학교 MBTI·좋아요·맞춤형 AI 상담을 그대로 이용할 수 있어요.' }),
      ]),
      nextLabel: '최고 레벨',
      nextText: 'Lv.3이 지금 열 수 있는 가장 높은 단계예요. 함께해 주셔서 고마워요.',
    }),
  });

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
    const afterClose = overlay.__beaguAfterClose;
    overlay.classList.remove('is-open');
    overlay.remove();
    document.documentElement.classList.remove('blv-open');
    if (restoreFocus && typeof restoreFocus.focus === 'function') {
      try { restoreFocus.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
    }
    if (typeof afterClose === 'function') {
      try { afterClose(); } catch (_) { /* ignore */ }
    }
  }

  function isOverlayOpen() {
    return !!document.getElementById('beaguLevelUpOverlay');
  }

  function enqueue(kind, detail) {
    pending.push({ kind, detail: detail || {} });
  }

  /* 대기열에서 다음 하나를 연다. 오버레이가 열려 있거나 보류(hold) 중이면 아무것도 하지 않는다. */
  function flushQueue() {
    if (holdDepth > 0 || isOverlayOpen() || !pending.length) return null;
    // 레벨 순서대로(Lv.1 → Lv.2 → Lv.3). 같은 내용은 한 번만 보여 준다.
    const seq = pending.map((item, index) => ({ item, index })).sort((a, b) => {
      const level = (Number(a.item.detail.to ?? a.item.detail.level) || 0) - (Number(b.item.detail.to ?? b.item.detail.level) || 0);
      return level !== 0 ? level : a.index - b.index;
    });
    pending.length = 0;
    pending.push(...seq.map((entry) => entry.item));
    const next = pending.shift();
    const afterClose = () => { flushQueue(); };
    if (next.kind === 'notice') return showNotice(next.detail, { afterClose });
    return showCelebration(next.detail, { afterClose });
  }

  function perkList(info) {
    if (!info || !Array.isArray(info.perks) || !info.perks.length) return '';
    const items = info.perks.map((p) =>
      `<li class="blv-perk">` +
        `<span class="blv-perk-icon" aria-hidden="true">${esc(p.icon || '')}</span>` +
        `<span class="blv-perk-body">` +
          `<span class="blv-perk-title">${esc(p.title)}</span>` +
          `<span class="blv-perk-desc">${esc(p.desc || '')}</span>` +
        `</span>` +
      `</li>`
    ).join('');
    return `
          <section class="blv-unlock" aria-labelledby="beaguLevelUpUnlockTitle">
            <h3 class="blv-unlock-title" id="beaguLevelUpUnlockTitle">${esc(info.unlockTitle || '지금부터 할 수 있는 것')}</h3>
            <ul class="blv-perks">${items}</ul>
          </section>`;
  }

  function mount({ mode = 'levelup', tone = 'levelup', title = '', message = '', detail = '', from = null, to = null, total = null, personalCode = '', afterClose = null }) {
    ensureStyle();
    const previous = document.getElementById('beaguLevelUpOverlay');
    if (previous) previous.remove();
    const restoreFocus = document.activeElement;

    const levelUp = mode === 'levelup';
    const info = levelUp && to !== null && to !== undefined ? (LEVEL_UNLOCKS[to] || null) : null;
    const theme = info ? info.theme : (tone === 'levelup' ? 'gold' : 'blue');

    const levelBadge = to !== null && to !== undefined ? `Lv.${esc(to)}` : '';
    const fromTo = from !== null && from !== undefined && Number(from) !== Number(to) ? `Lv.${esc(from)} → Lv.${esc(to)}` : (to !== null && to !== undefined ? `Lv.${esc(to)}` : '');
    const kicker = levelUp ? `LEVEL UP${fromTo ? ` · ${fromTo}` : ''}` : 'BAEGU INDEX';

    const unlock = levelUp ? perkList(info) : '';
    const next = info
      ? `<p class="blv-next"><strong>${esc(info.nextLabel)}</strong> ${esc(info.nextText)}</p>`
      : '';

    const metaParts = [];
    if (total !== null && total !== undefined && Number.isFinite(Number(total))) {
      metaParts.push(`<p class="blv-balls" aria-label="보유 배구공">🏐 배구공 <strong>${esc(fmt(total))}개</strong></p>`);
    }
    if (personalCode) {
      metaParts.push(`<p class="blv-code">내 회원번호 <strong>${esc(personalCode)}</strong></p>`);
    }
    const meta = metaParts.length ? `<div class="blv-meta">${metaParts.join('')}</div>` : '';

    // v2.02.28i #109: 레벨업 축하 화면에는 버튼을 모두 없애고 하단 「회원증 확인」 하나만 둔다
    // (닫기는 오른쪽 위 ✕·배경 클릭·Esc로 계속 닫힌다). 안내(notice) 모드는 그대로.
    const actions = levelUp && info
      ? `<div class="blv-actions">
            <a class="blv-primary" id="beaguLevelUpMemberCardLink" href="${MEMBER_CARD_URL}">회원증 확인</a>
          </div>`
      : `<div class="blv-actions">
            <a class="blv-primary" id="beaguLevelUpMemberCardLink" href="${MEMBER_CARD_URL}">내 회원증 확인하기 →</a>
            <button type="button" class="blv-close" id="beaguLevelUpClose">닫기</button>
          </div>`;

    const confetti = levelUp
      ? Array.from({ length: 14 }, (_, i) => `<i class="blv-confetti" style="--i:${i}"></i>`).join('')
      : '';

    const overlay = document.createElement('div');
    overlay.id = 'beaguLevelUpOverlay';
    overlay.className = 'blv-overlay is-open';
    overlay.dataset.tone = tone;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'beaguLevelUpTitle');
    overlay.setAttribute('aria-describedby', 'beaguLevelUpMessage');

    overlay.innerHTML = `
      <div class="blv-card" role="document" data-mode="${levelUp ? 'levelup' : 'notice'}" data-theme="${esc(theme)}"${to !== null && to !== undefined ? ` data-level="${esc(to)}"` : ''}>
        ${confetti}
        <button type="button" class="blv-x" id="beaguLevelUpCloseX" aria-label="닫기">✕</button>
        <header class="blv-hero">
          <div class="blv-badge" aria-hidden="true">
            <span class="blv-badge-ball">🏐</span>
            ${levelBadge ? `<span class="blv-badge-lv">${levelBadge}</span>` : ''}
          </div>
          <p class="blv-kicker">${esc(kicker)}</p>
          <h2 id="beaguLevelUpTitle" class="blv-title">${esc(title)}</h2>
          <p id="beaguLevelUpMessage" class="blv-message">${esc(message)}</p>
        </header>
        <div class="blv-body">
          ${detail ? `<p class="blv-detail">${esc(detail)}</p>` : ''}
          ${unlock}
          ${next}
          ${meta}
          ${actions}
          <p class="blv-note">회원증에서 내 회원번호와 배구공을 확인하세요.</p>
        </div>
      </div>`;

    if (typeof afterClose === 'function') overlay.__beaguAfterClose = afterClose;
    document.body.appendChild(overlay);
    document.documentElement.classList.add('blv-open');

    const closeBtn = overlay.querySelector('#beaguLevelUpClose');
    const closeX = overlay.querySelector('#beaguLevelUpCloseX');
    const primary = overlay.querySelector('.blv-primary');
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) closeOverlay(overlay, restoreFocus);
    });
    closeBtn?.addEventListener('click', () => closeOverlay(overlay, restoreFocus));
    closeX?.addEventListener('click', () => closeOverlay(overlay, restoreFocus));
    overlay.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { event.preventDefault(); closeOverlay(overlay, restoreFocus); }
      if (event.key === 'Tab') {
        const focusables = [...overlay.querySelectorAll('a[href], button:not([disabled])')];
        if (focusables.length < 2) return;
        const first = focusables[0], last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    });
    try { (primary || closeBtn || closeX)?.focus({ preventScroll: true }); } catch (_) { /* ignore */ }
    return overlay;
  }

  /** 레벨업 축하(대기열을 거치지 않고 바로 연다 — flushQueue 전용). */
  function showCelebration(detail = {}, options = {}) {
    const toRaw = Number(detail.to ?? detail.level);
    const to = Number.isFinite(toRaw) && toRaw > 0 ? toRaw : 1;
    const fromRaw = Number(detail.from ?? detail.levelBefore);
    const from = Number.isFinite(fromRaw) ? fromRaw : Math.max(0, to - 1);
    const total = detail.total ?? detail.total_points ?? detail.totalPoints ?? null;
    const personalCode = typeof detail.personalCode === 'string' ? detail.personalCode : (typeof detail.personal_code === 'string' ? detail.personal_code : '');
    const info = LEVEL_UNLOCKS[to] || null;
    const title = info ? `축하합니다! Lv.${to} ${info.name} 달성 🎉` : `축하합니다! Lv.${to} 달성 🎉`;
    const message = info
      ? `Lv.${from}에서 Lv.${to}로 올라갔어요. 이제 아래 것들을 바로 할 수 있어요.`
      : `${from} → Lv.${to}로 올라갔어요. 회원증에서 내 회원번호와 배구공을 확인하세요.`;
    return mount({
      mode: 'levelup',
      tone: 'levelup',
      title, message,
      detail: detail.detail || '',
      from, to, total, personalCode,
      afterClose: options?.afterClose || null,
    });
  }

  /** 레벨업 축하. detail: {from, to, total, personalCode, reason}
   *  hold 중이거나 다른 창이 열려 있거나 밀린 차례가 있으면 대기열에 넣고 null을 돌려준다. */
  function celebrate(detail = {}, options = {}) {
    if (holdDepth > 0 || isOverlayOpen() || pending.length) {
      enqueue('levelup', detail);
      return null;
    }
    return showCelebration(detail, options);
  }

  /** 레벨업이 아닌 결과(이미 등록된 적립코드, 이미 Lv.1 이상 등) 안내(대기열을 거치지 않고 바로 연다). */
  function showNotice(detail = {}, options = {}) {
    return mount({
      mode: 'notice',
      tone: detail.tone || 'notice',
      title: detail.title || '안내',
      message: detail.message || '',
      detail: detail.detail || '',
      total: detail.total ?? null,
      personalCode: typeof detail.personalCode === 'string' ? detail.personalCode : '',
      afterClose: options?.afterClose || null,
    });
  }

  function notice(detail = {}, options = {}) {
    if (holdDepth > 0 || isOverlayOpen() || pending.length) {
      enqueue('notice', detail);
      return null;
    }
    return showNotice(detail, options);
  }

  /** 축하를 잠시 보류한다. release()할 때까지는 창을 띄우지 않고 대기열에만 쌓는다. */
  function hold() {
    holdDepth += 1;
  }

  /** 보류를 풀고 대기 중인 축하를 차례대로 연다. */
  function release() {
    if (holdDepth > 0) holdDepth -= 1;
    if (holdDepth === 0) flushQueue();
  }

  /** 여러 축하를 대기열에 넣는다(보류 중이 아니고 창이 닫혀 있으면 바로 차례대로 연다). */
  function queue(list) {
    const items = Array.isArray(list) ? list : [list];
    for (const item of items) {
      if (item && typeof item === 'object') enqueue(item.kind === 'notice' ? 'notice' : 'levelup', item);
    }
    if (holdDepth === 0) return flushQueue();
    return null;
  }

  window.BeaguLevelUp = Object.freeze({
    MEMBER_CARD_URL,
    LEVEL_UNLOCKS,
    celebrate,
    notice,
    hold,
    release,
    queue,
    pendingCount() { return pending.length; },
    close() { closeOverlay(document.getElementById('beaguLevelUpOverlay'), null); },
  });
  window.addEventListener('beagu:level-up', (event) => celebrate(event?.detail || {}));
  window.addEventListener('beagu:level-up-notice', (event) => notice(event?.detail || {}));
})();
