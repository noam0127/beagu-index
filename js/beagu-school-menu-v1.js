/* One presentation model for the school pages, Bolly and the guided tour.
 * No membership, survey response or subscription data is fetched here. */
(function (win, doc) {
  'use strict';
  if (win.BeaguSchoolMenu) return;
  const icons = {
    card: 'M2 4h20v16H2zM5 16a3 3 0 0 1 6 0M8 12a2 2 0 1 1 0-4 2 2 0 0 1 0 4M14 9h5m-5 5h4',
    member: 'M9 7l5 5-5 5',
    close: 'M6 6l12 12M6 18 18 6',
    menu: 'M4 6h16M4 12h16M4 18h16',
    settings: 'M4 7h4m4 0h8M4 17h8m4 0h4M8 4v6M16 14v6M4 12h10m4 0h2M14 9v6',
    video: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2m5 4 6 3-6 3z',
    home: 'M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16m6 14 4 4',
    region: 'M12 17s6-5 6-9a6 6 0 0 0-12 0c0 4 6 9 6 9zM12 9a1 1 0 1 0 0-2 1 1 0 1 0 0 2M6 14H4L2 21h20l-2-7h-2',
    compare: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2zM12 3v18',
    chat: 'M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 10.5h.01M12 10.5h.01M16 10.5h.01',
    ask: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M9 13l9-9 3 3-9 9-4 1z',
    stats: 'M3 3v18h18M8 15v-4m5 4V5m5 10V8',
    report: 'M5 20h14a2 2 0 0 0 2-2V4H7v14a2 2 0 0 1-4 0V8h4M11 8h6m-6 4h6m-6 4h4',
    recent: 'M3 12a9 9 0 1 0 2.64-6.36L3 8M3 3v5h5M12 7v5l4 2',
    guide: 'M9 9a3 3 0 1 1 4 2.83c-1 .5-1 1-1 1.9M12 17h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
    more: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    chevron: 'M6 9l6 6 6-6',
    challenge: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M8 12l3 3 5-6',
    play: 'M6 6h12a4 4 0 0 1 4 4v6a3 3 0 0 1-5 2l-3-2h-4l-3 2a3 3 0 0 1-5-2v-6a4 4 0 0 1 4-4zM8 9v6m-3-3h6m5-1h.01m3 3h.01',
    honor: 'M8 21h8m-4-4v4M7 3h10v7a5 5 0 0 1-10 0zM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4',
    mbti: 'M12 3l4 7H8zM3 14h7v7H3zM21 17.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
    store: 'M6 7h12l1 13H5zM9 7a3 3 0 0 1 6 0M9 11q3 6 6 0'
  };
  const groups = [
    ['home', 'region', 'compare', 'chat'],
    ['ask', 'stats', 'report'],
    ['recent', 'guide', 'more']
  ];
  const extra = ['challenge', 'play', 'honor', 'mbti', 'store'];
  const routes = [
    ['member', '회원증', 'member-card.html'],
    ['home', '학교 찾기', 'home.html', '검색 · 추천'],
    ['region', '지역별 학교 목록', 'region-finder.html'],
    ['compare', '학교·지역 비교', 'statistics.html'],
    ['chat', '볼리에게 묻기', 'index.html', 'AI'],
    ['ask', '설문 참여', 'participate.html'],
    ['stats', '설문 결과·참여 현황', 'survey.html'],
    ['report', '교직문화 리포트', 'culture-reports.html'],
    ['recent', '내 기록', 'recent-schools.html', '최근 본 곳 · 좋아요 · 구독'],
    ['guide', '이용 안내', 'guide.html'],
    ['more', '더보기', null, '참여 인증 · 게임 · 상점'],
    ['challenge', '참여 인증·동료 초대', 'challenge.html'],
    ['play', '미니게임', 'games.html'],
    ['honor', '학교 훈장·게임 순위', 'honor-hall.html'],
    ['mbti', '재미로 보는 학교 유형', 'school-mbti.html'],
    ['store', '배구공 상점', 'store.html']
  ].map(([key,label,href,hint]) => Object.freeze({key,label,href,hint}));
  const byKey = Object.fromEntries(routes.map(r => [r.key, r]));
  const serviceKeys = {home:'compass', region:'finder', recent:'history', member:'card',
    stats:'chart', honor:'trophy', mbti:'type', challenge:'check', store:'bag', guide:'info'};
  const page = location.pathname.split('/').pop() || 'index.html';
  function current(file) {
    if (/^search(?:-lv[12])?\.html$/.test(file) || file === 'school-report.html') return 'home';
    if (file === 'school-qa.html') return 'chat';
    if (file === 'region-honor-hall.html') return 'honor';
    if (/^guide-/.test(file) || file === 'about.html' || file === 'faq.html') return 'guide';
    if (/^teacher-(?:run|volleyball|bolly-toss|class-diary)|^arcade-history/.test(file)) return 'play';
    return routes.find(r => r.href === file)?.key;
  }
  const active = current(page);
  function icon(key) {
    const ns = 'http://www.w3.org/2000/svg';
    const el = doc.createElementNS(ns, 'svg');
    for (const [k, v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',
      'stroke-width':'1.85','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',focusable:'false'})) el.setAttribute(k,v);
    const path = doc.createElementNS(ns, 'path');
    const alias = {history:'recent',search:'home',info:'guide'};
    path.setAttribute('d', icons[alias[key] || key] || icons.guide);
    el.append(path);
    return el;
  }
  function node(tag, type, text) {
    const n = doc.createElement(tag);
    n.className = 'bsm-' + type;
    if (text) n.textContent = text;
    return n;
  }
  // Mirror only the existing verified display label, never an account number.
  function refresh() {
    const badge = doc.getElementById('beaguLevelState') || doc.getElementById('user-level-chip');
    const level = badge?.textContent.match(/Lv\.[0-3]\b/)?.[0] || '';
    const open = Date.now() < Date.parse('2027-02-16T00:00:00+09:00');
    for (const n of doc.querySelectorAll('[data-school-menu] .bsm-level')) {
      const value = badge?.classList.contains('public') ? '' : level;
      if (n.textContent !== value) n.textContent = value;
    }
    for (const n of doc.querySelectorAll('[data-school-menu] .bsm-until')) n.hidden = !open;
  }
  function build(nav, mode, onClose) {
    const mobile = !!onClose;
    nav.dataset.schoolMenu = mode;
    const make = key => {
      const {label, href, hint} = byKey[key];
      const item = node(href ? 'a' : 'summary',key === 'member' ? 'member' : 'row');
      item.dataset.schoolRoute = key;
      if (href) {
        item.href = href;
        item.title = label;
        if (mode === 'desktop') item.dataset.homeService = serviceKeys[key] || key;
        if (mode === 'bolly') item.dataset.menuRoute = key;
        if (mobile) item.dataset.pocketRoute = key;
        if (active === key) item.setAttribute('aria-current','page');
        if (key === 'recent') {
          item.dataset.beaguMemberOnly = '';
          item.hidden = true;
        }
      }
      if (key === 'member') {
        item.append(node('span','level'),node('span','label',label),icon(key));
        return item;
      }
      item.append(icon(key),node('span','label',label));
      if (hint) item.append(node('span','hint',hint));
      if (key === 'ask') item.append(node('span','until','2월 15일까지'));
      if (key === 'more') item.append(icon('chevron'));
      return item;
    };
    const head = node('div','head');
    const brand = node('a','brand','배구지수');
    brand.href = 'index.html';
    brand.setAttribute('aria-label','배구지수 홈');
    head.append(brand, make('member'));
    if (mobile) {
      const close = node('button','close');
      close.type = 'button';
      close.setAttribute('aria-label','메뉴 닫기');
      close.append(icon('close'));
      close.addEventListener('click', onClose);
      head.append(close);
    }
    const more = node('details','more');
    const list = node('div','extra');
    list.append(...extra.map(make));
    more.append(make('more'),list);
    more.open = extra.includes(active);
    more.addEventListener('toggle', () => {
      if (!more.open || doc.documentElement.hasAttribute('data-beagu-tour-open')) return;
      const scroll = nav.closest('.beagu-pocket-panel') || nav;
      const r = more.getBoundingClientRect(), s = scroll.getBoundingClientRect();
      const delta = Math.min(r.bottom - s.bottom + 8, r.top - s.top - head.offsetHeight - 4);
      if (delta > 0) scroll.scrollTop += delta;
    });
    nav.replaceChildren(head,...groups.map(keys => {
      const group = node('div','group');
      group.append(...keys.map(key => key === 'more' ? more : make(key)));
      return group;
    }));
    refresh();
    win.BeaguMemberGate?.apply();
  }
  win.BeaguSchoolMenu = Object.freeze({routes:Object.freeze(routes),byKey:Object.freeze(byKey),
    extra:Object.freeze(extra),active,icon,build,refresh});
  for (const name of ['beagu:level-state-updated','pageshow','focus']) win.addEventListener(name,refresh);
  const badge = doc.getElementById('user-level-chip') || doc.getElementById('beaguLevelState');
  if (badge) new MutationObserver(refresh).observe(badge,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['class']});
})(window, document);
