'use strict';
/*
 * 2027-01-03 로컬 — 회원증 「카톡 나에게 저장」 버튼 (정적 계약, 네트워크·브라우저 없음)
 *  · 석담님 지시: "회원증에 회원번호 카톡 나에게 보내기 저장 버튼 만들어서 추가해줘"
 *  · 저장소에 검증된 카카오 JS SDK 앱키가 없으므로 가짜 키를 만들지 않는다(스크립트도 부르지 않는다).
 *    - 모바일: navigator.share({ title, text, url }) → OS 공유 시트에서 카카오톡 '나와의 채팅' 선택
 *    - 데스크탑·공유 미지원/실패: 클립보드 자동 복사 + 고정 하단 안내 토스트
 *    - 빈 회원번호(비회원·발급 전): 버튼 숨김 + 미리보기에서는 잠금 표시(빈 번호를 보내지 않는다)
 *  · 보내는 글: 회원번호 + https://baeguindex.com/ + 보관 안내 한 줄. 초대 링크·토큰·세션 비밀값 없음.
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
const stage1Js = read('js/beagu-member-stage1-v1.js');
const memberCss = read('styles/beagu-member-card-v1.css');
const storeHtml = read('store.html');
const helper = read('tests/helpers/member-stage2-contract.cjs');

// 1) 카카오 JS SDK — 저장소에 앱키·SDK 로더 없음(가짜 키 금지)
check('member-card.html: 카카오 SDK 스크립트 없음', !/developers\.kakao\.com|kakao\.js|kakao\/js|Kakao\.init\s*\(/i.test(memberHtml));
check('member-card JS: Kakao.init 호출 없음', !/Kakao\.init\s*\(/.test(memberJs) && !/JavaScript\s*키|javascriptKey|jsKey\s*[:=]/.test(memberJs));
check('Kakao.Share.sendDefault는 이미 초기화된 SDK가 있을 때만 쓴다',
  memberJs.includes('kakao.Share.sendDefault(') && memberJs.includes('kakao.isInitialized()') && memberJs.includes("typeof kakao.isInitialized === 'function'"));

// 2) member-card.html — 회원증 카드 안 버튼 위치·잠금 가드
const capture = (memberHtml.match(/<section class="beagu-mc-card" id="memberCardCapture"[\s\S]*?<\/section>/) || [])[0] || '';
const emptyPreview = (memberHtml.match(/<section class="beagu-mc-empty" id="memberCardEmptyPreview"[\s\S]*?<\/section>/) || [])[0] || '';
const lv0Card = (memberHtml.match(/<section id="lv0MemberCard"[\s\S]*?<\/section>/) || [])[0] || '';
check('카드 안에 「카톡 나에게 저장」 버튼', capture.includes('id="saveMemberCardKakao"') && capture.includes('카톡 나에게 저장') && capture.includes('aria-label="회원번호를 카카오톡 나에게 보내기로 저장"'));
check('버튼 줄은 기본 숨김(#memberCardKakaoRow hidden)', capture.includes('<div class="beagu-mc-kakao-row" id="memberCardKakaoRow" hidden>'));
check('버튼은 회원번호 상자 바로 아래·발급 버튼 앞', capture.indexOf('memberCardNumberBox') < capture.indexOf('memberCardKakaoRow') && capture.indexOf('memberCardKakaoRow') < capture.indexOf('memberNumberIssueBtn'));
check('카드 안내: 나와의 채팅 보관·남에게 공유 금지', capture.includes("카카오톡 '나와의 채팅'에 보관해요 · 남에게 공유하지 마세요"));
check('고정 안내 토스트 #memberCardKakaoToast (role=status, 기본 숨김)', /<div class="beagu-mc-save-toast" id="memberCardKakaoToast" role="status" aria-live="polite" hidden><\/div>/.test(memberHtml));
check('빈 회원증 미리보기: 잠긴 버튼 표시(누를 수 없는 span)', emptyPreview.includes('beagu-mc-kakao-btn is-disabled') && emptyPreview.includes('카톡 나에게 저장') && emptyPreview.includes('회원번호를 만들면 열려요') && !emptyPreview.includes('id="saveMemberCardKakao"'));
check('Lv.0 레거시 회원증에도 같은 버튼', lv0Card.includes('id="saveLv0MemberKakao"') && lv0Card.includes('카톡 나에게 저장'));

// 3) JS 동작 — 모바일 공유 → 실패/미지원 시 클립보드 + 토스트, 데스크탑은 복사
check('모바일 OS 공유 시트 호출: navigator.share({ title, text, url })', memberJs.includes("await navigator.share({ title: KAKAO_SAVE_TITLE, text: kakaoSaveShareText(memberCode), url: KAKAO_SAVE_URL })"));
check('공유 취소(AbortError)는 복사로 대체하지 않는다', memberJs.includes("error.name === 'AbortError'") && memberJs.includes("announce('저장을 취소했어요.', '', 'ok');"));
check('클립보드 자동 복사 + 옛 방식(execCommand) 대체', memberJs.includes('navigator.clipboard.writeText(text)') && memberJs.includes("document.execCommand('copy')"));
check('복사 토스트 문구: 붙여 넣어 저장 안내', memberJs.includes("회원번호를 복사했어요. 카카오톡 '나와의 채팅'에 붙여 넣어 저장하세요!"));
check('모바일 판정: Android/iPhone/iPad/iPod/Mobile UA 또는 pointer: coarse', memberJs.includes('/Android|iPhone|iPad|iPod|Mobile/i.test(ua)') && memberJs.includes("matchMedia('(pointer: coarse)')"));
check('데스크탑은 공유 시트를 거치지 않고 복사로 간다(모바일 판정 && share)', memberJs.includes("if (isMobileShareDevice() && typeof navigator.share === 'function')"));
check('빈 회원번호 가드(공백·—·확인 중이면 아무것도 하지 않는다)', memberJs.includes("if (!memberCode || memberCode === '—' || memberCode === '회원번호 확인 중') return false;"));
check('paintNumber: 회원번호 없으면 버튼 줄 숨김·비활성', memberJs.includes('if (kakaoRow) kakaoRow.hidden = !hasCode;') && memberJs.includes('if (kakaoSaveBtn) kakaoSaveBtn.disabled = !hasCode || state.kakaoBusy;'));
check('비회원 화면(showGuest)에서 버튼 줄 숨김', memberJs.includes('if (kakaoRow) kakaoRow.hidden = true;'));
check('Lv.0 레거시 회원증은 공용 저장 동작을 쓴다', memberJs.includes('window.BeaguMemberKakaoSave = ') && stage1Js.includes('window.BeaguMemberKakaoSave({code:current.code,feedbackEl:feedback})'));

// 4) 보내는 글 — 회원번호 + 사이트 주소 + 짧은 안내, 비밀값 없음
const textBlock = memberJs.slice(memberJs.indexOf('const KAKAO_SAVE_URL'), memberJs.indexOf('function currentMemberCode'));
check('사이트 주소는 https://baeguindex.com/ 상수', textBlock.includes("const KAKAO_SAVE_URL = 'https://baeguindex.com/';"));
check('보내는 글에 회원번호·보관 안내·공유 금지 포함', textBlock.includes("'회원번호: ' + code") && textBlock.includes('남에게 공유하지 마세요.') && textBlock.includes("'회원번호 로그인'"));
check('복사 글에는 사이트 주소 줄이 들어간다', /kakaoSaveClipboardText\(code\)[\s\S]*?\[[^\]]*KAKAO_SAVE_URL[^\]]*\]/.test(textBlock));
check('보내는 글 생성부에 초대·토큰·세션·추천 코드 없음', !/referral|invite|site_ref|ref=|token|session|memberId|member_id/i.test(textBlock), textBlock.slice(0, 500));
const shareBlock = textBlock.slice(textBlock.indexOf('function kakaoSaveShareText'), textBlock.indexOf('function kakaoSaveClipboardText'));
check('공유 글 생성부에 초대·토큰·세션 없음', !/referral|invite|site_ref|ref=|token|session/i.test(shareBlock));
check('회원증 JS 저장부에 siteInviteCode·referralCode를 싣지 않는다', !/kakaoSave\w*\([^)]*referral/i.test(memberJs));

// 5) CSS — 44px 이상 터치 크기 · 카카오 옐로 · 고정 토스트
const kakaoBtnCss = (memberCss.match(/\.beagu-mc-kakao-btn\{[^}]*\}/) || [])[0] || '';
check('버튼 최소 높이 48px(≥44px) · 전체 너비', /min-height:48px/.test(kakaoBtnCss) && /width:100%/.test(kakaoBtnCss) && /box-sizing:border-box/.test(kakaoBtnCss));
check('카카오 옐로 배경·진한 글자', kakaoBtnCss.includes('background:#fee500') && kakaoBtnCss.includes('color:#191919'));
check('버튼 줄 hidden 규칙', memberCss.includes('.beagu-mc-kakao-row[hidden]{display:none!important}'));
check('토스트 고정 하단 중앙·hidden 규칙', memberCss.includes('.beagu-mc-save-toast{position:fixed;left:50%;bottom:24px') && memberCss.includes('.beagu-mc-save-toast[hidden]{display:none!important}'));
check('빈 미리보기 잠금 버튼 높이 44px', memberCss.includes('.beagu-mc-empty-card .beagu-mc-kakao-btn{min-height:44px'));
check('Lv.0 회원증 버튼 44px · 카카오 옐로', memberCss.includes('#lv0MemberCard .action{') && memberCss.includes('min-height:44px') && memberCss.includes('#lv0MemberCard .beagu-mc-lv0-kakao.action{border:1.5px solid #e6c800;background:#fee500;color:#191919'));

// 6) 캐시 키 — member-card.html · store.html · 역매핑 헬퍼
check('member-card.html JS 키 20270103-kakao1', memberHtml.includes('js/beagu-member-card-v1.js?v=20270103-kakao1'));
check('member-card.html CSS 키 20270103-kakao1', memberHtml.includes('styles/beagu-member-card-v1.css?v=20270103-kakao1'));
check('member-card.html stage1 키 20270103-kakao1', memberHtml.includes('js/beagu-member-stage1-v1.js?v=20270103-kakao1'));
check('store.html CSS 키 20270103-kakao1', storeHtml.includes('styles/beagu-member-card-v1.css?v=20270103-kakao1'));
check('옛 회원증 키 잔존 0(member-card.html)', !memberHtml.includes('js/beagu-member-card-v1.js?v=20270101-label1') && !memberHtml.includes('js/beagu-member-card-v1.js?v=20261230-v202238p') && !memberHtml.includes('styles/beagu-member-card-v1.css?v=20261230-v202238p') && !memberHtml.includes('js/beagu-member-stage1-v1.js?v=20261227-v202228m'));
check('헬퍼: 20270103-kakao1 → 이전 키 역매핑', helper.includes('js/beagu-member-card-v1.js?v=20270103-kakao1"') && helper.includes('styles/beagu-member-card-v1.css?v=20270103-kakao1"') && helper.includes('js/beagu-member-stage1-v1.js?v=20270103-kakao1"'));

// 7) JS 구문
check('회원증 JS 구문', (() => { new vm.Script(memberJs, { filename: 'beagu-member-card-v1.js' }); return true; })());
check('stage1 JS 구문', (() => { new vm.Script(stage1Js, { filename: 'beagu-member-stage1-v1.js' }); return true; })());

console.log(`PASS v20270103 kakao save contract (${passed} checks)`);
