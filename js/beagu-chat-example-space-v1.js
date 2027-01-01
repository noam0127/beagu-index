/* v2.02.28c — 기본대화(index.html·school-qa.html) 예시 문장: 스페이스바 자동 입력 + 로컬 행동 기반 개인화
 * (백로그 34 · qa 1379, 2026-12-26 07:24 KST 석담님 요구)
 *
 * 1) 스페이스바 자동 입력 — 입력창(#question)이 비어 있고 포커스된 상태에서, 입력창에 예시 문장
 *    (placeholder)이 떠 있을 때 Space 를 누르면 그 예시 문장이 실제 입력값이 되고 커서는 문장 끝으로.
 *    - 한글 IME 조합 중(event.isComposing/keyCode 229)이거나 입력값이 이미 있거나 수정키 조합이면 건드리지 않는다.
 *    - 다른 입력 동작(Enter 전송 등)은 그대로 둔다.
 *    - 2027-01-01 모바일 보강: 안드로이드 Chrome + 삼성 키보드/Gboard 는 스페이스바 탭이
 *      keydown(key='Unidentified', keyCode=229)로 와 기존 keydown 이 놓친다. beforeinput(data=' ')과
 *      input 폴백(직전 값 '' → ' ' 한 글자, 삭제·붙여넣기 제외)으로 잡는다.
 *    - 하단 #exampleSpaceHint 는 이제 <button type="button"> 이라 모바일에서 직접 탭해도 예시가 들어간다.
 * 2) 개인화 추천 — 이 브라우저에 남은 최근 행동만으로 예시 문장을 고른다(서버 전송·계정 연결 없음).
 *    · 최근 본 학교/지역: beagu-recent-views-v1, beagu-personal-feed-v1:<visitor>
 *    · 구독한 학교: BeaguSchoolSubscription(메모리, 저장 안 함) · 검색 기록: beagu-home-search-terms-v1
 *    · 예시 칩 클릭·👍/👎 투표·교직문화 리포트 클릭: 이 스크립트가 beagu-chat-example-activity-v1 에만 기록
 *    기록이 없으면 placeholder·기본 예시 세트를 바꾸지 않는다.
 *    학교 이름 확인에만 공개 명부 data/public-compare-school-directory-v1.json 을 필요할 때 읽는다.
 */
(function () {
  'use strict';
  var doc = document, win = window;
  if (!doc || !win) return;

  var questionEl = doc.getElementById('question');
  var examplesEl = doc.getElementById('examples');
  if (!questionEl || !examplesEl) return;

  var DEFAULT_PLACEHOLDER = '서울답십리초는 어떤 학교야?';
  var ACTIVITY_KEY = 'beagu-chat-example-activity-v1';
  var RECENT_KEY = 'beagu-recent-views-v1';
  var TERMS_KEY = 'beagu-home-search-terms-v1';
  var FEED_PREFIX = 'beagu-personal-feed-v1:';
  var DIRECTORY_URL = 'data/public-compare-school-directory-v1.json';
  var TTL_MS = 30 * 86400000;
  var MAX_ACTIVITY = 50;
  var KIND_LABEL = { school: '학교', transfer: '전보', tip: '안내', guide: '이용법', region: '지역', member: '회원증', daily: '일상', value: '가치', joke: '농담' };
  var SOURCE_BADGE = { 'recent-school': '최근 본', 'subscribed-school': '구독', 'search-term': '검색', 'clicked-school': '본 학교', 'recent-region': '관심 지역', 'vote': '좋아요', 'report': '리포트', 'click-kind': '관심' };

  /* ---------------- 저장소(이 브라우저 안에서만) ---------------- */
  function readJson(key) {
    try { var raw = win.localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (_) { return null; }
  }
  function readActivity() {
    var a = readJson(ACTIVITY_KEY);
    var base = { schema: 1, clicks: {}, votes: { up: 0, down: 0 }, reportClicks: 0, schoolClicks: 0, lastAt: 0 };
    if (!a || a.schema !== 1) return base;
    if (a.clicks && typeof a.clicks === 'object') {
      Object.keys(KIND_LABEL).forEach(function (k) {
        var n = Number(a.clicks[k]);
        if (Number.isFinite(n) && n > 0) base.clicks[k] = Math.min(MAX_ACTIVITY, Math.floor(n));
      });
    }
    if (a.votes && typeof a.votes === 'object') {
      base.votes.up = Math.min(MAX_ACTIVITY, Math.max(0, Math.floor(Number(a.votes.up) || 0)));
      base.votes.down = Math.min(MAX_ACTIVITY, Math.max(0, Math.floor(Number(a.votes.down) || 0)));
    }
    base.reportClicks = Math.min(MAX_ACTIVITY, Math.max(0, Math.floor(Number(a.reportClicks) || 0)));
    base.schoolClicks = Math.min(MAX_ACTIVITY, Math.max(0, Math.floor(Number(a.schoolClicks) || 0)));
    base.lastAt = Number.isFinite(a.lastAt) ? a.lastAt : 0;
    return base;
  }
  function writeActivity(a) {
    try { win.localStorage.setItem(ACTIVITY_KEY, JSON.stringify(a)); } catch (_) {}
  }
  function bumpClick(kind) {
    var a = readActivity();
    var n = Number(a.clicks[kind]) || 0;
    a.clicks[kind] = Math.min(MAX_ACTIVITY, n + 1);
    a.lastAt = Date.now();
    writeActivity(a);
    schedulePersonalize();
  }

  /* ---------------- 최근 행동(로컬) ---------------- */
  function recentViewRows() {
    var d = readJson(RECENT_KEY);
    if (!d || d.schema !== 1 || d.paused === true || !Array.isArray(d.rows)) return [];
    var now = Date.now(), out = [];
    for (var i = 0; i < d.rows.length && out.length < 40; i += 1) {
      var r = d.rows[i];
      if (!r || typeof r.id !== 'string' || !Number.isFinite(r.at)) continue;
      if (r.at > now + 1000 || r.at < now - TTL_MS) continue;
      if (r.kind !== 'school' && r.kind !== 'region') continue;
      out.push({ kind: r.kind, id: r.id, at: r.at });
    }
    return out;
  }
  function feedHistory() {
    try {
      var visitor = win.localStorage.getItem('beagu-visitor-v1') || '';
      if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(visitor)) return null;
      var d = readJson(FEED_PREFIX + visitor);
      if (!d || d.schema !== 1 || d.paused === true) return null;
      return d;
    } catch (_) { return null; }
  }
  function recentTerms() {
    var rows = readJson(TERMS_KEY);
    if (!Array.isArray(rows)) return [];
    var now = Date.now(), out = [];
    for (var i = 0; i < rows.length && out.length < 10; i += 1) {
      var r = rows[i];
      if (!r || typeof r.q !== 'string' || !Number.isFinite(r.at) || r.at > now || r.at < now - 90 * 86400000) continue;
      out.push({ q: r.q, at: r.at });
    }
    return out.sort(function (x, y) { return y.at - x.at; });
  }
  var subscribedIds = [];
  function readSubscribed() {
    try {
      var api = win.BeaguSchoolSubscription;
      if (api && typeof api.ids === 'function' && typeof api.state === 'function' && api.state() === 'ok') {
        var ids = api.ids();
        if (Array.isArray(ids)) subscribedIds = ids.filter(function (id) { return typeof id === 'string' && /^[A-Z0-9]{7}$/.test(id); });
      }
    } catch (_) {}
  }
  win.addEventListener('beagu:school-subscription', function (e) {
    var ids = e && e.detail && e.detail.ids;
    subscribedIds = Array.isArray(ids) ? ids.filter(function (id) { return typeof id === 'string' && /^[A-Z0-9]{7}$/.test(id); }) : [];
    schedulePersonalize();
  });

  function schoolShortName(name) {
    var s = String(name || '').replace(/\s+/g, ' ').trim();
    if (!s) return '';
    if (/초등학교$/.test(s)) return s.replace(/초등학교$/, '초');
    return s;
  }
  function shortSido(id) {
    if (typeof id !== 'string') return '';
    var parts = id.split('\u001f');
    var sido = parts[0] || '';
    return /^(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|전북|전남|경북|경남|제주)$/.test(sido) ? sido : '';
  }

  function collectSignals() {
    var schoolScores = {}; // id -> best at
    function addSchool(id, at) {
      if (typeof id !== 'string' || !/^[A-Z0-9]{7}$/.test(id)) return;
      if (!Number.isFinite(at)) at = Date.now() - 1;
      if (!schoolScores[id] || schoolScores[id] < at) schoolScores[id] = at;
    }
    var regionScores = {}; // sido -> best at
    function addRegion(sido, at) {
      if (!sido) return;
      if (!Number.isFinite(at)) at = Date.now() - 1;
      if (!regionScores[sido] || regionScores[sido] < at) regionScores[sido] = at;
    }
    var views = recentViewRows();
    views.forEach(function (r) { if (r.kind === 'school') addSchool(r.id, r.at); else addRegion(shortSido(r.id), r.at); });
    var feed = feedHistory();
    if (feed) {
      (Array.isArray(feed.schools) ? feed.schools : []).forEach(function (r) { if (r && r.id) addSchool(r.id, r.at); });
      (Array.isArray(feed.regions) ? feed.regions : []).forEach(function (r) { if (r && r.id) addRegion(shortSido(r.id), r.at); });
    }
    readSubscribed();
    subscribedIds.forEach(function (id) { addSchool(id, Date.now() - 2); });
    function ordered(map) {
      return Object.keys(map).sort(function (a, b) { return map[b] - map[a] || a.localeCompare(b); });
    }
    return {
      schoolIds: ordered(schoolScores),
      sidos: ordered(regionScores),
      terms: recentTerms(),
      activity: readActivity(),
      subscribed: subscribedIds.slice()
    };
  }

  /* ---------------- 예시 풀 ---------------- */
  function poolItems() {
    var out = [], seen = {};
    function push(it) {
      if (!it || typeof it.question !== 'string') return;
      var q = it.question.replace(/\s+/g, ' ').trim();
      if (!q || seen[q]) return;
      seen[q] = true;
      out.push({ kind: typeof it.kind === 'string' ? it.kind : 'tip', question: q });
    }
    // 현재 화면의 칩 → 코드 기본 목록(전역) → 원격 예시 JSON(한 번만 읽어 둠)
    Array.prototype.forEach.call(examplesEl.querySelectorAll('button[data-question]:not([data-personalized])'), function (b) { push({ kind: b.dataset.kind, question: b.dataset.question }); });
    try { if (typeof HOME_EXAMPLE_FALLBACK_ITEMS !== 'undefined' && Array.isArray(HOME_EXAMPLE_FALLBACK_ITEMS)) HOME_EXAMPLE_FALLBACK_ITEMS.forEach(push); } catch (_) {}
    remotePool.forEach(push);
    return out;
  }
  var remotePool = [];
  (function loadRemotePool() {
    try {
      if (typeof fetch !== 'function') return;
      var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 3000) : null;
      fetch('data/bolly-home-examples-v1.json', ctrl ? { signal: ctrl.signal, credentials: 'omit' } : { credentials: 'omit' })
        .then(function (res) { return res && res.ok ? res.json() : null; })
        .then(function (doc) {
          if (timer) clearTimeout(timer);
          var items = doc && Array.isArray(doc.items) ? doc.items : null;
          if (!items) return;
          remotePool = items.slice(0, 120).filter(function (it) { return it && typeof it.question === 'string' && typeof it.kind === 'string'; })
            .map(function (it) { return { kind: it.kind, question: it.question }; });
          schedulePersonalize();
        })
        .catch(function () { if (timer) clearTimeout(timer); });
    } catch (_) {}
  })();

  function regionQuestionFor(sido, items) {
    for (var i = 0; i < items.length; i += 1) {
      var it = items[i];
      if (it.kind !== 'region') continue;
      if (new RegExp('(^|\\s)' + sido + '(\\s|$)').test(it.question)) return it.question;
    }
    return '';
  }
  function firstOfKind(kind, items, exclude) {
    for (var i = 0; i < items.length; i += 1) {
      var it = items[i];
      if (it.kind === kind && (!exclude || exclude[it.question] !== true)) return it.question;
    }
    return '';
  }
  function topClickedKind(activity) {
    var best = '', bestN = 0;
    Object.keys(KIND_LABEL).forEach(function (k) {
      var n = Number(activity.clicks && activity.clicks[k]) || 0;
      if (n > bestN) { bestN = n; best = k; }
    });
    return bestN > 0 ? best : '';
  }

  /* ---------------- 공개 명부(학교 id → 이름·지역) ---------------- */
  var directory = null; // Map id -> { name, region }
  var directoryPromise = null;
  function loadDirectory() {
    if (directoryPromise) return directoryPromise;
    directoryPromise = new Promise(function (resolve) {
      try {
        if (typeof fetch !== 'function') { resolve(null); return; }
        var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 4500) : null;
        fetch(DIRECTORY_URL, ctrl ? { signal: ctrl.signal, credentials: 'omit' } : { credentials: 'omit' })
          .then(function (res) { return res && res.ok ? res.json() : null; })
          .then(function (data) {
            if (timer) clearTimeout(timer);
            if (!data || data.schema_version !== 2 || !Array.isArray(data.rows)) { resolve(null); return; }
            var map = new Map();
            for (var i = 0; i < data.rows.length; i += 1) {
              var r = data.rows[i];
              if (!Array.isArray(r) || typeof r[0] !== 'string' || typeof r[1] !== 'string') continue;
              map.set(r[0], { name: r[1], region: typeof r[2] === 'string' ? r[2] : '' });
            }
            directory = map;
            resolve(map);
          })
          .catch(function () { if (timer) clearTimeout(timer); resolve(null); });
      } catch (_) { resolve(null); }
    });
    return directoryPromise;
  }
  function normTerm(s) {
    return String(s || '').normalize('NFKC').replace(/\s+/g, '').replace(/초등학교$|초$/g, '').toLowerCase();
  }
  function matchTermToSchool(term, map) {
    var t = normTerm(term);
    if (t.length < 2 || !map) return '';
    var hit = '';
    map.forEach(function (v, id) {
      if (hit) return;
      var n = normTerm(v.name.replace(/^.*?(?:부설|병설)/, ''));
      var full = normTerm(v.name);
      if (full === t || n === t) hit = id;
    });
    return hit;
  }

  /* ---------------- 추천 목록 만들기 ---------------- */
  function buildRecommendations(signals, map) {
    var items = poolItems();
    var recs = [];
    function add(rec) {
      if (!rec || !rec.question) return;
      for (var i = 0; i < recs.length; i += 1) if (recs[i].question === rec.question) return;
      recs.push(rec);
    }
    function schoolRec(id, source) {
      if (!map) return;
      var info = map.get(id);
      if (!info) return;
      var short = schoolShortName(info.name);
      if (short.length < 2) return;
      add({ kind: 'school', question: short + '는 어떤 학교야?', source: source, schoolId: id });
    }
    // 1) 구독한 학교 → 2) 최근 본 학교 → 3) 검색한 학교
    signals.subscribed.forEach(function (id) { schoolRec(id, 'subscribed-school'); });
    signals.schoolIds.forEach(function (id) { schoolRec(id, 'recent-school'); });
    if (map) {
      for (var i = 0; i < signals.terms.length && recs.length < 3; i += 1) {
        var id = matchTermToSchool(signals.terms[i].q, map);
        if (id) schoolRec(id, 'search-term');
      }
    }
    // 4) 최근 본 지역 → 그 시도의 지역 예시 질문(예시 풀에 있는 문장만 쓴다)
    for (var j = 0; j < signals.sidos.length; j += 1) {
      var q = regionQuestionFor(signals.sidos[j], items);
      if (q) { add({ kind: 'region', question: q, source: 'recent-region', sido: signals.sidos[j] }); break; }
    }
    // 최근 본 학교의 지역도 관심 지역으로 본다(명부에 지역이 있을 때)
    if (map && !signals.sidos.length && signals.schoolIds.length) {
      var firstInfo = map.get(signals.schoolIds[0]);
      var sido = firstInfo && firstInfo.region ? firstInfo.region : '';
      var rq = sido ? regionQuestionFor(sido, items) : '';
      if (rq) add({ kind: 'region', question: rq, source: 'recent-region', sido: sido });
    }
    var activity = signals.activity;
    // 5) 답변에 좋아요/아쉬움을 누른 적 → 안내(tip) 예시
    if ((activity.votes.up + activity.votes.down) > 0) {
      var tipQ = firstOfKind('tip', items);
      if (tipQ) add({ kind: 'tip', question: tipQ, source: 'vote' });
    }
    // 6) 교직문화 리포트 클릭 → 이용법 안내 예시
    if (activity.reportClicks > 0) {
      var guideQ = firstOfKind('guide', items);
      if (guideQ) add({ kind: 'guide', question: guideQ, source: 'report' });
    }
    // 7) 예시 칩 클릭 종류 성향 → 그 종류의 예시
    var topKind = topClickedKind(activity);
    if (topKind && KIND_LABEL[topKind]) {
      var shown = {}; recs.forEach(function (r) { shown[r.question] = true; });
      var kindQ = firstOfKind(topKind, items, shown);
      if (kindQ) add({ kind: topKind, question: kindQ, source: 'click-kind' });
    }
    // 8) 최근 본 학교를 클릭한 적 → school 예시 하나 더
    if (activity.schoolClicks > 0 && signals.schoolIds.length > 1 && map) {
      var info2 = map.get(signals.schoolIds[1]);
      if (info2) {
        var short2 = schoolShortName(info2.name);
        if (short2.length >= 2) add({ kind: 'school', question: short2 + '는 어떤 학교야?', source: 'recent-school', schoolId: signals.schoolIds[1] });
      }
    }
    return recs;
  }

  /* ---------------- 개인화 적용 ---------------- */
  var personalizing = false;
  var lastSignature = '';
  var hintTimer = 0;

  function makeChip(rec) {
    var btn = doc.createElement('button');
    btn.type = 'button';
    btn.dataset.kind = rec.kind;
    btn.dataset.question = rec.question;
    btn.dataset.personalized = rec.source;
    btn.title = '최근 활동을 바탕으로 추천한 예시예요';
    var badge = doc.createElement('span');
    badge.className = 'chip-kind';
    badge.textContent = SOURCE_BADGE[rec.source] || KIND_LABEL[rec.kind] || '질문';
    btn.appendChild(badge);
    btn.appendChild(doc.createTextNode(rec.question));
    return btn;
  }
  function applyPersonalization() {
    if (personalizing) return;
    var signals = collectSignals();
    var recs = buildRecommendations(signals, directory);
    var signature = recs.map(function (r) { return r.source + '|' + r.question; }).join('\n');
    var wanted = recs.slice(0, 2);
    var current = Array.prototype.slice.call(examplesEl.querySelectorAll('button[data-personalized]'));
    var chipsOk = wanted.length === current.length && wanted.every(function (rec, i) {
      return current[i].dataset.question === rec.question && current[i].dataset.personalized === rec.source;
    });
    var placeholderOk = questionEl.getAttribute('placeholder') === (recs.length ? recs[0].question : DEFAULT_PLACEHOLDER);
    if (signature === lastSignature && chipsOk && placeholderOk) { examplesEl.dataset.personalizedV1 = '1'; return; }
    lastSignature = signature;
    personalizing = true;
    try {
      // 이전에 이 스크립트가 넣은 개인화 칩만 치운다.
      Array.prototype.forEach.call(examplesEl.querySelectorAll('button[data-personalized]'), function (b) { b.remove(); });
      examplesEl.dataset.personalizedV1 = '1';
      // 입력창 예시 문장(placeholder): 추천이 없으면 기본값 그대로.
      if (recs.length > 0) questionEl.setAttribute('placeholder', recs[0].question);
      else questionEl.setAttribute('placeholder', DEFAULT_PLACEHOLDER);
      // 추천 칩은 화면 앞쪽에 최대 2개.
      var chips = recs.slice(0, 2).map(makeChip);
      for (var i = chips.length - 1; i >= 0; i -= 1) {
        // 같은 질문의 기존 칩이 있으면 중복을 줄이고 개인화 칩만 남긴다.
        var dup = null;
        Array.prototype.forEach.call(examplesEl.querySelectorAll('button[data-question]'), function (b) {
          if (!dup && b.dataset.question === chips[i].dataset.question) dup = b;
        });
        if (dup) dup.remove();
        examplesEl.insertBefore(chips[i], examplesEl.firstChild);
      }
      examplesEl.dataset.personalizedCount = String(chips.length);
      if (recs.length) examplesEl.dataset.personalizedSource = recs[0].source;
      else delete examplesEl.dataset.personalizedSource;
    } finally {
      personalizing = false;
    }
    syncHint();
  }

  var scheduled = 0;
  function schedulePersonalize() {
    if (scheduled) return;
    scheduled = setTimeout(function () {
      scheduled = 0;
      if (directory) applyPersonalization();
      else if (needsDirectory()) loadDirectory().then(function () { applyPersonalization(); });
      else applyPersonalization();
    }, 60);
  }
  function needsDirectory() {
    var s = collectSignals();
    return s.schoolIds.length > 0 || s.subscribed.length > 0 || s.terms.length > 0;
  }

  // 예시 칩이 다시 그려져도(원격 예시 도착 등) 개인화를 다시 붙인다.
  if (typeof MutationObserver === 'function') {
    var observer = new MutationObserver(function () {
      if (personalizing) return;
      schedulePersonalize();
    });
    observer.observe(examplesEl, { childList: true });
  }

  /* ---------------- 스페이스바 자동 입력 + 안내 ---------------- */
  function currentExample() {
    var ph = String(questionEl.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim();
    return ph || DEFAULT_PLACEHOLDER;
  }
  var fillingExample = false;
  var prevInputValue = String(questionEl.value || '');
  var spaceModifierGuard = false; // Shift/Ctrl/Meta/Alt+Space 로 들어온 공백은 예시 자동 입력으로 바꾸지 않는다.
  function fillExampleFromSpace() {
    if (fillingExample) return false;
    if (questionEl.disabled) return false;
    if (String(questionEl.value || '') !== '') return false;
    var example = currentExample();
    if (!example) return false;
    fillingExample = true;
    try {
      questionEl.value = example;
      prevInputValue = example;
      try { questionEl.setSelectionRange(example.length, example.length); } catch (_) {}
      try { questionEl.dispatchEvent(new Event('input', { bubbles: true })); } catch (_) {}
    } finally {
      fillingExample = false;
    }
    syncHint();
    return true;
  }
  // 1) 데스크탑: Space 키다운(기존 동작 그대로).
  questionEl.addEventListener('keydown', function (event) {
    spaceModifierGuard = false;
    if (event.key !== ' ' && event.code !== 'Space') return;
    if (event.isComposing || event.keyCode === 229) return;
    if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) { spaceModifierGuard = true; return; }
    if (String(questionEl.value || '') !== '') return;
    var example = currentExample();
    if (!example) return;
    event.preventDefault();
    fillExampleFromSpace();
  });
  // 2) 모바일 IME: keydown 이 Unidentified·keyCode 229 로 와도 beforeinput 으로 잡는다.
  questionEl.addEventListener('beforeinput', function (event) {
    if (fillingExample || !event) return;
    if (spaceModifierGuard) return;
    if (questionEl.disabled) return;
    if (String(questionEl.value || '') !== '') return;
    if (event.data !== ' ') return;
    if (event.inputType !== 'insertText' && event.inputType !== 'insertCompositionText') return;
    event.preventDefault();
    fillExampleFromSpace();
  });
  // 3) beforeinput 이 없거나 취소되지 않은 구형 모바일 IME 폴백:
  //    직전 값이 '' 이고 지금 값이 ' ' 한 글자일 때만(삭제·붙여넣기·기존 문장 일부 삭제는 제외).
  questionEl.addEventListener('input', function (event) {
    if (fillingExample) return;
    var guarded = spaceModifierGuard;
    spaceModifierGuard = false;
    var prev = prevInputValue;
    var current = String(questionEl.value || '');
    prevInputValue = current;
    if (guarded) return;
    if (prev !== '' || current !== ' ') return;
    if (questionEl.disabled) return;
    var type = event && typeof event.inputType === 'string' ? event.inputType : '';
    if (type && type !== 'insertText' && type !== 'insertCompositionText') return;
    // input 시점에는 이미 ' ' 가 들어 있으므로 지우고 예시로 바꾼다(재진입은 fillingExample 이 막는다).
    questionEl.value = '';
    prevInputValue = '';
    fillExampleFromSpace();
  });

  var hintEl = null;
  function ensureHint() {
    if (hintEl) return hintEl;
    var row = questionEl.form ? questionEl.form.querySelector('.composer-row') : null;
    if (!row) return null;
    var style = doc.createElement('style');
    style.id = 'exampleSpaceHintStyle';
    style.textContent =
      '.example-space-hint{display:none;align-items:center;gap:5px;margin:0;padding:0 2px;border:0;border-radius:8px;background:transparent;font:inherit;font-size:11.5px;line-height:1.3;color:#64748b;white-space:nowrap;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;-webkit-appearance:none;appearance:none}' +
      '.example-space-hint[data-show="1"]{display:inline-flex}' +
      '.example-space-hint:active kbd{border-bottom-width:1px;transform:translateY(1px)}' +
      '.example-space-hint kbd{display:inline-block;padding:1px 6px;border:1px solid rgba(15,23,42,.18);border-bottom-width:2px;border-radius:6px;background:#fff;color:#334155;font:600 11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}' +
      '@media (max-width:420px){.example-space-hint{font-size:11px;min-height:36px;padding:0 4px}.example-space-hint kbd{padding:3px 8px;font-size:11.5px}.example-space-hint .example-space-hint-text{display:none}}';
    (doc.head || doc.documentElement).appendChild(style);
    hintEl = doc.createElement('button');
    hintEl.type = 'button';
    hintEl.id = 'exampleSpaceHint';
    hintEl.className = 'example-space-hint';
    hintEl.setAttribute('data-show', '0');
    hintEl.setAttribute('aria-hidden', 'false');
    hintEl.setAttribute('aria-label', '예시 문장 넣기');
    var kbd = doc.createElement('kbd');
    kbd.textContent = 'Space';
    var txt = doc.createElement('span');
    txt.className = 'example-space-hint-text';
    txt.textContent = '예시 문장 넣기';
    hintEl.appendChild(kbd);
    hintEl.appendChild(txt);
    // 모바일 탭에서 입력창 포커스가 버튼으로 옮겨가지 않게 막고, 누르면 예시 문장을 넣는다.
    hintEl.addEventListener('mousedown', function (event) { event.preventDefault(); });
    hintEl.addEventListener('click', function (event) {
      event.preventDefault();
      if (questionEl.disabled) return;
      if (String(questionEl.value || '') !== '') return;
      fillExampleFromSpace();
      try { questionEl.focus(); } catch (_) {}
      var len = String(questionEl.value || '').length;
      try { questionEl.setSelectionRange(len, len); } catch (_) {}
      syncHint();
    });
    var spacer = row.querySelector('.composer-spacer');
    if (spacer && spacer.parentNode === row) row.insertBefore(hintEl, spacer);
    else row.appendChild(hintEl);
    try {
      var described = (questionEl.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
      if (described.indexOf('exampleSpaceHint') < 0) {
        described.push('exampleSpaceHint');
        questionEl.setAttribute('aria-describedby', described.join(' '));
      }
    } catch (_) {}
    return hintEl;
  }
  function syncHint() {
    prevInputValue = String(questionEl.value || '');
    var el = ensureHint();
    if (!el) return;
    var show = String(questionEl.value || '') === '' && !questionEl.disabled && doc.activeElement === questionEl;
    var next = show ? '1' : '0';
    if (el.getAttribute('data-show') !== next) el.setAttribute('data-show', next);
  }
  ['input', 'keydown', 'keyup', 'focus', 'blur', 'change'].forEach(function (t) { questionEl.addEventListener(t, syncHint); });
  if (questionEl.form) questionEl.form.addEventListener('submit', function () { setTimeout(syncHint, 0); }, true);
  // 전송이 끝나고 입력값을 비울 때(코드가 value=""로 직접 바꿈)도 안내를 맞춘다.
  hintTimer = win.setInterval(syncHint, 600);

  /* ---------------- 클릭 기록(로컬) ---------------- */
  doc.addEventListener('click', function (event) {
    var target = event.target;
    if (!target || typeof target.closest !== 'function') return;
    var chip = target.closest('#examples button[data-question]');
    if (chip) {
      var kind = chip.dataset.kind || '';
      if (KIND_LABEL[kind]) bumpClick(kind);
      return;
    }
    var vote = target.closest('.msg-feedback .fb-up, .msg-feedback .fb-down');
    if (vote) {
      var a = readActivity();
      if (vote.classList.contains('fb-up')) a.votes.up = Math.min(MAX_ACTIVITY, a.votes.up + 1);
      else a.votes.down = Math.min(MAX_ACTIVITY, a.votes.down + 1);
      a.lastAt = Date.now();
      writeActivity(a);
      schedulePersonalize();
      return;
    }
    var schoolLink = target.closest('a[href^="school-report.html"]');
    if (schoolLink) {
      var s = readActivity();
      s.schoolClicks = Math.min(MAX_ACTIVITY, s.schoolClicks + 1);
      s.lastAt = Date.now();
      writeActivity(s);
      return;
    }
    var reportLink = target.closest('a[href^="culture-reports.html"]');
    if (reportLink) {
      var r = readActivity();
      r.reportClicks = Math.min(MAX_ACTIVITY, r.reportClicks + 1);
      r.lastAt = Date.now();
      writeActivity(r);
      return;
    }
  }, true);

  /* ---------------- 시작 ---------------- */
  readSubscribed();
  if (needsDirectory()) {
    loadDirectory().then(function () { applyPersonalization(); });
  } else {
    applyPersonalization();
  }
  // 원격 예시·구독 목록이 뒤이어 도착하면 다시 계산한다.
  win.addEventListener('load', schedulePersonalize);
  setTimeout(schedulePersonalize, 2800);

  // 테스트용(읽기 전용) 손잡이
  win.BeaguChatExampleSpace = Object.freeze({
    currentExample: currentExample,
    readActivity: readActivity,
    collectSignals: collectSignals,
    refresh: schedulePersonalize,
    ready: function () { return examplesEl.dataset.personalizedV1 === '1'; }
  });
})();
