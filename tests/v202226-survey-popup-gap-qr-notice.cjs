'use strict';
/*
 * v2.02.26 「끝까지 잇는 코트」 — 계약 검증 (정적 + 작은 VM, 네트워크·브라우저 없음)
 *  1) 백로그 39: 설문 1~4단계 중 레벨업 축하 보류(큐잉), 5단계 완료 뒤 차례대로(Lv.1 → Lv.2)
 *  2) 백로그 35: 데스크탑(≥900px) 설문 보기 줄 폭 · 집중 모드 셸 선택자 · 모바일 무변경
 *  3) 백로그 36: 학교별 조사 QR·링크 → 구글 폼이 아니라 자체설문(survey.html?school=ID)에 학교 미리 입력
 *  4) 백로그 38(#107): 둘러보기(home.html)를 제외한 모든 메뉴 첫 화면 최하단 공지사항
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const REV = '20261226-v202226';
const levelup = read('js/beagu-levelup-celebration-v1.js');
const survey = read('js/beagu-self-survey-v1.js');
const surveyCss = read('styles/beagu-self-survey-v1.css');
const prefill = read('js/beagu-school-survey-prefill-v1.js');
const dialog = read('js/beagu-school-survey-dialog-v1.js');
const surveyHtml = read('participate.html');
const reportHtml = read('school-report.html');
const auth = read('js/beagu-participation-auth-v2.js');

// ── 0. 구문 ────────────────────────────────────────────────────────────────
for (const [name, src] of [['levelup', levelup], ['prefill', prefill], ['dialog', dialog], ['auth', auth]]) {
  assert.doesNotThrow(() => new vm.Script(src, { filename: name + '.js' }));
  passed += 1;
}

// ── 1. 캐시 키 ─────────────────────────────────────────────────────────────
check('levelup STYLE_HREF new rev', levelup.includes(`styles/beagu-levelup-celebration-v1.css?v=${REV}`));
check('levelup no old rev', !levelup.includes('20261225-v202214'));
for (const page of ['participate.html', 'member-card.html', 'levels.html']) {
  const html = read(page);
  check(page + ' celebration css rev', html.includes(`styles/beagu-levelup-celebration-v1.css?v=${REV}`));
  check(page + ' celebration js rev', html.includes(`js/beagu-levelup-celebration-v1.js?v=${REV}`));
}
check('challenge celebration js rev', read('challenge.html').includes(`js/beagu-levelup-celebration-v1.js?v=${REV}`));
check('auth dynamic loader rev', auth.includes(`js/beagu-levelup-celebration-v1.js?v=${REV}`) && auth.includes(`styles/beagu-levelup-celebration-v1.css?v=${REV}`));
check('survey self-survey js rev', surveyHtml.includes(`js/beagu-self-survey-v1.js?v=${REV}`));
check('survey self-survey css rev', surveyHtml.includes(`styles/beagu-self-survey-v1.css?v=${REV}`));
check('survey prefill rev', surveyHtml.includes(`js/beagu-school-survey-prefill-v1.js?v=${REV}`));
check('report prefill rev', reportHtml.includes(`js/beagu-school-survey-prefill-v1.js?v=${REV}`));
check('report dialog rev', reportHtml.includes(`js/beagu-school-survey-dialog-v1.js?v=${REV}`));
check('survey no old self-survey rev', !surveyHtml.includes('beagu-self-survey-v1.js?v=20261225-v20204') && !surveyHtml.includes('beagu-self-survey-v1.css?v=20261225-v20204'));

// ── 2. 백로그 39 — 보류·대기열 ──────────────────────────────────────────────
check('levelup hold state', levelup.includes('let holdDepth = 0;') && levelup.includes('const pending = [];'));
check('levelup hold()', levelup.includes('function hold() {') && levelup.includes('holdDepth += 1;'));
check('levelup release()', levelup.includes('function release() {') && levelup.includes('if (holdDepth === 0) flushQueue();'));
check('levelup queue(list)', levelup.includes('function queue(list) {'));
check('levelup flushQueue', levelup.includes('function flushQueue() {') && levelup.includes('const afterClose = () => { flushQueue(); };'));
check('levelup afterClose on overlay', levelup.includes('overlay.__beaguAfterClose = afterClose;') && levelup.includes('const afterClose = overlay.__beaguAfterClose;') && levelup.includes('afterClose();'));
check('levelup celebrate defers while held/open/pending', levelup.includes('if (holdDepth > 0 || isOverlayOpen() || pending.length) {'));
check('levelup notice also defers', /function notice\(detail = \{\}, options = \{\}\) \{\s*\n\s*if \(holdDepth > 0 \|\| isOverlayOpen\(\) \|\| pending\.length\) \{/.test(levelup));
check('levelup sorts Lv.1 → Lv.2', levelup.includes('Number(a.item.detail.to ?? a.item.detail.level) || 0) - (Number(b.item.detail.to ?? b.item.detail.level) || 0)'));
check('levelup API exposes hold/release/queue', levelup.includes('hold,\n    release,\n    queue,') && levelup.includes('pendingCount()'));
check('levelup events kept', levelup.includes("window.addEventListener('beagu:level-up'") && levelup.includes("window.addEventListener('beagu:level-up-notice'"));

check('survey levelUpQueue state', survey.includes('levelUpQueue: [],') && survey.includes('if (!Array.isArray(state.levelUpQueue)) state.levelUpQueue = [];'));
check('survey persists queue', survey.includes('levelUpQueue: Array.isArray(state.levelUpQueue) ? state.levelUpQueue : [],'));
check('survey all-done helper', survey.includes('function surveyAllStagesDone() {') && survey.includes('return done.size >= LAST_STAGE;'));
check('survey holds while surveying', survey.includes('function holdLevelUpWhileSurveying() {') && survey.includes('if (api && typeof api.hold === "function") {') && survey.includes('holdLevelUpWhileSurveying();'));
check('survey queues level_up from server', survey.includes('function queueLevelUp(detail) {') && survey.includes('if (res && res.level_up === true) {') && survey.includes('queueLevelUp({'));
check('survey queue dedupes by level', survey.includes('if (state.levelUpQueue.some((item) => Number(item?.to) === to)) return;'));
check('survey flushes only when all stages done', survey.includes('if (completedCount >= LAST_STAGE) flushLevelUpQueue(personalCode);'));
check('survey flush uses queue then release', survey.includes('api.queue(list);') && survey.includes('if (api && typeof api.release === "function") api.release();'));
check('survey no immediate celebrate on stage done', !survey.includes('window.BeaguLevelUp?.celebrate({ ...detail, personalCode, reason: "survey" })'));
check('survey queue sorted by to', survey.includes('.sort((a, b) => Number(a.to) - Number(b.to));'));

// ── 3. 백로그 35 — 데스크탑 보기 간격 ───────────────────────────────────────
check('focus shell selector fixed', surveyCss.includes('body.bss-focus-mode.beagu-page-survey .survey-shell'));
check('focus shell still 760', surveyCss.includes('max-width: 760px; padding: 10px 12px 48px;'));
check('desktop options capped', surveyCss.includes('@media (min-width: 900px) {\n  .bss-options { max-width: 560px; }'));
check('options cap has 560', /\.bss-options \{ max-width: 560px; \}/.test(surveyCss));
check('options cap is desktop only (no phone media)', surveyCss.indexOf('@media (min-width: 900px) {\n  .bss-options { max-width: 560px; }') > surveyCss.indexOf('body.bss-focus-mode.beagu-page-survey .survey-shell'));
check('mobile rule kept (max-width 600 / 390 untouched)', surveyCss.includes('@media (max-width: 600px) {') && surveyCss.includes('.bss-grid-block-caption { display: block; }'));

// ── 4. 백로그 36 — QR → 자체설문 ────────────────────────────────────────────
check('prefill no google redirect on qr', !prefill.includes('location.replace('));
check('survey.html redirects old ?school=/?start=1 links to participate.html', read('survey.html').includes('location.replace("participate.html"+location.search+location.hash)'));
check('prefill landingInfo api', prefill.includes('landingInfo:()=>landingPromise||Promise.resolve(null)'));
check('prefill dispatches event', prefill.includes("beagu:school-survey-prefill"));
check('prefill returns qr flag', prefill.includes('const qr=params.has(\'qr\');') && prefill.includes('{school:{id:school.id,name:school.name,region:school.region,office:school.office,establishment:school.establishment},qr}'));
check('dialog poster/link to self survey with qr', dialog.includes('poster.href=link.href=qr().schoolURL(id,true);'));
check('dialog no google poster link', !dialog.includes('poster.href=link.href=school.url'));
check('self survey reads landingInfo', survey.includes('function applyLandingSchoolPrefill() {') && survey.includes('prefill.landingInfo()'));
check('self survey fills school from prefill', survey.includes('school_id: s.id, school_name: s.name, sido: s.region, support_office: s.office'));
check('self survey opens directly on qr', survey.includes('if (info.qr) startBtn.click();'));
check('self survey keeps other-school draft', survey.includes('if (!sameSchool && hasProgress) return;'));

// QR payload stays the public survey URL (no google form, no private ids)
const qr = require('../js/beagu-school-survey-qr-v13508.js');
check('qr url is self survey with school+qr', qr.schoolURL('7832070', true) === 'https://baeguindex.com/participate.html?school=7832070&qr');
check('qr url plain is self survey with school', qr.schoolURL('7832070') === 'https://baeguindex.com/participate.html?school=7832070');
check('report record link is participate.html?school', reportHtml.includes("'https://baeguindex.com/participate.html?school='+encodeURIComponent(id)"));

// VM: landing() with ?school=ID&qr returns the prefill detail, sets the google-form fallback link, never redirects.
(async () => {
  const directory = read('data/public-compare-school-directory-v1.json');
  const config = read('assets/school-survey-prefill-2026-v1.json');
  const fetched = [];
  const fakeWindow = {
    location: { search: '?school=7832070&qr', replace() { throw new Error('must not redirect'); } },
    fetch: async (p) => { fetched.push(String(p)); return { ok: true, json: async () => JSON.parse(String(p).includes('directory') ? directory : config) }; },
    dispatchEvent: (ev) => { fakeWindow.lastEvent = ev; },
    CustomEvent: function (type, init) { this.type = type; this.detail = init && init.detail; },
  };
  const attrs = {};
  const button = { hidden: false, textContent: '', href: '', removeAttribute(k) { delete this[k]; }, setAttribute(k, v) { attrs[k] = v; }, addEventListener() {}, getAttribute(k) { return attrs[k] || null; } };
  const notice = { hidden: true, textContent: '' };
  fakeWindow.document = { getElementById: (id) => (id === 'surveyFormLink' ? button : id === 'schoolSurveyPrefillStatus' ? notice : null) };
  fakeWindow.BeaguSchoolSurveyPrefill = undefined;
  const sandbox = { window: fakeWindow, setTimeout, URL, URLSearchParams, Promise, Date, console, CustomEvent: fakeWindow.CustomEvent };
  vm.runInNewContext(prefill, sandbox, { filename: 'beagu-school-survey-prefill-v1.js' });
  const api = fakeWindow.BeaguSchoolSurveyPrefill;
  check('vm prefill api exposed', !!api && typeof api.landingInfo === 'function');
  const info = await api.landingInfo();
  check('vm landing resolves school', !!info && info.school.id === '7832070' && info.school.name === '유천초등학교' && info.qr === true);
  check('vm landing sets fallback form link', String(button.href).startsWith('https://docs.google.com/forms/') && String(button.href).includes('usp=pp_url'));
  check('vm landing notice text', notice.textContent.includes('유천초등학교') && notice.textContent.includes('학교 정보가 미리 입력됩니다'));
  check('vm landing dispatched detail event', !!fakeWindow.lastEvent && fakeWindow.lastEvent.type === 'beagu:school-survey-prefill' && fakeWindow.lastEvent.detail.school.id === '7832070');
  check('vm landing fetched directory + config only', fetched.length === 2);

  // closed survey (after 2027-02-16 KST) fails without throwing
  const closedWindow = { ...fakeWindow, location: { search: '?school=7832070&qr', replace() { throw new Error('must not redirect'); } } };
  const closedNotice = { hidden: true, textContent: '' };
  const closedButton = { hidden: false, textContent: '', href: '', removeAttribute() {}, setAttribute() {}, addEventListener() {} };
  closedWindow.document = { getElementById: (id) => (id === 'surveyFormLink' ? closedButton : id === 'schoolSurveyPrefillStatus' ? closedNotice : null) };
  const RealDate = Date;
  const sandbox2 = { window: closedWindow, setTimeout, URL, URLSearchParams, Promise, Date: class extends RealDate { constructor(...a) { super(...(a.length ? a : ['2027-03-01T00:00:00+09:00'])); } static now() { return RealDate.parse('2027-03-01T00:00:00+09:00'); } }, console, CustomEvent: fakeWindow.CustomEvent };
  vm.runInNewContext(prefill, sandbox2, { filename: 'beagu-school-survey-prefill-v1.js' });
  const closedInfo = await closedWindow.BeaguSchoolSurveyPrefill.landingInfo();
  check('vm closed landing resolves null + message', closedInfo === null && closedNotice.textContent.includes('종료'));

  // ── 5. 백로그 38 (#107) — 모든 메뉴 첫 화면 최하단 공지사항 ────────────────
  const menuPages = ['search.html', 'search-lv1.html', 'honor-hall.html', 'school-mbti.html', 'recent-schools.html'];
  for (const p of menuPages) {
    const html = read(p);
    check(p + ' notice footer', /<footer class="beagu-common-footer" aria-label="배구지수 공통 하단"><section class="beagu-home-notice" data-notice-state="loading"/.test(html));
    check(p + ' notice before main end', html.indexOf('class="beagu-home-notice"') > html.indexOf('<main') && html.indexOf('class="beagu-home-notice"') < html.indexOf('</main>'));
    check(p + ' notice script once', (html.match(/js\/beagu-home-notice-public-v1\.js\?v=/g) || []).length === 1);
    check(p + ' notice nodes once', (html.match(/id="beaguHomeNoticeBody"/g) || []).length === 1 && (html.match(/id="beaguTierNotice"/g) || []).length === 1);
  }
  check('school-mbti loads supabase-config for notice', read('school-mbti.html').includes('<script src="js/supabase-config.js"></script>'));
  for (const p of ['index.html', 'school-qa.html']) {
    const html = read(p);
    check(p + ' welcome notice', html.indexOf('class="beagu-home-notice"') > html.indexOf('id="welcome"') && html.indexOf('class="beagu-home-notice"') < html.indexOf('id="messages"'));
    check(p + ' notice script once', (html.match(/js\/beagu-home-notice-public-v1\.js\?v=/g) || []).length === 1);
    check(p + ' notice nodes once', (html.match(/id="beaguHomeNoticeBody"/g) || []).length === 1);
    check(p + ' chat notice css', html.includes('.beagu-chat-notice {') && html.includes('.beagu-chat-notice [hidden] { display: none !important; }'));
  }
  check('home.html keeps no common notice (둘러보기 예외)', !/class="beagu-home-notice"|id="beaguHomeNoticeBody"|beagu-home-notice-public-v1\.js/.test(read('home.html')));
  const withNotice = fs.readdirSync(root).filter((f) => f.endsWith('.html')).filter((f) => read(f).includes('beaguHomeNoticeBody'));
  check('every menu first screen has notice (13 active menu pages)', ['index.html', 'school-qa.html', 'recent-schools.html', 'challenge.html', 'member-card.html', 'store.html', 'statistics.html', 'participate.html', 'survey.html', 'honor-hall.html', 'school-mbti.html', 'games.html', 'culture-reports.html', 'guide.html', 'search.html', 'search-lv1.html'].every((p) => withNotice.includes(p)));

  console.log(`PASS: v202226 survey popup defer / desktop option gap / QR to self survey / notice at menu bottoms (${passed} checks)`);
})().catch((e) => { console.error(e); process.exitCode = 1; });
