'use strict';
/*
 * 2027-01-01 게임 입장 통일 계약 (브라우저·네트워크 없음)
 *  — 공개된 3게임(선생님배구 1.0 · 험난한 교직생활/별빛교직 · 볼리 토스)의 입장이
 *    「공용 학교 선택기(인라인) → 고른 학교·난이도 → 「▶ 이 학교로 시작」 → 게임 시작」 하나로 같다.
 *  1) 세 게임 공용 시작 문구 모듈/스타일(20270101-gameentry1)을 모두 싣는다.
 *  2) 문구·상태(미선택 / 비적격 / 선택)가 한 곳(js/arcade-game-entry-v1.js)에서 나온다.
 *  3) 볼리 토스는 자동 팝업 대신 게임 전 화면에서 시작하고, 시작 전에는 엔진을 만들지 않는다.
 *  4) 선생님배구 1.0 은 「▶ 이 학교로 시작」을 눌러야 로비로 들어간다(즉시 choose 하지 않음).
 *  5) 별빛교직은 주 시작 버튼 하나 + 기존 티쳐런은 작은 보조 링크다.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let passed = 0;
const check = (name, cond, detail) => { assert.ok(cond, name + (detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 400) : '')); passed += 1; };

const KEY = '20270101-gameentry1';
const FUN_KEY = '20270101-volleyfun1';
const entry = read('js/arcade-game-entry-v1.js');
const entryCss = read('styles/arcade-game-entry-v1.css');
const run = read('teacher-run.html');
const preview = read('teacher-run-4-preview.html');
const solo = read('teacher-volleyball.html');
const duel = read('teacher-volleyball-duel.html');
const bolly = read('teacher-bolly-toss.html');
const full = read('js/beagu-bolly-toss-full-v1.js');
const page = read('js/volleyball-pvp/r21/page.mjs');
const integration = read('js/volleyball-pvp/r18/integration.mjs');

// ── 1. 공용 시작 문구·스타일 ────────────────────────────────────────────────
check('공용 시작 문구: 세 상태의 문구가 한 모듈에 있다',
  entry.includes('choose:"🏫 학교 선택하기"') && entry.includes('change:"🏫 다른 학교 검색"') &&
  entry.includes('start:"▶ 이 학교로 시작"') && entry.includes('needSurvey:"2026년 조사 참여 후 시작 가능"') &&
  entry.includes('difficultyNote:"게임 난이도는 고른 학교가 정합니다."'));
check('공용 시작 문구: 상태 판정과 버튼/안내 적용 헬퍼',
  entry.includes('function status(school){') && entry.includes('function primaryLabel(school){') &&
  entry.includes('function detail(school){') && entry.includes('function applyButton(button,school){') &&
  entry.includes('window.ArcadeGameEntry={'));
check('공용 시작 문구: 네트워크·저장소를 건드리지 않는다(입장 문구만)',
  !/\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|setInterval|setTimeout)\b/.test(entry));
check('공용 시작 CSS: 상태 줄·난이도 안내·숨김 규칙', entryCss.includes('.arcade-entry-detail{') && entryCss.includes('.arcade-entry-note{') && entryCss.includes('.arcade-entry-detail[hidden]{display:none!important}'));
check('다섯 페이지(런·미리보기·배구·대결·볼리 토스)가 같은 키로 공용 시작 자산을 싣는다',
  [run, preview, solo, duel, bolly].every((h) => h.includes('styles/arcade-game-entry-v1.css?v=' + KEY) && h.includes('js/arcade-game-entry-v1.js?v=' + KEY)));

// ── 2. 선생님배구(컴퓨터 대결) ──────────────────────────────────────────────
check('컴퓨터 대결: 준비 화면 안내·버튼이 공용 문구를 쓴다',
  solo.includes('const entry=window.ArcadeGameEntry;') && solo.includes('readyDetail.textContent=entry?entry.detail(chosen):') &&
  solo.includes('if(entry)entry.applyButton(schoolChooseButton,chosen);') && !solo.includes('▶ 이 학교로 시작하기') &&
  !solo.includes('2026 배구지수 조사 참여 후 시작할 수 있습니다.'));
check('컴퓨터 대결: 아래 시작 버튼도 같은 「▶ 이 학교로 시작」 문구(비적격은 잠금 유지)',
  solo.includes('state.phase === "ready" ? (entry?entry.primaryLabel(chosen):"▶ 이 학교로 시작") : "⏹ 여기까지 기록"') &&
  solo.includes('schoolChooseButton.hidden=!isReady') && solo.includes('readyTitle.textContent=chosen?.eligible?chosen.school_name:chosen?"조사 참여 필요":"선생님배구 1.0"'));

// ── 3. 별빛교직/험난한 교직생활 ─────────────────────────────────────────────
check('런: 주 시작 버튼은 「▶ 이 학교로 시작」(별빛교직 최신) · 기존 티쳐런은 작은 보조 링크',
  run.includes('const startLabel = window.ArcadeGameEntry ? window.ArcadeGameEntry.primaryLabel(selected) :') &&
  run.includes('{label:startLabel,detail:"별빛교직 · 최신",action:enterSemester}') &&
  run.includes('{label:"기존 티쳐런으로 놀기",action:classicStart}') &&
  run.includes('classic.classList.add("term-classic-link")') && !run.includes('✦ 별빛교직 · 최신') &&
  preview.includes('{label:startLabel,detail:"별빛교직 · 최신",action:enterSemester}') && preview.includes('기존 티쳐런으로 놀기'));
check('런: 비적격 「🏫 다른 학교 검색」은 선택을 지우고 검색으로 돌아간다',
  run.includes('action:()=>{if(!ready){if(selected)return schoolPicker.resetForChange();return schoolPicker.focus();}return classicStart();}};') &&
  run.includes('selected?"2026년 조사 참여 후 시작 가능":(window.ArcadeGameEntry?window.ArcadeGameEntry.COPY.difficultyNote:"")'));
check('런 CSS: 기존 티쳐런 링크(밑줄·보조) 와 주 버튼 작은 글자 색', read('styles/teacher-run-semester-v1.css').includes('#choices.arcade-school-action-row > #classic-entry {') && read('styles/teacher-run-semester-v1.css').includes('#choices.arcade-school-action-row > .term-entry small { color:#fff3c4; }'));

// ── 4. 선생님배구 1.0(1:1 대결) ─────────────────────────────────────────────
check('대결 페이지: 학교 선택기 아래 시작 패널(안내 줄·시작 버튼) · 로비와 분리',
  duel.includes('<div id="school-picker-home"><section id="arcade-school-picker" aria-label="학교 선택"></section><div id="duel-start-panel" class="duel-start-panel">') &&
  duel.includes('id="duel-start-detail" class="arcade-entry-detail" role="status">게임 난이도는 고른 학교가 정합니다.</p>') &&
  duel.includes('id="duel-start-btn"') && duel.includes('▶ 이 학교로 시작') === false && duel.includes('id="lobby"'));
check('대결 page: 시작 전 로비·대전 나가기 숨김 · 선택 상태를 시작 버튼/안내에 반영',
  page.includes('function paintStart(s){') && page.includes('entry.applyButton(startBtn,chosen)') &&
  page.includes('startDetail.textContent=entry.detail(chosen)') &&
  page.includes('const started=!!s.selectedSchool;if(startPanel)startPanel.hidden=started;root.hidden=!started;stop.hidden=!started;paintStart(s);') &&
  page.includes('update(core.controller.state());') && page.includes('void core.begin()'));
check('대결: 학교를 고르는 즉시가 아니라 begin()에서 choose · 기존 초대/변경 흐름 유지',
  integration.includes('picker.onChange=school=>{') && !integration.includes('picker.onChange=school=>{void choose(school);}') &&
  integration.includes('async function begin(){') && integration.includes('return {controller:exposed,choose,begin,frame(input){') &&
  integration.includes('picker.onRequestChange=async()=>{') && integration.includes('confirmChange()') &&
  integration.includes('choice:choiceView()') && integration.includes('const wanted=selectionBusy||active(s.room);') && integration.includes('schoolModal.append(schoolNode)') === false && page.includes('schoolModal.append(schoolNode)'));
check('대결: 모듈 캐시 키 — boot·page·integration(재미 개선 뒤 ' + FUN_KEY + ')', read('js/volleyball-pvp/boot.mjs').includes("'./r21/page.mjs?v=" + FUN_KEY + "'") && page.includes("'../r18/integration.mjs?v=" + FUN_KEY + "'") && duel.includes('js/volleyball-pvp/boot.mjs?v=' + FUN_KEY) && duel.includes('styles/volleyball-duel-v1.css?v=' + FUN_KEY));

// ── 5. 볼리 토스 ────────────────────────────────────────────────────────────
check('볼리 토스 페이지: 게임 전 화면(인라인 선택기·안내·시작·연습) + 게임 화면 분리',
  bolly.includes('<section id="btfStart" class="btf-start" aria-labelledby="btfStartTitle">') &&
  bolly.includes('<div id="btfStartPickerHome"><section id="btfSchoolPicker" aria-label="학교 선택"></section></div>') &&
  bolly.includes('id="btfStartDetail" class="arcade-entry-detail" role="status">게임 난이도는 고른 학교가 정합니다.</p>') &&
  bolly.includes('id="btfStartBtn" class="btf-start-btn">🏫 학교 선택하기</button>') &&
  bolly.includes('id="btfStartPractice" class="btf-start-practice">🏫 학교 없이 연습하기</button>') &&
  bolly.includes('<div id="btfGame" class="btf-game" hidden>') && bolly.includes('<div id="btfSchoolMount" class="btf-school-mount"></div>') &&
  bolly.includes('styles/beagu-bolly-toss-full-v1.css?v=' + KEY) && bolly.includes('js/beagu-bolly-toss-full-v1.js?v=' + KEY));
check('볼리 토스 모듈: 자동 팝업 제거 · showStart/beginFromStart/paintStart · 같은 선택기 하나를 옮겨 쓴다',
  full.includes('function showStart() {') && full.includes('function beginFromStart(withSchool) {') && full.includes('function paintStart() {') &&
  full.includes('function movePickerTo(target) {') && full.includes('window.ArcadeGameEntry') && full.includes('entry.applyButton(startBtn, chosen)') &&
  full.includes('entry.detail(chosen)') && !full.includes('openSchoolFirst') && !full.includes('hasSavedSchool') &&
  /if \(unlocked\) \{[\s\S]*?showStart\(\);/.test(full) && full.includes('if (!main.hidden) { document.body.classList.add("btf-open"); syncTop(); showStart(); }'));
check('볼리 토스 모듈: 시작 전에는 엔진을 만들지 않는다(start()는 beginFromStart에서만)',
  /function beginFromStart\(withSchool\) \{[\s\S]*?start\(\);\s*window\.setTimeout\(syncTop, 120\);/.test(full));
check('볼리 토스 CSS: 게임 전 화면·게임 화면 전환', read('styles/beagu-bolly-toss-full-v1.css').includes('.btf-game {') && read('styles/beagu-bolly-toss-full-v1.css').includes('.btf-start {') && read('styles/beagu-bolly-toss-full-v1.css').includes('.btf-start-btn, .btf-start-practice {'));

// ── 6. 판·점수 계약 불변 ─────────────────────────────────────────────────────
check('점수·물리 무변경: 엔진과 공식 기록 페이로드를 건드리지 않았다',
  read('js/volleyball-pvp/r15/engine.mjs').includes('onImpact({side:p.side,spike,precise,charged,x:b.x,y:b.y})') &&
  read('js/volleyball-pvp/r15/match.mjs').includes('if(role==="host"&&validImpact(e))send("point",{type:"impact",...e});') &&
  read('js/beagu-bolly-toss-v1.js').includes('hits += 1;'));

console.log('PASS v20270101 gameentry contract (' + passed + ' checks)');
