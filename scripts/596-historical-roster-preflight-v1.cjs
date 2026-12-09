'use strict';
// Offline preflight only: never grants release approval, never consumes protected survey values.
// A valid shape or source hash declaration does not authenticate a historical roster.
const verifiedStatuses=new Set(['VERIFIED_LEGACY_RESTORATION','EXISTING_PUBLIC_VALUE_PRESERVED','VETTED_2025_EMPIRICAL_PERCENTILE']);
const id=v=>typeof v==='string'&&/^[A-Z0-9]{7}$/.test(v);
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const label=v=>typeof v==='string'&&v.trim()===v&&v.length>0;
const yearOK=y=>[2023,2024,2025].includes(y);
function publicValues(history,year){
 if(!yearOK(year)||history?.publication_status!=='LV0_EXISTING_PUBLIC_SCOPE'||JSON.stringify(history.years)!=='[2023,2024,2025]'||!Array.isArray(history.rows))throw Error('INVALID_PUBLIC_HISTORY');
 const all=new Set(),valid=new Map();
 for(const row of history.rows){
  if(!id(row?.school_id)||all.has(row.school_id)||!Array.isArray(row.percentiles)||row.percentiles.length!==3||!Array.isArray(row.statuses)||row.statuses.length!==3)throw Error('INVALID_HISTORY_ROW');
  all.add(row.school_id);
  const i=year-2023,v=row.percentiles[i];
  if(typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=100&&verifiedStatuses.has(row.statuses[i]))valid.set(row.school_id,v);
 }
 return valid;
}
function publicIds(history,year){return new Set(publicValues(history,year).keys());}
function auditCoverage({history,directory,presence,year}){
 const valid=publicIds(history,year);
 if(directory?.source!=='public.schools'||directory.schema_version!==2||!Array.isArray(directory.rows)||directory.count!==directory.rows.length)throw Error('INVALID_CURRENT_DIRECTORY');
 const current=new Set();for(const row of directory.rows){if(!Array.isArray(row)||!id(row[0])||current.has(row[0]))throw Error('INVALID_CURRENT_DIRECTORY');current.add(row[0]);}
 const p=presence?.schoolIdsByYear?.[String(year)];
 if(!Array.isArray(p)||p.some(x=>!id(x))||new Set(p).size!==p.length)throw Error('INVALID_PARTICIPATION_LIST');
 const participating=new Set(p);
 return Object.freeze({year,public_values:valid.size,participating_school_ids:participating.size,public_values_outside_current_directory:[...valid].filter(x=>!current.has(x)).length,public_values_outside_participation_list:[...valid].filter(x=>!participating.has(x)).length,participating_outside_current_directory:[...participating].filter(x=>!current.has(x)).length,comparison_enabled:false,scope_status:'HISTORICAL_POPULATION_UNVERIFIED'});
}
function preflightRoster(snapshot,history,year){
 const valid=publicIds(history,year);
 const fail=code=>{throw Error(code)};
 // Official school population must be independent of survey participation and present-day schools.
 if(snapshot?.schema_version!==1||snapshot.year!==year||snapshot.source_kind!=='HISTORICAL_OFFICIAL_SCHOOL_ROSTER'||snapshot.population_kind!=='ALL_ELIGIBLE_SCHOOLS'||!date(snapshot.as_of)||Number(snapshot.as_of.slice(0,4))!==year||!/^https:\/\/(www\.)?schoolinfo\.go\.kr\//.test(snapshot.source_url??'')||!/^https:\/\/[^\s]+$/.test(snapshot.population_reference??'')||!(/^[a-f0-9]{64}$/.test(snapshot.source_sha256??''))||!Number.isSafeInteger(snapshot.official_population)||snapshot.official_population<=0||!Array.isArray(snapshot.rows)||snapshot.rows.length!==snapshot.official_population)fail('INVALID_HISTORICAL_ROSTER_MANIFEST');
 const schools=new Set();
 let missing=0,overseas=0;
 for(const row of snapshot.rows){
  if(!Array.isArray(row)||row.length!==4||!id(row[0])||schools.has(row[0])||!['DOMESTIC','OVERSEAS'].includes(row[3]))fail('INVALID_HISTORICAL_ROSTER_ROW');
  const [,province,office,kind]=row;
  if(kind==='OVERSEAS'){if(province!==null||office!==null)fail('INVALID_HISTORICAL_ROSTER_ROW');overseas++;}
  else{if(province!==null&&!label(province)||office!==null&&!label(office)||province===null&&office!==null)fail('INVALID_HISTORICAL_ROSTER_ROW');if(province===null||office===null)missing++;}
  schools.add(row[0]);
 }
 return Object.freeze({year,source_as_of:snapshot.as_of,roster_total:schools.size,public_values:valid.size,public_values_outside_roster:[...valid].filter(x=>!schools.has(x)).length,domestic_unknown_scope:missing,overseas,comparison_enabled:false,scope_status:'STRUCTURE_ONLY_REQUIRES_SOURCE_AUTHENTICATION_AND_PRIVACY_REVIEW'});
}
module.exports={auditCoverage,preflightRoster,publicValues};
