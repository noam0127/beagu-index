'use strict';
// Internal, offline manifest audit; never returns a school ID, value, mean or release authorization.
// Conservative policy: exact institutional sums may use ONLY individually releasable school values
// for the same audience and fixed edition. A minimum count alone cannot prevent differencing.
// Missing or withheld observations are not zero; withheld or unverified membership blocks the
// containing aggregate rather than silently switching to a different population.
// Evidence declarations are prerequisites, not authentication of the source.
const id=x=>typeof x==='string'&&/^[A-Z0-9]{7}$/.test(x);
const token=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,120}$/.test(x);
const label=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=160;
const sameKeys=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const states=new Set(['RELEASABLE','MISSING','WITHHELD','UNVERIFIED']);
function auditProtectedComparison(m){
 const fail=()=>{throw Error('INVALID_PROTECTED_PLAN')};
 if(!sameKeys(m,['year','edition','metric','audience','required_level','min_valid_schools','evidence','schools'])||
 !Number.isSafeInteger(m.year)||m.year<2023||!token(m.edition)||!label(m.metric)||
 ![1,2].includes(m.audience)||![1,2].includes(m.required_level)||
 !Number.isSafeInteger(m.min_valid_schools)||m.min_valid_schools<2||
 !Array.isArray(m.schools)||!m.schools.length)fail();
 const evidenceKeys=['historical_scope','independent_population','school_visibility','small_school_policy','fixed_edition','prior_release_audit','server_auth_revocation'];
 if(!sameKeys(m.evidence,evidenceKeys)||evidenceKeys.some(k=>typeof m.evidence[k]!=='boolean'))fail();
 const ids=new Set(),national=[],provinces=new Map(),offices=new Map();
 const add=(map,key,row)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(row);};
 for(const s of m.schools){
  if(!sameKeys(s,['id','province','office','state','individually_releasable','small_school_clear'])||
   !id(s.id)||ids.has(s.id)||!states.has(s.state)||
   !(s.province===null||label(s.province))||!(s.office===null||label(s.office))||
   s.province===null&&s.office!==null||
   typeof s.individually_releasable!=='boolean'||typeof s.small_school_clear!=='boolean')fail();
  if(s.state!=='RELEASABLE'&&s.individually_releasable)fail();
  ids.add(s.id);national.push(s);
  if(s.province!==null)add(provinces,s.province,s);
  if(s.province!==null&&s.office!==null)add(offices,JSON.stringify([s.province,s.office]),s);
 }
 const globalReasons=[];
 if(m.audience<m.required_level)globalReasons.push('LEVEL_DENIED');
 for(const k of evidenceKeys)if(!m.evidence[k])globalReasons.push('EVIDENCE_REQUIRED:'+k);
 if(national.some(s=>s.province===null||s.office===null))globalReasons.push('UNKNOWN_JURISDICTION');
 const summary={national:{reviewable:0,blocked:0},province:{reviewable:0,blocked:0},office:{reviewable:0,blocked:0},school:{reviewable:0,blocked:0}};
 const reasons=new Set(globalReasons);
 function evaluate(rows,scope){
  const local=[...globalReasons];
  if(rows.some(s=>s.state==='WITHHELD'||s.state==='UNVERIFIED'||s.state==='RELEASABLE'&&(!s.individually_releasable||!s.small_school_clear)))local.push('NONVISIBLE_CONTRIBUTION');
  const visible=rows.filter(s=>s.state==='RELEASABLE'&&s.individually_releasable&&s.small_school_clear).length;
  // Missing contributes no value; its status must have passed the visibility evidence audit.
  if(visible<(scope==='school'?1:m.min_valid_schools))local.push('INSUFFICIENT_VALID_SCHOOLS');
  for(const x of local)reasons.add(x);
  summary[scope][local.length?'blocked':'reviewable']++;
 }
 evaluate(national,'national');
 for(const rows of provinces.values())evaluate(rows,'province');
 for(const rows of offices.values())evaluate(rows,'office');
 for(const s of national)evaluate([s],'school');
 // These are internal counts of audited scopes, NOT school response counts or a public payload.
 return {year:m.year,comparison_enabled:false,scope_summary:summary,reason_codes:[...reasons].sort(),status:'INTERNAL_REVIEW_ONLY'};
}
module.exports={auditProtectedComparison};
