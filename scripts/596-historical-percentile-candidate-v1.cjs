'use strict';
// Internal calculation rehearsal only. Not a web/API payload or approval mechanism.
// Caller must authenticate roster bytes and visibility evidence outside this module.
// Accepts only previously public historical percentiles, not protected numeric values.
const {preflightRoster,publicValues}=require('./596-historical-roster-preflight-v1.cjs');
const nonempty=s=>typeof s==='string'&&s.trim()===s&&s.length>0;
const exactKeys=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
function buildHistoricalPercentileCandidate({roster,history,year,visibility}){
 const audit=preflightRoster(roster,history,year);
 if(audit.public_values_outside_roster||audit.domestic_unknown_scope)throw Error('HISTORICAL_SCOPE_INCOMPLETE');
 const values=publicValues(history,year);
 if(!nonempty(history.data_version)||!nonempty(history.updated)||!/^\d{4}-\d{2}-\d{2}$/.test(history.updated)||!Number.isFinite(Date.parse(history.updated))||new Date(history.updated).toISOString().slice(0,10)!==history.updated||!nonempty(history.percentile_methods?.[String(year)]))throw Error('HISTORICAL_METRIC_METADATA_MISSING');
 // Bind both exact reviewed values and normalized jurisdiction rows, not just IDs
 // or version labels. Caller still authenticates independent review and original bytes.
 if(!exactKeys(visibility,['year','history_version','history_updated','percentile_definition','roster_sha256','roster_as_of','roster_source_url','population_reference','reviewed_values','reviewed_roster_rows'])||
 visibility.year!==year||visibility.history_version!==history.data_version||visibility.history_updated!==history.updated||
 visibility.percentile_definition!==history.percentile_methods[String(year)]||
 visibility.roster_sha256!==roster.source_sha256||visibility.roster_as_of!==roster.as_of||
 visibility.roster_source_url!==roster.source_url||visibility.population_reference!==roster.population_reference||
 !Array.isArray(visibility.reviewed_values)||visibility.reviewed_values.length!==values.size||
 !Array.isArray(visibility.reviewed_roster_rows)||visibility.reviewed_roster_rows.length!==roster.rows.length)throw Error('PUBLIC_VISIBILITY_REVIEW_INCOMPLETE');
 const reviewed=new Set();
 for(const v of visibility.reviewed_values){
  if(!Array.isArray(v)||v.length!==2||reviewed.has(v[0])||!values.has(v[0])||!Object.is(values.get(v[0]),v[1]))throw Error('PUBLIC_VISIBILITY_REVIEW_INCOMPLETE');
  reviewed.add(v[0]);
 }
 const expected=new Map(roster.rows.map(row=>[row[0],row]));
 const checked=new Set();
 for(const row of visibility.reviewed_roster_rows){
  if(!Array.isArray(row)||row.length!==4||checked.has(row[0])||!expected.has(row[0])||!row.every((v,i)=>Object.is(v,expected.get(row[0])[i])))throw Error('REVIEWED_ROSTER_MISMATCH');
  checked.add(row[0]);
 }
 // Copy primitive metadata now; later caller mutation cannot rewrite a calculated edition.
 const definition=history.percentile_methods[String(year)],historyVersion=history.data_version,historyUpdated=history.updated,rosterAsOf=roster.as_of,rosterSource=roster.source_url;
 const make=()=>({total:0,valid:0,sum:0});
 const add=(g,v)=>{g.total++;if(v!==null){g.valid++;g.sum+=v;}};
 const finish=g=>({total:g.total,valid:g.valid,without_public_value:g.total-g.valid,mean:g.valid?g.sum/g.valid:null});
 const national=make(),provinces=new Map();let overseas=0;
 for(const [id,province,office,kind] of roster.rows){
  // Overseas schools have no Korean education-office jurisdiction; exclude explicitly from
  // this domestic drilldown rather than assign an invented province/office.
  if(kind==='OVERSEAS'){overseas++;continue;}
  let p=provinces.get(province);if(!p){p={stats:make(),offices:new Map()};provinces.set(province,p);}
  let o=p.offices.get(office);if(!o){o={stats:make(),schools:[]};p.offices.set(office,o);}
  const v=values.get(id)??null;
  add(national,v);add(p.stats,v);add(o.stats,v);
  o.schools.push({key:id,label:null,total:1,valid:v===null?0:1,without_public_value:v===null?1:0,mean:v});
 }
 if(!national.total)throw Error('NO_DOMESTIC_POPULATION');
 const sort=(a,b)=>String(a.key).localeCompare(String(b.key),'ko');
 // Same list shape as the existing public drilldown (plus explicit missing/source metadata).
 function list({level='province',province=null,office=null}={}){
  let stats,rows;
  if(level==='province'&&province===null&&office===null){stats=national;rows=[...provinces].map(([key,p])=>({key,label:key,...finish(p.stats)}));}
  else if(level==='office'&&typeof province==='string'&&office===null&&provinces.has(province)){const p=provinces.get(province);stats=p.stats;rows=[...p.offices].map(([key,o])=>({key,label:key,...finish(o.stats)}));}
  else if(level==='school'&&typeof province==='string'&&typeof office==='string'&&provinces.get(province)?.offices.has(office)){const o=provinces.get(province).offices.get(office);stats=o.stats;rows=o.schools.map(s=>({...s}));}
  else throw Error('INVALID_HISTORICAL_COMPARISON_SCOPE');
  return {metric:'beagu_percentile',year,kind:'edu',unit:'백분위',method:'EQUAL_SCHOOL_WEIGHT',percentile_definition:definition,source_history_version:historyVersion,source_history_updated:historyUpdated,roster_as_of:rosterAsOf,roster_source_url:rosterSource,geography_basis:'HISTORICAL_ROSTER_CANDIDATE_NOT_AUTHENTICATED',population_basis:'DOMESTIC_ELIGIBLE_SCHOOLS',excluded_overseas_schools:overseas,comparison_enabled:false,status:'INTERNAL_REHEARSAL_ONLY',...finish(stats),rows:rows.sort(sort)};
 }
 return Object.freeze({list});
}
module.exports={buildHistoricalPercentileCandidate};
