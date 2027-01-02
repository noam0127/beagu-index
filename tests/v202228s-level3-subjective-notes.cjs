'use strict';
/*
 * v2.02.28s — 레벨 3(경험치 400 EXP) · 학교 상세 하단 「역대 주관식 정보」 계약 검증 (v2.02.37c 배치 40차: 댓글 삭제 반영)
 * (브라우저·네트워크 없음, 정적 + 모듈 로드)
 *  1) SQL 초안: lv3_threshold 400 · point_level_from_total_v1 0/1/2/3 · SUBJECTIVE_COMMENT ·
 *     네온(카드 네온 스매시) Lv.3 해금 · 주관식 요약/댓글 테이블·RPC·보상 상한
 *  2) 주변학교: showNearby 무한스크롤 제거 · 2개 미리보기(nearbyPreview) · 기존 nearbyPage API 유지
 *  3) 웹: 새 school-subjective-notes-v1.js/css · school-report.html 로드 · 줄 형식 「연도 - 요약」 ·
 *     안내 한 줄 · Lv.3 잠금 안내 · API 없음/미배포 폴백
 *  4) 레벨 표기: levels.html Lv.3 카드·400 EXP · level-state expLevel · level-guide tier 3
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond) => { assert.ok(cond, name); passed += 1; };

// ── 1. SQL 마이그레이션 초안 ────────────────────────────────────────────────
{
  const sqlPath = 'supabase/migrations/20261227110000_level3_exp_400_school_subjective_v1.sql';
  const sql = read(sqlPath);
  check('sql: lv3_threshold 400 정책', sql.includes("('lv3_threshold', 400") && sql.includes('on conflict (policy_key) do update'));
  check('sql: point_level_from_total_v1 400→Lv.3', /when coalesce\(p_total, 0\) >= coalesce\(beagu_private\.point_policy_int_v1\('lv3_threshold'\), 400\) then 3::smallint/.test(sql));
  check('sql: point_level_for_member_v1 실효 레벨 그대로 사용', sql.includes('beagu_private.point_level_from_total_v1(beagu_private.point_exp_v1(p_member))::smallint'));
  check('sql: SUBJECTIVE_COMMENT / school_note 원장 허용', sql.includes("'SUBJECTIVE_COMMENT'") && sql.includes("'school_note'") && sql.includes('point_ledger_v1_reason_code_check'));
  check('sql: point_award_v1 SUBJECTIVE_COMMENT 를 EXP 지급 사유에 포함', sql.includes("'SURVEY_STAGE4','SURVEY_STAGE5',\n                           'SUBJECTIVE_COMMENT',"));
  check('sql: 네온(card_neon_smash) Lv.3 미만 구매 차단', sql.includes("v_item.item_id = 'card_neon_smash'") && sql.includes("'error', 'LEVEL3_REQUIRED'") && sql.includes("point_policy_int_v1('neon_min_level'), 3"));
  check('sql: 네온 장착도 Lv.3 미만 차단', sql.includes("if p_item_id = 'card_neon_smash'") && sql.includes('beagu_store_equip_v1'));
  check('sql: 주관식 정보·댓글 테이블', sql.includes('beagu_private.school_subjective_notes_v1') && sql.includes('beagu_private.school_subjective_comments_v1') && sql.includes("status       text not null default 'pending'"));
  check('sql: 문장 안전 검사(한 문장·숫자 금지·학교명/인명 금지)', sql.includes('school_note_sentence_ok_v1') && sql.includes("s ~ '[0-9<>@]'") && sql.includes('char_length(s) > 80'));

  {
    const helper=fs.readFileSync('supabase/functions/_shared/school-subjective-summary-v1.mjs','utf8');
    check('신원 유추 필터(Edge): 연령·성별·가족·종교·출신·정치·건강·외모 패턴(#54271)', helper.includes("{ key: 'age', re:") && helper.includes("{ key: 'gender', re:") && helper.includes("{ key: 'family', re:") && helper.includes("{ key: 'religion', re:") && helper.includes("{ key: 'origin', re:") && helper.includes("{ key: 'politics', re:") && helper.includes("{ key: 'health', re:") && helper.includes("{ key: 'looks', re:") && helper.includes('어린(?!이집)'));
    check('신원 유추 필터(SQL): 같은 규칙이 school_note_sentence_ok_v1 에 있다', sql.includes('연령·성별·신원') && sql.includes('남교사|여교사') && sql.includes('출신|동문|모교') && sql.includes('병원|진단|질환') && sql.includes('어린(?!이집)'));
    check('신원 유추 필터: AI 요약 프롬프트에도 금지 항목 나열', helper.includes('연령·성별·신원을 유추할 수 있는 말은 남기지 않는다'));
    check('댓글 안내문(신원 표현 제외 한 줄) 삭제 — 댓글 입력 UI·댓글 문구 0건', !read('js/school-subjective-notes-v1.js').includes('짐작하게 하는 표현') && !read('js/school-subjective-notes-v1.js').replace(/\/\*[\s\S]*?\*\//g,'').replace(/^\s*\/\/.*$/gm,'').includes('댓글'));
  }
  check('sql: 목록 RPC Lv.3 게이트 + 연도/문장만', sql.includes('public.beagu_school_subjective_notes_v1') && sql.includes("'LEVEL3_REQUIRED'") && sql.includes("jsonb_build_object('year', n.year, 'sentence', n.sentence)"));
  check('sql: 댓글 RPC 저장만·상한(하루 3·학교당 1)·최소 10자', sql.includes('public.beagu_school_subjective_comment_v1') && sql.includes("'subjective_comment_daily_limit', 3") && sql.includes("'subjective_comment_school_daily_limit', 1") && sql.includes("'subjective_comment_min_chars', 10") && sql.includes("'DUPLICATE_COMMENT'"));
  check('sql: finalize 게시 + EXP·배구공 보상(멱등 source school_note:<id>)', sql.includes('public.beagu_school_subjective_finalize_v1') && sql.includes("'school_note:' || c.comment_id::text") && sql.includes("'awarded'") && sql.includes("status = 'published'"));
  check('sql: service_role 전용 권한', (sql.match(/revoke all on function public\.beagu_school_subjective_/g) || []).length >= 4 && (sql.match(/grant execute on function public\.beagu_school_subjective_/g) || []).length >= 4);
  check('sql: 원문은 비공개(notes 테이블에 raw 없음)', !/school_subjective_notes_v1\s*\([^)]*raw_text/.test(sql) && /comment on table beagu_private\.school_subjective_comments_v1/.test(sql));
}

// ── 2. 주변학교 2개 미리보기 ────────────────────────────────────────────────
{
  const js = read('js/school-discovery-v1.js');
  check('discovery: NEARBY_PREVIEW 2 + nearbyPreview export', js.includes('const NEARBY_PREVIEW=2;') && js.includes('function nearbyPreview(ordered,limit=NEARBY_PREVIEW)') && js.includes('nearbyRows,nearbyPage,nearbyPreview,NEARBY_PREVIEW'));
  check('discovery: 주변학교 더 보기 버튼·무한스크롤 제거', !js.includes('주변학교 더 보기') && !js.includes('주변학교 다시 불러오기') && !/watcher\.observe\(section\)/.test(js));
  check('discovery: showNearby 는 nearbyPreview(ordered) 만 그리고 검색 링크', js.includes('nearbyPreview(ordered).map') && js.includes("el('a','nearby-more','학교 더 찾아보기')") && js.includes("more.href='search.html'"));
  check('discovery: 기존 nearbyPage API 계약 유지', js.includes('function nearbyPage(ordered,offset,manual=false)') && js.includes('offset>=240'));
  const api = require('../js/school-discovery-v1.js');
  const ordered = Array.from({ length: 10 }, (_, i) => ({ id: 'S' + i }));
  check('discovery: nearbyPreview 는 2개만', api.nearbyPreview(ordered).length === 2 && api.nearbyPreview(ordered)[1].id === 'S1');
  const css = read('styles/school-discovery-v1.css');
  check('discovery css: nearby-more 링크 스타일', css.includes('#reportNearbySchools .nearby-more{') && css.includes('text-decoration:none'));
}

// ── 3. 학교 상세 하단 웹 UI ─────────────────────────────────────────────────
{
  const html = read('school-report.html');
  check('school-report: 열람 전용 css/js 로드(캐시 키 20261230-v202238p) + discovery 캐시 키 갱신', html.includes('styles/school-subjective-notes-v1.css?v=20261230-v202238p') && html.includes('js/school-subjective-notes-v1.js?v=20261230-v202238p') && html.includes('js/school-discovery-v1.js?v=20261228-v202233d') && html.includes('styles/school-discovery-v1.css?v=20270103-reportdesk1'));
  check('search: discovery 캐시 키 갱신', read('search.html').includes('js/school-discovery-v1.js?v=20261228-v202233d') && read('search-lv1.html').includes('js/school-discovery-v1.js?v=20261228-v202233d'));
  const js = read('js/school-subjective-notes-v1.js');
  const css = read('styles/school-subjective-notes-v1.css');
  check('notes js: 별도 파일 · 엔드포인트 beagu-school-subjective-v1', js.includes("functions/v1/beagu-school-subjective-v1") && js.includes("SECTION_ID = 'reportSchoolNotes'"));
  check('notes js: 한 줄 형식 「연도 - 요약」', js.includes("el('span', 'school-notes-year', String(item.year))") && js.includes("el('span', 'school-notes-dash', ' - ')") && js.includes("el('span', 'school-notes-sentence', item.sentence)") && js.includes("text: year + ' - ' + sentence"));
  const jsCode = js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  check('notes js: 댓글 입력 폼·제출·댓글 보상 안내 전면 삭제', !jsCode.includes('school-notes-form') && !jsCode.includes('schoolNotesText') && !jsCode.includes('schoolNotesYear') && !jsCode.includes('school-notes-submit') && !jsCode.includes('school-notes-notice') && !jsCode.includes('submitComment') && !jsCode.includes('댓글') && !jsCode.includes("post('comment'"));
  check('notes js: Lv.3 잠금 안내(댓글 없음) + 레벨업 안내 링크', js.includes('역대 주관식 정보는 Lv.3부터 볼 수 있어요.') && js.includes('lockLink.href = \'levels.html\'') && js.includes("'LEVEL3_REQUIRED'"));
  check('notes js: 서버 게이팅 응답 + 미배포/실패 폴백(안내만)', js.includes("parsed.error === 'LEVEL3_REQUIRED'") && js.includes('res.status === 404') && js.includes('지금은 역대 주관식 정보를 불러올 수 없어요. 잠시 뒤 다시 확인해 주세요.'));
  check('notes js: 전송은 textContent 만(innerHTML 없음)', !js.includes('innerHTML') && js.includes('textContent'));
  check('notes js: list 요청만 존재 · X-Beagu-Session', js.includes("post('list', { schoolId: id }, tk)") && js.includes("'X-Beagu-Session': tk") && (js.match(/post\('/g) || []).length === 1);
  check('notes css: 연도 작은 회색 배지 · 한 줄 말줄임 · 댓글 폼 스타일 없음', css.includes('.school-notes-year {') && css.includes('text-overflow: ellipsis') && css.includes('white-space: nowrap') && !css.includes('.school-notes-form') && !css.includes('.school-notes-notice') && !css.includes('.school-notes-submit') && !css.includes('list-style: disc'));
  const mod = require('../js/school-subjective-notes-v1.js');
  const line = mod.formatLine({ year: 2026, sentence: '방학 중에도 출근하는 교사가 많다는 응답이 있었어요.' });
  check('notes: formatLine → 「연도 - 요약」', line && line.text === '2026 - 방학 중에도 출근하는 교사가 많다는 응답이 있었어요.');
  check('notes: formatLine 은 해 꼬리·빈 문장·태그·80자 초과 거부', mod.formatLine({ year: 2026, sentence: '' }) === null && mod.formatLine({ year: 'x', sentence: '문장' }) === null && mod.formatLine({ year: 2026, sentence: '<b>x</b>' }) === null && mod.formatLine({ year: 2026, sentence: '가'.repeat(81) }) === null);
  const lockedPayload = mod.parseListPayload({ ok: false, error: 'LEVEL3_REQUIRED', level: 2, threshold: 400, exp_points: 250 });
  check('notes: parseListPayload 잠금 응답', lockedPayload.ok === false && lockedPayload.error === 'LEVEL3_REQUIRED' && lockedPayload.level === 2 && lockedPayload.threshold === 400 && lockedPayload.expPoints === 250);
  const listPayload = mod.parseListPayload({ ok: true, items: [{ year: 2025, sentence: '업무 분장이 자주 바뀐다는 응답이 있었어요.' }, { year: 2026, sentence: '방학 중 출근이 많다는 응답이 있었어요.' }] });
  check('notes: parseListPayload 최신 연도 정렬', listPayload.ok === true && listPayload.items[0].year === 2026 && listPayload.items[1].year === 2025);
  const lock = mod.lockCopy(2, 400, 260);
  check('notes: lockCopy 레벨업 안내(댓글 없음)', lock.title.includes('Lv.3부터') && lock.sub.includes('140') && lock.sub.includes('남았어요') && !lock.title.includes('댓글') && !lock.sub.includes('댓글'));
}

// ── 3b. Edge: 댓글 액션 410 Gone (v2.02.37c) ────────────────────────────────
{
  const edge = read('supabase/functions/beagu-school-subjective-v1/index.ts');
  check('edge: comment 액션은 410 Gone COMMENT_DISABLED 로 즉시 종료', /if \(action === 'comment'\) return send\(\{ ok: false, error: 'COMMENT_DISABLED' \}, 410, origin\);/.test(edge));
  check('edge: 댓글 저장·AI 요약·보상 RPC 호출 없음', !edge.includes('beagu_school_subjective_comment_v1') && !edge.includes('beagu_school_subjective_finalize_v1') && !edge.includes('summarize(') && !edge.includes('callAi(') && !edge.includes('GEMINI_API_KEY'));
  check('edge: list 액션은 그대로 (Lv.3 열람)', edge.includes("if (action === 'list')") && edge.includes("admin.rpc('beagu_school_subjective_notes_v1'"));
  check('edge: 댓글 기능 폐쇄 명시', edge.includes('COMMENT_DISABLED') && edge.includes('댓글 달기 기능 삭제'));
  const sqlNoComment = read('supabase/migrations/20261227110000_level3_exp_400_school_subjective_v1.sql').replace(/^\s*--.*$/gm, '');
  check('sql: school_subjective_comments_v1 테이블 정의는 유지(실행 DROP 없음)', sqlNoComment.includes('beagu_private.school_subjective_comments_v1') && !/drop table[^;]*school_subjective_comments_v1/i.test(sqlNoComment));
}

// ── 4. 레벨 표기 Lv.0/1/2/3 ────────────────────────────────────────────────
{
  const levels = read('levels.html');
  check('levels: 400 EXP · Lv.3 마일스톤 + Lv.3 카드 + 개발 중 제거', levels.includes('<span>400 EXP · Lv.3</span>') && levels.includes('data-tier="3"') && levels.includes('경험치(EXP) 400') && !levels.includes('LEVEL 3 · 개발 중'));
  check('levels: 기존 Lv.0~2 안내 유지', levels.includes('data-tier="0"') && levels.includes('data-tier="1"') && levels.includes('data-tier="2"') && levels.includes('<span>100 EXP · Lv.1</span>') && levels.includes('<span>200 EXP · Lv.2</span>') && levels.includes('설문 1스테이지 없이 게임·화면 배구공만 모으면 Lv.1은 열리지 않아요'));
  check('levels: Lv.3 혜택(네온·역대 주관식 정보) — 댓글 보상·댓글 작성 문구 0건', levels.includes('네온 스매시') && levels.includes('역대 주관식 정보') && !levels.includes('댓글') && !levels.includes('경험치(EXP) +20 · 배구공 +20'));
  const guide = read('guide-levels.html');
  check('guide-levels: Lv.3 행 갱신(개발 예정 제거 · 댓글 문구 없음)', guide.includes('<td>내게 맞는 배구지수</td>') && guide.includes('경험치(EXP) 400') && !guide.includes('<td>개발 예정</td>') && !guide.includes('댓글'));
  const state = read('js/beagu-level-state-v1.js');
  check('level-state: expLevel 로만 Lv.3 표시 · 기존 INVALID_LEVEL 검증 유지', state.includes('indicator.dataset.expLevel=String(') && state.includes("expLevel>=3?3:accountLevel") && state.includes("if(![0,1,2].includes(result?.level)||(result.level===0&&(result.authKind!=='personal'||!/^[-a-f0-9]{36}$/i.test(result.memberId||''))))throw Error('INVALID_LEVEL');"));
  const lg = read('js/beagu-level-guide-v1.js');
  check('level-guide: tier 3 · expLevel 반영(댓글 없음)', lg.includes('/^[0-3]$/.test(raw)') && lg.includes('indicator.dataset.expLevel') && lg.includes('Lv.3 전용 역대 주관식 정보와 네온 회원증 디자인(네온 스매시)을 이용할 수 있습니다.') && !lg.includes('댓글'));
  check('guide/about/release-policy/member-card: 댓글 문구 0건', ['guide-levels.html','about.html','release-policy.html','member-card.html'].every(p => !read(p).includes('댓글')));
  const agents = read('agents/levels.md');
  check('agents/levels: 400 EXP · 역대 주관식 정보 반영(댓글 없음)', agents.includes('400') && agents.includes('역대 주관식 정보') && agents.includes('네온') && !agents.includes('댓글'));
}

console.log('PASS v202228s level3 + school subjective notes (' + passed + ' checks)');
