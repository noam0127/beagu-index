'use strict';
/*
 * v2.02.16 홈 예시 질문 — 공개 소스 개인 관련 학교명 제거 계약 (정적 검사, 브라우저·네트워크 없음)
 *
 *  · 공개 페이지(index.html·school-qa.html)·번들(js/)·정적 예시 JSON(data/*.json)·
 *    기본 목록(fallback)에 특정 학교 이름 차단 목록이나 운영자와의 관계를 설명하는 주석이 없다.
 *  · 유니코드로 이스케이프된 한글(\uXXXX)이 공개 소스에 없다 — 이스케이프로 이름을 숨기지 않는다.
 *  · 공개 페이지에 나오는 학교 이름 모양 토큰은 승인된 예시 풀(정적 JSON school 항목) 안에만 있다.
 *  · 클라이언트는 승인된 원천(supabase·json·fallback)만 신뢰하고 브라우저 저장소 목록은 그리지 않는다.
 *  · 검사에는 합성 이름(가온초)만 쓴다 — 실제 학교 실명은 이 파일에도 적지 않는다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => {
  assert.ok(cond, name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : ''));
  passed += 1;
};

const SYNTHETIC = '가온초';
const schoolTokens = (text) => [...new Set(String(text).match(/[가-힣]{1,12}(?:초등학교|초교|초)/g) || [])];
function escapedHangulCodes(text) {
  const out = [];
  for (const m of String(text).matchAll(/\\u([0-9a-fA-F]{4})/g)) {
    const code = parseInt(m[1], 16);
    if (code >= 0xAC00 && code <= 0xD7A3) out.push(m[0]);
  }
  for (const m of String(text).matchAll(/\\u\{([0-9a-fA-F]+)\}/g)) {
    const code = parseInt(m[1], 16);
    if (code >= 0xAC00 && code <= 0xDFFF) out.push(m[0]);
  }
  return out;
}
const BLOCKLIST_SYMBOL = 'HOME_EXAMPLE_BLOCKED_SCHOOLS';
const RELATION_WORDING = /석담|개인\s*학교|개인학교|본인\s*학교|내\s*학교|운영자의?\s*학교/;

// ── 1. 승인된 예시 풀(정적 JSON school 항목) ────────────────────────────────
const dataText = read('data/bolly-home-examples-v1.json');
const dataDoc = JSON.parse(dataText);
const dataItems = dataDoc.items;
const approved = new Set();
for (const it of dataItems) if (it.kind === 'school') for (const tok of schoolTokens(it.label + ' ' + it.question)) approved.add(tok);
check('approved example school pool has 6 public schools', approved.size === 6, [...approved]);
check('approved pool carries no synthetic name', ![...approved].some((t) => t.includes(SYNTHETIC)));
check('approved pool has 46 items with pinned member 2', dataItems.length === 46 && dataItems.filter((it) => it.pinned).length === 2);

// ── 2. 정적 예시 JSON: 민감 문자열·이스케이프·관계 주석 없음 ─────────────────
check('examples json has no unicode-escaped Hangul', escapedHangulCodes(dataText).length === 0);
check('examples json has no blocklist symbol', !dataText.includes(BLOCKLIST_SYMBOL) && !dataText.includes('BLOCKED_SCHOOLS'));
check('examples json has no owner-relation wording', !RELATION_WORDING.test(dataText));
check('examples json school tokens are all approved', schoolTokens(dataText).every((tok) => approved.has(tok)), schoolTokens(dataText));
check('examples json has no synthetic name', !dataText.includes(SYNTHETIC));

// ── 3. 기본 대화 페이지 두 곳 ────────────────────────────────────────────────
for (const file of ['index.html', 'school-qa.html']) {
  const html = read(file);
  check(file + ' has no blocklist symbol', !html.includes(BLOCKLIST_SYMBOL) && !html.includes('BLOCKED_SCHOOLS'));
  check(file + ' has no unicode-escaped Hangul', escapedHangulCodes(html).length === 0, escapedHangulCodes(html).slice(0, 5));
  check(file + ' has no owner-relation wording', !RELATION_WORDING.test(html) && !html.includes('석담'));
  check(file + ' has no synthetic school name', !html.includes(SYNTHETIC));
  check(file + ' school tokens are all approved example schools', schoolTokens(html).every((tok) => approved.has(tok)), schoolTokens(html));

  const start = html.indexOf('홈 예시 질문 칩');
  const end = html.indexOf('refreshHomeExamples();', start);
  check(file + ' examples block found', start > 0 && end > start);
  const block = html.slice(start, end + 'refreshHomeExamples();'.length);
  check(file + ' examples block has no storage source', !/localStorage|sessionStorage/.test(block));
  check(file + ' examples block has no per-school exclusion', !/BLOCKED|blocked|금지|제외|빼고/.test(block));
  check(file + ' examples block trusts approved sources only', block.includes('const HOME_EXAMPLE_SOURCES = ["supabase", "json", "fallback"];') &&
    block.includes('if (!HOME_EXAMPLE_SOURCES.includes(source)) return false;'));
  check(file + ' examples block keeps generic validation', block.includes('HOME_EXAMPLE_PLAN.every(([kind, need]) => (pools[kind] || 0) >= need)') &&
    block.includes('function homeExampleCleanText(value, max)') && block.includes('if (!label || !question) continue;'));

  const fbMatch = block.match(/const HOME_EXAMPLE_FALLBACK_ITEMS = \[([\s\S]*?)\n\];/);
  check(file + ' embedded fallback list found', !!fbMatch);
  const fbItems = [...fbMatch[1].matchAll(/\{ kind: "([a-z]+)", label: "((?:[^"\\]|\\.)*)", question: "((?:[^"\\]|\\.)*)"([^}]*)\}/g)]
    .map((m) => ({ kind: m[1], label: JSON.parse('"' + m[2] + '"'), question: JSON.parse('"' + m[3] + '"'), pinned: /pinned: true/.test(m[4]) }));
  const key = (it) => [it.kind, it.label, it.question, it.pinned ? '1' : '0'].join('|');
  const dataKeys = new Set(dataItems.map(key));
  const fbKeys = new Set(fbItems.map(key));
  check(file + ' fallback items equal approved static pool', fbItems.length === dataItems.length &&
    [...fbKeys].every((k) => dataKeys.has(k)) && [...dataKeys].every((k) => fbKeys.has(k)), fbItems.length);
  check(file + ' fallback has no synthetic school', !fbMatch[1].includes(SYNTHETIC));
  check(file + ' fallback school tokens are all approved', schoolTokens(fbMatch[1]).every((tok) => approved.has(tok)), schoolTokens(fbMatch[1]));
}

// ── 4. 공개 번들 js/ ─────────────────────────────────────────────────────────
const jsFiles = fs.readdirSync(path.join(root, 'js')).filter((f) => /\.(js|mjs)$/.test(f));
check('js bundle list read', jsFiles.length > 20, jsFiles.length);
for (const f of jsFiles) {
  const t = read('js/' + f);
  check('js/' + f + ' has no blocklist symbol', !t.includes(BLOCKLIST_SYMBOL) && !t.includes('BLOCKED_SCHOOLS'));
  const esc = escapedHangulCodes(t);
  check('js/' + f + ' has no unicode-escaped Hangul', esc.length === 0, esc.slice(0, 5));
}

// ── 5. 그 밖의 공개 HTML ────────────────────────────────────────────────────
const htmlFiles = fs.readdirSync(path.join(root)).filter((f) => f.endsWith('.html'));
check('html page list read', htmlFiles.length > 30, htmlFiles.length);
for (const f of htmlFiles) {
  const t = read(f);
  check(f + ' has no blocklist symbol', !t.includes(BLOCKLIST_SYMBOL) && !t.includes('BLOCKED_SCHOOLS'));
  const esc = escapedHangulCodes(t);
  check(f + ' has no unicode-escaped Hangul', esc.length === 0, esc.slice(0, 5));
}

// ── 6. 나머지 공개 데이터 JSON(data/*.json) ─────────────────────────────────
// 전국 학교 명부(percentiles·public-compare-school-directory 등)에는 모든 학교 이름이
// 정상 데이터로 들어 있으므로 학교 이름 목록 검사는 하지 않고, 이스케이프·차단 목록만 본다.
const jsonFiles = fs.readdirSync(path.join(root, 'data')).filter((f) => f.endsWith('.json'));
check('data json list read', jsonFiles.length >= 15, jsonFiles.length);
for (const f of jsonFiles) {
  const t = read('data/' + f);
  check('data/' + f + ' has no blocklist symbol', !t.includes(BLOCKLIST_SYMBOL));
  const esc = escapedHangulCodes(t);
  check('data/' + f + ' has no unicode-escaped Hangul', esc.length === 0, esc.slice(0, 5));
}

console.log('PASS: bolly home examples privacy v2.02.16 (' + passed + ' checks)');
