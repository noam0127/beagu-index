import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const snapshot=JSON.parse(read('data/regional-culture-stories-v1.json'));
const moduleSource=read('js/beagu-regional-stories-v2.js');
const exploreSource=read('js/beagu-region-explore-v11510.js');
const expected={
  "서울": [
    "monthly_documents_under_one",
    "공문 기안 부담이 가벼운 서울"
  ],
  "부산": [
    "vacation_duty",
    "방학 중 근무 부담이 가벼운 부산"
  ],
  "대구": [
    "historical_workload_volleyball_2023_daegu",
    "교직원 배구 활동이 드문 대구"
  ],
  "인천": [
    "complaint_response_team",
    "학부모 민원 대응팀을 갖춘 인천"
  ],
  "광주": [
    "allocation_criteria_consistent",
    "업무·보직 배정 기준이 일관된 광주"
  ],
  "대전": [
    "school_satisfaction",
    "학교 근무 만족도가 높은 대전"
  ],
  "울산": [
    "weekly_lessons_twenty_two_plus",
    "주당 22시간 미만 수업 비중이 높은 울산"
  ],
  "세종": [
    "desire_to_continue",
    "계속 근무하고 싶은 세종"
  ],
  "경기": [
    "historical_workload_school_events_2024_gyeonggi",
    "학교행사 부담이 적은 경기"
  ],
  "강원": [
    "student_guidance_shared_response",
    "어려운 학생지도에 함께 대응하는 강원"
  ],
  "충북": [
    "teaching_relief_work_team",
    "업무전담팀이 존재하는 충북"
  ],
  "충남": [
    "can_take_brief_rest",
    "필요할 때 잠시 쉴 수 있는 충남"
  ],
  "전북": [
    "dissent_pressure",
    "다른 의견을 말하기 편한 전북"
  ],
  "전남": [
    "complaint_response_team",
    "학부모 민원 대응팀이 있는 전남"
  ],
  "경북": [
    "neulbom_director",
    "늘봄실장이 있는 경북"
  ],
  "경남": [
    "preterm_required_days_four_plus",
    "새학년 준비 출근 부담이 적은 경남"
  ],
  "제주": [
    "historical_workload_documents_2024_jeju",
    "담임교사의 공문 기안 부담이 가벼운 제주"
  ]
};
function setup(){
 const nodes={};let requests=0,resolve;
 class E{
  constructor(tag){this.tag=tag;this.hidden=false;this.children=[];this.textContent='';this.attrs={};this.value='';this.dataset={};this.selectedOptions=[{textContent:''}];}
  set id(id){nodes[id]=this;this._id=id;}get id(){return this._id;}
  setAttribute(k,v){this.attrs[k]=v;}removeAttribute(k){delete this.attrs[k];delete this[k];}append(...x){this.children.push(...x);}replaceChildren(...x){this.children=x;}addEventListener(){}
 }
 for(const id of ['regionSelect','regionPanel','officeSelect','beaguRegionSelection'])nodes[id]=new E('div');
 const window={};
 const context={window,document:{getElementById:id=>nodes[id],createElement:tag=>new E(tag)},fetch:()=>{requests++;return new Promise(r=>{resolve=r})},encodeURIComponent,Intl};
 vm.runInNewContext(moduleSource,context);
 vm.runInNewContext(exploreSource,context);
 const api=window.BeaguRegionExplore;
 const select=region=>{nodes.regionSelect.value=region;nodes.regionSelect.selectedOptions=[{textContent:region}];api.sync();};
 return {nodes,api,stories:window.BeaguRegionalStories,select,requests:()=>requests,finish:data=>resolve({ok:true,json:async()=>data})};
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));
const x=setup();
x.select('');assert.equal(x.requests(),0);x.select('강원');x.select('서울');assert.equal(x.requests(),1);x.finish(snapshot);await flush();
const banner=x.nodes.beaguEducationMotto;
assert.equal(banner.children[0].textContent,expected.서울[1]);
for(const region of snapshot.regions){
 x.select(region.region);await flush();
 assert.equal(banner.hidden,false);assert.equal(banner.tag,'a');assert.equal(banner.children.length,2);
 assert.equal(banner.children[0].textContent,expected[region.region][1]);
 assert.ok(!/20\d{2}년?|비교적|두드러|드물었던|가벼웠던|적었던/.test(banner.children[0].textContent));
 assert.equal(banner.children[0].className,'beagu-region-feature');
 assert.equal(banner.children[1].className,'beagu-region-motto');
 assert.equal(banner.children[1].children.length,0);assert.ok(!/교육감|교육장|전국\s*\d+위/.test(banner.children.map(c=>c.textContent).join(' ')));
 assert.equal(banner.href,'survey.html?region='+encodeURIComponent(region.region)+'#tc-region-stories');
 const children=banner.children;x.api.sync();assert.equal(banner.children,children);
}
assert.equal(x.requests(),1);
// Independently recorded aggregate-only audit results, 2026-12-10.
const reviewedHistorical={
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
};
const historicalNote="추가된 과거 업무 관련 특징은 2026-12-10 별도 재집계한 자료예요. 학교별 승인 분포의 반올림값을 재정규화했으며, 보기 대조가 불완전한 학교는 제외했어요.";
const augmented=await x.stories.loadRegionalStories();
assert.equal(snapshot.regions.reduce((n,r)=>n+r.stories.length,0),74);
assert.equal(augmented.regions.reduce((n,r)=>n+r.stories.length,0),77);
for(const row of snapshot.regions){
 const after=augmented.regions.find(r=>r.region===row.region);
 const additional=reviewedHistorical[row.region];
 assert.equal(after.stories.length,row.stories.length+(additional?1:0));
 assert.equal(JSON.stringify(after.profileStories),JSON.stringify(row.profileStories));
 for(const story of row.stories)assert.equal(JSON.stringify(after.stories.find(s=>s.id===story.id)),JSON.stringify(story));
 if(additional){
  const actual=after.stories.find(s=>s.id===additional.id);
  assert.equal(JSON.stringify(actual),JSON.stringify(additional));
  assert.equal(actual.kind,'historical_workload');assert.equal(actual.years.length,1);assert.ok(!expected[row.region][1].includes(String(actual.years[0])));assert.ok(actual.text.includes(actual.years[0]+'년'));assert.ok(actual.evidence.startsWith(actual.years[0]+' '+row.region+' '));
  assert.ok(after.note.includes(historicalNote));assert.ok(!row.stories.some(s=>s.id===actual.id));
  assert.ok(actual.evidence.includes('승인 학교별 선택형 분포')&&actual.evidence.includes('2026-12-10 재집계'));
 }else assert.equal(JSON.stringify(after),JSON.stringify(row));
}
assert.ok(!moduleSource.includes('published_percentile_2023_2025_daegu'));
// A raw unreviewed workload-kind record must never be accepted from the JSON.
const injected=JSON.parse(JSON.stringify(snapshot));injected.regions.find(r=>r.region==='대구').stories.push(reviewedHistorical.대구);
const rejected=setup();rejected.select('대구');rejected.finish(injected);await flush();assert.equal(rejected.nodes.beaguEducationMotto.children[0].textContent,'대구의 교직문화 이야기');
x.select('강원');await flush();const before=banner.children;
x.nodes.officeSelect.value='춘천';x.api.sync();assert.equal(banner.children,before);
x.select('재외한국학교');assert.equal(banner.hidden,true);assert.equal(banner.children.length,0);
x.select('강원');await flush();x.nodes.regionPanel.hidden=true;x.api.sync();assert.equal(banner.hidden,true);
x.nodes.regionPanel.hidden=false;x.api.sync();await flush();assert.equal(banner.hidden,false);assert.equal(banner.children[0].textContent,expected.강원[1]);
x.select('');assert.equal(banner.hidden,true);
const y=setup();y.select('부산');y.finish({...snapshot,scope:'wrong'});await flush();assert.equal(y.nodes.beaguEducationMotto.children[0].textContent,'부산의 교직문화 이야기');
const z=setup();const changed=JSON.parse(JSON.stringify(snapshot));changed.regions.find(r=>r.region==='서울').stories.find(s=>s.id==='monthly_documents_under_one').title='공문이 많다는 응답이 많아요';z.select('서울');z.finish(changed);await flush();assert.equal(z.nodes.beaguEducationMotto.children[0].textContent,'서울의 교직문화 이야기');
for(const p of ['search.html','search-lv1.html','survey.html'])assert.ok(read(p).includes('beagu-regional-stories-v2.js?v=regional-strengths-20261210-r4'));
const survey=read('js/beagu-history-participation-v12802.js');assert.ok(survey.includes("new URLSearchParams(window.location.search).get('region')"));assert.ok(survey.includes("detail.id='tc-region-stories'"));assert.ok(survey.includes('choose(requestedRegion)'));assert.ok(survey.includes('window.BeaguRegionalStories'));
console.log('regional strengths: 17 evidence-bound positive captions, three reviewed historical workload comparisons, original stories preserved, two rows, no official names/ranks, one request, race/reset/fallback and links passed');
