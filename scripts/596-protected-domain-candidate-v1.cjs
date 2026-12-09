'use strict';
// Offline synthetic rehearsal, never an authorization or public API payload.
// Caller MUST authenticate the independent roster, same-edition approved sanitized values,
// visibility review and current session; no protected production records in this module.
const {auditProtectedComparison}=require('./596-protected-comparison-preflight-v1.cjs');
const domains=Object.freeze(['학생·학부모 문화','교직원 문화','조직운영','업무부하','교직관행','체험학습 관행','복무관행','학교환경'].map(s=>'domain:'+s));
const scoreFormat=/^(100(?:\.0)?|(?:0|[1-9][0-9]?)(?:\.[0-9])?)점$/;
const exactKeys=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const canonical=m=>JSON.stringify([m.year,m.edition,m.metric,m.audience,m.required_level,m.min_valid_schools,Object.keys(m.evidence).sort().map(k=>[k,m.evidence[k]]),m.schools.map(s=>[s.id,s.province,s.office,s.state,s.individually_releasable,s.small_school_clear]).sort((a,b)=>a[0].localeCompare(b[0]))]);
function buildScoreRehearsal({manifest,values,review},family){
 const audit=auditProtectedComparison(manifest);
 if(family==='domain'?manifest.year!==2025||!domains.includes(manifest.metric)||manifest.required_level!==1||manifest.min_valid_schools<10:family!=='vi2026'||manifest.year!==2026||!/^vi_score:Q(0[1-9]|1[0-3])$/.test(manifest.metric)||manifest.required_level!==1||manifest.min_valid_schools<10)throw Error('UNSUPPORTED_DOMAIN_PLAN');
 // Refuse the entire plan if a contributor is hidden, its small-school clearance
 // is not established (including missing rows), or any global evidence is absent.
 if(audit.reason_codes.some(x=>x!=='INSUFFICIENT_VALID_SCHOOLS')||manifest.schools.some(s=>!s.small_school_clear))throw Error('PROTECTED_DOMAIN_PLAN_BLOCKED');
 if(!Array.isArray(values)||!exactKeys(review,['manifest','values']))throw Error('DOMAIN_REVIEW_REQUIRED');
 auditProtectedComparison(review.manifest);
 if(canonical(manifest)!==canonical(review.manifest))throw Error('DOMAIN_REVIEW_MISMATCH');
 const eligible=new Set(manifest.schools.filter(s=>s.state==='RELEASABLE').map(s=>s.id));
 const parse=rows=>{
  if(!Array.isArray(rows)||rows.length!==eligible.size)throw Error('DOMAIN_VALUE_MISMATCH');
  const map=new Map();
  for(const row of rows){
   if(!Array.isArray(row)||row.length!==2||!eligible.has(row[0])||map.has(row[0])||typeof row[1]!=='string'||!scoreFormat.test(row[1]))throw Error('DOMAIN_VALUE_MISMATCH');
   // Use exact integer tenths for sums, preserving actual zero; no coercion of null.
   const v=Number(row[1].slice(0,-1))*10;
   const tenths=Math.round(v);
   if(!Number.isFinite(v)||tenths<0||tenths>1000||Math.abs(v-tenths)>1e-8)throw Error('DOMAIN_VALUE_MISMATCH');
   map.set(row[0],tenths);
  }return map;
 };
 const scores=parse(values),reviewed=parse(review.values);
 if([...scores].some(([id,v])=>reviewed.get(id)!==v))throw Error('DOMAIN_REVIEW_MISMATCH');
 const {year,edition,metric,audience,min_valid_schools:minimum}=manifest;
 const make=()=>({total:0,valid:0,sum:0});
 const add=(g,v)=>{g.total++;if(v!==undefined){g.valid++;g.sum+=v;}};
 const finish=(g,min)=>g.valid<min?{status:'SUPPRESSED',mean:null,total:null,valid:null,without_value:null}:{status:'INTERNAL_REVIEW_ONLY',mean:g.sum/g.valid/10,total:g.total,valid:g.valid,without_value:g.total-g.valid};
 const national=make(),provinces=new Map();
 for(const s of manifest.schools){
  let p=provinces.get(s.province);if(!p){p={stats:make(),offices:new Map()};provinces.set(s.province,p);}
  let o=p.offices.get(s.office);if(!o){o={stats:make(),schools:[]};p.offices.set(s.office,o);}
  const v=scores.get(s.id),school=make();for(const g of [national,p.stats,o.stats,school])add(g,v);
  o.schools.push({key:s.id,...finish(school,1)});
 }
 function list({level='province',province=null,office=null}={}){
  let stats,rows;
  if(level==='province'&&province===null&&office===null){stats=national;rows=[...provinces].map(([key,p])=>({key,...finish(p.stats,minimum)}));}
  else if(level==='office'&&typeof province==='string'&&office===null&&provinces.has(province)){const p=provinces.get(province);stats=p.stats;rows=[...p.offices].map(([key,o])=>({key,...finish(o.stats,minimum)}));}
  else if(level==='school'&&typeof province==='string'&&typeof office==='string'&&provinces.get(province)?.offices.has(office)){const o=provinces.get(province).offices.get(office);stats=o.stats;rows=o.schools.map(s=>({...s}));}
  else throw Error('INVALID_DOMAIN_SCOPE');
  const summary=finish(stats,minimum);
  return {year,edition,metric,audience,unit:'점',method:'EQUAL_SCHOOL_WEIGHT',comparison_enabled:false,publication_status:'INTERNAL_REHEARSAL_ONLY',summary,rows:rows.sort((a,b)=>a.key.localeCompare(b.key,'ko'))};
 }
 return Object.freeze({list});
}
function buildProtectedDomainCandidate(input){return buildScoreRehearsal(input,'domain');}
// Internal numerical core; this is not a release interface.
function buildProtectedViScoreRehearsal(input){return buildScoreRehearsal(input,'vi2026');}
module.exports={buildProtectedDomainCandidate,buildProtectedViScoreRehearsal,domains};
