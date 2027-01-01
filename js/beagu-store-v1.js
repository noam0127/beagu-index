/* v2.02.01 · 배구지수 스토어 화면
 * - 회원증 디자인 4종(가격 내림차순: 챔피언 에디션 150 · 네온 스매시 120 · 코트 클래식 90 · 스카이 코트 60)
 * - 가격·보유·적용은 서버(beagu-level-api store_summary / store_purchase / store_equip)가 권위다.
 * - 전자책 4권은 출간 전 자리만 보여 준다(결제 링크 없음 · '출간 준비 중').
 * - 모든 텍스트는 createElement + textContent로만 넣는다.
 */
(() => {
  'use strict';
  const API = 'https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
  const KEY = 'beagu-level-session-v1';
  const MEMBER_KEY = 'beagu-member-login-session-v2';
  const catalog = window.BeaguStoreCatalog;
  const grid = document.getElementById('storeDesignGrid');
  const ebookGrid = document.getElementById('storeEbookGrid');
  const accountText = document.getElementById('storeAccountText');
  const feedback = document.getElementById('storeFeedback');
  const inventorySection = document.getElementById('storeInventorySection');
  const inventoryCount = document.getElementById('storeInventoryCount');
  const inventoryGuest = document.getElementById('storeInventoryGuest');
  const inventoryCardGroup = document.getElementById('storeInventoryCardGroup');
  const inventoryCardGrid = document.getElementById('storeInventoryCardGrid');
  const inventoryBollyGroup = document.getElementById('storeInventoryBollyGroup');
  const inventoryBollyGrid = document.getElementById('storeInventoryBollyGrid');
  const inventoryEmpty = document.getElementById('storeInventoryEmpty');
  const inventoryFeedback = document.getElementById('storeInventoryFeedback');
  // v2.02.33b(로컬 배치 33차) 신규 스토어 3종 — 비교 칸 확장권 · 볼리 질문권 · 피드카드 은은한 꾸미기
  const extrasGrid = document.getElementById('storeExtras');
  const compareSlotGrid = document.getElementById('storeCompareSlotGrid');
  const ticketGrid = document.getElementById('storeTicketGrid');
  const decoGrid = document.getElementById('storeDecoGrid');
  const inventorySlotGroup = document.getElementById('storeInventorySlotGroup');
  const inventorySlotsNote = document.getElementById('storeInventorySlotsNote');
  const inventoryTicketGroup = document.getElementById('storeInventoryTicketGroup');
  const inventoryTicketGrid = document.getElementById('storeInventoryTicketGrid');
  const inventoryDecoGroup = document.getElementById('storeInventoryDecoGroup');
  const inventoryDecoGrid = document.getElementById('storeInventoryDecoGrid');
  const decoApplyPanel = document.getElementById('storeDecoApplyPanel');
  const decoApplyFor = document.getElementById('storeDecoApplyFor');
  const decoSearchInput = document.getElementById('storeDecoSearchInput');
  const decoSearchResults = document.getElementById('storeDecoSearchResults');
  const decoActiveList = document.getElementById('storeDecoActiveList');
  if (!grid || !ebookGrid || !catalog) return;

  const state = { token: '', summary: null, guest: false, busy: false, decoItemId: '', schoolDirectory: [], schoolDirectoryPromise: null };
  const fmt = (n) => Number(n || 0).toLocaleString('ko-KR');
  // v2.02.31a: 네온 스매시(card_neon_smash)는 Lv.3(경험치 400 EXP)부터 구매·적용할 수 있다.
  // 서버(beagu_store_purchase_v1 · beagu_store_equip_v1)가 LEVEL3_REQUIRED로 막고, 화면은 그 응답과 레벨을 그대로 안내한다.
  const NEON_ITEM_ID = 'card_neon_smash';
  const NEON_MIN_LEVEL = 3;
  function neonLocked() {
    return Number(state.summary?.level ?? 0) < NEON_MIN_LEVEL;
  }
  function level3RequiredMessage(name, action, level) {
    const lv = Number.isFinite(Number(level)) ? Number(level) : Number(state.summary?.level ?? 0);
    return '「' + (name || '네온 스매시') + '」는 Lv.3(경험치 400 EXP)부터 ' + action + ' 수 있어요. 지금은 Lv.' + lv + '이에요.';
  }
  const getToken = () => {
    try { return localStorage.getItem(KEY) || localStorage.getItem(MEMBER_KEY) || ''; } catch (_) { return ''; }
  };
  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  };
  /* v2.02.45(2027-01-01 · 석담님 지시): 섹션에 길게 늘어놓던 상시 안내문을 카드의 ⓘ 요약 설명으로 옮겼다.
   *  · 버튼([data-store-info])에 호버·키보드 포커스·탭/클릭하면 store.html 의 <template id="..."> 내용이
   *    store.html 끝에 붙는 팝오버(#storeInfoPop)로 뜬다(동작은 js/beagu-store-info-v1.js).
   *  · 카드가 다시 그려져도 이벤트 위임이라 따로 연결할 것이 없다. */
  const infoButton = (label, templateId) => {
    const btn = el('button', 'beagu-store-info-btn', 'ⓘ');
    btn.type = 'button';
    btn.dataset.storeInfo = templateId;
    btn.setAttribute('aria-label', label);
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'storeInfoPop');
    return btn;
  };
  const titleWithInfo = (titleEl, label, templateId) => {
    const wrap = el('div', 'beagu-store-name-wrap');
    wrap.append(titleEl, infoButton(label, templateId));
    return wrap;
  };
  function setFeedback(text, isError) {
    if (feedback) {
      feedback.textContent = text || '';
      feedback.classList.toggle('is-error', !!isError);
    }
    if (inventoryFeedback) {
      inventoryFeedback.textContent = text || '';
      inventoryFeedback.classList.toggle('is-error', !!isError);
    }
  }

  async function api(action, payload = {}) {
    const headers = { 'Content-Type': 'application/json' };
    if (/^[a-f0-9]{64}$/.test(state.token)) headers['X-Beagu-Session'] = state.token;
    const res = await fetch(API, { method: 'POST', cache: 'no-store', headers, body: JSON.stringify({ action, ...payload }) });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  }

  function serverItem(itemId) {
    const list = Array.isArray(state.summary?.items) ? state.summary.items : [];
    return list.find((x) => x && x.item_id === itemId) || null;
  }

  function buildPreview(design) {
    const wrap = el('div', 'beagu-store-preview');
    const card = el('section', 'beagu-mc-card');
    card.setAttribute('data-skin', design.id);
    card.setAttribute('data-level', String(Number(design.id === 'card_sky_court' || design.id === 'card_court_classic' ? 1 : 2)));
    card.setAttribute('aria-hidden', 'true');
    const head = el('div', 'beagu-mc-card-head');
    head.append(el('h2', 'beagu-mc-card-name', '배구지수 회원증'), el('span', 'beagu-mc-card-level', design.preview?.level || 'Lv.1'));
    const label = el('p', 'beagu-mc-number-label', '회원번호');
    const number = el('strong', 'beagu-mc-number', '1234 5678 90');
    const row = el('div', 'beagu-mc-card-row');
    const balls = el('span', 'beagu-mc-balls');
    balls.append(document.createTextNode('🏐 배구공 '), el('strong', null, design.preview?.balls || '100개'));
    row.append(balls);
    const foot = el('p', 'beagu-mc-card-foot', design.name + ' · 회원증 미리보기');
    card.append(head, label, number, row, foot);
    wrap.append(card);
    return wrap;
  }

  function designCard(design) {
    const item = serverItem(design.id);
    const price = item ? Number(item.price_points) : Number(design.price_points);
    const owned = !!item?.owned;
    const equipped = !!item?.equipped;
    const article = el('article', 'beagu-store-design-card');
    article.dataset.itemId = design.id;
    article.dataset.owned = String(owned);
    article.dataset.equipped = String(equipped);
    article.dataset.price = String(price);
    article.append(buildPreview(design));

    const meta = el('div', 'beagu-store-design-meta');
    const nameRow = el('div', 'beagu-store-design-name-row');
    const priceEl = el('span', 'beagu-store-price');
    priceEl.append(document.createTextNode('🏐 ' + fmt(price)), el('small', null, '배구공'));
    nameRow.append(titleWithInfo(el('h3', 'beagu-store-design-name', design.name), design.name + ' 설명 보기', design.id === NEON_ITEM_ID ? 'storeDesignNeonHint' : 'storeDesignHint'), priceEl);
    meta.append(nameRow, el('p', 'beagu-store-design-tagline', design.tagline));
    const badges = el('div', 'beagu-store-badges');
    if (owned) badges.append(el('span', 'beagu-store-badge owned', '보유 중'));
    if (equipped) badges.append(el('span', 'beagu-store-badge equipped', '적용 중'));
    if (design.id === NEON_ITEM_ID && state.summary && neonLocked()) badges.append(el('span', 'beagu-store-badge locked', 'Lv.3 필요'));
    if (!owned && state.summary) {
      const have = Number(state.summary.total_points ?? 0);
      if (have < price) badges.append(el('span', 'beagu-store-badge', '배구공 ' + fmt(price - have) + '개 더 필요'));
    }
    meta.append(badges);
    article.append(meta);

    const actions = el('div', 'beagu-store-design-actions');
    const short = el('p', 'beagu-store-design-short');
    if (!state.summary) {
      // 비로그인(또는 확인 전): 회원증에서 로그인 안내
      const link = el('a', 'beagu-store-btn secondary', '회원번호로 로그인');
      link.href = 'member-card.html';
      actions.append(link);
    } else if (!owned) {
      const buy = el('button', 'beagu-store-btn', '구매하기 · ' + fmt(price) + '개');
      buy.type = 'button';
      buy.dataset.storeAction = 'purchase';
      buy.dataset.itemId = design.id;
      buy.disabled = state.busy;
      actions.append(buy);
    } else if (!equipped) {
      const apply = el('button', 'beagu-store-btn', '회원증에 적용하기');
      apply.type = 'button';
      apply.dataset.storeAction = 'equip';
      apply.dataset.itemId = design.id;
      apply.disabled = state.busy;
      actions.append(apply);
    } else {
      const link = el('a', 'beagu-store-btn is-owned', '회원증 보기 →');
      link.href = 'member-card.html';
      actions.append(link);
    }
    article.append(actions, short);
    return article;
  }

  function renderDesigns() {
    const designs = catalog.sortedDesigns();
    grid.replaceChildren(...designs.map(designCard));
  }

  // v2.02.04: 전자책 카드·문구 노출 중지(석담님 지시). 데이터·마크업·코드는 남겨 두고 이 플래그로 숨긴다.
  const EBOOKS_ENABLED = false;
  function renderEbooks() {
    if (!EBOOKS_ENABLED) { ebookGrid.replaceChildren(); return; }
    const cards = catalog.ebooks.map((book) => {
      const card = el('article', 'beagu-store-ebook-card');
      card.dataset.ebookId = book.id;
      const cover = el('span', 'beagu-store-ebook-cover', '📘');
      cover.setAttribute('aria-hidden', 'true');
      const row = el('div', 'beagu-store-ebook-row');
      row.append(el('strong', 'beagu-store-ebook-price', book.price), el('span', 'beagu-store-soon', '출간 준비 중'));
      const btn = el('button', 'beagu-store-btn', '출간되면 열려요');
      btn.type = 'button';
      btn.disabled = true;
      card.append(cover, el('h3', 'beagu-store-ebook-title', book.title), row, btn, el('p', 'beagu-store-ebook-note', '출간되면 이 자리에서 구매·다운로드가 열려요.'));
      return card;
    });
    ebookGrid.replaceChildren(...cards);
  }

  const ballCountEl = document.getElementById('storeBallCount');
  // v2.02.30d(석담님 지시): 스토어에서는 경험치(EXP)를 보여 주지 않는다 — 스토어는 보유 배구공만 다룬다.
  function renderAccount() {
    if (!accountText) return;
    if (!state.summary) {
      if (ballCountEl) ballCountEl.textContent = '—';
      accountText.hidden = false;
      accountText.textContent = '회원번호로 로그인한 뒤 보유 배구공과 보유 디자인을 확인해요. (회원증 화면에서 로그인)';
      return;
    }
    const total = Number(state.summary.total_points ?? 0);
    if (ballCountEl) ballCountEl.textContent = fmt(total);
    // v2.02.33c(로컬 배치 34차 #121 · 석담님 지시): 「Lv.X · 보유 배구공 N개」 줄 삭제 —
    // 위 「🏐 보유 배구공 N개」와 중복이라 로그인 회원에게는 표시하지 않는다.
    accountText.textContent = '';
    accountText.hidden = true;
  }
  // v2.02.28n: 스토어 「동료 설문 초대」·「동료 사이트 초대」 버튼은 화면 이동 없이 그 자리에서 초대 링크를 만들어
  // 클립보드로 바로 복사한다.
  //   · 동료 설문 초대 → referral_code(issue:true) → https://baeguindex.com/participate.html?ref=<code> (+100개/명)
  //   · 동료 사이트 초대 → site_invite → https://baeguindex.com/?site_ref=<code> (+10개/명)
  //   · v2.02.33c(#117·#120 · 석담님 지시): 초대 한도·Lv.1 조건 철회 — 회원번호가 있으면 Lv.0부터 누구나 만든다.
  //     비로그인(회원번호 없음)만 「회원증에서 회원번호를 만들거나 로그인하면 만들 수 있어요.」 안내.
  const INVITE_LOGIN_NEEDED = '회원증에서 회원번호를 만들거나 로그인하면 만들 수 있어요.';
  function referralInviteUrl(code) {
    return code ? 'https://baeguindex.com/participate.html?ref=' + encodeURIComponent(code) : '';
  }
  function siteInviteUrl(code) {
    return code ? 'https://baeguindex.com/?site_ref=' + encodeURIComponent(code) : '';
  }
  async function copyInviteLink(button, kind) {
    const isSite = kind === 'site';
    const token = getToken();
    state.token = token;
    if (!/^[a-f0-9]{64}$/.test(token)) { setFeedback(INVITE_LOGIN_NEEDED, true); return; }
    button.disabled = true;
    try {
      const res = isSite ? await api('site_invite', {}) : await api('referral_code', { issue: true });
      const err = String(res.data?.error || '');
      if (err === 'MEMBER_REQUIRED') { setFeedback(INVITE_LOGIN_NEEDED, true); return; }
      if (res.status === 401 || err === 'AUTH_REQUIRED') { setFeedback('로그인이 만료됐어요. 회원증에서 회원번호로 다시 로그인해 주세요.', true); return; }
      const code = res.ok && res.data && res.data.ok !== false ? String(res.data.code || '') : '';
      if (!code) { setFeedback((isSite ? '동료 사이트 초대' : '동료 설문 초대') + ' 링크를 만들지 못했어요. 잠시 후 다시 시도해 주세요.', true); return; }
      const link = isSite ? siteInviteUrl(code) : referralInviteUrl(code);
      try {
        await navigator.clipboard.writeText(link);
        setFeedback(isSite
          ? '동료 사이트 초대 링크를 복사했어요. 동료가 이 링크로 처음 방문하면 +10개(1명당 1회) 적립돼요.'
          : '동료 설문 초대 링크를 복사했어요. 동료가 이 링크로 참여하면 +100개(1명당) 적립돼요.');
      } catch (_) { setFeedback('초대 링크: ' + link); }
    } catch (_) { setFeedback('초대 링크를 만들지 못했어요. 잠시 후 다시 시도해 주세요.', true); }
    finally { button.disabled = false; }
  }
  const surveyInviteBtn = document.getElementById('storeSurveyInviteBtn');
  if (surveyInviteBtn) surveyInviteBtn.addEventListener('click', () => { void copyInviteLink(surveyInviteBtn, 'survey'); });
  const siteInviteBtn = document.getElementById('storeSiteInviteBtn');
  if (siteInviteBtn) siteInviteBtn.addEventListener('click', () => { void copyInviteLink(siteInviteBtn, 'site'); });

  async function load() {
    state.token = getToken();
    if (!/^[a-f0-9]{64}$/.test(state.token)) {
      state.summary = null;
      renderAccount(); renderDesigns(); renderBolly(); renderExtras(); renderInventory();
      return;
    }
    const res = await api('store_summary');
    if (res.ok && res.data && res.data.ok !== false) {
      state.summary = res.data;
    } else {
      state.summary = null;
      if (res.status === 401) setFeedback('로그인 상태가 만료되었어요. 회원증에서 다시 로그인해 주세요.', true);
    }
    renderAccount(); renderDesigns(); renderBolly(); renderExtras(); renderInventory();
  }

  async function purchase(itemId) {
    const design = catalog.design(itemId);
    const item = serverItem(itemId);
    const price = item ? Number(item.price_points) : design ? Number(design.price_points) : 0;
    if (!design || state.busy) return;
    if (itemId === NEON_ITEM_ID && state.summary && neonLocked()) {
      setFeedback(level3RequiredMessage(design.name, '구매할'), true);
      return;
    }
    if (typeof window.confirm === 'function' && !window.confirm('배구공 ' + fmt(price) + '개를 사용해 「' + design.name + '」 디자인을 구매할까요?\n보유 배구공에서 차감되고, 디자인은 회원증에 바로 적용돼요.')) return;
    state.busy = true;
    setFeedback('구매를 확인하고 있어요…');
    renderDesigns();
    try {
      const res = await api('store_purchase', { item_id: itemId });
      if (res.ok && res.data?.ok !== false) {
        const d = res.data || {};
        setFeedback('「' + design.name + '」 디자인을 구매해 회원증에 적용했어요. 보유 배구공 ' + fmt(d.total_points ?? 0) + '개');
        await load();
      } else if (res.data?.error === 'INSUFFICIENT_POINTS') {
        setFeedback('배구공이 부족해요. 보유 배구공 ' + fmt(res.data.total_points ?? 0) + '개 · 필요한 수 ' + fmt(price) + '개', true);
        await load();
      } else if (res.data?.error === 'LEVEL3_REQUIRED') {
        setFeedback(level3RequiredMessage(design.name, '구매할', res.data.level), true);
        await load();
      } else {
        setFeedback('구매하지 못했어요. 잠시 후 다시 시도해 주세요.', true);
      }
    } catch (_) {
      setFeedback('구매하지 못했어요. 연결을 확인하고 다시 시도해 주세요.', true);
    } finally {
      state.busy = false;
      renderDesigns();
    }
  }

  async function equip(itemId) {
    if (state.busy) return;
    if (itemId === NEON_ITEM_ID && state.summary && neonLocked()) {
      const neon = catalog.design(itemId);
      setFeedback(level3RequiredMessage(neon ? neon.name : '네온 스매시', '적용할'), true);
      return;
    }
    state.busy = true;
    setFeedback('회원증에 적용하고 있어요…');
    renderDesigns(); renderInventory();
    try {
      const res = await api('store_equip', { item_id: itemId });
      if (res.ok && res.data?.ok !== false) {
        const design = catalog.design(itemId);
        setFeedback('「' + (design ? design.name : '디자인') + '」을(를) 회원증에 적용했어요.');
        await load();
      } else if (res.data?.error === 'LEVEL3_REQUIRED') {
        const neon = catalog.design(itemId);
        setFeedback(level3RequiredMessage(neon ? neon.name : '네온 스매시', '적용할', res.data.level), true);
        await load();
      } else {
        setFeedback('적용하지 못했어요. 잠시 후 다시 시도해 주세요.', true);
      }
    } catch (_) {
      setFeedback('적용하지 못했어요. 연결을 확인하고 다시 시도해 주세요.', true);
    } finally {
      state.busy = false;
      renderDesigns(); renderInventory();
    }
  }

  grid.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-store-action]');
    if (!button) return;
    const itemId = button.dataset.itemId;
    if (button.dataset.storeAction === 'purchase') void purchase(itemId);
    if (button.dataset.storeAction === 'equip') void equip(itemId);
  });

  /* ---------- v2.02.28q 스토어 하단 인벤토리 (#storeInventorySection · 앵커 #inventory · 단축키 I) ----------
   *  · store_summary.items 중 owned=true 인 회원증 디자인(kind member_card_design / card_*)과
   *    볼리 캐릭터 스킨(kind bolly_skin / bolly_*)을 구분해 보여주고, 각 항목에서 바로
   *    적용(store_equip / store_equip_bolly)한다. 적용 중 배지 표시 · 비회원은 로그인 안내. */
  const INVENTORY_CARD_KIND = 'member_card_design';
  const INVENTORY_BOLLY_KIND = 'bolly_skin';
  const INVENTORY_BASE_BOLLY = { item_id: 'bolly_base', kind: INVENTORY_BOLLY_KIND, name: '기본 볼리', tagline: '크림빛 배구공 볼리 · 무료 기본', owned: true };
  function inventoryIsCard(item) {
    return item.kind === INVENTORY_CARD_KIND || /^card_/.test(String(item.item_id || ''));
  }
  function inventoryIsBolly(item) {
    return item.kind === INVENTORY_BOLLY_KIND || /^bolly_/.test(String(item.item_id || ''));
  }
  function inventoryCardEquipped(item) {
    const eq = state.summary && typeof state.summary.equipped_item_id === 'string' ? state.summary.equipped_item_id : '';
    return (!!eq && eq === item.item_id) || item.equipped === true;
  }
  function inventoryBollyEquipped(itemId) {
    const eq = state.summary && typeof state.summary.equipped_bolly_skin === 'string' && state.summary.equipped_bolly_skin
      ? state.summary.equipped_bolly_skin : 'bolly_base';
    return eq === itemId;
  }
  function inventoryTile(item, kind) {
    const isBolly = kind === INVENTORY_BOLLY_KIND;
    const equipped = isBolly ? inventoryBollyEquipped(item.item_id) : inventoryCardEquipped(item);
    const article = el('article', 'beagu-store-inventory-item');
    article.dataset.inventoryKind = kind;
    article.dataset.itemId = item.item_id;
    article.dataset.equipped = String(equipped);
    const preview = el('div', 'beagu-store-inventory-preview');
    if (isBolly) {
      if (window.BeaguBollySkins) preview.innerHTML = window.BeaguBollySkins.svgString(item.item_id, 'idle');
    } else {
      const design = catalog.design(item.item_id);
      if (design) preview.append(buildPreview(design));
    }
    const name = el('h4', 'beagu-store-inventory-name', item.name || item.item_id);
    const tagline = el('p', 'beagu-store-inventory-tagline', item.tagline || '');
    const badges = el('div', 'beagu-store-badges');
    badges.append(el('span', 'beagu-store-badge owned', '보유 중'));
    if (equipped) badges.append(el('span', 'beagu-store-badge equipped', '적용 중'));
    if (!isBolly && item.item_id === NEON_ITEM_ID && neonLocked()) badges.append(el('span', 'beagu-store-badge locked', 'Lv.3 필요'));
    const btn = el('button', 'beagu-store-btn' + (equipped ? ' is-owned' : ' soft'), equipped ? '적용 중' : (item.item_id === 'bolly_base' ? '기본으로 되돌리기' : '적용하기'));
    btn.type = 'button';
    btn.dataset.inventoryAction = equipped ? 'equipped' : (isBolly ? 'equip-bolly' : 'equip-card');
    btn.dataset.itemId = item.item_id;
    btn.disabled = !!state.busy || equipped;
    article.append(preview, name, tagline, badges, btn);
    return article;
  }
  function renderInventory() {
    if (!inventorySection) return;
    const token = /^[a-f0-9]{64}$/.test(state.token || getToken());
    if (!state.summary) {
      if (inventoryGuest) inventoryGuest.hidden = token;
      if (inventoryCount) inventoryCount.textContent = token ? '보유한 아이템을 불러오는 중이에요…' : '로그인하면 보유 아이템을 확인할 수 있어요.';
      if (inventoryCardGroup) inventoryCardGroup.hidden = true;
      if (inventoryBollyGroup) inventoryBollyGroup.hidden = true;
      if (inventoryEmpty) inventoryEmpty.hidden = true;
      renderInventoryExtras();
      return;
    }
    if (inventoryGuest) inventoryGuest.hidden = true;
    const list = Array.isArray(state.summary.items) ? state.summary.items : [];
    const owned = list.filter((x) => x && x.owned === true);
    const cards = owned.filter(inventoryIsCard);
    const bolly = [INVENTORY_BASE_BOLLY].concat(owned.filter((x) => inventoryIsBolly(x) && x.item_id !== 'bolly_base'));
    if (inventoryCount) inventoryCount.textContent = '보유 회원증 디자인 ' + fmt(cards.length) + '개 · 보유 볼리 스킨 ' + fmt(Math.max(0, bolly.length - 1)) + '개';
    if (inventoryCardGrid) inventoryCardGrid.replaceChildren(...cards.map((it) => inventoryTile(it, INVENTORY_CARD_KIND)));
    if (inventoryBollyGrid) inventoryBollyGrid.replaceChildren(...bolly.map((it) => inventoryTile(it, INVENTORY_BOLLY_KIND)));
    if (inventoryCardGroup) inventoryCardGroup.hidden = cards.length === 0;
    if (inventoryBollyGroup) inventoryBollyGroup.hidden = false;
    if (inventoryEmpty) inventoryEmpty.hidden = cards.length > 0 || bolly.length > 1 || compareSlotUnlocks() > 0 || questionTicketCount() > 0 || ownedDecoIds().length > 0;
    renderInventoryExtras();
  }
  if (inventorySection) inventorySection.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-inventory-action]');
    if (!btn) return;
    const act = btn.dataset.inventoryAction, itemId = btn.dataset.itemId;
    if (act === 'equip-card') void equip(itemId);
    if (act === 'equip-bolly') void equipBolly(itemId);
    // v2.02.33b: 질문권 사용 · 꾸미기 학교 적용 고르기
    if (act === 'use-ticket') void useQuestionTicket();
    if (act === 'pick-deco') pickDecoItem(itemId);
  });
  // 앵커 #inventory 로 들어온 경우(위젯 HUD 링크) 섹션으로 포커스까지 옮긴다.
  function focusInventory() {
    if (!inventorySection) return false;
    try {
      const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      inventorySection.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    } catch (_) { try { inventorySection.scrollIntoView(); } catch (_) {} }
    try { inventorySection.focus({ preventScroll: true }); } catch (_) {}
    return true;
  }
  function isTypingTarget(target) {
    if (!target) return false;
    const tag = String(target.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (target.isContentEditable) return true;
    try { if (typeof target.closest === 'function' && target.closest('input,textarea,select,[contenteditable="true"],[contenteditable=""]')) return true; } catch (_) {}
    return false;
  }
  // v2.02.28q 단축키 I — 입력창에 타이핑 중이 아닐 때 인벤토리 섹션으로 스크롤·포커스.
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key !== 'i' && event.key !== 'I') return;
    if (isTypingTarget(event.target) || isTypingTarget(document.activeElement)) return;
    if (document.querySelector('dialog[open]')) return;
    if (!focusInventory()) return;
    event.preventDefault();
  });
  window.addEventListener('hashchange', () => { if (location.hash === '#inventory') focusInventory(); });
  if (location.hash === '#inventory') setTimeout(focusInventory, 80);

  /* ---------- v2.02.28 볼리 캐릭터 스킨 4종 (표정은 상품 아님 · 기본 세팅) ---------- */
  const bollyGrid = document.getElementById('storeBollyGrid');
  const bollyExpr = { current: 'idle' };
  // v2.02.37g: 스킨 미리보기는 안경 쓴 비서 볼리가 노트북 뒤에서 눈만 빼꼼히 내미는 구도 — 입이 노트북에 가려지므로 idle 라벨을 「다정한 눈빛」으로.
  const exprNames = { idle: '다정한 눈빛', thinking: '고민·집중', happy: '반짝·윙크', toss: '놀람·화이팅', comfort: '따뜻한 위로' };
  function bollyEquippedId() {
    const eq = state.summary && typeof state.summary.equipped_bolly_skin === 'string' ? state.summary.equipped_bolly_skin : '';
    if (eq) return eq;
    try { return localStorage.getItem('beagu-bolly-skin-v1') || 'bolly_base'; } catch (_) { return 'bolly_base'; }
  }
  function bollyOwned(itemId) {
    if (itemId === 'bolly_base') return true;
    const list = Array.isArray(state.summary?.items) ? state.summary.items : [];
    return list.some((x) => x && x.item_id === itemId && x.owned === true);
  }
  function renderBolly() {
    if (!bollyGrid) return;
    const skins = catalog.sortedBollySkins ? catalog.sortedBollySkins() : [];
    const equipped = bollyEquippedId();
    bollyGrid.replaceChildren(...skins.map((skin) => {
      const card = el('article', 'beagu-store-bolly-card');
      card.dataset.bollySkinCard = skin.id;
      const preview = el('div', 'beagu-store-bolly-preview');
      const setPreview = () => {
        preview.replaceChildren();
        if (window.BeaguBollySkins) preview.innerHTML = window.BeaguBollySkins.svgString(skin.id, bollyExpr.current);
      };
      setPreview();
      const chips = el('div', 'beagu-store-bolly-faces');
      for (const ex of ['idle', 'thinking', 'happy', 'toss', 'comfort']) {
        const chip = el('button', 'beagu-store-bolly-face' + (bollyExpr.current === ex ? ' is-on' : ''), exprNames[ex]);
        chip.type = 'button'; chip.dataset.bollyFace = ex;
        chip.setAttribute('aria-pressed', String(bollyExpr.current === ex));
        chip.addEventListener('click', () => { bollyExpr.current = ex; renderBolly(); });
        chips.append(chip);
      }
      const name = el('h3', 'beagu-store-bolly-name', skin.name);
      const nameRow = el('div', 'beagu-store-bolly-name-row');
      nameRow.append(name, infoButton(skin.name + ' 설명 보기', 'storeBollyHint'));
      const tagline = el('p', 'beagu-store-bolly-tagline', skin.tagline);
      const price = el('p', 'beagu-store-bolly-price', skin.price_points > 0 ? '🏐 배구공 ' + fmt(skin.price_points) + '개' : '무료 기본');
      const owned = bollyOwned(skin.id);
      const isOn = equipped === skin.id || (skin.id === 'bolly_base' && equipped === 'bolly_base');
      const btn = el('button', 'beagu-store-btn' + (isOn ? ' is-owned' : owned ? ' soft' : ''), isOn ? '적용 중' : owned ? '적용하기' : '구매하기');
      btn.type = 'button';
      btn.dataset.storeBollyAction = isOn ? 'equipped' : owned ? 'equip-bolly' : 'purchase-bolly';
      btn.dataset.itemId = skin.id;
      btn.disabled = !!state.busy || isOn;
      card.append(preview, chips, nameRow, tagline, price, btn);
      return card;
    }));
  }
  async function equipBolly(itemId) {
    if (state.busy) return;
    state.busy = true;
    setFeedback('볼리 캐릭터를 적용하고 있어요…');
    renderBolly(); renderInventory();
    try {
      const res = await api('store_equip_bolly', { item_id: itemId === 'bolly_base' ? null : itemId });
      if (res.ok && res.data?.ok !== false) {
        if (window.BeaguBollySkins) window.BeaguBollySkins.setSkin(itemId);
        setFeedback(itemId === 'bolly_base' ? '기본 볼리로 되돌렸어요.' : '볼리 캐릭터를 적용했어요. 홈·대화·위젯·토스 게임 볼리가 바뀌어요.');
        await load();
      } else if (res.data?.error === 'NOT_OWNED') {
        setFeedback('아직 보유하지 않은 볼리 캐릭터예요.', true);
      } else {
        setFeedback('볼리 캐릭터를 적용하지 못했어요. 서버 반영 후 다시 시도해 주세요.', true);
      }
    } catch (_) { setFeedback('볼리 캐릭터를 적용하지 못했어요. 연결을 확인해 주세요.', true); }
    finally { state.busy = false; renderBolly(); renderInventory(); }
  }
  if (bollyGrid) bollyGrid.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-store-bolly-action]');
    if (!btn) return;
    const act = btn.dataset.storeBollyAction, itemId = btn.dataset.itemId;
    if (act === 'equip-bolly') void equipBolly(itemId);
    if (act === 'purchase-bolly') void (async () => {
      if (state.busy) return;
      if (!state.summary) { setFeedback('회원번호로 로그인한 뒤 볼리 캐릭터를 구매할 수 있어요.', true); return; }
      state.busy = true; renderBolly();
      try {
        const res = await api('store_purchase', { item_id: itemId });
        if (res.ok && res.data?.ok !== false) {
          setFeedback('볼리 캐릭터를 구매했어요. 「적용하기」를 누르면 홈·대화·위젯·토스 게임 볼리가 바뀌어요.');
          await load();
        } else if (res.data?.error === 'INSUFFICIENT_POINTS') setFeedback('배구공이 부족해요. 보유 ' + fmt(res.data.total_points ?? 0) + '개', true);
        else setFeedback('볼리 캐릭터를 구매하지 못했어요. 잠시 후 다시 시도해 주세요.', true);
      } catch (_) { setFeedback('볼리 캐릭터를 구매하지 못했어요. 연결을 확인해 주세요.', true); }
      finally { state.busy = false; renderBolly(); }
    })();
  });


  /* ---------- v2.02.33b(로컬 배치 33차) 신규 스토어 3종 ----------
   *  ① 비교 칸 확장권: 학교·지역 비교 공용 2→5칸 (1칸 80개 · 최대 3회)
   *  ② 볼리 질문권: 보관형 · 「사용하기」로 오늘 볼리 질문 한도 +5회 (30개)
   *  ③ 피드카드 은은한 꾸미기: 인벤토리 보관 → 학교 검색·적용 → 모두의 피드 7일 (50/50/80개)
   *  권위는 서버(store_summary · store_purchase · store_use_question_ticket · store_apply_card_deco)다. */
  const SCHOOL_DIRECTORY_URL = 'data/public-compare-school-directory-v1.json';
  function compareSlotUnlocks() {
    const raw = state.summary ? (state.summary.compare_slot_unlocks ?? (typeof state.summary.compare_slots === 'number' ? state.summary.compare_slots - 2 : 0)) : 0;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.max(0, Math.min(3, n)) : 0;
  }
  function compareSlotCount() { return 2 + compareSlotUnlocks(); }
  function questionTicketCount() {
    const n = Number(state.summary ? (state.summary.question_tickets ?? 0) : 0);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  }
  function decoPlacements() {
    const list = state.summary && Array.isArray(state.summary.feed_card_decoration_placements) ? state.summary.feed_card_decoration_placements : [];
    return list.filter((p) => p && typeof p.school_id === 'string' && typeof p.deco_id === 'string' && (!p.expires_at || Date.parse(p.expires_at) > Date.now()));
  }
  function decoPlacementFor(itemId) { return decoPlacements().find((p) => p.deco_id === itemId) || null; }
  function ownedDecoIds() { return catalog.feedDecos.filter((d) => serverItem(d.id)?.owned === true).map((d) => d.id); }
  function daysLeftText(expiresAt) {
    const t = Date.parse(expiresAt);
    if (!Number.isFinite(t)) return '';
    const days = Math.max(0, Math.ceil((t - Date.now()) / 86400000));
    const until = new Date(t);
    const dateText = until.getFullYear() + '-' + String(until.getMonth() + 1).padStart(2, '0') + '-' + String(until.getDate()).padStart(2, '0');
    return 'D-' + days + ' · ' + dateText + '까지';
  }
  function newRequestId() {
    try { if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID(); } catch (_) {}
    return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }
  function buildDecoDemo(deco, lineText) {
    const demo = el('div', 'beagu-card-deco-preview');
    demo.setAttribute('data-card-deco', deco.id);
    demo.append(el('span', 'beagu-card-deco-preview-name', deco.name), el('span', 'beagu-card-deco-preview-sub', lineText || '2026 종합 84.2점'));
    const box = el('span', 'beagu-card-deco');
    box.setAttribute('aria-hidden', 'true');
    demo.append(box);
    return demo;
  }

  // v2.02.37c(로컬 배치 40차 · #1860 후속): 서버가 실패 사유를 message로 내려주면(예: BONUS_LIMIT_REACHED)
  // 일반 실패 문구 대신 그 message를 그대로 보여 준다. 없으면 빈 문자열.
  function serverReason(res) {
    const d = res && res.data;
    const msg = d && typeof d.message === 'string' ? d.message.trim() : '';
    return msg ? msg.slice(0, 300) : '';
  }
  function bonusLimitReason(res) {
    if (res?.data?.error === 'BONUS_LIMIT_REACHED' || serverReason(res)) {
      return serverReason(res) || '지금은 사용할 수 없어요. 잠시 후 다시 시도해 주세요.';
    }
    return '';
  }

  async function purchaseExtra(itemId) {
    if (state.busy) return;
    if (!state.summary) { setFeedback('회원번호로 로그인한 뒤 구매할 수 있어요.', true); return; }
    const isSlot = itemId === 'compare_slot';
    const isTicket = itemId === 'question_ticket';
    const deco = !isSlot && !isTicket ? catalog.feedDeco(itemId) : null;
    const def = isSlot ? catalog.compareSlot : isTicket ? catalog.questionTicket : deco;
    if (!def) return;
    const price = Number(def.price_points);
    if (isSlot && compareSlotUnlocks() >= 3) { setFeedback('비교 칸은 이미 최대 5칸이에요.', true); return; }
    const ask = isSlot
      ? '배구공 ' + fmt(price) + '개를 사용해 「비교 칸 확장권」을 구매할까요?\n학교 비교·지역 비교가 함께 +1칸 늘어나요 (최대 5칸).'
      : isTicket
        ? '배구공 ' + fmt(price) + '개를 사용해 「볼리 질문권」을 구매할까요?\n인벤토리에 보관되고, 「사용하기」를 누르면 오늘 볼리 질문 한도가 +5회 늘어나요.'
        : '배구공 ' + fmt(price) + '개를 사용해 「' + def.name + '」을 구매할까요?\n인벤토리에 보관되고, 넣고 싶은 학교를 골라 모두의 피드에 7일간 적용할 수 있어요.';
    if (typeof window.confirm === 'function' && !window.confirm(ask)) return;
    state.busy = true;
    setFeedback('구매를 확인하고 있어요…');
    renderExtras(); renderInventory();
    try {
      const res = await api('store_purchase', { item_id: itemId, request_id: newRequestId() });
      if (res.ok && res.data?.ok !== false) {
        const d = res.data || {};
        await load();
        if (d.purchased === false && d.outcome === 'max_reached') setFeedback('비교 칸은 이미 최대 5칸이에요.');
        else if (d.purchased === false && d.outcome === 'already_owned') setFeedback('이미 보유한 꾸미기예요. 인벤토리에서 학교를 골라 적용할 수 있어요.');
        else if (isSlot) setFeedback('비교 칸 확장권을 구매했어요. 이제 비교 칸이 ' + compareSlotCount() + '칸이에요. 보유 배구공 ' + fmt(d.total_points ?? state.summary?.total_points ?? 0) + '개');
        else if (isTicket) setFeedback('볼리 질문권을 인벤토리에 보관했어요. 「사용하기」를 누르면 오늘 볼리 질문 한도가 +5회 늘어나요. (보관 ' + questionTicketCount() + '장)');
        else setFeedback('「' + def.name + '」을 구매해 인벤토리에 보관했어요. 인벤토리에서 학교를 검색해 적용하세요. 보유 배구공 ' + fmt(d.total_points ?? state.summary?.total_points ?? 0) + '개');
      } else if (res.data?.error === 'INSUFFICIENT_POINTS') {
        setFeedback('배구공이 부족해요. 보유 배구공 ' + fmt(res.data.total_points ?? 0) + '개 · 필요한 수 ' + fmt(price) + '개', true);
        await load();
      } else if (res.status === 401 || res.data?.error === 'AUTH_REQUIRED' || res.data?.error === 'MEMBER_REQUIRED') {
        setFeedback('로그인이 만료됐어요. 회원증에서 회원번호로 다시 로그인해 주세요.', true);
      } else if (bonusLimitReason(res)) {
        setFeedback(bonusLimitReason(res), true);
      } else {
        setFeedback('구매하지 못했어요. 잠시 후 다시 시도해 주세요.', true);
      }
    } catch (_) {
      setFeedback('구매하지 못했어요. 연결을 확인하고 다시 시도해 주세요.', true);
    } finally {
      state.busy = false;
      renderExtras(); renderInventory();
    }
  }

  async function useQuestionTicket() {
    if (state.busy) return;
    if (questionTicketCount() < 1) { setFeedback('보관 중인 볼리 질문권이 없어요.', true); return; }
    if (typeof window.confirm === 'function' && !window.confirm('볼리 질문권 1장을 사용할까요?\n오늘(한국 시간 자정까지) 볼리 질문 한도가 +5회 늘어나요.')) return;
    state.busy = true;
    setFeedback('볼리 질문권을 사용하고 있어요…');
    renderExtras(); renderInventory();
    try {
      const res = await api('store_use_question_ticket', {});
      if (res.ok && res.data?.ok !== false) {
        const d = res.data || {};
        await load();
        setFeedback('볼리 질문권을 사용했어요. 오늘 볼리 질문 한도가 +5회 늘어났어요. (오늘 추가 ' + fmt(d.bonus_today ?? 5) + '회 · 남은 질문권 ' + fmt(d.tickets_left ?? questionTicketCount()) + '장)');
      } else if (res.data?.error === 'NOT_OWNED') {
        setFeedback('보관 중인 볼리 질문권이 없어요.', true);
        await load();
      } else if (res.status === 401 || res.data?.error === 'AUTH_REQUIRED' || res.data?.error === 'MEMBER_REQUIRED') {
        setFeedback('로그인이 만료됐어요. 회원증에서 회원번호로 다시 로그인해 주세요.', true);
      } else if (bonusLimitReason(res)) {
        setFeedback(bonusLimitReason(res), true);
        await load();
      } else {
        setFeedback('볼리 질문권을 사용하지 못했어요. 잠시 후 다시 시도해 주세요.', true);
      }
    } catch (_) {
      setFeedback('볼리 질문권을 사용하지 못했어요. 연결을 확인해 주세요.', true);
    } finally {
      state.busy = false;
      renderExtras(); renderInventory();
    }
  }

  function pickDecoItem(itemId) {
    state.decoItemId = state.decoItemId === itemId ? '' : itemId;
    renderInventoryExtras();
    if (state.decoItemId) {
      focusInventory();
      if (decoApplyPanel) {
        try { decoApplyPanel.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (_) {}
      }
      try { decoSearchInput?.focus({ preventScroll: true }); } catch (_) {}
      void renderDecoSearchResults();
    }
  }

  function loadSchoolDirectory() {
    if (state.schoolDirectory.length) return Promise.resolve(state.schoolDirectory);
    if (!state.schoolDirectoryPromise) {
      state.schoolDirectoryPromise = fetch(SCHOOL_DIRECTORY_URL, { cache: 'default' })
        .then((r) => { if (!r.ok) throw new Error('DIRECTORY'); return r.json(); })
        .then((data) => {
          const rows = Array.isArray(data?.rows) ? data.rows : [];
          state.schoolDirectory = rows
            .filter((r) => Array.isArray(r) && /^[A-Z0-9]{7}$/.test(String(r[0])) && typeof r[1] === 'string')
            .map((r) => ({ id: String(r[0]), name: String(r[1]), region: String(r[2] || ''), office: String(r[3] || '') }));
          return state.schoolDirectory;
        })
        .catch(() => { state.schoolDirectoryPromise = null; return []; });
    }
    return state.schoolDirectoryPromise;
  }
  function normalizeSchoolQuery(value) { return String(value ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ''); }
  async function renderDecoSearchResults() {
    if (!decoSearchResults || !decoSearchInput) return;
    if (!state.decoItemId) { decoSearchResults.replaceChildren(); return; }
    const q = normalizeSchoolQuery(decoSearchInput.value);
    if (q.length < 2) {
      decoSearchResults.replaceChildren(el('p', 'beagu-store-deco-search-empty', '학교 이름을 두 글자 이상 입력해 주세요.'));
      return;
    }
    decoSearchResults.replaceChildren(el('p', 'beagu-store-deco-search-empty', '학교를 찾고 있어요…'));
    const dir = await loadSchoolDirectory();
    if (!state.decoItemId || normalizeSchoolQuery(decoSearchInput.value) !== q) return;
    const list = dir.filter((s) => normalizeSchoolQuery(s.name).includes(q))
      .sort((a, b) => (normalizeSchoolQuery(b.name).startsWith(q) ? 1 : 0) - (normalizeSchoolQuery(a.name).startsWith(q) ? 1 : 0) || a.name.localeCompare(b.name, 'ko'))
      .slice(0, 8);
    if (!list.length) {
      decoSearchResults.replaceChildren(el('p', 'beagu-store-deco-search-empty', '검색 결과가 없어요. 학교 이름을 확인해 주세요.'));
      return;
    }
    decoSearchResults.replaceChildren(...list.map((school) => {
      const btn = el('button', 'beagu-store-deco-result');
      btn.type = 'button';
      btn.dataset.decoSchoolId = school.id;
      btn.setAttribute('role', 'option');
      btn.append(el('strong', 'beagu-store-deco-result-name', school.name), el('span', 'beagu-store-deco-result-sub', [school.region, school.office].filter(Boolean).join(' · ') || school.id));
      return btn;
    }));
  }
  async function applyCardDeco(schoolId) {
    if (state.busy || !state.decoItemId) return;
    const itemId = state.decoItemId;
    const deco = catalog.feedDeco(itemId);
    state.busy = true;
    setFeedback('피드카드 꾸미기를 적용하고 있어요…');
    renderInventory();
    try {
      const res = await api('store_apply_card_deco', { item_id: itemId, school_id: schoolId });
      if (res.ok && res.data?.ok !== false) {
        const d = res.data || {};
        const until = typeof d.expires_at === 'string' ? ' (' + daysLeftText(d.expires_at) + ')' : '';
        await load();
        setFeedback('「' + (deco ? deco.name : '꾸미기') + '」을(를) ' + (d.school_name || schoolId) + '에 적용했어요. 모두의 피드에서 7일간' + until + ' 보여요.');
        state.decoItemId = '';
        if (decoSearchInput) decoSearchInput.value = '';
        if (decoSearchResults) decoSearchResults.replaceChildren();
      } else if (res.data?.error === 'NOT_OWNED') {
        setFeedback('아직 보유하지 않은 꾸미기예요.', true);
      } else if (res.data?.error === 'INVALID_SCHOOL') {
        setFeedback('학교를 찾을 수 없어요. 다른 학교를 검색해 주세요.', true);
      } else if (res.status === 401 || res.data?.error === 'AUTH_REQUIRED' || res.data?.error === 'MEMBER_REQUIRED') {
        setFeedback('로그인이 만료됐어요. 회원증에서 회원번호로 다시 로그인해 주세요.', true);
      } else if (bonusLimitReason(res)) {
        setFeedback(bonusLimitReason(res), true);
      } else {
        setFeedback('꾸미기를 적용하지 못했어요. 잠시 후 다시 시도해 주세요.', true);
      }
    } catch (_) {
      setFeedback('꾸미기를 적용하지 못했어요. 연결을 확인해 주세요.', true);
    } finally {
      state.busy = false;
      renderExtras(); renderInventory();
    }
  }

  function extraCardShell(itemId, preview, meta, actions) {
    const article = el('article', 'beagu-store-design-card beagu-store-extra-card');
    article.dataset.itemId = itemId;
    article.append(preview, meta, actions);
    return article;
  }
  function extraPriceEl(price) {
    const priceEl = el('span', 'beagu-store-price');
    priceEl.append(document.createTextNode('🏐 ' + fmt(price)), el('small', null, '배구공'));
    return priceEl;
  }

  function renderExtras() {
    if (!extrasGrid) return;
    const slot = catalog.compareSlot;
    const ticket = catalog.questionTicket;
    // ① 비교 칸 확장권
    if (compareSlotGrid) {
      const unlocks = state.summary ? compareSlotUnlocks() : 0;
      const slots = 2 + unlocks;
      const preview = el('div', 'beagu-store-extra-preview beagu-store-slot-preview');
      for (let i = 1; i <= 5; i++) {
        const pip = el('span', 'beagu-store-slot-pip' + (i <= slots ? ' is-open' : ''), String(i));
        pip.title = i <= slots ? i + '번째 비교 칸 (열림)' : i + '번째 비교 칸 (스토어에서 열기)';
        preview.append(pip);
      }
      preview.append(el('span', 'beagu-store-slot-caption', state.summary ? '지금 ' + slots + ' / 5칸' : '기본 2칸 · 최대 5칸'));
      const meta = el('div', 'beagu-store-design-meta');
      const nameRow = el('div', 'beagu-store-design-name-row');
      nameRow.append(titleWithInfo(el('h3', 'beagu-store-design-name', slot.name), slot.name + ' 설명 보기', 'storeCompareSlotHint'), extraPriceEl(slot.price_points));
      meta.append(nameRow, el('p', 'beagu-store-design-tagline', slot.tagline));
      const badges = el('div', 'beagu-store-badges');
      badges.append(el('span', 'beagu-store-badge' + (unlocks ? ' owned' : ''), '학교·지역 공용 +1칸'));
      if (state.summary && unlocks < 3) {
        const have = Number(state.summary.total_points ?? 0);
        if (have < Number(slot.price_points)) badges.append(el('span', 'beagu-store-badge', '배구공 ' + fmt(Number(slot.price_points) - have) + '개 더 필요'));
      }
      meta.append(badges);
      const actions = el('div', 'beagu-store-design-actions');
      if (!state.summary) {
        const link = el('a', 'beagu-store-btn secondary', '회원번호로 로그인'); link.href = 'member-card.html'; actions.append(link);
      } else if (unlocks >= 3) {
        const done = el('button', 'beagu-store-btn is-owned', '최대 5칸 열림'); done.type = 'button'; done.disabled = true; actions.append(done);
      } else {
        const buy = el('button', 'beagu-store-btn', '+1칸 구매하기 · ' + fmt(slot.price_points) + '개');
        buy.type = 'button'; buy.dataset.extraAction = 'purchase'; buy.dataset.itemId = slot.id; buy.disabled = !!state.busy;
        actions.append(buy);
      }
      compareSlotGrid.replaceChildren(extraCardShell(slot.id, preview, meta, actions));
    }
    // ② 볼리 질문권
    if (ticketGrid) {
      const count = state.summary ? questionTicketCount() : 0;
      const preview = el('div', 'beagu-store-extra-preview beagu-store-ticket-preview');
      preview.append(el('strong', 'beagu-store-ticket-count', '🎫 ×' + count), el('span', 'beagu-store-ticket-note', '보관형 · 사용 시 오늘 +5회'));
      const meta = el('div', 'beagu-store-design-meta');
      const nameRow = el('div', 'beagu-store-design-name-row');
      nameRow.append(titleWithInfo(el('h3', 'beagu-store-design-name', ticket.name), ticket.name + ' 설명 보기', 'storeTicketHint'), extraPriceEl(ticket.price_points));
      meta.append(nameRow, el('p', 'beagu-store-design-tagline', ticket.tagline));
      const badges = el('div', 'beagu-store-badges');
      if (count > 0) badges.append(el('span', 'beagu-store-badge owned', '보관 중 ' + fmt(count) + '장'));
      if (state.summary && count === 0) {
        const have = Number(state.summary.total_points ?? 0);
        if (have < Number(ticket.price_points)) badges.append(el('span', 'beagu-store-badge', '배구공 ' + fmt(Number(ticket.price_points) - have) + '개 더 필요'));
      }
      meta.append(badges);
      const actions = el('div', 'beagu-store-design-actions');
      if (!state.summary) {
        const link = el('a', 'beagu-store-btn secondary', '회원번호로 로그인'); link.href = 'member-card.html'; actions.append(link);
      } else {
        const buy = el('button', 'beagu-store-btn', '구매하기 · ' + fmt(ticket.price_points) + '개');
        buy.type = 'button'; buy.dataset.extraAction = 'purchase'; buy.dataset.itemId = ticket.id; buy.disabled = !!state.busy;
        actions.append(buy);
        if (count > 0) {
          const use = el('button', 'beagu-store-btn soft', '보관 ' + fmt(count) + '장 · 사용하기 (+5회)');
          use.type = 'button'; use.dataset.extraAction = 'use-ticket'; use.disabled = !!state.busy;
          actions.append(use);
        }
      }
      ticketGrid.replaceChildren(extraCardShell(ticket.id, preview, meta, actions));
    }
    // ③ 피드카드 은은한 꾸미기
    if (decoGrid) {
      decoGrid.replaceChildren(...catalog.feedDecos.map((deco) => {
        const item = serverItem(deco.id);
        const owned = item?.owned === true;
        const placed = state.summary ? decoPlacementFor(deco.id) : null;
        const preview = el('div', 'beagu-store-preview');
        preview.append(buildDecoDemo(deco, '2026 종합 84.2점'));
        const meta = el('div', 'beagu-store-design-meta');
        const nameRow = el('div', 'beagu-store-design-name-row');
        nameRow.append(titleWithInfo(el('h3', 'beagu-store-design-name', deco.name), deco.name + ' 설명 보기', 'storeDecoHint'), extraPriceEl(deco.price_points));
        meta.append(nameRow, el('p', 'beagu-store-design-tagline', deco.tagline));
        const badges = el('div', 'beagu-store-badges');
        badges.append(el('span', 'beagu-store-badge', '모두의 피드 7일'));
        if (owned) badges.append(el('span', 'beagu-store-badge owned', '보유 중'));
        if (placed) badges.append(el('span', 'beagu-store-badge equipped', '적용 중 · ' + (placed.school_name || placed.school_id)));
        if (state.summary && !owned) {
          const have = Number(state.summary.total_points ?? 0);
          if (have < Number(deco.price_points)) badges.append(el('span', 'beagu-store-badge', '배구공 ' + fmt(Number(deco.price_points) - have) + '개 더 필요'));
        }
        meta.append(badges);
        const actions = el('div', 'beagu-store-design-actions');
        if (!state.summary) {
          const link = el('a', 'beagu-store-btn secondary', '회원번호로 로그인'); link.href = 'member-card.html'; actions.append(link);
        } else if (owned) {
          const pick = el('button', 'beagu-store-btn soft', placed ? '다른 학교로 옮기기' : '학교에 적용하기');
          pick.type = 'button'; pick.dataset.extraAction = 'pick-deco'; pick.dataset.itemId = deco.id; pick.disabled = !!state.busy;
          actions.append(pick);
        } else {
          const buy = el('button', 'beagu-store-btn', '구매하기 · ' + fmt(deco.price_points) + '개');
          buy.type = 'button'; buy.dataset.extraAction = 'purchase'; buy.dataset.itemId = deco.id; buy.disabled = !!state.busy;
          actions.append(buy);
        }
        return extraCardShell(deco.id, preview, meta, actions);
      }));
    }
  }

  function renderInventoryExtras() {
    if (!inventorySection) return;
    const loggedIn = !!state.summary;
    if (!loggedIn) {
      if (inventorySlotGroup) inventorySlotGroup.hidden = true;
      if (inventoryTicketGroup) inventoryTicketGroup.hidden = true;
      if (inventoryDecoGroup) inventoryDecoGroup.hidden = true;
      return;
    }
    // 비교 칸
    if (inventorySlotGroup && inventorySlotsNote) {
      const unlocks = compareSlotUnlocks();
      inventorySlotGroup.hidden = false;
      inventorySlotsNote.textContent = '지금 ' + compareSlotCount() + ' / 5칸 · 비교 칸 확장권 ' + unlocks + '회 구매함' + (unlocks < 3 ? ' (스토어의 「비교 칸 확장권」으로 +1칸씩 늘릴 수 있어요)' : ' · 최대 5칸');
    }
    // 볼리 질문권
    if (inventoryTicketGroup && inventoryTicketGrid) {
      const count = questionTicketCount();
      inventoryTicketGroup.hidden = count === 0;
      if (count > 0) {
        const article = el('article', 'beagu-store-inventory-item');
        article.dataset.inventoryKind = 'question_ticket';
        article.dataset.itemId = 'question_ticket';
        const preview = el('div', 'beagu-store-inventory-preview');
        preview.append(el('div', 'beagu-store-extra-preview beagu-store-ticket-preview', '🎫 ×' + count));
        const badges = el('div', 'beagu-store-badges');
        badges.append(el('span', 'beagu-store-badge owned', '보관 중 ' + fmt(count) + '장'));
        const btn = el('button', 'beagu-store-btn soft', '사용하기 (+5회)');
        btn.type = 'button'; btn.dataset.inventoryAction = 'use-ticket'; btn.dataset.itemId = 'question_ticket'; btn.disabled = !!state.busy;
        article.append(preview, el('h4', 'beagu-store-inventory-name', '볼리 질문권 ×' + count), el('p', 'beagu-store-inventory-tagline', '사용하면 오늘(한국 시간 자정까지) 볼리 질문 한도가 +5회 늘어나요.'), badges, btn);
        inventoryTicketGrid.replaceChildren(article);
      } else {
        inventoryTicketGrid.replaceChildren();
      }
    }
    // 피드카드 꾸미기
    if (inventoryDecoGroup && inventoryDecoGrid) {
      const ownedIds = ownedDecoIds();
      const placements = decoPlacements();
      inventoryDecoGroup.hidden = ownedIds.length === 0 && placements.length === 0;
      inventoryDecoGrid.replaceChildren(...ownedIds.map((id) => {
        const deco = catalog.feedDeco(id);
        const placed = placements.find((p) => p.deco_id === id) || null;
        const article = el('article', 'beagu-store-inventory-item');
        article.dataset.inventoryKind = 'feed_card_deco';
        article.dataset.itemId = id;
        const preview = el('div', 'beagu-store-inventory-preview');
        preview.append(buildDecoDemo(deco));
        const badges = el('div', 'beagu-store-badges');
        badges.append(el('span', 'beagu-store-badge owned', '보유 중'));
        if (placed) badges.append(el('span', 'beagu-store-badge equipped', '적용 중 · ' + (placed.school_name || placed.school_id)));
        const btn = el('button', 'beagu-store-btn' + (state.decoItemId === id ? '' : ' soft'), state.decoItemId === id ? '학교 고르는 중…' : (placed ? '다른 학교로 옮기기' : '학교에 적용하기'));
        btn.type = 'button'; btn.dataset.inventoryAction = 'pick-deco'; btn.dataset.itemId = id; btn.disabled = !!state.busy;
        article.append(preview, el('h4', 'beagu-store-inventory-name', deco.name), el('p', 'beagu-store-inventory-tagline', deco.tagline), badges, btn);
        return article;
      }));
      if (decoApplyPanel) {
        decoApplyPanel.hidden = !state.decoItemId;
        if (decoApplyFor) decoApplyFor.textContent = state.decoItemId ? '— ' + (catalog.feedDeco(state.decoItemId)?.name || '') : '';
      }
      if (decoActiveList) {
        const rows = placements.map((p) => {
          const d = catalog.feedDeco(p.deco_id);
          const row = el('div', 'beagu-store-deco-active-row');
          row.dataset.decoActiveSchool = p.school_id;
          row.append(el('strong', 'beagu-store-deco-active-school', p.school_name || p.school_id), el('span', 'beagu-store-deco-active-meta', (d ? d.name : p.deco_id) + ' · ' + daysLeftText(p.expires_at)));
          return row;
        });
        decoActiveList.replaceChildren(...rows);
      }
    }
  }
  if (extrasGrid) extrasGrid.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-extra-action]');
    if (!btn) return;
    const act = btn.dataset.extraAction, itemId = btn.dataset.itemId;
    if (act === 'purchase') void purchaseExtra(itemId);
    if (act === 'use-ticket') void useQuestionTicket();
    if (act === 'pick-deco') pickDecoItem(itemId);
  });
  if (decoSearchInput) {
    let decoSearchTimer = 0;
    decoSearchInput.addEventListener('input', () => {
      clearTimeout(decoSearchTimer);
      decoSearchTimer = setTimeout(() => { void renderDecoSearchResults(); }, 120);
    });
    decoSearchInput.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') { decoSearchInput.value = ''; void renderDecoSearchResults(); }
    });
  }
  if (decoSearchResults) decoSearchResults.addEventListener('click', (event) => {
    const btn = event.target.closest('button[data-deco-school-id]');
    if (btn) void applyCardDeco(btn.dataset.decoSchoolId);
  });

  renderEbooks();
  renderDesigns();
  renderBolly();
  renderExtras();
  renderInventory();
  void load();
})();
