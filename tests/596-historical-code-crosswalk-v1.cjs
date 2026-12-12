'use strict';
const assert=require('node:assert/strict');
const {auditHistoricalCodeCrosswalk:audit}=require('../scripts/596-historical-code-crosswalk-v1.cjs');
const code=n=>'S'+String(n).padStart(9,'0'),id=n=>String(n).padStart(7,'0'),clone=o=>JSON.parse(JSON.stringify(o));
const f={historical:{year:2024,as_of:null,source_sha256:'a'.repeat(64),expected_count:5,rows:[[code(1),'동일초','A','X'],[code(2),'동일초','B','Y'],[code(3),'분교','A','X'],[code(4),'국립초','B','Y'],[code(5),'개명전','A','Z']]},
 current:{year:2026,expected_count:4,rows:[[id(1),code(1),'EXACT'],[id(4),code(4),'NATIONAL'],[id(5),code(5),'ADDRESS'],[id(9),code(9),'EXACT']]}};
const api=audit(f),s=api.summary;
assert.equal(s.code_intersection,3);assert.equal(s.historical_count,5);assert.equal(s.current_profile_count,4);
assert.equal(s.historical_without_current_profile_code,2);assert.equal(s.current_profile_without_historical_code,1);
assert.deepEqual(s.matched_by_rule,{EXACT:1,ADDRESS:1,NATIONAL:1});
for(const k of ['source_authenticated','historical_scope_verified','comparison_enabled','production_ready'])assert.equal(s[k],false);
assert.equal(s.historical_as_of,null);assert.equal(api.lookup(code(1)).school_id,id(1));
assert.equal(api.lookup(code(2)).school_id,null);assert.equal(api.lookup(code(2)).historical_office,'Y'); // same name is not an identity match
assert.equal(api.lookup(code(3)).identity_status,'NO_CURRENT_PROFILE_CODE');
assert.equal(api.lookup(code(5)).historical_name,'개명전');assert.equal(api.lookup(code(5)).historical_office,'Z');
assert.equal(api.lookup(code(5)).current_mapping_rule,'ADDRESS');assert.equal(api.lookup(code(5)).identity_status,'CODE_MATCH_REQUIRES_HISTORICAL_REVIEW');
assert.equal(api.lookup(code(9)),null);assert.equal(api.lookup('bad'),null);
assert.equal(api.lookup(code(4)).comparison_enabled,false);
function bad(change,re){const x=clone(f);change(x);assert.throws(()=>audit(x),re);}
bad(x=>x.historical.expected_count=6,/INVALID_HISTORICAL_CODE_ROSTER/);
bad(x=>x.current.rows.pop(),/INVALID_CURRENT_CODE_PROFILE/);
bad(x=>x.historical.rows[1][0]=code(1),/INVALID_HISTORICAL_CODE_ROW/);
bad(x=>x.current.rows[1][1]=code(1),/INVALID_CURRENT_CODE_ROW/);
bad(x=>x.current.rows[1][0]=id(1),/INVALID_CURRENT_CODE_ROW/);
bad(x=>x.historical.rows[1][0]='not-code',/INVALID_HISTORICAL_CODE_ROW/);
bad(x=>x.historical.rows[1][3]='',/INVALID_HISTORICAL_CODE_ROW/);
bad(x=>x.current.rows[1][0]='not-id',/INVALID_CURRENT_CODE_ROW/);
bad(x=>x.current.rows[1][2]='GUESS',/INVALID_CURRENT_CODE_ROW/);
bad(x=>x.current.year=2024,/INVALID_CURRENT_CODE_PROFILE/);
bad(x=>x.historical.as_of='2026-04-01',/INVALID_HISTORICAL_CODE_ROSTER/);
bad(x=>x.historical.as_of='2024-02-30',/INVALID_HISTORICAL_CODE_ROSTER/);
bad(x=>x.historical.source_sha256='fake',/INVALID_HISTORICAL_CODE_ROSTER/);
bad(x=>x.current.private_values=[],/INVALID_CURRENT_CODE_PROFILE/);
bad(x=>x.historical.rows[0].push('private'),/INVALID_HISTORICAL_CODE_ROW/);
bad(x=>x.current.rows[0].push('private'),/INVALID_CURRENT_CODE_ROW/);
const reordered=clone(f);reordered.historical.rows.reverse();reordered.current.rows.reverse();
assert.deepEqual(audit(reordered).summary,s);
const d=clone(f);d.historical.as_of='2024-04-01';assert.equal(audit(d).summary.historical_as_of,'2024-04-01');
const mutable=clone(f),snapshot=audit(mutable);mutable.historical.rows[0][3]='changed';mutable.current.rows[0][0]=id(90);mutable.historical.source_sha256='b'.repeat(64);
assert.equal(snapshot.lookup(code(1)).historical_office,'X');assert.equal(snapshot.lookup(code(1)).school_id,id(1));assert.equal(snapshot.summary.historical_source_sha256,'a'.repeat(64));
assert.throws(()=>{snapshot.summary.matched_by_rule.EXACT=50;},TypeError);
console.log('PASS #596 historical disclosure-code candidate audit: count, duplicates, source-year, no name inference, historical geography and fail-closed status');

assert.deepEqual(s.current_by_rule,{EXACT:2,ADDRESS:1,NATIONAL:1});
assert.deepEqual(api.lookupCurrent(code(9)),{school_id:id(9),mapping_rule:'EXACT'});
assert.equal(api.lookupCurrent(code(2)),null);
assert.throws(()=>{api.lookupCurrent(code(9)).school_id=id(99);},TypeError);
assert.throws(()=>{s.current_by_rule.EXACT=99;},TypeError);

 // A genuinely missing historical office is null, not the current office.
 // Empty strings, malformed labels and missing names/provinces remain invalid.
 const missing=clone(f);missing.historical.rows[4][3]=null;
 const missingAudit=audit(missing);
 assert.equal(missingAudit.summary.historical_count,5);
 assert.equal(missingAudit.summary.historical_office_missing_count,1);
 assert.equal(s.historical_office_missing_count,0);
 assert.equal(missingAudit.summary.code_intersection,3);
 assert.equal(missingAudit.lookup(code(5)).historical_office,null);
 assert.equal(missingAudit.lookup(code(5)).current_mapping_rule,'ADDRESS');
 assert.equal(missingAudit.lookup(code(5)).comparison_enabled,false);
 for(const key of ['historical_scope_verified','source_authenticated','production_ready'])assert.equal(missingAudit.summary[key],false);
 missing.historical.rows[4][3]='현재지원청';
 assert.equal(missingAudit.lookup(code(5)).historical_office,null);
 bad(x=>x.historical.rows[1][1]=null,/INVALID_HISTORICAL_CODE_ROW/);
 bad(x=>x.historical.rows[1][2]=null,/INVALID_HISTORICAL_CODE_ROW/);
 bad(x=>x.historical.rows[1][3]=0,/INVALID_HISTORICAL_CODE_ROW/);
 bad(x=>x.historical.rows[1][3]=' ',/INVALID_HISTORICAL_CODE_ROW/);
 bad(x=>x.historical.rows[1].pop(),/INVALID_HISTORICAL_CODE_ROW/);
 console.log('PASS #596 explicit null historical office preserved; no current-office backfill or release');
