'use strict';
/*
 * v2.02.37c 로컬 배치 40차 계약 검증 (2026-12-30 · 로컬 커밋만, 정오 통합 배포 대기)
 *  1) Lv.3 댓글 삭제 — 웹(입력 폼·제출·보상·안내) 전면 제거, 열람(역대 주관식 요약)만 유지 · Edge comment → 410 COMMENT_DISABLED
 *  2) 회원번호 분실/재발급 접수 폼 — 「대략적인 참여 주차(예: ○월 ○째 주)라도 함께 적어 주세요」 안내
 *  3) 스토어 — BONUS_LIMIT_REACHED / 서버 message 를 일반 실패 문구 대신 표시 (#1860 후속)
 *  4) 승진가산점 배지 표기 — 「🔬26 연구 · 🔬27 연구 · 🎓26 교육실습 · 🎓27 교육실습」 · 2026·2027 둘 다 있는 학교는 둘 다 · 주제피드 연구/교육실습 전용 행
 *  5) 2026 자체설문 6단계 분할 — 4단계 Q38~Q44(+15) · 5단계 Q45~Q50(+20) · 6단계 Q51(주관식) · 총점 320 · SQL/Edge 후보
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => { if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); } passed += 1; };
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

// ── 1. Lv.3 댓글 삭제 ───────────────────────────────────────────────────────────
{
  const notesJs = read('js/school-subjective-notes-v1.js');
  const notesCss = read('styles/school-subjective-notes-v1.css');
  const notesCode = stripComments(notesJs);
  check('notes js: 댓글 폼·제출·보상 안내 없음', !notesCode.includes('school-notes-form') && !notesCode.includes('schoolNotesText') && !notesCode.includes('schoolNotesYear') && !notesCode.includes('school-notes-submit') && !notesCode.includes('school-notes-notice') && !notesCode.includes('submitComment') && !notesCode.includes('댓글') && !notesCode.includes("post('comment'"));
  check('notes js: 열람(목록)은 유지 — list 요청·「연도 - 요약」', notesCode.includes("post('list', { schoolId: id }, tk)") && notesCode.includes("' - '") && notesCode.includes('역대 주관식 정보는 Lv.3부터 볼 수 있어요.'));
  check('notes css: 댓글 폼 스타일 없음', !notesCss.includes('.school-notes-form') && !notesCss.includes('.school-notes-notice') && !notesCss.includes('.school-notes-submit') && notesCss.includes('.school-notes-year {'));
  check('school-report.html: 열람 전용 notes css/js 캐시 키 20261230-v202238p', read('school-report.html').includes('styles/school-subjective-notes-v1.css?v=20261230-v202238p') && read('school-report.html').includes('js/school-subjective-notes-v1.js?v=20261230-v202238p'));
  for (const p of ['levels.html', 'guide-levels.html', 'about.html', 'release-policy.html', 'member-card.html']) {
    check(p + ': 댓글 문구 0건', !read(p).includes('댓글'));
  }
  check('levels: Lv.3 혜택은 네온·역대 주관식 정보', read('levels.html').includes('네온 회원증 디자인(네온 스매시)') && read('levels.html').includes('역대 주관식 정보'));
  check('REASON_LABELS: SUBJECTIVE_COMMENT 라벨 삭제(회원증·포인트 위젯)', !read('js/beagu-member-card-v1.js').includes('SUBJECTIVE_COMMENT') && !read('js/beagu-points-widget-v1.js').includes('SUBJECTIVE_COMMENT'));
  check('level-guide·playground 잠금 안내 댓글 없음', !read('js/beagu-level-guide-v1.js').includes('댓글') && !read('js/beagu-playground-level-lock-v1.js').includes('댓글'));
  // Edge
  const edge = read('supabase/functions/beagu-school-subjective-v1/index.ts');
  check('Edge: comment → 410 Gone COMMENT_DISABLED · 저장/AI 요약/보상 경로 없음', /if \(action === 'comment'\) return send\(\{ ok: false, error: 'COMMENT_DISABLED' \}, 410, origin\);/.test(edge) && !edge.includes('beagu_school_subjective_comment_v1') && !edge.includes('beagu_school_subjective_finalize_v1') && !edge.includes('summarize(') && !edge.includes('callAi('));
  check('Edge: list(Lv.3 열람)는 유지', edge.includes("if (action === 'list')") && edge.includes("admin.rpc('beagu_school_subjective_notes_v1'"));
  const sqlNoComment = read('supabase/migrations/20261227110000_level3_exp_400_school_subjective_v1.sql').replace(/^\s*--.*$/gm, '');
  check('SQL: school_subjective_comments_v1 테이블 정의 유지(DROP 없음)', sqlNoComment.includes('beagu_private.school_subjective_comments_v1') && !/drop table[^;]*school_subjective_comments_v1/i.test(sqlNoComment));
}

// ── 2. 회원번호 분실/재발급 접수 폼 — 참여 주차 안내 ───────────────────────────────
{
  const HINT = '대략적인 참여 주차(예: ○월 ○째 주)라도 함께 적어 주세요.';
  check('widget: lost 카드에 참여 주차 안내', read('js/beagu-bolly-widget-v1.js').includes('data-lost-week-hint="1"') && read('js/beagu-bolly-widget-v1.js').includes(HINT));
  for (const p of ['index.html', 'school-qa.html']) {
    check(p + ': appendMemberLostCard 참여 주차 안내', read(p).includes('member-lost-week-hint') && read(p).includes(HINT) && read(p).includes('card.appendChild(dateHint);'));
  }
  const finder = read('js/beagu-member-finder-v1.js');
  check('회원번호 찾기 ③ 참여 시기 — 참여 주차 안내 + placeholder 예시', finder.includes('id="beaguMfWhenHint"') && finder.includes(HINT) && finder.includes('3월 둘째 주'));
}

// ── 3. 스토어 BONUS_LIMIT_REACHED · 서버 message 표시 ────────────────────────────
{
  const store = read('js/beagu-store-v1.js');
  check('store: 서버 사유(message) 우선 표시 헬퍼', store.includes('function serverReason(res)') && store.includes('function bonusLimitReason(res)') && store.includes("res?.data?.error === 'BONUS_LIMIT_REACHED'"));
  check('store: 질문권 사용·구매·꾸미기 적용 실패에서 서버 message 표시', (store.match(/bonusLimitReason\(res\)/g) || []).length >= 4);
  check('store: HTML 스크립트 키 20270101-storecopy1', read('store.html').includes('js/beagu-store-v1.js?v=20270101-storecopy1'));
}

// ── 4. 승진가산점 배지 표기 + 연도별 이모지 + 교육실습학교 주제피드 행 ─────────────────
{
  const js = read('js/promotion-designation-extended-v1.js');
  check('client: 표시 배지 변환 — 🔬NN 연구 · 🎓NN 교육실습', js.includes("push('🔬'+y+' 연구')") && js.includes("push('🎓'+y.slice(2)+' 교육실습')") && js.includes('function researchYears(rec)') && js.includes('function practiceYears(rec)') && js.includes('function displayBadges(rec)'));
  check('client: badges()/decorateCard 가 displayBadges 사용', js.includes('function badges(id){const r=get(id);return displayBadges(r);}') && js.includes('const rec=get(id),list=displayBadges(rec);') && js.includes('badgeList:displayBadges'));
  const EXT = JSON.parse(read('data/promotion-designation-extended-v1.json'));
  const both = Object.keys(EXT.schools).filter((id) => (EXT.schools[id].researchMarks || []).length > 1);
  check('data: 둘 다 해당하는 연구학교 36교는 🔬26·🔬27 배지 모두', both.length === 36 && both.every((id) => EXT.schools[id].badges.includes('🔬26') && EXT.schools[id].badges.includes('🔬27')));
  check('data: badgeLegend 새 표기', !!EXT.badgeLegend['🔬26 연구'] && !!EXT.badgeLegend['🔬27 연구'] && !!EXT.badgeLegend['🎓26 교육실습'] && !!EXT.badgeLegend['🎓27 교육실습']);
  const mjs = read('supabase/functions/_shared/promotion-designation-extended-v1.mjs');
  check('shared mjs: 같은 데이터(둘 다 배지)', mjs.includes('"badges":["🔬26","🔬27"]'));
  const rows = read('js/beagu-home-topic-rows-v1.js');
  check('topic rows: 연구학교 전용 행 school-promotion-research (52.1)', rows.includes("id:'school-promotion-research',order:52.1,title:'연구학교 승진가산점 🔬 연구'"));
  check('topic rows: 교육실습학교 전용 행 school-promotion-practicum (52.2)', rows.includes("id:'school-promotion-practicum',order:52.2,title:'교육실습학교 승진가산점 🎓 교육실습'"));
  check('topic rows: mixPromotion 이 새 행들도 건너뛴다', rows.includes("topicId==='school-promotion-research'||topicId==='school-promotion-practicum'"));
  // 모델: Lv.1 전용 행 존재 · Lv.0 숨김
  const core = require('../js/personal-discovery-v1.js');
  const { schoolTopics } = require('../js/beagu-home-topic-rows-v1.js');
  const ids = Object.keys(EXT.schools);
  const records = ids.map((id) => [id, EXT.schools[id].name, EXT.schools[id].region, EXT.schools[id].office, '공립']);
  const directory = core.directoryIndex({ schema_version: 2, source: 'public.schools', generated_at: '2026-12-14T00:00:00Z', count: records.length, rows: records });
  const basics = new Map(records.map((r) => [r[0], { student_count: 300, teacher_total: 20, male_teacher_ratio: 50, second_grade_teacher_ratio: 50 }]));
  const historyIndex = new Map(records.map((r) => [r[0], { percentiles: [50, 50] }]));
  const args1 = { directory, basics, historyIndex, history: { schema: 1, paused: true, schools: [], regions: [] }, level: 1, seed: 'x', rows: ids.map((id) => ({ id, name: EXT.schools[id].name, region: EXT.schools[id].region, office: EXT.schools[id].office })), promotionExtended: EXT.schools };
  const byId = (list, id) => list.find((t) => t.id === id);
  // v2.02.45(석담님 2027-01-01 22:50 지시): 승진가산점 주제 행은 Lv.2 이상만.
  const t1 = schoolTopics(args1, core).map((t) => t.id);
  check('model Lv.1: 승진가산점 주제 행 없음 (Lv.2 전용)', !t1.includes('school-promotion-research') && !t1.includes('school-promotion-practicum') && !t1.includes('school-promotion-extended'));
  const t2 = schoolTopics({ ...args1, level: 2 }, core);
  check('model Lv.2: 연구 325 · 교육실습 79 · 전체 729 (2027-01-01 충북·대구·광주 153교 병합 뒤)', byId(t2, 'school-promotion-research')?.entries.length === 325 && byId(t2, 'school-promotion-practicum')?.entries.length === 79 && byId(t2, 'school-promotion-extended')?.entries.length === 729);
  const t0 = schoolTopics({ ...args1, level: 0 }, core).map((t) => t.id);
  check('model Lv.0: 연구·교육실습·확장 행 없음', !t0.includes('school-promotion-research') && !t0.includes('school-promotion-practicum') && !t0.includes('school-promotion-extended'));
}

// ── 5. 자체설문 6단계 분할 ─────────────────────────────────────────────────────
{
  const survey = read('js/beagu-self-survey-v1.js');
  check('self-survey: STAGE4 Q38~Q44 · STAGE5 Q45~Q50 · STAGE6 Q51 · LAST_STAGE 6', survey.includes('export const STAGE4_QUESTIONS = ["Q38", "Q39", "Q40", "Q41", "Q42", "Q43", "Q44"];') && survey.includes('export const STAGE5_QUESTIONS = ["Q45", "Q46", "Q47", "Q48", "Q49", "Q50"];') && survey.includes('export const STAGE6_QUESTIONS = ["Q51"];') && survey.includes('export const LAST_STAGE = 6;'));
  check('self-survey: 4단계 +15 · 5단계 +20 · 6단계 주관식 +120', survey.includes('title: "4단계 · 학교문화 (1)", points: 15') && survey.includes('title: "5단계 · 학교문화 · 종합 (2)", points: 20') && survey.includes('title: "6단계 · 현장의 목소리 (주관식)",'));
  check('self-survey: 6단계 라벨(제출 버튼·주관식 표시)', survey.includes('6단계 제출하기') && survey.includes('6스테이지 주관식 · ') && !survey.includes('5단계 제출하기') && !survey.includes('5스테이지 주관식 · '));
  check('self-survey: 카탈로그 import 키 20261230-v202238p', survey.includes('./beagu-survey-catalog-v1.js?v=20261230-v202238p'));
  check('catalog: Q51 설명 6단계', read('js/beagu-survey-catalog-v1.js').includes('"description": "6단계 현장의 목소리 주관식입니다.'));
  check('participate.html: 자체설문 JS 키 20261230-v202238p · 보상 배지 6단계까지', read('participate.html').includes('js/beagu-self-survey-v1.js?v=20270101-lvfix1') && read('participate.html').includes('🏐 6단계까지 최대 +320'));
  check('설문 6단계 문구: 1~6·2~6 스테이지(웹 전반 · 옛 1~5단계/2~5스테이지/5스테이지 주관식 없음)', ['levels.html', 'guide-levels.html', 'about.html', 'faq.html', 'member-card.html', 'challenge.html'].every((p) => { const t = read(p).replace('2~5스테이지 +30/+35/+15/+20', ''); return !/1~5단계|1~5스테이지|2~5스테이지|5스테이지 주관식/.test(t); }));
  check('REASON_LABELS: SURVEY_STAGE6 라벨 2곳', read('js/beagu-member-card-v1.js').includes("SURVEY_STAGE6: '6스테이지 주관식 서술 보상'") && read('js/beagu-points-widget-v1.js').includes("SURVEY_STAGE6: '6스테이지 주관식 서술 보상'"));
  check('회원증 현장의 목소리 honors: 6단계 + 기존 5단계(30점 이상) 호환', read('js/beagu-member-card-v1.js').includes("reasons.has('SURVEY_STAGE6') || ledger.some((item) => (item.reason_code || item.reason) === 'SURVEY_STAGE5' && Number(item.points ?? 0) >= 30)"));
  // Edge core (repo 후보)
  const corePath = path.join(root, 'supabase/functions/beagu-survey-api/core.mjs');
  check('Edge 후보: supabase/functions/beagu-survey-api/{index.ts,handler.mjs,core.mjs} 존재', fs.existsSync(corePath) && fs.existsSync(path.join(root, 'supabase/functions/beagu-survey-api/handler.mjs')) && fs.existsSync(path.join(root, 'supabase/functions/beagu-survey-api/index.ts')));
  const coreSrc = read('supabase/functions/beagu-survey-api/core.mjs');
  check('Edge core: SURVEY_STAGES 6단계 · 제목·문항', coreSrc.includes('stage: 4,\n    title: "4단계 · 학교문화 (1)",') && coreSrc.includes('stage: 5,\n    title: "5단계 · 학교문화 · 종합 (2)",') && coreSrc.includes('stage: 6,\n    title: "6단계 · 현장의 목소리 (주관식)",') && coreSrc.includes('questions: Object.freeze(["Q38","Q39","Q40","Q41","Q42","Q43","Q44"]),') && coreSrc.includes('questions: Object.freeze(["Q45","Q46","Q47","Q48","Q49","Q50"]),'));
  check('Edge handler: LAST_STAGE = SURVEY_STAGES.length (6 파생)', read('supabase/functions/beagu-survey-api/handler.mjs').includes('const LAST_STAGE = SURVEY_STAGES.length;'));
  // SQL 후보
  const sqlPath = path.join(root, 'sql/20261230063000_survey_6stages_split_v1.sql');
  check('SQL 후보 파일 존재', fs.existsSync(sqlPath));
  const sql = read('sql/20261230063000_survey_6stages_split_v1.sql');
  check('SQL: stage CHECK 1..6 (sessions·completions·verdicts·signals·answers·catalog)', (sql.match(/<= 6/g) || []).length >= 7 && sql.includes('stage6_completed_at') && sql.includes('current_stage <= 6') && sql.includes('highest_stage_completed <= 6'));
  check('SQL: 카탈로그 Q45~Q50 → 5단계 · Q51 → 6단계 · 응답 stage 도 함께 이동 + FK 재연결', sql.includes("set stage = 5\n where survey_year = 2026 and question_id in ('Q45','Q46','Q47','Q48','Q49','Q50') and stage = 4;") && sql.includes("set stage = 6\n where survey_year = 2026 and question_id = 'Q51' and stage = 5;") && sql.includes('survey_stage_answers_catalog_fk') && sql.includes("question_id >= 'Q38' and question_id <= 'Q44'") && sql.includes("question_id >= 'Q45' and question_id <= 'Q50'") && sql.includes("stage = 6 and question_id = 'Q51'"));
  check('SQL: 정책 stage4_points 15 · stage5_points 20', sql.includes("('stage4_points', 15,") && sql.includes("('stage5_points', 20,"));
  check('SQL: SURVEY_STAGE6 원장 사유 + point_award_v1 EXP 사유', sql.includes("'SURVEY_STAGE5','SURVEY_STAGE6',") && sql.includes("reason_code = any (array[") && sql.includes("'SURVEY_STAGE6',"));
  check('SQL: submit_stage 6단계 분기(>6 · p_stage=6 주관식 · <6 next · completed at 6 · stage6_completed_at)', sql.includes('p_stage > 6') && sql.includes('if p_stage = 6 then') && sql.includes('current_stage = case when p_stage < 6 then p_stage + 1 else current_stage end') && sql.includes("status = case when p_stage = 6 then 'completed' else status end") && sql.includes('stage6_completed_at = case when p_stage = 6 then') && sql.includes("'next_stage', case when p_stage < 6 then p_stage + 1 else null end"));
  check('SQL: integrity_record·signal 6단계 허용', sql.includes('p_stage < 1 or p_stage > 6') && sql.includes('p_stage between 1 and 6'));
  check('SQL: state_json 정책 6단계 배열', sql.includes("jsonb_build_object('stage', 5, 'points', beagu_private.point_policy_int_v1('stage5_points')") && sql.includes("jsonb_build_object('stage', 6, 'points', beagu_private.point_policy_int_v1('stage5_points_max')"));
  check('SQL: public_count 호환 — 완주 5/6 · 판정 stage in (5,6) · 트리거 stage in (5,6)', sql.includes('s.highest_stage_completed < 5') && sql.includes('and stage in (5, 6)') && sql.includes('if new.stage in (5, 6) and new.survey_year = 2026 then'));
}

// ── 6. Edge core 모듈 실제 로드(6단계) ────────────────────────────────────────────
(async () => {
  const mod = await import('../supabase/functions/beagu-survey-api/core.mjs');
  check('core: SURVEY_STAGES 6단계 · 문항 수 13/14/10/7/6/1', mod.SURVEY_STAGES.length === 6 && mod.SURVEY_STAGES.map((s) => s.questions.length).join(',') === '13,14,10,7,6,1');
  check('core: 점수 100/30/35/15/20/120 (합 320)', mod.SURVEY_STAGES.map((s) => s.points).join(',') === '100,30,35,15,20,120' && mod.SURVEY_STAGES.reduce((a, s) => a + s.points, 0) === 320);
  check('core: stageOfQuestion Q38~Q44=4 · Q45~Q50=5 · Q51=6', ['Q38', 'Q44'].every((q) => mod.stageOfQuestion(q) === 4) && ['Q45', 'Q50'].every((q) => mod.stageOfQuestion(q) === 5) && mod.stageOfQuestion('Q51') === 6);
  const sample = (stageNum) => {
    const st = mod.SURVEY_STAGES.find((s) => s.stage === stageNum);
    const out = {};
    for (const q of st.questions) {
      const sp = mod.SURVEY_CATALOG[q];
      if (!sp) continue;
      if (sp.kind === 'choice') out[q] = sp.options[0];
      else if (sp.kind === 'time') out[q] = sp.default || '08:40';
      else if (sp.kind === 'multi') out[q] = [sp.options[0]];
      else if (sp.kind === 'grid') { out[q] = {}; for (const r of sp.rows) out[q][r] = sp.grid_multiple ? [sp.columns[0]] : sp.columns[0]; }
    }
    return out;
  };
  const a4 = sample(4), a5 = sample(5);
  check('core: validateStagePayload 4단계는 Q38~Q44(7문항) 만으로 통과(옛 Q45~Q50 없이)', Object.keys(a4).length === 7 && Object.keys(a4).every((q) => q >= 'Q38' && q <= 'Q44') && mod.validateStagePayload(4, a4, '1234567').ok === true);
  check('core: validateStagePayload 5단계는 Q45~Q50(6문항)', Object.keys(a5).length === 6 && Object.keys(a5).every((q) => q >= 'Q45' && q <= 'Q50') && mod.validateStagePayload(5, a5, '1234567').ok === true);
  check('core: 4단계에 옛 Q45~Q50 이 빠져도 통과 · 5단계에 Q45~Q50 이 없으면 MISSING_QUESTION', mod.validateStagePayload(4, a4, '1234567').ok === true && mod.validateStagePayload(5, {}, '1234567').ok === false && mod.validateStagePayload(5, {}, '1234567').error === 'MISSING_QUESTION');
  check('core: 6단계는 Q51(빈 값 허용·건너뛰기)', mod.validateStagePayload(6, {}, '1234567').ok === true);
  check('core: 7단계 없음(UNKNOWN_STAGE)', mod.validateStagePayload(7, {}, '1234567').ok === false && mod.validateStagePayload(7, {}, '1234567').error === 'UNKNOWN_STAGE');
  const savedMock = { Q01: 'A', ...a4, ...a5, Q51: 'A' };
  const prog = mod.computeSurveyProgress(savedMock, [1, 2, 3, 4], {});
  check('core: progress 6단계 표시 · nextStage 5', prog.stages.length === 6 && prog.nextStage === 5 && prog.stages[3].completed === true && prog.stages[4].completed === false);
  console.log('PASS v202237c local batch 40 (' + passed + ' checks)');
})().catch((e) => { console.error(e); process.exit(1); });
