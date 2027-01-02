'use strict';
/*
 * v2.02.13 회원증 「현재 내 위치 · 레벨업 방법」 — 레벨 축(수직선) 카드 리뉴얼 계약 검증
 * (브라우저·네트워크 없음, 정적 + VM)
 *  · member-card.html #memberCardPosition: 긴 문단·불릿 대신 Lv.0→Lv.2 레벨 축(3눈금) + 「지금 여기」 마커
 *  · 각 눈금 핵심: Lv.0 기본 공개 · Lv.1 설문·코드 100 · Lv.2 초대 200
 *  · 접힌 details 기본값·버튼 3개·뒤집기 패널(배구공 변동사항) 유지
 *  · CSS: column-reverse(Lv.2가 위) · is-current/is-reached/지금 여기 표시 규칙
 *  · JS: paintLevelAxis(level) 현재 눈금 is-current+aria-current=step, 0~2 클램프, 한 줄 요약
 *  · 캐시 키 갱신(v20213), 옛 클래스(.beagu-mc-howto/.beagu-mc-hint) 제거
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const html = read('member-card.html');
const css = read('styles/beagu-member-card-v1.css');
const js = read('js/beagu-member-card-v1.js');

// ── 1. member-card.html 마크업 ───────────────────────────────────────────────
// v2.02.28o: 수직막대(현재 내 위치)는 접지 않고 항상 펼쳐 둔다(section + h2).
const panelMatch = html.match(/<section class="beagu-mc-panel beagu-mc-position" id="memberCardPosition"[\s\S]*?<\/section>/);
check('position panel exists', !!panelMatch);
const panel = panelMatch[0];

check('panel heading kept', panel.includes('<h2 id="memberCardInfoTitle">현재 내 위치 · 레벨업 방법</h2>'));
check('position panel always open (no details/summary toggle)', !html.includes('<details class="beagu-mc-panel beagu-mc-toggle" id="memberCardPosition"') && !panel.includes('<summary') && !/<section[^>]*id="memberCardPosition"[^>]*\bhidden\b/.test(html));
check('axis is an ordered list with label', /<ol class="beagu-mc-axis" id="memberCardLevelAxis" aria-label="레벨 축 \(Lv\.0에서 Lv\.3까지\)">/.test(panel));

// v2.02.31a: 눈금 4개 — DOM 순서 Lv.0 → Lv.1 → Lv.2 → Lv.3(경험치 400 EXP)
const stopRe = /<li class="beagu-mc-axis-stop" data-level="([0123])">([\s\S]*?)<\/li>/g;
const stops = [...panel.matchAll(stopRe)].map((m) => ({ level: Number(m[1]), body: m[2] }));
check('four axis stops in DOM order 0,1,2,3', stops.length === 4 && stops.map((s) => s.level).join(',') === '0,1,2,3');
check('each stop has dot + body + here marker', stops.every((s) => s.body.includes('<span class="beagu-mc-axis-dot" aria-hidden="true"></span>') && s.body.includes('<div class="beagu-mc-axis-body">') && s.body.includes('<span class="beagu-mc-axis-here">지금 여기</span>')));
check('lv badges', stops.map((s) => (s.body.match(/<span class="beagu-mc-axis-lv">([^<]+)<\/span>/) || [])[1]).join('|') === 'Lv.0|Lv.1|Lv.2|Lv.3');
check('level keys: 기본 공개 · 설문·적립코드 100 EXP · 설문·초대 200 EXP · 네온·역대 주관식 400 EXP', stops.map((s) => (s.body.match(/<span class="beagu-mc-axis-key">([^<]+)<\/span>/) || [])[1]).join('|') === '기본 공개|설문·적립코드 100 EXP|설문·초대 200 EXP|네온·역대 주관식 400 EXP');
check('level descriptions', stops[0].body.includes('회원번호가 든 회원증 보유 · 학교 검색·기본 정보 · 구독·내 대화 저장 등 개인화'));
check('level 1 description', stops[1].body.includes('1스테이지 설문 완료 · 경험치 100 EXP'));
check('level 2 description', stops[2].body.includes('설문 2~6스테이지 또는 동료 초대 1명(+100 EXP) · 경험치 200 EXP'));
check('level 2 description no longer says Lv.3 준비 중', !stops[2].body.includes('준비 중') && !stops[2].body.includes('최고 단계'));
check('level 3 description: 네온 스매시 · 역대 주관식 정보 (댓글 기능 삭제)', stops[3].body.includes('경험치 400 EXP') && stops[3].body.includes('네온 회원증 디자인(네온 스매시)') && stops[3].body.includes('역대 주관식 정보') && !stops[3].body.includes('댓글'));
check('here marker appears exactly 4 times (hidden unless current)', (panel.match(/beagu-mc-axis-here">지금 여기/g) || []).length === 4);

check('hint is one-line axis-now', panel.includes('<p class="beagu-mc-axis-now" id="memberCardHint">'));
// v2.02.30a #1935: 회원증 카드 아래 설명 텍스트(#memberCardBallsNote) 삭제 — 축 안내(axis-note)는 유지.
check('note line explains 보유/경험치 distinction', panel.includes('레벨은 ✨ 경험치(EXP)로만 정해지고, 스토어에서는 🏐 보유 배구공만 차감돼요.'));
check('member-card EXP explanation text removed (#1935)', !html.includes('memberCardBallsNote') && !html.includes('경험치(EXP)는 레벨을 정하는 기준이라 스토어에서 사용해도 줄지 않고, 🏐 보유 배구공은 스토어에서 쓸 수 있는 잔액이에요. 경험치는') && !css.includes('.beagu-mc-balls-note'));
check('balls row shows 보유 + 누적 side by side', html.includes('id="memberCardBalls"') && html.includes('id="memberCardEarned"'));
check('gate copy present in panel', panel.includes('설문 1스테이지를 마치거나 적립코드를 등록해야'));
check('game 1,000-point copy present (terms)', html.includes('1,000점당'));
check('js gate helper + earned(EXP) display', js.includes('LEVEL_GATE_REASONS') && js.includes('levelGateOpen') && js.includes("earnedEl.textContent = fmt(earned) + ' EXP'"));
for (const old of ['beagu-mc-howto', 'memberCardLevelHowto', 'beagu-mc-hint', '경제 원칙', 'Lv.1 이상은 상한 없이 무제한 누적', 'Lv.0에서는 설문·적립코드 외의 적립은 99개까지예요']) {
  check('panel no longer has: ' + old, !panel.includes(old));
}
check('no legacy howto/hint classes anywhere in page', !/beagu-mc-howto(?!-foot)|memberCardLevelHowto|beagu-mc-hint/.test(html));

// 유지: 버튼 3개 · 뒤집기 패널 · 자동 발급 · 생성기
check('panel buttons kept', panel.includes('id="memberCardChallengeLink"') && panel.includes('href="participate.html"') && panel.includes('href="levels.html"'));
check('ledger toggle kept', html.includes('<details class="beagu-mc-panel beagu-mc-toggle beagu-mc-ledger-details" id="memberCardLedgerDetails">') && html.includes('<summary>배구공 변동사항 (적립·사용 내역) 보기</summary>'));
check('position panel is in member toggles group', html.indexOf('id="memberCardToggles"') < html.indexOf('id="memberCardPosition"') && html.indexOf('id="memberCardPosition"') < html.indexOf('id="memberCardSharedToggles"'));
check('member number auto-issue toggle/button kept', html.includes('id="memberNumberIssueBtn"') && html.includes('id="issueLv0Btn"') && html.includes('id="memberCardGuest"'));
check('toggles unchanged count (6 member toggles)', (html.match(/class="beagu-mc-panel beagu-mc-toggle(?: |")/g) || []).length >= 6);

// 캐시 키
check('css cache key 20270103-kakao1 (카톡 나에게 저장 버튼)', html.includes('styles/beagu-member-card-v1.css?v=20270103-kakao1'));
check('js cache key 20270103-kakao1 (label1 → 20270103-kakao1)', html.includes('js/beagu-member-card-v1.js?v=20270103-kakao1'));
check('css key not on store.html contract', read('store.html').includes('styles/beagu-member-card-v1.css?v='));

// ── 2. CSS ──────────────────────────────────────────────────────────────────
check('css axis uses column-reverse (Lv.2 on top, DOM stays 0→2)', /\.beagu-mc-axis \{[^}]*flex-direction: column-reverse/.test(css));
check('css axis line', css.includes('.beagu-mc-axis::before {'));
check('css reached dot filled', css.includes('.beagu-mc-axis-stop.is-reached .beagu-mc-axis-dot {'));
check('css current row highlight', css.includes('.beagu-mc-axis-stop.is-current { background: #eef4ff; }'));
check('css here hidden by default', /\.beagu-mc-axis-here \{ display: none;/.test(css));
check('css here shown only on current', css.includes('.beagu-mc-axis-stop.is-current .beagu-mc-axis-here { display: inline-flex; }'));
check('css current badge solid', css.includes('.beagu-mc-axis-stop.is-current .beagu-mc-axis-lv { background: #1d4ed8; color: #fff; }'));
check('css unreached dimmed', css.includes('.beagu-mc-axis-stop:not(.is-reached) .beagu-mc-axis-key { color: #7a8aa1; }') && css.includes('.beagu-mc-axis-stop:not(.is-reached) .beagu-mc-axis-lv { background: #f1f5fb; color: #6b7c94; }'));
check('css axis-now style', /\.beagu-mc-axis-now \{[^}]*font-weight: 800/.test(css));
check('css legacy howto/hint removed', !/\.beagu-mc-howto(?!-foot)|\.beagu-mc-hint\b/.test(css));
check('css benefits footnote kept', css.includes('.beagu-mc-howto-foot {'));
check('css keeps reduced motion safety (no new animation)', !/\.beagu-mc-axis[^{]*\{[^}]*animation/.test(css));

// ── 3. JS 정적 계약 ──────────────────────────────────────────────────────────
check('js finds axis element', js.includes("const levelAxisEl = byId('memberCardLevelAxis');"));
check('js has paintLevelAxis', js.includes('function paintLevelAxis(level) {'));
check('js calls paintLevelAxis in render', js.includes('paintLevelAxis(level);'));
check('js toggles is-reached / is-current', js.includes("stop.classList.toggle('is-reached', stopLevel <= current);") && js.includes("stop.classList.toggle('is-current', isCurrent);"));
check('js sets aria-current=step only on current', js.includes("if (isCurrent) stop.setAttribute('aria-current', 'step');") && js.includes('else stop.removeAttribute(\'aria-current\');'));
check('js clamps level 0..3', js.includes('Math.max(0, Math.min(3, Number(level) || 0))'));
check('js writes data-current-level', js.includes('levelAxisEl.dataset.currentLevel = String(current);'));
check('js hint short format', js.includes("hintEl.textContent = '지금 Lv.' + lv + ' · 경험치(EXP) ' + fmt(earned) + ' · ' + nextNote;"));
check('js hint next-level thresholds 100/200/400', js.includes('nextThreshold - earned') && js.includes('lv === 0 ? 100 : lv === 1 ? 200 : 400') && js.includes("'Lv.' + (lv + 1) + '까지 '"));
check('js hint top level text', js.includes("'최고 레벨(Lv.3)이에요 · 네온 회원증 디자인과 역대 주관식 정보가 열려 있어요.'") && !js.replace("TWEET: '트윗 작성', REPLY: '댓글 작성', HEART: '하트', HEART_UNDO: '하트 취소',", '').includes('댓글'));
check('js no longer says Lv.3 준비 중', !js.includes('준비 중이에요') && !js.includes('Lv.3(400 EXP)은 준비 중'));
check('js old long hint copy removed', !js.includes('현재 Lv.2예요') && !js.includes('현재 Lv.1이에요') && !js.includes('현재 Lv.0이에요') && !js.includes('경제 원칙') && !js.includes('const economy ='));
check('js null-safe when axis missing', /function paintLevelAxis\(level\) \{\s*\n\s*if \(!levelAxisEl\) return;/.test(js));
check('js hint null-safe', js.includes('if (hintEl) {'));
check('js uses no innerHTML for axis', !js.includes('levelAxisEl.innerHTML'));

// ── 4. VM: paintLevelAxis 동작 ───────────────────────────────────────────────
const fnMatch = js.match(/function paintLevelAxis\(level\) \{([\s\S]*?)\n  \}\n/);
check('paintLevelAxis source extractable', !!fnMatch);
const makeStop = (level) => {
  const classes = new Set();
  const attrs = {};
  return {
    dataset: { level: String(level) },
    attrs,
    classList: { toggle: (name, on) => { if (on) classes.add(name); else classes.delete(name); }, contains: (name) => classes.has(name) },
    setAttribute: (k, v) => { attrs[k] = v; },
    removeAttribute: (k) => { delete attrs[k]; },
  };
};
const makeAxis = () => {
  const stops = [makeStop(0), makeStop(1), makeStop(2), makeStop(3)];
  return { dataset: {}, stops, querySelectorAll: (sel) => (sel === '.beagu-mc-axis-stop' ? stops : []) };
};
const makePaint = (axisEl) => {
  const factory = new Function('levelAxisEl', 'return function paintLevelAxis(level) {' + fnMatch[1] + '\n};');
  return factory(axisEl);
};
for (const lv of [0, 1, 2, 3]) {
  const axis = makeAxis();
  makePaint(axis)(lv);
  const cur = axis.stops.map((s) => s.classList.contains('is-current'));
  const reached = axis.stops.map((s) => s.classList.contains('is-reached'));
  const aria = axis.stops.map((s) => s.attrs['aria-current'] || null);
  check('vm Lv.' + lv + ' current', cur.join(',') === [0, 1, 2, 3].map((n) => n === lv).join(','));
  check('vm Lv.' + lv + ' reached', reached.join(',') === [0, 1, 2, 3].map((n) => n <= lv).join(','));
  check('vm Lv.' + lv + ' aria-current=step once', aria.filter((x) => x === 'step').length === 1 && aria[lv] === 'step');
  check('vm Lv.' + lv + ' data-current-level', axis.dataset.currentLevel === String(lv));
}
{
  const axis = makeAxis();
  makePaint(axis)(5);
  check('vm level>3 clamps to Lv.3', axis.dataset.currentLevel === '3' && axis.stops[3].classList.contains('is-current'));
  const axis2 = makeAxis();
  makePaint(axis2)('x');
  check('vm NaN clamps to Lv.0', axis2.dataset.currentLevel === '0' && axis2.stops[0].classList.contains('is-current'));
  const axis3 = makeAxis();
  makePaint(axis3)(2);
  makePaint(axis3)(0);
  check('vm re-render clears old current', axis3.stops[2].classList.contains('is-current') === false && axis3.stops[0].classList.contains('is-current') === true && !axis3.stops[2].attrs['aria-current']);
  check('vm null axis is safe', (() => { try { makePaint(null)(1); return true; } catch (_) { return false; } })());
}

console.log('PASS member-level-axis-v202213 ' + passed + ' checks');
