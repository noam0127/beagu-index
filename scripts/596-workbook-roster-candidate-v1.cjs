'use strict';
// #596 HOLD — a dated user workbook is not an authenticated school roster.
// Only labels and candidate counts; never use them to enable historical comparison.
const {createHash}=require('node:crypto');
const provinces=new Set(['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주']);
const label=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const id=x=>typeof x==='string'&&/^[A-Z0-9]{7}$/.test(x);
const hex=(x,n)=>typeof x==='string'&&new RegExp('^[a-f0-9]{'+n+'}$').test(x);
const keys=(x,ks)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const key=(...x)=>JSON.stringify(x);
function digest(names){return createHash('sha1').update(JSON.stringify([...names].sort()),'utf8').digest('hex');}
function auditWorkbookRosterCandidate({workbook,directory,reference=null}={}){
 if(!keys(workbook,['label_year','source_kind','modified_at','official_year','as_of','expected_count','rows'])||![2023,2024,2025].includes(workbook.label_year)||workbook.source_kind!=='USER_WORKBOOK_UNVERIFIED'||typeof workbook.modified_at!=='string'||!Number.isFinite(Date.parse(workbook.modified_at))||workbook.official_year!==null||workbook.as_of!==null||!Number.isSafeInteger(workbook.expected_count)||workbook.expected_count<1||!Array.isArray(workbook.rows)||workbook.rows.length!==workbook.expected_count)throw Error('INVALID_WORKBOOK_ROSTER_CANDIDATE');
 if(directory?.schema_version!==2||directory.source!=='public.schools'||!Array.isArray(directory.rows)||directory.count!==directory.rows.length)throw Error('INVALID_CURRENT_DIRECTORY');
 const historical=new Map(),triples=new Set(),regional=new Map(),current=new Map(),currentIds=new Set();
 for(const row of workbook.rows){
  if(!Array.isArray(row)||row.length!==3||!provinces.has(row[0])||!label(row[1])||!label(row[2])||triples.has(key(...row)))throw Error('INVALID_WORKBOOK_ROSTER_ROW');
  triples.add(key(...row));const [p,o,n]=row,k=key(p,n);
  historical.set(k,(historical.get(k)||0)+1);
  if(!regional.has(p))regional.set(p,[]);regional.get(p).push(n);
 }
 for(const row of directory.rows){
  if(!Array.isArray(row)||row.length!==5||!id(row[0])||currentIds.has(row[0])||!label(row[1])||(row[2]!==null&&!label(row[2]))||(row[3]!==null&&!label(row[3])))throw Error('INVALID_CURRENT_DIRECTORY_ROW');
  currentIds.add(row[0]);const k=key(row[2],row[1]);current.set(k,(current.get(k)||0)+1);
 }
 const counts={NO_CURRENT_NAME_REGION_CANDIDATE:0,ONE_CURRENT_NAME_REGION_CANDIDATE:0,MULTIPLE_CURRENT_NAME_REGION_CANDIDATES:0};
 let duplicated_name_region_rows=0,unique_both_rows=0;
 for(const [k,n] of historical){const m=current.get(k)||0;counts[m===0?'NO_CURRENT_NAME_REGION_CANDIDATE':m===1?'ONE_CURRENT_NAME_REGION_CANDIDATE':'MULTIPLE_CURRENT_NAME_REGION_CANDIDATES']+=n;if(n>1)duplicated_name_region_rows+=n;if(n===1&&m===1)unique_both_rows++;}
 const baseline=new Map();
 if(reference!==null){
  if(!keys(reference,['year','source_sha256','expected_count','groups'])||!Number.isSafeInteger(reference.year)||reference.year>=workbook.label_year||!hex(reference.source_sha256,64)||!Number.isSafeInteger(reference.expected_count)||reference.expected_count<1||!Array.isArray(reference.groups)||!reference.groups.length)throw Error('INVALID_ROSTER_REFERENCE');
  let total=0;for(const x of reference.groups){if(!Array.isArray(x)||x.length!==3||!provinces.has(x[0])||baseline.has(x[0])||!Number.isSafeInteger(x[1])||x[1]<1||!hex(x[2],40))throw Error('INVALID_ROSTER_REFERENCE_GROUP');baseline.set(x[0],{count:x[1],digest:x[2]});total+=x[1];}
  if(total!==reference.expected_count||baseline.size!==regional.size||[...regional.keys()].some(p=>!baseline.has(p)))throw Error('INCOMPLETE_ROSTER_REFERENCE');
 }
 const groups=Object.freeze([...regional].map(([province,names])=>{
  const name_sha1=digest(names),old=baseline.get(province);
  return Object.freeze({province,count:names.length,name_sha1,reference_count:old?.count??null,reference_name_labels_equal:old?old.count===names.length&&old.digest===name_sha1:null});
 }).sort((a,b)=>a.province.localeCompare(b.province,'ko')));
 return Object.freeze({label_year:workbook.label_year,official_year:null,as_of:null,modified_at:workbook.modified_at,workbook_rows:workbook.rows.length,current_directory_rows:directory.count,distinct_name_region:historical.size,distinct_name_region_office:triples.size,
 duplicated_name_region_rows,duplicate_surplus_rows:workbook.rows.length-historical.size,unique_both_rows,counts:Object.freeze(counts),groups,reference_year:reference?.year??null,reference_source_sha256:reference?.source_sha256??null,reference_matching_regions:reference===null?null:groups.filter(x=>x.reference_name_labels_equal).length,
 source_authenticated:false,historical_scope_verified:false,identity_verified:false,comparison_enabled:false,production_ready:false,status:'WORKBOOK_LABEL_CANDIDATES_ONLY'});
}
module.exports={auditWorkbookRosterCandidate};
