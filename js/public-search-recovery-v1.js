/* Public directory only. No account state, telemetry, API clients or private results. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const form = document.querySelector('.beagu-home-school-search');
  const detail = byId('schoolInput');
  const input = detail || byId(form ? 'homeSchoolSearch' : 'searchInput');
  if (!input || window.top !== window.self) return;
  const anchor = form || detail?.closest('.search-surface') || byId('schoolPanel');
  if (!anchor) return;
  const root = document.documentElement;
  const mode = () => root.dataset.unifiedMode || 'all';
  let pending, serial = 0, timer, watch, selectedRegion = '';
  const validId = id => typeof id === 'string' && /^[A-Z0-9]{7}$/.test(id);
  const box = document.createElement('section');
  box.hidden = true;
  box.setAttribute('aria-label','공개 학교 명부');
  box.style.cssText = 'max-width:560px;width:100%;margin:12px auto;text-align:left;line-height:1.55;color:#193450;font-size:15px';
  anchor.after(box);
  const value = () => selectedRegion || input.value.trim().slice(0,80);
  const normalized = s => s.normalize('NFKC').toLowerCase().replace(/[\s·]/g,'');
  const el = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  function reset() {
    serial++;
    clearTimeout(timer);
    clearInterval(watch);
    box.hidden = true;
    box.replaceChildren();
  }
  async function read(key) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1300);
    try {
      const res = await fetch('data/public-compare-school-directory-v1.json?v=' + key, {
        credentials:'omit', referrerPolicy:'no-referrer', signal:controller.signal,
        cache:key === '20261120-static1' ? 'default' : 'reload'
      });
      if (!res.ok) throw Error('directory');
      const d = await res.json();
      if (d.schema_version !== 2 || d.source !== 'public.schools') throw Error('directory');
      return {rows: validate(d.rows, d.count)};
    } finally { clearTimeout(timeout); }
  }
  function validate(rows, count) {
    if (!Array.isArray(rows) || !rows.length || rows.length !== count || count > 15000) throw Error('directory');
    const seen = new Set();
    return rows.map(row => {
      if (!Array.isArray(row) || row.length !== 5) throw Error('row');
      const [id, name, province, office, type] = row;
      if (!validId(id) || seen.has(id) || typeof name !== 'string' || !name.trim() ||
          row.slice(1).some(x => x !== null && (typeof x !== 'string' || x.length > 160))) throw Error('row');
      seen.add(id);
      const region = [province, office].filter(Boolean).join(' · ');
      const short = String(office || '').replace(/^.*?(?:특별자치도|특별자치시|특별시|광역시|도)(?=.+교육지원청$)/,'');
      return {id, name, region, type, school:normalized(name),
        area:normalized(region + ' ' + (province || '') + short)};
    });
  }
  function snapshot() {
    const data = JSON.parse(byId('publicDirectorySnapshot').textContent);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date)) throw Error('date');
    const rows = data.rows.map(([id, name, group]) => [id, name, ...data.groups[group]]);
    return {rows: validate(rows, data.count), date:data.date};
  }
  function directory() {
    if (!pending) pending = read('20261120-static1').catch(() => read('search-recovery-1'))
      .catch(snapshot).catch(err => { pending = null; throw err; });
    return pending;
  }
  function source(data) {
    return data.date ? '저장된 공개 명부 · ' + data.date + ' 기준' : '공개 학교 명부';
  }
  function retry(run) {
    return action('다시 시도', () => { pending = null; run(); });
  }
  // Do not reveal an existing report, alter a tier, or reuse account data.
  // A late successful primary lookup always replaces these public fields.
  if (detail) {
    const card = document.createElement('section');
    card.setAttribute('aria-label','공개 학교 기본정보');
    card.setAttribute('aria-live','polite');
    card.hidden = true;
    card.style.cssText = 'padding:16px;margin:12px 0;background:white;color:#193450;border:1px solid #cbd7e7;border-radius:12px;line-height:1.65';
    box.after(card);
    const idNow = () => new URLSearchParams(location.search).get('school_id');
    const name = byId('schoolName');
    const rendered = () => !byId('mainContent').hidden && name.textContent.trim() && name.textContent.trim() !== '—';
    let generation = 0;
    async function basics() {
      const id = idNow(), current = ++generation;
      card.hidden = true;
      if (!validId(id) || rendered()) return;
      try {
        const data = await directory();
        if (current !== generation || idNow() !== id || rendered()) return;
        const school = data.rows.find(row => row.id === id);
        if (!school) return;
        card.replaceChildren(el('small', source(data)), el('h2',school.name),
          el('p',[school.region, school.type].filter(Boolean).join(' · ')),
          el('p','현재 공개 기본정보만 표시합니다. 전체 상세정보를 다시 불러올 수 있습니다.'));
        const reload = el('a','상세정보 다시 열기');
        reload.href = 'school-report.html?school_id=' + school.id;
        card.append(reload);
        if (data.date) card.append(' ', retry(basics));
        card.hidden = false;
        root.classList.remove('beagu-report-boot');
      } catch { /* Keep the primary error and the search field available. */ }
    }
    const hide = new MutationObserver(() => { if (rendered()) card.hidden = true; });
    hide.observe(name,{childList:true,subtree:true,characterData:true});
    hide.observe(byId('mainContent'),{attributes:true,attributeFilter:['hidden']});
    window.addEventListener('popstate', () => { card.hidden = true; setTimeout(basics,1200); });
    byId('clearSearch')?.addEventListener('click',reset);
    setTimeout(basics,1200);
  }
  function suggestionsReady() {
    const list = byId(detail ? 'suggestions' : 'beaguUnifiedSuggestions');
    return list && !list.hidden && list.childElementCount > 0;
  }
  function resultReady() {
    if (detail) return suggestionsReady();
    if (!form) return !!document.querySelector('#results .school-card') ||
      /^검색 결과\s*0개/.test(byId('resultCount')?.textContent || '');
    if (mode() === 'region' || root.dataset.unifiedSchoolSearch === '0') {
      return root.dataset.unifiedQuery === '1' &&
        !!document.querySelector('#beaguUnifiedCards [data-unified-source="region"]');
    }
    if (document.querySelector('#beaguUnifiedCards [data-unified-source="search"],#homeSchoolCards .school-card')) return true;
    const frame = byId('homeSchoolProtected');
    if (frame && !frame.hidden) {
      try {
        const doc = frame.contentDocument;
        return !!doc?.querySelector('#results .school-card') ||
          /^검색 결과\s*0개/.test(doc?.getElementById('resultCount')?.textContent || '');
      } catch { return false; }
    }
    return /^검색 결과\s*0개/.test(byId('homeSchoolResultCount')?.textContent || '');
  }
  function action(label, handler) {
    const button = el('button',label);
    button.type = 'button';
    button.style.cssText = 'padding:10px 14px;border-radius:10px;background:white;color:#1246a3;border:1px solid #b7c9dc;cursor:pointer;margin-top:6px';
    button.addEventListener('click',handler);
    return button;
  }
  async function show(q, preview, token) {
    const stale = () => token !== serial || q !== value() || (preview ? suggestionsReady() : resultReady());
    if (stale()) return;
    box.hidden = false;
    const note = el('div', '공개 학교 명부에서 찾고 있습니다…');
    note.setAttribute('role','status');
    box.replaceChildren(note);
    try {
      const data = await directory(), rows = data.rows;
      if (stale()) { if (token === serial) reset(); return; }
      const key = normalized(q);
      const regionsOnly = selectedRegion || mode() === 'region';
      const matches = regionsOnly ? [] : rows.filter(r => r.school.includes(key));
      if (mode() !== 'school' && (!matches.length || !preview || regionsOnly)) {
        const seen = new Set(matches.map(r => r.id));
        const area = key.replace(/전체$/, '');
        for (const r of rows) if (!seen.has(r.id) && area &&
          (r.area.includes(area) || /^(전국|대한민국)$/.test(area))) matches.push(r);
      }
      if (!matches.length && preview) { reset(); return; }
      note.textContent = preview ? '학교를 선택해 주세요.' : matches.length
        ? '공개 명부에서 찾은 학교 ' + matches.length.toLocaleString('ko-KR') + '곳'
        : '일치하는 학교가 없습니다. 학교명이나 지역명을 짧게 입력해 보세요.';
      if (data.date) {
        box.append(el('small',source(data)));
        if (!matches.length) {
          const compare = el('a','학교 비교에서 찾기');
          compare.href = 'statistics.html';
          box.append(' ',compare);
        }
        box.append(' ',retry(() => schedule(false, 0)));
      }
      let index = 0;
      const more = action('더 보기', () => append(12));
      function append(limit) {
        more.remove();
        for (const r of matches.slice(index, index+limit)) {
          const a = el('a', r.name);
          a.href = 'school-report.html?school_id=' + encodeURIComponent(r.id);
          a.style.cssText = 'display:block;background:#fff;color:#174592;padding:10px 14px;border:1px solid #cbd7e7;border-radius:10px;text-decoration:none;margin-top:5px;font-weight:700';
          const sub = el('small', r.region);
          sub.style.cssText = 'display:block;color:#405571;font-weight:400;font-size:13px';
          a.append(sub); box.append(a); index++;
        }
        if (index < matches.length) box.append(more);
      }
      append(preview ? 5 : 12);
    } catch {
      if (stale()) { if (token === serial) reset(); return; }
      note.textContent = '학교 목록을 불러오지 못했습니다. ';
      const compare = el('a','학교 비교에서 찾기');
      compare.href = 'statistics.html';
      box.append(compare, ' ', action('다시 시도', () => schedule(false, 0)));
    }
  }
  function schedule(preview, delay) {
    reset();
    const q = value(), token = serial;
    if (!normalized(q)) return;
    timer = setTimeout(() => {
      if (preview ? suggestionsReady() : resultReady()) return;
      void show(q, preview, token);
      let attempts = 0;
      watch = setInterval(() => {
        if (value() !== q || (preview ? suggestionsReady() : resultReady())) reset();
        else if (++attempts >= 60) clearInterval(watch);
      }, 500);
    }, delay);
  }
  input.addEventListener('input', e => {
    if (e.isComposing) { reset(); return; }
    selectedRegion = '';
    schedule(!!form || !!detail, form ? 500 : 1200);
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') reset();
    if (!form && e.key === 'Enter' && !e.isComposing) schedule(false, 1300);
  });
  // Capture before the region handler can stop propagation. A normal search
  // still owns the results, including any independently authenticated frame.
  form?.addEventListener('submit', e => {
    e.preventDefault();
    schedule(false, 1100);
  },true);
  const toolbar = byId('beaguUnifiedToolbar');
  function showPublicTabs() {
    if (toolbar && !root.dataset.unifiedReady) toolbar.style.setProperty('display','flex','important');
  }
  document.addEventListener('DOMContentLoaded',showPublicTabs,{once:true});
  if (toolbar) setTimeout(showPublicTabs,1500);
  toolbar?.addEventListener('click', e => {
    reset();
    const button = e.target.closest('[data-discovery-mode]');
    if (!button || root.dataset.unifiedReady) return;
    root.dataset.unifiedMode = button.dataset.discoveryMode;
    for (const item of e.currentTarget.querySelectorAll('[data-discovery-mode]'))
      item.setAttribute('aria-pressed',String(item === button));
    if (value()) schedule(false, 250);
  });
  byId('regionTab')?.addEventListener('click', reset);
  if (!form && !detail) {
    const province = byId('regionSelect'), office = byId('officeSelect');
    for (const select of [province, office]) select?.addEventListener('change', () => {
      selectedRegion = select === province ? province.value : office.value || province.value;
      if (selectedRegion) schedule(false, 1400); else reset();
    });
    byId('beaguRegionReset')?.addEventListener('click', () => { selectedRegion = ''; reset(); });
    // With no region scripts at all the default page otherwise has no text search.
    setTimeout(() => {
      if (byId('beaguRegionPersonalFeed')?.hidden && !root.dataset.regionFeedView && !value())
        byId('schoolPanel').hidden = false;
    },1600);
  }
  window.addEventListener('pagehide', reset);
  if (!detail && new URLSearchParams(location.search).has('q')) {
    if (!value()) input.value = new URLSearchParams(location.search).get('q').slice(0,80);
    if (!form) byId('schoolPanel').hidden = false;
    if (value()) schedule(false, 1400);
  }
})();
