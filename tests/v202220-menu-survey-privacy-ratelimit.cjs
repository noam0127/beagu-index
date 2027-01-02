'use strict';
/*
 * v2.02.20 「메뉴 표기가 같은 코트」 계약 검증 (브라우저·네트워크 없음)
 *  · 백로그 23(qa 1175·1176): 기본대화(index.html·school-qa.html)와 둘러보기(home.html)의
 *    메뉴 상단 브랜드를 다른 화면과 같은 BAEGUINDEX 워드마크로 통일(모바일 서랍은 배구지수/BAEGUINDEX)
 *  · 백로그 24(qa 1177): survey.html 「설문 시작」 버튼 좌우 여백 대칭 → 글자 정중앙
 *  · 백로그 27(qa 1190)·공유 노트 184: 질문 수집 안내 시트 문구 간결 정리 + 모달 접근성
 *    (aria-modal·제목 포커스·배경 inert·Tab 가둠·Esc/닫기 뒤 포커스 복원)
 *  · 백로그 25(qa 1173·1174): RATE_LIMITED 안내를 서버 폭주 문구 대신 기기별 접수 한도와
 *    남은 시간(retry_after_seconds·limit_window·limit_count)으로 안내
 *  · 캐시 키 v202220 (communication-court 41쪽 · 위젯 41쪽)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const pages = ['index.html', 'school-qa.html'];
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const comm = read('js/beagu-communication-court-v11406.js');
const widget = read('js/beagu-bolly-widget-v1.js');
const survey = read('participate.html');
const htmlFiles = fs.readdirSync(root).filter((x) => x.endsWith('.html'));

// ── 1. 메뉴 상단 브랜드 통일 ────────────────────────────────────────────────
for (const file of pages) {
  const html = read(file);
  const nav = html.match(/<nav class="bolly-side"[\s\S]*?<\/nav>/)?.[0] || '';
  check(file + ' bolly sidebar brand is the BAEGUINDEX wordmark',
    nav.includes('<a class="brand" href="index.html" aria-label="배구지수 BAEGUINDEX 홈으로 이동"><span class="brand-wordmark" aria-hidden="true">BAEGU<span class="brand-wordmark-accent">INDEX</span></span><strong class="brand-ko">배구지수</strong><small class="brand-sub">BAEGUINDEX</small></a>'));
  check(file + ' old sidebar brand (배구지수 · 볼리) removed', !html.includes('배구지수<small>BAEGUINDEX · 볼리</small>') && !html.includes('BAEGUINDEX · 볼리'));
  check(file + ' sidebar brand css: desktop wordmark 19px Arial 900, centered like other screens',
    html.includes('.bolly-side .brand .brand-wordmark{display:none;font:900 19px/1 Arial,Helvetica,sans-serif;letter-spacing:-.02em;color:#111827;white-space:nowrap}') &&
    html.includes('.bolly-side .brand .brand-wordmark-accent{color:#2458d3}') &&
    html.includes('.bolly-side .brand{align-self:center;display:inline-flex;flex-direction:row;align-items:center;justify-content:flex-start;min-height:44px;padding:6px 12px 2px;font-size:19px}'));
  check(file + ' sidebar brand css: mobile drawer hides wordmark, shows 배구지수 / BAEGUINDEX',
    html.includes('.bolly-side .brand .brand-ko,.bolly-side .brand .brand-sub{display:none}') &&
    html.includes('.bolly-side .brand .brand-wordmark{display:inline-block}') &&
    html.includes('.bolly-side .brand .brand-ko{font-size:17px;font-weight:850;color:#111827;letter-spacing:-.01em}') &&
    html.includes('.bolly-side .brand .brand-sub{display:block;font-size:11px;font-weight:700;color:#6b7280;margin-top:2px}'));
}
check('communication-court builds the wordmark for pages without a header brand (home.html)',
  comm.includes("elem('span','beagu-menu-wordmark','BAEGU')") &&
  comm.includes("elem('span','beagu-menu-wordmark-accent','INDEX')") &&
  comm.includes("brandNode.setAttribute('aria-label','배구지수 BAEGUINDEX 홈으로 이동')") &&
  !comm.includes("elem('strong','beagu-menu-brand-name','배구지수')") &&
  !comm.includes("brandNode.classList.add('beagu-unified-brand'"));
{
  const home = read('home.html');
  const css = read('styles/beagu-harmonious-court-v11500.css');
  check('shared sidebar css styles the home menu brand as the same BAEGUINDEX wordmark (hero keeps the single unified wordmark)',
    css.includes('#beagu-primary-nav.beagu-home-service-nav > a.beagu-menu-brand{display:inline-flex!important;flex-direction:row;align-items:center;align-self:center;justify-content:flex-start;gap:0;min-height:44px;padding:6px 12px 2px;color:#111827;font:900 19px/1 Arial,Helvetica,sans-serif;letter-spacing:-.02em;white-space:nowrap;text-decoration:none}') &&
    css.includes('.beagu-menu-wordmark-accent{color:#2458d3}') &&
    !home.includes('beagu-menu-wordmark-accent'));
  check('harmonious-court css cache key is v202220 on 47 pages',
    htmlFiles.filter((f) => read(f).includes('styles/beagu-harmonious-court-v11500.css?v=20261226-v202220')).length === 47 && // v2.02.28f: privacy·terms 신설 · v2.02.28l: participate 신설 · v2.02.30d: teacher-bolly-toss · v2.02.47 tweet.html 신설
    htmlFiles.every((f) => !read(f).includes('styles/beagu-harmonious-court-v11500.css?v=20261223-menu-unify-r1')));
}
// v2.02.28m: communication-court 로더 키 m(구독 Lv.0 잠금).
check('communication-court menu brand key m on 47 pages',
  htmlFiles.filter((f) => read(f).includes('js/beagu-communication-court-v11406.js?v=20261227-v202228m')).length === 47 && // v2.02.28l: participate 신설 · v2.02.30d: teacher-bolly-toss · v2.02.47 tweet.html 신설
  htmlFiles.every((f) => !read(f).includes('js/beagu-communication-court-v11406.js?v=20261225-v20204')));

// ── 2. 설문 시작 버튼 가운데 정렬 ─────────────────────────────────────────────
check('survey start button uses symmetric horizontal padding',
  survey.includes('min-height:62px;padding:14px 58px;border:0;border-radius:18px;') &&
  !survey.includes('padding:14px 58px 14px 22px'));
check('survey start ball stays in the right padding (not overlapping the centered label)',
  survey.includes('.survey-panel .tc-actions #beaguSelfSurveyStart::after{') &&
  survey.includes('content:"🏐";position:absolute;right:16px;top:50%;font-size:30px;line-height:1;'));

// ── 3. 질문 수집 안내 시트 문구·접근성 ─────────────────────────────────────────
for (const file of pages) {
  const html = read(file);
  check(file + ' privacy sheet dialog has aria-modal + labelled title',
    html.includes('<div class="privacy-sheet" id="question-privacy-sheet" role="dialog" aria-modal="true" aria-labelledby="question-privacy-title">') &&
    html.includes('<strong id="question-privacy-title" tabindex="-1">질문 수집 안내</strong>'));
  check(file + ' hidden summary is out of the tab order and a11y tree',
    html.includes('<summary tabindex="-1" aria-hidden="true">질문 수집 안내</summary>'));
  check(file + ' notice bar announces a dialog', html.includes('aria-haspopup="dialog" title="질문 수집 안내 보기"'));
  check(file + ' privacy copy rewritten concisely (대화 저장 · 서비스 개선 · 안전 수칙)',
    html.includes('<li><strong>대화 저장</strong> — 회원번호로 인증하면 내 질문과 답변을 저장해 대화 내역에서 다시 볼 수 있어요. 적립코드로 질문하면 저장하지 않고, 그 전에 적립코드로 나눈 대화는 옮겨지지 않아요.</li>') &&
    html.includes('<li><strong>서비스 개선</strong> — 질문 내용과 답변 과정(결과 상태·지역·연도·문항·답변 방식)을 기록해요. 이메일·전화번호·주민등록번호처럼 보이는 부분은 가려서 저장하고, 적립코드로 한 질문은 기록하지 않아요.</li>') &&
    html.includes('<li><strong>안전 수칙</strong> — 실명이나 연락처처럼 개인을 알아볼 수 있는 내용은 입력하지 마세요. 대화 삭제는 대화 내역에서 할 수 있고, 공용 기기에서는 사용 후 인증을 해제해 주세요.</li>') &&
    html.includes('<p class="privacy-full-notice">공개 통계를 바탕으로 답변하며, 설문 원자료와 계정·학생 정보는 AI로 보내지 않아요.</p>'));
  check(file + ' old verbose privacy copy removed',
    !html.includes('서비스 개선용 질문 수집</strong>은 적립코드를 제외한 경우에 적용됩니다.') &&
    !html.includes('질문과 답변을 저장하지 않으며 대화 내역도 열 수 없습니다.'));
  check(file + ' privacy sheet focus management + inert background + tab trap + focus restore',
    html.includes('let privacyReturnFocus = null;') &&
    html.includes('function setPrivacyBackgroundInert(on) {') &&
    html.includes('[document.querySelector("main.app"), document.querySelector(".bolly-side"), document.querySelector(".bolly-menu-toggle")]') &&
    html.includes('function focusPrivacyInitial() {') &&
    html.includes('const target = privacyTitle || privacyClose || privacySheet;') &&
    html.includes('privacyReturnFocus = active && active !== document.body ? active : privacyToggle;') &&
    html.includes('const back = privacyReturnFocus && privacyReturnFocus.isConnected ? privacyReturnFocus : privacyToggle;') &&
    html.includes('if (restore && back) { try { back.focus({ preventScroll: true }); } catch (_) {} }') &&
    html.includes('if (event.key !== "Tab") return;') &&
    html.includes('if (!privacySheet || !privacySheet.contains(cur)) { event.preventDefault(); (event.shiftKey ? last : first).focus(); return; }') &&
    html.includes('if (event.shiftKey && (cur === first || cur === privacyTitle)) { event.preventDefault(); last.focus(); return; }') &&
    html.includes('if (!event.shiftKey && cur === last) { event.preventDefault(); first.focus(); return; }'));
  check(file + ' menu remains Esc-closable and backdrop still closes',
    html.includes('if (event.key === "Escape") { event.preventDefault(); closePrivacy(); return; }') &&
    html.includes('sheetBackdrop?.addEventListener("click", () => closePrivacy());'));
}

// ── 4. 접수 한도 안내 (RATE_LIMITED) ───────────────────────────────────────────
function extractRateLimit(src) {
  const m = src.match(/function rateLimitWaitLabel\(seconds\) \{[\s\S]*?\n\s*\}\n\s*function rateLimitNotice\(res\) \{[\s\S]*?\n\s*\}/);
  assert.ok(m, 'rate limit helpers found');
  const code = m[0].replace(/\n\s*function rateLimitNotice/, '\nfunction rateLimitNotice');
  return new Function(code + '; return { rateLimitWaitLabel, rateLimitNotice };')();
}
for (const file of pages) {
  const html = read(file);
  check(file + ' no longer claims "잠시 접수 요청이 많아요"', !html.includes('잠시 접수 요청이 많아요'));
  check(file + ' RATE_LIMITED uses rateLimitNotice(res) in both cards', (html.match(/err === "RATE_LIMITED" \? rateLimitNotice\(res\)/g) || []).length === 2);
  const rl = extractRateLimit(html);
  check(file + ' wait label: seconds/minutes/hours',
    rl.rateLimitWaitLabel(45) === '약 45초' && rl.rateLimitWaitLabel(125) === '약 2분 5초' &&
    rl.rateLimitWaitLabel(120) === '약 2분' && rl.rateLimitWaitLabel(3600) === '약 1시간' &&
    rl.rateLimitWaitLabel(7380) === '약 2시간 3분');
  check(file + ' notice explains per-device limit and wait time',
    rl.rateLimitNotice({ data: { error: 'RATE_LIMITED', retry_after_seconds: 125, limit_window: '10m', limit_count: 12 } }) ===
      '짧은 시간에 접수를 여러 번 보내 잠시 쉬어요. 같은 기기에서 10분에 12건까지 접수할 수 있어요. 약 2분 5초 뒤에 다시 시도해 주세요.' &&
    rl.rateLimitNotice({ data: { error: 'RATE_LIMITED', retry_after_seconds: 5400, limit_window: '1d', limit_count: 60 } }) ===
      '짧은 시간에 접수를 여러 번 보내 잠시 쉬어요. 같은 기기에서 하루 60건까지 접수할 수 있어요. 약 1시간 30분 뒤에 다시 시도해 주세요.');
  check(file + ' notice falls back gracefully without server retry info',
    rl.rateLimitNotice({ data: { ok: false, error: 'RATE_LIMITED' } }) ===
      '짧은 시간에 접수를 여러 번 보내 잠시 쉬어요. 몇 분 뒤에 다시 시도해 주세요.');
}
check('widget no longer claims "잠시 접수 요청이 많아요"', !widget.includes('잠시 접수 요청이 많아요'));
check('widget uses rateLimitNotice(res) in both submit paths', (widget.match(/err === 'RATE_LIMITED' \? rateLimitNotice\(res\)/g) || []).length === 2);
{
  const rl = extractRateLimit(widget);
  check('widget notice explains per-device limit and wait time',
    rl.rateLimitNotice({ data: { error: 'RATE_LIMITED', retry_after_seconds: 30, limit_window: '10m', limit_count: 12 } }) ===
      '짧은 시간에 접수를 여러 번 보내 잠시 쉬어요. 같은 기기에서 10분에 12건까지 접수할 수 있어요. 약 30초 뒤에 다시 시도해 주세요.');
}
check('widget script is v202220 on 47 pages (old v202219 gone)',
  htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=20270101-copy1')).length === 47 && // v2.02.28l: participate 신설 · v2.02.30d: teacher-bolly-toss · v2.02.47 tweet.html 신설
  htmlFiles.every((f) => !read(f).includes('js/beagu-bolly-widget-v1.js?v=20261226-v202219')));

console.log('PASS: v2.02.20 menu brand · survey start centering · privacy sheet a11y · rate-limit notice (' + passed + ' checks)');
