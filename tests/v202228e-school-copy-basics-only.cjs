'use strict';
/*
 * v2.02.28e 로컬 배치 4차 후속 계약 검증 — 정적 + vm 스텁(네트워크·브라우저 없음).
 * 백로그 60: school-report.html Lv.2 「나만의 학교 상담사 만들기」(#copyCurrentSchool) 복사문은
 * 기본카드·기본사항까지만 — 2023~2025 역대 연도별 문항·공식 facts·2026 문항별 상세/전국비교 제외,
 * 상담 프롬프트와 점수 해석은 유지.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

const html = read('school-report.html');
const copyStart = html.indexOf("$('copyCurrentSchool').addEventListener('click'");
check('60 copy handler exists once', copyStart > 0 && html.split("$('copyCurrentSchool').addEventListener('click'").length === 2);
const handler = html.slice(copyStart, html.indexOf('  initialize().catch(e=>', copyStart));

// ── 1) 정적: 역대·문항별 복사 경로 제거, 기본사항·프롬프트 유지 ──────────────
check('60 keeps 2026 official basics section', handler.includes("'[2026 공식 학교 기본정보 · 학교알리미 기반]'"));
check('60 keeps 2025 public percentile section', handler.includes("'[2025 자발적 인식조사 · 공개 종합 백분위]'"));
check('60 adds 2026 percentile summary section', handler.includes("'[2026 자발적 인식조사 · 종합 백분위]'") && handler.includes("'종합 백분위: '+p2026"));
check('60 keeps edition notice + score interpretation + AI instruction',
  handler.includes('r8EditionLines(editionSelection,new Date().toISOString())') && handler.includes("'점수 해석: ") && handler.includes('AI 분석 지시:'));
check('60 keeps full counseling prompt', handler.includes('===== 배구지수 맞춤형 AI 상담사 · 통합 상담 지시 =====') &&
  ['1. 학교 특징 분석', '2. 나에게 맞는 학교', '3. 다른 학교와 비교', '4. 연도별 변화 분석'].every(q => handler.includes(q)));
check('60 removes yearly survey loop and server-approved blocks',
  !handler.includes('for(const year of [2023,2024,2025,2026])') && !handler.includes('년 자발적 인식조사 · 서버 승인 자료'));
check('60 removes official facts by year, geography comparison and detail block',
  !handler.includes("'[공식 학교정보 · '") && !handler.includes('2026년 문항별 전국·지역 비교') && !handler.includes('[세부 조사자료]'));
check('60 removes 2026 approved question listing and geography helper',
  !handler.includes('schoolQuestionResults2026') && !handler.includes('schoolQuestionModes') &&
  !handler.includes('schoolGeography2026') && !html.includes('function append2026Geography('));
check('60 fail-closed tier/session guards remain', handler.includes("if(tier!==2||!stillCurrent()||!/^[A-Z0-9]{7}$/.test(id))throw Error('invalid');") &&
  handler.includes("if(!stillCurrent()||verifiedReportTier(auth)!==2)throw Error('auth');") &&
  handler.includes("if(!stillCurrent()||r.school_id!==id||r.level!==tier)throw Error('changed');"));
check('60 no personal school names in changed source', !/명주초|유천초/.test(html));

// ── 2) vm 스텁: 실제 복사 문자열 캡처 ───────────────────────────────────────
const token = 'a'.repeat(64);
async function capture({ edited2026 = true } = {}) {
  const verifier = html.slice(html.indexOf('  function verifiedReportTier('), html.indexOf('  async function restoreReportTier('));
  const counselor = html.slice(html.indexOf('  function counselorAllowed('), html.indexOf('  function tierUI('));
  const source = verifier + counselor + html.slice(html.indexOf('  // Copy only explicitly projected'), html.indexOf('  initialize().catch(e=>'));
  const state = {
    school: { school_id: '1234567', school_name: '테스트초등학교', sido_standard: '부산', support_office: '동래교육지원청', establishment: '공립' },
    tier: 2, authLevel: 2, authToken: token, reportSerial: 1, demo: false,
    catalog: { years: { '2025': { items: [{ id: 'Q01', label: '테스트 문항 2025' }] }, '2024': { items: [{ id: 'Q11', label: '테스트 문항 2024' }] }, '2023': { items: [{ id: 'Q02', label: '테스트 문항 2023' }] } } }
  };
  let handler, output = '', statusText = '';
  const button = { disabled: false, dataset: {}, addEventListener(t, fn) { assert.equal(t, 'click'); handler = fn; } };
  const status = { get textContent() { return statusText; }, set textContent(v) { statusText = v; }, hidden: true };
  vm.runInNewContext(source, {
    $: id => id === 'copyCurrentSchool' ? button : status, state, remembered: () => token,
    yearData: y => y === 2025 ? { percentile: 80 } : {}, canonicalRegion: v => v,
    tierCall: async action => {
      if (action === 'verify') return { level: 2, provisional: false, expires_at: '2099-01-01T00:00:00Z' };
      return {
        school_id: '1234567', level: 2, edited2026, editedPercentile: edited2026 ? 87.5 : null,
        rows: [
          { year: 2023, access_level: 2, summary: { metrics: [{ group: '편집본 공식 학교정보', factKey: 'students', label: '학생 수', value: '410명', referenceYear: 2023 }, { label: '학생·학부모 문화', value: '78점' }] } },
          { year: 2024, access_level: 2, summary: { metrics: [{ group: '편집본 공식 학교정보', factKey: 'teachers', label: '교원 수', value: '27명', referenceYear: 2024 }, { label: '교직원 문화', value: '71.5점' }] } },
          { year: 2025, access_level: 2, summary: { metrics: [{ group: '편집본 공식 학교정보', factKey: 'district_housing_price_mean', label: '공시가격', value: '100원', referenceYear: 2025 }, { label: '조직운영', value: '66점' }] } }
        ],
        schoolQuestionModes: [{ year: 2025, questionId: 'Q01', modeOption: '승인보기 2025' }, { year: 2024, questionId: 'Q11', modeOption: '1점: 보기 2024' }, { year: 2023, questionId: 'Q02', modeOption: '보기 2023' }],
        schoolQuestionResults2026: [{ questionId: 'Q01', row: -1, values: ['승인값 2026 Q01'] }, { questionId: 'Q42', row: 0, values: ['공간 없음'] }],
        schoolGeography2026: { year: 2026, region: '부산', items: { Q01: { national: { kind: 'ordinal_mean', value: '보통이다' }, regional: { kind: 'ordinal_mean', value: '그렇다' } } } },
        counselorEdition: { editionId: 'e2026_' + 'a'.repeat(32), registeredAt: '2026-12-20T00:00:00.000Z', surveyYear: 2026, geographyVerified: true, mbti: { year: 2026, type: 'ENFP' } }
      };
    },
    navigator: { clipboard: { writeText: async v => { output = v; } } },
    window: {
      BeaguPublicSchoolBasics2026: { load: async () => ({ '1234567': { source_year: 2026, student_count: 420, teacher_total: 28, male_teacher_ratio: 21.4, second_grade_teacher_ratio: 64.3 } }) },
      BeaguHistoricalClosedChoice: (y, q, v) => v || null,
      BeaguHistoricalOriginalQuestions: { 2023: { Q02: '역대 2023 문항' }, 2024: { Q11: '역대 2024 문항' }, 2025: { Q01: '테스트 문항 2025' } },
      Beagu2026ApprovedResults: { filterResults: rows => rows.map(r => ({ questionId: r.questionId, row: r.row, values: [...r.values] })) },
      Beagu2026Questionnaire: { Q01: { question: '수직성 문항 2026', kind: 'single', options: ['승인값 2026 Q01'] }, Q42: { question: '격자 문항 2026', kind: 'grid', rows: ['보기 행'], columns: ['공간 없음'] } }
    }
  });
  await handler();
  return { output, statusText };
}
(async () => {
  const a = await capture();
  const o = a.output;
  for (const s of ['배구지수 학교정보 (Lv.2)', '학교: 테스트초등학교', '[2026 공식 학교 기본정보 · 학교알리미 기반]', '학생 수: 420명', '교원 수: 28명', '남교사 비율: 21.4%', '2급 정교사 비율: 64.3%',
    '[2025 자발적 인식조사 · 공개 종합 백분위]', '80.0백분위 (비교집단 1,458개교)', '[2026 자발적 인식조사 · 종합 백분위]', '종합 백분위: 87.5', '[2026 편집본 기준]',
    '점수 해석:', 'AI 분석 지시:', '===== 배구지수 맞춤형 AI 상담사 · 통합 상담 지시 =====', '4. 연도별 변화 분석', '[상담 완료 후 · 배구지수에서 이어가기]'])
    check('60 captured copy includes: ' + s, o.includes(s));
  for (const s of ['[2023년', '[2024년', '[2025년 자발적 인식조사', '[2026년 자발적 인식조사', '[공식 학교정보 ·', '[2026년 문항별 전국·지역 비교', '[세부 조사자료]',
    '승인보기', '보기 2024', '보기 2023', '학생·학부모 문화: 78점', '교직원 문화: 71.5점', '조직운영: 66점', '공시가격', '승인값 2026 Q01', '공간 없음', '역대 2024 문항'])
    check('60 captured copy excludes: ' + s, !o.includes(s));
  check('60 2026 percentile summary precedes edition notice', o.indexOf('[2026 자발적 인식조사 · 종합 백분위]') < o.indexOf('[2026 편집본 기준]'));
  check('60 2026 basics precede 2025 percentile', o.indexOf('[2026 공식 학교 기본정보 · 학교알리미 기반]') < o.indexOf('[2025 자발적 인식조사 · 공개 종합 백분위]'));
  check('60 single counseling prompt block', (o.match(/통합 상담 지시/g) || []).length === 1);
  check('60 success status unchanged', /상담 준비가 완료되었습니다/.test(a.statusText));

  // 편집본 미확인(edited2026 false) — 2026 종합 백분위 대신 미확인 한 줄
  const b = await capture({ edited2026: false });
  check('60 unverified edition: says 활성 편집본 미확인 and no 2026 percentile value', b.output.includes('활성 편집본 미확인') && !b.output.includes('종합 백분위: '));
  check('60 unverified edition: still keeps basics and 2025 percentile', b.output.includes('[2026 공식 학교 기본정보 · 학교알리미 기반]') && b.output.includes('[2025 자발적 인식조사 · 공개 종합 백분위]'));
  check('60 unverified edition: no yearly blocks', !b.output.includes('[2023년') && !b.output.includes('[공식 학교정보 ·'));

  console.log('PASS v2.02.28e school copy basics-only contract: ' + passed + ' checks');
})().catch(e => { console.error(e); process.exit(1); });
