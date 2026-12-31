/* v2.02.30d 로컬 배치 22차(2/2) — 석담님 22:44~23:00 지시 검증
 *  1) 스토어 지갑: 「차감돼요」 안내문·「회원증·로그인 / 인벤토리 / 설문으로 배구공 모으기」 버튼 삭제
 *  2) 위젯 볼리: FAB '비서 볼리' 글자 제거 · HUD 경험치 바 메이플식(EXP 30.00% + 노랑→초록 바)
 *  3) 챌린지 「나의 전용 초대 링크」 복구(3.0 기다리지 않음) — js/challenge-invite-v1.js
 *  4) 회원증 「경험치 모으는 방법」 버튼 4개 · 「1명당 +N」 배지
 *  5) 주제 행 「교원 구성이 다른 지역」 설명에 숫자 근거
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) { pass++; console.log('  PASS ' + name); } else { fail++; console.log('  FAIL ' + name + (detail ? ' — ' + JSON.stringify(detail).slice(0, 300) : '')); } };

// 1) 스토어
const store = read('store.html');
check('스토어: 지갑 안내문(차감돼요) 삭제', !store.includes('storeBallNote') && !store.includes('차감돼요'));
check('스토어: 지갑 버튼 3개 묶음 삭제', !store.includes('beagu-store-account-actions') && !store.includes('설문으로 배구공 모으기') && !store.includes('>회원증 · 로그인<'));
check('스토어: 남은 것 — 보유 배구공 칸·로그인 안내·모으는 방법', store.includes('id="storeBallCount"') && store.includes('id="storeAccountText"') && store.includes('배구공 모으는 방법'));
check('스토어: 1명당 표기 · EXP 없음', store.includes('1명당 +100 🏐') && store.includes('1명당 +10 🏐') && !store.includes('경험치(EXP)'));

// 2) 위젯
const wj = read('js/beagu-bolly-widget-v1.js');
const wc = read('styles/beagu-bolly-widget-v1.css');
check('위젯: FAB 「비서 볼리」 글자 제거(마스코트만)', !/<span class="beagu-bw-fab-text">/.test(wj) && wj.includes('id="beaguBwFab"'));
check('위젯: HUD 경험치 「EXP NN%」 (v2.02.33a 배치 32차 정수 % — 소수점 제거 · v2.02.45 HUD 설명 버튼)', wj.includes("const short = 'EXP ' + Math.round((shown / span) * 100) + '%';") && wj.includes('>EXP 0%</button>'));
check('위젯 CSS: 메이플식 바(노랑→초록·어두운 테두리)', /beagu-bw-hud-exp-fill\{[^}]*linear-gradient\(180deg,#fff36b/.test(wc) && /beagu-bw-hud-exp-track\{[^}]*background:#2c3a2a/.test(wc));
check('위젯 CSS: FAB 좌우 패딩 축소(gap:0;padding:4px)', wc.includes('.beagu-bw-fab{pointer-events:auto;display:inline-flex;align-items:center;gap:0;padding:4px;'));

// 3) 챌린지 초대 링크
const ch = read('challenge.html');
const cj = read('js/challenge-invite-v1.js');
check('챌린지: 3.0 안내·비활성 자리표시 삭제', !ch.includes('3.0 업데이트 이후 활성화됩니다.') && !ch.includes('value="발급 전"'));
check('챌린지: 초대 링크 블록 마크업', ch.includes('id="challengeSiteInvite"') && ch.includes('id="challengeSiteInviteLink"') && ch.includes('id="copyChallengeSiteInvite"') && ch.includes('id="challengeSiteInviteFeedback"'));
// v2.02.33c(배치 34차 #117·#120): 초대 한도 표시(inviteLimit) 삭제 · 스크립트 키 v202233c · 초대 링크 Lv.1 제한 안내 삭제.
check('챌린지: 스크립트 연결(v202233c) · inviteLimit 삭제', ch.includes('js/challenge-invite-v1.js?v=20261230-v202238p') && !ch.includes('id="inviteLimit"'));
check('challenge-invite-v1.js: site_invite 호출 · site_ref URL · 두 저장 키 · 상태 문구', cj.includes("action: 'site_invite'") && cj.includes("'https://baeguindex.com/?site_ref='") && cj.includes("const MEMBER_KEY = 'beagu-member-login-session-v2'") && cj.includes('회원증에서 회원번호를 만들거나 로그인하면 초대 링크가 만들어져요.'));
check('challenge-invite-v1.js: details 열 때만 호출 + 클립보드 복사', cj.includes("block.addEventListener('toggle'") && cj.includes('navigator.clipboard.writeText'));

// 4) 회원증
const mc = read('member-card.html');
const mcj = read('js/beagu-member-card-v1.js');
check('회원증: 「경험치 모으는 방법」 블록 + 버튼 4개', mc.includes('id="memberCardExpEarn"') && mc.includes('설문 1~6스테이지') && mc.includes('최대 +320 EXP') && mc.includes('1명당 +100 EXP') && mc.includes('1명당 +10 EXP') && mc.includes('최대 +200 EXP'));
const earnBlock = mc.slice(mc.indexOf('id="memberCardExpEarn"'), mc.indexOf('id="memberCardKeepNote"'));
check('회원증: 버튼은 배구공 없이 경험치만', earnBlock.length > 500 && !earnBlock.includes('🏐'));
check('회원증: 버튼 클릭 위임(data-mc-earn-open)', mcj.includes('data-mc-earn-open') && mc.includes('data-mc-earn-open="memberCardInvitePanel"') && mc.includes('data-mc-earn-open="couponPanel"'));
check('회원증: /명 표기 없음(1명당)', !mc.includes('/명'));

// 4-2) 위젯 바구니 받기 연출(#53411) · 회원증 버튼 이름(#53434) · 기수별 1회(#53484)
check('위젯: 바구니 받기 연출 마크업·함수·호출', wj.includes('id="beaguBwCatch"') && wj.includes('function playCatch(') && wj.includes('if (balls) playCatch(balls);'));
check('위젯: 1~2개는 그 수만큼 · 수십~수백은 쏟아짐(16개)', wj.includes("const shower = n > 2;") && wj.includes('(n > 10 ? 16 : n)') && wj.includes('reduce') );
check('위젯 CSS: 바구니·낙하·흔들기 키프레임', wc.includes('.beagu-bw-catch-basket') && wc.includes('@keyframes beaguBwCatchFall') && wc.includes('@keyframes beaguBwBasketOut') && wc.includes('.beagu-bw-fabbox.is-catching .beagu-bw-anim'));
check('회원증: 버튼 이름 「회원증 저장」', mc.includes('id="saveMemberCardPNG">회원증 저장</button>') && !mc.includes('회원증 PNG 저장</button>'));
check('기수별 1회 표기(연도별 1회 없음)', store.includes('기수별 1회') && mc.includes('기수별 1회') && !store.includes('연도별 1회') && !mc.includes('연도별 1회'));

// 4-3) 챌린지 순번 조회 실패(#52855): 2026 조사 참여 기록이 없을 때 「순번 없음」 + 안내, 「순번 조회 실패」는 진짜 오류에만
const cj2 = read('js/challenge.js');
check('챌린지: 참여 기록 없음(403)은 「순번 없음」·안내·재시도 숨김', cj2.includes('noChallengeRecord = true') && cj2.includes("'순번 없음' : '순번 조회 실패'") && cj2.includes('2026 배구지수 조사 참여 기록이 확인되지 않았어요') && cj2.includes('retry.hidden = !!(error && error.noChallengeRecord)'));
// v2.02.33c(배치 34차): challenge.js·referral·invite·access 키를 v202233c 로 올렸다.
check('챌린지: challenge.js 캐시 키 갱신(v202233c)', ch.includes('js/challenge.js?v=20261230-v202238p'));

// 4-4) 볼리 첫 인삿말·스몰토크 100 (#53702·#53813)
{
  const stCount = (wj.match(/\bST\(/g) || []).length;
  check('스몰토크 100개 + 조건 함수(ST) 구조', wj.includes('const SMALL_TALK = [') && stCount === 100);
  check('첫 인삿말이 한 줄로 짧게 요일(공휴일·주말)·날씨 또는 절기·교육이슈를 반영(#54102)', wj.includes("const head = c.holiday ? c.holiday : (c.isWeekend ? dowName + '요일 주말' : dowName + '요일');") && wj.includes("if (c.weather) bits.push(c.weather.replace('지금 바깥은 ', '').replace(/\\.$/, '') + '.');") && wj.includes("else if (c.term) bits.push(c.term + ' 무렵이에요.');") && wj.includes("'요즘은 ' + c.edu + ' 얘기가 들려요.'") && !wj.slice(wj.indexOf('function dailyGreeting()'), wj.indexOf('const PROACTIVE_LINES')).includes('웹사이트 이용 중 불편한 점'));
  check('공휴일·절기 표(2026~2027) · 날씨는 한국일 때만(wttr.in)', wj.includes('const KR_HOLIDAYS = {') && wj.includes("'2027-02-07': '설날'") && wj.includes('const KR_SOLAR_TERMS = [') && wj.includes("fetch('https://wttr.in/?format=j1'") && wj.includes('/korea|대한민국/i.test(country)'));
  check('개인화: 회원·레벨·배구공·경험치 조건 + 안 본 문장 우선(기억 24개)', wj.includes('function readMemberBits') && wj.includes("c.hasMember && c.level === 1") && wj.includes('SMALL_TALK_SEEN_KEY') && wj.includes('fresh.length ? fresh : pool'));
  check('startChat 이 dailyGreeting() 사용 · 말풍선 풀에 pickSmallTalk()', wj.includes("state.chat = [{ role: 'bot', text: dailyGreeting(), chips }];") && wj.includes('() => pickSmallTalk(),'));
  check('인삿말·스몰토크에 어색한 외래 표기 없음(學校·번역투 표현)', !wj.includes('學校') && !/를 통해|에 의해|하시기 바랍니다/.test(wj.slice(wj.indexOf('const KR_HOLIDAYS'), wj.indexOf('const QUIET_KEY'))));
}

// 4-5) HUD 정렬·얇은 바 (#53964) · 위젯 클릭 동작 (#53888)
check('HUD: EXP% 왼쪽 · 인벤토리 오른쪽(space-between) · 바 높이 6px', /beagu-bw-hud-exp\{[^}]*justify-content:space-between/.test(wc) && /beagu-bw-hud-exp-track\{[^}]*height:6px/.test(wc));
check('위젯: 한 번 누르면 대화, 두 번 누르면(event.detail>=2) 디자인 펼침', wj.includes("if (d >= 2) { void openDesign(); return; }") && wj.includes("if (state.open) { if (designState.open) closeDesign(); else close(); }") && wj.includes('async function openDesign()'));
check('위젯 디자인: 목록(store_summary)·적용(store_equip_bolly)·스토어 안내', wj.includes('id="beaguBwDesign"') && wj.includes("action: 'store_summary'") && wj.includes("action: 'store_equip_bolly'") && wj.includes("store.html#bolly-design"));
check('위젯: 연속 클릭으로 토스 게임을 시작하지 않는다(클릭 핸들러에 widgetTossOpen 없음)', !/fab\.addEventListener\('click'[\s\S]{0,900}widgetTossOpen/.test(wj));
check('5초 연타 → 화면 전체 배구 토스(#54133): 스트릭 5,000ms·fixed 호스트·엔진 mount', wj.includes('const TOSS_STREAK_MS = 5000;') && wj.includes('function startFullscreenToss()') && wj.includes("host.className = 'beagu-bw-toss-host beagu-bw-toss-full';") && wj.includes("document.body.appendChild(host);") && wj.includes("variant: 'overlay', overlay: true, autoStart: true, stageLine: line, waiting: false"));
check('전체 화면 토스 CSS: position:fixed·inset:0·딤·말줄임 라벨', wc.includes('.beagu-bw-toss-host.beagu-bw-toss-full{position:fixed;inset:0') && wc.includes('.beagu-bw-toss-full-dim{') && wc.includes('.beagu-bw-toss-full .beagu-bw-toss-slot{position:absolute;inset:0'));
check('디자인 CSS: 크림·잉크 목록', wc.includes('.beagu-bw-design{') && wc.includes('.beagu-bw-design-item{') && wc.includes('.beagu-bw-design-apply{'));

// 5) 주제 행 설명
const tr = read('js/beagu-home-topic-rows-v1.js');
check('주제 행: 교원 구성 설명에 %p 숫자·방향', tr.includes('2급 정교사 비중') && tr.includes('%p') && /region-teacher-mix/.test(tr));

console.log(`\n${fail === 0 ? 'PASS' : 'FAIL'} v202230d local batch 22 (${pass + fail} checks, fail ${fail})`);
process.exit(fail === 0 ? 0 : 1);
