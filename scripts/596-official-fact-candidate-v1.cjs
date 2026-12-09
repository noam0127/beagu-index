'use strict';
// Offline synthetic-only comparison. Never a route, static artifact, authorization or production release.
// Survey year selects the existing detail UI; source year selects the historical roster.
// Source-year geography is a candidate convention, subject to explicit release review.
const {auditProtectedComparison}=require('./596-protected-comparison-preflight-v1.cjs');
const definitions=Object.freeze([{"year":2024,"source_year":2024,"metric":"official:admin_employees","unit":"명","level":1,"scale":0},{"year":2024,"source_year":2024,"metric":"official:classes","unit":"학급","level":1,"scale":0},{"year":2024,"source_year":2024,"metric":"official:school_employees","unit":"명","level":1,"scale":0},{"year":2024,"source_year":2024,"metric":"official:students","unit":"명","level":1,"scale":0},{"year":2024,"source_year":2024,"metric":"official:students_per_class","unit":"명","level":1,"scale":0},{"year":2024,"source_year":2024,"metric":"official:teachers","unit":"명","level":1,"scale":0},{"year":2025,"source_year":2023,"metric":"official:september_participation_rate","unit":"%","level":2,"scale":2},{"year":2025,"source_year":2024,"metric":"official:cafeterias","unit":"개","level":1,"scale":0},{"year":2025,"source_year":2024,"metric":"official:classrooms","unit":"실","level":1,"scale":0},{"year":2025,"source_year":2024,"metric":"official:gym_spaces","unit":"개","level":1,"scale":0},{"year":2025,"source_year":2024,"metric":"official:junior_teacher_ratio","unit":"%","level":1,"scale":2},{"year":2025,"source_year":2024,"metric":"official:land_area","unit":"㎡","level":1,"scale":0},{"year":2025,"source_year":2024,"metric":"official:male_teacher_ratio","unit":"%","level":1,"scale":2},{"year":2025,"source_year":2024,"metric":"official:playground_area","unit":"㎡","level":1,"scale":0},{"year":2025,"source_year":2024,"metric":"official:students","unit":"명","level":1,"scale":0},{"year":2025,"source_year":2024,"metric":"official:teacher_support_spaces","unit":"개","level":1,"scale":0},{"year":2025,"source_year":2024,"metric":"official:teachers","unit":"명","level":1,"scale":0},{"year":2025,"source_year":2025,"metric":"official:district_housing_price_mean","unit":"원","level":2,"scale":0}].map(d=>Object.freeze(d)));
const keys=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===k.length&&k.every(v=>Object.hasOwn(x,v));
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const def=(year,metric)=>{const d=definitions.find(x=>x.year===year&&x.metric===metric);if(!d)throw Error('UNSUPPORTED_OFFICIAL_FACT');return d;};
const canonical=m=>JSON.stringify([m.year,m.edition,m.metric,m.audience,m.required_level,m.min_valid_schools,Object.keys(m.evidence).sort().map(k=>[k,m.evidence[k]]),m.schools.map(s=>[s.id,s.province,s.office,s.state,s.individually_releasable,s.small_school_clear]).sort((a,b)=>a[0].localeCompare(b[0]))]);
function buildOfficialFactCandidate({manifest,metadata,values,review}){
 const audit=auditProtectedComparison(manifest),d=def(manifest.year,manifest.metric);
 if(manifest.required_level!==d.level||manifest.min_valid_schools<5||audit.reason_codes.some(x=>x!=='INSUFFICIENT_VALID_SCHOOLS')||manifest.schools.some(s=>!s.small_school_clear))throw Error('OFFICIAL_PLAN_BLOCKED');
 const validateMeta=(m,plan)=>{
  if(!keys(m,['source_year','roster_year','as_of','unit','source_kind','edition','source_refs'])||m.source_year!==d.source_year||m.roster_year!==d.source_year||!date(m.as_of)||Number(m.as_of.slice(0,4))!==d.source_year||m.unit!==d.unit||m.source_kind!=='SYNTHETIC_APPROVED_OFFICIAL_FIXTURE'||m.edition!==plan.edition||!Array.isArray(m.source_refs)||!m.source_refs.length||m.source_refs.some(x=>typeof x!=='string'||!/^fixture:[A-Za-z0-9_.:-]{1,120}$/.test(x))||new Set(m.source_refs).size!==m.source_refs.length)throw Error('OFFICIAL_METADATA_MISMATCH');
  return JSON.stringify([m.source_year,m.roster_year,m.as_of,m.unit,m.source_kind,m.edition,[...m.source_refs].sort()]);
 };
 if(!keys(review,['manifest','metadata','values']))throw Error('OFFICIAL_REVIEW_REQUIRED');
 auditProtectedComparison(review.manifest);
 const meta=validateMeta(metadata,manifest);
 if(meta!==validateMeta(review.metadata,review.manifest)||canonical(manifest)!==canonical(review.manifest))throw Error('OFFICIAL_REVIEW_MISMATCH');
 const allowed=new Set(manifest.schools.filter(s=>s.state==='RELEASABLE').map(s=>s.id));
 const refs=new Set(metadata.source_refs);
 // Exact hundredths, preserving zero and rejecting loose numeric coercion. Limit fixture
 // magnitude so converting the rounded result back to a number is lossless at this scale.
 const parse=rows=>{
  if(!Array.isArray(rows)||rows.length!==allowed.size)throw Error('OFFICIAL_VALUE_MISMATCH');
  const map=new Map();
  for(const row of rows){
   if(!keys(row,['id','value','source_ref'])||!allowed.has(row.id)||map.has(row.id)||!refs.has(row.source_ref)||typeof row.value!=='string'||! /^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,2})?$/.test(row.value)||d.scale===0&&row.value.includes('.'))throw Error('OFFICIAL_VALUE_MISMATCH');
   const [whole,frac='']=row.value.split('.'),v=BigInt(whole)*100n+BigInt(frac.padEnd(2,'0'));
   if(d.unit==='%'&&v>10000n)throw Error('OFFICIAL_VALUE_MISMATCH');
   map.set(row.id,{v,source_ref:row.source_ref});
  }return map;
 };
 const actual=parse(values),checked=parse(review.values);
 if([...actual].some(([id,v])=>checked.get(id)?.v!==v.v||checked.get(id)?.source_ref!==v.source_ref))throw Error('OFFICIAL_REVIEW_MISMATCH');
 const frozenMeta={source_year:d.source_year,roster_year:d.source_year,as_of:metadata.as_of,unit:d.unit,edition:manifest.edition,year:manifest.year,metric:manifest.metric,audience:manifest.audience};
 const minimum=manifest.min_valid_schools,make=()=>({total:0,valid:0,sum:0n});
 const add=(g,v)=>{g.total++;if(v!==undefined){g.valid++;g.sum+=v.v;}};
 const finish=(g,min)=>g.valid<min?{status:'SUPPRESSED',mean:null,total:null,valid:null,without_value:null}:{status:'INTERNAL_REVIEW_ONLY',mean:Number((g.sum*2n+BigInt(g.valid))/(2n*BigInt(g.valid)))/100,total:g.total,valid:g.valid,without_value:g.total-g.valid};
 const national=make(),provinces=new Map();
 for(const s of manifest.schools){
  let p=provinces.get(s.province);if(!p){p={stats:make(),offices:new Map()};provinces.set(s.province,p);}
  let o=p.offices.get(s.office);if(!o){o={stats:make(),schools:[]};p.offices.set(s.office,o);}
  const v=actual.get(s.id),school=make();for(const g of [national,p.stats,o.stats,school])add(g,v);
  o.schools.push({key:s.id,...finish(school,1)});
 }
 return Object.freeze({list({level='province',province=null,office=null}={}){
  let stats,rows;
  if(level==='province'&&province===null&&office===null){stats=national;rows=[...provinces].map(([key,p])=>({key,...finish(p.stats,minimum)}));}
  else if(level==='office'&&typeof province==='string'&&office===null&&provinces.has(province)){const p=provinces.get(province);stats=p.stats;rows=[...p.offices].map(([key,o])=>({key,...finish(o.stats,minimum)}));}
  else if(level==='school'&&typeof province==='string'&&typeof office==='string'&&provinces.get(province)?.offices.has(office)){const o=provinces.get(province).offices.get(office);stats=o.stats;rows=o.schools.map(s=>({...s}));}
  else throw Error('INVALID_OFFICIAL_SCOPE');
  return {...frozenMeta,comparison_enabled:false,production_ready:false,publication_status:'INTERNAL_REHEARSAL_ONLY',method:'EQUAL_SCHOOL_WEIGHT',denominator:'VALID_SCHOOLS',rounding:'HALF_UP_2_DECIMALS',summary:finish(stats,minimum),rows:rows.sort((a,b)=>a.key.localeCompare(b.key,'ko'))};
 }});
}
module.exports={buildOfficialFactCandidate,definitions};
