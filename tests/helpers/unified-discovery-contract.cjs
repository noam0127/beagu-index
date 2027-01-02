'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
// DEV-0694 only: reverse exact reviewed markup changes before the older
// preservation contracts run. Never substitute the entire historic HTML.
const DELTAS=Object.freeze([
  [
    "<link rel=\"stylesheet\" href=\"styles/beagu-transfer-court-v11405.css?v=11405\">\n<link rel=\"stylesheet\" href=\"styles/beagu-communication-court-v11406.css?v=11406\">\n<script defer src=\"js/beagu-communication-court-v11406.js?v=20261210-compact-feed1\"></script>\n<link rel=\"alternate\" type=\"application/json\" href=\"https://baeguindex.com/agents/index.json\">\n<link rel=\"stylesheet\" href=\"styles/beagu-harmonious-court-v11500.css?v=13115-light\">",
    "<link rel=\"stylesheet\" href=\"styles/beagu-transfer-court-v11405.css?v=11405\">\n<link rel=\"stylesheet\" href=\"styles/beagu-communication-court-v11406.css?v=11406\">\n<script defer src=\"js/beagu-communication-court-v11406.js?v=13115-light\"></script>\n<link rel=\"alternate\" type=\"application/json\" href=\"https://baeguindex.com/agents/index.json\">\n<link rel=\"stylesheet\" href=\"styles/beagu-harmonious-court-v11500.css?v=13115-light\">"
  ],
  [
    "<link rel=\"stylesheet\" href=\"styles/beagu-honor-v12311.css?v=20261210-sprout\">\n<link rel=\"stylesheet\" href=\"styles/school-glory-v1.css?v=11210-open-court\">\n<link rel=\"stylesheet\" href=\"styles/beagu-school-card-unified-v1.css?v=20261210-dev0694-r5\">\n<link rel=\"stylesheet\" href=\"styles/region-personal-feed-v1.css?v=20261210-dev0694-merged1\">\n<link rel=\"stylesheet\" href=\"styles/unified-discovery-v1.css?v=20261210-compact-feed1\">\n</head>\n\n<body class=\"beagu-ui-page beagu-page-home beagu-minimal-home\">\n<a class=\"beagu-skip-link\" href=\"#main-content\">본문으로 건너뛰기</a>\n<header class=\"beagu-unified-header\"><div class=\"beagu-unified-inner\"><nav id=\"beagu-primary-nav\" class=\"beagu-unified-nav beagu-core-nav\" aria-label=\"주요 메뉴\"><a href=\"index.html\" aria-current=\"page\">검색</a><a href=\"search.html\">지역검색</a><a href=\"statistics.html\">학교비교</a><a href=\"culture-reports.html\">교직문화 리포트</a><a href=\"faq.html\">Q&amp;A</a><a href=\"challenge.html\">챌린지</a><a href=\"games.html\">플레이</a><a href=\"about.html\">안내</a><a href=\"ai-guide.html\">AI 활용</a><a class=\"beagu-community-link\" href=\"https://www.youtube.com/@CaribeManatee/community\" target=\"_blank\" rel=\"noopener noreferrer\" aria-label=\"커뮤니티 · 카리브해매너티 · YouTube (새 탭)\">커뮤니티</a><a href=\"survey.html\">통계</a><a href=\"methodology.html\">자료 해석</a><a href=\"release-policy.html\">공개 정책</a></nav></div></header>\n<div class=\"beagu-level-state-container\" aria-live=\"polite\"><a id=\"beaguLevelState\" class=\"beagu-level-state\" data-level=\"checking\" href=\"levels.html\" aria-label=\"인증 상태 확인 중\">확인 중</a></div>\n",
    "<link rel=\"stylesheet\" href=\"styles/beagu-honor-v12311.css?v=20261210-sprout\">\n<link rel=\"stylesheet\" href=\"styles/school-glory-v1.css?v=11210-open-court\">\n<link rel=\"stylesheet\" href=\"styles/beagu-school-card-unified-v1.css?v=20261210-unified1\">\n</head>\n\n<body class=\"beagu-ui-page beagu-page-home beagu-minimal-home\">\n<a class=\"beagu-skip-link\" href=\"#main-content\">본문으로 건너뛰기</a>\n<header class=\"beagu-unified-header\"><div class=\"beagu-unified-inner\"><nav id=\"beagu-primary-nav\" class=\"beagu-unified-nav beagu-core-nav\" aria-label=\"주요 메뉴\"><a href=\"index.html\" aria-current=\"page\">홈</a><a href=\"search.html\">지역검색</a><a href=\"statistics.html\">학교비교</a><a href=\"culture-reports.html\">교직문화 리포트</a><a href=\"faq.html\">Q&amp;A</a><a href=\"challenge.html\">챌린지</a><a href=\"games.html\">플레이</a><a href=\"about.html\">안내</a><a href=\"ai-guide.html\">AI 활용</a><a class=\"beagu-community-link\" href=\"https://www.youtube.com/@CaribeManatee/community\" target=\"_blank\" rel=\"noopener noreferrer\" aria-label=\"커뮤니티 · 카리브해매너티 · YouTube (새 탭)\">커뮤니티</a><a href=\"survey.html\">조사 참여</a><a href=\"methodology.html\">자료 해석</a><a href=\"release-policy.html\">공개 정책</a></nav></div></header>\n<div class=\"beagu-level-state-container\" aria-live=\"polite\"><a id=\"beaguLevelState\" class=\"beagu-level-state\" data-level=\"checking\" href=\"levels.html\" aria-label=\"인증 상태 확인 중\">확인 중</a></div>\n"
  ],
  [
    "\n\n    <section class=\"beagu-landing-hero\" aria-labelledby=\"beaguLandingTitle\"><h1 id=\"beaguLandingTitle\"><a class=\"beagu-unified-brand beagu-wordmark\" href=\"index.html\" aria-label=\"배구지수 BAEGUINDEX 홈으로 이동\"><span class=\"beagu-unified-name\">BAEGU<span class=\"beagu-unified-name-accent\">INDEX</span></span></a></h1><form class=\"beagu-home-school-search\" action=\"search.html\" method=\"get\" role=\"search\" aria-label=\"학교·지역 검색\"><label class=\"beagu-sr-only\" for=\"homeSchoolSearch\">학교 또는 지역 검색</label><div class=\"beagu-home-search-row\"><input id=\"homeSchoolSearch\" name=\"q\" type=\"search\" placeholder=\"학교 또는 지역을 검색하세요\" aria-controls=\"beaguUnifiedSuggestions\" aria-expanded=\"false\" maxlength=\"80\" autocomplete=\"off\" enterkeyhint=\"search\" required><button type=\"submit\">검색</button></div></form><div id=\"beaguUnifiedSuggestions\" aria-label=\"검색 후보\" hidden></div><div id=\"beaguUnifiedToolbar\" role=\"group\" aria-label=\"찾기 유형\"><button type=\"button\" data-discovery-mode=\"all\" aria-pressed=\"true\">전체</button><button type=\"button\" data-discovery-mode=\"school\" aria-pressed=\"false\">학교</button><button type=\"button\" data-discovery-mode=\"region\" aria-pressed=\"false\">지역</button></div></section>\n<style>#homeSchoolResults{max-width:760px;margin:12px auto;text-align:left;min-width:0}#homeSchoolCards{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}#homeSchoolPager{display:flex;align-items:center;justify-content:center;gap:12px;margin:12px 0}#homeSchoolProtected{width:100%;display:block;border:0;min-height:240px}#homeSchoolProtected[hidden],#homeSchoolPager[hidden],#homeSchoolResults[hidden]{display:none!important}#homeSchoolPager button{min-height:44px;padding:8px 16px;border:1px solid var(--landing-line);border-radius:8px;color:var(--landing-ink);background:var(--landing-surface)}.beagu-home-school-search{display:grid;gap:8px;max-width:520px;margin:16px auto 12px;text-align:left;color:var(--landing-ink)}.beagu-home-school-search label{font-size:14px;font-weight:700}.beagu-home-search-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:stretch}.beagu-home-search-row input{box-sizing:border-box;width:100%;min-width:0;min-height:48px;padding:10px 12px;border:1px solid var(--landing-line);border-radius:8px;background:var(--landing-surface);color:var(--landing-ink);font:inherit;font-size:16px}.beagu-home-search-row input::placeholder{color:var(--landing-muted);opacity:1}.beagu-home-search-row button{min-height:48px;padding:10px 18px;border:1px solid transparent;border-radius:8px;background:#1d4ed8;color:#fff;font:inherit;font-weight:700}.beagu-home-search-row :is(input,button):focus-visible{outline:3px solid currentColor;outline-offset:2px}</style>\n<div id=\"beaguUnifiedDiscovery\"><div class=\"unified-discovery-head\"><h2 id=\"beaguUnifiedHeading\">다른 학교 살펴보기</h2><details id=\"beaguUnifiedSettings\" class=\"personal-feed-settings\"><summary>추천 설정</summary><p>이 브라우저의 최근 30일 탐색 기록을 사용합니다.</p><button type=\"button\" data-unified-pause>개인화 중지</button><button type=\"button\" data-unified-clear>추천 기록 삭제</button></details></div><p class=\"unified-discovery-note\">추천은 최근 탐색 기록과 공개 자료에 기반하며, 학교·지역의 우열을 뜻하지 않습니다.</p><div id=\"beaguUnifiedSubfilters\"></div><div id=\"beaguUnifiedProtected\"></div><div id=\"beaguUnifiedCards\" class=\"region-feed-grid\" aria-label=\"학교·지역 카드\"></div><section id=\"homeSchoolResults\" aria-label=\"학교명 검색 결과\" hidden><p id=\"homeSchoolResultCount\" role=\"status\" aria-live=\"polite\"></p><div id=\"homeSchoolCards\" class=\"results\"></div><iframe id=\"homeSchoolProtected\" title=\"인증된 학교 검색 결과 및 상세보기\" referrerpolicy=\"no-referrer\" hidden></iframe><div id=\"homeSchoolPager\" class=\"pager\" hidden><button type=\"button\" id=\"homeSchoolPrev\">이전</button><span id=\"homeSchoolPage\"></span><button type=\"button\" id=\"homeSchoolNext\">다음</button></div></section><section id=\"beaguPersonalFeed\" class=\"beagu-personal-feed\" data-feed-mode=\"school\" aria-labelledby=\"beaguPersonalFeedTitle\" hidden>\n  <header class=\"personal-feed-header\"><div><h2 id=\"beaguPersonalFeedTitle\">나에게 다가오는 학교와 지역</h2><p data-feed-intro>검색하고 둘러본 곳을 바탕으로 새로운 곳을 추천해요.</p></div><details class=\"personal-feed-settings\"><summary>추천 설정</summary><p>이 브라우저의 최근 30일 탐색 기록을 사용합니다. 공용 기기에서는 개인화를 중지하거나 기록을 삭제할 수 있어요.</p><button type=\"button\" data-feed-pause>개인화 중지</button><button type=\"button\" data-feed-clear>추천 기록 삭제</button></details></header>\n  <div class=\"personal-feed-filters\" role=\"group\" aria-label=\"추천 필터\" data-feed-filters></div>\n  <div class=\"personal-feed-grid\" data-feed-grid></div><p class=\"personal-feed-status\" data-feed-status role=\"status\"></p><button type=\"button\" class=\"personal-feed-more\" data-feed-more hidden>더 많은 곳 둘러보기</button><div data-feed-sentinel aria-hidden=\"true\"></div>\n</section>\n<section id=\"beaguRegionPersonalFeed\" data-unified-home=\"1\" class=\"beagu-region-feed\" aria-labelledby=\"beaguRegionFeedTitle\" hidden>\n  <header class=\"region-feed-header\"><div><h2 id=\"beaguRegionFeedTitle\">나에게 다가오는 지역</h2><p data-region-feed-intro>검색하고 둘러본 곳을 바탕으로 새로운 지역을 추천해요.</p><p data-region-feed-disclaimer>지역 추천은 최근 탐색 기록과 공개 자료에 기반한 참고 정보이며, 지역별 교직문화의 우열을 뜻하지 않습니다.</p></div><details class=\"region-feed-settings\"><summary>추천 설정</summary><p>최근 30일의 이 브라우저 탐색 기록을 사용합니다. 공용 기기에서는 개인화를 중지하거나 기록을 삭제할 수 있어요.</p><button type=\"button\" data-region-feed-pause>개인화 중지</button><button type=\"button\" data-region-feed-clear>추천 기록 삭제</button></details></header>\n  <div class=\"region-feed-search\"><label for=\"beaguRegionQuery\">지역 검색</label><input id=\"beaguRegionQuery\" data-region-query type=\"search\" autocomplete=\"off\" placeholder=\"지역을 검색하세요\" aria-describedby=\"beaguRegionQueryExamples\"><small id=\"beaguRegionQueryExamples\">예: 강릉, 부산 동래, 강원 전체, 대한민국</small></div>\n  <div class=\"region-feed-filters\" role=\"group\" aria-label=\"지역 단위\" data-region-feed-filters></div>\n  <button class=\"region-feed-legacy\" type=\"button\" data-region-legacy>기존 지역별 학교 검색</button>\n  <div class=\"region-feed-grid\" data-region-feed-grid></div><p class=\"region-feed-status\" data-region-feed-status role=\"status\" aria-live=\"polite\"></p><button type=\"button\" class=\"region-feed-more\" data-region-feed-more hidden>더 많은 지역 둘러보기</button><div data-region-feed-sentinel aria-hidden=\"true\"></div>\n</section>\n</div>\n</main>\n",
    "\n\n    <section class=\"beagu-landing-hero\" aria-labelledby=\"beaguLandingTitle\"><h1 id=\"beaguLandingTitle\"><a class=\"beagu-unified-brand beagu-wordmark\" href=\"index.html\" aria-label=\"배구지수 BAEGUINDEX 홈으로 이동\"><span class=\"beagu-unified-name\">BAEGU<span class=\"beagu-unified-name-accent\">INDEX</span></span></a></h1><form class=\"beagu-home-school-search\" action=\"search.html\" method=\"get\" role=\"search\" aria-label=\"학교명 검색\"><label class=\"beagu-sr-only\" for=\"homeSchoolSearch\">학교명으로 검색</label><div class=\"beagu-home-search-row\"><input id=\"homeSchoolSearch\" name=\"q\" type=\"search\" placeholder=\"학교명을 입력하세요\" maxlength=\"80\" autocomplete=\"off\" enterkeyhint=\"search\" required><button type=\"submit\">검색</button></div></form><section id=\"homeSchoolResults\" aria-label=\"학교명 검색 결과\" hidden><p id=\"homeSchoolResultCount\" role=\"status\" aria-live=\"polite\"></p><div id=\"homeSchoolCards\" class=\"results\"></div><iframe id=\"homeSchoolProtected\" title=\"인증된 학교 검색 결과 및 상세보기\" referrerpolicy=\"no-referrer\" hidden></iframe><div id=\"homeSchoolPager\" class=\"pager\" hidden><button type=\"button\" id=\"homeSchoolPrev\">이전</button><span id=\"homeSchoolPage\"></span><button type=\"button\" id=\"homeSchoolNext\">다음</button></div></section></section>\n<style>#homeSchoolResults{max-width:760px;margin:12px auto;text-align:left;min-width:0}#homeSchoolCards{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}#homeSchoolPager{display:flex;align-items:center;justify-content:center;gap:12px;margin:12px 0}#homeSchoolProtected{width:100%;display:block;border:0;min-height:240px}#homeSchoolProtected[hidden],#homeSchoolPager[hidden],#homeSchoolResults[hidden]{display:none!important}#homeSchoolPager button{min-height:44px;padding:8px 16px;border:1px solid var(--landing-line);border-radius:8px;color:var(--landing-ink);background:var(--landing-surface)}.beagu-home-school-search{display:grid;gap:8px;max-width:520px;margin:16px auto 12px;text-align:left;color:var(--landing-ink)}.beagu-home-school-search label{font-size:14px;font-weight:700}.beagu-home-search-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:stretch}.beagu-home-search-row input{box-sizing:border-box;width:100%;min-width:0;min-height:48px;padding:10px 12px;border:1px solid var(--landing-line);border-radius:8px;background:var(--landing-surface);color:var(--landing-ink);font:inherit;font-size:16px}.beagu-home-search-row input::placeholder{color:var(--landing-muted);opacity:1}.beagu-home-search-row button{min-height:48px;padding:10px 18px;border:1px solid transparent;border-radius:8px;background:#1d4ed8;color:#fff;font:inherit;font-weight:700}.beagu-home-search-row :is(input,button):focus-visible{outline:3px solid currentColor;outline-offset:2px}</style>\n<section id=\"beaguPersonalFeed\" class=\"beagu-personal-feed\" data-feed-mode=\"school\" aria-labelledby=\"beaguPersonalFeedTitle\" hidden>\n  <header class=\"personal-feed-header\"><div><h2 id=\"beaguPersonalFeedTitle\">나에게 다가오는 학교</h2><p data-feed-intro>검색하고 둘러본 곳을 바탕으로 새로운 곳을 추천해요.</p></div><details class=\"personal-feed-settings\"><summary>추천 설정</summary><p>이 브라우저의 최근 30일 탐색 기록을 사용합니다. 공용 기기에서는 개인화를 중지하거나 기록을 삭제할 수 있어요.</p><button type=\"button\" data-feed-pause>개인화 중지</button><button type=\"button\" data-feed-clear>추천 기록 삭제</button></details></header>\n  <div class=\"personal-feed-filters\" role=\"group\" aria-label=\"추천 필터\" data-feed-filters></div>\n  <div class=\"personal-feed-grid\" data-feed-grid></div><p class=\"personal-feed-status\" data-feed-status role=\"status\"></p><button type=\"button\" class=\"personal-feed-more\" data-feed-more hidden>더 많은 곳 둘러보기</button><div data-feed-sentinel aria-hidden=\"true\"></div>\n</section>\n</main>\n"
  ],
  [
    "<script src=\"js/school-likes-v1.js?v=13100-theme-r1\"></script>\n<script src=\"js/school-view-counts-v1.js?v=11117-combined1\"></script>\n<script defer src=\"js/unified-discovery-v1.js?v=20261210-compact-feed1\"></script>\n<script defer src=\"js/beagu-home-school-search-v1.js?v=20261210-dev0694-r5\"></script>\n<script defer src=\"js/beagu-court-tidy-v1110.js?v=1110\"></script>\n",
    "<script src=\"js/school-likes-v1.js?v=13100-theme-r1\"></script>\n<script src=\"js/school-view-counts-v1.js?v=11117-combined1\"></script>\n<script defer src=\"js/beagu-home-school-search-v1.js?v=20261210-unified1\"></script>\n<script defer src=\"js/beagu-court-tidy-v1110.js?v=1110\"></script>\n"
  ],
  [
    "<script src=\"js/mbti-chip.js?v=13104-r3\"></script>\n<script src=\"js/mbti-registered-transport-v12307.js?v=13104-r3\"></script>\n<script defer src=\"js/personal-discovery-ui-v1.js?v=20261210-dev0694-r5\"></script>\n<script defer src=\"js/beagu-regional-stories-v2.js?v=regional-strengths-20261210-r4\"></script>\n<script defer src=\"js/beagu-region-explore-v11510.js?v=20261210-dev0694-merged1\"></script>\n<script defer src=\"js/region-strengths-177-v1.js?v=0648-strengths1\"></script>\n<script defer src=\"js/region-personal-feed-v1.js?v=20261210-dev0694-merged1\"></script>\n\n</body>\n</html>",
    "<script src=\"js/mbti-chip.js?v=13104-r3\"></script>\n<script src=\"js/mbti-registered-transport-v12307.js?v=13104-r3\"></script>\n<script defer src=\"js/personal-discovery-ui-v1.js?v=20261210-unified1\"></script>\n</body>\n</html>"
  ]
]);
function restoreUnifiedHome(h){
 // v2.02.45(2027-01-01) 명예의 전당 정리: 홈의 공유 훈장 자산 캐시 키를 이전 키로 되돌린다.
 for(const [asset,prior] of [['js/beagu-honor-core-v12310.js','20261216-discovery-plus-r1'],['js/beagu-game-medals-v12304.js','20261215-season-r1'],['js/beagu-region-honor-v1.js','20261228-v202233d'],['styles/beagu-region-honor-v1.css','20261228-v202233d']]){const key=asset+'?v=20270101-honor1"';if(h.includes(key)){assert.equal(h.split(key).length,2,'single honor1 home asset '+asset);h=h.replace(key,asset+'?v='+prior+'"');}}
 // 2026-12-31 메뉴 개편: 「지역·학교비교」 라벨과 「지역찾기」 링크를 이전 메뉴 형태로 되돌린다.
 h=h.replace('<a href="region-finder.html">지역찾기</a><a href="statistics.html">지역·학교비교</a>','<a href="statistics.html">학교비교</a>');
 // 2026-12-31 첫 방문 둘러보기: reviewed tour asset tags are stripped before historical deltas.
 h=require('./school-menu-contract.cjs').beforeMenu(h).replace('<link rel="stylesheet" href="styles/beagu-first-visit-tour-v1.css?v=20270101-tour2">','').replace('<script defer src="js/beagu-first-visit-tour-v1.js?v=20270101-tour2"></script>\n','').replace('<script defer src="js/beagu-dwell-ball-v1.js?v=20270103-dwell5"></script>\n','').replace('<script defer src="js/beagu-first-visit-tour-v1.js?v=20270101-tour2"></script>','').replace('<script defer src="js/beagu-dwell-ball-v1.js?v=20270103-dwell5"></script>','');
 // v2.02.37c 로컬 배치 40차(2026-12-30): 승진 확정 추가·피드·주제 행·회원번호 찾기 팝업 키를 20261230-v202238p로 올렸다(뒤 단계 역순 적용).
 for(const [from,to] of [
  ['js/promotion-designation-extended-v1.js?v=20261230-v202238p"','js/promotion-designation-extended-v1.js?v=20261228-v202233d"'],
  ['js/personal-discovery-ui-v1.js?v=20261230-v202238p"','js/personal-discovery-ui-v1.js?v=20261228-v202233d"'],
  ['js/beagu-home-topic-rows-v1.js?v=20261230-v202238p"','js/beagu-home-topic-rows-v1.js?v=20261229-v202234a"'],
  ['js/beagu-member-fix-popup-v1.js?v=20261230-v202238p"','js/beagu-member-fix-popup-v1.js?v=20261228-v202233b"']
 ]) if(h.includes(from))h=h.split(from).join(to);
 // 2027-01-01 3기준·8분야 표시 명칭 통일: region feed 파일 sha12 키를 되돌린다.
 {const k='js/region-personal-feed-v1.js?v=0f740b320c84"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single rename38 region feed reference');h=h.replace(k,'js/region-personal-feed-v1.js?v=11fd0fd016cf"');}}
 // v2.02.37 통합 배포: 보호(v2.02.35)와 비교 칸 확장(v2.02.33b) 병합 뒤 region feed 키(파일 sha12)를 되돌린다.
 {const k='js/region-personal-feed-v1.js?v=11fd0fd016cf"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202237 region feed reference');h=h.replace(k,'js/region-personal-feed-v1.js?v=20261228-v202233d"');}}
 // v2.02.34a 로컬 배치 37차: 주제 행 캐시 키만 되돌린다(뒤따르는 v202233d 단계가 이전 키로 다시 돌린다).
 {const k='js/beagu-home-topic-rows-v1.js?v=20261229-v202234a"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202234a topic rows reference');h=h.replace(k,'js/beagu-home-topic-rows-v1.js?v=20261228-v202233d"');}}
 // v2.02.33d 로컬 배치 35차(#125·#129·#130): 주제 행·피드·지역 피드·승진 확정 추가 키와 새 교감 스크립트를 되돌린다.
 {const s='<script defer src="js/vice-principals-2026-v1.js?v=20261228-v202233d"></script>\n';if(h.includes(s)){assert.equal(h.split(s).length,2,'single v202233d vice principals script');h=h.replace(s,'');}}
 {const k='js/promotion-designation-extended-v1.js?v=20261228-v202233d"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202233d promotion extended reference');h=h.replace(k,'js/promotion-designation-extended-v1.js?v=20261228-v202233"');}}
 {const k='js/personal-discovery-ui-v1.js?v=20261228-v202233d"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202233d personal feed reference');h=h.replace(k,'js/personal-discovery-ui-v1.js?v=20261228-v202231f"');}}
 {const k='js/beagu-home-topic-rows-v1.js?v=20261228-v202233d"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202233d topic rows reference');h=h.replace(k,'js/beagu-home-topic-rows-v1.js?v=20261228-v202231f"');}}
 {const k='js/region-personal-feed-v1.js?v=20261228-v202233d"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202233d region feed reference');h=h.replace(k,'js/region-personal-feed-v1.js?v=0f0a88b60b18"');}}
 {const k='styles/beagu-region-honor-v1.css?v=20261228-v202233d"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202233d region honor css reference');h=h.replace(k,'styles/beagu-region-honor-v1.css?v=20261215-season-r1"');}}
 {const k='js/beagu-region-honor-v1.js?v=20261228-v202233d"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202233d region honor js reference');h=h.replace(k,'js/beagu-region-honor-v1.js?v=20261215-season-r1"');}}
 {const k='js/school-likes-v1.js?v=20261228-v202233d"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202233d school likes reference');h=h.replace(k,'js/school-likes-v1.js?v=20261216-discovery-plus-r1"');}}
 {const k='js/beagu-home-school-search-v1.js?v=20261228-v202233d"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202233d home school search reference');h=h.replace(k,'js/beagu-home-school-search-v1.js?v=20261222-recent-terms-r1"');}}
 {const k='js/beagu-bolly-widget-v1.js?v=20261228-v202233d"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202233d bolly widget reference');h=h.replace(k,'js/beagu-bolly-widget-v1.js?v=20261228-v202233b"');}}
 // v2.02.33b 로컬 배치 33차: home 의 피드카드 꾸미기 스타일시트·스크립트 한 줄씩을 먼저 되돌린다(뒤 단계 역순 적용).
 {const l='<link rel="stylesheet" href="styles/beagu-feed-card-deco-v1.css?v=20261228-v202233b">\n';if(h.includes(l)){assert.equal(h.split(l).length,2,'single batch33 feed deco stylesheet');h=h.replace(l,'');}}
 {const s='<script defer src="js/beagu-feed-card-deco-v1.js?v=20261228-v202233b"></script>\n';if(h.includes(s)){assert.equal(h.split(s).length,2,'single batch33 feed deco script');h=h.replace(s,'');}}
 // v2.02.33a 로컬 배치 32차: home 회원번호 찾기 팝업 스크립트 캐시 키를 20261228-v202233b로 올렸다 — 이전 키로 되돌린다.
 {const k='js/beagu-member-fix-popup-v1.js?v=20261228-v202233b"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202233a member-fix-popup reference');h=h.replace(k,'js/beagu-member-fix-popup-v1.js?v=20261228-v202233"');}}
 // v2.02.33 핫픽스: home 회원번호 찾기 팝업 스크립트 캐시 키를 20261228-v202233으로 올렸다 — 이전 키로 되돌린다.
 {const k='js/beagu-member-fix-popup-v1.js?v=20261228-v202233"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202233 member-fix-popup reference');h=h.replace(k,'js/beagu-member-fix-popup-v1.js?v=20261228-v202232b"');}}
 // v2.02.32b 로컬 배치 31차: home 회원번호 찾기 팝업 스크립트 캐시 키를 20261228-v202232b로 올렸다 — 이전 키로 되돌린다.
 {const k='js/beagu-member-fix-popup-v1.js?v=20261228-v202232b"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202232b member-fix-popup reference');h=h.replace(k,'js/beagu-member-fix-popup-v1.js?v=20261228-v202232"');}}
 // v2.02.32 로컬 배치 30차: home 회원번호 찾기 팝업 스크립트 캐시 키만 되돌린다.
 {const k='js/beagu-member-fix-popup-v1.js?v=20261228-v202232"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202232 member-fix-popup reference');h=h.replace(k,'js/beagu-member-fix-popup-v1.js?v=20261225-v20205"');}}
 // v2.02.28l 로컬 배치 11차: 홈 정적 내비에 추가한 「📝 설문참여」 링크를 되돌린다.
 {const k='<a href="home.html" aria-current="page">🧭 둘러보기</a><a href="participate.html">📝 설문참여</a>';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202228l participate nav link');h=h.replace(k,'<a href="home.html" aria-current="page">🧭 둘러보기</a>');}}
 // v2.02.28f: 홈에 더한 정책 푸터 링크·스타일시트(제미니 QA P1 privacy·terms)를 되돌린다.
 {const k='<link rel="stylesheet" href="styles/beagu-policy-footer-v1.css">\n';if(h.includes(k)){assert.equal(h.split(k).length,2,'single policy footer stylesheet');h=h.replace(k,'');}}
 {const k='\n<footer class="beagu-policy-footer" aria-label="약관 및 정책"><nav class="beagu-policy-links" aria-label="개인정보처리방침 및 이용약관"><a href="/privacy.html">개인정보처리방침</a><span class="beagu-policy-sep" aria-hidden="true">·</span><a href="/terms.html">이용약관</a></nav></footer>';if(h.includes(k)){assert.equal(h.split(k).length,2,'single policy footer');h=h.replace(k,'');}}
 // v2.02.28m 로컬 배치 12차: 구독 로더 키를 20261227-v202228m으로 올렸다 — 이전 검토 판으로 되돌린다.
 {const k='js/beagu-school-subscription-v1.js?v=20261227-v202228m"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202228m subscription reference');h=h.replace(k,'js/beagu-school-subscription-v1.js?v=20261226-v202228i"');}}
 // v2.02.28i 로컬 배치 8차: 구독 로더 키를 20261226-v202228i로 올렸다 — 이전 검토 판으로 되돌린다.
 {const k='js/beagu-school-subscription-v1.js?v=20261226-v202228i"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202228i subscription reference');h=h.replace(k,'js/beagu-school-subscription-v1.js?v=20261224-v20159"');}}
 // v2.02.28d 로컬 배치 4차(백로그 58 「학교 찾기」 중복 카드·검색 동선): 올린 캐시 키만 되돌린다.
 // 2027-01-01 새벽 마무리: 지역 탐색 카드 제목을 「비교해 볼까요?」로 바꾸며 JS 키를 20270101-polish1로 올렸다.
 {const k='js/beagu-home-discovery-plus-v1.js?v=20270101-polish1"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single 20270101-polish1 discovery-plus reference');h=h.replace(k,'js/beagu-home-discovery-plus-v1.js?v=20261226-v202228d"');}}
 {const k='js/beagu-home-discovery-plus-v1.js?v=20261226-v202228d"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202228d discovery-plus reference');h=h.replace(k,'js/beagu-home-discovery-plus-v1.js?v=20261220-menu-copy-r1"');}}
 {const k='styles/beagu-home-discovery-plus-v1.css?v=20261226-v202228d"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202228d discovery-plus stylesheet');h=h.replace(k,'styles/beagu-home-discovery-plus-v1.css?v=20261217-response-feed-r1"');}}
 // v2.02.28 후속(지역 카드 학교당 평균 라벨): 피드 카드 스크립트·스타일 캐시 키만 되돌린다.
 {const k='js/beagu-home-feed-card-v1.js?v=20261226-v202228b"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202228b feed card reference');h=h.replace(k,'js/beagu-home-feed-card-v1.js?v=20261222-officename-r1"');}}
 {const k='styles/beagu-home-feed-card-v1.css?v=20261226-v202228b"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202228b feed card stylesheet');h=h.replace(k,'styles/beagu-home-feed-card-v1.css?v=20261217-p0quick-r1"');}}
 // v2.02.30c 로컬 배치 21차(데스크탑 주제 행 첫 그리기 지연·깜빡임 제거): 주제 행·피드 스크립트 캐시 키만 되돌린다.
 // v2.02.31f 로컬 배치 29차(승진가산점 확정 추가 자료 Lv.1): 주제 행·피드 스크립트 캐시 키와 새 스크립트 한 줄을 되돌린다.
 {const k='js/personal-discovery-ui-v1.js?v=20261228-v202231f"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202231f personal feed reference');h=h.replace(k,'js/personal-discovery-ui-v1.js?v=20261227-v202230c"');}}
 {const k='js/beagu-home-topic-rows-v1.js?v=20261228-v202231f"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202231f topic rows reference');h=h.replace(k,'js/beagu-home-topic-rows-v1.js?v=20261227-v202230c"');}}
 // v2.02.33 핫픽스: 승진가산점 확정 추가 자료 스크립트 캐시 키를 20261228-v202233으로 올렸다 — 이전 키로 되돌린 뒤, 아래 v202231f 단계가 다시 제거한다.
 {const s='<script defer src="js/promotion-designation-extended-v1.js?v=20261228-v202233"></script>\n';if(h.includes(s)){assert.equal(h.split(s).length,2,'single v202233 promotion extended script');h=h.replace(s,'<script defer src="js/promotion-designation-extended-v1.js?v=20261228-v202231f"></script>\n');}}
 {const s='<script defer src="js/promotion-designation-extended-v1.js?v=20261228-v202231f"></script>\n';if(h.includes(s)){assert.equal(h.split(s).length,2,'single v202231f promotion extended script');h=h.replace(s,'');}}
 {const k='js/personal-discovery-ui-v1.js?v=20261227-v202230c"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202230c personal feed reference');h=h.replace(k,'js/personal-discovery-ui-v1.js?v=20261227-v202230b"');}}
 {const k='js/beagu-home-topic-rows-v1.js?v=20261227-v202230c"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202230c topic rows reference');h=h.replace(k,'js/beagu-home-topic-rows-v1.js?v=20261227-v202230a"');}}
 {const k='js/region-personal-feed-v1.js?v=54eda471d176"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single protected region feed reference');h=h.replace(k,'js/region-personal-feed-v1.js?v=0f0a88b60b18"');}}
 {const k='js/region-personal-feed-v1.js?v=0f0a88b60b18"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202230c region feed reference');h=h.replace(k,'js/region-personal-feed-v1.js?v=c50e23715638"');}}
 // v2.02.30b 로컬 배치 20차(홈 추천피드 첫 카드 지연 제거): 피드 스크립트 캐시 키만 되돌린다.
 {const k='js/personal-discovery-ui-v1.js?v=20261227-v202230b"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202230b personal feed reference');h=h.replace(k,'js/personal-discovery-ui-v1.js?v=20261225-v20208"');}}
 {const k='js/region-personal-feed-v1.js?v=c50e23715638"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202230b region feed reference');h=h.replace(k,'js/region-personal-feed-v1.js?v=f88a290444d8"');}}
 // v2.02.30a 로컬 배치 19차(「배구하는 지원청」 제목·승진가산점 주제 상단고정 해제): 주제 행 캐시 키를 올렸다 — 이전 검토 판으로 되돌린다.
 {const k='js/beagu-home-topic-rows-v1.js?v=20261227-v202230a"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202230a topic rows reference');h=h.replace(k,'js/beagu-home-topic-rows-v1.js?v=20261226-v202228b"');}}
 // v2.02.28 후속(배구하는/안 하는 학교·지원청 주제피드): 이번 로컬 배치가 올린 캐시 키만 되돌린다.
 {const k='js/beagu-home-topic-rows-v1.js?v=20261226-v202228b"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202228b topic rows reference');h=h.replace(k,'js/beagu-home-topic-rows-v1.js?v=20261226-v202228"');}}
 {const k='js/region-personal-feed-v1.js?v=f88a290444d8"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202228b region feed reference');h=h.replace(k,'js/region-personal-feed-v1.js?v=20261220-median-r1"');}}
 // v2.02.28 주제피드(교사 구성 4주제·승진가산점 방문마다 랜덤 회전): 이번 배포가 올린 캐시 키만 되돌린다.
 {const k='js/beagu-home-topic-rows-v1.js?v=20261226-v202228"';if(h.includes(k)){assert.equal(h.split(k).length,2,'single v202228 topic rows reference');h=h.replace(k,'js/beagu-home-topic-rows-v1.js?v=20261225-v20208"');}}
 // v2.02.22 home noscript 안내(첫 화면·둘러보기 텍스트 추출): reviewed 삽입만 되돌린다.
 {
  const nsStart='<noscript><div style="max-width:760px;margin:0 auto;padding:16px 18px;font-family:system-ui,sans-serif;line-height:1.6;color:#173552"><h1 style="font-size:20px">둘러보기 — 전보를 앞두고 다음 학교를 찾는 곳</h1>';
  if(h.includes(nsStart)){const a=h.indexOf(nsStart),b=h.indexOf('</noscript>\n',a);assert.ok(b>a,'reviewed home noscript end');h=h.slice(0,a)+h.slice(b+'</noscript>\n'.length);}
 }
 // v2.02.08 둘러보기 검색창·주제 피드 개편: 이번 배포가 올린 캐시 키와
 // 검토된 추가(새 스타일시트·스크립트 한 줄)만 되돌린다.
 if(h.includes('20261225-v20208')){
  for(const [asset,prior] of [
   ['js/beagu-home-topic-rows-v1.js','20261224-v20202'],
   ['js/personal-discovery-ui-v1.js','20261219-topic-shelves-r1'],
   ['styles/beagu-home-navigation-v1.css','20261216-together-r2']]){
   const key=asset+'?v=20261225-v20208"';
   assert.equal(h.split(key).length,2,'single v20208 home reference '+asset);
   h=h.replace(key,asset+'?v='+prior+'"');
  }
  const v20208Css='<link rel="stylesheet" href="styles/beagu-home-feed-v20208.css?v=20261225-v20208">\n';
  assert.equal(h.split(v20208Css).length,2,'single v20208 home stylesheet');h=h.replace(v20208Css,'');
  const v20208Js='<script defer src="js/beagu-home-desc-toggle-v1.js?v=20261225-v20208"></script>\n';
  assert.equal(h.split(v20208Js).length,2,'single v20208 home script');h=h.replace(v20208Js,'');
 }
 // v2.02.02 볼리 질문 카드 인라인·주제 행: 이번 배포가 올린 캐시 키만 되돌린다.
 if(h.includes('20261224-v20202')){
  for(const [asset,prior] of [
   ['js/beagu-mixed-home-feed-v1.js','20261216-together-r2'],
   ['styles/beagu-mixed-home-feed-v1.css','20261213-r2'],
   ['js/beagu-home-topic-rows-v1.js','20261220-median-r1']]){
   const key=asset+'?v=20261224-v20202"';
   assert.equal(h.split(key).length,2,'single v20202 home reference '+asset);
   h=h.replace(key,asset+'?v='+prior+'"');
  }
 }
 // v2.02.01 홈 하단 볼리 질문 카드·스토어 진입: 정확히 reviewed 삽입만 되돌린다.
 if(h.includes('id="homeAskStore"')){
  const start='\n <div class="beagu-home-ask-store" id="homeAskStore">';
  assert.equal(h.split(start).length,2,'single home ask store block');
  const at=h.indexOf(start);
  const end=' </div>\n';
  const ei=h.indexOf(end,at);assert.ok(ei>at,'home ask store block end');
  h=h.slice(0,at)+h.slice(ei+end.length);
  const cssLink='<link rel="stylesheet" href="styles/beagu-home-ask-store-v1.css?v=20261226-v202228c">\n';
  assert.equal(h.split(cssLink).length,2,'single home ask store stylesheet');h=h.replace(cssLink,'');
 }
 // v2.01.59 member-card nav: reverse the reviewed nav link before older contracts run.
 {const link='<a href="member-card.html">회원증</a>';
  if(h.includes(link)){assert.equal(h.split(link).length,2,'single reviewed member-card nav link');h=h.replace(link,'');}}
 // v2.01.42 office-name fix: reverse only its feed-card cache revision.
 {const key='js/beagu-home-feed-card-v1.js?v=20261222-officename-r1"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single officename reference');h=h.replace(key,'js/beagu-home-feed-card-v1.js?v=20261220-quickwins-r1"');}}
 // v2.01.18 nav redesign: reverse the reviewed static nav additions (first
 // school-qa link and the index label) before older contracts run.
 {
  const chat='<a href="school-qa.html">💬 기본대화</a>';
  if(h.includes(chat)){assert.equal(h.split(chat).length,2,'single reviewed school-qa nav link');h=h.replace(chat,'');}
  // v2.02.28f: 정적 내비가 현행 구조(기본대화→index.html, 둘러보기→home.html)로 바로 서므로
  // 그 이전 형태로 되돌린다.
  const chatCurrent='<a href="index.html">💬 기본대화</a>';
  if(h.includes(chatCurrent)){assert.equal(h.split(chatCurrent).length,2,'single reviewed 기본대화 nav link');h=h.replace(chatCurrent,'');}
  const storeNav='<a href="store.html">스토어</a>';
  if(h.includes(storeNav)){assert.equal(h.split(storeNav).length,2,'single reviewed store nav link');h=h.replace(storeNav,'');}
  h=h.replace('<a href="home.html" aria-current="page">🧭 둘러보기</a>','<a href="index.html" aria-current="page">검색</a>');
  h=h.replace('<a href="index.html" aria-current="page">🧭 둘러보기</a>','<a href="index.html" aria-current="page">검색</a>');
 }
 // v2.01.06 home chat beta: reverse only its exact reviewed home insertion.
 if(h.includes('beagu-home-chat-beta')){
  const chatStart='\n    <section class="beagu-home-chat-beta" aria-labelledby="homeChatBetaTitle">';
  assert.equal(h.split(chatStart).length,2,'single home chat beta section');
  const at=h.indexOf(chatStart),chatEnd='    </section>\n';
  const chatAt=h.indexOf(chatEnd,at);
  assert.ok(chatAt>at,'home chat beta section end');
  h=h.slice(0,at)+h.slice(chatAt+chatEnd.length);
  const cssStart='    /* 홈 하단 볼리 진입 카드 */\n';
  assert.equal(h.split(cssStart).length,2,'single home chat beta style block');
  const ci=h.indexOf(cssStart),cssEnd='    .teacher-game-header { padding: 23px 22px 0; }';
  const cj=h.indexOf(cssEnd,ci);
  assert.ok(cj>ci,'home chat beta style end');
  h=h.slice(0,ci)+h.slice(cj);
 }
 // Home recent terms and suggestion submit share these two cache revisions.
 for(const [asset,prior] of [['js/unified-discovery-v1.js','20261220-searchfast-r1'],
  ['js/beagu-home-school-search-v1.js','20261220-pagekeep-r1']]){
  const key=asset+'?v=20261222-recent-terms-r1"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single recent-terms reference '+asset);h=h.replace(key,asset+'?v='+prior+'"');}
 }
 // v2.01.18 pagekeep: reverse only its home-search cache
 // revision before the v2.01.02 block below restores the earlier key.
 {const key='js/beagu-home-school-search-v1.js?v=20261220-pagekeep-r1"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single pagekeep reference');h=h.replace(key,'js/beagu-home-school-search-v1.js?v=20261220-searchfast-r1"');}}
 // v2.01.18 quickwins: reverse only its subscription cache revision and
 // region-search input hints before older contracts run.
 {const key='js/beagu-school-subscription-v1.js?v=20261220-impact-r1"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single impact reference');h=h.replace(key,'js/beagu-school-subscription-v1.js?v=20261216-subscription-signal-r1"');}}
 // v2.01.59 term/member-card revision bumped this loader to 20261224-v20159 before the chain above.
 {const key='js/beagu-school-subscription-v1.js?v=20261224-v20159"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single v20159 subscription reference');h=h.replace(key,'js/beagu-school-subscription-v1.js?v=20261220-impact-r1"');}}
 {const key='js/beagu-recent-views-ui-v1.js?v=20261224-v20159"';
  if(h.includes(key)){h=h.replace(key,'js/beagu-recent-views-ui-v1.js?v=20261220-impact-r1"');}}
 h=h.replace('<input id="beaguRegionQuery" data-region-query type="search" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" placeholder="지역을 검색하세요"','<input id="beaguRegionQuery" data-region-query type="search" autocomplete="off" placeholder="지역을 검색하세요"');
  // v2.01.02 searchfast/owner-device: reverse only its cache revisions
 // before older contracts run.
 for(const asset of ['js/unified-discovery-v1.js',
  'js/beagu-home-school-search-v1.js']){
  const key=asset+'?v=20261220-searchfast-r1"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single searchfast reference '+asset);h=h.replace(key,asset+'?v=20261220-quickwins-r1"');}
 }
 for(const [asset,prior] of [['js/school-view-counts-v1.js','20261216-discovery-plus-r1'],
  ['js/visit-stats.js','visitref20261208'],
  ['js/search-telemetry-v1.js','20261210-feed1']]){
  const key=asset+'?v=20261220-owner1"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single owner-device reference '+asset);h=h.replace(key,asset+'?v='+prior+'"');}
 }
 // v2.01.02 menu-copy: reverse only its cache revision.
 for(const [asset,rev,prior] of [['js/beagu-home-discovery-plus-v1.js','20261220-menu-copy-r1','20261220-two-cards-r1']]){
  const key=asset+'?v='+rev+'"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single menu-copy reference '+asset);h=h.replace(key,asset+'?v='+prior+'"');}
 }
 // v2.00.56 two-cards/median: reverse only its three cache revisions
 // before older contracts run.
 for(const [asset,rev,prior] of [['js/beagu-home-discovery-plus-v1.js','20261220-two-cards-r1','20261217-response-feed-r1'],
  ['js/beagu-home-topic-rows-v1.js','20261220-median-r1','20261220-region-topics2-r1'],
  ['js/region-personal-feed-v1.js','20261220-median-r1','20261220-quickwins-r1']]){
  const key=asset+'?v='+rev+'"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single two-cards/median reference '+asset);h=h.replace(key,asset+'?v='+prior+'"');}
 }
 // v2.00.55 region-topics2/quickwins: reverse only its cache revisions
 // and exact home markup insertions before older contracts run.
 for(const [asset,prior] of [['styles/region-personal-feed-v1.css','20261220-office-detail-r3'],
  ['js/school-search-card-v1.js','subscriptions-20261216-r1'],
  ['js/unified-discovery-v1.js','20261220-search-back-r1'],
  ['js/beagu-home-topic-rows-v1.js','20261220-region-topics-r1'],
  ['js/beagu-home-school-search-v1.js','20261220-search-back-r1'],
  ['js/beagu-home-feed-card-v1.js','20261220-office-detail-r3'],
  ['js/region-personal-feed-v1.js','20261220-office-detail-r3']]){
  const rev=asset.includes('topic-rows')?'20261220-region-topics2-r1':'20261220-quickwins-r1';
  const key=asset+'?v='+rev+'"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single quickwins reference '+asset);h=h.replace(key,asset+'?v='+prior+'"');}
 }
 h=h.replace('<main class="container" id="main-content" tabindex="-1">','<main class="container" id="main-content">');
 h=h.replace(' autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-describedby="homeSchoolSearchHint" required><p id="homeSchoolSearchHint" class="beagu-sr-only">학교명이나 지역명 일부를 입력하면 검색 후보가 나타납니다.</p>',' autocomplete="off" enterkeyhint="search" required>');
 h=h.replace('<p id="homeSchoolResultCount" role="status" aria-live="polite" aria-atomic="true"></p><button type="button" id="homeSchoolRetry" hidden>다시 검색</button>','<p id="homeSchoolResultCount" role="status" aria-live="polite"></p>');
 h=h.replace('<div id="homeSchoolPager" class="pager" role="navigation" aria-label="학교 검색 결과 페이지" hidden><button type="button" id="homeSchoolPrev" aria-label="이전 페이지" aria-controls="homeSchoolCards">이전</button><span id="homeSchoolPage" tabindex="-1"></span><button type="button" id="homeSchoolNext" aria-label="다음 페이지" aria-controls="homeSchoolCards">다음</button></div>','<div id="homeSchoolPager" class="pager" hidden><button type="button" id="homeSchoolPrev">이전</button><span id="homeSchoolPage"></span><button type="button" id="homeSchoolNext">다음</button></div>');
 h=h.replace('#homeSchoolResults[hidden],#homeSchoolRetry[hidden]{display:none!important}#homeSchoolRetry{margin:4px 0 12px;padding:8px 16px;border:1px solid var(--landing-line);border-radius:8px;color:var(--landing-ink);background:var(--landing-surface);font:inherit;font-weight:700;cursor:pointer}#homeSchoolRetry:focus-visible,#homeSchoolPager button:focus-visible{outline:3px solid currentColor;outline-offset:2px}#homeSchoolPager button,#homeSchoolRetry{min-height:44px;','#homeSchoolResults[hidden]{display:none!important}#homeSchoolPager button{min-height:44px;');
 // v2.00.53 search-back/region-topics: reverse only its cache revisions.
 for(const [asset,prior] of [['js/unified-discovery-v1.js','20261217-search-clean-r2'],
  ['js/beagu-home-school-search-v1.js','20261211-dev0721-r1'],
  ['js/beagu-home-topic-rows-v1.js','20261220-topic-scroll-r1']]){
  const rev=asset.includes('topic-rows')?'20261220-region-topics-r1':'20261220-search-back-r1';
  const key=asset+'?v='+rev+'"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single search-back reference '+asset);h=h.replace(key,asset+'?v='+prior+'"');}
 }
 // v2.00.52 office-detail/topic-scroll: reverse only its theme-color meta
 // and cache revisions (school-search-card keeps the subscriptions key).
 h=h.replace('  <meta name="theme-color" content="#f7f8fa">\n','');
 for(const [asset,prior] of [['styles/region-personal-feed-v1.css','20261216-together-r3'],
  ['styles/beagu-home-topic-rows-v1.css','20261216-together-r2'],
  ['js/beagu-home-topic-rows-v1.js','20261219-theme-shelves-r1'],
  ['js/beagu-home-feed-card-v1.js','20261217-tooltip-focus-r1'],
  ['js/region-personal-feed-v1.js','20261216-together-r3']]){
  const rev=asset.includes('topic-rows')?'20261220-topic-scroll-r1':'20261220-office-detail-r3';
  const key=asset+'?v='+rev+'"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single office-detail reference '+asset);h=h.replace(key,asset+'?v='+prior+'"');}
 }
 // v2.00.51 theme-shelves: reverse only its cache revision.
 h=h.replace('js/beagu-home-topic-rows-v1.js?v=20261219-theme-shelves-r1"','js/beagu-home-topic-rows-v1.js?v=20261219-topic-shelves-r1"');
 // v2.00.48 topic-shelves: reverse only its two cache revisions.
 h=h.replace('js/beagu-home-topic-rows-v1.js?v=20261219-topic-shelves-r1"','js/beagu-home-topic-rows-v1.js?v=20261217-p0quick-r2"');
 h=h.replace('js/personal-discovery-ui-v1.js?v=20261219-topic-shelves-r1"','js/personal-discovery-ui-v1.js?v=20261216-together-r1"');
 // v2.02.04 christmas brand: reverse only this release's reviewed home addition.
 h=h.replace('\n<script defer src="js/beagu-christmas-brand-v1.js?v=20261225-xmas1"></script>','');
 if(h.includes('js/beagu-participation-auth-v2.js?v=20261225-v20204"'))h=h.replace('js/beagu-participation-auth-v2.js?v=20261225-v20204"','js/beagu-participation-auth-v2.js?v=20261224-v20159"');
 // v2.02.05 bolly widget + member-fix popup: reverse only this release's reviewed home additions.
 h=h.replace(/\n<script defer src="js\/beagu-bolly-widget-v1\.js\?v=[\w-]+"><\/script>/,'');
 if(h.includes('js/beagu-guide-popup-v1.js?v=20261225-v20205"'))h=h.replace('js/beagu-guide-popup-v1.js?v=20261225-v20205"','js/beagu-guide-popup-v1.js?v=20261218-guide-popup-v47"');
 for(const exact of ['<link rel="stylesheet" href="styles/beagu-member-fix-popup-v1.css?v=20261226-v202227">\n','<dialog id="beaguMemberFixPopup" aria-labelledby="beaguMemberFixPopupTitle">\n  <p class="beagu-fix-popup-brand">BAEGU<b>INDEX</b></p>\n  <h2 id="beaguMemberFixPopupTitle">회원증이 안 보이던 문제, 회원번호가 안 보이던 문제 해결했어요</h2>\n  <ul class="beagu-fix-popup-list">\n    <li><strong>회원번호가 기억나지 않을 때</strong> — 볼리 대화창에서 「설문 후 받은 회원번호를 잊어버렸어」라고 물어보면 답변 아래에 재발급 입력란이 열려요. 학교와 대략적인 시기는 그 입력란에만 적으면 되고, 질문 기록과 따로 익명으로 접수돼요.</li>\n    <li><strong>설문할 때 받은 참여코드(적립코드)를 기억하고 있을 때</strong> — 적립코드를 등록하면 Lv.2까지 부족한 배구공을 채울 수 있어요. 만약 회원번호가 없다면 구글폼즈 설문에 응하고 받은 적립코드를 입력하면 자동으로 레벨2 회원증이 발급돼요.</li>\n  </ul>\n  <div class="beagu-fix-popup-actions">\n    <a id="beaguMemberFixPopupGo" href="member-card.html">회원증 보기</a>\n    <a id="beaguMemberFixPopupAsk" href="index.html">볼리에게 물어보기</a>\n  </div>\n  <div class="beagu-fix-popup-dismiss">\n    <button id="beaguMemberFixPopupDismissDay" type="button">오늘 하루 닫기</button>\n    <button id="beaguMemberFixPopupClose" type="button">닫기</button>\n  </div>\n</dialog>\n<script defer src="js/beagu-member-fix-popup-v1.js?v=20261225-v20205"></script>\n']){
  if(h.includes(exact)){assert.equal(h.split(exact).length,2,'single member-fix-popup home insertion');h=h.replace(exact,'');}
 }
 // v2.00.47 guide-popup: remove only its exact home insertions.
 for(const exact of ['<link rel="stylesheet" href="styles/beagu-guide-popup-v1.css?v=20261218-guide-popup-v47">\n','<dialog id="beaguGuidePopup" aria-labelledby="beaguGuidePopupTitle">\n  <p class="beagu-guide-popup-brand">BAEGU<b>INDEX</b></p>\n  <p class="beagu-guide-popup-num" id="beaguGuidePopupNum"></p>\n  <p class="beagu-guide-popup-sub" id="beaguGuidePopupSub"></p>\n  <div class="beagu-guide-popup-rule" aria-hidden="true"></div>\n  <h2 id="beaguGuidePopupTitle"></h2>\n  <p id="beaguGuidePopupBody"></p>\n  <p class="beagu-guide-popup-foot" id="beaguGuidePopupFoot"></p>\n  <div class="beagu-guide-popup-actions">\n    <a id="beaguGuidePopupGo" href="challenge.html#challengeReferralPanel">동료 선생님께 추천하기</a>\n    <div class="beagu-guide-popup-dismiss">\n      <button id="beaguGuidePopupDismissDay" type="button">오늘 하루 닫기</button>\n      <button id="beaguGuidePopupClose" type="button">닫기</button>\n    </div>\n  </div>\n</dialog>\n<script defer src="js/beagu-guide-popup-v1.js?v=20261218-guide-popup-v47"></script>\n']){
  if(h.includes(exact)){assert.equal(h.split(exact).length,2,'single guide-popup home insertion');h=h.replace(exact,'');}
 }
 // v2.00.41 tooltip-focus: reverse only its cache revision.
 h=h.replace('js/beagu-home-feed-card-v1.js?v=20261217-tooltip-focus-r1"','js/beagu-home-feed-card-v1.js?v=20261215-uniform-r1"');
 // v2.00.41 response-feed: reverse only its two cache revisions.
 h=h.replace('js/beagu-home-discovery-plus-v1.js?v=20261217-response-feed-r1"','js/beagu-home-discovery-plus-v1.js?v=20261217-report-mix-r1"');
 h=h.replace('styles/beagu-home-discovery-plus-v1.css?v=20261217-response-feed-r1"','styles/beagu-home-discovery-plus-v1.css?v=20261217-p0quick-r2"');
 // v2.00.39 guide: reverse only its cache revision and guide nav link.
 h=h.replace('js/beagu-home-discovery-plus-v1.js?v=20261217-report-mix-r1"','js/beagu-home-discovery-plus-v1.js?v=20261217-guide-r1"');
    h=h.replace('js/beagu-home-discovery-plus-v1.js?v=20261217-guide-r1"','js/beagu-home-discovery-plus-v1.js?v=20261217-p0quick-r2"');
 h=h.replace('<a href="guide.html">가이드</a>','');
 // v2.00.38 p0-quick: reverse only its three cache revisions.
 for(const [asset,prior] of [['styles/beagu-home-discovery-plus-v1.css','20261217-search-clean-r2'],
  ['js/beagu-home-discovery-plus-v1.js','20261216-feed-mix-r1'],
  ['js/beagu-home-topic-rows-v1.js','20261216-subscription-signal-r1']]){
  const key=asset+'?v=20261217-p0quick-r2"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single p0-quick reference '+asset);h=h.replace(key,asset+'?v='+prior+'"');}
 }
 // v2.00.37 search-clean: reverse only its two cache revisions.
 for(const [asset,prior] of [['styles/unified-discovery-v1.css','20261215-season-r1'],['js/unified-discovery-v1.js','20261216-home-fixes-r1']]){
  const key=asset+'?v=20261217-search-clean-r2"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single search-clean reference '+asset);h=h.replace(key,asset+'?v='+prior+'"');}
 }
 // v2.00.35 feed-mix: reverse only its two cache revisions.
 for(const [asset,rev] of [['styles/beagu-home-discovery-plus-v1.css','20261217-search-clean-r2'],['js/beagu-home-discovery-plus-v1.js','20261216-feed-mix-r1']]){
  const key=asset+'?v='+rev+'"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single feed-mix reference '+asset);h=h.replace(key,asset+'?v=20261216-discovery-plus-r1"');}
 }
 // v2.00.34 subscription-signal: reverse only its two cache revisions.
 for(const [asset,prior] of [['js/beagu-school-subscription-v1.js','20261216-home-fixes-r1'],
  ['js/beagu-home-topic-rows-v1.js','20261216-discovery-plus-r1']]){
  const key=asset+'?v=20261216-subscription-signal-r1"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single subscription-signal reference '+asset);h=h.replace(key,asset+'?v='+prior+'"');}
 }
 // v2.00.34 discovery-plus: remove only its two new home assets and reverse
 // the cache revisions of the four modules it touched.
 if(h.includes('beagu-home-discovery-plus-v1')){
  for(const tag of ['<link rel="stylesheet" href="styles/beagu-home-discovery-plus-v1.css?v=20261216-discovery-plus-r1">',
   '<script defer src="js/beagu-home-discovery-plus-v1.js?v=20261216-discovery-plus-r1"></script>']){
   assert.equal(h.split('\n'+tag).length,2,'one exact discovery-plus home asset');
   h=h.replace('\n'+tag,'');
  }
  assert.ok(!h.includes('beagu-home-discovery-plus-v1'),'no unreviewed discovery-plus home asset');
  for(const [asset,prior] of [['js/beagu-honor-core-v12310.js','20261216-home-fixes-r1'],
   ['js/school-likes-v1.js','20261215-season-r1'],['js/school-view-counts-v1.js','11117-combined1'],
   ['js/beagu-home-topic-rows-v1.js','20261216-home-fixes-r1']]){
   const key=asset+'?v=20261216-discovery-plus-r1"';
   assert.equal(h.split(key).length,2,'exact discovery-plus revision: '+asset);
   h=h.replace(key,asset+'?v='+prior+'"');
  }
 }
 // Restore only this release's reviewed, versioned home asset URLs.
 // v2.00.33 home-fixes cache revisions reverse to the prior reviewed keys first.
 for(const [asset,prior] of [['js/beagu-honor-core-v12310.js','20261215-season-r1'],['js/beagu-school-subscription-v1.js','subscriptions-20261216-r1'],['js/unified-discovery-v1.js','20261215-season-r1'],['js/beagu-home-topic-rows-v1.js','20261216-together-r2']]){
  const key=asset+'?v=20261216-home-fixes-r1"';
  if(h.includes(key)){assert.equal(h.split(key).length,2,'single home-fixes reference '+asset);h=h.replace(key,asset+'?v='+prior+'"');}
 }
 if(h.includes('js/unified-discovery-v1.js?v=20261215-season-r1"')){
  for(const [asset,prior] of [
   ['js/beagu-first-participation-v1.js','20261215-uniform-r1'],
   ['js/beagu-game-medal-placement-v12304.js','12312-r6-trophy-cta2'],
   ['js/beagu-game-medals-v12304.js','12311-prep2'],
   ['js/beagu-honor-core-v12310.js','12603-r3'],
   ['js/beagu-honor-ui-v12311.js','20261215-uniform-r1'],
   ['js/beagu-region-honor-v1.js','20261215-uniform-r1'],
   ['styles/beagu-first-participation-v1.css','20261215-uniform-r1'],
   ['styles/beagu-region-honor-v1.css','20261215-uniform-r1'],
   ['styles/beagu-home-topic-rows-v1.css','20261215-discovery-r5'],
   ['styles/beagu-quiet-home-v1.css','20261214-topic-rows-r1'],
   ['styles/beagu-transfer-court-v11405.css','11405'],
   ['styles/beagu-communication-court-v11406.css','11406'],
   ['styles/school-likes-v1.css','13100-theme-r1'],
   ['js/school-likes-v1.js','13100-theme-r1'],
   ['styles/beagu-intuitive-court-v11509.css','11509'],
   ['styles/beagu-wordmark-v11509.css','11509'],
   ['styles/beagu-polished-court-v11513.css','11513'],
   ['styles/beagu-honor-v12311.css','20261210-sprout'],
   ['styles/school-glory-v1.css','11210-open-court'],
   ['js/beagu-home-topic-rows-v1.js','20261215-discovery-r5'],
   ['js/personal-discovery-ui-v1.js','20261215-uniform-r1'],
   ['js/region-personal-feed-v1.js','20261215-uniform-r1'],
   ['js/school-search-card-v1.js','20261215-uniform-r1'],
   ['js/unified-discovery-v1.js','20261215-uniform-r1'],
   ['styles/region-personal-feed-v1.css','20261215-national-sort1'],
   ['styles/unified-discovery-v1.css','20261214-recommendation-refresh-r1']
  ]){
   const current=asset+'?v='+(asset==='styles/beagu-wordmark-v11509.css'?'20261216-together-r5':asset.includes('region-personal-feed-v1')?'20261216-together-r3':asset.includes('beagu-home-topic-rows-v1')?'20261216-together-r2':['js/school-search-card-v1.js','js/beagu-game-medal-placement-v12304.js'].includes(asset)?'20261216-together-r4':asset==='js/personal-discovery-ui-v1.js'?'20261216-together-r1':'20261215-season-r1')+'"';
   assert.equal(h.split(current).length,2,'single new season reference '+asset);
   h=h.replace(current,asset+'?v='+prior+'"');
  }
 }
 // Each uniform-card asset is linked once. Preserve the prior versioned
 // markup checks, including attribute order, script type and placement.
 if(h.includes('js/school-search-card-v1.js?v=20261215-uniform-r1"')){
  for(const [asset,previous] of [
   ['js/beagu-detail-rails-v1.js','20261211-dev0721-r1'],
   ['styles/beagu-region-honor-v1.css','dev0799-r2'],
   ['styles/beagu-first-participation-v1.css','20261215-first2'],
   ['js/beagu-first-participation-v1.js','20261215-first1'],
   ['js/school-search-card-v1.js','20261215-first1'],
   ['js/unified-discovery-v1.js','20261215-discovery-r5'],
   ['js/beagu-home-feed-card-v1.js','20261215-compact-feed-r3'],
   ['js/personal-discovery-ui-v1.js','20261215-discovery-r5'],
   ['js/beagu-region-honor-v1.js','dev0799-r2'],
   ['js/region-personal-feed-v1.js','20261215-discovery-r5']
  ]){
   const ref=asset+'?v=20261215-uniform-r1"';
   assert.equal(h.split(ref).length,2,'single versioned asset '+asset);
   h=h.replace(ref,asset+'?v='+previous+'"');
  }
 }
 h=require('./home-navigation-contract.cjs')(h);
 // Retain the national-sort stylesheet revision in the combined home candidate.
 const nationalStyle='styles/region-personal-feed-v1.css?v=20261215-national-sort1"';
 if(h.includes(nationalStyle)){
  assert.equal(h.split(nationalStyle).length,2,'one national-sort region stylesheet');
  h=h.replace(nationalStyle,'styles/region-personal-feed-v1.css?v=20261214-detail-bottom-r1"');
 }
 // Reverse only the reviewed discovery-label cache update before older gates.
 const mixedDiscoveryKey='js/beagu-mixed-home-feed-v1.js?v=20261215-discovery-r4"';
 if(h.includes(mixedDiscoveryKey)){
  assert.equal(h.split(mixedDiscoveryKey).length,2,'one mixed home discovery loader');
  h=h.replace(mixedDiscoveryKey,'js/beagu-mixed-home-feed-v1.js?v=20261214-topic-rows-r1"');
 }
 // Normalize the exact reviewed home-only navigation attributes.
 for(const [next,prior] of [['id="beaguUnifiedToolbar" data-home-filter-rail="mode"','id="beaguUnifiedToolbar" data-detail-rail="feed"'],['data-feed-filters data-home-filter-rail="topics"','data-feed-filters data-detail-rail="feed"']]){
  if(h.includes(next)){assert.equal(h.split(next).length,2,'one home navigation rail');h=h.replace(next,prior);}
 }
 // Compact cards apply only to the home feed. Reverse these exact new loaders,
 // producer revisions and history entry before the existing search/card gates.
 if(h.includes('20261215-compact-feed-r1')||h.includes('id="beaguHomeHistoryLink"')){
  for(const [asset,tag] of [
   ['styles/beagu-home-feed-card-v1.css','<link rel="stylesheet" href="styles/beagu-home-feed-card-v1.css?v=20261215-compact-feed-r3">'],
   ['js/home-feed-percentile-mean-v1.js','<script defer src="js/home-feed-percentile-mean-v1.js?v=20261215-compact-feed-r1"></script>'],
   ['js/beagu-home-feed-card-v1.js','<script defer src="js/beagu-home-feed-card-v1.js?v=20261215-compact-feed-r3"></script>']
  ]){
   assert.equal(h.split(asset+'?').length,2,'one compact home feed loader: '+asset);
   assert.equal(h.split('\n'+tag).length,2,'exact compact home feed loader: '+asset);
   h=h.replace('\n'+tag,'');
  }
  for(const asset of ['js/personal-discovery-ui-v1.js','js/region-personal-feed-v1.js']){
   assert.equal(h.split(asset+'?').length,2,'one compact home feed producer: '+asset);
   const key=asset+'?v=20261215-compact-feed-'+(asset==='js/personal-discovery-ui-v1.js'?'r4':'r2')+'"';
   assert.equal(h.split(key).length,2,'exact compact home feed producer revision: '+asset);
   h=h.replace(key,asset+'?v=20261214-recommendation-refresh-r1"');
  }
  for(const [next,prior] of [
   ['<a id="beaguHomeHistoryLink" class="unified-home-history" href="recent-schools.html" data-beagu-member-only>나의 기록</a>','']
  ]){
   assert.equal(h.split(next).length,2,'exact compact home history integration');
   h=h.replace(next,prior);
  }
  assert.doesNotMatch(h,/beagu-home-feed-card-v1|home-feed-percentile-mean-v1|beaguHomeHistoryLink|unified-home-history|20261215-compact-feed-r1/,'no unreviewed compact home feed or history markup');
 }
 // Reverse only the reviewed home recommendation refresh controls and their
 // cache keys. Every earlier preservation assertion still receives the exact
 // pre-feature markup; missing or duplicate controls/revisions remain errors.
 if(h.includes('id="beaguUnifiedRefresh"')||h.includes('20261214-recommendation-refresh-r1')){
  for(const [asset,prior] of [
   ['styles/unified-discovery-v1.css','20261214-topic-rows-r1'],
   ['styles/beagu-home-topic-rows-v1.css','20261214-topic-rows-r1'],
   ['js/unified-discovery-v1.js','20261214-topic-rows-r1'],
   ['js/personal-discovery-ui-v1.js','20261214-topic-rows-r1'],
   ['js/region-personal-feed-v1.js','20261214-detail-bottom-r1']
  ]){
   assert.equal(h.split(asset+'?').length,2,'one recommendation refresh loader: '+asset);
   const key=asset+'?v=20261214-recommendation-refresh-r1"';
   assert.equal(h.split(key).length,2,'exact recommendation refresh revision: '+asset);
   h=h.replace(key,asset+'?v='+prior+'"');
  }
  const heading='<h2 id="beaguUnifiedHeading">다른 학교 살펴보기</h2>';
  const controls='<div class="unified-discovery-title">'+heading+'<button id="beaguUnifiedRefresh" class="unified-recommendations-refresh" type="button" aria-label="학교·지역 추천 새로고침" title="학교·지역 추천 새로고침" aria-controls="beaguUnifiedCards" aria-disabled="true"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="m16.5 7.5-3 6-6 3 3-6Z"/><path d="m16.5 7.5-3 6-3-3Z" fill="currentColor" stroke="none"/></svg></button></div>';
  const status='<p id="beaguUnifiedRefreshStatus" class="unified-refresh-status" role="status" aria-live="polite" aria-atomic="true"></p>';
  for(const [next,prior] of [[controls,heading],[status,'']]){
   assert.equal(h.split(next).length,2,'exact recommendation refresh markup');
   h=h.replace(next,prior);
  }
  assert.doesNotMatch(h,/beaguUnifiedRefresh|unified-discovery-title|20261214-recommendation-refresh-r1/,'no unreviewed refresh control or revision');
 }
 // First-participation honors add only these two home assets and one shared-card
 // cache revision. Undo the exact reviewed tags; reject duplicates and other keys.
 if(h.includes('beagu-first-participation-v1')){
  for(const tag of ['<link rel="stylesheet" href="styles/beagu-first-participation-v1.css?v=20261215-first2">\n','<script src="js/beagu-first-participation-v1.js?v=20261215-first1"></script>\n']){
   assert.equal(h.split(tag).length,2,'one exact first-participation home asset');
   h=h.replace(tag,'');
  }
  assert.ok(!h.includes('beagu-first-participation-v1'),'no unreviewed first-participation home asset');
  const asset='js/school-search-card-v1.js',key=asset+'?v=20261215-first1"';
  assert.equal(h.split(asset+'?').length,2,'one shared school-card reference');
  assert.equal(h.split(key).length,2,'exact first-participation school-card revision');
  h=h.replace(key,asset+'?v=20261212-dev0775-r3"');
 }
 // The detail-bottom change only revises these two shared region loaders on
 // the home page. Reverse their exact reviewed keys before the earlier full
 // HTML preservation comparison; duplicates and unknown revisions still fail.
 if(h.includes('id="beaguUnifiedDiscovery"')&&h.includes('20261214-detail-bottom-r1')){
  for(const [asset,prior] of [['styles/region-personal-feed-v1.css','20261212-dev0760-r1'],['js/region-personal-feed-v1.js','20261214-topic-rows-r1']]){
   assert.equal(h.split(asset+'?').length,2,'one shared region loader: '+asset);
   const key=asset+'?v=20261214-detail-bottom-r1"';
   assert.equal(h.split(key).length,2,'exact detail-bottom region revision: '+asset);
   h=h.replace(key,asset+'?v='+prior+'"');
  }
 }
 // Undo only the exact desktop topic assets/cache revisions before checking
 // all existing integrated HTML and permission-preservation contracts.
 if(h.includes('beagu-home-topic-rows-v1')){
  for(const tag of ['<link rel="stylesheet" href="styles/beagu-home-topic-rows-v1.css?v=20261214-topic-rows-r1">','<script defer src="js/beagu-home-topic-rows-v1.js?v=20261214-topic-rows-r1"></script>']){
   assert.equal(h.split('\n'+tag).length,2,'one exact desktop topic asset');
   h=h.replace('\n'+tag,'');
  }
  assert.ok(!h.includes('beagu-home-topic-rows-v1'),'no unreviewed desktop topic asset');
  for(const [asset,prior] of [
   ['styles/unified-discovery-v1.css','20261214-home-grid-r2'],
   ['styles/beagu-quiet-home-v1.css','20261214-feed-first-r3'],
   ['js/unified-discovery-v1.js','20261214-home-integration-r1'],
   ['js/beagu-mixed-home-feed-v1.js','20261213-r2'],
   ['js/personal-discovery-ui-v1.js','20261211-dev0731-r1'],
   ['js/region-personal-feed-v1.js','20261214-home-integration-r1']
  ]){
   const key=asset+'?v=20261214-topic-rows-r1"';
   assert.equal(h.split(key).length,2,'exact desktop topic revision: '+asset);
   h=h.replace(key,asset+'?v='+prior+'"');
  }
 }
 // Mixed home feed: undo only the exact two reviewed presentation references.
 // Missing, duplicated or changed asset keys must still fail the preservation contract.
 if(h.includes('beagu-mixed-home-feed-v1')){
  for(const tag of ['<link rel="stylesheet" href="styles/beagu-mixed-home-feed-v1.css?v=20261213-r2">','<script defer src="js/beagu-mixed-home-feed-v1.js?v=20261213-r2"></script>']){
   assert.equal(h.split('\n'+tag).length,2,'one exact mixed home feed asset');
   h=h.replace('\n'+tag,'');
  }
  assert.ok(!h.includes('beagu-mixed-home-feed-v1'),'no unreviewed mixed feed asset');
 }
 // Keep the storage module and settings link. The visible history list lives on its own page.
 assert.doesNotMatch(h,/beaguRecentViews|기록 전체 보기|beagu-recent-views-ui-v1|beagu-recent-views-v1\.css/);
 for(const tag of ['<a href="recent-schools.html">나의 기록 관리</a>','<script src="js/beagu-recent-views-v1.js?v=20261213-r2"></script>\n']){
  assert.equal(h.split(tag).length,2,'single history integration');
  h=h.replace(tag,'');
 }
 // With no JS, the ordinary search field has no interactive popup.
 if(h.includes('20261214-home-grid-r2')){
  const field='id="homeSchoolSearch" name="q" type="search" placeholder="학교 또는 지역을 검색하세요"';
  assert.equal(h.split(field+' maxlength="80"').length,2,'one native search fallback');
  h=h.replace(field,field+' aria-controls="beaguUnifiedSuggestions" aria-expanded="false"');
 }
 // All three shared scripts have production and development changes at this revision.
 // Restore their exact historical versions before removing their earlier deltas.
 if(h.includes('20261214-home-integration-r1')){
  const keys=[
   ['styles/beagu-card-edge-v1.css','20261216-together-r3','20261211-dev0721-edge1'],
   ['js/school-search-card-v1.js','20261212-dev0775-r3','20261211-dev0721-r1'],
   ['styles/unified-discovery-v1.css','20261214-home-grid-r2','20261211-dev0731-r1'],
   ['js/public-school-basics-2026-v1.js','20261214-home-integration-r1','20261211-dev0721-r1-deciles20261211'],
   ['js/unified-discovery-v1.js','20261214-home-integration-r1','dev0799-r2'],
   ['js/region-personal-feed-v1.js','20261214-home-integration-r1','dev0799-r2']
  ];
  for(const [asset,revision,prior] of keys){
   assert.equal(h.split(asset+'?').length,2,'one asset reference: '+asset);
   const key=asset+'?v='+revision+'"';
   assert.equal(h.split(key).length,2,'exact integrated home revision: '+asset);
   h=h.replace(key,asset+'?v='+prior+'"');
  }
 }
 h=require('./pocket-court-contract.cjs').stripPocketAssets(h);
 if(!h.includes('id="beaguUnifiedDiscovery"'))return h;
 // DEV-0799 exact cache-only inverse, before the DEV-0777 contract.
 if(h.includes('dev0799-r2'))for(const [asset,prior] of [['styles/beagu-region-honor-v1.css','dev0777-r3'],['js/beagu-region-honor-v1.js','dev0777-r3'],['js/region-personal-feed-v1.js','dev0777-r3'],['js/unified-discovery-v1.js','20261211-dev0721-suggest1']]){
  const key=asset+'?v=dev0799-r2';assert.equal(h.split(key).length,2,'exact DEV-0799 home cache key');h=h.replace(key,asset+'?v='+prior);
 }
 if(h.includes('dev0777-r3')){
  for(const asset of ['<link rel="stylesheet" href="styles/beagu-region-honor-v1.css?v=dev0777-r3">\n','<script defer src="js/beagu-region-honor-v1.js?v=dev0777-r3"></script>\n']){
   assert.equal(h.split(asset).length,2,'exact region honor loader');h=h.replace(asset,'');
  }
  const key='js/region-personal-feed-v1.js?v=dev0777-r3';assert.equal(h.split(key).length,2,'exact region honor feed cache');h=h.replace(key,'js/region-personal-feed-v1.js?v=20261212-dev0760-r1');
 }
 if(h.includes('20261212-dev0760-r1'))for(const [asset,prior] of [['styles/region-personal-feed-v1.css','20261210-dev0694-merged1'],['js/region-personal-feed-v1.js','20261211-dev0721-r1']]){const key=asset+'?v=20261212-dev0760-r1';assert.equal(h.split(key).length,2,'exact region engagement cache delta');h=h.replace(key,asset+'?v='+prior);}
 // DEV-0721 changes only these reviewed home asset cache keys. Restore the exact prior versions.
 // DEV-0731: restore only the two revised Lv.2 card asset keys for prior HTML contracts.
 if(h.includes('20261211-dev0731-r1'))for(const [asset,prior] of [["styles/unified-discovery-v1.css","20261211-dev0721-suggest1"],["js/personal-discovery-ui-v1.js","20261211-dev0721-r1"]]){const key=asset+'?v=20261211-dev0731-r1';assert.equal(h.split(key).length,2);h=h.replace(key,asset+'?v='+prior);}
 // Restore only the two exact revised suggestion asset keys before the older contracts.
 if(h.includes('20261211-dev0721-suggest1'))for(const [asset,prior] of [['styles/unified-discovery-v1.css','20261211-dev0721-r1'],['js/unified-discovery-v1.js','20261211-rotary1']]){const key=asset+'?v=20261211-dev0721-suggest1';assert.equal(h.split(key).length,2);h=h.replace(key,asset+'?v='+prior);}
 const neatDeltas=[["styles/unified-discovery-v1.css","20261211-rotary1"],["js/school-search-card-v1.js","20261210-feed6"],["js/public-school-basics-2026-v1.js","13401-readable"],["js/beagu-detail-rails-v1.js","20261211-rotary1"],["js/beagu-home-school-search-v1.js","20261210-dev0694-r5"],["js/personal-discovery-ui-v1.js","20261211-rotary1"],["js/region-personal-feed-v1.js","20261210-dev0694-merged1"]];
 if(h.includes('20261211-dev0721-r1'))for(const [asset,previous] of neatDeltas){const next=asset+'?v=20261211-dev0721-r1';assert.equal(h.split(next).length,2,'reviewed neat card asset occurs exactly once');h=h.replace(next,asset+'?v='+previous);}
 const rotaryDeltas=[
  [
    "id=\"beaguUnifiedToolbar\" data-detail-rail=\"feed\" role=\"group\"",
    "id=\"beaguUnifiedToolbar\" role=\"group\""
  ],
  [
    "data-feed-mode=\"school\" data-feed-hide-name=\"true\" aria-labelledby=\"beaguPersonalFeedTitle\"",
    "data-feed-mode=\"school\" aria-labelledby=\"beaguPersonalFeedTitle\""
  ],
  [
    "aria-label=\"추천 필터\" data-feed-filters data-detail-rail=\"feed\"",
    "aria-label=\"추천 필터\" data-feed-filters"
  ],
  [
    "styles/unified-discovery-v1.css?v=20261211-rotary1",
    "styles/unified-discovery-v1.css?v=20261210-compact-feed1"
  ],
  [
    "<script defer src=\"js/beagu-detail-rails-v1.js?v=20261211-rotary1\"></script>\n<script defer src=\"js/unified-discovery-v1.js?v=20261211-rotary1\"></script>",
    "<script defer src=\"js/unified-discovery-v1.js?v=20261210-compact-feed1\"></script>"
  ],
  [
    "js/personal-discovery-ui-v1.js?v=20261211-rotary1",
    "js/personal-discovery-ui-v1.js?v=20261210-dev0694-r5"
  ]
];
 if(rotaryDeltas.some(([next])=>h.includes(next)))for(const [next,previous] of rotaryDeltas){assert.equal(h.split(next).length,2,'reviewed rotary home delta occurs exactly once');h=h.replace(next,()=>previous);}
 for(const [after,before] of DELTAS){
  assert.equal(h.split(after).length,2,'reviewed unified discovery change occurs exactly once');
  h=h.replace(after,before);
 }
 return h;
}
function checkHome(h){
 for(const id of ['homeSchoolSearch','homeSchoolProtected','beaguUnifiedDiscovery','beaguUnifiedCards','beaguUnifiedToolbar','beaguUnifiedHeading','beaguPersonalFeed','beaguRegionPersonalFeed','beaguRegionQuery']){
  assert.equal(h.split('id="'+id+'"').length,2,'unified home single '+id);
 }
 assert.match(h,/id="beaguRegionPersonalFeed" data-unified-home="1"/);
 assert.match(h,/학교 또는 지역을 검색하세요/);
 assert.match(h,/<h2 id="beaguUnifiedHeading">다른 학교 살펴보기<\/h2>/);
 assert.match(h,/학교·지역의 우열을 뜻하지 않습니다\./);
 for(const scope of ['all','school','region'])assert.equal(h.split('data-discovery-mode="'+scope+'"').length,2);
 const frames=[...h.matchAll(/<iframe\b[^>]*>/g)].map(x=>x[0]);
 assert.equal(frames.length,1);assert.match(frames[0],/id="homeSchoolProtected"/);assert.match(frames[0],/referrerpolicy="no-referrer"/);assert.doesNotMatch(frames[0],/\bsrc=/);
 const order=['unified-discovery-v1','beagu-home-school-search-v1','personal-discovery-ui-v1','region-personal-feed-v1'].map(n=>h.indexOf('js/'+n+'.js?v='));
 assert.ok(order.every((n,i)=>n>=0&&(!i||n>order[i-1])),'shared lane initializes before producers');
}
function checkSources(){
 require('../region-engagement-v1.cjs');
 const read=p=>fs.readFileSync(path.join(__dirname,'../../',p),'utf8');
 const u=require('../../js/unified-discovery-v1.js'),r=require('../../js/region-personal-feed-v1.js');
 const css=read('styles/unified-discovery-v1.css'),region=read('styles/region-personal-feed-v1.css');
 assert.match(css,/data-unified-source=school[^\n]*border[^\n]*#6798df/);
 for(const [kind,color] of [['office','#43a477'],['province','#d26469'],['national','#9364d7']]){
  assert.ok(new RegExp('\\[data-region-scope='+kind+'\\][^\\n]*border[^\\n]*'+color).test(css),'unified '+kind+' border');
  assert.ok(new RegExp('\\[data-region-scope='+kind+'\\][^\\n]*border[^\\n]*'+color).test(region),'regional detail '+kind+' border');
 }
 const suggestJs=read('js/unified-discovery-v1.js');assert.match(suggestJs,/form\.append\(suggest\)/);assert.match(suggestJs,/unified-suggestion-name/);assert.match(suggestJs,/unified-suggestion-type/);assert.match(css,/#beaguUnifiedSuggestions\{\s*position:absolute;top:calc\(100% \+ 6px\);left:0;right:0/);
 assert.match(css,/beagu-home-school-search:has\(#beaguUnifiedSuggestions:not\(\[hidden\]\)\)\{z-index:30\}/,'suggestions above mode toolbar');assert.match(css,/data-beagu-search-focus="1"[^}]*#beaguUnifiedToolbar/,'clean search hides toolbar');assert.match(suggestJs,/setSearchFocus\(true\)/);assert.doesNotMatch(suggestJs,/SpeechRecognition/,'no voice search in this candidate');
 const edge=read('styles/beagu-card-edge-v1.css');
 assert.match(edge,/border-left:6px solid var\(--beagu-card-edge,#6798df\)!important/);
 for(const [scope,color] of [['office','#43a477'],['province','#d26469'],['national','#9364d7']])assert.ok(new RegExp('data-region-scope='+scope+'[^}]*--beagu-card-edge:'+color).test(edge),'edge color '+scope);
 assert.match(edge,/#reportSchoolBasics\.school-hero/);
 for(const page of ['home.html','search.html','search-lv1.html','school-report.html']){
  const html=read(page),refs=[...html.matchAll(/<link rel="stylesheet" href="styles\/beagu-card-edge-v1\.css\?v=([^"]+)">/g)];
  assert.equal(refs.length,1,'one edge stylesheet on '+page);
  assert.equal(refs[0][1],'20261216-together-r3','exact card stylesheet revision on '+page);
 }
 const school=read('js/school-search-card-v1.js'),feed=read('js/personal-discovery-ui-v1.js'),regionJs=read('js/region-personal-feed-v1.js'),basics=read('js/public-school-basics-2026-v1.js'),rails=read('js/beagu-detail-rails-v1.js');
 assert.match(school,/행정동 공시가격/);assert.match(school,/compactFacts\?'학교 MBTI'/);assert.match(feed,/price\.after\(slot\)/);assert.match(basics,/price\.after\(compactSlot\)/);assert.match(regionJs,/a\.append\(facts\);appendRegionNotes\(a,r,interactive\)/);
 assert.match(regionJs,/details\.append\(.*score\(r,compact\.card\)\);\s*appendRegionNotes\(details,r,true\)/);
 assert.match(rails,/desktopSchoolTags/);assert.match(css,/align-items:stretch!important/);
 assert.match(feed,/lv===2\?\{housingSchoolIds:ids,includeSeptemberParticipation2023:true\}:\{\}/);assert.match(feed,/function paintReferenceFacts/);assert.match(css,/\.glory-mbti-slot\{order:6!important\}/);
 assert.deepEqual(r.cardContent('province'),{slogan:true,analysis:true});
 assert.deepEqual(r.cardContent('office'),{slogan:false,analysis:true});
 assert.deepEqual(r.cardContent('national'),{slogan:false,analysis:false});
 assert.equal(u.policy('all','강원').schoolSearch,false);
 assert.equal(u.policy('school','강원').schoolSearch,true);
 assert.equal(u.policy('all','전국').schoolSearch,false);
 for(const alias of ['전국','전국 평균','대한민국','대한민국 평균']){
  const national=u.candidatesFromDirectory(new Map(),alias,'all')[0];
  assert.equal(national.scope,'national');
  assert.equal(national.label,'대한민국');
  assert.equal(national.value,'대한민국');
  assert.equal(u.policy('all',alias).schoolSearch,false);
 }
 const rows=[...Array.from({length:10},(_,i)=>({kind:'office',id:'o'+i,region:'강원',office:'강원특별자치도강릉교육지원청',name:'강원 강릉'})),{kind:'province',id:'p',region:'강원',office:'',name:'강원 전체'},{kind:'national',id:'national',region:'전국',office:'',name:'대한민국'}];
 const first=r.homeMatches(rows,'office','','all').slice(0,12);
 assert.equal(new Set(first.map(x=>x.kind)).size,3);
 assert.equal(first.filter(x=>x.kind==='national').length,1);
 assert.deepEqual(r.homeMatches(rows,'office','강원','all').map(x=>x.id),['p']);
 for(const alias of ['전국','전국 평균','대한민국','대한민국 평균'])assert.deepEqual(r.homeMatches(rows,'office',alias,'all').map(x=>x.id),['national']);
 assert.deepEqual(r.homeMatches(rows,'office','','region'),r.homeMatches(rows,'office','','all'),'region home includes offices, provinces and the national reference without another filter');
 assert.ok(r.filtered(rows,'office','').every(x=>x.kind==='office'),'dedicated region search keeps its scope filter');
}
module.exports={restoreUnifiedHome,checkHome,checkSources};
