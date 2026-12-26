'use strict';
/*
 * v2.02.27 「짧게 안내하는 코트」 — 계약 검증 (정적, 네트워크·브라우저 없음)
 *  - home.html 첫 팝업(#beaguMemberFixPopup)의 긴 본문 문단(.beagu-fix-popup-body) 삭제
 *  - 제목·두 안내 항목·버튼·닫기는 유지
 *  - CSS: 본문이 빠진 제목 아래 여백(#beaguMemberFixPopup h2 margin 0 0 16px) + 캐시 키 갱신
 *  - 계약 도우미(unified-discovery-contract.cjs)의 exact 문자열 동기화
 *  - 발행 메타데이터 v2.02.27
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const REV = '20261226-v202227';
const home = read('home.html');
const css = read('styles/beagu-member-fix-popup-v1.css');
const popupJs = read('js/beagu-member-fix-popup-v1.js');
const helper = read('tests/helpers/unified-discovery-contract.cjs');

// ── 0. 구문 ────────────────────────────────────────────────────────────────
assert.doesNotThrow(() => new vm.Script(popupJs, { filename: 'beagu-member-fix-popup-v1.js' }));
passed += 1;

// ── 1. home.html 팝업 문단 삭제 ────────────────────────────────────────────
const dialogStart = home.indexOf('<dialog id="beaguMemberFixPopup"');
const dialogEnd = home.indexOf('</dialog>', dialogStart);
check('popup dialog present once', (home.match(/<dialog id="beaguMemberFixPopup"/g) || []).length === 1 && dialogStart > 0 && dialogEnd > dialogStart);
const dialog = home.slice(dialogStart, dialogEnd + '</dialog>'.length);
check('popup body paragraph removed', !dialog.includes('beagu-fix-popup-body') && !dialog.includes('설문을 마쳐도 회원증이'));
check('popup body text gone from home.html', !home.includes('beagu-fix-popup-body') && !home.includes('이제 설문을 마치면 완료 화면에 회원번호가 먼저 보이고'));
check('popup h2 kept', dialog.includes('<h2 id="beaguMemberFixPopupTitle">회원증이 안 보이던 문제, 회원번호가 안 보이던 문제 해결했어요</h2>'));
check('h2 followed directly by list', dialog.includes('</h2>\n  <ul class="beagu-fix-popup-list">'));
const liCount = (dialog.match(/<li>/g) || []).length;
check('two guide list items kept', liCount === 2 && dialog.includes('<strong>회원번호가 기억나지 않을 때</strong>') && dialog.includes('<strong>설문할 때 받은 참여코드(적립코드)를 기억하고 있을 때</strong>'));
check('actions kept', dialog.includes('<a id="beaguMemberFixPopupGo" href="member-card.html">회원증 보기</a>') && dialog.includes('<a id="beaguMemberFixPopupAsk" href="school-qa.html">볼리에게 물어보기</a>'));
check('dismiss buttons kept', dialog.includes('<button id="beaguMemberFixPopupDismissDay" type="button">오늘 하루 닫기</button>') && dialog.includes('<button id="beaguMemberFixPopupClose" type="button">닫기</button>'));
check('brand line kept', dialog.includes('<p class="beagu-fix-popup-brand">BAEGU<b>INDEX</b></p>'));

// ── 2. 캐시 키 ─────────────────────────────────────────────────────────────
check('home css link new rev', home.includes(`<link rel="stylesheet" href="styles/beagu-member-fix-popup-v1.css?v=${REV}">`));
check('home css link old rev gone', !home.includes('styles/beagu-member-fix-popup-v1.css?v=20261225-v20205'));
check('popup js rev untouched', home.includes('<script defer src="js/beagu-member-fix-popup-v1.js?v=20261225-v20205"></script>'));
check('guide popup rev untouched', home.includes('<script defer src="js/beagu-guide-popup-v1.js?v=20261225-v20205"></script>'));
check('popup js loads once', (home.match(/js\/beagu-member-fix-popup-v1\.js\?v=/g) || []).length === 1);

// ── 3. CSS: 제목 아래 여백 ────────────────────────────────────────────────
check('css h2 bottom margin 16px', css.includes('#beaguMemberFixPopup h2{margin:0 0 16px;font-size:21px;'));
check('css h2 old zero margin gone', !css.includes('#beaguMemberFixPopup h2{margin:0;'));
check('css list margin-top stays 0', css.includes('#beaguMemberFixPopup .beagu-fix-popup-list{list-style:none;margin:0 0 20px;'));

// ── 4. 계약 도우미 exact 동기화 ────────────────────────────────────────────
check('helper exact css rev updated', helper.includes('styles/beagu-member-fix-popup-v1.css?v=20261226-v202227'));
check('helper old css rev gone', !helper.includes('styles/beagu-member-fix-popup-v1.css?v=20261225-v20205'));
check('helper exact dialog has no body paragraph', !helper.includes('beagu-fix-popup-body') && !helper.includes('설문을 마쳐도 회원증이'));
check('helper exact dialog keeps h2 and list', helper.includes('</h2>\\n  <ul class="beagu-fix-popup-list">'));
// 되돌리기 exact 문자열이 실제 home.html에서 팝업 블록을 정확히 지운다.
const linkExact = `<link rel="stylesheet" href="styles/beagu-member-fix-popup-v1.css?v=${REV}">\n`;
check('link exact occurs once in home', home.split(linkExact).length === 2);
const dlgExact = '<dialog id="beaguMemberFixPopup" aria-labelledby="beaguMemberFixPopupTitle">\n  <p class="beagu-fix-popup-brand">BAEGU<b>INDEX</b></p>\n  <h2 id="beaguMemberFixPopupTitle">회원증이 안 보이던 문제, 회원번호가 안 보이던 문제 해결했어요</h2>\n  <ul class="beagu-fix-popup-list">\n    <li><strong>회원번호가 기억나지 않을 때</strong> — 볼리에게 설문에 참여한 대략적인 날짜를 알려 주세요. 학교 이름도 함께 알려 주시면 확인해서 알려 드립니다.</li>\n    <li><strong>설문할 때 받은 참여코드(적립코드)를 기억하고 있을 때</strong> — 회원증 메뉴에서 회원증을 만들고 적립코드에 그 번호를 넣으면 배구공 100개, 레벨 1이 됩니다.</li>\n  </ul>\n  <div class="beagu-fix-popup-actions">\n    <a id="beaguMemberFixPopupGo" href="member-card.html">회원증 보기</a>\n    <a id="beaguMemberFixPopupAsk" href="school-qa.html">볼리에게 물어보기</a>\n  </div>\n  <div class="beagu-fix-popup-dismiss">\n    <button id="beaguMemberFixPopupDismissDay" type="button">오늘 하루 닫기</button>\n    <button id="beaguMemberFixPopupClose" type="button">닫기</button>\n  </div>\n</dialog>\n';
const dlgExactJs = dlgExact.replace(/\n/g, '\\n');
check('helper contains exact dialog string', helper.includes(dlgExactJs));
check('dialog exact occurs once in home', home.split(dlgExact).length === 2);

// ── 5. 발행 메타데이터 v2.02.27 ────────────────────────────────────────────
const info = JSON.parse(read('release-info.json'));
check('release-info v2.02.27', info.version === 'v2.02.27' && info.name === '짧게 안내하는 코트' && String(info.changes[0]).startsWith('짧게 안내하는 코트 · '));
check('release-info candidate env', info.environment === 'candidate');
const cand = JSON.parse(read('release-candidate.json'));
check('release-candidate v2.02.27', cand.version === 'v2.02.27' && String(cand.summary).startsWith('짧게 안내하는 코트 · '));
const source = JSON.parse(read('scripts/release-manager/candidate-source.json'));
check('candidate-source v2.02.27', source.version === 'v2.02.27' && source.name === '짧게 안내하는 코트' && source.branch === 'dev/v2-02-27-home-fix-popup-body-20261226');
check('candidate-source baseline v2.02.26/912d34f1', source.baseline.version === 'v2.02.26' && source.baseline.sha === '912d34f128f2aa2764b83e9fffd3b8212b705e3b');
const roadmap = JSON.parse(read('development-roadmap.json'));
const last = roadmap.versions[roadmap.versions.length - 1];
check('roadmap adds v2.02.27', last.version === 'v2.02.27' && last.name === '짧게 안내하는 코트' && last.order === 374 && last.baseline_sha === '912d34f128f2aa2764b83e9fffd3b8212b705e3b');
check('roadmap v2.02.27 unique', roadmap.versions.filter((v) => v.version === 'v2.02.27').length === 1);
check('roadmap v2.02.26 kept', roadmap.versions.some((v) => v.version === 'v2.02.26'));

// ── 6. 개인 관련 학교명 비노출 ─────────────────────────────────────────────
for (const [name, text] of [['home.html', home], ['popup css', css], ['contract helper', helper]]) {
  check(name + ' no personal school names', !text.includes('명주초') && !text.includes('유천초') && !text.includes('유천초등학교'));
}

console.log(`PASS: v202227 home member-fix popup body paragraph removed / h2 spacing / cache rev / contract helper / release metadata (${passed} checks)`);
