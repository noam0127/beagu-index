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
function model(args){
 const directory=new Map([...args.directory].filter(([,s])=>provinces.has(s.region)).map(([id,s])=>[id,{...s,office:canonicalOffice(s.office)}]));
 const basics=args.basics||new Map(),historyIndex=args.historyIndex||new Map(),lv=args.level||0;
 const profiles=new Map([...C.makeRegions(directory,basics,historyIndex,lv)].filter(([,r])=>navigable(r)));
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
  if(mode!=='all')return filtered(rows,scope,'');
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
// Level-2 analysis only reuses the already gated, same-edition regional profiles.
// It does not fetch school scores or infer missing/suppressed aggregate values.
function analysisRows(profiles,anchor,lv){
 if(lv!==2||!(profiles instanceof Map)||!anchor||!profiles.has(anchor.id))return [];
 const own=profiles.get(anchor.id),national=profiles.get(NATIONAL);
 const province=own.kind==='office'?profiles.get(C.regionKey(own.region)):null;
 const refs=[province,national].filter(r=>r&&r.id!==own.id);
 const defs=[
 ['student_count','학교당 평균 학생 수','명',100000,false],
 ['teacher_total','학교당 평균 교원 수','명',10000,false],
 ['male_teacher_ratio','평균 남교사 비율','%',100,false],
 ['second_grade_teacher_ratio','평균 2급 정교사 비율','%',100,false],
 ['history','역대 평균 배구지수 백분위','%',100,true]
 ];
 function value(r,key,max,history){
  const f=history?{value:r.mean,n:r.meanN}:r.facts?.[key];
  return f&&finite(f.value,max)&&Number.isInteger(f.n)&&f.n>=(history?5:1)&&Number.isInteger(r.count)&&f.n<=r.count?{value:f.value,n:f.n}:null;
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
const AGGREGATE_SORTS=[
 ['school_name','학교명',0,'',null],['region','지역 · 지원청',0,'',null],
 ['student_count','학생 수',1,'명',100000],['teacher_total','교원 수',1,'명',10000],
 ['male_teacher_ratio','남교사 비율',1,'%',100],['second_grade_teacher_ratio','2급 정교사 비율',1,'%',100],
 ['history','역대 평균 배구지수',1,'%',100],['history_2023','2023 배구지수',1,'%',100],['history_2024','2024 배구지수',1,'%',100],['history_2025','2025 배구지수',1,'%',100]];
function aggregateSortRows(directory,basics,historyIndex,lv,requested,direction){
 const def=AGGREGATE_SORTS.find(d=>d[0]===requested&&d[2]<=lv)||AGGREGATE_SORTS[0],key=def[0];
 const value=s=>{
  if(def[4]===null)return key==='region'?[s.region,s.office,s.name].join(' '):s.name;
  const n=key==='history'?C.historicalMean(historyIndex,s.id):key.startsWith('history_')?historyIndex?.get(s.id)?.percentiles?.[Number(key.slice(-4))-2023]:basics?.get(s.id)?.[key];
  return finite(n,def[4])?n:null;
 };
 const rows=Array.from(directory,school=>({school,value:value(school)})),sign=direction==='asc'?1:-1;
 rows.sort((a,b)=>{if(a.value===null&&b.value!==null)return 1;if(b.value===null&&a.value!==null)return -1;return (a.value!==null&&b.value!==null?sign*(typeof a.value==='string'?a.value.localeCompare(b.value,'ko'):a.value-b.value):0)||a.school.name.localeCompare(b.school.name,'ko')||a.school.id.localeCompare(b.school.id);});
 return {rows,def,valid:rows.filter(r=>r.value!==null).length};
}
const api={aggregateSortRows,AGGREGATE_SORTS,model,filtered,group,navigable,name,queryScope,similar,ranks,canonicalOffice,NATIONAL,analysisRows,suggestions,provinceMatch,homeMatches,cardContent};
if(typeof module==='object'&&module.exports)module.exports=api;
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
const session=()=>{try{const t=root.localStorage.getItem('beagu-level-session-v1');return /^[a-f0-9]{64}$/.test(t||'')?t:'';}catch{return '';}};
const json=async url=>{const r=await root.fetch(url,{cache:'default'});if(!r.ok)throw Error('REGION_FEED_DATA');return r.json();};
const header=node('section','region-detail-header'),tail=node('section','region-detail-tail'),aggregate=node('section','region-detail-aggregate');
 tail.id='beaguRegionDetailTabContent';aggregate.id='beaguRegionDetailSchoolList';
header.hidden=tail.hidden=aggregate.hidden=true;
// The current desktop search places filters/results inside a grid workspace.
// Put full-width browsing and detail surfaces outside that grid, preserving legacy filters.
if(!home){const workspace=panel.closest('.beagu-region-desktop-workspace');
if(workspace&&workspace.contains(pager)){workspace.before(host,header);workspace.after(aggregate,tail);}
else{panel.before(host,header);pager.after(aggregate,tail);}}
const PAGE=12,positionKey='beagu-region-feed-position-v2:'+root.location.pathname,seen=new Set();
let commonPromise,historyPromise,seq=0,controller=null,busy=false,level=0,activeToken='',observedToken='',input=null,data=null,rows=[],view=[],cursor=0,scope='office',io=null,frame=null,lastBadge=null,queued=false,restore=null,selected=null,legacyMode=false,schoolPage=0,aggregateSort='school_name',aggregateDirection='asc',knownRoute=null,detailTab='schools',candidates=[],candidateIndex=-1;
function common(){
 if(!commonPromise)commonPromise=Promise.all([(home&&root.BeaguUnifiedDiscovery?root.BeaguUnifiedDiscovery.directory().then(d=>({...d,asOf:day(d.asOf)})):json('data/public-compare-school-directory-v1.json?v=20261122-directory1').then(d=>({directory:C.directoryIndex(d),asOf:day(d.generated_at)}))),Promise.resolve().then(()=>root.BeaguPublicSchoolBasics2026.index())]).then(([d,basics])=>({...d,basics})).catch(e=>{commonPromise=null;throw e;});return commonPromise;
}
function historical(){
 if(!historyPromise)historyPromise=json('data/public-lv0-percentiles-v1.2.json?v=20261120-all-regions1').then(d=>({index:root.BeaguPublic.buildIndex(d),asOf:day(d.updated)})).catch(e=>{historyPromise=null;throw e;});return historyPromise;
}
async function verify(t,signal){
 if(!t||typeof root.BeaguVerifyLevelSession!=='function')return 0;
 try{const r=await root.BeaguVerifyLevelSession(t);if(!r.ok||signal.aborted||t!==session())return 0;const v=await r.json();if(signal.aborted||t!==session()||!Number.isFinite(Date.parse(v.expires_at))||Date.parse(v.expires_at)<=Date.now())return 0;return v.level===2&&v.provisional!==true?2:v.level===1||v.level===2?1:0;}catch{return 0;}
}
function route(){return home?null:new URLSearchParams(root.location.hash.slice(1)).get('region-detail');}
function routeTo(id,replace=false){const u=new URL(root.location.href);u.hash=id?'region-detail='+encodeURIComponent(id):'';root.history[replace?'replaceState':'pushState'](null,'',u);}
function setView(kind){
 if(home){host.hidden=!visible();return;}
 if(!visible()){delete doc.documentElement.dataset.regionFeedView;delete doc.documentElement.dataset.regionDetailTab;host.hidden=header.hidden=tail.hidden=aggregate.hidden=true;if(schoolRank)schoolRank.hidden=!panel.hidden;return;}
 doc.documentElement.dataset.regionFeedView=kind;host.hidden=kind!=='browse'&&kind!=='legacy';header.hidden=!['detail','aggregate','loading'].includes(kind);tail.hidden=kind!=='detail'&&kind!=='aggregate';aggregate.hidden=kind!=='aggregate';if(schoolRank)schoolRank.hidden=true;
 legacy.textContent=kind==='legacy'?'지역 카드 둘러보기':'기타 지역 · 재외한국학교';
 if(kind!=='detail'&&kind!=='aggregate')delete doc.documentElement.dataset.regionDetailTab;
 root.BeaguRegionExplore?.syncMotto?.();
}
function stop(){io?.unobserve(sentinel);if(frame!==null){root.cancelAnimationFrame(frame);frame=null;}}
function arm(){stop();if(!io||more.hidden||busy||!input||host.hidden||legacyMode||route())return;const n=seq;frame=root.requestAnimationFrame(()=>{frame=null;if(n===seq&&!more.hidden&&!host.hidden&&!route()&&!legacyMode)io.observe(sentinel);});}
function clearState(){
 // Hide the external school list synchronously when a detail session is invalidated.
 if(route()&&visible())setView('loading');
 seq++;controller?.abort();controller=null;stop();busy=false;level=0;activeToken='';input=null;data=null;rows=[];view=[];cursor=0;seen.clear();grid.replaceChildren();filters.replaceChildren();closeSuggestions();more.hidden=true;header.replaceChildren();tail.replaceChildren();aggregate.replaceChildren();
}
function remember(){
 if(!host.hidden&&!legacyMode&&cursor>0){const p={scope,count:Math.min(cursor,250),y:Math.max(0,Math.round(root.scrollY||0))};try{root.sessionStorage.setItem(positionKey,JSON.stringify(p));}catch{}return p;}return null;
}
function getPosition(){try{const p=JSON.parse(root.sessionStorage.getItem(positionKey)||'null');root.sessionStorage.removeItem(positionKey);if(p&&SCOPES.includes(p.scope)&&Number.isInteger(p.count)&&p.count>0&&p.count<=250&&finite(p.y,10000000))return p;}catch{}return null;}
function resetDetailState(id){if(knownRoute!==id){aggregate.replaceChildren();knownRoute=id;schoolPage=0;aggregateSort='school_name';aggregateDirection='asc';selected=null;detailTab='schools';}}
function showBrowse(){resetDetailState(null);if(restore)scope=restore.scope;setView(legacyMode?'legacy':'browse');if(input&&!legacyMode){setFilters();resetCards();renderSuggestions();}}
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
function rankText(rank){return rank?rank.place+'위 / '+rank.total+'곳':'—';}
function score(label,v,n,rank,kind,waiting){
 const item=node('section','region-feed-score');item.append(node('span','region-feed-score-label',label),node('strong','region-feed-score-value',finite(v)?fmt(v,100)+'%':waiting));
 if(finite(v)&&n!==null)item.append(node('small','region-feed-fact-n','유효 '+n+'개교'));
 if(kind!=='national'){item.append(node('small','region-feed-rank','전국 순위 '+rankText(rank?.national)));if(kind==='office')item.append(node('small','region-feed-rank','지역 순위 '+rankText(rank?.local)));}
 return item;
}
function card(r,interactive=true){
 const a=node('article','school-card school-glory-card region-feed-card');a.dataset.regionFeedCard='1';a.dataset.regionScope=group(r);
 const content=cardContent(r.kind),lower=[];
 const supplemental=block=>{if(interactive)lower.push(block);else a.append(block);};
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
 const heading=node('div','school-name');
 if(interactive){const title=btn('region-feed-card-title',r.name,()=>open(r));title.setAttribute('aria-label',r.name+' 지역 상세 보기');heading.append(title);}
 else heading.append(node('h2','region-feed-detail-name',r.name));
 a.append(heading,node('div','school-meta',r.kind==='office'?r.office:r.kind==='province'?'시도교육청 · 전체 학교':'국내 전체 학교'));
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
 const scores=node('div','region-feed-scores');
 scores.append(score('역대 평균 배구지수 백분위',level>=1?r.mean:null,r.meanN,level>=1?r.historicRank:null,r.kind,level<1?'Lv.1부터':'자료 없음'));a.append(scores);
 const facts=node('div','glory-facts');facts.append(metric('관할 학교 수',r.count,'개교',null));
 for(const [label,k,unit,max] of [['평균 학생 수','student_count','명',100000],['평균 교원 수','teacher_total','명',10000],['평균 남교사 비율','male_teacher_ratio','%',100],['평균 2급 정교사 비율','second_grade_teacher_ratio','%',100]]){const f=r.facts?.[k];facts.append(metric(label,f?.value,unit,f?.n??0,max));}
 if(interactive)a.append(node('h3','official-school-basics-2026','2026 지역 기본정보'));
 a.append(facts);for(const block of lower)a.append(block);
 a.append(node('p','region-feed-note','학교 동일 가중 · 결측 제외 · 공시 2026 · 명부 '+input.asOf+(level>=1?' · 역대 2023~2025 ('+input.historyAsOf+')':'')));
 if(level>=1&&r.kind!=='national')a.append(node('p','region-feed-note','역대 순위: 유효 학교가 있는 동일 단위 지역의 공동 순위. 참여 학교 기록이며 전체 교직문화 평가가 아닙니다.'));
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
 candidates.forEach((r,i)=>{const b=btn('region-query-option',r.name,()=>chooseSuggestion(r));b.id='beagu-region-option-'+i;b.setAttribute('role','option');b.setAttribute('aria-selected','false');b.tabIndex=-1;b.addEventListener('pointerdown',e=>e.preventDefault());suggestionBox.append(b);});
 suggestionBox.hidden=!candidates.length;query.setAttribute('aria-expanded',String(!!candidates.length));query.removeAttribute('aria-activedescendant');
}
function setFilters(){
 filters.replaceChildren();
 for(const [k,label] of [['office','교육지원청'],['province','교육청'],['national',NATIONAL_NAME]]){
  const b=btn('region-scope-chip','',()=>{scope=k;query.value='';restore=null;closeSuggestions();setFilters();resetCards();});b.dataset.scope=k;b.setAttribute('aria-pressed',String(k===scope));b.append(node('span','',label));filters.append(b);
 }
}
function append(count=PAGE){
 if(busy||!visible()||!input||host.hidden||legacyMode||route())return;
 if(level>0&&(!activeToken||activeToken!==session())){clearState();queue();return;}
 let added=0;while(cursor<view.length&&added<count){const r=view[cursor++];if(seen.has(r.id))continue;seen.add(r.id);grid.append(card(r));added++;}
 more.textContent='더 많은 지역 둘러보기';more.hidden=cursor>=view.length;status.textContent=!view.length?'검색된 지역이 없습니다. 지역명을 다시 확인해 주세요.':'';arm();
}
function resetCards(){
 view=home?homeMatches(rows,scope,query.value,doc.documentElement.dataset.unifiedMode):filtered(rows,scope,query.value);cursor=0;seen.clear();grid.replaceChildren();const p=restore;restore=null;append(p?Math.max(PAGE,p.count):PAGE);if(p)root.requestAnimationFrame(()=>root.requestAnimationFrame(()=>root.scrollTo(0,p.y)));
}
function section(title,minimum){
 const s=node('section','region-detail-section'),line=node('div','region-detail-section-title');line.append(node('h2','',title),node('span','region-detail-level','Lv.'+minimum));s.append(line);return s;
}
function lock(s,message){s.append(node('p','region-detail-note',message));const link=node('a','region-detail-upgrade','열람 레벨 안내 ›');link.href='levels.html';s.append(link);}
function renderAggregate(r){
 if(!data||!input||route()!==r.id||detailTab!=='schools')return;
 if(level>0&&(!activeToken||activeToken!==session())){clearState();queue();return;}
 const list=[...data.directory.values()].filter(x=>r.kind==='national'||x.region===r.region&&x.office===r.office);
 const result=aggregateSortRows(list,input.basics,input.historyIndex,level,aggregateSort,aggregateDirection);
 aggregateSort=result.def[0];
 const pages=Math.max(1,Math.ceil(result.rows.length/20));schoolPage=Math.max(0,Math.min(schoolPage,pages-1));
 let controls=aggregate.querySelector('.region-aggregate-sort');
 if(!controls){
  controls=node('div','region-aggregate-sort');
  const label=node('label','region-aggregate-sort-title','정렬 기준');label.htmlFor='beaguAggregateSort';
  const select=node('select','region-aggregate-sort-select');select.id='beaguAggregateSort';
  select.addEventListener('change',()=>{const def=AGGREGATE_SORTS.find(d=>d[0]===select.value&&d[2]<=level);if(!def)return;aggregateSort=def[0];aggregateDirection=def[4]===null?'asc':'desc';schoolPage=0;renderAggregate(r);});
  const direction=btn('region-aggregate-direction','',()=>{aggregateDirection=aggregateDirection==='asc'?'desc':'asc';schoolPage=0;renderAggregate(r);});
  const line=node('div','region-aggregate-sort-line');line.append(select,direction);
  const count=node('p','region-aggregate-count');count.setAttribute('role','status');count.setAttribute('aria-live','polite');
  controls.append(label,line,count);aggregate.replaceChildren(controls,node('div','region-aggregate-results'));
 }
 const select=controls.querySelector('select'),direction=controls.querySelector('button'),count=controls.querySelector('[role="status"]');
 if(select.dataset.sortTier!==String(level)){
  select.replaceChildren();
  for(const [title,defs] of [['학교 기본정보',AGGREGATE_SORTS.slice(0,6)],['교직문화',AGGREGATE_SORTS.slice(6)]]){
   const group=node('optgroup','');group.label=title;
   for(const d of defs){const option=node('option','',d[1]+(d[2]>level?' (Lv.'+d[2]+'부터)':''));option.value=d[0];option.disabled=d[2]>level;group.append(option);}select.append(group);
  }select.dataset.sortTier=String(level);
 }
 select.value=aggregateSort;direction.textContent=aggregateDirection==='asc'?'↑ 오름차순':'↓ 내림차순';
 direction.setAttribute('aria-label','현재 '+direction.textContent+' · 순서 전환');
 count.textContent='전체 '+list.length.toLocaleString('ko-KR')+'개교'+(result.def[4]!==null?' · 자료 확인 '+result.valid.toLocaleString('ko-KR')+'개교 · 결측값 마지막':'');
 const items=node('div','region-detail-school-list');
 for(const {school,value} of result.rows.slice(schoolPage*20,schoolPage*20+20)){
  const a=node('a','region-detail-school',school.name);a.href='school-report.html?school_id='+encodeURIComponent(school.id);
  const entry=node('div','');entry.append(a,node('small','',school.region+' · '+school.office));
  if(result.def[4]!==null)entry.append(node('strong','region-aggregate-rank-value',value===null?'자료 없음':fmt(value,result.def[4])+result.def[3]));items.append(entry);
 }
 const nav=node('div','region-detail-page'),before=btn('','이전',()=>{schoolPage--;renderAggregate(r);}),after=btn('','다음',()=>{schoolPage++;renderAggregate(r);});
 before.disabled=schoolPage===0;after.disabled=schoolPage>=pages-1;nav.append(before,node('span','',(schoolPage+1)+' / '+pages),after);
 aggregate.querySelector('.region-aggregate-results').replaceChildren(items,nav);
}
function renderTail(r){
 if(detailTab==='schools'){tail.replaceChildren();return;}
 if(detailTab==='similar'){
 const sim=node('section','region-detail-similar-content');sim.setAttribute('aria-label','닮은 지역');
 if(level<1)lock(sim,'Lv.1부터 닮은 지역 추천을 볼 수 있어요.');
 else if(!data||!input||level<1||!activeToken||activeToken!==session()){clearState();queue();return;}
 else{
  const peers=similar(data.profiles,r,level);
  if(!peers.length)sim.append(node('p','region-detail-note',r.kind==='national'?'대한민국은 전국의 비교 기준입니다. 교육지원청이나 교육청을 선택해 닮은 지역을 살펴보세요.':'같은 단위에서 비교 가능한 자료가 아직 충분하지 않습니다.'));
  else{const list=node('div','region-detail-similar-grid');for(const p of peers){const wrap=node('div','region-detail-peer');wrap.append(card(p.region));list.append(wrap);}sim.append(list);}
 }
 tail.replaceChildren(sim);return;}
 const analysis=section('지역분석',2);
 if(level!==2||!activeToken||activeToken!==session())lock(analysis,'Lv.2부터 지역분석을 열람할 수 있어요.');
 else{
  const rows=analysisRows(data.profiles,r,level),grid=node('div','region-analysis-grid');
  for(const item of rows){
   const box=node('article','region-analysis-metric'),own=item.selected;
   box.append(node('h3','',item.label),node('strong','region-analysis-value',own?fmt(own.value,item.unit==='명'?100000:100)+item.unit:'자료 없음'));
   if(own)box.append(node('small','region-detail-note','유효 '+own.n+'개교'));
   for(const comparison of item.comparisons){
    const ref=comparison.reference,delta=comparison.difference;
    const line=node('div','region-analysis-reference');
    line.append(node('span','',comparison.name),node('span','',ref?fmt(ref.value,item.unit==='명'?100000:100)+item.unit+' · '+ref.n+'개교':'자료 없음'));
    if(delta!==null)line.append(node('small','region-analysis-delta','차이 '+(delta>0?'+':'')+delta.toLocaleString('ko-KR',{maximumFractionDigits:1})+(item.unit==='%'?'%p':'명')));
    box.append(line);
   }
   grid.append(box);
  }
  analysis.append(node('p','region-detail-note','공시 2026 학교알리미 기본정보 및 2023~2025 역대 지수 · 학교별 동일 가중 평균, 결측 제외. 전국은 국내 학교 기준이며 비교값은 해당 지역을 포함합니다. 역대 지수는 최소 5개 유효 학교의 공개 승인 자료에 한합니다.'),grid);
 }
 tail.replaceChildren(analysis);
}
const detailTabs=[['schools','소속학교'],['similar','닮은 지역'],['analysis','지역분석']];
function detailRail(r,schools){
 const rail=node('div','region-detail-tabs');rail.setAttribute('role','tablist');rail.setAttribute('aria-label','지역 상세 항목');
 function activate(k){
  if(k===detailTab||!input||route()!==r.id||data?.profiles.get(r.id)!==r)return;
  if(level>0&&(!activeToken||activeToken!==session())){clearState();queue();return;}
  detailTab=k;
  for(const tab of rail.querySelectorAll('[role="tab"]')){const on=tab.dataset.regionTab===k;tab.setAttribute('aria-selected',String(on));tab.tabIndex=on?0:-1;}
  renderDetailContent(r,schools);
  rail.querySelector('[data-region-tab="'+k+'"]')?.focus({preventScroll:true});
 }
 for(const [key,label] of detailTabs){const b=btn('region-detail-tab',label,()=>activate(key));b.dataset.regionTab=key;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(key===detailTab));b.setAttribute('aria-controls',key==='schools'?(r.kind==='national'||r.office==='창원교육지원청'?aggregate.id:results.id):tail.id);b.tabIndex=key===detailTab?0:-1;
 b.addEventListener('keydown',e=>{const i=detailTabs.findIndex(x=>x[0]===key);let k;if(e.key==='ArrowRight')k=(i+1)%3;else if(e.key==='ArrowLeft')k=(i+2)%3;else if(e.key==='Home')k=0;else if(e.key==='End')k=2;else return;e.preventDefault();activate(detailTabs[k][0]);});rail.append(b);}
 return rail;
}
function renderDetailContent(r,schools){
 const aggregateMode=r.kind==='national'||r.office==='창원교육지원청';
 doc.documentElement.dataset.regionDetailTab=detailTab;
 schools.hidden=detailTab!=='schools';tail.hidden=detailTab==='schools';aggregate.hidden=!aggregateMode||detailTab!=='schools';
 if(detailTab==='schools'){if(aggregateMode)renderAggregate(r);else selectRegion(r);}
 else aggregate.replaceChildren();
 renderTail(r);
}
function nationalBenchmarkPanel(r){
 const wrap=node('details','region-national-benchmarks');wrap.append(node('summary','','연도별 설문 항목 전국 평균 · 대표 응답'));
 const body=node('div','region-national-benchmark-body');wrap.append(body);
 if(level<1){body.append(node('p','region-detail-note','Lv.1부터 공개 승인된 역대 비교값을 볼 수 있어요.'));return wrap;}
 const label=node('label','','조사 연도'),select=node('select','region-aggregate-sort-select');select.id='beaguNationalBenchmarkYear';label.htmlFor=select.id;
 for(const y of [2026,2025,2024,2023]){const opt=node('option','',String(y)+(y===2026&&level<2?' (Lv.2부터)':''));opt.value=String(y);opt.disabled=y===2026&&level<2;select.append(opt);}
 select.value=level>=2?'2026':'2025';
 const results=node('div','region-national-benchmark-results');body.append(label,select,results);let request=0;
 async function read(){
  const n=++request,token=activeToken,tier=level,year=Number(select.value);
  const current=()=>n===request&&wrap.isConnected&&wrap.open&&route()===r.id&&level===tier&&token&&token===activeToken&&token===session();
  results.replaceChildren(node('p','region-detail-note','승인된 전국 비교값을 불러오는 중…'));
  try{
   const reader=root.BeaguNationalBenchmarks;if(!reader)throw Error('BENCHMARK_UNAVAILABLE');
   const response=await reader.read(year);if(!current())return;
   const rows=node('div','region-national-benchmark-grid');
   for(const item of response.rows){const row=node('article','region-national-benchmark-row');row.append(node('span','',item.id+' · '+item.label),node('small','',item.kind),node('strong','',item.value));rows.append(row);}
   results.replaceChildren(node('p','region-detail-note',response.source+' · 공개 가능한 '+response.rows.length+'개 항목 · 수치화할 수 없는 문항은 최다 선택으로 표시합니다. 전국 모집단 전체의 대표값이 아닙니다.'),rows);
   if(!response.rows.length)results.append(node('p','region-detail-note','공개 승인된 비교값이 아직 없습니다.'));
  }catch(e){if(current())results.replaceChildren(node('p','region-detail-note','전국 비교값을 확인하지 못했습니다.'),btn('region-feed-return','다시 시도',()=>void read()));}
 }
 wrap.addEventListener('toggle',()=>{if(wrap.open)void read();else{request++;results.replaceChildren();}});
 select.addEventListener('change',()=>{if(wrap.open)void read();});
 return wrap;
}
function renderDetail(r){
 if(!input||!r||!visible())return;
 if(level>0&&(!activeToken||activeToken!==session())){clearState();queue();return;}
 const aggregateMode=r.kind==='national'||r.office==='창원교육지원청';
 stop();setView(aggregateMode?'aggregate':'detail');
 const back=btn('region-feed-return','‹ 학교·지역찾기로 돌아가기',goBack),basic=card(r,false),schools=section('소속 학교',0);
 schools.append(node('p','region-detail-note',r.name+'의 학교를 살펴보세요.'));
 if(r.kind==='national'){
  const averages=node('section','region-national-averages');averages.append(node('h3','','연도별 전국 평균 배구지수 백분위'));
  if(level>=1){const facts=node('div','glory-facts');for(const [i,year] of [2023,2024,2025].entries()){const y=r.years?.[i];facts.append(metric(year+'년 평균',y?.value,'%',y?.n??null,100));}averages.append(facts);}
  else averages.append(node('p','region-detail-note','Lv.1부터 연도별 평균을 확인할 수 있어요.'));
  averages.append(node('p','region-detail-note','학교 동일 가중 · 결측 제외 · 공개 승인된 유효 자료만 집계'));basic.append(averages,nationalBenchmarkPanel(r));
 }
 basic.append(detailRail(r,schools));header.replaceChildren(back,basic,schools);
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
 const fail=msg=>{busy=false;if(route())header.replaceChildren(btn('region-feed-return','‹ 학교·지역찾기로 돌아가기',goBack),node('p','region-detail-note',msg),btn('region-feed-return','다시 불러오기',()=>void refresh()));else{status.textContent=msg;more.hidden=false;more.textContent='다시 불러오기';}};
 const deadline=root.setTimeout(()=>{if(n===seq&&busy){ctl.abort();fail('지역 조회 시간이 길어졌어요. 다시 시도해 주세요.');}},20000);
 try{
  const t=session();observedToken=t;const base=await common();if(n!==seq||ctl.signal.aborted||!visible())return;
  const lv=await verify(t,ctl.signal);if(n!==seq||ctl.signal.aborted||!visible()||t!==session())return;
  let past={index:new Map(),asOf:'미확인'};if(lv>=1){try{past=await historical();}catch{}if(n!==seq||ctl.signal.aborted||!visible()||t!==session())return;}
  level=lv;activeToken=lv?t:'';input={...base,historyIndex:past.index,historyAsOf:past.asOf};const current=h.read();
  data=model({...base,historyIndex:past.index,history:current,level:lv,seed:h.seed()});rows=data.ordered;
  pause.textContent=current.paused?'개인화 시작':'개인화 중지';if(restore)scope=restore.scope;busy=false;renderRoute();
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
root.addEventListener('beagu:personal-feed-history',queue);
root.addEventListener('storage',e=>{if(e.key===null||e.key==='beagu-visitor-v1'||e.key==='beagu-level-session-v1'||h.ownsKey(e.key)){selected=null;clearState();queue();}});
for(const e of ['beagu:participation-logged-out','beagu:level-state-change','beagu:participation-authenticated'])root.addEventListener(e,()=>{selected=null;clearState();queue();});
root.addEventListener('beagu:level-state-updated',e=>{const t=session(),badge=JSON.stringify([t,e.detail?.status,e.detail?.level,e.detail?.provisional===true]);if(badge===lastBadge&&t===observedToken)return;lastBadge=badge;const raw=Number(e.detail?.level),lv=raw===2&&e.detail?.provisional!==true?2:raw===1||raw===2?1:0;if(t!==observedToken||lv!==level){selected=null;clearState();queue();}});
root.addEventListener('pagehide',()=>{remember();clearState();});root.addEventListener('pageshow',e=>{if(e.persisted){restore=getPosition();queue();}});
doc.addEventListener('visibilitychange',()=>{if(doc.hidden){remember();clearState();}else{if(!route())restore=getPosition();queue();}});
if(root.performance?.getEntriesByType('navigation')?.[0]?.type==='back_forward'&&!route())restore=getPosition();
void refresh();
})(typeof window!=='undefined'?window:null);
