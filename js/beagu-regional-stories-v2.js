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
let regionalStoriesRequest;
function loadRegionalStories(){
 if(!regionalStoriesRequest)regionalStoriesRequest=(async()=>{
  const response=await fetch('data/regional-culture-stories-v1.json?v=regional-stories-v2',{cache:'no-cache',credentials:'same-origin'});
  if(!response.ok)throw Error('regional stories');
  const d=await response.json();if(!validRegionalStories(d))throw Error('invalid regional stories');
  return d;
 })();
 return regionalStoriesRequest;
}

// Editorial captions anchored to a reviewed story id and its direction.
const HEADLINES=Object.freeze({
  "서울": [
    "monthly_documents_under_one",
    "월평균 공문 1건 미만이라는 응답이 많아요",
    "공문 부담이 비교적 가벼운 서울"
  ],
  "부산": [
    "vacation_duty",
    "방학 중 근무·근무조 배정이 덜 두드러져요",
    "방학 중 근무 부담이 적은 부산"
  ],
  "대구": [
    "vacation_duty",
    "방학 중 근무·근무조 배정이 두드러져요",
    "방학 중 근무가 두드러지는 대구"
  ],
  "인천": [
    "complaint_response_team",
    "학부모 민원 대응팀이 있다는 응답이 많아요",
    "학부모 민원 대응팀이 두드러지는 인천"
  ],
  "광주": [
    "teaching_relief_work_team",
    "수업이 적거나 없는 업무전담팀이 있다는 응답이 많아요",
    "업무전담팀이 두드러지는 광주"
  ],
  "대전": [
    "school_satisfaction",
    "현재 학교 근무에 만족한다는 응답이 많아요",
    "학교 근무 만족도가 높은 대전"
  ],
  "울산": [
    "weekly_lessons_twenty_two_plus",
    "주당 수업 22시간 이상이라는 응답이 적어요",
    "주당 22시간 이상 수업 비중이 낮은 울산"
  ],
  "세종": [
    "desire_to_continue",
    "개인 사정을 제외하면 계속 근무하고 싶다는 응답이 많아요",
    "계속 근무하고 싶은 학교, 세종"
  ],
  "경기": [
    "weekly_plan_regular",
    "주간학습안내를 정기적으로 작성한다는 응답이 많아요",
    "주간학습안내가 일상화된 경기"
  ],
  "강원": [
    "junior_staff_workload",
    "신규·전입·저연차에게 맡기는 업무 부담이 덜 두드러져요",
    "신규·전입·저연차 업무 부담이 적은 강원"
  ],
  "충북": [
    "teaching_relief_work_team",
    "수업이 적거나 없는 업무전담팀이 있다는 응답이 많아요",
    "업무전담팀을 갖춘 학교가 많은 충북"
  ],
  "충남": [
    "complaint_response_team",
    "학부모 민원 대응팀이 있다는 응답이 많아요",
    "민원 대응팀이 자리 잡은 충남"
  ],
  "전북": [
    "dissent_pressure",
    "다른 의견을 말할 때 압박을 걱정하는 응답이 적어요",
    "다른 의견을 말하기 편한 전북"
  ],
  "전남": [
    "complaint_response_team",
    "학부모 민원 대응팀이 있다는 응답이 많아요",
    "민원에 함께 대응할 팀이 많은 전남"
  ],
  "경북": [
    "weekly_lessons_twenty_two_plus",
    "주당 수업 22시간 이상이라는 응답이 적어요",
    "여러 해 주당 22시간 이상 수업 비중이 낮은 경북"
  ],
  "경남": [
    "preterm_required_days_four_plus",
    "새학년 준비 출근을 4일 이상 지정했다는 응답이 적어요",
    "새학년 준비 출근 4일 이상이 드문 경남"
  ],
  "제주": [
    "teaching_relief_work_team",
    "수업이 적거나 없는 업무전담팀이 있다는 응답이 많아요",
    "업무전담팀이 두드러졌던 제주"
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
