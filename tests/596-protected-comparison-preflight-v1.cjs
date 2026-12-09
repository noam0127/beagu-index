'use strict';
const assert=require('node:assert/strict');
const {auditProtectedComparison}=require('../scripts/596-protected-comparison-preflight-v1.cjs');
const evidence={historical_scope:true,independent_population:true,school_visibility:true,small_school_policy:true,fixed_edition:true,prior_release_audit:true,server_auth_revocation:true};
const school=(n,province='A',office='X',state='RELEASABLE',individually_releasable=state==='RELEASABLE',small_school_clear=true)=>({id:String(n).padStart(7,'0'),province,office,state,individually_releasable,small_school_clear});
const base={year:2025,edition:'fixture-1',metric:'domain:fixture',audience:1,required_level:1,min_valid_schools:10,evidence,schools:Array.from({length:11},(_,i)=>school(i+1))};
const ok=auditProtectedComparison(base);
assert.equal(ok.comparison_enabled,false);assert.equal(ok.status,'INTERNAL_REVIEW_ONLY');
assert.deepEqual(ok.reason_codes,[]);
assert.deepEqual(ok.scope_summary,{national:{reviewable:1,blocked:0},province:{reviewable:1,blocked:0},office:{reviewable:1,blocked:0},school:{reviewable:11,blocked:0}});
for(const hidden of [school(12,'A','X','WITHHELD'),school(12,'A','X','UNVERIFIED'),school(12,'A','X','RELEASABLE',false),school(12,'A','X','RELEASABLE',true,false)]){
 const a=auditProtectedComparison({...base,schools:[...base.schools,hidden]});
 assert.ok(a.reason_codes.includes('NONVISIBLE_CONTRIBUTION'));
 for(const scope of ['national','province','office'])assert.equal(a.scope_summary[scope].blocked,1);
 assert.equal(a.scope_summary.school.blocked,1);
 assert.equal(a.comparison_enabled,false);
}
const missing=auditProtectedComparison({...base,schools:[...base.schools,school(12,'A','X','MISSING')]});
assert.equal(missing.scope_summary.national.reviewable,1);
assert.equal(missing.scope_summary.school.blocked,1);
const small=auditProtectedComparison({...base,schools:base.schools.slice(0,9)});
assert.equal(small.scope_summary.office.blocked,1);
assert.ok(small.reason_codes.includes('INSUFFICIENT_VALID_SCHOOLS'));
const other=auditProtectedComparison({...base,schools:[...base.schools,school(12,'B','X','WITHHELD')]});
assert.deepEqual(other.scope_summary.office,{reviewable:1,blocked:1});
assert.deepEqual(other.scope_summary.province,{reviewable:1,blocked:1});
assert.equal(other.scope_summary.national.blocked,1);
for(const key of Object.keys(evidence)){
 const a=auditProtectedComparison({...base,evidence:{...evidence,[key]:false}});
 assert.ok(a.reason_codes.includes('EVIDENCE_REQUIRED:'+key));assert.equal(a.scope_summary.school.reviewable,0);assert.equal(a.scope_summary.national.blocked,1);
}
const denied=auditProtectedComparison({...base,required_level:2});
assert.ok(denied.reason_codes.includes('LEVEL_DENIED'));assert.equal(denied.scope_summary.school.reviewable,0);
const unknown=auditProtectedComparison({...base,schools:[...base.schools,school(12,null,null,'MISSING')]});
assert.ok(unknown.reason_codes.includes('UNKNOWN_JURISDICTION'));assert.equal(unknown.scope_summary.office.reviewable,0);
for(const p of [{schools:[...base.schools,base.schools[0]]},{schools:[{...base.schools[0],value:42}]},{schools:[school(12,null,'X')]},{schools:[school(12,'A','X','WITHHELD',true)]},{schools:[school(12,'A','X','BOGUS')]},{min_valid_schools:1},{audience:0},{edition:''},{evidence:{...evidence,prior_release_audit:undefined}},{extra:true}])assert.throws(()=>auditProtectedComparison({...base,...p}),/INVALID_PROTECTED_PLAN/);
assert.ok(!JSON.stringify(ok).includes('0000001'));
console.log('PASS #596 protected comparison manifest: level, unknown scope, hidden contributor, fixed edition and prior release prerequisites; no publication');
