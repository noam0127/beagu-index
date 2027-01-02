'use strict';
/*
 * 2027-01-02 로컬 — 낡은 초대 링크 Lv.1 제한 힌트 정리 (정적 계약, 네트워크·브라우저 없음)
 *  · 서버 RPC 실제 기준: 회원번호가 있으면 Lv.0부터 설문 초대(?ref=)·사이트 입장 초대(?site_ref=) 링크 발급 가능
 *    (20261228230000_batch34_promoted_sessions_and_invite_open_v1.sql — LV1_REQUIRED·LEVEL1_REQUIRED 삭제)
 *  · member-card.html 힌트 2곳: 「Lv.1(경험치 100)부터」 → 「회원번호가 있으면 Lv.0부터」
 *  · js/beagu-points-widget-v1.js: 옛 「Lv.1부터 초대 링크를 만들 수 있어요」 문구·Lv.1 버튼 숨김 제거, 캐시 키 20270102-invitehint1
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, detail) => { assert.ok(cond, name + (detail !== undefined ? ' :: ' + JSON.stringify(detail).slice(0, 300) : '')); passed += 1; };

const memberHtml = read('member-card.html');
const memberJs = read('js/beagu-member-card-v1.js');
const widgetJs = read('js/beagu-points-widget-v1.js');
const levelsHtml = read('levels.html');
const guideInvite = read('guide-invite.html');
const helper = read('tests/helpers/member-stage2-contract.cjs');

// 1) member-card.html 초대 힌트 — Lv.0부터 발급
const inviteHint = (memberHtml.match(/<p class="beagu-mc-sub" id="memberCardInviteHint">([\s\S]*?)<\/p>/) || [])[1] || '';
const siteInviteHint = (memberHtml.match(/<p class="beagu-mc-sub" id="memberCardSiteInviteHint">([\s\S]*?)<\/p>/) || [])[1] || '';
check('member-card 설문 초대 힌트: 회원번호가 있으면 Lv.0부터', inviteHint.includes('동료가 내 초대 링크로 2026 조사에 참여하면') && inviteHint.includes('초대 링크는 회원번호가 있으면 Lv.0부터 만들 수 있어요.'), inviteHint);
check('member-card 사이트 초대 힌트: 회원번호가 있으면 Lv.0부터', siteInviteHint.includes('배구지수 사이트에 처음 들어오면') && siteInviteHint.includes('사이트 초대 링크도 회원번호가 있으면 Lv.0부터 만들 수 있어요.'), siteInviteHint);
check('member-card 옛 Lv.1 제한 힌트 0', !memberHtml.includes('Lv.1(경험치 100)부터') && !memberHtml.includes('Lv.1부터 만들 수') && !memberHtml.includes('Lv.1(배구공 100개)부터'));

// 2) member-card JS — 초대 만들기 버튼은 레벨 게이트 없음(V2.02.33c 유지)
check('member-card JS: 초대 버튼 Lv.1 게이트 없음', !memberJs.includes('} else if (level >= 1) {') && !memberJs.includes('Lv.1부터 만들 수') && memberJs.includes("copyInviteBtn.textContent = '설문 초대 링크 만들기';") && memberJs.includes("copySiteInviteBtn.textContent = '사이트 초대 링크 만들기';"));

// 3) 포인트 위젯 — 같은 옛 Lv.1 제한 문구·숨김 제거
check('포인트 위젯: 옛 Lv.1 제한 문구 제거', !widgetJs.includes('Lv.1부터 초대 링크를 만들 수 있어요') && widgetJs.includes("copyBtn.textContent = '초대 링크를 만들지 못했어요. 잠시 후 다시 시도해 주세요.';"));
check('포인트 위젯: 성공 렌더에서 copyBtn을 레벨로 숨기지 않는다', !widgetJs.includes('copyBtn.hidden = currentLevel < 1;\n        copyBtn.textContent') && widgetJs.includes('copyBtn.hidden = false;\n        copyBtn.textContent = currentReferralCode'));
check('포인트 위젯: 게스트 렌더의 숨김(비로그인)은 유지', widgetJs.includes('if (copyBtn) copyBtn.hidden = currentLevel < 1;') && widgetJs.includes('if (copyBtn) copyBtn.hidden = currentLevel < 1;'));

// 4) 캐시 키 — levels.html 포인트 위젯 20270102-invitehint1 · 헬퍼 역매핑
const newKey = 'js/beagu-points-widget-v1.js?v=20270102-invitehint1';
check('levels.html 포인트 위젯 키 20270102-invitehint1 정확히 1번', levelsHtml.includes(newKey + '"') && levelsHtml.split(newKey).length === 2);
check('levels.html 옛 위젯 키 잔존 0(label1·polish1)', !levelsHtml.includes('js/beagu-points-widget-v1.js?v=20270101-label1') && !levelsHtml.includes('js/beagu-points-widget-v1.js?v=20270101-polish1'));
check('헬퍼: invitehint1 → label1 역매핑', helper.includes('js/beagu-points-widget-v1.js?v=20270102-invitehint1"') && helper.includes('js/beagu-points-widget-v1.js?v=20270101-label1"'));
check('member-card JS 키는 20270103-kakao1 (초대 힌트 변경은 회원증 키를 올리지 않았고, 이후 카톡 나에게 저장에서 올림)', memberHtml.includes('js/beagu-member-card-v1.js?v=20270103-kakao1'));

// 5) 안내 문서·SQL 기준 일치
check('guide-invite.html: 회원번호가 있으면 Lv.0부터 누구나', guideInvite.includes('회원번호가 있으면 Lv.0부터 누구나'));
const sql = read('supabase/migrations/20261228230000_batch34_promoted_sessions_and_invite_open_v1.sql');
check('SQL 기준: site_invite LV1_REQUIRED 삭제 · referral_code LEVEL1_REQUIRED 삭제', !sql.includes("'error', 'LV1_REQUIRED'") && !sql.includes("'error', 'LEVEL1_REQUIRED'") && sql.includes('Lv.0부터 누구나 사이트 입장 초대 링크를 만들 수 있다'));

// 6) JS 구문
check('포인트 위젯 JS 구문', (() => { new vm.Script(widgetJs, { filename: 'beagu-points-widget-v1.js' }); return true; })());
check('회원증 JS 구문', (() => { new vm.Script(memberJs, { filename: 'beagu-member-card-v1.js' }); return true; })());

console.log(`PASS v20270102 invite hint contract (${passed} checks)`);
