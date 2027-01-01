'use strict';
/*
 * v2.02.25 「기록을 여는 코트」 — 계약 검증 (브라우저·네트워크 없음)
 *  #97  챌린지 전용 조사 링크 패널: 2026 참여 기록을 확인할 수 없는 회원번호(409/403)에서 멈추지 않고 이유를 말한다.
 *  #103 school-report: 살아 있는 Lv.0 회원번호를 만료(401)로 안내·삭제하지 않는다.
 *  #104 「나의 기록」: 회원번호 로그인(Lv.0부터) 회원에게만 — 게이트·메뉴·홈 링크.
 *  #98/#99/#101 요청 문구 삭제 · #105 데스크탑 설문 첫 화면 가운데 · #106 홈 하단 볼리 카드 정렬.
 *  백로그 32: 불편접수 오타(불편ㄴ접수)·직후 정정(방금은 불편접수였어)·관리자 접두사(불편사항 관리자 …)도 접수 카드.
 *  캐시 키 v202225: 위젯·communication-court·pocket-court·level-state 41쪽, challenge 3종.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const htmlFiles = fs.readdirSync(root).filter((x) => x.endsWith('.html'));
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };
const KEY = '20261230-v202238p';

// ── 1. 삭제 문구 (#98·#99·#101) ─────────────────────────────────────────────
{
  const store = read('store.html');
  check('#98 store: 누적 배구공 안내 문단 삭제', !store.includes('레벨은 누적 획득 배구공') && !store.includes('구매한 디자인은 이 회원번호에 저장되고') && !store.includes('beagu-store-economy'));
  const honor = read('honor-hall.html');
  check('#99 honor-hall: 대한민국 집단 배지 상자 삭제', !honor.includes('honor-collective-national') && !honor.includes('대한민국 명단 펼쳐보기'));
  // v20270101 명예의 전당 정리: 지역·교육지원청은 region-honor-hall.html 탭으로 옮겼다.
  check('#99 honor-hall: 지역·교육지원청 상자는 지역 명예의 전당 탭으로 이동', !honor.includes('id="honor-collective-province"') && !honor.includes('id="honor-collective-office"') && read('region-honor-hall.html').includes('data-region-honor-tab="office"'));
  const survey = read('survey.html');
  check('#101 survey: 포인트·단계 안내 details 삭제', !survey.includes('beaguSelfSurveyPointsDetails') && !survey.includes('포인트·단계 안내 보기') && !survey.includes('beaguEconomyNotice'));
  check('#101 participate: 설문 시작 버튼은 유지', read('participate.html').includes('id="beaguSelfSurveyStart"'));
}

// ── 2. #105 데스크탑 설문 첫 화면 가운데 · #106 홈 하단 볼리 카드 정렬 ──────
{
  const css = read('styles/beagu-survey-desktop-v1.css');
  const block = css.slice(css.indexOf('/* v2.02.25 — 데스크탑 설문 첫 화면'));
  check('#105 css: 1100px 이상에서만 조사 이름·제목·소개를 가운데', block.includes('@media (min-width: 1100px)') && block.includes('text-align: center') && block.includes('text-wrap: balance'));
  check('#105 css: 모바일(<=1099px) 규칙은 그대로', !block.includes('max-width: 1099px'));
  // v2.02.28i(로컬 배치 8차)에서 설문 CSS 키가 20261226-v202228i 로 올라갔다.
  check('#105 survey: css 캐시 키 v202225', read('survey.html').includes('styles/beagu-survey-desktop-v1.css?v=20261226-v202228i'));
  const home = read('home.html');
  check('#106 home: 볼리 카드가 main.container 좌우 여백과 같은 선', home.includes('body.beagu-page-home > .beagu-home-chat-beta { max-width: none; margin: 0 24px 0 256px; padding: 0 0 70px; box-sizing: border-box; }') && home.includes('body.beagu-page-home > .beagu-home-chat-beta { margin: 0 24px 0 232px; padding: 0 0 50px; }') && home.includes('body.beagu-page-home > .beagu-home-chat-beta { margin: 0 12px; padding: 0 0 45px; }'));
  check('#106 home: 옛 가운데 고정(max-width:1152px·padding:0 30px 70px) 블록 제거', !home.includes('max-width: 1152px; margin: 0 auto; padding: 0 30px 70px') && !home.includes('max-width:1152px'));
}

// ── 3. #104 나의 기록: 회원번호 로그인(Lv.0부터) 회원 전용 ───────────────────
{
  const level = read('js/beagu-level-state-v1.js');
  check('#104 level-state: BeaguMemberGate 공개', level.includes('window.BeaguMemberGate=Object.freeze({isMember:()=>memberSignedIn,apply:applyMemberGate})'));
  check('#104 level-state: Lv.0 personal부터 회원으로 판정', level.includes("if(level==='0'||level==='1'||level==='2')memberSignedIn=Number(level)>=1||(authKind!=='guest'&&authKind!=='public');"));
  check('#104 level-state: 게이트는 data-beagu-member-only를 숨긴다', level.includes("document.querySelectorAll('[data-beagu-member-only]')") && level.includes("document.documentElement.dataset.beaguMember=memberSignedIn?'1':'0'"));
  const comm = read('js/beagu-communication-court-v11406.js');
  check('#104 communication-court: 최근 기록 메뉴 표시', comm.includes("if(href==='recent-schools.html')link.dataset.beaguMemberOnly='';") && comm.includes("if(route[0]==='recent-schools.html')a.dataset.beaguMemberOnly='';"));
  check('#104 communication-court: 메뉴를 그린 뒤 게이트 적용', comm.includes('try{window.BeaguMemberGate?.apply();}catch(_){}'));
  const pocket = read('js/beagu-pocket-court-v2.js');
  check('#104 pocket-court: 모바일 서랍 최근 기록 표시·적용', pocket.includes("if(key==='recent')a.dataset.beaguMemberOnly='';") && pocket.includes('if(window.BeaguMemberGate)window.BeaguMemberGate.apply();'));
  check('#104 home: 홈 기록 링크에 게이트 표시', home_has_gate());
  function home_has_gate() { return read('home.html').includes('id="beaguHomeHistoryLink" class="unified-home-history" href="recent-schools.html" data-beagu-member-only>'); }
  for (const p of ['index.html', 'school-qa.html']) {
    const h = read(p);
    check('#104 ' + p + ': 정적 메뉴 나의 기록 게이트 스니펫', h.includes('v2.02.25: 「나의 기록」 메뉴는 회원번호로 로그인한 회원(Lv.0부터)에게만 보인다.') && h.includes("document.querySelectorAll('#bollySideMenu a[data-menu-route=\"recent\"]')") && h.includes('localStorage.getItem("beagu-member-login-session-v2")'));
  }
  const rs = read('recent-schools.html');
  check('#104 recent-schools: 게이트 상자 + 기록 상자', rs.includes('id="myRecordsGate"') && rs.includes('id="myRecordsGateLogin"') && rs.includes('id="beaguRecentViews"'));
  check('#104 recent-schools: 게이트와 기록 상자 hidden 규칙', rs.includes('.my-records-gate[hidden],.my-records-gate [hidden],#beaguRecentViews[hidden]{display:none!important}'));
  const ui = read('js/beagu-recent-views-ui-v1.js');
  check('#104 recent-views-ui: 회원 판정 함수', ui.includes('const signedInMember = () =>') && ui.includes("badge.dataset.authKind === 'guest'") && ui.includes("if (gate) gate.hidden = !(checking || !member);") && ui.includes("root.dispatchEvent(new CustomEvent('beagu:participation-open'))"));
  check('#104 recent-views-ui: 회원이 아니면 기록을 그리지 않는다', ui.includes('host.hidden = !member || checking;') && ui.includes('if (!member || checking) return;'));
  // v2.02.28m(로컬 배치 12차): 구독 Lv.0 문구로 recent-views-ui 키를 m 으로 올렸다.
  check('#104 recent-views-ui: 캐시 키 v202228m', rs.includes('js/beagu-recent-views-ui-v1.js?v=20261227-v202228m'));
}

// ── 4. #103 school-report: Lv.0 회원번호를 만료로 처리하지 않는다 ───────────
{
  const report = read('school-report.html');
  check('#103 school-report: 살아 있는 Lv.0 회원 판별', report.includes('function verifiedMemberBelowLv1(auth){') && report.includes("Number(auth?.level)===0&&auth?.authKind==='personal'"));
  check('#103 school-report: Lv.0이면 세션 유지·공개 화면', report.includes('if(verifiedMemberBelowLv1(check)){') && report.includes("state.authLevel=0;state.authToken='';state.tier=0;state.requestedTier=0;"));
  check('#103 school-report: 만료(401) 안내·정리 문구는 유지', report.includes("unauthorized?'인증이 만료되었거나 해제되었습니다. 다시 인증해 주세요.'") && report.includes("if((unauthorized||forbidden)&&remembered())saveToken('');"));
  const access = read('js/challenge-access-v1.js');
  check('#103 challenge-access: 살아 있는 Lv.0 응답이면 저장 세션을 지우지 않는다', access.includes('function isValidMemberSession(result){') && access.includes('if(!isValidMemberSession(result))clearSaved();'));
}

// ── 5. #97 챌린지 전용 조사 링크 패널 ────────────────────────────────────────
{
  const cj = read('js/challenge.js');
  check('#97 challenge.js: 신원 발급 실패 시 이벤트 알림', cj.includes("if(participant===null)window.dispatchEvent(new CustomEvent('beagu:identity-unavailable'"));
  const ref = read('js/challenge-referral-v1.js');
  check('#97 challenge-referral: unavailable 처리', ref.includes("window.addEventListener('beagu:identity-unavailable', () => {") && ref.includes('전용 조사 링크를 만들 수 없어요') && ref.includes("referralCount.textContent='—';") && ref.includes("status.textContent='이 회원번호로는 2026 챌린지 참여 기록을 확인할 수 없어"));
}

// ── 6. 백로그 32: 불편접수 오타·정정·관리자 접두사 ────────────────────────────
{
  const a = read('index.html'), b = read('school-qa.html');
  const scriptOf = (h) => h.match(/<script>\n"use strict";([\s\S]*?)<\/script>/)[1];
  check('불편접수: index.html·school-qa.html 스크립트 동일', scriptOf(a).replace(' (school-qa.html과 같은 계약)', '') === scriptOf(b));
  const script = scriptOf(a);
  const extract = (name) => { const re = new RegExp('^function ' + name + '\\([^\\n]*\\{[\\s\\S]*?\\n\\}', 'm'); const m = script.match(re); assert.ok(m, name); return m[0]; };
  const src = ['feedbackStatusQuestion', 'memberLostQuestion', 'memberCodeLookupQuestion', 'tossGameIntentQuestion', 'webFeedbackRequestQuestion'].map(extract).join('\n');
  const fn = new Function(src + '\nreturn webFeedbackRequestQuestion;')();
  const body = new Function(extract('webIssueBodyFromRequest') + '\nreturn webIssueBodyFromRequest;')();
  for (const q of ['불편접수야', '불편ㄴ접수', '불편ㄴ접수야', '방금은 불편접수였어', '회원증 화면에서 버그 제보할게', '오류 접수', '버그 신고해줘', '웹 불편 접수할래', '불편한 점 접수해주세요']) check('불편접수 양성: ' + q, fn(q) === true);
  const longLine = '볼리게임은 자동으로 시작되어야 하고, 대답이 나오면 사라져야해. 그리고 땅에 닿여서 게임이 끝나도 자동으로 계쏙 시작되어야 해. 지금은 게임창이 새롭게 조그마하게 나타나서 진행되는데 채팅창 전체가 자연스럽게 게임창으로 변했으면 좋겠어. 불편ㄴ접수야';
  check('불편접수 양성: 긴 문장 끝 불편ㄴ접수야', fn(longLine) === true);
  check('불편접수 양성: 불편사항 관리자 + 본문', fn('불편사항 관리자 칩에 JavaScript 필요가 계쏙 뜨고 있어 삭제해야해') === true);
  for (const q of ["'불편사항 관리자' 라고 시작할게", '내 접수 상태', '회원번호 재발급 접수해줘', '불편한 점이 뭐야?', '토스게임 해줘', '배구지수 높으면 좋은 학교인가요?', '불편해요']) check('불편접수 음성: ' + q, fn(q) === false);
  const meta = '어제 밤부터 내가 직접 사이트를 돌아다니며 불편사항을 접수하고 있어. 관리자야 나는. 그래서 앞으로 불편사항 관리자 라고 치면 나의 명령이라고 생각해';
  check('불편접수 음성: 관리자 접두사 선언·멀리 있는 관리자', fn(meta) === false);
  check('본문 추출: 관리자 접두사 뒤', body('불편사항 관리자 칩에 JavaScript 필요가 계쏙 뜨고 있어 삭제해야해') === '칩에 JavaScript 필요가 계쏙 뜨고 있어 삭제해야해');
  check('본문 추출: 긴 문장 끝 불편ㄴ접수야 → 앞 내용', body(longLine).startsWith('볼리게임은 자동으로') && body(longLine).endsWith('좋겠어'));
  check('본문 추출: 방금은 불편접수였어 → 빈 본문(앞선 대화 사용)', body('방금은 불편접수였어') === '' && body('불편접수해줘') === '');
  check('본문 추출: 보통 문장은 그대로(이전 동작)', body('불편한 점 접수해주세요') === '' && body('회원증 화면에서 버그 제보할게') === '회원증 화면에서');
  check('openWebFeedbackCard: 본문 → 앞선 대화 순서', a.includes('const prefill = webIssueBodyFromRequest(question) || buildWebIssuePrefill(previous);') && b.includes('const prefill = webIssueBodyFromRequest(question) || buildWebIssuePrefill(previous);'));
  const w = read('js/beagu-bolly-widget-v1.js');
  check('위젯: 본문 추출·직전 발화·관리자 선언은 볼리 질문', w.includes('function issueBodyFromText(text) {') && w.includes('function previousUserText() {') && w.includes('openIssueFlow(issueBodyFromText(text) || previousUserText());') && w.includes("return 'school';"));
}

// ── 7. 캐시 키 v202225 ──────────────────────────────────────────────────────
{
  // v2.02.28c: 메뉴 이름 「참여통계」→「통계」(백로그 57)로 communication-court·pocket-court 는 새 키로 올렸다.
  // 나머지 v202225 자산(level-state·bolly-widget·survey-desktop css·recent-views-ui·challenge)은 그대로 KEY.
  const KEY_NAV = '20261226-v202228c';
  for (const [asset, assetKey] of [['js/beagu-level-state-v1.js', KEY], ['js/beagu-bolly-widget-v1.js', '20261226-v202228']]) {
    check('캐시 키 ' + assetKey + ' 43쪽: ' + asset, htmlFiles.filter((f) => read(f).includes(asset + '?v=' + assetKey)).length === 43); // v2.02.28f: privacy·terms 신설
    check('옛 캐시 키 없음: ' + asset, htmlFiles.every((f) => !/(20261224-v20159|20261226-v202220|20261225-v20204|20261226-v202222)/.test((read(f).match(new RegExp(asset.replace(/[.]/g, '\\.') + '\\?v=[^"]+')) || [''])[0])));
  }
  for (const asset of ['js/beagu-communication-court-v11406.js', 'js/beagu-pocket-court-v2.js']) {
    check('캐시 키 v202228c 43쪽: ' + asset, htmlFiles.filter((f) => read(f).includes(asset + '?v=' + KEY_NAV)).length === 43); // v2.02.28f: privacy·terms 신설
    check('옛 캐시 키 없음(v202228c): ' + asset, htmlFiles.every((f) => !/(20261224-v20159|20261226-v202220|20261225-v20204|20261226-v202222|20261230-v202238p)/.test((read(f).match(new RegExp(asset.replace(/[.]/g, '\\.') + '\\?v=[^"]+')) || [''])[0])));
  }
  const challenge = read('challenge.html');
  for (const asset of ['js/challenge.js', 'js/challenge-referral-v1.js', 'js/challenge-access-v1.js']) check('challenge.html 캐시 키 v202225: ' + asset, challenge.includes(asset + '?v=' + KEY));
}
console.log('PASS v2.02.25 records gate · auth expiry · copy · align · feedback contract (' + passed + ' checks)');
