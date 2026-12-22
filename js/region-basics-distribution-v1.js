/* The region analysis caller supplies its complete scoped directory, never a search page. */
(function(root){
'use strict';
const year=2026;
const schoolTypes=['국립','공립','사립'];
// Match the 2026 bands in beagu-region-discovery-v1. The denominator here
// includes schools with unknown enrolment, unlike the legacy comparison view.
const bands=['60명 이하','61~299명','300~599명','600명 이상'];
const fields=[
 ['size','학교 규모',bands],
 ['establishment','설립 구분',schoolTypes],
 ['student_count','학생 수',null,'명'],
 ['teacher_total','교원 수',null,'명'],
 ['male_teacher_ratio','남교사 비율',null,'%'],
 ['second_grade_teacher_ratio','2급 정교사 비율',null,'%']
];
const number=new Intl.NumberFormat('ko-KR',{maximumFractionDigits:2});
const percentage=new Intl.NumberFormat('ko-KR',{style:'percent',maximumFractionDigits:2});
function valueOf(key,school,profile){
 if(key==='establishment')return schoolTypes.includes(school.establishment)?school.establishment:null;
 if(profile?.source_year!==year)return null;
 const value=profile[key==='size'?'student_count':key];
 if(!Number.isFinite(value)||value<0)return null;
 if(key==='teacher_total')return Number.isInteger(value)&&value>0&&value<=10000?value:null;
 if(key==='size'||key==='student_count'){
  if(!Number.isInteger(value)||value>100000)return null;
  return key==='size'?bands[value<=60?0:value<=299?1:value<=599?2:3]:value;
 }
 return value<=100?value:null;
}
function summarize({schools,basics,total,level,asOf}={}){
 if(level!==2||!Array.isArray(schools)||schools.length!==total||!(basics instanceof Map)||
    typeof asOf!=='string'||!/^2026-\d{2}-\d{2}$/.test(asOf)||!Number.isFinite(Date.parse(asOf)))return null;
 const seen=new Set();
 for(const school of schools){
  const id=school?.id;
  if(typeof id!=='string'||!/^[A-Z0-9]{7}$/.test(id)||seen.has(id))return null;
  seen.add(id);
 }
 const entry=(label,count)=>({label,count,share:total?count/total:null});
 const distributions=fields.map(([key,label,labels,unit])=>{
  const counts=new Map();
  let unknown=0;
  for(const school of schools){
   const value=valueOf(key,school,basics.get(school.id));
   if(value==null)unknown++;
   else counts.set(value,(counts.get(value)||0)+1);
  }
  const values=counts.size&&labels?labels:[...counts.keys()].sort((a,b)=>a-b);
  return {key,label,rows:values.map(v=>entry(labels?v:number.format(v)+unit,counts.get(v)||0)),unknown:entry('미확인',unknown)};
 });
 return {year,asOf,total,distributions};
}
function element(tag,text){
 const el=root.document.createElement(tag);
 if(text!==undefined)el.textContent=text;
 return el;
}
function render(options){
 if(options?.level!==2)return null;
 const summary=summarize(options);
 const section=element('section');
 section.className='region-basics-distribution';
 const header=element('div');
 header.className='rbd-header';
 header.append(element('h3','기본사항'));
 section.append(header);
 if(!summary||!summary.total){
  section.append(element('p',summary?'명부에 소속 학교가 없습니다.':'학교 명부와 2026년 기준을 확인할 수 없어 분포를 표시하지 않습니다.'));
  return section;
 }
 const {total,distributions,asOf}=summary;
 const denominator=number.format(total);
 const select=element('select');
 select.setAttribute('aria-label','기본사항 분포 항목');
 for(const field of distributions){
  const option=element('option',field.label);option.value=field.key;select.append(option);
 }
 header.append(select);
 const source=element('p','2026 학교알리미 · 명부 '+asOf+' 기준');
 const note=element('p','미확인을 포함한 소속 학교 '+denominator+'개교를 기준으로 계산합니다.');
 const table=element('table');
 const head=table.createTHead().insertRow();
 for(const label of ['항목','학교 수 / 전체','비율']){
  const th=element('th',label);th.scope='col';head.append(th);
 }
 const body=table.createTBody(),foot=table.createTFoot();
 function addRow(target,row){
  const tr=target.insertRow(),th=element('th',row.label);
  th.scope='row';tr.append(th);
  tr.insertCell().textContent=number.format(row.count)+' / '+denominator;
  const share=tr.insertCell();
  share.textContent=percentage.format(row.share);
  const bar=element('meter');
  bar.setAttribute('aria-hidden','true');bar.max=total;bar.value=row.count;share.append(bar);
 }
 const pageSize=12;
 const pager=element('div'),prev=element('button','이전'),next=element('button','다음'),status=element('span');
 pager.className='rbd-pager';
 prev.type=next.type='button';
 prev.setAttribute('aria-label','이전 분포 값');next.setAttribute('aria-label','다음 분포 값');
 status.setAttribute('role','status');pager.append(prev,status,next);
 let page=0;
 function draw(at){
  const field=distributions[select.selectedIndex];
  const pages=Math.max(1,Math.ceil(field.rows.length/pageSize));
  page=Math.max(0,Math.min(at,pages-1));
  head.cells[0].textContent=field.label;
  table.setAttribute('aria-label',field.label+'별 학교 분포');
  body.replaceChildren();foot.replaceChildren();
  if(!field.rows.length){
   const empty=body.insertRow().insertCell();empty.colSpan=3;empty.textContent='확인된 값이 없습니다.';
  }
  for(const row of field.rows.slice(page*pageSize,(page+1)*pageSize))addRow(body,row);
  addRow(foot,field.unknown);
  pager.hidden=pages===1;
  prev.disabled=page===0;next.disabled=page===pages-1;
  status.textContent=(page+1)+' / '+pages;
 }
 select.addEventListener('change',()=>draw(0));
 prev.addEventListener('click',()=>draw(page-1));next.addEventListener('click',()=>draw(page+1));
 section.append(source,note,table,pager);draw(0);
 return section;
}
const api=Object.freeze({summarize,render});
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.BeaguRegionBasics=api;
})(typeof window==='undefined'?null:window);
