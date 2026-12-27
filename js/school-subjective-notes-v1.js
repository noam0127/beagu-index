/* v2.02.28s 레벨 3 · 학교 상세 하단 「역대 주관식 정보」와 댓글
 * - Lv.3(경험치 400 EXP) 전용. 서버(beagu-school-subjective-v1)가 권한을 판정하고, 웹은 안내만 담당한다.
 * - 목록 한 줄: 「연도 - (AI가 일반화한 한 문장)」. 원문·특정 어투·개인 유추 단서는 표시하지 않는다.
 * - 댓글은 먼저 저장된 뒤 AI가 요약·검토해 게시된다. API·데이터가 없으면 안내 문구만 보여 준다(안전한 폴백).
 * - 기존 school-discovery-v1.js · school-report.html 인라인 스크립트와 독립된 별도 파일. */
(function () {
  'use strict';
  if (typeof module === 'object' && module.exports) { module.exports = { formatLine: formatLine, parseListPayload: parseListPayload, lockCopy: lockCopy }; return; }
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  var root = window, doc = document;
  var SECTION_ID = 'reportSchoolNotes';
  var ENDPOINT = (typeof SUPABASE_URL === 'string' && SUPABASE_URL ? SUPABASE_URL : 'https://snvzwrexuqavnfvzgxqj.supabase.co') + '/functions/v1/beagu-school-subjective-v1';
  var TOKEN_KEY = 'beagu-level-session-v1';
  var MEMBER_TOKEN_KEY = 'beagu-member-login-session-v2';
  var DEFAULT_THRESHOLD = 400;

  // ── 순수 도우미(계약 시험용) ────────────────────────────────────────────────
  function formatLine(item) {
    if (!item || typeof item !== 'object') return null;
    var year = Number(item.year);
    var sentence = typeof item.sentence === 'string' ? item.sentence.trim().replace(/\s+/g, ' ') : '';
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return null;
    if (!sentence || sentence.length > 80 || /[<>\r\n]/.test(sentence)) return null;
    return { year: year, sentence: sentence, text: year + ' - ' + sentence };
  }
  function parseListPayload(body) {
    if (!body || typeof body !== 'object') return { ok: false, error: 'INVALID_RESPONSE' };
    if (body.ok !== true) {
      return {
        ok: false, error: typeof body.error === 'string' ? body.error : 'UNAVAILABLE',
        level: Number.isFinite(Number(body.level)) ? Number(body.level) : null,
        threshold: Number.isFinite(Number(body.threshold)) ? Number(body.threshold) : DEFAULT_THRESHOLD,
        expPoints: Number.isFinite(Number(body.exp_points)) ? Number(body.exp_points) : null
      };
    }
    var items = Array.isArray(body.items) ? body.items.map(formatLine).filter(Boolean) : [];
    items.sort(function (a, b) { return b.year - a.year; });
    return { ok: true, items: items };
  }
  function lockCopy(level, threshold, expPoints) {
    var need = threshold > 0 ? threshold : DEFAULT_THRESHOLD;
    if (level === null || level === undefined) {
      return { title: '역대 주관식 정보와 댓글은 Lv.3부터 볼 수 있어요.', sub: '경험치(EXP) ' + need + '을 모으면 Lv.3이 열려요.' };
    }
    if (level >= 1 && expPoints !== null && expPoints !== undefined) {
      var remain = Math.max(0, need - Number(expPoints));
      return {
        title: '지금은 Lv.' + level + '이에요. 역대 주관식 정보와 댓글은 Lv.3부터 볼 수 있어요.',
        sub: '지금 경험치(EXP) ' + Number(expPoints).toLocaleString('ko-KR') + ' · Lv.3까지 ' + remain.toLocaleString('ko-KR') + ' EXP 남았어요.'
      };
    }
    var lv = level >= 1 ? '지금은 Lv.' + level + '이에요. ' : '';
    return { title: lv + '역대 주관식 정보와 댓글은 Lv.3부터 볼 수 있어요.', sub: '경험치(EXP) ' + need + '을 모으면 Lv.3이 열려요.' };
  }

  // ── DOM ────────────────────────────────────────────────────────────────────

  var el = function (tag, cls, text) { var n = doc.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; };
  var token = function () { try { return localStorage.getItem(TOKEN_KEY) || localStorage.getItem(MEMBER_TOKEN_KEY) || ''; } catch (_) { return ''; } };

  function schoolIdFromUrl() {
    try {
      var p = new URLSearchParams(location.search);
      var id = p.get('school_id') || p.get('school') || '';
      return /^[A-Z0-9]{7}$/.test(id) ? id : '';
    } catch (_) { return ''; }
  }
  function mainVisible() {
    var m = doc.getElementById('mainContent');
    return !!(m && !m.hidden);
  }
  function badgeLevel() {
    var b = doc.getElementById('beaguLevelState');
    var exp = b ? Number(b.dataset.expLevel) : NaN;
    if (Number.isInteger(exp) && exp >= 0) return exp;
    var lv = b ? Number(b.dataset.level) : NaN;
    return Number.isInteger(lv) && lv >= 0 ? lv : null;
  }

  var state = { schoolId: '', serial: 0, busy: false, section: null, dirty: 0 };

  function buildSection() {
    var section = el('section', 'school-notes');
    section.id = SECTION_ID;
    section.hidden = true;
    section.setAttribute('aria-labelledby', 'schoolNotesHeading');

    var head = el('div', 'school-notes-head');
    var h2 = el('h2', '', '역대 주관식 정보');
    h2.id = 'schoolNotesHeading';
    var lockBadge = el('span', 'school-notes-badge', '🔒 Lv.3');
    lockBadge.hidden = true;
    head.append(h2, lockBadge);

    var locked = el('div', 'school-notes-locked');
    locked.hidden = true;
    var lockTitle = el('p', 'school-notes-locked-title', '');
    var lockSub = el('p', 'school-notes-locked-sub', '');
    var lockLink = el('a', 'school-notes-lock-link', 'Lv.3 안내 보기');
    lockLink.href = 'levels.html';
    locked.append(lockTitle, lockSub, lockLink);

    var body = el('div', 'school-notes-body');
    body.hidden = true;
    var list = el('ol', 'school-notes-list');
    list.id = 'schoolNotesList';
    list.setAttribute('aria-live', 'polite');
    var empty = el('p', 'school-notes-empty', '아직 등록된 주관식 정보가 없어요. 이 학교의 첫 경험을 남겨 주세요.');
    empty.hidden = true;
    var status = el('p', 'school-notes-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');

    var form = el('form', 'school-notes-form');
    form.id = 'schoolNotesForm';
    form.noValidate = true;
    var label = el('label', 'school-notes-label', '이 학교에 다닌 경험 남기기');
    label.setAttribute('for', 'schoolNotesText');
    var textarea = el('textarea', 'school-notes-input');
    textarea.id = 'schoolNotesText';
    textarea.rows = 2;
    textarea.maxLength = 400;
    textarea.placeholder = '이 학교에 다닌 경험을 한두 문장으로 남겨 주세요.';
    textarea.setAttribute('aria-describedby', 'schoolNotesNotice');
    var row = el('div', 'school-notes-form-row');
    var yearLabel = el('label', 'school-notes-year-label', '연도');
    yearLabel.setAttribute('for', 'schoolNotesYear');
    var yearSelect = el('select', 'school-notes-year');
    yearSelect.id = 'schoolNotesYear';
    var nowYear = new Date(Date.now() + 9 * 3600 * 1000).getUTCFullYear();
    for (var y = nowYear; y >= 2023; y--) { var o = el('option', '', String(y)); o.value = String(y); yearSelect.append(o); }
    var submit = el('button', 'school-notes-submit', '남기기');
    submit.type = 'submit';
    submit.id = 'schoolNotesSubmit';
    row.append(yearLabel, yearSelect, submit);
    var notice = el('p', 'school-notes-notice', '남긴 내용은 먼저 저장한 뒤 AI가 요약하고 검토해서 게시해요. 나이·성별·신원을 짐작하게 하는 표현은 빼고 게시해요.');
    notice.id = 'schoolNotesNotice';
    form.append(label, textarea, row, notice);

    body.append(list, empty, status, form);
    section.append(head, locked, body);

    section.addEventListener('submit', function (ev) {
      if (ev.target === form) { ev.preventDefault(); void submitComment(); }
    });
    return { section: section, lockBadge: lockBadge, locked: locked, lockTitle: lockTitle, lockSub: lockSub, body: body, list: list, empty: empty, status: status, form: form, textarea: textarea, yearSelect: yearSelect, submit: submit };
  }

  var ui = null;
  function mount() {
    if (ui) return ui;
    ui = buildSection();
    var footer = doc.querySelector('.school-report-column > .beagu-common-footer') || doc.querySelector('main > .beagu-common-footer');
    var column = doc.querySelector('.school-report-column');
    if (column) column.insertBefore(ui.section, column.querySelector(':scope > .beagu-common-footer'));
    else if (footer && footer.parentNode) footer.parentNode.insertBefore(ui.section, footer);
    else {
      var sim = doc.getElementById('reportSimilarSchools');
      if (sim && sim.parentNode) sim.parentNode.insertBefore(ui.section, sim.nextSibling);
      else { var main = doc.getElementById('mainContent'); if (main && main.parentNode) main.parentNode.insertBefore(ui.section, main.nextSibling); }
    }
    return ui;
  }

  function paintItems(items) {
    var list = ui.list; list.replaceChildren();
    for (var i = 0; i < items.length; i++) {
      var item = items[i];
      var li = el('li', 'school-notes-item');
      var year = el('span', 'school-notes-year', String(item.year));
      var dash = el('span', 'school-notes-dash', ' - ');
      dash.setAttribute('aria-hidden', 'true');
      var sentence = el('span', 'school-notes-sentence', item.sentence);
      li.append(year, dash, sentence);
      li.title = item.text;
      list.append(li);
    }
    ui.empty.hidden = items.length > 0;
  }
  function showLocked(level, threshold, expPoints) {
    if (!ui) return;
    var c = lockCopy(level, threshold, expPoints);
    ui.lockTitle.textContent = c.title;
    ui.lockSub.textContent = c.sub;
    ui.locked.hidden = false;
    ui.body.hidden = true;
    ui.lockBadge.hidden = false;
    ui.section.dataset.state = 'locked';
  }
  function showUnlocked() {
    if (!ui) return;
    ui.locked.hidden = true;
    ui.body.hidden = false;
    ui.lockBadge.hidden = true;
    ui.section.dataset.state = 'open';
  }
  function setStatus(text) { if (ui) ui.status.textContent = text || ''; }

  function post(action, payload, tk) {
    var body = Object.assign({ action: action }, payload || {});
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 12000) : null;
    return fetch(ENDPOINT, {
      method: 'POST', cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'X-Beagu-Session': tk },
      body: JSON.stringify(body), signal: ctl ? ctl.signal : undefined
    }).then(function (r) {
      return r.text().then(function (t) {
        var data = null; try { data = t ? JSON.parse(t) : null; } catch (_) { data = null; }
        return { status: r.status, ok: r.ok, data: data };
      });
    }).finally(function () { if (timer) clearTimeout(timer); });
  }

  function refresh() {
    mount();
    var id = schoolIdFromUrl();
    var visible = !!id && mainVisible();
    ui.section.hidden = !visible;
    if (!visible) { state.schoolId = ''; return Promise.resolve(); }
    if (state.schoolId !== id) { state.schoolId = id; ui.list.replaceChildren(); ui.empty.hidden = true; setStatus(''); }
    var seq = ++state.serial;
    var tk = token();
    ui.section.dataset.schoolId = id;

    function lockedGeneric() { showLocked(null, DEFAULT_THRESHOLD, null); }
    if (!tk) { lockedGeneric(); return Promise.resolve(); }

    // 서버가 Lv.3 여부를 판정한다(웹 배지는 안내용).
    return post('list', { schoolId: id }, tk).then(function (res) {
      if (seq !== state.serial || state.schoolId !== id) return;
      if (res.status === 404 || res.status === 401 || !res.data) {
        // 미배포 Edge(404) 또는 만료 세션: 잠금 안내로 안전하게 대체.
        if (res.status === 404) { showLocked(null, DEFAULT_THRESHOLD, null); ui.lockSub.textContent = '경험치(EXP) ' + DEFAULT_THRESHOLD + '을 모으면 Lv.3이 열려요. 지금은 이 안내만 보여 드려요.'; }
        else lockedGeneric();
        return;
      }
      var parsed = parseListPayload(res.data);
      if (parsed.ok === false) {
        if (parsed.error === 'LEVEL3_REQUIRED') { showLocked(parsed.level, parsed.threshold, parsed.expPoints); return; }
        showLocked(null, DEFAULT_THRESHOLD, null); return;
      }
      showUnlocked();
      paintItems(parsed.items);
      setStatus('');
    }).catch(function () {
      if (seq !== state.serial) return;
      // 네트워크·미배포 폴백: 잠금 안내만.
      showLocked(null, DEFAULT_THRESHOLD, null);
      ui.lockSub.textContent = '지금은 역대 주관식 정보를 불러올 수 없어요. 잠시 뒤 다시 확인해 주세요.';
    });
  }

  function submitComment() {
    if (!ui || state.busy) return Promise.resolve();
    var id = schoolIdFromUrl(), tk = token();
    var text = ui.textarea.value.trim();
    if (!id || !tk) { return Promise.resolve(); }
    if (text.length < 10) { setStatus('10자 이상 적어 주세요.'); ui.textarea.focus(); return Promise.resolve(); }
    if (text.length > 400) { setStatus('400자 이내로 적어 주세요.'); return Promise.resolve(); }
    state.busy = true; ui.submit.disabled = true; setStatus('남긴 내용을 저장하는 중…');
    return post('comment', { schoolId: id, year: Number(ui.yearSelect.value), text: text }, tk).then(function (res) {
      var d = res.data || {};
      if (res.status === 401 || d.error === 'AUTH_REQUIRED') { showLocked(null, DEFAULT_THRESHOLD, null); setStatus(''); return; }
      if (d.error === 'LEVEL3_REQUIRED') { showLocked(Number(d.level), Number(d.threshold) || DEFAULT_THRESHOLD, d.exp_points); setStatus(''); return; }
      if (d.error === 'DAILY_LIMIT_REACHED') { setStatus('오늘은 이미 ' + (d.daily_limit || 3) + '건을 남겼어요. 내일 다시 남겨 주세요.'); return; }
      if (d.error === 'SCHOOL_DAILY_LIMIT_REACHED') { setStatus('이 학교에는 하루에 한 번 남길 수 있어요. 내일 다시 남겨 주세요.'); return; }
      if (d.error === 'DUPLICATE_COMMENT') { setStatus('같은 내용을 이미 남겼어요.'); return; }
      if (d.error === 'INVALID_TEXT') { setStatus('10자 이상 400자 이내로 적어 주세요.'); return; }
      if (res.status === 404 || !res.ok || d.ok !== true) { setStatus('지금은 댓글을 남길 수 없어요. 잠시 뒤 다시 시도해 주세요.'); return; }
      ui.textarea.value = '';
      if (d.status === 'published' && d.sentence) {
        var line = formatLine({ year: d.year, sentence: d.sentence });
        var awardText = '';
        if (d.award && d.award.awarded) { awardText = ' 경험치(EXP) +' + (d.award.points || 0) + ' · 배구공 +' + (d.award.points || 0); }
        setStatus('게시됐어요.' + awardText);
        return refresh().then(function () { setStatus('게시됐어요.' + awardText); void line; });
      }
      setStatus('남긴 내용을 저장했어요. AI가 요약하고 검토한 뒤 게시해요.');
    }).catch(function () {
      setStatus('지금은 댓글을 남길 수 없어요. 잠시 뒤 다시 시도해 주세요.');
    }).finally(function () { state.busy = false; if (ui) ui.submit.disabled = false; });
  }

  // 학교 변경(URL pushState 포함) · 레벨 변경 · 화면 표시에 맞춰 갱신.
  var lastHref = location.href, lastExp = null;
  function tick() {
    if (!ui) mount();
    var b = doc.getElementById('beaguLevelState');
    var exp = b ? b.dataset.expLevel || '' : '';
    if (location.href !== lastHref || exp !== lastExp || (schoolIdFromUrl() && state.schoolId !== schoolIdFromUrl() && mainVisible())) {
      lastHref = location.href; lastExp = exp; void refresh();
    } else if (!state.section) { state.section = ui.section; }
  }
  root.addEventListener('popstate', function () { lastHref = ''; tick(); });
  root.addEventListener('beagu:level-state-updated', function () { lastHref = ''; tick(); });
  root.addEventListener('beagu:level-state-change', function () { setTimeout(tick, 60); });
  doc.addEventListener('visibilitychange', function () { if (!doc.hidden) { lastHref = ''; tick(); } });
  function start() { mount(); tick(); setInterval(tick, 600); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', start, { once: true });
  else start();

  root.BeaguSchoolSubjectiveNotes = Object.freeze({
    refresh: refresh, formatLine: formatLine, parseListPayload: parseListPayload,
    lockCopy: lockCopy, endpoint: ENDPOINT, sectionId: SECTION_ID
  });
})();
