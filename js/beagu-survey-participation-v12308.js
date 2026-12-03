/* v1.23.08 — public participation snapshot schema. No network, no dependencies. */
(function(root){
'use strict';
const YEARS=[2023,2024,2025,2026], REGIONS=['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(o,k));
const maybe=n=>n===null||integer(n);
function validate(s){
 if(!exact(s,['schema','as_of','years'])||s.schema!==1||typeof s.as_of!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(s.as_of)||!Number.isFinite(Date.parse(s.as_of))||!Array.isArray(s.years)||s.years.length!==4)return null;
 if(!s.years.every((y,i)=>{
  if(!exact(y,['year','submissions','schools','regions'])||y.year!==YEARS[i]||!maybe(y.submissions)||!maybe(y.schools)||!Array.isArray(y.regions)||y.regions.length!==17)return false;
  if(y.submissions!==null&&y.schools!==null&&y.schools>y.submissions)return false;
  if(!y.regions.every((r,j)=>exact(r,['region','schools','eligible'])&&r.region===REGIONS[j]&&maybe(r.schools)&&maybe(r.eligible)&&(r.schools===null||r.eligible===null||r.schools<=r.eligible)))return false;
  const known=y.regions.reduce((sum,r)=>sum+(r.schools??0),0);
  return y.schools===null||known<=y.schools;
 }))return null;
 return s;
}
function rate(r){return integer(r.schools)&&integer(r.eligible)&&r.eligible>0?r.schools/r.eligible*100:null;}
const api={YEARS:Object.freeze(YEARS),REGIONS:Object.freeze(REGIONS),validate,rate};
if(typeof module==='object'&&module.exports)module.exports=api;
if(root)root.BeaguSurveyParticipation=Object.freeze(api);
})(typeof window==='object'?window:null);
