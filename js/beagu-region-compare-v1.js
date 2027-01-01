/* v2.02.28h · Public Lv.0 region / office-of-education side-by-side comparison (web_feedback_v1 #102).
   - 데이터: data/public-compare-region-directory-v1.json (1차 렌더) · data/public-compare-region-questions-v1.json (지연 로드)
   - 정책: 지역·교육지원청·전국 통계는 로그인/레벨과 무관하게 누구나 본다. 개별 학교만 레벨 차등(기존 학교 비교 그대로).
   - 네트워크 쓰기·인증 호출 없음. */
(() => {
  'use strict';
  // 2027-01-01 3기준·8분야 표시 명칭 통일(#2415·#2416): 보호된 디렉터리 스냅샷(DB 원문, sha 고정)은 그대로 두고
  // 화면의 분야 행 제목만 domain_key(D26R4_01~08) 기준 새 표시명으로 옮긴다. 구명칭은 라벨 동의어로 받는다.
  const DOMAIN_DISPLAY_LABELS = Object.freeze(['교직 자율성과 역할','교직원 관계와 문화','근무와 휴가','수업과 업무 부담','업무분장과 학교 운영','교외 체험학습','교사 근무환경','학생·학부모 관계와 대응']);
  const DOMAIN_DISPLAY_ALIASES = Object.freeze([
    ['교직관행','교직 관행'],['교직원 문화','교직원문화'],['복무관행','복무 관행'],['업무부하','업무 부하'],
    ['조직운영','조직 운영'],['체험학습 관행','체험학습관행','체험 학습 관행','현장체험학습 관행','현장 체험학습 관행','현장체험학습관행'],['학교환경','학교 환경'],
    ['학생·학부모 문화','학생·학부모문화','학생 학부모 문화']
  ].map(list => Object.freeze(list)));
  const compactDomainDisplay = v => String(v ?? '').normalize('NFKC').replace(/[·ㆍ•]/g, '·').replace(/\s+/g, '').toLowerCase();
  const DOMAIN_DISPLAY_BY_KEY = new Map(DOMAIN_DISPLAY_LABELS.map((label, i) => ['D26R4_0' + (i + 1), label]));
  const DOMAIN_DISPLAY_LOOKUP = (() => { const map = new Map(); DOMAIN_DISPLAY_LABELS.forEach((label, i) => { map.set(compactDomainDisplay(label), i); for (const alias of DOMAIN_DISPLAY_ALIASES[i]) map.set(compactDomainDisplay(alias), i); }); return map; })();
  function domainDisplayLabel(domain) {
    const key = String(domain?.domain_key || '');
    if (DOMAIN_DISPLAY_BY_KEY.has(key)) return DOMAIN_DISPLAY_BY_KEY.get(key);
    const i = DOMAIN_DISPLAY_LOOKUP.get(compactDomainDisplay(domain?.domain_label));
    return i === undefined ? String(domain?.domain_label || '') : DOMAIN_DISPLAY_LABELS[i];
  }
  const DIRECTORY_URL = 'data/public-compare-region-directory-v1.json?v=protected-v1';
  const QUESTIONS_URL = 'data/public-compare-region-questions-v1.json?v=protected-v1';
  const protectedAsset = data => data?.school_response_counts === 'protected-v1';
  const validCount = n => Number.isSafeInteger(n) && n >= 0;
  function schoolCountOnly(td, nSchools) {
    if (!validCount(nSchools)) return missingCell(td);
    td.appendChild(el('span', 'region-metric-sub', 'n_schools=' + fmtInt(nSchools)));
    return td;
  }
  // v2.02.33b(로컬 배치 33차): 비교 칸은 기본 2칸 · 스토어 「비교 칸 확장권」(1칸 80개 · 최대 3회)으로 최대 5칸(학교/지역 공용).
  //   칸 수는 공용 모듈 BeaguCompareSlots(window.BeaguCompareSlots.slots)가 알려 준다 — 여기서는 네트워크·저장소를 직접 만지지 않는다.
  const BASE_LIMIT = 2;
  const MAX_LIMIT = 5;
  function slotLimit() {
    const api = window.BeaguCompareSlots;
    const n = api && Number(api.slots);
    return Number.isFinite(n) ? Math.max(BASE_LIMIT, Math.min(MAX_LIMIT, n)) : BASE_LIMIT;
  }
  function slotStoreHint() { return '스토어의 「비교 칸 확장권」(1칸 80개)으로 최대 5칸까지 늘릴 수 있습니다.'; }
  const YEARS = [2026, 2025, 2024, 2023];
  const SCOPES = { national: '전국', sido: '시·도', office: '교육지원청' };
  const OFFICIAL_UNITS = { students: '명', teachers: '명', male_teacher_ratio: '%', junior_teacher_ratio: '%' };

  const $ = id => document.getElementById(id);
  const state = {
    mode: 'school', directory: null, directoryStatus: 'idle', directoryError: '',
    byKey: new Map(), selected: [], query: '', scope: 'all',
    questions: null, questionsStatus: 'idle', detailYear: 2026, hero: null, pendingUrlRegions: []
  };
  const elements = {};

  const normalize = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase('ko-KR').replace(/\s+/g, '');
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }
  function fmtInt(v) {
    const n = Number(v);
    return v === null || v === undefined || !Number.isFinite(n) ? '—' : n.toLocaleString('ko-KR');
  }
  function fmtDec(v, digits) {
    const n = Number(v);
    if (v === null || v === undefined || !Number.isFinite(n)) return null;
    return n.toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }
  function selectedRegions() {
    return state.selected.map(key => state.byKey.get(key)).filter(Boolean);
  }
  function setFeedback(message) {
    if (elements.feedback) elements.feedback.textContent = message;
  }
  // 2027-01-01: 하단 AI 상담사(js/beagu-region-compare-ai-v1.js)가 선택·연도·불러오기 상태 변화를 다시 그리도록 알린다.
  function notifyRegionChange() {
    try { window.dispatchEvent(new CustomEvent('beagu:region-compare-change')); } catch (_) { /* 구형 브라우저: 선택 변화 알림은 선택 사항 */ }
  }
  function shortLabel(region) {
    if (region.scope === 'national') return '전국';
    if (region.scope === 'sido') return region.display_name;
    return region.sido + ' ' + region.office;
  }

  /* ── URL · 모드 ───────────────────────────────────────────── */
  function readUrlMode() {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'region') return 'region';
    if (window.location.hash === '#region-compare' || window.location.hash === '#region') return 'region';
    return 'school';
  }
  function readUrlRegions() {
    const raw = new URLSearchParams(window.location.search).get('regions') || '';
    return raw.split(',').map(s => s.trim()).filter(Boolean);
  }
  function updateUrl() {
    try {
      const url = new URL(window.location.href);
      if (state.mode === 'region') {
        url.searchParams.set('mode', 'region');
        // 디렉터리를 읽기 전에는 URL의 regions(딥링크)를 지우지 않는다.
        if (state.directoryStatus === 'ready') {
          if (state.selected.length) url.searchParams.set('regions', state.selected.join(','));
          else url.searchParams.delete('regions');
        }
      } else {
        url.searchParams.delete('mode');
        url.searchParams.delete('regions');
      }
      if (url.hash === '#region-compare' || url.hash === '#region') url.hash = '';
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    } catch (_) { /* file:// or sandboxed history: URL sync is optional */ }
  }
  function applyHero(mode) {
    const hero = state.hero;
    if (!hero || !hero.heading) return;
    if (mode === 'region') {
      document.title = '지역 · 교육지원청 비교 | 배구지수';
      const span = el('span', 'compare-heading-phrase', '나란히 비교');
      hero.heading.replaceChildren(document.createTextNode('지역을 '), span);
      if (hero.lead) hero.lead.textContent = '시·도와 교육지원청의 공식 학교정보와 조사 지표를 나란히 살펴보세요.';
    } else {
      document.title = hero.title;
      hero.heading.replaceChildren(...hero.nodes);
      if (hero.lead && hero.leadText !== null) hero.lead.textContent = hero.leadText;
    }
  }
  function setMode(mode, options) {
    const next = mode === 'region' ? 'region' : 'school';
    state.mode = next;
    document.body.classList.toggle('beagu-compare-mode-region', next === 'region');
    if (elements.workspace) elements.workspace.hidden = next !== 'region';
    if (elements.modeSchool) elements.modeSchool.setAttribute('aria-pressed', String(next === 'school'));
    if (elements.modeRegion) elements.modeRegion.setAttribute('aria-pressed', String(next === 'region'));
    applyHero(next);
    if (next === 'region') {
      if (state.directoryStatus === 'idle' || state.directoryStatus === 'error') void loadDirectory();
      else renderAll();
    }
    if (!options || options.url !== false) updateUrl();
    notifyRegionChange();
  }

  /* ── 디렉터리 로드 ─────────────────────────────────────────── */
  async function loadDirectory() {
    if (state.directoryStatus === 'loading') return;
    state.directoryStatus = 'loading';
    state.directoryError = '';
    if (elements.pickerStatus) elements.pickerStatus.textContent = '지역 목록을 불러오는 중…';
    if (elements.directoryRetry) elements.directoryRetry.hidden = true;
    notifyRegionChange();
    try {
      const response = await fetch(DIRECTORY_URL, { cache: 'no-store' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      if (!data || !Array.isArray(data.regions) || !data.regions.length) throw new Error('INVALID_DIRECTORY');
      state.directory = data;
      state.byKey = new Map(data.regions.map(region => [region.region_key, region]));
      state.directoryStatus = 'ready';
      if (elements.pickerStatus) elements.pickerStatus.textContent = '';
      const requested = readUrlRegions();
      state.pendingUrlRegions = requested.slice(0, MAX_LIMIT);
      applyPendingRegions();
      if (!state.selected.length && state.byKey.has('national')) state.selected = ['national'];
      if (elements.noteDynamic && data.year_basis?.comparability_note) elements.noteDynamic.textContent = data.year_basis.comparability_note;
      renderAll();
    } catch (error) {
      state.directoryStatus = 'error';
      state.directoryError = String((error && error.message) || error);
      if (elements.pickerStatus) elements.pickerStatus.textContent = '지역 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.';
      if (elements.directoryRetry) elements.directoryRetry.hidden = false;
      if (elements.picked) elements.picked.replaceChildren();
      if (elements.results) elements.results.hidden = true;
      notifyRegionChange();
    }
  }

  // 현재 칸 수(slotLimit)만큼만 URL의 지역을 되살린다. 확장권으로 칸이 늘면 남은 지역을 이어서 되살린다.
  function applyPendingRegions() {
    if (state.directoryStatus !== 'ready' || !state.pendingUrlRegions.length) return;
    const limit = slotLimit();
    const left = [];
    for (const key of state.pendingUrlRegions) {
      if (!state.byKey.has(key) || state.selected.includes(key)) continue;
      if (state.selected.length >= limit) { left.push(key); continue; }
      state.selected.push(key);
    }
    state.pendingUrlRegions = left;
    if (!left.length) {
      const requested = readUrlRegions();
      if (requested.length && state.selected.join(',') !== requested.slice(0, MAX_LIMIT).join(',')) updateUrl();
    }
  }

  /* ── 선택 ─────────────────────────────────────────────────── */
  function addRegion(key) {
    const region = state.byKey.get(String(key));
    if (!region) return false;
    if (state.selected.includes(region.region_key)) {
      setFeedback(shortLabel(region) + '은(는) 이미 비교표에 있습니다.');
      return false;
    }
    if (state.selected.length >= slotLimit()) {
      setFeedback('지역 비교는 지금 ' + slotLimit() + '칸까지입니다. ' + slotStoreHint());
      return false;
    }
    state.selected.push(region.region_key);
    setFeedback(shortLabel(region) + '을(를) 비교표에 추가했습니다.');
    renderAll();
    updateUrl();
    return true;
  }
  function removeRegion(key) {
    const index = state.selected.indexOf(String(key));
    if (index < 0) return;
    const region = state.byKey.get(String(key));
    state.selected.splice(index, 1);
    if (region) setFeedback(shortLabel(region) + '을(를) 비교표에서 제외했습니다.');
    renderAll();
    updateUrl();
  }
  function clearRegions() {
    if (!state.selected.length) return;
    state.selected = [];
    setFeedback('비교표를 초기화했습니다.');
    renderAll();
    updateUrl();
  }

  /* ── 선택 목록 · 검색 결과 ─────────────────────────────────── */
  function filteredRegions() {
    if (!state.directory) return [];
    const q = normalize(state.query);
    return state.directory.regions.filter(region => {
      if (state.scope !== 'all' && region.scope !== state.scope) return false;
      if (!q) return true;
      const hay = normalize([
        region.region_key, region.display_name, region.short_name, region.sido, region.office,
        region.scope === 'national' ? '전국 대한민국 national' : '',
        region.scope === 'sido' ? '시도 시·도' : '', region.scope === 'office' ? '교육지원청 지원청' : ''
      ].join(' '));
      return hay.includes(q);
    });
  }
  function renderPickerResults() {
    if (!elements.searchResults) return;
    if (state.directoryStatus !== 'ready' || !state.directory) { elements.searchResults.replaceChildren(); return; }
    const list = filteredRegions();
    const fragment = document.createDocumentFragment();
    if (!list.length) {
      fragment.appendChild(el('p', 'region-result-empty', '검색 결과가 없습니다. 시·도명(예: 부산)이나 교육지원청명(예: 동래)으로 검색해 보세요.'));
    }
    for (const region of list) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'region-result';
      button.dataset.regionKey = region.region_key;
      const selected = state.selected.includes(region.region_key);
      button.setAttribute('aria-pressed', String(selected));
      if (selected) button.classList.add('is-selected');
      button.appendChild(el('span', 'region-scope-badge scope-' + region.scope, SCOPES[region.scope] || region.scope));
      button.appendChild(el('span', 'region-result-name', region.display_name));
      const sub = region.scope === 'office' ? region.sido + ' · 교육지원청' : region.scope === 'sido' ? '시·도' : '전국 1개 단위';
      button.appendChild(el('span', 'region-result-sub', sub));
      button.addEventListener('click', () => addRegion(region.region_key));
      fragment.appendChild(button);
    }
    elements.searchResults.replaceChildren(fragment);
    if (elements.pickerCount) {
      const total = state.directory.regions.length;
      elements.pickerCount.textContent = '총 ' + total + '개 단위(전국 1 · 시·도 17 · 교육지원청 177) 중 ' + list.length + '개 표시 · 선택 ' + state.selected.length + ' / ' + slotLimit();
    }
  }
  function renderPicked() {
    if (!elements.picked) return;
    const fragment = document.createDocumentFragment();
    state.selected.forEach((key, index) => {
      const region = state.byKey.get(key);
      if (!region) return;
      const card = el('div', 'region-pick-card');
      const indexBadge = el('span', 'region-pick-index', String(index + 1));
      const body = el('div', 'region-pick-body');
      body.appendChild(el('p', 'region-pick-name', region.display_name));
      const sub = (SCOPES[region.scope] || region.scope) + (region.scope === 'office' ? ' · ' + region.sido : '') + (region.scope === 'national' ? ' · 대한민국' : '');
      body.appendChild(el('p', 'region-pick-sub', sub));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'region-pick-remove';
      remove.textContent = '×';
      remove.setAttribute('aria-label', region.display_name + ' 비교에서 제거');
      remove.addEventListener('click', () => removeRegion(key));
      card.append(indexBadge, body, remove);
      fragment.appendChild(card);
    });
    // v2.02.33b: 아직 안 열린 3~5번째 칸은 스토어 확장권 안내 카드로 잠가 둔다.
    const limit = slotLimit();
    for (let slot = limit + 1; slot <= MAX_LIMIT; slot++) {
      const locked = el('div', 'region-pick-card region-pick-locked');
      locked.dataset.regionLockedSlot = String(slot);
      const body = el('div', 'region-pick-body');
      body.appendChild(el('p', 'region-pick-name', '잠긴 ' + slot + '번째 비교 칸'));
      body.appendChild(el('p', 'region-pick-sub', '스토어의 「비교 칸 확장권」(+1칸 · 80개)으로 열 수 있어요.'));
      const link = el('a', 'region-pick-store-link', '스토어에서 늘리기 →');
      link.href = 'store.html#storeSlots';
      locked.append(el('span', 'region-pick-index', String(slot)), body, link);
      fragment.appendChild(locked);
    }
    elements.picked.replaceChildren(fragment);
    if (elements.counter) elements.counter.textContent = state.selected.length + ' / ' + limit + ' 선택';
    if (elements.clear) elements.clear.disabled = !state.selected.length;
    if (elements.copyLink) elements.copyLink.disabled = !state.selected.length;
  }

  /* ── 표 공통 ───────────────────────────────────────────────── */
  function missingCell(td, text) {
    td.classList.add('region-missing');
    td.textContent = text || '자료 없음';
    return td;
  }
  function missingSpan(parent, text) {
    parent.appendChild(el('span', 'region-missing', text || '자료 없음'));
  }
  function flag(parent, text, kind) {
    parent.appendChild(el('span', 'region-flag ' + (kind || ''), text));
  }
  function regionColSub(region) {
    if (region.scope === 'national') return '대한민국 · 전국 1개 단위';
    if (region.scope === 'sido') return '시·도';
    return region.sido + ' · 교육지원청' + (region.mirror_of ? ' (시·도 ' + region.mirror_of + '과 같은 값)' : '');
  }
  function headerRow(regions, cornerText, cornerSub) {
    const tr = document.createElement('tr');
    const corner = document.createElement('th');
    corner.scope = 'col';
    const cornerWrap = el('div', 'region-col-head');
    cornerWrap.appendChild(el('span', 'region-col-name', cornerText));
    if (cornerSub) cornerWrap.appendChild(el('span', 'region-col-sub', cornerSub));
    corner.appendChild(cornerWrap);
    tr.appendChild(corner);
    for (const region of regions) {
      const th = document.createElement('th');
      th.scope = 'col';
      const wrap = el('div', 'region-col-head');
      wrap.appendChild(el('span', 'region-scope-badge scope-' + region.scope, SCOPES[region.scope] || region.scope));
      wrap.appendChild(el('span', 'region-col-name', region.display_name));
      wrap.appendChild(el('span', 'region-col-sub', regionColSub(region)));
      th.appendChild(wrap);
      tr.appendChild(th);
    }
    return tr;
  }
  function groupRow(tbody, text, colSpan, className) {
    const tr = document.createElement('tr');
    tr.className = className || 'region-group-row';
    const th = document.createElement('th');
    th.scope = 'colgroup';
    th.colSpan = colSpan;
    th.textContent = text;
    tr.appendChild(th);
    tbody.appendChild(tr);
    return tr;
  }
  function metricRow(tbody, regions, label, subLabel, renderCell) {
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.scope = 'row';
    th.appendChild(el('span', 'region-q-label', label));
    if (subLabel) th.appendChild(el('span', 'region-metric-sub', subLabel));
    tr.appendChild(th);
    for (const region of regions) {
      const td = document.createElement('td');
      renderCell(td, region);
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }

  /* ── ① 공식 학교 기본정보 ──────────────────────────────────── */
  function officialCell(td, region, kind) {
    const official = region.official;
    if (!official) return missingCell(td);
    if (kind === 'school_count') {
      if (official.school_count === null || official.school_count === undefined) return missingCell(td);
      td.appendChild(el('strong', 'region-value', fmtInt(official.school_count) + '교'));
      td.appendChild(el('span', 'region-metric-sub', '디렉터리 학교 수 · 2026-12-26 기준'));
      return td;
    }
    if (kind === 'n_schools') {
      if (official.n_schools === null || official.n_schools === undefined) return missingCell(td);
      td.appendChild(el('strong', 'region-value', fmtInt(official.n_schools) + '교'));
      td.appendChild(el('span', 'region-metric-sub', '학생 수 공식 정보 기준 유효 학교'));
      return td;
    }
    const fact = official.facts ? official.facts[kind] : null;
    const value = fact ? fact[0] : official[kind];
    if (value === null || value === undefined) return missingCell(td);
    const unit = OFFICIAL_UNITS[kind] || '';
    td.appendChild(el('strong', 'region-value', (fmtDec(value, 1) || '—') + unit));
    if (fact && fact[1] !== undefined) td.appendChild(el('span', 'region-metric-sub', '유효 학교 n=' + fmtInt(fact[1])));
    return td;
  }

  /* ── ② 2026 분야별 지수 ────────────────────────────────────── */
  function domainCountCell(td, region, kind) {
    const domain = region.domain2026;
    if (!domain) return missingCell(td);
    if (kind === 'n_schools') {
      if (domain.n_schools === null || domain.n_schools === undefined) return missingCell(td);
      td.appendChild(el('strong', 'region-value', fmtInt(domain.n_schools) + '교'));
      td.appendChild(el('span', 'region-metric-sub', '분야지수 8종 유효 학교 수 최대'));
      return td;
    }
    // The respondent maximum and the domain school maximum have different bases.
    if (!protectedAsset(state.directory) || !validCount(domain.n_respondents)) return missingCell(td);
    td.appendChild(el('strong', 'region-value', fmtInt(domain.n_respondents) + '명'));
    td.appendChild(el('span', 'region-metric-sub', '문항별 n_answered 최대'));
    return td;
  }
  function domainCell(td, region, domainKey) {
    const domain = region.domain2026;
    if (!domain) return missingCell(td);
    const cell = domain.domains ? domain.domains[domainKey] : null;
    if (!cell || cell.value === null || cell.value === undefined) return missingCell(td);
    td.appendChild(el('strong', 'region-value', fmtDec(cell.value, 1)));
    td.appendChild(el('span', 'region-metric-sub', 'n_schools=' + fmtInt(cell.n_schools)));
    if (cell.low_sample) flag(td, '소표본(low_sample)', 'low');
    return td;
  }

  /* ── ③ 2023~2025 대표 지표 ─────────────────────────────────── */
  function yearSummary(region, year) {
    if (year === 2025) return region.summary2025 || null;
    return (region.summary2023_2024 && region.summary2023_2024[String(year)]) || null;
  }
  function indicatorFor(summary, questionId) {
    if (!summary || !Array.isArray(summary.indicators)) return null;
    return summary.indicators.find(item => item.question_id === questionId) || null;
  }
  function indicatorRowsFor(year) {
    const catalog = (state.directory && state.directory.summary_indicator_catalog && state.directory.summary_indicator_catalog[String(year)]) || [];
    const rows = catalog.map(item => ({ question_id: item.question_id, label: item.question_id + ' · ' + item.title, sub: item.group || '' }));
    const known = new Set(rows.map(row => row.question_id));
    for (const key of state.selected) {
      const region = state.byKey.get(key);
      const summary = yearSummary(region, year);
      const list = (summary && summary.indicators) || [];
      for (const indicator of list) {
        if (known.has(indicator.question_id)) continue;
        known.add(indicator.question_id);
        rows.push({ question_id: indicator.question_id, label: indicator.question_id + ' · 대체 지표', sub: '자료 있는 문항 ' + list.length + '개' });
      }
    }
    return rows;
  }
  function summaryCountCell(td, region, year, kind) {
    const summary = yearSummary(region, year);
    if (!summary) return missingCell(td);
    if (kind === 'n_schools') {
      if (summary.n_schools === null || summary.n_schools === undefined) return missingCell(td);
      td.appendChild(el('strong', 'region-value', fmtInt(summary.n_schools) + '교'));
      td.appendChild(el('span', 'region-metric-sub', '문항별 n_schools 최대'));
      return td;
    }
    td.appendChild(el('strong', 'region-value', fmtInt(summary.n_questions) + '문항'));
    td.appendChild(el('span', 'region-metric-sub', '비공개 문항 제외 수록 문항'));
    return td;
  }
  function summaryIndicatorCell(td, region, year, questionId) {
    const summary = yearSummary(region, year);
    if (!summary) return missingCell(td);
    const indicator = indicatorFor(summary, questionId);
    if (!indicator) return missingCell(td);
    if (!protectedAsset(state.directory) || !validCount(indicator.n_schools) || indicator.n_schools < 2 ||
        !Number.isFinite(indicator.share_pct) || !indicator.mode_option) return schoolCountOnly(td, indicator.n_schools);
    td.appendChild(el('strong', 'region-value', (fmtDec(indicator.share_pct, 1) || '—') + '%'));
    td.appendChild(el('span', 'region-opt-label', indicator.mode_option));
    td.appendChild(el('span', 'region-metric-sub', 'n_schools=' + fmtInt(indicator.n_schools)));
    if (indicator.fallback) flag(td, '대체 지표', 'fallback');
    return td;
  }

  /* ── 비교 표(①②③) ───────────────────────────────────────── */
  function buildCompareTable() {
    const table = elements.compareTable;
    if (!table) return;
    const regions = selectedRegions();
    if (!regions.length || !state.directory) { table.replaceChildren(); return; }
    const spans = 1 + regions.length;
    const fragment = document.createDocumentFragment();
    const thead = document.createElement('thead');
    thead.appendChild(headerRow(regions, '항목', '지역별 값'));
    fragment.appendChild(thead);
    const tbody = document.createElement('tbody');

    groupRow(tbody, '① 공식 학교 기본정보 (학교알리미 승인 자료의 지역 평균 · 학교 동일 가중)', spans);
    metricRow(tbody, regions, '학교 수 (학교 디렉터리)', '2026-12-26 기준', (td, r) => officialCell(td, r, 'school_count'));
    metricRow(tbody, regions, '공식 기본정보 유효 학교 수', '학생 수 기준', (td, r) => officialCell(td, r, 'n_schools'));
    metricRow(tbody, regions, '평균 학생 수', '공식 학교정보', (td, r) => officialCell(td, r, 'students'));
    metricRow(tbody, regions, '평균 교원 수', '공식 학교정보', (td, r) => officialCell(td, r, 'teachers'));
    metricRow(tbody, regions, '남교사 비율', '공식 학교정보', (td, r) => officialCell(td, r, 'male_teacher_ratio'));
    metricRow(tbody, regions, '2급 정교사 비율', '공식 학교정보', (td, r) => officialCell(td, r, 'junior_teacher_ratio'));

    groupRow(tbody, '② 2026 분야별 지수 8종 (0~100 · 높을수록 교사 부담 큼)', spans);
    metricRow(tbody, regions, '분야지수 유효 학교 수(최대)', '2026 분야지수 8종 중 최대', (td, r) => domainCountCell(td, r, 'n_schools'));
    metricRow(tbody, regions, '2026 문항 응답자 수(최대)', '문항별 n_answered 최대', (td, r) => domainCountCell(td, r, 'n_respondents'));
    for (const domain of (state.directory.domain_catalog || [])) {
      metricRow(tbody, regions, domainDisplayLabel(domain), domain.meaning || '', (td, r) => domainCell(td, r, domain.domain_key));
    }

    groupRow(tbody, '③ 2023~2025 대표 지표 (연도별 분리 · 연도 간 직접 비교 금지)', spans);
    for (const year of [2025, 2024, 2023]) {
      groupRow(tbody, String(year) + '년 대표 지표', spans, 'region-subgroup-row');
      metricRow(tbody, regions, '응답 학교 수(최대)', String(year), (td, r) => summaryCountCell(td, r, year, 'n_schools'));
      metricRow(tbody, regions, '수록 문항 수', String(year), (td, r) => summaryCountCell(td, r, year, 'n_questions'));
      for (const indicator of indicatorRowsFor(year)) {
        metricRow(tbody, regions, indicator.label, indicator.sub, (td, r) => summaryIndicatorCell(td, r, year, indicator.question_id));
      }
    }
    fragment.appendChild(tbody);
    table.replaceChildren(fragment);
  }

  /* ── ④ 문항별 상세 ────────────────────────────────────────── */
  function measureLabel(question) {
    switch (question.measure_kind) {
      case 'ordinal': return '서열형 ' + (question.scale || '') + '점';
      case 'time': return '시간 평균(분)';
      case 'multi': return '복수선택 · 상위 보기';
      case 'choice': return '단일선택 · 상위 보기';
      default: return question.measure_kind || '';
    }
  }
  function appendOptionList(td, options, withCount) {
    const list = document.createElement('ul');
    list.className = 'region-opt-list';
    for (const option of options) {
      const item = document.createElement('li');
      item.appendChild(el('span', 'region-opt-label', String(option[0])));
      const pct = fmtDec(option[1], 1);
      let text = pct === null ? '—' : pct + '%';
      if (withCount && option[2] !== undefined && option[2] !== null) text += ' (' + fmtInt(option[2]) + '명)';
      item.appendChild(el('span', 'region-opt-pct', text));
      list.appendChild(item);
    }
    td.appendChild(list);
  }
  function question2026Cell(row, region, question) {
    const td = document.createElement('td');
    const value = row.values ? row.values[region.region_key] : null;
    if (!Array.isArray(value)) return missingCell(td);
    const [mean, meanLabel, nSchools, nAnswered, nResponses, lowSample] = value;
    if (!protectedAsset(state.questions) || !validCount(nSchools) || nSchools < 2 ||
        !validCount(nAnswered) || !validCount(nResponses)) return schoolCountOnly(td, nSchools);
    if ((question.measure_kind === 'ordinal' || question.measure_kind === 'time') && !Number.isFinite(mean))
      return schoolCountOnly(td, nSchools);
    if (question.measure_kind === 'ordinal') {
      if (mean !== null && mean !== undefined) {
        td.appendChild(el('strong', 'region-value', fmtDec(mean, 2) + (meanLabel ? ' · ' + meanLabel : '')));
      }
    } else if (question.measure_kind === 'time') {
      if (meanLabel) {
        td.appendChild(el('strong', 'region-value', meanLabel));
        td.appendChild(el('span', 'region-metric-sub', '평균 ' + (fmtDec(mean, 1) || '—') + '분'));
      }
    } else {
      const options = (row.options && row.options[region.region_key]) || [];
      if (options.length) appendOptionList(td, options, true);
      else missingSpan(td, '보기 없음');
    }
    td.appendChild(el('span', 'region-metric-sub', 'n_schools=' + fmtInt(nSchools) + ' · n_answered=' + fmtInt(nAnswered)));
    if (lowSample) flag(td, '소표본(low_sample)', 'low');
    return td;
  }
  function questionHistoricalCell(question, region) {
    const td = document.createElement('td');
    const cell = question.regions ? question.regions[region.region_key] : null;
    if (!cell) return missingCell(td);
    if (!protectedAsset(state.questions) || !validCount(cell.n_schools) || cell.n_schools < 2 ||
        !validCount(cell.option_count)) return schoolCountOnly(td, cell.n_schools);
    const options = cell.options || [];
    if (options.length) appendOptionList(td, options, false);
    else missingSpan(td, '보기 없음');
    td.appendChild(el('span', 'region-metric-sub', 'n_schools=' + fmtInt(cell.n_schools) + ' · 전체 ' + fmtInt(cell.option_count) + '개 보기 중 상위 ' + options.length + '개'));
    return td;
  }
  function renderQuestions() {
    const table = elements.questionTable;
    if (!table) return;
    if (state.questionsStatus !== 'ready' || !state.questions || !state.selected.length) {
      if (elements.questionScroll) elements.questionScroll.hidden = true;
      if (elements.questionNote) elements.questionNote.hidden = true;
      table.replaceChildren();
      return;
    }
    const data = state.questions;
    const year = state.detailYear;
    const notes = data.comparability_notes || {};
    const regions = selectedRegions();
    let list, note;
    if (year === 2026) { list = data['2026'].questions; note = notes['2026']; }
    else if (year === 2025) { list = data['2025'].questions; note = notes['2025']; }
    else { list = data['2023_2024'][String(year)].questions; note = year + '년: ' + notes['2023_2024']; }
    if (elements.questionNote) {
      elements.questionNote.textContent = [note, notes.cross_year].filter(Boolean).join(' ');
      elements.questionNote.hidden = false;
    }
    const spans = 1 + regions.length;
    const fragment = document.createDocumentFragment();
    const thead = document.createElement('thead');
    thead.appendChild(headerRow(regions, '문항', year + '년'));
    fragment.appendChild(thead);
    const tbody = document.createElement('tbody');
    if (year === 2026) {
      const stages = new Map(((data['2026'].stages) || []).map(stage => [stage.stage, stage.title]));
      let lastStage = null;
      for (const question of list) {
        if (question.stage !== lastStage) {
          lastStage = question.stage;
          groupRow(tbody, stages.get(question.stage) || (question.stage + '단계'), spans);
        }
        const rows = question.rows || [];
        const single = rows.length === 1 && rows[0].row_idx === -1;
        if (single) {
          const tr = document.createElement('tr');
          const th = document.createElement('th');
          th.scope = 'row';
          th.appendChild(el('span', 'region-q-label', question.question_id + ' · ' + question.title));
          th.appendChild(el('span', 'region-metric-sub', measureLabel(question)));
          tr.appendChild(th);
          for (const region of regions) tr.appendChild(question2026Cell(rows[0], region, question));
          tbody.appendChild(tr);
        } else {
          const titleTr = document.createElement('tr');
          titleTr.className = 'region-q-title-row';
          const titleTh = document.createElement('th');
          titleTh.scope = 'colgroup';
          titleTh.colSpan = spans;
          titleTh.appendChild(el('span', null, question.question_id + ' · ' + question.title));
          titleTh.appendChild(el('span', 'region-measure', measureLabel(question)));
          titleTr.appendChild(titleTh);
          tbody.appendChild(titleTr);
          for (const row of rows) {
            const tr = document.createElement('tr');
            const th = document.createElement('th');
            th.scope = 'row';
            th.dataset.rowIdx = String(row.row_idx);
            th.appendChild(el('span', 'region-q-label', row.row_label || ('구분 ' + (row.row_idx + 1))));
            tr.appendChild(th);
            for (const region of regions) tr.appendChild(question2026Cell(row, region, question));
            tbody.appendChild(tr);
          }
        }
      }
    } else {
      let lastGroup = null;
      for (const question of list) {
        if (question.group !== lastGroup) {
          lastGroup = question.group;
          groupRow(tbody, year + '년 · ' + (question.group || '기타'), spans);
        }
        const tr = document.createElement('tr');
        const th = document.createElement('th');
        th.scope = 'row';
        th.appendChild(el('span', 'region-q-label', question.question_id + ' · ' + question.title));
        tr.appendChild(th);
        for (const region of regions) tr.appendChild(questionHistoricalCell(question, region));
        tbody.appendChild(tr);
      }
    }
    fragment.appendChild(tbody);
    table.replaceChildren(fragment);
    if (elements.questionScroll) elements.questionScroll.hidden = false;
  }
  async function loadQuestions() {
    if (state.questionsStatus === 'loading' || state.questionsStatus === 'ready') return;
    state.questionsStatus = 'loading';
    if (elements.questionsLoad) elements.questionsLoad.disabled = true;
    if (elements.questionsStatus) elements.questionsStatus.textContent = '문항별 상세 자료를 불러오는 중…';
    try {
      const response = await fetch(QUESTIONS_URL, { cache: 'no-store' });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const data = await response.json();
      if (!data || !data['2026'] || !data['2025'] || !data['2023_2024']) throw new Error('INVALID_QUESTIONS');
      state.questions = data;
      state.questionsStatus = 'ready';
      if (elements.questionsLoad) elements.questionsLoad.hidden = true;
      if (elements.questionsStatus) elements.questionsStatus.textContent = '';
      if (elements.yearTabs) elements.yearTabs.hidden = false;
      setDetailYear(state.detailYear);
    } catch (error) {
      state.questionsStatus = 'idle';
      if (elements.questionsLoad) elements.questionsLoad.disabled = false;
      if (elements.questionsStatus) elements.questionsStatus.textContent = '문항별 상세 자료를 불러오지 못했습니다. 다시 시도해 주세요.';
    }
  }
  function setDetailYear(year) {
    const value = Number(year);
    if (!YEARS.includes(value)) return;
    state.detailYear = value;
    if (elements.yearTabs) {
      for (const button of elements.yearTabs.querySelectorAll('button[data-region-year]')) {
        button.setAttribute('aria-pressed', String(Number(button.dataset.regionYear) === value));
      }
    }
    renderQuestions();
    notifyRegionChange();
  }

  function renderAll() {
    if (!state.directory || state.directoryStatus !== 'ready') return;
    renderPickerResults();
    renderPicked();
    if (state.selected.length) buildCompareTable();
    else if (elements.compareTable) elements.compareTable.replaceChildren();
    if (elements.results) elements.results.hidden = !state.selected.length;
    renderQuestions();
    notifyRegionChange();
  }

  /* ── 초기화 ───────────────────────────────────────────────── */
  function init() {
    elements.workspace = $('regionCompareWorkspace');
    if (!elements.workspace) return;
    elements.modeSchool = $('compareModeSchool');
    elements.modeRegion = $('compareModeRegion');
    elements.searchInput = $('regionSearchInput');
    elements.searchClear = $('regionSearchClear');
    elements.scopeFilter = $('regionScopeFilter');
    elements.pickerCount = $('regionPickerCount');
    elements.pickerStatus = $('regionPickerStatus');
    elements.directoryRetry = $('regionDirectoryRetry');
    elements.searchResults = $('regionSearchResults');
    elements.picked = $('regionPicked');
    elements.counter = $('regionCounter');
    elements.clear = $('regionClear');
    elements.copyLink = $('regionCopyLink');
    elements.feedback = $('regionFeedback');
    elements.results = $('regionCompareResults');
    elements.compareScroll = $('regionCompareScroll');
    elements.compareTable = $('regionCompareTable');
    elements.questionsLoad = $('regionQuestionsLoad');
    elements.questionsStatus = $('regionQuestionsStatus');
    elements.yearTabs = $('regionQuestionYearTabs');
    elements.questionNote = $('regionQuestionNote');
    elements.questionScroll = $('regionQuestionScroll');
    elements.questionTable = $('regionQuestionTable');
    elements.noteDynamic = $('regionNoteDynamic');

    const heading = $('headingTitle');
    const lead = document.querySelector('.intro .beagu-hero-lead');
    state.hero = { heading, lead, nodes: heading ? Array.from(heading.childNodes) : [], leadText: lead ? lead.textContent : null, title: document.title };

    elements.modeSchool?.addEventListener('click', () => setMode('school'));
    elements.modeRegion?.addEventListener('click', () => setMode('region'));
    elements.searchInput?.addEventListener('input', () => {
      state.query = elements.searchInput.value;
      if (elements.searchClear) elements.searchClear.hidden = !elements.searchInput.value;
      renderPickerResults();
    });
    elements.searchInput?.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        elements.searchInput.value = ''; state.query = '';
        if (elements.searchClear) elements.searchClear.hidden = true;
        renderPickerResults();
      }
    });
    elements.searchClear?.addEventListener('click', () => {
      elements.searchInput.value = ''; state.query = '';
      elements.searchClear.hidden = true;
      renderPickerResults();
      elements.searchInput.focus();
    });
    elements.scopeFilter?.addEventListener('click', event => {
      const button = event.target.closest('button[data-region-scope]');
      if (!button) return;
      state.scope = button.dataset.regionScope;
      for (const item of elements.scopeFilter.querySelectorAll('button[data-region-scope]')) {
        item.setAttribute('aria-pressed', String(item === button));
      }
      renderPickerResults();
    });
    elements.clear?.addEventListener('click', clearRegions);
    elements.copyLink?.addEventListener('click', async () => {
      const link = window.location.href;
      try {
        if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('CLIPBOARD_UNAVAILABLE');
        await navigator.clipboard.writeText(link);
        setFeedback('선택한 지역을 그대로 열 수 있는 링크를 복사했습니다.');
      } catch (_) {
        window.prompt('아래 비교 링크를 복사하세요.', link);
        setFeedback('비교 링크를 표시했습니다.');
      }
    });
    elements.directoryRetry?.addEventListener('click', () => { if (state.directoryStatus === 'error') { state.directoryStatus = 'idle'; void loadDirectory(); } });
    elements.questionsLoad?.addEventListener('click', () => { void loadQuestions(); });
    elements.yearTabs?.addEventListener('click', event => {
      const button = event.target.closest('button[data-region-year]');
      if (button) setDetailYear(Number(button.dataset.regionYear));
    });
    window.addEventListener('hashchange', () => {
      if (readUrlMode() === 'region' && state.mode !== 'region') setMode('region');
    });

    setMode(readUrlMode(), { url: true });
  }

  window.addEventListener('beagu:compare-slots', () => {
    if (state.directoryStatus !== 'ready') return;
    applyPendingRegions();
    renderAll();
  });

  window.BeaguRegionCompare = {
    setMode, addRegion, removeRegion, clearRegions, loadQuestions, setDetailYear,
    selectedRegions, filteredRegions, state, slotLimit, maxSlots: MAX_LIMIT
  };

  init();
})();
