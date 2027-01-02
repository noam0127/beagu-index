'use strict';
/*
 * v2.02.31f 로컬 배치 29차 계약 검증 (2026-12-28, 브라우저·네트워크 없음)
 *  - 2026·2027학년도 승진가산점 확정 추가 자료(연구학교·교육실습학교·추가 지역가산점)를
 *    Lv.1 이상 회원 전용으로 배구지수 웹(홈 추천피드·학교 카드·학교 상세)에 반영.
 *  - 기존 323교 법정 지정(도서·벽지·접적)의 전 레벨 공개는 그대로 유지.
 *  - 연구학교 연도는 🔬26(2026학년도까지) · 🔬27(2027학년도까지 계속) 이모지로만 표시.
 *  - v2.02.37c(배치 40차): 표시 배지는 「🔬26 연구 · 🔬27 연구 · 🎓26 교육실습 · 🎓27 교육실습」 · 2026·2027 둘 다 있는 학교는 둘 다 ·
 *    Lv.1 주제피드에 연구학교 전용 행(school-promotion-research)과 교육실습학교 전용 행(school-promotion-practicum) 추가.
 *  - 서버 게이트: beagu-level-api action promotion_extended (Lv.1 미만 403/401).
 *  - 공지사항 5번 항목 SQL은 work/promo_web_20261228/notice_update_v202231f.sql (정오 배포 뒤 실행).
 *  - v2.02.37e(배치 42차): 2026-12-30 서울 연구 41·교육실습 31 + 대전 지역 8 = 80교 추가 병합(496 → 576).
 *  - 2027-01-01(로컬 병합): 충북 연구 104(2026 초 68·2027 초 69) + 대구 연구 39·교육실습 대용 5 + 광주 교육실습 5 = 153교 추가 병합(576 → 729).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => { if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); } passed += 1; };

const EXT = JSON.parse(read('data/promotion-designation-extended-v1.json'));
const DIR = JSON.parse(read('data/public-compare-school-directory-v1.json')).rows;
const dirById = new Map(DIR.map((r) => [r[0], r]));
const PUB = JSON.parse(read('data/promotion-designation-2026-v1.json')).designations;

// ── 1. 데이터 파일 (data/promotion-designation-extended-v1.json) ─────────────────
{
  check('schema', EXT.schema === 'beagu.promotion-designation-extended.v1');
  check('visibility = Lv.1 이상', /Lv\.1/.test(EXT.visibility) && /비회원/.test(EXT.visibility));
  check('count 729 (496 + 서울 72·대전 8 + 2027-01-01 충북 104·대구 44·광주 5)', EXT.count === 729 && Object.keys(EXT.schools).length === 729, EXT.count);
  const ids = Object.keys(EXT.schools);
  check('all ids 7-char & in public.schools directory', ids.every((id) => /^[A-Z0-9]{7}$/.test(id) && dirById.has(id)));
  check('every school has badges + entries + name/region',
    ids.every((id) => { const s = EXT.schools[id]; return Array.isArray(s.badges) && s.badges.length > 0 && Array.isArray(s.entries) && s.entries.length > 0 && typeof s.name === 'string' && typeof s.region === 'string' && s.name === dirById.get(id)[1] && s.region === dirById.get(id)[2]; }));
  // 연구학교 표기: 🔬26 / 🔬27 만 (텍스트 연도 표기 배지 없음)
  const badges = new Set(); const labels = new Set();
  for (const id of ids) for (const b of EXT.schools[id].badges) badges.add(b);
  for (const id of ids) for (const e of EXT.schools[id].entries) labels.add(e.kind + '|' + (e.label || ''));
  check('research badges 🔬26/🔬27 exist', badges.has('🔬26') && badges.has('🔬27'));
  check('practice badge 🎓 exists', badges.has('🎓'));
  check('no text year badge (2026학년도 etc.) among badges', [...badges].every((b) => !/20\d\d/.test(b)), [...badges]);
  check('only allowed badge kinds', [...badges].every((b) => ['🔬26', '🔬27', '🎓', '농어촌', '준벽지', '인사특구', '한국어학급', '소규모', '농촌지역', '농촌', '벽지'].includes(b)), [...badges]);
  const bothIds = ids.filter((id) => EXT.schools[id].researchMarks.join(',') === '26,27');
  check('both-year research schools carry both 🔬26 and 🔬27 badges (연도별 이모지 모두)', bothIds.length === 36 && bothIds.every((id) => EXT.schools[id].badges.includes('🔬26') && EXT.schools[id].badges.includes('🔬27')), bothIds);
  check('badgeLegend: 🔬26 연구 / 🔬27 연구 / 🎓26 교육실습 / 🎓27 교육실습', EXT.badgeLegend['🔬26 연구'] && EXT.badgeLegend['🔬27 연구'] && EXT.badgeLegend['🎓26 교육실습'] && EXT.badgeLegend['🎓27 교육실습']);
  // 연구학교 판정 요약
  const r26 = ids.filter((id) => EXT.schools[id].researchMarks.join(',') === '26').length;
  const r27 = ids.filter((id) => EXT.schools[id].researchMarks.join(',') === '27').length;
  const both = ids.filter((id) => EXT.schools[id].researchMarks.length > 1).length;
  check('research mark schools: 26=185 · 27=104 · both=36', r26 === 185 && r27 === 104 && both === 36, { r26, r27, both });
  // 지역 분포(실제 매칭된 학교)
  const byRegion = {};
  for (const id of ids) byRegion[EXT.schools[id].region] = (byRegion[EXT.schools[id].region] || 0) + 1;
  const norm = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
  check('region distribution', norm(byRegion) === norm({ 서울: 72, 부산: 45, 대구: 47, 인천: 31, 광주: 51, 대전: 8, 강원: 163, 충북: 104, 충남: 8, 전북: 61, 경남: 50, 경북: 89 }), byRegion);
  // 유형 분포(항목 수)
  const byLabel = {};
  for (const id of ids) for (const e of EXT.schools[id].entries) byLabel[e.label] = (byLabel[e.label] || 0) + 1;
  check('label distribution',
    byLabel['연구학교'] === 361 && byLabel['교육실습협력학교'] === 54 && byLabel['교육실습협력학교(보건)'] === 10 && byLabel['교육실습 대용학교'] === 20 &&
    byLabel['농어촌'] === 31 && byLabel['농어촌(가)'] === 63 && byLabel['농어촌(강원)'] === 158 && byLabel['준벽지'] === 25 &&
    byLabel['인사특구'] === 10 && byLabel['한국어학급'] === 2 && byLabel['소규모'] === 24 && byLabel['농촌지역'] === 10 &&
    byLabel['농촌학교'] === 7 && byLabel['도서·벽지'] === 1, byLabel);
  // 미확인 시트·챗지피티 조사본 배제: 경기/제주/울산/전남/세종 없음 (서울·대전은 2026-12-30, 충북은 2027-01-01 공개자료 확정분으로 편입)
  check('no 미확인 regions (경기·제주·울산·전남·세종) included',
    ['경기', '제주', '울산', '전남', '세종'].every((r) => !(r in byRegion)));
  check('서울 72(연구 41+실습 31)·대전 8(농촌 7+벽지 1) 확정 편입', byRegion['서울'] === 72 && byRegion['대전'] === 8);
  check('충북 104(연구 2026 초 68·2027 초 69)·대구 47(연구 39+대용 5+기존 농어촌 3)·광주 51(기존 46+교육실습 5)', byRegion['충북'] === 104 && byRegion['대구'] === 47 && byRegion['광주'] === 51);
  // 연도 표기: 연구학교 title 에 🔬26/🔬27 판정 문구
  const someResearch = EXT.schools[ids.find((id) => EXT.schools[id].researchMarks.join(',') === '27')];
  const reEntry = someResearch.entries.find((e) => e.kind === 'research' && e.badge === '🔬27');
  check('research entry title says 2027학년도까지 계속', reEntry && /2027학년도까지 계속/.test(reEntry.title), reEntry && reEntry.title);
  const some26 = EXT.schools[ids.find((id) => EXT.schools[id].researchMarks.join(',') === '26')];
  const e26 = some26.entries.find((e) => e.kind === 'research' && e.badge === '🔬26');
  check('research entry title says 2026학년도까지', e26 && /2026학년도까지/.test(e26.title), e26 && e26.title);
  // 기존 323 공개 지정과 겹치는 학교는 시험(공개 유지)이지만, 추가 자료는 전부 별도 파일
  const overlap = ids.filter((id) => Object.prototype.hasOwnProperty.call(PUB, id));
  check('overlap with 323 public designations = 23 (인천 농어촌 22 + 배치 42차 대전 남선초 벽지 1)', overlap.length === 23 && overlap.filter((id) => Object.prototype.hasOwnProperty.call(PUB, id)).every((id) => EXT.schools[id].entries.every((e) => e.kind !== 'research' || true)), overlap.length);
}

// ── 2. Edge 공유 모듈 (supabase/functions/_shared/promotion-designation-extended-v1.mjs) ──
{
  const mjs = read('supabase/functions/_shared/promotion-designation-extended-v1.mjs');
  check('shared mjs exports PROMOTION_EXTENDED_V1 / projectPromotionExtendedV1 / projectPromotionExtendedForIds',
    /export const PROMOTION_EXTENDED_V1=Object\.freeze\(/.test(mjs) && /export function projectPromotionExtendedV1\(tier\)/.test(mjs) && /export function projectPromotionExtendedForIds\(tier,ids\)/.test(mjs));
  check('shared mjs gates Lv.2+ only ([2,3]) — v2.02.45 3단계 규칙', mjs.includes('if(![2,3].includes(Number(tier)))return {schools:{},count:0};') && mjs.includes("if(![2,3].includes(Number(tier))||!Array.isArray(ids))return {};"));
  const vm = require('node:vm');
  const mod = { exports: {} };
  const src = mjs.replace(/export const /g, 'const ').replace(/export function /g, 'function ') + '\nmodule.exports={PROMOTION_EXTENDED_V1,projectPromotionExtendedV1,projectPromotionExtendedForIds};';
  vm.runInNewContext(src, { module: mod });
  const m = mod.exports;
  check('mjs data equals JSON', m.PROMOTION_EXTENDED_V1.count === EXT.count && Object.keys(m.PROMOTION_EXTENDED_V1.schools).length === 729);
  check('projectPromotionExtendedV1(0) empty', m.projectPromotionExtendedV1(0).count === 0 && Object.keys(m.projectPromotionExtendedV1(0).schools).length === 0);
  check('projectPromotionExtendedV1(null/Lv.1) — numeric tier guard: Lv.1 은 빈 객체, Lv.2 는 729', m.projectPromotionExtendedV1(null).count === 0 && m.projectPromotionExtendedV1('1').count === 0 && m.projectPromotionExtendedV1('2').count === 729);
  const one = Object.keys(EXT.schools)[0];
  check('projectPromotionExtendedForIds tier0 {}', Object.keys(m.projectPromotionExtendedForIds(0, [one])).length === 0);
  check('projectPromotionExtendedForIds tier2 picks requested · tier1 빈 객체', Object.keys(m.projectPromotionExtendedForIds(2, [one, 'NOPE123'])).join() === one && Object.keys(m.projectPromotionExtendedForIds(1, [one])).length === 0);
}

// ── 3. Edge 패치 초안 (실배포 v133 원문 대상 · v2.02.45 3단계 규칙) ──────────────
{
  const edgePath = '/workspace/work/tiers-20270101/edge_patch/beagu-level-api.index.v133-patched.ts';
  check('edge patch draft exists (v133 원문 + v2.02.45)', fs.existsSync(edgePath));
  if (fs.existsSync(edgePath)) {
    const edge = fs.readFileSync(edgePath, 'utf8');
    check('edge: import projectPromotionExtendedV1 · projectTransferTiersV1', edge.includes("import { projectPromotionExtendedV1 } from '../_shared/promotion-designation-extended-v1.mjs';") && edge.includes("import { projectTransferTiersV1 } from '../_shared/transfer-tiers-v1.mjs';"));
    check('edge: action whitelist allows promotion_extended · transfer_tiers', edge.includes("body.action !== 'promotion_extended' && body.action !== 'transfer_tiers'"));
    check('edge: promotion_extended handler checks session access_level < 2 → 403', /if \(body\.action === 'promotion_extended'\)[\s\S]{0,400}Number\(session\.access_level\) < 2[\s\S]{0,200}ACCESS_DENIED[\s\S]{0,200}403/.test(edge));
    check('edge: re-checks current session before returning (promotion_extended)', /body\.action === 'promotion_extended'[\s\S]{0,600}const current = await check\(req\);/.test(edge));
    check('edge: returns projectPromotionExtendedV1(2)', edge.includes('return send(projectPromotionExtendedV1(2), 200, origin);'));
    check('edge: transfer_tiers handler requires access_level >= 1 and re-checks session', /if \(body\.action === 'transfer_tiers'\)[\s\S]{0,500}Number\(session\.access_level\) < 1[\s\S]{0,600}const current = await check\(req\);/.test(edge) && edge.includes('return send(projectTransferTiersV1(current.access_level), 200, origin);'));
  }
}

// ── 4. 클라이언트 모듈 (js/promotion-designation-extended-v1.js) ─────────────────
{
  const js = read('js/promotion-designation-extended-v1.js');
  check('client: posts action promotion_extended with X-Beagu-Session', js.includes("action:'promotion_extended'") && js.includes("'X-Beagu-Session':t"));
  check('client: never stores data in storage', !/localStorage\.setItem|sessionStorage\.setItem|indexedDB/i.test(js));
  check('client: memory only + cleared on logout/level loss/pagehide/storage',
    js.includes("'beagu:level-state-change'") && js.includes("'beagu:participation-logged-out'") && js.includes("root.addEventListener('pagehide',clear)") && js.includes("StorageEvent") === false && js.includes("root.addEventListener('storage'"));
  check('client: decorateCard adds data-beagu-promotion-extended tags with class beagu-promotion-extended-tag', js.includes('beagu-promotion-extended-tag') && js.includes('span.dataset.beaguPromotionExtended=String(badge)'));
  check('client: only decorates cards with accessLevel>=2 (v2.02.45)', js.includes('if(level<2||!id)return false;'));
  check('client: exposes BeaguPromotionExtended', js.includes('root.BeaguPromotionExtended=Object.freeze('));
  check('client: titleFor joins entry titles per badge', js.includes('function titleFor(record,badge)'));
  check('client: display badge labels — 🔬NN 연구 · 🎓NN 교육실습 (연도별 전부)', js.includes("push('🔬'+y+' 연구')") && js.includes("push('🎓'+y.slice(2)+' 교육실습')") && js.includes('function researchYears(rec)') && js.includes('function practiceYears(rec)') && js.includes('function displayBadges(rec)'));
  check('client: badges()/decorateCard use displayBadges · badgeList exported', js.includes('function badges(id){const r=get(id);return displayBadges(r);}') && js.includes('const rec=get(id),list=displayBadges(rec);') && js.includes('badgeList:displayBadges'));
  check('client: titleFor matches by displayed label (🔬NN 연구 · 🎓NN 교육실습)', js.includes("b.match(/^🔬(\\d{2})\\s*연구$/)") && js.includes("b.match(/^🎓(\\d{2})?\\s*교육실습$/)"));
  // v2.02.33 핫픽스: supabase-config.js의 SUPABASE_URL은 lexical const(window에 없음) — 전역 식별자 우선 + 정확한 fallback URL.
  check('v2.02.33 client: endpoint prefers global lexical SUPABASE_URL', js.includes("typeof SUPABASE_URL==='string'&&SUPABASE_URL"));
  check('v2.02.33 client: endpoint falls back to exact project URL', js.includes("'https://snvzwrexuqavnfvzgxqj.supabase.co'") && js.includes("u+'/functions/v1/beagu-level-api'"));
  check('v2.02.33 client: no empty endpoint bailout on real site', !js.includes("typeof root.SUPABASE_URL==='string'?root.SUPABASE_URL+'/functions/v1/beagu-level-api':''"));
}

// ── 5. 학교 카드 (js/school-search-card-v1.js) ─────────────────────────────────
{
  const card = read('js/school-search-card-v1.js');
  check('card: decorate after addFacts in createCard', card.includes('addFacts(card,school,level);\n  // v2.02.45') && card.includes('window.BeaguPromotionExtended?.decorateCard?.(card);') && card.includes('window.BeaguTransferTier?.decorateCard?.(card);'));
  check('card: existing statutory map untouched (323)', card.includes('const PROMOTION_DESIGNATION_2026=Object.freeze(') && card.includes('promotionDesignation2026(school?.school_id)'));
}

// ── 6. 홈 주제 행 (js/beagu-home-topic-rows-v1.js) ─────────────────────────────
{
  const rows = read('js/beagu-home-topic-rows-v1.js');
  check('topic rows: Lv.2 only extended shelf school-promotion-extended (order 52)', rows.includes("if(level>=2&&args.promotionExtended&&typeof args.promotionExtended==='object')") && rows.includes("id:'school-promotion-extended',order:52,title:'연구학교·교육실습학교 승진가산점'"));
  check('topic rows: shelf description mentions 🔬26 연구/🔬27 연구/🎓26·🎓27 교육실습 and Lv.2', rows.includes('🔬26 연구는 2026학년도까지, 🔬27 연구는 2027학년도까지 계속되는 연구학교이고, 🎓26 교육실습·🎓27 교육실습은') && rows.includes('Lv.2 이상 회원부터 볼 수 있어요.'));
  check('topic rows: Lv.1 research shelf school-promotion-research (order 52.1)', rows.includes("id:'school-promotion-research',order:52.1,title:'연구학교 승진가산점 🔬 연구'") && rows.includes("hasKind(extMap[r.id],'research')"));
  check('topic rows: Lv.1 practicum shelf school-promotion-practicum (order 52.2) — 🎓 교육실습', rows.includes("id:'school-promotion-practicum',order:52.2,title:'교육실습학교 승진가산점 🎓 교육실습'") && rows.includes("hasKind(extMap[r.id],'practice')") && rows.includes('🎓26 교육실습·🎓27 교육실습'));
  check('topic rows: mixPromotion takes level + promotionExtended (Lv.2 only)', rows.includes('const level=Number(options?.level||0),extMap=level>=2') && rows.includes('if(level<2)return entries;') && rows.includes('promotionExtended:currentInput.promotionExtended') === false);
  check('topic rows: existing 323 shelf unchanged (order 51)', rows.includes("id:'school-promotion-points',order:51,title:'승진가산점이 있는 학교',") && rows.includes("description:'2026년 3월 1일 시행 법정 승진가산점 지정(도서·벽지·접적)이 확인된 초등학교 '"));
  check('topic rows: mixPromotion skips extended/research/practicum/transfer shelves too', rows.includes("topicId==='school-promotion-points'||topicId==='school-promotion-extended'||topicId==='school-promotion-research'||topicId==='school-promotion-practicum'") && rows.includes('/^school-transfer-tier/.test(topicId)'));
}

// ── 6b. 주제 행 모델: 연구학교 325 · 교육실습 79 · 전체 729 (Lv.1 전용, Lv.0 숨김) ──────────────
{
  const core = require('../js/personal-discovery-v1.js');
  const { schoolTopics } = require('../js/beagu-home-topic-rows-v1.js');
  const ids = Object.keys(EXT.schools);
  const records = ids.map((id) => [id, EXT.schools[id].name, EXT.schools[id].region, EXT.schools[id].office, '공립']);
  const directory = core.directoryIndex({ schema_version: 2, source: 'public.schools', generated_at: '2026-12-14T00:00:00Z', count: records.length, rows: records });
  const basics = new Map(records.map((r) => [r[0], { student_count: 300, teacher_total: 20, male_teacher_ratio: 50, second_grade_teacher_ratio: 50 }]));
  const historyIndex = new Map(records.map((r) => [r[0], { percentiles: [50, 50] }]));
  const history = { schema: 1, paused: true, schools: [], regions: [] };
  const args = { directory, basics, historyIndex, history, level: 2, seed: 'x', rows: ids.map((id) => ({ id, name: EXT.schools[id].name, region: EXT.schools[id].region, office: EXT.schools[id].office })), promotionExtended: EXT.schools };
  const lv1 = schoolTopics(args, core);
  const byId = (list, id) => list.find((t) => t.id === id);
  check('model Lv.2: school-promotion-research 325개교', !!byId(lv1, 'school-promotion-research') && byId(lv1, 'school-promotion-research').entries.length === 325, byId(lv1, 'school-promotion-research')?.entries.length);
  check('model Lv.2: school-promotion-practicum 79개교', !!byId(lv1, 'school-promotion-practicum') && byId(lv1, 'school-promotion-practicum').entries.length === 79, byId(lv1, 'school-promotion-practicum')?.entries.length);
  check('model Lv.2: school-promotion-extended 729개교 유지 · 순서 52 → 52.1 → 52.2', byId(lv1, 'school-promotion-extended')?.entries.length === 729 && byId(lv1, 'school-promotion-extended').order < byId(lv1, 'school-promotion-research').order && byId(lv1, 'school-promotion-research').order < byId(lv1, 'school-promotion-practicum').order);
  check('model Lv.2: 연구학교 행은 연구 entry 있는 학교만, 교육실습 행은 practice entry 있는 학교만', byId(lv1, 'school-promotion-research').entries.every((r) => EXT.schools[r.id].entries.some((e) => e.kind === 'research')) && byId(lv1, 'school-promotion-practicum').entries.every((r) => EXT.schools[r.id].entries.some((e) => e.kind === 'practice')));
  const lv0 = schoolTopics({ ...args, level: 0 }, core).map((t) => t.id);
  check('model Lv.0: research/practicum/extended 행 없음 (Lv.2 전용)', !lv0.includes('school-promotion-research') && !lv0.includes('school-promotion-practicum') && !lv0.includes('school-promotion-extended'));
  const lv1Only = schoolTopics({ ...args, level: 1 }, core).map((t) => t.id);
  check('model Lv.1: research/practicum/extended 행 없음 (v2.02.45 3단계)', !lv1Only.includes('school-promotion-research') && !lv1Only.includes('school-promotion-practicum') && !lv1Only.includes('school-promotion-extended'));
}

// ── 7. 홈 추천피드 (js/personal-discovery-ui-v1.js) ────────────────────────────
{
  const ui = read('js/personal-discovery-ui-v1.js');
  check('ui: loads extended only at level>=2 with session token (v2.02.45)', ui.includes('if(level>=2&&root.BeaguPromotionExtended)') && ui.includes('root.BeaguPromotionExtended.load(t)'));
  check('ui: passes promotionExtended·transferTiers into schoolTopics args', ui.includes('currentInput={directory,basics,historyIndex,honors:awardIndex,likeRanking,promotionExtended,transferTiers};const args={directory,basics,historyIndex,history:h,level,seed:recommendationSeed(),protectedMatches:protectedRows.matches,promotionExtended,transferTiers};'));
  check('ui: mixPromotion receives level+promotionExtended', ui.includes("shelves.mixPromotion?.(ordered,rows,{topicId:p.id,seed:recommendationSeed(),level,promotionExtended:currentInput.promotionExtended})"));
  check('ui: decoratePromotion gates by level<2 early return (v2.02.45)', ui.includes('if(!row?.id||level<2)return card;') && ui.includes('const ext=root.BeaguPromotionExtended?.badges?root.BeaguPromotionExtended.badges(row.id):[];'));
  check('ui: re-renders on beagu:promotion-extended', ui.includes("root.addEventListener('beagu:promotion-extended'"));
  check('ui: mobile mixPromotionRows gates by level<2 · mixTransferRows Lv.1+', ui.includes("if(level<2||filter!=='all'||root.BeaguHomeTopicRows?.isActive())return list;") && ui.includes('function mixTransferRows(list)') && ui.includes('const extOf=r=>root.BeaguPromotionExtended?.badges?.(r.id)||[];'));
}

// ── 8. Lv.1 검색 (js/level-search.js) ────────────────────────────────────────
{
  const ls = read('js/level-search.js');
  check('level-search: loads extended at loggedIn (guarded typeof for vm fixture)', ls.includes('if(typeof loadPromotionExtended===\'function\')loadPromotionExtended();'));
  check('level-search: loadPromotionExtended requires viewerTier>=2 & session · loadTransferTiers viewerTier>=1', ls.includes('if(!helper||viewerTier<2||!session)return;') && ls.includes('if(!helper||viewerTier<1||!session)return;') && ls.includes('void helper.load(session)'));
  check('level-search: repaint on beagu:promotion-extended event', ls.includes("window.addEventListener('beagu:promotion-extended',()=>window.BeaguPromotionExtended?.decorateCards?.(document));"));
  check('level-search: repaints after remote designation paint', ls.includes('window.BeaguPromotionExtended?.decorateCard?.(card);'));
}

// ── 9. 학교 상세 (school-report.html) ─────────────────────────────────────────
{
  const report = read('school-report.html');
  check('report: loads extended at tier>=2', report.includes('if(state.tier>=2&&state.authToken&&extHelper&&!extHelper.isLoaded?.())'));
  check('report: public branch appends extended badges to 승진 가산점 참고 (tier>=2)', report.includes('const extBadges=state.tier>=2?(extHelper?.badges?.(schoolId)||[]):[];') && report.includes('promoValue=extBadges.length?'));
  check('report: keeps public-promotion key and promotionLabel2026 fallback string', report.includes("publicKey='public-promotion:'+schoolId+':'+state.tier+':'+extBadges.join(',')") && report.includes("promotionLabel2026(schoolId)||'해당 없음'"));
  check('report: Lv.2 branch appends ext badges to remoteLabel', report.includes('const extBadges2=window.BeaguPromotionExtended?.badges?.(schoolId)||[];'));
  check('report: re-renders on beagu:promotion-extended (tier>=2) · beagu:transfer-tiers (tier>=1)', report.includes("window.addEventListener('beagu:promotion-extended',()=>{if(state.school&&state.tier>=2)renderReportReferenceFacts();});") && report.includes("window.addEventListener('beagu:transfer-tiers',()=>{if(state.school&&state.tier>=1)renderReportReferenceFacts();});"));
  check('report: loads promotion(20270101-tiers2)·transfer(20270102-reportfix1) module scripts', report.includes('<script src="js/promotion-designation-extended-v1.js?v=20270101-tiers2"></script>') && report.includes('<script src="js/transfer-tier-v1.js?v=20270102-reportfix1"></script>'));
}

// ── 10. 페이지 캐시 키 · 스크립트 태그 ─────────────────────────────────────────
{
  const home = read('home.html'), lv1 = read('search-lv1.html'), search = read('search.html'), stats = read('statistics.html');
  check('home loads promotion extended script (defer, before personal-discovery-ui)', home.includes('<script defer src="js/promotion-designation-extended-v1.js?v=20270101-tiers2"></script>\n<script defer src="js/transfer-tier-v1.js?v=20270102-reportfix1"></script>\n<script defer src="js/vice-principals-2026-v1.js?v=20261228-v202233d"></script>\n<script defer src="js/personal-discovery-ui-v1.js?v=20270101-tiers2"></script>'));
  check('home cache keys: topic rows + school-search-card bumped', home.includes('js/beagu-home-topic-rows-v1.js?v=20270101-tiers2') && home.includes('js/school-search-card-v1.js?v=20270101-tiers2'));
  check('search-lv1: promotion script + card/level-search keys', lv1.includes('<script src="js/promotion-designation-extended-v1.js?v=20270101-tiers2"></script>') && lv1.includes('js/level-search.js?v=20270101-tiers2') && lv1.includes('js/school-search-card-v1.js?v=20270101-tiers2'));
  check('search/statistics: school-search-card key bumped', search.includes('js/school-search-card-v1.js?v=20270101-tiers2') && stats.includes('js/school-search-card-v1.js?v=20270101-tiers2'));
  for (const p of ['home.html', 'search.html', 'search-lv1.html', 'school-report.html', 'statistics.html']) {
    check(p + ': old school-search-card key gone', !read(p).includes('school-search-card-v1.js?v=20261223-menu-unify-r2'));
  }
}

// ── 11. 공지사항 5번 SQL (정오 배포 뒤 실행 파일) ───────────────────────────────
{
  const sqlPath = '/workspace/work/promo_web_20261228/notice_update_v202231f.sql';
  check('notice sql exists', fs.existsSync(sqlPath));
  if (fs.existsSync(sqlPath)) {
    const sql = fs.readFileSync(sqlPath, 'utf8');
    check('notice sql: updates audience all + revision+1 + idempotent marker guard', sql.includes('where audience = \'all\'') && sql.includes('revision = revision + 1') && sql.includes("position('5. 승진가산점 대상 학교 정보가 넓어졌어요' in body) = 0"));
    check('notice sql: char length guard <= 1000', sql.includes('char_length(body) + char_length(E\'') && sql.includes('<= 1000'));
    check('notice sql: mentions Lv.1 이상 + 반영 지역/유형', sql.includes('Lv.1 이상 회원부터 볼 수 있어요') && sql.includes('부산·대구·인천·광주·강원·충남·전북·경남·경북') && sql.includes('연구학교') && sql.includes('교육실습협력학교·교육실습 대용학교(🎓)'));
    // 630자 + 223자 = 853자 (1000 이내) — SQL의 E'...\n\n...' 이스케이프를 풀어 문자 수로 센다.
    const m = sql.match(/body \|\| E'((?:\\.|[^'])*)'/);
    const itemText = m ? m[1].replace(/\\n/g, '\n').replace(/\\\\/g, '\\') : '';
    check('notice sql: item5 text length 223 (630+223=853<=1000)', !!m && [...itemText].length === 223 && 630 + [...itemText].length === 853 && itemText.startsWith('\n\n5. '), m && [...itemText].length);
  }
}

console.log('PASS v202231f local batch 29 — promotion extended Lv.2+ · transfer tiers Lv.1+ (' + passed + ' checks)');
