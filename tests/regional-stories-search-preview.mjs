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
    "공문 기안 부담이 비교적 가벼운 서울"
  ],
  "부산": [
    "vacation_duty",
    "방학 중 근무 부담이 비교적 가벼운 부산"
  ],
  "대구": [
    "published_percentile_2023_2025_daegu",
    "2023~2025 배구지수가 꾸준히 높았던 대구"
  ],
  "인천": [
    "complaint_response_team",
    "학부모 민원 대응팀을 갖춘 학교가 많은 인천"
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
    "계속 근무하고 싶은 학교, 세종"
  ],
  "경기": [
    "weekly_plan_regular",
    "주간학습안내를 꾸준히 작성하는 경기"
  ],
  "강원": [
    "student_guidance_shared_response",
    "어려운 학생지도에 함께 대응하는 강원"
  ],
  "충북": [
    "teaching_relief_work_team",
    "업무전담팀 운영이 여러 해 두드러진 충북"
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
    "학부모 민원 대응팀이 두드러지는 전남"
  ],
  "경북": [
    "neulbom_director",
    "늘봄실장이 있는 학교가 많은 경북"
  ],
  "경남": [
    "preterm_required_days_four_plus",
    "새학년 준비 출근 부담이 비교적 적은 경남"
  ],
  "제주": [
    "teaching_relief_work_team",
    "2025년 업무전담팀이 두드러졌던 제주"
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
 assert.equal(banner.hidden,false);assert.equal(banner.tag,'a');assert.equal(banner.children.length,3);
 assert.equal(banner.children[0].textContent,expected[region.region][1]);
 assert.equal(banner.children[0].className,'beagu-region-feature');
 assert.equal(banner.children[1].className,'beagu-region-motto');
 assert.equal(banner.children[1].children.length,0);assert.equal(banner.children[2].className,'beagu-region-meta');assert.ok(/^[가-힣]+ 교육감$/.test(banner.children[2].textContent));
 assert.equal(banner.href,'survey.html?region='+encodeURIComponent(region.region)+'#tc-region-stories');
 const children=banner.children;x.api.sync();assert.equal(banner.children,children);
}
assert.equal(x.requests(),1);
// Reproduce the additional historical finding from the exact existing public assets.
const augmented=await x.stories.loadRegionalStories();
const historical=augmented.regions.find(r=>r.region==='대구').stories.find(s=>s.id===expected.대구[0]);
assert.ok(historical);assert.deepEqual(Array.from(historical.years),[2023,2024,2025]);
assert.equal(augmented.regions.find(r=>r.region==='대구').stories.length,snapshot.regions.find(r=>r.region==='대구').stories.length+1);
assert.ok(!snapshot.regions.find(r=>r.region==='대구').stories.some(s=>s.id===expected.대구[0]));
const publicPct=JSON.parse(read('data/public-lv0-percentiles-v1.2.json')),publicDir=JSON.parse(read('data/public-compare-school-directory-v1.json'));
assert.equal(publicPct.publication_status,'LV0_EXISTING_PUBLIC_SCOPE');assert.equal(publicPct.data_version,'public-lv0-20261120-all-regions-verified-percentiles-v1.4');
assert.equal(publicDir.schema_version,2);
const geo=new Map(publicDir.rows.map(r=>[r[0],r[2]]));assert.equal(geo.size,publicDir.rows.length);
assert.equal(new Set(publicPct.rows.map(r=>r.school_id)).size,publicPct.rows.length);
const formatN=n=>n.toLocaleString('en-US');
const evidence=[];
for(let i=0;i<3;i++){
 const groups=[[],[]];
 for(const r of publicPct.rows){
  const v=r.percentiles[i],status=r.statuses[i],region=geo.get(r.school_id);
  const approved=status==='VERIFIED_LEGACY_RESTORATION'||status==='EXISTING_PUBLIC_VALUE_PRESERVED'||(i===2&&status==='VETTED_2025_EMPIRICAL_PERCENTILE');
  assert.equal(approved,typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100);
  if(Object.hasOwn(expected,region)&&approved)groups[region==='대구'?0:1].push(v);
 }
 const [[n,mean],[otherN,otherMean]]=groups.map(g=>[g.length,(g.reduce((a,b)=>a+b,0)/g.length).toFixed(1)]);
 assert.ok(n>=10&&otherN>=10&&Number(mean)>Number(otherMean));
 evidence.push((2023+i)+' 대구 '+mean+'점('+formatN(n)+'개교) · 다른 지역 '+otherMean+'점('+formatN(otherN)+'개교)');
}
assert.equal(historical.evidence,evidence.join(' / ')+' · 출처: 2026-11-20 공개 백분위 v1.4 및 2026-11-22 공개 학교 명부 v2');
for(const row of snapshot.regions){
 const after=augmented.regions.find(r=>r.region===row.region);
 for(const story of row.stories)assert.equal(JSON.stringify(after.stories.find(s=>s.id===story.id)),JSON.stringify(story));
 if(row.region!=='대구')assert.equal(JSON.stringify(after),JSON.stringify(row));
}
x.select('강원');await flush();const before=banner.children;
x.nodes.officeSelect.value='춘천';x.api.sync();assert.equal(banner.children,before);
x.select('재외한국학교');assert.equal(banner.hidden,true);assert.equal(banner.children.length,0);
x.select('강원');await flush();x.nodes.regionPanel.hidden=true;x.api.sync();assert.equal(banner.hidden,true);
x.nodes.regionPanel.hidden=false;x.api.sync();await flush();assert.equal(banner.hidden,false);assert.equal(banner.children[0].textContent,expected.강원[1]);
x.select('');assert.equal(banner.hidden,true);
const y=setup();y.select('부산');y.finish({...snapshot,scope:'wrong'});await flush();assert.equal(y.nodes.beaguEducationMotto.children[0].textContent,'부산의 교직문화 이야기');
const z=setup();const changed=JSON.parse(JSON.stringify(snapshot));changed.regions.find(r=>r.region==='서울').stories.find(s=>s.id==='monthly_documents_under_one').title='공문이 많다는 응답이 많아요';z.select('서울');z.finish(changed);await flush();assert.equal(z.nodes.beaguEducationMotto.children[0].textContent,'서울의 교직문화 이야기');
for(const p of ['search.html','search-lv1.html','survey.html'])assert.ok(read(p).includes('beagu-regional-stories-v2.js?v=regional-strengths-20261210'));
const survey=read('js/beagu-history-participation-v12802.js');assert.ok(survey.includes("new URLSearchParams(window.location.search).get('region')"));assert.ok(survey.includes("detail.id='tc-region-stories'"));assert.ok(survey.includes('choose(requestedRegion)'));assert.ok(survey.includes('window.BeaguRegionalStories'));
console.log('regional strengths: 17 evidence-bound positive captions, public historical calculation, original stories preserved, three rows, one request, race/reset/fallback and links passed');
