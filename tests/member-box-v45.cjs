'use strict';
// Static contract for v2.00.45 member box. Run from the repo root after
// applying the reconstruction: node tests/member-box-v45.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const js = fs.readFileSync('js/beagu-member-stage1-v1.js', 'utf8');
const html = fs.readFileSync('challenge.html', 'utf8');

// Box is hidden in markup and only painted after the status answer.
assert.match(html, /id="memberEnrollment"[^>]*\bhidden\b/);
assert.match(html, /id="memberCurrentLevel"/);
assert.match(js, /hidePanel\(\);void refresh\(\)/);
assert.match(js, /existingMember=data\.existing===true;panel\.hidden=false/);
// Existing member: no create button, current Lv.N instead.
assert.match(js, /create\.hidden=!!state\|\|existingMember/);
assert.match(js, /현재 Lv\.'\+verifiedLevel/);
assert.match(js, /beagu:level-state-updated/);
// Error with a local credential hides the box; without one the guest flow shows.
assert.match(js, /feedback\.textContent=message\(error\.message\);if\(hasLocalCredential\(\)\)\{hidePanel\(\);\}/);
// Creation result stays Lv.0 with guest-equivalent access.
assert.match(js, /!\[0,1\]\.includes\(data\.level\)/); // Lv.0 card, or Lv.1 after common-code promotion
assert.match(js, /Lv\.0 회원증을 확인했습니다/);
assert.match(js, /열람 권한은 비회원과 같습니다/);
console.log('PASS member-box-v45: hidden until status, Lv.N for members, error+credential hides, Lv.0 result');
