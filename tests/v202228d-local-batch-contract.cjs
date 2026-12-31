'use strict';
/*
 * v2.02.28d 로컬 배치 4차 계약 검증 — 정적, 네트워크·브라우저 없음.
 * 백로그 58: 둘러보기(home.html) 「학교 찾기」 카드 중복 0 + 실제 학교·지역 검색 동선.
 *  1) 메뉴 피드 카드 중복 원인: 데스크탑 사이드바 브랜드 워드마크(.beagu-menu-brand, index.html)와
 *     기본대화(index.html)가 같은 href → explorationItems에 같은 id 두 장. 메뉴 링크에서 브랜드 제외 +
 *     menuItems href 기준 1회 + explorationItems id 1회.
 *  2) 「학교 찾기」 → 홈 검색창(#homeSchoolSearch) 포커스(data-search-focus) — 볼리 질문 횟수 미소비,
 *     볼리 대화(index.html)는 「볼리에게 학교 물어보기」 보조 링크로 나란히(aria에 질문 횟수 명시).
 *  3) 캐시 키 v202228d(js·css) + 계약 헬퍼 되돌리기.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const js = read('js/beagu-home-discovery-plus-v1.js');
const css = read('styles/beagu-home-discovery-plus-v1.css');
const home = read('home.html');
const helper = read('tests/helpers/unified-discovery-contract.cjs');
const plus = require('../js/beagu-home-discovery-plus-v1.js');

// ── 1) 중복 카드 원인 차단 ────────────────────────────────────────────────
check('58 js skips sidebar brand wordmark anchor (.beagu-menu-brand)',
  js.includes("!a.classList.contains('beagu-menu-brand')") && js.includes("/BAEGUINDEX 홈으로 이동/.test(a.getAttribute('aria-label')||'')"));
check('58 menuItems dedupes by destination file (href key)', js.includes("const key=l.href.split(/[?#]/)[0].split('/').pop()||l.href;") && js.includes('if(seen.has(key))return false;'));
check('58 explorationItems dedupes by item id', js.includes("}).filter(item=>{if(seen.has(item.id))return false;seen.add(item.id);return true;});"));
{
  // 같은 목적지 두 링크(브랜드+기본대화)는 메뉴 1개로
  const menus = plus.menuItems([
    { title: 'BAEGUINDEX', href: 'index.html' },
    { title: '기본대화', href: 'index.html' },
    { title: '둘러보기', href: 'home.html', current: true },
    { title: '플레이', href: 'games.html' }
  ]);
  check('58 model: two index.html anchors collapse to one menu item', menus.length === 3 && menus.filter(m => m.href === 'index.html').length === 1);
  // exploration: 학교 찾기 카드 정확히 1장(중복 0) + 검색 동선 + 보조 볼리 링크
  const items = plus.explorationItems(menus);
  const find = items.filter(i => i.cta === '학교 찾기' || i.id === 'menu-index.html');
  check('58 model: exactly one 학교 찾기 recommendation', find.length === 1);
  const card = find[0];
  check('58 model: CTA lands on home search field, not index.html',
    card.href === '#homeSchoolSearch' && card.searchFocus === true && card.cta === '학교 찾기' && card.title === '오늘 볼 학교, 지역에서 찾아볼까요?');
  check('58 model: description points to school/region search, not index.html cards',
    card.description === '학교 이름이나 지역 이름을 검색창에 입력해 바로 찾아보세요.' && !/교육지원청·교육청·대한민국 카드/.test(card.description));
  check('58 model: Bolly chat stays as a secondary link beside it',
    card.aiHref === 'index.html' && card.aiCta === '볼리에게 학교 물어보기' && /질문 횟수/.test(card.aiLabel));
  check('58 model: aria label states the search-field destination',
    card.searchLabel === '학교 찾기 · 학교·지역 검색창으로 이동');
  check('58 model: no menu recommendation links 학교 찾기 to index.html',
    !items.some(i => i.group === 'menu' && i.href === 'index.html'));
  // 같은 항목을 두 번 넘겨도 한 번만
  const dup = plus.explorationItems([{ title: '스토어', href: 'store.html' }, { title: '스토어', href: 'store.html' }]);
  check('58 model: duplicate menu entry yields one card', dup.filter(i => i.id === 'menu-store.html').length === 1);
}

// ── 2) 검색 동선 · 보조 링크 렌더 ─────────────────────────────────────────
check('58 explorationCard marks the search CTA', js.includes("if(item.searchFocus){link.dataset.searchFocus='1';if(item.searchLabel)link.setAttribute('aria-label',item.searchLabel);}"));
check('58 explorationCard renders the secondary Bolly link (.discovery-plus-alt)',
  js.includes("const ask=element('a','discovery-plus-alt',item.aiCta||'볼리에게 학교 물어보기');") && js.includes('ask.href=item.aiHref;') && js.includes("if(item.aiLabel)ask.setAttribute('aria-label',item.aiLabel);") && js.includes('article.append(ask);'));
check('58 delegated click focuses #homeSchoolSearch and prevents navigation',
  js.includes('function focusHomeSearch(){') && js.includes("input.scrollIntoView({block:'center',behavior:reduce?'auto':'smooth'});") && js.includes('input.focus({preventScroll:true});') &&
  js.includes("const link=e.target?.closest?.('a[data-search-focus]');") && js.includes('e.preventDefault();') && js.includes('focusHomeSearch();'));
check('58 menu note for index.html describes search', js.includes("'index.html':'학교 이름이나 지역 이름을 검색창에 입력해 바로 찾아보세요.',"));
check('58 css gives the secondary link the record-link style + clickable above whole-card link',
  /\.discovery-plus-record,\nbody\.beagu-page-home \.discovery-plus-alt\{/.test(css) &&
  css.includes('.discovery-plus-editorial .discovery-plus-record,\n.discovery-plus-editorial .discovery-plus-alt{align-self:flex-start}') &&
  css.includes('.discovery-plus-editorial .discovery-plus-record,\n.discovery-plus-editorial .discovery-plus-alt{position:relative;z-index:1}'));
check('58 home search field stays the real public search input (name=q, action search.html)',
  home.includes('<form class="beagu-home-school-search" action="search.html" method="get" role="search" aria-label="학교·지역 검색">') && home.includes('id="homeSchoolSearch" name="q"'));
check('58 no 실명 학교 예시(명주초·유천초) in changed sources',
  ![js, css, home, helper].some(t => /명주초|유천초/.test(t)));

// ── 3) 캐시 키(2027-01-01 새벽 마무리: JS 키만 20270101-polish1) + 계약 헬퍼 되돌리기 ──────────
for (const [asset, prior, rev] of [
  ['js/beagu-home-discovery-plus-v1.js', '20261220-menu-copy-r1', '20270101-polish1'],
  ['styles/beagu-home-discovery-plus-v1.css', '20261217-response-feed-r1', '20261226-v202228d']
]) {
  const key = asset + '?v=' + rev;
  check('58 cache key bumped on home: ' + asset, home.includes(key) && home.split(key).length === 2);
  check('58 old key removed on home: ' + asset, !home.includes(asset + '?v=' + prior));
  check('58 contract helper reverses current key: ' + asset, helper.includes("const k='" + asset + '?v=' + rev + '"') && helper.includes(asset + '?v=' + prior + '"'));
}
check('58 지역 탐색 카드 제목 「비교해 볼까요?」', js.includes("'search.html':['지역 탐색','우리 지역 학교를 기준별로 비교해 볼까요?','지역 살펴보기']") && !js.includes('줄 세워 볼까요?'));
console.log('PASS v2.02.28d local batch 4 contract: ' + passed + ' checks');
