'use strict';
/*
 * v2.02.44 (2027-01-01) survey.html 4-tier consolidation contract — static, no network/browser.
 *  - survey.html(통계) 10개 블록 → 4단: 히어로 → 1단 핵심 숫자(4 KPI) → 2단 지도+게이지 → 3단 핵심 연구 → 4단 안내.
 *  - 데이터 바인딩 ID·Lv.2 공개 범위 훅(.tc-lv2-only, data-tier, data-ready)은 그대로다.
 *  - 공개 집계 원천(지도 스냅샷 997/6,335 · 과거 기록 18,983 · 연구 이야기)은 바꾸지 않는다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const survey = read('survey.html');
const desktopCss = read('styles/beagu-survey-desktop-v1.css');
const researchCss = read('styles/beagu-survey-research-workspace-v1.css');
let passed = 0;
const check = (name, cond, extra) => { if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 300))); assert.ok(cond, name); } passed += 1; };
const bodyStart = survey.indexOf('<main class="survey-panel" id="main-content">');
const at = (needle) => { const i = survey.indexOf(needle, bodyStart); check('present ' + needle.slice(0, 48), i >= 0); return i; };

// ── 1. 4단 구조 순서 ──────────────────────────────────────────────────────────
const iHero = at('<section class="tc-hero"');
const iDash = at('<div id="tc-dashboard"');
const iKpi = at('tc-collective-section tc-kpi-section');
const iMap = at('tc-regions-section');
const iPromise = at('tc-promise-section');
const iResearch = at('id="tc-research-section"');
const iGuide = at('tc-guide-section');
const iBack = at('id="backToSchool"');
const iFooter = at('class="beagu-common-footer"');
check('4-tier order: hero → dashboard(KPI → map → promise) → research → guide → back → footer',
  iHero < iDash && iDash < iKpi && iKpi < iMap && iMap < iPromise && iPromise < iResearch && iResearch < iGuide && iGuide < iBack && iBack < iFooter,
  { iHero, iDash, iKpi, iMap, iPromise, iResearch, iGuide, iBack, iFooter });
check('live grid wraps map then promise as one flow', /<div class="tc-live-grid">\s*<section class="tc-section tc-regions-section"/.test(survey) &&
  survey.slice(iMap, iPromise).includes('</section>') && survey.indexOf('<div class="tc-live-grid">') < iMap);

// ── 2. 1단 핵심 한눈에: 4 KPI + 오타 수정 ──────────────────────────────────────
for (const label of ['올해 모인 목소리', '4년 동안 함께한 학교', '조사 종료까지', '지난 기록']) check('KPI tile label ' + label, survey.includes('<span class="tc-kpi-label">' + label + '</span>'));
check('four KPI tiles', (survey.match(/<div class="tc-kpi[ "]/g) || []).length === 4, (survey.match(/<div class="tc-kpi[ "]/g) || []).length);
for (const id of ['tc-responses', 'tc-schools', 'tc-dday', 'tc-date', 'tc-historical', 'tc-data-status']) check('KPI binding id ' + id, survey.includes('id="' + id + '"'));
check('historical cumulative text unchanged', survey.includes('id="tc-historical" class="tc-note">2023~2025 누적 18,797건 · 4,177개교 (이전 공개 기준)</p>'));
check('deadline date text kept once', (survey.match(/2027\.02\.15\. 종료 예정/g) || []).length === 1);
check('typo 올해 모인 목소리은 removed', !survey.includes('목소리은'));
check('typo corrected to 올해 모인 목소리는', survey.includes('올해 모인 목소리는 2026년 11월 1일 이후 응답 행수입니다.'));
check('separate deadline/history blocks removed (dedupe)', !survey.includes('tc-deadline"') && !survey.includes('tc-deadline ') && !survey.includes('aria-labelledby="tc-history"'));
check('history archive lives inside a collapsed disclosure in 1단', survey.includes('<details class="tc-past-details" id="tc-history">') &&
  at('id="tc-history"') < at('id="tc-history-archive"') && at('id="tc-history-archive"') < iResearch);
check('dynamic history nodes kept', survey.includes('<p id="tc-detail" data-enabled="false" class="tc-note">지난 시간에 함께한 학교들의 기록을 모으고 있습니다.</p>') && survey.includes('<div id="tc-history-archive" hidden></div>'));
check('OUR HISTORY kicker kept', survey.includes('OUR HISTORY · 2023–2025'));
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
check('deferred detail stays disabled', !/survey_detail_v1|detailEnabled|detailSnapshot|beagu-survey-participation-v12308\.js/.test(survey));
check('hero participate CTA + badge kept', survey.includes('<a id="surveyParticipateLink" href="participate.html">📝 설문 참여하기 <span class="beagu-reward-badge">🏐 최대 +320</span> →</a>'));
check('legacy URL redirect script unchanged', survey.includes('if(q.get("start")==="1"||q.get("start")==="true"||q.has("school")||q.has("ref")||q.has("qr")||h==="#survey-start"||h==="#survey"){location.replace("participate.html"+location.search+location.hash);}'));
check('school back-link script intact', survey.includes("a.textContent='학교 결과로 돌아가기'") && survey.includes('id="backToSchool"'));

// ── 4. 2단 지도 + 게이지 ────────────────────────────────────────────────────
check('map title/basis adjacency kept', survey.includes('<h2 id="tc-region-map-title">목소리가 모여 우리의 이야기가 됩니다</h2>\n<p class="tc-map-basis" id="tc-region-map-basis">기준일 확인 중 · 공개 학교 기준</p>'));
check('map containers kept', survey.includes('<div id="tc-region-map" class="tc-ha-body"></div>') && survey.includes('id="tc-region-map-status"') && survey.includes('id="tc-region-shapes"') && survey.includes('id="tc-region-map-data"'));
const mapData = JSON.parse(survey.match(/<script type="application\/json" id="tc-region-map-data">([\s\S]*?)<\/script>/)[1]);
check('map snapshot unchanged (17 regions, 997/6335, asOf)', mapData.regions.length === 17 && mapData.regions.reduce((a, r) => a + r.schools, 0) === 997 && mapData.regions.reduce((a, r) => a + r.eligible, 0) === 6335 && mapData.asOf === '2026-12-06T16:27:14.018Z');
check('mobile KPI band is 2×2', survey.includes('.survey-panel .tc-numbers{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))'));
check('desktop KPI band is 4 columns', /\.tc-numbers\s*{[^}]*grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/.test(desktopCss));
check('desktop map + gauge sit side by side (≥1360)', /@media \(min-width: 1360px\)[\s\S]*?\.tc-live-grid\s*{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*300px/.test(desktopCss) &&
  /@media \(min-width:1360px\)[\s\S]*?\.tc-live-grid\s*{[^}]*grid-template-columns:minmax\(0,1fr\)\s*300px/.test(researchCss));
check('desktop map stage stays sticky beside stories', desktopCss.includes('#tc-region-map .tc-map-stage {') && desktopCss.includes('position: sticky;') && researchCss.includes('position:sticky;'));
check('mobile map → gauge vertical flow (single column)', desktopCss.includes('grid-template-columns: minmax(0, 1fr);') && survey.includes('.survey-panel .tc-live-grid{display:grid;gap:0;min-width:0}'));

// ── 5. 3단 핵심 발견 ────────────────────────────────────────────────────────
check('research section + reader container kept', survey.includes('<section class="tc-section tc-research-section" id="tc-research-section" aria-labelledby="tc-research-title" hidden>') && survey.includes('<div id="tc-research-content" class="tc-research-content">'));
check('research title kept', survey.includes('<h2 id="tc-research-title">선생님의 하루를 읽는 핵심 연구</h2>'));
check('methodology link is now a small secondary link', survey.includes('<a class="tc-research-method-link" href="methodology.html">자료 해석 기준 살펴보기</a>') &&
  /\.tc-research-method-link\s*{[^}]*background:transparent/.test(researchCss) && /\.tc-research-method-link\s*{[^}]*text-decoration:underline/.test(researchCss));
check('2025 legacy reader restyled as a card', /details\.tc-rs-legacy\s*{[^}]*border:1px solid[^}]*border-radius:16px/.test(researchCss) && /\.tc-rs-legacy-description\s*{[^}]*border-radius:999px/.test(researchCss));
check('research JS/CSS cache keys bumped for evidence removal (2027-01-01 survey5)', survey.includes('js/beagu-research-stories-v1.js?v=20270101-survey5') && survey.includes('js/beagu-history-participation-v12802.js?v=') && survey.includes('styles/beagu-research-stories-v1.css?v=20270101-survey5'));
// #69032 1안: 카드별 「어떻게 읽었나요?」 접힘 제거 · 상단 methodology.html 링크 하나로 갈음
const researchJs = read('js/beagu-research-stories-v1.js');
const storiesCss = read('styles/beagu-research-stories-v1.css');
check('research cards no longer build tc-rs-evidence details', !researchJs.includes('tc-rs-evidence') && !researchJs.includes('어떻게 읽었나요?') && !researchJs.includes('evidenceRow') && researchJs.includes("make('div','tc-rs-question')"));
check('dead tc-rs-evidence / tc-rs-limitations CSS rules removed', !storiesCss.includes('tc-rs-evidence') && !storiesCss.includes('tc-rs-limitations'));
check('single interpretation link stays in research heading', survey.includes('<a class="tc-research-method-link" href="methodology.html">자료 해석 기준 살펴보기</a>'));
check('research stories JS keeps public aggregate validation/rendering', researchJs.includes('validEvidence') && researchJs.includes("window.BeaguResearchStories=Object.freeze({mount})"));

// ── 6. 4단 하단 정비 ────────────────────────────────────────────────────────
check('three old footer accordions replaced by one disclosure', survey.includes('<section class="tc-section tc-guide-section" aria-label="조사 및 자료 보호">') &&
  survey.includes('<details class="tc-guide-details" id="tc-guide-details">') && !survey.includes('<details><summary>우리가 함께 기록하는 것</summary>') && !survey.includes('<details><summary>자주 묻는 질문</summary>'));
check('guide summary is one 통합 제목 + hint', survey.includes('<span class="tc-guide-title">조사·자료 보호 안내</span>') && survey.includes('<span class="tc-guide-hint">기록 항목 · 자료 보호 · 자주 묻는 질문</span>'));
for (const h of ['우리가 함께 기록하는 것', '설문 응답 및 자료 보호', '자주 묻는 질문']) check('guide item title ' + h, survey.includes('<h3>' + h + '</h3>'));
check('protection wording preserved', survey.includes('웹 자체 설문 응답은 비공개 데이터베이스에 저장되며, 연결된 공식 설문 응답도 함께 수집합니다. 개인 응답 원자료와 비공개 주관식(6단계 「현장의 목소리」) 응답은 공개하지 않습니다.'));
check('only one guide details open/close (no beagu-inline-disclosure triple)', (survey.match(/<details class="tc-guide-details"/g) || []).length === 1 && !survey.includes('beagu-inline-disclosure'));
check('back link is a small secondary link, not a full-width button', survey.includes('<div class="survey-actions tc-back"><a class="secondary" id="backToSchool" href="search.html">학교 검색으로 돌아가기</a></div>') &&
  /\.survey-panel \.tc-back a\.secondary{[^}]*width:auto/.test(survey) && /\.survey-panel \.tc-back a\.secondary{[^}]*background:transparent/.test(survey) && !survey.includes('.tc-back a{width:100%'));
check('common footer kept directly under the back link', iBack < iFooter && survey.includes('id="beaguHomeNoticeBody"') && survey.includes('id="beaguTierNotice"'));

// ── 7. 캐시 키 ──────────────────────────────────────────────────────────────
check('desktop survey css cache key bumped', survey.includes('styles/beagu-survey-desktop-v1.css?v=20270101-survey4'));
check('research workspace css cache key bumped', survey.includes('styles/beagu-survey-research-workspace-v1.css?v=20270101-survey4'));

console.log('PASS v2.02.44 survey.html 4-tier contract: ' + passed + ' checks');
