'use strict';
// DEV-0596 HOLD — official aggregate population benchmarks are not school-code rosters.
// Reference dates are the previous year's April 1, NOT the publication/manual year.
// Main and branch schools count separately; other school types are excluded.
const provinces=Object.freeze(['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주']);
const refs={
 2023:{manual:2024,main:6164,branch:143,url:'https://www.goe.go.kr/resource/old/BBSMSTR_000000030215/BBS_202403190130166241.pdf#page=13',rows:[[604,0],[305,0],[239,2],[262,6],[154,1],[149,3],[121,1],[53,0],[1329,18],[349,18],[255,12],[412,8],[417,2],[427,24],[466,28],[508,16],[114,4]]},
 2024:{manual:2025,main:6171,branch:131,url:'https://www.jne.go.kr/upload/open/na/bbs_288/ntt_5138535/doc_e9ecfafb-fe85-440e-8c24-ed2585b9174f1741a0716b19425.pdf#page=13',rows:[[605,0],[304,0],[240,2],[264,6],[154,1],[150,2],[121,1],[53,0],[1335,16],[347,17],[255,12],[414,8],[413,2],[426,22],[468,22],[508,16],[114,4]]},
 2025:{manual:2026,main:6182,branch:118,url:'https://www.goe.go.kr/resource/goe/na/bbs_2675/2026/03/e76881ab-1309-4368-9c1a-c009e8ebd3f8.pdf#page=13',rows:[[606,0],[303,0],[239,0],[265,6],[154,1],[151,3],[122,1],[55,0],[1351,15],[347,10],[256,11],[411,9],[407,2],[424,20],[467,21],[510,15],[114,4]]}
};
function getDisclosurePopulationReference(year){
 if(!Number.isSafeInteger(year)||!Object.hasOwn(refs,year))throw Error('UNSUPPORTED_DISCLOSURE_REFERENCE_YEAR');
 const x=refs[year],groups=Object.freeze(provinces.map((province,i)=>Object.freeze({province,main:x.rows[i][0],branch:x.rows[i][1],total:x.rows[i][0]+x.rows[i][1]})));
 if(groups.reduce((n,g)=>n+g.main,0)!==x.main||groups.reduce((n,g)=>n+g.branch,0)!==x.branch)throw Error('REFERENCE_TRANSCRIPTION_MISMATCH');
 return Object.freeze({year,as_of:year+'-04-01',manual_year:x.manual,source_url:x.url,printed_page:7,scope:'DISCLOSURE_ELEMENTARY_MAIN_AND_BRANCH',main:x.main,branch:x.branch,total:x.main+x.branch,groups,identity_roster_available:false,comparison_enabled:false});
}
const keys=(x,ks)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===ks.length&&ks.every(k=>Object.hasOwn(x,k));
const nonnegative=x=>Number.isSafeInteger(x)&&x>=0;
function auditDisclosurePopulationCounts(input){
 if(!keys(input,['reference_year','observed_kind','observed_as_of','expected_count','groups'])||
 !['PRESERVED_DISCLOSURE_FILE_CANDIDATE','USER_WORKBOOK_LABEL_CANDIDATE'].includes(input.observed_kind)||
 input.observed_as_of!==null||!nonnegative(input.expected_count)||!Array.isArray(input.groups)||input.groups.length!==provinces.length)throw Error('INVALID_DISCLOSURE_POPULATION_CANDIDATE');
 const ref=getDisclosurePopulationReference(input.reference_year),observed=new Map();
 for(const row of input.groups){
  if(!Array.isArray(row)||row.length!==2||!provinces.includes(row[0])||observed.has(row[0])||!nonnegative(row[1]))throw Error('INVALID_OBSERVED_PROVINCE_COUNT');
  observed.set(row[0],row[1]);
 }
 if([...observed.values()].reduce((a,b)=>a+b,0)!==input.expected_count)throw Error('OBSERVED_COUNT_MISMATCH');
 const groups=Object.freeze(ref.groups.map(g=>Object.freeze({...g,observed:observed.get(g.province),difference:observed.get(g.province)-g.total})));
 const matching=groups.filter(g=>g.difference===0).length;
 return Object.freeze({reference:ref,observed_kind:input.observed_kind,observed_as_of:null,observed_total:input.expected_count,total_difference:input.expected_count-ref.total,matching_regions:matching,all_regional_counts_match:matching===17,
 groups,scope_status:'AGGREGATE_COUNT_EVIDENCE_ONLY',source_authenticated:false,historical_scope_verified:false,identity_verified:false,comparison_enabled:false,production_ready:false});
}
module.exports={getDisclosurePopulationReference,auditDisclosurePopulationCounts};
