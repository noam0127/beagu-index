'use strict';
/*
 * v2.02.28o 로컬 배치 14차 계약 검증 (브라우저·네트워크 없음)
 *  1) 보유 배구공·누적 배구공 나란히 표시 + 구별 이유 안내 (회원증·스토어·포인트 위젯·levels)
 *  2) Lv.1 설문 1스테이지 필수 게이트(적립코드 예외) — SQL 후보 + 문구
 *  3) 게임 포인트 5,000 → 1,000점당 1개 — SQL·JS·문구·캐시 키
 *  4) 회원증 하단 수직막대(현재 위치) 항상 펼침 + 누적 기준 다음 레벨 잔여
 *  5) 승진가산점(도서·벽지·접적) 비회원 포함 전 레벨 공개 — 정렬·카드·상세·Edge 후보·안내
 *  6) privacy.html 개인정보 관리 중심 개편 + 볼리 토스 오버레이 공 pointer-events 버그 수정
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

// ── 1. 보유·누적 배구공 표시 + 구별 안내 ─────────────────────────────────────
{
  const member = read('member-card.html'), mcJs = read('js/beagu-member-card-v1.js'), mcCss = read('styles/beagu-member-card-v1.css');
  // v2.02.30a #1935: 회원증 카드 아래 설명 텍스트(#memberCardBallsNote) 삭제 — 축 안내(axis-note)는 유지.
  check('member-card: 보유+누적 나란히 + 축 안내', member.includes('🏐 보유 배구공 <strong id="memberCardBalls">0개</strong>') && member.includes('✨ 경험치(EXP) <strong id="memberCardEarned">0 EXP</strong>') && !member.includes('memberCardBallsNote') && member.includes('<p class="beagu-mc-axis-note">레벨은 ✨ 경험치(EXP)로만 정해지고, 스토어에서는 🏐 보유 배구공만 차감돼요.'));
  check('member-card: CSS balls row/earned', mcCss.includes('.beagu-mc-balls-row') && !mcCss.includes('.beagu-mc-balls-note') && mcCss.includes('.beagu-mc-balls--earned'));
  check('member-card JS: earnedEl + 누적 기록 + PNG 안내', mcJs.includes("const earnedEl = byId('memberCardEarned');") && mcJs.includes("earnedEl.textContent = fmt(earned) + ' EXP'") && mcJs.includes('보유 배구공: 스토어에서 쓸 수 있는 현재 잔액') && mcJs.includes('경험치(EXP): 레벨 기준 · 스토어에서 써도 줄지 않음'));

  const store = read('store.html'), storeJs = read('js/beagu-store-v1.js'), storeCss = read('styles/beagu-store-v1.css');
  check('store(v2.02.30d 경험치 표시 제거): 보유 배구공 칸 · 안내 · 게임 1,000', store.includes('id="storeBallCount"') && !store.includes('storeBallEarned') && !store.includes('storeBallNote') && store.includes('1,000점당 +1 🏐</span>') && !store.includes('5,000점당'));
  // v2.02.33c(배치 34차 #121): 「Lv.X · 보유 배구공 N개」 줄 삭제(중복) — 보유 배구공 숫자만 표시.
  check('store JS(v2.02.30d·배치34): 보유 배구공만 표시 · 경험치 문구 없음 · Lv.X 중복 줄 숨김', storeJs.includes('accountText.hidden = true;') && !storeJs.includes("'Lv.' + level + ' · 보유 배구공 '") && !storeJs.includes(' · 경험치(EXP) ') && !storeJs.includes('earnedEl'));
  check('store CSS: wallet stats', storeCss.includes('.beagu-store-wallet-stats') && storeCss.includes('.beagu-store-wallet-note'));

  const levels = read('levels.html'), pw = read('js/beagu-points-widget-v1.js'), pwCss = read('styles/beagu-points-widget-v1.css');
  check('levels: 보유/누적 totals + 안내 + 게이트/게임 문구', levels.includes('id="beaguPointsTotal"') && levels.includes('id="beaguPointsEarned"') && levels.includes('id="beaguPointsTotalNote">✨ 경험치(EXP)는 레벨을 정하는 기준이라 스토어에서 사용해도 줄지 않고, 🏐 보유 배구공은 스토어에서 쓸 수 있는 잔액이에요.') && levels.includes('설문 1스테이지 참여(또는 적립코드 등록)가 필요해요') && levels.includes('게임은 1,000점당 배구공 1개(경험치 없음)가 적립돼요'));
  check('points widget JS: earnedEl + 게이트 helper + 보유/누적 hint', pw.includes("earnedEl") && pw.includes('LEVEL_GATE_REASONS') && pw.includes('levelGateOpen') && pw.includes('(보유 배구공 ') && pw.includes('경험치(EXP) '));
  check('points widget CSS: totals row', pwCss.includes('.beagu-points-totals') && pwCss.includes('.beagu-points-total-note'));
  // v2.02.33c(배치 34차): 회원증 JS·스토어 JS/CSS 키는 v202233c(회원증 CSS·포인트 위젯은 v202233b 유지).
  check('cache keys v202233b/v202233c member-card·points-widget·store', member.includes('styles/beagu-member-card-v1.css?v=20261230-v202238p') && member.includes('js/beagu-member-card-v1.js?v=20261230-v202238p') && store.includes('js/beagu-store-v1.js?v=20270101-storecopy1') && store.includes('styles/beagu-store-v1.css?v=20270101-storecopy1') && levels.includes('js/beagu-points-widget-v1.js?v=20261230-v202238p') && levels.includes('styles/beagu-points-widget-v1.css?v=20261227-v202228o'));
}

// ── 2. Lv.1 설문 1스테이지 게이트(적립코드 예외) ─────────────────────────────
{
  const sqlPath = 'supabase/migrations/20261227103000_lv1_stage1_gate_and_game_1000_v1.sql';
  const sql = read(sqlPath);
  check('gate helper: 자격 이력 reason + survey_sessions/survey_stage_completions', sql.includes('point_stage_gate_ok_v1') && ['SURVEY_STAGE1', 'COUPON_LV1', 'LEGACY_LV1_GRANT', 'LEGACY_LV2_UPGRADE'].every((r) => sql.includes("'" + r + "'")) && sql.includes('highest_stage_completed >= 1') && sql.includes('survey_stage_completions_v1') && sql.includes('c.stage = 1'));
  check('effective level helper returns 0 without gate', /when not beagu_private\.point_stage_gate_ok_v1\(p_member\) then 0::smallint/.test(sql) && sql.includes('point_level_for_member_v1'));
  check('gate applied to member_level/summary/store/purchase/award/spend/toss/invite', ['public.beagu_member_level_v1', 'public.beagu_points_summary_v1', 'public.beagu_store_summary_v1', 'public.beagu_store_purchase_v1', 'beagu_private.point_award_v1', 'beagu_private.point_spend_v1', 'public.beagu_store_toss_award_v1', 'public.beagu_site_invite_v1'].every((f) => sql.includes(f)) && (sql.match(/point_level_for_member_v1\(/g) || []).length >= 8);
  check('gate copy in pages: 설문 1스테이지 조건(적립코드 예외)', read('faq.html').includes('설문 1스테이지') && read('guide-levels.html').includes('설문 1스테이지 참여 또는 적립코드 등록이 필요') && read('challenge.html').includes('설문 1스테이지 참여(또는 적립코드 등록) 후 Lv.1') && read('about.html').includes('설문 1스테이지 참여(또는 적립코드 등록)가 필요해요'));
  check('levels Lv.1 gate sentence', read('levels.html').includes('설문 1스테이지 없이 게임·체류 배구공만 모으면 Lv.1은 열리지 않아요'));
}

// ── 3. 게임 포인트 1,000점당 1개 ─────────────────────────────────────────────
{
  const arcSql = read('sql/20261226210000_beagu_arcade_play_award_v1.sql');
  check('arcade SQL 5000→1000', arcSql.includes('1000') && !arcSql.includes('5000') && !arcSql.includes('5,000'));
  const mig = read('supabase/migrations/20261227103000_lv1_stage1_gate_and_game_1000_v1.sql');
  check('migration upserts arcade_points_per_ball=1000', mig.includes("values ('arcade_points_per_ball', 1000") && mig.includes('on conflict (policy_key) do update') && !/arcade_points_per_ball[^;]*5000/.test(mig));
  const js = read('js/arcade-leaderboard-v1.js');
  check('arcade JS constant 1000 + copy', js.includes('ARCADE_POINTS_PER_BALL=1000') && js.includes('1,000점당') && !js.includes('5000'));
  check('game pages cache key o', ['teacher-run.html', 'teacher-run-4-preview.html', 'teacher-volleyball-duel.html', 'teacher-volleyball.html'].every((p) => read(p).includes('js/arcade-leaderboard-v1.js?v=20261227-v202228o')));
  const ps = fs.readFileSync('/workspace/work/v202228/server/points-system-v1.mjs', 'utf8');
  check('Edge candidate points-system 1000', ps.includes('1,000점당') && ps.includes('score/1000') && !ps.includes('5000'));
}

// ── 4. 회원증 하단 수직막대 항상 펼침 ───────────────────────────────────────
{
  const member = read('member-card.html'), js = read('js/beagu-member-card-v1.js');
  check('member-card: section 항상 펼침 (details 아님)', member.includes('<section class="beagu-mc-panel beagu-mc-position" id="memberCardPosition" aria-labelledby="memberCardInfoTitle">') && member.includes('<h2 id="memberCardInfoTitle">현재 내 위치 · 레벨업 방법</h2>') && !member.includes('<details class="beagu-mc-panel beagu-mc-toggle" id="memberCardPosition"'));
  check('member-card JS: 누적 기준 잔여 + 최고 레벨 문구(Lv.3)', js.includes('nextThreshold - earned') && js.includes('lv === 0 ? 100 : lv === 1 ? 200 : 400') && js.includes("'최고 레벨(Lv.3)이에요 · 네온 회원증 디자인과 역대 주관식 정보가 열려 있어요.'") && !js.includes('댓글') && js.includes('설문 1스테이지를 마치거나 적립코드를 등록해야 Lv.1이 열려요.'));
  check('member-card CSS: position section style', read('styles/beagu-member-card-v1.css').includes('.beagu-mc-position'));
}

// ── 5. 승진가산점 비회원 포함 전 레벨 공개 ─────────────────────────────────
{
  const data = JSON.parse(read('data/promotion-designation-2026-v1.json'));
  check('public designation JSON: 323 entries matching schema', data.schema === 'beagu.promotion-designation-2026.v1' && data.count === 323 && Object.keys(data.designations).length === 323 && data.visibility.includes('비회원'));
  const helper = read('supabase/functions/_shared/remote-school-designations-2026.mjs');
  check('shared helper: 정확 323 + tier 0/1/2 공개', Object.keys(JSON.parse(helper.match(/const designationMap=Object\.freeze\((\{[\s\S]*?\})\);/)[1])).length === 323 && helper.includes('if(![0,1,2].includes(tier)||!Array.isArray(ids))return {};') && helper.includes('return [0,1,2].includes(tier)?Object.keys(designationMap):[];'));
  const card = read('js/school-search-card-v1.js');
  check('school-search-card: 지도 탑재 + 승진가산점 잠금 제거 + helper export', card.includes('const PROMOTION_DESIGNATION_2026=Object.freeze(') && card.includes('promotionDesignation2026(school?.school_id)') && card.includes('promotionDesignation2026,promotionLabel2026') && (card.slice(card.indexOf('function addSchoolContext'), card.indexOf('// Canonical card tree.')).match(/🔒 LV\.2/g) || []).length === 1);
  const search = read('search.html');
  check('search.html: 승진 가산점 공개 정렬 + 로컬 정렬 + 안내', search.includes('<option value="promotion_designation">승진 가산점</option>') && !search.includes('disabled>🔒 승진 가산점') && search.includes("publicSort.value==='promotion_designation'") && search.includes('promotionRank={rows,total:totalCount||0}') && search.includes('승진 가산점은 비회원부터 공개'));
  const lv1 = read('search-lv1.html'), ls = read('js/level-search.js');
  check('search-lv1: 승진 가산점 enabled + JS tier 0 + paint 전 레벨', lv1.includes('<option value="promotion_designation">승진 가산점</option>') && !lv1.includes('disabled>🔒 승진 가산점') && ls.includes('["promotion_designation","승진 가산점",0]') && ls.includes('promotion_designation:0') && ls.includes('if(document.hidden)return;') && ls.includes('window.BeaguSchoolSearchCard?.promotionDesignation2026?.(card.dataset.schoolId)'));
  check('region feed: NATIONAL_REMOTE_SORTS tier 0', read('js/region-personal-feed-v1.js').includes("['promotion_designation','승진 가산점',0,'',1]"));
  const report = read('school-report.html');
  check('school-report: 비회원·Lv.1도 승진 가산점 참고 공개(Lv.2 잠금은 공시가격·0904만)', report.includes("public-promotion:") && report.includes("promotionLabel2026(schoolId)||'해당 없음'") && report.includes("{label:labels[0],value:'🔒 LV.2',note:''},\n          {label:labels[1],value:promoLabel"));
  const edge = fs.readFileSync('/workspace/work/v202228/server/beagu-level-api.index.v125.ts', 'utf8');
  check('Edge v125: nationalRank promotion 전 레벨 + p_designated 전체 + region 승진 정렬 Lv1+', edge.includes("'like_count',\n        'promotion_designation',") && edge.includes("p_designated: sort === 'promotion_designation' ? approvedRemoteSchoolIds2026(tier) : [],") && edge.includes("if (sort === 'september_participation_rate' && Number(session.access_level) !== 2)") && edge.includes("projectRemoteSchoolDesignations2026(d.rows.map((r)=>r.school_id), 0)") && edge.includes("(sort === 'promotion_designation' ? Number(current.access_level) < 1 : Number(current.access_level) !== 2)"));
  const guide = read('guide-levels.html'), about = read('about.html'), policy = read('release-policy.html'), faq = read('faq.html');
  check('guides: 비회원 row에 승진가산점 공개 + Lv.2 목록에서 제거', [guide, about, policy].every((p) => p.includes('승진 가산점 지정(도서·벽지·접적) 확인·정렬') && !p.includes('0904 참여율·승진 가산점</td>')));
  check('faq: 비회원 공개 문장(본문 + JSON-LD)', (faq.match(/승진 가산점 지정\(도서·벽지·접적\) 학교 정보는 비회원부터 모든 레벨에서 확인·정렬할 수 있어요\./g) || []).length === 2);
  check('agents regenerated with promotion public wording', read('agents/levels.md').includes('승진 가산점 지정(도서·벽지·접적)') && read('agents/levels.md').includes('비회원부터 모든 레벨에서 확인·정렬') && read('agents/faq.md').includes('승진 가산점 지정(도서·벽지·접적) 학교 정보는 비회원부터 모든 레벨에서 확인·정렬'));
}

// ── 6. privacy.html 개인정보 관리 중심 개편 + 볼리 토스 공 터치 수정 ─────────
{
  const privacy = read('privacy.html');
  const article = (privacy.match(/<main>[\s\S]*?<\/main>/) || [''])[0];
  check('privacy: 5개 절, 개인정보 관리만', (article.match(/<h2 id="/g) || []).length === 5 && ['수집하는 정보와 원칙', '이용 목적과 보관·파기 원칙', '제3자 제공과 처리 위탁', '이용자의 권리와 문의 방법', '시행일과 개정 안내'].every((t) => article.includes(t)));
  check('privacy: 내부 웹 구조·저장소 키·API 제거', !/localStorage|sessionStorage|beagu-visitor-v1|beagu-widget-device-v1|beagu-level-session-v1|owner-device|Supabase|jsDelivr|GitHub|API|sessionStorage/i.test(article));
  check('privacy: 최소 수집·비식별·AI 마스킹 원칙 유지', ['이름·전화번호·이메일·주민등록번호처럼 개인을 알아볼 수 있는 정보를 일괄로 수집하지 않습니다', '회원번호', '학교 단위 조사 통계', '개인 계정과 연결하지 않습니다', '가려서 저장합니다', '시행일은 2026년 12월 27일'].every((k) => article.includes(k)));

  const css = read('styles/beagu-bolly-toss-v1.css');
  check('toss CSS: overlay ball pointer-events auto', css.includes('.toss-arena--overlay .toss-ball{pointer-events:auto}'));
  check('toss CSS key o in index/school-qa/widget', read('index.html').includes('styles/beagu-bolly-toss-v1.css?v=20261228-v202231c') && read('school-qa.html').includes('styles/beagu-bolly-toss-v1.css?v=20261228-v202231c') && read('js/beagu-bolly-widget-v1.js').includes('styles/beagu-bolly-toss-v1.css?v=20261228-v202231c'));
}

console.log('PASS v202228o local batch 14 (' + passed + ' checks)');
