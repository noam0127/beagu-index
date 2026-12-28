'use strict';
/*
 * v2.02.22 「길을 이어 주는 코트」 계약 검증 (브라우저·네트워크 없음)
 *  · 공유 노트 15(웹 탐험 오류) 7건 중 처리분:
 *    ⑦ 볼리 질문 실패 시 대안 안내 — 기본대화(index.html·school-qa.html)와 미니볼리 위젯에
 *       다시 물어보기 버튼과 지역검색·학교 비교·둘러보기 링크를 함께 보여 준다.
 *    ⑤ 용어 정리 — '참여코드' 대신 회원번호·적립코드(예전 참여코드는 옛 이름으로만).
 *       회원증 예시 질문(코드·정적 JSON)·확인 카드·오류 문구를 다듬고 캐시 키를 v202222로 올린다.
 *    ③·④ 자바스크립트 없이 읽어도 첫 화면(index·school-qa)·둘러보기(home)에 안내와 메뉴 링크가 보인다(noscript).
 *    + 질문 한도 안내 링크 이름을 실제 페이지 이름(지역검색·학교 비교)에 맞춘다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const htmlFiles = fs.readdirSync(root).filter((x) => x.endsWith('.html'));
const widget = read('js/beagu-bolly-widget-v1.js');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

// ── 1. noscript 안내(③ 첫 화면 JS 의존 · ④ home 추출 시 스토어만) ──────────────
for (const file of ['index.html', 'school-qa.html']) {
  const html = read(file);
  check(file + ' has noscript right after <body>', html.includes('</head>\n<body>\n<noscript>'));
  const ns = html.slice(html.indexOf('<noscript>'), html.indexOf('</noscript>') + 10);
  check(file + ' noscript explains JavaScript need', ns.includes('JavaScript를 켜야 나타나요'));
  for (const href of ['home.html', 'search.html', 'statistics.html', 'survey.html', 'guide.html', 'faq.html']) {
    check(file + ' noscript links ' + href, ns.includes('href="' + href + '"'));
  }
  check(file + ' noscript lists 볼리 question examples', ns.includes('OO초는 어떤 학교야?') && ns.includes('전보 전에 꼭 봐야 할 지표가 뭐야?'));
  check(file + ' noscript has no personal school names', !ns.includes('명주초') && !ns.includes('유천초'));
  check(file + ' noscript does not use ids or scripts', !ns.includes('id=') && !ns.includes('<script'));
}
{
  const html = read('home.html');
  check('home.html has noscript after the level-state header (before main)', html.includes('aria-label="인증 상태 확인 중">확인 중</a></div>\n<noscript>') && html.indexOf('<noscript>') < html.indexOf('<main class="container"'));
  const ns = html.slice(html.indexOf('<noscript>'), html.indexOf('</noscript>') + 10);
  check('home noscript describes 둘러보기 and the survey', ns.includes('둘러보기 — 전보를 앞두고 다음 학교를 찾는 곳') && ns.includes('교직문화·교사 근무환경 조사'));
  for (const href of ['index.html', 'search.html', 'statistics.html', 'survey.html', 'guide.html', 'guide-start.html', 'faq.html', 'member-card.html']) {
    check('home noscript links ' + href, ns.includes('href="' + href + '"'));
  }
  check('home noscript has no personal school names', !ns.includes('명주초') && !ns.includes('유천초'));
  // noscript 는 스크립트가 켜진 화면의 본문을 바꾸지 않는다(숨김 요소는 그대로).
  check('home.html keeps its existing skip link and level state', html.includes('class="beagu-skip-link"') && html.includes('id="beaguLevelState"'));
}

// ── 2. 용어 정리(⑤) — 참여코드 → 회원번호·적립코드 ────────────────────────────
for (const file of ['index.html', 'school-qa.html']) {
  const html = read(file);
  check(file + ' chip1 renamed to 회원번호', html.includes('data-question="설문 후 받은 회원번호를 잊어버렸어"') && !html.includes('data-question="설문 후 참여코드를 잊어버렸어"'));
  check(file + ' chip2 renamed to 예전 참여코드', html.includes('data-question="예전 참여코드는 아는데 회원번호를 모르겠어"') && !html.includes('data-question="설문 후 참여코드를 아는데 회원번호를 모르겠어"'));
  check(file + ' fallback list matches renamed chips', html.includes('{ kind: "member", label: "설문 후 받은 회원번호를 잊어버렸어", question: "설문 후 받은 회원번호를 잊어버렸어", pinned: true }') && html.includes('{ kind: "member", label: "예전 참여코드는 아는데 회원번호를 모르겠어", question: "예전 참여코드는 아는데 회원번호를 모르겠어", pinned: true }'));
  check(file + ' lookup card uses 회원번호·적립코드 copy', html.includes('lead.textContent = "예전 참여코드나 적립코드를 입력하면 회원번호를 바로 확인해 드려요.";') && html.includes('input.placeholder = "회원번호·적립코드 입력";') && html.includes('input.setAttribute("aria-label", "회원번호 또는 적립코드");'));
  check(file + ' lookup errors no longer say 참여코드', html.includes('"입력한 코드 형식을 확인해 주세요."') && html.includes('"코드를 확인할 수 없어요. 회원번호나 적립코드를 다시 확인해 주세요."') && html.includes('"회원번호를 확인하고 있어요…"'));
  check(file + ' no bare 참여코드 status/label copy left', !html.includes('"참여코드 형식을 확인해 주세요."') && !html.includes('"참여코드를 확인해 주세요.') && !html.includes('"참여코드를 확인하고 있어요…"') && !html.includes('codeBtn.textContent = "참여코드를 알고 있어요"'));
  check(file + ' lost-card alt button renamed', html.includes('codeBtn.textContent = "예전 참여코드를 알고 있어요";'));
  check(file + ' feedback-status hint names the renamed chip', html.includes('「설문 후 받은 회원번호를 잊어버렸어」라고 물어봐 주세요.'));
  // 판정 함수는 옛 말(참여코드)에도 그대로 답한다 — 의미 보존.
  check(file + ' lookup/lost matchers still accept 참여코드 wording', html.includes('if (!/참여\\s*코드|적립\\s*코드/.test(t)) return false;') && html.includes('(?:회원\\s*번호|참여\\s*코드|개인\\s*참여\\s*코드|코드).{0,12}(?:잊|기억이?\\s*안|기억\\s*나지|생각이?\\s*안|분실|못\\s*찾)'));
}
check('widget input placeholder uses 회원번호', widget.includes('placeholder="예: 회원번호를 잊어버렸어요 / 화면이 안 열려요"') && !widget.includes('예: 참여코드를 잊어버렸어요'));
check('widget code card copy updated', widget.includes('예전 참여코드나 적립코드를 입력하면 회원번호를 바로 확인해 드려요.') && widget.includes('placeholder="회원번호·적립코드 입력"') && widget.includes('aria-label="회원번호 또는 적립코드"'));
check('widget quick chip renamed', widget.includes("{ label: '🔑 회원번호 찾기', act: 'code' },") && !widget.includes('참여코드로 회원번호 찾기'));
check('widget code errors no longer say 참여코드', widget.includes("message: '입력한 코드 형식을 확인해 주세요.'") && widget.includes("'코드를 확인할 수 없어요. 회원번호나 적립코드를 다시 확인해 주세요.'") && widget.includes("msg.codeStatus = '회원번호를 확인하고 있어요…';") && !widget.includes("'참여코드 형식을 확인해 주세요.'"));
check('widget code prompt copy updated', widget.includes('회원번호를 찾는 방법은 세 가지예요.') && widget.includes('① 적립코드(2로 시작하는 번호)를 알고 있다면') && widget.includes('② 예전 회원번호를 되찾는다면') && widget.includes('③ 번호를 기억하지 못해 새로 받는다면') && !widget.includes('예전 참여코드나 적립코드를 알고 계시면 아래에 입력해 주세요.'));
{
  const data = JSON.parse(read('data/bolly-home-examples-v1.json'));
  const m1 = data.items.find((x) => x.id === 'member-01'), m2 = data.items.find((x) => x.id === 'member-02');
  check('static home examples JSON member rows renamed', m1 && m1.question === '설문 후 받은 회원번호를 잊어버렸어' && m1.label === m1.question && m2 && m2.question === '예전 참여코드는 아는데 회원번호를 모르겠어' && m2.label === m2.question);
  check('static home examples JSON has no old member chips', !JSON.stringify(data).includes('설문 후 참여코드를'));
}

// ── 3. 볼리 질문 실패 대안(⑦) ───────────────────────────────────────────────
for (const file of ['index.html', 'school-qa.html']) {
  const html = read(file);
  check(file + ' declares failure alternatives', html.includes('const ASK_FAILURE_ALTERNATIVES = [') && html.includes('["search.html", "지역검색으로 가기"]') && html.includes('["statistics.html", "학교 비교로 가기"]') && html.includes('["home.html", "둘러보기로 가기"]'));
  check(file + ' alternatives helper renders note + answer-link chips', html.includes('function appendAskFailureAlternatives(el) {') && html.includes('note.textContent = "대신 공개 자료에서 직접 찾아볼 수 있어요.";') && html.includes('wrap.className = "msg-links answer-links ask-failure-links";'));
  check(file + ' retry button helper exists', html.includes('function appendAskRetryButton(el, question) {') && html.includes('retry.textContent = "다시 물어보기";'));
  check(file + ' network failure appends retry + alternatives', html.includes('const failEl = addMessage("bot", "연결에 실패했습니다. 네트워크를 확인하고 다시 시도해 주세요.");') && html.includes('if (failEl) { appendAskRetryButton(failEl, question); appendAskFailureAlternatives(failEl); }'));
  check(file + ' unreadable response appends retry + alternatives', html.includes('const noDataEl = addMessage("bot", "서버 응답을 읽지 못했습니다. 잠시 후 다시 시도해 주세요.");') && html.includes('if (noDataEl) { appendAskRetryButton(noDataEl, question); appendAskFailureAlternatives(noDataEl); }'));
  check(file + ' provider_unavailable appends retry + alternatives', html.includes('if (status === 503 && data.status === "provider_unavailable") {') && html.includes('appendAskRetryButton(lastBot, question);') && html.includes('appendAskFailureAlternatives(lastBot);'));
  check(file + ' failure note style is declared', html.includes('.msg.bot .ask-failure-note { margin: 10px 0 0; font-size: 13px; line-height: 1.5; color: var(--muted); }'));
}
check('widget declares failure alternative links', widget.includes('const QA_FAILURE_LINKS = [') && widget.includes("{ label: '지역검색', href: '/search.html' }") && widget.includes("{ label: '학교 비교', href: '/statistics.html' }") && widget.includes("{ label: '둘러보기', href: '/home.html' }"));
check('widget no-response failure shows alternatives', widget.includes("if (!data) { botMsg.text = '답을 받지 못했어요. 잠시 후 다시 물어보거나 아래에서 직접 찾아보세요.'; botMsg.links = QA_FAILURE_LINKS; }"));
check('widget limit failure shows alternatives', widget.includes("botMsg.text = data.message || '질문이 너무 빠르거나 오늘 한도를 모두 사용했어요. 잠시 뒤에 다시 물어봐 주세요.'; botMsg.links = QA_FAILURE_LINKS; }"));
check('widget network failure shows alternatives', widget.includes("botMsg.text = '연결이 잠시 끊겼어요. 잠시 후 다시 물어보거나 아래에서 직접 찾아보세요.';\n      botMsg.links = QA_FAILURE_LINKS;"));
check('widget provider_unavailable/empty answer shows alternatives', widget.includes("if (!botMsg.links.length && (data.status === 'provider_unavailable' || data.status === 'error' || !String(data.message || data.answer || data.assistant_reply || '').trim())) botMsg.links = QA_FAILURE_LINKS;"));
check('widget empty-answer text offers retry or look up', widget.includes("'지금은 답을 찾지 못했어요. 질문을 조금 바꿔 다시 물어보거나 아래에서 직접 찾아보세요.'"));

// 3-1) 대안 렌더링을 가짜 DOM으로 실제 실행해 본다(index.html의 함수 원문).
{
  const html = read('index.html');
  const start = html.indexOf('/* v2.02.22 볼리 질문 실패 대안 안내');
  const end = html.indexOf('// 지도 칩(v2.01.58)');
  assert.ok(start > 0 && end > start, 'failure helper block found');
  const src = html.slice(start, end);
  const makeEl = (tag) => ({ tag, className: '', textContent: '', href: '', children: [], handlers: {}, appendChild(c) { this.children.push(c); return c; }, addEventListener(e, fn) { this.handlers[e] = fn; } });
  const doc = { createElement: makeEl };
  let asked = [];
  const submitQuestion = (q) => { asked.push(q); };
  const api = new Function('document', 'submitQuestion', src + '\nreturn { appendAskFailureAlternatives, appendAskRetryButton, ASK_FAILURE_ALTERNATIVES };')(doc, submitQuestion);
  const el = makeEl('div');
  api.appendAskFailureAlternatives(el);
  check('helpers: note is a paragraph with the alternative hint', el.children[0].tag === 'p' && el.children[0].className === 'ask-failure-note' && el.children[0].textContent === '대신 공개 자료에서 직접 찾아볼 수 있어요.');
  const wrap = el.children[1];
  check('helpers: alternatives wrap uses existing link-chip classes', wrap.className === 'msg-links answer-links ask-failure-links');
  check('helpers: three alternative links with labels', wrap.children.length === 3 && wrap.children.map((a) => a.href + '|' + a.textContent).join(',') === 'search.html|지역검색으로 가기,statistics.html|학교 비교로 가기,home.html|둘러보기로 가기');
  check('helpers: link anchors get the answer-link class', wrap.children.every((a) => a.tag === 'a' && a.className === 'service-link answer-link'));
  const retryEl = makeEl('div');
  api.appendAskRetryButton(retryEl, '테스트 질문');
  const btn = retryEl.children[0];
  check('helpers: retry button is a toss-retry button labelled 다시 물어보기', btn.tag === 'button' && btn.className === 'toss-retry' && btn.textContent === '다시 물어보기' && typeof btn.handlers.click === 'function');
  btn.handlers.click();
  check('helpers: retry click re-submits the same question once and disables', asked.length === 1 && asked[0] === '테스트 질문' && btn.disabled === true);
}

// ── 4. 한도 안내 링크 이름을 실제 페이지 이름에 맞춤 ─────────────────────────
// (v2.02.23부터 한도 초과 카드 문구는 정적 HTML이 아니라 스크립트가 만든다 — 링크 이름은 만드는 코드에서 확인한다.)
for (const file of ['index.html', 'school-qa.html']) {
  const html = read(file);
  check(file + ' limit card links match page titles', html.includes('searchLink.href = "search.html";') && html.includes('searchLink.textContent = "지역검색으로 가기";') && html.includes('compareLink.className = "secondary";') && html.includes('compareLink.href = "statistics.html";') && html.includes('compareLink.textContent = "학교 비교로 가기";') && !html.includes('학교 검색으로 가기</a>') && !html.includes('통계 보러 가기</a>'));
}

// ── 5. 캐시 키 v202222 (변경한 위젯 스크립트만) ─────────────────────────────
{
  const withWidgetNew = htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=20261228-v202233b'));
  const withWidgetOld = htmlFiles.filter((f) => read(f).includes('js/beagu-bolly-widget-v1.js?v=20261226-v202228i'));
  check('widget cache key v202222 across 45 pages', withWidgetNew.length === 45 && withWidgetOld.length === 0); // v2.02.28f: privacy·terms 신설로 41→43 · v2.02.28l: participate 신설 44
  check('unchanged toss engine keeps v202221 key', read('index.html').includes('js/beagu-bolly-toss-v1.js?v=20261228-v202233b') && read('school-qa.html').includes('js/beagu-bolly-toss-v1.js?v=20261228-v202233b') && widget.includes('/js/beagu-bolly-toss-v1.js?v=20261228-v202233b'));
  check('index/school-qa still reference no widget script (widget excluded there)', !read('index.html').includes('beagu-bolly-widget-v1.js') && !read('school-qa.html').includes('beagu-bolly-widget-v1.js'));
}
check('no personal school names in changed chat markup', !read('index.html').includes('명주초') && !read('index.html').includes('유천초') && !read('school-qa.html').includes('명주초') && !read('school-qa.html').includes('유천초'));

console.log('PASS: v2.02.22 first-visit noscript · terminology · failure alternatives (' + passed + ' checks)');
