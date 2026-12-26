'use strict';
/*
 * v2.02.28k 로컬 배치 10차 — 석담님 2026-12-27 05:19 직접 지시 3건 계약 검증
 * (브라우저·네트워크 없음, 정적 + VM)
 *
 *  1) 설문 「교사용 와이파이」 → 「와이파이」
 *     - 자체설문 카탈로그(js/beagu-survey-catalog-v1.js Q45 ⑪⑫ 행·이모지 키), 볼리 2026 카탈로그(js/school-qa-core.mjs)를
 *       DB 카탈로그(supabase/functions/_shared/questionnaire-2026.mjs)와 같은 「와이파이(...)」로 맞춘다.
 *     - 공개 화면·스크립트·에이전트 안내·데이터에 「교사용 와이파이」가 남지 않는다.
 *     - 이미 수집한 2026 응답 시트 헤더 호환 별칭(scripts/beagu-2026-results-core.js · noon-sync.gs)과 그 시험은 유지한다.
 *  2) 공개 문서에서 내부 운영·집계 제외 규칙 비공개(삭제)
 *     - privacy.html: 한눈에 보기 4번째 불릿, 5절(운영자 기기·자동화 브라우저 제외), 브라우저 저장소 beagu-owner-device-v1,
 *       이용자의 권리 목록의 운영자 기기 제외 항목 삭제 · 절 번호 1~10 재정렬.
 *     - 공개 페이지·에이전트 안내 어디에도 owner-device · X-Beagu-Test · 운영자 기기 · 자동화 브라우저 · webdriver 없음.
 *     - 기능(js/visit-stats.js·index.html 등)은 그대로 동작한다.
 *  3) 회원증 만들기 화면(member-card.html + CSS + stage1 JS) 정리
 *     - 1번: 설문 1스테이지 문구 한 줄로 요약(적립코드 문단 제거).
 *     - 2번 안에 회원번호 로그인 + 적립코드 등록 접힘 상자(#couponPanel) 통합.
 *     - 3번: 문구 한 줄 요약.
 *     - 1·2·3번 우측 버튼(설문 참여·회원번호 로그인·회원번호 만들기) 같은 모양(색·높이·너비·테두리).
 *     - 초기/비로그인 상태에서 상태 확인이 실패해도 3번 아래에 오류 문구를 기본으로 띄우지 않는다(VM 으로 확인).
 *     - 캐시 키 k(20261227-v202228k): member-card CSS/JS, stage1 JS, 자체설문 로더·카탈로그.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };
const REV = '20261227-v202228k';
// v2.02.28m 로컬 배치 12차: 회원증 CSS·JS·stage1 로더 키를 20261227-v202228m 으로 올렸다(회원번호 생성기·구독 Lv.0 문구).
const REV_M = '20261227-v202228m';

const memberHtml = read('member-card.html');
const memberCss = read('styles/beagu-member-card-v1.css');
const memberJs = read('js/beagu-member-card-v1.js');
const stage1 = read('js/beagu-member-stage1-v1.js');
const catalogJs = read('js/beagu-survey-catalog-v1.js');
const selfSurvey = read('js/beagu-self-survey-v1.js');
const qaCore = read('js/school-qa-core.mjs');
const surveyHtml = read('survey.html');

// ── 0. 구문 ────────────────────────────────────────────────────────────────
for (const [name, src] of [['stage1', stage1], ['member-card', memberJs], ['catalog', catalogJs.replace(/^export const SURVEY_CATALOG = /m, 'const SURVEY_CATALOG = ')]]) {
  assert.doesNotThrow(() => new vm.Script(src, { filename: name }), name);
}
check('changed scripts parse (stage1 · member-card · catalog)', true);

// ── 1. 「교사용 와이파이」 → 「와이파이」 ────────────────────────────────────
{
  const WIFI = '와이파이(안정적으로 연결되는 공간)';
  const WIFI_WEAK = '와이파이(연결이 자주 끊기거나 불안정한 공간)';
  const OLD_WIFI = '교사용 와이파이(안정적으로 연결되는 공간)';
  const OLD_WIFI_WEAK = '교사용 와이파이(연결이 자주 끊기거나 불안정한 공간)';

  // DB 카탈로그(정본)는 이미 「와이파이」다.
  const dbCatalog = read('supabase/functions/_shared/questionnaire-2026.mjs');
  const opts = read('js/2026-questionnaire-options-v1.2.js');
  check('db questionnaire-2026 has 와이파이(안정) row', dbCatalog.includes('"복합기","' + WIFI + '","' + WIFI_WEAK + '","녹음 가능한 학교 제공 업무용 전화"'));
  check('2026-questionnaire-options has 와이파이 rows', opts.includes('"' + WIFI + '"') && opts.includes('"' + WIFI_WEAK + '"'));
  check('db questionnaire-2026 has no 교사용 와이파이', !dbCatalog.includes('교사용 와이파이') && !opts.includes('교사용 와이파이'));

  // 자체설문 카탈로그(survey.html → beagu-self-survey-v1.js → beagu-survey-catalog-v1.js)
  const q45Start = catalogJs.indexOf('"Q45": {');
  const q45End = catalogJs.indexOf('"Q46": {', q45Start);
  const q45 = catalogJs.slice(q45Start, q45End);
  check('survey catalog Q45 exists', q45Start > 0 && q45End > q45Start);
  check('survey catalog Q45 rows use 와이파이 labels', q45.includes('"' + WIFI + '"') && q45.includes('"' + WIFI_WEAK + '"'));
  check('survey catalog Q45 emoji keys use 와이파이 labels', q45.includes('"' + WIFI + '": "📶"') && q45.includes('"' + WIFI_WEAK + '": "📶⚠️"'));
  check('survey catalog Q45 has no 교사용 와이파이', !q45.includes('교사용 와이파이'));
  check('survey catalog keeps 13 Q45 rows', (q45.match(/^      "/gm) || []).length >= 15 && q45.includes('"녹음 가능한 학교 제공 업무용 전화"'));

  // 볼리 2026 문항 카탈로그(FULL_QUESTION_CATALOG Q45 rows)
  check('school-qa-core 2026 Q45 rows use 와이파이 labels', qaCore.includes('"복합기","' + WIFI + '","' + WIFI_WEAK + '","녹음 가능한 학교 제공 업무용 전화"'));
  check('school-qa-core has no 교사용 와이파이', !qaCore.includes('교사용 와이파이'));

  // 자체설문 로더·카탈로그 캐시 키
  check('self-survey imports catalog with k key', selfSurvey.includes('./beagu-survey-catalog-v1.js?v=' + REV + '"'));
  const participateHtml = read('participate.html');
  check('participate.html loads self-survey with n key', participateHtml.includes('js/beagu-self-survey-v1.js?v=20261227-v202228n"'));

  // 공개 화면·스크립트·에이전트 안내·데이터에 「교사용 와이파이」가 남지 않는다.
  const offenders = [];
  const walk = (dir, exts) => {
    for (const name of fs.readdirSync(path.join(root, dir))) {
      const rel = dir + '/' + name;
      const full = path.join(root, rel);
      if (fs.statSync(full).isDirectory()) { walk(rel, exts); continue; }
      if (!exts.some((e) => name.endsWith(e))) continue;
      if (read(rel).includes('교사용 와이파이')) offenders.push(rel);
    }
  };
  for (const f of fs.readdirSync(root)) if (f.endsWith('.html')) { if (read(f).includes('교사용 와이파이')) offenders.push(f); }
  walk('js', ['.js', '.mjs']);
  walk('agents', ['.md', '.json']);
  walk('data', ['.json', '.js']);
  walk('supabase', ['.mjs', '.ts', '.js', '.sql']);
  for (const f of fs.readdirSync(path.join(root, 'scripts'))) {
    if (!/\.(js|mjs|gs|py)$/.test(f)) continue;
    if (f === 'beagu-2026-results-core.js' || f === 'beagu-2026-noon-sync.gs') continue; // 이미 수집한 응답 시트 헤더 호환 별칭
    if (read('scripts/' + f).includes('교사용 와이파이')) offenders.push('scripts/' + f);
  }
  check('no 공개 화면·스크립트·에이전트·데이터 with 교사용 와이파이', offenders.length === 0, offenders.join(','));

  // 이미 수집한 2026 응답 시트(헤더에 옛 표현) 호환 별칭과 그 시험은 유지 — 데이터 재수집 없이 계속 읽는다.
  const core = read('scripts/beagu-2026-results-core.js');
  const noon = read('scripts/beagu-2026-noon-sync.gs');
  for (const [name, src] of [['results-core', core], ['noon-sync', noon]]) {
    check(name + ' keeps exact historical alias for collected Q45 headers',
      src.includes("index===10&&label==='" + OLD_WIFI + "'&&expectedLabel==='" + WIFI + "'") &&
      src.includes("index===11&&label==='" + OLD_WIFI_WEAK + "'&&expectedLabel==='" + WIFI_WEAK + "'"));
    check(name + ' alias is exact to the two Q45 rows only', (src.match(/교사용 와이파이/g) || []).length === 2);
  }
  const pipe = read('tests/2026-question-results-pipeline.mjs');
  check('pipeline test still exercises historical alias', pipe.includes("former[13]='Q45. 문항 [⑪ " + OLD_WIFI + "]'") && pipe.includes("former[14]='Q45. 문항 [⑫ " + OLD_WIFI_WEAK + "]'"));
  check('wording history doc kept (past-fixed log)', read('docs/2026-q45-wording-history.md').includes('교사용 와이파이(안정적으로 연결되는 공간)'));
}

// ── 2. 공개 문서에서 내부 운영·집계 제외 규칙 비공개(삭제) ─────────────────
{
  const privacy = read('privacy.html');
  const INTERNAL = /owner-device|X-Beagu-Test|운영자 기기|자동화 브라우저|자동화 도구|webdriver/i;
  check('privacy has no internal operator rules', !INTERNAL.test(privacy));

  // 한눈에 보기: 불릿 3개만(운영자 기기 불릿 삭제)
  const glance = (privacy.match(/<nav class="guide-quicknav"[\s\S]*?<\/nav>/) || [''])[0];
  check('privacy glance has 3 bullets', (glance.match(/<li>/g) || []).length === 3 && !glance.includes('owner-device') && !glance.includes('5절'));

  // 절 번호 1~10 재정렬(운영자 기기 제외 절 삭제)
  const headings = [...privacy.matchAll(/<h2 id="([^"]+)">([^<]+)<\/h2>/g)].map((m) => ({ id: m[1], text: m[2] })).filter((h) => h.id !== 'beagu-common-notice-title');
  check('privacy has 10 sections', headings.length === 10);
  check('privacy sections numbered 1..10 in order', headings.every((h, i) => h.text.startsWith((i + 1) + '. ')) && headings.map((h) => h.id).join(',') === 'scope,collect,not-collected,browser,retention,rights,safety,outsourcing,contact,changes');
  check('privacy section 5 is 보유 기간과 파기', headings[4].text === '5. 보유 기간과 파기' && !privacy.includes('id="owner-device"'));
  check('privacy section 10 is 방침의 변경', headings[9].text === '10. 방침의 변경');

  // 브라우저 저장소 목록: 운영자 기기 표시 삭제, 나머지 유지
  const browser = (privacy.match(/<h2 id="browser">[\s\S]*?<\/ul>/) || [''])[0];
  check('privacy browser storage list drops beagu-owner-device-v1', !browser.includes('beagu-owner-device-v1') && browser.includes('beagu-visitor-v1') && browser.includes('beagu-widget-device-v1') && browser.includes('beagu-level-session-v1'));
  // 이용자의 권리 목록: 운영자 기기 제외 항목 삭제
  const rights = (privacy.match(/<h2 id="rights">[\s\S]*?<\/ul>/) || [''])[0];
  check('privacy rights list drops owner-device toggle', !rights.includes('운영자 기기') && !rights.includes('owner-device') && rights.includes('대화 내역 삭제') && rights.includes('문의·불편 접수'));
  check('privacy keeps service data facts', ['회원번호', '학교 단위 조사 통계', '개인 계정과 연결하지 않습니다', 'beagu-visitor-v1', '볼리', 'release-policy.html'].every((k) => privacy.includes(k)));
  check('privacy effective date updated to 2026-12-27', privacy.includes('시행일 2026년 12월 27일'));

  // 다른 공개 문서·에이전트 안내에도 내부 규칙이 없다 (index.html·school-qa.html 은 위젯 구현 스크립트가 인라인이라 제외 — 기능 코드는 유지)
  const pubOffenders = [];
  const pub = (rel) => { if (INTERNAL.test(read(rel))) pubOffenders.push(rel); };
  for (const f of fs.readdirSync(root)) if (f.endsWith('.html') && f !== 'index.html' && f !== 'school-qa.html') pub(f);
  for (const name of fs.readdirSync(path.join(root, 'agents'))) {
    if (name.endsWith('.md') || name.endsWith('.json')) pub('agents/' + name);
  }
  check('public docs and agent guides expose no internal operator rules', pubOffenders.length === 0, pubOffenders.join(','));
  check('only app pages with inline widget code carry the filtering implementation', ['index.html', 'school-qa.html'].every((f) => INTERNAL.test(read(f))) && read('privacy.html') === privacy);

  // 문서만 지우고 기능은 그대로다 — 방문자 제외·시험 요청 처리는 스크립트에 남아 있다.
  const visit = read('js/visit-stats.js');
  check('visit-stats still supports owner-device toggle (feature kept)', visit.includes("params.get('owner-device')") && visit.includes("beagu-owner-device-v1") && visit.includes("if(toggle==='on')localStorage.setItem(ownerKey,'1')"));
  check('chat pages still send X-Beagu-Test for test requests (feature kept)', ['index.html', 'school-qa.html'].every((f) => read(f).includes('"X-Beagu-Test": "1"')) && read('js/beagu-bolly-widget-v1.js').includes("'X-Beagu-Test': '1'"));
  check('owner-device exclusion test file untouched', read('tests/owner-device-exclusion.cjs').includes('owner-device-exclusion: 13/13 scenarios passed'));
}

// ── 3. 회원증 만들기 화면 정리 ─────────────────────────────────────────────
{
  const guestStart = memberHtml.indexOf('<section class="beagu-mc-guest" id="memberCardGuest"');
  const guestEnd = memberHtml.indexOf('<div id="memberCardApp"');
  const guest = memberHtml.slice(guestStart, guestEnd);
  const step = (id) => {
    const s = guest.indexOf('id="' + id + '"');
    const e = guest.indexOf('</li>', s);
    return guest.slice(s, e);
  };
  const s1 = step('memberCardStepGet');
  const s2 = step('memberCardStepOpen');
  const s3 = step('memberCardStepCreate');

  check('guest box and 3 steps exist', guestStart > 0 && guestEnd > guestStart && s1.length > 0 && s2.length > 0 && s3.length > 0);
  const titles = [...memberHtml.matchAll(/class="beagu-mc-guest-step-title">([^<]+)</g)].map((m) => m[1]);
  // v2.02.28m: 3번 단계는 회원번호 생성기(issue_lv0)로 바뀌었다.
  check('3 step titles', titles.join('|') === '1. 회원번호 받기|2. 받은 회원번호로 회원증 열기|3. 회원번호 즉시 만들기');

  // 1번: 설문 1스테이지 문구 한 줄 요약, 적립코드 문단 제거
  check('step 1 has a single concise text', (s1.match(/beagu-mc-guest-step-text/g) || []).length === 1 && s1.includes('설문 1스테이지(13문항)를 마치면 회원번호가 자동 발급되고 배구공 100개(Lv.1)가 쌓여요.'));
  check('step 1 no longer mentions 적립코드', !s1.includes('적립코드'));
  check('step 1 title row + 설문 참여 link', /class="beagu-mc-guest-step-row"[\s\S]*?<a class="beagu-mc-btn beagu-mc-guest-step-btn" id="memberCardSurveyBtn" href="participate\.html">설문 참여<\/a>/.test(s1));

  // 2번: 회원번호 로그인 + 적립코드 등록(#couponPanel) 통합
  check('#couponPanel moved inside step 2', s2.includes('<details class="beagu-mc-panel beagu-mc-toggle" id="couponPanel" aria-labelledby="couponPanelTitle">') && memberHtml.indexOf('id="couponPanel"') < guestEnd);
  check('#couponPanel removed from shared toggles below app', !memberHtml.slice(memberHtml.indexOf('id="memberCardSharedToggles"')).includes('id="couponPanel"'));
  check('#couponPanel stays a collapsed details with full content', s2.includes('<summary id="couponPanelTitle">적립코드 등록</summary>') && s2.includes('id="couponCodeInput"') && s2.includes('id="couponRedeemBtn">적립코드 등록</button>') && s2.includes('id="couponStatus"') && !/<details[^>]*id="couponPanel"[^>]*\bopen\b/.test(s2));
  check('step 2 login button + row', /class="beagu-mc-guest-step-row"[\s\S]*?<button type="button" class="beagu-mc-btn beagu-mc-guest-step-btn" id="memberCardLoginBtn">회원번호 로그인<\/button>/.test(s2));
  // v2.02.28m: 12/25 날짜 기준 → 구글폼즈 설문 기준.
  check('step 2 text carries coupon instruction + 구글폼즈 shared-code guide', s2.includes('이미 회원번호가 있으면 입력해 회원증을 열어요.') && s2.includes('구글폼즈로 설문에 참여하시고 공용참여코드(2****)를 받으셨다면 아래 「적립코드 등록」에 입력해 주세요. 회원번호가 자동으로 발급되고 Lv.2 회원증이 열려요.') && !s2.includes('12/25'));
  check('login button still opens existing A1 dialog event', memberJs.includes("loginBtn?.addEventListener('click', () => window.dispatchEvent(new Event('beagu:participation-open')));"));
  check('coupon redeem still uses login action with survey token', memberJs.includes("body: JSON.stringify({ action: 'login', code })") && memberJs.includes("'X-Beagu-Survey-Token': surveyToken()"));

  // 3번: 문구 한 줄 요약 + 버튼
  // v2.02.28m: 3번 = 「회원번호 즉시 만들기 (Lv.0)」 버튼 한 번으로 Lv.0 회원번호 즉시 발급 + 자동 로그인.
  check('step 3 concise text names generator + survey Lv.1 path', (s3.match(/beagu-mc-guest-step-text/g) || []).length === 1 && s3.includes('버튼 한 번으로 Lv.0 회원번호와 회원증이 바로 만들어지고 로그인돼요. 학교 구독 같은 개인 기능을 Lv.0부터 쓸 수 있어요. 설문 1스테이지(13문항)를 마치면 배구공 100개와 Lv.1 열람 권한이 함께 열려요.'));
  check('step 3 title row + 회원번호 즉시 만들기 (Lv.0) button', /class="beagu-mc-guest-step-row"[\s\S]*?<button id="issueLv0Btn" class="beagu-mc-btn beagu-mc-guest-step-btn" type="button">회원번호 즉시 만들기 \(Lv\.0\)<\/button>/.test(s3) && !s3.includes('createMemberCode'));
  check('step 3 keeps feedback live regions (stage1 + generator)', /id="memberBotCheck"><\/div>\s*<p class="beagu-mc-feedback" id="memberEnrollmentFeedback" role="status" aria-live="polite"><\/p>\s*<p class="beagu-mc-feedback" id="issueLv0Feedback" role="status" aria-live="polite"><\/p>/.test(s3));
  check('generator JS calls issue_lv0 and stores the Lv.0 session', memberJs.includes("JSON.stringify({ action: 'issue_lv0' })") && memberJs.includes('setToken(issuedToken, 0);') && memberJs.includes("issueLv0Btn?.addEventListener('click', () => { void issueLv0Member(); });"));

  // 버튼 3개 같은 모양(색·높이·너비·테두리) — 같은 클래스 조합, secondary 없음
  const stepBtns = [...guest.matchAll(/<(?:a|button)[^>]*class="([^"]*beagu-mc-guest-step-btn[^"]*)"[^>]*>([^<]+)</g)].map((m) => ({ cls: m[1], label: m[2] }));
  check('3 unified step buttons with same class', stepBtns.length === 3 && stepBtns.every((b) => b.cls === 'beagu-mc-btn beagu-mc-guest-step-btn') && stepBtns.map((b) => b.label).join('|') === '설문 참여|회원번호 로그인|회원번호 즉시 만들기 (Lv.0)');
  check('CSS step button unified: width 112 / min-height 44 / same color+border', /\.beagu-mc-guest-steps \.beagu-mc-guest-step-btn \{[^}]*width: 112px;[^}]*min-height: 44px;[^}]*border: 1px solid #1d4ed8; background: #1d4ed8; color: #fff;/.test(memberCss));
  check('CSS step button hover/secondary/disabled same palette', memberCss.includes('.beagu-mc-guest-steps .beagu-mc-guest-step-btn:hover { background: #1a44bd; border-color: #1a44bd; }') && memberCss.includes('.beagu-mc-guest-steps .beagu-mc-guest-step-btn.secondary { background: #1d4ed8; color: #fff; border-color: #1d4ed8; }') && memberCss.includes('.beagu-mc-guest-steps .beagu-mc-guest-step-btn:disabled { opacity: .55; cursor: wait; }'));
  check('CSS mobile step button uniform width 96 + title 14.5 (step 3 title fits one line)', memberCss.includes('.beagu-mc-guest-steps .beagu-mc-guest-step-btn { width: 96px; padding: 8px 4px; font-size: 12.5px; }') && memberCss.includes('.beagu-mc-guest-steps .beagu-mc-guest-step-title { font-size: 14.5px; }') && memberCss.includes('.beagu-mc-guest-steps .beagu-mc-guest-step-row { gap: 8px; }'));
  check('CSS step row: title left, button right (all 3)', memberCss.includes('.beagu-mc-guest-steps .beagu-mc-guest-step-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }') && memberCss.includes('.beagu-mc-guest-steps .beagu-mc-guest-step { display: block; padding-top: 12px; border-top: 1px solid #e3ecfa; }'));
  check('CSS nested coupon panel inside step 2', memberCss.includes('.beagu-mc-guest-steps #couponPanel { margin: 10px 0 0; padding: 12px 14px; border: 1px solid #d6e2f5; border-radius: 14px; background: #f8fbff; }'));
  check('CSS hides empty feedback (no default error gap)', memberCss.includes('.beagu-mc-guest-steps #memberEnrollmentFeedback:empty { display: none; }'));

  // 상태 표시 로직: 초기 실패 문구는 저장된 인증이 있을 때만, 버튼은 상태 확인 실패로 잠그지 않는다
  check('stage1 syncCreate only locks on explicit creationReady:false', stage1.includes('create.disabled=busy||!!state||existingMember||!navigator.locks||(!!config&&!config.creationReady);'));
  check('stage1 refresh catch shows status error only with stored credential', stage1.includes("if(feedback)feedback.textContent=hasLocalCredential()?message(error.message):'';syncCreate();"));
  check('stage1 paint shows ready message only when a create button exists and config says creationReady:false', stage1.includes(":existingMember?'':(create&&config&&!config.creationReady)?'회원번호 생성 기능을 준비하고 있습니다.':'';"));
  check('stage1 maps CREATION_UNAVAILABLE to a clear message', stage1.includes("CREATION_UNAVAILABLE:'지금은 회원번호를 만들 수 없어요. 잠시 후 다시 시도해 주세요.'"));
  check('stage1 no longer uses unguarded config?.creationReady lock', !stage1.includes('!config?.creationReady'));

  // 캐시 키 k
  check('member-card CSS / JS n keys, stage1 m key', memberHtml.includes('styles/beagu-member-card-v1.css?v=20261227-v202228n') && memberHtml.includes('js/beagu-member-card-v1.js?v=20261227-v202228n') && memberHtml.includes('js/beagu-member-stage1-v1.js?v=' + REV_M));
  check('store.html member-card CSS key n', read('store.html').includes('styles/beagu-member-card-v1.css?v=20261227-v202228n'));
}

// ── 4. VM: 초기/비로그인 상태에서는 상태 확인 실패 문구가 기본 노출되지 않는다 ─
(async () => {
  function runStage1({ storage = {}, status = null, statusThrows = false }) {
    // v2.02.28m: member-card.html 에 더 이상 #createMemberCode 버튼이 없다(stage1 은 기존 Lv.0 자격 확인만 맡는다).
    const els = {
      memberCardGuest: {},
      memberEnrollmentFeedback: { textContent: '' },
      lv0MemberCard: { hidden: true, querySelector: () => null, setAttribute() {} },
      memberCurrentLevel: { hidden: true, textContent: '' },
      lv0MemberCode: { textContent: '' },
    };
    const store = new Map(Object.entries(storage));
    const ctx = {
      document: { getElementById: (id) => els[id] || null },
      navigator: { locks: { request: async (_name, fn) => fn() } },
      localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
      window: { addEventListener() {} },
      SUPABASE_URL: 'https://example.invalid',
      AbortSignal: { timeout: () => undefined },
      setTimeout, clearTimeout, console,
      fetch: async () => {
        if (statusThrows) throw new TypeError('Failed to fetch');
        return { ok: status.ok !== false, status: status.ok === false ? 503 : 200, json: async () => status };
      },
    };
    vm.createContext(ctx);
    new vm.Script(stage1, { filename: 'beagu-member-stage1-v1.js' }).runInContext(ctx);
    return new Promise((resolve) => setTimeout(() => resolve({
      feedback: els.memberEnrollmentFeedback.textContent,
      currentLevel: els.memberCurrentLevel.hidden,
    }), 40));
  }

  const guestNetworkFail = await runStage1({ statusThrows: true });
  check('vm guest + status network failure: no error text by default', guestNetworkFail.feedback === '' && guestNetworkFail.currentLevel === true);

  const guestServerFail = await runStage1({ status: { ok: false, error: 'UNAVAILABLE' } });
  check('vm guest + status 5xx: no error text by default', guestServerFail.feedback === '');

  const memberNetworkFail = await runStage1({ statusThrows: true, storage: { 'beagu-member-card-credential-v1': 'a'.repeat(64) } });
  check('vm stored credential + status failure: error text shown', memberNetworkFail.feedback.includes('지금은 회원증을 확인하거나 발급할 수 없습니다'));

  const notReady = await runStage1({ status: { ok: true, available: false, existing: false, creationReady: false } });
  check('vm creationReady:false without a create button: no preparation message', notReady.feedback === '');

  const ready = await runStage1({ status: { ok: true, available: false, existing: false, creationReady: true } });
  check('vm creationReady:true: empty feedback', ready.feedback === '');

  console.log('PASS v202228k local batch 10 — 와이파이 문구 · 내부 규칙 비공개 · 회원증 만들기 UI (' + passed + ' checks)');
})().catch((error) => { console.error(error); process.exitCode = 1; });
