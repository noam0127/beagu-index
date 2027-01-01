'use strict';
/*
 * v2.02.37e 로컬 배치 42차 계약 검증 (2026-12-30 · 로컬 커밋만, 정오 통합 배포 대기)
 *  1) 2026-12-30 서울·대전 확정분 80교를 승진가산점 확장 데이터에 additive merge:
 *     서울 72(연구학교 41 🔬26 · 교육실습협력학교 31 🎓) + 대전 8(농촌학교 7 · 도서·벽지 1) = 80, 496 → 576교.
 *     원천: downloads/promotion-points-updates-20261230/extracted_confirmed.json · merge_extracted_confirmed.py.
 *  2) shared mjs 도 같은 데이터(576)·Lv.1 게이트 유지.
 *  3) 클라이언트(VM) 표시 배지: 서울 연구 → 🔬26 연구 · 서울 실습 → 🎓26 교육실습 · 대전 농촌 → 농촌 · 남선초 → 벽지.
 *  4) 주제피드 Lv.1 전용 행: 연구 182 · 교육실습 69 · 전체 576, 설명 문구 개수는 데이터에서 계산 · Lv.0 숨김.
 *  5) 본인 학교(명주초·유천초) 공개 예시/안내 문구 노출 0.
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
const PATCH_PATH = '/workspace/downloads/promotion-points-updates-20261230/extracted_confirmed.json';

// ── 1. 병합 데이터 (서울 72 + 대전 8 = 80) ─────────────────────────────────────
{
  check('data: count 729 · schools 729 (배치 42차 576 + 2027-01-01 153)', EXT.count === 729 && Object.keys(EXT.schools).length === 729, EXT.count);
  check('data: schema·generated_at 유지', EXT.schema === 'beagu.promotion-designation-extended.v1' && EXT.generated_at === '2027-01-01');
  const ids = Object.keys(EXT.schools);
  const byRegion = {};
  for (const id of ids) byRegion[EXT.schools[id].region] = (byRegion[EXT.schools[id].region] || 0) + 1;
  check('data: 서울 72 · 대전 8 편입', byRegion['서울'] === 72 && byRegion['대전'] === 8, byRegion);

  const seoul = ids.filter((id) => EXT.schools[id].region === '서울');
  const seoulResearch = seoul.filter((id) => EXT.schools[id].entries.some((e) => e.kind === 'research'));
  const seoulPractice = seoul.filter((id) => EXT.schools[id].entries.some((e) => e.kind === 'practice'));
  check('data: 서울 = 연구 41 + 교육실습 31 (겹침 0)', seoulResearch.length === 41 && seoulPractice.length === 31 && seoulResearch.every((id) => !seoulPractice.includes(id)));
  check('data: 서울 연구학교는 전부 🔬26(mark 26·2026학년도까지·월 0.01점·교육감 지정)',
    seoulResearch.every((id) => {
      const s = EXT.schools[id], e = s.entries.find((x) => x.kind === 'research');
      return s.badges.includes('🔬26') && s.researchMarks.join(',') === '26' && e.badge === '🔬26' && e.year === '2026' && e.point === '월 0.01점' && /2026학년도까지/.test(e.title) && /서울특별시교육감 지정/.test(e.subject);
    }));
  check('data: 서울 교육실습학교는 전부 🎓(year 2026·교육실습협력학교·월 0.01점)',
    seoulPractice.every((id) => {
      const s = EXT.schools[id], e = s.entries.find((x) => x.kind === 'practice');
      return s.badges.includes('🎓') && s.researchMarks.length === 0 && e.badge === '🎓' && e.year === '2026' && e.label === '교육실습협력학교' && e.point === '월 0.01점' && /교육실습협력학교/.test(e.item);
    }));
  const sampleR = EXT.schools['7130106'], sampleP = EXT.schools['7041102'];
  check('data: 서울강동초(7130106) 연구 · 서울개봉초(7041102) 교육실습', sampleR?.name === '서울강동초등학교' && sampleR.entries[0].kind === 'research' && /교육부 요청/.test(sampleR.entries[0].subject) && sampleP?.name === '서울개봉초등학교' && sampleP.entries[0].kind === 'practice' && /서울교육대학교/.test(sampleP.entries[0].subject));

  const daejeon = ids.filter((id) => EXT.schools[id].region === '대전');
  const djFarm = daejeon.filter((id) => EXT.schools[id].badges.includes('농촌'));
  const djWall = daejeon.filter((id) => EXT.schools[id].badges.includes('벽지'));
  check('data: 대전 = 농촌 7(기성초·길헌분교·동명·장동·세천·산서·산흥) + 벽지 1(남선초)',
    daejeon.length === 8 && djFarm.length === 7 && djWall.length === 1 && djWall[0] === '7451062' &&
    djFarm.every((id) => { const e = EXT.schools[id].entries.find((x) => x.kind === 'region'); return e.label === '농촌학교' && e.badge === '농촌' && e.point === '월 0.01점' && /대전광역시교육감 지정/.test(e.subject); }) &&
    djFarm.map((id) => EXT.schools[id].name).sort().join(',') === ['기성초등학교', '기성초등학교길헌분교장', '동명초등학교', '산서초등학교', '산흥초등학교', '세천초등학교', '장동초등학교'].sort().join(','),
    djFarm.map((id) => EXT.schools[id].name));
  const namseon = EXT.schools['7451062'];
  check('data: 대전 남선초(7451062) 도서·벽지 라지역 · 월 0.017점', namseon.name === '남선초등학교' && namseon.badges.includes('벽지') && namseon.entries[0].label === '도서·벽지' && namseon.entries[0].grade === '라' && namseon.entries[0].point === '월 0.017점' && /벽지 라지역/.test(namseon.entries[0].title));

  check('data: 80교 전부 학교명부 school_id·학교명·지역 일치', [...seoul, ...daejeon].every((id) => /^[A-Z0-9]{7}$/.test(id) && dirById.has(id) && dirById.get(id)[1] === EXT.schools[id].name && dirById.get(id)[2] === EXT.schools[id].region));
  check('data: 80교 모든 entry 에 title·point·period·subject·item 존재', [...seoul, ...daejeon].every((id) => EXT.schools[id].entries.every((e) => e.title && e.point && e.period && e.subject && e.item)));

  // 원천 패치(80교)가 그대로 모두 들어갔는지 (있을 때만)
  if (fs.existsSync(PATCH_PATH)) {
    const PATCH = JSON.parse(fs.readFileSync(PATCH_PATH, 'utf8'));
    const pids = Object.keys(PATCH.schools);
    check('data: 원천 패치 80교 전부 반영(누락 0)', pids.length === 80 && pids.every((id) => EXT.schools[id] && EXT.schools[id].name === PATCH.schools[id].name));
  } else {
    check('data: 원천 패치 80교 전부 반영(누락 0) — 패치 파일 없음, 편입 80교 기준', seoul.length + daejeon.length === 80);
  }

  // badgeLegend: 새 표기 4종 + 대전 지역 배지 2종, 레거시 원시 키(🔬26·🎓) 중복 없음
  const lg = EXT.badgeLegend || {};
  check('data: badgeLegend 새 표기 4종 유지 · 레거시 원시 키 없음', !!lg['🔬26 연구'] && !!lg['🔬27 연구'] && !!lg['🎓26 교육실습'] && !!lg['🎓27 교육실습'] && !('🔬26' in lg) && !('🎓' in lg), Object.keys(lg));
  check('data: badgeLegend 대전 지역 배지 농촌·벽지 설명 추가', !!lg['농촌'] && !!lg['벽지']);

  // 본인 학교 id 는 확장 데이터에 없음
  check('data: 본인 학교(명주초 7832055·유천초 7832070) 없음', !EXT.schools['7832055'] && !EXT.schools['7832070']);
}

// ── 2. Edge 공유 모듈 (data 와 같은 내용) ────────────────────────────────────────
{
  const mjs = read('supabase/functions/_shared/promotion-designation-extended-v1.mjs');
  check('mjs: "count":729 · 새 학교 포함(서울강동초·남선초)', mjs.includes('"count":729') && mjs.includes('서울강동초등학교') && mjs.includes('남선초등학교'));
  check('mjs: Lv.2 게이트([2,3]) — v2.02.45 3단계 규칙', mjs.includes('if(![2,3].includes(Number(tier)))return {schools:{},count:0};') && mjs.includes("if(![2,3].includes(Number(tier))||!Array.isArray(ids))return {};"));
  const mod = { exports: {} };
  const src = mjs.replace(/export const /g, 'const ').replace(/export function /g, 'function ') + '\nmodule.exports={PROMOTION_EXTENDED_V1,projectPromotionExtendedV1,projectPromotionExtendedForIds};';
  vm.runInNewContext(src, { module: mod });
  const m = mod.exports;
  check('mjs: 데이터 = JSON(count·개수·서울강동초 항목)', m.PROMOTION_EXTENDED_V1.count === 729 && Object.keys(m.PROMOTION_EXTENDED_V1.schools).length === 729 && m.PROMOTION_EXTENDED_V1.schools['7130106'].name === '서울강동초등학교' && m.PROMOTION_EXTENDED_V1.badgeLegend['농촌'] === EXT.badgeLegend['농촌']);
  check('mjs: projectPromotionExtendedV1 — 0/비회원·Lv.1 빈 객체 · Lv.2 는 729', m.projectPromotionExtendedV1(0).count === 0 && Object.keys(m.projectPromotionExtendedV1(0).schools).length === 0 && m.projectPromotionExtendedV1(1).count === 0 && m.projectPromotionExtendedV1(2).count === 729 && m.projectPromotionExtendedV1(null).count === 0);
  const picked = Object.keys(m.projectPromotionExtendedForIds(2, ['7130106', '7451062', 'NOPE000'])).sort().join(',');
  check('mjs: projectPromotionExtendedForIds — 서울 연구·대전 벽지 id 만 반환(Lv.2) · Lv.1 빈 객체', picked === '7130106,7451062' && Object.keys(m.projectPromotionExtendedForIds(0, ['7130106'])).length === 0 && Object.keys(m.projectPromotionExtendedForIds(1, ['7130106'])).length === 0, picked);
}

// ── 3. 클라이언트 표시 배지 (VM 실행: 새 서울·대전 학교) ────────────────────────────
(async () => {
  const js = read('js/promotion-designation-extended-v1.js');
  const TOKEN = 'a'.repeat(64);
  const win = {
    document: { hidden: false, addEventListener() {}, querySelectorAll() { return []; } },
    localStorage: { getItem(k) { return k === 'beagu-level-session-v1' ? TOKEN : ''; } },
    addEventListener() {},
    dispatchEvent() {},
  };
  let fetchBody = null;
  const sandbox = {
    window: win,
    document: win.document,
    CustomEvent: function CustomEvent(name, init) { this.name = name; this.detail = init && init.detail; },
    fetch: async (url, opts) => { fetchBody = JSON.parse(opts.body); return { ok: true, json: async () => ({ schools: EXT.schools }) }; },
    console,
  };
  vm.runInNewContext(js, sandbox);
  const H = win.BeaguPromotionExtended;
  check('client: BeaguPromotionExtended 노출 · 초기 미로딩', !!H && H.isLoaded() === false && H.count === 0);
  const loaded = await H.load(TOKEN);
  check('client: load(token) → promotion_extended 요청 · 729교 로딩', loaded === true && fetchBody && fetchBody.action === 'promotion_extended' && H.isLoaded() && H.count === 729, fetchBody && H.count);
  check('client: 서울 연구 → [🔬26 연구] · titleFor 2026학년도까지', JSON.stringify(H.badges('7130106')) === JSON.stringify(['🔬26 연구']) && /2026학년도까지/.test(H.titleFor(H.get('7130106'), '🔬26 연구')), H.badges('7130106'));
  check('client: 서울 교육실습 → [🎓26 교육실습] · titleFor 교육실습협력학교', JSON.stringify(H.badges('7041102')) === JSON.stringify(['🎓26 교육실습']) && /교육실습협력학교/.test(H.titleFor(H.get('7041102'), '🎓26 교육실습')) && /서울특별시교육청 지정/.test(H.titleFor(H.get('7041102'), '🎓26 교육실습')), H.badges('7041102'));
  check('client: 대전 농촌 → [농촌] · titleFor 농촌학교', JSON.stringify(H.badges('7451060')) === JSON.stringify(['농촌']) && /농촌학교 근무경력/.test(H.titleFor(H.get('7451060'), '농촌')) && /기성초/.test(H.titleFor(H.get('7451060'), '농촌')), H.badges('7451060'));
  check('client: 대전 벽지 → [벽지] · titleFor 도서·벽지', JSON.stringify(H.badges('7451062')) === JSON.stringify(['벽지']) && /도서·벽지 근무경력/.test(H.titleFor(H.get('7451062'), '벽지')), H.badges('7451062'));
  check('client: 2026·2027 둘 다 연구학교(봉동초 8392043) → [🔬26 연구, 🔬27 연구]', JSON.stringify(H.badges('8392043')) === JSON.stringify(['🔬26 연구', '🔬27 연구']), H.badges('8392043'));
  check('client: 없는 id → 빈 배지', Array.isArray(H.badges('NOPE000')) && H.badges('NOPE000').length === 0 && H.get('NOPE000') === null);

  // ── 4. 주제피드 모델: 연구 325 · 교육실습 79 · 전체 729 ────────────────────────
  const core = require('../js/personal-discovery-v1.js');
  const { schoolTopics } = require('../js/beagu-home-topic-rows-v1.js');
  const ids = Object.keys(EXT.schools);
  const records = ids.map((id) => [id, EXT.schools[id].name, EXT.schools[id].region, EXT.schools[id].office, '공립']);
  const directory = core.directoryIndex({ schema_version: 2, source: 'public.schools', generated_at: '2026-12-14T00:00:00Z', count: records.length, rows: records });
  const basics = new Map(records.map((r) => [r[0], { student_count: 300, teacher_total: 20, male_teacher_ratio: 50, second_grade_teacher_ratio: 50 }]));
  const historyIndex = new Map(records.map((r) => [r[0], { percentiles: [50, 50] }]));
  // v2.02.45: 승진가산점 주제 행은 Lv.2 이상 전용 — 모델은 Lv.2 로 검증하고 Lv.1 에서는 없음을 확인한다.
  const args = { directory, basics, historyIndex, history: { schema: 1, paused: true, schools: [], regions: [] }, level: 2, seed: 'x', rows: ids.map((id) => ({ id, name: EXT.schools[id].name, region: EXT.schools[id].region, office: EXT.schools[id].office })), promotionExtended: EXT.schools };
  const lv1 = schoolTopics(args, core);
  const byId = (list, id) => list.find((t) => t.id === id);
  const research = byId(lv1, 'school-promotion-research');
  const practicum = byId(lv1, 'school-promotion-practicum');
  const extended = byId(lv1, 'school-promotion-extended');
  check('topic: Lv.2 연구 325 · 교육실습 79 · 전체 729', research?.entries.length === 325 && practicum?.entries.length === 79 && extended?.entries.length === 729, [research?.entries.length, practicum?.entries.length, extended?.entries.length]);
  check('topic: 설명 문구 개수도 데이터에서 계산(325·79·729개교)', research?.description.includes('325개교예요') && practicum?.description.includes('79개교예요') && extended?.description.includes('729개교예요'));
  check('topic: 서울 연구·실습·대전 농촌이 각 행에 들어감', research.entries.some((r) => r.id === '7130106') && practicum.entries.some((r) => r.id === '7041102') && extended.entries.some((r) => r.id === '7451060') && extended.entries.some((r) => r.id === '7451062'));
  const lv0 = schoolTopics({ ...args, level: 0 }, core);
  const lv0Ids = lv0.map((t) => t.id);
  check('topic: Lv.0 은 연구·교육실습·확장 행 없음', !lv0Ids.includes('school-promotion-research') && !lv0Ids.includes('school-promotion-practicum') && !lv0Ids.includes('school-promotion-extended'));
  const lv1Ids = schoolTopics({ ...args, level: 1 }, core).map((t) => t.id);
  check('topic: Lv.1 도 연구·교육실습·확장 행 없음 (v2.02.45)', !lv1Ids.includes('school-promotion-research') && !lv1Ids.includes('school-promotion-practicum') && !lv1Ids.includes('school-promotion-extended'));

  // ── 5. 본인 학교(명주초·유천초) 공개 예시/안내 문구 노출 0 ───────────────────────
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

  console.log('PASS v202237e local batch 42 (' + passed + ' checks)');
})().catch((e) => { console.error(e); process.exit(1); });
