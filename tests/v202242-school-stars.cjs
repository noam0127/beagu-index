'use strict';
/*
 * v2.02.43 로컬 — 상세조회 학교 만족도 별점 (2026-12-31, 로컬 전용·배포 없음)
 *
 *  - 2026 Q49 첫 행(전반적으로 현재 학교에서 근무하는 데 만족한다)의 공개 승인 대표 보기를
 *    5점 별점(SVG 별 5개 + 4.0 / 5.0)으로 보여 준다. 높을수록 만족도가 높다.
 *  - 2025 Q17 학교 만족도(①~⑤ 별 보기) 비교표 '우리학교' 칸도 같은 별점으로 보여 준다.
 *  - 응답 수·응답 비율·소수점 평균은 만들지 않는다. 승인 대표 보기 그대로만 옮긴다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => {
  if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); }
  passed += 1;
};

const KEY = '20261231-v202243stars1';
const starsJs = read('js/beagu-school-stars-v1.js');
const starsCss = read('styles/beagu-school-stars-v1.css');
const analysisJs = read('js/beagu-card-report-analysis-v1.js');
const report = read('school-report.html');

// ── 1. 연결 · 캐시 키 ────────────────────────────────────────────────────────
check('report: 별점 CSS 연결 + 캐시 키', report.includes('<link rel="stylesheet" href="styles/beagu-school-stars-v1.css?v=' + KEY + '">'));
check('report: 별점 JS 연결 + 캐시 키', report.includes('<script src="js/beagu-school-stars-v1.js?v=' + KEY + '"></script>'));
check('report: 분석 JS 캐시 키 갱신', report.includes('js/beagu-card-report-analysis-v1.js?v=20261231-school-stars1') && !report.includes('beagu-card-report-analysis-v1.js?v=domain-rank-5-lv1'));
check('report: 별점 JS가 분석 JS보다 먼저 로드', report.indexOf('js/beagu-school-stars-v1.js') < report.indexOf('js/beagu-card-report-analysis-v1.js'));
check('report: 2025 Q17 비교표 칸 SVG 별점 연결', report.includes("window.BeaguSchoolStars.fromHistorical(text)") && report.includes('window.BeaguSchoolStars.cellMarkup(star'));
check('CSS: 별점 클래스와 반별 채움(그라디언트) · 모바일 축소', starsCss.includes('.beagu-star-rating') && starsCss.includes('.beagu-stars-svg') && starsCss.includes('width:132px') && starsCss.includes('@media (max-width:420px)'));
check('금지 문구 없음: 응답 수·1건 공개 문구를 별점 모듈이 만들지 않는다', !/1건이라도|1건이어도|응답\s*1건/.test(starsJs + analysisJs));
check('본인 학교명 없음: 별점 모듈·분석 모듈·새 연결에 명주초/유천초 없음', !/명주초|유천초/.test(starsJs + starsCss));
check('방향 설명: 별점은 높을수록 만족 · 분야별 지수는 높을수록 부담(반대)', analysisJs.includes('점수가 높을수록 만족도가 높으며, 2026 분야별 지수 8종(높을수록 부담)과는 방향이 반대입니다.'));

// ── 2. 별점 모듈 VM 단위 시험 ────────────────────────────────────────────────
{
  const sandbox = { console };
  sandbox.globalThis = sandbox; sandbox.window = undefined;
  vm.createContext(sandbox);
  vm.runInContext(starsJs, sandbox, { filename: 'beagu-school-stars-v1.js' });
  const S = sandbox.BeaguSchoolStars;
  check('VM: BeaguSchoolStars 공개(5개 함수)', !!S && ['fromAgreement', 'fromHistorical', 'format', 'starsSvg', 'outcomeMarkup', 'cellMarkup'].every(k => typeof S[k] === 'function'));
  check('VM: 2026 동의 척도 5개 — 매우 그렇다=5 … 전혀 그렇지 않다=1', S.fromAgreement('매우 그렇다').value === 5 && S.fromAgreement('그렇다').value === 4 && S.fromAgreement('보통이다').value === 3 && S.fromAgreement('그렇지 않다').value === 2 && S.fromAgreement('전혀 그렇지 않다').value === 1);
  check('VM: 공백 정리 · 비응답(판단하기 어렵다)·미지 값은 null', S.fromAgreement('  그렇다 ').value === 4 && S.fromAgreement('판단하기 어렵다') === null && S.fromAgreement('') === null && S.fromAgreement(null) === null);
  check('VM: 2025 Q17 별 보기 — ★ 개수 5~1, 매우 만족/매우 불만족 문구만 이름', (() => {
    const a = S.fromHistorical('① ★★★★★ (매우 만족)'), b = S.fromHistorical('② ★★★★☆'), c = S.fromHistorical('③ ★★★☆☆'), d = S.fromHistorical('④ ★★☆☆☆'), e = S.fromHistorical('⑤ ★☆☆☆☆(매우 불만족)');
    return a.value === 5 && a.label === '매우 만족' && b.value === 4 && b.label === null && c.value === 3 && d.value === 2 && e.value === 1 && e.label === '매우 불만족';
  })());
  check('VM: 별 보기 아닌 문구는 null', S.fromHistorical('그렇다') === null && S.fromHistorical('★★★') === null && S.fromHistorical('★★★★★★') === null);
  check('VM: 숫자 표기 한 자리 소수 · 0~5 제한', S.format(5) === '5.0' && S.format(3.5) === '3.5' && S.format(0) === '0.0' && S.format(9) === '5.0' && S.format('x') === '');

  const svg5 = S.starsSvg(5);
  check('VM: 별 5개 SVG — path 5개 · 모두 금색 채움 · 장식(aria-hidden)', (svg5.match(/<path /g) || []).length === 5 && (svg5.match(/fill="#F8DF8A"/g) || []).length === 5 && svg5.includes('aria-hidden="true"') && svg5.includes('focusable="false"') && !svg5.includes('<linearGradient'));
  const svg35 = S.starsSvg(3.5);
  check('VM: 3.5 — 별 3개 금색 + 4번째 반만 채움 그라디언트(offset 0.5) + 5번째 빈 별', (svg35.match(/fill="#F8DF8A"/g) || []).length === 3 && (svg35.match(/<linearGradient/g) || []).length === 1 && svg35.includes('offset="0.5000"') && svg35.includes('fill="#E8EDF5"') && (svg35.match(/<path /g) || []).length === 5);
  const svg1 = S.starsSvg(1);
  check('VM: 1.0 — 별 1개 금색 · 4개 빈 별', (svg1.match(/fill="#F8DF8A"/g) || []).length === 1 && (svg1.match(/fill="#E8EDF5"/g) || []).length === 4);
  const svg0 = S.starsSvg(0);
  check('VM: 0 — 모두 빈 별, 그라디언트 없음', (svg0.match(/fill="#E8EDF5"/g) || []).length === 5 && !svg0.includes('<linearGradient'));
  check('VM: SVG id는 호출마다 겹치지 않는다', (() => { const a = S.starsSvg(2.5), b = S.starsSvg(2.5); const ida = /id="([^"]+)"/.exec(a)?.[1], idb = /id="([^"]+)"/.exec(b)?.[1]; return ida && idb && ida !== idb; })());

  const m4 = S.outcomeMarkup({ value: 4, label: '그렇다', source: 'agreement' }, { name: '학교 만족도' });
  check('VM: outcomeMarkup(4.0) — role=img · aria-label · 숫자 4.0 / 5.0 · 응답 경향 캡션', m4.includes('class="beagu-star-rating"') && m4.includes('data-beagu-star-rating="4"') && m4.includes('role="img"') && m4.includes('aria-label="학교 만족도 별점 5점 만점에 4.0점, 그렇다"') && m4.includes('<b>4.0</b>') && m4.includes('<small>/ 5.0</small>') && m4.includes('응답 경향 · 그렇다'));
  check('VM: outcomeMarkup(5.0) — 별 5개 금색', (S.outcomeMarkup({ value: 5, label: '매우 그렇다' }).match(/fill="#F8DF8A"/g) || []).length === 5);
  const m35 = S.outcomeMarkup({ value: 3.5, label: null });
  check('VM: outcomeMarkup(3.5) — 반별 채움 · 숫자 3.5 · 캡션 없음', m35.includes('data-beagu-star-rating="3.5"') && m35.includes('<b>3.5</b>') && (m35.match(/<linearGradient/g) || []).length === 1 && !m35.includes('beagu-star-caption') && m35.includes('aria-label="학교 만족도 별점 5점 만점에 3.5점"'));
  const m1 = S.outcomeMarkup({ value: 1, label: '전혀 그렇지 않다' });
  check('VM: outcomeMarkup(1.0) — 별 1개', m1.includes('<b>1.0</b>') && (m1.match(/fill="#F8DF8A"/g) || []).length === 1);
  check('VM: outcomeMarkup 없음(null·비숫자) → 빈 문자열', S.outcomeMarkup(null) === '' && S.outcomeMarkup({ value: 'x' }) === '' && S.outcomeMarkup({ value: NaN }) === '');
  check('VM: 라벨 이스케이프', !S.outcomeMarkup({ value: 4, label: '<img onerror=x>' }).includes('<img'));
  const c4 = S.cellMarkup({ value: 4, label: null }, { name: '학교 만족도' });
  check('VM: cellMarkup(4.0) — 작은 별점 · aria-label · 숫자', c4.includes('beagu-star-rating--cell') && c4.includes('aria-label="학교 만족도 별점 5점 만점에 4.0점"') && c4.includes('<b>4.0</b>') && (c4.match(/fill="#F8DF8A"/g) || []).length === 4);
  check('VM: 별점 마크업에 응답 수·비율·백분율 없음', !/\d+\s*건|\d+\s*명|\d+\s*%/.test(m4 + m35 + m1 + c4));
}

// ── 3. 분석 모듈 연결 VM 시험 ────────────────────────────────────────────────
{
  const qmeta = { kind: 'grid', rows: ['전반적으로 현재 학교에서 근무하는 데 만족한다', '개인적인 이동 사정을 제외하면 현재 학교에서 계속 근무하고 싶다'], columns: ['전혀 그렇지 않다', '그렇지 않다', '보통이다', '그렇다', '매우 그렇다', '판단하기 어렵다'] };
  const q = [{ questionId: 'Q49', row: 0, values: ['그렇다'] }, { questionId: 'Q49', row: 1, values: ['그렇지 않다'] }];
  const mk = withStars => {
    const sandbox = { console };
    sandbox.globalThis = sandbox; sandbox.window = undefined;
    vm.createContext(sandbox);
    if (withStars) vm.runInContext(starsJs, sandbox, { filename: 'beagu-school-stars-v1.js' });
    vm.runInContext(analysisJs, sandbox, { filename: 'beagu-card-report-analysis-v1.js' });
    return sandbox.BeaguCardReportAnalysis;
  };
  const A = mk(true);
  const out = A.outcomes(q, qmeta);
  check('분석: outcomes 라벨 — 학교 만족도·근무 지속 의향, 값 유지', out[0].label === '학교 만족도' && out[0].value === '그렇다' && out[1].label === '근무 지속 의향' && out[1].value === '그렇지 않다');
  check('분석: 기존 방어(누락·중복·비응답·문항 불일치) 그대로', A.outcomes([q[0]], qmeta)[1].value === null && A.outcomes([q[0], q[0], q[1]], qmeta)[0].value === null && A.outcomes([{ ...q[0], values: ['판단하기 어렵다'] }], qmeta)[0].value === null && A.outcomes(q, { ...qmeta, rows: qmeta.rows.slice().reverse() }).length === 0);
  const html = A.outcomesMarkup(out);
  check('분석: outcomesMarkup — 만족도는 별점, 지속 의향은 글자 보기', html.includes('beagu-outcome-satisfaction') && html.includes('class="beagu-star-rating"') && html.includes('aria-label="학교 만족도 별점 5점 만점에 4.0점, 그렇다"') && html.includes('<strong>그렇지 않다</strong>'));
  check('분석: 기존 고지 문장 유지 + 별점 방향 설명 추가', html.includes('응답 수·응답 비율·평균은 제공되지 않습니다') && html.includes('점수가 높을수록 만족도가 높으며') && html.includes('beagu-star-note'));
  const missing = A.outcomesMarkup([{ label: '학교 만족도', value: null }, { label: '근무 지속 의향', value: '그렇다' }]);
  check('분석: 만족도 자료 없음 — 별점 없음 · "자료 없음" · 별점 설명 없음', !missing.includes('beagu-star-rating') && missing.includes('<strong>자료 없음</strong>') && !missing.includes('beagu-star-note'));
  const B = mk(false);
  const fallback = B.outcomesMarkup(out);
  check('분석: 별점 모듈 없이도 기존 글자 보기로 폴백', !fallback.includes('beagu-star-rating') && fallback.includes('<strong>그렇다</strong>') && fallback.includes('응답 수·응답 비율·평균은 제공되지 않습니다'));
}

console.log('PASS v2.02.43 school-satisfaction stars — ' + passed + ' assertions');
