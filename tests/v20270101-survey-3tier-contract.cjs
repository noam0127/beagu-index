'use strict';
/*
 * v2.02.45 (2027-01-01) survey.html 3-tier overhaul contract — static, no network/browser.
 *  - 4단 → 3단: 히어로 → ① 4년 통계·누적(KPI 4칸: 올해 목소리·4년 학교·종료까지·올해 참여 학교 비율 · 연도별 행·게이지·지난 기록) → ② 17시도 지도·지역·2026 8분야 →
 *    ③ 7축 연구 구조 + 기공개 연구 리더 → 하단 안내.
 *  - 기공개 최신 검산값만 반영(4년 누적 20,637건/4,277개교, 2023~2025 18,983건·4,163곳, 지도 1,188/6,335 18.8%,
 *    2026 R4 8분야 새 표시명). 비공개 검토판·B안 staging·schoolIds·n_respondents 수치는 0건.
 *  - 7축 카드 데이터는 승인 전 모두 approval_required(빈 상태) → 화면에 0장.
 *  - v2.02.48 (2027-01-01 20:15 승인): 3기준(시간의 보장 T · 존엄과 자율성 J · 공정하고 투명한 운영 P) 공개 —
 *    인라인 JSON(#tc-three-criteria-data)의 전국 3값(38.58/34.42/41.39) 막대(전국 평균선) + 17개 시도 표(14개 공개, 강원·세종·제주 보호).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const survey = read('survey.html');
const historyJs = read('js/beagu-history-participation-v12802.js');
const researchJs = read('js/beagu-research-stories-v1.js');
const domainsJs = read('js/beagu-survey-domains-2026-v1.js');
const criteriaJs = read('js/beagu-survey-three-criteria-2026-v1.js');
const axisJs = read('js/beagu-survey-axis-cards-v1.js');
const desktopCss = read('styles/beagu-survey-desktop-v1.css');
const researchCss = read('styles/beagu-survey-research-workspace-v1.css');
const storiesCss = read('styles/beagu-research-stories-v1.css');
const axisCss = read('styles/beagu-survey-axis-v1.css');
const domainsData = JSON.parse(read('data/survey-region-domains-2026-v1.json'));
const axisData = JSON.parse(read('data/research-axis-cards-v1.json'));
let passed = 0;
const check = (name, cond, extra) => { if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 300))); assert.ok(cond, name); } passed += 1; };
const bodyStart = survey.indexOf('<main class="survey-panel" id="main-content">');
const at = (needle) => { const i = survey.indexOf(needle, bodyStart); check('present ' + needle.slice(0, 48), i >= 0); return i; };
const visibleText = survey.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ');

// ── 1. 3단 구조 순서 ─────────────────────────────────────────────────────────
const iHero = at('<section class="tc-hero"');
const iDash = at('<div id="tc-dashboard"');
const iKpi = at('tc-collective-section tc-kpi-section');
const iYears = at('id="tc-year-rows"');
const iPromise = at('tc-promise-section');
const iHistory = at('id="tc-history"');
const iLive = at('<div class="tc-live-grid">');
const iMap = at('tc-regions-section');
const iDomains = at('id="tc-region-domains"');
const iResearch = at('id="tc-research-section"');
const iAxis = at('id="tc-axis-cards"');
const iReader = at('id="tc-research-content"');
const iGuide = at('tc-guide-section');
const iBack = at('id="backToSchool"');
const iFooter = at('class="beagu-common-footer"');
check('3-tier order: hero → ① KPI·연도별·게이지·지난기록 → ② 지도·8분야 → ③ 연구 → 하단 안내',
  iHero < iDash && iDash < iKpi && iKpi < iYears && iYears < iPromise && iPromise < iHistory && iHistory < iLive && iLive < iMap && iMap < iDomains && iDomains < iResearch && iResearch < iAxis && iAxis < iReader && iReader < iGuide && iGuide < iBack && iBack < iFooter,
  { iHero, iDash, iKpi, iYears, iPromise, iHistory, iLive, iMap, iDomains, iResearch, iAxis, iReader, iGuide, iBack, iFooter });
check('gauge (다음 천 개의 목소리) moved into ① (before live grid)', iPromise < iLive && survey.slice(iKpi, iLive).includes('tc-promise-section'));
check('② lives inside dashboard, ③ research sits after dashboard close', survey.slice(iDash, iResearch).includes('tc-region-domains') && survey.includes('</div>\n</div>\n<section class="tc-section tc-research-section"'));
check('desktop has no map+gauge side column any more', !/\.tc-live-grid\s*>\s*\.tc-promise-section/.test(desktopCss) && !/\.tc-live-grid\s*>\s*\.tc-promise-section/.test(researchCss) && !/minmax\(0,\s*1fr\)\s*300px/.test(desktopCss) && !/minmax\(0,1fr\)\s*300px/.test(researchCss));

// ── 2. ① 4년 통계·누적 ──────────────────────────────────────────────────────
for (const label of ['올해 모인 목소리', '4년 동안 함께한 학교', '조사 종료까지', '올해 참여한 학교 비율']) check('KPI tile label ' + label, survey.includes('<span class="tc-kpi-label">' + label + '</span>'));
check('four KPI tiles', (survey.match(/<div class="tc-kpi[ \"]/g) || []).length === 4, (survey.match(/<div class="tc-kpi[ \"]/g) || []).length);
for (const id of ['tc-responses', 'tc-schools', 'tc-dday', 'tc-date', 'tc-school-rate', 'tc-school-rate-sub', 'tc-school-rate-sr', 'tc-data-status']) check('KPI binding id ' + id, survey.includes('id="' + id + '"'));
check('4th KPI tile is 올해 참여한 학교 비율 (value · sub · sr-only sentence)', survey.includes('<div class="tc-kpi"><dt><span class="tc-kpi-label">올해 참여한 학교 비율</span></dt><dd id="tc-school-rate" class="tc-kpi-value" aria-hidden="true">—</dd><dd id="tc-school-rate-sub" class="tc-kpi-sub" aria-hidden="true">—</dd><dd id="tc-school-rate-sr" class="tc-sr-only">'));
check('old 지난 기록 tile removed (markup · JS · CSS in survey.html and desktop css)', !survey.includes('id="tc-historical"') && !survey.includes('tc-kpi-past') && !survey.includes('tc-kpi-hist') && !survey.includes("el('tc-historical')") && !survey.includes('#tc-historical') && !desktopCss.includes('#tc-historical'));
check('previous baseline kept as footnote with 186 gap', survey.includes('id="tc-historical-baseline"') && survey.includes('2023~2025 누적 18,797건 · 4,177개교 (이전 공개 기준)') && survey.includes('186건'));
check('school-rate tile computes 1,188 / 6,335 from the embedded map snapshot, not a hardcoded 18.8%', survey.includes('function schoolRateSnapshot()') && survey.includes("el('tc-region-map-data')") && survey.includes("data.scope!=='public_valid_school_participation_v1'") && survey.includes("const rate=(snap.schools/snap.eligible*100).toFixed(1)+'%';") && survey.includes("if(sub)sub.textContent='전체 '+fmt(snap.eligible)+'곳 중 '+fmt(snap.schools)+'곳';") && survey.includes("if(sr)sr.textContent='전체 초등학교 '+fmt(snap.eligible)+'곳 중 2026년 조사에 참여한 학교 '+fmt(snap.schools)+'곳, '+rate;") && survey.includes('renderSchoolRate();') && !survey.includes('>18.8%<') && !survey.includes('>18.8%</dd>'));
check('zero-denominator guard shows em dash', survey.includes("if(!snap||snap.eligible<=0){value.textContent='—';"));
check('base constants kept for counts math; renderCounts still paints counts only', survey.includes("const baseResponses=18797,baseSchools=4177;") && survey.includes("el('tc-responses').textContent=fmt(n)+'건';el('tc-schools').textContent=fmt(schools)+'개교';"));
check('deadline date text kept once', (survey.match(/2027\.02\.15\. 종료 예정/g) || []).length === 1);
check('old wording 2026년 11월 1일 removed', !survey.includes('2026년 11월 1일') && !visibleText.includes('2026년 11월 1일'));
check('scope note explains 1,835 official + 5 self-survey and 1,188/6,335', survey.includes('올해 모인 목소리는 2026년 조사에서 공개 확인된 응답 1,835건과 웹 자체설문 완주 5건입니다.') && survey.includes('2026년 공개 유효 참여 학교는 1,188곳(운영 명부 6,335곳의 18.8%)입니다.'));
check('old 1,000건마다 update wording removed, shortened hourly note kept', !survey.includes('1,000건마다') && survey.includes('매시간 확인 후 반영 · 공개 집계는 확인된 시점 기준'));
check('four static year rows (2023~2026)', ['6,098건', '2,807곳', '10,259건', '3,284곳', '2,626건', '1,458곳', '1,840건', '1,188곳'].every(v => survey.slice(iYears, iPromise).includes(v)) && (survey.match(/<li><span class="tc-year-name">20\d\d<\/span>/g) || []).length === 4);
check('year footnote separates 186 difference and sources', survey.includes('id="tc-year-footnote"') && survey.includes('186건 차이') && survey.includes('1,835건') && survey.includes('웹 자체설문 완주 5건'));
check('dynamic history nodes kept inside collapsed 1단 disclosure', survey.includes('<details class="tc-past-details" id="tc-history">') && survey.includes('<div id="tc-history-archive" hidden></div>') && survey.includes('OUR HISTORY · 2023–2025'));
check('tc-detail placeholder replaced with loading/failure wording', survey.includes('<p id="tc-detail" data-enabled="false" class="tc-note">지난 기록을 불러오고 있어요.</p>') && !survey.includes('기록을 모으고 있습니다'));
check('#tc-history hash auto-opens the disclosure', survey.includes("if(h==='#tc-history'||h==='#tc-history-archive')") && survey.includes('d.open=true'));
check('data-status loading sentence stays for JS-driven counts', survey.includes('기록을 불러오고 있습니다') && survey.includes('loadCounts()'));

// ── 3. Lv.2 공개 범위·데이터 바인딩 훅 보존 ─────────────────────────────────
check('dashboard tier/ready hooks kept', survey.includes('<div id="tc-dashboard" data-tier="checking" data-ready="false">'));
check('Lv.2-only hooks kept', (survey.match(/tc-lv2-only/g) || []).length >= 6 && survey.includes('#tc-dashboard .tc-lv2-only{display:none}'));
check('tier 2 dashboard styles kept', survey.includes('#tc-dashboard[data-tier="2"]') && survey.includes('#tc-dashboard[data-tier="2"][data-ready="true"] .tc-journey-count'));
check('promise bindings kept', ['tc-promise', 'tc-milestone', 'tc-progress', 'tc-progress-note', 'tc-percent', 'tc-range-start', 'tc-range-end', 'tc-journey-current', 'tc-journey-goal'].every(id => survey.includes('id="' + id + '"')));
check('JS still paints all KPI/promise ids', ["el('tc-responses')", "el('tc-schools')", "el('tc-dday')", "el('tc-school-rate')", "el('tc-milestone')", "el('tc-progress')", "el('tc-progress-note')"].every(s => survey.includes(s)));
check('one public cumulative read only, no writes', (survey.match(/supabaseClient\.from\(/g) || []).length === 1 &&
  !/submit_survey|supabaseClient\.rpc|\.insert\(|\.upsert\(|\.update\(|\.delete\(/.test(survey));
check('deferred detail stays disabled (survey_detail_v1 never used)', !/survey_detail_v1|detailEnabled|detailSnapshot|beagu-survey-participation-v12308\.js/.test(survey));
check('hero participate CTA + badge kept', survey.includes('<a id="surveyParticipateLink" href="participate.html">📝 설문 참여하기 <span class="beagu-reward-badge">🏐 최대 +320</span> →</a>'));
check('legacy URL redirect script unchanged', survey.includes('if(q.get("start")==="1"||q.get("start")==="true"||q.has("school")||q.has("ref")||q.has("qr")||h==="#survey-start"||h==="#survey"){location.replace("participate.html"+location.search+location.hash);}'));
check('school back-link script intact', survey.includes("a.textContent='학교 결과로 돌아가기'") && survey.includes('id="backToSchool"'));

// ── 4. ② 17시도 지도 + 2026 8분야 ───────────────────────────────────────────
check('map title/basis adjacency kept', survey.includes('<h2 id="tc-region-map-title">목소리가 모여 우리의 이야기가 됩니다</h2>\n<p class="tc-map-basis" id="tc-region-map-basis">기준일 확인 중 · 공개 학교 기준</p>'));
check('map containers kept', survey.includes('<div id="tc-region-map" class="tc-ha-body"></div>') && survey.includes('id="tc-region-map-status"') && survey.includes('id="tc-region-shapes"') && survey.includes('id="tc-region-map-data"'));
const mapData = JSON.parse(survey.match(/<script type="application\/json" id="tc-region-map-data">([\s\S]*?)<\/script>/)[1]);
const regionOrder = ['서울', '부산', '대구', '인천', '광주', '대전', '울산', '세종', '경기', '강원', '충북', '충남', '전북', '전남', '경북', '경남', '제주'];
check('map snapshot = public_valid_school_participation_v1 asOf 2026-12-31T02:56:48.355Z', mapData.schema === 1 && mapData.year === 2026 && mapData.scope === 'public_valid_school_participation_v1' && mapData.asOf === '2026-12-31T02:56:48.355Z' && Object.keys(mapData).sort().join(',') === 'asOf,regions,schema,scope,year');
check('map 17 regions, 1,188/6,335 (18.8%)', mapData.regions.length === 17 && mapData.regions.reduce((a, r) => a + r.schools, 0) === 1188 && mapData.regions.reduce((a, r) => a + r.eligible, 0) === 6335 && mapData.regions.every((r, i) => r.region === regionOrder[i] && Object.keys(r).sort().join(',') === 'eligible,region,schools'));
check('map region values match 2026-12-31 public counts', mapData.regions.find(r => r.region === '서울').schools === 107 && mapData.regions.find(r => r.region === '경기').schools === 485 && mapData.regions.find(r => r.region === '강원').schools === 26 && mapData.regions.find(r => r.region === '제주').schools === 11 && !JSON.stringify(mapData).includes('schoolIds'));
check('old 12-06 snapshot numbers gone', !survey.includes('2026-12-06T16:27:14.018Z') && !survey.includes('registered_2026_public_school_presence_operating_directory_v1'));
check('history JS validates the new scope only', historyJs.includes("p.scope!=='public_valid_school_participation_v1'") && !historyJs.includes('registered_2026_public_school_presence_operating_directory_v1'));
check('history JS dispatches region event for 8-domain block', historyJs.includes("window.dispatchEvent(new CustomEvent('beagu:survey-region',{detail:{region:selectedRegion}}))"));
check('map status explains 6,335 basis + 12-31 check + 12-07 story date split + additions', historyJs.includes('2026년 기록이 공개된(공개 유효) 학교를 운영 명부 ') && historyJs.includes("+fmt(eligible)+'곳 기준으로 본 비율입니다. '") && historyJs.includes('지역 이야기의 유효 학교 수는 2026-12-07 기준으로 지도와 시점이 달라요.') && historyJs.includes('웹 자체설문을 완주한 응답 ') && historyJs.includes("(새 학교 '+fmt(n.schools)+'곳)이 함께 더해졌어요.'"));
check('8-domain block markup present with new title + closed placeholder notice removed', survey.includes('id="tc-region-domains"') && survey.includes('<h3 id="tc-domain-title">2026년 8개 분야 부담 지수</h3>') && survey.includes('id="tc-domain-grid"') && !survey.includes('공개 승인 후 제공') && !survey.includes('tc-domain-criteria'));
check('domains data: schema/scope/computedAt', domainsData.schema === 1 && domainsData.scope === 'public_region_2026_domain_v1' && domainsData.computedAt === '2026-12-25T14:58:14.449Z');
const newLabels = ['교직 자율성과 역할', '교직원 관계와 문화', '근무와 휴가', '수업과 업무 부담', '업무분장과 학교 운영', '교외 체험학습', '교사 근무환경', '학생·학부모 관계와 대응'];
const oldLabels = ['교직관행', '교직원 문화', '복무관행', '업무부하', '조직운영', '체험학습 관행', '학교환경', '학생·학부모 문화'];
check('domains data: 8 domains with new display names + legacy aliases', domainsData.domains.length === 8 && domainsData.domains.every((d, i) => d.key === 'D26R4_0' + (i + 1) && d.label === newLabels[i] && d.legacyLabel === oldLabels[i]));
const natValues = [36.6, 26.4, 14.2, 33.5, 38.8, 35.1, 34.3, 27.5];
const natSchools = [1085, 989, 880, 845, 835, 956, 807, 980];
check('domains data: national R4 values and valid-school counts', domainsData.domains.every((d, i) => domainsData.national.values[d.key] === natValues[i] && domainsData.national.nSchools[d.key] === natSchools[i]));
check('domains data: 17 regions in order, each 8 values + 8 school counts, sums = national', domainsData.regions.length === 17 && domainsData.regions.every((r, i) => r.region === regionOrder[i] && domainsData.domains.every(d => typeof r.values[d.key] === 'number' && Number.isInteger(r.nSchools[d.key]) && r.nSchools[d.key] >= 5)) && domainsData.domains.every(d => domainsData.regions.reduce((a, r) => a + r.nSchools[d.key], 0) === domainsData.national.nSchools[d.key]));
check('domains data carries no respondent counts or school ids', !/n_respondents|nRespondents|1628|1,628|schoolIds/i.test(read('data/survey-region-domains-2026-v1.json')));
check('domains JS renders values to 1 decimal, valid-school counts only, listens to map selection', domainsJs.includes("pack.values[domain.key].toFixed(1)") && domainsJs.includes("'유효 학교 '+nf.format(n)+'곳'") && domainsJs.includes("addEventListener('beagu:survey-region'") && domainsJs.includes('data/survey-region-domains-2026-v1.json?v=20270101-survey7') && !domainsJs.includes('n_respondents'));
check('domains CSS: 2 cols base → 4 cols at ≥600', /\.tc-domain-grid\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/.test(axisCss) && /@media \(min-width:600px\)[\s\S]*?\.tc-domain-grid\{grid-template-columns:repeat\(4,minmax\(0,1fr\)\)\}/.test(axisCss));
check('mobile KPI band is 2×2', survey.includes('.survey-panel .tc-numbers{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))'));
check('desktop KPI band is 4 columns', /\.tc-numbers\s*{[^}]*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/.test(desktopCss));
check('desktop map stage stays sticky beside stories', desktopCss.includes('#tc-region-map .tc-map-stage {') && desktopCss.includes('position: sticky;') && researchCss.includes('position:sticky;'));

// ── 5. ③ 7축 연구 구조 + 즉시 마운트(멈춤 제거) ─────────────────────────────
check('research section starts visible (no hidden attribute)', survey.includes('<section class="tc-section tc-research-section" id="tc-research-section" aria-labelledby="tc-research-title">'));
check('static placeholder 검증된 연구 기록 removed', !survey.includes('검증된 연구 기록') && !visibleText.includes('확인 중입니다'));
check('research title + methodology link kept', survey.includes('<h2 id="tc-research-title">선생님의 하루를 읽는 핵심 연구</h2>') && survey.includes('<a class="tc-research-method-link" href="methodology.html">자료 해석 기준 살펴보기</a>'));
check('axis grid container hidden by default, reader content empty in HTML', survey.includes('<div id="tc-axis-cards" class="tc-axis-cards" hidden></div>') && survey.includes('<div id="tc-research-content" class="tc-research-content"></div>'));
check('axis cards data: 7 empty approval_required cards, 0 public_approved', axisData.schema === 1 && axisData.scope === 'public_research_axis_cards_v1' && axisData.cards.length === 7 && axisData.cards.every((c, i) => c.id === 'axis-' + (i + 1) && c.axis === i + 1 && c.approvalStatus === 'approval_required') && axisData.cards.filter(c => c.approvalStatus === 'public_approved').length === 0 && axisData.statusNote === '비공개 검토판 · 게시 승인 전. approvalStatus가 public_approved인 카드만 화면에 그립니다.');
check('axis cards data holds no numbers/conclusions (empty pre-approval state)', !/\d{2,}/.test(JSON.stringify({ cards: axisData.cards.map(c => ({ id: c.id, s: c.approvalStatus })) })) && Object.keys(axisData.cards[0]).sort().join(',') === 'approvalStatus,axis,id');
check('axis renderer gates on public_approved and hides grid when none', axisJs.includes("c.approvalStatus==='public_approved'&&validApprovedCard(c)") && axisJs.includes("if(!approved.length){host.hidden=true;host.replaceChildren();return;}") && axisJs.includes('data/research-axis-cards-v1.json?v=20270101-survey6') && !axisJs.includes('details'));
check('axis CSS: 1 col mobile · 2 col ≥1100 · 3 col ≥1440', /\.tc-axis-grid\{display:grid;grid-template-columns:minmax\(0,1fr\)/.test(axisCss) && /@media \(min-width:1100px\)[\s\S]*?\.tc-axis-grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/.test(axisCss) && /@media \(min-width:1440px\)[\s\S]*?\.tc-axis-grid\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)\}/.test(axisCss));
check('history JS mounts research reader immediately, no IntersectionObserver gating', historyJs.includes('function ensureResearchReader(){') && historyJs.includes('ensureResearchReader();') && !historyJs.includes('new IntersectionObserver') && !historyJs.includes('researchSection.hidden=true') && historyJs.includes('renderResearchLegacy(researchBody,d);'));
check('history JS valid(d) no longer hardcodes baseline/years/research year', !historyJs.includes('d.baseline?.submissions!==18797') && !historyJs.includes('d.baseline?.schools!==4177') && !historyJs.includes('d.years.length!==3') && !historyJs.includes('r.year!==2025') && historyJs.includes('d.years.length<3||d.years.length>4') && historyJs.includes("researchYear=d.years.find(y=>y&&y.year===r?.year)"));
check('history JS failure keeps research visible and replaces fallback text', historyJs.includes("fallback.textContent='지난 기록을 불러오지 못했어요. 잠시 후 다시 확인해 주세요.'") && historyJs.includes('2025년 핵심 분석은 지금 볼 수 없어요. 위의 연구 이야기는 계속 볼 수 있습니다.'));
check('research reader fails soft with 8s timeout + retry', researchJs.includes('8000') && researchJs.includes('research timeout') && researchJs.includes("make('button','tc-rs-retry','다시 불러오기')"));
check('research reader keeps public validation/rendering, no evidence disclosure', researchJs.includes('validEvidence') && researchJs.includes("window.BeaguResearchStories=Object.freeze({mount})") && !researchJs.includes('tc-rs-evidence') && !researchJs.includes('어떻게 읽었나요?') && !storiesCss.includes('tc-rs-evidence'));
check('2025 legacy reader remains a card', /details\.tc-rs-legacy\s*{[^}]*border:1px solid[^}]*border-radius:16px/.test(researchCss));

// ── 6. 하단 안내 ─────────────────────────────────────────────────────────────
check('one guide disclosure kept', survey.includes('<section class="tc-section tc-guide-section" aria-label="조사 및 자료 보호">') && survey.includes('<details class="tc-guide-details" id="tc-guide-details">') && (survey.match(/<details class="tc-guide-details"/g) || []).length === 1);
check('protection wording preserved', survey.includes('웹 자체 설문 응답은 비공개 데이터베이스에 저장되며, 연결된 공식 설문 응답도 함께 수집합니다. 개인 응답 원자료와 비공개 주관식(6단계 「현장의 목소리」) 응답은 공개하지 않습니다.'));
check('back link + common footer kept', survey.includes('<div class="survey-actions tc-back"><a class="secondary" id="backToSchool" href="search.html">학교 검색으로 돌아가기</a></div>') && iBack < iFooter && survey.includes('id="beaguHomeNoticeBody"'));

// ── 7. 캐시 키 · 45bc1c38 흡수 ─────────────────────────────────────────────
check('research stories css key survey6 · reader js key survey7', survey.includes('styles/beagu-research-stories-v1.css?v=20270101-survey6') && survey.includes('js/beagu-research-stories-v1.js?v=20270101-survey7'));
check('desktop css key survey8 · axis css survey9 · workspace css stays survey6', survey.includes('styles/beagu-survey-desktop-v1.css?v=20270101-survey8') && survey.includes('styles/beagu-survey-research-workspace-v1.css?v=20270101-survey6') && survey.includes('styles/beagu-survey-axis-v1.css?v=20270101-survey9'));
check('history · domains js keys survey7 · axis-cards js stays survey6 · three-criteria js survey9', survey.includes('js/beagu-history-participation-v12802.js?v=20270101-survey7') && survey.includes('js/beagu-survey-domains-2026-v1.js?v=20270101-survey7') && survey.includes('js/beagu-survey-axis-cards-v1.js?v=20270101-survey6') && survey.includes('js/beagu-survey-three-criteria-2026-v1.js?v=20270101-survey9'));
check('copy-polish 45bc1c38 absorbed: meta description + bolly widget copy1 key', survey.includes('<meta name="description" content="2026 배구지수 교직문화 조사 참여 현황과 핵심 연구를 한눈에 볼 수 있어요.">') && survey.includes('js/beagu-bolly-widget-v1.js?v=20270101-copy1'));

// ── 8. 비공개·금지 수치 0건 ─────────────────────────────────────────────────
const forbidden = ['4,334', '4334', '425', '2,028', '2028', '2.230', '2230', '4,263', '4263', '4,328', '4328', '6,291', '6291', '6,064', '6064', '8,970', '8970', '1,944', '1944', '3847', '3,847', '38.58', '34.42', '41.39', '37.50', '36.77', '20.88', '52.22', '41.23', '42.23', '40.43', '27.56', 'n_respondents', 'schoolIds', 'kr3x8', 'RETRO-20261229'];
// 2027-01-01 20:15 3기준 공개 승인: 전국 T 38.58 · J 34.42 · P 41.39만 공개 수치가 되었다(다른 staging 값은 계속 금지).
const publicCriteria = ['38.58', '34.42', '41.39'];
const forbiddenVisible = forbidden.filter(t => !publicCriteria.includes(t));
for (const f of ['data/survey-region-domains-2026-v1.json', 'data/research-axis-cards-v1.json']) {
  const text = read(f);
  check('forbidden figures 0 in ' + f, forbidden.every(t => !text.includes(t)), forbidden.filter(t => text.includes(t)));
}
check('forbidden figures 0 in survey.html visible text', forbiddenVisible.every(t => !visibleText.includes(t)), forbiddenVisible.filter(t => visibleText.includes(t)));
check('forbidden figures 0 in new JS', forbiddenVisible.every(t => !domainsJs.includes(t) && !axisJs.includes(t) && !criteriaJs.includes(t)), forbiddenVisible.filter(t => domainsJs.includes(t) || axisJs.includes(t) || criteriaJs.includes(t)));
check('approved 3-criteria national values appear only inside the inline data block (not in visible text or JS)', publicCriteria.every(t => !visibleText.includes(t) && !domainsJs.includes(t) && !criteriaJs.includes(t) && !axisJs.includes(t)));

// ── 9. v2.02.46 작은 글씨 줄이기 · 토글 접기(.tc-fold) ────────────────────────
const foldBlock = id => { const at = survey.indexOf('id="' + id + '"'); if (at < 0) return ''; const open = survey.lastIndexOf('<details', at), end = survey.indexOf('</details>', at); return open >= 0 && end > at ? survey.slice(open, end + '</details>'.length) : ''; };
const kpiFold = foldBlock('tc-kpi-fold'), domainFold = foldBlock('tc-domain-fold');
check('KPI fold is a collapsed details with one-line summary', kpiFold.startsWith('<details class="tc-fold tc-kpi-fold" id="tc-kpi-fold">') && kpiFold.includes('<summary>숫자 기준·설명 보기</summary>') && !/^<details[^>]*\bopen\b/.test(kpiFold));
check('KPI fold body keeps warm sentence, previous baseline and year footnote (nothing deleted)', kpiFold.includes('<p>한 분 한 분의 응답이 모여 오늘의 기록이 됩니다. (응답 건수 기준)</p>') && kpiFold.includes('<p id="tc-historical-baseline" class="tc-kpi-prev">이전 공개 누계 2023~2025 누적 18,797건 · 4,177개교 (이전 공개 기준) · 연도별 재집계 합과 186건 차이</p>') && kpiFold.includes('<p class="tc-note tc-year-footnote" id="tc-year-footnote">2023~2025년은 연도별 재집계 합(기존 공개 누계 18,797건과는 집계 기준이 달라 186건 차이)이고, 2026년은 공개 확인 공식 응답 1,835건과 웹 자체설문 완주 5건입니다.'));
check('KPI tile 4 keeps only its big number + short sub; baseline footnote stays in the fold', survey.includes('<dd id="tc-school-rate-sub" class="tc-kpi-sub" aria-hidden="true">—</dd>') && kpiFold.includes('id="tc-historical-baseline"') && !kpiFold.includes('지난 기록'));
check('data-status is a short live status (warm sentence folded)', survey.includes('<p id="tc-data-status" class="tc-note" role="status">기록을 불러오고 있습니다.</p>') && survey.includes("el('tc-data-status').textContent='응답 건수 기준 · 매시간 반영';") && !survey.includes("el('tc-data-status').textContent='한 분 한 분의 응답이 모여"));
check('promise note shortened (hourly + confirmed-time facts kept)', survey.includes('<p class="tc-note tc-promise-note">매시간 확인 후 반영 · 공개 집계는 확인된 시점 기준</p>') && !survey.includes('보내주신 목소리는 확인을 거쳐 차근차근 기록에 더해지며'));
check('map intro shortened', survey.includes('<p class="tc-map-intro">지도 색은 올해 기록을 함께한 학교 비율이에요. 지역을 누르면 그 지역의 이야기가 열립니다.</p>'));
check('map status is a div container for the collapsed fold', survey.includes('<div id="tc-region-map-status" class="tc-note" role="status">참여의 모습을 불러오고 있습니다.</div>') && !survey.includes('<p id="tc-region-map-status"'));
check('history JS folds the long map basis·source line into a collapsed details', historyJs.includes("make('details','tc-fold tc-map-status-fold')") && historyJs.includes("statusFold.append(make('summary','','지도 기준·출처 보기'))") && historyJs.includes('국가공간정보포털(2023.7)') && !historyJs.includes("status.textContent='2026년 기록이 공개된"));
check('map captions shortened (legend line + placeholder + desktop caption)', historyJs.includes("'점선: 목표 30%'") && !historyJs.includes('점선은 함께 향하는 목표 30%입니다.') && historyJs.includes("'지도를 누르거나 위에서 지역을 골라 보세요.'") && desktopCss.includes('content: "지역을 누르면 오른쪽에 기록이 나타납니다."'));
check('domain note shortened to definition + one survey year', survey.includes('<p class="tc-domain-note" id="tc-domain-note">점수가 높을수록 교사 부담이 큼 · 2026년 1회 조사</p>'));
check('domain fold is a collapsed details holding the moved note, criteria sentence and source', domainFold.startsWith('<details class="tc-fold tc-domain-fold" id="tc-domain-fold">') && domainFold.includes('<summary>분야 지수 기준·출처 보기</summary>') && domainFold.includes('<p>다른 연도와 직접 비교하지 않아요 · 2026-12-25 계산 · 분야마다 유효 학교 수가 달라요(전국 807~1,085곳).</p>') && domainFold.includes('<p>지도에서 지역을 고르면 그 지역의 8개 분야로 바뀝니다.</p>') && domainFold.includes('<p class="tc-domain-source" id="tc-domain-source"></p>'));
check('three-criteria placeholder notice removed (public numbers replace it)', !survey.includes('tc-domain-criteria') && !survey.includes('공개 승인 후 제공') && !axisCss.includes('.tc-domain-criteria'));
check('research lead shortened', survey.includes('<p class="tc-research-lead">여러 해의 기록과 학교 간 변화, 연구 근거로 교직문화와 학교생활의 관계를 살펴봅니다.</p>'));
check('research JS folds scope note + 확인일 into one collapsed details below the cards', researchJs.includes("make('details','tc-fold tc-rs-fold')") && researchJs.includes("basis.append(make('summary','','자료 기준·확인일 보기'))") && researchJs.includes("basisBody.append(make('p','tc-rs-scope',record.scopeNote))") && researchJs.includes("basisBody.append(make('p','tc-rs-asof','기록 확인일 '+data.asOf+' · 학교를 고를 때 함께 살펴볼 이야기입니다.'))") && !researchJs.includes("body.append(make('p','tc-rs-scope',record.scopeNote))"));
check('fold CSS: 44px summary touch target, focus ring, ＋/－ marker, 12.5px body text', axisCss.includes('.survey-panel details.tc-fold>summary{') && axisCss.includes('min-height:44px') && axisCss.includes('.survey-panel details.tc-fold[open]>summary::after{content:"－"}') && axisCss.includes('.survey-panel details.tc-fold>summary:focus-visible{outline:3px solid #6987db') && axisCss.includes('.survey-panel details.tc-fold .tc-fold-body p{'));
check('no static fold ships open (KPI · 분야 · 3기준 = 3 folds)', !/<details class="tc-fold[^"]*"[^>]*\bopen\b/.test(survey) && (survey.match(/<details class="tc-fold/g) || []).length === 3);
check('existing disclosures kept (history · guide · Lv.2 scope note · 2025 legacy)', survey.includes('<details class="tc-past-details" id="tc-history">') && survey.includes('<details class="tc-guide-details" id="tc-guide-details">') && survey.includes('<details class="tc-scope-note tc-lv2-only">') && historyJs.includes("make('details','tc-rs-legacy')"));
check('folds add no new data reads or forbidden fields', (survey.match(/supabaseClient\.from\(/g) || []).length === 1 && !kpiFold.includes('schoolIds') && !domainFold.includes('n_respondents'));

// ── 10. 2026 3기준 공개(2027-01-01 20:15 승인) — 전국 3막대(전국 평균선) + 17개 시도 표(n 병기) ──
const critMatch = survey.match(/<script type="application\/json" id="tc-three-criteria-data">([\s\S]*?)<\/script>/);
check('inline 3-criteria JSON block + block container present', !!critMatch && survey.includes('<div class="tc-crit-block" id="tc-three-criteria" aria-labelledby="tc-crit-title">'));
const crit = critMatch ? JSON.parse(critMatch[1]) : null;
check('3-criteria data: schema · year · scope · computedOn · method · minSchools (no extra keys)', crit.schema === 1 && crit.year === 2026 && crit.scope === 'public_region_2026_three_criteria_v1' && crit.computedOn === '2026-12-27' && crit.method === 'B-2026-EDIT-20261227-v1' && crit.minSchools === 15 && Object.keys(crit).sort().join(',') === 'computedOn,method,metrics,minSchools,national,regions,schema,scope,year');
check('3-criteria metrics: T 시간의 보장 · J 존엄과 자율성 · P 공정하고 투명한 운영', crit.metrics.length === 3 && crit.metrics.every((m, i) => m.key === 'TJP'[i] && m.label === ['시간의 보장', '존엄과 자율성', '공정하고 투명한 운영'][i] && Object.keys(m).sort().join(',') === 'key,label'));
check('3-criteria national: T 38.58 (n 791) · J 34.42 (n 763) · P 41.39 (n 791)', crit.national.T.avg === 38.58 && crit.national.T.n === 791 && crit.national.J.avg === 34.42 && crit.national.J.n === 763 && crit.national.P.avg === 41.39 && crit.national.P.n === 791 && Object.keys(crit.national).sort().join(',') === 'J,P,T' && ['T', 'J', 'P'].every(k => Object.keys(crit.national[k]).sort().join(',') === 'avg,n'));
check('3-criteria regions: 17개 시도 in standard order (regionOrder)', crit.regions.length === 17 && crit.regions.every((r, i) => r.region === regionOrder[i]));
const critShown = crit.regions.filter(r => !r.protected), critHidden = crit.regions.filter(r => r.protected === true);
check('3-criteria shown regions = 14 (n>=15 rule; 17 − 강원·세종·제주 3 protected = 14)', critShown.length === 14 && critHidden.map(r => r.region).join(',') === '세종,강원,제주');
check('3-criteria protected regions carry region + protected only (no numbers)', critHidden.every(r => Object.keys(r).sort().join(',') === 'protected,region' && r.protected === true));
check('3-criteria shown regions: exact keys, 0~100 avg, integer n>=15 for every metric', critShown.every(r => Object.keys(r).sort().join(',') === 'J,P,T,region') && ['T', 'J', 'P'].every(k => critShown.every(r => Object.keys(r[k]).sort().join(',') === 'avg,n' && Number.isFinite(r[k].avg) && r[k].avg >= 0 && r[k].avg <= 100 && Number.isInteger(r[k].n) && r[k].n >= 15)));
const critBy = name => crit.regions.find(r => r.region === name);
check('3-criteria spot values: 서울 33.5/35.2/40.4 · 경기 34.7/34.3/40.7 · 부산 48.9/39.4/44.3 · 대구 59.4/40.3/52.7 · 대전 26.3/31.6/37.8',
  critBy('서울').T.avg === 33.5 && critBy('서울').J.avg === 35.2 && critBy('서울').P.avg === 40.4 && critBy('경기').T.avg === 34.7 && critBy('경기').J.avg === 34.3 && critBy('경기').P.avg === 40.7 && critBy('부산').T.avg === 48.9 && critBy('부산').J.avg === 39.4 && critBy('부산').P.avg === 44.3 && critBy('대구').T.avg === 59.4 && critBy('대구').J.avg === 40.3 && critBy('대구').P.avg === 52.7 && critBy('대전').T.avg === 26.3 && critBy('대전').J.avg === 31.6 && critBy('대전').P.avg === 37.8);
check('3-criteria n is per metric (서울 T 86 · J 78 · P 87 · 대전 J 17 · 울산 J 15)', critBy('서울').T.n === 86 && critBy('서울').J.n === 78 && critBy('서울').P.n === 87 && critBy('대전').T.n === 18 && critBy('대전').J.n === 17 && critBy('대전').P.n === 18 && critBy('울산').T.n === 16 && critBy('울산').J.n === 15 && critBy('울산').P.n === 16);
const critSum = k => critShown.reduce((a, r) => a + r[k].n, 0);
check('3-criteria shown n sums + protected trio = national n (T 754+37=791 · J 727+36=763 · P 754+37=791)', critSum('T') === 754 && critSum('J') === 727 && critSum('P') === 754 && crit.national.T.n - critSum('T') === 37 && crit.national.J.n - critSum('J') === 36 && crit.national.P.n - critSum('P') === 37);
check('3-criteria inline data carries no respondent count · school ids · edition string · private table name · research main table', !/3847|3,847|kr3x8|n_respondents|schoolIds|beagu_private/i.test(critMatch[1]) && !critMatch[1].includes('794') && !critMatch[1].includes('34.41') && !critMatch[1].includes('41.33'));
const iCrit = survey.indexOf('id="tc-three-criteria"');
check('3-criteria block sits after the 8-domain block and before the research section (inside ②)', iCrit > iDomains && iCrit < iResearch && iCrit > survey.indexOf('</details>\n</div>\n<div class="tc-crit-block"'));
check('3-criteria markup: title · note · bars · status · table host · closed fold', survey.includes('<h3 id="tc-crit-title">2026년 3가지 기준 부담 지수</h3>') && survey.includes('<p class="tc-crit-note" id="tc-crit-note">점수가 높을수록 교사 부담이 큼 · 점선은 전국 평균 · n은 유효 학교 수</p>') && survey.includes('<div class="tc-crit-bars" id="tc-crit-bars" role="list" aria-label="2026년 3가지 기준 전국 평균"></div>') && survey.includes('<p class="tc-crit-status" id="tc-crit-status" role="status">3가지 기준을 불러오고 있어요.</p>') && survey.includes('<div class="tc-crit-table-wrap" id="tc-crit-table-host"></div>'));
const critFold = foldBlock('tc-crit-fold');
check('3-criteria fold is collapsed: 「3기준 지수 기준·출처 보기」', critFold.startsWith('<details class="tc-fold tc-crit-fold" id="tc-crit-fold">') && critFold.includes('<summary>3기준 지수 기준·출처 보기</summary>') && !/<details[^>]*\bopen\b/.test(critFold));
check('3-criteria fold holds definitions · rounding · protection rule · source · version', critFold.includes('학교별 점수를 학교마다 같은 무게로 평균했습니다(학교 동일가중). 기준마다 점수가 유효한 학교 수(n)가 달라요 — n은 응답자 수가 아니라 유효 학교 수예요.') && critFold.includes('0~100, 높을수록 교사 부담이 큼 · 0.0은 결측이 아니라 실제 0점 · 시도 값은 소수 첫째 자리, 전국 값은 둘째 자리로 반올림했습니다.') && critFold.includes('전국 평균은 학교별 점수에서 바로 계산했습니다(시도 반올림값의 평균이 아님). 시도 값은 유효 학교가 15곳 이상일 때만 보여 주고, 15곳 미만인 강원·세종·제주는 표본 보호를 위해 숫자를 표시하지 않아요.') && critFold.includes('출처: 배구지수 2026 교직문화 조사 3가지 기준 · 2026-12-27 산출 · 판본 B-2026-EDIT-20261227-v1'));
check('criteria JS reads the inline JSON block only (no fetch · no hardcoded national values · no supabase)', criteriaJs.includes("document.getElementById('tc-three-criteria-data')") && !criteriaJs.includes('fetch(') && !/38\.58|34\.42|41\.39/.test(criteriaJs) && !criteriaJs.includes('supabase'));
check('criteria JS valid() keeps protected regions numeric-free and enforces n>=minSchools', criteriaJs.includes("if(r.protected===true)return keysAre(r,['region','protected']);") && criteriaJs.includes('r[k].n>=d.minSchools') && criteriaJs.includes("d.scope!=='public_region_2026_three_criteria_v1'") && criteriaJs.includes("['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주']"));
check('criteria JS renders 3 national bars with 전국 평균선 + n (2 decimals)', criteriaJs.includes("make('strong','tc-crit-bar-value',p.avg.toFixed(2))") && criteriaJs.includes("'n '+nf.format(p.n)") && criteriaJs.includes("make('span','tc-crit-fill')") && criteriaJs.includes("make('span','tc-crit-avgline')") && criteriaJs.includes("line.style.left=p.avg.toFixed(2)+'%'") && criteriaJs.includes("fill.style.width=p.avg.toFixed(2)+'%'"));
check('criteria JS renders the 시도 table: 1 decimal · each n · 「표본이 적어 보호(비표시)」', criteriaJs.includes("make('strong','',p.avg.toFixed(1))") && criteriaJs.includes("make('span','tc-crit-n','n '+nf.format(p.n))") && criteriaJs.includes("'표본이 적어 보호(비표시)'") && criteriaJs.includes('td.colSpan=3') && criteriaJs.includes("table.setAttribute('aria-label','2026년 3가지 기준 시도별 평균')") && criteriaJs.includes("statusEl.textContent='시도별 평균 · 유효 학교 '+data.minSchools+'곳 이상 '+shown+'개 시도'"));
check('criteria JS fails soft and leaves the rest of survey.html untouched', criteriaJs.includes("statusEl.textContent='3가지 기준 지수를 잠시 불러오지 못했어요. 잠시 후 다시 확인해 주세요.'") && !criteriaJs.includes('beagu:survey-region') && !criteriaJs.includes('tc-domain-grid') && !criteriaJs.includes('supabaseClient'));
check('criteria CSS: block · bars(3 col >=600) · average line · table · protected row · fold margin', axisCss.includes('.survey-panel .tc-crit-block{margin-top:22px;padding-top:20px;border-top:1px solid #e0e6f0;min-width:0}') && axisCss.includes('.survey-panel .tc-crit-avgline{position:absolute;top:-3px;height:16px;border-left:2px dashed #243a68') && axisCss.includes('.survey-panel .tc-crit-table{width:100%;border-collapse:collapse;table-layout:fixed;min-width:0;font-variant-numeric:tabular-nums}') && axisCss.includes('.survey-panel .tc-crit-protected td{') && axisCss.includes('.survey-panel .tc-crit-bars{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}') && axisCss.includes('.survey-panel details.tc-crit-fold{margin-top:4px}'));
check('criteria CSS reuses the fold summary tone (44px) and adds no new data reads', (survey.match(/supabaseClient\.from\(/g) || []).length === 1 && (survey.match(/<script type="application\/json"/g) || []).length === 3);

console.log('PASS v2.02.48 survey.html 3-tier + small-text fold + public 3-criteria contract: ' + passed + ' checks');
