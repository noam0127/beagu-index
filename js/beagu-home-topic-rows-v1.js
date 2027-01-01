/* Desktop topic shelves. Producers retain data/session ownership and render the
 * original cards; this module only requests bounded pages and places their DOM. */
(function(root){
'use strict';
const SCHOOL_PROVINCES='서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' ');
const valid=(v,max=100000)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
// Shared by the school pretty-name shelf and the region pretty-name shelf
// so both selections always use the identical published word list.
const PRETTY_NAME_WORDS=['무지개','은하수','별빛','달빛','솔빛','한빛','새빛','온빛','해솔','청솔','하늘숲','숲속','숲노을','구름산','노을','윤슬','물향기','글꽃','누리','마루','아람','다솜','라온','하람','도담','가온','나래','미르','아라','한울','다온','이음','모아','한마음','푸른','고운','새봄','새론','새솔','한들','버들'];
const LIKED_KEY='beagu-liked-schools-v1';
// 승진가산점 지정 학교(2026-03-01 시행 법정 지정: 도서·벽지·접적 323교).
// schoolTopics의 전용 주제 행과 mixPromotion의 주제 행 혼합이 함께 읽는다.
// Personal heart ids live only in this browser; they are never sent to a
const PROMOTION_DESIGNATION_2026=Object.freeze({"7321012":"접적", "7321013":"도서", "7321014":"접적", "7321015":"접적", "7321016":"접적", "7321059":"도서", "7321060":"도서", "7321061":"도서", "7321064":"도서", "7351008":"접적", "7351011":"접적", "7351012":"접적", "7351013":"접적", "7351014":"접적", "7351016":"접적", "7351017":"접적", "7351020":"접적", "7351022":"접적", "7351025":"접적", "7351027":"벽지", "7451062":"벽지", "7501223":"벽지", "7661039":"벽지", "7681027":"접적", "7681031":"접적", "7681035":"접적", "7681036":"접적", "7681041":"접적", "7681044":"접적", "7681047":"접적", "7681048":"접적", "7681050":"접적", "7681051":"접적", "7681052":"접적", "7681057":"접적", "7681058":"접적", "7681059":"접적", "7681064":"접적", "7701010":"접적", "7701012":"접적", "7701014":"접적", "7701016":"접적", "7701017":"접적", "7721014":"벽지", "7721024":"벽지", "7731038":"벽지", "7731075":"벽지", "7771016":"접적", "7771020":"접적", "7771028":"접적", "7771031":"접적", "7771033":"접적", "7771035":"접적", "7811048":"벽지", "7812073":"벽지", "7812091":"벽지", "7821042":"벽지", "7822104":"벽지", "7822124":"벽지", "7832094":"벽지", "7852012":"벽지", "7852013":"벽지", "7852014":"벽지", "7852015":"벽지", "7852016":"벽지", "7852017":"벽지", "7852018":"벽지", "7852019":"벽지", "7852020":"벽지", "7852021":"벽지", "7852022":"벽지", "7852023":"벽지", "7862040":"벽지", "7863049":"벽지", "7863050":"벽지", "7863052":"벽지", "7872020":"벽지", "7872028":"벽지", "7872030":"벽지", "7872034":"벽지", "7872036":"벽지", "7881025":"벽지", "7881035":"벽지", "7882032":"벽지", "7882036":"벽지", "7882038":"벽지", "7882044":"벽지", "7882045":"벽지", "7882048":"벽지", "7882053":"벽지", "7892018":"벽지", "7892021":"벽지", "7892027":"벽지", "7892031":"벽지", "7892033":"벽지", "7902017":"벽지", "7902019":"벽지", "7902020":"벽지", "7902021":"벽지", "7902027":"벽지", "7912020":"벽지", "7912021":"벽지", "7912022":"벽지", "7912024":"벽지", "7912025":"벽지", "7912029":"벽지", "7912031":"벽지", "7922018":"벽지", "7922019":"벽지", "7922020":"벽지", "7922021":"벽지", "7922022":"벽지", "7922023":"벽지", "7922024":"벽지", "7922025":"벽지", "7922026":"벽지", "7922027":"벽지", "7922028":"벽지", "7922030":"벽지", "7922031":"벽지", "7922032":"벽지", "7922033":"벽지", "7922036":"벽지", "7932014":"접적", "7932015":"접적", "7932016":"접적", "7932017":"접적", "7932018":"접적", "7932019":"접적", "7932023":"접적", "7932024":"접적", "7932027":"접적", "7932028":"접적", "7932029":"접적", "7942017":"벽지", "7942020":"벽지", "7942022":"벽지", "7952014":"접적", "7952019":"접적", "7952022":"접적", "7961022":"벽지", "7961023":"벽지", "7962015":"벽지", "7962019":"접적", "7962021":"벽지", "7962023":"벽지", "7962028":"벽지", "7972018":"접적", "7972019":"벽지", "8011218":"벽지", "8011305":"벽지", "8021082":"벽지", "8031038":"벽지", "8031040":"벽지", "8051016":"벽지", "8051024":"벽지", "8061022":"벽지", "8071023":"벽지", "8092029":"벽지", "8092031":"벽지", "8111015":"벽지", "8111020":"벽지", "8111021":"벽지", "8111022":"벽지", "8111023":"벽지", "8111051":"벽지", "8151064":"벽지", "8161031":"벽지", "8171020":"벽지", "8171023":"벽지", "8171034":"벽지", "8171037":"벽지", "8171040":"벽지", "8171044":"벽지", "8171046":"벽지", "8171051":"도서", "8171054":"벽지", "8171094":"도서", "8171103":"도서", "8191051":"벽지", "8201023":"벽지", "8222034":"벽지", "8271025":"벽지", "8281038":"벽지", "8291050":"도서", "8342117":"벽지", "8362075":"벽지", "8392061":"벽지", "8402028":"벽지", "8412017":"벽지", "8412019":"벽지", "8412022":"벽지", "8422019":"벽지", "8442026":"벽지", "8442028":"벽지", "8452041":"벽지", "8462041":"도서", "8512033":"도서", "8512060":"벽지", "8512064":"도서", "8512065":"도서", "8512066":"도서", "8512126":"벽지", "8512142":"도서", "8522053":"벽지", "8522127":"벽지", "8552028":"벽지", "8592020":"벽지", "8592021":"도서", "8592031":"벽지", "8602019":"벽지", "8612022":"벽지", "8612023":"벽지", "8612024":"벽지", "8612025":"벽지", "8612028":"벽지", "8612047":"벽지", "8642022":"도서", "8662015":"벽지", "8682038":"도서", "8702026":"도서", "8702027":"도서", "8702028":"도서", "8702029":"도서", "8702030":"도서", "8702031":"도서", "8702032":"도서", "8702033":"도서", "8702034":"도서", "8702035":"도서", "8702036":"도서", "8702037":"도서", "8702038":"도서", "8702039":"도서", "8712012":"도서", "8712019":"벽지", "8712022":"도서", "8712023":"도서", "8712038":"도서", "8722016":"벽지", "8722018":"벽지", "8722019":"벽지", "8722020":"벽지", "8722021":"도서", "8722022":"도서", "8722023":"도서", "8722024":"도서", "8722028":"도서", "8722029":"도서", "8722030":"도서", "8722032":"도서", "8722033":"도서", "8722034":"도서", "8722035":"벽지", "8722036":"벽지", "8722037":"벽지", "8761148":"벽지", "8781102":"벽지", "8791057":"벽지", "8791078":"벽지", "8821054":"벽지", "8831073":"벽지", "8831076":"벽지", "8831080":"벽지", "8841033":"벽지", "8841035":"벽지", "8841036":"벽지", "8841037":"벽지", "8841039":"벽지", "8841042":"벽지", "8841045":"벽지", "8871045":"벽지", "8881016":"벽지", "8881018":"벽지", "8891015":"벽지", "8891020":"벽지", "8901034":"벽지", "8921017":"벽지", "8921026":"벽지", "8931049":"벽지", "8951019":"벽지", "8961034":"벽지", "8961035":"벽지", "8961036":"벽지", "8961037":"벽지", "8971031":"벽지", "8971041":"벽지", "8981012":"도서", "8981013":"도서", "8981014":"도서", "8981015":"도서", "9022019":"벽지", "9022107":"벽지", "9071010":"도서", "9071016":"벽지", "9071034":"도서", "9071093":"도서", "9071094":"도서", "9091044":"벽지", "9101013":"벽지", "9101015":"벽지", "9111014":"벽지", "9111016":"벽지", "9111039":"벽지", "9111040":"벽지", "9121006":"벽지", "9121012":"벽지", "9121040":"벽지", "9141017":"벽지", "9151029":"벽지", "9181005":"벽지", "9181010":"벽지", "9181022":"벽지", "9191016":"벽지", "9191017":"벽지", "9201005":"벽지", "9201006":"벽지", "9211007":"벽지", "9221010":"벽지", "9296095":"도서", "9296096":"도서", "9296100":"도서", "9296105":"도서"});
// server or linked to a survey response through this module.
function storedLikedIds(){
 try{const list=JSON.parse(root?.localStorage?.getItem(LIKED_KEY)||'[]');
  return Array.isArray(list)?list.filter(id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id)):[];
 }catch{return[];}
}
function stable(rows,core,seed){return [...rows].sort((a,b)=>core.hash(seed+'|'+a.id)-core.hash(seed+'|'+b.id)||a.id.localeCompare(b.id));}
function schoolTopics(args,core){
 const {rows,directory,basics,historyIndex,level=0}=args,h=core.normalizeHistory(args.history),seed=(h.paused||(!h.schools.length&&!h.regions.length))?'public':(args.seed||'');
 const anchors=h.paused?[]:h.schools.slice(0,6).map(x=>directory.get(x.id)).filter(Boolean);
 const ordered=stable(rows,core,seed+'|topics');
 const sizeSeeds=anchors.map(s=>basics.get(s.id)?.student_count).filter(n=>valid(n));
 const meanSeeds=level>=1?anchors.map(s=>core.historicalMean(historyIndex,s.id)).filter(n=>valid(n,100)):[];
 const bySize=ordered.filter(r=>valid(r.students));
 if(sizeSeeds.length)bySize.sort((a,b)=>Math.max(...sizeSeeds.map(n=>core.sizeSimilarity(n,b.students)))-Math.max(...sizeSeeds.map(n=>core.sizeSimilarity(n,a.students))));
 const byCulture=level>=1?ordered.filter(r=>valid(core.historicalMean(historyIndex,r.id),100)):[...ordered];
 if(meanSeeds.length){const distance=r=>Math.min(...meanSeeds.map(n=>Math.abs(n-core.historicalMean(historyIndex,r.id))));byCulture.sort((a,b)=>distance(a)-distance(b));}
 const regionSeeds=h.paused?[]:[...h.regions.map(x=>core.regionParts(x.id)).filter(Boolean),...anchors.map(s=>({region:s.region,office:s.office}))];
 const inRegion=r=>regionSeeds.some(s=>r.region===s.region&&(!s.office||r.office===s.office));
 const local=regionSeeds.length?ordered.filter(inRegion):ordered;
 const topics=[
  {id:'school-size',order:10,title:sizeSeeds.length?'규모가 비슷한 학교':'학교 규모 둘러보기',description:sizeSeeds.length?'최근 살펴본 학교와 학생 수가 가까운 순서예요.':'공개된 학생 수와 함께 다양한 규모의 학교를 살펴보세요.',entries:bySize},
  {id:'school-culture',order:20,title:meanSeeds.length?'배구지수가 비슷한 학교':'배구지수로 살펴볼 학교',description:level<1?'배구지수 기반 맞춤 추천은 Lv.1 인증 후 제공돼요.':meanSeeds.length?'최근 살펴본 학교와 역대 배구지수 평균이 가까운 순서예요.':'역대 배구지수 자료가 있는 학교예요. 학교를 둘러보면 닮은 곳을 추천해요.',entries:byCulture},
  {id:'school-interest',order:50,title:regionSeeds.length?'관심 지역의 학교':'새롭게 만나는 학교',description:regionSeeds.length?'최근 살펴본 학교·지역과 같은 지역의 학교예요.':'전국 학교를 둘러보며 관심 있는 곳을 찾아보세요.',entries:local},
  {id:'school-small',order:70,title:'학생 200명 미만의 학교',description:'공시된 학생 수가 200명 미만인 학교를 모았어요.',entries:ordered.filter(r=>valid(r.students)&&r.students<200)},
  {id:'school-medium',order:90,title:'학생 200~599명의 학교',description:'공시된 학생 수가 200명 이상, 600명 미만인 학교예요.',entries:ordered.filter(r=>valid(r.students)&&r.students>=200&&r.students<600)},
  {id:'school-large',order:110,title:'학생 600명 이상의 학교',description:'공시된 학생 수가 600명 이상인 학교를 둘러보세요.',entries:ordered.filter(r=>valid(r.students)&&r.students>=600)}
 ];
 // Silent preference signal: schools resembling the ones hearted on this
 // device or subscribed under the signed-in personal account quietly move
 // earlier inside the general recommendation rows. No topic title or
 // description reveals the signal. Subscribed ids come from memory only
 // (never localStorage) and weigh slightly more than hearts. Anchor
 // schools themselves get no boost; paused personalization opts out.
 const likedIds=[...new Set((Array.isArray(args.likedIds)?args.likedIds:storedLikedIds())
  .filter(id=>typeof id==='string'&&directory.has(id)))];
 const subscribedIds=[...new Set((Array.isArray(args.subscribedIds)?args.subscribedIds:(root?.BeaguSchoolSubscription?.ids?.()||[]))
  .filter(id=>typeof id==='string'&&directory.has(id)))];
 const anchorIds=[...new Set([...likedIds,...subscribedIds])];
 if(!h.paused&&anchorIds.length){
  const anchorSet=new Set(anchorIds),subscribedSet=new Set(subscribedIds);
  const seeds=anchorIds.map(id=>({...directory.get(id),subscribed:subscribedSet.has(id)}));
  const seedMeans=level>=1?anchorIds.map(id=>core.historicalMean(historyIndex,id)).filter(n=>valid(n,100)):[];
  const scored=ordered.filter(r=>!anchorSet.has(r.id)).map(r=>{
   let score=0;
   for(const x of seeds){
    const base=x.office&&r.office===x.office&&r.region===x.region?3:x.region&&r.region===x.region?2:0;
    if(base)score=Math.max(score,base+(x.subscribed?0.5:0));
   }
   if(seedMeans.length){const mean=core.historicalMean(historyIndex,r.id);
    if(valid(mean,100))score+=Math.max(0,1-Math.min(...seedMeans.map(n=>Math.abs(n-mean)))/50);}
   return {r,score};
  }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score);
  const preference=new Map(scored.map(x=>[x.r.id,x.score]));
  // Size/culture rows keep their stated numeric ordering; the silent
  // signal only reorders the general browsing rows.
  for(const topic of topics){
   if(topic.id==='school-size'||topic.id==='school-culture')continue;
   topic.entries=[...topic.entries].sort((a,b)=>
    (preference.get(b.id)||0)-(preference.get(a.id)||0));
  }
 }
 // Ranked shelves. Missing values are excluded, never treated as zero or low.
 const ranked=(valueOf,direction)=>ordered.map(r=>({r,v:valueOf(r)}))
  .filter(x=>valid(x.v,100)).sort((a,b)=>direction*(b.v-a.v)).map(x=>x.r);
 const addRanked=(id,order,title,description,entries)=>{if(entries.length)topics.push({id,order,title,description,entries});};
 if(level>=1){
  const meanOf=r=>core.historicalMean(historyIndex,r.id);
  const basis='비교 대상은 같은 기간에 유효 연도가 있는 학교이고, 분모는 각 학교의 유효 연도 수예요. 학교의 우열을 뜻하지 않아요.';
  addRanked('school-beagu-high',25,'배구지수 상위 학교','2023~2025년 중 유효한 연도의 배구지수 백분위 평균이 높은 학교예요. '+basis,ranked(meanOf,1));
  addRanked('school-beagu-low',35,'배구지수 하위 학교','2023~2025년 중 유효한 연도의 배구지수 백분위 평균이 낮은 학교예요. '+basis,ranked(meanOf,-1));
 }
 const ratioOf=key=>r=>basics?.get?.(r.id)?.[key];
 addRanked('school-male-high',52,'남자 선생님이 많은 학교','2026년 학교알리미 공시 기준 초등 정교사 가운데 남자 선생님 비율이 높은 순서예요. 분모는 초등 정교사 수이며, 교원 구성을 확인하는 자료일 뿐 학교의 좋고 나쁨을 뜻하지 않아요.',ranked(ratioOf('male_teacher_ratio'),1));
 addRanked('school-male-low',54,'여자 선생님이 많은 학교','2026년 학교알리미 공시 기준 초등 정교사 가운데 남자 선생님 비율이 낮은 순서(여교사 비율이 높은 순)예요. 분모는 초등 정교사 수이며, 교원 구성을 확인하는 자료일 뿐 학교의 좋고 나쁨을 뜻하지 않아요.',ranked(ratioOf('male_teacher_ratio'),-1));
 addRanked('school-second-high',56,'신규·저연차 선생님이 많은 학교','2026년 학교알리미 공시 기준 2급 정교사 비율이 높은 순서예요(자격 구성 기준). 기피학교 분류가 아니며, 실제 경력이나 전보 선호를 측정한 값이 아니에요.',ranked(ratioOf('second_grade_teacher_ratio'),1));
 addRanked('school-second-low',58,'고경력 선생님이 많은 학교','2026년 학교알리미 공시 기준 2급 정교사 비율이 낮은 순서예요(1정 교사 비율이 상대적으로 높은 쪽). 기피학교 분류가 아니며, 경력이나 전보 선호를 측정한 값이 아니에요.',ranked(ratioOf('second_grade_teacher_ratio'),-1));
 // Likes shelf. Preferred source is the server national ranking
 // (args.likeRanking: [{id,likes}], public like_count desc, page 0), because
 // the card-count cache only knows schools already rendered on this device:
 // on first load it is empty, so a cache-only shelf silently disappears or
 // is biased toward previously seen cards. A confirmed empty ranking ([])
 // means "no school with likes yet" and must not fall back to stale cache;
 // only a missing ranking (null/undefined, fetch failed) may use the cache.
 // Zero-like schools are excluded either way: this is a "many likes" shelf,
 // not a directory listing. View counts deliberately have no shelf here:
 // the views topic was removed by user instruction in v2.00.38 and must not
 // return under another name without a new explicit instruction.
 const likeEntries=(()=>{
  const byId=new Map(ordered.map(r=>[r.id,r]));
  if(Array.isArray(args.likeRanking)){
   const seen=new Set(),ranked=[];
   for(const item of args.likeRanking){
    const id=item?.id,likes=item?.likes;
    if(typeof id!=='string'||seen.has(id)||!byId.has(id))continue;
    if(!Number.isSafeInteger(likes)||likes<=0)continue;
    seen.add(id);ranked.push({r:byId.get(id),v:likes});
   }
   // Defensive re-sort: never trust payload order blindly.
   ranked.sort((a,b)=>b.v-a.v||a.r.id.localeCompare(b.r.id));
   return ranked.map(x=>x.r);
  }
  const countOf=typeof args.likeCount==='function'?args.likeCount:root?.BeaguSchoolLikes?.count;
  if(typeof countOf!=='function')return [];
  return ordered.map(r=>({r,v:countOf(r.id)}))
   .filter(x=>Number.isSafeInteger(x.v)&&x.v>0)
   .sort((a,b)=>b.v-a.v||a.r.id.localeCompare(b.r.id)).map(x=>x.r);
 })();
 addRanked('school-likes',60,'좋아요 많은 학교','전국 학교 중 좋아요 수가 많은 순서예요. 좋아요가 아직 없는 학교와 확인되지 않은 학교는 제외했어요. 좋아요 수는 학교의 좋고 나쁨을 뜻하지 않아요.',likeEntries);
 if(args.honors?.byId instanceof Map){
  const sprouts=ordered.filter(r=>{const p=args.honors.byId.get(r.id);return p?.count===0&&p?.complete===true;});
  addRanked('school-sprout',64,'새싹 학교','공개 확인된 조사 참여 기록이 아직 없는 새싹 학교예요. 우리 학교의 이야기를 시작해 보세요.',sprouts);
 }
 // Establishment shelves (설립유형 카드). Directory rows already carry
 // establishment (public-compare-school-directory-v1.json row[4], parsed by
 // personal-discovery directoryIndex; unknown/null becomes ''). 공립 is the
 // overwhelming majority of the directory, so a 공립 shelf would duplicate
 // every other row; instead the 사립·국립 shelves carry the full
 // 공립·사립·국립 composition in their description, counted from the whole
 // directory (not from the visited-excluded recommendation pool). Unknown
 // establishment (재외한국학교 등) is excluded, never guessed. Counts are
 // computed at plan time so copy cannot drift from the shipped directory.
 const establishmentCounts={공립:0,사립:0,국립:0};
 for(const s of directory.values())if(s.establishment in establishmentCounts)establishmentCounts[s.establishment]++;
 const directoryTotal=directory.size;
 const establishmentNote='설립유형은 학교의 좋고 나쁨이나 전보 선호를 뜻하지 않으며, 설립구분이 확인되지 않은 학교는 제외했어요.';
 addRanked('school-private',66,'사립 초등학교 둘러보기',
  '공개 학교명부 '+directoryTotal.toLocaleString('ko-KR')+'개교 중 사립은 '+establishmentCounts.사립.toLocaleString('ko-KR')+'개교예요(공립 '+establishmentCounts.공립.toLocaleString('ko-KR')+'개교·국립 '+establishmentCounts.국립.toLocaleString('ko-KR')+'개교). '+establishmentNote,
  ordered.filter(r=>r.establishment==='사립'));
 addRanked('school-national',68,'국립 초등학교 둘러보기',
  '공개 학교명부 '+directoryTotal.toLocaleString('ko-KR')+'개교 중 국립은 '+establishmentCounts.국립.toLocaleString('ko-KR')+'개교로, 주로 대학 부설 초등학교예요(공립 '+establishmentCounts.공립.toLocaleString('ko-KR')+'개교·사립 '+establishmentCounts.사립.toLocaleString('ko-KR')+'개교). '+establishmentNote,
  ordered.filter(r=>r.establishment==='국립'));
// Theme shelves (이름이 예쁜 학교·첩첩산중·망망대해). All three are
// transparent, published selections over the public directory only; no
// survey data, no ranking, no quality or transfer-preference claim.
// Counts are computed at plan time from the shipped directory, so copy
// cannot drift. Orders 69/72/74 are free in this file (known orders:
// 10,20,25,35,50,52,54,56,58,60,64,66,68,70,90,110,140+province rows);
// honorTopics orders verified 45/65/85 (beagu-honor-core-v12310.js),
// so 69/72/74 do not collide.
addRanked('school-pretty-name',69,'이름이 예쁜 학교',
 '무지개·윤슬·다솜·라온처럼 순우리말과 자연 어휘가 들어간 교명을 모았어요. 공개 학교명부에서 이름만 보고 골랐고, 학교의 좋고 나쁨과는 관계없어요.',
 ordered.filter(r=>PRETTY_NAME_WORDS.some(w=>r.name.includes(w))));
// Mountain/sea shelves select by 교육지원청 jurisdiction (region|office,
// exact directory office string), not by school-name words: 바다·파도·등대
// name matches were ~0 and single syllables (봉·곡·포) are place markers.
// Region prefix disambiguates 동명 offices (강원 고성 vs 경남 고성).
// '경남|창원교육지원청(진해센터)' must stay the raw directory string:
// canonicalOffice merging (region feed only) would pull in all of 창원.
// If an office is renamed in a regenerated directory, that office drops
// out silently -- integration count check (496/826 on 2026-11-22
// directory) is the guard; see integration-checklist.md.
const MOUNTAIN_OFFICES=new Set(['강원|강원특별자치도양구교육지원청','강원|강원특별자치도영월교육지원청','강원|강원특별자치도인제교육지원청','강원|강원특별자치도정선교육지원청','강원|강원특별자치도태백교육지원청','강원|강원특별자치도평창교육지원청','강원|강원특별자치도홍천교육지원청','강원|강원특별자치도화천교육지원청','강원|강원특별자치도횡성교육지원청','경기|경기도가평교육지원청','경기|경기도양평교육지원청','경기|경기도연천교육지원청','경기|경기도포천교육지원청','경남|거창교육지원청','경남|산청교육지원청','경남|함양교육지원청','경남|합천교육지원청','경북|경상북도문경교육지원청','경북|경상북도봉화교육지원청','경북|경상북도영양교육지원청','경북|경상북도청송교육지원청','대구|대구광역시군위교육지원청','전남|전남광주통합특별시곡성교육지원청','전남|전남광주통합특별시구례교육지원청','전북|전북특별자치도무주교육지원청','전북|전북특별자치도순창교육지원청','전북|전북특별자치도임실교육지원청','전북|전북특별자치도장수교육지원청','전북|전북특별자치도진안교육지원청','충남|충청남도금산교육지원청','충남|충청남도청양교육지원청','충북|충청북도괴산증평교육지원청','충북|충청북도단양교육지원청','충북|충청북도보은교육지원청','충북|충청북도영동교육지원청']);
addRanked('school-mountain',72,'첩첩산중',
 '산이 겹겹이 이어지는 내륙 지역의 학교를 모았어요. 교육지원청 관할로 골랐고, 학교마다 실제 풍경은 다를 수 있어요.',
 ordered.filter(r=>MOUNTAIN_OFFICES.has(r.region+'|'+r.office)));
const SEA_OFFICES=new Set(['강원|강원특별자치도강릉교육지원청','강원|강원특별자치도고성교육지원청','강원|강원특별자치도동해교육지원청','강원|강원특별자치도삼척교육지원청','강원|강원특별자치도속초양양교육지원청','경남|거제교육지원청','경남|고성교육지원청','경남|남해교육지원청','경남|사천교육지원청','경남|창원교육지원청(진해센터)','경남|통영교육지원청','경남|하동교육지원청','경북|경상북도영덕교육지원청','경북|경상북도울릉교육지원청','경북|경상북도울진교육지원청','인천|인천광역시강화교육지원청','전남|전남광주통합특별시강진교육지원청','전남|전남광주통합특별시고흥교육지원청','전남|전남광주통합특별시목포교육지원청','전남|전남광주통합특별시보성교육지원청','전남|전남광주통합특별시신안교육지원청','전남|전남광주통합특별시여수교육지원청','전남|전남광주통합특별시영광교육지원청','전남|전남광주통합특별시완도교육지원청','전남|전남광주통합특별시장흥교육지원청','전남|전남광주통합특별시진도교육지원청','전남|전남광주통합특별시해남교육지원청','전북|전북특별자치도고창교육지원청','전북|전북특별자치도군산교육지원청','전북|전북특별자치도부안교육지원청','제주|서귀포시교육지원청','제주|제주시교육지원청','충남|충청남도보령교육지원청','충남|충청남도서천교육지원청','충남|충청남도태안교육지원청']);
addRanked('school-sea',74,'망망대해',
 '바다와 섬이 가까운 해안 지역의 학교를 모았어요. 교육지원청 관할로 골랐고, 학교마다 바다와의 거리는 다를 수 있어요.',
 ordered.filter(r=>SEA_OFFICES.has(r.region+'|'+r.office)));
 // 승진가산점 지정 학교 shelf (v2.01.54 · 승진가산점이 있는 학교).
// Source: the approved statutory designations effective 2026-03-01 shipped in
// supabase/functions/_shared/remote-school-designations-2026.mjs (도서 58·
// 벽지 209·접적 56 = 323 schools, exact school id match). Research-school
// designation and 교육실습협력학교 assignment are NOT the same fact as
// 승진가산점 인정, so they are not included here. No score, period or
// preference is shown or implied. v2.02.30a #1936: order 5(상단고정)→51. Known orders:
// 10,20,25,35,50,52,54,56,58,60,64,66,68,69,70,72,74,90,110,140+;
// honor 45,65,85; region 30,40,42,44,47,48,57,60,62,76,80,100).
const promotionCounts={도서:0,벽지:0,접적:0};
for(const v of Object.values(PROMOTION_DESIGNATION_2026))if(v in promotionCounts)promotionCounts[v]++;
const promotionEntries=ordered.filter(r=>Object.prototype.hasOwnProperty.call(PROMOTION_DESIGNATION_2026,r.id));
if(level>=2&&promotionEntries.length){
 // v2.02.30a #1936: 주제피드 상단고정 해제 — order 5(맨 위 고정)→51(관심 지역 주제 다음·기본 순서).
 topics.push({id:'school-promotion-points',order:51,title:'승진가산점이 있는 학교',
  description:'2026년 3월 1일 시행 법정 승진가산점 지정(도서·벽지·접적)이 확인된 초등학교 '+promotionEntries.length.toLocaleString('ko-KR')+'개교예요(도서 '+promotionCounts.도서+'·벽지 '+promotionCounts.벽지+'·접적 '+promotionCounts.접적+'). 단순 연구학교 지정이나 교육실습협력학교 배정은 승진가산점 인정과 다른 사실이라 이 주제에 넣지 않았어요. 학교별 점수·기간·인정 요건은 소속 교육청 평정 규정과 Lv.2 학교 카드에서 확인하세요. Lv.2 이상 회원부터 볼 수 있어요. 지정 사실은 학교의 좋고 나쁨이나 전보 선호를 뜻하지 않아요.',
  link:{label:'볼리에게 승진가산점 물어보기 →',href:'school-qa.html?ask='+encodeURIComponent('승진가산점이 있는 학교는 어떻게 확인하나요?')},
  entries:promotionEntries});
}
// v2.02.45(석담님 2027-01-01 22:50 지시): 승진가산점(법정 도서·벽지·접적 + 연구학교·교육실습학교·추가 지역가산점)은 Lv.2 이상 전용.
// 비회원·Lv.0·Lv.1 은 이 행들을 받지 않고, 서버(beagu-level-api promotion_extended)도 Lv.2 미만에는 데이터를 주지 않는다.
if(level>=2&&args.promotionExtended&&typeof args.promotionExtended==='object'){
 const extMap=args.promotionExtended;
 const extEntries=ordered.filter(r=>Object.prototype.hasOwnProperty.call(extMap,r.id));
 const hasKind=(rec,kind)=>!!rec&&Array.isArray(rec.entries)&&rec.entries.some(e=>e&&e.kind===kind);
 const researchEntries=extEntries.filter(r=>hasKind(extMap[r.id],'research'));
 const practicumEntries=extEntries.filter(r=>hasKind(extMap[r.id],'practice'));
 if(extEntries.length)topics.push({id:'school-promotion-extended',order:52,title:'연구학교·교육실습학교 승진가산점',
  description:'정보공개청구와 시도교육청 공개자료로 확정된 2026·2027학년도 연구학교·교육실습협력학교·추가 지역가산점 대상 학교 '+extEntries.length.toLocaleString('ko-KR')+'개교예요. 🔬26 연구는 2026학년도까지, 🔬27 연구는 2027학년도까지 계속되는 연구학교이고, 🎓26 교육실습·🎓27 교육실습은 2026·2027학년도 교육실습협력학교·교육실습 대용학교예요. Lv.2 이상 회원부터 볼 수 있어요. 지정 사실은 학교의 좋고 나쁨이나 전보 선호를 뜻하지 않아요. 학교별 점수·기간·인정 요건은 소속 교육청 평정 규정에서 확인하세요.',
  link:{label:'볼리에게 연구학교 승진가산점 물어보기 →',href:'school-qa.html?ask='+encodeURIComponent('연구학교 승진가산점은 어떻게 확인하나요?')},
  entries:extEntries});
 // v2.02.37c(로컬 배치 40차 · 석담님 2026-12-30 지시 "주제피드에 교육실습학교도 추가해줘"): Lv.1 이상 전용 전용 주제 행 2개.
 // 연구학교(🔬26 연구·🔬27 연구 — 2026·2027 둘 다 해당하면 둘 다) 행과 교육실습학교(🎓26·🎓27 교육실습) 행을 따로 둔다.
 if(researchEntries.length)topics.push({id:'school-promotion-research',order:52.1,title:'연구학교 승진가산점 🔬 연구',
  description:'정보공개청구와 시도교육청 공개자료로 확정된 2026·2027학년도 연구학교 승진가산점 대상 학교 '+researchEntries.length.toLocaleString('ko-KR')+'개교예요. 🔬26 연구는 2026학년도까지, 🔬27 연구는 2027학년도까지 계속(또는 상설)되는 연구학교이고, 두 연도에 모두 해당하는 학교는 🔬26 연구·🔬27 연구를 함께 보여 드려요. Lv.2 이상 회원부터 볼 수 있어요. 지정 사실은 학교의 좋고 나쁨이나 전보 선호를 뜻하지 않아요. 학교별 점수·기간·인정 요건은 소속 교육청 평정 규정에서 확인하세요.',
  link:{label:'볼리에게 연구학교 승진가산점 물어보기 →',href:'school-qa.html?ask='+encodeURIComponent('연구학교 승진가산점은 어떻게 확인하나요?')},
  entries:researchEntries});
 if(practicumEntries.length)topics.push({id:'school-promotion-practicum',order:52.2,title:'교육실습학교 승진가산점 🎓 교육실습',
  description:'정보공개청구와 시도교육청 공개자료로 확정된 2026·2027학년도 교육실습협력학교·교육실습 대용학교 승진가산점 대상 학교 '+practicumEntries.length.toLocaleString('ko-KR')+'개교예요. 🎓26 교육실습·🎓27 교육실습은 해당 연도의 교육실습협력학교·교육실습 대용학교예요. Lv.2 이상 회원부터 볼 수 있어요. 지정 사실은 학교의 좋고 나쁨이나 전보 선호를 뜻하지 않아요. 학교별 점수·기간·인정 요건은 소속 교육청 평정 규정에서 확인하세요.',
  link:{label:'볼리에게 교육실습학교 승진가산점 물어보기 →',href:'school-qa.html?ask='+encodeURIComponent('교육실습학교 승진가산점은 어떻게 확인하나요?')},
  entries:practicumEntries});
}
// v2.02.45(석담님 2027-01-01 22:50 지시): Lv.1 이상 전용 — 전보 급지(시·도교육청 공식 인사관리기준 별표).
// 승진가산점·도서벽지와 다른 제도이므로 별도 주제 행(「전보급지별 학교」·급지별 행)으로만 둔다.
// 비회원·Lv.0 은 이 행들을 받지 않고, 서버(beagu-level-api transfer_tiers)도 Lv.1 미만에는 데이터를 주지 않는다.
if(level>=1&&args.transferTiers&&typeof args.transferTiers==='object'){
 const tt=args.transferTiers,ttSchools=tt.schools&&typeof tt.schools==='object'&&!Array.isArray(tt.schools)?tt.schools:null;
 if(ttSchools){
  const tierOf=id=>{const rec=ttSchools[id];if(!rec||!Array.isArray(rec.entries)||!rec.entries.length)return null;return [...rec.entries].sort((a,b)=>(Number(b.school_year)||0)-(Number(a.school_year)||0))[0]||null;};
  const ttRecords=ordered.map(r=>({r,e:tierOf(r.id)})).filter(x=>x.e);
  if(ttRecords.length){
   ttRecords.sort((a,b)=>String(a.e.tier||'').localeCompare(String(b.e.tier||''),'ko')||String(a.r.name||'').localeCompare(String(b.r.name||''),'ko')||a.r.id.localeCompare(b.r.id));
   const label=o=>'📍 '+o.e.tier+'급지 · '+o.e.school_year;
   const byTier=new Map();
   for(const item of ttRecords){const k=String(item.e.tier||'');if(!byTier.has(k))byTier.set(k,[]);byTier.get(k).push(item);}
   const regions=[...new Set(ttRecords.map(x=>x.e.source_region||x.e.region||(ttSchools[x.r.id]&&ttSchools[x.r.id].region)||'').filter(Boolean))];
   const years=[...new Set(ttRecords.map(x=>x.e.school_year))].sort();
   const counts=[...byTier.entries()].map(([k,v])=>k+'급지 '+v.length).join('·');
   topics.push({id:'school-transfer-tier',order:51.5,title:'전보급지별 학교',
    description:'시·도교육청 공식 인사관리기준 별표로 확인된 초등교사 전보 급지 학교 '+ttRecords.length.toLocaleString('ko-KR')+'개교예요('+regions.join('·')+' '+years.join('·')+'학년도 기준 · '+counts+'). 전보 급지는 도서·벽지·승진가산점과 다른 제도이고 '+years.join('·')+'학년도 기준이라 2027학년도 현행 값이 아니에요. 학교의 좋고 나쁨이나 전보 선호를 뜻하지 않아요. Lv.1 이상 회원부터 볼 수 있어요.',
    link:{label:'볼리에게 전보 급지 물어보기 →',href:'school-qa.html?ask='+encodeURIComponent('전보 급지(학교 급지)는 어떻게 확인하나요?')},
    entries:ttRecords.map(x=>x.r)});
   let order=51.6;
   for(const [tier,items] of byTier){
    if(items.length<2)continue;
    topics.push({id:'school-transfer-tier-'+tier,order:order,title:'전보급지 '+tier+'급지 학교',
     description:'시·도교육청 공식 인사관리기준 별표에서 '+tier+'급지로 확인된 초등교사 전보 급지 학교 '+items.length.toLocaleString('ko-KR')+'개교예요('+regions.join('·')+' '+years.join('·')+'학년도 기준). '+years.join('·')+'학년도 기준이라 2027학년도 현행 값이 아니고, 도서·벽지·승진가산점과 다른 제도예요. Lv.1 이상 회원부터 볼 수 있어요. 급지별 근무연한·전입 기준은 시도 전보 규정을 확인하세요.',
     link:{label:'볼리에게 전보 급지 물어보기 →',href:'school-qa.html?ask='+encodeURIComponent('전보 급지(학교 급지)는 어떻게 확인하나요?')},
     entries:items.map(x=>x.r)});
    order+=0.01;
   }
  }
 }
}
// v2.02.33d(#125): Lv.1 이상 전용 — 2026년 학교알리미 공시 교감 수 2명 이상 학교 주제 행.
// 비회원·Lv.0 은 이 행을 받지 않고, 서버(beagu-level-api vice_principals_2026)도 Lv.1 미만에는 데이터를 주지 않는다.
if(level>=1&&args.vicePrincipals&&typeof args.vicePrincipals==='object'){
 const vpMap=args.vicePrincipals;
 const vpEntries=ordered.filter(r=>Object.prototype.hasOwnProperty.call(vpMap,r.id));
 if(vpEntries.length){
  const vp3=vpEntries.filter(r=>Number(vpMap[r.id])>=3).length;
  topics.push({id:'school-vice-principals',order:53,title:'교감 2명 이상 학교',
   description:'2026년 학교알리미 공시 기준 교감 수가 2명 이상인 초등학교 '+vpEntries.length.toLocaleString('ko-KR')+'개교예요(교감 2명 '+ (vpEntries.length-vp3).toLocaleString('ko-KR')+'개교'+(vp3?' · 3명 이상 '+vp3.toLocaleString('ko-KR')+'개교':'')+'). 교감 수는 학교 규모·조직을 보여 주는 공시 정보이며 학교의 좋고 나쁨이나 전보 선호를 뜻하지 않아요. Lv.1 이상 회원부터 볼 수 있어요.',
   link:{label:'볼리에게 교감 2명 이상 학교 물어보기 →',href:'school-qa.html?ask='+encodeURIComponent('교감이 2명 이상인 학교는 어떻게 확인하나요?')},
   entries:vpEntries});
 }
}
if(args.honors&&root?.BeaguHonorCore)topics.push(...root.BeaguHonorCore.honorTopics(ordered,args.honors,core.hash(seed)));
 SCHOOL_PROVINCES.forEach((region,i)=>topics.push({id:'school-province-'+i,order:140+i*10,title:region+'의 학교 둘러보기',description:region+'의 공개 학교명부에서 새로운 학교를 이어서 살펴보세요.',entries:ordered.filter(r=>r.region===region)}));
 return topics.filter(t=>t.order<=40||t.entries.length);
}
function regionTopics(args,core,similar){
 const {profiles,directory,level=0}=args,h=core.normalizeHistory(args.history),seed=(h.paused||(!h.schools.length&&!h.regions.length))?'public':(args.seed||'');
 const raw=h.paused?[]:h.regions.map(x=>profiles.get(x.id)).filter(r=>r&&r.kind!=='national');
 if(!h.paused)for(const x of h.schools){const s=directory.get(x.id);if(!s)continue;const r=profiles.get(core.regionKey(s.region,s.office))||profiles.get(core.regionKey(s.region));if(r)raw.push(r);}
 const anchor=raw[0]||null,kind=anchor?.kind||'office';
 const all=stable([...profiles.values()],core,seed+'|region-topics');
 const pool=all.filter(r=>r.kind===kind&&r.id!==anchor?.id);
 const interested=[...pool];if(anchor)interested.sort((a,b)=>Number(b.region===anchor.region)-Number(a.region===anchor.region));
 const peers=anchor&&level>=1?similar(profiles,anchor,level,profiles.size).map(x=>x.region):[];
 // Region characteristic shelves (학교 규모·교원 구성). Public 2026 basics
 // only, already aggregated into profiles.facts by makeRegions (school
 // averages with valid-school counts); no survey data, no new plumbing,
 // available at Lv.0 like the school male/second-grade shelves. Office
 // unit only (same-unit comparison like region-similar); 세종 has no
 // office profile and stays in region-provinces. Small offices are
 // excluded from these two rows only: valid schools >=10 and coverage
 // >=80% of the office directory count (missing is never zero or low).
 // Ordering is distance from the national school-average (valid-school
 // weighted mean of office facts), so both extremes surface first and
 // neither direction is presented as better; the direction itself is
 // readable on the region card facts. Deterministic tie-break by id.
 const characteristic=(key,max)=>{
  const offices=all.filter(r=>r.kind==='office'),fact=r=>r.facts?.[key];
  const reference=offices.reduce((a,r)=>{const f=fact(r);
   return valid(f?.value,max)&&Number.isInteger(f.n)&&f.n>0?{sum:a.sum+f.value*f.n,n:a.n+f.n}:a;},{sum:0,n:0});
  if(!reference.n)return null;
  const mean=reference.sum/reference.n;
  const entries=offices.filter(r=>{const f=fact(r);
   return valid(f?.value,max)&&Number.isInteger(f.n)&&f.n>=10&&Number.isInteger(r.count)&&r.count>0&&f.n/r.count>=.8;})
   .sort((a,b)=>Math.abs(fact(b).value-mean)-Math.abs(fact(a).value-mean)||a.id.localeCompare(b.id));
  return entries.length>=4?{mean,entries}:null;
 };
 const sizeMix=characteristic('student_count',100000);
 const teacherMix=characteristic('second_grade_teacher_ratio',100);
 const eligibility='유효 학교 10개교 이상이고 관할 학교의 80% 이상 자료가 있는 교육지원청만 비교했어요.';
 const pct=v=>(Math.round(v*10)/10).toLocaleString('ko-KR');
 const offices=all.filter(r=>r.kind==='office');
 // Directory schools grouped by office profile. The region caller passes
 // the canonicalOffice-merged directory that profiles were built from, so
 // (region,office) groups align with office profile ids. Schools without
 // an office profile (세종, 재외한국학교 등) join no office shelf and are
 // never guessed into one.
 const byOffice=new Map();
 if(directory instanceof Map)for(const s of directory.values()){
  if(!s||!SCHOOL_PROVINCES.includes(s.region)||!s.office)continue;
  const profile=profiles.get(core.regionKey(s.region,s.office));
  if(!profile||profile.kind!=='office')continue;
  if(!byOffice.has(profile.id))byOffice.set(profile.id,{profile,schools:[]});
  byOffice.get(profile.id).schools.push(s);
 }
 const grouped=[...byOffice.values()].filter(g=>g.schools.length>=10);
 // Participation shelves (참여가 이어지는 지역·새싹 학교가 많은 지역).
 // Public participation presence only, from the same complete projection
 // the school sprout shelf uses: args.honors.byId when the caller passes
 // it, else the already-loaded BeaguHonorUI.publicParticipation accessor
 // (index.html loads the honor scripts before this module plans). The
 // projection must be complete for every grouped school -- an incomplete
 // or malformed record omits both shelves entirely (fail-closed, same
 // rule as cumulativeCoverage in region-personal-feed), because excluding
 // unknown schools would silently change the denominator. Denominator is
 // the office's current public directory count; per-year rosters are not
 // loaded, so no per-year rate is shown. Shares are school counts, never
 // unique respondents, and neither direction is a regional evaluation.
 const participationOf=typeof args.participation==='function'?args.participation
  :args.honors?.byId instanceof Map?id=>args.honors.byId.get(id)
  :typeof root?.BeaguHonorUI?.publicParticipation==='function'?id=>root.BeaguHonorUI.publicParticipation(id)
  :null;
 let participation=null;
 const domestic=directory instanceof Map
  ?[...directory.values()].filter(s=>s&&SCHOOL_PROVINCES.includes(s.region)):[];
 if(participationOf&&grouped.length&&domestic.length){
  let total=0,continuingTotal=0,sproutTotal=0,complete=true;
  const yearsById=new Map();
  for(const s of domestic){
   const p=participationOf(s.id);
   if(!p||p.complete!==true||!Array.isArray(p.years)||new Set(p.years).size!==p.years.length
     ||p.years.some(y=>!Number.isInteger(y)||y<2023||y>2026)
     ||(p.count!==undefined&&p.count!==p.years.length)){complete=false;break;}
   yearsById.set(s.id,p.years.length);total++;
   if(p.years.length>=2)continuingTotal++;
   if(p.years.length===0)sproutTotal++;
  }
  if(complete&&total>0){
   const perOffice=grouped.map(g=>({profile:g.profile,n:g.schools.length,
    continuing:g.schools.filter(s=>yearsById.get(s.id)>=2).length,
    sprout:g.schools.filter(s=>yearsById.get(s.id)===0).length}));
   if(perOffice.length>=4)participation={total,continuingTotal,sproutTotal,perOffice};
  }
 }
 // Student/teacher ratio shelf (v2.00.56 prep). When the caller passes the
 // already-loaded per-school 2026 basics Map (args.basics), the shelf value
 // is the median of per-school ratios (student_count / teacher_total) in
 // each office; the national reference is the median over domestic schools
 // with basics. Missing basics are excluded, never zero; an office needs
 // >=10 valid schools covering >=80% of its directory count (v53 rule).
 // Without basics the shelf falls back to the v2.00.55 ratio of the two
 // school averages in profiles.facts, with copy that says so.
 const medianOf=values=>{if(!values.length)return null;const v=[...values].sort((a,b)=>a-b),m=v.length>>1;return v.length%2?v[m]:(v[m-1]+v[m])/2;};
 const schoolRatio=id=>{const b=args.basics instanceof Map?args.basics.get(id):null;
  return b&&valid(b.student_count)&&valid(b.teacher_total,10000)&&b.teacher_total>0?b.student_count/b.teacher_total:null;};
 const nationalMedian=medianOf(domestic.map(s=>schoolRatio(s.id)).filter(v=>v!==null));
 const medianEntries=nationalMedian===null?[]:grouped.map(g=>{
   const values=g.schools.map(s=>schoolRatio(s.id)).filter(v=>v!==null);
   return values.length>=10&&values.length/g.schools.length>=.8?{r:g.profile,v:medianOf(values),n:values.length}:null;
  }).filter(Boolean)
  .sort((a,b)=>Math.abs(b.v-nationalMedian)-Math.abs(a.v-nationalMedian)||a.r.id.localeCompare(b.r.id));
 const ratioOf=r=>{
  const students=r.facts?.student_count,teachers=r.facts?.teacher_total;
  const ok=f=>valid(f?.value,100000)&&Number.isInteger(f.n)&&f.n>=10&&Number.isInteger(r.count)&&r.count>0&&f.n/r.count>=.8;
  return ok(students)&&ok(teachers)&&teachers.value>0?students.value/teachers.value:null;
 };
 const ratioReference=offices.reduce((a,r)=>{
  const students=r.facts?.student_count,teachers=r.facts?.teacher_total;
  if(valid(students?.value,100000)&&Number.isInteger(students.n)&&students.n>0){a.studentSum+=students.value*students.n;a.studentN+=students.n;}
  if(valid(teachers?.value,10000)&&Number.isInteger(teachers.n)&&teachers.n>0){a.teacherSum+=teachers.value*teachers.n;a.teacherN+=teachers.n;}
  return a;
 },{studentSum:0,studentN:0,teacherSum:0,teacherN:0});
 const ratioMean=ratioReference.studentN&&ratioReference.teacherN
  ?(ratioReference.studentSum/ratioReference.studentN)/(ratioReference.teacherSum/ratioReference.teacherN):null;
 const useMedian=medianEntries.length>=4;
 const ratioEntries=useMedian?medianEntries.map(x=>x.r):ratioMean===null?[]:offices
  .map(r=>({r,v:ratioOf(r)})).filter(x=>x.v!==null)
  .sort((a,b)=>Math.abs(b.v-ratioMean)-Math.abs(a.v-ratioMean)||a.r.id.localeCompare(b.r.id))
  .map(x=>x.r);
 // Establishment-mix shelf (설립유형이 섞인 지역) and pretty-name region
 // shelf (이름이 예쁜 학교가 모인 지역): public directory only, counted
 // at plan time from the grouped schools so copy cannot drift. Unknown
 // establishment is excluded from the denominator, never guessed.
 const establishment={공립:0,사립:0,국립:0};
 let prettyTotal=0;
 const prettyByProvince=new Map(),mixEntries=[],prettyEntries=[];
 for(const s of domestic){
  if(s.establishment in establishment)establishment[s.establishment]++;
  if(typeof s.name==='string'&&PRETTY_NAME_WORDS.some(w=>s.name.includes(w))){
   prettyTotal++;prettyByProvince.set(s.region,(prettyByProvince.get(s.region)||0)+1);
  }
 }
 for(const g of grouped){
  const counts={공립:0,사립:0,국립:0};let pretty=0;
  for(const s of g.schools){
   if(s.establishment in counts)counts[s.establishment]++;
   if(typeof s.name==='string'&&PRETTY_NAME_WORDS.some(w=>s.name.includes(w)))pretty++;
  }
  const known=counts.공립+counts.사립+counts.국립,nonPublic=counts.사립+counts.국립;
  if(known>=10&&counts.공립>=1&&nonPublic>=1)
   mixEntries.push({profile:g.profile,share:nonPublic/known*100,nonPublic});
  if(pretty>=1)prettyEntries.push({profile:g.profile,pretty,share:pretty/g.schools.length*100});
 }
 mixEntries.sort((a,b)=>b.share-a.share||b.nonPublic-a.nonPublic||a.profile.id.localeCompare(b.profile.id));
 prettyEntries.sort((a,b)=>b.pretty-a.pretty||b.share-a.share||a.profile.id.localeCompare(b.profile.id));
 // "모인" means at least two pretty-name schools; if fewer than four
 // offices qualify, fall back to one or more so the shelf does not
 // silently vanish on a directory regeneration.
 const prettyClustered=prettyEntries.filter(x=>x.pretty>=2);
 const prettyShown=prettyClustered.length>=4?prettyClustered:prettyEntries;
 const prettyTopProvince=[...prettyByProvince].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'ko'))[0];
 const rows=[
  {id:'region-interest',order:30,title:anchor?'눈여겨볼 지역':'교육지원청 둘러보기',description:anchor?'최근 살펴본 시도의 '+(kind==='office'?'교육지원청':'지역')+'부터 이어서 살펴보세요.':'전국의 교육지원청과 관할 학교를 살펴보세요.',entries:interested},
  {id:'region-similar',order:40,title:peers.length?'닮은 지역 둘러보기':'지역의 특징 살펴보기',description:level<1?'규모·배구지수로 닮은 지역 추천은 Lv.1 인증 후 제공돼요.':peers.length?'같은 지역 단위의 비교 가능한 공개 자료를 바탕으로 닮은 곳을 모았어요.':anchor?'비교 가능한 자료가 충분하지 않아 같은 단위의 지역을 보여드려요.':'지역을 둘러보면 같은 단위의 닮은 지역을 추천해요.',entries:peers.length?peers:pool},
  {id:'region-provinces',order:60,title:'시도교육청 한눈에 보기',description:'17개 시도교육청의 공개 정보를 이어서 살펴보세요.',entries:all.filter(r=>r.kind==='province')},
  {id:'region-offices',order:80,title:'다른 교육지원청도 궁금하신가요?',description:'앞에서 만나지 않은 교육지원청을 계속 둘러보세요.',entries:all.filter(r=>r.kind==='office')},
  {id:'region-national',order:100,title:'대한민국 전체 살펴보기',description:'전국의 공개 자료를 함께 살펴보세요.',entries:all.filter(r=>r.kind==='national')}
 ];
 // New shelf orders avoid every known school/honor order in 'all' mode
 // (school 10,20,25,35,50,52,54,56,58,60,64,66,68,69,70,72,74,90,110,
 // 140+; honor 45,65,85; region 30,40,47,57,60,80,100): 42,44,48,62,76.
 if(participation){
  const byShare=key=>[...participation.perOffice]
   .sort((a,b)=>b[key]/b.n-a[key]/a.n||b[key]-a[key]||a.profile.id.localeCompare(b.profile.id))
   .map(x=>x.profile);
  rows.push({id:'region-participation-continuing',order:42,title:'참여가 이어지는 지역',
   description:'2023~2026년 공개 확인된 참여 기록에서 2개 연도 이상 기록이 있는 학교의 비중이 높은 교육지원청부터 모았어요. 전국 비중은 '+pct(participation.continuingTotal/participation.total*100)+'%이고, 분모는 각 교육지원청의 현재 공개 학교명부 학교 수예요(관할 10개교 이상만 비교). 고유 응답자 수가 아니며, 자발적 참여 기록이라 지역의 좋고 나쁨이나 전보 선호를 뜻하지 않아요.',
   entries:byShare('continuing')});
  rows.push({id:'region-sprout',order:44,title:'새싹 학교가 많은 지역',
   description:'공개 확인된 참여 기록이 아직 없는 새싹 학교의 비중이 높은 교육지원청부터 모았어요. 전국 비중은 '+pct(participation.sproutTotal/participation.total*100)+'%이고, 분모는 각 교육지원청의 현재 공개 학교명부 학교 수예요(관할 10개교 이상만 비교). 우리 학교의 이야기를 시작할 곳을 찾는 안내이며, 기록이 없다는 것이 지역의 좋고 나쁨이나 전보 선호를 뜻하지 않아요.',
   entries:byShare('sprout')});
 }
 if(sizeMix)rows.push({id:'region-size-mix',order:47,title:'학교 규모가 다른 지역',
  description:'2026년 학교알리미 공시 기준 학교당 평균 학생 수가 전국 학교평균('+Math.round(sizeMix.mean).toLocaleString('ko-KR')+'명)과 차이가 큰 교육지원청부터 모았어요. '+eligibility+' 규모는 학교의 좋고 나쁨이나 전보 선호를 뜻하지 않아요.',
  entries:sizeMix.entries});
 if(ratioEntries.length>=4)rows.push({id:'region-student-teacher-ratio',order:48,title:'학생·교원 비율로 보는 지역',
  description:useMedian
   ?'2026년 학교알리미 공시 기준 학교별 학생 수÷교원 수 비율의 중앙값이 전국 학교 중앙값('+pct(nationalMedian)+'명)과 차이가 큰 교육지원청부터 모았어요. 분모는 각 학교의 교원 수이고, 학교마다 같은 비중으로 반영한 중앙값이라 전체 학생·교원을 합산한 비율이나 학급당 학생 수가 아니에요. '+eligibility+' 비율은 학교의 좋고 나쁨이나 전보 선호를 뜻하지 않아요.'
   :'2026년 학교알리미 공시 기준 학교당 평균 학생 수를 학교당 평균 교원 수로 나눈 값이 전국 학교평균 기준('+pct(ratioMean)+'명)과 차이가 큰 교육지원청부터 모았어요. 분모는 교원 수이며, 학급당 학생 수나 학교별 비율의 중앙값이 아니에요. '+eligibility+' 비율은 학교의 좋고 나쁨이나 전보 선호를 뜻하지 않아요.',
  entries:ratioEntries});
 // v2.02.28: 교원 구성 주제 — 교육지원청 남교사 비율 높은/낮은 순, 2급 정교사 비율 높은/낮은 순.
 // 유효 학교 10개교 이상·관할 학교의 80% 이상 자료가 있는 교육지원청만 비교한다(없음은 0·낮음으로 치지 않음).
 const officeByRatio=(key,direction)=>{
  const eligibleOffices=offices.filter(r=>{const f=r.facts?.[key];
   return valid(f?.value,100)&&Number.isInteger(f.n)&&f.n>=10&&Number.isInteger(r.count)&&r.count>0&&f.n/r.count>=.8;});
  if(eligibleOffices.length<4)return [];
  return [...eligibleOffices].sort((a,b)=>direction*(b.facts[key].value-a.facts[key].value)||a.id.localeCompare(b.id));
 };
 const officeComposition=[
  ['region-male-high',43,'남자 선생님이 많은 지원청','2026년 학교알리미 공시 기준 교육지원청별 평균 남교사 비율이 높은 순서예요. '+eligibility+' 교원 구성을 확인하는 자료일 뿐 지역의 좋고 나쁨을 뜻하지 않아요.','male_teacher_ratio',1],
  ['region-male-low',45,'여자 선생님이 많은 지원청','2026년 학교알리미 공시 기준 교육지원청별 평균 남교사 비율이 낮은 순서(여교사 비율이 높은 쪽)예요. '+eligibility+' 교원 구성을 확인하는 자료일 뿐 지역의 좋고 나쁨을 뜻하지 않아요.','male_teacher_ratio',-1],
  ['region-second-high',49,'신규·저연차 선생님이 많은 지원청','2026년 학교알리미 공시 기준 교육지원청별 평균 2급 정교사 비율이 높은 순서예요(자격 구성 기준). '+eligibility+' 기피학교 분류가 아니며 실제 경력이나 전보 선호를 측정한 값이 아니에요.','second_grade_teacher_ratio',1],
  ['region-second-low',51,'고경력 선생님이 많은 지원청','2026년 학교알리미 공시 기준 교육지원청별 평균 2급 정교사 비율이 낮은 순서예요(1정 교사 비율이 상대적으로 높은 쪽 · 자격 구성 기준). '+eligibility+' 기피학교 분류가 아니며 실제 경력이나 전보 선호를 측정한 값이 아니에요.','second_grade_teacher_ratio',-1]
 ];
 for(const [id,order,title,description,key,direction] of officeComposition){
  const entries=officeByRatio(key,direction);
  if(entries.length>=4)rows.push({id,order,title,description,entries});
 }
 if(teacherMix){
  // v2.02.30d(석담님 지시): 「교원 구성이 다른 지역」 — 무엇이 어떻게 다른지 숫자로 바로 읽히게 적는다.
  const mixRef=Math.round(teacherMix.mean*10)/10;
  const mixDiffs=teacherMix.entries.map(r=>(r.facts?.['second_grade_teacher_ratio']?.value??mixRef)-teacherMix.mean);
  const mixLo=Math.round(Math.min(0,...mixDiffs)*10)/10,mixHi=Math.round(Math.max(0,...mixDiffs)*10)/10;
  const mixRange=(mixHi>0?'높은 곳은 전국 평균보다 최대 +'+pct(mixHi)+'%p(2급 정교사 비중이 큰 곳 = 신규·저연차 선생님이 많은 쪽)':'')
   +(mixHi>0&&mixLo<0?' · ':'')+(mixLo<0?'낮은 곳은 최대 '+pct(mixLo)+'%p(1정 교사 비중이 큰 곳 = 경력 선생님이 많은 쪽)':'');
  rows.push({id:'region-teacher-mix',order:57,title:'교원 구성이 다른 지역',
   description:'2026년 학교알리미 공시의 교육지원청별 「학교별 비율 평균 2급 정교사 비율」이 전국 학교평균('+pct(mixRef)+'%)과 차이가 큰 곳부터 모았어요. '
    +(mixRange?'무엇이 다른지: '+mixRange+'. ':'')
    +'2급 정교사 비율은 2급 자격 교사 수 ÷ 초등 정교사 수예요. 각 학교의 초등 정교사 중 2급 정교사인 비율을 구하고, 학교마다 같은 비중으로 평균했어요. 학교평균이라 초등 정교사를 합산한 비율과는 달라요. '+eligibility+' 기피학교 분류가 아니며, 경력이나 전보 선호를 측정한 값이 아니에요.',
   entries:teacherMix.entries});
 }
 if(mixEntries.length>=4)rows.push({id:'region-establishment-mix',order:62,title:'설립유형이 섞인 지역',
  description:'공개 학교명부에서 공립과 사립·국립 학교가 함께 있는 교육지원청을 사립·국립 비중이 높은 순서로 모았어요. 분모는 설립구분이 확인된 학교 수이고(관할 10개교 이상만 비교), 전국 구성은 공립 '+establishment.공립.toLocaleString('ko-KR')+'개교·사립 '+establishment.사립.toLocaleString('ko-KR')+'개교·국립 '+establishment.국립.toLocaleString('ko-KR')+'개교예요. 설립유형은 학교의 좋고 나쁨이나 전보 선호를 뜻하지 않으며, 설립구분이 확인되지 않은 학교는 제외했어요.',
  entries:mixEntries.map(x=>x.profile)});
 if(prettyShown.length>=4&&prettyTotal>0)rows.push({id:'region-pretty-name',order:76,title:'이름이 예쁜 학교가 모인 지역',
  description:'무지개·윤슬·다솜·라온처럼 순우리말과 자연 어휘가 들어간 교명이 '+(prettyClustered.length>=4?'2개교 이상 있는':'있는')+' 교육지원청을 많은 순서로 모았어요. 국내 공개 학교명부에서 이름만 보고 고른 학교는 '+prettyTotal.toLocaleString('ko-KR')+'개교이고, 그중 '+prettyTopProvince[0]+'에 '+prettyTopProvince[1].toLocaleString('ko-KR')+'개교가 있어요. 분모는 각 교육지원청의 관할 학교 수이고(관할 10개교 이상만 비교), 이름 기준이라 학교의 좋고 나쁨이나 전보 선호와는 관계없어요.',
  entries:prettyShown.map(x=>x.profile)});
 // v2.02.28 · 2026 조사 Q37(교직원 스포츠활동 종목) 배구 공개 집계 주제 — 「배구하는 지원청」
 // / 「배구 안 하는 지원청」. 원천은 public.beagu_region_2026_volleyball_v1 (Lv.0 공개
 // 집계, 전국·시도·교육지원청, 개별 학교 없음). 이 파일은 교육지원청 프로필 카드만 쓴다
 // (개별 학교 실명 없음, 개인정보 없음). Q37 응답 학교 10개교 이상인 지원청만 비교하고,
 // 없음은 0·낮음으로 치지 않는다. 순위는 응답 사실의 설명이며 학교·지역의 우열이나 전보
 // 선호가 아니다. 두 행은 방문·새로고침마다 다른 주제 행들 사이 무작위 자리로 섞인다
 // (visitRotate — descriptors의 mixVisitTopics).
 const canonicalOfficeName=o=>['창원교육지원청(마산센터)','창원교육지원청(진해센터)'].includes(o)?'창원교육지원청':o;
 const vb=Array.isArray(args.volleyball)?args.volleyball:[];
 const officeByKey=new Map();
 for(const p of profiles.values())if(p?.kind==='office'&&p.office)officeByKey.set(p.region+'|'+canonicalOfficeName(p.office),p);
 const vbRows=new Map();let vbNational=null;
 for(const row of vb){
  if(!row||typeof row!=='object')continue;
  const nA=row.n_answered,nV=row.n_volley;
  if(!Number.isInteger(nA)||nA<10||!Number.isInteger(nV)||nV<0||nV>nA)continue;
  const share=Math.round(nV/nA*1000)/10;
  if(!(share>=0&&share<=100))continue;
  if(row.scope==='national'){if(!vbNational)vbNational={nA,nV,share};continue;}
  if(row.scope!=='office')continue;
  if(typeof row.sido!=='string'||!SCHOOL_PROVINCES.includes(row.sido)||typeof row.office!=='string'||!row.office)continue;
  const profile=officeByKey.get(row.sido+'|'+canonicalOfficeName(row.office));
  if(!profile||vbRows.has(profile.id))continue;
  vbRows.set(profile.id,{profile,nA,nV,share});
 }
 if(vbRows.size>=4){
  const vbList=[...vbRows.values()];
  const yes=[...vbList].sort((a,b)=>b.share-a.share||b.nV-a.nV||a.profile.id.localeCompare(b.profile.id));
  const no=[...vbList].sort((a,b)=>a.share-b.share||b.nA-a.nA||a.profile.id.localeCompare(b.profile.id));
  const nat=vbNational?' 전국 Q37 응답 학교 '+vbNational.nA.toLocaleString('ko-KR')+'개교 중 배구를 선택한 학교는 '+vbNational.nV.toLocaleString('ko-KR')+'개교('+vbNational.share.toLocaleString('ko-KR')+'%)예요.':'';
  const basis=' 관할 10개교 이상이 응답한 교육지원청만 비교했어요. 응답 비중이며 학교의 좋고 나쁨이나 전보 선호를 뜻하지 않아요.';
  rows.push({id:'region-volleyball-yes',order:53,visitRotate:true,title:'배구하는 지원청',
   description:'2026 조사 Q37(학교에서 운영한 교직원 스포츠활동 종목)에 응답한 학교 중 배구를 선택한 학교의 비중이 높은 교육지원청부터 모았어요.'+nat+basis,
   entries:yes.map(x=>x.profile)});
  rows.push({id:'region-volleyball-no',order:55,visitRotate:true,title:'배구 안 하는 지원청',
   description:'2026 조사 Q37에 응답한 학교 중 배구를 선택하지 않은 학교(다른 종목만 골랐거나 ‘운영하지 않는다’·‘잘 모르겠다’를 고른 학교)의 비중이 높은 교육지원청, 즉 배구 선택 비중이 낮은 지원청부터 모았어요.'+nat+basis,
   entries:no.map(x=>x.profile)});
 }
 return rows.sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));
}
function topicSources(mode){return mode==='all'?['school','region']:mode==='school'||mode==='region'?[mode]:[];}
// v2.02.08 · 승진가산점 카드를 주제 피드에 섞는다. 지정 학교(2026 법정 지정
// 도서·벽지·접적 323교)를 일반 학교 주제 행의 3장마다 한 장씩, 첫 32장
// 안에서만 사이에 끼워 넣는다. 삽입한 행은 promotionDesignation을 달고
// 카드에 '승진가산점' 표시가 붙는다. 주제 행의 원래 순서·설명은 그대로이고
// 승진가산점 전용 주제 행(school-promotion-points)은 따로 그대로 둔다.
const PROMOTION_WINDOW=32;
// v2.02.33d(#124): 지표 순위 행에서는 승진가산점 학교를 섞지 않고, 카드의 승진가산점 꼬리표도 달지 않는다.
// 「신규·저연차 선생님이 많은 학교」(2급 정교사 비율 순)에 벽지지역 지정 학교·꼬리표가 어울리지 않는다는 지적.
const PROMOTION_RANKED_SKIP=new Set(['school-beagu-high','school-beagu-low','school-male-high','school-male-low','school-second-high','school-second-low','school-likes']);
function mixHash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
const PROMOTION_VISIT_SALT=Math.random().toString(36).slice(2);
function mixPromotion(entries,rows,options){const topicId=options?.topicId||'',seed=String(options?.seed||'')+'|visit:'+PROMOTION_VISIT_SALT;
 const level=Number(options?.level||0),extMap=level>=2&&options?.promotionExtended&&typeof options.promotionExtended==='object'?options.promotionExtended:null;
 // v2.02.45: 승진가산점(법정 지정·확정 추가 자료)은 Lv.2 이상에게만 섞는다.
 if(level<2)return entries;
 const extendedOf=id=>extMap&&Object.prototype.hasOwnProperty.call(extMap,id)&&Array.isArray(extMap[id]?.badges)&&extMap[id].badges.length?extMap[id].badges:null;
 if(!Array.isArray(entries)||!Array.isArray(rows))return entries;
 // v2.02.33d(#124): 지표 순위 행에는 승진가산점 학교를 섞지 않는다.
 // 「신규·저연차 선생님이 많은 학교」(2급 정교사 비율 순)에 벽지지역 지정 학교가 끼어들어
 // 순위 기준과 주제가 어긋난다는 지적 — 배구지수·남교사·2급 정교사·좋아요 순위 행도 같이 뺀다.
 // 승진가산점 학교는 전용 주제 행(school-promotion-points · school-promotion-extended · school-promotion-research · school-promotion-practicum)에 그대로 있다.
 if(topicId==='school-promotion-points'||topicId==='school-promotion-extended'||topicId==='school-promotion-research'||topicId==='school-promotion-practicum'||/^school-transfer-tier/.test(topicId)||PROMOTION_RANKED_SKIP.has(topicId)||/^honor-/.test(topicId)||entries.length<8)return entries;
 const window=Math.min(entries.length,PROMOTION_WINDOW);
 const head=entries.slice(0,window),headIds=new Set(head.map(r=>r?.id));
 // 이 주제의 순서에서 눈에 보이는 앞 32장 밖에 있는 지정 학교를 우선 쓰고,
 // 없으면 공개 학교명부(rows)의 지정 학교로 채운다. 지정 학교는 같은 행에
 // 두 번 나오지 않는다. (Lv.1 이상은 확정 추가 자료 학교도 섞는다)
 const pool=[],taken=new Set();
 const add=r=>{if(r&&!headIds.has(r.id)&&!taken.has(r.id)&&(Object.prototype.hasOwnProperty.call(PROMOTION_DESIGNATION_2026,r.id)||extendedOf(r.id))){taken.add(r.id);pool.push(r);}};
 for(const r of entries.slice(window))add(r);
 for(const r of rows)add(r);
 if(!pool.length)return entries;
 const ordered=pool.sort((a,b)=>mixHash(seed+'|promotion|'+topicId+'|'+a.id)-mixHash(seed+'|promotion|'+topicId+'|'+b.id)||a.id.localeCompare(b.id));
 const maxInsert=Math.max(1,Math.floor(window/4));
 const out=[],inserted=new Set();let next=0;
 for(let i=0;i<head.length;i++){
  out.push(head[i]);
  const placed=i+1;
  if(placed%3===0&&next<ordered.length&&inserted.size<maxInsert){
   const row=ordered[next++];inserted.add(row.id);
   const ext=extendedOf(row.id);
   out.push({...row,promotionDesignation:PROMOTION_DESIGNATION_2026[row.id],...(ext?{promotionExtended:ext}:{}),mixedPromotion:true,reason:'승진가산점이 있는 학교'});
  }
 }
 for(let i=window;i<entries.length;i++)if(!inserted.has(entries[i].id))out.push(entries[i]);
 return out;
}
// v2.02.28: visitRotate 주제 행(「배구하는 지원청」 두 행)을 방문·새로고침마다 다른 주제
// 행들 사이의 무작위 자리로 섞는다. salt는 페이지 로드마다 한 번 정해지므로 같은 방문
// 안에서는 자리가 고정되고, 새로고침·새 방문에서 자리가 바뀐다.
const TOPIC_VISIT_SALT=Math.random().toString(36).slice(2);
function mixVisitTopics(list,salt=TOPIC_VISIT_SALT){
 if(!Array.isArray(list))return list;
 const rotating=list.filter(d=>d?.visitRotate),fixed=list.filter(d=>!d?.visitRotate);
 if(!rotating.length||!fixed.length)return list;
 const out=[...fixed];
 for(const d of rotating){
  const slot=mixHash(String(salt)+'|'+d.id+'|'+out.length)%(out.length+1);
  out.splice(slot,0,d);
 }
 return out;
}
const planners={schoolTopics,regionTopics,topicSources,likedStorageKey:LIKED_KEY,storedLikedIds,mixPromotion,mixVisitTopics,visitSalt:()=>TOPIC_VISIT_SALT,promotionDesignation:PROMOTION_DESIGNATION_2026};
if(typeof module==='object'&&module.exports)module.exports=planners;
if(!root?.document||!root.matchMedia||!root.BeaguPersonalFeedCore)return;
const doc=root.document,html=doc.documentElement,grid=doc.getElementById('beaguUnifiedCards'),host=doc.getElementById('beaguUnifiedDiscovery'),input=doc.getElementById('homeSchoolSearch');
if(!grid||!host||!input||!doc.body.classList.contains('beagu-minimal-home'))return;
const mobile=root.BeaguMobileLayout||root.matchMedia('(max-width:768px)'),providers=new Map(),items=new Map();
// v2.02.30c: keep 재발행된 출처(provider)는 이미 그린 행을 버리지 않고 그대로 이어 쓴다.
const keepProviders=new WeakSet();
const initial=[['school-size','school',10,'학교 규모 둘러보기'],['school-culture','school',20,'배구지수로 살펴볼 학교'],['region-interest','region',30,'눈여겨볼 지역'],['region-similar','region',40,'닮은 지역 둘러보기']];
const element=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
// v2.02.02 · 「볼리에게 물어보기」 주제 행: 모바일 인라인과 같은 질문 8개를
// 다른 피드 주제처럼 횡 스크롤 카드(beagu-editorial-card)로 보여 준다.
// 질문 목록은 beagu-mixed-home-feed-v1.js(BOLLY_QUESTIONS)가 소유한다.
const BOLLY_SOURCE='bolly',BOLLY_TOPIC_ID='bolly-questions';
const bollyQuestions=()=>{const list=root.BeaguMixedHomeFeed?.BOLLY_QUESTIONS;return Array.isArray(list)?list:[];};
const bollyCard=(q)=>{const article=element('article','beagu-editorial-card');article.dataset.bollyQuestion=q.id;
 article.append(element('p','beagu-editorial-kind','배구지수 · '+q.kind),element('h3','beagu-editorial-title',q.title),element('p','beagu-editorial-body',q.body));
 const link=element('a','beagu-editorial-link',q.cta);link.href=q.href;article.append(link);return article;};
const bollyProvider={
 topics:[{id:BOLLY_TOPIC_ID,order:32,title:'볼리에게 물어보기',description:'궁금한 질문을 누르면 볼리 대화창에서 질문이 자동으로 전송돼요.',total:0,link:{label:'볼리 열기 →',href:'school-qa.html'}}],
 draw(id,count,target){
  const list=bollyQuestions();if(id!==BOLLY_TOPIC_ID||!list.length)return {added:0,remaining:0};
  const take=Math.max(1,Math.min(12,Math.floor(count)||4)),start=target.childElementCount,end=Math.min(list.length,start+take);
  for(let i=start;i<end;i++)target.append(bollyCard(list[i]));
  return {added:end-start,remaining:Math.max(0,list.length-target.childElementCount)};
 }
};
const tail=element('div','home-topics-tail'),more=element('button','home-topics-more','다음 주제 더 보기'),sentinel=element('div','home-topics-sentinel'),end=element('p','home-topics-end');
more.type='button';more.dataset.topicLoadMore='';sentinel.dataset.topicSentinel='';sentinel.setAttribute('aria-hidden','true');tail.append(more,end,sentinel);
let active=false,activeMode='',limit=4,observer=null,rendering=false,renderAgain=false;
function desiredMode(){const mode=html.dataset.unifiedMode;return !mobile.matches&&html.dataset.feedReadiness==='ready'&&html.dataset.unifiedReady==='1'&&topicSources(mode).length&&html.dataset.unifiedQuery!=='1'&&!input.value.trim()&&!doc.hidden?mode:'';}
function activeSources(){return activeMode==='all'?[...topicSources(activeMode),BOLLY_SOURCE]:topicSources(activeMode);}
function sourceDescriptors(source){
 if(source===BOLLY_SOURCE){const n=bollyQuestions().length;return n?[{...bollyProvider.topics[0],source,provider:bollyProvider,total:n}]:[];}
 const p=providers.get(source);return p?p.topics.map(t=>({...t,source,provider:p})):initial.filter(t=>t[1]===source).map(([id,,order,title])=>({id,source,order,title,description:'추천을 준비하고 있어요…',total:0,provider:null}));
}
function descriptors(){return mixVisitTopics(activeSources().flatMap(sourceDescriptors).sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id)));}
function belongs(item){return active&&activeSources().includes(item.source)&&item.section.isConnected&&items.get(item.id)===item&&item.provider===(item.source===BOLLY_SOURCE?bollyProvider:providers.get(item.source));}
function controls(item){
 const maximum=Math.max(0,item.track.scrollWidth-item.track.clientWidth),left=item.track.scrollLeft;
 // Edge fade follows scrollability; the right fade also stays while
 // unloaded cards remain, even at the end of the loaded rail.
 const canLeft=left>2?'1':'0',canRight=left<maximum-2||item.remaining>0?'1':'0';
 if(item.track.dataset.canScrollLeft!==canLeft)item.track.dataset.canScrollLeft=canLeft;
 if(item.track.dataset.canScrollRight!==canRight)item.track.dataset.canScrollRight=canRight;
 if(!item.provider){item.prev.disabled=item.next.disabled=true;return;}
 const prevOff=left<=2,nextOff=item.busy||item.remaining===0&&left>=maximum-2;
 if(prevOff&&doc.activeElement===item.prev)(nextOff?item.track:item.next).focus({preventScroll:true});
 if(nextOff&&doc.activeElement===item.next)(prevOff?item.track:item.prev).focus({preventScroll:true});
 item.prev.disabled=prevOff;item.next.disabled=nextOff;
 // v2.02.08: no permanent small print under the rail (status line removed).
 if(item.status.textContent)item.status.textContent='';
}
function load(item,count=4){
 if(!belongs(item)||!item.provider)return;
 if(item.remaining===0){controls(item);return;}
 const result=item.provider.draw(item.id,count,item.track)||{};
 item.busy=result.busy===true;item.pending=item.busy?count:0;
 if(Number.isInteger(result.remaining)&&result.remaining>=0)item.remaining=result.remaining;
 controls(item);
 // Re-measure once the newly drawn cards have been laid out.
 root.requestAnimationFrame(()=>{if(belongs(item))controls(item);});
}
function move(item,direction){
 if(!belongs(item))return;
 const amount=item.track.clientWidth+12;
 if(direction>0&&item.track.scrollWidth-item.track.clientWidth-item.track.scrollLeft<=amount+2)load(item,4);
 const behavior=root.matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth';
 item.track.scrollBy({left:direction*amount,behavior});
 controls(item);
}
function makeRow(d){
 const section=element('section','home-topic-row'),header=element('header','home-topic-header'),copy=element('div','home-topic-copy'),title=element('h2','home-topic-title',d.title),nav=element('div','home-topic-navigation'),prev=element('button','home-topic-arrow','‹'),next=element('button','home-topic-arrow','›'),track=element('div','home-topic-track'),status=element('p','home-topic-status');
 section.dataset.rowTopic=d.id;section.dataset.topicSource=d.source;
 title.id='home-topic-title-'+d.id;section.setAttribute('aria-labelledby',title.id);
 prev.type=next.type='button';prev.dataset.topicPrev='';next.dataset.topicNext='';prev.setAttribute('aria-label',d.title+' 이전 카드');next.setAttribute('aria-label',d.title+' 다음 카드');
 track.dataset.topicViewport='';track.tabIndex=0;track.setAttribute('role','group');track.setAttribute('aria-label',d.title+' 카드 가로 목록');
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 // v2.02.08: the topic description (and its link) is a hover/focus/tap popover,
 // not permanent small print under the title.
 const info=element('div','home-topic-info');info.id='home-topic-info-'+d.id;
 info.append(element('p','home-topic-description',d.description));
 if(d.link&&typeof d.link.href==='string'&&/^[a-z0-9-]+\.html(?:\?[^\s"'<>]*)?$/i.test(d.link.href)){const action=element('a','home-topic-link',d.link.label||'더 알아보기');action.href=d.link.href;info.append(action);}
 const infoToggle=element('button','home-topic-info-toggle');
 infoToggle.type='button';infoToggle.dataset.topicInfoToggle='';infoToggle.setAttribute('aria-expanded','false');infoToggle.setAttribute('aria-controls',info.id);infoToggle.setAttribute('aria-label',d.title+' 설명 보기');
 const glyph=element('span','home-topic-info-toggle-glyph','i');glyph.setAttribute('aria-hidden','true');infoToggle.append(glyph);
 copy.append(title,info);
 nav.append(infoToggle,prev,next);header.append(copy,nav);section.append(header,track,status);
 infoToggle.addEventListener('click',()=>{const open=section.dataset.infoOpen==='1';closeInfo();if(!open){section.dataset.infoOpen='1';infoToggle.setAttribute('aria-expanded','true');}});
 const item={id:d.id,source:d.source,provider:d.provider,section,track,prev,next,status,remaining:d.total,busy:false,pending:0,scrollFrame:0};
 prev.addEventListener('click',()=>move(item,-1));next.addEventListener('click',()=>move(item,1));
 track.addEventListener('scroll',()=>{
  // Coalesce scroll bursts into one controls()/load check per frame.
  if(item.scrollFrame)return;
  item.scrollFrame=root.requestAnimationFrame(()=>{
   item.scrollFrame=0;
   if(!belongs(item))return;
   if(!item.busy&&track.scrollWidth>track.clientWidth+2&&track.scrollWidth-track.clientWidth-track.scrollLeft<=track.clientWidth/2)load(item,4);
   controls(item);
  });
 },{passive:true});
 track.addEventListener('keydown',e=>{
  if(e.target!==track||!['ArrowLeft','ArrowRight','PageUp','PageDown','Home','End'].includes(e.key))return;
  e.preventDefault();
  if(e.key==='Home'||e.key==='End'){
   const behavior=root.matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth';
   track.scrollTo({left:e.key==='Home'?0:track.scrollWidth,behavior});
   controls(item);
   return;
  }
  move(item,['ArrowLeft','PageUp'].includes(e.key)?-1:1);
 });
 if(!d.provider){status.textContent='';track.hidden=true;prev.disabled=next.disabled=true;}
 return item;
}
function render(){
 if(!active)return;if(rendering){renderAgain=true;return;}rendering=true;
 try{
  const all=descriptors(),wanted=all.slice(0,limit),ids=new Set(wanted.map(d=>d.id));
  for(const [id,item]of items)if(!ids.has(id)){item.section.remove();items.delete(id);}
  for(const d of wanted){let item=items.get(d.id);if(item&&item.provider!==d.provider){
   // v2.02.30c: 늦게 도착한 데이터(명예·좋아요 순위 등)로 같은 출처를 다시 발행할 때는 이미 그린 행과
   // 카드를 그대로 두고 출처만 바꾼다 — 행이 비었다 다시 그려지는 깜빡임 방지(다음 카드는 draw 가 seen 으로 건너뛴다).
   if(item.source===d.source&&d.provider&&keepProviders.has(d.provider)&&item.provider){item.provider=d.provider;if(Number.isFinite(d.total))item.remaining=d.total;item.busy=false;item.pending=0;}
   else{item.section.remove();items.delete(d.id);item=null;}
  }
  if(!item){item=makeRow(d);items.set(d.id,item);grid.append(item.section);if(d.provider)load(item,8);}
  }
  // DOM order is also the reading/focus order; existing sections retain nodes.
  let previous=null;for(const d of wanted){const item=items.get(d.id);if(!item){renderAgain=true;continue;}const section=item.section;if(previous){if(previous.nextElementSibling!==section)previous.after(section);}else if(grid.firstElementChild!==section)grid.prepend(section);previous=section;}
  grid.append(tail);
  more.hidden=limit>=all.length;if(end.textContent)end.textContent='';
  sentinel.hidden=more.hidden;observer?.unobserve(sentinel);if(!more.hidden)observer?.observe(sentinel);
 }finally{rendering=false;if(renderAgain){renderAgain=false;render();}}
}
function publish(source,provider,keep){
 if(!active||!topicSources(activeMode).includes(source)||!provider||!Array.isArray(provider.topics)||typeof provider.draw!=='function')return;
 if(!provider.topics.every(t=>typeof t.id==='string'&&/^[a-z0-9-]+$/.test(t.id)&&typeof t.title==='string'&&Number.isFinite(t.order)&&Number.isInteger(t.total)&&t.total>=0))return;
 providers.set(source,provider);if(keep===true)keepProviders.add(provider);render();
}
function invalidate(source){
 providers.delete(source);
 for(const [id,item]of items)if(item.source===source){item.section.remove();items.delete(id);}
 if(active)render();
}
function fail(source,message,retry){
 if(!active||!topicSources(activeMode).includes(source))return;invalidate(source);
 for(const item of items.values())if(item.source===source){
  item.section.querySelector('.home-topic-description').textContent=message;
  if(typeof retry==='function'){const button=element('button','home-topic-retry','다시 불러오기');button.type='button';button.addEventListener('click',retry,{once:true});item.section.append(button);}
 }
}
function update(){
 const nextMode=desiredMode();if(nextMode===activeMode)return;
 // A source switch starts a fresh generation of rows and bounded page pools,
 // even when both the old and new modes use desktop shelves.
 activeMode=nextMode;active=!!activeMode;limit=4;observer?.disconnect();
 for(const item of items.values())item.section.remove();items.clear();providers.clear();tail.remove();
 if(active){html.dataset.homeTopicRows='1';host.dataset.homeTopicRows='1';}
 else{delete html.dataset.homeTopicRows;delete host.dataset.homeTopicRows;}
 root.dispatchEvent(new CustomEvent('beagu:home-topic-mode',{detail:{active,mode:activeMode}}));
 if(active)render();
}
root.BeaguHomeTopicRows=Object.freeze({isActive:source=>active&&(!source||topicSources(activeMode).includes(source)),publish,invalidate,fail,schoolTopics:args=>schoolTopics(args,root.BeaguPersonalFeedCore),regionTopics:(args,similar)=>regionTopics(args,root.BeaguPersonalFeedCore,similar),mixPromotion,mixVisitTopics,promotionDesignation:PROMOTION_DESIGNATION_2026,promotionRankedSkip:PROMOTION_RANKED_SKIP});
function closeInfo(){for(const row of grid.querySelectorAll('.home-topic-row[data-info-open="1"]')){row.dataset.infoOpen='0';const t=row.querySelector('[data-topic-info-toggle]');if(t)t.setAttribute('aria-expanded','false');}}
doc.addEventListener('pointerdown',e=>{if(!e.target?.closest?.('.home-topic-row[data-info-open="1"]'))closeInfo();});
doc.addEventListener('keydown',e=>{if(e.key!=='Escape')return;closeInfo();const a=doc.activeElement;if(a?.matches?.('[data-topic-info-toggle]'))a.blur();});
function expand(){if(!active)return;limit+=2;render();}
more.addEventListener('click',expand);
if(typeof root.IntersectionObserver==='function')observer=new root.IntersectionObserver(entries=>{if(entries.some(e=>e.target===sentinel&&e.isIntersecting)&&!more.hidden)expand();},{rootMargin:'240px'});
root.addEventListener('beagu:unified-state',update);input.addEventListener('input',update);
// Persist confirmed heart changes on this device only, then refresh the
// desktop shelves once so the heart-similar row can appear or update.
let heartTimer=0;
function syncLiked(id,liked){
 try{const set=new Set(storedLikedIds());
  if(liked)set.add(id);else set.delete(id);
  root.localStorage.setItem(LIKED_KEY,JSON.stringify([...set].slice(-200)));
 }catch{}
}
for(const id of root.BeaguSchoolLikes?.mineIds||[])syncLiked(id,true);
function refreshSoon(){
 if(!active)return;
 clearTimeout(heartTimer);
 heartTimer=setTimeout(()=>root.dispatchEvent(new Event('beagu:personal-feed-history')),800);
}
root.addEventListener('beagu:school-heart',e=>{
 const id=e.detail?.id,liked=e.detail?.liked;
 if(!/^[A-Z0-9]{7}$/.test(id||'')||typeof liked!=='boolean')return;
 syncLiked(id,liked);
 refreshSoon();
});
// Subscription list loaded/changed/reset: recompute anchors from
// BeaguSchoolSubscription.ids(); the ids in the event are not stored here.
let lastSubscriptionSig='';
root.addEventListener('beagu:school-subscription',e=>{const sig=(e.detail?.ids||[]).join(',');if(sig===lastSubscriptionSig)return;lastSubscriptionSig=sig;refreshSoon();});
if(mobile.addEventListener)mobile.addEventListener('change',update);else mobile.addListener?.(update);
root.addEventListener('beagu:home-topic-capacity',()=>{for(const item of items.values())if(item.pending&&belongs(item))load(item,item.pending);});
root.addEventListener('resize',()=>{if(active)for(const item of items.values())controls(item);});
doc.addEventListener('visibilitychange',update);root.addEventListener('pageshow',update);
root.addEventListener('pagehide',()=>{for(const source of ['school','region'])invalidate(source);});
update();
})(typeof window!=='undefined'?window:null);
