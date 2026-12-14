/* Public directory only. No account state, telemetry, API clients or private results. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const form = document.querySelector('.beagu-home-school-search');
  const input = byId(form ? 'homeSchoolSearch' : 'searchInput');
  if (!input || window.top !== window.self) return;
  const anchor = form || byId('schoolPanel');
  if (!anchor) return;
  let pending, serial = 0, timer, watch;
  const box = document.createElement('section');
  box.hidden = true;
  box.setAttribute('aria-label','공개 학교 명부');
  box.style.cssText = 'max-width:560px;width:100%;margin:12px auto;text-align:left;line-height:1.55;color:#193450;font-size:15px';
  anchor.after(box);
  const value = () => input.value.trim().slice(0,80);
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
    const timeout = setTimeout(() => controller.abort(), 3200);
    try {
      const res = await fetch('data/public-compare-school-directory-v1.json?v=' + key, {
        credentials:'omit', referrerPolicy:'no-referrer', signal:controller.signal,
        cache:key === '20261120-static1' ? 'default' : 'reload'
      });
      if (!res.ok) throw Error('directory');
      const d = await res.json();
      if (d.schema_version !== 2 || d.source !== 'public.schools' || !Array.isArray(d.rows)
          || !d.rows.length || d.rows.length !== d.count || d.count > 15000) throw Error('directory');
      return d.rows.map(row => {
        if (!Array.isArray(row) || row.length !== 5 || typeof row[0] !== 'string' ||
            !/^[A-Z0-9]{7}$/.test(row[0]) || typeof row[1] !== 'string' || !row[1].trim()) throw Error('row');
        const [id, name, province, office] = row;
        const region = [province, office].filter(x => typeof x === 'string' && x).join(' · ');
        return {id, name, region, school:normalized(name), area:normalized(region)};
      });
    } finally { clearTimeout(timeout); }
  }
  function directory() {
    if (!pending) pending = read('20261120-static1').catch(() => read('search-recovery-1'))
      .catch(err => { pending = null; throw err; });
    return pending;
  }
  function suggestionsReady() {
    const list = byId('beaguUnifiedSuggestions');
    return list && !list.hidden && list.childElementCount > 0;
  }
  function resultReady() {
    if (!form) return !!document.querySelector('#results .school-card') ||
      /^검색 결과\s*0개/.test(byId('resultCount')?.textContent || '');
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
      const rows = await directory();
      if (stale()) { if (token === serial) reset(); return; }
      const key = normalized(q);
      const matches = rows.filter(r => r.school.includes(key));
      if (!matches.length || !preview) {
        const seen = new Set(matches.map(r => r.id));
        for (const r of rows) if (!seen.has(r.id) && r.area.includes(key)) matches.push(r);
      }
      if (!matches.length && preview) { reset(); return; }
      note.textContent = preview ? '학교를 선택해 주세요.' : matches.length
        ? '공개 명부에서 찾은 학교 ' + matches.length.toLocaleString('ko-KR') + '곳'
        : '일치하는 학교가 없습니다. 학교명이나 지역명을 짧게 입력해 보세요.';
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
    if (!normalized(q) || (form && document.documentElement.dataset.unifiedMode === 'region')) return;
    if (!preview && form && document.documentElement.dataset.unifiedSchoolSearch === '0' &&
        document.documentElement.dataset.unifiedQuery === '1') return;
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
    schedule(!!form, form ? 500 : 1800);
  });
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') reset();
    if (!form && e.key === 'Enter' && !e.isComposing) schedule(false, 1300);
  });
  form?.addEventListener('submit', e => {
    const handled = e.defaultPrevented;
    e.preventDefault();
    if (!handled) document.documentElement.dataset.unifiedQuery = '1';
    schedule(false, handled ? 2500 : 0);
  });
  byId('beaguUnifiedToolbar')?.addEventListener('click', reset);
  byId('regionTab')?.addEventListener('click', reset);
  window.addEventListener('pagehide', reset);
  if (new URLSearchParams(location.search).has('q')) {
    if (form && !value()) input.value = new URLSearchParams(location.search).get('q').slice(0,80);
    if (value()) schedule(false, 2500);
  }
})();
