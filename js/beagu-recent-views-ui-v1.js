/* 나의 기록 (recent-schools.html): 최근 본 학교 · 좋아요 학교 · 구독 학교.
 * Recent history and liked ids are device-local; the subscription list is
 * read from BeaguSchoolSubscription memory only and never persisted here. */
(function (root) {
  'use strict';
  const LIKED_KEY = 'beagu-liked-schools-v1';
  const SCHOOL_ID = /^[A-Z0-9]{7}$/;
  const validId = id => typeof id === 'string' && SCHOOL_ID.test(id);

  // ---- Pure model (unit-tested in tests/my-records-v1.cjs) ----
  function parseLikedIds(raw) {
    try {
      const list = JSON.parse(raw || '[]');
      return Array.isArray(list) ? [...new Set(list.filter(validId))] : [];
    } catch { return []; }
  }
  // Stored order is oldest-first (append on heart); display newest first.
  // Server-confirmed hearts from today (mineIds) that were never stored on
  // this device follow, tagged so the UI can explain the two sources.
  function mergeLikedIds(stored, mine) {
    const storedSet = new Set(stored);
    return [
      ...[...stored].reverse().map(id => ({ id, source: 'device' })),
      ...[...new Set((mine || []).filter(validId))]
        .filter(id => !storedSet.has(id))
        .map(id => ({ id, source: 'today' }))
    ];
  }
  function syncLikedIds(stored, id, liked) {
    if (!validId(id) || typeof liked !== 'boolean') return stored;
    const set = new Set(stored);
    if (liked) set.add(id); else set.delete(id);
    return [...set].slice(-200);
  }
  // Only a verified personal member list ('ok') may show schools — 회원증(회원번호)
  // 보유, Lv.0부터. Common password and signed-out states resolve to guidance, never a list.
  function subscriptionView(status, ids, hasToken) {
    const list = [...new Set((ids || []).filter(validId))];
    if (status === 'ok') return { kind: list.length ? 'list' : 'empty', ids: list };
    if (status === 'error') return { kind: 'error', ids: [] };
    if (status === 'locked') return { kind: 'locked', ids: [] };
    return { kind: hasToken ? 'loading' : 'locked', ids: [] };
  }
  const normalizeText = value => String(value || '').normalize('NFKC').toLocaleLowerCase('ko');
  function matchesQuery(text, query) {
    const q = normalizeText(query).trim();
    return !q || normalizeText(text).includes(q);
  }
  // Resolved rows carry kind school|national|province|office; everything
  // that is not a school counts as region for the filter chips.
  function filterRecent(rows, filter) {
    const f = ['all', 'school', 'region'].includes(filter) ? filter : 'all';
    if (f === 'all') return rows.slice();
    return rows.filter(r => (r.kind === 'school' ? 'school' : 'region') === f);
  }
  function filterCounts(rows) {
    return {
      all: rows.length,
      school: rows.filter(r => r.kind === 'school').length,
      region: rows.filter(r => r.kind !== 'school').length
    };
  }
  const model = Object.freeze({
    LIKED_KEY, parseLikedIds, mergeLikedIds, syncLikedIds, subscriptionView, matchesQuery,
    filterRecent, filterCounts
  });
  if (typeof module === 'object' && module.exports) module.exports = model;
  if (!root || !root.document) return;

  const doc = root.document;
  const api = root.BeaguRecentViews;
  const core = root.BeaguPersonalFeedCore;
  const host = doc.getElementById('beaguRecentViews');
  if (!api || !host || host.dataset.mode !== 'full') return;
  const section = name => host.querySelector('[data-my-section="' + name + '"]');
  const recentSection = section('recent'), likedSection = section('liked'),
    subscribedSection = section('subscribed');
  if (!recentSection || !likedSection || !subscribedSection) return;

  // Tabs keep the existing section order (recent, liked, subscribed) and
  // only switch which panel is visible; subscription privacy is unchanged.
  const tabButtons = [...host.querySelectorAll('[data-my-tab]')];
  const tabSections = { recent: recentSection, liked: likedSection, subscribed: subscribedSection };
  function selectTab(name, focus) {
    if (!tabSections[name]) name = 'recent';
    for (const btn of tabButtons) {
      const on = btn.dataset.myTab === name;
      btn.setAttribute('aria-selected', String(on));
      btn.tabIndex = on ? 0 : -1;
      if (on && focus) btn.focus();
    }
    for (const [key, el] of Object.entries(tabSections)) el.hidden = key !== name;
  }
  tabButtons.forEach((btn, i) => {
    btn.addEventListener('click', () => selectTab(btn.dataset.myTab, false));
    btn.addEventListener('keydown', e => {
      const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!delta) return;
      e.preventDefault();
      const next = tabButtons[(i + delta + tabButtons.length) % tabButtons.length];
      selectTab(next.dataset.myTab, true);
    });
  });
  selectTab('recent', false);

  // Kind filter chips (전체/학교/지역·지원청) only narrow the recent list;
  // stored history and the other tabs are untouched.
  let recentKind = 'all';
  host.querySelectorAll('[data-recent-kind]').forEach(btn => {
    btn.addEventListener('click', () => {
      recentKind = btn.dataset.recentKind;
      host.querySelectorAll('[data-recent-kind]').forEach(b =>
        b.setAttribute('aria-pressed', String(b === btn)));
      render();
    });
  });

  const statusEl = host.querySelector('[data-recent-status]');
  const queryEl = host.querySelector('[data-recent-query]');
  const pauseBtn = host.querySelector('[data-recent-pause]');
  const clearBtn = host.querySelector('[data-recent-clear]');
  const timeFormat = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit'
  });
  // v2.02.28m: 회원증(개인 회원번호)이 있으면 Lv.0부터 구독한다. 잠금은 비회원·적립코드 세션만.
  const LOCKED_GUIDE = '학교 구독은 회원증(회원번호)으로 로그인하면 Lv.0부터 쓸 수 있어요. ' +
    '회원번호로 로그인하거나, 회원번호가 없으면 회원번호 입력 창의 「회원번호가 없나요? Lv.0 바로 만들기」로 만들어 보세요.';

  const node = (tag, cls, text) => {
    const el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const hasToken = () => {
    try {
      return /^[a-f0-9]{64}$/.test(
        root.localStorage.getItem('beagu-level-session-v1') ||
        root.localStorage.getItem('beagu-member-login-session-v2') || '');
    } catch { return false; }
  };
  // v2.02.25: 「나의 기록」은 회원번호로 로그인한 회원(Lv.0부터)에게만 보여 준다.
  // 레벨 확인 배지가 '비회원'(authKind=guest)이면 감추고, 확인 중에는 아무것도 보여 주지 않는다.
  const signedInMember = () => {
    if (!hasToken()) return false;
    const badge = doc.getElementById('beaguLevelState');
    if (badge && badge.dataset.authKind === 'guest' && badge.dataset.level !== 'checking') return false;
    return true;
  };
  const level = () => {
    const raw = doc.getElementById('beaguLevelState')?.dataset.level;
    return /^[012]$/.test(raw || '') ? Number(raw) : 0;
  };

  let directory = null, basics = new Map(), regions = new Map();
  let assetState = 'loading'; // loading | ready | error
  const signatures = new Map();
  let renderTimer = 0;

  function storedLiked() {
    try {
      return { ids: parseLikedIds(root.localStorage.getItem(LIKED_KEY)), available: true };
    } catch { return { ids: [], available: false }; }
  }
  function syncLiked(id, liked) {
    const { ids, available } = storedLiked();
    if (!available) return;
    const next = syncLikedIds(ids, id, liked);
    if (next.length === ids.length && next.every((v, i) => v === ids[i])) return;
    try { root.localStorage.setItem(LIKED_KEY, JSON.stringify(next)); } catch { /* device-local only */ }
  }

  function setEmpty(sectionEl, prefix, title, message, explore, retry) {
    const empty = sectionEl.querySelector('[data-' + prefix + '-empty]');
    if (!empty) return;
    empty.hidden = !title;
    const titleEl = empty.querySelector('[data-' + prefix + '-empty-title]');
    const messageEl = empty.querySelector('[data-' + prefix + '-empty-message]');
    const linkEl = empty.querySelector('[data-' + prefix + '-empty-link]');
    const retryEl = empty.querySelector('[data-' + prefix + '-retry]');
    const assetsRetryEl = empty.querySelector('[data-' + prefix + '-assets-retry]');
    if (titleEl) titleEl.textContent = title || '';
    if (messageEl) messageEl.textContent = message || '';
    if (linkEl) linkEl.hidden = !explore;
    if (retryEl) retryEl.hidden = retry !== true;
    if (assetsRetryEl) assetsRetryEl.hidden = retry !== 'assets';
  }

  function fallbackCard(name, sub, href) {
    const card = node('article', 'school-card beagu-feed-card my-records-fallback');
    const link = node('a', 'beagu-feed-name', name);
    link.href = href;
    card.append(link, node('span', 'beagu-feed-affiliation', sub));
    return card;
  }
  function schoolCard(school, lv) {
    if (!root.BeaguHomeFeedCard) {
      return fallbackCard(school.name, [school.region, school.office].filter(Boolean).join(' · '),
        'school-report.html?school_id=' + encodeURIComponent(school.id));
    }
    return root.BeaguHomeFeedCard.create({
      id: school.id, name: school.name, kind: 'school', region: school.region,
      office: school.office, facts: basics.get(school.id) || {}, level: lv,
      likes: root.BeaguSchoolLikes?.create(school.id)
    }).card;
  }
  function regionCard(row, lv) {
    const href = 'search.html#region-detail=' + encodeURIComponent(row.id);
    if (!root.BeaguHomeFeedCard) return fallbackCard(row.name, row.sub, href);
    const facts = {}, counts = {};
    for (const [key, fact] of Object.entries(row.profile?.facts || {})) {
      facts[key] = fact.value; counts[key] = fact.n;
    }
    return root.BeaguHomeFeedCard.create({
      id: row.id, name: row.cardName, kind: row.kind, region: row.region,
      office: row.office, facts, counts, level: lv,
      onOpen: () => { root.location.href = href; }
    }).card;
  }
  function item(card, meta, recent) {
    const wrap = node('div', 'my-records-item' + (recent ? ' recent-row' : ''));
    wrap.append(card);
    if (meta) wrap.append(meta);
    return wrap;
  }
  function metaRow(text) {
    const meta = node('div', 'my-records-meta');
    if (text) meta.append(node('span', 'my-records-meta-text', text));
    return meta;
  }

  function resolveRecent(rows) {
    const out = [];
    for (const row of rows) {
      if (row.kind === 'school') {
        const school = directory.get(row.id);
        if (school) out.push({ ...row, school, name: school.name, sub: [school.region, school.office].filter(Boolean).join(' · ') });
      } else if (row.id === 'national') {
        out.push({ ...row, kind: 'national', name: '대한민국', cardName: '대한민국', region: '', office: '', sub: '전국', profile: nationalProfile() });
      } else {
        const profile = regions.get(row.id);
        if (!profile) continue;
        const kind = profile.office ? 'office' : 'province';
        out.push({
          ...row, kind, profile, region: profile.region, office: profile.office,
          name: profile.office || profile.region + ' 전체',
          cardName: profile.office || profile.region + '교육청',
          sub: profile.office ? profile.region + ' · 교육지원청' : '교육청'
        });
      }
    }
    return out;
  }
  let nationalCache = null;
  function nationalProfile() {
    if (nationalCache) return nationalCache;
    const facts = {};
    for (const key of ['student_count', 'teacher_total', 'male_teacher_ratio', 'second_grade_teacher_ratio']) {
      let sum = 0, n = 0;
      for (const profile of basics.values()) {
        const value = profile[key];
        if (typeof value === 'number' && Number.isFinite(value)) { sum += value; n++; }
      }
      facts[key] = { value: n ? sum / n : null, n };
    }
    nationalCache = { facts };
    return nationalCache;
  }

  function refreshCardReaders() {
    const schoolCards = [...host.querySelectorAll('.beagu-feed-card[data-feed-kind="school"]')]
      .map(card => ({ card }));
    const regionCards = [...host.querySelectorAll('.beagu-feed-card:not([data-feed-kind="school"])')]
      .filter(card => card.dataset.feedCompact === '1').map(card => ({ card }));
    if (root.BeaguHomeFeedCard?.hydrate) {
      if (schoolCards.length) void root.BeaguHomeFeedCard.hydrate(schoolCards, 'school');
      if (regionCards.length) void root.BeaguHomeFeedCard.hydrate(regionCards, 'region');
    }
    for (const reader of [root.BeaguSchoolLikes, root.BeaguSchoolViewCounts, root.BeaguSchoolGamePoints]) {
      if (reader?.refreshCards) {
        void Promise.resolve().then(() => reader.refreshCards(host)).catch(() => {});
      }
    }
  }

  function render() {
    const query = queryEl?.value || '';
    const lv = level();
    {
      const gate = doc.getElementById('myRecordsGate');
      const badge = doc.getElementById('beaguLevelState');
      const checking = !!badge && badge.dataset.level === 'checking';
      const member = signedInMember();
      if (gate) gate.hidden = !(checking || !member);
      host.hidden = !member || checking;
      if (!member || checking) return;
    }
    const history = api.read();
    const recentAvailable = api.available();
    if (pauseBtn) {
      pauseBtn.textContent = history.paused ? '기록 다시 시작' : '기록 중지';
      pauseBtn.setAttribute('aria-pressed', String(history.paused));
      pauseBtn.disabled = !recentAvailable;
    }
    if (clearBtn) clearBtn.disabled = !recentAvailable || !history.rows.length;

    const liked = storedLiked();
    const likedMerged = mergeLikedIds(liked.ids, root.BeaguSchoolLikes?.mineIds || []);
    const sub = root.BeaguSchoolSubscription;
    const subView = subscriptionView(sub?.state?.(), sub?.ids?.() || [], hasToken());

    let rebuilt = false;
    const counts = { recent: 0, liked: 0, subscribed: 0 };
    const underlying = { recent: history.rows.length, liked: likedMerged.length, subscribed: subView.ids.length };

    // ---- 최근 본 학교 ----
    {
      const sig = JSON.stringify(['recent', assetState, query, lv, history.paused, recentAvailable, recentKind,
        history.rows.map(r => r.kind + '|' + r.id + '|' + r.at)]);
      const grid = recentSection.querySelector('[data-recent-list]');
      if (signatures.get('recent') !== sig) {
        signatures.set('recent', sig); signatures.set('recent-count', 0); rebuilt = true;
        grid.replaceChildren();
        if (!recentAvailable) {
          setEmpty(recentSection, 'recent', '브라우저 저장소를 사용할 수 없습니다.',
            '브라우저의 저장소 설정을 확인해 주세요. 학교와 지역 검색은 계속 이용할 수 있어요.', true);
        } else if (!history.rows.length) {
          setEmpty(recentSection, 'recent',
            history.paused ? '기록이 중지되어 있습니다.' : '아직 본 학교와 지역이 없습니다.',
            history.paused ? '기록 다시 시작을 누르면 이후에 본 학교와 지역이 저장됩니다.'
              : '관심 있는 학교나 지역을 둘러보면 여기에 모아 볼 수 있어요.', true);
        } else if (assetState === 'loading') {
          setEmpty(recentSection, 'recent', '기록 확인 중…', '학교 명부를 불러오고 있어요.', false);
        } else if (assetState === 'error') {
          setEmpty(recentSection, 'recent', '명부를 확인하지 못했습니다.',
            '저장된 기록은 보존됩니다. 연결을 확인한 뒤 다시 불러와 주세요.', false, 'assets');
        } else {
          const resolved = resolveRecent(history.rows);
          const rows = filterRecent(resolved, recentKind)
            .filter(r => matchesQuery(r.name + ' ' + r.sub, query));
          // Chip labels carry live counts: 전체 N · 학교 N · 지역·지원청 N
          const fc = filterCounts(resolved);
          host.querySelectorAll('[data-recent-kind]').forEach(b => {
            b.textContent = { all: '전체', school: '학교', region: '지역·지원청' }[b.dataset.recentKind]
              + ' ' + fc[b.dataset.recentKind];
          });
          counts.recent = rows.length;
          if (!rows.length) {
            setEmpty(recentSection, 'recent',
              query.trim() ? '검색 결과가 없습니다.' : '표시할 기록이 없습니다.',
              query.trim() ? '학교명이나 지역명을 바꿔서 검색해 보세요.'
                : '현재 공개 명부에서 확인되는 학교와 지역만 표시합니다.', !query.trim());
          } else {
            setEmpty(recentSection, 'recent', '', '', false);
            for (const row of rows) {
              const card = row.school ? schoolCard(row.school, lv) : regionCard(row, lv);
              const meta = metaRow(api.core.group(row.at) + ' ' + timeFormat.format(row.at));
              const remove = node('button', 'recent-remove', '삭제');
              remove.type = 'button';
              remove.setAttribute('aria-label', row.name + ' 기록 삭제');
              remove.addEventListener('click', () => {
                if (!api.remove(row.kind === 'school' ? 'school' : 'region', row.id)) {
                  statusEl.textContent = '이 브라우저에서 기록을 변경하지 못했습니다.';
                }
              });
              meta.append(remove);
              grid.append(item(card, meta, true));
            }
          }
          signatures.set('recent-count', counts.recent);
        }
      } else {
        counts.recent = signatures.get('recent-count') || 0;
      }
    }

    // ---- 좋아요 학교 ----
    {
      const sig = JSON.stringify(['liked', assetState, query, lv, liked.available,
        likedMerged.map(x => x.id + ':' + x.source)]);
      const grid = likedSection.querySelector('[data-liked-list]');
      if (signatures.get('liked') !== sig) {
        signatures.set('liked', sig); signatures.set('liked-count', 0); rebuilt = true;
        grid.replaceChildren();
        if (!liked.available) {
          setEmpty(likedSection, 'liked', '브라우저 저장소를 사용할 수 없습니다.',
            '브라우저의 저장소 설정을 확인해 주세요.', true);
        } else if (!likedMerged.length) {
          setEmpty(likedSection, 'liked', '아직 좋아요한 학교가 없습니다.',
            '학교 카드의 하트를 누르면 이 기기에 저장돼 여기에 표시돼요. 하트는 Lv.1부터 이용할 수 있어요.', true);
        } else if (assetState === 'loading') {
          setEmpty(likedSection, 'liked', '기록 확인 중…', '학교 명부를 불러오고 있어요.', false);
        } else if (assetState === 'error') {
          setEmpty(likedSection, 'liked', '명부를 확인하지 못했습니다.',
            '이 기기에 저장된 좋아요 기록은 보존됩니다. 연결을 확인한 뒤 다시 불러와 주세요.', false, 'assets');
        } else {
          const rows = likedMerged
            .map(x => ({ ...x, school: directory.get(x.id) }))
            .filter(x => x.school && matchesQuery(
              x.school.name + ' ' + x.school.region + ' ' + x.school.office, query));
          counts.liked = rows.length;
          if (!rows.length) {
            setEmpty(likedSection, 'liked',
              query.trim() ? '검색 결과가 없습니다.' : '표시할 좋아요 학교가 없습니다.',
              query.trim() ? '학교명이나 지역명을 바꿔서 검색해 보세요.'
                : '현재 공개 명부에서 확인되는 학교만 표시합니다.', !query.trim());
          } else {
            setEmpty(likedSection, 'liked', '', '', false);
            for (const row of rows) {
              grid.append(item(schoolCard(row.school, lv),
                metaRow(row.source === 'device' ? '이 기기에서 하트함' : '오늘 하트 확인됨')));
            }
          }
          signatures.set('liked-count', counts.liked);
        }
      } else {
        counts.liked = signatures.get('liked-count') || 0;
      }
    }

    // ---- 구독 학교 (개인 회원 Lv.0부터, 이 기기에 저장하지 않음) ----
    {
      const sig = JSON.stringify(['subscribed', assetState, query, lv, subView.kind, subView.ids]);
      const grid = subscribedSection.querySelector('[data-subscribed-list]');
      if (signatures.get('subscribed') !== sig) {
        signatures.set('subscribed', sig); signatures.set('subscribed-count', 0); rebuilt = true;
        grid.replaceChildren();
        if (subView.kind === 'locked') {
          setEmpty(subscribedSection, 'subscribed',
            '구독 학교는 개인 회원만 볼 수 있어요.', LOCKED_GUIDE, false);
        } else if (subView.kind === 'loading') {
          setEmpty(subscribedSection, 'subscribed',
            '구독 학교를 확인하고 있어요.', '구독 확인 중…', false);
        } else if (subView.kind === 'error') {
          setEmpty(subscribedSection, 'subscribed',
            '구독 목록을 불러오지 못했습니다.', '연결을 확인한 뒤 다시 불러와 주세요.', false, true);
        } else if (subView.kind === 'empty') {
          setEmpty(subscribedSection, 'subscribed', '구독한 학교가 없습니다.',
            '학교 검색 카드나 상세 화면에서 구독하면 여기에 표시돼요.', true);
        } else if (assetState === 'loading') {
          setEmpty(subscribedSection, 'subscribed', '기록 확인 중…', '학교 명부를 불러오고 있어요.', false);
        } else if (assetState === 'error') {
          setEmpty(subscribedSection, 'subscribed', '명부를 확인하지 못했습니다.',
            '구독 목록은 개인 계정에 그대로 있습니다. 연결을 확인한 뒤 다시 불러와 주세요.', false, 'assets');
        } else {
          const rows = subView.ids.map(id => directory.get(id)).filter(Boolean)
            .filter(school => matchesQuery(
              school.name + ' ' + school.region + ' ' + school.office, query));
          counts.subscribed = rows.length;
          if (!rows.length) {
            setEmpty(subscribedSection, 'subscribed',
              query.trim() ? '검색 결과가 없습니다.' : '표시할 구독 학교가 없습니다.',
              query.trim() ? '학교명이나 지역명을 바꿔서 검색해 보세요.'
                : '현재 공개 명부에서 확인되는 학교만 표시합니다.', !query.trim());
          } else {
            setEmpty(subscribedSection, 'subscribed', '', '', false);
            for (const school of rows) {
              const meta = metaRow('');
              const button = node('button', 'my-records-subscribe', '구독 중');
              button.type = 'button';
              button.setAttribute('aria-label', school.name + ' 구독 해제');
              button.setAttribute('aria-pressed', 'true');
              button.addEventListener('click', async () => {
                button.disabled = true;
                const message = await root.BeaguSchoolSubscription?.toggle(school.id);
                if (message) statusEl.textContent = message;
                scheduleRender();
              });
              root.BeaguSchoolSubscription?.bind(button, school.id, school.name);
              meta.append(button);
              grid.append(item(schoolCard(school, lv), meta));
            }
          }
          signatures.set('subscribed-count', counts.subscribed);
        }
      } else {
        counts.subscribed = signatures.get('subscribed-count') || 0;
      }
    }

    // ---- Overall status ----
    const total = counts.recent + counts.liked + counts.subscribed;
    const underlyingTotal = underlying.recent + underlying.liked + underlying.subscribed;
    if (assetState === 'error' && underlyingTotal > 0) {
      statusEl.textContent = '명부를 확인하지 못했습니다.';
    } else if (assetState === 'loading' && underlyingTotal > 0) {
      statusEl.textContent = '기록 확인 중…';
    } else if (query.trim() && total === 0 && underlyingTotal > 0) {
      statusEl.textContent = '검색 결과가 없습니다.';
    } else {
      const parts = ['최근 본 ' + counts.recent + '곳', '좋아요 ' + counts.liked + '곳'];
      if (subView.kind === 'list' || subView.kind === 'empty') {
        parts.push('구독 ' + counts.subscribed + '곳');
      }
      statusEl.textContent = (history.paused ? '기록 중지됨 · ' : '') + parts.join(' · ');
    }

    if (rebuilt) refreshCardReaders();
  }

  function scheduleRender() {
    root.clearTimeout(renderTimer);
    renderTimer = root.setTimeout(render, 120);
  }
  function loadSubscription(force) {
    const sub = root.BeaguSchoolSubscription;
    if (!sub?.load) { scheduleRender(); return; }
    void Promise.resolve(sub.load(force)).catch(() => {}).then(scheduleRender);
  }
  let assetsLoading=false;
  async function loadAssets() {
    if(assetsLoading)return;
    assetsLoading=true;
    try {
      if (!core) throw Error('CORE');
      // Basics only enrich the cards (error already falls back to an empty
      // map), so a hung basics request must not hold the whole page in
      // 'loading': race it against the same 12s bound as the directory.
      const basicsPromise = root.BeaguPublicSchoolBasics2026
        ? Promise.race([
            root.BeaguPublicSchoolBasics2026.index().catch(() => new Map()),
            new Promise(resolve => root.setTimeout(() => resolve(new Map()), 12000))
          ])
        : Promise.resolve(new Map());
      const [data, basicsIndex] = await Promise.all([
        fetch('data/public-compare-school-directory-v1.json?v=20261122-directory1',
          { cache: 'default', signal: root.AbortSignal?.timeout?.(12000) })
          .then(response => {
            if (!response.ok) throw Error('directory');
            return response.json();
          }),
        basicsPromise
      ]);
      directory = core.directoryIndex(data);
      basics = basicsIndex instanceof Map ? basicsIndex : new Map();
      regions = core.makeRegions(directory, basics, new Map(), 0);
      assetState = 'ready';
    } catch {
      assetState = 'error';
    } finally {
      assetsLoading=false;
    }
    render();
  }
  // Directory-load failures get a real retry instead of "다시 열어 주세요":
  // reload the assets in place; stored history/likes/subscriptions are kept.
  function retryAssets(){assetState='loading';render();void loadAssets();}
  for(const prefix of ['recent','liked','subscribed']){
    host.querySelector('[data-'+prefix+'-assets-retry]')
      ?.addEventListener('click',retryAssets);
  }

  queryEl?.addEventListener('input', render);
  pauseBtn?.addEventListener('click', () => {
    if (!api.setPaused(!api.read().paused)) {
      statusEl.textContent = '이 브라우저에서 기록을 변경하지 못했습니다.';
    }
  });
  clearBtn?.addEventListener('click', () => {
    if (root.confirm('이 브라우저의 최근 본 학교·지역 기록을 모두 삭제할까요?') && !api.clear()) {
      statusEl.textContent = '이 브라우저에서 기록을 변경하지 못했습니다.';
    }
  });
  doc.getElementById('myRecordsGateLogin')?.addEventListener('click', () => {
    root.dispatchEvent(new CustomEvent('beagu:participation-open'));
  });
  subscribedSection.querySelector('[data-subscribed-retry]')
    ?.addEventListener('click', () => loadSubscription(true));

  // Heart changes confirmed by the server sync the device-local liked list,
  // exactly like the home topic rows; ids never leave this browser here.
  for (const id of root.BeaguSchoolLikes?.mineIds || []) syncLiked(id, true);
  root.addEventListener('beagu:school-heart', event => {
    const { id, liked } = event.detail || {};
    if (!validId(id) || typeof liked !== 'boolean') return;
    syncLiked(id, liked);
    scheduleRender();
  });
  // Subscription ids arrive in memory only; rendering reads ids() afresh and
  // nothing from the event is written to localStorage.
  root.addEventListener('beagu:school-subscription', scheduleRender);
  root.addEventListener('beagu:recent-views', scheduleRender);
  root.addEventListener('beagu:level-state-change', () => { loadSubscription(false); scheduleRender(); });
  root.addEventListener('beagu:participation-authenticated', () => loadSubscription(false));
  root.addEventListener('beagu:participation-logged-out', scheduleRender);
  root.addEventListener('beagu:level-state-updated', scheduleRender);
  root.addEventListener('storage', event => {
    if (event.key === null || event.key === api.core.KEY || event.key === LIKED_KEY) {
      scheduleRender();
    } else if (event.key === 'beagu-level-session-v1' ||
      event.key === 'beagu-member-login-session-v2') {
      loadSubscription(false);
    }
  });
  root.addEventListener('pageshow', event => {
    if (event.persisted) loadSubscription(true);
    scheduleRender();
  });
  doc.addEventListener('visibilitychange', () => { if (!doc.hidden) scheduleRender(); });

  render();
  void loadAssets();
  loadSubscription(false);
})(typeof window !== 'undefined' ? window : null);
