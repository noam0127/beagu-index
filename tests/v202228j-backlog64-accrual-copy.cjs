'use strict';
/*
 * v2.02.28j 로컬 배치 9차 — 백로그 64번: 적립코드 문구 통일 계약 검증
 * (브라우저·네트워크 없음, 정적 + 정책 모의 계산)
 *
 * 실제 운영 정책 beagu_coupon_redeem_v1 (work/v20159/redeem_new2.sql · work/patch_coupon_redeem.sql):
 *   - COUPON_LV1 원장이 이미 있으면 outcome=already_coupon, 추가 적립 0
 *   - 아니면 누적 획득(point_earned_v1) >= lv1_threshold(100) 이면 outcome=already_lv1, 추가 적립 0
 *   - 그 미만이면 needed = 100 - 누적 획득 만큼 award → 누적 획득이 100이 된다(부족분만)
 *   - 레벨은 누적 획득 기준이고, 스토어에서 써서 잔액(total_points)이 줄어도 적립 기준·레벨은 변하지 않으며
 *     이미 사용한 적립코드는 다시 채워지지 않는다.
 *
 * 확인 범위:
 *   1. faq.html Q6 본문 + FAQPage JSON-LD Q6가 같은 정책 문구(POLICY)를 담고, 고정 100개처럼 읽히는 옛 문장이 없다.
 *   2. member-card.html (비회원 1단계 · 적립코드 등록 패널 · 적립코드 안내 주석 · 용어 안내)가 같은 정책 문구를 쓴다.
 *      100개면 Lv.1·200개면 Lv.2 같은 목표/상한 표기와 199·227(현행 214·242행)의 유효 문구는 유지한다.
 *   3. levels.html 용어 안내·포인트 규칙도 같은 정책 문구로 맞춘다.
 *   4. agents/faq.json·agents/levels.json (공개 에이전트 안내)도 같은 문구로 재생성됐다.
 *   5. 정책 모의 계산: 0→100 · 60→40 · 100→0 · 사용 후 잔액 60 재등록 0 · 스토어 사용 후 잔액 40 재등록 0.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { Script } = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const POLICY = '적립코드는 회원당 한 번만 사용할 수 있어요. 누적 획득 배구공이 200개 미만이면 Lv.2 기준 200개까지 부족한 만큼만 적립돼요. 예를 들어 누적 60개라면 140개를 받아요. 이미 누적 200개 이상이거나 적립코드를 사용했다면 추가 적립은 없어요. 스토어에서 사용해 잔액이 줄어도 다시 채워지지 않아요.';
const POLICY_SENTENCES = [
  '적립코드는 회원당 한 번만 사용할 수 있어요.',
  '누적 획득 배구공이 200개 미만이면 Lv.2 기준 200개까지 부족한 만큼만 적립돼요.',
  '예를 들어 누적 60개라면 140개를 받아요.',
  '이미 누적 200개 이상이거나 적립코드를 사용했다면 추가 적립은 없어요.',
  '스토어에서 사용해 잔액이 줄어도 다시 채워지지 않아요.',
];
const RENAME = '기존에 구글 폼 설문에 응하면 받을 수 있었던 공용참여코드는 이제 적립코드로 바뀌었어요.';
const OLD_FIXED_100 = [
  '레벨 1 기준인 배구공 100개가 적립',
  '공용참여코드를 입력하시면',
  '최대 배구공 100개(Lv.1)까지 받을 수 있어요',
  '최대 100개(Lv.1)까지 받을 수 있어요',
  '최대 100개(Lv.1)이고, 회원당 1회이며 이미 Lv.1 이상이면 중복 적립되지 않습니다',
  '배구공 100개가 적립돼요',
  '이미 Lv.1(배구공 100개) 이상이면 중복 적립되지 않아요',
  '이미 Lv.1 이상은 중복 없음',
];

function decode(s) {
  return s
    .replace(/&nbsp;/g, ' ').replace(/&middot;/g, '·').replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
}
function textOf(html) {
  const s = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<\/(?:p|li|h[1-6]|summary|div|details|section|figcaption|article)>/gi, ' ')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '');
  return decode(s).replace(/\s+/g, ' ').trim();
}

const faq = read('faq.html');
const member = read('member-card.html');
const levels = read('levels.html');

// ── 1. faq.html Q6 본문 ─────────────────────────────────────────────────────
{
  const start = faq.indexOf('<h2 id="6-회원증과-회원번호는-무엇인가요"');
  const end = faq.indexOf('<h2 id="7-레벨은-어떻게-올리나요"');
  check('faq Q6 section exists', start > 0 && end > start);
  const q6Html = faq.slice(start, end);
  const q6Text = textOf(q6Html);
  check('faq Q6 body has the unified policy paragraph verbatim', q6Html.includes('<p>' + POLICY + '</p>'));
  for (const s of POLICY_SENTENCES) check('faq Q6 body sentence: ' + s.slice(0, 18), q6Text.includes(s));
  check('faq Q6 example 60→140 visible', q6Text.includes('예를 들어 누적 60개라면 140개를 받아요.'));
  check('faq Q6 rename sentence kept', q6Text.includes(RENAME));
  check('faq Q6 old common code still points to member-card coupon panel', q6Text.includes('기존 공용참여코드도 나의 페이지 › 회원증의 「적립코드 등록」에서 입력할 수 있어요.'));
  for (const old of OLD_FIXED_100) check('faq Q6 old fixed-100 copy gone: ' + old.slice(0, 18), !q6Text.includes(old));
  check('faq Q6 level threshold sentence kept', q6Text.includes('배구공 100개면 Lv.1, 200개면 Lv.2가 열려요.'));
  check('faq Q6 valid accrual/level sentence kept', q6Text.includes('레벨업 시 배구공은 소진되지 않으며') && q6Text.includes('레벨은 누적 획득 배구공으로 정해지고') && q6Text.includes('Lv.0 회원은 설문·적립코드 외의 적립은 99개까지예요.'));
  check('faq Q6 name rename map kept', q6Text.includes('기존 개인참여코드=회원번호, 포인트=배구공, 공통참여코드=적립코드이며'));
}

// ── 2. faq.html FAQPage JSON-LD Q6 (검색·AI용 구조화 FAQ) ────────────────────
{
  const scripts = [...faq.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  let faqLd = null;
  for (const raw of scripts) {
    const parsed = JSON.parse(raw);
    if (parsed['@type'] === 'FAQPage') faqLd = parsed;
  }
  check('FAQPage JSON-LD exists and parses', !!faqLd && Array.isArray(faqLd.mainEntity));
  check('FAQPage keeps 14 questions', faqLd.mainEntity.length === 14);
  const q6 = faqLd.mainEntity.find((q) => q.name === '회원증과 회원번호는 무엇인가요?');
  check('FAQPage Q6 exists', !!q6);
  const answer = q6.acceptedAnswer.text;
  check('FAQPage Q6 answer has the unified policy paragraph verbatim', answer.split('\n\n').includes(POLICY));
  for (const s of POLICY_SENTENCES) check('FAQPage Q6 sentence: ' + s.slice(0, 18), answer.includes(s));
  check('FAQPage Q6 rename sentence matches body', answer.includes(RENAME));
  check('FAQPage Q6 common code register sentence matches body', answer.includes('기존 공용참여코드도 나의 페이지 › 회원증의 「적립코드 등록」에서 입력할 수 있어요.'));
  for (const old of OLD_FIXED_100) check('FAQPage Q6 old fixed-100 copy gone: ' + old.slice(0, 18), !answer.includes(old));
  check('FAQPage Q6 valid accrual/level sentence kept', answer.includes('레벨업 시 배구공은 소진되지 않으며') && answer.includes('레벨은 누적 획득 배구공으로 정해지고') && answer.includes('Lv.0 회원은 설문·적립코드 외의 적립은 99개까지예요.'));
  // 본문 Q6 문단과 구조화 FAQ 문단이 같은 말인지(태그만 다른지) 직접 대조
  const bodyStart = faq.indexOf('<h2 id="6-회원증과-회원번호는-무엇인가요"');
  const bodyEnd = faq.indexOf('<h2 id="7-레벨은-어떻게-올리나요"');
  const bodyParagraphs = faq.slice(bodyStart, bodyEnd).match(/<p>([\s\S]*?)<\/p>/g).map((p) => textOf(p));
  const couponPara = bodyParagraphs.find((p) => p.startsWith('적립코드는 회원당'));
  const renamePara = bodyParagraphs.find((p) => p.startsWith('기존에 구글 폼 설문에'));
  check('body policy paragraph == FAQPage policy paragraph', couponPara === POLICY);
  check('body rename paragraph == FAQPage rename paragraph', answer.split('\n\n').includes(renamePara));
  check('FAQPage Q6 answer has no HTML tags', !/<[a-z/]/i.test(answer));
  check('FAQPage Q6 answer keeps screenshot captions', answer.includes('!회원번호 입력창이 놓인 자리.') && answer.includes('회원번호 입력창을 확인하세요.'));
}

// ── 3. member-card.html ────────────────────────────────────────────────────
{
  const guestStart = member.indexOf('<section class="beagu-mc-guest" id="memberCardGuest"');
  const guestEnd = member.indexOf('<div id="memberCardApp"');
  const guest = member.slice(guestStart, guestEnd);
  check('guest box exists', guestStart > 0 && guestEnd > guestStart);
  check('guest step 2 keeps coupon instruction', guest.includes('「적립코드 등록」에 입력해 주세요'));
  check('guest step 1 no longer promises a flat 100 balls', !guest.includes('배구공 100개가 적립돼요'));
  check('guest step 1 says auto-issued member number', guest.includes('회원번호가 자동으로 발급되고'));
  check('guest step 1 uses shortfall policy', guest.includes('누적 획득 배구공이 200개 미만이면 Lv.2 기준 200개까지 부족한 만큼만 적립돼요'));
  check('guest step 1 says once per member', guest.includes('적립코드는 회원당 한 번만 사용할 수 있어요'));

  const panelStart = member.indexOf('<details class="beagu-mc-panel beagu-mc-toggle" id="couponPanel"');
  const panelEnd = member.indexOf('</details>', panelStart);
  const panel = member.slice(panelStart, panelEnd);
  check('couponPanel exists', panelStart > 0 && panelEnd > panelStart);
  check('coupon panel has the unified policy paragraph verbatim', panel.includes('<p class="beagu-mc-sub">' + '기존에 구글 폼 설문에 응하면 받을 수 있었던 <strong>공용참여코드</strong>는 이제 <strong>적립코드</strong>로 바뀌었어요. ' + POLICY + '</p>'));
  for (const old of OLD_FIXED_100) check('coupon panel old fixed-100 copy gone: ' + old.slice(0, 18), !textOf(panel).includes(old));
  check('coupon panel rename sentence present', textOf(panel).includes(RENAME));
  check('coupon panel note once per member', panel.includes('· 적립코드는 회원당 한 번만 사용할 수 있어요. 이미 누적 200개 이상이거나 적립코드를 사용했다면 추가 적립은 없어요.'));
  check('coupon panel note keeps auto member number', panel.includes('· 로그인하지 않았어도 적립코드를 등록하면 회원번호가 자동 발급되고 회원증이 만들어집니다.'));
  check('coupon panel keeps register button/input', panel.includes('id="couponCodeInput"') && panel.includes('id="couponRedeemBtn">적립코드 등록</button>'));

  const termsStart = member.indexOf('<details class="beagu-mc-panel beagu-mc-toggle beagu-mc-terms" id="memberCardTerms"');
  const termsEnd = member.indexOf('</details>', termsStart);
  const terms = member.slice(termsStart, termsEnd);
  check('memberCardTerms exists', termsStart > 0 && termsEnd > termsStart);
  check('terms li has the unified policy verbatim', terms.includes('<li>' + '기존에 구글 폼 설문에 응하면 받을 수 있었던 <strong>공용참여코드</strong>는 이제 <strong>적립코드</strong>로 바뀌었어요. ' + POLICY + '</li>'));
  for (const old of OLD_FIXED_100) check('terms old fixed-100 copy gone: ' + old.slice(0, 18), !textOf(terms).includes(old));
  check('terms valid level/spend sentence kept', textOf(terms).includes('레벨업 시 배구공은 소진되지 않으며, 이후 스토어에서 사용해도 레벨은 변하지 않습니다.') && textOf(terms).includes('누적 획득 배구공(100개=Lv.1, 200개=Lv.2)') && textOf(terms).includes('Lv.1 이상은 상한 없이 무제한 누적되고, Lv.0 회원은 설문·적립코드 외의 적립은 99개까지예요.'));
  check('terms keeps existing point/name notice', textOf(terms).includes('기존 포인트(pt) → 「배구공」') && textOf(terms).includes('기존 개인참여코드 → 「회원번호」'));

  // 목표/상한 표기는 적립 문구와 구분해 유지
  check('threshold hint kept (100 Lv.1 · 200 Lv.2)', member.includes('<p class="beagu-mc-axis-now" id="memberCardHint">배구공을 모으면 레벨이 올라가요. 100개면 Lv.1, 200개면 Lv.2입니다.</p>'));
  check('level axis Lv.1 desc kept', member.includes('<p class="beagu-mc-axis-desc">1스테이지 설문 완료 · 배구공 100개 · Lv.1은 설문 1스테이지(또는 적립코드 등록)가 조건</p>'));
  // v2.02.28m: 학교 구독은 회원증(회원번호) 보유 시 Lv.0부터 — Lv.1 혜택 문단에서 빼고 Lv.0 혜택 문단에 넣는다.
  check('Lv.1 benefit ceiling notation kept (학교 구독은 Lv.0 혜택으로 이동)', member.includes('<p>배구공 100개(설문 1스테이지 완료). 2023~2025 공개 조사결과·역대자료·하트 보내기, 내 대화 저장. Lv.1은 설문 1스테이지 참여(또는 적립코드 등록)로 열려요.</p>'));
  check('Lv.0 benefit names school subscription from Lv.0', member.includes('<p>비회원은 회원증 없이 기본 공개 정보만 볼 수 있어요. 회원번호가 든 회원증(Lv.0)이 있으면 학교 구독·내 대화 저장 같은 개인화 기능을 쓸 수 있어요. 설문·적립코드 외의 적립은 99개까지.</p>'));
  check('Lv.0 limit note kept', member.includes('설문·적립코드 외의 적립은 99개까지.'));
  // 회원증 페이지 어디에도 고정 100개 약속이 남지 않는다
  for (const old of OLD_FIXED_100) check('member-card page has no old fixed-100 copy: ' + old.slice(0, 18), !textOf(member).includes(old));
  check('member-card policy paragraph appears in panel and terms', member.split(POLICY).length - 1 === 2);
}

// ── 4. levels.html (같은 공용참여코드 문장이 남아 있어 함께 통일) ─────────────
{
  check('levels terms li has the unified policy verbatim', levels.includes('는 이제 <strong>적립코드</strong>로 바뀌었어요. ' + POLICY));
  for (const old of OLD_FIXED_100) check('levels old fixed-100 copy gone: ' + old.slice(0, 18), !textOf(levels).includes(old));
  check('levels points rule no longer says only "이미 Lv.1 이상"', !levels.includes('이미 Lv.1 이상은 중복 없음') && levels.includes('이미 누적 200개 이상이거나 사용했으면 추가 없음'));
  check('levels keeps ceiling label "적립코드 등록 · 최대 +200개"', levels.includes('<strong>적립코드 등록 · 최대 +200개</strong>'));
  check('levels keeps spend/level rule', textOf(levels).includes('레벨은 누적 획득 배구공(100개=Lv.1, 200개=Lv.2)으로 정해지고'));
  check('levels points hint uses shortfall wording', textOf(levels).includes('적립코드를 등록하면 Lv.2 기준 200개까지 부족분만 적립돼요.'));
  check('levels Lv.1 guide sentence updated (설문 1스테이지 100개)', textOf(levels).includes('1스테이지 설문(배구공 100개)을 마치면 열립니다. 2023~2025 공개 조사결과·역대자료·하트 보내기가 열려요.'));
  check('levels terms link to member-card coupon panel kept', levels.includes('<a href="member-card.html">회원증에서 적립코드 등록하기 →</a>'));
  // levels.html 의 #beaguPointsHint 는 beagu-points-widget-v1.js 가 손님 상태에서 다시 쓴다 — 같은 문구여야 한다.
  const widget = read('js/beagu-points-widget-v1.js');
  assert.doesNotThrow(() => new Script(widget, { filename: 'beagu-points-widget-v1.js' }));
  check('levels points widget parses', true);
  check('levels widget guest hint uses shortfall wording', widget.includes('적립코드는 회원당 1회, 누적 획득 배구공이 200개 미만이면 Lv.2 기준 200개까지 부족분만 적립돼요.'));
  check('levels widget lv0 hint uses shortfall wording', widget.includes('1스테이지 완료 시 ${remain}개를 채워 Lv.1이 바로 열립니다. 적립코드는 회원당 1회, 누적 획득 배구공이 200개 미만이면 Lv.2 기준 200개까지 부족분만 적립돼요.'));
  check('levels widget old fixed-100 hints gone', !widget.includes('적립코드를 등록해도 최대 100개(Lv.1)까지 받을 수 있어요') && !widget.includes('적립코드로도 최대 100개까지 채울 수 있어요'));
  check('levels points widget cache key bumped', levels.includes('js/beagu-points-widget-v1.js?v=20261227-v202228o') && !levels.includes('js/beagu-points-widget-v1.js?v=20261224-v20159'));
}

// ── 4-1. release-policy.html (같은 공용참여코드 문장이 남아 있어 함께 통일) ──
{
  const rel = read('release-policy.html');
  check('release-policy has the unified policy verbatim', rel.includes('<p>' + '기존에 구글 폼 설문에 응하면 받을 수 있었던 <strong>공용참여코드</strong>는 이제 <strong>적립코드</strong>로 바뀌었어요. ' + POLICY + ' 적립코드는 <strong>나의 페이지 › 회원증</strong>의 「적립코드 등록」에서 입력할 수 있어요.</p>'));
  for (const old of OLD_FIXED_100) check('release-policy old fixed-100 copy gone: ' + old.slice(0, 18), !textOf(rel).includes(old));
  check('release-policy keeps valid spend/level rule', textOf(rel).includes('레벨은 누적 획득 배구공(100개=Lv.1, 200개=Lv.2)으로 정해지고'));
}

// ── 5. 공개 에이전트 안내(agents/*.json) 동일 문구 ─────────────────────────
{
  const af = JSON.parse(read('agents/faq.json'));
  check('agents/faq.json contains unified policy paragraph', af.content.includes(POLICY));
  for (const old of OLD_FIXED_100.slice(0, 3)) check('agents/faq.json old fixed-100 copy gone: ' + old.slice(0, 18), !af.content.includes(old));
  const al = JSON.parse(read('agents/levels.json'));
  check('agents/levels.json contains unified policy paragraph', al.content.includes(POLICY));
  check('agents/levels.json old "이미 Lv.1 이상" gone', !al.content.includes('이미 Lv.1 이상은 중복 없음'));
  const ar = JSON.parse(read('agents/release-policy.json'));
  check('agents/release-policy.json contains unified policy paragraph', ar.content.includes(POLICY));
  for (const old of OLD_FIXED_100.slice(0, 3)) check('agents/release-policy.json old fixed-100 copy gone: ' + old.slice(0, 18), !ar.content.includes(old));
}

// ── 6. 정책 모의 계산 (v2.02.28n beagu_coupon_redeem_v1 — 적립코드 목표 Lv.2 200개) ──
{
  const LV1 = 100;
  const LV2 = 200;
  const levelFromEarned = (earned) => (earned >= 200 ? 2 : earned >= 100 ? 1 : 0);
  function newMember(earned = 0, balance = earned) {
    return { earned, balance, usedCoupon: false, ledger: earned > 0 ? ['SURVEY'] : [] };
  }
  function redeem(state) {
    if (state.usedCoupon) return { outcome: 'already_coupon', coupon_granted: false, awarded_points: 0 };
    if (state.earned >= LV2) return { outcome: 'already_lv2', coupon_granted: false, awarded_points: 0 };
    const needed = LV2 - state.earned;
    state.earned += needed;
    state.balance += needed;
    state.usedCoupon = true;
    state.ledger.push('COUPON_LV1');
    return { outcome: 'coupon', coupon_granted: true, awarded_points: needed };
  }
  function spend(state, n) { state.balance -= n; } // 잔액만 줄고 누적 획득·레벨은 그대로
  function snapshot(state) {
    return { earned: state.earned, balance: state.balance, level: levelFromEarned(state.earned) };
  }

  // (a) 익명 첫 등록: 누적 0 → 200개 충전, Lv.2
  const anon = newMember(0, 0);
  const rA = redeem(anon);
  check('model anonymous first coupon: +200', rA.outcome === 'coupon' && rA.awarded_points === 200 && rA.coupon_granted === true);
  check('model anonymous first coupon: earned/balance 200 · Lv.2', JSON.stringify(snapshot(anon)) === JSON.stringify({ earned: 200, balance: 200, level: 2 }));

  // (b) 누적 60 → 140개만 (예시 문구와 같은 수치)
  const sixty = newMember(60);
  const rB = redeem(sixty);
  check('model earned 60: only +140 shortfall', rB.outcome === 'coupon' && rB.awarded_points === 140);
  check('model earned 60 → 200 · Lv.2', sixty.earned === 200 && sixty.balance === 200 && snapshot(sixty).level === 2);
  const example = POLICY.match(/누적 (\d+)개라면 (\d+)개를 받아요/);
  check('copy example matches model (60→140)', !!example && Number(example[1]) === 60 && Number(example[2]) === rB.awarded_points);
  const threshold = POLICY.match(/(\d+)개 미만이면 Lv\.2 기준 (\d+)개까지/);
  check('copy threshold matches model (under 200 → to 200)', !!threshold && Number(threshold[1]) === LV2 && Number(threshold[2]) === LV2);

  // (c) 이미 누적 200 이상 → 추가 0 (already_lv2)
  const twoHundred = newMember(200);
  const rC = redeem(twoHundred);
  check('model earned 200: no extra accrual (already_lv2)', rC.outcome === 'already_lv2' && rC.awarded_points === 0 && twoHundred.balance === 200);

  // (d) 사용 후 잔액이 줄어도 다시 채워지지 않는다: 60 → +140 → 40개 사용(잔액 160) → 재등록 0
  const spent = newMember(60);
  redeem(spent);
  spend(spent, 40);
  check('model after store spend: balance 160 · earned 200 · Lv.2 stays', JSON.stringify(snapshot(spent)) === JSON.stringify({ earned: 200, balance: 160, level: 2 }));
  const rD = redeem(spent);
  check('model used coupon again after spend: already_coupon · +0', rD.outcome === 'already_coupon' && rD.awarded_points === 0);
  check('model used coupon again: balance stays 160 (not refilled)', spent.balance === 160 && spent.earned === 200 && snapshot(spent).level === 2);

  // (e) 누적 220을 얻고 80을 써서 잔액 140이어도 추가 적립 0 (already_lv2)
  const richSpent = newMember(220);
  spend(richSpent, 80);
  const rE = redeem(richSpent);
  check('model earned 220 · balance 140: already_lv2 · +0', rE.outcome === 'already_lv2' && rE.awarded_points === 0 && richSpent.balance === 140);

  // (f) 문구가 모의 정책 결과를 모두 담는다
  check('copy states once per member', POLICY.includes('회원당 한 번만'));
  check('copy states no extra when 200+ or already used', POLICY.includes('이미 누적 200개 이상이거나 적립코드를 사용했다면 추가 적립은 없어요.'));
  check('copy states store spend does not refill', POLICY.includes('스토어에서 사용해 잔액이 줄어도 다시 채워지지 않아요.'));
  check('copy states level uses cumulative earned (with spend)', textOf(member).includes('레벨은 누적 획득 배구공(100개=Lv.1, 200개=Lv.2)으로만 정해지고, 보유 배구공은 사용한 만큼 줄어듭니다.'));
}

console.log(`PASS v202228j backlog 64 accrual-code wording unified (${passed} checks)`);
