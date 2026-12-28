/* 플레이 허브(games.html) 게임 카드의 레벨 잠금 — 화면 표시만 담당한다.
 * 실제 게임 입장은 각 게임 페이지의 서버 검증 게이트가 판정한다.
 * 현재 레벨은 beagu-level-state-v1.js가 칠한 #beaguLevelState dataset을 읽는다
 * (expLevel 3 → Lv.3, 그 밖에는 accountLevel/level; 확인 중·확인 불가는 0으로 보아 Lv.1 이상을 잠근다).
 */
(() => {
  'use strict';
  const indicator = document.getElementById('beaguLevelState');
  if (!indicator) return;
  const cards = Array.from(document.querySelectorAll('.playground-card[data-status="available"][data-required-level]'));
  if (!cards.length) return;

  const LOCK_HINTS = {
    1: 'Lv.1은 설문 1스테이지 참여(경험치 100 EXP)나 적립코드 등록으로 열려요.',
    2: 'Lv.2는 경험치 200 EXP를 모으면 열려요. 설문 2~5스테이지 참여·동료 초대·적립코드로 올릴 수 있어요.',
    3: 'Lv.3은 경험치 400 EXP를 모으면 열려요. 설문·동료 초대·주관식 정보 댓글로 경험치를 모아요.'
  };

  function currentLevel() {
    const data = indicator.dataset || {};
    const level = Number(data.level);
    if (data.level === undefined || data.level === '' || data.level === 'checking' || data.level === 'error' || !Number.isFinite(level)) return 0;
    const account = Number(data.accountLevel) || 0;
    const exp = Number(data.expLevel) || 0;
    let current = Math.max(level, account, exp >= 3 ? 3 : 0);
    // 임시(provisional) Lv.2는 게임 페이지의 서버 게이트와 같이 Lv.2 게임을 열지 않는다.
    if (data.provisional === 'true' && current === 2) current = 1;
    return current;
  }

  const originals = new Map();
  for (const card of cards) {
    const primary = card.querySelector('.playground-primary');
    originals.set(card, primary ? {
      label: primary.textContent,
      aria: primary.getAttribute('aria-label') || ''
    } : null);
  }

  function lock(card, required) {
    if (card.dataset.locked === 'true') return;
    card.dataset.locked = 'true';
    card.classList.add('is-level-locked');
    const title = (card.querySelector('h3')?.textContent || '게임').trim();
    const primary = card.querySelector('.playground-primary');
    const hint = document.createElement('p');
    hint.className = 'playground-lock-hint';
    hint.id = 'playgroundLockHint-' + (card.dataset.game || required);
    hint.appendChild(document.createTextNode((LOCK_HINTS[required] || ('Lv.' + required + '가 필요해요.')) + ' '));
    const link = document.createElement('a');
    link.href = 'levels.html';
    link.textContent = '레벨 안내';
    hint.appendChild(link);
    if (primary) {
      // href는 그대로 둔다(beagu-court-tidy-v1110.js의 school_id 부착과 공존). 대신 클릭·키 입력을 막고 aria-disabled로 잠김을 알린다.
      primary.setAttribute('aria-disabled', 'true');
      primary.setAttribute('tabindex', '-1');
      primary.setAttribute('aria-describedby', hint.id);
      primary.setAttribute('aria-label', title + ' — Lv.' + required + '가 필요해 잠김');
      primary.textContent = '🔒 Lv.' + required + ' 필요';
    }
    const actions = card.querySelector('.playground-actions');
    if (actions && actions.parentNode) actions.parentNode.insertBefore(hint, actions);
    else (card.querySelector('.playground-content') || card).appendChild(hint);
    const art = card.querySelector('.playground-art');
    if (art) {
      const icon = document.createElement('span');
      icon.className = 'playground-lock-icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = '🔒';
      art.appendChild(icon);
    }
  }

  function unlock(card) {
    if (card.dataset.locked !== 'true') return;
    delete card.dataset.locked;
    card.classList.remove('is-level-locked');
    const original = originals.get(card);
    const primary = card.querySelector('.playground-primary');
    if (primary && original) {
      primary.textContent = original.label;
      if (original.aria) primary.setAttribute('aria-label', original.aria);
      else primary.removeAttribute('aria-label');
      primary.removeAttribute('aria-disabled');
      primary.removeAttribute('tabindex');
      primary.removeAttribute('aria-describedby');
    }
    const hint = card.querySelector('.playground-lock-hint');
    if (hint) hint.remove();
    const icon = card.querySelector('.playground-lock-icon');
    if (icon) icon.remove();
  }

  function apply() {
    const level = currentLevel();
    for (const card of cards) {
      const required = Number(card.dataset.requiredLevel);
      if (!Number.isFinite(required)) continue;
      if (required > level) lock(card, required);
      else unlock(card);
    }
  }

  // 잠긴 PLAY는 클릭·보조클릭·키 입력을 막는다.
  const lockedPrimary = target => target && target.closest ? target.closest('.playground-primary[aria-disabled="true"]') : null;
  for (const type of ['click', 'auxclick']) {
    document.addEventListener(type, event => {
      if (lockedPrimary(event.target)) { event.preventDefault(); event.stopPropagation(); }
    }, true);
  }
  document.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (lockedPrimary(event.target)) { event.preventDefault(); event.stopPropagation(); }
  }, true);

  window.addEventListener('beagu:level-state-updated', apply);
  apply();
})();
