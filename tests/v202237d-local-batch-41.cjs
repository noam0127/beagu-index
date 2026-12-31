'use strict';
/*
 * v2.02.37d 로컬 배치 41차 계약 검증 (2026-12-30 · 로컬 커밋만, 정오 통합 배포 대기)
 *  관리자 직접 지시(qa_questions #3254, 06:55:27 KST) 「관리자 응답 1~2명 예시질문 삭제」
 *
 *  1) 홈·학교QA 예시질문 풀(data/bolly-home-examples-v1.json)과 두 페이지 인라인 폴백에서
 *     「응답이 1~2명뿐인데 믿을 수 있나요?」(구 tip-05) 항목 삭제 — 46 → 45개.
 *  2) js/school-qa-core.mjs SERVICE_FAQ_EXTRAS 후속 질문(followUps) 칩 9곳에서도 같은 질문 삭제.
 *     단, 사용자가 직접 타이핑해 물었을 때 답하는 SERVICE_FAQ small-sample 본문·규칙 매칭은 유지.
 *  3) 두 페이지 인라인 앱 동기(같은 내용) · 폴백 = 정적 JSON.
 *  4) 공개 HTML·js 번들 어디에도 그 예시질문 문자열이 화면 칩으로 남아 있지 않다
 *     (school-qa-core.mjs 의 small-sample FAQ 제목 1곳만 남는다 — 레거시 테스트·문서용 사본).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); }
  passed += 1;
};

const TARGET = '응답이 1~2명뿐인데';
const TARGET_Q = '응답이 1~2명뿐인데 믿을 수 있나요?';

// ── 1. 정적 예시 JSON ───────────────────────────────────────────────────────────
{
  const doc = JSON.parse(read('data/bolly-home-examples-v1.json'));
  const items = doc.items;
  check('data: schema 1 · version 유지', doc.schema === 1 && doc.version === 'v2.02.12');
  check('data: 44 items (46 → 45 → 44, tip-05·tip-04 삭제)', items.length === 44, items.length);
  check('data: 대상 질문 항목 없음', !items.some((it) => String(it.label).includes(TARGET) || String(it.question).includes(TARGET) || it.id === 'tip-05' || it.id === 'tip-04'));
  check('data: 전체 텍스트에 대상 질문 없음', !JSON.stringify(doc).includes(TARGET));
  const counts = {};
  for (const it of items) counts[it.kind] = (counts[it.kind] || 0) + 1;
  check('data: 종류별 개수 (school 6 · transfer 8 · tip 8 · guide 5 · region 16 · member 2)', counts.school === 6 && counts.transfer === 8 && counts.tip === 7 && counts.guide === 5 && counts.region === 16 && counts.member === 2, counts);
  check('data: 회전 비율 plan 충족 (school1 transfer1 tip2 guide1 region3)', (counts.school >= 1 && counts.transfer >= 1 && counts.tip >= 2 && counts.guide >= 1 && counts.region >= 3));
  check('data: id 고유 · sort_order 고유 · pinned 회원증 2', new Set(items.map((it) => it.id)).size === 44 && new Set(items.map((it) => it.sort_order)).size === 44 && items.filter((it) => it.pinned).length === 2);
  check('data: 남은 tip 항목 id (tip-01~03, 06~09)', ['tip-01', 'tip-02', 'tip-03', 'tip-06', 'tip-08', 'tip-09'].every((id) => items.some((it) => it.id === id)) && !items.some((it) => it.id === 'tip-04'));
}

// ── 2. 두 페이지 인라인 폴백 + 동기 ─────────────────────────────────────────────
{
  const dataItems = JSON.parse(read('data/bolly-home-examples-v1.json')).items;
  const key = (it) => [it.kind, it.label, it.question, it.pinned ? '1' : '0'].join('|');
  const dataKeys = new Set(dataItems.map(key));
  for (const file of ['index.html', 'school-qa.html']) {
    const html = read(file);
    check(file + ': 대상 예시질문 문자열 없음', !html.includes(TARGET), html.includes(TARGET));
    const start = html.indexOf('const HOME_EXAMPLE_FALLBACK_ITEMS = [');
    const end = html.indexOf('\n];', start);
    check(file + ': 폴백 목록 블록 찾음', start > 0 && end > start);
    const block = html.slice(start, end);
    const fbItems = [...block.matchAll(/\{ kind: "([a-z]+)", label: "((?:[^"\\]|\\.)*)", question: "((?:[^"\\]|\\.)*)"([^}]*)\}/g)]
      .map((m) => ({ kind: m[1], label: JSON.parse('"' + m[2] + '"'), question: JSON.parse('"' + m[3] + '"'), pinned: /pinned: true/.test(m[4]) }));
    check(file + ': 폴백 44개 = 정적 JSON 과 같은 집합', fbItems.length === 44 && fbItems.length === dataItems.length && fbItems.every((it) => dataKeys.has(key(it))) && [...dataKeys].every((k) => new Set(fbItems.map(key)).has(k)), fbItems.length);
    check(file + ': 폴백 tip 7개', fbItems.filter((it) => it.kind === 'tip').length === 7);
    check(file + ': 폴백에도 tip-05 질문 없음', !fbItems.some((it) => it.label.includes(TARGET) || it.question.includes(TARGET)));
  }
  const a = read('index.html').match(/<script>\n"use strict";([\s\S]*?)<\/script>/)[1].replace(' (school-qa.html과 같은 계약)', '');
  const b = read('school-qa.html').match(/<script>\n"use strict";([\s\S]*?)<\/script>/)[1];
  check('index.html · school-qa.html 인라인 앱 동기 유지', a === b);
}

// ── 3. js/school-qa-core.mjs — followUps 칩 제거 · FAQ 본문/규칙 매칭 유지 ──────
(async () => {
  const core = read('js/school-qa-core.mjs');
  const lines = core.split('\n');
  const targetLines = lines.map((l, i) => [i + 1, l]).filter(([, l]) => l.includes(TARGET));
  check('core: 대상 문자열은 small-sample FAQ 제목 1줄만 남음', targetLines.length === 1 && targetLines[0][1].includes('title: "' + TARGET_Q + '"'), targetLines.map(([n, l]) => n + ':' + l.slice(0, 60)));

  const start = core.indexOf('export const SERVICE_FAQ_EXTRAS');
  const end = core.indexOf('export function buildServiceFaqExtras');
  const extrasBlock = core.slice(start, end);
  check('core: SERVICE_FAQ_EXTRAS 블록에 대상 문자열 0건', start > 0 && end > start && !extrasBlock.includes(TARGET));

  const mod = await import(pathToFileURL(path.join(root, 'js', 'school-qa-core.mjs')).href);
  const extras = mod.SERVICE_FAQ_EXTRAS;
  check('core: SERVICE_FAQ_EXTRAS 42개 키', Object.keys(extras).length === 42, Object.keys(extras).length);
  let fuTarget = 0, bad = 0;
  for (const [k, v] of Object.entries(extras)) {
    if (!Array.isArray(v.followUps)) { bad += 1; continue; }
    const built = mod.buildServiceFaqExtras({ id: k, url: 'methodology.html', urlLabel: '안내' });
    for (const fu of (built.followUps || [])) if (String(fu.label).includes(TARGET) || String(fu.question).includes(TARGET)) fuTarget += 1;
  }
  check('core: buildServiceFaqExtras 후속 칩에 대상 질문 0건 · 형식 이상 0', fuTarget === 0 && bad === 0, { fuTarget, bad });
  check('core: small-sample 자체 후속 칩 2개는 유지(다른 질문)', extras['small-sample'].followUps.length === 2);
  check('core: 칩이 줄어든 항목(percentile 등)은 2개 이상', ['percentile', 'junior-teacher-ratio', 'locked-data', 'history', 'domain-index-guide', 'not-a-ranking', 'unknown-option', 'staff-turnover', 'wrong-data'].every((k) => extras[k].followUps.length === 2));

  // 직접 타이핑한 질문은 여전히 small-sample FAQ 로 답한다 (본문·키워드 유지).
  const faqItem = mod.SERVICE_FAQ.find((x) => x.id === 'small-sample');
  check('core: SERVICE_FAQ small-sample 항목 유지(제목·키워드·답변)', !!faqItem && faqItem.title === TARGET_Q && Array.isArray(faqItem.keywords) && faqItem.keywords.includes('1~2명') && typeof faqItem.answer === 'string' && faqItem.answer.includes('응답이 1~2명이면'));
  for (const q of [TARGET_Q, '응답이 한두 명뿐인데 믿을 수 있나요?', '소표본이라 신뢰할 수 있나요']) {
    const r = mod.matchServiceFaq(q, {});
    check('core: 규칙 매칭 유지 — ' + q, r.ok === true && r.item && r.item.id === 'small-sample');
  }

  // ── 4. 다른 공개 HTML·js 번들에 대상 예시질문 문자열 없음 ─────────────────────
  const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
  const htmlHits = htmlFiles.filter((f) => read(f).includes(TARGET));
  check('공개 HTML(' + htmlFiles.length + ')에 대상 문자열 0건', htmlHits.length === 0, htmlHits);
  const jsFiles = fs.readdirSync(path.join(root, 'js')).filter((f) => /\.(js|mjs)$/.test(f) && f !== 'school-qa-core.mjs');
  const jsHits = jsFiles.filter((f) => read('js/' + f).includes(TARGET));
  check('js/ 번들(' + jsFiles.length + ', school-qa-core 제외)에 대상 문자열 0건', jsHits.length === 0, jsHits);

  console.log('PASS: v202237d local batch 41 (' + passed + ' checks)');
})().catch((err) => { console.error(err); process.exit(1); });
