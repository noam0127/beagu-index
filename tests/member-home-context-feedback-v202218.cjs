'use strict';
const { inlineAppsInSync } = require('./helpers/inline-app-sync.cjs');
/*
 * v2.02.18 회원증·홈 가독성·문맥·불편접수 개선 계약 검증 (브라우저·네트워크 없음, 정적 + VM)
 *  · 회원증(member-card.html) 상단 안내: 「① 회원번호 받기」·「② 받은 회원번호로 회원증 열기」 두 단계로 정리
 *  · 회원번호 강조 상자(#memberCardNumberBox) + 카드 안 바로 복사 버튼(#copyMemberNumberInline)·「복사됨」 피드백
 *  · 홈 「개인회원으로 시작하기」 설명 한 줄 정리(codeCardCopy) + 읽기 쉬운 글자색
 *  · 기본대화(index.html·school-qa.html) 같은 채팅방 문맥 — previous_question 전달·새 대화에서 초기화·스레드 열기 시 복원
 *  · 기본대화 「불편접수해줘」 직접 접수 — Edge 한도 차감 없이 beagu-web-feedback-v1(web_issue) 접수 카드,
 *    앞선 사용자 발화를 모아 1000자 안으로 채움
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
const pages = ['index.html', 'school-qa.html'];

// ── 1. member-card.html — 상단 안내 정리 ────────────────────────────────────
{
  const m = html.match(/<section class="beagu-mc-guest" id="memberCardGuest"[\s\S]*?<\/section>/);
  check('guest box exists', !!m);
  const guest = m[0];
  // v2.02.28i #108: 상단 안내문 삭제 · 3단계(회원번호 받기 / 회원번호로 회원증 열기 / 설문 참여 하지 않고 회원번호 받기) + 각 설명 우측 버튼
  check('#108 guest lead removed', guest.includes('<p id="memberCardGuestText" hidden></p>') && !guest.includes('회원번호만 받으면 회원증이 자동으로 열려요'));
  check('#108 step 1 is 회원번호 받기', guest.includes('1. 회원번호 받기'));
  check('#108 step 2 is 받은 회원번호로 회원증 열기', guest.includes('2. 받은 회원번호로 회원증 열기'));
  // v2.02.28m: 3번은 회원번호 생성기(회원번호 즉시 만들기 (Lv.0)).
  check('#108 step 3 is 회원번호 즉시 만들기', guest.includes('3. 회원번호 즉시 만들기'));
  check('#108 step 1 keeps survey link', guest.includes('href="participate.html">설문 참여</a>') && guest.includes('id="memberCardSurveyBtn"'));
  check('#108 step 2 keeps coupon instruction', guest.includes('「적립코드 등록」에 입력해 주세요'));
  check('#108 step 2 keeps login button', guest.includes('id="memberCardLoginBtn"') && guest.includes('>회원번호 로그인</button>'));
  check('#108 step 3 has 회원번호 즉시 만들기 (Lv.0) button', guest.includes('id="issueLv0Btn"') && guest.includes('>회원번호 즉시 만들기 (Lv.0)</button>'));
  check('#108 three steps', (guest.match(/class="beagu-mc-guest-step-title"/g) || []).length === 3);
  check('#108 step buttons follow each description (right side)', (guest.match(/class="beagu-mc-btn[^"]*beagu-mc-guest-step-btn"/g) || []).length === 3);
  check('#108 old 회원 만들기 box deleted', !html.includes('id="memberStatusPanel"') && !html.includes('id="memberEnrollment"') && !html.includes('memberGuestNotice'));
  for (const old of [
    '회원증을 만들고 배구공을 모아 보세요. 회원번호는 아래 방법 중 하나로 바로 만들어집니다.',
    '회원증을 만들면 회원번호가 발급됩니다.',
    '기존 공용참여코드를 적립코드에 입력하면 회원번호가 자동 발급되고',
    'Lv.0 회원증이 필요하면 아래 <strong>회원 만들기</strong>',
    'id="memberCardGuestIssueNote"',
    'id="memberCardGuestFoot"',
  ]) check('guest box removed old text: ' + old.slice(0, 24), !guest.includes(old));
  check('shared conversion box stays', guest.includes('id="memberCardSharedBox"') && guest.includes('id="memberCardConvertBtn"'));
  check('#108 Lv.0 generator hint stays under step 3', guest.includes('버튼 한 번으로 Lv.0 회원번호와 회원증이 바로 만들어지고 로그인돼요. 학교 구독 같은 개인 기능을 Lv.0부터 쓸 수 있어요. 설문 1스테이지(13문항)를 마치면 경험치 100 EXP와 배구공 100개, Lv.1 열람 권한이 함께 열려요.'));
}

// ── 2. member-card.html — 회원번호 강조 + 바로 복사 ─────────────────────────
{
  const card = html.match(/<section class="beagu-mc-card" id="memberCardCapture"[\s\S]*?<\/section>/);
  check('member card capture exists', !!card);
  const cap = card[0];
  check('number box wraps number', cap.includes('<div class="beagu-mc-number-box" id="memberCardNumberBox">'));
  check('number strong kept inside box', /beagu-mc-number-box[\s\S]*?<strong class="beagu-mc-number" id="memberCardNumber" aria-live="polite">—<\/strong>/.test(cap));
  check('inline copy button inside card', cap.includes('id="copyMemberNumberInline"') && cap.includes('id="copyMemberNumberInlineText">복사</span>'));
  check('inline copy button has aria-label', cap.includes('class="beagu-mc-number-copy" id="copyMemberNumberInline" aria-label="회원번호 복사" hidden'));
  check('copy toast exists', cap.includes('<p class="beagu-mc-copy-toast" id="memberCardCopyToast" role="status" aria-live="polite"></p>'));
  check('issue button kept after box', cap.includes('id="memberNumberIssueBtn"'));
  check('bottom copy button kept', html.includes('<button type="button" class="beagu-mc-btn secondary" id="copyMemberNumber">회원번호 복사</button>'));
  check('no card foot added', !cap.includes('beagu-mc-card-foot'));
  check('cache keys bumped (member-card CSS v202233b · JS v202233c)', html.includes('styles/beagu-member-card-v1.css?v=20261230-v202238p') && html.includes('js/beagu-member-card-v1.js?v=20261230-v202238p'));
  check('store css key bumped too', read('store.html').includes('styles/beagu-member-card-v1.css?v=20261230-v202238p'));
}

// ── 3. CSS — 강조 상자·복사 버튼·피드백 ────────────────────────────────────
{
  check('css number box style', /\.beagu-mc-number-box \{[^}]*border-radius: 16px/.test(css) && css.includes('.beagu-mc-number-box[hidden] { display: none !important; }'));
  check('css number is bigger and bolder', /\.beagu-mc-number \{[^}]*font-size: clamp\(25px, 8vw, 36px\)/.test(css) && /\.beagu-mc-number \{[^}]*font-weight: 900/.test(css));
  check('css number selectable all', css.includes('user-select: all;'));
  check('css copy button style', /\.beagu-mc-number-copy \{[^}]*min-height: 42px/.test(css) && css.includes('.beagu-mc-number-copy[hidden] { display: none !important; }'));
  check('css copied state', css.includes('.beagu-mc-number-copy.is-copied { background: #d8f5e2; border-color: #6bbf8a; color: #0f5132; }'));
  check('css failed state', css.includes('.beagu-mc-number-copy.is-failed {'));
  check('css toast', css.includes('.beagu-mc-copy-toast {') && css.includes('.beagu-mc-copy-toast:empty { display: none; }'));
  check('css sky skin contrast', css.includes('.beagu-mc-card[data-skin="card_sky_court"] .beagu-mc-number-box {') && css.includes('.beagu-mc-card[data-skin="card_sky_court"] .beagu-mc-number-copy {'));
  check('css guest step title/text', css.includes('.beagu-mc-guest-steps .beagu-mc-guest-step-title {') && css.includes('.beagu-mc-guest-steps .beagu-mc-guest-step-text {'));
  check('css narrow copy button size', css.includes('.beagu-mc-number-copy { min-height: 40px; padding: 6px 10px; font-size: 13px; }'));
}

// ── 4. JS — 회원번호 복사·피드백 ────────────────────────────────────────────
{
  check('js guest guide text removed (#108)', js.includes("const GUEST_GUIDE_TEXT = '';") && !js.includes("GUEST_GUIDE_TEXT = '회원번호만 받으면"));
  for (const token of [
    "const numberBox = byId('memberCardNumberBox');",
    "const inlineCopyBtn = byId('copyMemberNumberInline');",
    "const inlineCopyText = byId('copyMemberNumberInlineText');",
    "const copyToast = byId('memberCardCopyToast');",
    'function resetCopyFeedback()', 'function paintCopyFeedback(ok)', 'async function copyMemberNumber()',
    "inlineCopyText.textContent = ok ? '복사됨 ✓' : '복사 실패';",
    "'복사됨 · 회원번호를 클립보드에 담았어요. 본인만 보관해 주세요.'",
    "inlineCopyBtn.classList.toggle('is-copied', ok === true);",
    "if (inlineCopyBtn) { inlineCopyBtn.hidden = false; inlineCopyBtn.disabled = false; }",
    "if (inlineCopyBtn) { inlineCopyBtn.hidden = true; inlineCopyBtn.disabled = true; }",
    "inlineCopyBtn?.addEventListener('click', () => { void copyMemberNumber(); });",
    "copyNumberBtn?.addEventListener('click', () => { void copyMemberNumber(); });",
    "paintStatus('회원번호를 복사했습니다. 본인만 보관해 주세요.');",
    "paintStatus('복사하지 못했습니다. 회원번호를 길게 눌러 직접 복사해 주세요.');",
  ]) check('js has ' + token.slice(0, 46), js.includes(token));
  check('js paintNumber resets feedback first', /function paintNumber\(code\) \{\n    const hasCode = [\s\S]{0,120}resetCopyFeedback\(\);/.test(js));
  check('js number box hidden when no code and not checking', js.includes('if (numberBox) numberBox.hidden = !checking;'));
  check('js no innerHTML in member card script', !/innerHTML|outerHTML|insertAdjacentHTML/.test(js));
}

// ── 5. 기본대화 두 페이지 — 홈 설명글 정리 ──────────────────────────────────
for (const file of pages) {
  const pageHtml = read(file);
  const m = pageHtml.match(/<script>\n"use strict";([\s\S]*?)<\/script>/);
  check(file + ' inline app found', !!m);
  const script = m[1];

  check(file + ' code card copy is one short line', script.includes('"회원번호나 적립코드를 입력하면 배구공이 채워져 Lv.1·Lv.2가 열려요. " +') &&
    script.includes('"학교별 분석·개선책과 내 대화 저장이 함께 열립니다.";'));
  for (const old of [
    '비회원·Lv.0으로는 공개 정보까지만 볼 수 있어요',
    '기존 공용참여코드는 적립코드로 바뀌었으며',
    '적립코드 세션으로는 대화가 저장되지 않고',
  ]) check(file + ' code card removed old copy: ' + old.slice(0, 20), !script.includes(old));
  check(file + ' code card shared copy is short', script.includes('"지금은 적립코드로 들어온 세션이에요. 회원번호로 로그인하면 내 대화 저장과 " +') &&
    script.includes('"학교별 분석·개선책이 열려요.";'));
  check(file + ' code-card-copy css is darker/larger', pageHtml.includes('margin: 0; font-size: 14px; font-weight: 600; color: #33475f;'));

  // ── 6. 같은 채팅방 문맥(previous_question) ────────────────────────────────
  check(file + ' declares lastAskedQuestion', script.includes('let lastAskedQuestion = "";'));
  check(file + ' clearConversation resets lastAskedQuestion', /function clearConversation\(\) \{[\s\S]*?lastPlanContext = null;\n  lastAskedQuestion = "";/.test(script));
  check(file + ' ask payload sends previous_question', script.includes('if (lastAskedQuestion) askPayload.previous_question = lastAskedQuestion;'));
  check(file + ' ask payload keeps context', script.includes('if (lastPlanContext) askPayload.context = lastPlanContext;'));
  check(file + ' previous_question set before context? (order: context then previous)', script.indexOf('if (lastPlanContext) askPayload.context = lastPlanContext;') < script.indexOf('if (lastAskedQuestion) askPayload.previous_question = lastAskedQuestion;'));
  check(file + ' records last question after answer', script.includes('lastAskedQuestion = question;\n    if (historyAllowed && data && typeof data.thread_id === "string" && data.thread_id) {'));
  check(file + ' openThread restores last question', script.includes('lastAskedQuestion = lastThreadQuestion;') && script.includes('lastThreadQuestion = String(message.content || "").trim();'));
  check(file + ' new conversation resets context', script.includes('function startNewConversation() {\n  clearConversation();'));

  // ── 7. 기본대화 웹 불편 접수 ──────────────────────────────────────────────
  for (const token of [
    'function webFeedbackRequestQuestion(text)',
    'function previousChatUserMessages(currentQuestion)',
    'function buildWebIssuePrefill(previous)',
    'function appendWebIssueCard(el, prefill)',
    'function openWebFeedbackCard(question)',
    'className = "web-issue-card"', 'className = "web-issue-submit"', '웹 불편 접수하기',
    'kind: "web_issue"', 'action: "submit"', 'device_id: feedbackDeviceId()',
    '앞선 대화에서 하신 말을 모아 두었어요.',
    '접수됐어요 ✅ 웹 불편 #',
    'textarea.maxLength = 1000;',
    'if (webFeedbackRequestQuestion(question)) {',
  ]) check(file + ' has ' + token.slice(0, 46), script.includes(token));
  // Edge(ask)·한도 차감 없이 addMessage("user") 직후, askPayload 전에 빠져나간다.
  const iUser = script.indexOf('addMessage("user", question);');
  const iToss = script.indexOf('if (tossGameIntentQuestion(question)) {');
  const iWeb = script.indexOf('if (webFeedbackRequestQuestion(question)) {');
  const iPending = script.indexOf('const pending = addMessage("bot", "볼리가 생각하는 중이에요…");');
  const iAsk = script.indexOf('const askPayload = { action: "ask", question, ai_level: selectedAiLevel };');
  check(file + ' web feedback hook after toss intent, before pending/Edge ask', iUser > 0 && iToss > iUser && iWeb > iToss && iPending > iWeb && iAsk > iWeb);
  check(file + ' web feedback hook opens card and resets composer', script.includes('openWebFeedbackCard(question);\n    sending = false;'));
  check(file + ' web feedback hook consumes no Edge quota', !/webFeedbackRequestQuestion[\s\S]{0,200}callQa\(/.test(script.slice(iWeb, iWeb + 400)));
  check(file + ' web feedback card uses feedbackApi submit', script.includes('const res = await feedbackApi({ action: "submit", device_id: feedbackDeviceId(), kind: "web_issue", page: page.slice(0, 200), body: text });'));
  check(file + ' web feedback prefill capped 1000', script.includes('if (total + line.length + 1 > 990) break;') && script.includes('return lines.join("\\n").slice(0, 1000);'));
  check(file + ' web feedback status messages', script.includes('어떤 점이 불편했는지 두 글자 이상 적어 주세요.') && script.includes('err === "RATE_LIMITED" ?'));
  check(file + ' css web issue card', pageHtml.includes('.msg.bot .web-issue-card {') && pageHtml.includes('.msg.bot .web-issue-card textarea {') && pageHtml.includes('.msg.bot .web-issue-result button.web-issue-check {'));
  check(file + ' css web issue mobile textarea 16px', pageHtml.includes('.msg.bot .member-code-card input, .msg.bot .member-lost-card input, .msg.bot .web-issue-card textarea { font-size: 16px; }'));
  check(file + ' no html sinks in inline app', !/innerHTML|outerHTML|insertAdjacentHTML/.test(script));
  check(file + ' widget not loaded on chat page', !pageHtml.includes('beagu-bolly-widget-v1.js'));
}

// 두 페이지 인라인 앱은 같은 계약(주석 한 줄 차이만 허용)
{
  // v2.02.45(지시 #69158): index.html 만 「오늘의 한 줄」 상자를 지워 school-qa.html 과 그 조각만큼 다르다 — 그 조각을 걷어 내고 나머지가 같은지 본다.
  check('index.html and school-qa.html inline apps stay in sync', inlineAppsInSync(read('index.html'), read('school-qa.html')));
}

// ── 8. VM — webFeedbackRequestQuestion 판별·prefill·이전 발화 수집 ──────────
{
  const script = read('school-qa.html').match(/<script>\n"use strict";([\s\S]*?)<\/script>/)[1];
  const extract = (name) => {
    const re = new RegExp('^function ' + name + '\\([^\\n]*\\{[\\s\\S]*?\\n\\}', 'm');
    const m = script.match(re);
    assert.ok(m, 'extract ' + name);
    return m[0];
  };
  const src = ['feedbackStatusQuestion', 'memberLostQuestion', 'memberCodeLookupQuestion', 'tossGameIntentQuestion', 'webFeedbackRequestQuestion']
    .map(extract).join('\n');
  const { webFeedbackRequestQuestion } = new Function(src + '\nreturn { webFeedbackRequestQuestion };')();

  for (const q of [
    '불편접수해줘',
    '웹 불편접수로 접수해줘',
    '앞서 내가 한 이야기는 모두 웹 불편접수로 접수해줘',
    '오류 접수',
    '버그 신고해줘',
    '웹 불편 접수할래',
    '불편한 점 접수해주세요',
    '회원증 화면에서 버그 제보할게',
  ]) check('web feedback intent: ' + q, webFeedbackRequestQuestion(q) === true);
  for (const q of [
    '내 접수 상태',
    '회원번호 재발급 접수해줘',
    '회원번호를 잊어버렸어',
    '설문 후 참여코드를 잊어버렸어',
    '설문 후 참여코드를 아는데 회원번호를 모르겠어',
    '적립코드 등록해줘',
    '배구지수 높으면 좋은 학교인가요?',
    '서울답십리초는 어떤 학교야?',
    '불편한 점이 뭐야?',
    '토스게임 해줘',
    '2025년 서울 조퇴 구두보고 비율 알려줘',
  ]) check('not web feedback intent: ' + q, webFeedbackRequestQuestion(q) === false);

  const prefillFnSrc = extract('buildWebIssuePrefill');
  const { buildWebIssuePrefill } = new Function(prefillFnSrc + '\nreturn { buildWebIssuePrefill };')();
  check('prefill empty when no previous', buildWebIssuePrefill([]) === '');
  check('prefill single message raw', buildWebIssuePrefill(['회원증이 안 열려요']) === '회원증이 안 열려요');
  check('prefill multiple numbered', buildWebIssuePrefill(['첫 질문', '두 번째 호소']) === '1) 첫 질문\n2) 두 번째 호소');
  const long = buildWebIssuePrefill(Array.from({ length: 60 }, (_, i) => '질문' + i + ' '.repeat(0) + '내용'.repeat(8)));
  check('prefill capped at 1000 chars', long.length <= 1000 && long.length > 900);
  check('prefill keeps the newest message', long.includes('질문59'));

  const prevSrc = 'let messagesEl;\n' + extract('previousChatUserMessages');
  const makePrev = (texts) => new Function('nodes', prevSrc + '\nmessagesEl = { querySelectorAll: () => nodes };\nreturn previousChatUserMessages;')
    ({ querySelectorAll: () => [] });
  void makePrev;
  const prevFn = new Function('nodes', 'let messagesEl = { querySelectorAll: () => nodes };\n' + extract('previousChatUserMessages') + '\nreturn previousChatUserMessages;');
  const nodes = [{ textContent: '첫 질문' }, { textContent: '지금 질문' }];
  check('previous messages exclude current question', JSON.stringify(prevFn(nodes)('지금 질문')) === JSON.stringify(['첫 질문']));
  check('previous messages none on first question', JSON.stringify(prevFn([{ textContent: '첫 질문' }])('첫 질문')) === '[]');
  check('previous messages keep older duplicates', JSON.stringify(prevFn([{ textContent: '같은 질문' }, { textContent: '같은 질문' }])('같은 질문')) === JSON.stringify(['같은 질문']));
}

console.log(`PASS: v2.02.18 member card · home copy · context · web feedback contract (${passed} checks)`);
