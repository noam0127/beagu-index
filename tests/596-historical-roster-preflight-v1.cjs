'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {auditCoverage,preflightRoster}=require('../scripts/596-historical-roster-preflight-v1.cjs');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const h=read('data/public-lv0-percentiles-v1.2.json'),directory=read('data/public-compare-school-directory-v1.json'),presence=read('data/public-2023-2025-school-records-v2.json');
const inv=read('docs/596-detail-metric-inventory-v1.json');
for(const year of [2023,2024,2025]){
 const c=auditCoverage({history:h,directory,presence,year});
 assert.deepEqual(c,inv.historical_roster_audit.coverage.find(x=>x.year===year));
 assert.equal(c.comparison_enabled,false);assert.equal(c.scope_status,'HISTORICAL_POPULATION_UNVERIFIED');
}
const row=(school_id,v,status='EXISTING_PUBLIC_VALUE_PRESERVED')=>({school_id,percentiles:[v,null,null],statuses:[status,'UNPUBLISHED','UNPUBLISHED']});
const history={...h,rows:[row('0000001',0),row('0000002',20),row('0000003',50,'UNPUBLISHED')]};
const roster={schema_version:1,year:2023,as_of:'2023-04-01',source_kind:'HISTORICAL_OFFICIAL_SCHOOL_ROSTER',population_kind:'ALL_ELIGIBLE_SCHOOLS',source_url:'https://www.schoolinfo.go.kr/ng/go/pnnggo_a01_l2.do',population_reference:'https://www.schoolinfo.go.kr/ng/go/pnnggo_a01_l2.do',source_sha256:'a'.repeat(64),official_population:3,rows:[['0000001','A','X','DOMESTIC'],['0000003',null,null,'DOMESTIC'],['0000004',null,null,'OVERSEAS']]};
assert.deepEqual(preflightRoster(roster,history,2023),{year:2023,source_as_of:'2023-04-01',roster_total:3,public_values:2,public_values_outside_roster:1,domestic_unknown_scope:1,overseas:1,comparison_enabled:false,scope_status:'STRUCTURE_ONLY_REQUIRES_SOURCE_AUTHENTICATION_AND_PRIVACY_REVIEW'});
for(const patch of [{year:2024},{as_of:'2026-04-01'},{as_of:'2023-02-30'},{source_kind:'CURRENT_DIRECTORY'},{population_kind:'SURVEY_PARTICIPANTS'},{official_population:4},{source_sha256:'bad'},{source_url:'https://schoolinfo.go.kr.evil.example/'},{source_url:'http://schoolinfo.go.kr/'},{population_reference:''}])assert.throws(()=>preflightRoster({...roster,...patch},history,2023),/INVALID_HISTORICAL_ROSTER_MANIFEST/);
for(const rows of [[roster.rows[0],roster.rows[0],roster.rows[2]],[['0000001',null,'X','DOMESTIC'],roster.rows[1],roster.rows[2]],[roster.rows[0],roster.rows[1],['0000004','A','X','OVERSEAS']],[['0000001','A','X','UNKNOWN'],roster.rows[1],roster.rows[2]]])assert.throws(()=>preflightRoster({...roster,rows},history,2023),/INVALID_HISTORICAL_ROSTER_ROW/);
assert.throws(()=>auditCoverage({history:h,directory,presence,year:2026}),/INVALID_PUBLIC_HISTORY/);
assert.throws(()=>auditCoverage({history:h,directory,presence:{schoolIdsByYear:{2023:['0000001','0000001']}},year:2023}),/INVALID_PARTICIPATION_LIST/);
assert.throws(()=>preflightRoster(roster,{...history,rows:[history.rows[0],history.rows[0]]},2023),/INVALID_HISTORY_ROW/);
assert.equal(inv.historical_roster_audit.source_status,'OFFICIAL_DOWNLOAD_ENTRY_FOUND_NOT_ACQUIRED');
assert.equal(inv.historical_roster_audit.comparison_enabled,false);
assert.equal(inv.existing_aggregate_audit.official_minimum_distinct_schools,5);
assert.equal(inv.existing_aggregate_audit.domain_minimum_distinct_schools,10);
assert.equal(inv.existing_aggregate_audit.historical_scope_verified,false);
assert.equal(inv.existing_aggregate_audit.new_drilldown_approved,false);
console.log('PASS #596 historical roster preflight and existing aggregate scope audit');
