/* v2.02.28n · 홈 볼리 아바타(#bolly-avatar) 더블 클릭 / 모바일 더블 터치 → 보유 볼리 디자인 선택 시트
 * - 단일 클릭 인사(bollyLaughBriefly)는 그대로 두고, 350ms 안의 연속 탭·dblclick 에서만 연다.
 * - 보유 스킨 = bolly_base + store_summary.items 중 owned===true 인 bolly_* 스킨.
 * - 스킨을 누르면 BeaguBollySkins.setSkin(id) 즉시 적용 + beagu-level-api store_equip_bolly 저장(로그인 시).
 * - ESC · 바깥 클릭 · × 로 닫는다. 실패해도 화면을 막지 않는다.
 */
(() => {
  'use strict';
  const API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
  const avatar = document.getElementById('bolly-avatar');
  if (!avatar) return;
  const skins = () => window.BeaguBollySkins || null;
  const baseSkin = () => skins()?.byId?.('bolly_base') || { id: 'bolly_base', name: '기본 볼리', tagline: '크림빛 배구공 볼리 · 무료 기본' };
  const getToken = () => {
    try {
      const t = localStorage.getItem('beagu-level-session-v1') || localStorage.getItem('beagu-member-login-session-v2') || '';
      return /^[a-f0-9]{64}$/.test(t) ? t : '';
    } catch (_) { return ''; }
  };
  function toast(text) {
    try {
      let el = document.getElementById('beaguBollyPickerToast');
      if (!el) {
        el = document.createElement('div');
        el.id = 'beaguBollyPickerToast';
        el.setAttribute('role', 'status');
        el.setAttribute('aria-live', 'polite');
        el.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483000;max-width:calc(100vw - 32px);padding:10px 16px;border-radius:999px;background:#182c57;color:#fff;font-size:13px;font-weight:700;line-height:1.5;text-align:center;box-shadow:0 8px 22px rgba(15,23,42,.28);word-break:keep-all';
        document.body.append(el);
      }
      el.textContent = text;
      clearTimeout(toast.timer);
      toast.timer = setTimeout(() => { el.remove(); }, 2600);
    } catch (_) { /* 토스트 실패는 무시 */ }
  }

  let dialog = null;
  let lastOpenAt = 0;
  let lastTapAt = 0;

  function closePicker(returnFocus) {
    if (!dialog) return;
    const d = dialog;
    dialog = null;
    d.remove();
    if (returnFocus) { try { avatar.focus({ preventScroll: true }); } catch (_) {} }
  }

  function skinCard(id, isCurrent, canEquip) {
    const info = skins()?.byId?.(id) || baseSkin();
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'beagu-bolly-pick-card' + (isCurrent ? ' is-current' : '');
    btn.dataset.bollyPickSkin = id;
    btn.setAttribute('aria-pressed', isCurrent ? 'true' : 'false');
    btn.setAttribute('aria-label', info.name + (isCurrent ? ' · 적용 중' : ' · 적용하기'));
    const art = document.createElement('span');
    art.className = 'beagu-bolly-pick-art';
    art.setAttribute('aria-hidden', 'true');
    art.innerHTML = skins()?.svgString ? skins().svgString(id, 'idle') : '';
    const name = document.createElement('span');
    name.className = 'beagu-bolly-pick-name';
    name.textContent = info.name || id;
    const badge = document.createElement('span');
    badge.className = 'beagu-bolly-pick-badge';
    badge.textContent = isCurrent ? '적용 중' : '적용하기';
    btn.append(art, name, badge);
    btn.disabled = !canEquip;
    btn.addEventListener('click', () => { void chooseSkin(id, info.name || id); });
    return btn;
  }

  async function loadStore() {
    const token = getToken();
    if (!token) return { loggedIn: false, owned: ['bolly_base'], equipped: skins()?.current?.() || 'bolly_base' };
    try {
      const res = await fetch(API, {
        method: 'POST', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-Beagu-Session': token },
        body: JSON.stringify({ action: 'store_summary' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || data.ok === false) throw Error('STORE_UNAVAILABLE');
      const items = Array.isArray(data.items) ? data.items : [];
      const owned = ['bolly_base', ...items.filter((i) => i && i.owned === true && /^bolly_[a-z0-9_]+$/.test(String(i.item_id || '')))
        .map((i) => i.item_id).filter((id) => id !== 'bolly_base')];
      const equipped = typeof data.equipped_bolly_skin === 'string' && data.equipped_bolly_skin ? data.equipped_bolly_skin : (skins()?.current?.() || 'bolly_base');
      return { loggedIn: true, owned, equipped };
    } catch (_) {
      return { loggedIn: true, owned: ['bolly_base'], equipped: skins()?.current?.() || 'bolly_base', error: true };
    }
  }

  async function chooseSkin(id, name) {
    if (dialog) dialog.dataset.busy = '1';
    const token = getToken();
    if (skins()?.setSkin) skins().setSkin(id);
    if (!token) {
      closePicker(true);
      toast('이 브라우저에서만 볼리 캐릭터를 바꿨어요. 회원번호로 로그인하면 어디서나 유지돼요.');
      return;
    }
    try {
      const res = await fetch(API, {
        method: 'POST', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-Beagu-Session': token },
        body: JSON.stringify({ action: 'store_equip_bolly', item_id: id === 'bolly_base' ? null : id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw Error(String(data.error || 'EQUIP_FAILED'));
      closePicker(true);
      toast(id === 'bolly_base' ? '기본 볼리로 바꿨어요.' : '「' + name + '」로 바꿨어요.');
    } catch (_) {
      closePicker(true);
      toast('볼리 캐릭터를 서버에 저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
    }
  }

  async function openPicker() {
    const now = Date.now();
    if (dialog || now - lastOpenAt < 400) return;
    lastOpenAt = now;
    const store = await loadStore();
    if (dialog) return;
    const current = skins()?.current ? skins().current() : 'bolly_base';
    const owned = store.owned.length ? store.owned : ['bolly_base'];
    if (!owned.includes(current)) owned.push(current);
    const backdrop = document.createElement('div');
    backdrop.className = 'beagu-bolly-picker-backdrop';
    backdrop.dataset.bollyPicker = 'backdrop';
    const sheet = document.createElement('div');
    sheet.className = 'beagu-bolly-picker';
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-labelledby', 'beaguBollyPickerTitle');
    const head = document.createElement('div');
    head.className = 'beagu-bolly-picker-head';
    const title = document.createElement('h2');
    title.id = 'beaguBollyPickerTitle';
    title.textContent = '볼리 캐릭터 바꾸기';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'beagu-bolly-picker-close';
    close.setAttribute('aria-label', '닫기');
    close.textContent = '×';
    close.addEventListener('click', () => closePicker(true));
    head.append(title, close);
    const grid = document.createElement('div');
    grid.className = 'beagu-bolly-picker-grid';
    for (const id of owned) grid.append(skinCard(id, id === current, true));
    const note = document.createElement('p');
    note.className = 'beagu-bolly-picker-note';
    note.textContent = store.loggedIn
      ? '보유한 볼리 캐릭터예요. 누르면 홈·대화·위젯·토스 게임 볼리가 바로 바뀌어요.'
      : '지금은 기본 볼리만 있어요. 회원번호로 로그인하고 스토어에서 다른 캐릭터를 구매하면 여기서 바로 바꿔 입힐 수 있어요.';
    const foot = document.createElement('div');
    foot.className = 'beagu-bolly-picker-foot';
    const link = document.createElement('a');
    link.className = 'beagu-bolly-picker-store';
    link.href = 'store.html#storeBolly';
    link.textContent = '스토어에서 볼리 캐릭터 보기 →';
    foot.append(link);
    sheet.append(head, grid, note, foot);
    backdrop.append(sheet);
    backdrop.addEventListener('pointerdown', (event) => { if (event.target === backdrop) closePicker(true); });
    document.body.append(backdrop);
    dialog = backdrop;
    try { close.focus({ preventScroll: true }); } catch (_) {}
  }

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && dialog) { event.preventDefault(); closePicker(true); }
  });
  // 데스크탑 더블 클릭
  avatar.addEventListener('dblclick', (event) => { event.preventDefault(); void openPicker(); });
  // 모바일 더블 터치(350ms 이내 연속 탭) — dblclick 이 오지 않는 터치 브라우저 대비
  avatar.addEventListener('click', () => {
    const now = Date.now();
    if (now - lastTapAt <= 350) { lastTapAt = 0; void openPicker(); }
    else lastTapAt = now;
  });
})();
