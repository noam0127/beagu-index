'use strict';
/*
 * v2.02.45 lvfix1 (2027-01-01) — 웹설문 레벨 결함 5건 로컬 수정 계약 검증
 *   P1-1 자체설문 제출 성공 직후 beagu:level-state-change dispatch(헤더 배지 즉시 갱신, 자동로그인 여부 무관)
 *   P1-3 6단계 분할 전 완주 세션(status='completed', 5단계까지)을 완료 화면으로 라우팅(서버 변경 없음)
 *        — resume_session 응답에는 status 가 없으므로 current_stage <= highest_completed_stage 로 판별
 *   (P0-1·P0-2·P1-2 는 SQL 패치 — work/v20270101-lvfix/sql_patches/, 저장소 밖 산출물이라 여기서는 다루지 않는다.)
 *   캐시 키: js/beagu-self-survey-v1.js → v=20270101-lvfix1 (participate.html)
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, extra) => { if (!cond) { console.error('FAIL ' + name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra).slice(0, 400))); assert.ok(cond, name); } passed += 1; };

const survey = read('js/beagu-self-survey-v1.js');
const participate = read('participate.html');
const NEW_KEY = 'js/beagu-self-survey-v1.js?v=20270101-lvfix1';

// ── 1. 캐시 키 ────────────────────────────────────────────────────────────────
check('participate.html: 자체설문 JS 키 20270101-lvfix1', participate.includes(NEW_KEY) && !participate.includes('js/beagu-self-survey-v1.js?v=20261230-v202238p'));
check('카탈로그 import 키 유지(20261230-v202238p)', survey.includes('./beagu-survey-catalog-v1.js?v=20261230-v202238p'));

// ── 2. P1-1 — 제출 성공 경로의 레벨 배지 이벤트 ─────────────────────────────────
{
  const start = survey.indexOf('async function submitCurrentStage(stageDef) {');
  const end = survey.indexOf('  function renderDone() {', start);
  check('submitCurrentStage 블록 존재', start > 0 && end > start);
  const block = survey.slice(start, end);
  check('submitCurrentStage 성공 경로: clearAttention 뒤 beagu:level-state-change dispatch', block.includes('clearAttention();') && block.includes('window.dispatchEvent(new Event("beagu:level-state-change"));'));
  const clearIdx = block.indexOf('clearAttention();');
  const dispatchIdx = block.indexOf('window.dispatchEvent(new Event("beagu:level-state-change"));');
  const queueIdx = block.indexOf('queueLevelUp({');
  check('dispatch 위치: clearAttention 다음·queueLevelUp 앞(성공 경로 안)', clearIdx > 0 && dispatchIdx > clearIdx && queueIdx > dispatchIdx);
  check('dispatch 는 autoLoginWithSurveyCode 호출보다 앞(자동로그인 여부와 무관)', block.indexOf('autoLoginWithSurveyCode(state.personalCode)') > dispatchIdx);
  check('level-state-change dispatch 는 이제 3곳(자동로그인·Lv0 발급·제출 성공)', (survey.match(/window\.dispatchEvent\(new Event\("beagu:level-state-change"\)\)/g) || []).length >= 3);
}

// ── 3. P1-3 — 분할 전 완주 판별 헬퍼 ─────────────────────────────────────────────
{
  check('export function isLegacyCompletedResume(r) 존재', survey.includes('export function isLegacyCompletedResume(r) {'));
  const m = survey.match(/export function isLegacyCompletedResume\(r\) \{[\s\S]*?\n\}/);
  check('헬퍼 본문 추출', !!m);
  const factory = new Function('LAST_STAGE', m[0].replace(/^export /, '') + '\nreturn isLegacyCompletedResume;');
  const fn = factory(6);
  // 6단계 분할 전 완주(실DB 6건 모양): completed_stages [1..5] · current_stage 5 · highest 5
  check('분할 전 완주 → true', fn({ completed_stages: [1, 2, 3, 4, 5], current_stage: 5, highest_completed_stage: 5 }) === true);
  // 진행 중 6단계(6단계 Q51 제시 전): current_stage 6 · highest 5
  check('진행 중 6단계 세션 → false', fn({ completed_stages: [1, 2, 3, 4, 5], current_stage: 6, highest_completed_stage: 5 }) === false);
  // 진행 중 5단계: current_stage 5 · highest 4
  check('진행 중 5단계 세션 → false', fn({ completed_stages: [1, 2, 3, 4], current_stage: 5, highest_completed_stage: 4 }) === false);
  // 새 6단계 완주: completed_stages 에 6 — 기존 경로로 완료 화면에 간다
  check('새 6단계 완주 → false', fn({ completed_stages: [1, 2, 3, 4, 5, 6], current_stage: 6, highest_completed_stage: 6 }) === false);
  // 서버가 status 를 실어 보내면 우선
  check('status=completed(5단계 완주) → true', fn({ status: 'completed', completed_stages: [1, 2, 3, 4, 5], current_stage: 5, highest_completed_stage: 5 }) === true);
  check('status=completed(6단계 완주) → false', fn({ status: 'completed', completed_stages: [1, 2, 3, 4, 5, 6], current_stage: 6, highest_completed_stage: 6 }) === false);
  check('status=in_progress → false', fn({ status: 'in_progress', completed_stages: [1, 2, 3, 4, 5], current_stage: 5, highest_completed_stage: 5 }) === false);
  check('status=abandoned → false', fn({ status: 'abandoned', completed_stages: [1, 2, 3, 4, 5], current_stage: 5, highest_completed_stage: 5 }) === false);
  check('빈 응답·null → false', fn({}) === false && fn(null) === false && fn(undefined) === false);
}

// ── 4. P1-3 — hydrateFromServer 라우팅 · 완료 화면 연동 ──────────────────────────
{
  const h = survey.indexOf('async function hydrateFromServer() {');
  const r = survey.indexOf('  function clearAttention() {', h);
  check('hydrateFromServer 블록 존재', h > 0 && r > h);
  const block = survey.slice(h, r);
  check('hydrate: isLegacyCompletedResume 로 완주 판별 + state.legacyCompleted 기록', block.includes('const legacyCompleted = isLegacyCompletedResume(r);') && block.includes('state.legacyCompleted = legacyCompleted;'));
  check('hydrate: 완주면 6단계 완료 표시·stage=LAST_STAGE·step=-1(완료 화면)', block.includes('state.completedStages = [...state.completedStages, LAST_STAGE].sort((a, b) => a - b);') && block.includes('state.stage = LAST_STAGE;') && block.includes('state.step = -1;'));
  check('hydrate: 분할 전 5단계(Q51) 점수를 6단계 칸으로 이어받음', block.includes('state.awardedPoints[LAST_STAGE] === undefined && state.awardedPoints[5] !== undefined') && block.includes('state.awardedPoints[LAST_STAGE] = state.awardedPoints[5];'));
  check('hydrate: 완주 안내 문구', block.includes('이미 모든 단계를 마친 설문입니다. 완료 화면을 보여 드려요.'));
  check('state 기본값·persist·시작 라벨에 legacyCompleted 반영', survey.includes('legacyCompleted: false,') && survey.includes('legacyCompleted: state.legacyCompleted === true,') && survey.includes('state.legacyCompleted ? "모든 단계 완료" : `${state.stage}단계 완료`'));
  // 완료 화면: 완주 배지·0 EXP 블록 숨김·다시 보기 숨김(재제출 409 방지)
  check('renderDone: legacyCompleted 배지 「🎉 모든 단계 완료」', survey.includes('${state.legacyCompleted ? "🎉 모든 단계 완료" : `🎉 ${state.stage}단계 완료`}'));
  check('renderDone: legacyCompleted 이고 점수 0이면 +0 EXP 블록 숨김', survey.includes('${state.legacyCompleted && !(stageAwarded > 0) ? "" : `<div class="bss-done-count"'));
  check('renderDone: legacyCompleted 면 「이 단계 다시 보기」 숨김(SESSION_COMPLETED 재제출 차단)', survey.includes('${state.legacyCompleted ? "" : \'<button type="button" class="bss-link-btn" id="bssReviewBtn">이 단계 다시 보기</button>\'}'));
  check('renderDone: 6/6 완주 시 보류 레벨업 축하 flush 는 기존 그대로', survey.includes('if (completedCount >= LAST_STAGE) flushLevelUpQueue(personalCode);'));
}

console.log('PASS v20270101 lvfix contract (' + passed + ' checks)');
