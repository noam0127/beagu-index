'use strict';
/*
 * v2.02.28r 로컬 배치 17차 계약 검증 (브라우저·네트워크 없음)
 *  1) 우측 하단 떠 있는 YouTube 버튼(a.light-touch-opinion.light-touch-youtube)이
 *     사이트의 어떤 HTML(루트·publications 사본 포함)에도 없다 — search.html · search-lv1.html · statistics.html 제거
 *  2) 그 버튼을 JS가 다른 페이지에 주입하는 경로도 없다 (js/ 어디에도 light-touch-youtube · 채널 루트 링크 없음)
 *  3) 전용 CSS 규칙(a.light-touch-opinion.light-touch-youtube)도 beagu-quiet-home-v1.css에서 제거
 *  4) 헤더 「커뮤니티」 링크(youtube.com/@CaribeManatee/community)는 그대로 유지
 *  5) 플로팅 의견 패널(details.light-touch-opinion · .light-touch-opinion-panel)은 원래 없음 유지
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };
function walk(dir, ext, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, ext, out);
    else if (e.name.endsWith(ext)) out.push(full);
  }
  return out;
}
const rel = (f) => path.relative(root, f).split(path.sep).join('/');

// 1) 저장소 전체 HTML에 떠 있는 YouTube 버튼이 없다
const htmlAll = walk(root, '.html', []);
check('저장소에 HTML 파일이 있다', htmlAll.length > 50);
for (const f of htmlAll) {
  const h = read(rel(f));
  check(rel(f) + ': light-touch-youtube 없음', !h.includes('light-touch-youtube'));
  check(rel(f) + ': 채널 루트 링크(<a href="https://www.youtube.com/@CaribeManatee">) 없음', !h.includes('href="https://www.youtube.com/@CaribeManatee"'));
}
const targets = ['search.html', 'search-lv1.html', 'statistics.html', 'challenge.html'];
for (const p of targets) {
  const h = read(p);
  check(p + ': 플로팅 의견 패널 없음', !/<details class="light-touch-opinion">|class="light-touch-opinion-panel"/.test(h));
  check(p + ': 헤더 「커뮤니티」 링크 유지', h.includes('href="https://www.youtube.com/@CaribeManatee/community" target="_blank" rel="noopener noreferrer"'));
}

// 2) JS가 같은 버튼을 주입하지 않는다
const jsFiles = walk(path.join(root, 'js'), '.js', []).concat(walk(path.join(root, 'js'), '.mjs', []));
check('js/ 파일이 있다', jsFiles.length > 50);
for (const f of jsFiles) {
  const s = read(rel(f));
  check(rel(f) + ': light-touch-youtube 없음', !s.includes('light-touch-youtube'));
  check(rel(f) + ': 채널 루트 링크 없음', !s.includes('youtube.com/@CaribeManatee"') && !s.includes("youtube.com/@CaribeManatee'"));
}

// 3) 전용 CSS 규칙 제거 (다른 버튼용 .light-touch-opinion 규칙은 유지)
const quiet = read('styles/beagu-quiet-home-v1.css');
check('beagu-quiet-home-v1.css: light-touch-youtube 규칙 제거', !quiet.includes('light-touch-youtube'));
const lightTouch = read('styles/beagu-light-touch-v1111.css');
check('beagu-light-touch-v1111.css: 공용 .light-touch-opinion 규칙 유지', lightTouch.includes('.light-touch-opinion{position:fixed'));
for (const f of walk(path.join(root, 'styles'), '.css', [])) {
  check(rel(f) + ': light-touch-youtube 없음', !read(rel(f)).includes('light-touch-youtube'));
}

console.log('PASS v202228r local batch 17 (' + passed + ' checks)');
