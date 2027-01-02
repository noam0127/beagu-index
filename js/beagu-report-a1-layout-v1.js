/* beagu-report-a1-layout-v1.js — school-report.html A안 1단계 (2027-01-01 #69961·#69998)
 *   + A안 후속 reporta2 (#70128·#70143·#70154·#70185)
 *   + 3기준 공개 report3c1 (2027-01-01 저녁 승인 · 「상세조회에서도」): 전국 평균선·범례에 기준·분야별
 *     유효 학교 수 n 병기 · 2026 3기준 전국·시도 공개 표(접힘, Lv.0에서도 표시)
 *   + 3기준 5단계 criteria5 (2027-01-02 20:47 웹 불편 #141): 공개 표의 시도 값을 전국 평균 기준
 *     매우높음~매우낮음 5단계 배지로 보이고, 기존 수치(점수·유효 학교 수 n)는 셀의 ⓘ 팝오버로 옮긴다.
 *   + 상세조회 UI 개편 reportui2 (2027-01-02 22:23 석담님 직접 지시): ① 가운데 ‘분야별 지수’ 아코디언 4개를
 *     연도 드롭다운(#reportA1CenterYear)으로 바꿔 선택한 해의 3기준·8분야만 보인다(오른쪽 연도 탭과 양방향 동기화).
 *     ② 기준·분야 항목(3기준 버튼·8분야 행)을 누르면 오른쪽 ‘역대 설문결과’에 그 해의 연결 문항만 남긴다.
 *     ③ 2024·2023은 개별 학교 소급 점수가 아직 없어 지어내지 않고 「소급 점수 적재 전」 + 연결 문항만 보여 준다.
 *     ④ 기본카드의 연도별 가로 백분위 줄(전년 대비·2025·2024·2023·조사기록)을 지우고, 오른쪽에 있던 연도별
 *     세로 막대그래프(#beaguYearGraph)를 기본카드 안 그 자리로 옮긴다(최초·전년 대비 요약 상자는 감춘다).
 *
 * - HTML/CSS 레이아웃 레이어다. 데스크탑(≥1100px)은 3열(기본카드 | 3기준·8분야 | 역대 설문결과),
 *   모바일(<1100px)은 3탭(기본카드 / 3기준·8분야 / 역대 설문)으로 나눈다.
 * - 3기준·8분야 막대(2026 kr3x8 · 2025 분야별 지수)에 전국 평균 세로선(|)을 얹고,
 *   전국 평균보다 부담이 크면 주황(#e5692d/#b74714), 같거나 낮으면 초록(#00786c)으로 칠한다.
 *   비교 평균이 없는 항목은 거짓 비교를 하지 않고 기존 파랑 막대를 그대로 둔다.
 * - 하단 빠른 메뉴(#reportActionDock)와 #reportDetailJumps에 ‘3기준·8분야’를 추가한다.
 * - 가운데 3기준·8분야의 항목(2026 kr3x8 · 2025 분야별 지수)을 누르면 오른쪽 ‘역대 설문결과’에서
 *   그 연도·그 기준/분야에 연결된 문항만 남기고 스크롤한다. ‘전체 문항 보기’로 해제한다.
 * - 오른쪽 패널에 연도 탭(2026·2025·2024·2023·전체)과 문항 검색을 붙인다.
 * - 기존 school-report.html 렌더러·레벨 잠금(Lv.0/Lv.1/Lv.2)·실DB·만족도 별점·승진가산점·공시·
 *   유사학교·주변학교·볼리 위젯·체류 배구공·첫 방문 투어는 건드리지 않고 DOM만 재배치·장식한다.
 * - 이 파일이 없거나 실행되지 않으면(계약 테스트의 스크립트 allow-list 등) 기존 화면 그대로다.
 *   스타일은 모두 html[data-report-a1="on"] 아래에서만 동작한다.
 */
(function (W, D) {
  'use strict';
  if (!W || !D) return;
  if (W.BeaguReportA1 && W.BeaguReportA1.version) return;

  var VERSION = '20270103-reportui2';
  var YEARS = [2026, 2025, 2024, 2023];

  // 공식 명칭 통일(#2415·#2416): 3기준 · 8분야. 키(T·J·P·D01~D08)와 방향(높을수록 부담)은 기존 그대로다.
  var CRITERIA = [['T', '시간의 보장'], ['J', '존엄과 자율성'], ['P', '공정하고 투명한 운영']];
  var FIELDS = [
    ['D01', '교직 자율성과 역할'], ['D02', '교직원 관계와 문화'], ['D03', '근무와 휴가'], ['D04', '수업과 업무 부담'],
    ['D05', '업무분장과 학교 운영'], ['D06', '교외 체험학습'], ['D07', '교사 근무환경'], ['D08', '학생·학부모 관계와 대응']
  ];
  var LABEL = {};
  var KIND = {};
  CRITERIA.forEach(function (c) { LABEL[c[0]] = c[1]; KIND[c[0]] = 'criteria'; });
  FIELDS.forEach(function (f) { LABEL[f[0]] = f[1]; KIND[f[0]] = 'field'; });

  // 전국 평균 (학교를 식별할 수 있는 값은 담지 않는 집계값만 쓴다).
  //  - 2026: beagu_private.kr3x8_stage_20261227 · method='B-2026-EDIT-20261227-v1' 전국 학교 평균 (2027-01-01 기준)
  //  - 2025: public.beagu_2025_domain_comparisons_v1 (scope='national')
  //  - 기존 R4(D26R4_*) 산식 평균은 kr3x8 B안 점수에 섞지 않는다.
  //  - 모두 ‘높을수록 부담이 큼’ 방향이다.
  var NATIONAL_AVG_2026 = {
    T: 38.58, J: 34.42, P: 41.39,
    D01: 37.50, D02: 36.77, D03: 20.88, D04: 52.22, D05: 41.23, D06: 42.23, D07: 40.43, D08: 27.56
  };
  var NATIONAL_AVG_2025 = {
    D01: 36.97, D02: 28.50, D03: 24.40, D04: 53.94, D05: 40.93, D06: 36.46, D07: 33.63, D08: 23.16
  };
  var NATIONAL_AVG = { '2026': NATIONAL_AVG_2026, '2025': NATIONAL_AVG_2025 };
  var NATIONAL_AVG_SOURCE = { '2026': '2026 B안 전국 학교 평균', '2025': '2025 전국 평균' };
  // 전국 평균 하나하나에 실제로 쓰인 유효 학교 수 n (2026 B안 · 판본 2026:3847:1188 ·
  // method B-2026-EDIT-20261227-v1 · beagu_private.kr3x8_stage_20261227, 2027-01-01 계산).
  // 기준·분야마다 n이 다르다(794가 아님). 개인 응답 수가 아니라 점수가 있는 학교 수다.
  // 2025 분야별 전국 평균에는 같은 기준의 n 자료가 없어 n을 지어내지 않는다.
  var NATIONAL_N_2026 = {
    T: 791, J: 763, P: 791,
    D01: 794, D02: 791, D03: 794, D04: 784, D05: 793, D06: 777, D07: 754, D08: 767
  };
  var NATIONAL_N = { '2026': NATIONAL_N_2026 };
  // 2026 R4(2026년 분야별 지수 · R4 화면 · 기존 분야별 지수 산식) 전국 학교 평균.
  //  - 출처: data/survey-region-domains-2026-v1.json (beagu_region_2026_domain_v1 · 2026-12-25 계산 ·
  //    「2026년 8개 분야 지수(0~100, 점수가 높을수록 교사 부담이 큼, 학교 동일 가중)」)의 national.values · national.nSchools.
  //  - B안(NATIONAL_AVG_2026)과 산식이 달라 섞지 않는다: 이 표는 R4 분야(D26R4_01~08) 순서의 D01~D08 키에만 쓴다.
  //  - n은 개인 응답 수가 아니라 그 분야 점수가 있는 유효 학교 수다. 모두 ‘높을수록 부담이 큼’ 방향이다.
  var NATIONAL_AVG_2026_R4 = {
    D01: 36.6, D02: 26.4, D03: 14.2, D04: 33.5, D05: 38.8, D06: 35.1, D07: 34.3, D08: 27.5
  };
  var NATIONAL_N_2026_R4 = {
    D01: 1085, D02: 989, D03: 880, D04: 845, D05: 835, D06: 956, D07: 807, D08: 980
  };
  var NATIONAL_AVG_SOURCE_R4 = '2026 R4 전국 학교 평균';

  // 2026 3기준 전국·시도 공개 표 (석담님 2027-01-01 「공개해」·「상세조회에서도」 승인).
  //  - 출처: beagu_private.kr3x8_stage_20261227 + public.schools.sido_standard
  //  - 판본 2026:3847:1188 · method B-2026-EDIT-20261227-v1 · 학교별 점수의 학교 동일가중 평균
  //  - 시도는 소수 첫째 자리, 전국은 둘째 자리. 0.0은 결측이 아니라 실제 0점.
  //  - 표시 규칙: 시도는 유효 학교 수 n>=15만. 강원·세종·제주는 n<15라 값 숫자를 쓰지 않는다(이름만 보호 안내).
  //  - 전국은 항상 표시. 값은 [평균, 유효 학교 수 n] 순. 지원청 단위는 이 표에 넣지 않는다.
  var PUBLIC_CRITERIA_2026 = {
    edition: '2026:3847:1188',
    method: 'B-2026-EDIT-20261227-v1',
    minN: 15,
    national: { T: [38.58, 791], J: [34.42, 763], P: [41.39, 791] },
    protectedSido: ['강원', '세종', '제주'],
    sido: [
      ['서울', [33.5, 86], [35.2, 78], [40.4, 87]],
      ['부산', [48.9, 65], [39.4, 65], [44.3, 66]],
      ['대구', [59.4, 21], [40.3, 20], [52.7, 21]],
      ['인천', [37.0, 41], [34.6, 41], [43.0, 41]],
      ['광주', [36.8, 18], [27.4, 18], [32.6, 18]],
      ['대전', [26.3, 18], [31.6, 17], [37.8, 18]],
      ['울산', [35.6, 16], [37.8, 15], [44.3, 16]],
      ['경기', [34.7, 279], [34.3, 271], [40.7, 279]],
      ['충북', [44.2, 25], [39.0, 23], [44.4, 25]],
      ['충남', [34.7, 34], [27.9, 33], [37.2, 34]],
      ['전북', [32.1, 23], [25.4, 23], [37.9, 23]],
      ['전남', [53.0, 26], [38.1, 25], [44.8, 26]],
      ['경북', [38.9, 46], [36.3, 42], [45.2, 44]],
      ['경남', [44.4, 56], [33.3, 56], [42.5, 56]]
    ]
  };

  // 문항 ↔ 3기준·8분야 연결표 (연구용 분류 태그).
  // 출처: 2027-01-01 석담님이 승인한 시안 baegu-v3.html의 Q 배열 태그(문항 번호만 옮김).
  // 점수·비율 같은 수치는 담지 않는다. 2023·2024 소급 수치의 DB 승인·연동은 2단계(닷) 몫이다.
  var LINK = {
    '2026': {
      T: ['Q02', 'Q03', 'Q12', 'Q18', 'Q21', 'Q22', 'Q23', 'Q24', 'Q25', 'Q26', 'Q34', 'Q35', 'Q39', 'Q41', 'Q42', 'Q45'],
      J: ['Q01', 'Q04', 'Q05', 'Q10', 'Q11', 'Q13', 'Q29', 'Q30', 'Q38', 'Q40', 'Q41', 'Q42', 'Q43', 'Q44', 'Q45'],
      P: ['Q06', 'Q07', 'Q08', 'Q09', 'Q27', 'Q28', 'Q32', 'Q36', 'Q40'],
      D01: ['Q01', 'Q05', 'Q27', 'Q28', 'Q30'], D02: ['Q04', 'Q13', 'Q29', 'Q36', 'Q40'], D03: ['Q02', 'Q03', 'Q12', 'Q18', 'Q22', 'Q27'],
      D04: ['Q21', 'Q23', 'Q24', 'Q25', 'Q26', 'Q35', 'Q38'], D05: ['Q06', 'Q07', 'Q08', 'Q09', 'Q32'], D06: ['Q34', 'Q35'],
      D07: ['Q39', 'Q40', 'Q41', 'Q42', 'Q43', 'Q44', 'Q45'], D08: ['Q10', 'Q11']
    },
    '2025': {
      T: ['Q01', 'Q02', 'Q05', 'Q07', 'Q08', 'Q12', 'Q15', 'Q16', 'Q22', 'Q23', 'Q29', 'Q31', 'Q40'],
      J: ['Q10', 'Q13', 'Q14', 'Q18', 'Q20', 'Q21', 'Q24', 'Q25', 'Q26', 'Q27', 'Q28', 'Q34', 'Q36', 'Q37', 'Q39'],
      P: ['Q11', 'Q19', 'Q32', 'Q33', 'Q35', 'Q38', 'Q42', 'Q45', 'Q46', 'Q47', 'Q48', 'Q49'],
      D01: ['Q13', 'Q25', 'Q33', 'Q34', 'Q40'], D02: ['Q01', 'Q11', 'Q14', 'Q21', 'Q24', 'Q26', 'Q28', 'Q47', 'Q48'],
      D03: ['Q05', 'Q12', 'Q29', 'Q46'], D04: ['Q07', 'Q08', 'Q15', 'Q49'], D05: ['Q16', 'Q19', 'Q22', 'Q23', 'Q32', 'Q35', 'Q42'],
      D06: ['Q02', 'Q31'], D07: ['Q10', 'Q18', 'Q20', 'Q36', 'Q37', 'Q38', 'Q39', 'Q45'], D08: ['Q27']
    },
    '2024': {
      T: ['Q02', 'Q07', 'Q08', 'Q13', 'Q14'], J: ['Q01', 'Q04', 'Q05', 'Q06', 'Q11', 'Q12'], P: ['Q09'],
      D01: ['Q01', 'Q04', 'Q12'], D02: ['Q05', 'Q06'], D03: ['Q02'], D04: ['Q07', 'Q08', 'Q13', 'Q14'], D05: ['Q09'], D06: [], D07: ['Q11'], D08: []
    },
    '2023': {
      T: ['Q02', 'Q03', 'Q08'], J: ['Q01', 'Q04', 'Q05', 'Q06'], P: ['Q09'],
      D01: ['Q01', 'Q04'], D02: ['Q05', 'Q06'], D03: ['Q02', 'Q03'], D04: ['Q08'], D05: ['Q09'], D06: [], D07: [], D08: []
    }
  };

  var st = {
    built: false, inSync: false, dirty: false, scheduled: false,
    tier: 0, schoolId: '', demo: false, latestLoading: false, historyStatus: '',
    tab: 'basic', yearTab: null, centerYear: 2026, filter: null, search: '', searchRaw: '',
    expectToggle: new Map(), lastPanel: undefined, pendingScroll: false, refreshKey: '',
    avgDynamic: {}, flashTimer: null
  };

  function $(id) { return D.getElementById(id); }
  function bridge() { return W.BeaguReportA1Bridge || null; }
  function isReport() { return !!(D.body && D.body.classList.contains('beagu-page-report') && $('mainContent')); }
  function isMobile() {
    try { return W.matchMedia('(max-width: 1099px)').matches; }
    catch (e) { return (W.innerWidth || 0) < 1100; }
  }
  function yearBody(year) {
    return D.querySelector('#historyYears > details[data-year="' + year + '"] > .report-body');
  }
  function visibleYears() {
    if (st.yearTab === 'all') return YEARS.slice();
    if (st.yearTab == null) return [];
    return [Number(st.yearTab)];
  }
  function pad(n) { return String(n).padStart(2, '0'); }

  /* ────────────────────────── 셸 구성(1회) ────────────────────────── */
  function ensureShell() {
    if (st.built) return;
    var main = $('mainContent');
    if (!main) return;

    var tabs = D.createElement('div');
    tabs.id = 'reportA1Tabs';
    tabs.className = 'a1-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', '학교 상세 보기 구분');
    tabs.innerHTML =
      '<button type="button" class="a1-tab" role="tab" id="reportA1TabBasic" data-a1-tab-btn="basic" aria-controls="reportA1ColLeft" aria-selected="true">기본카드</button>' +
      '<button type="button" class="a1-tab" role="tab" id="reportA1TabMeasures" data-a1-tab-btn="measures" aria-controls="reportA1ColCenter" aria-selected="false">3기준·8분야</button>' +
      '<button type="button" class="a1-tab" role="tab" id="reportA1TabHistory" data-a1-tab-btn="history" aria-controls="reportA1ColRight" aria-selected="false">역대 설문</button>';

    var mini = D.createElement('div');
    mini.id = 'reportA1MiniBar';
    mini.innerHTML = '<div><strong id="reportA1MiniName"></strong><small id="reportA1MiniMeta"></small></div>' +
      '<button type="button" id="reportA1MiniBasic">기본카드 보기</button>';

    var grid = D.createElement('div');
    grid.id = 'reportA1Grid';
    grid.dataset.a1Tab = st.tab;

    var colLeft = D.createElement('div');
    colLeft.id = 'reportA1ColLeft';
    colLeft.dataset.a1Col = 'basic';
    colLeft.setAttribute('aria-label', '학교 기본카드');

    var colCenter = D.createElement('section');
    colCenter.id = 'reportA1ColCenter';
    colCenter.dataset.a1Col = 'measures';
    colCenter.setAttribute('aria-label', '3기준·8분야 부담 지수');
    colCenter.innerHTML =
      '<div id="reportA1CenterHead">' +
        '<div class="a1-head-row">' +
          '<h2>3기준·8분야 부담 지수</h2>' +
          '<button type="button" class="a1-info-btn" id="reportA1CenterInfo" data-a1-info="center" aria-expanded="false" aria-controls="reportA1InfoPop" aria-label="지수 읽는 방법과 기준 안내" title="지수 읽는 방법과 기준 안내">ⓘ</button>' +
        '</div>' +
        '<div id="reportA1CenterYearBar" class="a1-year-bar">' +
          '<label class="sr-only" for="reportA1CenterYear">연도 선택</label>' +
          '<select id="reportA1CenterYear" class="a1-year-select" aria-label="연도별 3기준·8분야 보기">' +
            YEARS.map(function (y) { return '<option value="' + y + '">' + y + '년</option>'; }).join('') +
          '</select>' +
        '</div>' +
      '</div>' +
      '<div id="reportA1CenterCharts" hidden></div>' +
      '<div id="reportA1CenterLock" hidden></div>' +
      '<div id="reportA1CenterEmpty" hidden></div>' +
      publicCriteriaMarkup();

    var colRight = D.createElement('section');
    colRight.id = 'reportA1ColRight';
    colRight.dataset.a1Col = 'history';
    colRight.setAttribute('aria-label', '역대 설문결과');
    colRight.innerHTML =
      '<div id="reportA1RightHead">' +
        '<div class="a1-right-top"><h2>역대 설문결과</h2>' +
          '<button type="button" class="a1-info-btn" id="reportA1HistoryInfo" data-a1-info="history" aria-expanded="false" aria-controls="reportA1InfoPop" aria-label="역대 설문결과 이용 안내" title="역대 설문결과 이용 안내">ⓘ</button>' +
        '</div>' +
        '<div id="reportA1YearTabs" role="tablist" aria-label="역대 설문 연도"></div>' +
        '<div id="reportA1SearchWrap">' +
          '<label class="sr-only" for="reportA1Search">역대 설문 문항 검색</label>' +
          '<input id="reportA1Search" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="문항 검색 (예: 조퇴, 체험학습, Q02)">' +
          '<button type="button" id="reportA1SearchClear">지우기</button>' +
        '</div>' +
        '<p id="reportA1SearchStatus" aria-live="polite" hidden></p>' +
        '<div id="reportA1FilterBar" hidden></div>' +
      '</div>' +
      '<div id="reportA1RightLock" hidden></div>';

    grid.appendChild(colLeft);
    grid.appendChild(colCenter);
    grid.appendChild(colRight);

    // 연도 탭 버튼
    var yearTabs = colRight.querySelector('#reportA1YearTabs');
    YEARS.forEach(function (y) {
      var b = D.createElement('button');
      b.type = 'button'; b.dataset.a1Year = String(y);
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', 'false');
      b.setAttribute('aria-controls', 'historyYears');
      b.textContent = y + '년';
      yearTabs.appendChild(b);
    });
    var all = D.createElement('button');
    all.type = 'button'; all.dataset.a1Year = 'all';
    all.setAttribute('role', 'tab'); all.setAttribute('aria-selected', 'false');
    all.setAttribute('aria-controls', 'historyYears');
    all.textContent = '전체';
    yearTabs.appendChild(all);

    // 기존 노드를 열로 옮긴다(계보·이벤트·레벨 잠금 로직은 그대로).
    var sticky = main.querySelector('.beagu-report-sticky-group');
    if (sticky) colLeft.appendChild(sticky);
    var facilities = $('reportFacilities');
    if (facilities) colLeft.appendChild(facilities);
    var invite = $('schoolRecordInvite');
    if (invite) colLeft.appendChild(invite);
    // 지표 해석 가이드 버튼은 오른쪽 패널 머리로 옮긴다(기존 리스너 유지).
    var history = $('reportHistory');
    var help = (history && history.querySelector('#comparisonHelp')) || $('comparisonHelp');
    if (history) colRight.appendChild(history);
    if (help) colRight.querySelector('.a1-right-top').appendChild(help);

    // 탭·3열은 권한 안내 아래, 나머지 기존 섹션(맞춤형 AI 상담 등) 앞에 둔다.
    var anchor = $('reportAuthFeedback');
    if (!anchor || anchor.parentElement !== main) anchor = $('tierPanel');
    var after = anchor && anchor.parentElement === main ? anchor.nextSibling : main.firstChild;
    main.insertBefore(mini, after);
    main.insertBefore(tabs, mini.nextSibling);
    main.insertBefore(grid, tabs.nextSibling);

    // 탭 클릭
    tabs.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-a1-tab-btn]');
      if (!b) return;
      setTab(b.dataset.a1TabBtn, true);
    });
    mini.querySelector('#reportA1MiniBasic').addEventListener('click', function () { setTab('basic', true); });

    // 연도 탭 클릭: 연도를 직접 바꾸면 3기준·8분야 연결 필터는 해제한다.
    yearTabs.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('button[data-a1-year]');
      if (!b) return;
      var v = b.dataset.a1Year;
      if (st.filter) { st.filter = null; }
      setYearTab(v === 'all' ? 'all' : Number(v), { url: true, user: true });
      schedule();
    });
    // 탭 목록 좌우 화살표 이동(접근성)
    [tabs, yearTabs].forEach(function (list) {
      list.addEventListener('keydown', function (e) {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        var items = Array.prototype.slice.call(list.querySelectorAll('button'));
        var i = items.indexOf(D.activeElement);
        if (i < 0) return;
        e.preventDefault();
        var next = items[(i + (e.key === 'ArrowRight' ? 1 : items.length - 1)) % items.length];
        if (next) { next.focus(); next.click(); }
      });
    });

    // 문항 검색
    var search = colRight.querySelector('#reportA1Search');
    var timer = null;
    search.addEventListener('input', function () {
      clearTimeout(timer);
      timer = setTimeout(function () { setSearch(search.value); }, 120);
    });
    search.addEventListener('search', function () { setSearch(search.value); });
    colRight.querySelector('#reportA1SearchClear').addEventListener('click', function () {
      search.value = ''; setSearch(''); search.focus();
    });

    // 3기준·8분야 항목 클릭(위임): kr3x8은 <button>, 2026 R4·2025 분야는 .db-topic 행, 3기준·연결 목록은 button.a1-link-btn.
    colCenter.addEventListener('click', function (e) {
      var jump = e.target.closest && e.target.closest('.a1-topic-jump');
      if (jump) { pickMeasure(Number(jump.dataset.a1Year), jump.dataset.a1Key); return; }
      var link = e.target.closest && e.target.closest('button.a1-link-btn');
      if (link) {
        if (link.disabled || link.getAttribute('aria-disabled') === 'true') return;
        pickMeasure(Number(link.dataset.a1Year), link.dataset.a1Key); return;
      }
      var btn = e.target.closest && e.target.closest('button.beagu-domain-bar');
      if (btn) { pickMeasure(Number(btn.dataset.a1Year), btn.dataset.a1Key); return; }
      var topic = e.target.closest && e.target.closest('.db-topic');
      if (topic) {
        if (e.target.closest('.db-size-tip')) return;
        if (!topic.dataset.a1Key) return;
        // 2026 R4(<details>) 행은 요약 줄을 눌렀을 때만 연결 문항을 연다. 펼친 설명 문단 클릭은 무시한다.
        if (topic.tagName === 'DETAILS' && !e.target.closest('summary')) return;
        pickMeasure(Number(topic.dataset.a1Year), topic.dataset.a1Key);
      }
    });

    // 가운데 연도 드롭다운: 오른쪽 연도 탭과 양방향 동기화한다.
    colCenter.querySelector('#reportA1CenterYear').addEventListener('change', function (e) {
      setCenterYear(Number(e.target.value), { user: true });
    });

    // 연도 접힘/펼침(기존 summary 클릭 포함)을 탭 상태와 맞춘다.
    var histYears = $('historyYears');
    if (histYears) histYears.addEventListener('toggle', onYearToggle, true);

    placeTrendChart();
    initCriteriaPopover();
    st.built = true;
    W.addEventListener('resize', function () {
      if (isMobile()) updateMiniBar();
      schedule();
    });
  }

  /* ────────────────────────── 기본카드 안 연도별 세로 막대그래프 (#142) ────────────────────────── */
  // 석담님 2027-01-02 22:23: 「기본카드의 연도별 가로 백분위를 삭제하고 우측의 연도별 세로그래프를 집어넣어」
  //  - #beaguYearGraph 노드 자체를 #reportBasicCard 바로 뒤(#reportA1Trend)로 옮긴다. 렌더러(renderReportHistoryChart)는
  //    같은 id에 계속 그리므로 오른쪽에는 중복 차트 없이 문항 검색·연도 본문만 남는다.
  //  - 가로 백분위 줄(전년 대비·2025·2024·2023·조사기록)과 최초·전년 대비 요약 상자는 CSS로 감춘다.
  function placeTrendChart() {
    var basic = $('reportBasicCard');
    if (!basic || !basic.parentNode) return;
    var trend = $('reportA1Trend');
    if (!trend) {
      trend = D.createElement('div');
      trend.id = 'reportA1Trend';
      trend.className = 'a1-trend';
      basic.parentNode.insertBefore(trend, basic.nextSibling);
    }
    var graph = $('beaguYearGraph');
    if (graph && graph.parentNode !== trend) trend.appendChild(graph);
  }

  /* ────────────────────────── ⓘ 정보 팝오버 (#140) ────────────────────────── */
  // 석담님 2027-01-02 20:44: 「항목을 누르면~」·「연도를 고르고~」처럼 회색 작은 글씨로 늘어놓던
  // 이용 안내·해석 주의문을 화면에서 지우고, 머리 제목 옆 ⓘ 버튼을 눌렀을 때만 보여 준다.
  // 문구 내용은 그대로 보존한다(지운 것이 아니라 접은 것).
  var INFO_TEXT = {
    center: [
      '항목을 누르면 오른쪽 ‘역대 설문결과’에서 연결된 설문 문항만 모아 보여 줍니다.',
      '점수가 높을수록 교사 부담이 큽니다. 100점 기준입니다.',
      '2026년은 기존 분야별 지수 산식으로, 2025년은 참여 응답의 영역별 점수 요약으로 계산했습니다.',
      '%는 비교 집단 내 백분위입니다. 점수 옆에는 전국 백분위를 표시합니다.',
      '0%부터 매우 낮음 · 20%부터 낮음 · 40%부터 중간 · 60%부터 높음 · 80%부터 매우 높음',
      '— 는 자료가 없거나 미공개인 경우입니다.',
      '연도별 문항과 산식이 달라 점수를 직접 비교할 수 없습니다.'
    ],
    history: [
      '연도를 고르고 문항을 검색하면 우리 학교의 공개된 결과를 볼 수 있습니다.'
    ]
  };
  var infoPop = null, infoBtn = null;
  function ensureInfoPop() {
    if (infoPop && infoPop.isConnected) return infoPop;
    infoPop = $('reportA1InfoPop');
    if (!infoPop) {
      infoPop = D.createElement('div');
      infoPop.id = 'reportA1InfoPop';
      infoPop.className = 'a1-info-pop';
      infoPop.setAttribute('role', 'tooltip');
      infoPop.hidden = true;
      D.body.appendChild(infoPop);
    }
    return infoPop;
  }
  function placeInfoPop(btn) {
    if (!infoPop || infoPop.hidden || !btn) return;
    var r = btn.getBoundingClientRect(), b = infoPop.getBoundingClientRect();
    var vw = W.innerWidth || D.documentElement.clientWidth || 0, vh = W.innerHeight || D.documentElement.clientHeight || 0;
    var pad = 10, gap = 8;
    var left = Math.min(r.left, vw - pad - b.width);
    if (left < pad) left = pad;
    var top = r.bottom + gap;
    if (top + b.height > vh - pad) top = Math.max(pad, r.top - gap - b.height);
    infoPop.style.left = Math.round(left) + 'px';
    infoPop.style.top = Math.round(top) + 'px';
  }
  function closeInfo() {
    if (infoPop && !infoPop.hidden) infoPop.hidden = true;
    if (infoBtn) { infoBtn.setAttribute('aria-expanded', 'false'); infoBtn = null; }
  }
  function openInfo(btn) {
    var lines = INFO_TEXT[btn.getAttribute('data-a1-info')] || [];
    if (!lines.length) return;
    if (infoBtn === btn && infoPop && !infoPop.hidden) { closeInfo(); return; }
    closeInfo();
    var pop = ensureInfoPop();
    pop.replaceChildren();
    lines.forEach(function (t) { var p = D.createElement('p'); p.textContent = t; pop.appendChild(p); });
    pop.hidden = false;
    infoBtn = btn;
    btn.setAttribute('aria-expanded', 'true');
    placeInfoPop(btn);
  }
  function bindInfoPop() {
    if (bindInfoPop.done) return;
    bindInfoPop.done = true;
    D.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('[data-a1-info]') : null;
      if (btn) { if (e.preventDefault) e.preventDefault(); openInfo(btn); return; }
      if (infoPop && !infoPop.hidden && !(e.target && e.target.closest && e.target.closest('#reportA1InfoPop'))) closeInfo();
    });
    D.addEventListener('keydown', function (e) { if (e.key === 'Escape' && infoPop && !infoPop.hidden) closeInfo(); });
    W.addEventListener('resize', function () { if (infoBtn) placeInfoPop(infoBtn); });
  }

  /* ────────────────────────── 2026 3기준 전국·시도 공개 표 ────────────────────────── */

  /* ────────────────────────── 2026 3기준 전국·시도 공개 표(5단계) ────────────────────────── */
  // Lv.0에서도 보이는 공개 집계(전국·시도)다. 개별 학교 점수가 아니므로 레벨 잠금을 걸지 않는다.
  // 접힘(<details>)으로 두고, 시도는 n>=15만 보여 준다.
  // #141(2027-01-02 20:47 석담님): 「전국을 평균내고 매우높음~매우낮음 5단계로 나눠서 표시해.
  // 기존 수치는 팝오버로 띄우고」 → 셀에는 5단계 배지만 두고, 점수·유효 학교 수 n은 셀 버튼의
  // ⓘ 팝오버(#reportCriteriaInfoPop)로 옮긴다. 숫자는 표 HTML에 싣지 않고 팝오버를 열 때 채운다.
  //
  // 5단계 구간(표시용) — 전국 평균 μ에서의 차이 d = 값 − μ 를 시도 평균값 분포의 표준편차 σ로 나눈다.
  //   매우높음 d ≥ +1.0σ · 높음 +0.5σ ≤ d < +1.0σ · 보통 −0.5σ < d < +0.5σ
  //   낮음 −1.0σ < d ≤ −0.5σ · 매우낮음 d ≤ −1.0σ
  //   σ = 공개된 14개 시도 평균값의 표본표준편차(n−1 · 시도마다 같은 무게): T 8.99 · J 4.74 · P 4.81.
  //   시도별 유효 학교 수가 15~279곳으로 크게 달라 학교 수 가중 표준편차는 공개 표 값만으로 낼 수 없고,
  //   전국 평균도 시도 평균이 아니라 학교별 점수에서 바로 계산된 값이다(위 national).
  //   고정 폭(±5점·±10점) 대안은 J·P가 대부분 보통에 몰려(42칸 중 28칸) 쓰지 않는다.
  //   통계적 유의성·시도 간 우열을 뜻하지 않는다. 0~100, 높을수록 부담이 크다.
  var CRITERIA_POP_ID = 'reportCriteriaInfoPop';
  var CRITERIA_LEVELS_2026 = [
    { key: 'very-high', level: 5, label: '매우높음' },
    { key: 'high', level: 4, label: '높음' },
    { key: 'mid', level: 3, label: '보통' },
    { key: 'low', level: 2, label: '낮음' },
    { key: 'very-low', level: 1, label: '매우낮음' }
  ];
  var CRITERIA_LEVEL_SD_2026 = { T: 8.99, J: 4.74, P: 4.81 };

  function criteriaLevel(key, value) {
    var mu = PUBLIC_CRITERIA_2026.national[key][0];
    var sd = CRITERIA_LEVEL_SD_2026[key];
    var d = value - mu;
    if (d >= sd) return CRITERIA_LEVELS_2026[0];
    if (d >= sd * 0.5) return CRITERIA_LEVELS_2026[1];
    if (d > -sd * 0.5) return CRITERIA_LEVELS_2026[2];
    if (d > -sd) return CRITERIA_LEVELS_2026[3];
    return CRITERIA_LEVELS_2026[4];
  }

  function criteriaBandText(lv) {
    return [
      '전국 평균보다 1.0σ 이상 높음',
      '전국 평균보다 0.5σ ~ 1.0σ 높음',
      '전국 평균 ±0.5σ 안',
      '전국 평균보다 0.5σ ~ 1.0σ 낮음',
      '전국 평균보다 1.0σ 이상 낮음'
    ][5 - lv.level];
  }

  function criteriaMeter(level) {
    var p = '';
    for (var i = 1; i <= 5; i++) p += '<i class="a1-crit-pip' + (i <= level ? ' on' : '') + '"></i>';
    return '<span class="a1-crit-meter" aria-hidden="true">' + p + '</span>';
  }

  function criteriaNationalCell(c) {
    return '<td class="a1-pub-nat-cell">' +
      '<button type="button" class="a1-crit-cell a1-crit-cell-base" data-a1-crit-info="national" data-a1-key="' + c[0] + '"' +
      ' aria-expanded="false" aria-controls="' + CRITERIA_POP_ID + '" aria-label="전국 평균 ' + c[1] + ' — 점수와 유효 학교 수 보기">' +
      '<span class="a1-crit-cell-top"><span class="a1-crit-badge a1-crit-badge-base">기준</span>' +
      '<span class="a1-crit-glyph" aria-hidden="true">ⓘ</span></span></button></td>';
  }

  function criteriaSidoCell(sidoName, key, pair) {
    var lv = criteriaLevel(key, pair[0]);
    var aria = sidoName + ' ' + LABEL[key] + ' ' + lv.label + ' — 점수와 유효 학교 수 보기';
    return '<td data-a1-level="' + lv.level + '">' +
      '<button type="button" class="a1-crit-cell" data-a1-crit-info="sido" data-a1-sido="' + sidoName + '" data-a1-key="' + key + '"' +
      ' aria-expanded="false" aria-controls="' + CRITERIA_POP_ID + '" aria-label="' + aria + '">' +
      '<span class="a1-crit-cell-top"><span class="a1-crit-badge" data-a1-level="' + lv.level + '">' + lv.label + '</span>' +
      '<span class="a1-crit-glyph" aria-hidden="true">ⓘ</span></span>' + criteriaMeter(lv.level) + '</button></td>';
  }

  function publicCriteriaMarkup() {
    var d = PUBLIC_CRITERIA_2026;
    var head = CRITERIA.map(function (c) {
      return '<th scope="col"><span>' + c[1] + '</span> <small>' + c[0] + '</small></th>';
    }).join('');
    var nat = CRITERIA.map(criteriaNationalCell).join('');
    var rows = d.sido.map(function (r) {
      return '<tr><th scope="row">' + r[0] + '</th>' + CRITERIA.map(function (c, i) {
        return criteriaSidoCell(r[0], c[0], r[i + 1]);
      }).join('') + '</tr>';
    }).join('');
    var legend = CRITERIA_LEVELS_2026.map(function (l) {
      return '<span class="a1-crit-badge" data-a1-level="' + l.level + '">' + l.label + '</span>';
    }).join('');
    return '<details id="reportCriteria2026Public" class="a1-pub-crit">' +
      '<summary>2026 3기준 전국·시도 평균 표 보기 <span class="a1-pub-crit-count">전국 + ' + d.sido.length + '개 시도</span></summary>' +
      '<div class="a1-pub-crit-body">' +
      '<p class="a1-crit-legend">' + legend +
      '<span class="a1-crit-legend-note">전국 평균 기준 ±0.5σ·±1.0σ 구간 · 표시용(통계적 유의성 아님)</span></p>' +
      '<table class="a1-pub-crit-table">' +
      '<caption>점수가 높을수록 부담이 큽니다. 전국 평균을 기준으로 나눈 5단계(표시용)이며, 단계를 누르면 점수와 유효 학교 수 n이 보입니다.</caption>' +
      '<thead><tr><th scope="col">시도</th>' + head + '</tr></thead>' +
      '<tbody>' + '<tr class="a1-pub-nat"><th scope="row">전국</th>' + nat + '</tr>' + rows + '</tbody>' +
      '</table>' +
      '<p class="a1-pub-crit-protected">' + d.protectedSido.join('·') + '는 유효 학교 수가 ' + d.minN + '곳 미만이라 표본 보호를 위해 값을 표시하지 않습니다.</p>' +
      '<ul class="a1-pub-crit-notes">' +
      '<li>산식: 분야별 설계 가중치 합을 100%로 환산한 뒤 기준별 유효 가중치를 결합해 0~100점으로 계산합니다(높을수록 부담).</li>' +
      '<li>판본 ' + d.edition + ' · 산출 방식 ' + d.method + '</li>' +
      '<li>평균: 학교별 점수를 학교마다 같은 무게로 평균했습니다(학교 동일가중). 시도는 소수 첫째 자리, 전국은 둘째 자리에서 반올림했고, 전국 평균은 시도 평균이 아니라 학교별 점수에서 바로 계산했습니다.</li>' +
      '<li>기준마다 유효 학교 수(n)가 다릅니다. n은 개인 응답 수가 아니라 그 기준 점수가 있는 학교 수입니다.</li>' +
      '<li>표본 보호: 시도는 유효 학교 수가 ' + d.minN + '곳 이상일 때만 표시합니다. 전국은 항상 표시합니다.</li>' +
      '<li>0.0은 결측이 아니라 실제 0점입니다. 교육지원청 단위 평균은 이 표에 포함하지 않았습니다.</li>' +
      '<li>5단계 구간(표시용): 전국 평균에서의 차이를 그 기준 시도 평균값의 표본표준편차 σ로 나눠 매우높음(평균+1.0σ 이상) · 높음(+0.5σ~+1.0σ) · 보통(평균±0.5σ 안) · 낮음(−1.0σ~−0.5σ) · 매우낮음(−1.0σ 이하) 다섯 단계로 나눕니다. σ는 공개된 14개 시도 평균값에서 계산해(시도마다 같은 무게) 시간의 보장 8.99 · 존엄과 자율성 4.74 · 공정하고 투명한 운영 4.81입니다. 이 단계는 표시용 구간이며 통계적 유의성이나 시도 간 우열을 뜻하지 않습니다.</li>' +
      '</ul></div></details>';
  }

  /* ────────────────────────── 3기준 5단계 팝오버(기존 수치) ────────────────────────── */
  // 셀 버튼([data-a1-crit-info])에 마우스를 올리거나(데스크탑) 키보드 포커스·클릭/탭하면
  // 점수·유효 학교 수 n·전국 평균·구간 설명을 body 끝의 고정 위치 팝오버(#reportCriteriaInfoPop)로 띄운다.
  // 스토어 ⓘ 팝오버(beagu-store-info-v1.js)와 같은 방식: role=tooltip · aria-expanded/aria-describedby ·
  // Esc · 바깥 pointerdown · 포커스 이탈 · 포인터 이탈(짧은 지연) · 스크롤 · 리사이즈에 닫는다.
  var critPop = { el: null, btn: null, pinned: false, hideTimer: 0, shownAt: 0, bound: false };

  function criteriaPopEl() {
    if (critPop.el && critPop.el.isConnected) return critPop.el;
    critPop.el = $(CRITERIA_POP_ID);
    if (!critPop.el) {
      critPop.el = D.createElement('div');
      critPop.el.id = CRITERIA_POP_ID;
      critPop.el.className = 'a1-crit-pop';
      critPop.el.setAttribute('role', 'tooltip');
      critPop.el.hidden = true;
      D.body.appendChild(critPop.el);
    }
    return critPop.el;
  }

  function criteriaPopContent(btn) {
    var d = PUBLIC_CRITERIA_2026;
    var key = btn.getAttribute('data-a1-key');
    var kind = btn.getAttribute('data-a1-crit-info');
    if (!key || !d.national[key] || !CRITERIA_LEVEL_SD_2026[key] || !LABEL[key]) return '';
    var mu = d.national[key][0], sd = CRITERIA_LEVEL_SD_2026[key];
    var note = '<p class="a1-crit-pop-note">표시용 구간이며 통계적 유의성·우열을 뜻하지 않습니다. 점수가 높을수록 부담이 큽니다.</p>';
    if (kind === 'national') {
      var nv = d.national[key];
      return '<strong class="a1-crit-pop-title">전국 평균 · ' + LABEL[key] + '</strong>' +
        '<p class="a1-crit-pop-line"><span>점수</span> <b>' + nv[0].toFixed(2) + '점</b></p>' +
        '<p class="a1-crit-pop-line"><span>유효 학교 수</span> <b>n ' + nv[1] + '</b></p>' +
        '<p class="a1-crit-pop-band">5단계 구간의 기준값입니다. σ ' + sd.toFixed(2) + ' → 보통 ±' + (sd * 0.5).toFixed(2) + '점 안, 높음·낮음 ±' + (sd * 0.5).toFixed(2) + '~±' + sd.toFixed(2) + '점, 매우높음·매우낮음 ±' + sd.toFixed(2) + '점 밖</p>' + note;
    }
    var sidoName = btn.getAttribute('data-a1-sido') || '';
    var row = null, i;
    for (i = 0; i < d.sido.length; i++) { if (d.sido[i][0] === sidoName) { row = d.sido[i]; break; } }
    if (!row) return '';
    var mi = -1;
    for (i = 0; i < CRITERIA.length; i++) { if (CRITERIA[i][0] === key) { mi = i; break; } }
    if (mi < 0) return '';
    var pair = row[mi + 1];
    var value = pair[0], n = pair[1];
    var lv = criteriaLevel(key, value);
    var diff = value - mu;
    var diffText = (diff > 0 ? '+' : '') + diff.toFixed(1);
    return '<strong class="a1-crit-pop-title">' + sidoName + ' · ' + LABEL[key] + ' <span class="a1-crit-badge" data-a1-level="' + lv.level + '">' + lv.label + '</span></strong>' +
      '<p class="a1-crit-pop-line"><span>점수</span> <b>' + value.toFixed(1) + '점</b></p>' +
      '<p class="a1-crit-pop-line"><span>유효 학교 수</span> <b>n ' + n + '</b></p>' +
      '<p class="a1-crit-pop-line"><span>전국 평균</span> <b>' + mu.toFixed(2) + '점</b> <em>차이 ' + diffText + '점</em></p>' +
      '<p class="a1-crit-pop-band">5단계 구간: ' + lv.label + ' — ' + criteriaBandText(lv) + ' (σ ' + sd.toFixed(2) + ')</p>' + note;
  }

  function critPopPosition() {
    var pop = critPop.el, btn = critPop.btn;
    if (!pop || pop.hidden || !btn) return;
    if (!btn.isConnected) { critPopClose(); return; }
    var rect = btn.getBoundingClientRect();
    var box = pop.getBoundingClientRect();
    var vw = W.innerWidth || D.documentElement.clientWidth || 0;
    var vh = W.innerHeight || D.documentElement.clientHeight || 0;
    var pad = 10, gap = 8;
    var left = rect.left + rect.width / 2 - box.width / 2;
    if (left < pad) left = pad;
    if (left + box.width > vw - pad) left = Math.max(pad, vw - pad - box.width);
    var top = rect.top - box.height - gap; // 위쪽 우선(아래에 표가 이어진다)
    if (top < pad) top = rect.bottom + gap;
    if (top + box.height > vh - pad) top = Math.max(pad, vh - pad - box.height);
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
  }

  function critPopDetach(btn) {
    if (!btn) return;
    btn.setAttribute('aria-expanded', 'false');
    btn.removeAttribute('aria-describedby');
  }

  function critPopShow(btn, pin) {
    if (!btn || !btn.isConnected) return;
    W.clearTimeout(critPop.hideTimer);
    critPop.hideTimer = 0;
    var pop = criteriaPopEl();
    if (critPop.btn !== btn) {
      if (critPop.btn) critPopDetach(critPop.btn);
      var html = criteriaPopContent(btn);
      if (!html) return;
      pop.innerHTML = html;
      critPop.btn = btn;
      critPop.pinned = !!pin;
    } else if (pin) {
      critPop.pinned = true;
    }
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-describedby', CRITERIA_POP_ID);
    critPop.shownAt = Date.now();
    critPopPosition();
  }

  function critPopClose() {
    W.clearTimeout(critPop.hideTimer);
    critPop.hideTimer = 0;
    critPop.pinned = false;
    if (critPop.btn) critPopDetach(critPop.btn);
    critPop.btn = null;
    if (critPop.el) critPop.el.hidden = true;
  }

  function critPopHideSoon(delay) {
    W.clearTimeout(critPop.hideTimer);
    critPop.hideTimer = W.setTimeout(function () {
      critPop.hideTimer = 0;
      if (!critPop.pinned) critPopClose();
    }, delay);
  }

  function critTriggerOf(target) {
    return target && target.closest ? target.closest('#reportCriteria2026Public [data-a1-crit-info]') : null;
  }

  function initCriteriaPopover() {
    if (critPop.bound || !$('reportCriteria2026Public')) return;
    critPop.bound = true;

    // 마우스 호버(데스크탑). 터치의 pointerover 는 무시하고 click 이 맡는다.
    D.addEventListener('pointerover', function (event) {
      if (event.pointerType === 'touch') return;
      var btn = critTriggerOf(event.target), pop = critPop.el;
      if (btn) {
        if (event.relatedTarget && btn.contains(event.relatedTarget)) return;
        if (critPop.btn === btn && pop && !pop.hidden) { W.clearTimeout(critPop.hideTimer); return; }
        critPopShow(btn, false);
        return;
      }
      if (pop && !pop.hidden && pop.contains(event.target)) W.clearTimeout(critPop.hideTimer);
    });
    D.addEventListener('pointerout', function (event) {
      if (event.pointerType === 'touch') return;
      if (critPop.pinned || !critPop.el || critPop.el.hidden) return;
      var target = event.target, to = event.relatedTarget;
      var btn = critTriggerOf(target);
      var onTrigger = !!btn && btn === critPop.btn;
      var inPop = !!target && critPop.el.contains(target);
      if (!onTrigger && !inPop) return;
      if (to && ((btn && btn.contains(to)) || critPop.el.contains(to))) return;
      critPopHideSoon(140);
    });

    // 키보드 포커스: 셀 버튼이 포커스를 받으면 여는 설명(aria-describedby).
    D.addEventListener('focusin', function (event) {
      var btn = critTriggerOf(event.target);
      if (btn) {
        if (critPop.btn === btn && critPop.el && !critPop.el.hidden) { W.clearTimeout(critPop.hideTimer); return; }
        critPopShow(btn, false);
        return;
      }
      if (critPop.el && critPop.el.contains(event.target)) { W.clearTimeout(critPop.hideTimer); return; }
      if (critPop.btn) critPopClose();
    });
    D.addEventListener('focusout', function (event) {
      if (!critPop.btn || !critPop.el || critPop.el.hidden) return;
      var target = event.target, to = event.relatedTarget;
      var btn = critTriggerOf(target);
      var inside = (btn && btn === critPop.btn) || (target && critPop.el.contains(target));
      if (!inside) return;
      if (to && ((critPop.btn && critPop.btn.contains(to)) || critPop.el.contains(to))) return;
      critPopClose();
    });

    // 클릭·탭: 핀 고정 토글. 바깥 클릭은 pointerdown 에서 닫는다.
    D.addEventListener('pointerdown', function (event) {
      if (!critPop.btn) return;
      var target = event.target;
      if (target && target.closest && (target.closest('#reportCriteria2026Public [data-a1-crit-info]') || (critPop.el && critPop.el.contains(target)))) return;
      critPopClose();
    }, true);
    D.addEventListener('click', function (event) {
      var btn = critTriggerOf(event.target);
      if (btn) {
        if (critPop.btn === btn && critPop.pinned) { critPopClose(); return; }
        critPopShow(btn, true);
        return;
      }
      if (critPop.btn && !(critPop.el && critPop.el.contains(event.target))) critPopClose();
    });

    // Esc · 스크롤 · 리사이즈 · 페이지 이탈
    D.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' && event.key !== 'Esc') return;
      if (!critPop.btn) return;
      var btn = critPop.btn;
      critPopClose();
      try { if (btn.isConnected) btn.focus({ preventScroll: true }); } catch (e) { /* noop */ }
    });
    W.addEventListener('scroll', function () {
      if (!critPop.btn) return;
      if (Date.now() - critPop.shownAt < 150) return; // 포커스 이동으로 생긴 스크롤은 무시
      critPopClose();
    }, true);
    W.addEventListener('resize', function () { if (critPop.btn) critPopClose(); });
    W.addEventListener('pagehide', function () { if (critPop.btn) critPopClose(); });
  }

  /* ────────────────────────── 탭 · 연도 탭 ────────────────────────── */
  function setTab(tab, fromUser) {
    if (['basic', 'measures', 'history'].indexOf(tab) < 0) tab = 'basic';
    st.tab = tab;
    var grid = $('reportA1Grid');
    if (grid && grid.dataset.a1Tab !== tab) grid.dataset.a1Tab = tab;
    var tabs = $('reportA1Tabs');
    if (tabs) {
      Array.prototype.forEach.call(tabs.querySelectorAll('button[data-a1-tab-btn]'), function (b) {
        b.setAttribute('aria-selected', String(b.dataset.a1TabBtn === tab));
      });
    }
    updateMiniBar();
    syncDockMeasures();
    if (fromUser && isMobile()) {
      var bar = $('reportA1MiniBar');
      var top = (bar && bar.dataset.a1Show === 'true') ? bar : $('reportA1Tabs');
      if (top) top.scrollIntoView({ block: 'start', behavior: 'auto' });
    }
  }

  /* ──────────────── 하단 빠른 메뉴 · #reportDetailJumps ‘3기준·8분야’ ──────────────── */
  // #70185: 기본정보 다음·역대자료 앞에 ‘3기준·8분야’를 붙인다.
  //  - 모바일(<1100px): A안 measures 탭으로 전환하고 상단으로 스크롤
  //  - 데스크탑(≥1100px): 가운데 3기준·8분야 열로 이동(상단 정렬) + 잠시 강조
  //  - Lv.0: measures 잠금 카드를 보여 준다(역대자료의 🔒 표식과 같은 방식).
  function ensureMeasuresEntry() {
    var jumps = $('reportDetailJumps');
    if (jumps && !jumps.querySelector('[data-a1-jump="measures"]')) {
      var link = D.createElement('a');
      link.href = '#reportA1ColCenter';
      link.setAttribute('data-a1-jump', 'measures');
      link.setAttribute('aria-label', '3기준·8분야');
      link.textContent = '3기준·8분야';
      var hist = jumps.querySelector('a[href="#reportHistory"]');
      var basic = jumps.querySelector('a[href="#reportSchoolBasics"]');
      if (hist) jumps.insertBefore(link, hist);
      else if (basic) jumps.insertBefore(link, basic.nextSibling);
      else jumps.appendChild(link);
      // 기존 바로가기 클릭 처리보다 먼저 받아(POST 아님·해시 이동 방지) A1 탭/스크롤로 잇는다.
      jumps.addEventListener('click', onMeasuresJumpClick, true);
    }
    var dock = $('reportActionDock');
    if (dock && !$('reportDockMeasures')) {
      var inner = dock.querySelector('.report-dock-inner');
      var basicBtn = $('reportDockBasic');
      var btn = D.createElement('button');
      btn.type = 'button';
      btn.id = 'reportDockMeasures';
      btn.className = 'report-dock-action';
      btn.setAttribute('aria-controls', 'reportA1ColCenter');
      btn.setAttribute('aria-label', '3기준·8분야');
      btn.innerHTML = '<span class="report-dock-glyph" aria-hidden="true">📊</span>' +
        '<span class="report-dock-label">3기준·8분야</span>';
      btn.addEventListener('click', function () { activateMeasures(); });
      if (inner && basicBtn && basicBtn.parentNode === inner) inner.insertBefore(btn, basicBtn.nextSibling);
      else if (inner) inner.insertBefore(btn, inner.firstChild);
    }
  }

  function onMeasuresJumpClick(e) {
    var a = e.target && e.target.closest ? e.target.closest('a[data-a1-jump="measures"]') : null;
    if (!a) return;
    if (e.preventDefault) e.preventDefault();
    if (e.stopPropagation) e.stopPropagation();
    activateMeasures();
  }

  function activateMeasures() {
    if (!isReport() || !st.built) return;
    if (isMobile()) {
      setTab('measures', true);
      syncDockMeasures();
      return;
    }
    var center = $('reportA1ColCenter');
    if (!center) return;
    if (st.tab !== 'measures') setTab('measures');
    var reduce = false;
    try { reduce = !!(W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (err) { /* noop */ }
    try { center.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }); }
    catch (err) { try { center.scrollIntoView(); } catch (err2) { /* noop */ } }
    if (center.classList.contains('a1-jump-flash')) center.classList.remove('a1-jump-flash');
    // 같은 프레임에 다시 붙이면 강조가 다시 시작된다.
    void center.offsetWidth;
    center.classList.add('a1-jump-flash');
    if (st.flashTimer) clearTimeout(st.flashTimer);
    st.flashTimer = setTimeout(function () { center.classList.remove('a1-jump-flash'); st.flashTimer = null; }, 1500);
    syncDockMeasures();
  }

  function syncDockMeasures() {
    var btn = $('reportDockMeasures');
    if (!btn) return;
    var locked = String(st.tier < 1);
    if (btn.dataset.locked !== locked) btn.dataset.locked = locked;
    var label = st.tier < 1 ? '3기준·8분야 · Lv.1 잠금' : '3기준·8분야';
    if (btn.getAttribute('aria-label') !== label) btn.setAttribute('aria-label', label);
    var pressedNow = isMobile() && st.tab === 'measures';
    var pressed = String(pressedNow);
    if (btn.getAttribute('aria-pressed') !== pressed) btn.setAttribute('aria-pressed', pressed);
    // 하단 메뉴의 눌림 표시는 한 줄에 하나만 보이게: 3기준·8분야가 눌린 동안 기본정보·역대자료의 눌림을 잠시 끈다.
    ['reportDockBasic', 'reportDockHistory'].forEach(function (id) {
      var other = $(id);
      if (!other) return;
      if (pressedNow) {
        if (other.dataset.a1PressedBefore == null) other.dataset.a1PressedBefore = other.getAttribute('aria-pressed') || 'false';
        if (other.getAttribute('aria-pressed') !== 'false') other.setAttribute('aria-pressed', 'false');
      } else if (other.dataset.a1PressedBefore != null) {
        var prev = other.dataset.a1PressedBefore;
        delete other.dataset.a1PressedBefore;
        // 그사이 기본정보·역대자료가 직접 선택됐으면 되돌리지 않는다.
        if (prev === 'true' && other.getAttribute('aria-pressed') === 'false') other.setAttribute('aria-pressed', 'true');
      }
    });
  }

  function setYearTab(value, opts) {
    opts = opts || {};
    var b = bridge();
    if (!b || typeof b.ensureYear !== 'function') return;
    st.yearTab = value;
    if (typeof value === 'number') st.centerYear = value;
    var details = D.querySelectorAll('#historyYears > details');
    Array.prototype.forEach.call(details, function (d) {
      var year = Number(d.dataset.year);
      var want = value === 'all' || year === value;
      if (want) {
        if (!d.open) { st.expectToggle.set(year, true); d.open = true; }
        try { b.ensureYear(year, { open: true, url: !!opts.url }); } catch (e) { /* 기존 렌더러 오류는 legacy가 처리 */ }
      } else if (d.open) {
        st.expectToggle.set(year, false); d.open = false;
      }
    });
    syncYearTabUI();
  }

  function onYearToggle(e) {
    var d = e.target;
    if (!d || d.tagName !== 'DETAILS' || !d.dataset || !d.dataset.year) return;
    var year = Number(d.dataset.year);
    if (st.expectToggle.has(year) && st.expectToggle.get(year) === d.open) {
      st.expectToggle.delete(year);
      return;
    }
    if (d.open === false && st.yearTab === year) {
      // 활성 연도 탭의 본문은 항상 보이도록 되돌린다(탭 UI와 일관성).
      st.expectToggle.set(year, true); d.open = true; return;
    }
    if (d.open === false && st.yearTab === 'all') {
      // 전체 탭에서도 하나를 접으면 다시 펼쳐 목록을 유지한다.
      st.expectToggle.set(year, true); d.open = true; return;
    }
    // 사용자가 다른 연도를 펼쳤다: 모두 펼쳐졌으면 '전체', 하나만 남았으면 그 연도.
    var openYears = [];
    Array.prototype.forEach.call(D.querySelectorAll('#historyYears > details'), function (x) { if (x.open) openYears.push(Number(x.dataset.year)); });
    if (openYears.length === YEARS.length) st.yearTab = 'all';
    else if (openYears.length === 1) st.yearTab = openYears[0];
    syncYearTabUI();
    schedule();
  }

  function syncYearTabUI() {
    var box = $('reportA1YearTabs');
    if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll('button[data-a1-year]'), function (b) {
      var sel = String(st.yearTab) === b.dataset.a1Year;
      b.setAttribute('aria-selected', String(sel));
      b.tabIndex = sel ? 0 : -1;
    });
    // 오른쪽 연도 탭(2026·2025·2024·2023) ↔ 가운데 연도 드롭다운 양방향 동기화.
    // ‘전체’ 탭에서는 가운데 드롭다운을 마지막으로 보던 연도 그대로 둔다.
    if (typeof st.yearTab === 'number' && YEARS.indexOf(st.yearTab) >= 0) st.centerYear = st.yearTab;
    syncCenterYearUI();
  }

  /* ────────────────────────── 가운데 연도 드롭다운 ↔ 오른쪽 연도 탭 ────────────────────────── */
  // #142(석담님 2027-01-02 22:23): 「네모친 곳을 드롭다운으로 만들어서 년도별로 3기준 8분야를 확인할 수 있도록해」·
  // 「역대설문결과의 하단 년도도 3기준 8분야 드롭다운으로 동기화시켜서 띄워」 → 가운데는 선택한 연도의
  // 3기준·8분야 패널 하나만 보이고, 오른쪽 연도 탭과 서로 같은 연도를 가리킨다.
  function syncCenterYearUI() {
    var sel = $('reportA1CenterYear');
    if (sel && sel.value !== String(st.centerYear)) sel.value = String(st.centerYear);
    var host = $('reportA1CenterCharts');
    if (!host) return;
    Array.prototype.forEach.call(host.querySelectorAll(':scope > .a1-year-panel'), function (p) {
      var on = p.dataset.a1Year === String(st.centerYear);
      if (p.hidden !== !on) p.hidden = !on;
    });
  }

  function setCenterYear(year, opts) {
    opts = opts || {};
    year = Number(year);
    if (YEARS.indexOf(year) < 0) year = 2026;
    var changed = String(st.centerYear) !== String(year);
    st.centerYear = year;
    if (changed) {
      // 연도를 바꾸면 3기준·8분야 연결 필터는 해제한다(오른쪽 연도 탭 클릭과 같은 규칙).
      if (st.filter) st.filter = null;
      setYearTab(year, { url: true, user: !!opts.user });
    }
    syncCenterYearUI();
    schedule();
  }

  /* ────────────────────────── 검색 ────────────────────────── */
  function setSearch(raw) {
    raw = String(raw == null ? '' : raw).trim();
    if (st.searchRaw === raw) return;
    st.searchRaw = raw;
    st.search = raw.toLocaleLowerCase('ko-KR');
    schedule();
  }

  function applySearch() {
    var raw = st.searchRaw;
    for (var i = 0; i < YEARS.length; i++) {
      var year = YEARS[i];
      var body = yearBody(year);
      if (!body) continue;
      if (body.dataset.a1Q === raw) continue;
      var input = body.querySelector('#questionSearch-' + year);
      if (!input) continue;
      body.dataset.a1Q = raw;
      if (input.value !== raw) input.value = raw;
      try { input.dispatchEvent(new Event('input', { bubbles: true })); }
      catch (e) { /* noop */ }
    }
    updateSearchStatus();
  }

  function updateSearchStatus() {
    var el = $('reportA1SearchStatus');
    if (!el) return;
    if (!st.searchRaw) { if (!el.hidden) el.hidden = true; el.textContent = ''; return; }
    var n = 0, years = visibleYears();
    for (var i = 0; i < years.length; i++) {
      var body = yearBody(years[i]);
      if (!body) continue;
      var rows = body.querySelectorAll('.question-row');
      for (var j = 0; j < rows.length; j++) if (!rows[j].classList.contains('a1-row-hidden')) n++;
    }
    el.hidden = false;
    el.textContent = n ? ('‘' + st.searchRaw + '’ 검색 결과 ' + n + '문항') : ('‘' + st.searchRaw + '’와 맞는 문항이 없습니다.');
  }

  /* ────────────────────────── 3기준·8분야 → 연결 문항 ────────────────────────── */
  function pickMeasure(year, key) {
    if (!LABEL[key] || !LINK[String(year)] || !linkFor(year, key).length) return;
    var same = st.filter && st.filter.year === year && st.filter.key === key;
    if (same) { clearFilter(); return; }
    st.filter = { year: year, key: key, label: LABEL[key], kind: KIND[key] };
    setYearTab(year, { url: true, user: true });
    if (isMobile()) setTab('history');
    st.pendingScroll = true;
    schedule();
  }

  function clearFilter() {
    st.filter = null;
    schedule();
  }

  function applyFilter() {
    var f = st.filter;
    var host = $('reportA1CenterCharts');

    if (host) {
      Array.prototype.forEach.call(host.querySelectorAll('button.beagu-domain-bar, button.a1-link-btn:not([disabled])'), function (btn) {
        var on = !!f && btn.dataset.a1Year === String(f.year) && btn.dataset.a1Key === f.key;
        btn.setAttribute('aria-pressed', String(on));
      });
      Array.prototype.forEach.call(host.querySelectorAll('.db-topic[data-a1-key]'), function (topic) {
        var on = !!f && topic.dataset.a1Year === String(f.year) && topic.dataset.a1Key === f.key;
        topic.classList.toggle('a1-selected', on);
      });
    }

    var total = 0;
    for (var i = 0; i < YEARS.length; i++) {
      var year = YEARS[i];
      var body = yearBody(year);
      if (!body) continue;
      var qset = f && f.year === year ? new Set(linkFor(year, f.key)) : null;
      var rows = body.querySelectorAll('.question-row');
      for (var j = 0; j < rows.length; j++) {
        var row = rows[j];
        var codeEl = row.querySelector('.question-code');
        var code = codeEl ? String(codeEl.textContent || '').trim().split('.')[0] : '';
        var linked = !!(qset && qset.has(code));
        var hide = !!(qset && !linked);
        if (row.classList.contains('a1-row-hidden') !== hide) row.classList.toggle('a1-row-hidden', hide);
        if (row.classList.contains('a1-linked') !== linked) row.classList.toggle('a1-linked', linked);
        if (linked) total++;
      }
      var groups = body.querySelectorAll('.category-group');
      for (var g = 0; g < groups.length; g++) {
        var any = false;
        var gs = groups[g].querySelectorAll('.question-row');
        for (var k = 0; k < gs.length; k++) if (!gs[k].classList.contains('a1-row-hidden')) { any = true; break; }
        var hideG = !!qset && !any;
        if (groups[g].classList.contains('a1-group-hidden') !== hideG) groups[g].classList.toggle('a1-group-hidden', hideG);
      }
    }

    var bar = $('reportA1FilterBar');
    if (bar) {
      if (f) {
        var text = '‘' + f.label + '’ 연결 문항 · ' + f.year + '년 · ' + total + '문항';
        if (bar.hidden) bar.hidden = false;
        var span = bar.querySelector('.a1-filter-text');
        if (!span) {
          bar.replaceChildren();
          span = D.createElement('span'); span.className = 'a1-filter-text';
          var btn = D.createElement('button'); btn.type = 'button'; btn.id = 'reportA1FilterClear'; btn.textContent = '전체 문항 보기';
          btn.addEventListener('click', clearFilter);
          bar.appendChild(span); bar.appendChild(btn);
        }
        if (span.textContent !== text) span.textContent = text;
      } else if (!bar.hidden) {
        bar.hidden = true; bar.replaceChildren();
      }
    }
  }

  /* ────────────────────────── 가운데 차트 옮기기 · 장식 ────────────────────────── */
  // #140(석담님 2027-01-02 20:46 「2026, 2025, 2024, 2023 모두 볼 수 있게 하되 2026을 기본으로 펼쳐놓아」):
  // 가운데 분야별 지수는 연도별 접힘/펼침(details.a1-year-panel) 4개다.
  //  - 2026년만 기본 펼침, 나듬 연도는 접어 둔다(누르면 펼쳐진다).
  //  - 2024·2023년은 공개 승인된 분야별 지수가 없다(자료는 백분위만 있다) → 「자료 없음」을 사실대로 적는다.
  var CHART_YEARS = [2026, 2025, 2024, 2023];
  // #142: 4개 연도 접힘(details) 아코디언 → 연도 드롭다운(#reportA1CenterYear)이 고른 연도의 패널 하나만 보인다.
  //  - 패널은 section.a1-chart-card.a1-year-panel(내용 컨테이너). 선택되지 않은 해는 hidden.
  //  - 2026: B안(kr3x8, 3기준+8분야) 또는 R4(d50, 분야별 지수). 2025: 분야별 지수 8행. 2024·2023: 소급 점수 적재 전 + 연결 문항 목록.
  function yearPanel(year) {
    var host = $('reportA1CenterCharts');
    if (!host) return null;
    var sel = ':scope > .a1-year-panel[data-a1-year="' + year + '"]';
    var panel = host.querySelector(sel);
    if (panel) return panel;
    panel = D.createElement('section');
    panel.className = 'a1-chart-card a1-year-panel approved-summary';
    panel.dataset.a1Year = String(year);
    panel.dataset.a1Chart = 'measures';
    panel.setAttribute('aria-label', year + '년 3기준·8분야');
    if (year !== Number(st.centerYear)) panel.hidden = true;
    var body = D.createElement('div');
    body.className = 'a1-year-body';
    panel.appendChild(body);
    // 연도 순서: 2026 → 2025 → 2024 → 2023
    var next = null, nodes = host.querySelectorAll(':scope > .a1-year-panel');
    for (var i = 0; i < nodes.length; i++) {
      if (Number(nodes[i].dataset.a1Year) < year) { next = nodes[i]; break; }
    }
    if (next) host.insertBefore(panel, next); else host.appendChild(panel);
    return panel;
  }
  function markYearEmpty(year, text) {
    var panel = yearPanel(year);
    if (!panel) return;
    var body = panel.querySelector('.a1-year-body');
    if (body.querySelector('.beagu-report-domain-chart')) return;
    var p = body.querySelector('.a1-year-empty');
    if (!p) {
      body.replaceChildren();
      p = D.createElement('p');
      p.className = 'a1-year-empty';
      body.appendChild(p);
    }
    if (p.textContent !== text) p.textContent = text;
  }
  function orderYearPanels(host) {
    var cur = [];
    Array.prototype.forEach.call(host.children, function (n) {
      if (n.classList && n.classList.contains('a1-year-panel')) cur.push(Number(n.dataset.a1Year));
    });
    var same = cur.length === CHART_YEARS.length && cur.every(function (v, i) { return v === CHART_YEARS[i]; });
    if (same) return;
    CHART_YEARS.forEach(function (y) {
      var p = host.querySelector(':scope > .a1-year-panel[data-a1-year="' + y + '"]');
      if (p) host.appendChild(p);
    });
  }

  /* ── 연도별 3기준·8분야 연결 항목 (#142) ──
     - 2026 R4·2025 차트에는 기준별 학교 점수가 없다 → 3기준은 점수 없이 연결 버튼으로 얹는다.
     - 2024·2023은 개별 학교 소급 점수가 아직 없다 → 지어내지 않고 「인계 대기 중」과 연결 버튼만 둔다.
     - 닷이 학교별 2023·2024 소급 점수를 인계하면 아래 데이터 슬롯에 그대로 꽂혀 점수가 함께 보인다. */
  function escHtml(v) {
    return String(v).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; });
  }

  /* ────────────────────────── 2023·2024 개별 학교 소급 점수 데이터 슬롯 (#142) ────────────────────────── */
  // 닷 인계 확정 형식(#2946·#2947 · 2027-01-02 22:43): RETRO-20261229-v1
  //   파일 retro_2023.json(2,897행)·retro_2024.json(3,028행) · 상위 { method:'RETRO-20261229-v1', year, rows }
  //   각 행 { school_code(7자리), T, J, P, D01…D08 } — 숫자(0~100, 높을수록 부담) 또는 null.
  // ★ #2946·#2947 규칙:
  //   1) 전체 JSON을 웹에 공개하지 않는다. 인증·레벨 API가 해당 학교·연도의 지표만 내려주면 그 값을 이 슬롯에 넣는다.
  //      (정적 공개 파일로 싣지 않는다 · 2026용 validBurden26 완화 없음 · 2023·2024 전용 분기)
  //   2) 2023 D06·D07·D08 / 2024 D06·D08 → 「해당 연도 미조사」
  //   3) 조사했지만 학교 유효 자료가 없는 null → 「학교 자료 없음」 (백분위는 조건으로 두지 않는다)
  //   4) 실제 0점 → 반드시 0점으로 표시 (null→0 금지, 0 누락 금지)
  //   5) 구성 문항이 달라진 연도 사이에 상승/하락 화살표(↑↓)를 붙이지 않는다
  //   6) 기준·분야 클릭 필터는 그 해 산입 문항으로 — rubric이 오면 y.rubric(또는 window.BeaguReportRetroRubric)을
  //      먼저 쓰고, 없으면 기존 승인 문항 연결표(LINK)를 쓴다.
  // 슬롯에 넣는 방법(셋 다 허용, 로더가 정규화한다):
  //   ① window.BeaguReportRetroSchools = [{ method, year, rows:[{school_code, T, …}] }, …]   ← 닷 인계 형식
  //   ② window.BeaguReportRetroSchools = { method, years: { '2023': {year, rows}, '2024': {year, rows} } }
  //   ③ 페이지의 <script type="application/json" id="beaguReportRetroSchools">…</script> · 또는 BeaguReportA1.setRetroSchools(data)
  //   행은 전체 rows(2,897행)일 수도, API가 추린 이 학교 행 1개일 수도 있다 — school_code/school_id로 찾는다.
  var RETRO_YEARS = [2023, 2024];
  // #2946·#2947: 그 해에 아예 묻지 않은(미조사) 분야 — 데이터의 unmeasured가 이기고, 없으면 이 고정 목록을 쓴다.
  var RETRO_UNMEASURED = { '2023': ['D06', 'D07', 'D08'], '2024': ['D06', 'D08'] };

  // 잠금·다른 학교로 바뀌면 앞서 받은 소급 슬롯을 비운다(보호 자료를 메모리에 남기지 않는다).
  function clearRetroSlot() {
    if (!W.BeaguReportRetroSchools) return;
    try { delete W.BeaguReportRetroSchools; } catch (e) { W.BeaguReportRetroSchools = undefined; }
  }

  function retroSlot() {
    var raw = W.BeaguReportRetroSchools;
    if (!raw) {
      var el = $('beaguReportRetroSchools');
      if (el && String(el.type || '').toLowerCase() === 'application/json') {
        try { raw = JSON.parse(el.textContent || ''); } catch (e) { raw = null; }
      }
    }
    return (raw && typeof raw === 'object') ? raw : null;
  }

  function retroIndex() {
    var raw = retroSlot();
    if (!raw) return null;
    var map = {};
    function addYear(key, obj) {
      if (!obj || typeof obj !== 'object') return;
      if (Array.isArray(obj)) obj = { rows: obj };
      var year = Number(obj.year != null ? obj.year : key);
      if (RETRO_YEARS.indexOf(year) < 0) return;
      var rows = Array.isArray(obj.rows) ? obj.rows : null;
      if (!rows && obj.school_code != null) rows = [obj];
      var schools = (obj.schools && typeof obj.schools === 'object') ? obj.schools : null;
      if (!rows && !schools) return;
      map[String(year)] = {
        method: String(obj.method || raw.method || ''),
        rows: rows, schools: schools,
        rubric: (obj.rubric && typeof obj.rubric === 'object') ? obj.rubric : null,
        unmeasured: Array.isArray(obj.unmeasured) ? obj.unmeasured.map(String) : null
      };
    }
    if (Array.isArray(raw)) raw.forEach(function (o) { addYear(o && o.year, o); });
    else if (raw.years && typeof raw.years === 'object') {
      if (Array.isArray(raw.years)) raw.years.forEach(function (o) { addYear(o && o.year, o); });
      else Object.keys(raw.years).forEach(function (k) { addYear(k, raw.years[k]); });
    } else addYear(raw.year, raw);
    return Object.keys(map).length ? map : null;
  }

  function retroRowOf(y) {
    if (!y || !st.schoolId) return null;
    var id = String(st.schoolId);
    if (y.schools && y.schools[id] && typeof y.schools[id] === 'object') return y.schools[id];
    if (y.rows) {
      for (var i = 0; i < y.rows.length; i++) {
        var r = y.rows[i];
        if (!r || typeof r !== 'object') continue;
        var code = r.school_code != null ? r.school_code : (r.school_id != null ? r.school_id : r.schoolId);
        if (code != null && String(code) === id) return r;
      }
    }
    return null;
  }

  // 이 해의 슬롯 상태: 슬롯에 그 해 자료가 없으면 null(인계 대기). 있으면 { raw(이 학교 행 또는 null), unmeasured, method }.
  function retroYearData(year) {
    var idx = retroIndex();
    if (!idx || !idx[String(year)]) return null;
    var y = idx[String(year)];
    var unmeasured = {};
    (y.unmeasured || RETRO_UNMEASURED[String(year)] || []).forEach(function (k) { unmeasured[String(k)] = true; });
    var rub = y.rubric || (W.BeaguReportRetroRubric && typeof W.BeaguReportRetroRubric === 'object' ? W.BeaguReportRetroRubric[String(year)] : null);
    return { raw: retroRowOf(y), unmeasured: unmeasured, method: y.method, rubric: rub || null };
  }

  // 그 해·그 기준/분야의 연결(산입) 문항: rubric이 오면 rubric을 먼저 쓰고, 없으면 승인된 LINK를 쓴다.
  function rubricList(rub, key) {
    if (!rub || typeof rub !== 'object') return null;
    if (Array.isArray(rub)) {
      for (var i = 0; i < rub.length; i++) {
        var r = rub[i];
        if (!r || typeof r !== 'object') continue;
        if (String(r.key || r.code || r.measure || '') !== key) continue;
        var l = r.questions || r.items || r.questionCodes || r.q;
        if (Array.isArray(l)) return l.map(String);
      }
      return null;
    }
    var l2 = rub[key];
    if (Array.isArray(l2)) return l2.map(String);
    if (l2 && typeof l2 === 'object') {
      var l3 = l2.questions || l2.items || l2.questionCodes || l2.q;
      if (Array.isArray(l3)) return l3.map(String);
    }
    return null;
  }
  function linkFor(year, key) {
    var data = (year === 2023 || year === 2024) ? retroYearData(year) : null;
    var rub = data && data.rubric ? rubricList(data.rubric, key) : null;
    if (rub) return rub;
    return (LINK[String(year)] && LINK[String(year)][key]) || [];
  }

  function scoreText(v) {
    // #2946: 실제 0점은 「0점」으로 반드시 보인다(0을 truthy 검사로 누락하지 않는다).
    if (v === null || v === undefined) return '';
    return (Math.abs(v) < 1e-9 ? '0' : v.toFixed(1)) + '점';
  }

  function retroItem(year, key, data) {
    var label = LABEL[key];
    var linked = linkFor(year, key).length > 0;
    var state = 'none', v = null;
    if (data) {
      if (data.unmeasured && data.unmeasured[key]) state = 'unmeasured';
      else if (!data.raw) state = 'nodata';
      else {
        var val = data.raw[key];
        if (val === null || val === undefined || val === '') state = 'nodata';
        else {
          v = avgValue(val);
          state = v === null ? 'nodata' : 'value';
        }
      }
    }
    var tail = '';
    if (state === 'value') tail = '<b class="a1-link-score">' + scoreText(v) + '</b>';
    else if (state === 'unmeasured') tail = '<span class="a1-link-tag">해당 연도 미조사</span>';
    else if (state === 'nodata') tail = '<span class="a1-link-tag">학교 자료 없음</span>';
    var tip, extra = '';
    if (!linked) {
      extra = ' disabled aria-disabled="true"';
      tip = label + (state === 'value' ? ' ' + scoreText(v) : (state === 'unmeasured' ? ' — 해당 연도 미조사' : (state === 'nodata' ? ' — 학교 자료 없음' : ''))) + ' — ' + year + '년 연결 문항 없음';
    } else {
      extra = ' aria-pressed="false"';
      tip = label + (state === 'value' ? ' ' + scoreText(v) : (state === 'unmeasured' ? ' — 해당 연도 미조사' : (state === 'nodata' ? ' — 학교 자료 없음' : ''))) + ' — 연결된 설문 문항 보기';
    }
    return '<button type="button" class="a1-link-btn' + (state === 'value' ? ' a1-link-scored' : '') + '" data-a1-key="' + key + '" data-a1-year="' + year + '"' + extra +
      ' title="' + escHtml(tip) + '" aria-label="' + escHtml(tip) + '">' + escHtml(label) + tail + '</button>';
  }

  function linkButtons(year, keys) {
    return keys.map(function (key) { return retroItem(year, key, null); }).join('');
  }

  function linkListMarkup(year) {
    var data = retroYearData(year);
    var head = data
      ? '<p class="a1-retro-note">' + year + '년 개별 학교 소급 점수 · 0~100점, 높을수록 부담' + (data.method ? ' · ' + escHtml(data.method) : '') + '</p>'
      : '<p class="a1-year-none">' + year + '년 개별 학교 소급 점수는 인계 대기 중입니다. 항목을 누르면 연결된 설문 문항을 볼 수 있습니다.</p>';
    return head +
      '<h6 class="a1-group-title">3기준</h6>' +
      '<div class="a1-link-items" role="group" aria-label="' + year + '년 3기준">' + criteriaKeys().map(function (k) { return retroItem(year, k, data); }).join('') + '</div>' +
      '<h6 class="a1-group-title">8분야</h6>' +
      '<div class="a1-link-items" role="group" aria-label="' + year + '년 8분야">' + fieldKeys().map(function (k) { return retroItem(year, k, data); }).join('') + '</div>';
  }

  // 2024·2023 패널: 슬롯에 자료가 없으면 「인계 대기 중」, 있으면 이 학교·그 해의 점수(0·null·미조사를 구분)를 그린다.
  function renderRetroPanel(year) {
    var panel = yearPanel(year);
    if (!panel) return;
    var body = panel.querySelector('.a1-year-body');
    if (body.querySelector('.beagu-report-domain-chart')) return;
    var data = retroYearData(year);
    var sig = year + '|' + (data ? (data.method + '|' + JSON.stringify(data.raw) + '|' + Object.keys(data.unmeasured).sort().join(',')) : 'none');
    var wrap = body.querySelector('.a1-retro-list');
    if (wrap && wrap.dataset.a1Sig === sig) return;
    if (!wrap) {
      wrap = D.createElement('div');
      wrap.className = 'a1-retro-list';
      body.replaceChildren(wrap);
    }
    wrap.dataset.a1Sig = sig;
    wrap.dataset.a1Year = String(year);
    wrap.innerHTML = linkListMarkup(year);
  }

  function ensureMeasureGroups(year) {
    var panel = yearPanel(year);
    if (!panel) return;
    var body = panel.querySelector('.a1-year-body');
    if (!body || !body.querySelector('.beagu-report-domain-chart') || body.querySelector('.a1-retro-list')) return;
    // 2026 B안(kr3x8) 차트는 안에 3기준·8분야 묶음과 버튼이 이미 있다.
    var bChart = !!body.querySelector('[data-kr3x8]');
    if (!bChart && !body.querySelector('.a1-crit-links')) {
      var box = D.createElement('div');
      box.className = 'a1-crit-links';
      box.innerHTML = '<h6 class="a1-group-title">3기준</h6>' +
        '<div class="a1-link-items" role="group" aria-label="' + year + '년 3기준">' + linkButtons(year, criteriaKeys()) + '</div>';
      body.insertBefore(box, body.firstChild);
    }
    if (!bChart && !body.querySelector('.a1-fields-title')) {
      var chart = body.querySelector('.beagu-report-domain-chart');
      var legend = body.querySelector('.a1-avg-legend');
      var anchor = (legend && legend.parentNode === body) ? legend : chart;
      var h = D.createElement('h6');
      h.className = 'a1-group-title a1-fields-title';
      h.textContent = '8분야';
      if (anchor && anchor.parentNode === body) body.insertBefore(h, anchor);
    }
  }

  function tidyApprovedSummary(sum) {
    if (!sum) return;
    var meaningful = sum.querySelector('.summary-metric, .beagu-report-domain-chart, .db-topic, .beagu-report-outcomes-grid, .school-compare-grid');
    var keep = false;
    if (meaningful && !meaningful.classList.contains('beagu-report-domain-chart')) keep = true;
    if (sum.querySelector('.summary-metric')) keep = true;
    if (sum.hasAttribute('data-a1-empty') !== String(!keep)) sum.setAttribute('data-a1-empty', String(!keep));
  }

  function syncCenterCharts(s) {
    var host = $('reportA1CenterCharts');
    if (!host) return;
    if (st.tier < 1) {
      if (host.childNodes.length) host.replaceChildren();
      if (!host.hidden) host.hidden = true;
      return;
    }
    // 권한 하락·철회·만료·탭 숨김 등으로 기존 렌더러가 2026 차트를 비우면(state.kr3x8·domains26 없음)
    // 옮겨 둔 2026 차트도 즉시 치운다. 보호 자료를 화면에 남기지 않는다.
    var legacy2026 = !!(s && (s.kr3x8 || s.domains26));
    if (!legacy2026) {
      var slot26 = host.querySelector('.a1-year-panel[data-a1-year="2026"] .a1-year-body');
      if (slot26) slot26.replaceChildren();
    }
    for (var i = 0; i < 2; i++) {
      var year = [2026, 2025][i];
      if (year === 2026 && !legacy2026) continue;
      var body = yearBody(year);
      var sum = body ? body.querySelector('#approvedSummary-' + year) : null;
      var chart = sum ? sum.querySelector('.beagu-report-domain-chart') : null;
      if (!chart) continue;
      var panel = yearPanel(year);
      var slot = panel.querySelector('.a1-year-body');
      if (chart.parentNode !== slot) {
        slot.replaceChildren(chart);
        decorateChart(panel, year);
      }
      tidyApprovedSummary(sum);
    }
    var chart2026 = !!host.querySelector('.a1-year-panel[data-a1-year="2026"] .beagu-report-domain-chart');
    var chart2025 = !!host.querySelector('.a1-year-panel[data-a1-year="2025"] .beagu-report-domain-chart');
    var has = chart2026 || chart2025;
    if (!has) {
      var panels = host.querySelectorAll(':scope > .a1-year-panel');
      for (var x = 0; x < panels.length; x++) panels[x].remove();
    } else {
      // 4개 연도 모두 패널을 둔다: 차트가 없는 2026·2025는 「자료 없음」/「확인 중」,
      // 2024·2023은 개별 학교 소급 점수가 아직 없어 지어내지 않고 연결 문항 목록만 보여 준다.
      if (!chart2026) markYearEmpty(2026, '자료 없음');
      if (!chart2025) {
        var waiting = ['idle', 'loading'].indexOf(String(st.historyStatus || '')) >= 0;
        markYearEmpty(2025, waiting ? '확인 중' : '자료 없음');
      }
      renderRetroPanel(2024);
      renderRetroPanel(2023);
      ensureMeasureGroups(2026);
      ensureMeasureGroups(2025);
      orderYearPanels(host);
    }
    if (host.hidden === has) host.hidden = !has;
    syncCenterYearUI();
    var empty = $('reportA1CenterEmpty');
    if (empty) {
      if (has) { empty.hidden = true; empty.replaceChildren(); }
      else {
        empty.hidden = false;
        var msg = st.latestLoading ? '3기준·8분야 부담 지수를 불러오는 중입니다.' :
          (st.demo ? '미리보기에는 실제 학교의 보호 통계가 포함되지 않습니다.' : '이 학교에는 아직 공개 승인된 3기준·8분야 부담 지수가 없습니다. 공개 범위가 확인되면 이곳에 표시됩니다.');
        if (empty.textContent !== msg) empty.textContent = msg;
      }
    }
  }

  /* ────────────────────────── 전국 평균 비교 (주황/초록 · 세로선) ────────────────────────── */
  function avgValue(v) {
    if (v === null || v === undefined || v === '') return null;
    v = Number(v);
    return (isFinite(v) && v >= 0 && v <= 100) ? v : null;
  }
  function dynamicAverage(year, key) {
    var ov = st.avgDynamic && st.avgDynamic[String(year)];
    if (!ov || !Object.prototype.hasOwnProperty.call(ov, key)) return null;
    return avgValue(ov[key]);
  }
  // 비교 평균: ① 행에 붙은 동적 값(data-national-average) ② 등록된 동적 평균 ③ 전국 평균 상수
  //  n(유효 학교 수)은 상수 평균에 붙은 값만 쓴다. 동적 평균에는 같은 판본의 n이 없으니 지어내지 않고 비운다.
  function r4NationalAverage(key) {
    var base = avgValue(NATIONAL_AVG_2026_R4[key]);
    if (base === null) return null;
    var n = NATIONAL_N_2026_R4[key];
    return { value: base, dynamic: false, n: (isFinite(n) && n > 0) ? n : null };
  }
  function nationalAverage(year, key, el) {
    if (el && el.getAttribute) {
      var own = avgValue(el.getAttribute('data-national-average'));
      if (own !== null) return { value: own, dynamic: true, n: null };
      // 2026 R4 분야별 지수 막대는 B안과 다른 산식의 R4 전국 평균 표를 쓴다(섞지 않는다).
      if (el.getAttribute('data-a1-avg-set') === 'r4') return String(year) === '2026' ? r4NationalAverage(key) : null;
    }
    var dyn = dynamicAverage(year, key);
    if (dyn !== null) return { value: dyn, dynamic: true, n: null };
    var table = NATIONAL_AVG[String(year)];
    var base = table ? avgValue(table[key]) : null;
    if (base === null) return null;
    var nTable = NATIONAL_N[String(year)];
    var n = nTable && isFinite(nTable[key]) && nTable[key] > 0 ? nTable[key] : null;
    return { value: base, dynamic: false, n: n };
  }
  function clearAvgDecoration(el) {
    if (!el) return;
    Array.prototype.forEach.call(el.querySelectorAll('.a1-avg-line, .a1-avg-label'), function (n) { n.remove(); });
    el.classList.remove('a1-bar-above', 'a1-bar-below');
    el.removeAttribute('data-a1-compare');
  }
  function applyNationalAverage(el, year, key) {
    if (!el) return false;
    clearAvgDecoration(el);
    var track = el.querySelector('.beagu-domain-track');
    var avg = nationalAverage(year, key, el);
    // 점수나 비교할 평균이 없으면 거짓 비교를 하지 않고 기존 파랑 막대를 그대로 둔다.
    if (!track || !avg) return false;
    var raw = track.getAttribute('aria-valuenow');
    var value = (raw === null || raw === '') ? NaN : Number(raw);
    if (!isFinite(value) || value < 0 || value > 100) return false;
    // 모든 점수는 높을수록 부담이 크다: 전국 평균보다 크면 주황, 같거나 낮으면 초록.
    var above = value > avg.value;
    el.classList.add(above ? 'a1-bar-above' : 'a1-bar-below');
    el.setAttribute('data-a1-compare', above ? 'above' : 'below');
    var avgText = avg.value.toFixed(1);
    var n = avg.n;
    var nText = n ? ' (n ' + n + ')' : '';
    var nAria = n ? ' (유효 학교 ' + n + '곳)' : '';
    var verdict = above ? '평균보다 부담 큼' : '평균 이하';
    var line = D.createElement('span');
    line.className = 'a1-avg-line';
    line.setAttribute('aria-hidden', 'true');
    line.style.left = avg.value.toFixed(2) + '%';
    line.setAttribute('data-a1-avg', avg.value.toFixed(2));
    if (n) line.setAttribute('data-a1-avg-n', String(n));
    track.appendChild(line);
    var label = D.createElement('span');
    label.className = 'a1-avg-label';
    label.textContent = '전국 평균 ' + avgText + '점' + nText;
    if (n) {
      label.setAttribute('data-a1-avg-n', String(n));
      var avgSource = (el.dataset && el.dataset.a1AvgSet === 'r4') ? NATIONAL_AVG_SOURCE_R4 : (NATIONAL_AVG_SOURCE[String(year)] || '전국 평균');
      label.title = '전국 평균 ' + avgText + '점 · 유효 학교 수 n ' + n + ' (' + avgSource + ')';
    }
    if (track.parentNode) track.parentNode.insertBefore(label, track.nextSibling);
    var sentence = LABEL[key] + ' ' + value.toFixed(1) + '점, 전국 평균 ' + avgText + '점' + nAria + ', ' + verdict;
    if (el.tagName === 'BUTTON') el.setAttribute('aria-label', sentence + ' · 연결된 설문 문항 보기');
    track.setAttribute('aria-label', sentence);
    return true;
  }
  // v2.02.45c(석담님 2027-01-02 01:27 「텍스트는 팝오버나 토글같은 걸로 요약해서 정리해」):
  // 아주 작은 안내 텍스트를 통째로 늘어놓지 않는다. 핵심 범례(주황·초록·세로선 한 줄)만 남기고,
  // 전국 평균 출처와 n 안내(긴 설명)는 기본 접힘 <details> 토글 안에 원문 그대로 보존한다.
  function legendNote(year, variant) {
    if (variant === 'r4' && String(year) === '2026') {
      var parts = fieldKeys().map(function (k) { return LABEL[k] + ' n ' + NATIONAL_N_2026_R4[k].toLocaleString('ko-KR'); });
      return '괄호 안 n은 그 분야의 전국 평균에 쓰인 유효 학교 수입니다. 분야마다 n이 다릅니다(' + parts.join(' · ') + ').';
    }
    if (String(year) === '2026') {
      return '괄호 안 n은 그 기준·분야의 전국 평균에 쓰인 유효 학교 수입니다. 기준·분야마다 n이 다릅니다(예: 시간의 보장 n 791 · 존엄과 자율성 n 763 · 공정하고 투명한 운영 n 791).';
    }
    return '';
  }
  function ensureAvgLegend(wrap, year, variant) {
    var old = wrap.querySelector('[data-a1-avg-legend]');
    if (old) old.remove();
    var isR4 = variant === 'r4';
    var source = isR4 ? NATIONAL_AVG_SOURCE_R4 : (NATIONAL_AVG_SOURCE[String(year)] || '전국 평균');
    var note = legendNote(year, variant);
    // #140: 2025 카드 아래 길게 늘어놓던 「숫자와 주황·초록 막대는…」 설명도 지우지 않고
    // 이 접힘 토글 안으로 옮겼다(기본은 접힘).
    var badgeNote = String(year) === '2025'
      ? '<p class="a1-avg-legend-note"><b>전국·지역 참고 배지</b> 숫자와 주황·초록 막대는 우리 학교 점수(높을수록 부담)입니다. 전국 평균보다 부담이 크면 주황, 같거나 낮으면 초록입니다. ‘중간’ 같은 회색 배지는 전국·지역·비슷한 규모 학교와 견준 참고 위치로, 우리 학교 점수가 아닙니다.</p>'
      : '';
    var box = D.createElement('div');
    box.className = 'a1-avg-legend';
    box.setAttribute('data-a1-avg-legend', '');
    box.setAttribute('data-a1-avg-legend-variant', variant || '');
    box.innerHTML =
      '<div class="a1-avg-legend-head"><span class="a1-avg-legend-title">우리 학교 점수 vs 전국 평균</span></div>' +
      '<span class="a1-avg-legend-keys">' +
      '<span class="a1-lg"><i class="a1-sw a1-sw-above" aria-hidden="true"></i>평균보다 부담 큼</span>' +
      '<span class="a1-lg"><i class="a1-sw a1-sw-below" aria-hidden="true"></i>평균 이하</span>' +
      '<span class="a1-lg"><i class="a1-sw a1-sw-line" aria-hidden="true"></i>전국 평균</span>' +
      '</span>' +
      '<details class="a1-avg-legend-more">' +
        '<summary class="a1-avg-legend-toggle">평균 기준 설명 보기</summary>' +
        '<div class="a1-avg-legend-detail">' +
          '<p class="a1-avg-source"><b>전국 평균 기준</b> ' + source + '</p>' +
          (note ? '<p class="a1-avg-legend-note">' + note + '</p>' : '') +
          badgeNote +
        '</div>' +
      '</details>';
    var chart = wrap.querySelector('.beagu-report-domain-chart');
    if (chart && chart.parentNode) chart.parentNode.insertBefore(box, chart);
    else wrap.appendChild(box);
  }

  function decorateChart(wrap, year) {
    if (year === 2026) {
      var charts = wrap.querySelectorAll('[data-kr3x8]');
      for (var c = 0; c < charts.length; c++) {
        var groups = charts[c].querySelectorAll('.kr-scores');
        var plan = [criteriaKeys(), fieldKeys()];
        for (var g = 0; g < groups.length; g++) {
          var keys = plan[g] || [];
          var bars = groups[g].querySelectorAll('.beagu-domain-bar');
          for (var b = 0; b < bars.length; b++) {
            var key = keys[b]; if (!key) continue;
            var bar = bars[b];
            if (bar.dataset.a1Key === key && bar.tagName === 'BUTTON') { applyNationalAverage(bar, year, key); continue; }
            var btn = D.createElement('button');
            btn.type = 'button';
            btn.className = bar.className + ' a1-measure';
            btn.innerHTML = bar.innerHTML;
            btn.dataset.a1Key = key; btn.dataset.a1Year = String(year);
            var score = btn.querySelector('strong');
            btn.setAttribute('aria-label', LABEL[key] + (score ? ' ' + score.textContent : '') + ' · 연결된 설문 문항 보기');
            if (bar.parentNode) bar.parentNode.replaceChild(btn, bar);
            applyNationalAverage(btn, year, key);
          }
        }
      }
      // v2.02.45c(석담님 2027-01-02 01:28 「2026 분야별지수는 평균에 작대기가 없어 · 파란 주황으로 구별되지 않고」):
      // 2026년 R4 분야별 지수(.db-layout[data-domain26], data-kr3x8 없음) 막대에도 B안과 같은
      // 전국 평균 세로선(|)·주황/초록 색 판정을 적용한다. R4는 산식이 달라 R4 전국 평균 표를 따로 쓴다.
      var r4Chart = null;
      if (!charts.length) {
        r4Chart = wrap.querySelector('.beagu-report-domain-chart.db-layout[data-domain26]');
        if (r4Chart) {
          var r4topics = r4Chart.querySelectorAll('.db-topic');
          for (var q = 0; q < r4topics.length; q++) {
            var r4topic = r4topics[q];
            var r4key = FIELDS[q] ? FIELDS[q][0] : '';
            if (!r4key) continue;
            if (r4topic.dataset.a1R4Key !== r4key) r4topic.dataset.a1R4Key = r4key;
            // #142: 2026 R4 분야 행(details.d50-row)도 눌러서 오른쪽 ‘역대 설문결과’의 연결 문항을 연다.
            if (r4topic.dataset.a1Key !== r4key) r4topic.dataset.a1Key = r4key;
            if (r4topic.dataset.a1Year !== String(year)) r4topic.dataset.a1Year = String(year);
            if (r4topic.dataset.a1AvgSet !== 'r4') r4topic.dataset.a1AvgSet = 'r4';
            applyNationalAverage(r4topic, year, r4key);
          }
        }
      }
      ensureAvgLegend(wrap, year, r4Chart ? 'r4' : 'b');
    } else if (year === 2025) {
      var sections = wrap.querySelectorAll('.beagu-report-domain-chart.db-layout');
      for (var s = 0; s < sections.length; s++) {
        var topics = sections[s].querySelectorAll('.db-topic');
        for (var t = 0; t < topics.length; t++) {
          var topic = topics[t];
          var fkey = FIELDS[t] ? FIELDS[t][0] : '';
          if (!fkey) continue;
          if (topic.dataset.a1Key !== fkey) { topic.dataset.a1Key = fkey; topic.dataset.a1Year = String(year); }
          if (!topic.classList.contains('a1-measure-topic')) topic.classList.add('a1-measure-topic');
          if (!topic.querySelector('.a1-topic-jump')) {
            var jump = D.createElement('button');
            jump.type = 'button';
            jump.className = 'a1-topic-jump';
            jump.dataset.a1Key = fkey; jump.dataset.a1Year = String(year);
            jump.textContent = '연결 문항 보기 ›';
            jump.setAttribute('aria-label', LABEL[fkey] + ' 관련 설문 문항 보기');
            if (topic.tagName === 'DETAILS') { topic.appendChild(jump); }
            else topic.appendChild(jump);
          }
          applyNationalAverage(topic, year, fkey);
        }
      }
      ensureAvgLegend(wrap, year, 'p');
    }
    if (wrap.dataset.a1Decorated !== 'true') wrap.dataset.a1Decorated = 'true';
  }

  function criteriaKeys() { return CRITERIA.map(function (c) { return c[0]; }); }
  function fieldKeys() { return FIELDS.map(function (f) { return f[0]; }); }

  /* ────────────────────────── Lv.0 잠금 화면 ────────────────────────── */
  function lockMarkup(kind) {
    var names = '<ul class="a1-name-list" aria-label="3기준·8분야 항목 이름">' +
      CRITERIA.map(function (c) { return '<li class="a1-name-crit">' + c[1] + '</li>'; }).join('') +
      FIELDS.map(function (f) { return '<li>' + f[1] + '</li>'; }).join('') + '</ul>';
    if (kind === 'center') {
      return '<div class="a1-lock-box"><span class="a1-lock-badge">🔒 LV.1</span>' +
        '<strong>3기준·8분야 부담 지수는 Lv.1 인증 후 볼 수 있습니다</strong>' +
        '<p>Lv.1에서는 우리 학교의 3기준·8분야 부담 지수(0~100점, 높을수록 부담)와 연도별 분야 지수를 확인할 수 있습니다.</p>' +
        names + '</div>';
    }
    return '<div class="a1-lock-box"><span class="a1-lock-badge">🔒 LV.1</span>' +
      '<strong>역대 설문결과는 Lv.1 인증 후 볼 수 있습니다</strong>' +
      '<p>Lv.1에서는 2023~2026년 설문 문항별 우리 학교 결과와 전국·지역 비교, 학교 만족도 별점을 확인할 수 있습니다.</p>' +
      '<button type="button" class="a1-unlock" data-a1-unlock="history">Lv.1 인증하고 보기</button></div>';
  }

  function showLock() {
    var host = $('reportA1CenterCharts');
    if (host) { if (host.childNodes.length) host.replaceChildren(); if (!host.hidden) host.hidden = true; }
    var empty = $('reportA1CenterEmpty');
    if (empty) { empty.hidden = true; empty.replaceChildren(); }
    var center = $('reportA1CenterLock');
    if (center) {
      if (!center.dataset.a1Built) { center.innerHTML = lockMarkup('center'); center.dataset.a1Built = '1'; }
      if (center.hidden) center.hidden = false;
    }
    var right = $('reportA1RightLock');
    if (right) {
      if (!right.dataset.a1Built) { right.innerHTML = lockMarkup('history'); right.dataset.a1Built = '1'; }
      if (right.hidden) right.hidden = false;
    }
    ['reportA1YearTabs', 'reportA1SearchWrap', 'reportA1SearchStatus', 'reportA1FilterBar', 'reportA1CenterYearBar'].forEach(function (id) {
      var el = $(id);
      if (el && !el.hidden && id !== 'reportA1FilterBar') el.hidden = true;
      if (el && id === 'reportA1FilterBar' && !el.hidden) { el.hidden = true; el.replaceChildren(); }
    });
  }

  function showUnlocked() {
    var center = $('reportA1CenterLock');
    if (center && !center.hidden) center.hidden = true;
    if (center && center.dataset.a1Built) { center.replaceChildren(); delete center.dataset.a1Built; }
    var host = $('reportA1CenterCharts');
    if (host && !host.hidden) host.hidden = true; // syncCenterCharts가 내용 유무로 다시 켠다.
    var empty = $('reportA1CenterEmpty');
    if (empty) empty.hidden = true;
    var right = $('reportA1RightLock');
    if (right && !right.hidden) right.hidden = true;
    if (right && right.dataset.a1Built) { right.replaceChildren(); delete right.dataset.a1Built; }
    ['reportA1YearTabs', 'reportA1SearchWrap', 'reportA1CenterYearBar'].forEach(function (id) {
      var el = $(id);
      if (el && el.hidden) el.hidden = false;
    });
  }

  /* ────────────────────────── 모바일 미니 바 ────────────────────────── */
  function updateMiniBar() {
    var bar = $('reportA1MiniBar');
    if (!bar) return;
    var show = isMobile() && st.tab !== 'basic' && !($('mainContent') && $('mainContent').hidden);
    if (bar.dataset.a1Show !== String(show)) bar.dataset.a1Show = String(show);
    if (!show) return;
    var name = ($('schoolName') && $('schoolName').textContent || '').trim();
    var region = ($('regionText') && $('regionText').textContent || '').trim();
    var addr = ($('schoolAddress') && $('schoolAddress').textContent || '').trim();
    var nm = $('reportA1MiniName'), meta = $('reportA1MiniMeta');
    if (nm && nm.textContent !== name) nm.textContent = name || '학교 정보';
    var text = [region, addr].filter(Boolean).join(' · ');
    if (meta && meta.textContent !== text) meta.textContent = text;
  }

  /* ────────────────────────── 동기화 ────────────────────────── */
  function prepareHistory() {
    var hist = $('historyYears');
    if (!hist) return false;
    var had = !!hist.querySelector('details');
    if (!had) {
      var b = bridge();
      if (b && typeof b.prepare === 'function') {
        try { b.prepare(); } catch (e) { return false; }
      }
      var now = !!hist.querySelector('details');
      if (now && st.yearTab != null) {
        // 권한 변동 등으로 연도 목록이 새로 만들어졌다: 현재 탭을 다시 연다.
        setYearTab(st.yearTab, {});
      }
      return now;
    }
    return true;
  }

  function ensureCenterSource() {
    var b = bridge();
    if (!b || st.tier < 1) return;
    if ($('reportA1CenterCharts') && $('reportA1CenterCharts').querySelector('details.a1-year-panel[data-a1-year="2025"] .beagu-report-domain-chart')) return;
    try { b.ensureYear(2025, { open: false, url: false }); } catch (e) { /* noop */ }
  }

  function deriveDefaultYear(s) {
    var sel = Number(s && s.selected);
    return [2023, 2024, 2025, 2026].indexOf(sel) >= 0 ? 2026 : 2026; // A안: 최신 연도(2026) 기본
  }

  function syncPanelFromDock() {
    var main = $('mainContent');
    var panel = main && main.dataset ? main.dataset.reportPanel : undefined;
    if (panel === st.lastPanel) return;
    var prev = st.lastPanel; st.lastPanel = panel;
    if (prev === undefined) return;
    if (!isMobile() || st.tier < 1) return;
    if (panel === 'history' && st.tab !== 'history') {
      st.tab = 'history';
      var grid = $('reportA1Grid'); if (grid) grid.dataset.a1Tab = 'history';
      var tabs = $('reportA1Tabs');
      if (tabs) Array.prototype.forEach.call(tabs.querySelectorAll('button[data-a1-tab-btn]'), function (b) { b.setAttribute('aria-selected', String(b.dataset.a1TabBtn === 'history')); });
      updateMiniBar();
      var anchor = $('reportA1MiniBar');
      if (!anchor || anchor.dataset.a1Show !== 'true') anchor = $('reportA1Tabs');
      if (anchor) requestAnimationFrame(function () { anchor.scrollIntoView({ block: 'start', behavior: 'auto' }); });
      syncDockMeasures();
    } else if (panel === 'basics' && st.tab !== 'basic') {
      setTab('basic', true);
    }
  }

  function scrollForFilter() {
    if (!st.pendingScroll) return;
    st.pendingScroll = false;
    var f = st.filter;
    requestAnimationFrame(function () {
      if (!f) return;
      if (isMobile()) {
        var bar = $('reportA1MiniBar');
        var tabs = (bar && bar.dataset.a1Show === 'true') ? bar : $('reportA1Tabs');
        if (tabs) tabs.scrollIntoView({ block: 'start', behavior: 'auto' });
        else { var head0 = $('reportA1RightHead'); if (head0) head0.scrollIntoView({ block: 'start', behavior: 'auto' }); }
      } else {
        // #142: 클릭한 기준·분야의 연결 문항이 바로 눈에 오도록, 열린 해 본문의 첫 연결 문항으로 내려간다.
        var body = yearBody(f.year);
        var row = body ? body.querySelector('.question-row.a1-linked') : null;
        if (row) {
          var top = row.getBoundingClientRect().top + (W.pageYOffset || D.documentElement.scrollTop || 0) - 78;
          if (top < 0) top = 0;
          try { W.scrollTo({ top: top, behavior: 'auto' }); } catch (e) { W.scrollTo(0, top); }
        } else {
          var head = $('reportA1RightHead');
          if (head) head.scrollIntoView({ block: 'start', behavior: 'auto' });
        }
      }
    });
  }

  function sync() {
    if (st.inSync) return;
    if (!isReport()) return;
    var main = $('mainContent');
    st.inSync = true; st.dirty = false;
    try {
      ensureShell();
      if (!st.built) return;
      var b = bridge();
      var s = b && typeof b.state === 'function' ? b.state() : null;
      if (!s || !s.schoolId || main.hidden) { updateMiniBar(); syncDockMeasures(); return; }
      if (!D.documentElement.dataset.reportA1) D.documentElement.dataset.reportA1 = 'on';
      if (st.schoolId && st.schoolId !== s.schoolId) {
        // 다른 학교로 바뀌었다: 탭·검색·필터 초기화 + 앞 학교의 2023·2024 소급 슬롯 비움(다음 API 응답이 새로 채운다).
        st.yearTab = null; st.filter = null; st.centerYear = 2026; st.searchRaw = ''; st.search = '';
        clearRetroSlot();
        var input = $('reportA1Search'); if (input) input.value = '';
        var bar = $('reportA1FilterBar'); if (bar) { bar.hidden = true; bar.replaceChildren(); }
      }
      st.schoolId = s.schoolId; st.tier = Number(s.tier) || 0; st.demo = !!s.demo; st.latestLoading = !!s.latestLoading;
      st.historyStatus = String(s.historyStatus || '');

      if (st.tier < 1) {
        st.yearTab = null; st.filter = null; st.centerYear = 2026; st.searchRaw = ''; st.search = '';
        clearRetroSlot();
        showLock();
        syncPanelFromDock();
        updateMiniBar();
        syncDockMeasures();
        return;
      }
      showUnlocked();
      var hadHistory = prepareHistory();
      if (hadHistory) {
        if (st.yearTab == null) setYearTab(deriveDefaultYear(s), {});
        // 자료 로딩이 끝난 뒤 한 번 더 기존 연도 렌더러를 깨운다(학교 선택 중 렌더에서 차트가 비어 있던 경우 보정).
        var loadKey = s.schoolId + '|' + st.tier + '|' + (s.latestLoading ? '1' : '0') + '|' + (s.yearLookupError ? '1' : '0') + '|' + st.yearTab;
        if (!s.latestLoading && st.refreshKey !== loadKey && typeof b.refresh === 'function') {
          st.refreshKey = loadKey;
          try { b.refresh(); } catch (e) { /* noop */ }
        }
        ensureCenterSource();
        syncCenterCharts(s);
        syncYearTabUI();
        applySearch();
        applyFilter();
        if (st.pendingScroll) scrollForFilter();
        updateSearchStatus();
        if (st.filter) {
          // 필터가 켜져 있는데 대상 연도 본문이 아직 없으면 다시 연다.
          if (!yearBody(st.filter.year)) { setYearTab(st.filter.year, {}); }
        }
      }
      syncPanelFromDock();
      updateMiniBar();
      syncDockMeasures();
    } catch (e) {
      if (W.console && console.warn) console.warn('report A1 sync', e);
    } finally {
      st.inSync = false;
    }
    if (st.dirty) { st.dirty = false; schedule(); }
  }

  function schedule() {
    if (st.scheduled) return;
    st.scheduled = true;
    var raf = W.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    raf(function () { st.scheduled = false; sync(); });
  }

  /* ────────────────────────── 시작 ────────────────────────── */
  function boot() {
    if (!isReport()) return;
    ensureShell();
    ensureMeasuresEntry();
    bindInfoPop();
    if (st.built) D.documentElement.dataset.reportA1 = 'on';
    // unlock 버튼(동적 생성) → 기존 Lv.1 인증 흐름 재사용
    D.addEventListener('click', function (e) {
      var u = e.target.closest && e.target.closest('[data-a1-unlock]');
      if (!u) return;
      var link = D.querySelector('#reportDetailJumps a[href="#reportHistory"]');
      if (link && typeof link.click === 'function') link.click();
    });
    var main = $('mainContent');
    if (main && typeof MutationObserver === 'function') {
      var mo = new MutationObserver(function () {
        if (st.inSync) { st.dirty = true; return; }
        schedule();
      });
      mo.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'data-report-panel', 'open'] });
      if ($('historyYears')) mo.observe($('historyYears'), { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
    }
    ['beagu:level-state-change', 'beagu:participation-logged-out', 'beagu:level-state-updated', 'beagu:participation-authenticated', 'beagu:promotion-extended'].forEach(function (ev) {
      W.addEventListener(ev, schedule);
    });
    W.addEventListener('storage', schedule);
    schedule();
  }

  W.BeaguReportA1 = {
    version: VERSION,
    sync: schedule,
    openYearTab: function (y) { setYearTab(y === 'all' ? 'all' : Number(y), { user: true, url: true }); schedule(); },
    setTab: function (t) { setTab(t, true); schedule(); },
    // 응답이 분야별 전국 평균을 내려줄 때 상수 대신 그 값을 쓰게 한다(0~100 밖·비수치는 무시).
    setNationalAverages: function (year, map) {
      var y = String(year);
      if (y !== '2026' && y !== '2025') return false;
      if (!map || typeof map !== 'object') { delete st.avgDynamic[y]; schedule(); return true; }
      var clean = {}, n = 0;
      Object.keys(map).forEach(function (k) {
        if (!LABEL[k]) return;
        var v = avgValue(map[k]);
        if (v === null) return;
        clean[k] = v; n++;
      });
      if (n) st.avgDynamic[y] = clean; else delete st.avgDynamic[y];
      schedule();
      return true;
    },
    nationalAverages: NATIONAL_AVG,
    nationalNs: NATIONAL_N,
    publicCriteria2026: PUBLIC_CRITERIA_2026,
    criteriaLevels2026: CRITERIA_LEVELS_2026,
    criteriaLevelSd2026: CRITERIA_LEVEL_SD_2026,
    criteriaLevel2026: function (key, value) { return CRITERIA_LEVEL_SD_2026[key] ? criteriaLevel(key, value).label : null; },
    linkMap: LINK,
    // #142: 2023·2024 개별 학교 소급 점수 데이터 슬롯(닷 인계분을 그대로 꽂는다). null이면 비운다.
    setRetroSchools: function (data) {
      if (data === null || data === undefined) { try { delete W.BeaguReportRetroSchools; } catch (e) { W.BeaguReportRetroSchools = undefined; } }
      else W.BeaguReportRetroSchools = data;
      schedule();
      return true;
    },
    retroYearData: function (year) { return retroYearData(Number(year)); },
    retroItem: function (year, key) { return retroItem(Number(year), key, retroYearData(Number(year))); },
    retroYears: RETRO_YEARS
  };

  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})(window, document);
