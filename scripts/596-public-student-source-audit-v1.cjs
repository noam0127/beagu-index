'use strict';
// #596 public-source reconciliation, for review only. Never updates a source,
// infers school identity by similarity, or enables a metric or historical scope.
function auditPublicStudentCounts({directory,basics,province,office,reference}){
 if(directory?.schema_version!==2||directory.source!=='public.schools'||!Array.isArray(directory.rows)||directory.count!==directory.rows.length||
 basics?.version!=='schoolinfo-2026-certified-v1'||basics.source_year!==2026||JSON.stringify(basics.columns)!==JSON.stringify(['school_id','student_count','certified_teacher_total','certified_male_count','second_grade_count'])||!Array.isArray(basics.rows)||
 typeof province!=='string'||!province||typeof office!=='string'||!office||reference?.year!==2026||!/^2026-\d{2}-\d{2}$/.test(reference.as_of)||!Number.isFinite(Date.parse(reference.as_of))||new Date(reference.as_of).toISOString().slice(0,10)!==reference.as_of||
 !/^https:\/\//.test(reference.source_url)||!Array.isArray(reference.rows)||!Number.isSafeInteger(reference.total_schools)||reference.total_schools<1||reference.rows.length!==reference.total_schools||!Number.isSafeInteger(reference.total_students)||reference.total_students<0)throw Error('INVALID_AUDIT_INPUT');
 const names=new Map(),ids=new Set(),values=new Map(),external=new Map();
 for(const row of directory.rows){
  if(!Array.isArray(row)||row.length!==5||typeof row[0]!=='string'||! /^[A-Z0-9]{7}$/.test(row[0])||ids.has(row[0]))throw Error('INVALID_DIRECTORY_ID');
  ids.add(row[0]);
  if(row[2]!==province||row[3]!==office)continue;
  if(typeof row[1]!=='string'||!row[1]||names.has(row[1]))throw Error('AMBIGUOUS_SCOPED_NAME');
  names.set(row[1],row[0]);
 }
 if(!names.size)throw Error('EMPTY_SCOPE');
 for(const row of basics.rows){
  if(!Array.isArray(row)||row.length!==5||!ids.has(row[0])||values.has(row[0])||!Number.isSafeInteger(row[1])||row[1]<0)throw Error('INVALID_BASIC_ROW');
  values.set(row[0],row[1]);
 }
 let referenceSum=0;
 for(const row of reference.rows){
  if(!Array.isArray(row)||row.length!==2||typeof row[0]!=='string'||!row[0]||external.has(row[0])||!Number.isSafeInteger(row[1])||row[1]<0)throw Error('INVALID_REFERENCE_ROW');
  external.set(row[0],row[1]);referenceSum+=row[1];
 }
 if(referenceSum!==reference.total_students)throw Error('REFERENCE_TOTAL_MISMATCH');
 let localSum=0,valid=0,matching=0,matchedNames=0;
 const mismatches=[],missingValues=[],onlyLocal=[],onlyReference=[];
 for(const [name,id] of names){
  const v=values.get(id);
  if(v!==undefined){localSum+=v;valid++;}else missingValues.push({id,name});
  if(!external.has(name)){onlyLocal.push({id,name});continue;}
  matchedNames++;
  if(v===undefined)continue;
  if(v===external.get(name))matching++;
  else mismatches.push({id,name,local:v,reference:external.get(name)});
 }
 for(const name of external.keys())if(!names.has(name))onlyReference.push(name);
 const complete=onlyLocal.length===0&&onlyReference.length===0&&missingValues.length===0&&mismatches.length===0;
 return {status:complete?'EXACT_SCOPED_NAME_AND_VALUE_MATCH':'REVIEW_REQUIRED',source_url:reference.source_url,source_as_of:reference.as_of,identity_basis:'EXACT_NAME_WITHIN_OFFICE_NOT_OFFICIAL_ID',local_schools:names.size,reference_schools:external.size,matched_names:matchedNames,valid,matching,local_students:localSum,reference_students:referenceSum,local_mean:valid?localSum/valid:null,reference_mean:referenceSum/external.size,mismatches,missingValues,onlyLocal,onlyReference,comparison_enabled:false,source_authenticated:false};
}
module.exports={auditPublicStudentCounts};
