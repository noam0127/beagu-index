/* Shared reviewed public regional aggregate: survey map and search preview. */
(()=>{'use strict';
const regionNames=['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
const storyLabels={school_profile:'학교·교원 통계에서 살펴본 특징',recurring:'여러 해 반복된 특징',new_2026:'2026년 새로 살펴본 특징',current_2026:'2026년에 보이는 모습',historical_snapshot:'2025년 기록에서 살펴본 특징'};
const shortText=(value,max)=>typeof value==='string'&&value.trim().length>0&&value.length<=max;
const storyDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(value)&&Number.isFinite(Date.parse(value));
function validStory(s,profile){
 if(!s||!shortText(s.id,100)||!Object.hasOwn(storyLabels,s.kind)||(profile?s.kind!=='school_profile':s.kind==='school_profile')||!shortText(s.title,100)||!shortText(s.text,600)||!shortText(s.evidence,800)||!Array.isArray(s.years)||!s.years.length||s.years.length>4||new Set(s.years).size!==s.years.length||!s.years.every(y=>Number.isInteger(y)&&y>=2023&&y<=2026))return false;
 if(profile)return true;
 if(s.kind==='historical_snapshot')return s.years.length===1&&s.years[0]===2025;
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
// A separately derived finding from existing Lv.0 public historical files.
// The reviewed 74 survey stories and their pinned JSON are left byte-for-byte intact.
// See DEV-0623 and the regression test for reproducible equal-school means.
const DAEGU_PUBLIC_HISTORY=Object.freeze({
  "id": "published_percentile_2023_2025_daegu",
  "kind": "recurring",
  "title": "2023~2025년 공개 배구지수가 해마다 다른 지역보다 높았어요",
  "text": "2023~2025년 각 연도의 공개 승인 학교 백분위를 학교마다 같은 비중으로 평균하면 대구가 다른 16개 조사 지역보다 해마다 높았어요. 공개 백분위와 학교 명부를 연결한 별도 역사 자료이며, 연도마다 참여 학교와 산식이 다를 수 있어 동일 학교의 변화나 2026년 현황을 뜻하지는 않아요.",
  "evidence": "2023 대구 77.0점(132개교) · 다른 지역 49.2점(2,675개교) / 2024 대구 61.8점(108개교) · 다른 지역 50.0점(3,176개교) / 2025 대구 75.2점(48개교) · 다른 지역 49.1점(1,410개교) · 출처: 2026-11-20 공개 백분위 v1.4 및 2026-11-22 공개 학교 명부 v2",
  "years": [
    2023,
    2024,
    2025
  ]
});
function includePublicHistory(d){
 const daegu=d.regions.find(r=>r.region==='대구');
 if(!daegu||daegu.stories.length>=6||[...daegu.profileStories,...daegu.stories].some(s=>s.id===DAEGU_PUBLIC_HISTORY.id)||!validStory(DAEGU_PUBLIC_HISTORY,false))return d;
 return {...d,regions:d.regions.map(r=>r===daegu?{...r,stories:[...r.stories,DAEGU_PUBLIC_HISTORY],note:(r.note?r.note+' ':'')+'대구의 2023~2025년 공개 백분위 특징은 위 설문 응답 비율과 다른 별도 역사 자료예요.'}:r)};
}
let regionalStoriesRequest;
function loadRegionalStories(){
 if(!regionalStoriesRequest)regionalStoriesRequest=(async()=>{
  const response=await fetch('data/regional-culture-stories-v1.json?v=regional-stories-v2',{cache:'no-cache',credentials:'same-origin'});
  if(!response.ok)throw Error('regional stories');
  const d=await response.json();if(!validRegionalStories(d))throw Error('invalid regional stories');
  return includePublicHistory(d);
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
    "published_percentile_2023_2025_daegu",
    "2023~2025년 공개 배구지수가 해마다 다른 지역보다 높았어요",
    "2023~2025 배구지수가 꾸준히 높았던 대구"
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
    "weekly_plan_regular",
    "주간학습안내를 정기적으로 작성한다는 응답이 많아요",
    "주간학습안내를 꾸준히 작성하는 경기"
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
    "teaching_relief_work_team",
    "수업이 적거나 없는 업무전담팀이 있다는 응답이 많아요",
    "2025년 업무전담팀이 두드러졌던 제주"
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
