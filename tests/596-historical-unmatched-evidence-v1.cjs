'use strict';
const assert=require('node:assert/strict');
const {auditHistoricalUnmatched:audit}=require('../scripts/596-historical-unmatched-evidence-v1.cjs');
const code=n=>'S'+String(n).padStart(9,'0'),id=n=>String(n).padStart(7,'0'),clone=x=>JSON.parse(JSON.stringify(x));
const h=(n,name)=>({code:code(n),name,historical_province:'과거교육청',historical_office:'과거지원청',current_region_candidate:'현재시도'});
const none=n=>({historical_code:code(n),same_code_present:false,school_id:null,school_name:null,sido:null,status:null,current_profile_code:null});
const c=(n,name,sid,profile=null)=>({...none(n),school_id:id(sid),school_name:name,sido:'현재시도',status:'운영',current_profile_code:profile});
const f={historical_year:2024,current_year:2026,source_sha256:['a'.repeat(64),'b'.repeat(64)],expected_count:5,historical_rows:[h(1,'분교'),h(2,'동명이교'),h(3,'남은학교'),h(4,'다른코드'),h(5,'남은학교')],lookup_rows:[none(1),c(2,'동명이교',2),c(2,'동명이교',3),c(3,'남은학교',4),c(4,'다른코드',5,code(9)),c(5,'남은학교',4)]};
const a=audit(f),s=a.summary;
assert.equal(s.historical_unmatched_count,5);
assert.deepEqual(s.by_category,{NO_NAME_REGION_CANDIDATE:1,MULTIPLE_NAME_REGION_CANDIDATES:1,ONE_CANDIDATE_NO_PROFILE:2,ONE_CANDIDATE_DIFFERENT_PROFILE:1});
assert.equal(s.shared_candidate_ids,1);
for(const key of ['source_authenticated','historical_scope_verified','comparison_enabled','production_ready'])assert.equal(s[key],false);
for(const row of f.historical_rows){
 const x=a.lookup(row.code);assert.equal(x.historical_school_preserved,true);assert.equal(x.historical.historical_office,'과거지원청');
 assert.equal(x.identity_verified,false);assert.equal(x.closure_verified,false);assert.equal(x.comparison_enabled,false);
}
assert.equal(a.lookup(code(1)).candidates.length,0);
assert.equal(a.lookup(code(2)).candidates.length,2);
assert.equal(a.lookup(code(4)).candidates[0].current_profile_code,code(9));assert.equal(a.lookup(code(8)),null);
function bad(change,re){const x=clone(f);change(x);assert.throws(()=>audit(x),re);}
bad(x=>x.expected_count=6,/INVALID_UNMATCHED_EVIDENCE/);
bad(x=>x.source_sha256[1]=x.source_sha256[0],/INVALID_UNMATCHED_EVIDENCE/);
bad(x=>x.historical_rows[1].code=code(1),/INVALID_HISTORICAL_UNMATCHED_ROW/);
bad(x=>x.historical_rows[1].historical_office='',/INVALID_HISTORICAL_UNMATCHED_ROW/);
bad(x=>x.historical_rows[1].protected_values=[],/INVALID_HISTORICAL_UNMATCHED_ROW/);
bad(x=>x.lookup_rows[0].same_code_present=true,/INVALID_UNMATCHED_LOOKUP_ROW/);
bad(x=>x.lookup_rows[0].same_code_present=null,/INVALID_UNMATCHED_LOOKUP_ROW/);
bad(x=>x.lookup_rows[0].historical_code=code(8),/INVALID_UNMATCHED_LOOKUP_ROW/);
bad(x=>x.lookup_rows[0].status='폐교',/INVALID_NO_CANDIDATE_ROW/);
bad(x=>x.lookup_rows.push(none(1)),/INVALID_NO_CANDIDATE_ROW/);
bad(x=>x.lookup_rows.push(c(1,'분교',9)),/INVALID_NAME_REGION_CANDIDATE/);
bad(x=>x.lookup_rows[1].school_name='다른학교',/INVALID_NAME_REGION_CANDIDATE/);
bad(x=>x.lookup_rows[1].sido='다른지역',/INVALID_NAME_REGION_CANDIDATE/);
bad(x=>x.lookup_rows[1].current_profile_code=code(2),/INVALID_NAME_REGION_CANDIDATE/);
bad(x=>x.lookup_rows[1].school_id='bad',/INVALID_NAME_REGION_CANDIDATE/);
bad(x=>x.lookup_rows[2].school_id=id(2),/INVALID_NAME_REGION_CANDIDATE/);
bad(x=>x.lookup_rows.pop(),/INCOMPLETE_LOOKUP_COVERAGE/);
const changed=clone(f),frozen=audit(changed);changed.historical_rows[0].historical_office='현재지원청';changed.lookup_rows[1].status='폐교';assert.equal(frozen.lookup(code(1)).historical.historical_office,'과거지원청');assert.equal(frozen.lookup(code(2)).candidates[0].current_status,'운영');
assert.throws(()=>{frozen.summary.by_category.NO_NAME_REGION_CANDIDATE=0;},TypeError);
console.log('PASS #596 unmatched historical evidence coverage, name-region ambiguity, no closure/identity promotion, history preserved');

const {auditHistoricalCodeCrosswalk}=require('../scripts/596-historical-code-crosswalk-v1.cjs');
const {auditBoundHistoricalUnmatched:bound}=require('../scripts/596-historical-unmatched-evidence-v1.cjs');
const crossInput={historical:{year:2024,as_of:null,source_sha256:f.source_sha256[0],expected_count:6,rows:[...f.historical_rows.map(h=>[h.code,h.name,h.historical_province,h.historical_office]),[code(6),'연결학교','과거교육청','과거지원청']]},current:{year:2026,expected_count:2,rows:[[id(6),code(6),'EXACT'],[id(5),code(9),'ADDRESS']]}};
const cw=auditHistoricalCodeCrosswalk(crossInput),b=bound(f,cw);
assert.equal(b.summary.crosswalk_bound,true);
assert.equal(b.summary.comparison_enabled,false);
assert.equal(b.summary.production_ready,false);
assert.equal(b.lookup(code(1)).historical_school_preserved,true);
assert.equal(cw.lookupCurrentSchoolId(id(5)).disclosure_code,code(9));
assert.equal(cw.lookupCurrentSchoolId(id(4)),null);
function badBound(change,re){const x=clone(f);change(x);assert.throws(()=>bound(x,cw),re);}
badBound(x=>{x.expected_count--;x.historical_rows.pop();x.lookup_rows.pop();},/UNMATCHED_CONTEXT_MISMATCH/);
badBound(x=>x.source_sha256=['c'.repeat(64),'d'.repeat(64)],/UNMATCHED_CONTEXT_MISMATCH/);
badBound(x=>x.current_year=2027,/UNMATCHED_CONTEXT_MISMATCH/);
badBound(x=>x.historical_rows[0].historical_office='현재지원청',/UNMATCHED_HISTORICAL_ROW_MISMATCH/);
badBound(x=>x.historical_rows[0].name='다른학교',/UNMATCHED_HISTORICAL_ROW_MISMATCH/);
badBound(x=>{x.historical_rows[0].code=code(6);x.lookup_rows[0].historical_code=code(6);},/UNMATCHED_HISTORICAL_ROW_MISMATCH/);
badBound(x=>{x.historical_rows[0].code=code(99);x.lookup_rows[0].historical_code=code(99);},/UNMATCHED_HISTORICAL_ROW_MISMATCH/);
badBound(x=>x.lookup_rows[4].current_profile_code=null,/UNMATCHED_CURRENT_PROFILE_MISMATCH/);
badBound(x=>x.lookup_rows[4].current_profile_code=code(99),/UNMATCHED_CURRENT_PROFILE_MISMATCH/);
badBound(x=>x.lookup_rows[4].school_id=id(99),/UNMATCHED_CURRENT_PROFILE_MISMATCH/);
badBound(x=>x.lookup_rows[3].school_id=id(6),/UNMATCHED_CURRENT_PROFILE_MISMATCH/);
badBound(x=>x.lookup_rows[3].current_profile_code=code(9),/UNMATCHED_CURRENT_PROFILE_MISMATCH/);
console.log('PASS #596 exact unmatched population, historical row and current profile consistency; no release');

const {indexCurrentCandidateDirectory:indexDirectory,auditDirectoryBoundHistoricalUnmatched:directoryBound}=require('../scripts/596-historical-unmatched-evidence-v1.cjs');
const directory={schema_version:2,source:'public.schools',count:5,rows:[[id(2),'동명이교','현재시도','X','공립'],[id(3),'동명이교','현재시도','Y','공립'],[id(4),'남은학교','현재시도','X','공립'],[id(5),'다른코드','현재시도','X','공립'],[id(8),'분교','다른시도','X','공립']]};
const verified=directoryBound(f,cw,directory);
assert.equal(verified.summary.current_directory_count,5);
assert.equal(verified.summary.directory_candidate_bound,true);
for(const k of ['region_mapping_verified','current_status_verified','source_authenticated','historical_scope_verified','comparison_enabled','production_ready'])assert.equal(verified.summary[k],false);
assert.deepEqual(indexDirectory(directory).lookup('동명이교','현재시도'),[id(2),id(3)]);
assert.deepEqual(indexDirectory(directory).lookup('분교','현재시도'),[]);
const omitted=clone(f);omitted.lookup_rows.splice(2,1);
assert.equal(bound(omitted,cw).lookup(code(2)).candidates.length,1);
assert.throws(()=>directoryBound(omitted,cw,directory),/UNMATCHED_DIRECTORY_CANDIDATE_MISMATCH/);
const fabricated=clone(f);fabricated.lookup_rows[3].school_id=id(99);
assert.throws(()=>directoryBound(fabricated,cw,directory),/UNMATCHED_DIRECTORY_CANDIDATE_MISMATCH/);
const fakeNone=clone(f);fakeNone.lookup_rows[3]=none(3);
assert.throws(()=>directoryBound(fakeNone,cw,directory),/UNMATCHED_DIRECTORY_CANDIDATE_MISMATCH/);
const fakeRegion=clone(directory);fakeRegion.rows[0][2]='다른시도';
assert.throws(()=>directoryBound(f,cw,fakeRegion),/UNMATCHED_DIRECTORY_CANDIDATE_MISMATCH/);
const dup=clone(directory);dup.rows[1][0]=id(2);
assert.throws(()=>indexDirectory(dup),/INVALID_CANDIDATE_DIRECTORY_ROW/);
assert.throws(()=>indexDirectory({...directory,count:4}),/INVALID_CANDIDATE_DIRECTORY/);
const mutable=clone(directory),snapshot=indexDirectory(mutable);mutable.rows[0][1]='변경';
assert.deepEqual(snapshot.lookup('동명이교','현재시도'),[id(2),id(3)]);
assert.throws(()=>snapshot.lookup('동명이교','현재시도').push(id(9)),TypeError);
console.log('PASS #596 independent current directory candidate completeness; no identity or closure approval');

const {auditCandidateStatusDocuments:statusAudit}=require('../scripts/596-historical-unmatched-evidence-v1.cjs');
const asOf='2026-12-11';
const doc={historical_code:code(3),candidate_id:id(4),name:'남은학교',region:'현재시도',kind:'ORDINANCE',status:'CLOSED',effective_on:'2026-03-01',checked_on:asOf,source_url:'https://www.law.go.kr/ordinInfoP.do?ordinSeq=2098419'};
const reg={...doc,kind:'OFFICIAL_REGISTER',effective_on:null,source_url:'https://www.schoolinfo.go.kr/ei/ss/example'};
const sr=statusAudit(verified,[doc,reg],asOf);
assert.equal(sr.summary.reviewed_candidates,1);
assert.equal(sr.summary.dated_ordinance_review,1);
assert.equal(sr.lookup(code(3)).documented_effective_on,'2026-03-01');
assert.equal(sr.lookup(code(3)).directory_status,'운영');
assert.equal(sr.lookup(code(3)).historical_school_preserved,true);
for(const k of ['source_authenticated','identity_verified','closure_verified','comparison_enabled'])assert.equal(sr.lookup(code(3))[k],false);
assert.equal(sr.summary.production_ready,false);
assert.equal(sr.lookup(code(1)),null);
assert.equal(statusAudit(verified,[reg],asOf).summary.undated_or_unconfirmed_review,1);
assert.equal(statusAudit(verified,[{...doc,kind:'OFFICIAL_NOTICE'}],asOf).lookup(code(3)).documented_effective_on,null);
assert.equal(statusAudit(verified,[{...doc,effective_on:'2027-03-01'}],asOf).summary.undated_or_unconfirmed_review,1);
assert.equal(statusAudit(verified,[doc,{...reg,status:'SUSPENDED'}],asOf).summary.conflict_review,1);
assert.equal(statusAudit(verified,[doc,{...reg,effective_on:'2026-04-01'}],asOf).lookup(code(3)).documented_effective_on,null);
assert.throws(()=>statusAudit(verified,[doc,doc],asOf),/DUPLICATE_STATUS_DOCUMENT/);
assert.throws(()=>statusAudit(b,[doc],asOf),/INVALID_STATUS_DOCUMENT_CONTEXT/);
for(const patch of [{source_url:'https://fake.example/a'},{effective_on:'2026-02-30'},{checked_on:'2026-12-12'},{status:'UNKNOWN'},{kind:'NEWS'},{protected_data:1}])assert.throws(()=>statusAudit(verified,[{...doc,...patch}],asOf),/INVALID_STATUS_DOCUMENT/);
for(const patch of [{candidate_id:id(5)},{name:'다른학교'},{region:'다른시도'},{historical_code:code(2),candidate_id:id(2),name:'동명이교'}])assert.throws(()=>statusAudit(verified,[{...doc,...patch}],asOf),/STATUS_DOCUMENT_CANDIDATE_MISMATCH/);
const mutableDoc={...doc},immutable=statusAudit(verified,[mutableDoc],asOf);mutableDoc.status='OPERATING';
assert.equal(immutable.lookup(code(3)).documents[0].status,'CLOSED');
assert.throws(()=>immutable.lookup(code(3)).documents.push(reg),TypeError);
console.log('PASS #596 dated official status document review; no identity or publication promotion');

const {auditCandidateStatusCoverage:coverage}=require('../scripts/596-historical-unmatched-evidence-v1.cjs');
const universe=f.historical_rows.map(h=>h.code);
const cv=coverage(verified,universe,[doc,reg],asOf);
assert.deepEqual(cv.summary.coverage_partition,{no_candidate:1,multiple_candidates:1,unique_candidate_reviewed:1,unique_candidate_unreviewed:2});
assert.equal(cv.summary.historical_unmatched_count,5);
assert.equal(cv.summary.unique_candidate_count,3);
assert.equal(cv.summary.shared_unique_candidate_ids,1);
assert.equal(cv.summary.all_unique_candidates_reviewed,false);
assert.equal(cv.lookup(code(1)).category,'no_candidate');
assert.equal(cv.lookup(code(2)).category,'multiple_candidates');
assert.equal(cv.lookup(code(3)).category,'unique_candidate_reviewed');
assert.equal(cv.lookup(code(4)).category,'unique_candidate_unreviewed');
assert.equal(cv.lookup(code(4)).review,null);
assert.equal(cv.lookup(code(99)),null);
for(const k of ['historical_scope_verified','identity_verified','closure_verified','comparison_enabled','production_ready'])assert.equal(cv.summary[k],false);
assert.throws(()=>coverage(verified,universe.slice(1),[doc],asOf),/INCOMPLETE_STATUS_COVERAGE_UNIVERSE/);
assert.throws(()=>coverage(verified,[...universe.slice(1),universe[1]],[doc],asOf),/INCOMPLETE_STATUS_COVERAGE_UNIVERSE/);
assert.throws(()=>coverage(verified,[...universe.slice(1),code(99)],[doc],asOf),/STATUS_COVERAGE_UNKNOWN_CODE/);
assert.throws(()=>coverage(verified,[...universe.slice(1),null],[doc],asOf),/INCOMPLETE_STATUS_COVERAGE_UNIVERSE/);
assert.equal(coverage(verified,universe,[],asOf).summary.coverage_partition.unique_candidate_unreviewed,3);
const all=coverage(verified,universe,[doc,{...doc,historical_code:code(4),candidate_id:id(5),name:'다른코드'},{...doc,historical_code:code(5)}],asOf);
assert.equal(all.summary.all_unique_candidates_reviewed,true);
assert.equal(all.summary.shared_unique_candidate_ids,1);
assert.equal(all.summary.production_ready,false);
assert.throws(()=>{cv.summary.coverage_partition.no_candidate=0;},TypeError);
console.log('PASS #596 status review coverage partition; no incomplete universe, no historical or publication approval');

// 2026-12-11: four actual documentary-review cases, not the 87-school universe.
// Preserved 2024 work copy A:I, modified 2024-10-08T14:08:52.913Z,
// rows 721, 796, 1140, 1424. Live read-only SQL on 2026-12-11 returned
// no profile for these four disclosure codes or candidate school IDs.
// Public school register pages checked separately; no identity certification.
// Never treat the current directory region as the historical education jurisdiction.
{
 const {indexCurrentCandidateDirectory}=require('../scripts/596-historical-unmatched-evidence-v1.cjs');
 const directory=require('../data/public-compare-school-directory-v1.json');
 const cases=[
  {row:721,code:'S020001238',id:'7201046',name:'괘법초등학교',region:'부산',historicalOffice:'부산광역시북부교육지원청',statusEvidence:'CLOSED',effectiveOn:'2026-03-01',source:'https://www.law.go.kr/LSW/ordinInfoP.do?ordinSeq=2098419'},
  {row:796,code:'S020001474',id:'7171071',name:'신선초등학교',region:'부산',historicalOffice:'부산광역시서부교육지원청',statusEvidence:'CLOSED',effectiveOn:null,source:'https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=ad01868c-0fb9-4db7-8ac0-1b55018b3675'},
  {row:1140,code:'S030002096',id:'7281111',name:'대구세현초등학교',region:'대구',historicalOffice:'대구광역시달성교육지원청',statusEvidence:'PROFILE_PRESENT',effectiveOn:null,source:'https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=adb54587-d68c-40a6-84ab-5e1df47336c2'},
  {row:1424,code:'S000003503',id:'7006149',name:'광주교육대학교광주부설초등학교',region:'광주',historicalOffice:'교육부',statusEvidence:'PROFILE_PRESENT',effectiveOn:null,source:'https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=101e6b2c-5a7c-46b6-b605-ccd03cbecf8c'}
 ];
 const idx=indexCurrentCandidateDirectory(directory);
 assert.equal(new Set(cases.map(c=>c.code)).size,cases.length);
 assert.equal(new Set(cases.map(c=>c.id)).size,cases.length);
 for(const c of cases){
  assert.deepEqual(idx.lookup(c.name,c.region),[c.id]);
  const row=directory.rows.find(r=>r[0]===c.id);
  assert.equal(row[1],c.name);
  assert.equal(row[3],c.historicalOffice);
  assert.equal(/^https:\/\/[a-z0-9.-]+\.go\.kr\//.test(c.source),true);
  assert.equal(c.statusEvidence==='PROFILE_PRESENT'?c.effectiveOn===null:true,true);
 }
 assert.equal(cases.filter(c=>c.statusEvidence==='CLOSED').length,2);
 assert.equal(cases.filter(c=>c.statusEvidence==='PROFILE_PRESENT').length,2);
 assert.equal(cases.filter(c=>c.effectiveOn!==null).length,1);
 assert.equal(cases.find(c=>c.id==='7006149').historicalOffice,'교육부');
 assert.equal(directory.rows.find(r=>r[0]==='7006149')[4],'국립');
 console.log('PASS #596 four actual documentary candidate cases; partial evidence only, no historical identity or release approval');
}


 // 2026-12-11: four additional actual unmatched documentary candidates.
 // 2024 preserved work copy rows 785, 1346, 3698, 1150; both historical
 // disclosure code and candidate ID absent from 2026 profiles on read-only SQL.
 // Official sources document status observations, not historical identity.
 {
 const {indexCurrentCandidateDirectory}=require('../scripts/596-historical-unmatched-evidence-v1.cjs');
 const directory=require('../data/public-compare-school-directory-v1.json');
 const cases=[
 {row:785,code:'S020001463',id:'7171060',name:'봉삼초등학교',region:'부산',office:'부산광역시서부교육지원청',evidence:'CLOSED_YEAR_2026',source:'https://www.data.go.kr/data/15107729/standard.do'},
 {row:1346,code:'S040001633',id:'7321061',name:'인천삼목초등학교장봉분교장',region:'인천',office:'인천광역시남부교육지원청',evidence:'SUSPENDED',source:'https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=43d8c5f9-91cd-4848-bd44-1d18414f652f'},
 {row:3698,code:'S110000638',id:'8101022',name:'부윤초등학교',region:'충북',office:'충청북도음성교육지원청',evidence:'OPERATING_ACTIVITY',source:'https://school.cbe.go.kr/puyun-e/M010301/list?s_idx=57'},
 {row:1150,code:'S030002192',id:'8862013',name:'대구우보초등학교',region:'대구',office:'대구광역시군위교육지원청',evidence:'SUSPENDED',source:'https://www.dge.go.kr/dggwe/cm/cntnts/cntntsView.do?cntntsId=4625&mi=9359'}
 ];
 const idx=indexCurrentCandidateDirectory(directory);
 assert.equal(new Set(cases.map(c=>c.code)).size,4);
 assert.equal(new Set(cases.map(c=>c.id)).size,4);
 for(const c of cases){
  assert.deepEqual(idx.lookup(c.name,c.region),[c.id]);
  assert.deepEqual(directory.rows.find(r=>r[0]===c.id).slice(1,4),[c.name,c.region,c.office]);
  assert.match(c.source,/^https:\/\/[a-z0-9.-]+\.go\.kr\//);
 }
 assert.equal(cases.filter(c=>c.evidence==='SUSPENDED').length,2);
 assert.equal(cases.filter(c=>c.evidence==='CLOSED_YEAR_2026').length,1);
 assert.equal(cases.filter(c=>c.evidence==='OPERATING_ACTIVITY').length,1);
 // Historical S120000618 already has a 2026 profile, so do not add it to unmatched.
 // The profile-less Hongseong candidate is not the historical Asan school.
 const same=idx.lookup('신리초등학교','충남');
 assert.deepEqual([...same].sort(),['8181034','8261079']);
 assert.equal(directory.rows.find(r=>r[0]==='8181034')[3],'충청남도아산교육지원청');
 assert.equal(directory.rows.find(r=>r[0]==='8261079')[3],'충청남도홍성교육지원청');
 assert.equal(cases.some(c=>c.code==='S120000618'||c.id==='8261079'),false);
 console.log('PASS #596 four additional documentary cases and same-name exclusion; no historical identity or release approval');
 }


// 2026-12-11: remaining two actual name/region candidates. Historical
// jurisdiction is not the present directory jurisdiction. 2024 preserved
// work copy rows 1539 and 5115; read-only 2026 lookup found neither code
// nor candidate ID in profiles. Ucheon exact current profile is a control.
// The two-school fixture is NOT the full 87-code population or source authentication.
{
 const {auditHistoricalCodeCrosswalk}=require('../scripts/596-historical-code-crosswalk-v1.cjs');
 const {auditDirectoryBoundHistoricalUnmatched,auditCandidateStatusCoverage,indexCurrentCandidateDirectory}=require('../scripts/596-historical-unmatched-evidence-v1.cjs');
 const directory=require('../data/public-compare-school-directory-v1.json');
 const records=[
  {code:'S050000503',name:'효광초등학교',historical_province:'광주광역시교육청',historical_office:'광주광역시서부교육지원청',current_region_candidate:'광주',id:'7402190',currentOffice:'전남광주통합특별시광주서부교육지원청'},
  {code:'S140003262',name:'의신초등학교모도분교장',historical_province:'전라남도교육청',historical_office:'전라남도진도교육지원청',current_region_candidate:'전남',id:'8712038',currentOffice:'전남광주통합특별시진도교육지원청'}
 ];
 const historical_rows=records.map(({id,currentOffice,...h})=>h);
 const lookup_rows=records.map(r=>({historical_code:r.code,same_code_present:false,school_id:r.id,school_name:r.name,sido:r.current_region_candidate,status:'운영',current_profile_code:null}));
 // Synthetic fingerprints only; these are not the original workbook hashes.
 const fingerprints=['a'.repeat(64),'b'.repeat(64)];
 const cw=auditHistoricalCodeCrosswalk({historical:{year:2024,as_of:null,source_sha256:fingerprints[0],expected_count:2,rows:records.map(r=>[r.code,r.name,r.historical_province,r.historical_office])},current:{year:2026,expected_count:1,rows:[['7832070','S100004002','EXACT']]}});
 const input={historical_year:2024,current_year:2026,source_sha256:fingerprints,expected_count:2,historical_rows,lookup_rows};
 const idx=indexCurrentCandidateDirectory(directory),bound=auditDirectoryBoundHistoricalUnmatched(input,cw,directory);
 assert.equal(bound.summary.historical_unmatched_count,2);
 assert.equal(cw.lookupCurrentSchoolId('7832070').disclosure_code,'S100004002');
 for(const r of records){
  assert.deepEqual(idx.lookup(r.name,r.current_region_candidate),[r.id]);
  assert.equal(directory.rows.find(x=>x[0]===r.id)[3],r.currentOffice);
  assert.equal(bound.lookup(r.code).historical.historical_office,r.historical_office);
  assert.equal(r.historical_office===r.currentOffice,false);
  assert.equal(bound.lookup(r.code).candidates[0].current_status,'운영');
  assert.equal(bound.lookup(r.code).identity_verified,false);
 }
 // Official Schoolinfo displays Modo as suspended; legal start date unknown.
 // Hyogwang has an official administrative advance-notice listing, not
 // a verified final effective-date instrument. Do not promote notice to status.
 const modo={historical_code:'S140003262',candidate_id:'8712038',name:'의신초등학교모도분교장',region:'전남',kind:'OFFICIAL_REGISTER',status:'SUSPENDED',effective_on:null,checked_on:'2026-12-11',source_url:'https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=88f1aced-0f93-40b7-afb4-afa09342be82'};
 const review=auditCandidateStatusCoverage(bound,records.map(r=>r.code),[modo],'2026-12-11');
 assert.deepEqual(review.summary.coverage_partition,{no_candidate:0,multiple_candidates:0,unique_candidate_reviewed:1,unique_candidate_unreviewed:1});
 assert.equal(review.lookup('S050000503').review,null);
 const m=review.lookup('S140003262').review;
 assert.equal(m.documented_status,'SUSPENDED');
 assert.equal(m.documented_effective_on,null);
 assert.equal(m.directory_status,'운영');
 for(const k of ['identity_verified','closure_verified','comparison_enabled'])assert.equal(m[k],false);
 assert.equal(review.summary.production_ready,false);
 const wrong=JSON.parse(JSON.stringify(input));
 wrong.historical_rows[0].historical_office=records[0].currentOffice;
 assert.throws(()=>auditDirectoryBoundHistoricalUnmatched(wrong,cw,directory),/UNMATCHED_HISTORICAL_ROW_MISMATCH/);
 console.log('PASS #596 remaining two real candidate identities for triage; historical office preserved, unconfirmed notice not promoted');
}


// 2026-12-11: combine the previously separated real documentary examples.
// This is an 11-row regression fixture, not the full 87-row historical roster.
// Synthetic fingerprints identify fixture inputs only, not source authentication.
// A profile page, operating activity or advance notice is not a status instrument.
{
 const {auditHistoricalCodeCrosswalk}=require('../scripts/596-historical-code-crosswalk-v1.cjs');
 const {auditDirectoryBoundHistoricalUnmatched,auditCandidateStatusCoverage}=require('../scripts/596-historical-unmatched-evidence-v1.cjs');
 const directory=require('../data/public-compare-school-directory-v1.json');
 const records=[
 ['S000003503','7006149','광주교육대학교광주부설초등학교','광주광역시교육청','교육부','광주','PROFILE_PRESENT'],
 ['S020001238','7201046','괘법초등학교','부산광역시교육청','부산광역시북부교육지원청','부산','CLOSED_ORDINANCE'],
 ['S020001463','7171060','봉삼초등학교','부산광역시교육청','부산광역시서부교육지원청','부산','CLOSED_YEAR'],
 ['S020001474','7171071','신선초등학교','부산광역시교육청','부산광역시서부교육지원청','부산','CLOSED_REGISTER'],
 ['S030002096','7281111','대구세현초등학교','대구광역시교육청','대구광역시달성교육지원청','대구','PROFILE_PRESENT'],
 ['S030002192','8862013','대구우보초등학교','대구광역시교육청','대구광역시군위교육지원청','대구','SUSPENDED_REGISTER'],
 ['S040001633','7321061','인천삼목초등학교장봉분교장','인천광역시교육청','인천광역시남부교육지원청','인천','SUSPENDED_REGISTER'],
 ['S050000503','7402190','효광초등학교','광주광역시교육청','광주광역시서부교육지원청','광주','ADVANCE_NOTICE'],
 ['S110000638','8101022','부윤초등학교','충청북도교육청','충청북도음성교육지원청','충북','OPERATING_ACTIVITY'],
 ['S140003262','8712038','의신초등학교모도분교장','전라남도교육청','전라남도진도교육지원청','전남','SUSPENDED_REGISTER'],
 ['S100003354',null,'주문진초등학교삼덕분교장','강원특별자치도교육청','강원특별자치도강릉교육지원청','강원','NO_CURRENT_CANDIDATE']
 ].map(([code,sid,name,historical_province,historical_office,current_region_candidate,evidence])=>({code,sid,name,historical_province,historical_office,current_region_candidate,evidence}));
 const hashes=['a'.repeat(64),'b'.repeat(64)];
 const historical_rows=records.map(({sid,evidence,...h})=>h);
 const lookup_rows=records.map(r=>({historical_code:r.code,same_code_present:false,school_id:r.sid,school_name:r.sid?r.name:null,sido:r.sid?r.current_region_candidate:null,status:r.sid?'운영':null,current_profile_code:null}));
 const cw=auditHistoricalCodeCrosswalk({historical:{year:2024,as_of:null,source_sha256:hashes[0],expected_count:records.length,rows:records.map(r=>[r.code,r.name,r.historical_province,r.historical_office])},current:{year:2026,expected_count:1,rows:[['7832070','S100004002','EXACT']]}});
 const bound=auditDirectoryBoundHistoricalUnmatched({historical_year:2024,current_year:2026,source_sha256:hashes,expected_count:records.length,historical_rows,lookup_rows},cw,directory);
 const byCode=new Map(records.map(r=>[r.code,r]));
 const docs=[
 ['S020001238','ORDINANCE','CLOSED','2026-03-01','https://www.law.go.kr/LSW/ordinInfoP.do?ordinSeq=2098419'],
 ['S020001463','OFFICIAL_REGISTER','CLOSED',null,'https://www.data.go.kr/data/15107729/standard.do'],
 ['S020001474','OFFICIAL_REGISTER','CLOSED',null,'https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=ad01868c-0fb9-4db7-8ac0-1b55018b3675'],
 ['S030002192','OFFICIAL_REGISTER','SUSPENDED',null,'https://www.dge.go.kr/dggwe/cm/cntnts/cntntsView.do?cntntsId=4625&mi=9359'],
 ['S040001633','OFFICIAL_REGISTER','SUSPENDED',null,'https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=43d8c5f9-91cd-4848-bd44-1d18414f652f'],
 ['S140003262','OFFICIAL_REGISTER','SUSPENDED',null,'https://www.schoolinfo.go.kr/ei/ss/Pneiss_b01_s0.do?SHL_IDF_CD=88f1aced-0f93-40b7-afb4-afa09342be82']
 ].map(([historical_code,kind,status,effective_on,source_url])=>{const r=byCode.get(historical_code);return {historical_code,candidate_id:r.sid,name:r.name,region:r.current_region_candidate,kind,status,effective_on,checked_on:'2026-12-11',source_url};});
 const result=auditCandidateStatusCoverage(bound,records.map(r=>r.code),docs,'2026-12-11');
 assert.deepEqual(result.summary.coverage_partition,{no_candidate:1,multiple_candidates:0,unique_candidate_reviewed:6,unique_candidate_unreviewed:4});
 assert.equal(result.summary.unique_candidate_count,10);
 assert.equal(result.summary.dated_ordinance_review,1);
 assert.equal(result.summary.undated_or_unconfirmed_review,5);
 assert.equal(result.summary.all_unique_candidates_reviewed,false);
 for(const r of records){
  const x=result.lookup(r.code);
  assert.equal(bound.lookup(r.code).historical.historical_office,r.historical_office);
  assert.equal(x.historical_school_preserved,true);
  for(const k of ['identity_verified','closure_verified','comparison_enabled'])assert.equal(x[k],false);
  if(['PROFILE_PRESENT','OPERATING_ACTIVITY','ADVANCE_NOTICE','NO_CURRENT_CANDIDATE'].includes(r.evidence))assert.equal(x.review,null);
 }
 assert.equal(result.lookup('S020001238').review.documented_effective_on,'2026-03-01');
 assert.equal(result.lookup('S020001463').review.documented_effective_on,null);
 assert.equal(result.lookup('S100003354').category,'no_candidate');
 assert.equal(result.summary.production_ready,false);
 assert.equal(result.summary.source_authenticated,false);
 assert.equal(cw.lookupCurrentSchoolId('7832070').disclosure_code,'S100004002');
 console.log('PASS #596 combined historical documentary fixture: 6 status reviews, 4 non-status observations, 1 no current candidate; no publication');
}
