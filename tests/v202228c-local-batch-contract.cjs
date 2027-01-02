'use strict';
/*
 * v2.02.28c 로컬 배치 3차 계약 검증 — 정적, 네트워크·브라우저 없음.
 *  1) 백로그 34 (qa 1379): 기본대화 예시 문장 스페이스바 자동 입력 + 로컬 행동 기반 개인화
 *  2) 백로그 37: 웹 자체설문 5단계 완주(무결성 normal) → 참여통계·시도 지도 자동 연동 (SQL 후보 + 클라이언트)
 *  3) 백로그 57: 메뉴 「참여통계」→「통계」 · 둘러보기 하단 「설문참여」 CTA
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(root, p));
const readAbs = (p) => fs.readFileSync(p, 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };
const htmlFiles = fs.readdirSync(root).filter((f) => f.endsWith('.html'));

// ── 1) 백로그 34 — 예시 문장 스페이스바 자동 입력 + 개인화 ──────────────────
{
  check('34 script exists', exists('js/beagu-chat-example-space-v1.js'));
  const js = read('js/beagu-chat-example-space-v1.js');
  const index = read('index.html');
  const qa = read('school-qa.html');
  for (const [name, html] of [['index.html', index], ['school-qa.html', qa]]) {
    check('34 ' + name + ' loads example-space script with cache key', /<script defer src="js\/beagu-chat-example-space-v1\.js\?v=[0-9a-z-]+"><\/script>/.test(html));
  }
  check('34 targets the chat input #question and examples #examples', js.includes("doc.getElementById('question')") && js.includes("doc.getElementById('examples')"));
  check('34 space keydown on empty input fills current example', js.includes("if (event.key !== ' ' && event.code !== 'Space') return;") && js.includes("if (String(questionEl.value || '') !== '') return;") && js.includes('event.preventDefault();') && js.includes('questionEl.value = example;'));
  check('34 skips Korean IME composition and modifier keys', js.includes('if (event.isComposing || event.keyCode === 229) return;') && js.includes('event.shiftKey || event.ctrlKey || event.metaKey || event.altKey'));
  check('34 caret goes to end of the sentence', js.includes('questionEl.setSelectionRange(example.length, example.length)'));
  check('34 dispatches input event for autosize', js.includes("new Event('input', { bubbles: true })"));
  check('34 default placeholder kept when no record', js.includes("DEFAULT_PLACEHOLDER = '서울답십리초는 어떤 학교야?'") && js.includes('else questionEl.setAttribute(\'placeholder\', DEFAULT_PLACEHOLDER);'));
  check('34 reads local behavior sources only', js.includes("RECENT_KEY = 'beagu-recent-views-v1'") && js.includes("TERMS_KEY = 'beagu-home-search-terms-v1'") && js.includes("FEED_PREFIX = 'beagu-personal-feed-v1:'") && js.includes("ACTIVITY_KEY = 'beagu-chat-example-activity-v1'"));
  check('34 subscribes to subscription ids in memory only (not stored)', js.includes("win.addEventListener('beagu:school-subscription'") && js.includes('api.ids()') && !/localStorage\.setItem\([^)]*subscri/i.test(js));
  check('34 records chip click / vote / report click locally', js.includes("target.closest('#examples button[data-question]')") && js.includes("target.closest('.msg-feedback .fb-up, .msg-feedback .fb-down')") && js.includes('a[href^="culture-reports.html"]'));
  check('34 resolves school names only from public directory json', js.includes("DIRECTORY_URL = 'data/public-compare-school-directory-v1.json'") && js.includes('loadDirectory'));
  check('34 personalized chip marked and badged', js.includes('btn.dataset.personalized = rec.source') && js.includes('SOURCE_BADGE'));
  check('34 re-applies after example chips are re-rendered', js.includes('new MutationObserver') && js.includes('observer.observe(examplesEl, { childList: true })'));
  check('34 Space hint appended in composer row', js.includes("hintEl.className = 'example-space-hint'") && js.includes("kbd.textContent = 'Space'") && js.includes("row.insertBefore(hintEl, spacer)"));
  check('34 index/school-qa static placeholder unchanged', index.includes('placeholder="서울답십리초는 어떤 학교야?">') && qa.includes('placeholder="서울답십리초는 어떤 학교야?">'));
}

// ── 2) 백로그 37 — 자체설문 완주 → 참여통계 자동 연동 ──────────────────────
{
  const sqlPath = 'sql/20261226233000_beagu_survey_participation_stats_v1.sql';
  check('37 candidate SQL exists', exists(sqlPath));
  const sql = read(sqlPath);
  const cand = '/workspace/work/v202228/server/beagu_survey_participation_stats_v1.sql';
  check('37 candidate SQL also stored in work/v202228/server', fs.existsSync(cand) && fs.readFileSync(cand, 'utf8') === sql);
  check('37 SQL marked as not applied candidate', sql.includes('운영 DB 미적용 후보') && sql.includes('자정 통합 배포'));
  check('37 SQL creates private ledger table', /create table if not exists beagu_private\.survey_public_count_v1/.test(sql));
  check('37 ledger revokes public roles', sql.includes("revoke all on table beagu_private.survey_public_count_v1 from public, anon, authenticated"));
  check('37 apply function requires stage-5 verdict normal + award', sql.includes("v_verdict.risk_level <> 'normal' or v_verdict.gate_action <> 'award'"));
  check('37 apply function blocks held/suspect stages', sql.includes("v.risk_level in ('hold_review','suspect_manipulation','suspect_non_teacher')"));
  check('37 apply function counts only when status completed & all 5 stages', sql.includes("s.status <> 'completed' or s.highest_stage_completed < 5"));
  check('37 school +1 only for new schools (roster ∪ history ∪ ledger)', sql.includes("c.survey_detail_v1 -> 'participation2026' -> 'schoolIds'") && sql.includes('beagu_edited_school_rows h where h.survey_year between 2023 and 2025') && sql.includes('beagu_historical_public_v2') && sql.includes('p.school_id = s.school_id and p.school_counted'));
  check('37 trigger on integrity verdicts and sessions (idempotent, fail-open)', sql.includes('create trigger survey_verdict_public_count_trg') && sql.includes('create trigger survey_session_public_count_trg') && sql.includes('exception when others then') && sql.includes('already_counted'));
  check('37 cumulative stats totals +1 in real time', sql.includes('set total_responses = total_responses + 1') && sql.includes('total_schools = total_schools + case when v_school_counted then 1 else 0 end'));
  check('37 public sido additions view + grants', /create or replace view public\.beagu_survey_participation_additions_v1/.test(sql) && sql.includes('grant select on public.beagu_survey_participation_additions_v1 to anon, authenticated') && sql.includes("'national'::text as scope"));
  check('37 sync RPC for hourly ingest keeps additions', /create or replace function public\.beagu_home_cumulative_stats_sync_v1/.test(sql) && sql.includes('18797 + p_official_submission_rows + v_responses') && sql.includes('4177 + p_new_unique_schools + v_schools') && sql.includes('grant execute on function public.beagu_home_cumulative_stats_sync_v1(integer, integer) to service_role'));
  check('37 backfill for existing normal completions', sql.includes('일회성 backfill') && sql.includes('perform beagu_private.survey_public_count_apply_v1(r.session_id)'));
  check('37 ingest edge candidate mentions RPC + detail count fix', fs.existsSync('/workspace/work/v202228/server/beagu-2026-public-count-ingest.index.ts') && readAbs('/workspace/work/v202228/server/beagu-2026-public-count-ingest.index.ts').includes('beagu_home_cumulative_stats_sync_v1') && readAbs('/workspace/work/v202228/server/beagu-2026-public-count-ingest.index.ts').includes('webSurveyAdded'));

  const part = read('js/beagu-history-participation-v12802.js');
  const survey = read('survey.html');
  const participate = read('participate.html');
  check('37 client fetches additions view from anon REST', part.includes('beagu_survey_participation_additions_v1?select=scope,sido,responses_added,schools_added,updated_at'));
  check('37 client validates rows (national+sido sums, 17 sidos, bounds)', part.includes('function validParticipationAdditions(rows)') && part.includes('national.responses!==sidoResponses') && part.includes('regionNames.includes(sido)') && part.includes('schools>responses'));
  check('37 client merges school additions capped by eligible', part.includes('function withParticipationAdditions(p,add)') && part.includes('Math.min(extra,Math.max(0,r.eligible-r.schools))'));
  check('37 client keeps static fallback when view missing/invalid', part.includes('if(!res||!res.ok)return null;') && part.includes('void loadParticipationAdditions().then(add=>{if(!add)return;mapAdditions=add;drawMap();});'));
  check('37 status line notes web self-survey additions only when present', part.includes('function participationAdditionsNote()') && part.includes('웹 자체설문을 완주한 응답 ') && part.includes('(새 학교 ') && part.includes('participationAdditionsNote()'));
  check('37 static map snapshot uses the refreshed 2026-12-31 public counts', survey.includes('"asOf":"2026-12-31T02:56:48.355Z"') && survey.includes('"scope":"public_valid_school_participation_v1"') && survey.includes('id="tc-region-map-data"'));
  check('37 survey/participate cache keys (participation on survey · self survey on participate)', survey.includes('js/beagu-history-participation-v12802.js?v=') && participate.includes('js/beagu-self-survey-v1.js?v='));
}

// ── 3) 백로그 57 — 메뉴 「참여통계」→「통계」 · 홈 「설문참여」 CTA ───────────
{
  const comm = read('js/beagu-communication-court-v11406.js');
  const pocket = read('js/beagu-pocket-court-v2.js');
  check('57 comm script labels: legacy rename/aria = 통계', comm.includes("a.textContent='통계';a.setAttribute('aria-label','통계');"));
  check('57 comm mobileRoutes survey label = 통계', comm.includes("['survey.html','통계']"));
  check('57 comm desktop routes survey label = 통계', comm.includes('["survey.html", "통계", "chart"]'));
  check('57 pocket routes survey label = 통계', pocket.includes("['stats','통계','survey.html',"));
  check('57 no old nav labels left in nav scripts', !/참여•통계/.test(comm) && !/참여통계/.test(comm) && !/'참여통계'/.test(pocket));

  for (const f of ['index.html', 'school-qa.html']) {
    const h = read(f);
    const nav = h.match(/<nav class="bolly-side"[\s\S]*?<\/nav>/)?.[0] || '';
    check('57 ' + f + ' bolly side menu survey item = 통계', /data-menu-route="stats"[\s\S]*?<\/svg>통계<\/a>/.test(nav));
    check('57 ' + f + ' noscript survey link = 통계', h.includes('<a href="survey.html">통계</a>'));
  }
  check('57 home primary nav survey label = 통계', read('home.html').includes('<a href="survey.html">통계</a>'));
  check('57 recent-schools primary nav survey label = 통계', read('recent-schools.html').includes('<a href="survey.html">통계</a>'));
  check('57 school-mbti primary nav survey label = 통계', read('school-mbti.html').includes('<a href="survey.html">통계</a>'));
  check('57 no page has old menu anchor text', htmlFiles.every((f) => !/(참여통계|참여•통계)<\/a>/.test(read(f))));

  check('57 nav scripts cache key bumped on 47 pages', htmlFiles.filter((f) => read(f).includes('js/beagu-communication-court-v11406.js?v=20261227-v202228m')).length === 47 && htmlFiles.filter((f) => read(f).includes('js/beagu-pocket-court-v2.js?v=20261227-v202228l')).length === 47); // v2.02.28f: privacy·terms 신설 · v2.02.47 tweet.html 신설

  const home = read('home.html');
  check('57 home has 설문참여 CTA section inside bottom block', home.includes('<section class="beagu-home-survey-entry" id="homeSurveyEntry" aria-labelledby="homeSurveyEntryTitle">') && home.includes('설문참여 — 선생님의 학교를 함께 기록해 주세요'));
  check('57 home CTA links to participate start', home.includes('<a class="beagu-home-survey-go" id="homeSurveyGo" href="participate.html?start=1">설문 시작하기 →</a>'));
  check('57 home CTA placed after store entry, before bottom of main', home.indexOf('id="homeSurveyEntry"') > home.indexOf('id="homeStoreEntry"') && home.indexOf('id="homeSurveyEntry"') < home.indexOf('</main>'));
  const css = read('styles/beagu-home-ask-store-v1.css');
  check('57 CTA css added + responsive', css.includes('.beagu-home-survey-entry {') && css.includes('@media (max-width: 390px)') && css.includes('.beagu-home-survey-go { width: 100%; }'));
  check('57 ask-store stylesheet cache key bumped on home', home.includes('styles/beagu-home-ask-store-v1.css?v=20261226-v202228c'));

  const self = read('js/beagu-self-survey-v1.js');
  check('57 participate auto-start from ?start=1 / #survey-start (single click, after QR prefill)', self.includes('function autoStartFromQuery()') && self.includes('params.get("start") === "1"') && self.includes('hash === "#survey-start"') && self.includes('autoStartClicked = true;') && self.includes('.finally(() => { autoStartFromQuery(); });'));
}
console.log('PASS v2.02.28c local batch 3 contract: ' + passed + ' checks');
