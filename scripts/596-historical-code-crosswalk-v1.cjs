'use strict';
// #596 offline school identity evidence audit. Exact disclosure-code intersection
// creates candidates, not an authenticated historical population or publication approval.
// No survey responses, school metrics, browser route, or current-geography backfill.
const id=x=>typeof x==='string'&&/^[A-Z0-9]{7}$/.test(x);
const code=x=>typeof x==='string'&&/^S[0-9]{9}$/.test(x);
const label=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=180;
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const keys=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const rule=x=>['EXACT','ADDRESS','NATIONAL'].includes(x);
const positive=x=>Number.isSafeInteger(x)&&x>0;
function auditHistoricalCodeCrosswalk({historical,current}={}){
 if(!keys(historical,['year','as_of','source_sha256','expected_count','rows'])||
 !Number.isSafeInteger(historical.year)||historical.year<2023||
 (historical.as_of!==null&&(!date(historical.as_of)||Number(historical.as_of.slice(0,4))!==historical.year))||
 !sha(historical.source_sha256)||!positive(historical.expected_count)||!Array.isArray(historical.rows)||historical.rows.length!==historical.expected_count)throw Error('INVALID_HISTORICAL_CODE_ROSTER');
 if(!keys(current,['year','expected_count','rows'])||!Number.isSafeInteger(current.year)||current.year<=historical.year||
 !positive(current.expected_count)||!Array.isArray(current.rows)||current.rows.length!==current.expected_count)throw Error('INVALID_CURRENT_CODE_PROFILE');
 const h=new Map(),c=new Map(),ids=new Map();
 for(const row of historical.rows){
  if(!Array.isArray(row)||row.length!==4||!code(row[0])||h.has(row[0])||!row.slice(1,3).every(label)||(row[3]!==null&&!label(row[3])))throw Error('INVALID_HISTORICAL_CODE_ROW');
  const [official,name,province,office]=row;
  h.set(official,{name,province,office});
 }
 for(const row of current.rows){
  if(!Array.isArray(row)||row.length!==3||!id(row[0])||!code(row[1])||!rule(row[2])||ids.has(row[0])||c.has(row[1]))throw Error('INVALID_CURRENT_CODE_ROW');
  const [school_id,official,mapping_rule]=row;
  ids.set(school_id,official);c.set(official,{school_id,mapping_rule});
 }
 const by_rule={EXACT:0,ADDRESS:0,NATIONAL:0},current_by_rule={EXACT:0,ADDRESS:0,NATIONAL:0};
 for(const p of c.values())current_by_rule[p.mapping_rule]++;
 let matched=0;
 for(const official of h.keys())if(c.has(official)){matched++;by_rule[c.get(official).mapping_rule]++;}
 const summary=Object.freeze({historical_year:historical.year,historical_as_of:historical.as_of,historical_source_sha256:historical.source_sha256,current_profile_year:current.year,
 historical_count:h.size,historical_office_missing_count:[...h.values()].filter(x=>x.office===null).length,current_profile_count:c.size,code_intersection:matched,historical_without_current_profile_code:h.size-matched,current_profile_without_historical_code:c.size-matched,
 matched_by_rule:Object.freeze({...by_rule}),current_by_rule:Object.freeze({...current_by_rule}),source_authenticated:false,historical_scope_verified:false,comparison_enabled:false,production_ready:false,status:'OFFLINE_CODE_CANDIDATES_ONLY'});
 return Object.freeze({summary,lookupCurrent(official){
  const p=c.get(official);return p?Object.freeze({...p}):null;
 },lookupCurrentSchoolId(school_id){
  const official=ids.get(school_id);return official?Object.freeze({disclosure_code:official,...c.get(official)}):null;
 },lookup(official){
  if(!code(official)||!h.has(official))return null;
  const old=h.get(official),now=c.get(official);
  return Object.freeze({disclosure_code:official,historical_name:old.name,historical_province:old.province,historical_office:old.office,
   school_id:now?.school_id??null,current_mapping_rule:now?.mapping_rule??null,identity_status:now?'CODE_MATCH_REQUIRES_HISTORICAL_REVIEW':'NO_CURRENT_PROFILE_CODE',comparison_enabled:false});
 }});
}
module.exports={auditHistoricalCodeCrosswalk};
