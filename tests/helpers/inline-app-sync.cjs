'use strict';
/*
 * v2.02.45(석담님 지시 #69158) — index.html 「오늘의 한 줄」 상자 삭제.
 *   index.html 만 카드를 지웠고 school-qa.html 은 이번 지시 범위 밖이라 그대로 두었으므로,
 *   두 기본대화 페이지의 인라인 앱(<script>"use strict";…</script>)은 「오늘의 한 줄」 조각만큼만 다르다.
 *   기존 계약 테스트들의 "index.html and school-qa.html inline apps stay in sync" 는
 *   아래 normalizeInlineApp 으로 그 조각(양쪽에 있으면)을 걷어 낸 뒤 나머지가 완전히 같은지 본다.
 *   → 카드와 무관한 인라인 앱 계약은 여전히 두 페이지가 글자 하나까지 같아야 통과한다.
 */
const SCRIPT_RE = /<script>\n"use strict";([\s\S]*?)<\/script>/;

function normalizeInlineApp(js) {
  let out = String(js).replace(' (school-qa.html과 같은 계약)', '');
  // 1) 「오늘의 한 줄」 요소 참조 3줄
  out = out.replace(
    'const todayDateEl = document.getElementById("today-date");\n' +
    'const todayLineEl = document.getElementById("today-line");\n' +
    'const todayAskButton = document.getElementById("today-ask");\n',
    '');
  // 2) 토스 중 칩 잠금 셀렉터의 #today-ask
  out = out.replace(', #chat-view #today-ask");', '");');
  // 3) 「오늘의 한 줄」 질문 목록·날짜 선택·클릭 리스너 블록
  const startMark = '/* 오늘의 한 줄 — 서버 없이 가능한 범위만 구현한다.';
  const endMark = 'if (todayAskButton) todayAskButton.addEventListener("click", () => {\n  submitQuestion(todayAskButton.dataset.question || "");\n});\n\n';
  const start = out.indexOf(startMark);
  if (start !== -1) {
    const end = out.indexOf(endMark, start);
    if (end !== -1) out = out.slice(0, start) + out.slice(end + endMark.length);
  }
  return out;
}

function inlineApp(html) {
  const m = String(html).match(SCRIPT_RE);
  if (!m) return null;
  return normalizeInlineApp(m[1]);
}

function inlineAppsInSync(indexHtml, schoolQaHtml) {
  const a = inlineApp(indexHtml);
  const b = inlineApp(schoolQaHtml);
  return !!a && a === b;
}

module.exports = { normalizeInlineApp, inlineApp, inlineAppsInSync };
