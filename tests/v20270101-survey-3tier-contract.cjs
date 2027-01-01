'use strict';
/*
 * v2.02.45 (2027-01-01) survey.html 3-tier overhaul contract — static, no network/browser.
 *  - 4단 → 3단: 히어로 → ① 4년 통계·누적(KPI·연도별 행·게이지·지난 기록) → ② 17시도 지도·지역·2026 8분야 →
 *    ③ 7축 연구 구조 + 기공개 연구 리더 → 하단 안내.
 *  - 기공개 최신 검산값만 반영(4년 누적 20,637건/4,277개교, 2023~2025 18,983건·4,163곳, 지도 1,188/6,335 18.8%,
 *    2026 R4 8분야 새 표시명). 비공개 검토판·B안 staging·schoolIds·n_respondents 수치는 0건.
 *  - 7축 카드 데이터는 승인 전 모두 approval_required(빈 상태) → 화면에 0장.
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
for (const label of ['올해 모인 목소리', '4년 동안 함께한 학교', '조사 종료까지', '지난 기록']) check('KPI tile label ' + label, survey.includes('<span class="tc-kpi-label">' + label + '</span>'));
check('four KPI tiles', (survey.match(/<div class="tc-kpi[ \"]/g) || []).length === 4, (survey.match(/<div class="tc-kpi[ \"]/g) || []).length);
for (const id of ['tc-responses', 'tc-schools', 'tc-dday', 'tc-date', 'tc-historical', 'tc-data-status']) check('KPI binding id ' + id, survey.includes('id="' + id + '"'));
check('historical cumulative text updated (18,983 · 4,163)', survey.includes('id="tc-historical" class="tc-note">2023~2025 다시 집계 18,983건 · 공개 학교 4,163곳</p>'));
check('previous baseline kept as footnote with 186 gap', survey.includes('id="tc-historical-baseline"') && survey.includes('2023~2025 누적 18,797건 · 4,177개교 (이전 공개 기준)') && survey.includes('186건'));
check('renderCounts writes the new historical text (base constants kept for math)', survey.includes("const baseResponses=18797,baseSchools=4177;") && survey.includes("el('tc-historical').textContent='2023~2025 다시 집계 18,983건 · 공개 학교 4,163곳';"));
check('deadline date text kept once', (survey.match(/2027\.02\.15\. 종료 예정/g) || []).length === 1);
check('old wording 2026년 11월 1일 removed', !survey.includes('2026년 11월 1일') && !visibleText.includes('2026년 11월 1일'));
check('scope note explains 1,835 official + 5 self-survey and 1,188/6,335', survey.includes('올해 모인 목소리는 2026년 조사에서 공개 확인된 응답 1,835건과 웹 자체설문 완주 5건입니다.') && survey.includes('2026년 공개 유효 참여 학교는 1,188곳(운영 명부 6,335곳의 18.8%)입니다.'));
check('old 1,000건마다 update wording removed, hourly wording added', !survey.includes('1,000건마다') && survey.includes('응답은 매시간 확인을 거쳐 반영됩니다. 공개 집계는 확인된 시점 기준으로 업데이트됩니다.'));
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
check('JS still paints all KPI/promise ids', ["el('tc-responses')", "el('tc-schools')", "el('tc-dday')", "el('tc-historical')", "el('tc-milestone')", "el('tc-progress')", "el('tc-progress-note')"].every(s => survey.includes(s)));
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
check('8-domain block markup present with new title + criteria note', survey.includes('id="tc-region-domains"') && survey.includes('<h3 id="tc-domain-title">2026년 8개 분야 부담 지수</h3>') && survey.includes('id="tc-domain-grid"') && survey.includes('세 가지 기준(시간의 보장 · 존엄과 자율성 · 공정하고 투명한 운영)의 지역별 점수는 공개 승인 후 제공합니다.'));
check('domains data: schema/scope/computedAt', domainsData.schema === 1 && domainsData.scope === 'public_region_2026_domain_v1' && domainsData.computedAt === '2026-12-25T14:58:14.449Z');
const newLabels = ['교직 자율성과 역할', '교직원 관계와 문화', '근무와 휴가', '수업과 업무 부담', '업무분장과 학교 운영', '교외 체험학습', '교사 근무환경', '학생·학부모 관계와 대응'];
const oldLabels = ['교직관행', '교직원 문화', '복무관행', '업무부하', '조직운영', '체험학습 관행', '학교환경', '학생·학부모 문화'];
check('domains data: 8 domains with new display names + legacy aliases', domainsData.domains.length === 8 && domainsData.domains.every((d, i) => d.key === 'D26R4_0' + (i + 1) && d.label === newLabels[i] && d.legacyLabel === oldLabels[i]));
const natValues = [36.6, 26.4, 14.2, 33.5, 38.8, 35.1, 34.3, 27.5];
const natSchools = [1085, 989, 880, 845, 835, 956, 807, 980];
check('domains data: national R4 values and valid-school counts', domainsData.domains.every((d, i) => domainsData.national.values[d.key] === natValues[i] && domainsData.national.nSchools[d.key] === natSchools[i]));
check('domains data: 17 regions in order, each 8 values + 8 school counts, sums = national', domainsData.regions.length === 17 && domainsData.regions.every((r, i) => r.region === regionOrder[i] && domainsData.domains.every(d => typeof r.values[d.key] === 'number' && Number.isInteger(r.nSchools[d.key]) && r.nSchools[d.key] >= 5)) && domainsData.domains.every(d => domainsData.regions.reduce((a, r) => a + r.nSchools[d.key], 0) === domainsData.national.nSchools[d.key]));
check('domains data carries no respondent counts or school ids', !/n_respondents|nRespondents|1628|1,628|schoolIds/i.test(read('data/survey-region-domains-2026-v1.json')));
check('domains JS renders values to 1 decimal, valid-school counts only, listens to map selection', domainsJs.includes("pack.values[domain.key].toFixed(1)") && domainsJs.includes("'유효 학교 '+nf.format(n)+'곳'") && domainsJs.includes("addEventListener('beagu:survey-region'") && domainsJs.includes('data/survey-region-domains-2026-v1.json?v=20270101-survey6') && !domainsJs.includes('n_respondents'));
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
check('research stories css/js keys survey6', survey.includes('styles/beagu-research-stories-v1.css?v=20270101-survey6') && survey.includes('js/beagu-research-stories-v1.js?v=20270101-survey6'));
check('desktop · workspace · axis css keys survey6', survey.includes('styles/beagu-survey-desktop-v1.css?v=20270101-survey6') && survey.includes('styles/beagu-survey-research-workspace-v1.css?v=20270101-survey6') && survey.includes('styles/beagu-survey-axis-v1.css?v=20270101-survey6'));
check('history · domains · axis js keys survey6', survey.includes('js/beagu-history-participation-v12802.js?v=20270101-survey6') && survey.includes('js/beagu-survey-domains-2026-v1.js?v=20270101-survey6') && survey.includes('js/beagu-survey-axis-cards-v1.js?v=20270101-survey6'));
check('copy-polish 45bc1c38 absorbed: meta description + bolly widget copy1 key', survey.includes('<meta name="description" content="2026 배구지수 교직문화 조사 참여 현황과 핵심 연구를 한눈에 볼 수 있어요.">') && survey.includes('js/beagu-bolly-widget-v1.js?v=20270101-copy1'));

// ── 8. 비공개·금지 수치 0건 ─────────────────────────────────────────────────
const forbidden = ['4,334', '4334', '425', '2,028', '2028', '2.230', '2230', '4,263', '4263', '4,328', '4328', '6,291', '6291', '6,064', '6064', '8,970', '8970', '1,944', '1944', '3847', '3,847', '38.58', '34.42', '41.39', '37.50', '36.77', '20.88', '52.22', '41.23', '42.23', '40.43', '27.56', 'n_respondents', 'schoolIds', 'kr3x8', 'RETRO-20261229'];
for (const f of ['data/survey-region-domains-2026-v1.json', 'data/research-axis-cards-v1.json']) {
  const text = read(f);
  check('forbidden figures 0 in ' + f, forbidden.every(t => !text.includes(t)), forbidden.filter(t => text.includes(t)));
}
check('forbidden figures 0 in survey.html visible text', forbidden.every(t => !visibleText.includes(t)), forbidden.filter(t => visibleText.includes(t)));
check('forbidden figures 0 in new JS', forbidden.every(t => !domainsJs.includes(t) && !axisJs.includes(t)));

console.log('PASS v2.02.45 survey.html 3-tier contract: ' + passed + ' checks');
