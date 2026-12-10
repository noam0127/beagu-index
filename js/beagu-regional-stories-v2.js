/* Shared reviewed public regional aggregate: survey map and search preview. */
(()=>{'use strict';
const regionNames=['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
const storyLabels={school_profile:'학교·교원 통계에서 살펴본 특징',recurring:'여러 해 반복된 특징',new_2026:'2026년 새로 살펴본 특징',current_2026:'2026년에 보이는 모습',historical_snapshot:'2025년 기록에서 살펴본 특징',historical_workload:'이전 연도의 업무 관련 특징'};
const shortText=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
const storyDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)&&Number.isFinite(Date.parse(value));
function validStory(s,profile,allowHistoricalWorkload=false){
 if(!s||!shortText(s.id,100)||!Object.hasOwn(storyLabels,s.kind)||(profile?s.kind!=='school_profile':s.kind==='school_profile')||!shortText(s.title,100)||!shortText(s.text,600)||!shortText(s.evidence,800)||!Array.isArray(s.years)||!s.years.length||s.years.length>4||new Set(s.years).size!==s.years.length||!s.years.every(y=>Number.isInteger(y)&&y>=2023&&y<=2026))return false;
 if(profile)return true;
 if(s.kind==='historical_snapshot')return s.years.length===1&&s.years[0]===2025;
 if(s.kind==='historical_workload')return allowHistoricalWorkload&&s.years.length===1&&s.years[0]>=2023&&s.years[0]<=2025;
 return s.kind==='recurring'?s.years.length>=2:s.years.includes(2026);
}
function validRegionalStories(d){
 if(!d||d.schema!==2||d.scope!=='regional_public_stories_v2'||!storyDate(d.asOf)||!storyDate(d.profileAsOf)||!Array.isArray(d.regions)||d.regions.length!==17)return false;
 if((d.note!==undefined&&!shortText(d.note,600))||!shortText(d.profileNote,600))return false;
 if(new Set(d.regions.map(r=>r?.region)).size!==17)return false;
 return d.regions.every(r=>{
  if(!r||!regionNames.includes(r.region)||(r.note!==undefined&&!shortText(r.note,300))||!Array.isArray(r.profileStories)||r.profileStories.length>8||!Array.isArray(r.stories)||r.stories.length>6)return false;
  const stories=[...r.profileStories,...r.stories];
  return new Set(stories.map(s=>s?.id)).size===stories.length&&r.profileStories.every(s=>validStory(s,true))&&r.stories.every(s=>validStory(s,false));
 });
}
// Reviewed aggregate-only historical workload findings. Original 74-story JSON is unchanged.
// No protected school-level distribution or school ID is published. See DEV-0623.
const HISTORICAL_WORKLOAD=Object.freeze({
  "대구": {
    "id": "historical_workload_volleyball_2023_daegu",
    "kind": "historical_workload",
    "title": "교직원 배구를 하지 않는다는 응답이 많았어요",
    "text": "2023년 ‘안하는 게 당연하다·안한다’를 선택한 응답의 학교별 비율 평균이 다른 지역보다 높았어요. 당시 교직원 배구 활동 빈도에 관한 기록이며, 현재의 스포츠 활동이나 강제성을 직접 측정한 결과는 아니에요.",
    "evidence": "2023 대구 90.2% · 다른 지역 71.6% · 유효 학교: 대구 128개교 · 다른 지역 2,599개교 · 출처: 2026-11-18 승인 학교별 선택형 분포, 2026-12-10 재집계",
    "years": [
      2023
    ]
  },
  "경기": {
    "id": "historical_workload_school_events_2024_gyeonggi",
    "kind": "historical_workload",
    "title": "학교행사가 없거나 연 1~2개라는 응답이 많았어요",
    "text": "2024년 ‘안한다·1년에 1~2개 정도 한다’를 선택한 응답의 학교별 비율 평균이 다른 지역보다 높았어요. 당시 학교행사 횟수를 나타내며 행사 준비에 걸린 시간이나 현재의 업무 부담을 직접 측정한 것은 아니에요.",
    "evidence": "2024 경기 37.2% · 다른 지역 17.1% · 유효 학교: 경기 853개교 · 다른 지역 1,802개교 · 출처: 2026-11-18 승인 학교별 선택형 분포, 2026-12-10 재집계",
    "years": [
      2024
    ]
  },
  "제주": {
    "id": "historical_workload_documents_2024_jeju",
    "kind": "historical_workload",
    "title": "월평균 기안 공문이 2회 이하라는 응답이 많았어요",
    "text": "2024년 담임교사 월평균 기안 공문량이 ‘1회 미만·1~2회’라는 응답의 학교별 비율 평균이 다른 지역보다 높았어요. 공문 기안량에 관한 당시 기록으로, 전체 행정업무량이나 2026년 현황을 뜻하지는 않아요.",
    "evidence": "2024 제주 74.8% · 다른 지역 46.0% · 유효 학교: 제주 40개교 · 다른 지역 2,580개교 · 출처: 2026-11-18 승인 학교별 선택형 분포, 2026-12-10 재집계",
    "years": [
      2024
    ]
  }
});
const HISTORICAL_WORKLOAD_NOTE="추가된 과거 업무 관련 특징은 2026-12-10 별도 재집계한 자료예요. 학교별 승인 분포의 반올림값을 재정규화했으며, 보기 대조가 불완전한 학교는 제외했어요.";
function includeHistoricalWorkload(d){
 return {...d,regions:d.regions.map(r=>{
  if(!Object.hasOwn(HISTORICAL_WORKLOAD,r.region))return r;
  const story=HISTORICAL_WORKLOAD[r.region],note=(r.note?r.note+' ':'')+HISTORICAL_WORKLOAD_NOTE;
  if(r.stories.length>=6||[...r.profileStories,...r.stories].some(s=>s.id===story.id)||!validStory(story,false,true)||!shortText(note,300))return r;
  return {...r,stories:[...r.stories,story],note};
 })};
}
let regionalStoriesRequest;
function loadRegionalStories(){
 if(!regionalStoriesRequest)regionalStoriesRequest=(async()=>{
  const response=await fetch('data/regional-culture-stories-v1.json?v=regional-stories-v2',{cache:'no-cache',credentials:'same-origin'});
  if(!response.ok)throw Error('regional stories');
  const d=await response.json();if(!validRegionalStories(d))throw Error('invalid regional stories');
  return includeHistoricalWorkload(d);
 })();
 return regionalStoriesRequest;
}

// Editorial captions anchored to a reviewed story id and its direction.
const HEADLINES=Object.freeze({
  "서울": [
    "monthly_documents_under_one",
    "월평균 공문 1건 미만이라는 응답이 많아요",
    "공문 기안 부담이 비교적 가벼운 서울"
  ],
  "부산": [
    "vacation_duty",
    "방학 중 근무·근무조 배정이 덜 두드러져요",
    "방학 중 근무 부담이 비교적 가벼운 부산"
  ],
  "대구": [
    "historical_workload_volleyball_2023_daegu",
    "교직원 배구를 하지 않는다는 응답이 많았어요",
    "교직원 배구 활동이 드물었던 대구 (2023년)"
  ],
  "인천": [
    "complaint_response_team",
    "학부모 민원 대응팀이 있다는 응답이 많아요",
    "학부모 민원 대응팀을 갖춘 학교가 많은 인천"
  ],
  "광주": [
    "allocation_criteria_consistent",
    "업무·보직 배정 기준을 일관되게 적용한다는 응답이 많아요",
    "업무·보직 배정 기준이 일관된 광주"
  ],
  "대전": [
    "school_satisfaction",
    "현재 학교 근무에 만족한다는 응답이 많아요",
    "학교 근무 만족도가 높은 대전"
  ],
  "울산": [
    "weekly_lessons_twenty_two_plus",
    "주당 수업 22시간 이상이라는 응답이 적어요",
    "주당 22시간 미만 수업 비중이 높은 울산"
  ],
  "세종": [
    "desire_to_continue",
    "개인 사정을 제외하면 계속 근무하고 싶다는 응답이 많아요",
    "계속 근무하고 싶은 학교, 세종"
  ],
  "경기": [
    "historical_workload_school_events_2024_gyeonggi",
    "학교행사가 없거나 연 1~2개라는 응답이 많았어요",
    "학교행사 부담이 비교적 적었던 경기 (2024년)"
  ],
  "강원": [
    "student_guidance_shared_response",
    "어려운 학생지도에 함께 대응한다는 응답이 많아요",
    "어려운 학생지도에 함께 대응하는 강원"
  ],
  "충북": [
    "teaching_relief_work_team",
    "수업이 적거나 없는 업무전담팀이 있다는 응답이 많아요",
    "업무전담팀 운영이 여러 해 두드러진 충북"
  ],
  "충남": [
    "can_take_brief_rest",
    "필요할 때 잠시 쉴 수 있다는 응답이 많아요",
    "필요할 때 잠시 쉴 수 있는 충남"
  ],
  "전북": [
    "dissent_pressure",
    "다른 의견을 말할 때 압박을 걱정하는 응답이 적어요",
    "다른 의견을 말하기 편한 전북"
  ],
  "전남": [
    "complaint_response_team",
    "학부모 민원 대응팀이 있다는 응답이 많아요",
    "학부모 민원 대응팀이 두드러지는 전남"
  ],
  "경북": [
    "neulbom_director",
    "늘봄실장이 있다는 응답이 많아요",
    "늘봄실장이 있는 학교가 많은 경북"
  ],
  "경남": [
    "preterm_required_days_four_plus",
    "새학년 준비 출근을 4일 이상 지정했다는 응답이 적어요",
    "새학년 준비 출근 부담이 비교적 적은 경남"
  ],
  "제주": [
    "historical_workload_documents_2024_jeju",
    "월평균 기안 공문이 2회 이하라는 응답이 많았어요",
    "담임교사의 공문 기안 부담이 가벼웠던 제주 (2024년)"
  ]
});
async function headline(region){
 if(!regionNames.includes(region))return '';
 const choice=HEADLINES[region],fallback=region+'의 교직문화 이야기';
 try{
  const data=await loadRegionalStories();
  const story=data.regions.find(r=>r.region===region)?.stories.find(s=>s.id===choice[0]);
  return story?.title===choice[1]?choice[2]:fallback;
 }catch(_){return fallback;}
}
window.BeaguRegionalStories=Object.freeze({regionNames,storyLabels,loadRegionalStories,headline});
})();
