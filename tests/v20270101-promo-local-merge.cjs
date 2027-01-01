'use strict';
/*
 * 2027-01-01 승진가산점 확정분(충북·대구·경북·광주) 로컬 병합 검증 (로컬 커밋만, push·배포 안 함)
 *  1) 충북 18400157 — 2026 초등 연구학교 68·2027 초등 69 → 초중통합 2교(충주대소원초중·청풍초중) 제외, school_id 정확 매칭 104교(2026만 35·2027만 36·둘 다 33).
 *     상설(교육부장관 지정, 청주교대부설초·한국교원대부설월곡초) 월 0.018점 / 교육감 지정·교육부 요청 과제 월 0.01점.
 *  2) 대구 18399941 붙임3-1 — 2026 초등 연구학교 44교 = 연구학교 39(상설 2 월 0.018 + 교육감 지정 37 월 0.007) + 대용부설학교 5(평정규정 제5조⑦나 교육실습지도 대용학교 월 0.01 → practice 🎓).
 *     붙임3-3 교육특구 공문의 2026.3.1. 지정 대구사지초는 public.schools 디렉터리 미수록(school_id 없음) → 웹 데이터 제외, 대장·보고서만.
 *  3) 경북 18400230 붙임3·붙임4 — 27교는 이미 기존 576교에 연구학교로 등재(추가 0), 지품천초↔지례초등학교 불일치 1건은 확정 반영 제외.
 *  4) 광주 18400278 — 결정통지서의 교육실습학교 5교(월봉·금부·광주교대광주부설·광주계림·광주농성) → practice 🎓, 월 0.015점(광주 평정기준 제3조①12호).
 *  결과: 576 → 729교(+153), 연구학교 325행·교육실습 79행·전체 729행. 중복 school_id 0 · 명주초·유천초 0.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => { if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); } passed += 1; };

const EXT = JSON.parse(read('data/promotion-designation-extended-v1.json'));
const DIR = JSON.parse(read('data/public-compare-school-directory-v1.json')).rows;
const dirById = new Map(DIR.map((r) => [r[0], r]));
const ids = Object.keys(EXT.schools);
const byId = (id) => EXT.schools[id];
const entriesOf = (id, kind) => (byId(id)?.entries || []).filter((e) => e.kind === kind);
const PATCH_PATH = '/workspace/work/promo_updates_20270101/out/extracted_confirmed_20270101.json';

// ── 1. 전체 구조 ───────────────────────────────────────────────────────────────
{
  check('data: count 729 · schools 729 · 중복 school_id 0', EXT.count === 729 && ids.length === 729 && new Set(ids).size === 729, EXT.count);
  check('data: schema·generated_at 2027-01-01', EXT.schema === 'beagu.promotion-designation-extended.v1' && EXT.generated_at === '2027-01-01');
  check('data: 모든 school_id 7자 & 디렉터리 존재 · 학교명·지역 일치', ids.every((id) => /^[A-Z0-9]{7}$/.test(id) && dirById.has(id) && dirById.get(id)[1] === byId(id).name && dirById.get(id)[2] === byId(id).region));
  check('data: 모든 entry 에 title·point·period·subject·item 존재', ids.every((id) => byId(id).entries.every((e) => e.title && e.point && e.period && e.subject && e.item)));
  const byRegion = {};
  for (const id of ids) byRegion[byId(id).region] = (byRegion[byId(id).region] || 0) + 1;
  check('data: 지역 분포 (충북 104 · 대구 47 · 광주 51 · 경북 89 그대로)', byRegion['충북'] === 104 && byRegion['대구'] === 47 && byRegion['광주'] === 51 && byRegion['경북'] === 89, byRegion);
  check('data: 새 배지 종류 없음(기존 🔬26·🔬27·🎓·지역 배지 그대로)', [...new Set(ids.flatMap((id) => byId(id).badges))].every((b) => ['🔬26', '🔬27', '🎓', '농어촌', '준벽지', '인사특구', '한국어학급', '소규모', '농촌지역', '농촌', '벽지'].includes(b)));
  check('data: 명주초(7832055)·유천초(7832070) 없음', !EXT.schools['7832055'] && !EXT.schools['7832070']);
  const marks = { 26: 0, 27: 0, both: 0 };
  for (const id of ids) { const m = byId(id).researchMarks.join(','); if (m === '26') marks[26]++; else if (m === '27') marks[27]++; else if (m === '26,27') marks.both++; }
  check('data: 연구학교 연도 26=185 · 27=104 · 둘 다=36 (연구학교 325교)', marks[26] === 185 && marks[27] === 104 && marks.both === 36, marks);
}

// ── 2. 충북 (18400157) ─────────────────────────────────────────────────────────
{
  const cb = ids.filter((id) => byId(id).region === '충북');
  check('충북: 104교 전부 research entry', cb.length === 104 && cb.every((id) => entriesOf(id, 'research').length === 1 || entriesOf(id, 'research').length === 2) && cb.every((id) => entriesOf(id, 'practice').length === 0));
  check('충북: 2026 entry 68개 · 2027 entry 69개 = 137 entry', cb.reduce((n, id) => n + entriesOf(id, 'research').filter((e) => e.year === '2026').length, 0) === 68 && cb.reduce((n, id) => n + entriesOf(id, 'research').filter((e) => e.year === '2027').length, 0) === 69);
  // 상설 2교
  const cbSang = cb.filter((id) => entriesOf(id, 'research').some((e) => /상설연구학교/.test(e.item)));
  check('충북: 상설연구학교 2교(청주교대부설초 7003915 · 한국교원대부설월곡초 7003849) · 월 0.018점 · 🔬26·🔬27', cbSang.sort().join(',') === '7003849,7003915' && cbSang.every((id) => entriesOf(id, 'research').every((e) => e.point === '월 0.018점' && /교육부장관 지정/.test(e.item))) && cbSang.every((id) => byId(id).researchMarks.join(',') === '26,27'), cbSang);
  // 교육부 요청
  const req = byId('8021048');
  check('충북: 금가초(8021048) 교육부 요청 → 교육감 지정·교육부 요청 과제 · 월 0.01점 · 🔬26', req.name === '금가초등학교' && entriesOf('8021048', 'research').length === 1 && entriesOf('8021048', 'research')[0].item === '연구학교(교육감 지정·교육부 요청 과제) 유공교원 경력' && entriesOf('8021048', 'research')[0].point === '월 0.01점' && byId('8021048').researchMarks.join(',') === '26');
  // 도 지정(둘 다)
  const each = byId('8011290');
  check('충북: 각리초(8011290) 도 지정 2026·2027 → 🔬26 연구·🔬27 연구 둘 다 · 월 0.01점 · 도 지정', each.name === '각리초등학교' && each.researchMarks.join(',') === '26,27' && JSON.stringify(each.badges) === JSON.stringify(['🔬26', '🔬27']) && entriesOf('8011290', 'research').every((e) => e.point === '월 0.01점' && /충청북도교육감 지정 \/ 도 지정/.test(e.subject)) && entriesOf('8011290', 'research').some((e) => e.year === '2027' && /2027학년도까지 계속/.test(e.title)));
  // 27만 / 26만
  check('충북: 감물초(8092019) 2027 신규 → 🔬27 연구만 · 기간 2027.03.01. ~ 2029.02.28.', byId('8092019').name === '감물초등학교' && byId('8092019').researchMarks.join(',') === '27' && entriesOf('8092019', 'research')[0].period === '2027.03.01. ~ 2029.02.28.' && entriesOf('8092019', 'research')[0].year === '2027');
  check('충북: 경산초(8011166) 2026만 → 🔬26 연구만 · 2027학년도까지 계속 문구 없음', byId('8011166').name === '경산초등학교' && byId('8011166').researchMarks.join(',') === '26' && /2026학년도까지/.test(entriesOf('8011166', 'research')[0].title) && !/2027학년도까지/.test(entriesOf('8011166', 'research')[0].title));
  // 초중통합 제외
  const names = new Set(cb.map((id) => byId(id).name));
  check('충북: 초중통합 2교(충주대소원초중·청풍초중)는 편입하지 않음', !names.has('충주대소원초중학교') && !names.has('청풍초중학교'));
}

// ── 3. 대구 (18399941) ─────────────────────────────────────────────────────────
{
  const dg = ids.filter((id) => byId(id).region === '대구');
  const dgNew = dg.filter((id) => entriesOf(id, 'research').length || entriesOf(id, 'practice').length);
  check('대구: 47교 = 기존 농어촌 3 + 신규 44(연구 39 + 대용부설 5)', dg.length === 47 && dgNew.length === 44 && dgNew.filter((id) => entriesOf(id, 'research').length === 1).length === 39 && dgNew.filter((id) => entriesOf(id, 'practice').length === 1).length === 5, { dg: dg.length, new: dgNew.length });
  const dgSang = dgNew.filter((id) => entriesOf(id, 'research').some((e) => /상설연구학교/.test(e.item)));
  check('대구: 상설 2교(경북대사대부설초 7004178 · 대구교대부설초 7004088) 월 0.018점 · 🔬27(기간 2028.02.28.)', dgSang.sort().join(',') === '7004088,7004178' && dgSang.every((id) => byId(id).researchMarks.join(',') === '27' && entriesOf(id, 'research')[0].point === '월 0.018점' && entriesOf(id, 'research')[0].period === '2026.03.01. ~ 2028.02.28.'), dgSang);
  const dgGam = dgNew.filter((id) => entriesOf(id, 'research').some((e) => /교육감 지정/.test(e.item)));
  check('대구: 교육감 지정 연구학교 37교 · 월 0.007점 · 26 = 18 · 27 = 19', dgGam.length === 37 && dgGam.every((id) => entriesOf(id, 'research')[0].point === '월 0.007점') && dgGam.filter((id) => byId(id).researchMarks.join(',') === '26').length === 18 && dgGam.filter((id) => byId(id).researchMarks.join(',') === '27').length === 19, dgGam.length);
  check('대구: 대구교동초(7261081) 2/2 종결 → 🔬26 · 기간 2025.03.01. ~ 2027.02.28.', byId('7261081').name === '대구교동초등학교' && byId('7261081').researchMarks.join(',') === '26' && entriesOf('7261081', 'research')[0].period === '2025.03.01. ~ 2027.02.28.');
  check('대구: 대구가창초(7281031) IB 1/2 → 🔬27 · 기간 2026.03.01. ~ 2028.02.29.(원문 "2028.2..29." 오기 보정)', byId('7281031').name === '대구가창초등학교' && byId('7281031').researchMarks.join(',') === '27' && entriesOf('7281031', 'research')[0].period === '2026.03.01. ~ 2028.02.29.' && /학교자율성\(IB\)/.test(entriesOf('7281031', 'research')[0].subject));
  // 대용부설 5교 → practice 🎓 (연구학교 아님)
  const dgPrac = dgNew.filter((id) => entriesOf(id, 'practice').length === 1);
  check('대구: 대용부설학교 5교(남산·매천·안일·감삼·본리) → practice 🎓 · 월 0.01점 · 연구 entry 없음',
    dgPrac.map((id) => byId(id).name).sort().join(',') === ['대구감삼초등학교', '대구남산초등학교', '대구매천초등학교', '대구본리초등학교', '대구안일초등학교'].sort().join(',') &&
    dgPrac.every((id) => entriesOf(id, 'research').length === 0 && entriesOf(id, 'practice')[0].point === '월 0.01점' && /대용부설학교/.test(entriesOf(id, 'practice')[0].subject) && byId(id).badges.includes('🎓') && byId(id).researchMarks.length === 0),
    dgPrac.map((id) => byId(id).name));
  // 교육특구 대구사지초 — school_id 미매칭으로 웹 제외
  check('대구: 교육특구 대구사지초는 디렉터리 미수록 → 웹 데이터 제외(이름에 사지 없음)', !ids.some((id) => /사지/.test(byId(id).name)));
  // 지품천초·지례초
  check('경북: 지품천초(8781122) 기존 연구 entry 1개 그대로(중복 삽입 0) · 지례초등학교 없음', entriesOf('8781122', 'research').length === 1 && !ids.some((id) => /지례초/.test(byId(id).name)));
  check('경북: 89교·연구학교 31교 그대로(추가 0)', ids.filter((id) => byId(id).region === '경북' && (entriesOf(id, 'research').length || entriesOf(id, 'practice').length)).length === 31);
}

// ── 4. 광주 (18400278) ─────────────────────────────────────────────────────────
{
  const gj = ids.filter((id) => byId(id).region === '광주');
  const gjPrac = gj.filter((id) => entriesOf(id, 'practice').length === 1);
  check('광주: 51교 = 기존 46 + 교육실습 대용학교 5교', gj.length === 51 && gjPrac.length === 5 && gjPrac.map((id) => byId(id).name).sort().join(',') === ['금부초등학교', '광주계림초등학교', '광주교육대학교광주부설초등학교', '광주농성초등학교', '월봉초등학교'].sort().join(','), gjPrac.map((id) => byId(id).name));
  check('광주: 5교 practice 🎓 · 2026 · 월 0.015점 · 광주교육대학교 교육실습학교', gjPrac.every((id) => {
    const e = entriesOf(id, 'practice')[0];
    return byId(id).badges.includes('🎓') && byId(id).researchMarks.length === 0 && e.year === '2026' && e.point === '월 0.015점' && e.label === '교육실습 대용학교' && /광주교육대학교 교육실습학교/.test(e.subject) && /18400278/.test(e.basis);
  }));
  check('광주: 광주계림초(7392112) practice · 기존 지역 배지 없음', byId('7392112').name === '광주계림초등학교' && byId('7392112').badges.join(',') === '🎓');
  const overlapRegion = gjPrac.filter((id) => byId(id).entries.length > 1);
  check('광주: 5교는 기존 46교와 겹치지 않음(신규 school_id 5)', overlapRegion.length === 0);
}

// ── 5. Edge 공유 모듈 · 클라이언트 ────────────────────────────────────────────
(async () => {
  const mjs = read('supabase/functions/_shared/promotion-designation-extended-v1.mjs');
  check('mjs: "count":729 · 새 학교(청주교육대학교부설초·대구감삼초·광주계림초) 포함', mjs.includes('"count":729') && mjs.includes('청주교육대학교부설초등학교') && mjs.includes('대구감삼초등학교') && mjs.includes('광주계림초등학교'));
  check('mjs: Lv.2 게이트([2,3]) — v2.02.45 3단계 규칙', mjs.includes('if(![2,3].includes(Number(tier)))return {schools:{},count:0};') && mjs.includes("if(![2,3].includes(Number(tier))||!Array.isArray(ids))return {};") && !mjs.includes('[1,2,3]'));
  const mod = { exports: {} };
  const src = mjs.replace(/export const /g, 'const ').replace(/export function /g, 'function ') + '\nmodule.exports={PROMOTION_EXTENDED_V1,projectPromotionExtendedV1,projectPromotionExtendedForIds};';
  vm.runInNewContext(src, { module: mod });
  const m = mod.exports;
  check('mjs: 데이터 = JSON(count·개수)', m.PROMOTION_EXTENDED_V1.count === 729 && Object.keys(m.PROMOTION_EXTENDED_V1.schools).length === 729 && m.PROMOTION_EXTENDED_V1.schools['7003915'].name === '청주교육대학교부설초등학교');
  check('mjs: projectPromotionExtendedV1 — 0/비회원·Lv.1 빈 객체 · Lv.2 는 729', m.projectPromotionExtendedV1(0).count === 0 && m.projectPromotionExtendedV1(1).count === 0 && m.projectPromotionExtendedV1(2).count === 729 && m.projectPromotionExtendedV1(null).count === 0);
  check('mjs: projectPromotionExtendedForIds — 새 id 만 반환(Lv.2) · Lv.1 빈 객체', Object.keys(m.projectPromotionExtendedForIds(2, ['7003915', '7271070', 'NOPE000'])).sort().join(',') === '7003915,7271070' && Object.keys(m.projectPromotionExtendedForIds(1, ['7003915'])).length === 0);

  const js = read('js/promotion-designation-extended-v1.js');
  const TOKEN = 'a'.repeat(64);
  const win = {
    document: { hidden: false, addEventListener() {}, querySelectorAll() { return []; } },
    localStorage: { getItem(k) { return k === 'beagu-level-session-v1' ? TOKEN : ''; } },
    addEventListener() {}, dispatchEvent() {},
  };
  let fetchBody = null;
  const sandbox = {
    window: win, document: win.document,
    CustomEvent: function CustomEvent(name, init) { this.name = name; this.detail = init && init.detail; },
    fetch: async (url, opts) => { fetchBody = JSON.parse(opts.body); return { ok: true, json: async () => ({ schools: EXT.schools }) }; },
    console,
  };
  vm.runInNewContext(js, sandbox);
  const H = win.BeaguPromotionExtended;
  const loaded = await H.load(TOKEN);
  check('client: load(token) → promotion_extended · 729교 로딩', loaded === true && fetchBody && fetchBody.action === 'promotion_extended' && H.count === 729, H.count);
  check('client: 충북 상설(7003915) → [🔬26 연구, 🔬27 연구] · titleFor 상설·0.018', JSON.stringify(H.badges('7003915')) === JSON.stringify(['🔬26 연구', '🔬27 연구']) && /상설연구학교/.test(H.titleFor(H.get('7003915'), '🔬26 연구')) && /0\.018/.test(H.titleFor(H.get('7003915'), '🔬27 연구')), H.badges('7003915'));
  check('client: 충북 도 지정(8011290) → [🔬26 연구, 🔬27 연구] · 2027학년도까지 계속', JSON.stringify(H.badges('8011290')) === JSON.stringify(['🔬26 연구', '🔬27 연구']) && /2027학년도까지 계속/.test(H.titleFor(H.get('8011290'), '🔬27 연구')));
  check('client: 충북 2027 신규(8092019) → [🔬27 연구]', JSON.stringify(H.badges('8092019')) === JSON.stringify(['🔬27 연구']), H.badges('8092019'));
  check('client: 대구 상설(7004178) → [🔬27 연구] · 대구 연구(7261081) → [🔬26 연구]', JSON.stringify(H.badges('7004178')) === JSON.stringify(['🔬27 연구']) && JSON.stringify(H.badges('7261081')) === JSON.stringify(['🔬26 연구']) && /0\.007/.test(H.titleFor(H.get('7261081'), '🔬26 연구')));
  check('client: 대구 대용부설(7271070) → [🎓26 교육실습] · titleFor 대용부설학교', JSON.stringify(H.badges('7271070')) === JSON.stringify(['🎓26 교육실습']) && /대용부설학교/.test(H.titleFor(H.get('7271070'), '🎓26 교육실습')));
  check('client: 광주(7392112) → [🎓26 교육실습] · titleFor 광주교육대학교 교육실습학교·0.015', JSON.stringify(H.badges('7392112')) === JSON.stringify(['🎓26 교육실습']) && /광주교육대학교 교육실습학교/.test(H.titleFor(H.get('7392112'), '🎓26 교육실습')) && /0\.015/.test(H.titleFor(H.get('7392112'), '🎓26 교육실습')));
  check('client: 없는 id → 빈 배지', H.badges('NOPE000').length === 0 && H.get('NOPE000') === null);

  // ── 6. 주제피드 모델: 연구 325 · 교육실습 79 · 전체 729 ─────────────────────
  const core = require('../js/personal-discovery-v1.js');
  const { schoolTopics } = require('../js/beagu-home-topic-rows-v1.js');
  const records = ids.map((id) => [id, byId(id).name, byId(id).region, byId(id).office, '공립']);
  const directory = core.directoryIndex({ schema_version: 2, source: 'public.schools', generated_at: '2026-12-14T00:00:00Z', count: records.length, rows: records });
  const basics = new Map(records.map((r) => [r[0], { student_count: 300, teacher_total: 20, male_teacher_ratio: 50, second_grade_teacher_ratio: 50 }]));
  const historyIndex = new Map(records.map((r) => [r[0], { percentiles: [50, 50] }]));
  const args = { directory, basics, historyIndex, history: { schema: 1, paused: true, schools: [], regions: [] }, level: 2, seed: 'x', rows: ids.map((id) => ({ id, name: byId(id).name, region: byId(id).region, office: byId(id).office })), promotionExtended: EXT.schools };
  const lv1 = schoolTopics(args, core);
  const topic = (list, id) => list.find((t) => t.id === id);
  const research = topic(lv1, 'school-promotion-research');
  const practicum = topic(lv1, 'school-promotion-practicum');
  const extended = topic(lv1, 'school-promotion-extended');
  check('topic: Lv.2 연구 325 · 교육실습 79 · 전체 729', research?.entries.length === 325 && practicum?.entries.length === 79 && extended?.entries.length === 729, [research?.entries.length, practicum?.entries.length, extended?.entries.length]);
  check('topic: 설명 문구 개수도 데이터에서 계산(325·79·729개교)', research?.description.includes('325개교예요') && practicum?.description.includes('79개교예요') && extended?.description.includes('729개교예요'));
  check('topic: 충북·대구 연구 → 연구 행, 대구 대용·광주 실습 → 교육실습 행', research.entries.some((r) => r.id === '7003915') && research.entries.some((r) => r.id === '7261081') && practicum.entries.some((r) => r.id === '7271070') && practicum.entries.some((r) => r.id === '7392112') && extended.entries.some((r) => r.id === '8092019'));
  const lv0Ids = schoolTopics({ ...args, level: 0 }, core).map((t) => t.id);
  check('topic: Lv.0 은 연구·교육실습·확장 행 없음', !lv0Ids.includes('school-promotion-research') && !lv0Ids.includes('school-promotion-practicum') && !lv0Ids.includes('school-promotion-extended'));
  const lv1Ids = schoolTopics({ ...args, level: 1 }, core).map((t) => t.id);
  check('topic: Lv.1 도 연구·교육실습·확장 행 없음 (v2.02.45 3단계)', !lv1Ids.includes('school-promotion-research') && !lv1Ids.includes('school-promotion-practicum') && !lv1Ids.includes('school-promotion-extended'));

  // ── 7. 본인 학교(명주초·유천초) 공개 예시/안내 문구 노출 0 ───────────────────
  const publicFiles = [
    'index.html', 'home.html', 'school-qa.html', 'guide.html', 'guide-start.html', 'guide-levels.html', 'guide-junior-teacher.html',
    'guide-school-card.html', 'guide-region-sort.html', 'guide-honor.html', 'guide-game.html', 'guide-invite.html', 'guide-mbti.html',
    'levels.html', 'search.html', 'search-lv1.html', 'statistics.html', 'school-report.html', 'faq.html', 'about.html',
    'js/beagu-home-topic-rows-v1.js', 'js/promotion-designation-extended-v1.js', 'js/school-search-card-v1.js',
    'js/personal-discovery-ui-v1.js', 'js/level-search.js', 'js/beagu-bolly-widget-v1.js', 'js/beagu-member-finder-v1.js',
  ];
  const leaked = publicFiles.filter((p) => /명주초|유천초|7832055|7832070/.test(read(p)));
  check('노출: 공개 HTML·JS 예시/안내 문구에 명주초·유천초 0건', leaked.length === 0, leaked);
  const topicText = lv1.map((t) => [t.id, t.title, t.description].join(' ')).join('\n');
  check('노출: 생성된 주제 행 제목·설명에 명주초·유천초 0건', !/명주초|유천초|7832055|7832070/.test(topicText));
  check('노출: 병합된 새 학교 153교에 명주초·유천초 id 없음', ids.filter((id) => id === '7832055' || id === '7832070').length === 0 && !Object.keys(EXT.schools).some((id) => byId(id).office && byId(id).office.includes('강원') && /명주초|유천초/.test(byId(id).name)));

  // 원천 패치가 있으면 그대로 모두 들어갔는지(있을 때만)
  if (fs.existsSync(PATCH_PATH)) {
    const PATCH = JSON.parse(fs.readFileSync(PATCH_PATH, 'utf8'));
    const pids = Object.keys(PATCH.schools);
    check('data: 원천 패치 153교 전부 반영(누락 0)', pids.length === 153 && pids.every((id) => EXT.schools[id] && EXT.schools[id].name === PATCH.schools[id].name));
  }

  console.log('PASS v20270101 promo local merge (' + passed + ' checks)');
})().catch((e) => { console.error(e); process.exit(1); });
