'use strict';
/*
 * v2.02.45 로컬 후보(2027-01-01) — 석담님 지시 #69158 정적 계약.
 *   index.html 볼리 아래 노란 배지 「오늘의 한 줄」 상자(카드) 전체 삭제 — 카드 HTML·CSS·JS(질문 목록·날짜 선택·클릭)과
 *   그 카드에만 쓰이던 #today-ask 참조를 깔끔히 제거. 다른 페이지(school-qa.html)·공용 JS/CSS·DB 는 건드리지 않는다.
 *   삭제 뒤 볼리 말풍선 바로 아래 「이렇게 물어봐도 좋아요」 라벨·예시 칩이 자연스러운 여백으로 붙는다.
 * 브라우저 실측은 tests/v20270101-no-daily-line-browser.cjs.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra).slice(0, 500) : '')); assert.ok(cond, name); }
  passed += 1;
};

const html = read('index.html');

// ── 1. 「오늘의 한 줄」 상자 텍스트·노드 완전 삭제 ──────────────────────────────
{
  check('index.html: 「오늘의 한 줄」 텍스트 0', !html.includes('오늘의 한 줄'));
  check('index.html: 「이 질문으로 시작하기 →」 버튼 문구 0', !html.includes('이 질문으로 시작하기'));
  check('index.html: 「날짜마다 바뀌는 질문이에요 · 누르면 질문 1회가 사용돼요」 안내 문구 0', !html.includes('날짜마다 바뀌는 질문') && !html.includes('누르면 질문 1회가 사용돼요'));
  check('index.html: 카드 요소 id·class(today-card/head/badge/date/line/foot/ask/note) 0', !/\btoday-(card|head|badge|date|line|foot|ask|note)\b/.test(html) && !/id="today-(card|date|line|ask)"/.test(html));
  check('index.html: TODAY_LINES·renderTodayLine·todayLineEl·todayAskButton·todayDateEl 0', !/TODAY_LINES|renderTodayLine|todayLineEl|todayAskButton|todayDateEl/.test(html));
}

// ── 2. 삭제 뒤 첫 화면: 볼리 말풍선 → 「이렇게 물어봐도 좋아요」 라벨·예시 칩 ─────────
{
  const resumeEnd = html.indexOf('<button type="button" class="resume-button" id="resume-button">열기 →</button>');
  const resumeButtonLen = '<button type="button" class="resume-button" id="resume-button">열기 →</button>'.length;
  const labelAt = html.indexOf('<p class="examples-label">이렇게 물어봐도 좋아요</p>');
  const examplesAt = html.indexOf('<div class="examples" id="examples">');
  const between = resumeEnd > 0 ? html.slice(resumeEnd + resumeButtonLen, labelAt) : '';
  check('index.html: 이어가기 카드 다음이 곧바로 「이렇게 물어봐도 좋아요」 라벨', resumeEnd > 0 && labelAt > resumeEnd && between.replace(/<\/div>/g, '').trim() === '', { between });
  check('index.html: 라벨 바로 아래 예시 칩 목록(#examples) 유지 · 칩 10개', labelAt > 0 && examplesAt > labelAt && (html.slice(examplesAt, html.indexOf('</div>', examplesAt)).match(/<button type="button" data-kind=/g) || []).length === 10);
  check('index.html: CSS 기본 라벨 여백 20px 유지(모바일) · 데스크탑 라벨 여백 14px', html.includes('.examples-label { margin: 20px 0 0;') && html.includes('.examples-label{margin-top:14px}'));
}

// ── 3. 토스 중 칩 잠금에서 #today-ask 참조 제거(index 만) ────────────────────────
{
  check('index.html: CSS 토스 중 칩 잠금은 예시 버튼·후속 칩만', html.includes('.chat.toss-active .examples button,\n  .chat.toss-active .follow-up-chip { pointer-events: none; opacity: .45; filter: grayscale(.35); }') && !html.includes('.chat.toss-active #today-ask'));
  check('index.html: setChatChipsTossLocked 셀렉터에 #today-ask 없음', html.includes('const chips = document.querySelectorAll("#chat-view .examples button, #chat-view .follow-up-chip");') && !html.includes('#chat-view #today-ask'));
  check('index.html: prefers-reduced-motion 목록에서 today-card·today-ask 제거', !html.includes('.today-card') && !html.includes('.today-ask'));
}

// ── 4. 다른 페이지·공용 자산은 그대로 ────────────────────────────────────────
{
  const qa = read('school-qa.html');
  check('school-qa.html 은 이번 지시 범위 밖 — 「오늘의 한 줄」 카드 그대로', qa.includes('오늘의 한 줄') && qa.includes('id="today-card"') && qa.includes('id="today-ask"'));
  for (const f of fs.readdirSync(path.join(root, 'js')).filter((x) => x.endsWith('.js'))) {
    const src = read('js/' + f);
    if (/today-ask|today-card|TODAY_LINES|renderTodayLine|오늘의 한 줄/.test(src)) { check('공용 JS ' + f + ' 에 이번 삭제 대상 없음', false); }
  }
  passed += 1; // 공용 JS 검사 통과
}

console.log('PASS: v20270101 no-daily-line contract (' + passed + ' checks)');
