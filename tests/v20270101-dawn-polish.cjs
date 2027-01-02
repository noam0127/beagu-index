'use strict';
/*
 * 2027-01-01 새벽 마무리 — v2.02.43(da42650e) 기준 잔여 웹 UI 4건 계약 검증 (브라우저·네트워크 없음)
 *  1) 홈 메뉴 카드 잔여 「줄 세워 볼까요?」 제거 — search.html 카드 「비교해 볼까요?」 + 캐시 키 20270101-polish1 + 헬퍼 역매핑
 *  2) 레벨업 축하 Lv.3 현행화 — LEVEL_UNLOCKS 3(내게 맞는 배구지수 · neon) · Lv.2 다음 단계 Lv.3 · 최고 레벨 Lv.3 · 댓글 0
 *  3) levels.html 포인트 위젯 진행 막대 400 EXP(Lv.3) 기준 — aria-valuemax 400 · valuetext Lv.3 기준 400 EXP · 힌트
 *  4) 볼리 토스 학교 순위표 — 390px 실측(별도 Playwright verify)에서 겹침/잘림 없음 → CSS·JS 변경 없음(그리드 규칙 유지 확인)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Script } = require('node:vm');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, detail) => { assert.ok(cond, name + (detail !== undefined ? ' :: ' + JSON.stringify(detail).slice(0, 300) : '')); passed += 1; };
const REV = '20270101-polish1';

// ── 1. 홈 메뉴 카드 「줄 세워 볼까요?」 제거 ──────────────────────────────────
{
  const js = read('js/beagu-home-discovery-plus-v1.js');
  const home = read('home.html');
  const helper = read('tests/helpers/unified-discovery-contract.cjs');
  const plus = require('../js/beagu-home-discovery-plus-v1.js');
  check('home discovery title 비교해 볼까요?', js.includes("'search.html':['지역 탐색','우리 지역 학교를 기준별로 비교해 볼까요?','지역 살펴보기'],"));
  check('home discovery no 줄 세워 볼까요?', !js.includes('줄 세워 볼까요?'));
  const key = 'js/beagu-home-discovery-plus-v1.js?v=' + REV;
  check('home.html discovery js key single ' + REV, home.includes(key + '"') && home.split(key).length === 2);
  check('home.html discovery js old key gone', !home.includes('js/beagu-home-discovery-plus-v1.js?v=20261226-v202228d'));
  check('home.html discovery css key unchanged', home.split('styles/beagu-home-discovery-plus-v1.css?v=20261226-v202228d').length === 2);
  check('helper reverses ' + REV + ' to 20261226-v202228d', helper.includes("const k='js/beagu-home-discovery-plus-v1.js?v=20270101-polish1\"'") && helper.includes("js/beagu-home-discovery-plus-v1.js?v=20261226-v202228d\""));
  const menus = plus.menuItems([{ title: '지역검색', href: 'search.html' }, { title: '둘러보기', href: 'home.html', current: true }]);
  const item = plus.explorationItems(menus).find((i) => i.id === 'menu-search.html');
  check('model search.html card title 비교', item && item.title === '우리 지역 학교를 기준별로 비교해 볼까요?' && item.kind === '배구지수 · 지역 탐색' && item.cta === '지역 살펴보기', item);
  check('v202228d contract updated to new key', read('tests/v202228d-local-batch-contract.cjs').includes("'20270101-polish1'"));
}

// ── 2. 레벨업 축하 Lv.3 현행화 ────────────────────────────────────────────────
{
  const js = read('js/beagu-levelup-celebration-v1.js');
  const css = read('styles/beagu-levelup-celebration-v1.css');
  assert.doesNotThrow(() => new Script(js, { filename: 'beagu-levelup-celebration-v1.js' }));
  check('celebration js parses', true);
  check('STYLE_HREF ' + REV, js.includes(`styles/beagu-levelup-celebration-v1.css?v=${REV}`));
  check('celebration js no old key', !js.includes('20261226-v202228i'));
  for (const page of ['participate.html', 'member-card.html', 'levels.html']) {
    const html = read(page);
    check(page + ' celebration css ' + REV, html.includes(`styles/beagu-levelup-celebration-v1.css?v=${REV}`));
    check(page + ' celebration js ' + REV, html.includes(`js/beagu-levelup-celebration-v1.js?v=${REV}`));
  }
  check('challenge.html celebration js ' + REV, read('challenge.html').includes(`js/beagu-levelup-celebration-v1.js?v=${REV}`));
  const auth = read('js/beagu-participation-auth-v2.js');
  check('auth loader celebration new keys', auth.includes(`styles/beagu-levelup-celebration-v1.css?v=${REV}`) && auth.includes(`js/beagu-levelup-celebration-v1.js?v=${REV}`));
  const i3 = js.indexOf('3: Object.freeze({'); const iEnsure = js.indexOf('function ensureStyle');
  const block3 = js.slice(i3, iEnsure);
  check('LEVEL_UNLOCKS 3 exists', i3 > 0 && iEnsure > i3);
  check('Lv.3 name 내게 맞는 배구지수 · theme neon', block3.includes("name: '내게 맞는 배구지수'") && block3.includes("theme: 'neon'"));
  for (const [icon, title] of [['✨', '네온 회원증 디자인 ‘네온 스매시’'], ['📜', '역대 주관식 정보'], ['🏅', 'Lv.2 혜택 모두']]) {
    check('Lv.3 perk ' + title, block3.includes(`icon: '${icon}', title: '${title}'`));
  }
  check('Lv.3 next 최고 레벨', block3.includes("nextLabel: '최고 레벨'") && block3.includes('Lv.3이 지금 열 수 있는 가장 높은 단계예요.'));
  check('Lv.3 perks mention 역대 주관식 정보 · 댓글 0', block3.includes('역대 주관식 정보') && !js.includes('댓글'));
  const block2 = js.slice(js.indexOf('2: Object.freeze({'), i3);
  check('Lv.2 next = 다음 단계 Lv.3 (400 EXP)', block2.includes("nextLabel: '다음 단계 · Lv.3'") && block2.includes('경험치 400을 모으면') && !js.includes('Lv.2가 지금 열 수 있는 가장 높은 단계'));
  check('css neon theme vars', /\.blv-card\[data-theme="neon"\] \{[^}]*--blv-hero-1: #0b0b26/s.test(css) && /\.blv-card\[data-theme="neon"\] \.blv-next \{[^}]*border-color: #c4b5fd/s.test(css));
  check('css gold theme kept', /\.blv-card\[data-theme="gold"\] \{[^}]*--blv-hero-1: #92400e/s.test(css));
}

// ── 3. levels.html 포인트 위젯 진행 막대 400 EXP(Lv.3) 기준 ───────────────────
{
  const levels = read('levels.html');
  const pw = read('js/beagu-points-widget-v1.js');
  const helper = read('tests/helpers/member-stage2-contract.cjs');
  // 2027-01-02 member-card·포인트 위젯 초대 링크 힌트(Lv.0부터 발급) 수정으로 위젯 키가 20270102-invitehint1로 올라갔다(헬퍼가 invitehint1 → label1 → polish1 → v202238p로 역순 복원).
  const key = 'js/beagu-points-widget-v1.js?v=20270102-invitehint1';
  check('levels points widget key 20270102-invitehint1 single', levels.includes(key + '"') && levels.split(key).length === 2);
  check('levels points widget old keys gone', !levels.includes('js/beagu-points-widget-v1.js?v=20261230-v202238p') && !levels.includes('js/beagu-points-widget-v1.js?v=' + REV));
  check('helper reverses points widget key', helper.includes(`js/beagu-points-widget-v1.js?v=${REV}"`) && helper.includes('js/beagu-points-widget-v1.js?v=20261230-v202238p"') && helper.includes('js/beagu-points-widget-v1.js?v=20270101-label1"'));
  check('levels progress aria-valuemax 400', levels.includes('id="beaguPointsProgressBar" class="beagu-points-progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="400"'));
  check('levels milestones 0/100/200/400', ['0 EXP · Lv.0', '100 EXP · Lv.1', '200 EXP · Lv.2', '400 EXP · Lv.3'].every((m) => levels.includes('<span>' + m + '</span>')));
  check('levels static hint Lv.3 400 EXP', levels.includes('경험치 400을 모으면 Lv.3(네온 회원증·역대 주관식 정보)이 열려요') && !levels.includes('댓글'));
  check('widget setPoints default 400', pw.includes('function setPoints(totalPoints, earnedPoints, maxPoints = 400)'));
  check('widget aria-valuetext Lv.3 기준 400 EXP', pw.includes('경험치(EXP) ${earned} (Lv.3 기준 400 EXP 중 ${pct}%)') && !pw.includes('Lv.2 기준 200 EXP'));
  check('widget guest fallback includes Lv.3=400', pw.includes('const fallback = level === 3 ? 400 : level === 2 ? 200 : level === 1 ? 100 : 0;'));
  check('widget guest hints Lv.3', pw.includes("hintEl.textContent = 'Lv.3(경험치 400 기준) 상태예요.") && pw.includes('경험치(EXP) 400을 모으면 Lv.3이 열려'));
  check('widget member effLevel >= 3 branch', pw.includes('if (effLevel >= 3) {') && pw.includes('if (effLevel === 2) {') && pw.includes('const remain = Math.max(0, 400 - earnedPoints);'));
  check('widget no 댓글 · no 5스테이지 주관식', !pw.replace("TWEET: '트윗 작성', REPLY: '댓글 작성', HEART: '하트', HEART_UNDO: '하트 취소',", '').includes('댓글') && !pw.includes('5스테이지 주관식') && pw.includes('6스테이지 주관식'));
}

// ── 4. 볼리 토스 순위표 — 겹침 없음(변경 없음) 규칙 유지 확인 ─────────────────
{
  const css = read('styles/beagu-bolly-toss-full-v1.css');
  const html = read('teacher-bolly-toss.html');
  check('toss rank grid 22px | 1fr | auto | auto · gap 6px', css.includes('grid-template-columns: 22px minmax(0, 1fr) auto auto;') && css.includes('column-gap: 6px;'));
  check('toss rank r-best/r-plays nowrap right aligned', css.includes('.btf-rank-row .r-best { font-weight: 900; font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap;') && css.includes('.btf-rank-row .r-plays { font-size: 11px; color: #9db6d6; text-align: right; white-space: nowrap;'));
  // v20270101 볼리 토스 명예의 전당·스킨 개편에서 풀세트 CSS/모듈 키만 20270101-gamefun1 로 올렸다(엔진 키 btfull1 유지).
  check('toss assets keys (btfull1 · 20270101-gamefun1 · 20270101-gameentry1)', (html.includes('js/beagu-bolly-toss-full-v1.js?v=20270101-gameentry1') && html.includes('styles/beagu-bolly-toss-full-v1.css?v=20270101-gameentry1')) && html.includes('js/beagu-bolly-toss-v1.js?v=20270101-gamefun1'));
}

console.log('PASS v20270101 dawn polish (' + passed + ' checks)');
