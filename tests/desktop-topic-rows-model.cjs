'use strict';
const assert=require('node:assert/strict');
const core=require('../js/personal-discovery-v1.js');
const regional=require('../js/region-personal-feed-v1.js');
const {schoolTopics,regionTopics,topicSources,mixVisitTopics}=require('../js/beagu-home-topic-rows-v1.js');
assert.deepEqual(topicSources('all'),['school','region'],'discovery contains both entity sources');
assert.deepEqual(topicSources('school'),['school'],'school mode excludes all region row sources');
assert.deepEqual(topicSources('region'),['region'],'region mode excludes all school row sources');
for(const invalid of ['',undefined,'search','office'])assert.deepEqual(topicSources(invalid),[],'unknown modes cannot publish recommendation rows');
const now=Date.now(),seed='deterministic-topic-validation';
const records=Array.from({length:64},(_,i)=>[String(7100000+i),'검증초등학교 '+i,i<32?'부산':'강원',(i<32?'부산광역시':'강원특별자치도')+'검증'+Math.floor(i/8)+'교육지원청','공립']);
const directory=core.directoryIndex({schema_version:2,source:'public.schools',generated_at:'2026-12-14T00:00:00Z',count:records.length,rows:records});
const basics=new Map(records.map((r,i)=>[r[0],{student_count:i===0?500:80+(i*73)%1600,teacher_total:10+i%20,male_teacher_ratio:0,second_grade_teacher_ratio:20}]));
const historyIndex=new Map(records.map((r,i)=>[r[0],{percentiles:[i===0?50:(i*19)%101,i===0?50:(i*19)%101]}]));
basics.delete(records.at(-1)[0]);historyIndex.set(records.at(-1)[0],{percentiles:[null,null,null]});
const history={schema:1,paused:false,schools:[{id:records[0][0],at:now}],regions:[{id:core.regionKey(records[0][2],records[0][3]),at:now}]};
function schools(level=1,h=history){
 const args={directory,basics,historyIndex,history:h,level,seed};
 return schoolTopics({...args,rows:core.rankSchools(args)},core);
}
const normal=schools(),byId=(rows,id)=>rows.find(r=>r.id===id);
assert.equal(new Set(normal.map(r=>r.id)).size,normal.length,'each subject has a stable unique identity');
const size=byId(normal,'school-size'),culture=byId(normal,'school-culture');
assert.match(size.title,/규모가 비슷/);assert.match(culture.title,/배구지수가 비슷/);
assert.ok(size.entries.length>8&&culture.entries.length>8,'subjects contain enough real data for subsequent pages');
assert.notDeepEqual(size.entries.slice(0,8).map(r=>r.id),culture.entries.slice(0,8).map(r=>r.id),'size and culture are distinct orderings');
const sizeDistances=size.entries.map(r=>1-core.sizeSimilarity(500,r.students));
const cultureDistances=culture.entries.map(r=>Math.abs(50-core.historicalMean(historyIndex,r.id)));
assert.ok(sizeDistances.every((v,i)=>!i||v>=sizeDistances[i-1]-1e-10),'size sorting is numerically meaningful');
assert.ok(cultureDistances.every((v,i)=>!i||v>=cultureDistances[i-1]-1e-10),'culture sorting is numerically meaningful');
for(const subject of normal){
 assert.equal(new Set(subject.entries.map(r=>r.id)).size,subject.entries.length,'unique entries within '+subject.id);
 assert.ok(subject.entries.every(r=>r.id!==records[0][0]),'visited school excluded from '+subject.id);
}
assert.ok(!size.entries.some(r=>r.id===records.at(-1)[0]),'missing size does not become zero');
assert.ok(!culture.entries.some(r=>r.id===records.at(-1)[0]),'missing history excluded from a verified similarity row');
const low=schools(0);
assert.doesNotMatch(byId(low,'school-culture').title,/비슷/,'unverified title makes no similarity claim');
assert.match(byId(low,'school-culture').description,/Lv\.1/,'unverified culture row explains required access');
const paused=schools(1,{...history,paused:true});
assert.doesNotMatch(byId(paused,'school-size').title,/비슷/,'paused personalization ignores old size seeds');
assert.doesNotMatch(byId(paused,'school-culture').title,/비슷/,'paused personalization ignores old culture seeds');
const cold=schools(1,{schema:1,paused:false,schools:[],regions:[]});
assert.doesNotMatch(byId(cold,'school-size').description,/최근 살펴본/,'cold start does not invent a visit');
assert.doesNotMatch(byId(cold,'school-culture').description,/최근 살펴본/,'cold start does not invent a culture preference');
assert.ok(byId(normal,'school-small').entries.every(r=>r.students<200));
assert.ok(byId(normal,'school-medium').entries.every(r=>r.students>=200&&r.students<600));
assert.ok(byId(normal,'school-large').entries.every(r=>r.students>=600));
const model=regional.model({directory,basics,historyIndex,history,level:1,seed});
const topics=regionTopics({...model,history,level:1,seed},core,regional.similar);
const peers=byId(topics,'region-similar').entries;
assert.ok(peers.length>0&&peers.every(r=>r.kind==='office'),'regional similarity compares the same administrative unit');
const anchor=model.profiles.get(history.regions[0].id);
assert.deepEqual(peers.map(r=>r.id),regional.similar(model.profiles,anchor,1,model.profiles.size).map(r=>r.region.id),'regional row preserves verified similarity ordering');
assert.ok(peers.every(r=>r.id!==anchor.id),'regional similarity excludes its anchor');
let protectedCalled=false;
const unverified=regionTopics({...model,history,level:0,seed},core,()=>{protectedCalled=true;return [];});
assert.equal(protectedCalled,false,'unverified rows never invoke historical similarity');
assert.match(byId(unverified,'region-similar').description,/Lv\.1/);
const regionPaused=regionTopics({...model,history:{...history,paused:true},level:1,seed},core,()=>{throw Error('paused must not use similarity');});
assert.doesNotMatch(byId(regionPaused,'region-interest').description,/최근 살펴본/,'paused region row ignores previous history');
// v2.00.34 ranked, engagement, sprout and heart shelves.
const basics2=new Map(records.map((r,i)=>[r[0],{student_count:300,teacher_total:20,
 male_teacher_ratio:i%5===4?null:(i*7)%90,second_grade_teacher_ratio:i%7===6?undefined:(i*11)%80}]));
const history2=new Map(records.map((r,i)=>[r[0],{percentiles:[(i*13)%101,(i*13)%101,null]}]));
history2.set(records.at(-1)[0],{percentiles:[null,null,null]});
const likesKnown=new Map([[records[3][0],9],[records[5][0],30],[records[7][0],0]]);
const viewsKnown=new Map([[records[4][0],120],[records[6][0],45]]);
const honors={byId:new Map([
 [records[8][0],{count:0,complete:true}],[records[9][0],{count:0,complete:false}],
 [records[10][0],{count:2,complete:true}],[records[11][0],{count:0,complete:true}]])};
function topics34(level=1,h=history,extra={}){
 const args={directory,basics:basics2,historyIndex:history2,history:h,level,seed,
  likeCount:id=>likesKnown.get(id),viewCount:id=>viewsKnown.get(id),honors,...extra};
 return schoolTopics({...args,rows:core.rankSchools(args)},core);
}
const t34=topics34(),topic=id=>byId(t34,id);
assert.ok(!t34.some(t=>t.id.includes('first')),'first-participation recommendation stays excluded');
const meanOf=id=>core.historicalMean(history2,id);
for(const [id,dir]of[['school-beagu-high',1],['school-beagu-low',-1]]){
 const entries=topic(id).entries,values=entries.map(r=>meanOf(r.id));
 assert.ok(values.every((v,i)=>!i||dir*(values[i-1]-v)>=-1e-10),id+' ordered by historical mean');
 assert.ok(!entries.some(r=>r.id===records.at(-1)[0]),id+' excludes missing history, never zero');
 assert.match(topic(id).description,/2023~2025/);assert.match(topic(id).description,/비교 대상/);
 assert.match(topic(id).description,/분모는 각 학교의 유효 연도 수/);
}
assert.ok(!topics34(0).some(t=>t.id.startsWith('school-beagu-')),'beagu ranking values require Lv.1');
for(const [id,key,dir]of[['school-male-high','male_teacher_ratio',1],['school-male-low','male_teacher_ratio',-1],
 ['school-second-high','second_grade_teacher_ratio',1],['school-second-low','second_grade_teacher_ratio',-1]]){
 const entries=topic(id).entries,values=entries.map(r=>basics2.get(r.id)[key]);
 assert.ok(values.every(v=>typeof v==='number'),id+' excludes missing ratios');
 assert.ok(values.every((v,i)=>!i||dir*(values[i-1]-v)>=0),id+' ordered by 2026 ratio');
 assert.match(topic(id).description,/2026년 학교알리미 공시/);
}
assert.match(topic('school-male-high').description,/초등 정교사 가운데 남자 선생님 비율/);
assert.match(topic('school-male-high').description,/분모는 초등 정교사 수/);
assert.ok(!topic('school-male-high').description.includes('전체 교원 수'),'school-male-high denominator is elementary certified teachers');
assert.ok(!topic('school-male-low').description.includes('전체 교원 수'),'school-male-low denominator is elementary certified teachers');
const mixTopic=t34.find(t=>t.id==='region-teacher-mix');
if(mixTopic){
 assert.ok(!mixTopic.description.includes('전체 교원 수'),'region-teacher-mix denominator is elementary certified teachers');
 assert.match(mixTopic.description,/2급 자격 교사 수 ÷ 초등 정교사 수/);
 assert.match(mixTopic.description,/학교마다 같은 비중으로 평균/);
}
assert.match(topic('school-male-high').description,/구성을 확인/);
assert.match(topic('school-second-high').description,/기피학교 분류가 아니며/);
assert.match(topic('school-second-high').description,/전보 선호를 측정한 값이 아니/);
assert.deepEqual(topic('school-likes').entries.map(r=>r.id),
 [records[5][0],records[3][0]],'likes shelf keeps only known positive counts, descending; zero excluded');
assert.ok(!t34.some(t=>t.id==='school-views'),'views shelf stays removed (v2.00.38) even when viewCount is supplied');
// Server national ranking wins over the partial card-count cache, is
// defensively re-sorted, and a confirmed empty ranking does not fall back.
const ranked=topics34(1,history,{likeRanking:[{id:records[3][0],likes:4},{id:records[5][0],likes:40},{id:records[7][0],likes:0},{id:records[3][0],likes:99},{id:'ZZZZZZZ',likes:50}]});
assert.deepEqual(byId(ranked,'school-likes').entries.map(r=>r.id),
 [records[5][0],records[3][0]],'server like ranking order, dedupe, zero and unknown ids excluded');
assert.match(byId(ranked,'school-likes').description,/전국 학교 중 좋아요 수가 많은 순서/);
assert.ok(!topics34(1,history,{likeRanking:[]}).some(t=>t.id==='school-likes'),
 'confirmed empty like ranking yields no shelf and no stale-cache fallback');
// Establishment shelves: 사립·국립 only (공립 would duplicate every row),
// unknown establishment excluded, composition counted from the directory.
assert.ok(!t34.some(t=>t.id==='school-private'||t.id==='school-national'),
 'no establishment shelf when the directory has none of that type');
const estRecords=records.map((r,i)=>[...r.slice(0,4),i<3?'사립':i<5?'국립':i===5?null:'공립']);
const estDirectory=core.directoryIndex({schema_version:2,source:'public.schools',generated_at:'2026-12-14T00:00:00Z',count:estRecords.length,rows:estRecords});
const estArgs={directory:estDirectory,basics:basics2,historyIndex:history2,history,level:0,seed};
const estTopics=schoolTopics({...estArgs,rows:core.rankSchools(estArgs)},core);
const privateShelf=byId(estTopics,'school-private'),nationalShelf=byId(estTopics,'school-national');
assert.deepEqual(privateShelf.entries.map(r=>r.id).sort(),[records[1][0],records[2][0]].sort(),
 'private shelf lists 사립 schools except the visited one');
assert.deepEqual(nationalShelf.entries.map(r=>r.id).sort(),[records[3][0],records[4][0]].sort(),
 'national shelf lists 국립 schools; unknown establishment excluded');
assert.ok(!estTopics.some(t=>t.id==='school-public'),'no 공립 shelf');
assert.match(privateShelf.description,/64개교 중 사립은 3개교예요\(공립 58개교·국립 2개교\)/);
assert.match(nationalShelf.description,/주로 대학 부설/);
assert.match(privateShelf.description,/좋고 나쁨이나 전보 선호를 뜻하지 않으며/);
assert.deepEqual(topic('school-sprout').entries.map(r=>r.id).sort(),
 [records[8][0],records[11][0]].sort(),'sprout shelf requires count 0 and a complete record');
const hearted=topics34(1,history,{likedIds:[records[1][0]]});
assert.ok(!hearted.some(t=>t.id==='school-heart-similar'),'no heart-similar shelf is shown');
assert.ok(!hearted.some(t=>/하트한 학교와 닮은|구독한 학교와 닮은/.test(t.title+' '+t.description)),
 'heart/subscription signal is never revealed in a topic title or description');
const heartInterest=byId(hearted,'school-interest');
assert.equal(heartInterest.entries[0].office,directory.get(records[1][0]).office,
 'heart signal quietly moves same-office schools earlier in a general row');
assert.ok(!topics34(1,{...history,paused:true},{likedIds:[records[1][0]]})
 .some(t=>t.id==='school-heart-similar'),'paused personalization shows no heart shelf');
assert.ok(!topics34(0,history,{likedIds:[records[1][0]]})
 .some(t=>t.id==='school-heart-similar'),'no heart shelf at Lv.0 either');
// Subscription signal: subscribed schools are strong silent anchors like hearts.
const subscribed=topics34(1,history,{likedIds:[],subscribedIds:[records[1][0]]});
assert.ok(!subscribed.some(t=>t.id==='school-heart-similar'),'no subscription shelf is shown');
assert.equal(byId(subscribed,'school-interest').entries[0].office,
 directory.get(records[1][0]).office,'subscription signal quietly expands same office first');
assert.ok(!topics34(1,history,{likedIds:[],subscribedIds:[]})
 .some(t=>t.id==='school-heart-similar'),'empty subscription list yields no anchor shelf');
assert.ok(!topics34(1,{...history,paused:true},{likedIds:[],subscribedIds:[records[1][0]]})
 .some(t=>t.id==='school-heart-similar'),'paused personalization shows no subscription shelf');
const both=topics34(1,history,{likedIds:[records[9][0]],subscribedIds:[records[1][0]]});
assert.ok(!both.some(t=>/닮은 발견/.test(t.title)),'combined anchors still reveal no shelf');
assert.equal(byId(both,'school-interest').entries[0].office,directory.get(records[1][0]).office,
 'subscribed anchor outweighs heart anchor at the same office tier');
// v2.00.51 theme shelves (pretty name / mountain / sea).
assert.ok(!normal.some(t=>['school-pretty-name','school-mountain','school-sea'].includes(t.id)),
 'theme shelves absent when directory has no matching school/office');
const themeRecords=[
 ['7101001','무지개초등학교','경남','창원교육지원청','공립'],
 ['7101002','윤슬초등학교','인천','인천광역시강화교육지원청','공립'],
 ['7101003','검증초등학교','강원','강원특별자치도정선교육지원청','공립'],
 ['7101004','검증초등학교','경남','창원교육지원청(진해센터)','공립'],
 ['7101005','검증초등학교','경남','창원교육지원청','공립']];
const themeDirectory=core.directoryIndex({schema_version:2,source:'public.schools',generated_at:'2026-12-19T00:00:00Z',count:themeRecords.length,rows:themeRecords});
const themeBasics=new Map(themeRecords.map(r=>[r[0],{student_count:300,teacher_total:20,male_teacher_ratio:10,second_grade_teacher_ratio:20}]));
const themeArgs={directory:themeDirectory,basics:themeBasics,historyIndex:new Map(),history:{schema:1,paused:true,schools:[],regions:[]},level:0,seed};
const themeTopics=schoolTopics({...themeArgs,rows:core.rankSchools(themeArgs)},core);
assert.deepEqual(byId(themeTopics,'school-pretty-name').entries.map(r=>r.id).sort(),['7101001','7101002'],'pretty-name word match');
assert.deepEqual(byId(themeTopics,'school-mountain').entries.map(r=>r.id),['7101003'],'mountain office match');
assert.deepEqual(byId(themeTopics,'school-sea').entries.map(r=>r.id).sort(),['7101002','7101004'],'sea offices incl. 진해센터 raw, 창원 본청 excluded');
assert.match(byId(themeTopics,'school-mountain').description,/교육지원청 관할로 골랐고/);
assert.match(byId(themeTopics,'school-sea').description,/바다와의 거리는 다를 수 있어요/);
assert.match(byId(themeTopics,'school-pretty-name').description,/좋고 나쁨과는 관계없어요/);
assert.deepEqual(themeTopics.filter(t=>t.id.startsWith('school-')&&[69,72,74].includes(t.order)).length,3,'theme orders');
console.log('DESKTOP TOPIC MODEL PASS: selected sources, genuine dimension ordering, same-unit peers, missing data, seed exclusion, cold start, paused/locked personalization, ranked/likes/sprout shelves without views, silent heart and subscription ordering');

// v2.01.54 승진가산점 주제 행 — 공개 학교명부에서 승인된 2026 법정 지정
// (도서·벽지·접적 323교)만 모으고, 단순 연구학교 지정은 넣지 않는다.
{
 const realDirectory=core.directoryIndex(require('../data/public-compare-school-directory-v1.json'));
 const realArgs={directory:realDirectory,basics:new Map(),historyIndex:new Map(),history:{schema:1,paused:true,schools:[],regions:[]},level:0,seed:'promotion-model'};
 const realTopics=schoolTopics({...realArgs,rows:core.rankSchools(realArgs)},core);
 // v2.02.45(석담님 2027-01-01 22:50 지시): 승진가산점 주제 행은 Lv.2 이상만 — Lv.0·비회원·Lv.1 에는 없다.
 assert.ok(!realTopics.some(t=>t.id==='school-promotion-points'),'Lv.0 has no 승진가산점 shelf');
 const lv1Args={...realArgs,level:1};
 assert.ok(!schoolTopics({...lv1Args,rows:core.rankSchools(lv1Args)},core).some(t=>t.id==='school-promotion-points'),'Lv.1 has no 승진가산점 shelf');
 const lv2Args={...realArgs,level:2};
 const lv2Topics=schoolTopics({...lv2Args,rows:core.rankSchools(lv2Args)},core);
 const promo=lv2Topics.find(t=>t.id==='school-promotion-points');
 assert.ok(promo,'promotion shelf exists for Lv.2 with the public directory');
 assert.equal(promo.title,'승진가산점이 있는 학교');
 assert.equal(promo.order,51,'v2.02.30a #1936: 주제피드 상단고정 해제 — order 5 → 51');
 assert.equal(promo.entries.length,323);
 assert.equal(new Set(promo.entries.map(r=>r.id)).size,323);
 assert.match(promo.description,/단순 연구학교 지정/);
 assert.match(promo.description,/Lv\.2/);
 assert.ok(promo.link&&promo.link.href.startsWith('school-qa.html?ask='),'shelf links to Bolly');
 assert.ok(promo.entries.every(r=>r.name!=='명주초등학교'&&r.name!=='유천초등학교'));
}
console.log('PASS promotion shelf (323 approved statutory designations, Bolly link)');

// v2.02.28 백로그 54 — 2026 조사 Q37(교직원 스포츠활동 종목) 배구 공개 집계 주제 행.
// 원천은 public.beagu_region_2026_volleyball_v1(교육지원청·전국 집계, 개별 학교 없음).
// 두 행은 Lv.0 에서도 열리고, 방문(페이지 로드)마다 다른 주제 행들 사이 무작위 자리로 섞인다.
{
 const vbModel=regional.model({directory,basics,historyIndex,history,level:0,seed:'volleyball-model'});
 const vbOffices=[...vbModel.profiles.values()].filter(p=>p.kind==='office');
 assert.equal(vbOffices.length,8,'synthetic office profiles ready');
 const VB=[
  {scope:'national',region_key:'national',sido:'',office:'',n_answered:1120,n_volley:418,n_no_volley:702,volley_share_pct:37.3,n_no_sports:379},
  {scope:'office',sido:'부산',office:'부산광역시검증0교육지원청',n_answered:20,n_volley:16,volley_share_pct:80.0},
  {scope:'office',sido:'부산',office:'부산광역시검증1교육지원청',n_answered:14,n_volley:14,volley_share_pct:100.0},
  {scope:'office',sido:'부산',office:'부산광역시검증2교육지원청',n_answered:12,n_volley:0,volley_share_pct:0.0},
  {scope:'office',sido:'부산',office:'부산광역시검증3교육지원청',n_answered:10,n_volley:5,volley_share_pct:50.0},
  {scope:'office',sido:'강원',office:'강원특별자치도검증4교육지원청',n_answered:15,n_volley:12,volley_share_pct:80.0},
  {scope:'office',sido:'강원',office:'강원특별자치도검증5교육지원청',n_answered:11,n_volley:1,volley_share_pct:9.1},
  {scope:'office',sido:'강원',office:'강원특별자치도검증6교육지원청',n_answered:9,n_volley:9,volley_share_pct:100.0}, // 10개교 미만 — 제외
  {scope:'office',sido:'강원',office:'강원특별자치도검증7교육지원청',n_answered:25,n_volley:5,volley_share_pct:20.0},
  {scope:'office',sido:'부산',office:'없는교육지원청',n_answered:30,n_volley:30,volley_share_pct:100.0}, // 프로필 없음 — 제외
  {scope:'office',sido:'부산',office:'부산광역시검증0교육지원청',n_answered:10,n_volley:99,volley_share_pct:100.0}, // 잘못된 값 — 제외
  {scope:'office',sido:'부산',office:'부산광역시검증0교육지원청',n_answered:10,n_volley:10,volley_share_pct:100.0}, // 중복 — 첫 행 유지
  null,{scope:'sido',sido:'부산',office:'',n_answered:99,n_volley:99,volley_share_pct:100.0}
 ];
 const vbTopics=regionTopics({...vbModel,history:{schema:1,paused:true,schools:[],regions:[]},level:0,seed:'vb',volleyball:VB},core,()=>[]);
 const yes=vbTopics.find(t=>t.id==='region-volleyball-yes'),no=vbTopics.find(t=>t.id==='region-volleyball-no');
 assert.ok(yes&&no,'both volleyball shelves appear at Lv.0 when the public aggregate is supplied');
 assert.equal(yes.title,'배구하는 지원청');assert.equal(no.title,'배구 안 하는 지원청');
 assert.equal(yes.visitRotate,true);assert.equal(no.visitRotate,true);
 assert.deepEqual(yes.entries.map(r=>r.office),['부산광역시검증1교육지원청','부산광역시검증0교육지원청','강원특별자치도검증4교육지원청','부산광역시검증3교육지원청','강원특별자치도검증7교육지원청','강원특별자치도검증5교육지원청','부산광역시검증2교육지원청'],'yes: 배구 선택 학교 비중 내림차순, 동률은 배구 선택 학교 수·id');
 assert.deepEqual(no.entries.map(r=>r.office),['부산광역시검증2교육지원청','강원특별자치도검증5교육지원청','강원특별자치도검증7교육지원청','부산광역시검증3교육지원청','부산광역시검증0교육지원청','강원특별자치도검증4교육지원청','부산광역시검증1교육지원청'],'no: 배구 선택 비중 오름차순');
 assert.ok(yes.entries.every(r=>r.kind==='office'),'only office profile cards, never individual schools');
 assert.ok(!yes.entries.some(r=>r.office==='강원특별자치도검증6교육지원청'),'under 10 answering schools excluded, never low');
 assert.match(yes.description,/2026 조사 Q37/);assert.match(yes.description,/전국 Q37 응답 학교 1,120개교 중 배구를 선택한 학교는 418개교\(37\.3%\)/);
 assert.match(yes.description,/10개교 이상/);assert.match(yes.description,/좋고 나쁨이나 전보 선호를 뜻하지 않아요/);
 assert.match(no.description,/배구를 선택하지 않은 학교/);assert.match(no.description,/좋고 나쁨이나 전보 선호를 뜻하지 않아요/);
 assert.ok(!JSON.stringify(vbTopics.filter(t=>t.id.startsWith('region-volleyball'))).includes('초등학교 '),'no individual school name or id leaks into the shelves');
 // 4개교 미만이면 행을 만들지 않는다(없음은 낮음이 아니다).
 const few=regionTopics({...vbModel,history:{schema:1,paused:true,schools:[],regions:[]},level:0,seed:'vb',volleyball:VB.filter(r=>r&&r.scope==='office'&&['부산광역시검증0교육지원청','부산광역시검증1교육지원청','부산광역시검증2교육지원청'].includes(r.office))},core,()=>[]);
 assert.ok(!few.some(t=>t.id.startsWith('region-volleyball')),'fewer than 4 eligible offices yields no shelf');
 assert.ok(!regionTopics({...vbModel,history:{schema:1,paused:true,schools:[],regions:[]},level:0,seed:'vb'},core,()=>[]).some(t=>t.id.startsWith('region-volleyball')),'missing aggregate (pre-deploy table absent) yields no shelf');
 // 방문마다 랜덤 회전: 두 행이 다른 주제들 사이의 서로 다른 자리로 들어가고, 전체 집합·다른 행 상대 순서는 유지된다.
 const fixed=Array.from({length:12},(_,i)=>({id:'other-'+i,order:i*10}));
 const rot=[{id:'region-volleyball-yes',visitRotate:true,order:53},{id:'region-volleyball-no',visitRotate:true,order:55}];
 const base=[...fixed,...rot].sort((a,b)=>a.order-b.order);
 const positions=new Set();
 for(const salt of ['a1','b2','c3','d4','e5','f6','g7','h8']){
  const out=mixVisitTopics([...fixed,...rot],salt);
  assert.equal(out.length,base.length);assert.equal(new Set(out.map(x=>x.id)).size,base.length,'no row lost or duplicated');
  assert.deepEqual(out.filter(x=>!x.visitRotate).map(x=>x.id),fixed.map(x=>x.id),'other rows keep their relative order');
  positions.add(out.map(x=>x.id).indexOf('region-volleyball-yes')+':'+out.map(x=>x.id).indexOf('region-volleyball-no'));
 }
 assert.ok(positions.size>1,'visit salt rotates the volleyball rows to different positions: '+JSON.stringify([...positions]));
 assert.deepEqual(mixVisitTopics(fixed,'a1'),fixed,'no rotating rows leaves the order untouched');
 console.log('PASS volleyball topic rows (Q37 public aggregate, Lv.0, office-only, n>=10, random visit rotation)');
}
