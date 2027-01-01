/* DEV-0628: region-only model; reuse the shared personal discovery core. */
(function(root){
'use strict';
const C=root?.BeaguPersonalFeedCore||(typeof module==='object'&&module.exports?require('./personal-discovery-v1.js'):null);
if(!C)return;
const NATIONAL='national',SCOPES=['office','province','national'];
const NATIONAL_NAME='대한민국',NATIONAL_ALIASES=['전국','전국평균','대한민국','대한민국평균'];
const provinces=new Set('서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' '));
const finite=(v,max=100)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
const canonicalOffice=o=>['창원교육지원청(마산센터)','창원교육지원청(진해센터)'].includes(o)?'창원교육지원청':o;
const group=r=>r.id===NATIONAL?'national':r.office?'office':'province';
const prefixes={서울:'서울특별시',부산:'부산광역시',대구:'대구광역시',인천:'인천광역시',광주:'전남광주통합특별시광주',대전:'대전광역시',울산:'울산광역시',경기:'경기도',강원:'강원특별자치도',충북:'충청북도',충남:'충청남도',전북:'전북특별자치도',전남:'전남광주통합특별시',경북:'경상북도'};
function shortOffice(r){let s=r.office||'';const prefix=prefixes[r.region];if(prefix&&s.startsWith(prefix))s=s.slice(prefix.length);return s.replace(/교육지원청$/,'');}
function name(r){return r.id===NATIONAL?NATIONAL_NAME:r.office?r.region+' · '+shortOffice(r):r.region+' 전체';}
function navigable(r){return !!r&&(r.id===NATIONAL||provinces.has(r.region)&&(!r.office||r.office.endsWith('교육지원청')));}
function ranks(profiles,field='mean'){
 const eligible=profiles.filter(r=>group(r)!=='national'&&finite(r[field]));
 const score=r=>Math.round(r[field]*10);
 const rank=(r,pool)=>({place:1+pool.filter(x=>score(x)>score(r)).length,total:pool.length});
 const result=new Map();
 for(const r of eligible){const peers=eligible.filter(x=>group(x)===group(r)),local=group(r)==='office'?peers.filter(x=>x.region===r.region):[];result.set(r.id,{national:rank(r,peers),local:local.length?rank(r,local):null});}
 return result;
}
// Public participation presence only: use the current domestic directory's unique
// school codes, never score availability or protected membership as a proxy.
function cumulativeCoverage(directory,participation){
 if(!(directory instanceof Map)||!directory.size||typeof participation!=='function')return null;
 const counts=new Map();
 for(const [id,school] of directory){
  if(!C.ID.test(id)||id!==school.id||!provinces.has(school.region))return null;
  const p=participation(id);
  if(!p||p.complete!==true||!Array.isArray(p.years)||new Set(p.years).size!==p.years.length||p.count!==p.years.length||p.years.some(y=>!Number.isInteger(y)||y<2023||y>2026))return null;
  const keys=[NATIONAL,C.regionKey(school.region),school.office?C.regionKey(school.region,canonicalOffice(school.office)):null].filter(Boolean);
  for(const key of new Set(keys)){
   const row=counts.get(key)||{total:0,participating:0};row.total++;if(p.years.length)row.participating++;counts.set(key,row);
  }
 }
 return new Map([...counts].map(([id,v])=>[id,{...v,rate:v.participating/v.total*100}]));
}
function model(args){
 const roster=args.roster||root?.BeaguOfficeRoster;
 const directory=new Map([...args.directory].filter(([,s])=>provinces.has(s.region)).map(([id,s])=>{
  if(!roster)return [id,{...s,office:canonicalOffice(s.office)}];
  const org=roster.lookup(s.region,s.office);
  return [id,{...s,office:org?.office||'',officeCode:org?.officeCode||null}];
 }));
 const basics=args.basics||new Map(),historyIndex=args.historyIndex||new Map(),lv=args.level||0;
 const profiles=new Map([...C.makeRegions(directory,basics,historyIndex,lv)].filter(([,r])=>navigable(r)));
 // Official offices may have no schools in the current elementary-school directory.
 if(roster)for(const region of provinces){
  const province=profiles.get(C.regionKey(region));if(!province)continue;
  for(const org of roster.byRegion(region)){
   const id=C.regionKey(region,org.office);
   if(!profiles.has(id))profiles.set(id,{id,region,office:org.office,count:0,
    facts:Object.fromEntries(Object.keys(province.facts).map(k=>[k,{value:null,n:0}])),
    students:null,studentsN:0,mean:null,meanN:null,years:province.years.map(()=>({value:null,n:null}))});
  }
 }
 const nationalDirectory=new Map([...directory].map(([id,s])=>[id,{...s,region:'서울',office:''}]));
 const total=C.makeRegions(nationalDirectory,basics,historyIndex,lv).get(C.regionKey('서울'));
 if(total)profiles.set(NATIONAL,{...total,id:NATIONAL,region:'전국',office:'',name:NATIONAL_NAME});
 const positions=lv>=1?ranks([...profiles.values()]):new Map();
 for(const r of profiles.values()){r.kind=group(r);r.name=name(r);r.historicRank=positions.get(r.id)||null;}
 const h=C.normalizeHistory(args.history,args.now),mapped={...h,regions:h.regions.map(x=>{const p=C.regionParts(x.id);return p?{...x,id:C.regionKey(p.region,canonicalOffice(p.office))}:x;})};
 const ordered=[];
 for(const kind of ['office','province']){
  const pool=new Map([...profiles].filter(([,r])=>r.kind===kind));
  const recommended=C.rankRegions({regions:pool,directory,history:mapped,level:lv,seed:(args.seed||'')+'|'+kind,now:args.now});
  const seen=new Set(recommended.map(r=>r.id));ordered.push(...recommended);
  for(const r of pool.values())if(!seen.has(r.id))ordered.push({...r,score:0,reason:'최근에 살펴본 지역'});
 }
 if(profiles.has(NATIONAL))ordered.push({...profiles.get(NATIONAL),score:0,reason:''});
 return {profiles,ordered,directory};
}
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s·・]/g,'');
const fullProvinces={...prefixes,세종:'세종특별자치시',경남:'경상남도',제주:'제주특별자치도',광주:'광주광역시',전남:'전라남도'};
function provinceMatch(q){
 const s=norm(q);return [...provinces].find(p=>[p,p+'전체',p+'교육청',fullProvinces[p],fullProvinces[p]+'교육청'].some(v=>norm(v)===s))||null;
}
function matchQuery(r,q){
 const words=String(q||'').trim().split(/\s+/).filter(Boolean).map(norm);
 const label=norm([r.name,r.region,r.office,r.region+shortOffice(r),fullProvinces[r.region]||'',r.id===NATIONAL?'전국 전국평균 대한민국 대한민국평균':''].join(' '));
 return words.every(w=>label.includes(w));
}
function filtered(rows,scope='office',query=''){
 const p=provinceMatch(query);
 return rows.filter(r=>group(r)===scope&&(scope==='province'&&p?r.region===p:matchQuery(r,query)));
}
// The unified home searches across region levels; exact province names select
// the province itself rather than every office in the province.
function homeMatches(rows,scope,query,mode='region'){
 const q=String(query||'').normalize('NFKC').trim(),compact=q.replace(/[\s·・]/g,'');
 if(!q){
  // Keep offices the majority; expose the province and national tiers in the first page.
  const offices=filtered(rows,'office',''),provinceRows=filtered(rows,'province',''),nation=filtered(rows,'national',''),out=[];
  let p=0;
  for(let i=0;i<offices.length;i++){
   out.push(offices[i]);
   if(i%7===2&&p<provinceRows.length)out.push(provinceRows[p++]);
   if(i===5)out.push(...nation);
  }
  if(offices.length<=5)out.push(...nation);
  return out.concat(provinceRows.slice(p));
 }
 if(NATIONAL_ALIASES.includes(compact))return rows.filter(r=>r.id===NATIONAL);
 const p=provinceMatch(q);
 if(p){
  return rows.filter(r=>r.kind==='province'&&r.region===p);
 }
 return SCOPES.flatMap(k=>filtered(rows,k,q));
}
function queryScope(q,scope){
 const s=norm(q);if(NATIONAL_ALIASES.includes(s))return 'national';
 if(provinceMatch(q))return 'province';
 return s?'office':scope;
}
function suggestions(rows,q,limit=8){
 const s=norm(q);if(!s)return [];
 const exact=provinceMatch(q);
 const rank=r=>r.kind==='national'?(norm(r.name).startsWith(s)?0:4):r.kind==='province'&&(r.region===exact||norm(r.region).startsWith(s))?0:r.kind==='office'&&norm(r.region).startsWith(s)?1:norm(shortOffice(r)).startsWith(s)?2:3;
 return rows.filter(r=>matchQuery(r,q)).sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name,'ko')).slice(0,limit);
}
function similar(profiles,anchor,lv,limit=4){
 if(lv<1||!anchor||anchor.kind==='national')return [];
 const eligible=r=>r.studentsN>=3&&r.studentsN/r.count>=.8&&finite(r.students,100000);
 if(!eligible(anchor))return [];
 const scale=(a,b)=>1-Math.exp(-Math.abs(Math.log((a+1)/(b+1))));
 const out=[];
 for(const r of profiles.values()){
  if(r.id===anchor.id||r.kind!==anchor.kind||!eligible(r))continue;
  let d=.4*scale(anchor.students,r.students)+.2*scale(anchor.count,r.count),w=.6;
  const a=anchor.facts?.teacher_total?.value,b=r.facts?.teacher_total?.value;
  if(finite(a,10000)&&finite(b,10000)){d+=.15*scale(a,b);w+=.15;}
  const historical=finite(anchor.mean)&&finite(r.mean);
  if(historical){d+=.25*Math.abs(anchor.mean-r.mean)/100;w+=.25;}
  out.push({region:r,distance:d/w,reason:historical?'학교 규모·역대 배구지수 등을 비교했어요.':'공개 학교 규모 자료를 비교했어요.'});
 }
 return out.sort((a,b)=>a.distance-b.distance||a.region.id.localeCompare(b.region.id,'ko')).slice(0,limit);
}
// Keep legacy full-population ranks separate. A page of visible regions cannot
// establish a nationwide rank or stand in for the complete 2023–2026 projection.
const PERIOD_LABEL='역대 평균 배구지수 백분위 (2023~2026)';
function periodValue(r,means){
 const row=means?.get(r.id);
 if(row?.status!=='ready'||!finite(row.mean)||!Number.isInteger(row.schoolCount)||
    row.schoolCount<5||!Number.isInteger(r.count)||row.schoolCount>r.count)return null;
 return {value:row.mean,n:row.schoolCount};
}
// The public index supplies exactly three independently reviewed years.
// Never populate a year from the multi-year mean or its union of years.
function annualRegionEntries(profile,tier,historyFailed=false){
 if(tier!==2||!['province','office'].includes(profile?.kind))return [];
 return [2023,2024,2025,2026].map((year,i)=>{
  if(year===2026)return {year,value:null,status:'자료 없음'};
  if(historyFailed)return {year,value:null,status:'조회 실패'};
  const point=profile.years?.[i];
  if(!finite(point?.value)||!Number.isInteger(point.n)||point.n<5||
     !Number.isInteger(profile.count)||point.n>profile.count)return {year,value:null,status:'자료 없음'};
  return {year,value:point.value,n:point.n,status:'value'};
 });
}
function analysisRows(profiles,anchor,lv,means){
 if(lv!==2||!(profiles instanceof Map)||!anchor||!profiles.has(anchor.id))return [];
 const own=profiles.get(anchor.id),national=profiles.get(NATIONAL);
 const province=own.kind==='office'?profiles.get(C.regionKey(own.region)):null;
 const refs=[province,national].filter(r=>r&&r.id!==own.id);
 const defs=[
 ['student_count','학교당 평균 학생 수','명',100000,false],
 ['teacher_total','학교당 평균 교원 수','명',10000,false],
 ['male_teacher_ratio','평균 남교사 비율','%',100,false],
 ['second_grade_teacher_ratio','평균 2급 정교사 비율','%',100,false],
 ['history',PERIOD_LABEL,'%',100,true]
 ];
 function value(r,key,max,history){
  if(history)return periodValue(r,means);
  const f=r.facts?.[key];
  return f&&finite(f.value,max)&&Number.isInteger(f.n)&&f.n>0&&Number.isInteger(r.count)&&f.n<=r.count?{value:f.value,n:f.n}:null;
 }
 return defs.map(([key,label,unit,max,history])=>{
  const selected=value(own,key,max,history);
  return {key,label,unit,selected,comparisons:refs.map(r=>{
   const reference=value(r,key,max,history);
   return {id:r.id,name:r.name,reference,difference:selected&&reference?Math.round((selected.value-reference.value)*10)/10:null};
  })};
 });
}
// Editorial content remains distinct from protected numeric analysis.
function cardContent(kind){return {slogan:kind==='province',analysis:kind==='province'||kind==='office'};}
// DEV-0760: distinct target keys and bounded request/response contract.
const engagementId=id=>{if(id===NATIONAL)return true;const p=C.regionParts(id);return !!p&&provinces.has(p.region)&&(!p.office||p.office.endsWith('교육지원청'))&&canonicalOffice(p.office)===p.office;};
function engagementBatches(ids){
 const result=[];let batch=[];
 for(const id of new Set(ids.filter(engagementId))){
  const next=[...batch,id];
  if(batch.length&&(next.length>6||new TextEncoder().encode(JSON.stringify({action:'region_engagement_state',regionIds:next})).length>900)){result.push(batch);batch=[];}
  batch.push(id);
 }
 if(batch.length)result.push(batch);return result;
}
function engagementRows(data,ids){
 if(!Array.isArray(data?.regions)||typeof data.canLike!=='boolean')return [];
 const accepted=new Map(),duplicates=new Set();
 for(const r of data.regions){
  if(!r||!ids.includes(r.region_id)||!engagementId(r.region_id))continue;
  if(accepted.has(r.region_id)||duplicates.has(r.region_id)){accepted.delete(r.region_id);duplicates.add(r.region_id);continue;}
  if(!Number.isSafeInteger(r.likes)||r.likes<0||!Number.isSafeInteger(r.views)||r.views<0||typeof r.liked!=='boolean')continue;
  accepted.set(r.region_id,{id:r.region_id,likes:r.likes,views:r.views,liked:data.canLike&&r.liked,canLike:data.canLike});
 }
 return [...accepted.values()];
}
// National school lists use the same criteria as the regional school search.
// Public static facts are sorted over the complete domestic directory before paging.
const AGGREGATE_SORTS=[
 ['school_name','학교명',0,'',null],
 ['beagu_percentile_mean','2023~2025 평균 배구지수',1,'%',100],
 ['student_count','학생 수',1,'',100000],
 ['junior_teacher_ratio','2급 정교사 비율',1,'%',100],
 ['male_teacher_ratio','남교사 비율',1,'%',100]
];
// v2.02.45(석담님 2027-01-01 22:50 지시): 승진가산점(도서·벽지·접적 포함)은 Lv.2 이상만 — 승진 가산점 정렬은 Lv.2부터.
const NATIONAL_REMOTE_SORTS=[
 ['address','주소',0,'',null],['like_count','좋아요 수',0,'개',Number.MAX_SAFE_INTEGER],
 ['beagu_percentile_2026','2026 배구지수',2,'%',100],
 ['view_count','조회수',1,'회',Number.MAX_SAFE_INTEGER],['game_points','게임포인트',1,'점',Number.MAX_SAFE_INTEGER],
 ['housing_price_won','공동주택 평균 공시가격',2,'원',1e15],
 ['september_participation_rate','0904 참여율',2,'%',100],['promotion_designation','승진 가산점',2,'',1]
];
// v2.02.33d(석담님 지시 #130): 시도·교육지원청(지역교육청) 소속학교 목록도 전국과 같은 13가지 기준으로 정렬한다.
// 지역 범위 ranked_schools 가 검증 세션(Lv.1 이상)을 요구하므로 공개 기준은 Lv.1부터 연다.
const SCOPED_REMOTE_SORTS=[
 ['address','주소',1,'',null],['like_count','좋아요 수',1,'개',Number.MAX_SAFE_INTEGER],
 ['beagu_percentile_2026','2026 배구지수',2,'%',100],
 ['view_count','조회수',1,'회',Number.MAX_SAFE_INTEGER],['game_points','게임포인트',1,'점',Number.MAX_SAFE_INTEGER],
 ['housing_price_won','공동주택 평균 공시가격',2,'원',1e15],
 ['september_participation_rate','0904 참여율',2,'%',100],['promotion_designation','승진 가산점',2,'',1]
];
function aggregateSortRows(directory,basics,historyIndex,lv,requested,direction){
 const def=AGGREGATE_SORTS.find(d=>d[0]===requested&&d[2]<=lv)||AGGREGATE_SORTS[0],key=def[0];
 const value=s=>{
  if(key==='school_name')return s.name;
  const field=key==='junior_teacher_ratio'?'second_grade_teacher_ratio':key;
  const n=key==='beagu_percentile_mean'?C.historicalMean(historyIndex,s.id):basics?.get(s.id)?.[field];
  return finite(n,def[4])?n:null;
 };
 const rows=Array.from(directory,school=>({school,value:value(school)})),sign=direction==='asc'?1:-1;
 rows.sort((a,b)=>{
  if(a.value===null&&b.value!==null)return 1;
  if(b.value===null&&a.value!==null)return -1;
  return (a.value!==null&&b.value!==null?sign*(typeof a.value==='string'?a.value.localeCompare(b.value,'ko'):a.value-b.value):0)||a.school.name.localeCompare(b.school.name,'ko')||a.school.id.localeCompare(b.school.id);
 });
 return {rows,def,valid:rows.filter(r=>r.value!==null).length};
}
function validateNationalRank(response,def,page,direction){
 if(!response||response.scope!=='national'||response.sort!==def[0]||response.direction!==direction||response.page!==page||!Number.isSafeInteger(response.total)||response.total<0||response.total>15000||!Number.isSafeInteger(response.valid)||response.valid<0||response.valid>response.total||!Array.isArray(response.schools)||response.schools.length!==Math.max(0,Math.min(20,response.total-page*20)))throw Error('INVALID_NATIONAL_RANK');
 const seen=new Set(),isCount=['like_count','view_count','game_points'].includes(def[0]);
 const rows=response.schools.map(s=>{
  const validValue=s?.value===null||(def[0]==='address'?typeof s?.value==='string'&&s.value.trim().length>0&&s.value.length<=500:finite(s?.value,def[4])&&(!isCount||Number.isSafeInteger(s.value))&&(def[0]!=='promotion_designation'||s.value===1));
  if(!s||typeof s.id!=='string'||!C.ID.test(s.id)||seen.has(s.id)||typeof s.name!=='string'||!s.name.trim()||s.name.length>120||!provinces.has(s.region)||typeof s.office!=='string'||s.office.length>120||!validValue)throw Error('INVALID_NATIONAL_ROW');
  seen.add(s.id);return {school:{id:s.id,name:s.name,region:s.region,office:s.office},value:s.value};
 });
 return {rows,total:response.total,valid:response.valid};
}

// Detail scope shared by national/province/office affiliated-school lists.
function scopedSchools(directory,r){
 return [...directory.values()].filter(x=>r.kind==='national'||x.region===r.region&&(!r.office||x.office===r.office));
}
function officesOf(directory,region,historyIndex,roster){
 if(roster){
  const byCode=new Map(roster.byRegion(region).map(org=>[org.officeCode,{...org,count:0,sum:0,valid:0}]));
  for(const s of directory.values()){
   if(s.region!==region)continue;
   const office=byCode.get(roster.lookup(region,s.office)?.officeCode);
   if(!office)continue;
   office.count++;
   const mean=C.historicalMean(historyIndex,s.id);
   if(finite(mean)){office.sum+=mean;office.valid++;}
  }
  return [...byCode.values()].map(({sum,...o})=>({...o,mean:o.valid>=5?sum/o.valid:null}))
   .sort((a,b)=>a.office.localeCompare(b.office,'ko'));
 }
 const map=new Map();
 for(const s of directory.values()){
  if(s.region!==region||!s.office||!s.office.endsWith('교육지원청'))continue;
  const o=map.get(s.office)||{office:s.office,count:0,sum:0,valid:0};
  o.count++;const mean=C.historicalMean(historyIndex,s.id);
  if(finite(mean)){o.sum+=mean;o.valid++;}
  map.set(s.office,o);
 }
 return [...map.values()].map(o=>({office:o.office,count:o.count,mean:o.valid>=5?o.sum/o.valid:null,valid:o.valid}))
  .sort((a,b)=>a.office.localeCompare(b.office,'ko'));
}
// Region game-point total: only a complete aggregate for exactly the scoped
// schools may be shown; anything partial or malformed yields null.
function regionPointsTotal(row,count){
 if(!row||row.school_count!==count)return null;
 const total=Number(row.total_points);
 return Number.isSafeInteger(total)&&total>=0?total:null;
}
function detailTabsFor(r){
 if(r.kind==='national')return [['schools','소속학교'],['provinces','소속 시·도교육청'],['offices','소속 교육지원청'],['analysis','지역분석']];
 return r.kind==='province'
  ?[['schools','소속학교'],['offices','소속 교육지원청'],['analysis','지역분석']]
  :[['schools','소속학교'],['analysis','지역분석']];
}
// Read the existing domestic profiles. A shared province code must not merge
// two service regions; office links use the directory key, not the display name.
function nationalRows(profiles,tab,roster){
 const rows=[];
 for(const profile of profiles.values()){
  const {region,office,count,id,mean,meanN}=profile;
  if(tab==='provinces'&&profile.kind==='province'&&roster.provinceCode(region)){
   rows.push({id,region,label:region+'교육청',count,mean,valid:meanN});
  }else if(tab==='offices'&&profile.kind==='office'){
   const org=roster.lookup(region,office);
   if(org&&org.region===region&&org.office===office)
    rows.push({id,region,label:region+' · '+org.officialName,officeCode:org.officeCode,count,mean,valid:meanN});
  }
 }
 return rows.sort((a,b)=>a.label.localeCompare(b.label,'ko'));
}
function breadcrumbParts(r){
 const parts=[{label:NATIONAL_NAME,id:NATIONAL}];
 if(r.kind!=='national')parts.push({label:r.region+'교육청',id:C.regionKey(r.region)});
 if(r.kind==='office')parts.push({label:r.office,id:r.id});
 return parts;
}
// v2.02.17 — 2026 지역분석: 2026 분야별지수 8종 + 2026 문항별 응답.
// 공개 표(public.beagu_region_2026_domain_v1 · question_v1 · question_option_v1)는
// 지역명·문항·평균·응답 수만 담는다(개별 학교 정보 없음). Lv.2 지역분석 안에서만 읽는다.
const ANALYSIS_2026_TABLES=Object.freeze({domain:'beagu_region_2026_domain_v1',question:'beagu_region_2026_question_v1',option:'beagu_region_2026_question_option_v1'});
// 2027-01-01 3기준·8분야 표시 명칭 통일(#2415·#2416). 공개 표의 domain_key(D26R4_01~08)는 그대로이고,
// DB에 저장된 구명칭(domain_label)은 새 표시 명칭으로 옮겨 보여 주며 구명칭도 찾을 수 있게 남긴다.
const ANALYSIS_2026_DOMAIN_LABELS=Object.freeze(['교직 자율성과 역할','교직원 관계와 문화','근무와 휴가','수업과 업무 부담','업무분장과 학교 운영','교외 체험학습','교사 근무환경','학생·학부모 관계와 대응']);
const ANALYSIS_2026_DOMAIN_ALIASES=Object.freeze([
 ['교직관행','교직 관행','D01'],['교직원 문화','교직원문화','D02'],['복무관행','복무 관행','D03'],['업무부하','업무 부하','D04'],
 ['조직운영','조직 운영','D05'],['체험학습 관행','체험학습관행','체험 학습 관행','현장체험학습 관행','현장 체험학습 관행','현장체험학습관행','D06'],['학교환경','학교 환경','D07'],
 ['학생·학부모 문화','학생·학부모문화','학생 학부모 문화','D08']
].map(list=>Object.freeze(list)));
const analysis2026Compact=v=>String(v??'').normalize('NFKC').replace(/[·ㆍ•]/g,'·').replace(/\s+/g,'').toLowerCase();
const ANALYSIS_2026_DOMAIN_LOOKUP=(()=>{const map=new Map();ANALYSIS_2026_DOMAIN_LABELS.forEach((label,i)=>{map.set(analysis2026Compact(label),i);map.set('d26r4_0'+(i+1),i);for(const alias of ANALYSIS_2026_DOMAIN_ALIASES[i])map.set(analysis2026Compact(alias),i);});return map;})();
function analysis2026DomainLabel(value){const i=ANALYSIS_2026_DOMAIN_LOOKUP.get(analysis2026Compact(value));return i===undefined?'':ANALYSIS_2026_DOMAIN_LABELS[i];}
function analysis2026DomainAliases(value){const i=ANALYSIS_2026_DOMAIN_LOOKUP.get(analysis2026Compact(value));return i===undefined?[]:[...ANALYSIS_2026_DOMAIN_ALIASES[i],ANALYSIS_2026_DOMAIN_LABELS[i]];}
const ANALYSIS_2026_STAGE_TITLES=Object.freeze({1:'1단계 · 필수 핵심 문항',2:'2단계 · 근무시간 · 복무',3:'3단계 · 교직원 · 업무분장',4:'4단계 · 학교문화 · 종합'});
const analysis2026RegionKey=r=>!r?null:r.id===NATIONAL?'national':(r.office?r.region+'/'+r.office:r.region);
function analysis2026Refs(r){
 if(!r||r.id===NATIONAL)return [];
 const own=analysis2026RegionKey(r);
 return (r.kind==='office'?[r.region,'national']:['national']).filter(k=>k&&k!==own);
}
const an2026str=(v,max)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const an2026int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
function analysis2026DomainModel(rows,keys){
 const allowed=new Set(keys),out=new Map();
 for(const row of Array.isArray(rows)?rows:[]){
  if(!row||typeof row!=='object'||Array.isArray(row))continue;
  if(typeof row.region_key!=='string'||!allowed.has(row.region_key))continue;
  if(typeof row.domain_key!=='string'||!/^D26R4_0[1-8]$/.test(row.domain_key))continue;
  if(!an2026str(row.domain_label,40)||typeof row.meaning!=='string'||row.meaning.length>80)continue;
  if(!an2026int(row.n_schools,1,20000))continue;
  if(typeof row.avg_value!=='number'||!Number.isFinite(row.avg_value)||row.avg_value<0||row.avg_value>100)continue;
  if(typeof row.low_sample!=='boolean')continue;
  const map=out.get(row.region_key)||new Map();
  if(!map.has(row.domain_key))map.set(row.domain_key,{key:row.domain_key,label:analysis2026DomainLabel(row.domain_key)||analysis2026DomainLabel(row.domain_label)||row.domain_label,storedLabel:row.domain_label,aliases:analysis2026DomainAliases(row.domain_key),meaning:row.meaning,n:row.n_schools,value:row.avg_value,lowSample:row.low_sample});
  out.set(row.region_key,map);
 }
 return out;
}
function analysis2026QuestionModel(questions,options){
 const byRow=new Map(),out=new Map();
 for(const o of Array.isArray(options)?options:[]){
  if(!o||typeof o!=='object'||Array.isArray(o))continue;
  if(typeof o.question_id!=='string'||!an2026int(o.row_idx,-1,60)||!an2026int(o.option_rank,1,5))continue;
  if(!an2026str(o.option_label,120)||!an2026int(o.count,1,1000000))continue;
  if(typeof o.share_pct!=='number'||!Number.isFinite(o.share_pct)||o.share_pct<0||o.share_pct>100)continue;
  const k=o.question_id+'|'+o.row_idx,list=byRow.get(k)||[];
  if(list.some(x=>x.rank===o.option_rank))continue;
  list.push({rank:o.option_rank,label:o.option_label,count:o.count,share:o.share_pct});byRow.set(k,list);
 }
 for(const list of byRow.values())list.sort((a,b)=>a.rank-b.rank);
 for(const q of Array.isArray(questions)?questions:[]){
  if(!q||typeof q!=='object'||Array.isArray(q))continue;
  if(typeof q.question_id!=='string'||!/^Q(?:0[1-9]|[1-4][0-9])$/.test(q.question_id)||['Q31','Q50','Q51'].includes(q.question_id))continue;
  if(!an2026int(q.row_idx,-1,60)||!an2026int(q.stage,1,4)||!an2026str(q.question_title,240))continue;
  if(q.row_idx>=0?!an2026str(q.row_label,200):!(q.row_label===null||q.row_label===undefined))continue;
  if(!['ordinal','time','multi','choice'].includes(q.measure_kind))continue;
  if(!an2026int(q.n_schools,0,20000))continue;
  if([q.n_responses,q.n_answered].some(n=>n!=null&&!an2026int(n,0,1000000)))continue;
  const numeric=q.measure_kind==='ordinal'||q.measure_kind==='time';
  // Never join option percentages or counts back onto a protected question.
  const schoolsOnly=q.n_schools<2||q.n_responses==null||q.n_answered==null||(numeric&&q.mean_value==null);
  const k=q.question_id+'|'+q.row_idx;
  if(out.has(k))continue;
  const base={questionId:q.question_id,rowIdx:q.row_idx,rowLabel:q.row_idx>=0?q.row_label:null,stage:q.stage,title:q.question_title,
   measure:q.measure_kind,nSchools:q.n_schools};
  if(schoolsOnly){
   out.set(k,{...base,schoolsOnly:true,options:[]});
   continue;
  }
  if(typeof q.low_sample!=='boolean')continue;
  if(numeric){
   if(typeof q.mean_value!=='number'||!Number.isFinite(q.mean_value)||q.mean_value<0||q.mean_value>1440||!an2026str(q.mean_label,80))continue;
  }else if(q.mean_value!==null||q.mean_label!==null)continue;
  if(q.measure_kind==='ordinal'?!an2026int(q.scale,2,7):q.scale!==null)continue;
  out.set(k,{...base,n:q.n_responses,nAnswered:q.n_answered,mean:numeric?q.mean_value:null,
   meanLabel:numeric?q.mean_label:null,scale:q.measure_kind==='ordinal'?q.scale:null,lowSample:q.low_sample,
   options:(q.measure_kind==='multi'||q.measure_kind==='choice')?(byRow.get(k)||[]):[]});
 }
 const stages=[1,2,3,4].map(stage=>({stage,title:ANALYSIS_2026_STAGE_TITLES[stage],questions:[]}));
 const stageMap=new Map(stages.map(s=>[s.stage,s])),qmap=new Map();
 for(const row of out.values()){
  const st=stageMap.get(row.stage);if(!st)continue;
  let item=qmap.get(row.questionId);
  if(!item){item={questionId:row.questionId,title:row.title,stage:row.stage,rows:[]};qmap.set(row.questionId,item);st.questions.push(item);}
  item.rows.push(row);
 }
 for(const st of stages){
  st.questions.sort((a,b)=>a.questionId.localeCompare(b.questionId));
  for(const item of st.questions)item.rows.sort((a,b)=>a.rowIdx-b.rowIdx);
 }
 return stages.filter(s=>s.questions.length);
}

const api={scopedSchools,officesOf,regionPointsTotal,detailTabsFor,breadcrumbParts,aggregateSortRows,AGGREGATE_SORTS,NATIONAL_REMOTE_SORTS,SCOPED_REMOTE_SORTS,validateNationalRank,model,cumulativeCoverage,filtered,group,navigable,name,queryScope,similar,ranks,canonicalOffice,NATIONAL,annualRegionEntries,analysisRows,suggestions,provinceMatch,homeMatches,cardContent,engagementId,engagementBatches,engagementRows,analysis2026RegionKey,analysis2026Refs,analysis2026DomainModel,analysis2026QuestionModel,ANALYSIS_2026_TABLES,ANALYSIS_2026_DOMAIN_LABELS,ANALYSIS_2026_DOMAIN_ALIASES,ANALYSIS_2026_STAGE_TITLES,analysis2026DomainLabel,analysis2026DomainAliases};
if(typeof module==='object'&&module.exports)module.exports={...api,nationalRows};
if(!root?.document)return;
const doc=root.document,host=doc.getElementById('beaguRegionPersonalFeed'),h=root.BeaguPersonalFeedHistory,panel=doc.getElementById('regionPanel'),region=doc.getElementById('regionSelect'),office=doc.getElementById('officeSelect'),searchPanel=doc.getElementById('searchPanel');
const home=host?.dataset.unifiedHome==='1';
if(!host||!h||(!home&&(!panel||!region||!office))||doc.documentElement.dataset.homeSearchEmbed==='1')return;
const find=s=>host.querySelector(s),grid=(home&&root.BeaguUnifiedDiscovery?.lane('region')||find('[data-region-feed-grid]')),status=find('[data-region-feed-status]'),suggestionBox=find('[data-region-suggestions]'),queryForm=find('[data-region-search-form]'),more=find('[data-region-feed-more]'),sentinel=find('[data-region-feed-sentinel]'),filters=find('[data-region-feed-filters]'),pause=find('[data-region-feed-pause]'),clear=find('[data-region-feed-clear]'),query=find('[data-region-query]'),legacy=find('[data-region-legacy]');
if(!grid||!status||(!home&&(!suggestionBox||!queryForm))||!more||!sentinel||!filters||!pause||!clear||!query||!legacy)return;
const resultCount=doc.getElementById('resultCount'),results=doc.getElementById('results'),pager=doc.getElementById('pager'),schoolRank=doc.getElementById('beaguInterest');
if(!home&&(!resultCount||!results||!pager))return;
const node=(tag,cls,txt)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=String(txt);return e;};
const btn=(cls,label,fn)=>{const b=node('button',cls,label);b.type='button';b.addEventListener('click',fn);return b;};
const fmt=(n,max=100000)=>finite(n,max)?n.toLocaleString('ko-KR',{maximumFractionDigits:1}):'자료 없음';
const day=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v)?v.slice(0,10):'기준일 미확인';
const visible=()=>!doc.hidden&&(home?doc.documentElement.dataset.unifiedRegion!=='0':!panel.hidden)&&(!searchPanel||!searchPanel.hidden)&&doc.documentElement.dataset.homeSearchEmbed!=='1';
// v2.02.33d(#129): 승급한 회원은 세션이 beagu-member-login-session-v2 에 있다 — 두 저장 키를 모두 읽는다.
const session=()=>{try{const t=root.localStorage.getItem('beagu-level-session-v1')||root.localStorage.getItem('beagu-member-login-session-v2')||'';return /^[a-f0-9]{64}$/.test(t)?t:'';}catch{return '';}};
const json=async url=>{const r=await root.fetch(url,{cache:'default'});if(!r.ok)throw Error('REGION_FEED_DATA');return r.json();};
const header=node('section','region-detail-header'),tail=node('section','region-detail-tail'),aggregate=node('section','region-detail-aggregate');
 tail.id='beaguRegionDetailTabContent';aggregate.id='beaguRegionDetailSchoolList';
header.hidden=tail.hidden=aggregate.hidden=true;
// The current desktop search places filters/results inside a grid workspace.
// Put full-width browsing and detail surfaces outside that grid, preserving legacy filters.
if(!home){const workspace=panel.closest('.beagu-region-desktop-workspace');
if(workspace&&workspace.contains(pager)){
 const layout=node('div','region-detail-layout');
 workspace.before(host,layout);
 layout.append(header,workspace,aggregate,tail);
}
else{panel.before(host,header);pager.after(aggregate,tail);}}
const PAGE=12,positionKey='beagu-region-feed-position-v2:'+root.location.pathname,seen=new Set();
let commonPromise,historyPromise,seq=0,controller=null,busy=false,level=0,activeToken='',observedToken='',input=null,data=null,rows=[],view=[],cursor=0,scope='office',io=null,frame=null,lastBadge=null,queued=false,restore=null,selected=null,legacyMode=false,schoolPage=0,knownRoute=null,detailTab='schools',candidates=[],candidateIndex=-1;
let detailFeedCleanup=null;
let aggregateSort='school_name',aggregateDirection='asc',aggregateRequest=0;
function common(){
 if(!commonPromise)commonPromise=Promise.all([(home&&root.BeaguUnifiedDiscovery?root.BeaguUnifiedDiscovery.directory().then(d=>({...d,asOf:day(d.asOf)})):json('data/public-compare-school-directory-v1.json?v=20261122-directory1').then(d=>({directory:C.directoryIndex(d),asOf:day(d.generated_at)}))),Promise.resolve().then(()=>root.BeaguPublicSchoolBasics2026.index())]).then(([d,basics])=>({...d,basics})).catch(e=>{commonPromise=null;throw e;});return commonPromise;
}
function historical(){
 if(!historyPromise)historyPromise=json('data/public-lv0-percentiles-v1.2.json?v=20261120-all-regions1').then(d=>({index:root.BeaguPublic.buildIndex(d),asOf:day(d.updated)})).catch(e=>{historyPromise=null;throw e;});return historyPromise;
}
// v2.02.28: 2026 조사 Q37(교직원 스포츠활동 종목) 배구 공개 집계 — public.beagu_region_2026_volleyball_v1.
// 홈 주제피드 「배구하는 학교·지원청 / 배구 안 하는 학교·지원청」의 원천이다(anon REST, Lv.0 공개
// 집계 · 개별 학교 없음). 표가 아직 없거나(자정 배포 전) 조회가 실패하면 null을 돌려주어 주제 행만
// 나타나지 않고 나머지 피드는 그대로 동작한다.
const VOLLEYBALL_TABLE='beagu_region_2026_volleyball_v1';
let volleyballPromise,volleyballRows=null,volleyballSettled=false;
// v2.02.30b: 배구 공개 집계는 데스크탑 주제 행 전용이다. 좁은 화면(모바일)에서는
// 첫 카드를 이 조회의 응답(최대 4초)에 묶지 않는다.
const narrowLayout=()=>{try{const m=root.BeaguMobileLayout||(typeof root.matchMedia==='function'?root.matchMedia('(max-width:768px)'):null);return m?.matches===true;}catch{return false;}};
function volleyball(){
 if(volleyballPromise)return volleyballPromise;
 volleyballPromise=(async()=>{
  if(typeof SUPABASE_URL!=='string'||typeof SUPABASE_PUBLISHABLE_KEY!=='string'||!SUPABASE_PUBLISHABLE_KEY||typeof root.fetch!=='function')return null;
  const ctl=new AbortController(),timer=root.setTimeout(()=>ctl.abort(),4000);
  try{
   const url=SUPABASE_URL+'/rest/v1/'+VOLLEYBALL_TABLE+'?select=scope,region_key,sido,office,region_name,n_answered,n_volley,n_no_volley,volley_share_pct,n_no_sports,computed_at&limit=400';
   const res=await root.fetch(url,{method:'GET',cache:'no-store',credentials:'omit',signal:ctl.signal,headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Accept:'application/json'}});
   if(!res.ok)return null;
   const rows=await res.json();
   return Array.isArray(rows)?rows:null;
  }catch{return null;}
  finally{root.clearTimeout(timer);}
 })().then(rows=>{volleyballRows=rows;volleyballSettled=true;return rows;});
 return volleyballPromise;
}
async function verify(t,signal){
 if(!t||typeof root.BeaguVerifyLevelSession!=='function')return 0;
 try{const r=await root.BeaguVerifyLevelSession(t);if(!r.ok||signal.aborted||t!==session())return 0;const v=await r.json();if(signal.aborted||t!==session()||!Number.isFinite(Date.parse(v.expires_at))||Date.parse(v.expires_at)<=Date.now())return 0;return v.level===2&&v.provisional!==true?2:v.level===1||v.level===2?1:0;}catch{return 0;}
}
function route(){return home?null:new URLSearchParams(root.location.hash.slice(1)).get('region-detail');}
function routeTo(id,replace=false){const u=new URL(root.location.href);u.hash=id?'region-detail='+encodeURIComponent(id):'';root.history[replace?'replaceState':'pushState'](null,'',u);}
function setView(kind){
 if(home){host.hidden=!visible();return;}
 if(!visible()||!['detail','aggregate'].includes(kind))stopDetailFeed();
 if(!visible()){delete doc.documentElement.dataset.regionFeedView;delete doc.documentElement.dataset.regionDetailTab;host.hidden=header.hidden=tail.hidden=aggregate.hidden=true;if(schoolRank)schoolRank.hidden=!panel.hidden;return;}
 doc.documentElement.dataset.regionFeedView=kind;host.hidden=kind!=='browse'&&kind!=='legacy';header.hidden=!['detail','aggregate','loading'].includes(kind);tail.hidden=kind!=='detail'&&kind!=='aggregate';aggregate.hidden=kind!=='aggregate';if(schoolRank)schoolRank.hidden=true;
 legacy.textContent=kind==='legacy'?'지역 카드 둘러보기':'기타 지역 · 재외한국학교';
 if(kind!=='detail'&&kind!=='aggregate')delete doc.documentElement.dataset.regionDetailTab;
 root.BeaguRegionExplore?.syncMotto?.();
}
function stop(){io?.unobserve(sentinel);if(frame!==null){root.cancelAnimationFrame(frame);frame=null;}}
function stopDetailFeed(){detailFeedCleanup?.();detailFeedCleanup=null;root.BeaguRegionSchools?.clear();}
function arm(){stop();if(!io||more.hidden||busy||!input||host.hidden||legacyMode||route())return;const n=seq;frame=root.requestAnimationFrame(()=>{frame=null;if(n===seq&&!more.hidden&&!host.hidden&&!route()&&!legacyMode)io.observe(sentinel);});}
function clearState(){
 aggregateRequest++;
 // Hide the external school list synchronously when a detail session is invalidated.
 if(route()&&visible())setView('loading');
 seq++;engagementPending.clear();engagementQueued.clear();regionPointsCache.clear();regionPointsPending.clear();controller?.abort();controller=null;stop();stopDetailFeed();busy=false;level=0;activeToken='';input=null;data=null;rows=[];view=[];cursor=0;seen.clear();grid.replaceChildren();if(home)root.BeaguHomeTopicRows?.invalidate('region');filters.replaceChildren();closeSuggestions();more.hidden=true;header.replaceChildren();tail.replaceChildren();aggregate.replaceChildren();
}
function remember(){
 if(!host.hidden&&!legacyMode&&cursor>0){const p={scope,count:Math.min(cursor,250),y:Math.max(0,Math.round(root.scrollY||0))};try{root.sessionStorage.setItem(positionKey,JSON.stringify(p));}catch{}return p;}return null;
}
function getPosition(){try{const p=JSON.parse(root.sessionStorage.getItem(positionKey)||'null');root.sessionStorage.removeItem(positionKey);if(p&&SCOPES.includes(p.scope)&&Number.isInteger(p.count)&&p.count>0&&p.count<=250&&finite(p.y,10000000))return p;}catch{}return null;}
let recentEntry=null;
function resetDetailState(id){if(knownRoute!==id){aggregateRequest++;aggregate.replaceChildren();aggregateSort='school_name';aggregateDirection='asc';knownRoute=id;recentEntry=null;schoolPage=0;selected=null;detailTab='schools';officeSort=provinceSort='name';}}
function showBrowse(){tail.replaceChildren();resetDetailState(null);if(restore)scope=restore.scope;setView(legacyMode?'legacy':'browse');if(input&&!legacyMode){setFilters();resetCards();renderSuggestions();}}
function goBack(){if(new URLSearchParams(root.location.search).get('from')==='unified'){root.location.assign('index.html');return;}routeTo(null,true);restore=getPosition();legacyMode=false;if(input)showBrowse();else queue();}
function selectRegion(r){
 if(!Array.from(region.options).some(o=>o.value===r.region))return;
 const current=r.id+'|'+session();
 if(selected===current&&region.value===r.region&&(office.value===(r.office||'')||office.disabled))return;
 selected=current;results.replaceChildren();resultCount.textContent='소속 학교 확인 중…';pager.hidden=true;region.value=r.region;
 if(r.office){region.dispatchEvent(new CustomEvent('change',{bubbles:true,detail:{rankingOffice:r.office,regionFeedDetail:true}}));}
 else region.dispatchEvent(new Event('change',{bubbles:true}));
}
function open(r){
 if(!navigable(r)||!data?.profiles.has(r.id))return;
 if(home){if(level>0&&(!activeToken||activeToken!==session())){clearState();queue();return;}const u=new URL(level>=1?'search-lv1.html':'search.html',root.location.href);u.searchParams.set('from','unified');u.hash='region-detail='+encodeURIComponent(r.id);if(r.id!==NATIONAL)h.recordRegion(r.region,r.office);root.location.assign(u.href);return;}
 if(!route())remember();legacyMode=false;routeTo(r.id);resetDetailState(r.id);renderDetail(data.profiles.get(r.id));header.scrollIntoView({block:'start',behavior:'auto'});
 if(r.id!==NATIONAL)h.recordRegion(r.region,r.office);
}
function metric(label,value,unit,n,max=100000){const item=node('div','glory-fact');item.append(node('span','glory-fact-label',label),node('strong','glory-fact-value',finite(value,max)?fmt(value,max)+unit:'자료 없음'));if(n!==null&&n!==undefined)item.append(node('small','region-feed-fact-n','유효 '+n+'개교'));return item;}
function rankText(rank){return rank?rank.place+'위('+rank.total+')':'—';}
// Only request rendered regions. The shared public reader coalesces calls
// made in one paint, limits batches to six IDs and never sends a session.
function loadPeriod(target,ids,paint){
 const generation=seq,snapshot=data,tier=level,signed=activeToken;
 const current=()=>generation===seq&&data===snapshot&&target.isConnected&&visible()&&
   tier>=1&&tier===level&&signed&&signed===activeToken&&signed===session();
 queueMicrotask(async()=>{
  if(!current())return;
  let values;
  try{values=await root.BeaguHomeFeedMeans.loadRegions(ids,{signal:controller?.signal});}
  catch{if(current())paint(null,'조회 실패');return;}
  if(current())paint(values,'자료 없음');
 });
}
function score(r,compact){
 const item=node('section','region-feed-score'),number=node('strong','region-feed-score-value',level<1?'Lv.1부터':'확인 중');
 const count=node('small','region-feed-fact-n');
 item.dataset.cardScoreState='status';
 item.append(node('span','region-feed-score-label',PERIOD_LABEL),number,count);
 if(compact)root.BeaguHomeFeedCard.setScopedMean(compact,number.textContent,false,PERIOD_LABEL+' · '+number.textContent);
 if(level>=1)loadPeriod(item,[r.id],(means,empty)=>{
  const result=periodValue(r,means);
  item.dataset.cardScoreState=result?'value':'status';
  number.textContent=result?result.value.toFixed(1)+'%':empty;
  count.textContent=result?'유효 '+result.n+'개교':'';
  if(compact)root.BeaguHomeFeedCard.setScopedMean(compact,number.textContent,!!result,PERIOD_LABEL+' · '+(result?count.textContent+' · 학교별 유효 연도 평균을 같은 비중으로 반영합니다.':empty));
 });
 if(r.kind!=='national'&&level>=1){
  item.append(node('small','region-feed-rank','전국 순위 '+rankText(r.historicRank?.national)));
  if(r.kind==='office')item.append(node('small','region-feed-rank','지역 순위 '+rankText(r.historicRank?.local)));
 }
 return item;
}
// Counts are confirmed by the server; do not infer totals from constituent schools.
const engagementVersion=new Map(),engagementDirty=new Set(),engagementPending=new Map(),engagementViews=new Set(),engagementQueued=new Set();
const regionPointsCache=new Map(),regionPointsPending=new Map();
let engagementScheduled=false;
function engagementNodes(id){return [...doc.querySelectorAll('[data-region-engagement-id]')].filter(n=>n.dataset.regionEngagementId===id);}
function paintEngagement(rows,day){
 for(const row of rows)for(const n of engagementNodes(row.id)){
  const b=n.querySelector('button'),eye=n.querySelector('.school-view-number');
  if(!b)continue;
  const views=Math.max(Number(n.dataset.confirmedViews)||0,row.views);
  n.dataset.confirmedViews=String(views);if(eye){eye.textContent=views.toLocaleString('ko-KR');eye.closest('.school-view-count')?.setAttribute('aria-label','지역 상세조회 '+views.toLocaleString('ko-KR')+'회 · 방문자당 하루 1회');}
  const allowed=!!session()&&row.canLike&&/^\d{4}-\d\d-\d\d$/.test(day);
  b.dataset.likeDay=allowed?day:'';
  root.BeaguSchoolLikes?.paintButton?.(b,row.likes,allowed&&row.liked,allowed,engagementPending.has(row.id),'지역');
 }
}
async function engagementCall(action,args,ids){
 const generation=seq,t=session(),ctl=new AbortController();
 const versions=new Map(ids.map(id=>[id,engagementVersion.get(id)||0]));
 const deadline=root.setTimeout(()=>ctl.abort(),8000);
 try{
  if(typeof SUPABASE_URL!=='string')return false;
  const response=await root.fetch(SUPABASE_URL+'/functions/v1/beagu-level-api',{method:'POST',cache:'no-store',signal:ctl.signal,headers:{'Content-Type':'application/json',...(t?{'X-Beagu-Session':t}:{})},body:JSON.stringify({action,...args})});
  if(!response.ok)return false;
  const result=await response.json();
  if(generation!==seq||t!==session()||!visible()||ctl.signal.aborted)return false;
  const rows=engagementRows(result,ids).filter(r=>versions.get(r.id)===(engagementVersion.get(r.id)||0)&&
   (action==='region_heart_set'||!engagementPending.has(r.id)));
  paintEngagement(rows,result.day);
  return rows.length===ids.length&&(action!=='region_heart_set'||(result.day===args.day&&result.canLike&&rows[0].liked===args.liked));
 }catch{return false;}finally{root.clearTimeout(deadline);}
}
function queueEngagement(id){
 if(!engagementId(id))return;engagementQueued.add(id);
 if(engagementScheduled)return;engagementScheduled=true;
 queueMicrotask(async()=>{
  try{
   while(engagementQueued.size){
    const ids=[...engagementQueued];engagementQueued.clear();
    const generation=seq,t=session();
    for(const batch of engagementBatches(ids.filter(id=>engagementNodes(id).length))){
     if(generation!==seq||t!==session()||!visible())break;
     await engagementCall('region_engagement_state',{regionIds:batch},batch);
    }
   }
  }finally{engagementScheduled=false;}
 });
}
root.addEventListener('beagu:region-heart-refresh',event=>{
 const ids=event.detail?[event.detail]:new Set([...doc.querySelectorAll('[data-region-engagement-id]')].map(n=>n.dataset.regionEngagementId));
 for(const id of ids){
  if(!engagementId(id)||!engagementNodes(id).length)continue;
  if(engagementPending.has(id)){engagementDirty.add(id);continue;}
  engagementVersion.set(id,(engagementVersion.get(id)||0)+1);queueEngagement(id);
 }
});
function regionEngagement(r){
 const wrap=node('div','glory-header-meta school-count-pair region-engagement');
 wrap.dataset.regionEngagementId=r.id;
 const heart=node('button','school-like-button');heart.type='button';heart.dataset.likeLocked='true';heart.dataset.canLike='false';heart.setAttribute('aria-pressed','false');
 heart.title='하트는 레벨 1부터 이용할 수 있습니다.';heart.setAttribute('aria-label',r.name+' 좋아요 확인 중');
 const glyph=node('span','school-like-glyph','♡');glyph.setAttribute('aria-hidden','true');
 heart.append(glyph,node('strong','school-like-count','—'));
 const view=node('span','school-view-count');view.title='지역 상세조회 · 방문자당 하루 1회';
 view.setAttribute('role','img');view.setAttribute('aria-label','지역 상세조회 수 확인 중');
 const eye=node('span','school-view-eye');eye.setAttribute('aria-hidden','true');view.append(eye,node('strong','school-view-number','—'));
 const message=node('span','region-like-feedback');message.setAttribute('role','status');message.hidden=true;
 heart.addEventListener('click',async e=>{
  e.preventDefault();e.stopPropagation();
  if(heart.disabled||engagementPending.has(r.id))return;
  if(!session()||heart.dataset.canLike!=='true'){
   const text=session()?'하트 권한을 확인해 주세요. 기존 회원은 다시 로그인해 주세요.':'하트는 레벨 1부터 이용할 수 있습니다.';
   if(root.BeaguSchoolLikes?.showGuide)root.BeaguSchoolLikes.showGuide(text,!session());
   else{message.textContent=text;message.hidden=false;}
   if(session())queueEngagement(r.id);
   return;
  }
  const marker={token:session(),seq};engagementPending.set(r.id,marker);message.hidden=true;
  engagementVersion.set(r.id,(engagementVersion.get(r.id)||0)+1);
  for(const n of engagementNodes(r.id))n.querySelector('button').disabled=true;
  const args={regionId:r.id,liked:heart.getAttribute('aria-pressed')!=='true',day:heart.dataset.likeDay};
  const ok=await engagementCall('region_heart_set',args,[r.id]);
  if(engagementPending.get(r.id)===marker)engagementPending.delete(r.id);
  if(marker.seq!==seq||marker.token!==session())return;
  const again=engagementDirty.delete(r.id);
  if(!ok||again){
   const recovered=await engagementCall('region_engagement_state',{regionIds:[r.id]},[r.id]);
   if(marker.seq!==seq||marker.token!==session())return;
   if(!recovered)for(const n of engagementNodes(r.id))root.BeaguSchoolLikes?.paintButton?.(n.querySelector('button'),null,false,false,false,'지역');
   if(!ok){message.textContent=recovered?'서버에서 현재 하트 상태를 다시 확인했습니다.':'하트를 확인할 수 없습니다. 다시 눌러 주세요.';message.hidden=false;}
  }
  for(const n of engagementNodes(r.id)){const b=n.querySelector('button');b.disabled=false;b.setAttribute('aria-disabled','false');}
  root.BeaguSchoolLikes?.notify?.('region',r.id);
 });
 wrap.append(heart,view,message);queueEngagement(r.id);return wrap;
}
function recordRegionDetail(r){
 if(engagementViews.has(r.id)||!engagementId(r.id))return;
 let visitor=root.beaguVisitor;try{if(!visitor)visitor=root.localStorage.getItem('beagu-visitor-v1');}catch{}
 if(!C.UUID.test(String(visitor||'')))return;
 engagementViews.add(r.id);
 void engagementCall('region_engagement_view',{regionId:r.id,visitor},[r.id]);
}
// Affiliated-school game-point total for the card bottom-right slot
// (compact, full and home feed cards). The RPC sums the scoped public
// directory IDs server-side; a partial or mismatched aggregate is never
// shown as a total.
const REGION_POINTS_BASIS='소속학교 게임포인트 총합 · 보존된 과거 점수와 집계 시작 이후 검증된 점수의 합계 · 삭제된 과거 기록 제외';
function paintRegionGamePoints(host,r){
 const value=host.querySelector('.glory-fact-value')||host.querySelector('strong');
 if(!value||!data?.directory)return;
 const ids=[...new Set(scopedSchools(data.directory,r).map(s=>s.id))];
 const paint=(text,title)=>{
  value.textContent=text;
  host.setAttribute('role','img');
  host.setAttribute('aria-label','게임포인트 '+text+(title?' · '+title:''));
  if(title)host.title=title;
 };
 if(!ids.length){paint('자료 없음',REGION_POINTS_BASIS);return;}
 if(ids.some(id=>!/^[A-Z0-9]{7}$/.test(id))){paint('불러오기 실패');return;}
 const key=r.id+'|'+ids.length,snapshot=data;
 const show=total=>paint(total.toLocaleString('ko-KR')+' P',REGION_POINTS_BASIS);
 if(regionPointsCache.has(key)){show(regionPointsCache.get(key));return;}
 paint('확인 중');
 let task=regionPointsPending.get(key)?.snapshot===snapshot?regionPointsPending.get(key).task:null;
 if(!task){
  task=(async()=>{
   if(typeof SUPABASE_URL!=='string'||typeof SUPABASE_PUBLISHABLE_KEY!=='string')throw Error('REGION_POINTS');
   const ctl=new AbortController(),timer=root.setTimeout(()=>ctl.abort(),10000);
   try{
    const res=await root.fetch(SUPABASE_URL+'/rest/v1/rpc/beagu_region_game_points',
     {method:'POST',credentials:'omit',cache:'no-store',signal:ctl.signal,
      headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json',Accept:'application/json'},
      body:JSON.stringify({p_school_ids:ids})});
    if(!res.ok)throw Error('REGION_POINTS');
    const rows=await res.json(),total=regionPointsTotal(Array.isArray(rows)?rows[0]:null,ids.length);
    if(total===null)throw Error('REGION_POINTS');
    return total;
   }finally{root.clearTimeout(timer);}
  })();
  regionPointsPending.set(key,{snapshot,task});
  const release=()=>{if(regionPointsPending.get(key)?.task===task)regionPointsPending.delete(key);};
  void task.then(release,release);
 }
 void task.then(total=>{
  // A directory reload (clearState) invalidates the cached scope.
  if(data===snapshot)regionPointsCache.set(key,total);
  if(host.isConnected&&data===snapshot)show(total);
 }).catch(()=>{if(host.isConnected&&data===snapshot)paint('불러오기 실패');});
}
function loadPublicHistory(current){
 const honor=root.BeaguHonorUI;
 if(!honor?.readPublicHistory)return;
 // Region badges share this public-history load on the region page.
 const historyReady=root.BeaguRegionHonor?.load
  ?root.BeaguRegionHonor.load(current.directory)
  :Promise.resolve().then(()=>honor.readPublicHistory(false));
 void historyReady.catch(()=>{});
}
function appendRegionNotes(a,r,interactive){
 const content=cardContent(r.kind);
 const supplemental=block=>{
  if(interactive)a.append(block);
  else if(block.classList.contains('region-feed-motto'))a.prepend(block);
  else a.querySelector('.region-feed-scores').before(block);
 };
 // Only a province has an official education-office slogan or vision.
 // Reuse the existing vetted motto registry; do not duplicate or invent wording.
 if(content.slogan){
  const motto=root.BeaguRegionExplore?.mottoFor(r.region);
  if(motto){
   const block=node('div','region-feed-motto');
   block.append(node('span','region-feed-motto-label','교육청 '+motto.kind),node('p','region-feed-motto-text',motto.text));
   const source=node('a','region-feed-motto-source','출처');source.href=motto.source;source.target='_blank';source.rel='noopener noreferrer';source.setAttribute('aria-label',motto.office+' '+motto.kind+' 출처 (새 탭)');block.append(source);supplemental(block);
  }
 }
 // Public, reviewed descriptive observations only. The existing Lv.2 numeric
 // analysis in renderTail remains independently gated and unchanged.
 if(content.analysis){
  const feature=node('div','region-feed-strength');
  const statement=node('p','region-feed-strength-text','');
  feature.append(node('span','region-feed-strength-label','배구지수 분석'),statement);
  if(r.kind==='office'){
   const strength=root.BeaguRegionStrengths177?.lookup(r.region,shortOffice(r));
   if(strength?.text){statement.textContent=strength.text;supplemental(feature);}
  }else{
   const task=root.BeaguRegionalStories?.headline(r.region);
   if(task){
    feature.hidden=true;supplemental(feature);
    void task.then(text=>{
     // A stale detached card cannot affect the active feed; no fake finding on fallback.
     if(typeof text==='string'&&text.trim()&&text!==r.region+'의 교직문화 이야기'){
      statement.textContent=text;feature.hidden=false;
      if(!interactive){const link=node('a','region-feed-motto-source','지역분석 더 보기');link.href='survey.html?region='+encodeURIComponent(r.region)+'#tc-region-stories';feature.append(link);}
     }else feature.remove();
    }).catch(()=>feature.remove());
   }
  }
 }
}
function card(r,interactive=true){
 if(interactive&&root.BeaguHomeFeedCard&&(!home||!query.value.trim()&&!doc.getElementById('homeSchoolSearch')?.value.trim())){
  const facts=Object.fromEntries(Object.entries(r.facts||{}).map(([key,fact])=>[key,fact.value]));
  const counts=Object.fromEntries(Object.entries(r.facts||{}).map(([key,fact])=>[key,fact.n]));
  const compact=root.BeaguHomeFeedCard.create({id:r.id,name:r.kind==='office'?r.office:r.kind==='province'?r.region+'교육청':r.name,kind:r.kind,region:r.region,office:r.office,facts,counts,level,onOpen:()=>open(r),likes:regionEngagement(r),regionPoints:true});
  root.BeaguRegionHonor?.mountBadge(compact.heading,r,data?.directory);
  const pointsSlot=compact.card.querySelector('[data-region-game-points]')?.closest('.feed-game-points');
  if(pointsSlot)paintRegionGamePoints(pointsSlot,r);
  if(!home){
   const details=root.BeaguHomeFeedCard.addDetails(compact.card,r.name);
   details.append(node('strong','',r.name+' · 관할 '+r.count.toLocaleString('ko-KR')+'개교'),score(r,compact.card));
   appendRegionNotes(details,r,true);
  }
  return compact.card;
 }
 const a=node('article','school-card school-glory-card region-feed-card');a.dataset.regionFeedCard='1';a.dataset.regionScope=group(r);a.dataset.regionId=r.id;
 const heading=node('div','school-name');
 if(interactive){const title=btn('region-feed-card-title',r.name,()=>open(r));title.setAttribute('aria-label',r.name+' 지역 상세 보기');heading.append(title);}
 else heading.append(node('h2','region-feed-detail-name',r.name));
 root.BeaguRegionHonor?.mountBadge(heading,r,data?.directory);
 heading.append(regionEngagement(r));
 a.append(heading,node('div','school-meta',r.kind==='office'?r.office:r.kind==='province'?'시도교육청 · 전체 학교':'국내 전체 학교'));
 const scores=node('div','region-feed-scores');
 scores.append(score(r));
 const coverage=node('div','region-feed-coverage');coverage.append(metric('관할 학교 수',r.count,'개교',null));
 const points=node('div','glory-fact region-feed-game-points');
 points.dataset.regionGamePoints=r.id;
 points.append(node('span','glory-fact-label','🏆 게임포인트'),node('strong','glory-fact-value','—'),node('small','region-feed-fact-n','소속학교 총합'));
 paintRegionGamePoints(points,r);coverage.append(points);scores.append(coverage);a.append(scores);
 const facts=node('div','glory-facts');
 for(const [label,k,unit,max] of [['평균 남교사 비율','male_teacher_ratio','%',100],['평균 2급 정교사 비율','second_grade_teacher_ratio','%',100]]){const f=r.facts?.[k];facts.append(metric(label,f?.value,unit,null,max));}
 if(interactive)a.append(node('h3','official-school-basics-2026','2026 지역 기본정보'));
 a.append(facts);appendRegionNotes(a,r,interactive);
 if(interactive)a.addEventListener('click',e=>{if(!e.isTrusted||e.defaultPrevented||e.button!==0||e.target.closest('a,button,summary,select,input')||root.getSelection?.()?.toString())return;open(r);});
 return a;
}
function closeSuggestions(){
 if(home)return;
 candidates=[];candidateIndex=-1;suggestionBox.replaceChildren();suggestionBox.hidden=true;query.setAttribute('aria-expanded','false');query.removeAttribute('aria-activedescendant');
}
function chooseSuggestion(r){
 query.value=r.kind==='office'?r.region+' '+shortOffice(r):r.kind==='province'?r.region:NATIONAL_NAME;
 scope=r.kind;restore=null;setFilters();resetCards();closeSuggestions();query.blur();
}
function markCandidate(i){
 candidateIndex=i;const items=[...suggestionBox.querySelectorAll('[role="option"]')];
 items.forEach((b,k)=>b.setAttribute('aria-selected',String(k===i)));
 if(i>=0&&items[i]){query.setAttribute('aria-activedescendant',items[i].id);items[i].scrollIntoView({block:'nearest'});}
 else query.removeAttribute('aria-activedescendant');
}
function renderSuggestions(){
 if(home)return;
 if(!input||!query.value.trim()||doc.activeElement!==query){closeSuggestions();return;}
 candidates=suggestions(rows,query.value);candidateIndex=-1;suggestionBox.replaceChildren();
 candidates.forEach((r,i)=>{const b=btn('region-query-option',r.name,()=>chooseSuggestion(r));b.id='beagu-region-option-'+i;b.setAttribute('role','option');b.setAttribute('aria-selected','false');b.tabIndex=-1;b.addEventListener('pointerdown',e=>e.preventDefault());root.BeaguRegionHonor?.mountPreview(b,r,data?.directory);suggestionBox.append(b);});
 suggestionBox.hidden=!candidates.length;query.setAttribute('aria-expanded',String(!!candidates.length));query.removeAttribute('aria-activedescendant');
}
function setFilters(){
 filters.replaceChildren();
 if(home){filters.hidden=true;return;}
 for(const [k,label] of [['office','교육지원청'],['province','교육청'],['national',NATIONAL_NAME]]){
  const b=btn('region-scope-chip','',()=>{scope=k;query.value='';restore=null;closeSuggestions();setFilters();resetCards();});b.dataset.scope=k;b.setAttribute('aria-pressed',String(k===scope));b.append(node('span','',label));filters.append(b);
 }
}
function append(count=PAGE){
 if(home&&root.BeaguHomeTopicRows?.isActive())return;
 if(busy||!visible()||!input||host.hidden||legacyMode||route())return;
 if(level>0&&(!activeToken||activeToken!==session())){clearState();queue();return;}
 const drawn=[];let added=0;while(cursor<view.length&&added<count){const r=view[cursor++];if(seen.has(r.id))continue;seen.add(r.id);const entry=card(r);grid.append(entry);drawn.push(entry);added++;}
 const generation=seq;if(home)root.BeaguHomeFeedCard?.hydrate(drawn,'region',()=>generation===seq&&visible());
 more.textContent='더 많은 지역 둘러보기';more.hidden=cursor>=view.length;status.textContent=!view.length?'검색된 지역이 없습니다. 지역명을 다시 확인해 주세요.':more.hidden&&cursor>PAGE?'지역 '+view.length.toLocaleString('ko-KR')+'곳을 모두 살펴봤어요.':'';arm();
}
function publishTopicRows(keep){
 const shelves=root.BeaguHomeTopicRows;
 if(!home||!shelves?.isActive()||!input||!data)return false;
 stop();more.hidden=true;status.textContent='';
 const plans=shelves.regionTopics({profiles:data.profiles,directory:data.directory,basics:input.basics,volleyball:input.volleyball,history:h.read(),level,seed:root.BeaguUnifiedDiscovery?.recommendationSeed?.(h.seed())||h.seed()},similar);
 const pools=new Map(plans.map(p=>[p.id,{entries:root.BeaguUnifiedDiscovery?.orderRecommendations?.('region',p.entries)||p.entries,cursor:0}]));
 const generation=seq,snapshot=data,signed=activeToken;
 shelves.publish('region',{
  topics:plans.map(({entries,...p})=>({...p,total:entries.length})),
  draw(id,count,target){
   const pool=pools.get(id);
   if(!pool||generation!==seq||snapshot!==data||!shelves.isActive()||!visible()||!input||busy)return {added:0,remaining:0};
   if(level>0&&(!signed||signed!==activeToken||signed!==session())){clearState();queue();return {added:0,remaining:0};}
   const drawn=[];let added=0;const take=Math.max(1,Math.min(12,Math.floor(count)||4));
   while(pool.cursor<pool.entries.length&&added<take){const r=pool.entries[pool.cursor++];if(seen.has(r.id))continue;seen.add(r.id);const entry=card(r);grid.append(entry,target);drawn.push(entry);added++;}
   root.BeaguHomeFeedCard?.hydrate(drawn,'region',()=>generation===seq&&snapshot===data&&visible());
   return {added,remaining:pool.entries.slice(pool.cursor).filter(r=>!seen.has(r.id)).length};
  }
 },keep===true);
 return true;
}
function resetCards(){
 view=home?homeMatches(rows,scope,query.value,doc.documentElement.dataset.unifiedMode):filtered(rows,scope,query.value);
 if(home&&!query.value.trim())view=root.BeaguUnifiedDiscovery?.orderRecommendations?.('region',view)||view;
 cursor=0;seen.clear();const p=restore;restore=null;
 // v2.02.30c: 넓은 화면 주제 행 모드에서는 통합 그리드를 비우지 않는다 — 학교 피드가 그린 행을 깜빡이지 않는다.
 if(home&&root.BeaguHomeTopicRows?.isActive()){publishTopicRows();return;}
 grid.replaceChildren();if(publishTopicRows())return;append(p?Math.max(PAGE,p.count):PAGE);if(p)root.requestAnimationFrame(()=>root.requestAnimationFrame(()=>root.scrollTo(0,p.y)));
}
function section(title,minimum){
 const s=node('section','region-detail-section'),line=node('div','region-detail-section-title');line.append(node('h2','',title),node('span','region-detail-level','Lv.'+minimum));s.append(line);return s;
}
function lock(s,message){s.append(node('p','region-detail-note',message));const link=node('a','region-detail-upgrade','열람 레벨 안내 ›');link.href='levels.html';s.append(link);}
async function renderNationalSchools(r){
 if(!input||!data||!visible()||route()!==r.id||detailTab!=='schools')return;
 if(level>0&&(!activeToken||activeToken!==session())){clearState();queue();return;}
 const request=++aggregateRequest,snapshot=data,tier=level,token=session();
 const definitions=r.kind==='national'?AGGREGATE_SORTS.concat(NATIONAL_REMOTE_SORTS):AGGREGATE_SORTS.concat(SCOPED_REMOTE_SORTS);
 const def=definitions.find(d=>d[0]===aggregateSort&&d[2]<=tier)||AGGREGATE_SORTS[0];
 if(aggregateSort!==def[0]){aggregateSort=def[0];aggregateDirection='asc';schoolPage=0;}
 if(def[0]==='promotion_designation')aggregateDirection='desc';
 let controls=aggregate.querySelector('.region-aggregate-sort');
 if(!controls){
  controls=node('div','region-aggregate-sort');
  const label=node('label','region-aggregate-sort-title','정렬 기준');label.htmlFor='beaguAggregateSort';
  const select=node('select','region-aggregate-sort-select');select.id='beaguAggregateSort';select.setAttribute('aria-controls','beaguRegionSchoolResults');
  select.addEventListener('change',()=>{
   const chosen=definitions.find(d=>d[0]===select.value&&d[2]<=level);
   if(!chosen){select.value=aggregateSort;return;}
   aggregateSort=chosen[0];aggregateDirection=chosen[4]===null?'asc':'desc';schoolPage=0;void renderNationalSchools(r);
  });
  const direction=btn('region-aggregate-direction','',()=>{
   if(aggregateSort==='promotion_designation')return;
   aggregateDirection=aggregateDirection==='asc'?'desc':'asc';schoolPage=0;void renderNationalSchools(r);
  });direction.setAttribute('aria-controls','beaguRegionSchoolResults');
  const line=node('div','region-aggregate-sort-line');line.append(select,direction);
  const count=node('p','region-aggregate-count region-detail-note');count.setAttribute('role','status');count.setAttribute('aria-live','polite');count.setAttribute('aria-atomic','true');
  const content=node('div','region-aggregate-results');content.id='beaguRegionSchoolResults';content.tabIndex=-1;
  controls.append(label,line,count);aggregate.replaceChildren(controls,content);
 }
 const select=controls.querySelector('select'),direction=controls.querySelector('button'),count=controls.querySelector('[role="status"]'),content=aggregate.querySelector('.region-aggregate-results');
 if(select.dataset.sortTier!==String(tier)+'|'+r.kind){
  select.replaceChildren();
  const groups=[['학교 기본정보',['address','school_name']],['교직문화',['beagu_percentile_2026','beagu_percentile_mean']],['학생 환경',['student_count','housing_price_won']],['교사 구성',['junior_teacher_ratio','male_teacher_ratio','september_participation_rate','promotion_designation']],['이용자 반응',['game_points','view_count','like_count']]];
  for(const [title,keys] of groups){
   const group=node('optgroup','');group.label=title;
   for(const key of keys){const d=definitions.find(x=>x[0]===key);if(!d)continue;const option=node('option','',d[1]+(d[2]>tier?' (Lv.'+d[2]+'부터)':''));option.value=d[0];option.disabled=d[2]>tier;group.append(option);}
   select.append(group);
  }
  select.dataset.sortTier=String(tier)+'|'+r.kind;
 }
 select.value=aggregateSort;direction.disabled=aggregateSort==='promotion_designation';direction.textContent=direction.disabled?'확인 자료 우선':aggregateDirection==='asc'?'↑ 오름차순':'↓ 내림차순';
 direction.setAttribute('aria-label',direction.disabled?'승진 가산점 확인 자료 우선':aggregateDirection==='asc'?'현재 오름차순, 내림차순으로 전환':'현재 내림차순, 오름차순으로 전환');
 const requestedPage=schoolPage,requestedDirection=aggregateDirection;
 const current=()=>request===aggregateRequest&&snapshot===data&&tier===level&&visible()&&route()===r.id&&detailTab==='schools'&&aggregate.contains(controls)&&token===session()&&(tier===0||token&&token===activeToken);
 // Keep the selector and direction button mounted so keyboard focus is preserved.
 const focusWasInResults=content.contains(doc.activeElement);
 let rows,total,valid;
 if(NATIONAL_REMOTE_SORTS.includes(def)){
  count.textContent='전국 학교 정렬 중…';content.setAttribute('aria-busy','true');content.replaceChildren();
  if(focusWasInResults)content.focus({preventScroll:true});
  let timer;
  try{
   const read=tier===0?root.BeaguSchoolLikes?.search({scope:'national',sort:def[0],direction:requestedDirection,page:requestedPage,summary:false}):root.BeaguNationalRank?.read(def[0],requestedDirection,requestedPage);
   const response=await Promise.race([Promise.resolve(read),new Promise((_,reject)=>{timer=root.setTimeout(()=>reject(Error('NATIONAL_RANK_TIMEOUT')),20000);})]);
   if(!current())return;
   const result=validateNationalRank(response,def,requestedPage,requestedDirection);({rows,total,valid}=result);
   const lastPage=Math.max(0,Math.ceil(total/20)-1);
   if(schoolPage>lastPage){schoolPage=lastPage;void renderNationalSchools(r);return;}
  }catch(e){
   if(current()){
    count.textContent='정렬 자료를 불러오지 못했습니다. 다시 시도하거나 다른 기준을 선택해 주세요.';
    const retry=btn('region-feed-return','다시 시도',()=>void renderNationalSchools(r));content.replaceChildren(retry);content.setAttribute('aria-busy','false');
    if(focusWasInResults)retry.focus({preventScroll:true});
   }
   return;
  }finally{root.clearTimeout(timer);}
 }else if(SCOPED_REMOTE_SORTS.includes(def)){
  count.textContent='소속 학교 정렬 중…';content.setAttribute('aria-busy','true');content.replaceChildren();
  if(focusWasInResults)content.focus({preventScroll:true});
  let timer;
  try{
   if(def[0]==='game_points'){
    if(typeof root.BeaguSchoolGamePoints?.readTotals!=='function')throw Error('GAME_POINTS_UNAVAILABLE');
    const all=scopedSchools(data.directory,r);
    const totals=await Promise.race([root.BeaguSchoolGamePoints.readTotals(all.map(x=>x.id)),new Promise((_,reject)=>{timer=root.setTimeout(()=>reject(Error('GAME_POINTS_TIMEOUT')),20000);})]);
    if(!current())return;
    const sign=requestedDirection==='asc'?1:-1;
    const sorted=all.map(school=>({school,value:Number.isSafeInteger(totals.get(school.id))?totals.get(school.id):null}));
    sorted.sort((a,b)=>{if(a.value===null&&b.value!==null)return 1;if(b.value===null&&a.value!==null)return -1;return (a.value!==null&&b.value!==null?sign*(a.value-b.value):0)||a.school.name.localeCompare(b.school.name,'ko')||a.school.id.localeCompare(b.school.id);});
    total=sorted.length;valid=sorted.filter(x=>x.value!==null).length;
    schoolPage=Math.max(0,Math.min(schoolPage,Math.max(0,Math.ceil(total/20)-1)));
    rows=sorted.slice(schoolPage*20,schoolPage*20+20);
   }else{
    if(typeof root.BeaguRegionRank?.read!=='function')throw Error('REGION_RANK_UNAVAILABLE');
    const response=await Promise.race([root.BeaguRegionRank.read(r.region,r.office||'',def[0],requestedDirection,requestedPage),new Promise((_,reject)=>{timer=root.setTimeout(()=>reject(Error('REGION_RANK_TIMEOUT')),20000);})]);
    if(!current())return;
    if(!response||!Array.isArray(response.schools)||!Number.isSafeInteger(response.total)||response.total<0||response.sort!==def[0]||(response.direction||requestedDirection)!==requestedDirection||response.page!==requestedPage)throw Error('INVALID_REGION_RANK');
    const isDesignated=id=>{if(typeof root.BeaguSchoolSearchCard?.promotionDesignation2026==='function')return !!root.BeaguSchoolSearchCard.promotionDesignation2026(id);const map=root.BeaguHomeTopicRows?.promotionDesignation;return !!(map&&Object.prototype.hasOwnProperty.call(map,id));};
    const valueOf=row=>{
     if(def[0]==='address')return typeof row.address==='string'&&row.address.trim()?row.address.trim():null;
     if(def[0]==='promotion_designation')return isDesignated(row.school_id)?1:null;
     const raw=row[def[0]],n=Number(raw);
     return raw!==null&&raw!==undefined&&Number.isFinite(n)&&n>=0&&n<=def[4]?n:null;
    };
    rows=response.schools.map(row=>({school:{id:row.school_id,name:row.school_name,region:row.sido_standard||r.region,office:row.support_office||r.office||'',establishment:row.establishment||''},value:valueOf(row)}));
    total=response.total;valid=null;
    const lastPage=Math.max(0,Math.ceil(total/20)-1);
    if(schoolPage>lastPage){schoolPage=lastPage;void renderNationalSchools(r);return;}
   }
  }catch(e){
   if(current()){
    count.textContent='정렬 자료를 불러오지 못했습니다. 다시 시도하거나 다른 기준을 선택해 주세요.';
    const retry=btn('region-feed-return','다시 시도',()=>void renderNationalSchools(r));content.replaceChildren(retry);content.setAttribute('aria-busy','false');
    if(focusWasInResults)retry.focus({preventScroll:true});
   }
   return;
  }finally{root.clearTimeout(timer);}
 }else{
  const result=aggregateSortRows(scopedSchools(data.directory,r),input.basics,input.historyIndex,tier,aggregateSort,requestedDirection);
  total=result.rows.length;valid=result.valid;schoolPage=Math.max(0,Math.min(schoolPage,Math.max(0,Math.ceil(total/20)-1)));rows=result.rows.slice(schoolPage*20,schoolPage*20+20);
 }
 if(!current())return;
 const pages=Math.max(1,Math.ceil(total/20));
 count.textContent='전체 '+total.toLocaleString('ko-KR')+'개교 · '+(schoolPage+1)+' / '+pages+'페이지'+((def[4]!==null||def[0]==='address')&&Number.isSafeInteger(valid)?' · 자료 확인 '+valid.toLocaleString('ko-KR')+'개교':'');
 const items=node('div','region-detail-school-list');
 for(const {school,value} of rows){
  const entry=schoolCardEntry(school,value,def);
  items.append(entry);
 }
 const nav=node('nav','region-detail-page');nav.setAttribute('aria-label',r.name+' 소속학교 페이지');
 const move=delta=>{schoolPage+=delta;void renderNationalSchools(r);};
 const before=btn('','이전',()=>move(-1)),after=btn('','다음',()=>move(1));before.disabled=schoolPage===0;after.disabled=schoolPage>=pages-1;
 nav.append(before,node('span','',(schoolPage+1)+' / '+pages),after);
 const note=node('p','region-detail-note',def[0]==='beagu_percentile_mean'?'2023~2025년의 공개 백분위 평균으로 정렬합니다. 자료가 없는 학교는 마지막에 표시합니다.':def[4]!==null||def[0]==='address'?'자료가 없는 학교는 마지막에 표시합니다.':'학교카드를 누르면 학교 상세로 이동합니다.');
 content.replaceChildren(note,...(total?[items]:[node('p','region-detail-note','표시할 소속학교가 없습니다.')]),nav);content.setAttribute('aria-busy','false');
 if(def[0]==='like_count')items.dataset.likeOrder=requestedDirection;
 addSchoolHearts(items);
 if(focusWasInResults)content.focus({preventScroll:true});
}
function schoolCardEntry(school,value,def){
 const canonical=root.BeaguSchoolSearchCard;
 if(canonical?.createCard&&canonical?.percentiles){
  const basics=input.basics?.get(school.id)||{};
  const entry=input.historyIndex?.get(school.id);
  const recorded=['2023','2024','2025'].filter((y,i)=>finite(entry?.percentiles?.[i]));
  const panel=canonical.percentiles({schoolId:school.id,publicValues:root.BeaguPublic?.values?.(entry)||[],statuses:entry?.statuses||[],recordedYears:recorded,locked:level===0,viewerTier:level});
  const full={...basics,school_id:school.id,school_name:school.name,sido:school.region,sido_standard:school.region,support_office:school.office,establishment:school.establishment,
   junior_teacher_ratio:basics.second_grade_teacher_ratio};
  if(def[0]==='game_points'&&Number.isSafeInteger(value))full.game_points=value;
  const {card}=canonical.createCard(full,{level,percentile:panel,sortBy:def[0],directDetail:true,compactFacts:true,feed:true});
  card.dataset.feedCard='school';card.classList.add('region-detail-school-card');
  if(def[0]!=='school_name'){
   const badge=node('div','region-aggregate-sort-badge',def[1]+' '+(value===null||value===undefined?'자료 없음':def[0]==='promotion_designation'?'가산점 확인':def[0]==='housing_price_won'?canonical.formatHousingPrice(value):def[0]==='address'?value:fmt(value,def[4])+def[3]));
   card.prepend(badge);
  }
  return card;
 }
 const a=node('a','region-detail-school',school.name);a.href='school-report.html?school_id='+encodeURIComponent(school.id);
 const entry=node('div','');entry.dataset.schoolId=school.id;entry.append(a,node('small','',school.region+(school.office?' · '+school.office:'')));
 // Degraded fallback (canonical card script absent) keeps the sort value
 // visible, matching the badge on the canonical card.
 if(def[0]==='address')entry.append(node('small','',value??'주소 미확인'));
 else if(def[4]!==null)entry.append(node('strong','region-aggregate-rank-value',value===null||value===undefined?'자료 없음':def[0]==='promotion_designation'?'가산점 확인':def[0]==='housing_price_won'&&canonical?.formatHousingPrice?canonical.formatHousingPrice(value):fmt(value,def[4])+def[3]));
 return entry;
}
function addSchoolHearts(items){
 for(const reader of [root.BeaguSchoolLikes,root.BeaguSchoolViewCounts,root.BeaguSchoolGamePoints])
  if(reader?.refreshCards)void Promise.resolve().then(()=>reader.refreshCards(items)).catch(()=>{});
}
function renderAggregate(r){void renderNationalSchools(r);}
let officeSort='name',provinceSort='name';
function renderOffices(r){
 const roster=root.BeaguOfficeRoster;
 const wrap=node('section','region-detail-offices');
 if(!roster){aggregate.replaceChildren(node('p','region-detail-note','교육지원청 명부를 불러오지 못했습니다.'));return;}
 const national=r.kind==='national',tab=detailTab,isProvinceList=tab==='provinces';
 const offices=national?nationalRows(data.profiles,tab,roster):officesOf(data.directory,r.region,input.historyIndex,roster);
 const total=offices.reduce((n,o)=>n+o.count,0);
 const other=r.count-total;
 const countText=(isProvinceList?'소속 시·도교육청 ':'소속 교육지원청 ')+offices.length+'곳 · 소속 학교 '+fmt(total)+'개교';
 wrap.append(node('p','region-office-summary',countText));
 if(other)wrap.append(node('p','region-detail-note',r.region+' 전체 '+fmt(r.count)+'개교 중 '+(r.region==='세종'?'본청 관할 ':'지원청 소속 외 ')+fmt(other)+'개교'));
 const jurisdiction=national?[]:roster.byProvinceCode(roster.provinceCode(r.region));
 if(jurisdiction.length>offices.length){
  const peer=jurisdiction.find(x=>x.region!==r.region)?.region,profile=data.profiles.get(C.regionKey(peer));
  const note=node('p','region-detail-note','통합 관할 '+jurisdiction.length+'곳 중 '+r.region+' 기준입니다. ');
  if(profile)note.append(btn('region-office-peer',peer+' 소속 보기',()=>{open(profile);header.querySelector('[data-region-tab="offices"]')?.click();}));
  wrap.append(note);
 }
 if(!offices.length){
  wrap.append(node('p','region-detail-note','하위 교육지원청이 없습니다. 소속학교 탭에서 학교를 확인하세요.'));
  aggregate.replaceChildren(wrap);return;
 }
 const label=node('label','region-aggregate-sort-title','정렬 기준');label.htmlFor='beaguOfficeSort';
 const select=node('select','region-aggregate-sort-select');select.id='beaguOfficeSort';
 const list=node('div','region-detail-office-list');list.id='beaguOfficeResults';
 select.setAttribute('aria-controls',list.id);
 const options=[['name','이름 가나다순'],['desc','소속 학교 많은 순'],['asc','소속 학교 적은 순']];
 if(level>=1)options.push(['mean','평균 배구지수 높은 순']);
 for(const [v,title] of options){const option=node('option','',title);option.value=v;select.append(option);}
 const previous=isProvinceList?provinceSort:officeSort;
 select.value=options.some(([v])=>v===previous)?previous:'name';
 function draw(){
  if(!data||route()!==r.id||detailTab!==tab||data.profiles.get(r.id)!==r)return;
  if(level>0&&(!activeToken||activeToken!==session())){clearState();queue();return;}
  const order=select.value;
  if(isProvinceList)provinceSort=order;else officeSort=order;
  const rows=offices.slice();
  // Stable sort preserves 가나다 order for equal counts and missing scores.
  if(order==='desc'||order==='asc')rows.sort((a,b)=>(a.count-b.count)*(order==='asc'?1:-1));
  if(level>=1&&order==='mean')rows.sort((a,b)=>(a.mean===null)-(b.mean===null)||(b.mean??0)-(a.mean??0));
  list.replaceChildren();
  for(const o of rows){
   const profile=data.profiles.get(o.id||C.regionKey(r.region,o.office)),title=o.label||o.office;
   if(!profile)continue;
   const b=regionLink(profile.id,'','region-detail-office-card');
   if(o.officeCode)b.dataset.officeCode=o.officeCode;
   b.append(node('strong','',title),node('span','region-office-count','소속 '+fmt(o.count)+'개교'),
    node('small','',level>=1?(o.mean===null?'2023~2025 평균 자료 없음':'2023~2025 평균 '+o.mean.toFixed(1)+'% · 유효 '+o.valid+'개교'):'평균 배구지수는 Lv.1부터'));
   b.setAttribute('aria-label',title+' 상세 보기 · 소속 '+o.count+'개교');
   list.append(b);
  }
 }
 select.addEventListener('change',draw);
 const line=node('div','region-aggregate-sort-line');line.append(label,select);
 wrap.append(line,list);aggregate.replaceChildren(wrap);draw();
}
function regionLink(id,label,cls){
 const a=node('a',cls,label);
 a.href='#region-detail='+encodeURIComponent(id);
 if(id===route())a.setAttribute('aria-current','page');
 a.addEventListener('click',e=>{
  if(e.button!==0||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
  e.preventDefault();
  if(id===route()){header.scrollIntoView({block:'start'});return;}
  const target=data?.profiles.get(id);if(target)open(target);
 });
 return a;
}
function breadcrumb(r){
 const nav=node('nav','region-detail-breadcrumb');nav.setAttribute('aria-label','상위 지역');
 breadcrumbParts(r).forEach((part,i)=>{
  if(i){const sep=node('span','region-detail-breadcrumb-sep','›');sep.setAttribute('aria-hidden','true');nav.append(sep);}
  nav.append(regionLink(part.id,part.label,'region-detail-breadcrumb-link'+(part.id===r.id?' region-detail-breadcrumb-current':'')));
 });
 return nav;
}
// ---- 2026 지역분석 데이터·화면 (v2.02.17) ----
const analysis2026Cache=new Map();
function analysis2026Fetch(kind,params){
 const cacheKey=kind+'|'+JSON.stringify(params);
 if(analysis2026Cache.has(cacheKey))return analysis2026Cache.get(cacheKey);
 const job=(async()=>{
  if(typeof SUPABASE_URL!=='string'||typeof SUPABASE_PUBLISHABLE_KEY!=='string'||!SUPABASE_PUBLISHABLE_KEY||typeof root.fetch!=='function')throw Error('ANALYSIS_2026_CONFIG');
  const url=new URL(SUPABASE_URL+'/rest/v1/'+ANALYSIS_2026_TABLES[kind]);
  for(const key of Object.keys(params))url.searchParams.set(key,params[key]);
  const response=await root.fetch(url.href,{method:'GET',cache:'no-store',credentials:'omit',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,Accept:'application/json'}});
  if(!response.ok)throw Error('ANALYSIS_2026_HTTP_' + response.status);
  return response.json();
 })().catch(error=>{analysis2026Cache.delete(cacheKey);throw error;});
 analysis2026Cache.set(cacheKey,job);
 return job;
}
function questionBadge2026(row){
 if(row.schoolsOnly)return '유효 '+fmt(row.nSchools)+'개교';
 if(row.measure==='ordinal')return '평균 '+row.mean.toFixed(1)+'점';
 if(row.measure==='time')return '평균 '+row.meanLabel;
 const top=row.options[0];
 return top?String(top.label)+' '+top.share.toFixed(1)+'%':'보기 자료 없음';
}
function rowDetail2026(row){
 const detail=node('div','region-q-detail');
 if(row.schoolsOnly)return detail;
 if(row.measure==='ordinal'){
  const line=node('p','region-q-meanline');
  line.append(node('strong','','평균 '+row.mean.toFixed(1)+'점'),node('span','',' / '+row.scale+'점 만점'));
  if(row.meanLabel)line.append(node('span','region-q-nearest',' · 가장 가까운 보기: '+row.meanLabel));
  detail.append(line);
 }else if(row.measure==='time'){
  const line=node('p','region-q-meanline');
  line.append(node('strong','','평균 '+row.meanLabel),node('span','',row.questionId==='Q19'?' · 출근 시각 평균':' · 퇴근 시각 평균'));
  detail.append(line);
 }else if(row.options.length){
  const list=node('ol','region-q-options');
  for(const o of row.options){
   const li=node('li','region-q-option'),bar=node('span','region-q-opt-bar'),fill=node('i','');
   fill.style.width=Math.max(0,Math.min(100,o.share)).toFixed(1)+'%';bar.append(fill);
   li.append(node('span','region-q-opt-label',o.label),node('span','region-q-opt-pct',o.share.toFixed(1)+'%'),node('span','region-q-opt-count',fmt(o.count)),bar);
   list.append(li);
  }
  detail.append(list);
 }
 const meta=node('p','region-q-meta');
 meta.append(node('span','',(row.measure==='multi'||row.measure==='choice'?'응답 ':'유효 응답 ')+fmt(row.n)+'명 · 유효 '+fmt(row.nSchools)+'개교'));
 if(row.lowSample)meta.append(node('span','region-sample-tag','소표본'));
 detail.append(meta);
 return detail;
}
function questionBlock2026(q){
 const box=node('details','region-q-item'),summary=node('summary','region-q-summary');
 summary.append(node('span','region-q-title',q.questionId+'. '+q.title));
 const single=q.rows.length===1&&q.rows[0].rowIdx<0?q.rows[0]:null;
 summary.append(node('span','region-q-badge',single?questionBadge2026(single):q.rows.length+'개 항목'));
 box.append(summary);
 const body=node('div','region-q-body');
 for(const row of q.rows){
  if(row.rowIdx>=0){
   const sub=node('div','region-q-subrow'),head=node('div','region-q-subhead');
   head.append(node('span','region-q-sublabel',(row.rowIdx+1)+'. '+(row.rowLabel||'')),node('span','region-q-badge',questionBadge2026(row)));
   sub.append(head,rowDetail2026(row));body.append(sub);
  }else body.append(rowDetail2026(row));
 }
 box.append(body);
 return box;
}
function analysis2026StageBlock(stage){
 const box=node('details','region-q-stage'),summary=node('summary','region-q-stage-summary');
 summary.append(node('span','',stage.title),node('small','',stage.questions.length+'문항'));
 box.append(summary);
 const list=node('div','region-q-list');
 for(const item of stage.questions)list.append(questionBlock2026(item));
 box.append(list);
 return box;
}
function renderAnalysis2026(host,r){
 const own=analysis2026RegionKey(r);
 if(!own)return;
 const refs=analysis2026Refs(r),keys=[own,...refs];
 const generation=seq,snapshot=data,tier=level,signed=activeToken;
 const current=()=>generation===seq&&data===snapshot&&host.isConnected&&visible()&&tier===level&&signed&&signed===activeToken&&signed===session();

 const domainBlock=node('section','region-analysis-2026-block');domainBlock.id='regionAnalysis2026Domain';
 const domainHead=node('div','region-analysis-2026-head');domainHead.append(node('h3','','2026년 분야별지수'));
 const domainNote=node('p','region-detail-note','2026년 조사 한 해의 분야별지수입니다. 0~100점 참고값으로 높을수록 해당 항목의 교사 부담이 크고, 학교별 값의 동일 가중 평균(결측 제외)입니다. 유효 학교 5개교 미만은 소표본으로 표시합니다. 2026년에만 있는 지수라 2023~2025년 역대 지수와 직접 비교하지 않습니다.');
 const domainStatus=node('p','region-detail-note region-analysis-2026-status','불러오는 중…');
 const domainGrid=node('div','region-domain-grid');
 domainBlock.append(domainHead,domainNote,domainStatus,domainGrid);

 const qBlock=node('section','region-analysis-2026-block');qBlock.id='regionAnalysis2026Questions';
 const qHead=node('div','region-analysis-2026-head');qHead.append(node('h3','','2026 문항별 응답'));
 const qNote=node('p','region-detail-note','2026년 조사 문항의 지역 응답입니다. 순서형 보기는 보기 번호(1~n점) 평균과 가장 가까운 보기, 다중선택·비순서 단일선택은 선택 비율 상위 5개 보기입니다(동률은 설문 보기 순서 우선). 잘 모르겠다·판단하기 어렵다·기타·담임교사가 아니다 등 비내용 응답은 평균·비율에서 뺐고, n은 그 분모인 유효 응답 수입니다. 소표본은 유효 응답 15명 미만 또는 유효 5개교 미만입니다. Q31·Q50·Q51은 공개하지 않으며, 2025년 이하 자료와 섞지 않은 2026년 값입니다.');
 const qStatus=node('p','region-detail-note region-analysis-2026-status','불러오는 중…');
 const qStages=node('div','region-q-stages');
 qBlock.append(qHead,qNote,qStatus,qStages);
 host.append(domainBlock,qBlock);

 analysis2026Fetch('domain',{select:'region_key,domain_key,domain_label,meaning,n_schools,avg_value,low_sample',region_key:'in.('+keys.map(k=>'"'+k.replace(/"/g,'')+'"').join(',')+')',order:'domain_key.asc'})
  .then(rows=>{
   if(!current())return;
   const model=analysis2026DomainModel(rows,keys),ownMap=model.get(own),national=model.get('national');
   if(!ownMap){domainStatus.textContent='이 지역의 2026년 분야별지수 자료가 아직 없습니다.';return;}
   domainStatus.remove();
   for(let i=1;i<=8;i++){
    const key='D26R4_0'+i,item=ownMap.get(key)||null;
    const label=(item&&item.label)||national?.get(key)?.label||ANALYSIS_2026_DOMAIN_LABELS[i-1];
    const meaning=(item&&item.meaning)||national?.get(key)?.meaning||'';
    const box=node('article','region-domain-card');
    box.append(node('h3','',label));
    if(meaning)box.append(node('small','region-domain-meaning',meaning));
    box.append(node('strong','region-domain-value',item?item.value.toFixed(1)+'점':'자료 없음'));
    if(item){
     box.append(node('small','region-detail-note','유효 '+fmt(item.n)+'개교'));
     if(item.lowSample)box.append(node('small','region-sample-tag','소표본'));
    }
    for(const ref of refs){
     const refItem=model.get(ref)?.get(key)||null,line=node('div','region-domain-ref');
     line.append(node('span','',ref==='national'?'대한민국':r.region+' 전체'),node('span','',refItem?refItem.value.toFixed(1)+'점 · '+fmt(refItem.n)+'개교':'자료 없음'));
     if(item&&refItem){
      const delta=Math.round((item.value-refItem.value)*10)/10;
      line.append(node('small','region-domain-delta','차이 '+(delta>0?'+':'')+delta.toLocaleString('ko-KR',{maximumFractionDigits:1})+'점'));
     }
     box.append(line);
    }
    domainGrid.append(box);
   }
  })
  .catch(()=>{if(current())domainStatus.textContent='2026 분야별지수 자료를 불러오지 못했습니다.';});

 Promise.all([
  analysis2026Fetch('question',{select:'question_id,row_idx,stage,question_title,row_label,measure_kind,n_responses,n_answered,n_schools,mean_value,mean_label,scale,low_sample',region_key:'eq.'+own,order:'stage.asc,question_id.asc,row_idx.asc'}),
  analysis2026Fetch('option',{select:'question_id,row_idx,option_rank,option_label,count,share_pct',region_key:'eq.'+own,order:'question_id.asc,row_idx.asc,option_rank.asc'})
 ]).then(([questions,options])=>{
  if(!current())return;
  const stages=analysis2026QuestionModel(questions,options);
  if(!stages.length){qStatus.textContent='이 지역의 2026년 문항 응답 자료가 아직 없습니다.';return;}
  qStatus.remove();
  for(const stage of stages)qStages.append(analysis2026StageBlock(stage));
 }).catch(()=>{if(current())qStatus.textContent='2026 문항별 응답 자료를 불러오지 못했습니다.';});
}

function renderAnalysis(r){
 const analysis=section('지역분석',2);
 analysis.classList.add('region-detail-analysis');
 if(level!==2||!activeToken||activeToken!==session())lock(analysis,'Lv.2부터 지역분석을 열람할 수 있어요.');
 else{
  const rows=analysisRows(data.profiles,r,level),grid=node('div','region-analysis-grid');
  function metricBox(item,empty){
   const box=node('article','region-analysis-metric'),own=item.selected;
   const display=entry=>(item.key==='history'?entry.value.toFixed(1):fmt(entry.value,item.unit==='명'?100000:100))+item.unit;
   box.append(node('h3','',item.label),node('strong','region-analysis-value',own?display(own):empty));
   if(own)box.append(node('small','region-detail-note','유효 '+own.n+'개교'));
   for(const comparison of item.comparisons){
    const ref=comparison.reference,delta=comparison.difference;
    const line=node('div','region-analysis-reference');
    line.append(node('span','',comparison.name),node('span','',ref?display(ref)+' · '+ref.n+'개교':empty));
    if(delta!==null)line.append(node('small','region-analysis-delta','차이 '+(delta>0?'+':'')+delta.toLocaleString('ko-KR',{maximumFractionDigits:1})+(item.unit==='%'?'%p':'명')));
    box.append(line);
   }
   return box;
  }
  const item=rows.find(entry=>entry.key==='history');
  if(item){
   const box=metricBox(item,'확인 중');
   box.classList.add('region-history-summary');
   grid.append(node('h3','','역대자료'),box);
   loadPeriod(box,[r.id,...item.comparisons.map(c=>c.id)],(means,empty)=>{
    const row=analysisRows(data.profiles,r,level,means).find(entry=>entry.key==='history');
    if(row){
     const updated=metricBox(row,empty);
     updated.classList.add('region-history-summary');
     box.replaceWith(updated);
    }
   });
   // Annual school means are separate from the multi-year mean above.
   // Keep unpublished years empty, even when the period includes 2026.
   const regional=r.kind==='province'||r.kind==='office';
   const entries=regional?annualRegionEntries(r,level,input.historyFailed):[2023,2024,2025,2026].map((year,i)=>{
    const point=r.years?.[i];
    return point?.n>=5&&finite(point.value)
     ?{year,value:point.value,status:'value'}
     :{year,value:null,status:'자료 없음'};
   });
   const markup=root.BeaguCardReportAnalysis?.historyMarkup(entries,{regionAnnual:regional});
   if(markup){
    const plot=node('div','region-history-plot');
    plot.innerHTML=markup;
    if(regional)plot.append(node('p','region-detail-note','연도마다 조사 문항과 집계 학교가 달라 증감은 표시하지 않습니다. 2026년은 별도 연간 집계가 없어 비워 두었습니다.'));
    grid.append(plot);
   }
  }
  grid.append(node('h3','','2026년 자료'));
  for(const metric of rows)if(metric.key!=='history')grid.append(metricBox(metric,'자료 없음'));
  analysis.append(grid);
  const analysis2026=node('div','region-analysis-2026');
  if(r.kind==='office'||r.kind==='province'){
   const basics=root.BeaguRegionBasics?.render({
    schools:scopedSchools(data.directory,r),basics:input.basics,total:r.count,level,asOf:input.asOf
   });
   if(basics)analysis.append(basics);
   analysis.append(analysis2026);renderAnalysis2026(analysis2026,r);
   const jump=node('nav','region-analysis-nav');jump.setAttribute('aria-label','분석 항목 바로가기');
   for(const [label,target] of [['기본사항',basics],['연도별 지수',grid.querySelector('.region-history-plot')],['2026 분야별지수',analysis2026.querySelector('#regionAnalysis2026Domain')],['2026 문항별 응답',analysis2026.querySelector('#regionAnalysis2026Questions')]]){
    if(!target)continue;
    target.tabIndex=-1;target.setAttribute('aria-label',label);
    const link=btn('region-analysis-jump',label,()=>{
     target.focus({preventScroll:true});target.scrollIntoView({block:'start'});
    });
    jump.append(link);
   }
   if(jump.childElementCount>1)analysis.querySelector('.region-detail-section-title').after(jump);
  }else{analysis.append(analysis2026);renderAnalysis2026(analysis2026,r);}
 }
 return analysis;
}
function renderSimilarFeed(r,sim){
 if(!data||!input||(level>=1&&(!activeToken||activeToken!==session()))){clearState();queue();return;}
 const peers=similar(data.profiles,r,level,data.profiles.size);

 if(root.BeaguRegionSchools){
  const generation=seq;
  const directory=r.kind==='national'?data.directory:new Map([...data.directory].filter(([,s])=>s.region===r.region&&(!r.office||s.office===r.office)));
  root.BeaguRegionSchools.mount(sim,()=>{
   if(generation!==seq||route()!==r.id||!input||!sim.isConnected||tail.hidden)return null;
   return {id:r.id,regionFeed:true,directory,basics:input.basics,index:input.historyIndex,
    level,token:activeToken,generation,history:h.read(),seed:h.seed()+'|'+r.id,peers,peerCard:card,
    readPublicIndex:async()=>{try{return (await historical()).index;}catch{return new Map();}}};
  });
  return;
 }
 // Region-only rendering also works when the school renderer is unavailable.
 if(level<1){lock(sim,'Lv.1부터 닮은 지역 추천을 볼 수 있어요.');return;}
 if(!peers.length){sim.append(node('p','region-detail-note','닮은 지역을 찾지 못했어요. 다른 지역을 둘러보세요.'),btn('region-feed-return','지역 둘러보기',goBack));return;}
 const list=node('div','region-feed-grid region-detail-similar-grid'),state=node('p','region-feed-status'),sentinel=node('div','region-detail-similar-sentinel');
 list.setAttribute('aria-label','닮은 지역 기본카드');state.setAttribute('role','status');sentinel.setAttribute('aria-hidden','true');
 const more=btn('region-feed-more','더 많은 지역 둘러보기',()=>appendPeers());
 sim.append(list,state,more,sentinel);
 const generation=seq,snapshot=data,signed=activeToken,ids=new Set([r.id]);
 let offset=0,observer=null,pending=null,stopped=false;
 const current=()=>!stopped&&generation===seq&&snapshot===data&&!!input&&visible()&&!tail.hidden&&sim.isConnected&&route()===r.id&&data.profiles.get(r.id)===r&&level>=1&&signed===activeToken&&signed===session();
 function disarm(){observer?.unobserve(sentinel);if(pending!==null){root.cancelAnimationFrame(pending);pending=null;}}
 function arm(){
  disarm();if(!observer||more.hidden||!current())return;
  pending=root.requestAnimationFrame(()=>{pending=null;if(current()&&!more.hidden)observer.observe(sentinel);});
 }
 function appendPeers(){
  if(!current()){if(!stopped&&generation===seq&&signed!==session()){clearState();queue();}return;}
  disarm();let added=0;
  while(offset<peers.length&&added<PAGE){const p=peers[offset++];if(ids.has(p.region.id))continue;ids.add(p.region.id);list.append(card(p.region));added++;}
  more.hidden=offset>=peers.length;sentinel.hidden=more.hidden;
  state.textContent=more.hidden?'닮은 지역 '+list.childElementCount+'곳을 모두 살펴봤어요.':'';
  arm();
 }
 if(typeof root.IntersectionObserver==='function')observer=new root.IntersectionObserver(entries=>{if(entries.some(e=>e.target===sentinel&&e.isIntersecting))appendPeers();},{rootMargin:'240px'});
 detailFeedCleanup=()=>{stopped=true;disarm();observer?.disconnect();};
 appendPeers();
}
function renderTail(r){
 // A tab change replaces only the analysis. Keep the observer, loaded cards
 // and their verified ranking until the route or authentication changes.
 let sim=tail.querySelector('.region-detail-similar-content');
 if(sim?.dataset.anchor===r.id){
  tail.querySelector(':scope > .region-detail-section')?.remove();
  if(detailTab==='analysis')tail.prepend(renderAnalysis(r));
  return;
 }
 stopDetailFeed();
 sim=node('section','region-detail-similar-content');
 sim.dataset.anchor=r.id;sim.setAttribute('aria-label','연관 학교·지역');
 if(!root.BeaguRegionSchools&&level>=1){
  const heading=node('div','region-detail-section-title');heading.append(node('h2','','연관 지역'));sim.append(heading);
 }
 tail.replaceChildren(...(detailTab==='analysis'?[renderAnalysis(r),sim]:[sim]));
 renderSimilarFeed(r,sim);
}
function detailRail(r,schools){
 const detailTabs=detailTabsFor(r);
 const rail=node('div','region-detail-tabs');rail.setAttribute('role','tablist');rail.setAttribute('aria-label','지역 상세 항목');
 function activate(k){
  if(k===detailTab||!input||route()!==r.id||data?.profiles.get(r.id)!==r)return;
  if(level>0&&(!activeToken||activeToken!==session())){clearState();queue();return;}
  detailTab=k;
  for(const tab of rail.querySelectorAll('[role="tab"]')){const on=tab.dataset.regionTab===k;tab.setAttribute('aria-selected',String(on));tab.tabIndex=on?0:-1;}
  aggregate.setAttribute('aria-labelledby','beagu-region-tab-'+k);tail.setAttribute('aria-labelledby','beagu-region-tab-'+k);
  renderDetailContent(r,schools);
  rail.querySelector('[data-region-tab="'+k+'"]')?.focus({preventScroll:true});
 }
 aggregate.setAttribute('role','tabpanel');tail.setAttribute('role','tabpanel');aggregate.setAttribute('aria-labelledby','beagu-region-tab-'+detailTab);tail.setAttribute('aria-labelledby','beagu-region-tab-'+detailTab);
 for(const [key,label] of detailTabs){const b=btn('region-detail-tab',label,()=>activate(key));b.id='beagu-region-tab-'+key;b.dataset.regionTab=key;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(key===detailTab));b.setAttribute('aria-controls',key==='analysis'?tail.id:aggregate.id);b.tabIndex=key===detailTab?0:-1;
 b.addEventListener('keydown',e=>{const i=detailTabs.findIndex(x=>x[0]===key),length=detailTabs.length;let k;if(e.key==='ArrowRight')k=(i+1)%length;else if(e.key==='ArrowLeft')k=(i+length-1)%length;else if(e.key==='Home')k=0;else if(e.key==='End')k=length-1;else return;e.preventDefault();activate(detailTabs[k][0]);});rail.append(b);}
 return rail;
}
function renderDetailContent(r,schools){
 doc.documentElement.dataset.regionDetailTab=detailTab;
 schools.textContent=detailTab==='provinces'?'소속 시·도교육청':detailTab==='offices'?'소속 교육지원청':'소속 학교';
 schools.hidden=detailTab==='analysis';tail.hidden=false;aggregate.hidden=detailTab==='analysis';
 if(detailTab==='schools')renderAggregate(r);
 else if((detailTab==='offices'&&r.kind==='province')||(r.kind==='national'&&['offices','provinces'].includes(detailTab))){aggregateRequest++;renderOffices(r);}
 else{aggregateRequest++;aggregate.replaceChildren();}
 renderTail(r);
}
function renderDetail(r){
 if(!input||!r||!visible())return;
 if(level>0&&(!activeToken||activeToken!==session())){clearState();queue();return;}
 stop();setView('aggregate');
 const back=btn('region-feed-return','‹ 학교·지역찾기로 돌아가기',goBack),basic=card(r,false),schools=node('h2','region-detail-schools-label',detailTab==='offices'?'소속 교육지원청':'소속 학교');
 basic.append(detailRail(r,schools));header.replaceChildren(back,breadcrumb(r),basic,schools);
 // Same-route refresh and cross-tab deletion must not create a new visit.
 if(recentEntry!==r.id){recentEntry=r.id;root.BeaguRecentViews?.record('region',r.id);}
 recordRegionDetail(r);
 renderDetailContent(r,schools);
}
function renderRoute(){
 if(!visible()){setView('browse');return;}
 const id=route();resetDetailState(id);const r=id&&data?.profiles.get(id);
 if(r)renderDetail(r);else{if(id)routeTo(null,true);showBrowse();}
}
async function refresh(){
 clearState();if(!visible()){setView('browse');return;}
 const id=route();resetDetailState(id);setView(id?'loading':legacyMode?'legacy':'browse');
 if(id)header.replaceChildren(node('p','region-detail-note','지역 정보를 확인 중입니다…'));else status.textContent='추천을 준비하고 있어요…';
 const n=seq,ctl=new AbortController();controller=ctl;busy=true;
 const fail=msg=>{busy=false;if(route())header.replaceChildren(btn('region-feed-return','‹ 학교·지역찾기로 돌아가기',goBack),node('p','region-detail-note',msg),btn('region-feed-return','다시 불러오기',()=>void refresh()));else{status.textContent=msg;more.hidden=false;more.textContent='다시 불러오기';if(home)root.BeaguHomeTopicRows?.fail('region',msg,()=>void refresh());}};
 const deadline=root.setTimeout(()=>{if(n===seq&&busy){ctl.abort();fail('지역 조회 시간이 길어졌어요. 다시 시도해 주세요.');}},20000);
 try{
  const t=session();observedToken=t;const base=await common();if(n!==seq||ctl.signal.aborted||!visible())return;
  // v2.02.30c: 2026 배구 공개 집계(주제 행 전용)는 첫 화면을 막지 않는다 — 이미 받아 둔 값만 쓰고
  // 늦게 도착하면 넓은 화면 주제 행을 조용히 다시 발행한다(keep=true).
  const vball=volleyballSettled?volleyballRows:null;
  if(home&&!volleyballSettled)void volleyball().then(rows=>{if(!rows||n!==seq||ctl.signal.aborted||!visible()||!input||input.volleyball===rows)return;input.volleyball=rows;if(root.BeaguHomeTopicRows?.isActive()&&data)publishTopicRows(true);}).catch(()=>{});
  const lv=await verify(t,ctl.signal);if(n!==seq||ctl.signal.aborted||!visible()||t!==session())return;
  let past={index:new Map(),asOf:'미확인'};if(lv>=1){try{past=await historical();}catch{past.failed=true;}if(n!==seq||ctl.signal.aborted||!visible()||t!==session())return;}
  level=lv;activeToken=lv?t:'';input={...base,volleyball:vball,historyIndex:past.index,historyAsOf:past.asOf,historyFailed:past.failed===true};const current=h.read();
  data=model({...base,historyIndex:past.index,history:current,level:lv,seed:home?(root.BeaguUnifiedDiscovery?.recommendationSeed?.(h.seed())||h.seed()):h.seed()});rows=data.ordered;
  pause.textContent=current.paused?'개인화 시작':'개인화 중지';if(restore)scope=restore.scope;busy=false;renderRoute();loadPublicHistory(data);return true;
 }catch(e){if(n===seq&&!ctl.signal.aborted)fail('지역 자료를 불러오지 못했습니다.');}finally{root.clearTimeout(deadline);}
}
function queue(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;void refresh();});}
function onQuery(){scope=queryScope(query.value,scope);restore=null;setFilters();resetCards();renderSuggestions();}
query.addEventListener('input',e=>{if(!e.isComposing)onQuery();});
query.addEventListener('compositionend',onQuery);
queryForm?.addEventListener('submit',e=>{e.preventDefault();onQuery();closeSuggestions();query.blur();});
query.addEventListener('focus',renderSuggestions);
query.addEventListener('blur',closeSuggestions);
query.addEventListener('keydown',e=>{
 if(e.isComposing||e.keyCode===229)return;
 if(e.key==='Escape'){e.preventDefault();closeSuggestions();return;}
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){if(!candidates.length)renderSuggestions();if(!candidates.length)return;e.preventDefault();markCandidate(candidateIndex<0?(e.key==='ArrowDown'?0:candidates.length-1):(candidateIndex+(e.key==='ArrowDown'?1:candidates.length-1))%candidates.length);return;}
 if(e.key==='Enter'){e.preventDefault();if(candidateIndex>=0&&candidates[candidateIndex])chooseSuggestion(candidates[candidateIndex]);else{closeSuggestions();query.blur();}}
});
legacy.addEventListener('click',()=>{legacyMode=!legacyMode;setView(legacyMode?'legacy':'browse');if(!legacyMode){setFilters();resetCards();}});
more.addEventListener('click',()=>input?append():void refresh());
pause.addEventListener('click',()=>{restore=null;h.setPaused(!h.read().paused);});
clear.addEventListener('click',()=>{if(root.confirm('이 브라우저의 학교·지역 추천 기록을 삭제할까요?')){restore=null;try{root.sessionStorage.removeItem(positionKey);}catch{}h.clear();}});
region?.addEventListener('change',e=>{if(e.isTrusted&&region.value)h.recordRegion(region.value,'');});
office?.addEventListener('change',e=>{if(e.isTrusted&&!office.disabled&&region.value&&office.value&&office.value!=='__retry_offices__')h.recordRegion(region.value,office.value);});
if(typeof IntersectionObserver==='function')io=new IntersectionObserver(entries=>{if(entries.some(e=>e.target===sentinel&&e.isIntersecting)&&!more.hidden&&input)append();},{rootMargin:'240px'});
if(panel)new MutationObserver(queue).observe(panel,{attributes:true,attributeFilter:['hidden']});if(searchPanel)new MutationObserver(queue).observe(searchPanel,{attributes:true,attributeFilter:['hidden']});
root.addEventListener('popstate',()=>{legacyMode=false;if(!route())restore=getPosition();if(input)renderRoute();else queue();});
if(home){const enabled=()=>doc.documentElement.dataset.unifiedRegion!=='0';let previous=enabled();root.addEventListener('beagu:unified-state',()=>{const next=enabled();if(next!==previous){previous=next;if(!next){clearState();setView('browse');}else queue();}else if(next&&input&&!query.value){if(doc.documentElement.dataset.unifiedMode==='all')scope='office';setFilters();resetCards();}});}
if(home)root.addEventListener('beagu:home-topic-mode',()=>{if(input&&visible())resetCards();});
root.addEventListener('beagu:personal-feed-history',queue);
root.addEventListener('storage',e=>{if(e.key===null||e.key==='beagu-visitor-v1'||e.key==='beagu-level-session-v1'||e.key==='beagu-member-login-session-v2'||h.ownsKey(e.key)){selected=null;clearState();queue();}});
for(const e of ['beagu:participation-logged-out','beagu:level-state-change','beagu:participation-authenticated'])root.addEventListener(e,()=>{selected=null;clearState();queue();});
root.addEventListener('beagu:level-state-updated',e=>{const t=session(),badge=JSON.stringify([t,e.detail?.status,e.detail?.level,e.detail?.provisional===true]);if(badge===lastBadge&&t===observedToken)return;lastBadge=badge;const raw=Number(e.detail?.level),lv=raw===2&&e.detail?.provisional!==true?2:raw===1||raw===2?1:0;if(t!==observedToken||lv!==level){selected=null;clearState();queue();}});
root.addEventListener('pagehide',()=>{remember();clearState();});root.addEventListener('pageshow',e=>{if(e.persisted){restore=getPosition();queue();}});
doc.addEventListener('visibilitychange',()=>{if(doc.hidden){remember();clearState();}else{if(!route())restore=getPosition();queue();}});
if(root.performance?.getEntriesByType('navigation')?.[0]?.type==='back_forward'&&!route())restore=getPosition();
if(home)root.BeaguUnifiedDiscovery?.registerRefresh?.('region',{snapshot:()=>[...seen],refresh:()=>{restore=null;return refresh();}});
void refresh();
})(typeof window!=='undefined'?window:null);
