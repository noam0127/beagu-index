'use strict';
/*
 * v2.02.45 로컬 후보(2027-01-01) — 석담님 지시 #69158(index.html)·#69343(school-qa.html) 정적 계약.
 *   두 기본대화 페이지 볼리 아래 노란 배지 「오늘의 한 줄」 상자(카드) 전체 삭제 —
 *   카드 HTML·CSS(.today-*)·JS(TODAY_LINES·renderTodayLine·클릭)과 그 카드에만 쓰이던 #today-ask 참조를 깔끔히 제거.
 *   공용 JS/CSS·DB 는 건드리지 않는다.
 *   삭제 뒤 볼리 말풍선 바로 아래 「이렇게 물어봐도 좋아요」 라벨·예시 칩이 자연스러운 여백으로 붙는다.
 *   (예시 칩 `data-kind="daily"` 스타일은 js/beagu-chat-example-space-v1.js 의 「일상」 칩이 계속 쓰므로 유지.)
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

const PAGES = ['index.html', 'school-qa.html'];

for (const page of PAGES) {
  const html = read(page);

  // ── 1. 「오늘의 한 줄」 상자 텍스트·노드 완전 삭제 ────────────────────────────
  {
    check(page + ': 「오늘의 한 줄」 텍스트 0', !html.includes('오늘의 한 줄'));
    check(page + ': 「이 질문으로 시작하기 →」 버튼 문구 0', !html.includes('이 질문으로 시작하기'));
    check(page + ': 「날짜마다 바뀌는 질문이에요 · 누르면 질문 1회가 사용돼요」 안내 문구 0', !html.includes('날짜마다 바뀌는 질문') && !html.includes('누르면 질문 1회가 사용돼요'));
    check(page + ': 카드 요소 id·class(today-card/head/badge/date/line/foot/ask/note) 0', !/\btoday-(card|head|badge|date|line|foot|ask|note)\b/.test(html) && !/id="today-(card|date|line|ask)"/.test(html));
    check(page + ': TODAY_LINES·renderTodayLine·todayLineEl·todayAskButton·todayDateEl 0', !/TODAY_LINES|renderTodayLine|todayLineEl|todayAskButton|todayDateEl/.test(html));
    check(page + ': 「오늘의 한 줄」 개발 주석 잔재 0', !html.includes('날짜 기반 결정적 질문') && !html.includes('서버 없이 가능한 범위만 구현') && !html.includes('오늘의 학교·지역'));
  }

  // ── 2. 삭제 뒤 첫 화면: 볼리 말풍선 → 「이렇게 물어봐도 좋아요」 라벨·예시 칩 ─────────
  {
    const resumeEnd = html.indexOf('<button type="button" class="resume-button" id="resume-button">열기 →</button>');
    const resumeButtonLen = '<button type="button" class="resume-button" id="resume-button">열기 →</button>'.length;
    const labelAt = html.indexOf('<p class="examples-label">이렇게 물어봐도 좋아요</p>');
    const examplesAt = html.indexOf('<div class="examples" id="examples">');
    const between = resumeEnd > 0 ? html.slice(resumeEnd + resumeButtonLen, labelAt) : '';
    check(page + ': 이어가기 카드 다음이 곧바로 「이렇게 물어봐도 좋아요」 라벨', resumeEnd > 0 && labelAt > resumeEnd && between.replace(/<\/div>/g, '').trim() === '', { between });
    check(page + ': 라벨 바로 아래 예시 칩 목록(#examples) 유지 · 칩 10개', labelAt > 0 && examplesAt > labelAt && (html.slice(examplesAt, html.indexOf('</div>', examplesAt)).match(/<button type="button" data-kind=/g) || []).length === 10);
    check(page + ': CSS 기본 라벨 여백 20px 유지(모바일) · 데스크탑 라벨 여백 14px', html.includes('.examples-label { margin: 20px 0 0;') && html.includes('.examples-label{margin-top:14px}'));
  }

  // ── 3. 토스 중 칩 잠금에서 #today-ask 참조 제거 ─────────────────────────────
  {
    check(page + ': CSS 토스 중 칩 잠금은 예시 버튼·후속 칩만', html.includes('.chat.toss-active .examples button,\n  .chat.toss-active .follow-up-chip { pointer-events: none; opacity: .45; filter: grayscale(.35); }') && !html.includes('.chat.toss-active #today-ask'));
    check(page + ': setChatChipsTossLocked 셀렉터에 #today-ask 없음', html.includes('const chips = document.querySelectorAll("#chat-view .examples button, #chat-view .follow-up-chip");') && !html.includes('#chat-view #today-ask'));
    check(page + ': prefers-reduced-motion 목록에서 today-card·today-ask 제거', !html.includes('.today-card') && !html.includes('.today-ask'));
    check(page + ': 「오늘 남은 질문 배지」 주석에서 「오늘의 한 줄 카드」 언급 제거', html.includes('/* 오늘 남은 질문 배지 — 입력창 안 왼쪽 아래에 조용히 붙는다 */') && !html.includes('오늘의 한 줄 카드와 겹치지 않는다'));
  }

  // ── 4. 예시 칩 kind `daily` 스타일은 「일상」 칩이 계속 쓰므로 유지 ─────────────
  {
    check(page + ': 예시 칩 daily(일상) 스타일 유지 · 예시 공간 JS 의 daily kind 와 짝', html.includes('.examples button[data-kind="daily"] .chip-kind { color: #9d174d; background: rgba(244, 114, 182, .16); }') && read('js/beagu-chat-example-space-v1.js').includes("daily: '일상'"));
  }
}

// ── 5. 두 페이지 인라인 앱은 「오늘의 한 줄」과 무관한 부분까지 글자 하나 같다 ────────
{
  const re = /<script>\n"use strict";([\s\S]*?)<\/script>/;
  const a = read('index.html').match(re)[1].replace(' (school-qa.html과 같은 계약)', '');
  const b = read('school-qa.html').match(re)[1];
  check('index.html and school-qa.html inline apps stay in sync (주석 한 줄 차이만)', a === b);
}

// ── 6. 공용 JS 는 그대로 ─────────────────────────────────────────────────────
{
  for (const f of fs.readdirSync(path.join(root, 'js')).filter((x) => x.endsWith('.js'))) {
    const src = read('js/' + f);
    if (/today-ask|today-card|TODAY_LINES|renderTodayLine|오늘의 한 줄/.test(src)) { check('공용 JS ' + f + ' 에 이번 삭제 대상 없음', false); }
  }
  passed += 1; // 공용 JS 검사 통과
}

console.log('PASS: v20270101 no-daily-line contract (' + passed + ' checks)');
