// Only comparable school aggregates enter a cohort. The caller supplies the
// eligible subset and keeps review-only distributions outside the public API.
import assert from 'node:assert/strict';
export const provinces='서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주'.split(' ');
export const sizes=['60명 이하','61~299명','300~599명','600명 이상'];
export const sizeOf=n=>!Number.isSafeInteger(n)||n<1||n>100000?null:n<=60?0:n<=299?1:n<=599?2:3;
const grades=['매우 낮음','낮음','중간','높음','매우 높음'];
export const rankGrade=p=>Number.isFinite(p)&&p>=0&&p<=100?grades[Math.min(4,Math.floor(p/20))]:null;
export function compare(rows,year,{review=false}={}){
 assert.ok([2025,2026].includes(year));
 const found=new Set(),buckets=new Map(),out=[];
 rows.forEach(r=>{
  assert.ok(r.year===year&&typeof r.school==='string'&&r.school&&typeof r.label==='string'&&r.label);
  const key=r.school+'|'+r.label;
  assert.ok(!found.has(key),'Duplicate score');found.add(key);
  if(r.value===null||r.eligible!==true||r.withdrawn!==false)return;
  assert.ok(Number.isFinite(r.value)&&r.value>=0&&r.value<=100);
  const region=provinces.includes(r.region)?r.region:null;
  const size=Number.isInteger(r.size)&&sizes[r.size]?sizes[r.size]:null;
  const v={year,school:r.school,label:r.label,value:r.value,region,size,sizeYear:year===2025?2024:2026,national:null,regional:null,similar:null};
  out.push(v);
  for(const [scope,group] of [['national','ALL'],['regional',region],['similar',size]]){
   if(!group)continue;
   const id=JSON.stringify([year,r.label,scope,group]);
   if(!buckets.has(id))buckets.set(id,{scope,list:[]});
   buckets.get(id).list.push(v);
  }
 });
 for(const {scope,list} of buckets.values()){
  const n=list.length;
  if(n<5)continue; // Conservative comparison support, not a publication approval.
  list.sort((a,b)=>a.value-b.value);
  for(let i=0,j;i<n;i=j){
   for(j=i+1;j<n&&list[j].value===list[i].value;j++);
   const rank=(i+j-1)/(2*(n-1));
   const p=Math.round(1000*rank)/10;
   const label=rankGrade(p);
   for(let k=i;k<j;k++)list[k][scope]=review?{p,schools:n}:scope==='national'?{p,label}:label;
  }
 }
 return out;
}
