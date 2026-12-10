(function(root){
'use strict';
const provinces=new Set('서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' '));
const sep='\u001f', valid=(v,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
const key=(province,office='')=>province+sep+office;
const bin=n=>n<=60?0:n<=299?1:n<=599?2:3;
const labels=['60명 이하','61~299명','300~599명','600명 이상'];
const mean=(sum,n)=>n?sum/n:null;
function build(directory,basics){
 if(directory?.schema_version!==2||!Array.isArray(directory.rows)||directory.count!==directory.rows.length||!(basics instanceof Map))throw Error('INVALID_REGION_SOURCE');
 const profiles=new Map(),seen=new Set();
 for(const row of directory.rows){
  if(!Array.isArray(row)||row.length!==5||typeof row[0]!=='string'||!/^[A-Z0-9]{7}$/.test(row[0])||seen.has(row[0]))throw Error('INVALID_REGION_ROW');
  const [id,,province,office]=row;seen.add(id);
  if(!provinces.has(province))continue;
  const groups=[''];if(typeof office==='string'&&office.endsWith('교육지원청'))groups.push(office);
  for(const name of groups){
   const k=key(province,name);
   let r=profiles.get(k);if(!r){r={id:k,province,office:name,label:name||province,kind:name?'office':'province',count:0,n:0,students:0,teachers:0,teacherN:0,bins:[0,0,0,0]};profiles.set(k,r);}
   r.count++;const p=basics.get(id);
   if(valid(p?.student_count,100000)){r.n++;r.students+=p.student_count;r.bins[bin(p.student_count)]++;}
   if(valid(p?.teacher_total,10000)&&p.teacher_total>0){r.teacherN++;r.teachers+=p.teacher_total;}
  }
 }
 for(const r of profiles.values()){
  r.meanStudents=mean(r.students,r.n);r.meanTeachers=mean(r.teachers,r.teacherN);r.coverage=r.n/r.count;
  r.shares=r.bins.map(n=>mean(n,r.n));
 }
 return {profiles,asOf:typeof directory.generated_at==='string'?directory.generated_at.slice(0,10):'미확인'};
}
function comparable(a,b){return !!a&&!!b&&a.id!==b.id&&a.kind===b.kind;}
function sufficient(r){return !!r&&r.n>=3&&r.coverage>=.8;}
function distance(a,b){
 if(!comparable(a,b)||!sufficient(a)||!sufficient(b))return null;
 const distribution=a.shares.reduce((s,n,i)=>s+Math.abs(n-b.shares[i]),0)/2;
 const scale=(x,y)=>1-Math.exp(-Math.abs(Math.log((x+1)/(y+1))));
 return .5*distribution+.3*scale(a.meanStudents,b.meanStudents)+.2*scale(a.count,b.count);
}
function similar(model,anchor,limit=4){
 if(!anchor)return [];
 return [...model.profiles.values()].map(r=>({region:r,distance:distance(anchor,r)})).filter(r=>r.distance!==null)
 .sort((a,b)=>a.distance-b.distance||a.region.id.localeCompare(b.region.id,'ko')).slice(0,limit).map(r=>r.region);
}
const api=Object.freeze({build,key,bin,labels,comparable,sufficient,distance,similar});
if(typeof module==='object'&&module.exports)module.exports=api;
if(!root?.document)return;
const doc=root.document;
let pending;
function load(){
 if(!pending)pending=Promise.all([
 root.fetch('data/public-compare-school-directory-v1.json',{cache:'default'}).then(r=>{if(!r.ok)throw Error('REGION_DIRECTORY_UNAVAILABLE');return r.json();}),
 Promise.resolve().then(()=>root.BeaguPublicSchoolBasics2026.index())
 ]).then(([d,b])=>build(d,b)).catch(e=>{pending=null;throw e;});
 return pending;
}
function mount(){
 const panel=doc.getElementById('regionPanel'),province=doc.getElementById('regionSelect'),office=doc.getElementById('officeSelect');
 if(!panel||!province||!office||doc.getElementById('beaguRegionDiscovery'))return;
 const metricsOnly=panel.dataset.regionDiscoveryOnlyMetrics==='true';
 const sort=panel.querySelector('.beagu-search-sort');if(!sort)return;
 const make=(tag,cls,txt)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
 const host=make('section','beagu-region-discovery');host.id='beaguRegionDiscovery';host.hidden=true;
 host.setAttribute('aria-label','선택한 지역 알아보기');
 const quick=make('section','beagu-region-quick-averages');quick.id='beaguRegionQuickAverages';quick.hidden=true;
 quick.setAttribute('aria-label','선택한 지역의 확인된 학교 기본정보 평균');
 panel.insertBefore(quick,sort);
 sort.insertAdjacentElement('afterend',host);
 const fmt=(v,unit='')=>v===null||v===undefined?'자료 없음':v.toLocaleString('ko-KR',{maximumFractionDigits:1})+unit;
 const pct=v=>v===null?'자료 없음':fmt(v*100,'%');
 const button=(label,fn)=>{const e=make('button','beagu-region-discovery-button',label);e.type='button';e.addEventListener('click',fn);return e;};
 let token=0,last='',model=null,active=null,mode='schools',target=null;
 function updateQuick(r,state='ready'){
  const motto=doc.getElementById('beaguEducationMotto');
  if(motto&&!motto.hidden) motto.insertAdjacentElement('afterend',quick);
  else panel.insertBefore(quick,sort);
  if(!province.value||panel.hidden){quick.hidden=true;quick.replaceChildren();return;}
  const selectedLabel=r?.label||(office.value?office.selectedOptions[0]?.textContent:province.selectedOptions[0]?.textContent)||province.value;
  const title=make('p','beagu-region-quick-heading',selectedLabel+' · 학교 평균');
  if(!r){
   const message=state==='loading'?'공개 학교 기본정보를 확인하고 있어요.':state==='unsupported'?'이 선택 범위의 학교 평균은 제공되지 않아요.':'확인 가능한 평균 자료가 없어요.';
   quick.replaceChildren(title,make('p','beagu-region-quick-note',message));quick.hidden=false;return;
  }
  const grid=make('div','beagu-region-quick-grid');
  for(const [label,value] of [['학교당 평균 학생 수',r.meanStudents],['학교당 평균 교원 수',r.meanTeachers]]){
   const item=make('div','beagu-region-quick-item');
   item.append(make('span','',label),make('strong','',fmt(value,'명')));grid.append(item);
  }
  const note=make('p','beagu-region-quick-note','학교 '+fmt(r.count,'개교')+' · 학생수 확인 '+fmt(r.n,'개교')+' · 교원수 확인 '+fmt(r.teacherN,'개교')+' · 2026 학교알리미 기반 공개 명부, 확인 자료만 학교별 동일 가중 평균 ('+(model?.asOf||'집계일 미확인')+')');
  quick.replaceChildren(title,grid,note);quick.hidden=false;
 }
 function openRegion(r){
  if(!Array.from(province.options).some(o=>o.value===r.province))return;
  province.value=r.province;
  province.dispatchEvent(r.office?new CustomEvent('change',{bubbles:true,detail:{rankingOffice:r.office}}):new Event('change',{bubbles:true}));
 }
 function metric(label,value,detail){
  const item=make('div','beagu-region-discovery-metric');item.append(make('span','',label),make('strong','',value));
  if(detail)item.append(make('small','',detail));return item;
 }
 function render(){
  if(!model||!active)return;
  const title=make('h3','',active.label+' · 지역 알아보기');
  const note=make('p','beagu-region-discovery-note','2026 학교알리미 기반 · 학교 규모 비교');
  const grid=make('div','beagu-region-discovery-grid');
  grid.append(metric('명부 학교 수',fmt(active.count,'개교')),metric('학교당 학생 수',fmt(active.meanStudents,'명'),active.n+'/'+active.count+'개교 확인'),metric('학교당 교원 수',fmt(active.meanTeachers,'명'),active.teacherN+'/'+active.count+'개교 확인'));
  const controls=make('div','beagu-region-discovery-controls');
  for(const [id,label] of [['schools','소속 학교'],['similar','닮은 지역'],['compare','지역 비교'],['analysis','지역 분석']]){
   const b=button(label,()=>{mode=id;render();});b.setAttribute('aria-pressed',String(mode===id));controls.append(b);
  }
  const body=make('div','beagu-region-discovery-body');
  if(mode==='schools'){
   body.append(make('p','beagu-region-discovery-note','아래에서 기존 소속 학교 목록을 계속 살펴볼 수 있어요.'));
  }else if(mode==='analysis'){
   body.append(make('h4','','학교 규모별 분포'));
   const bars=make('div','beagu-region-discovery-grid');
   labels.forEach((l,i)=>bars.append(metric(l,pct(active.shares[i]),active.bins[i]+'개교')));
   body.append(bars,make('p','beagu-region-discovery-note','학생 수 확인 학교를 분모로 계산합니다. 학교별 동일 가중이며 교직문화 지표는 포함하지 않았습니다.'));
  }else if(mode==='similar'){
   const rows=similar(model,active);
   body.append(make('h4','','학교 규모가 닮은 지역'));
   if(!rows.length)body.append(make('p','beagu-region-discovery-note','비교할 수 있는 학교 규모 자료가 충분하지 않습니다.'));
   else for(const r of rows){
    const item=make('div','beagu-region-discovery-row');
    const info=make('div','');info.append(make('strong','',r.label),make('p','beagu-region-discovery-note',r.province+' · '+fmt(r.count,'개교')+' · 학교당 '+fmt(r.meanStudents,'명')+' · 60명 이하 '+pct(r.shares[0])));
    item.append(info,button('비교',()=>{target=r.id;mode='compare';render();}),button('지역 보기',()=>openRegion(r)));body.append(item);
   }
   body.append(make('p','beagu-region-discovery-note','같은 위계만 비교합니다. 규모 분포·평균 학생 수·학교 수를 사용한 탐색용 결과이며 교직문화 우열이 아닙니다.'));
  }else if(mode==='compare'){
   const options=[...model.profiles.values()].filter(r=>comparable(active,r)).sort((a,b)=>a.label.localeCompare(b.label,'ko'));
   const select=make('select','');select.setAttribute('aria-label','비교할 지역');select.append(new Option('비교할 지역 선택',''));
   options.forEach(r=>select.append(new Option((r.kind==='office'?r.province+' · ':'')+r.label,r.id)));
   if(options.some(r=>r.id===target))select.value=target;else target=null;
   select.addEventListener('change',()=>{target=select.value||null;render();});body.append(select);
   const r=model.profiles.get(target);
   if(comparable(active,r)){
    const table=make('table','beagu-region-discovery-table'),head=make('thead',''),hr=make('tr','');
    for(const t of ['비교 항목',active.label,r.label]){const th=make('th','',t);th.scope='col';hr.append(th);}head.append(hr);table.append(head);
    const tbody=make('tbody','');
    const rows=[['명부 학교 수',fmt(active.count,'개교'),fmt(r.count,'개교')],['학생 수 확인',active.n+'/'+active.count+'개교',r.n+'/'+r.count+'개교'],['평균 학생 수',fmt(active.meanStudents,'명'),fmt(r.meanStudents,'명')],['평균 교원 수',fmt(active.meanTeachers,'명'),fmt(r.meanTeachers,'명')],['교원 수 확인',active.teacherN+'/'+active.count+'개교',r.teacherN+'/'+r.count+'개교'],...labels.map((l,i)=>[l,pct(active.shares[i]),pct(r.shares[i])])];
    for(const row of rows){const tr=make('tr','');row.forEach((v,i)=>{const cell=make(i?'td':'th','',v);if(!i)cell.scope='row';tr.append(cell);});tbody.append(tr);}table.append(tbody);
    body.append(table,button('비교 지역 학교 보기',()=>openRegion(r)));
   }else body.append(make('p','beagu-region-discovery-note','교육청끼리, 교육지원청끼리 비교할 수 있습니다.'));
  }
  const details=make('details','');details.append(make('summary','','출처와 비교 기준'),make('p','beagu-region-discovery-note','공개 학교명부 기준 '+model.asOf+' · 2026 학교알리미 공시 기본정보. 미확인 학교는 평균·분포 분모에서 제외합니다. 추천은 자료 확인율 80% 이상 및 확인 학교 3개 이상인 지역끼리만 제공합니다. 이 조건은 설문 공개 기준과 무관합니다. 재외학교·행정구역·국립학교 소속 교육부는 동일 위계 추천 대상이 아닙니다. 학생 수 분포 50%, 평균 학생 수 30%, 명부 학교 수 20%의 탐색용 거리입니다.'));
  host.replaceChildren(title,note,grid,controls,body,details);
 }
 function sync(force=false){
  const current=key(province.value,office.value);
  if(panel.hidden||!province.value){token++;last='';host.hidden=true;updateQuick(null);return;}
  if(!force&&last===current&&(metricsOnly||!host.hidden))return;
  last=current;const seq=++token;host.hidden=metricsOnly;mode='schools';target=null;active=null;
  updateQuick(null,'loading');
  host.replaceChildren(make('p','beagu-region-discovery-note','지역 기본정보 확인 중…'));
  if(!provinces.has(province.value)||(office.value&&!office.value.endsWith('교육지원청'))){
   updateQuick(null,'unsupported');
   host.replaceChildren(make('p','beagu-region-discovery-note','이 선택 범위의 지역 비교는 아직 지원하지 않습니다. 기존 학교 검색은 이용할 수 있어요.'));return;
  }
  load().then(m=>{
   if(seq!==token||panel.hidden||current!==key(province.value,office.value))return;
   model=m;active=m.profiles.get(current);
   updateQuick(active);
   if(!metricsOnly){if(active)render();else host.replaceChildren(make('p','beagu-region-discovery-note','이 지역의 비교 자료를 확인하지 못했습니다. 기존 학교 검색은 계속 이용할 수 있어요.'));}
  }).catch(()=>{
   if(seq!==token||panel.hidden||current!==key(province.value,office.value))return;
   updateQuick(null,'error');
   host.replaceChildren(make('p','beagu-region-discovery-note','지역 기본정보를 불러오지 못했습니다.'),button('다시 시도',()=>sync(true)));
  });
 }
 province.addEventListener('change',()=>sync());office.addEventListener('change',()=>sync());
 doc.getElementById('beaguRegionReset')?.addEventListener('click',()=>sync());
 new MutationObserver(()=>sync()).observe(panel,{attributes:true,attributeFilter:['hidden']});
 sync();
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})(typeof window!=='undefined'?window:null);
