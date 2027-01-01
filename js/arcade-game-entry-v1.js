/* 2027-01-01 게임 입장 통일 — 선생님배구 1.0 · 험난한 교직생활/별빛교직 · 볼리 토스가 함께 쓰는 시작 문구.
   순서: 공용 학교 선택기(인라인) → 고른 학교·난이도 표시 → 「▶ 이 학교로 시작」 → 게임 시작.
   입장 문구만 담당한다(점수·저장·네트워크 없음). */
(function(){
"use strict";
const COPY=Object.freeze({
  choose:"🏫 학교 선택하기",
  change:"🏫 다른 학교 검색",
  start:"▶ 이 학교로 시작",
  needSurvey:"2026년 조사 참여 후 시작 가능",
  difficultyNote:"게임 난이도는 고른 학교가 정합니다."
});
const DIFFICULTY_NAMES=Object.freeze({easy:"EASY",normal:"NORMAL",hard:"HARD",very_hard:"VERY HARD",extreme:"EXTREME"});
function status(school){
  if(!school||typeof school!=="object"||!school.school_id)return "empty";
  return school.eligible===true?"ready":"ineligible";
}
function primaryLabel(school){
  const s=status(school);
  return s==="ready"?COPY.start:s==="ineligible"?COPY.change:COPY.choose;
}
function primaryAria(school){
  const s=status(school);
  return s==="ready"?"선택한 학교로 게임 시작":s==="ineligible"?"다른 학교 검색":"학교 선택하기";
}
function difficultyName(school){
  return school&&typeof school.difficulty==="string"&&DIFFICULTY_NAMES[school.difficulty]?DIFFICULTY_NAMES[school.difficulty]:"";
}
// empty: 시작 전 안내(난이도는 학교가 정한다) · ineligible: 조사 참여 안내 · ready: 학교명·난이도
function detail(school){
  const s=status(school);
  if(s==="ready"){
    const tier=difficultyName(school);
    return school.school_name+(tier?" · 게임 난이도 "+tier:"");
  }
  if(s==="ineligible")return COPY.needSurvey;
  return COPY.difficultyNote;
}
function applyButton(button,school){
  if(!button)return;
  button.textContent=primaryLabel(school);
  button.setAttribute("aria-label",primaryAria(school));
}
window.ArcadeGameEntry={COPY,DIFFICULTY_NAMES,status,primaryLabel,primaryAria,difficultyName,detail,applyButton};
})();
