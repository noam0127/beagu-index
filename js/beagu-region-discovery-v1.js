(function(root){
'use strict';
const provinces=new Set('서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' '));
const sep='\u001f';
const key=(province,office='')=>province+sep+office;
const mean=(sum,n)=>n?sum/n:null;
const valid=(v,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
// v2.02.43(2027-01-01): 「지역 알아보기」(학교 규모 비교·닮은 지역·지역 비교·지역 분석) 카드를 삭제했다.
// 이 모듈은 같은 공개 명부에서 선택 지역의 「학교 평균」만 계산해 보여 준다.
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
   let r=profiles.get(k);if(!r){r={id:k,province,office:name,label:name||province,kind:name?'office':'province',count:0,n:0,students:0,teachers:0,teacherN:0};profiles.set(k,r);}
   r.count++;const p=basics.get(id);
   if(valid(p?.student_count,100000)){r.n++;r.students+=p.student_count;}
   if(valid(p?.teacher_total,10000)&&p.teacher_total>0){r.teacherN++;r.teachers+=p.teacher_total;}
  }
 }
 for(const r of profiles.values()){
  r.meanStudents=mean(r.students,r.n);r.meanTeachers=mean(r.teachers,r.teacherN);
 }
 return {profiles,asOf:typeof directory.generated_at==='string'?directory.generated_at.slice(0,10):'미확인'};
}
const api=Object.freeze({build,key});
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
 if(!panel||!province||!office||doc.getElementById('beaguRegionQuickAverages'))return;
 const sort=panel.querySelector('.beagu-search-sort');if(!sort)return;
 const make=(tag,cls,txt)=>{const e=doc.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;};
 const quick=make('section','beagu-region-quick-averages');quick.id='beaguRegionQuickAverages';quick.hidden=true;
 quick.setAttribute('aria-label','선택한 지역의 확인된 학교 기본정보 평균');
 panel.insertBefore(quick,sort);
 const fmt=(v,unit='')=>v===null||v===undefined?'자료 없음':v.toLocaleString('ko-KR',{maximumFractionDigits:1})+unit;
 let token=0,last='',model=null;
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
 function sync(force=false){
  const current=key(province.value,office.value);
  if(panel.hidden||!province.value){token++;last='';quick.hidden=true;updateQuick(null);return;}
  if(!force&&last===current&&!quick.hidden)return;
  last=current;const seq=++token;
  updateQuick(null,'loading');
  if(!provinces.has(province.value)||(office.value&&!office.value.endsWith('교육지원청'))){
   updateQuick(null,'unsupported');return;
  }
  load().then(m=>{
   if(seq!==token||panel.hidden||current!==key(province.value,office.value))return;
   model=m;updateQuick(m.profiles.get(current));
  }).catch(()=>{
   if(seq!==token||panel.hidden||current!==key(province.value,office.value))return;
   updateQuick(null,'error');
  });
 }
 province.addEventListener('change',()=>sync());office.addEventListener('change',()=>sync());
 doc.getElementById('beaguRegionReset')?.addEventListener('click',()=>sync());
 new MutationObserver(()=>sync()).observe(panel,{attributes:true,attributeFilter:['hidden']});
 sync();
}
if(doc.readyState==='loading')doc.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})(typeof window!=='undefined'?window:null);
