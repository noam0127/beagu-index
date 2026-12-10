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
    "공문 부담이 비교적 가벼운 서울"
  ],
  "부산": [
    "vacation_duty",
    "방학 중 근무 부담이 적은 부산"
  ],
  "대구": [
    "vacation_duty",
    "방학 중 근무가 두드러지는 대구"
  ],
  "인천": [
    "complaint_response_team",
    "학부모 민원 대응팀이 두드러지는 인천"
  ],
  "광주": [
    "teaching_relief_work_team",
    "업무전담팀이 두드러지는 광주"
  ],
  "대전": [
    "school_satisfaction",
    "학교 근무 만족도가 높은 대전"
  ],
  "울산": [
    "weekly_lessons_twenty_two_plus",
    "주당 22시간 이상 수업 비중이 낮은 울산"
  ],
  "세종": [
    "desire_to_continue",
    "계속 근무하고 싶은 학교, 세종"
  ],
  "경기": [
    "weekly_plan_regular",
    "주간학습안내가 일상화된 경기"
  ],
  "강원": [
    "junior_staff_workload",
    "신규·전입·저연차 업무 부담이 적은 강원"
  ],
  "충북": [
    "teaching_relief_work_team",
    "업무전담팀을 갖춘 학교가 많은 충북"
  ],
  "충남": [
    "complaint_response_team",
    "민원 대응팀이 자리 잡은 충남"
  ],
  "전북": [
    "dissent_pressure",
    "다른 의견을 말하기 편한 전북"
  ],
  "전남": [
    "complaint_response_team",
    "민원에 함께 대응할 팀이 많은 전남"
  ],
  "경북": [
    "weekly_lessons_twenty_two_plus",
    "여러 해 주당 22시간 이상 수업 비중이 낮은 경북"
  ],
  "경남": [
    "preterm_required_days_four_plus",
    "새학년 준비 출근 4일 이상이 드문 경남"
  ],
  "제주": [
    "teaching_relief_work_team",
    "업무전담팀이 두드러졌던 제주"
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
 return {nodes,api,select,requests:()=>requests,finish:data=>resolve({ok:true,json:async()=>data})};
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
 assert.equal(banner.children[0].className,'beagu-region-feature');
 assert.equal(banner.children[1].className,'beagu-region-motto');
 assert.equal(banner.children[1].children.length,2);assert.ok(banner.children[1].children[0].textContent.endsWith(' 교육감'));assert.ok(/^2026 배구지수 전국 \d+위$/.test(banner.children[1].children[1].textContent));
 assert.equal(banner.href,'survey.html?region='+encodeURIComponent(region.region)+'#tc-region-stories');
 const children=banner.children;x.api.sync();assert.equal(banner.children,children);
}
assert.equal(x.requests(),1);
x.select('강원');await flush();const before=banner.children;
x.nodes.officeSelect.value='춘천';x.api.sync();assert.equal(banner.children,before);
x.select('재외한국학교');assert.equal(banner.hidden,true);assert.equal(banner.children.length,0);
x.select('강원');await flush();x.nodes.regionPanel.hidden=true;x.api.sync();assert.equal(banner.hidden,true);
x.nodes.regionPanel.hidden=false;x.api.sync();await flush();assert.equal(banner.hidden,false);assert.equal(banner.children[0].textContent,expected.강원[1]);
x.select('');assert.equal(banner.hidden,true);
const y=setup();y.select('부산');y.finish({...snapshot,scope:'wrong'});await flush();assert.equal(y.nodes.beaguEducationMotto.children[0].textContent,'부산의 교직문화 이야기');
const z=setup();const changed=JSON.parse(JSON.stringify(snapshot));changed.regions.find(r=>r.region==='서울').stories.find(s=>s.id==='monthly_documents_under_one').title='공문이 많다는 응답이 많아요';z.select('서울');z.finish(changed);await flush();assert.equal(z.nodes.beaguEducationMotto.children[0].textContent,'서울의 교직문화 이야기');
for(const p of ['search.html','search-lv1.html','survey.html'])assert.ok(read(p).includes('beagu-regional-stories-v2.js?v=regional-headlines-20261209'));
const survey=read('js/beagu-history-participation-v12802.js');assert.ok(survey.includes("new URLSearchParams(window.location.search).get('region')"));assert.ok(survey.includes("detail.id='tc-region-stories'"));assert.ok(survey.includes('choose(requestedRegion)'));assert.ok(survey.includes('window.BeaguRegionalStories'));
console.log('regional headlines: 17 evidence-bound phrases, feature/motto order, one request, race/reset/overseas/stale-data fallback, district invariance and deep links passed');
