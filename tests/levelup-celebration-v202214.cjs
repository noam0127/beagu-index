'use strict';
/*
 * v2.02.14 레벨업 축하 창 리뉴얼 — 계약 검증 (정적, 브라우저·네트워크 없음)
 *  · JS: 레벨별 「지금부터 할 수 있는 것」 LEVEL_UNLOCKS(Lv.1 4개 · Lv.2 5개)와 축하 문구
 *  · JS: 축하 모드(v2.02.28i #109 — 버튼은 하단 「회원증 확인」 하나만, 닫기는 ✕·Esc·배경) / 안내 모드(회원증 확인 + 닫기) 유지
 *  · 마운트 마크업: 배지·축하 헤더(hero)·혜택 목록·다음 단계·배구공/회원번호·버튼·닫기 X·컨페티
 *  · CSS: 레벨 테마(blue/gold)·모바일(≤480px) 압축·넘침 대비 오버레이 스크롤·prefers-reduced-motion
 *  · 캐시 키: 축하 CSS/JS ?v=20270101-polish1 (survey·member-card·levels·challenge·참여 인증 로더)
 *  · 2027-01-01 Lv.3 현행화: LEVEL_UNLOCKS 3(내게 맞는 배구지수 · neon) · Lv.2 다음 단계 Lv.3 · 댓글 없음
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Script } = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const js = read('js/beagu-levelup-celebration-v1.js');
const css = read('styles/beagu-levelup-celebration-v1.css');

// ── 0. 구문 ─────────────────────────────────────────────────────────────────
assert.doesNotThrow(() => new Script(js, { filename: 'beagu-levelup-celebration-v1.js' }));
check('js parses', true);

// ── 1. 캐시 키 ──────────────────────────────────────────────────────────────
// 2027-01-01 새벽 마무리 — Lv.3 현행화와 함께 캐시 키를 20270101-polish1로 올렸다.
const REV = '20270101-polish1';
check('STYLE_HREF cache key', js.includes(`styles/beagu-levelup-celebration-v1.css?v=${REV}`));
check('js no old celebration key', !js.includes('20261224-v20159'));
for (const page of ['participate.html', 'member-card.html', 'levels.html']) {
  const html = read(page);
  check(page + ' loads celebration css ' + REV, html.includes(`styles/beagu-levelup-celebration-v1.css?v=${REV}`));
  check(page + ' loads celebration js ' + REV, html.includes(`js/beagu-levelup-celebration-v1.js?v=${REV}`));
  check(page + ' has no old celebration key', !html.includes('beagu-levelup-celebration-v1.css?v=20261224-v20159') && !html.includes('beagu-levelup-celebration-v1.js?v=20261224-v20159'));
}
check('challenge.html loads celebration js ' + REV, read('challenge.html').includes(`js/beagu-levelup-celebration-v1.js?v=${REV}`));
const auth = read('js/beagu-participation-auth-v2.js');
check('auth dynamic loader css ' + REV, auth.includes(`styles/beagu-levelup-celebration-v1.css?v=${REV}`));
check('auth dynamic loader js ' + REV, auth.includes(`js/beagu-levelup-celebration-v1.js?v=${REV}`));
check('auth does not mention overlay id literal (retired-auth contract)', !auth.includes('beaguLevelUpOverlay'));

// ── 2. 레벨별 내용 ──────────────────────────────────────────────────────────
check('LEVEL_UNLOCKS 1 name 깊이 보기', js.includes("name: '깊이 보기'"));
check('LEVEL_UNLOCKS 2 name 함께 넓히기', js.includes("name: '함께 넓히기'"));
const lv1Perks = [
  ['📍', '우리 지역 설문 결과'],
  ['🏫', '개별 학교 문항별 조사값 · 역대 자료'],
  ['📊', '2026 분야별 지수 8종 · 학교별 분석보고서'],
  ['💬', '볼리 AI 하루 15회'],
];
const lv2Perks = [
  ['📈', '2026 승인 상세자료 · 확장 지표'],
  ['🧭', '학교 MBTI ‘우리 학교 유형’'],
  ['👍', '참여율 · 좋아요'],
  ['🤖', 'AI 상담'],
  ['💬', '볼리 AI 하루 40회'],
];
for (const [icon, title] of [...lv1Perks, ...lv2Perks]) {
  check('perk present: ' + title, js.includes(`icon: '${icon}', title: '${title}'`));
}
const block1 = js.slice(js.indexOf('1: Object.freeze({'), js.indexOf('2: Object.freeze({'));
const block2 = js.slice(js.indexOf('2: Object.freeze({'), js.indexOf('3: Object.freeze({'));
const block3 = js.slice(js.indexOf('3: Object.freeze({'), js.indexOf('function ensureStyle'));
const perkTitles = (block) => [...block.matchAll(/title: '([^']+)'/g)].map((m) => m[1]);
check('Lv.1 perk order = 4 titles', perkTitles(block1).join('|') === lv1Perks.map((p) => p[1]).join('|'));
check('Lv.2 perk order = 5 titles', perkTitles(block2).join('|') === lv2Perks.map((p) => p[1]).join('|'));
check('Lv.3 내게 맞는 배구지수 · neon 테마', js.includes("name: '내게 맞는 배구지수'") && block3.includes("theme: 'neon'"));
const lv3Perks = [
  ['✨', '네온 회원증 디자인 ‘네온 스매시’'],
  ['📜', '역대 주관식 정보'],
  ['🏅', 'Lv.2 혜택 모두'],
];
for (const [icon, title] of lv3Perks) {
  check('Lv.3 perk present: ' + title, js.includes(`icon: '${icon}', title: '${title}'`));
}
check('Lv.3 perk order = 3 titles', perkTitles(block3).join('|') === lv3Perks.map((p) => p[1]).join('|'));
check('Lv.3 next = 최고 레벨 · 댓글 문구 0건', block3.includes("nextLabel: '최고 레벨'") && block3.includes("nextText: 'Lv.3이 지금 열 수 있는 가장 높은 단계예요. 함께해 주셔서 고마워요.'") && !js.includes('댓글'));
check('Lv.2 next step = Lv.3 (400 EXP)', block2.includes("nextLabel: '다음 단계 · Lv.3'") && block2.includes('경험치 400을 모으면') && !js.includes('Lv.2가 지금 열 수 있는 가장 높은 단계'));
check('Lv.1 next step mentions invite / 200 balls', block1.includes('동료 1명을 초대하거나 설문을 완주해 배구공 200개를 모으면'));
check('Lv.1 theme blue', block1.includes("theme: 'blue'"));
check('Lv.2 theme gold', block2.includes("theme: 'gold'"));
check('#109 levelup CTA fields removed', !block1.includes('ctaHref') && !block1.includes('ctaLabel') && !block2.includes('ctaHref') && !block2.includes('ctaLabel'));
check('unlock title 지금부터 할 수 있는 것', js.includes("unlockTitle: '지금부터 할 수 있는 것'"));
check('Lv.1 볼리 한도 5→15', js.includes('하루 질문 한도가 5회에서 15회로 늘어요.'));
check('Lv.2 참여율 desc 학교별 참여율 (0904 오타 수정)', block2.includes("desc: '학교별 참여율을 보고, 좋아요를 누를 수 있어요.'") && !js.includes('0904 참여율을 보고'));
check('Lv.2 볼리한도 15→40', js.includes('하루 질문 한도가 15회에서 40회로 늘어요.'));

// ── 3. 축하/안내 동작 계약 ──────────────────────────────────────────────────
check('celebrate title uses level name', js.includes('`축하합니다! Lv.${to} ${info.name} 달성 🎉`'));
check('celebrate generic fallback title kept', js.includes('`축하합니다! Lv.${to} 달성 🎉`'));
check('celebrate message new', js.includes('`Lv.${from}에서 Lv.${to}로 올라갔어요. 이제 아래 것들을 바로 할 수 있어요.`'));
check('celebrate passes mode levelup', js.includes("mode: 'levelup'"));
check('notice passes mode notice', js.includes("mode: 'notice'"));
check('notice keeps tone/title/message/total/personalCode', js.includes("tone: detail.tone || 'notice'") && js.includes("title: detail.title || '안내'") && js.includes('total: detail.total ?? null'));
check('overlay id kept', js.includes("overlay.id = 'beaguLevelUpOverlay'"));
check('dialog aria kept', js.includes("overlay.setAttribute('role', 'dialog')") && js.includes("overlay.setAttribute('aria-modal', 'true')") && js.includes("overlay.setAttribute('aria-labelledby', 'beaguLevelUpTitle')") && js.includes("overlay.setAttribute('aria-describedby', 'beaguLevelUpMessage')"));
check('title/message ids kept', js.includes('id="beaguLevelUpTitle"') && js.includes('id="beaguLevelUpMessage"'));
check('member card link id kept', js.includes('id="beaguLevelUpMemberCardLink"') && js.includes('href="${MEMBER_CARD_URL}"'));
check('close button id kept', js.includes('id="beaguLevelUpClose"') && js.includes('>닫기</button>'));
check('close X button present', js.includes('id="beaguLevelUpCloseX"') && js.includes('aria-label="닫기"'));
check('#109 levelup actions = 회원증 확인 only', js.includes('id="beaguLevelUpMemberCardLink" href="${MEMBER_CARD_URL}">회원증 확인</a>') && !js.includes('id="beaguLevelUpGo"'));
{
  const levelupActions = js.slice(js.indexOf('const actions = levelUp && info'), js.indexOf(': `<div class="blv-actions">'));
  check('#109 levelup branch has no other buttons', levelupActions.includes('beaguLevelUpMemberCardLink') && !levelupActions.includes('blv-secondary') && !levelupActions.includes('blv-close') && !levelupActions.includes('blv-row'));
  check('#109 notice branch keeps 닫기', js.slice(js.indexOf(': `<div class="blv-actions">')).includes('id="beaguLevelUpClose"'));
}
check('badge + hero markup', js.includes('class="blv-hero"') && js.includes('class="blv-badge"') && js.includes('class="blv-badge-lv"'));
check('unlock section labelled', js.includes('aria-labelledby="beaguLevelUpUnlockTitle"') && js.includes('class="blv-perks"'));
check('next + meta markup', js.includes('class="blv-next"') && js.includes('class="blv-meta"') && js.includes('class="blv-balls"') && js.includes('class="blv-code"'));
check('confetti only in levelup', js.includes("const confetti = levelUp"));
check('esc() used on user-ish copy', js.includes('${esc(title)}') && js.includes('${esc(p.title)}') && js.includes('${esc(info.nextText)}'));
check('focus trap queries links/buttons', js.includes("overlay.querySelectorAll('a[href], button:not([disabled])')"));
check('focus lands on primary', js.includes('(primary || closeBtn || closeX)?.focus({ preventScroll: true })'));
check('escape closes', js.includes("event.key === 'Escape'") && js.includes('closeOverlay(overlay, restoreFocus)'));
check('backdrop click closes', js.includes('if (event.target === overlay) closeOverlay(overlay, restoreFocus)'));
check('global events kept', js.includes("window.addEventListener('beagu:level-up'") && js.includes("window.addEventListener('beagu:level-up-notice'"));
check('LEVEL_UNLOCKS exposed on BeaguLevelUp', js.includes('window.BeaguLevelUp = Object.freeze({') && js.includes('LEVEL_UNLOCKS,'));
check('no innerHTML of raw title/message', !js.includes('${title}') && !js.includes('${message}'));

// ── 4. CSS ──────────────────────────────────────────────────────────────────
check('css card variables', css.includes('--blv-hero-1: #1e3a8a') && css.includes('--blv-hero-2: #1d4ed8') && css.includes('--blv-hero-3: #3b82f6'));
check('css gold theme vars', /\.blv-card\[data-theme="gold"\] \{[^}]*--blv-hero-1: #92400e/s.test(css));
check('css neon theme vars (Lv.3)', /\.blv-card\[data-theme="neon"\] \{[^}]*--blv-hero-1: #0b0b26/s.test(css) && /\.blv-card\[data-theme="neon"\] \.blv-next \{[^}]*border-color: #c4b5fd/s.test(css));
check('css hero gradient', css.includes('linear-gradient(155deg, var(--blv-hero-1) 0%, var(--blv-hero-2) 55%, var(--blv-hero-3) 100%)'));
check('css notice hero light', css.includes('.blv-card[data-mode="notice"] .blv-hero {'));
check('css badge styles', css.includes('.blv-badge {') && css.includes('.blv-badge-lv {'));
check('css perk list styles', css.includes('.blv-perks {') && css.includes('.blv-perk {') && css.includes('.blv-perk-title {') && css.includes('.blv-perk-desc {'));
check('css next step styles', css.includes('.blv-next {') && css.includes('.blv-next strong {'));
check('css meta chips', css.includes('.blv-meta {') && css.includes('.blv-balls, .blv-code {'));
check('css buttons', css.includes('.blv-primary {') && css.includes('.blv-secondary {') && css.includes('.blv-close {') && css.includes('.blv-x {'));
check('css row grid', css.includes('.blv-row { display: grid; grid-template-columns: 1fr auto;'));
check('css overlay scrollable near viewport', css.includes('overflow-y: auto; overscroll-behavior: contain;') && css.includes('width: min(460px, 100%); margin: auto;'));
check('css confetti above hero', /\.blv-confetti \{[^}]*z-index: 1;/s.test(css));
check('css mobile compression ≤480px', css.includes('@media (max-width: 480px)'));
check('css narrow 380 single column buttons', css.includes('@media (max-width: 380px)') && css.includes('.blv-row { grid-template-columns: 1fr; }'));
check('css reduced motion safety', css.includes('@media (prefers-reduced-motion: reduce)') && css.includes('.blv-confetti { display: none; }'));
check('css word-break keep-all for Korean copy', css.includes('.blv-title {') && /\.blv-title \{[^}]*word-break: keep-all/s.test(css) && /\.blv-perk-title \{[^}]*word-break: keep-all/s.test(css));
check('css old gold-on-tone rule removed', !css.includes('.blv-card[data-level="2"]'));

// ── 5. VM: 레벨 판정 ────────────────────────────────────────────────────────
{
  // celebrate()의 to 보정(비숫자 → 1)과 LEVEL_UNLOCKS 조회를 파일에서 확인
  check('celebrate to clamp', js.includes("const to = Number.isFinite(toRaw) && toRaw > 0 ? toRaw : 1;"));
  check('celebrate from default', js.includes('Math.max(0, to - 1)'));
  check('celebrate info lookup', js.includes('const info = LEVEL_UNLOCKS[to] || null;'));
}

console.log(`PASS: levelup-celebration v202214 (${passed} checks)`);
