/* v2.02.42 local candidate · region-finder 「지도로 찾기」 (2단계: 전국 17개 시·도 → 시·도 안의 교육지원청)
 * 로컬 정적 데이터: data/region-map-v1.json (KOSTAT 2013 시군구 경계를 교육지원청 관할로 묶음, 외부 CDN 없음)
 * 기존 regionSelect / officeSelect 텍스트 선택과 양방향으로 동기화한다. 지도는 선택 UI만 담당하며
 * 서버 권한·요청 직렬화(school search serial) 로직은 기존 region-finder 인라인 스크립트가 그대로 소유한다. */
(() => {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const DATA_URL = 'data/region-map-v1.json?v=20270101-v202243regionfix';
  const ZOOM_MS = 340;
  const state = {
    data: null, ready: false, mode: 'national', sido: '', office: '', external: false,
    vb: { x: 0, y: 0, w: 1000, h: 1060 }, anim: 0, layers: new Map(), natPaths: new Map(), natLabels: null
  };
  let el = null;
  const $ = id => document.getElementById(id);
  const bySido = key => state.data && state.data.sidos.find(s => s.key === key) || null;
  const officeOf = (sido, value) => sido ? sido.offices.find(o => o.value === value) || null : null;
  const svgEl = (tag, attrs) => { const n = document.createElementNS(NS, tag); if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  const boxOf = arr => ({ x: arr[0], y: arr[1], w: arr[2], h: arr[3] });
  const NATIONAL_BOX = () => boxOf([0, 0, state.data.viewBox.width, state.data.viewBox.height]);
  const reducedMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  /* ---------- init ---------- */
  function init() {
    const section = $('beaguRegionMapSection');
    if (!section || section.dataset.mapReady === '1') return;
    section.dataset.mapReady = '1';
    el = {
      section, svg: $('beaguRegionMapSvg'), stage: $('beaguRegionMapStage'), tip: $('beaguRegionMapTip'),
      crumb: $('beaguRegionMapBreadcrumb'), back: $('beaguRegionMapBack'), status: $('beaguRegionMapStatus'),
      chips: $('beaguRegionMapChips'), view: $('beaguRegionMapView')
    };
    if (!el.svg || !el.stage || !el.crumb || !el.status || !el.chips) return;
    el.svg.setAttribute('tabindex', '-1');
    if (el.back) el.back.addEventListener('click', () => requestNational(true));
    const rs = $('regionSelect'), os = $('officeSelect');
    if (rs) rs.addEventListener('change', () => syncFromSelects());
    if (os) os.addEventListener('change', () => syncFromSelects());
    const reset = $('beaguRegionReset');
    if (reset) reset.addEventListener('click', () => { window.setTimeout(() => syncFromSelects(), 0); });
    window.addEventListener('resize', () => { if (state.ready) layoutCurrentLabels(); });
    if (el.tip) el.tip.hidden = true;
    load();
  }

  async function load() {
    try {
      if (typeof fetch !== 'function') throw new Error('FETCH_UNAVAILABLE');
      const res = await fetch(DATA_URL, { cache: 'default' });
      if (!res.ok) throw new Error('HTTP_' + res.status);
      const data = await res.json();
      if (!data || data.schema !== 'beagu-region-map-v1' || !Array.isArray(data.sidos) || data.sidos.length !== 17 || !data.offices) throw new Error('INVALID_MAP_DATA');
      for (const s of data.sidos) {
        s.offices = Array.isArray(data.offices[s.key]) ? data.offices[s.key] : [];
        if (!s.offices.length) throw new Error('INVALID_MAP_DATA');
      }
      state.data = data;
      state.vb = NATIONAL_BOX();
      setViewBox(state.vb);
      buildNationalLayer();
      state.ready = true;
      syncFromSelects();
    } catch (error) {
      console.warn('지역 지도 자료를 불러오지 못했습니다. 위 선택 목록을 이용해 주세요.', error);
      if (el) {
        if (el.stage) el.stage.hidden = true;
        if (el.chips) el.chips.hidden = true;
        if (el.status) el.status.textContent = '지도 자료를 불러오지 못했어요. 위 선택 목록에서 시·도와 교육지원청을 고를 수 있어요.';
        if (el.section) el.section.dataset.mapState = 'error';
      }
    }
  }

  /* ---------- text ↔ map sync ---------- */
  function syncFromSelects(opts = {}) {
    if (!state.ready) return;
    const rs = $('regionSelect'), os = $('officeSelect');
    const region = rs ? rs.value || '' : '';
    const office = os ? os.value || '' : '';
    const sido = bySido(region);
    if (!region) { showNational(); if (opts.focusMap) focusMap('대한민국 시·도 지도'); return; }
    if (!sido) { showNational({ external: true }); return; }
    if (state.mode !== 'zoom' || state.sido !== region) enterSido(region, { office, focusMap: !!opts.focusMap });
    else { applyOfficeSelection(office); if (opts.focusMap) focusMap(sido.name + ' 교육지원청 지도'); }
  }

  function enterSido(key, opts = {}) {
    const sido = bySido(key); if (!sido) return;
    state.mode = 'zoom'; state.sido = key; state.office = opts.office || ''; state.external = false;
    let layer = state.layers.get(key);
    if (!layer) { layer = buildOfficeLayer(sido); state.layers.set(key, layer); }
    for (const [k, l] of state.layers) { if (k !== key) clearLayerSelection(l); setLayerVisible(l.el, k === key); }
    setLayerVisible(el.natLayer, false);
    setLayerVisible(layer.el, true);
    layoutOfficeLabels(layer, sido);
    applyOfficeSelection(state.office);
    animateTo(boxOf(sido.zoomBox));
    if (opts.focusMap) focusMap(sido.name + ' 교육지원청 지도');
  }

  function showNational(opts = {}) {
    if (!state.data) return;
    state.mode = 'national'; state.sido = ''; state.office = ''; state.external = !!opts.external;
    for (const l of state.layers.values()) setLayerVisible(l.el, false);
    if (el.natLayer) setLayerVisible(el.natLayer, true);
    layoutNationalLabels();
    updateUI();
    animateTo(NATIONAL_BOX());
  }

  function requestSido(key, source) {
    const rs = $('regionSelect'); if (!rs) return;
    if (rs.value !== key) { rs.value = key; rs.dispatchEvent(new Event('change', { bubbles: true })); }
    syncFromSelects({ focusMap: source !== 'chip' });
    if (source === 'chip') focusActiveChip();
  }
  function requestOffice(value, source) {
    const os = $('officeSelect'); if (!os || state.mode !== 'zoom') return;
    if (os.value !== value) { os.value = value; os.dispatchEvent(new Event('change', { bubbles: true })); }
    syncFromSelects();
    if (source === 'chip') focusActiveChip();
  }
  function requestNational(focus) {
    const rs = $('regionSelect'); if (!rs) return;
    if (rs.value) { rs.value = ''; rs.dispatchEvent(new Event('change', { bubbles: true })); }
    syncFromSelects({ focusMap: !!focus });
  }
  function focusActiveChip() {
    const chip = el.chips.querySelector('.beagu-region-map-chip[aria-pressed="true"]') || el.chips.querySelector('.beagu-region-map-chip');
    if (!chip) return;
    try { chip.focus({ preventScroll: true }); } catch { try { chip.focus(); } catch { /* noop */ } }
  }

  /* ---------- layers ---------- */
  function setLayerVisible(node, visible) {
    node.style.display = visible ? '' : 'none';
    if (visible) { node.removeAttribute('aria-hidden'); node.removeAttribute('inert'); }
    else { node.setAttribute('aria-hidden', 'true'); node.setAttribute('inert', ''); }
  }

  function buildNationalLayer() {
    const g = svgEl('g', { class: 'beagu-region-map-layer beagu-region-map-national', 'data-map-layer': 'national' });
    for (const sido of state.data.sidos) {
      const p = svgEl('path', {
        d: sido.path, class: 'beagu-region-map-region', role: 'button', tabindex: '0',
        'aria-label': sido.name, 'aria-pressed': 'false', 'data-map-sido': sido.key
      });
      bindTip(p, sido.name, '눌러서 교육지원청 보기');
      onActivate(p, () => requestSido(sido.key));
      p.addEventListener('click', hideTip);
      g.append(p);
      state.natPaths.set(sido.key, p);
    }
    const lg = svgEl('g', { class: 'beagu-region-map-labels', 'aria-hidden': 'true' });
    for (const sido of state.data.sidos) {
      const t = svgEl('text', { class: 'beagu-region-map-label', x: sido.point[0], y: sido.point[1], 'data-map-label-sido': sido.key });
      t.textContent = sido.short;
      lg.append(t);
    }
    state.natLabels = lg;
    g.append(lg);
    el.natLayer = g;
    el.svg.append(g);
    layoutNationalLabels();
  }

  function buildOfficeLayer(sido) {
    const g = svgEl('g', { class: 'beagu-region-map-layer beagu-region-map-office-layer', 'data-map-layer': 'office', 'data-map-sido': sido.key });
    const paths = new Map(), labels = new Map();
    const zb = boxOf(sido.zoomBox);
    // A far island outside the zoom frame (e.g. 울릉도) is drawn in its inset instead, so its true-position path stays out of the tab order.
    const offscreen = o => Array.isArray(o.bbox) && (o.bbox[2] < zb.x || o.bbox[0] > zb.x + zb.w || o.bbox[3] < zb.y || o.bbox[1] > zb.y + zb.h);
    for (const office of sido.offices) {
      const off = offscreen(office);
      const p = svgEl('path', {
        d: office.path, class: 'beagu-region-map-region beagu-region-map-office' + (off ? ' is-offscreen' : ''), role: 'button', tabindex: off ? '-1' : '0',
        'aria-label': office.name, 'aria-pressed': 'false', 'data-map-office': office.value
      });
      bindTip(p, office.name, sido.name + ' · 눌러서 학교 보기');
      onActivate(p, () => requestOffice(office.value));
      p.addEventListener('click', hideTip);
      g.append(p); paths.set(office.value, p);
    }
    const outline = svgEl('path', { d: sido.path, class: 'beagu-region-map-outline', 'aria-hidden': 'true' });
    g.append(outline);
    const lg = svgEl('g', { class: 'beagu-region-map-labels', 'aria-hidden': 'true' });
    for (const office of sido.offices) {
      const t = svgEl('text', { class: 'beagu-region-map-label', x: office.point[0], y: office.point[1], 'data-map-office': office.value });
      t.textContent = office.label;
      lg.append(t); labels.set(office.value, t);
    }
    g.append(lg);
    const insets = buildInsets(sido, g);
    el.svg.append(g);
    return { el: g, sido, paths, labels, outline, insets };
  }

  /* ---------- inset boxes (울릉도·독도 / 서해5도): far islands drawn inside a rounded card in the zoom view ---------- */
  function buildInsets(sido, parent) {
    const list = [];
    for (const inset of (Array.isArray(sido.insets) ? sido.insets : [])) {
      const [bx, by, bw, bh] = inset.box;
      const clipId = 'beaguRegionMapInsetClip-' + inset.id;
      const g = svgEl('g', { class: 'beagu-region-map-inset', 'data-map-inset': inset.id, 'data-map-inset-office': inset.office });
      const defs = svgEl('defs');
      const clip = svgEl('clipPath', { id: clipId });
      clip.append(svgEl('rect', { x: bx, y: by, width: bw, height: bh, rx: 10 }));
      defs.append(clip); g.append(defs);
      const bg = svgEl('rect', { class: 'beagu-region-map-inset-bg', x: bx, y: by, width: bw, height: bh, rx: 10 });
      const shapes = svgEl('g', { class: 'beagu-region-map-inset-shapes', 'clip-path': 'url(#' + clipId + ')', 'aria-hidden': 'true' });
      for (const sh of (inset.shapes || [])) {
        shapes.append(svgEl('path', { class: 'beagu-region-map-inset-island', d: sh.d, 'data-map-inset-island': sh.name || '' }));
      }
      const label = svgEl('text', { class: 'beagu-region-map-inset-label', x: inset.labelAt[0], y: inset.labelAt[1], 'font-size': Number(inset.labelSize).toFixed(2), 'data-map-inset-label': inset.id });
      label.textContent = inset.label;
      const office = officeOf(sido, inset.office);
      const hit = svgEl('rect', {
        class: 'beagu-region-map-inset-hit', x: bx, y: by, width: bw, height: bh, rx: 10, role: 'button', tabindex: '0',
        'aria-label': inset.label + ' — ' + (office ? office.name : inset.office) + ' 선택', 'aria-pressed': 'false', 'data-map-inset-hit': inset.id
      });
      bindTip(hit, inset.label, sido.name + ' · 눌러서 학교 보기');
      onActivate(hit, () => requestOffice(inset.office));
      hit.addEventListener('click', hideTip);
      g.append(bg, shapes, label, hit);
      parent.append(g);
      list.push({ data: inset, el: g, hit });
    }
    return list;
  }

  function onActivate(node, fn) {
    node.addEventListener('click', fn);
    node.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar') { ev.preventDefault(); fn(ev); }
    });
  }

  /* ---------- selection / UI ---------- */
  function clearLayerSelection(layer) {
    for (const [, p] of layer.paths) { p.classList.remove('is-selected'); p.setAttribute('aria-pressed', 'false'); }
    for (const [, t] of layer.labels) t.classList.remove('is-selected');
    for (const ins of (layer.insets || [])) { ins.el.classList.remove('is-selected'); ins.hit.setAttribute('aria-pressed', 'false'); }
    if (layer.outline) layer.outline.classList.remove('is-muted');
  }
  function applyOfficeSelection(value) {
    state.office = value || '';
    const layer = state.layers.get(state.sido);
    if (layer) {
      for (const [val, p] of layer.paths) {
        const sel = val === state.office;
        p.classList.toggle('is-selected', sel);
        p.setAttribute('aria-pressed', sel ? 'true' : 'false');
      }
      for (const [val, t] of layer.labels) t.classList.toggle('is-selected', val === state.office);
      for (const ins of (layer.insets || [])) {
        const sel = ins.data.office === state.office;
        ins.el.classList.toggle('is-selected', sel);
        ins.hit.setAttribute('aria-pressed', sel ? 'true' : 'false');
      }
      if (layer.outline) layer.outline.classList.toggle('is-muted', !!state.office);
    }
    updateUI();
  }

  function updateUI() {
    const sido = state.mode === 'zoom' ? bySido(state.sido) : null;
    const office = sido ? officeOf(sido, state.office) : null;
    el.section.dataset.mapMode = state.mode;
    el.section.dataset.mapSido = state.sido;
    el.section.dataset.mapOffice = state.office;
    el.section.dataset.mapExternal = state.external ? 'true' : 'false';
    el.svg.setAttribute('aria-label', sido ? sido.name + ' 교육지원청 지도' : '대한민국 시·도 지도');
    if (el.back) el.back.hidden = state.mode !== 'zoom';
    renderBreadcrumb(sido);
    renderStatus(sido, office);
    renderChips(sido);
    if (el.view) el.view.textContent = !sido ? '전국' : (office ? sido.short + ' · ' + office.label : sido.short);
    if (state.mode === 'national') {
      for (const [, p] of state.natPaths) { p.classList.remove('is-selected'); p.setAttribute('aria-pressed', 'false'); }
    }
  }

  function crumbSeparator() {
    const s = document.createElement('span'); s.className = 'beagu-region-map-sep'; s.setAttribute('aria-hidden', 'true'); s.textContent = '›'; return s;
  }
  function renderBreadcrumb(sido) {
    const nav = el.crumb; nav.replaceChildren();
    if (state.mode !== 'zoom' || !sido) {
      const cur = document.createElement('span'); cur.className = 'beagu-region-map-crumb-current'; cur.setAttribute('aria-current', 'location'); cur.textContent = '전국';
      nav.append(cur); return;
    }
    const all = document.createElement('button'); all.type = 'button'; all.className = 'beagu-region-map-crumb-btn';
    all.textContent = '전국'; all.setAttribute('aria-label', '전국 지도로 돌아가기'); all.addEventListener('click', () => requestNational(true));
    const sBtn = document.createElement('button'); sBtn.type = 'button'; sBtn.className = 'beagu-region-map-crumb-btn';
    sBtn.textContent = sido.name; sBtn.setAttribute('aria-label', sido.name + ' 전체 선택'); sBtn.addEventListener('click', () => requestOffice('', 'chip'));
    const cur = document.createElement('span'); cur.className = 'beagu-region-map-crumb-current'; cur.setAttribute('aria-current', 'location');
    const office = officeOf(sido, state.office);
    cur.textContent = office ? office.name : '전체';
    nav.append(all, crumbSeparator(), sBtn, crumbSeparator(), cur);
  }
  function renderStatus(sido, office) {
    let msg;
    if (state.external) msg = '재외한국학교는 지도에 표시하지 않아요. 위 선택 목록에서 국가를 골라 주세요.';
    else if (state.mode !== 'zoom' || !sido) msg = '전국 17개 시·도 · 지도나 아래 목록에서 시·도를 골라요.';
    else if (!office) msg = sido.name + ' 전체 · 교육지원청 ' + sido.offices.length + '곳 중에서 지도나 아래 목록으로 골라요.';
    else msg = office.name + ' 선택됨 · ' + sido.name;
    el.status.textContent = msg;
  }
  function renderChips(sido) {
    if (!state.ready) return;
    const frag = document.createDocumentFragment();
    const btn = (text, ariaLabel, pressed, onClick, attrs) => {
      const li = document.createElement('li');
      const b = document.createElement('button'); b.type = 'button'; b.className = 'beagu-region-map-chip';
      b.textContent = text; b.setAttribute('aria-label', ariaLabel); b.setAttribute('aria-pressed', pressed ? 'true' : 'false');
      if (attrs) for (const k in attrs) b.setAttribute(k, attrs[k]);
      b.addEventListener('click', () => { if (attrs && 'data-map-chip-sido' in attrs) requestSido(attrs['data-map-chip-sido'], 'chip'); else if ('data-map-chip-office' in attrs) requestOffice(attrs['data-map-chip-office'], 'chip'); });
      li.append(b); return li;
    };
    if (state.mode !== 'zoom' || !sido) {
      for (const s of state.data.sidos) {
        frag.append(btn(s.short, s.name + ' 선택', false, null, { 'data-map-chip-sido': s.key }));
      }
    } else {
      const office = officeOf(sido, state.office);
      frag.append(btn('전체', sido.name + ' 전체 선택', !office, null, { 'data-map-chip-office': '' }));
      for (const o of sido.offices) {
        frag.append(btn(o.label, o.name + ' 선택', !!office && office.value === o.value, null, { 'data-map-chip-office': o.value }));
      }
    }
    el.chips.replaceChildren(frag);
  }

  /* ---------- labels & zoom ---------- */
  function labelMetrics(box, shrink) {
    // Label size in viewBox units scales with the map box so the labels keep the same relative size at every screen width.
    return { units: box.w * 0.031 * (shrink || 1) };
  }
  function applyGroupFont(group, units) {
    if (!group) return;
    group.setAttribute('font-size', units.toFixed(2));
    group.setAttribute('stroke-width', (units * 0.12).toFixed(2));
  }
  function layoutNationalLabels() {
    if (!state.natLabels || !state.data) return;
    const box = NATIONAL_BOX();
    applyGroupFont(state.natLabels, labelMetrics(box, 1).units);
  }
  function textWidth(text, units) {
    let w = 0;
    for (const ch of String(text)) {
      if (ch === ' ') w += .32;
      else if (/[()·]/.test(ch)) w += .46;
      else if (/[0-9A-Za-z]/.test(ch)) w += .58;
      else w += 1;
    }
    return w * units;
  }
  function layoutOfficeLabels(layer, sido) {
    const box = boxOf(sido.zoomBox);
    const group = layer.el.querySelector('.beagu-region-map-labels');
    const order = [...sido.offices].sort((a, b) => (b.area || 0) - (a.area || 0));
    // Try the normal label size first; shrink a little on dense sido (경기·경남·전남 등) before hiding any label.
    const sizes = [1, .94, .88, .82];
    let chosen = null;
    for (const shrink of sizes) {
      const m = labelMetrics(box, shrink);
      const placed = [], hidden = [];
      for (const o of order) {
        const w = textWidth(o.label, m.units), h = m.units * 1.05;
        const b = [o.point[0] - w / 2, o.point[1] - h / 2, o.point[0] + w / 2, o.point[1] + h / 2];
        const pad = m.units * 0.28;
        const hit = placed.some(p => !(b[2] + pad < p[0] || b[0] - pad > p[2] || b[3] + pad < p[1] || b[1] - pad > p[3]));
        if (hit) hidden.push(o.value); else placed.push(b);
      }
      chosen = { m, hidden };
      if (!hidden.length) break;
    }
    applyGroupFont(group, chosen.m.units);
    const hide = new Set(chosen.hidden);
    for (const [val, t] of layer.labels) t.style.display = hide.has(val) ? 'none' : '';
  }
  function layoutCurrentLabels() {
    if (!state.ready) return;
    if (state.mode === 'zoom') { const layer = state.layers.get(state.sido); const sido = bySido(state.sido); if (layer && sido) layoutOfficeLabels(layer, sido); }
    else layoutNationalLabels();
  }

  function setViewBox(v) {
    state.vb = { x: v.x, y: v.y, w: v.w, h: v.h };
    el.svg.setAttribute('viewBox', v.x.toFixed(2) + ' ' + v.y.toFixed(2) + ' ' + v.w.toFixed(2) + ' ' + v.h.toFixed(2));
  }
  function animateTo(target) {
    if (state.anim) { cancelAnimationFrame(state.anim); state.anim = 0; }
    const from = { ...state.vb };
    const same = Math.abs(from.x - target.x) < .01 && Math.abs(from.y - target.y) < .01 && Math.abs(from.w - target.w) < .01 && Math.abs(from.h - target.h) < .01;
    if (reducedMotion() || same) { setViewBox(target); return; }
    const t0 = performance.now();
    const step = now => {
      const p = clamp((now - t0) / ZOOM_MS, 0, 1);
      const e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      setViewBox({ x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e, w: from.w + (target.w - from.w) * e, h: from.h + (target.h - from.h) * e });
      if (p < 1) state.anim = requestAnimationFrame(step); else { state.anim = 0; setViewBox(target); }
    };
    state.anim = requestAnimationFrame(step);
  }

  /* ---------- tooltip / focus ---------- */
  function bindTip(node, main, sub) {
    node.addEventListener('pointerenter', ev => { if (ev.pointerType !== 'touch') showTip(node, main, sub, ev); });
    node.addEventListener('pointermove', ev => { if (ev.pointerType !== 'touch') showTip(node, main, sub, ev); });
    node.addEventListener('pointerleave', hideTip);
    node.addEventListener('pointercancel', hideTip);
    node.addEventListener('focus', () => showTip(node, main, sub, null));
    node.addEventListener('blur', hideTip);
  }
  function showTip(node, main, sub, ev) {
    if (!el.tip) return;
    el.tip.replaceChildren();
    const strong = document.createElement('span'); strong.textContent = main;
    el.tip.append(strong);
    if (sub) { const small = document.createElement('small'); small.textContent = sub; el.tip.append(small); }
    el.tip.hidden = false;
    const stageBox = el.stage.getBoundingClientRect();
    const tipW = el.tip.offsetWidth || 140, tipH = el.tip.offsetHeight || 32;
    let x, y;
    if (ev && typeof ev.clientX === 'number' && ev.type !== 'focus') {
      x = ev.clientX - stageBox.left; y = ev.clientY - stageBox.top;
    } else {
      const r = node.getBoundingClientRect();
      x = r.left - stageBox.left + r.width / 2; y = r.top - stageBox.top + r.height / 3;
    }
    x = clamp(x, tipW / 2 + 4, Math.max(tipW / 2 + 4, stageBox.width - tipW / 2 - 4));
    y = Math.max(tipH * 1.14 + 4, y);
    el.tip.style.left = x.toFixed(1) + 'px';
    el.tip.style.top = y.toFixed(1) + 'px';
  }
  function hideTip() { if (el && el.tip) el.tip.hidden = true; }
  function focusMap(label) {
    if (!el || !el.svg) return;
    if (label) el.svg.setAttribute('aria-label', label);
    try { el.svg.focus({ preventScroll: true }); } catch { try { el.svg.focus(); } catch { /* noop */ } }
  }

  window.BeaguRegionMap = Object.freeze({
    version: '20270101-v202243regionfix',
    state: () => ({ ready: state.ready, mode: state.mode, sido: state.sido, office: state.office, external: state.external })
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
