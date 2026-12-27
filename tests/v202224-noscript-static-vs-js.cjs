'use strict';
/*
 * v2.02.24 「안내를 가르는 코트」 계약 검증 (브라우저·네트워크 없음)
 *  · 백로그 30(공유 노트 274 · 닷 웹탐험 011) — noscript 안내가 JavaScript가 필요한 기능까지
 *    스크립트 없이 열람 가능한 것처럼 읽히던 문제.
 *    - index.html·school-qa.html·home.html의 <noscript>에서 「스크립트 없이도 공개 자료는 아래에서
 *      볼 수 있어요」를 지우고, 정적 문서(guide.html · faq.html · [home] guide-start.html)와
 *      JavaScript가 필요한 기능(search · statistics · survey · member-card · home/index)을 구분한다.
 *    - 링크 404 없음, 기존 실패 대안 링크(ASK_FAILURE_ALTERNATIVES · QA_FAILURE_LINKS) 무변경.
 *    - JS가 켜진 정상 화면에는 <noscript>가 렌더되지 않으므로 영향 없음(문구·구조만 바뀜).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(root, p));
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const noscriptOf = (html) => {
  const a = html.indexOf('<noscript>');
  const b = html.indexOf('</noscript>');
  assert.ok(a >= 0 && b > a, 'noscript block present');
  return html.slice(a, b + '</noscript>'.length);
};
const hrefsOf = (s) => Array.from(s.matchAll(/href="([^"]+)"/g), (m) => m[1]);

// ── 1. index.html · school-qa.html — 정적 문서 / JS 기능 구분 ────────────────
for (const file of ['index.html', 'school-qa.html']) {
  const html = read(file);
  check(file + ' has noscript right after <body>', html.includes('</head>\n<body>\n<noscript>'));
  const ns = noscriptOf(html);
  // 옛 문구가 사라졌다
  check(file + ' noscript drops old "공개 자료는 아래에서" claim', !ns.includes('스크립트 없이도 공개 자료는 아래에서 볼 수 있어요') && !ns.includes('공개 자료는 아래에서'));
  check(file + ' "스크립트 없이도" appears only in the static-doc sentence', (ns.match(/스크립트 없이도/g) || []).length === 1 && ns.includes('스크립트 없이도 읽을 수 있는 정적 문서'));
  // 정적 문서 안내
  const sIdx = ns.indexOf('스크립트 없이도 읽을 수 있는 정적 문서');
  const jIdx = ns.indexOf('JavaScript가 필요한 기능');
  check(file + ' noscript separates static docs first, then JS features', sIdx > 0 && jIdx > sIdx);
  const staticGroup = ns.slice(sIdx, jIdx);
  const jsGroup = ns.slice(jIdx);
  for (const href of ['guide.html', 'faq.html']) {
    check(file + ' static-doc group links ' + href, staticGroup.includes('href="' + href + '"'));
  }
  for (const href of ['home.html', 'search.html', 'statistics.html', 'survey.html', 'member-card.html']) {
    check(file + ' JS-feature group links ' + href, jsGroup.includes('href="' + href + '"'));
  }
  for (const href of ['search.html', 'statistics.html', 'survey.html', 'member-card.html', 'home.html']) {
    check(file + ' JS feature ' + href + ' is not listed as a static doc', !staticGroup.includes('href="' + href + '"'));
  }
  for (const href of ['guide.html', 'faq.html']) {
    check(file + ' static doc ' + href + ' is not listed as a JS feature', !jsGroup.includes('href="' + href + '"'));
  }
  check(file + ' JS-feature group says to turn JavaScript on', jsGroup.includes('JavaScript를 켜고 이용해 주세요'));
  check(file + ' noscript keeps the JavaScript-needed explanation', ns.includes('JavaScript를 켜야 나타나요'));
  check(file + ' noscript keeps 볼리 question examples', ns.includes('OO초는 어떤 학교야?') && ns.includes('전보 전에 꼭 봐야 할 지표가 뭐야?'));
  check(file + ' noscript has no personal school names', !ns.includes('명주초') && !ns.includes('유천초'));
  check(file + ' noscript does not use ids or scripts', !ns.includes('id=') && !ns.includes('<script'));
  // 링크 404 없음
  for (const href of hrefsOf(ns)) {
    check(file + ' noscript link target exists ' + href, exists(href));
  }
}

// ── 2. home.html — 정적 문서(처음 3분 포함) / JS 기능 구분 ──────────────────
{
  const html = read('home.html');
  check('home.html has noscript after the level-state header (before main)', html.includes('aria-label="인증 상태 확인 중">확인 중</a></div>\n<noscript>') && html.indexOf('<noscript>') < html.indexOf('<main class="container"'));
  const ns = noscriptOf(html);
  check('home noscript drops old "스크립트 없이도 아래에서" claim', !ns.includes('스크립트 없이도 아래에서 공개 자료를 볼 수 있어요') && !ns.includes('아래에서 공개 자료를'));
  check('home "스크립트 없이도" appears only in the static-doc sentence', (ns.match(/스크립트 없이도/g) || []).length === 1 && ns.includes('스크립트 없이도 읽을 수 있는 정적 문서'));
  check('home noscript describes 둘러보기 and the survey', ns.includes('둘러보기 — 전보를 앞두고 다음 학교를 찾는 곳') && ns.includes('교직문화·교사 근무환경 조사'));
  const sIdx = ns.indexOf('스크립트 없이도 읽을 수 있는 정적 문서');
  const jIdx = ns.indexOf('JavaScript가 필요한 기능');
  check('home noscript separates static docs first, then JS features', sIdx > 0 && jIdx > sIdx);
  const staticGroup = ns.slice(sIdx, jIdx);
  const jsGroup = ns.slice(jIdx);
  for (const href of ['guide.html', 'guide-start.html', 'faq.html']) {
    check('home static-doc group links ' + href, staticGroup.includes('href="' + href + '"'));
  }
  for (const href of ['index.html', 'search.html', 'statistics.html', 'survey.html', 'member-card.html']) {
    check('home JS-feature group links ' + href, jsGroup.includes('href="' + href + '"'));
  }
  for (const href of ['index.html', 'search.html', 'statistics.html', 'survey.html', 'member-card.html']) {
    check('home JS feature ' + href + ' is not listed as a static doc', !staticGroup.includes('href="' + href + '"'));
  }
  for (const href of ['guide.html', 'guide-start.html', 'faq.html']) {
    check('home static doc ' + href + ' is not listed as a JS feature', !jsGroup.includes('href="' + href + '"'));
  }
  check('home JS-feature group says to turn JavaScript on', jsGroup.includes('JavaScript를 켜고 이용해 주세요'));
  check('home noscript has no personal school names', !ns.includes('명주초') && !ns.includes('유천초'));
  check('home noscript does not use ids or scripts', !ns.includes('id=') && !ns.includes('<script'));
  // 기존 링크 8개 모두 유지 + 링크 404 없음
  for (const href of ['index.html', 'search.html', 'statistics.html', 'survey.html', 'guide.html', 'guide-start.html', 'faq.html', 'member-card.html']) {
    check('home noscript keeps link ' + href, ns.includes('href="' + href + '"'));
  }
  for (const href of hrefsOf(ns)) {
    check('home noscript link target exists ' + href, exists(href));
  }
  // reviewed 되돌리기 접두부(tests/helpers/unified-discovery-contract.cjs)와 일치
  check('home noscript keeps reviewed prefix for unified-discovery helper', ns.startsWith('<noscript><div style="max-width:760px;margin:0 auto;padding:16px 18px;font-family:system-ui,sans-serif;line-height:1.6;color:#173552"><h1 style="font-size:20px">둘러보기 — 전보를 앞두고 다음 학교를 찾는 곳</h1>'));
  check('home.html keeps its existing skip link and level state', html.includes('class="beagu-skip-link"') && html.includes('id="beaguLevelState"'));
}

// ── 3. 정적 문서는 스크립트 없이도 본문을 읽을 수 있다(안내의 사실 근거) ─────
function staticText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
{
  const g = staticText(read('guide.html'));
  check('guide.html static text has the guide body', g.includes('배구지수 실전 가이드') && g.includes('가이드 목차'));
  const f = staticText(read('faq.html'));
  check('faq.html static text has the FAQ body', f.includes('자주 묻는 질문 14가지') && f.includes('백분위는 무엇을 뜻하나요?'));
  const gs = staticText(read('guide-start.html'));
  check('guide-start.html static text has the 3-minute guide body', gs.includes('처음 3분, 이 순서로 눌러 보세요') && gs.includes('우리 동네부터 좁혀 가요'));
}
// JS가 필요한 기능 쪽은 실제로 스크립트가 내용을 채운다(안내의 사실 근거).
{
  const search = read('search.html');
  check('search.html results are JS-driven (empty static result containers)', search.includes('id="resultList"') || search.includes('id="results"') || /결과 수/.test(search));
  const stats = read('statistics.html');
  check('statistics.html compare results are JS-driven (hidden container)', stats.includes('compareResults') && stats.includes('hidden'));
  const survey = read('survey.html');
  check('survey.html participation counts are JS-driven', survey.includes('기록을 불러오고 있습니다') && survey.includes('loadCounts()'));
}

// ── 4. JS 켜진 기능·실패 대안 링크는 무변경 ─────────────────────────────────
for (const file of ['index.html', 'school-qa.html']) {
  const html = read(file);
  check(file + ' declares ASK_FAILURE_ALTERNATIVES unchanged', html.includes('const ASK_FAILURE_ALTERNATIVES = [') && html.includes('["search.html", "지역검색으로 가기"]') && html.includes('["statistics.html", "학교 비교로 가기"]') && html.includes('["home.html", "둘러보기로 가기"]'));
  check(file + ' keeps appendAskFailureAlternatives helper', html.includes('function appendAskFailureAlternatives(el) {') && html.includes('note.textContent = "대신 공개 자료에서 직접 찾아볼 수 있어요.";'));
  for (const href of ['search.html', 'statistics.html', 'home.html']) {
    check(file + ' failure alternative target exists ' + href, exists(href));
  }
}
{
  const widget = read('js/beagu-bolly-widget-v1.js');
  check('widget declares QA_FAILURE_LINKS unchanged', widget.includes('const QA_FAILURE_LINKS = [') && widget.includes("{ label: '지역검색', href: '/search.html' }") && widget.includes("{ label: '학교 비교', href: '/statistics.html' }") && widget.includes("{ label: '둘러보기', href: '/home.html' }"));
  for (const p of ['search.html', 'statistics.html', 'home.html']) {
    check('widget failure link target exists ' + p, exists(p));
  }
}

// ── 5. 외부 JS·CSS 캐시 키 변경 없음(HTML만 바뀜) ─────────────────────────
check('no cache-key bump for the widget (v202228p stays)', read('home.html').includes('js/beagu-bolly-widget-v1.js?v=20261227-v202228p') || !read('home.html').includes('beagu-bolly-widget-v1.js'));
check('school-qa/home search page keep existing script references', read('home.html').includes('js/unified-discovery-v1.js'));

console.log('PASS: v2.02.24 noscript static docs vs JS features (' + passed + ' checks)');
