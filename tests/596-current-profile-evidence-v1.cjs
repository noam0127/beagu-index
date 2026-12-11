'use strict';
const assert=require('node:assert/strict');
const {auditCurrentNonExactProfileEvidence:audit}=require('../scripts/596-current-profile-evidence-v1.cjs');
const {auditHistoricalCodeCrosswalk:historical}=require('../scripts/596-historical-code-crosswalk-v1.cjs');
const code=n=>'S'+String(n).padStart(9,'0'),id=n=>String(n).padStart(7,'0'),clone=o=>JSON.parse(JSON.stringify(o));
const make=(n,patch={})=>({school_id:id(n),disclosure_code:code(n),mapping_rule:'ADDRESS',profile_name:'시험초'+n,profile_region:'경상남도 창원시 마산합포구',profile_office:'창원교육지원청',directory_name:'시험초'+n,directory_region:'경상남도',directory_office:'창원교육지원청(마산센터)',establishment:'공립',directory_status:'운영',closed:'N',suspended:'N',...patch});
const f={year:2026,expected_count:7,rows:[make(1),make(2,{profile_region:null}),make(3,{profile_region:'전남광주통합특별시 북구',profile_office:'전남광주통합특별시광주동부교육지원청',directory_region:'전남광주통합특별시(광주)',directory_office:'전남광주통합특별시광주동부교육지원청'}),make(4,{mapping_rule:'NATIONAL',establishment:'국립',directory_office:'교육부'}),make(5,{profile_name:'다른이름'}),make(6,{suspended:'Y'}),make(7,{profile_region:'경상남도 다른시'})]};
const model=audit(f),s=model.summary;
assert.equal(s.count,7);assert.deepEqual(s.by_rule,{ADDRESS:6,NATIONAL:1});
assert.deepEqual(s.by_category,{NAME_OR_STATUS_REVIEW:2,MISSING_PROFILE_LABEL:1,CHANGWON_CENTER_LABEL:1,INTEGRATED_GWANGJU_LABEL:1,NATIONAL_MINISTRY_LABEL:1,OTHER_LABEL_REVIEW:1});
assert.equal(s.exact_name_count,6);assert.equal(s.exact_office_label_count,1);assert.equal(s.missing_profile_region_count,1);
for(const k of ['source_authenticated','historical_scope_verified','legal_boundary_verified','comparison_enabled','production_ready'])assert.equal(s[k],false);
assert.equal(s.historical_code_matches,null);assert.equal(s.historical_code_absent,null);assert.equal(s.historical_matches_by_category,null);
assert.equal(model.lookup(code(1)).category,'CHANGWON_CENTER_LABEL');assert.equal(model.lookup(code(1)).historical_status,'NOT_RECHECKED');
assert.equal(model.lookup(code(1)).comparison_enabled,false);assert.equal(model.lookup(code(9)),null);
const h=historical({historical:{year:2024,as_of:null,source_sha256:'a'.repeat(64),expected_count:2,rows:[[code(1),'과거학교','A','X'],[code(3),'다른 과거학교','B','Y']]},current:{year:2026,expected_count:7,rows:f.rows.map(r=>[r.school_id,r.disclosure_code,r.mapping_rule])}});
const joined=audit(f,h);assert.equal(joined.summary.historical_code_matches,2);assert.equal(joined.summary.historical_code_absent,5);
assert.equal(joined.summary.historical_matches_by_category.CHANGWON_CENTER_LABEL,1);assert.equal(joined.summary.historical_matches_by_category.INTEGRATED_GWANGJU_LABEL,1);
assert.equal(joined.lookup(code(1)).historical_status,'CODE_MATCH_REQUIRES_HISTORICAL_REVIEW');
assert.equal(joined.lookup(code(2)).historical_status,'NO_HISTORICAL_CODE_IN_SUPPLIED_AUDIT');
assert.equal(joined.summary.comparison_enabled,false);assert.equal(h.lookup(code(1)).historical_office,'X');
const reordered=clone(f);reordered.rows.reverse();assert.deepEqual(audit(reordered).summary,s);
const mutable=clone(f),frozen=audit(mutable);mutable.rows[0].directory_office='변경';assert.equal(frozen.lookup(code(1)).category,'CHANGWON_CENTER_LABEL');
assert.throws(()=>{frozen.summary.by_category.CHANGWON_CENTER_LABEL=9;},TypeError);
function bad(change,re){const x=clone(f);change(x);assert.throws(()=>audit(x),re);}
bad(x=>x.expected_count=8,/INVALID_CURRENT_EVIDENCE_SET/);
bad(x=>x.rows[1].school_id=id(1),/INVALID_CURRENT_EVIDENCE_ROW/);
bad(x=>x.rows[1].disclosure_code=code(1),/INVALID_CURRENT_EVIDENCE_ROW/);
bad(x=>x.rows[1].mapping_rule='EXACT',/INVALID_CURRENT_EVIDENCE_ROW/);
bad(x=>x.rows[1].school_id='bad',/INVALID_CURRENT_EVIDENCE_ROW/);
bad(x=>x.rows[1].disclosure_code='bad',/INVALID_CURRENT_EVIDENCE_ROW/);
bad(x=>x.rows[1].directory_name=null,/INVALID_CURRENT_EVIDENCE_ROW/);
bad(x=>x.rows[1].closed='unknown',/INVALID_CURRENT_EVIDENCE_ROW/);
bad(x=>x.rows[1].raw_response='synthetic',/INVALID_CURRENT_EVIDENCE_ROW/);
const different=clone(f);different.rows[0].school_id=id(88);assert.throws(()=>audit(different,h),/CURRENT_HISTORICAL_CONTEXT_MISMATCH/);
assert.throws(()=>audit(f,{summary:{current_profile_year:2025,comparison_enabled:false},lookup:()=>null}),/INVALID_HISTORICAL_AUDIT_CONTEXT/);
console.log('PASS #596 current non-exact profile label triage and optional historical code review; no promotion');

// A code absent from history must still belong to the exact current snapshot.
for(const patch of [{school_id:id(98)},{disclosure_code:code(98)},{mapping_rule:'NATIONAL'}]){
 const x=clone(f);Object.assign(x.rows[1],patch);assert.throws(()=>audit(x,h),/CURRENT_HISTORICAL_CONTEXT_MISMATCH/);
}
// Self-consistent shortened evidence is not a complete non-exact population.
const omitted=clone(f);omitted.rows.pop();omitted.expected_count--;assert.throws(()=>audit(omitted,h),/INCOMPLETE_CURRENT_HISTORICAL_CONTEXT/);
const omittedMatched=clone(f);omittedMatched.rows.shift();omittedMatched.expected_count--;assert.throws(()=>audit(omittedMatched,h),/INCOMPLETE_CURRENT_HISTORICAL_CONTEXT/);
assert.equal(audit(reordered,h).summary.historical_code_matches,2);
console.log('PASS #596 complete current non-exact binding including unmatched historical codes');
