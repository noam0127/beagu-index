'use strict';
/*
 * 2027-01-01 3기준·8분야 표시 명칭 통일(#2415·#2416) 계약 테스트 — 정적 + 모듈(네트워크·브라우저 없음)
 *  - 표시 명칭만 새 이름: 3기준 시간·존엄·설명 가능한 규칙과 절차 → 시간의 보장·존엄과 자율성·공정하고 투명한 운영
 *    8분야 교직관행·교직원 문화·복무관행·업무부하·조직운영·체험학습 관행·학교환경·학생·학부모 문화
 *          → 교직 자율성과 역할·교직원 관계와 문화·근무와 휴가·수업과 업무 부담·업무분장과 학교 운영·교외 체험학습·교사 근무환경·학생·학부모 관계와 대응
 *  - DB 키(T·J·P·D01~D08·D26R4_01~08·AC~BG)·산식·가중·점수·문항·레벨·공개범위와 「0~100 높을수록 부담」 방향은 바꾸지 않는다.
 *  - 구명칭은 데이터 매칭·검색 동의어로 유지한다(domainRows·matchesDomain·domainTitle·classify·지역 2026 모델 등).
 *  - 과거 자료 출처 표기(lv2-edited-column-schema.json의 2025 원본 영역명)와 DB 스냅샷(public-compare-region-directory-v1.json)은 그대로 둔다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const sha12 = p => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, p))).digest('hex').slice(0, 12);
let passed = 0;
const check = (name, cond, extra) => {
  assert.ok(cond, name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400)));
  passed += 1;
};

const OLD_DOMAINS = ['교직관행', '교직원 문화', '복무관행', '업무부하', '조직운영', '체험학습 관행', '학교환경', '학생·학부모 문화'];
const NEW_DOMAINS = ['교직 자율성과 역할', '교직원 관계와 문화', '근무와 휴가', '수업과 업무 부담', '업무분장과 학교 운영', '교외 체험학습', '교사 근무환경', '학생·학부모 관계와 대응'];
const OLD_CRITERIA = ['시간', '존엄', '설명 가능한 규칙과 절차'];
const NEW_CRITERIA = ['시간의 보장', '존엄과 자율성', '공정하고 투명한 운영'];
const DOMAIN_KEYS = ['D01', 'D02', 'D03', 'D04', 'D05', 'D06', 'D07', 'D08'];

// ── 1. school-report.html — 3기준·8분야 표시 명칭, 키 불변, 방향 문구 ──────────────
const report = read('school-report.html');
check('school-report: criteria26 새 3기준 라벨', report.includes("const criteria26=[['T','시간의 보장'],['J','존엄과 자율성'],['P','공정하고 투명한 운영']];"));
check('school-report: fields26 새 8분야 라벨',
  report.includes("const fields26=[['D01','교직 자율성과 역할'],['D02','교직원 관계와 문화'],['D03','근무와 휴가'],['D04','수업과 업무 부담'],\n    ['D05','업무분장과 학교 운영'],['D06','교외 체험학습'],['D07','교사 근무환경'],['D08','학생·학부모 관계와 대응']];"));
check('school-report: 3기준 키 T·J·P·8분야 키 D01~D08 그대로',
  ['T', 'J', 'P'].every(k => report.includes("['" + k + "','")) && DOMAIN_KEYS.every(k => report.includes("['" + k + "','")));
check('school-report: 산식 키 불변(KR-3x8·2026-DOMAIN R4)', report.includes("const burdenFormula26='KR-3x8-C1-20261227-1643';") &&
  report.includes("row.formula!=='2026-DOMAIN-Q50-BURDEN-R4'") && report.includes("row.method!=='B-2026-EDIT-20261227-v1'"));
const topicsStart = report.indexOf('    const topics=[');
const topicsEnd = report.indexOf('    ];', topicsStart);
const topicsBlock = report.slice(topicsStart, topicsEnd);
check('school-report: R4 topics 순서가 새 8분야와 같다', topicsBlock.length > 0 &&
  NEW_DOMAINS.every((label, i) => topicsBlock.includes("['" + label + "',")) &&
  NEW_DOMAINS.map(label => topicsBlock.indexOf("['" + label + "',")).every((n, i, a) => n >= 0 && (!i || n > a[i - 1])));
check('school-report: R4 topics에 구 8분야 표시 라벨 없음', !OLD_DOMAINS.some(label => topicsBlock.includes("['" + label + "',")));
check('school-report: 편집본 API 2025 영역 라벨도 새 이름',
  ["AE:'학생·학부모 관계와 대응'", "AI:'교직원 관계와 문화'", "AM:'업무분장과 학교 운영'", "AQ:'수업과 업무 부담'", "AU:'교직 자율성과 역할'", "AY:'교외 체험학습'", "BC:'근무와 휴가'", "BG:'교사 근무환경'"].every(s => report.includes(s)));
// #140(2027-01-02): R4 안내문 「…점수가 높을수록 교사 부담이 큽니다.」는 화면 작은 글씨에서 지우고
// js/beagu-report-a1-layout-v1.js ⓘ 정보 팝오버 문구로 옮겼다(문구 자체는 보존).
check('school-report: 방향 문구 보존 — 점수가 높을수록 부담',
  report.includes('점수가 높을수록 해당 기준이나 분야에서 교사 부담이 큽니다.') &&
  read('js/beagu-report-a1-layout-v1.js').includes('점수가 높을수록 교사 부담이 큽니다.') &&
  report.includes('aria-valuemin="0" aria-valuemax="100"'));
check('school-report: 3기준·8분야 묶음 제목과 그룹 순서 유지', report.includes("group('3가지 기준',criteria26)+group('8개 분야',fields26)"));
check('school-report: 분석 JS 캐시 키 갱신', report.includes('js/beagu-card-report-analysis-v1.js?v=20270103-reportdesk1'));

// ── 2. 카드 리포트 분석 모듈 — 새 명칭 표시 + 구명칭 동의어 매칭 + 키 불변 ──────────
const A = require('../js/beagu-card-report-analysis-v1.js');
check('analysis: DOMAIN_LABELS 새 8분야', JSON.stringify(A.DOMAIN_LABELS) === JSON.stringify(NEW_DOMAINS));
check('analysis: DOMAIN_OLD_LABELS 구 8분야 보존', JSON.stringify(A.DOMAIN_OLD_LABELS) === JSON.stringify(OLD_DOMAINS));
check('analysis: DOMAIN_KEYS D01~D08 불변', JSON.stringify(A.DOMAIN_KEYS) === JSON.stringify(DOMAIN_KEYS));
check('analysis: CRITERIA_LABELS 새 3기준', JSON.stringify(A.CRITERIA_LABELS) === JSON.stringify(NEW_CRITERIA));
check('analysis: CRITERIA_OLD_LABELS 구 3기준 보존', JSON.stringify(A.CRITERIA_OLD_LABELS) === JSON.stringify(OLD_CRITERIA));
check('analysis: CRITERIA_KEYS T·J·P 불변', JSON.stringify(A.CRITERIA_KEYS) === JSON.stringify(['T', 'J', 'P']));
check('analysis: 3기준 구명칭·키·새 이름 모두 같은 기준으로 찾힘',
  OLD_CRITERIA.every((o, i) => A.criteriaLabel(o) === NEW_CRITERIA[i]) &&
  NEW_CRITERIA.every((n, i) => A.criteriaLabel(n) === NEW_CRITERIA[i]) &&
  ['T', 'J', 'P'].every((k, i) => A.criteriaLabel(k) === NEW_CRITERIA[i]) &&
  A.criteriaLabel('설명가능한 규칙과 절차') === '공정하고 투명한 운영' && A.criteriaLabel('없는 기준') === '');
check('analysis: 8분야 구명칭·키·새 이름 모두 새 표시명으로',
  OLD_DOMAINS.every((o, i) => A.domainDisplayLabel(o) === NEW_DOMAINS[i]) &&
  NEW_DOMAINS.every((n, i) => A.domainDisplayLabel(n) === NEW_DOMAINS[i]) &&
  DOMAIN_KEYS.every((k, i) => A.domainDisplayLabel(k) === NEW_DOMAINS[i]) &&
  A.domainDisplayLabel('D26R4_06') === '교외 체험학습' && A.domainDisplayLabel('현장체험학습 관행') === '교외 체험학습' &&
  A.domainDisplayLabel('복무 관행') === '근무와 휴가' && A.domainDisplayLabel('기타 지표') === '기타 지표');
check('analysis: domainAliases에 구명칭 동의어 유지(새 이름으로도 조회)',
  A.domainAliases('업무분장과 학교 운영').includes('조직운영') && A.domainAliases('조직운영').includes('업무분장과 학교 운영') &&
  A.domainAliases('교사 근무환경').includes('학교환경') && A.domainAliases('교외 체험학습').includes('현장체험학습 관행') &&
  A.domainAliases('상관없음').length === 0);
check('analysis: domainTitle는 구명칭 입력도 새 표시명으로 출력', (() => {
  const oldTitle = A.domainTitle('교직관행'), newTitle = A.domainTitle('교직 자율성과 역할');
  return oldTitle === newTitle && oldTitle.includes('교직 자율성과 역할') && !oldTitle.includes('교직관행');
})());

// fixture: 서버·DB는 구명칭 라벨 그대로 내려온다(2025 영역 요약)
const metric = (label, value, extra = {}) => ({
  label, value, group: '승인된 설문 영역 요약', referenceYear: 2025, comparisonKind: 'average', domainCertified: true, ...extra
});
const oldMetrics = OLD_DOMAINS.map((label, i) => metric(label, (10 + i).toFixed(1) + '점'));
const mappedRows = A.domainRows(oldMetrics, 2025, 'Z000001');
check('analysis: domainRows — 구명칭 8분야 입력을 새 표시명 8행으로',
  mappedRows.length === 8 && mappedRows.every((r, i) => r.label === NEW_DOMAINS[i] && r.value === 10 + i && r.school === 'Z000001'));
check('analysis: domainRows — 새 이름 입력과 띄어쓴 동의어도 같은 행으로 인식',
  A.domainRows(oldMetrics.map(m => ({ ...m, label: NEW_DOMAINS[OLD_DOMAINS.indexOf(m.label)] })), 2025, 'Z').map(r => r.label).join('|') === NEW_DOMAINS.join('|') &&
  A.domainRows([metric('체험 학습 관행', '44.0점')], 2025, 'Z')[0].label === '교외 체험학습' &&
  A.domainRows([metric('현장체험학습 관행', '45.0점')], 2025, 'Z')[0].label === '교외 체험학습');
check('analysis: domainRows — 같은 분야의 구명칭·새 이름 값이 다르면 공개하지 않음(충돌)',
  A.domainRows([metric('업무부하', '20.0점'), metric('수업과 업무 부담', '30.0점')], 2025, 'Z').length === 0 &&
  A.domainRows([metric('업무부하', '20.0점'), metric('업무 부하', '20.0점')], 2025, 'Z').length === 1);
check('analysis: domainRows — 알 수 없는 라벨·다른 연도·인증 아님은 거부', A.domainRows([metric('민주적 의사결정', '10.0점')], 2025).length === 0 &&
  A.domainRows([metric('교직관행', '10.0점')], 2026).length === 0 && A.domainRows([metric('교직관행', '10.0점', { domainCertified: false })], 2025).length === 0);
const oldRow = { group: '승인된 설문 영역 요약', label: '복무관행', value: '12.0점' };
check('analysis: matchesDomain — 구명칭 행이 새 표시명 행과 일치(중복 제거 유지)',
  A.matchesDomain(oldRow, mappedRows) === true && A.matchesDomain({ ...oldRow, label: '근무와 휴가' }, mappedRows) === true &&
  A.matchesDomain({ ...oldRow, label: '복무 관행' }, mappedRows) === true && A.matchesDomain({ ...oldRow, value: '99.0점' }, mappedRows) === false &&
  A.matchesDomain({ ...oldRow, group: '편집본 공식 학교정보' }, mappedRows) === false);
check('analysis: BURDEN-RANK-2 비교는 서버 구명칭·새 이름을 같은 분야로 인정', (() => {
  const row = (label) => ({ label, value: 50, school: 'Z000001', comparison: { status: 'APPROVED', schema: 'BURDEN-RANK-2', year: 2025, label: '교직관행', school: 'Z000001', value: 50, level: 1, edition: '2025-CURATED', region: '부산', regional: '중간', national: { p: 42, label: '중간' }, size: '300~599명', sizeYear: 2024, similar: '중간' } });
  const a = A.comparisonColumns([row('교직 자율성과 역할')], 2025), b = A.comparisonColumns([row('교직관행')], 2025);
  const c = A.comparisonColumns([row('복무관행')], 2025);
  return a.region === '부산' && b.region === '부산' && c.region === null;
})());
// #140(2027-01-02): 「100점 기준 · 점수가 높을수록 교사 부담이 큽니다.」 작은 안내문은 domainMarkup에서 지우고
// A1 레이아웃의 ⓘ 정보 팝오버 문구로 옮겼다(방향 문구는 그대로 보존).
check('analysis: domainMarkup 출력은 새 표시명 + 구명칭 없음, 방향 문구는 ⓘ 팝오버로 이동', (() => {
  const html = A.domainMarkup(mappedRows);
  return NEW_DOMAINS.every(l => html.includes(l)) && !OLD_DOMAINS.some(l => html.includes('>' + l + '<')) &&
    !html.includes('100점 기준') && html.includes('aria-valuenow="10"') &&
    read('js/beagu-report-a1-layout-v1.js').includes('점수가 높을수록 교사 부담이 큽니다. 100점 기준입니다.');
})());
check('analysis: 별점 안내의 반대 방향 문구 유지', read('js/beagu-card-report-analysis-v1.js').includes('점수가 높을수록 만족도가 높으며, 2026 분야별 지수 8종(높을수록 부담)과는 방향이 반대입니다.'));

// ── 3. 지역 2026 분야별지수 모듈 — DB 구명칭 라벨을 새 표시명으로 표시 ───────────
const R = require('../js/region-personal-feed-v1.js');
check('region feed: ANALYSIS_2026_DOMAIN_LABELS 새 8분야', JSON.stringify(R.ANALYSIS_2026_DOMAIN_LABELS) === JSON.stringify(NEW_DOMAINS));
check('region feed: 공개 표 이름 불변(D26R4·region_2026)', JSON.stringify(R.ANALYSIS_2026_TABLES) === JSON.stringify({ domain: 'beagu_region_2026_domain_v1', question: 'beagu_region_2026_question_v1', option: 'beagu_region_2026_question_option_v1' }));
const regionModel = R.analysis2026DomainModel([
  { region_key: '부산', domain_key: 'D26R4_01', domain_label: '교직관행', meaning: '기존 관행을 따르라는 압력', n_schools: 90, avg_value: 42.0, low_sample: false },
  { region_key: '부산', domain_key: 'D26R4_06', domain_label: '체험학습 관행', meaning: '횟수·숙박체험·수련활동 부담', n_schools: 57, avg_value: 27.8, low_sample: false },
  { region_key: '부산', domain_key: 'D26R4_08', domain_label: '학생·학부모 문화', meaning: '민원·학생지도 시 공동 지원 부족', n_schools: 55, avg_value: 31.0, low_sample: false }
], ['부산']);
check('region feed: 모델 — DB domain_label(구명칭)은 새 표시명으로, storedLabel에 구명칭 보존',
  regionModel.get('부산').get('D26R4_01').label === '교직 자율성과 역할' && regionModel.get('부산').get('D26R4_01').storedLabel === '교직관행' &&
  regionModel.get('부산').get('D26R4_06').label === '교외 체험학습' && regionModel.get('부산').get('D26R4_08').label === '학생·학부모 관계와 대응');
check('region feed: domain_key는 그대로 D26R4_01~08',
  [...regionModel.get('부산').keys()].sort().join(',') === 'D26R4_01,D26R4_06,D26R4_08');
check('region feed: 구명칭 동의어 검색 유지', R.analysis2026DomainLabel('업무부하') === '수업과 업무 부담' &&
  R.analysis2026DomainLabel('현장체험학습 관행') === '교외 체험학습' && R.analysis2026DomainLabel('교사 근무환경') === '교사 근무환경' &&
  R.analysis2026DomainAliases('교사 근무환경').includes('학교환경') && R.analysis2026DomainAliases('상관없음').length === 0);
check('region feed: 방향 문구 보존(0~100·높을수록 부담)', read('js/region-personal-feed-v1.js').includes('0~100점 참고값으로 높을수록 해당 항목의 교사 부담이 크고'));
check('region feed: 캐시 키 20270101-tiers2(홈·검색 2쪽 — v2.02.45 전보 급지 3단계)', ['home.html', 'search.html', 'search-lv1.html'].every(p => read(p).includes('js/region-personal-feed-v1.js?v=20270101-tiers2')));

// ── 4. 검색·비교·상세 화면 모듈 ────────────────────────────────────────────────
const level = read('js/level-search.js');
check('level-search: 새 8분야 표시 목록 + 구명칭 동의어', NEW_DOMAINS.every(l => level.includes("'" + l + "'")) &&
  level.includes("['교직관행','교직 관행']") && level.includes("'현장체험학습 관행'"));
check('level-search: 2025 영역 요약 라벨을 새 표시명으로 변환해 표시', level.includes("metric.group==='2025년 조사 영역별 점수 · 응답 표본 참고'?domain2025DisplayLabel(metric.label):metric.label"));
check('level-search: 방향 문구 유지(점수가 높을수록 교사 부담이 증가합니다)', level.includes('점수가 높을수록 교사 부담이 증가합니다.'));
check('level-search: 구문 유효', (() => { new vm.Script(level); return true; })());
check('search-lv1: level-search 새 캐시 키', read('search-lv1.html').includes('js/level-search.js?v=20270101-tiers2'));

const stats = read('js/statistics-compare.js');
check('statistics-compare: 새 8분야 + 구명칭 동의어', NEW_DOMAINS.every(l => stats.includes("'" + l + "'")) && stats.includes("['교직관행','교직 관행']") && stats.includes("domainSummaryDisplayLabel(String(metric.label))"));
check('statistics-compare: 구문 유효', (() => { new vm.Script(stats); return true; })());
check('statistics.html: statistics-compare 새 캐시 키', read('statistics.html').includes('<script src="js/statistics-compare.js?v=20270101-rename38"></script>'));

const cmp = read('js/beagu-region-compare-v1.js');
check('beagu-region-compare: 새 8분야 + domain_key 기준 표시 변환', NEW_DOMAINS.every(l => cmp.includes("'" + l + "'")) &&
  cmp.includes('domainDisplayLabel(domain)') && cmp.includes("'D26R4_0' + (i + 1)") && cmp.includes("['업무부하','업무 부하']"));
check('beagu-region-compare: 구문 유효', (() => { new vm.Script(cmp); return true; })());
check('statistics.html: region-compare 캐시 키 = 파일 sha12', read('statistics.html').includes('js/beagu-region-compare-v1.js?v=' + sha12('js/beagu-region-compare-v1.js')));
check('beagu-region-compare: 방향 문구 보존(0~100 · 높을수록 교사 부담 큼)', cmp.includes('0~100 · 높을수록 교사 부담 큼'));
const dirRaw = read('data/public-compare-region-directory-v1.json');
const dir = JSON.parse(dirRaw);
check('보호 디렉터리 스냅샷은 DB 원문 그대로(sha256 고정 · 구명칭 domain_label 유지 · domain_key 불변)',
  crypto.createHash('sha256').update(dirRaw).digest('hex') === 'be984ed3c2ea74f991af096877485512229d365c57cf3d889721547c153f7394' &&
  dir.domain_catalog.map(d => d.domain_key).join(',') === 'D26R4_01,D26R4_02,D26R4_03,D26R4_04,D26R4_05,D26R4_06,D26R4_07,D26R4_08' &&
  dir.domain_catalog.map(d => d.domain_label).join('|') === OLD_DOMAINS.join('|'));
check('statistics.html: 표 안내 방향 문구 보존', read('statistics.html').includes('② 2026 분야별 지수는 0~100이며 높을수록 교사 부담이 큽니다.'));

const lv2 = read('js/lv2-edited-search.js');
const lv2Block = lv2.slice(lv2.indexOf('const APPROVED_LABELS='), lv2.indexOf('});', lv2.indexOf('const APPROVED_LABELS=')) + 3);
check('lv2-edited-search: 2025 영역 집계 라벨 새 8분야(영역 집계)', ['학생·학부모 관계와 대응 (영역 집계)', '교직원 관계와 문화 (영역 집계)', '업무분장과 학교 운영 (영역 집계)', '수업과 업무 부담 (영역 집계)', '교직 자율성과 역할 (영역 집계)', '교외 체험학습 (영역 집계)', '근무와 휴가 (영역 집계)', '교사 근무환경 (영역 집계)'].every(s => lv2Block.includes(s)));
check('lv2-edited-search: 열 키 AC·AE·AI·AM·AQ·AU·AY·BC·BG 유지 + 표시 라벨에 구명칭 없음', ['AC:', 'AE:', 'AI:', 'AM:', 'AQ:', 'AU:', 'AY:', 'BC:', 'BG:'].every(k => lv2Block.includes(k)) && !OLD_DOMAINS.some(o => lv2Block.includes(o)));
check('lv2-edited-column-schema.json: 2025 원본 출처 영역명 보존(무차별 치환 금지)', read('lv2-edited-column-schema.json').includes('1 학생·학부모 문화 영역') && read('lv2-edited-column-schema.json').includes('7 복무관행 영역'));

const groupsSrc = read('js/school-detail-groups-v1.js');
const win = {};
new Function('window', groupsSrc)(win);
const classify = win.BeaguDetailGroups.classify;
check('school-detail-groups: 새 이름·구명칭 모두 같은 묶음으로 분류',
  classify({ section: '근무와 휴가' }) === 'admin' && classify({ section: '복무관행' }) === 'admin' &&
  classify({ section: '수업과 업무 부담' }) === 'admin' && classify({ section: '업무부하' }) === 'admin' &&
  classify({ section: '업무분장과 학교 운영' }) === 'admin' && classify({ section: '조직운영' }) === 'admin' &&
  classify({ section: '교사 근무환경' }) === 'facilities' && classify({ section: '학교환경' }) === 'facilities' &&
  classify({ label: '업무부하', group: '2025년 조사 영역별 점수 · 응답 표본 참고' }) === 'domains' &&
  classify({ label: '수업과 업무 부담', group: '2025년 조사 영역별 점수 · 응답 표본 참고' }) === 'domains');
check('search-lv1: school-detail-groups 새 캐시 키', read('search-lv1.html').includes('js/school-detail-groups-v1.js?v=20270101-rename38'));

// ── 5. 2025 원문·설문·과거 기록과 3기준/8분야 키가 섞이지 않았는지(표시 외 불변) ──
check('설문 원문(Q27 등) 불변', read('js/2026-questionnaire-options-v1.2.js').includes('다음 업무·복무 관행이 있습니까?') &&
  read('supabase/functions/_shared/questionnaire-2026.mjs').includes('다음 업무·복무 관행이 있습니까?'));
check('서버 검수 정의(DB 라벨 일치 검증) 불변', read('supabase/functions/_shared/reviewed-domain26.mjs').includes("D26R4_01:['교직관행','기존 관행을 따르라는 압력'"));
check('검색·홈 카드 분석 스크립트 캐시 키(sha12) 갱신', ['search.html', 'search-lv1.html'].every(p => read(p).includes('js/beagu-card-report-analysis-v1.js?v=' + sha12('js/beagu-card-report-analysis-v1.js'))));

console.log('PASS v20270101 rename 3x8 contract: ' + passed + ' checks');
