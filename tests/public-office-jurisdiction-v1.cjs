'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const create=require('../js/public-office-jurisdiction-v1.js'),createMetrics=require('../js/public-metric-drilldown-v1.js');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const metrics=createMetrics(read('data/public-compare-school-directory-v1.json'),read('data/public-school-basics-2026-v1.json'),read('data/public-lv0-percentiles-v1.2.json'),read('data/public-school-address-groups-v1.json'));
const pilot=read('data/public-office-jurisdiction-pilot-v1.json'),p=create(pilot,metrics);
const as_of='2026-12-09',base={party_id:'fixture-A',role:'province_head',as_of,metric:'student_count',year:2026};
assert.equal(p.history('gw-governor',2023)[0].name,'김진태');
assert.deepEqual(p.history('gw-governor',2026).map(t=>t.name),['김진태','우상호']);
assert.equal(p.history('gw-governor',2026)[0].end_exclusive,'2026-07-01');
assert.equal(p.history('gw-governor',2026)[1].start,'2026-07-01');
assert.equal(p.partyList(base).unknown_affiliation,1);
assert.equal(p.partyList(base).mean,null);
assert.equal(p.partyList(base).coverage_complete,false);
assert.throws(()=>p.partyList({...base,metric:'beagu_percentile'}),/UNSUPPORTED/);
assert.throws(()=>p.partyList({...base,metric:'private_answers'}),/UNSUPPORTED/);
assert.throws(()=>p.partyList({...base,as_of:'2026-12-10'}),/UNSUPPORTED/);
assert.throws(()=>p.partyList({...base,as_of:'2026-02-30'}),/UNSUPPORTED/);
assert.throws(()=>p.partyList({...base,year:2025}),/UNSUPPORTED/);
// Synthetic seat/party/overlap only. Real public school values are reused; never export this fixture.
const schoolRows=metrics.list({metric:'student_count',year:2026,level:'school',province:metrics.school('7832070').province,office:metrics.school('7832070').office}).rows;
const ids=['7832070',...schoolRows.filter(s=>s.key!=='7832070'&&s.mean!==null).slice(0,2).map(s=>s.key)];
const [a,b,c]=ids,src='https://example.invalid/fixture';
const term=(id,seat_id)=>({id,seat_id,role:'province_member',name:'시험 의원 '+id,occupancy:'INCUMBENT',office_label:'시험 의회',start:'2026-07-01',end_exclusive:null,source:src,checked_at:as_of,status:'OFFICIAL_VERIFIED'});
const affiliation=(term_id,party_id='fixture-A')=>({term_id,party_id,party_label:'시험 정당',start:'2026-07-01',end_exclusive:null,source:src,checked_at:as_of,status:'OFFICIAL_MEMBERSHIP_VERIFIED'});
const boundary=(seat_id,region_id,school_ids)=>({seat_id,region_id,region_label:region_id,as_of,school_ids,source:src,checked_at:as_of,status:'OFFICIAL_BOUNDARY_SCHOOL_MAP_VERIFIED'});
const fixture={schema_version:1,scope:'PILOT_PARTIAL',checked_through:as_of,terms:[term('t1','s1'),term('t2','s2'),term('t3','s3'),term('t4','s4'),term('t5','s5')],affiliations:[affiliation('t1'),affiliation('t2'),affiliation('t3'),affiliation('t4','fixture-B')],boundaries:[boundary('s1','r1',[a,b]),boundary('s2','r2',[b,c]),boundary('s4','r3',[c])]};
const m=create(fixture,metrics),q={...base,role:'province_member'},result=m.partyList(q);
assert.equal(result.total,3);
assert.equal(result.valid,3);
assert.ok(Math.abs(result.mean-ids.reduce((sum,id)=>sum+metrics.value(id,q.metric,q.year),0)/3)<1e-9);
assert.equal(result.overlap_school_memberships,1);
assert.equal(result.verified_party_seats,3);
assert.equal(result.missing_boundary,1);
assert.equal(result.unknown_affiliation,1);
assert.equal(result.known_role_seats,5);
assert.deepEqual(result.rows.map(r=>r.key),['r1','r2']);
assert.equal(m.partyList({...q,region_id:'r1'}).total,2);
assert.equal(m.partyList({...q,region_id:'r1'}).rows.find(r=>r.key===a).mean,901);
assert.equal(m.partyList({...q,party_id:'fixture-B'}).total,1);
assert.equal(m.partyList({...q,as_of:'2026-12-08'}).mean,null);
assert.throws(()=>m.partyList({...q,region_id:'r3'}),/UNVERIFIED_REGION/);
assert.throws(()=>create({...fixture,terms:[...fixture.terms,term('other','s1')]},metrics),/OVERLAPPING_OFFICE_TERMS/);
assert.throws(()=>create({...fixture,affiliations:[...fixture.affiliations,affiliation('t1','fixture-B')]},metrics),/OVERLAPPING_PARTY_AFFILIATION/);
assert.throws(()=>create({...fixture,affiliations:[{...affiliation('t1'),status:'ELECTION_PARTY_ONLY'}]},metrics),/INVALID_PARTY_AFFILIATION/);
assert.throws(()=>create({...fixture,boundaries:[boundary('s1','r1',[a,a])]},metrics),/INVALID_ELECTORAL_BOUNDARY/);
assert.throws(()=>create({...fixture,boundaries:[boundary('s1','r1',['ZZZZZZZ'])]},metrics),/INVALID_ELECTORAL_BOUNDARY/);
assert.throws(()=>create({...fixture,boundaries:[{...boundary('s1','r1',[a]),status:'ADDRESS_ONLY'}]},metrics),/INVALID_ELECTORAL_BOUNDARY/);
const same=create({...fixture,boundaries:[boundary('s1','r1',[a,b]),boundary('s2','r1',[b,c])]},metrics).partyList(q);
assert.equal(same.total,3);assert.equal(same.rows.length,1);assert.equal(same.overlap_school_memberships,1);assert.equal(same.cross_region_overlap,0);assert.equal(result.cross_region_overlap,1);
const vacancies={...fixture,terms:[...fixture.terms,{...term('t6','s6'),name:null,occupancy:'VACANT'},{...term('t7','s7'),occupancy:'ACTING'}]};
const v=create(vacancies,metrics).partyList(q);assert.equal(v.vacant_seats,1);assert.equal(v.acting_seats,1);assert.equal(v.total,3);assert.throws(()=>create({...vacancies,affiliations:[...fixture.affiliations,affiliation('t6')]},metrics),/INVALID_PARTY_AFFILIATION/);assert.throws(()=>create({...vacancies,affiliations:[...fixture.affiliations,affiliation('t7')]},metrics),/INVALID_PARTY_AFFILIATION/);
console.log('PASS #596 office dates, affiliation and boundary evidence, party region and school union, public metric guard');

const ui=require('../js/public-metric-compare-v1.js');
const names=y=>p.historyForSchool('7832070',y).map(x=>x.term.name);
assert.deepEqual(names(2023),['김진태','신경호','정태범','윤석열']);
assert.deepEqual(names(2024),['김진태','신경호','정태범','김기현','윤석열']);
assert.deepEqual(names(2025),['김진태','신경호','김기현','윤석열','이재명']);
assert.deepEqual(names(2026),['김진태','우상호','신경호','강삼영','김기현','강장혁','이재명']);
assert.equal(p.historyForSchool('7832070',2026).find(x=>x.term.name==='강장혁').term.checked_at,'2026-11-27');
assert.ok(p.historyForSchool('7832070',2026).every(x=>x.scope_basis===(x.term.role==='president'?'NATIONAL_INSTITUTION':'CURRENT_DIRECTORY_ONLY')));
assert.ok(p.historyForSchool('7832070',2026).every(x=>x.affiliations.length===0));
assert.deepEqual(p.historyForSchool('ZZZZZZZ',2026),[]);
const outside=metrics.list({metric:'student_count',year:2026}).rows.find(x=>x.key!=='강원'&&x.key!==null);
const outsideOffice=metrics.list({metric:'student_count',year:2026,level:'office',province:outside.key}).rows.find(x=>x.key!==null);
const outsideSchool=metrics.list({metric:'student_count',year:2026,level:'school',province:outside.key,office:outsideOffice.key}).rows[0].key;
assert.deepEqual(p.historyForSchool(outsideSchool,2026).filter(x=>x.term.role==='president').map(x=>x.term.name),['이재명']);
assert.throws(()=>create({...pilot,seat_scopes:[...pilot.seat_scopes,{seat_id:'unknown',province:'강원',office:null}]},metrics),/INVALID_OFFICE_SCOPE/);
const scope={kind:'party',party:{party_id:'fixture-A'},role:'province_member',officeModel:m};
assert.deepEqual(ui.partyRowsFor(scope,'student_count',2026).rows.map(x=>x.key),['r1','r2']);
assert.deepEqual(ui.partyRowsFor(scope,'student_count',2026,'r1').rows.map(x=>x.key),['r1']);
assert.equal(ui.partyRowsFor({...scope,region_id:'r1'},'student_count',2026).rows.find(x=>x.key==='7832070').mean,901);
assert.equal(ui.partyRowsFor(scope,'student_count',2025),null);
assert.throws(()=>ui.partyRowsFor(scope,'beagu_percentile',2026),/UNSUPPORTED/);
assert.throws(()=>ui.partyRowsFor(scope,'private_answers',2026),/UNSUPPORTED/);
assert.deepEqual(Object.keys(m.roles),['national_member','province_head','district_head','province_member','district_member']);
console.log('PASS #596 pilot school institution history and shared party comparison adapter');

assert.equal(p.history('kr-president',2024)[0].name,'윤석열');
assert.equal(p.history('kr-president',2025)[1].start,'2025-06-04');
assert.equal(p.history('kr-president',2026)[0].checked_at,'2026-12-08');
assert.deepEqual(p.observationsForSchool('7832070',2025).filter(o=>o.role==='education_minister'&&o.name==='최교진').map(o=>o.name),['최교진']);
assert.deepEqual(p.observationsForSchool('7832070',2026).filter(o=>o.role==='education_minister').map(o=>o.occupancy),['INCUMBENT','ACTING','ACTING']);
assert.deepEqual(p.observationsForSchool(outsideSchool,2026).filter(o=>o.role==='education_minister').map(o=>o.observed_on),['2026-11-16','2026-11-26','2026-12-07']);
assert.equal(p.observationsForSchool('7832070',2024).filter(o=>o.role==='president'&&o.occupancy==='ACTING').length,2);
assert.deepEqual(p.observationsForSchool('ZZZZZZZ',2026),[]);
assert.throws(()=>p.observationsForSchool('7832070',2027),/UNSUPPORTED/);
assert.throws(()=>create({...pilot,observations:[...pilot.observations,{...pilot.observations[0],id:'duplicate'}]},metrics),/DUPLICATE_OFFICE_OBSERVATION/);
assert.throws(()=>create({...pilot,observations:[{...pilot.observations[0],observed_on:'2026-12-10'}]},metrics),/INVALID_OFFICE_OBSERVATION/);
assert.throws(()=>create({...pilot,seat_scopes:[{seat_id:'gw-governor',nationwide:true,province:null,office:null}]},metrics),/INVALID_OFFICE_SCOPE/);
assert.equal(p.partyList(base).mean,null);
console.log('PASS #596 nationwide terms and exact-day official observations without party inference');

const former=p.history('kr-president',2025)[0];
assert.equal(former.authority_suspended_on,'2024-12-14');
assert.equal(former.termination_event_on,'2025-04-04');
assert.equal(former.end_exclusive,'2025-04-05');
assert.deepEqual(p.history('kr-president',2025).map(t=>t.name),['윤석열','이재명']);
assert.deepEqual(p.observationsForSchool('7832070',2025).filter(o=>o.role==='president').map(o=>o.name),['한덕수','한덕수','이주호','이주호']);
assert.equal(p.observationsForSchool('7832070',2023).filter(o=>o.role==='national_education_member').length,3);
assert.equal(p.observationsForSchool('7832070',2024).filter(o=>o.role==='national_education_member').length,3);
assert.equal(p.observationsForSchool('7832070',2025).filter(o=>o.role==='assembly_education_member').length,6);
assert.equal(p.observationsForSchool('7832070',2026).filter(o=>o.role==='national_education_member').length,2);
assert.equal(p.observationsForSchool(outsideSchool,2025).filter(o=>!['superintendent','education_office_head'].includes(o.role)).length,p.observationsForSchool('7832070',2025).filter(o=>!['superintendent','education_office_head'].includes(o.role)).length);
assert.throws(()=>create({...pilot,terms:pilot.terms.map(t=>t.id==='kr-president-20'?{...t,termination_event_on:'2025-04-03'}:t)},metrics),/INVALID_AUTHORITY_TRANSITION/);
assert.throws(()=>create({...pilot,terms:pilot.terms.map(t=>t.id==='kr-president-20'?{...t,authority_suspended_on:'2025-04-06'}:t)},metrics),/INVALID_AUTHORITY_TRANSITION/);
assert.equal(p.partyList(base).mean,null);
console.log('PASS #596 historical national office, partial day and authority suspension, committee day evidence');

const roster=pilot.observations.filter(o=>o.evidence_basis==='OFFICIAL_ROSTER_RETRIEVAL');
assert.equal(roster.length,16);
assert.equal(new Set(roster.flatMap(o=>o.directory_provinces)).size,17);
const schoolDirectory=read('data/public-compare-school-directory-v1.json');
for(const o of roster)for(const province of o.directory_provinces){
 const row=schoolDirectory.rows.find(r=>r[2]===province&&r[3]&&r[3]!=='교육부');
 assert.ok(row);
 const observed=p.observationsForSchool(row[0],2026).filter(x=>x.evidence_basis==='OFFICIAL_ROSTER_RETRIEVAL');
 assert.deepEqual(observed.map(x=>x.name),[o.name]);
 assert.equal(p.observationsForSchool(row[0],2025).filter(x=>x.evidence_basis==='OFFICIAL_ROSTER_RETRIEVAL').length,0);
}
assert.deepEqual(p.observationsForSchool('7832070',2026).filter(o=>o.role==='superintendent').map(o=>o.name),['강삼영']);
const ministry=schoolDirectory.rows.find(r=>r[3]==='교육부');
assert.equal(p.observationsForSchool(ministry[0],2026).filter(o=>o.role==='superintendent').length,0);
const overseas=schoolDirectory.rows.find(r=>r[2]==='재외한국학교');
assert.equal(p.observationsForSchool(overseas[0],2026).filter(o=>o.role==='superintendent').length,0);
assert.throws(()=>create({...pilot,observations:[...pilot.observations,{...roster[0],id:'bad-scope',directory_provinces:['재외한국학교']}]},metrics),/INVALID_REGIONAL_OBSERVATION/);
assert.throws(()=>create({...pilot,observations:[...pilot.observations,{...roster[0],id:'bad-scope',directory_provinces:['서울','경기']}]},metrics),/INVALID_REGIONAL_OBSERVATION/);
assert.throws(()=>create({...pilot,observations:[...pilot.observations,{...roster[0],id:'bad-scope',name:'중복',directory_provinces:['서울']}]},metrics),/OVERLAPPING_REGIONAL_OBSERVATION/);
assert.throws(()=>create({...pilot,observations:[{...pilot.observations[0],directory_provinces:['서울']}]},metrics),/INVALID_REGIONAL_OBSERVATION/);
assert.equal(p.partyList(base).mean,null);
console.log('PASS #596 16 current superintendent roster observations, 17 legacy directory codes, no historical/legal jurisdiction or party inference');

const bsRow=schoolDirectory.rows.find(r=>r[2]==='부산'&&r[3]&&r[3]!=='교육부');
const bsId=bsRow[0],bsTerms=y=>p.historyForSchool(bsId,y).filter(x=>x.term.role==='superintendent');
assert.deepEqual(bsTerms(2023).map(x=>x.term.name),['하윤수']);
assert.deepEqual(bsTerms(2024).map(x=>x.term.end_exclusive),['2024-12-13']);
assert.deepEqual(bsTerms(2025).map(x=>x.term.start),['2025-04-03']);
assert.deepEqual(bsTerms(2026).map(x=>x.term.start),['2025-04-03','2026-07-01']);
assert.equal(bsTerms(2026)[0].term.end_exclusive,'2026-07-01');
assert.ok(bsTerms(2025).every(x=>x.scope_basis==='CURRENT_DIRECTORY_ONLY'&&x.affiliations.length===0));
const bsObs=y=>p.observationsForSchool(bsId,y).filter(x=>x.role==='superintendent');
assert.equal(bsObs(2023).length,0);
assert.deepEqual(bsObs(2024).map(o=>[o.name,o.occupancy,o.observed_on]),[['최윤홍','ACTING','2024-12-23']]);
assert.deepEqual(bsObs(2025).map(o=>[o.name,o.occupancy,o.observed_on]),[['최윤홍','ACTING','2025-02-26']]);
assert.deepEqual(bsObs(2026).map(o=>o.name),['김석준']);
assert.ok(!p.historyForSchool('7832070',2025).some(x=>x.term.seat_id==='bs-superintendent'));
assert.ok(!p.observationsForSchool('7832070',2025).some(o=>o.id.startsWith('bs-acting-')));
assert.ok(!p.historyForSchool(ministry[0],2025).some(x=>x.term.role==='superintendent'));
assert.ok(!p.historyForSchool(overseas[0],2025).some(x=>x.term.role==='superintendent'));
const dayObs=pilot.observations.find(o=>o.id==='bs-acting-2025-02-26');
assert.throws(()=>create({...pilot,observations:[{...dayObs,evidence_basis:'OFFICIAL_ROSTER_RETRIEVAL'}]},metrics),/INVALID_REGIONAL_OBSERVATION/);
assert.throws(()=>create({...pilot,observations:[{...dayObs,directory_provinces:['전남','광주']}]},metrics),/INVALID_REGIONAL_OBSERVATION/);
assert.throws(()=>create({...pilot,observations:[{...dayObs,evidence_basis:'UNKNOWN'}]},metrics),/INVALID_REGIONAL_OBSERVATION/);
assert.throws(()=>create({...pilot,observations:[{...dayObs,observed_on:'2022-12-31'}]},metrics),/INVALID_REGIONAL_OBSERVATION/);
assert.equal(p.partyList(base).mean,null);
console.log('PASS #596 Busan terms and dated acting observations, no past jurisdiction inference or party leakage');

// Actual government histories for three further regions. Current school directory context only.
const addedRegionalTerms=[{"province":"경기","seat":"gg-superintendent","old":"임태희","current":"안민석","source":"https://www.goe.go.kr/goe/cm/cntnts/cntntsView.do?cntntsId=1131&mi=10306"},{"province":"제주","seat":"jj-superintendent","old":"김광수","current":"고의숙","source":"https://www.jje.go.kr/jjse/index.jje?menuCd=DOM_000000106004006000"},{"province":"경남","seat":"gn-province-superintendent","old":"박종훈","current":"권순기","source":"https://www.gne.go.kr/recordscenter/eduhistory/mayor.jsp"}];
for(const x of addedRegionalTerms){
 const dirRows=schoolDirectory.rows.filter(r=>r[2]===x.province&&r[3]&&r[3]!=='교육부');
 assert.ok(dirRows.length>0);
 const allTerms=p.history(x.seat,2026);
 assert.deepEqual(allTerms.map(t=>t.name),[x.old,x.current]);
 assert.equal(allTerms[0].start,'2022-07-01');
 assert.equal(allTerms[0].end_exclusive,'2026-07-01');
 assert.equal(allTerms[1].start,'2026-07-01');
 assert.equal(allTerms[1].end_exclusive,null);
 assert.ok(allTerms.every(t=>t.source===x.source&&t.checked_at==='2026-12-09'));
 for(const row of dirRows){
  for(const y of [2023,2024,2025,2026]){
   const found=p.historyForSchool(row[0],y).filter(a=>a.term.role==='superintendent');
   assert.deepEqual(found.map(a=>a.term.name),y===2026?[x.old,x.current]:[x.old]);
   assert.ok(found.every(a=>a.scope_basis==='CURRENT_DIRECTORY_ONLY'&&a.affiliations.length===0));
  }
 }
 assert.equal(p.observationsForSchool(dirRows[0][0],2026).filter(o=>o.evidence_basis==='OFFICIAL_ROSTER_RETRIEVAL')[0].name,x.current);
 assert.ok(!p.historyForSchool('7832070',2026).some(a=>a.term.seat_id===x.seat));
 assert.ok(!p.historyForSchool(ministry[0],2026).some(a=>a.term.seat_id===x.seat));
 assert.ok(!p.historyForSchool(overseas[0],2026).some(a=>a.term.seat_id===x.seat));
}
assert.equal(p.partyList(base).mean,null);
console.log('PASS #596 Gyeonggi, Jeju and Gyeongnam official terms, all mapped domestic directory schools and year isolation');

const sjSchools=schoolDirectory.rows.filter(r=>r[2]==='세종'&&r[3]&&r[3]!=='교육부');
assert.ok(sjSchools.length>0);
assert.deepEqual(p.history('sj-superintendent',2023),[]);
assert.deepEqual(p.history('sj-superintendent',2025),[]);
assert.deepEqual(p.history('sj-superintendent',2026).map(t=>[t.name,t.start,t.end_exclusive]),[['강미애','2026-07-01',null]]);
for(const row of sjSchools){
 for(const y of [2023,2024,2025])assert.equal(p.historyForSchool(row[0],y).filter(x=>x.term.seat_id==='sj-superintendent').length,0);
 const local=p.historyForSchool(row[0],2026).filter(x=>x.term.role==='superintendent');
 assert.deepEqual(local.map(x=>x.term.name),['강미애']);
 assert.ok(local.every(x=>x.scope_basis==='CURRENT_DIRECTORY_ONLY'&&x.affiliations.length===0));
 const evidence=p.observationsForSchool(row[0],2025).filter(x=>x.role==='superintendent');
 assert.deepEqual(evidence.map(x=>[x.name,x.occupancy,x.observed_on]),[['최교진','INCUMBENT','2025-01-24'],['천범산','ACTING','2025-09-18'],['구연희','ACTING','2025-12-31']]);
 assert.equal(p.observationsForSchool(row[0],2023).filter(x=>x.role==='superintendent').length,0);
 assert.equal(p.observationsForSchool(row[0],2024).filter(x=>x.role==='superintendent').length,0);
 assert.deepEqual(p.observationsForSchool(row[0],2026).filter(x=>x.role==='superintendent').map(x=>x.name),['강미애']);
}
assert.ok(!p.historyForSchool('7832070',2026).some(x=>x.term.seat_id==='sj-superintendent'));
assert.ok(!p.observationsForSchool('7832070',2025).some(x=>x.id.startsWith('sj-dated-')));
assert.ok(!p.observationsForSchool(bsId,2025).some(x=>x.id.startsWith('sj-dated-')));
assert.equal(p.partyList(base).mean,null);
console.log('PASS #596 Sejong verified current term and separate dated evidence, all eligible schools, no invented historical continuity');

const renewalGroups=[{"province":"인천","seat":"ic-superintendent","name":"도성훈"},{"province":"충북","seat":"cb-superintendent","name":"윤건영"},{"province":"경북","seat":"gb-superintendent","name":"임종식"}];
for(const {province,seat,name} of renewalGroups){
 const schools=schoolDirectory.rows.filter(r=>r[2]===province&&r[3]&&r[3]!=='교육부');
 assert.ok(schools.length>0);
 for(const year of [2023,2024,2025])assert.deepEqual(p.history(seat,year).map(t=>[t.name,t.start,t.end_exclusive]),[[name,'2022-07-01','2026-07-01']]);
 const renewal=p.history(seat,2026);
 assert.deepEqual(renewal.map(t=>[t.name,t.start,t.end_exclusive]),[[name,'2022-07-01','2026-07-01'],[name,'2026-07-01',null]]);
 assert.ok(renewal[0].id!==renewal[1].id);
 for(const row of schools){
  for(const year of [2023,2024,2025,2026]){
   const local=p.historyForSchool(row[0],year).filter(x=>x.term.role==='superintendent');
   assert.deepEqual(local.map(x=>[x.term.seat_id,x.term.name,x.term.start]),year===2026?[[seat,name,'2022-07-01'],[seat,name,'2026-07-01']]:[[seat,name,'2022-07-01']]);
   assert.ok(local.every(x=>x.scope_basis==='CURRENT_DIRECTORY_ONLY'&&x.affiliations.length===0));
  }
  assert.deepEqual(p.observationsForSchool(row[0],2026).filter(o=>o.evidence_basis==='OFFICIAL_ROSTER_RETRIEVAL').map(o=>o.name),[name]);
  assert.equal(p.observationsForSchool(row[0],2025).filter(o=>o.evidence_basis==='OFFICIAL_ROSTER_RETRIEVAL').length,0);
 }
 assert.ok(!p.historyForSchool('7832070',2026).some(x=>x.term.seat_id===seat));
 assert.ok(!p.historyForSchool(bsId,2026).some(x=>x.term.seat_id===seat));
}
assert.equal(pilot.affiliations.length,0);
assert.equal(pilot.boundaries.length,0);
assert.equal(p.partyList(base).mean,null);
console.log('PASS #596 Incheon Chungbuk Gyeongbuk same-person successive term identity and all mapped school years, no inferred legal jurisdiction');

const transitionGroups=[
 {province:'울산',seat:'us-superintendent',old:'천창수',current:'조용식',start:'2023-04-06',end:'2026-07-01',evidence:{2023:['2023-03-29','2023-04-03'],2024:[],2025:[],2026:[]}},
 {province:'전북',seat:'jb-superintendent',old:'서거석',current:'천호성',start:'2022-07-01',end:'2025-06-27',evidence:{2023:[],2024:[],2025:['2025-08-21'],2026:['2026-06-05']}}
];
for(const g of transitionGroups){
 const rows=schoolDirectory.rows.filter(r=>r[2]===g.province&&r[3]&&r[3]!=='교육부');
 assert.ok(rows.length>0);
 for(const y of [2023,2024,2025,2026]){
  const expected=y===2026?(g.province==='울산'?[g.old,g.current]:[g.current]):[g.old];
  assert.deepEqual(p.history(g.seat,y).map(t=>t.name),expected);
  for(const row of rows){
   const local=p.historyForSchool(row[0],y).filter(x=>x.term.role==='superintendent');
   assert.deepEqual(local.map(x=>x.term.name),expected);
   assert.ok(local.every(x=>x.scope_basis==='CURRENT_DIRECTORY_ONLY'&&x.affiliations.length===0));
   const observations=p.observationsForSchool(row[0],y).filter(o=>o.role==='superintendent'&&o.evidence_basis==='OFFICIAL_DATED_RECORD');
   assert.deepEqual(observations.map(o=>o.observed_on),g.evidence[y]);
   assert.ok(observations.every(o=>o.occupancy==='ACTING'));
  }
 }
 const former=p.history(g.seat,2023)[0];
 assert.equal(former.start,g.start);assert.equal(former.end_exclusive,g.end);
 assert.equal(p.history(g.seat,2026).at(-1).start,'2026-07-01');
 assert.equal(p.history(g.seat,2026).at(-1).end_exclusive,null);
 assert.ok(!p.historyForSchool('7832070',2026).some(x=>x.term.seat_id===g.seat));
 assert.ok(!p.historyForSchool(ministry[0],2026).some(x=>x.term.seat_id===g.seat));
 assert.ok(!p.observationsForSchool('7832070',2026).some(o=>o.directory_provinces?.includes(g.province)));
}
assert.equal(pilot.affiliations.length,0);
assert.equal(pilot.boundaries.length,0);
assert.equal(p.partyList(base).mean,null);
console.log('PASS #596 Ulsan/Jeonbuk verified terms and dated acting observations, gaps preserved and roster isolated');

const seoulDaejeonChungnam=[
 {province:'서울',seat:'sl-superintendent',expected:{2023:['조희연'],2024:['조희연','설세훈','정근식'],2025:['정근식'],2026:['정근식','정근식']}},
 {province:'대전',seat:'dj-superintendent',expected:{2023:['설동호'],2024:['설동호'],2025:['설동호'],2026:['설동호','오석진']}},
 {province:'충남',seat:'cn-superintendent',expected:{2023:['김지철'],2024:['김지철'],2025:['김지철'],2026:['김지철','이병도']}}
];
for(const g of seoulDaejeonChungnam){
 const rows=schoolDirectory.rows.filter(r=>r[2]===g.province&&r[3]&&r[3]!=='교육부');
 assert.ok(rows.length>0);
 for(const y of [2023,2024,2025,2026]){
  assert.deepEqual(p.history(g.seat,y).map(t=>t.name),g.expected[y]);
  for(const row of rows){
   const found=p.historyForSchool(row[0],y).filter(x=>x.term.role==='superintendent');
   assert.deepEqual(found.map(x=>x.term.name),g.expected[y]);
   assert.ok(found.every(x=>x.scope_basis==='CURRENT_DIRECTORY_ONLY'&&x.affiliations.length===0));
  }
 }
 assert.equal(p.history(g.seat,2026).at(-1).start,'2026-07-01');
 assert.equal(p.history(g.seat,2026).at(-1).end_exclusive,null);
 assert.ok(!p.historyForSchool('7832070',2026).some(x=>x.term.seat_id===g.seat));
 assert.ok(!p.historyForSchool(ministry[0],2026).some(x=>x.term.seat_id===g.seat));
 assert.ok(!p.historyForSchool(overseas[0],2026).some(x=>x.term.seat_id===g.seat));
}
const sl2024=p.history('sl-superintendent',2024);
assert.deepEqual(sl2024.map(t=>[t.start,t.end_exclusive,t.occupancy]),[['2022-07-01','2024-08-29','INCUMBENT'],['2024-08-29','2024-10-17','ACTING'],['2024-10-17','2026-07-01','INCUMBENT']]);
assert.ok(sl2024[0].transition_note.includes('당일 중'));
assert.equal(sl2024[1].status,'REPORTED_OFFICIAL_EVENT_VERIFIED');
const reported=pilot.terms.find(t=>t.id==='cn-superintendent-19');
assert.throws(()=>create({...pilot,terms:pilot.terms.map(t=>t===reported?{...t,confirmation_source:undefined}:t)},metrics),/INVALID_OFFICE_TERM/);
assert.throws(()=>create({...fixture,terms:[{...fixture.terms[0],status:'REPORTED_OFFICIAL_EVENT_VERIFIED',confirmation_source:src}]},metrics),/INVALID_OFFICE_TERM/);
assert.equal(pilot.affiliations.length,0);assert.equal(pilot.boundaries.length,0);assert.equal(p.partyList(base).mean,null);
console.log('PASS #596 Seoul/Daejeon/Chungnam verified tenure and reported event provenance, partial-day transition and no inferred party');

const integratedGroups=[{province:'광주',seat:'gj-superintendent',old:'이정선'},{province:'전남',seat:'jn-superintendent',old:'김대중'}];
for(const g of integratedGroups){
 const rows=schoolDirectory.rows.filter(r=>r[2]===g.province&&r[3]&&r[3]!=='교육부');
 assert.ok(rows.length>0);
 for(const row of rows)for(const y of [2023,2024,2025,2026]){
  const found=p.historyForSchool(row[0],y).filter(x=>x.term.role==='superintendent');
  assert.deepEqual(found.map(x=>x.term.name),y===2026?[g.old,'김대중']:[g.old]);
  assert.ok(found.every(x=>x.scope_basis==='CURRENT_DIRECTORY_ONLY'&&x.affiliations.length===0));
  assert.deepEqual(found.map(x=>x.term.seat_id),y===2026?[g.seat,'jg-integrated-superintendent']:[g.seat]);
  assert.equal(p.observationsForSchool(row[0],y).filter(x=>x.evidence_basis==='OFFICIAL_ROSTER_RETRIEVAL').length,y===2026?1:0);
 }
 assert.equal(p.history(g.seat,2026)[0].end_exclusive,'2026-07-01');
}
assert.deepEqual(p.history('jg-integrated-superintendent',2025),[]);
assert.equal(p.history('jg-integrated-superintendent',2026).length,1);
assert.equal(p.history('jg-integrated-superintendent',2026)[0].start,'2026-07-01');
assert.ok(!p.historyForSchool('7832070',2026).some(x=>x.term.seat_id==='jg-integrated-superintendent'));
assert.ok(!p.historyForSchool(ministry[0],2026).some(x=>x.term.seat_id==='jg-integrated-superintendent'));
assert.ok(!p.historyForSchool(overseas[0],2026).some(x=>x.term.seat_id==='jg-integrated-superintendent'));
assert.throws(()=>create({...pilot,seat_scopes:pilot.seat_scopes.map(q=>q.seat_id==='jg-integrated-superintendent'?{...q,directory_provinces:['광주','서울']}:q)},metrics),/INVALID_OFFICE_SCOPE/);
assert.throws(()=>create({...pilot,terms:pilot.terms.map(t=>t.seat_id==='jg-integrated-superintendent'?{...t,start:'2025-07-01'}:t)},metrics),/INVALID_OFFICE_SCOPE/);
assert.equal(p.partyList(base).mean,null);
console.log('PASS #596 Gwangju/Jeonnam merger single seat; directory scope only');

const daeguSchools=schoolDirectory.rows.filter(r=>r[2]==='대구'&&r[3]&&r[3]!=='교육부');
assert.ok(daeguSchools.length>0);
assert.deepEqual(p.history('dg-superintendent',2026).map(t=>[t.id,t.start,t.end_exclusive,t.status]),[
 ['dg-superintendent-11','2022-07-01','2026-07-01','REPORTED_OFFICIAL_EVENT_VERIFIED'],
 ['dg-superintendent-12','2026-07-01',null,'REPORTED_OFFICIAL_EVENT_VERIFIED']]);
for(const row of daeguSchools){
 for(const y of [2023,2024,2025,2026]){
  const records=p.historyForSchool(row[0],y).filter(x=>x.term.role==='superintendent');
  assert.deepEqual(records.map(x=>x.term.id),y===2026?['dg-superintendent-11','dg-superintendent-12']:['dg-superintendent-11']);
  assert.ok(records.every(x=>x.term.name==='강은희'&&x.scope_basis==='CURRENT_DIRECTORY_ONLY'&&x.affiliations.length===0));
 }
 assert.deepEqual(p.observationsForSchool(row[0],2026).filter(o=>o.evidence_basis==='OFFICIAL_ROSTER_RETRIEVAL').map(o=>o.name),['강은희']);
}
assert.ok(!p.historyForSchool('7832070',2026).some(x=>x.term.seat_id==='dg-superintendent'));
const covered=new Set(pilot.seat_scopes.filter(s=>pilot.terms.some(t=>t.seat_id===s.seat_id&&t.role==='superintendent')).flatMap(s=>s.directory_provinces||[s.province]));
assert.equal(covered.size,17);
assert.equal(pilot.affiliations.length,0);assert.equal(pilot.boundaries.length,0);assert.equal(p.partyList(base).mean,null);
console.log('PASS #596 Daegu successive terms; all 17 directory province codes with partial term coverage; no inferred boundaries');

const officeGroups=[{"seat":"cc-office","office":"강원특별자치도춘천교육지원청","terms":[["cc-office-28","김학배","2022-09-01","2024-03-01"],["cc-office-29","허남호","2024-03-01","2025-09-01"],["cc-office-30","장진호","2025-09-01","2026-09-01"],["cc-office-31","이경옥","2026-09-01",null]]},{"seat":"wj-office","office":"강원특별자치도원주교육지원청","terms":[["wj-office-26","김춘형","2021-09-01","2023-03-01"],["wj-office-27","주영일","2023-03-01","2025-03-01"],["wj-office-28","김성진","2025-03-01","2026-09-01"],["wj-office-29","황재연","2026-09-01",null]]},{"seat":"sy-office","office":"강원특별자치도속초양양교육지원청","terms":[["sy-office-29","이규형","2022-09-01","2024-09-01"],["sy-office-30","한명진","2024-09-01","2026-03-01"],["sy-office-31","이경애","2026-03-01",null]]},{"seat":"sc-office","office":"강원특별자치도삼척교육지원청","terms":[["sc-office-26","박호규","2021-03-01","2023-03-01"],["sc-office-27","신순금","2023-03-01","2025-03-01"],["sc-office-28","홍명표","2025-03-01","2026-03-01"],["sc-office-29","조일형","2026-03-01","2026-09-01"],["sc-office-30","최기원","2026-09-01",null]]},{"seat":"dh-office","office":"강원특별자치도동해교육지원청","terms":[["dh-office-18","박문규","2022-03-01","2023-03-01"],["dh-office-19","박광서","2023-03-01","2024-09-01"],["dh-office-20","서순원","2024-09-01","2026-09-01"],["dh-office-21","윤소영","2026-09-01",null]]}];
for(const g of officeGroups){
 const rows=schoolDirectory.rows.filter(r=>r[2]==='강원'&&r[3]===g.office);
 assert.ok(rows.length>0);
 for(const y of [2023,2024,2025,2026]){
  const expected=g.terms.filter(t=>t[2]<(y+1)+'-01-01'&&(t[3]===null||t[3]>y+'-01-01'));
  assert.deepEqual(p.history(g.seat,y).map(t=>[t.id,t.name,t.start,t.end_exclusive]),expected);
  for(const row of rows){
   const records=p.historyForSchool(row[0],y).filter(x=>x.term.role==='education_office_head');
   assert.deepEqual(records.map(x=>x.term.id),expected.map(t=>t[0]));
   assert.ok(records.every(x=>x.scope_basis==='CURRENT_DIRECTORY_ONLY'&&x.affiliations.length===0));
  }
 }
 assert.ok(!p.historyForSchool('7832070',2026).some(x=>x.term.seat_id===g.seat));
 assert.ok(!p.historyForSchool(bsId,2026).some(x=>x.term.seat_id===g.seat));
 assert.ok(!p.historyForSchool(ministry[0],2026).some(x=>x.term.seat_id===g.seat));
 assert.ok(!p.historyForSchool(overseas[0],2026).some(x=>x.term.seat_id===g.seat));
}
assert.throws(()=>create({...pilot,seat_scopes:pilot.seat_scopes.map(q=>q.seat_id==='cc-office'?{...q,office:null}:q)},metrics),/INVALID_OFFICE_SCOPE/);
assert.throws(()=>create({...pilot,seat_scopes:pilot.seat_scopes.map(q=>q.seat_id==='cc-office'?{...q,office:'교육부'}:q)},metrics),/INVALID_OFFICE_SCOPE/);
assert.equal(p.partyList(base).mean,null);
assert.equal(pilot.affiliations.length,0);
assert.equal(pilot.boundaries.length,0);
console.log('PASS #596 five additional education offices, school office isolation, Donghae history and no province-wide fallback');

const remainingGangwonOfficeGroups=[{"seat":"tb-office","office":"강원특별자치도태백교육지원청","terms":[["tb-office-19","심재성","2022-09-01","2024-03-01"],["tb-office-20","권성자","2024-03-01","2026-03-01"],["tb-office-21","엄규진","2026-03-01",null]]},{"seat":"hc-office","office":"강원특별자치도홍천교육지원청","terms":[["hc-office-27","김종순","2022-03-01","2023-03-01"],["hc-office-28","민철홍","2023-03-01","2025-03-01"],["hc-office-29","문선옥","2025-03-01","2026-09-01"],["hc-office-30","허남진","2026-09-01",null]]},{"seat":"hs-office","office":"강원특별자치도횡성교육지원청","terms":[["hs-office-25","김경녀","2022-09-01","2024-03-01"],["hs-office-26","심영택","2024-03-01","2026-03-01"],["hs-office-27","양선희","2026-03-01",null]]},{"seat":"yw-office","office":"강원특별자치도영월교육지원청","terms":[["yw-office-28","정민승","2022-03-01","2023-09-01"],["yw-office-29","김영언","2023-09-01","2025-09-01"],["yw-office-30","신동훈","2025-09-01",null]]},{"seat":"pc-office","office":"강원특별자치도평창교육지원청","terms":[["pc-office-27","정장호","2022-09-01","2024-09-01"],["pc-office-28","김금숙","2024-09-01","2026-09-01"],["pc-office-29","함봉식","2026-09-01",null]]},{"seat":"js-office","office":"강원특별자치도정선교육지원청","terms":[["js-office-27","김근익","2022-03-01","2023-03-01"],["js-office-28","신동란","2023-03-01","2025-03-01"],["js-office-29","이하준","2025-03-01",null]]},{"seat":"cw-office","office":"강원특별자치도철원교육지원청","terms":[["cw-office-27","정문걸","2022-09-01","2024-09-01"],["cw-office-28","김상혁","2024-09-01","2026-03-01"],["cw-office-29","최일호","2026-03-01",null]]},{"seat":"hwc-office","office":"강원특별자치도화천교육지원청","terms":[["hwc-office-30","김성호","2021-03-01","2023-03-01"],["hwc-office-31","김종녀","2023-03-01","2025-03-01"],["hwc-office-32","문영숙","2025-03-01","2026-03-01"],["hwc-office-33","박성관","2026-03-01",null]]},{"seat":"yg-office","office":"강원특별자치도양구교육지원청","terms":[["yg-office-28","이재학","2022-03-01","2023-09-01"],["yg-office-29","임남호","2023-09-01","2025-09-01"],["yg-office-30","김애자","2025-09-01",null]]},{"seat":"ij-office","office":"강원특별자치도인제교육지원청","terms":[["ij-office-28","이경","2022-09-01","2024-03-01"],["ij-office-29","이수인","2024-03-01","2025-03-01"],["ij-office-30","최수호","2025-03-01","2026-09-01"],["ij-office-31","이삼숙","2026-09-01",null]]},{"seat":"gs-office","office":"강원특별자치도고성교육지원청","terms":[["gs-office-25","허욱","2022-09-01","2024-09-01"],["gs-office-26","홍성봉","2024-09-01","2026-09-01"],["gs-office-27","연평흠","2026-09-01",null]]}];
for(const g of remainingGangwonOfficeGroups){
 const rows=schoolDirectory.rows.filter(r=>r[2]==='강원'&&r[3]===g.office);
 assert.ok(rows.length>0);
 for(const y of [2023,2024,2025,2026]){
  const expected=g.terms.filter(t=>t[2]<(y+1)+'-01-01'&&(t[3]===null||t[3]>y+'-01-01'));
  assert.deepEqual(p.history(g.seat,y).map(t=>[t.id,t.name,t.start,t.end_exclusive]),expected);
  for(const row of rows){
   const records=p.historyForSchool(row[0],y).filter(x=>x.term.role==='education_office_head');
   assert.deepEqual(records.map(x=>x.term.id),expected.map(t=>t[0]));
   assert.ok(records.every(x=>x.scope_basis==='CURRENT_DIRECTORY_ONLY'&&x.affiliations.length===0));
  }
 }
 assert.ok(!p.historyForSchool('7832070',2026).some(x=>x.term.seat_id===g.seat));
 assert.ok(!p.historyForSchool(bsId,2026).some(x=>x.term.seat_id===g.seat));
 assert.ok(!p.historyForSchool(ministry[0],2026).some(x=>x.term.seat_id===g.seat));
 assert.ok(!p.historyForSchool(overseas[0],2026).some(x=>x.term.seat_id===g.seat));
}
const gangwonOfficeKeys=new Set(pilot.seat_scopes.filter(s=>s.province==='강원'&&pilot.terms.some(t=>t.seat_id===s.seat_id&&t.role==='education_office_head')).map(s=>s.office));
const directoryGangwonOfficeKeys=new Set(schoolDirectory.rows.filter(r=>r[2]==='강원'&&r[3]&&r[3]!=='교육부').map(r=>r[3]));
assert.equal(gangwonOfficeKeys.size,17);
assert.deepEqual([...gangwonOfficeKeys].sort(),[...directoryGangwonOfficeKeys].sort());
assert.equal(p.history('hc-office',2023).length,2);
assert.equal(p.history('hc-office',2024).length,1);
assert.equal(p.history('hc-office',2025).length,2);
assert.equal(p.partyList(base).mean,null);
assert.equal(pilot.affiliations.length,0);
assert.equal(pilot.boundaries.length,0);
console.log('PASS #596 all 17 Gangwon education offices represented, verified institutional periods only; no inferred party boundaries');

for(const scope of pilot.seat_scopes.filter(s=>s.province==='강원'&&s.office&&gangwonOfficeKeys.has(s.office))){
 const ts=pilot.terms.filter(t=>t.seat_id===scope.seat_id).sort((a,b)=>a.start.localeCompare(b.start));
 assert.ok(ts[0].start<='2023-01-01');
 for(let n=1;n<ts.length;n++)assert.equal(ts[n-1].end_exclusive,ts[n].start);
 assert.equal(ts[ts.length-1].end_exclusive,null);
 assert.ok(ts[ts.length-1].checked_at>='2026-09-01');
}
console.log('PASS #596 all 17 office histories continuous from 2023 through individually confirmed dates');

// #596 stage 21: Busan official institutional histories; no historical boundary inference.
const busanOfficeGroups=[{"seat":"bs-seobu-office","office":"부산광역시서부교육지원청","terms":[["bs-seobu-office-25","정석","2022-03-01","2023-03-01"],["bs-seobu-office-26","이재한","2023-03-01","2025-09-01"],["bs-seobu-office-27","이말숙","2025-09-01","2026-09-01"],["bs-seobu-office-28","임소혜","2026-09-01",null]],"checked":"2026-11-30"},{"seat":"bs-nambu-office","office":"부산광역시남부교육지원청","terms":[["bs-nambu-office-24","박귀자","2022-09-01","2024-09-01"],["bs-nambu-office-25","천은숙","2024-09-01","2025-09-01"],["bs-nambu-office-26","변상돈","2025-09-01",null]],"checked":"2026-11-18"},{"seat":"bs-bukbu-office","office":"부산광역시북부교육지원청","terms":[["bs-bukbu-office-14","안선옥","2022-09-01","2023-09-01"],["bs-bukbu-office-15","김범규","2023-09-01","2025-09-01"],["bs-bukbu-office-16","최경이","2025-09-01","2026-09-01"],["bs-bukbu-office-17","김혜선","2026-09-01",null]],"checked":"2026-11-24"},{"seat":"bs-dongnae-office","office":"부산광역시동래교육지원청","terms":[["bs-dongnae-office-19","이수금","2022-09-01","2024-09-01"],["bs-dongnae-office-20","하승희","2024-09-01","2025-09-01"],["bs-dongnae-office-21","류광해","2025-09-01",null]],"checked":"2026-12-07"},{"seat":"bs-haeundae-office","office":"부산광역시해운대교육지원청","terms":[["bs-haeundae-office-16","김종희","2022-09-01","2023-09-01"],["bs-haeundae-office-17","원미경","2023-09-01","2024-09-01"],["bs-haeundae-office-18","박지훈","2024-09-01","2025-09-01"],["bs-haeundae-office-19","김순량","2025-09-01",null]],"checked":"2026-11-27"}];
for(const g of busanOfficeGroups){
 const rows=schoolDirectory.rows.filter(r=>r[2]==='부산'&&r[3]===g.office);
 assert.ok(rows.length>0);
 const ts=pilot.terms.filter(t=>t.seat_id===g.seat).sort((a,b)=>a.start.localeCompare(b.start));
 assert.ok(ts[0].start<='2023-01-01');
 for(let n=1;n<ts.length;n++)assert.equal(ts[n-1].end_exclusive,ts[n].start);
 assert.equal(ts.at(-1).end_exclusive,null);
 assert.equal(ts.at(-1).checked_at,g.checked);
 assert.ok(ts.at(-1).confirmation_source.startsWith('https://www.pen.go.kr/'));
 for(const y of [2023,2024,2025,2026]){
  const expected=g.terms.filter(t=>t[2]<(y+1)+'-01-01'&&(t[3]===null||t[3]>y+'-01-01'));
  assert.deepEqual(p.history(g.seat,y).map(t=>[t.id,t.name,t.start,t.end_exclusive]),expected);
  for(const row of rows){
   const records=p.historyForSchool(row[0],y).filter(x=>x.term.role==='education_office_head');
   assert.deepEqual(records.map(x=>x.term.id),expected.map(t=>t[0]));
   assert.ok(records.every(x=>x.scope_basis==='CURRENT_DIRECTORY_ONLY'&&x.affiliations.length===0));
  }
 }
 assert.ok(!p.historyForSchool('7832070',2026).some(x=>x.term.seat_id===g.seat));
 assert.ok(!p.historyForSchool(ministry[0],2026).some(x=>x.term.seat_id===g.seat));
 assert.ok(!p.historyForSchool(overseas[0],2026).some(x=>x.term.seat_id===g.seat));
}
const busanOfficeKeys=new Set(pilot.seat_scopes.filter(s=>s.province==='부산'&&pilot.terms.some(t=>t.seat_id===s.seat_id&&t.role==='education_office_head')).map(s=>s.office));
const directoryBusanOfficeKeys=new Set(schoolDirectory.rows.filter(r=>r[2]==='부산'&&r[3]&&r[3]!=='교육부').map(r=>r[3]));
assert.equal(busanOfficeKeys.size,5);
assert.deepEqual([...busanOfficeKeys].sort(),[...directoryBusanOfficeKeys].sort());
assert.equal(p.partyList(base).mean,null);
assert.equal(pilot.affiliations.length,0);assert.equal(pilot.boundaries.length,0);
console.log('PASS #596 all five Busan education office histories and scope isolation; no inferred affiliations/boundaries');

// #596 stage 22: official Jeju institutional periods; current directory only.
const jejuOfficeGroups=[{"seat":"jj-city-office","office":"제주시교육지원청","terms":[["jj-city-office-29","김찬호","2022-09-01","2024-09-01"],["jj-city-office-30","강승민","2024-09-01","2026-03-01"],["jj-city-office-31","고성범","2026-03-01",null]],"checked":"2026-12-01"},{"seat":"jj-seogwipo-office","office":"서귀포시교육지원청","terms":[["jj-seogwipo-office-30","김영대","2022-03-01","2023-09-01"],["jj-seogwipo-office-31","고순옥","2023-09-01","2024-09-01"],["jj-seogwipo-office-32","강옥화","2024-09-01","2025-09-01"],["jj-seogwipo-office-33","김지혜","2025-09-01","2026-09-01"],["jj-seogwipo-office-34","강지선","2026-09-01",null]],"checked":"2026-12-09"}];
for(const g of jejuOfficeGroups){
 const rows=schoolDirectory.rows.filter(r=>r[2]==='제주'&&r[3]===g.office);
 assert.ok(rows.length>0);
 const ts=pilot.terms.filter(t=>t.seat_id===g.seat).sort((a,b)=>a.start.localeCompare(b.start));
 assert.ok(ts[0].start<='2023-01-01');
 for(let n=1;n<ts.length;n++)assert.equal(ts[n-1].end_exclusive,ts[n].start);
 assert.equal(ts.at(-1).end_exclusive,null);
 assert.equal(ts.at(-1).checked_at,g.checked);
 assert.match(ts.at(-1).confirmation_source,/^https:\/\/(www\.)?jje\.go\.kr\//);
 for(const y of [2023,2024,2025,2026]){
  const expected=g.terms.filter(t=>t[2]<(y+1)+'-01-01'&&(t[3]===null||t[3]>y+'-01-01'));
  assert.deepEqual(p.history(g.seat,y).map(t=>[t.id,t.name,t.start,t.end_exclusive]),expected);
  for(const row of rows){
   const records=p.historyForSchool(row[0],y).filter(x=>x.term.role==='education_office_head');
   assert.deepEqual(records.map(x=>x.term.id),expected.map(t=>t[0]));
   assert.ok(records.every(x=>x.scope_basis==='CURRENT_DIRECTORY_ONLY'&&x.affiliations.length===0));
  }
 }
 assert.ok(!p.historyForSchool('7832070',2026).some(x=>x.term.seat_id===g.seat));
 assert.ok(!p.historyForSchool(bsId,2026).some(x=>x.term.seat_id===g.seat));
 assert.ok(!p.historyForSchool(overseas[0],2026).some(x=>x.term.seat_id===g.seat));
}
for(const row of schoolDirectory.rows.filter(r=>r[2]==='제주'&&r[3]==='교육부'))for(const y of [2023,2024,2025,2026])assert.equal(p.historyForSchool(row[0],y).filter(x=>x.term.role==='education_office_head').length,0);
const jejuOfficeKeys=new Set(pilot.seat_scopes.filter(s=>s.province==='제주'&&pilot.terms.some(t=>t.seat_id===s.seat_id&&t.role==='education_office_head')).map(s=>s.office));
const directoryJejuOfficeKeys=new Set(schoolDirectory.rows.filter(r=>r[2]==='제주'&&r[3]&&r[3]!=='교육부').map(r=>r[3]));
assert.equal(jejuOfficeKeys.size,2);
assert.deepEqual([...jejuOfficeKeys].sort(),[...directoryJejuOfficeKeys].sort());
assert.equal(p.partyList(base).mean,null);
assert.equal(pilot.affiliations.length,0);assert.equal(pilot.boundaries.length,0);
console.log('PASS #596 both Jeju education office histories; exact current-directory isolation, no inferred party or boundary');

 // #596 stage 23: official Ulsan institutional periods; current directory only.
const ulsanOfficeGroups=[{"seat":"us-gangbuk-office","office":"울산광역시강북교육지원청","checked":"2026-12-07","terms":[["us-gangbuk-office-16","장원기","2021-03-01","2023-09-01"],["us-gangbuk-office-17","황재윤","2023-09-01","2025-09-01"],["us-gangbuk-office-18","한성기","2025-09-01",null]]},{"seat":"us-gangnam-office","office":"울산광역시강남교육지원청","checked":"2026-12-08","terms":[["us-gangnam-office-16","정재균","2021-03-01","2023-09-01"],["us-gangnam-office-17","전인식","2023-09-01","2025-03-01"],["us-gangnam-office-18","임채덕","2025-03-01",null]]}];
for(const g of ulsanOfficeGroups){
 const rows=schoolDirectory.rows.filter(r=>r[2]==='울산'&&r[3]===g.office);
 assert.ok(rows.length>0);
 const ts=pilot.terms.filter(t=>t.seat_id===g.seat).sort((a,b)=>a.start.localeCompare(b.start));
 assert.ok(ts[0].start<='2023-01-01');
 for(let n=1;n<ts.length;n++)assert.equal(ts[n-1].end_exclusive,ts[n].start);
 assert.equal(ts.at(-1).end_exclusive,null);
 assert.equal(ts.at(-1).checked_at,g.checked);
 assert.match(ts.at(-1).confirmation_source,/^https:\/\/use\.go\.kr\//);
 for(const y of [2023,2024,2025,2026]){
  const expected=g.terms.filter(t=>t[2]<(y+1)+'-01-01'&&(t[3]===null||t[3]>y+'-01-01'));
  assert.deepEqual(p.history(g.seat,y).map(t=>[t.id,t.name,t.start,t.end_exclusive]),expected);
  for(const row of rows){
   const records=p.historyForSchool(row[0],y).filter(x=>x.term.role==='education_office_head');
   assert.deepEqual(records.map(x=>x.term.id),expected.map(t=>t[0]));
   assert.ok(records.every(x=>x.scope_basis==='CURRENT_DIRECTORY_ONLY'&&x.affiliations.length===0));
  }
 }
 for(const id of ['7832070',bsId,overseas[0],...schoolDirectory.rows.filter(r=>r[2]==='제주').slice(0,1).map(r=>r[0])])assert.ok(!p.historyForSchool(id,2026).some(x=>x.term.seat_id===g.seat));
}
const ulsanOfficeKeys=new Set(pilot.seat_scopes.filter(s=>s.province==='울산'&&pilot.terms.some(t=>t.seat_id===s.seat_id&&t.role==='education_office_head')).map(s=>s.office));
const directoryUlsanOfficeKeys=new Set(schoolDirectory.rows.filter(r=>r[2]==='울산'&&r[3]&&r[3]!=='교육부').map(r=>r[3]));
assert.equal(ulsanOfficeKeys.size,2);
assert.deepEqual([...ulsanOfficeKeys].sort(),[...directoryUlsanOfficeKeys].sort());
assert.equal(p.partyList(base).mean,null);
assert.equal(pilot.affiliations.length,0);assert.equal(pilot.boundaries.length,0);
console.log('PASS #596 both Ulsan education office histories and scope isolation');

// #596 stage 24: dated office-head evidence, not a term or past legal school boundary.
const djGroups=[["east","대전광역시동부교육지원청","양수조","조진형"],["west","대전광역시서부교육지원청","윤정병","조성만"]];
for(const [key,office,early,late] of djGroups){
 const rows=schoolDirectory.rows.filter(r=>r[2]==='대전'&&r[3]===office);
 assert.ok(rows.length>0);
 for(const row of rows){
  for(const y of [2023,2024])assert.equal(p.observationsForSchool(row[0],y).filter(x=>x.role==='education_office_head').length,0);
  const prior=p.observationsForSchool(row[0],2025).filter(x=>x.role==='education_office_head');
  assert.deepEqual(prior.map(o=>[o.observed_on,o.name]),[['2025-07-15',early]]);
  assert.ok(prior.every(o=>o.directory_office===office&&o.evidence_basis==='OFFICIAL_DATED_RECORD'));
  const obs=p.observationsForSchool(row[0],2026).filter(x=>x.role==='education_office_head');
  assert.deepEqual(obs.map(o=>[o.observed_on,o.name]),[['2026-01-29',early],['2026-11-27',late]]);
  assert.ok(obs.every(o=>o.directory_office===office&&o.evidence_basis==='OFFICIAL_DATED_RECORD'));
  for(const y of [2023,2024,2025])assert.equal(p.historyForSchool(row[0],y).filter(x=>x.term.role==='education_office_head').length,0);
  const terms=p.historyForSchool(row[0],2026).filter(x=>x.term.role==='education_office_head');
  assert.deepEqual(terms.map(x=>[x.term.seat_id,x.term.name,x.term.start,x.term.end_exclusive,x.term.checked_at]),[[`dj-${key}-office`,late,'2026-03-01',null,'2026-11-27']]);
  assert.ok(terms.every(x=>x.scope_basis==='CURRENT_DIRECTORY_ONLY'&&x.affiliations.length===0));
 }
}
for(const row of schoolDirectory.rows.filter(r=>r[2]!=='대전'))assert.equal(p.observationsForSchool(row[0],2026).filter(x=>x.role==='education_office_head').length,0);
const djObs=pilot.observations.find(o=>o.id==='dj-east-dated-2026-01-29');
for(const change of [{directory_office:null},{directory_office:'교육부'},{directory_provinces:['대전','세종']},{evidence_basis:'OFFICIAL_ROSTER_RETRIEVAL'}])assert.throws(()=>create({...pilot,observations:[{...djObs,...change}]},metrics),/INVALID_REGIONAL_OBSERVATION/);
assert.throws(()=>create({...pilot,observations:[djObs,{...djObs,id:'duplicate-dj',name:'다른 이름'}]},metrics),/OVERLAPPING_REGIONAL_OBSERVATION/);
assert.throws(()=>create({...pilot,observations:[{...pilot.observations[0],directory_office:'대전광역시동부교육지원청'}]},metrics),/INVALID_REGIONAL_OBSERVATION/);
assert.equal(p.partyList(base).mean,null);
console.log('PASS #596 two Daejeon office heads: preserved dated evidence, verified 2026 appointment, earlier unverified terms excluded');

// #596 stage 25: preserve exact-day records and isolate newly verified institutional terms.
for(const [key,office,early,late] of djGroups){
 const seat=`dj-${key}-office`;
 const term=p.history(seat,2026)[0];
 assert.equal(term.source,'https://council.daejeon.go.kr/cms/mntsViewer.do?mntsId=8400');
 assert.equal(term.confirmation_source,'https://council.daejeon.go.kr/cms/mntsViewer.do?mntsId=8620');
 assert.equal(term.status,'OFFICIAL_VERIFIED');
 for(const row of schoolDirectory.rows.filter(r=>r[2]!=='대전'||r[3]!==office))assert.ok(!p.historyForSchool(row[0],2026).some(x=>x.term.seat_id===seat));
}
assert.equal(pilot.affiliations.length,0);assert.equal(pilot.boundaries.length,0);assert.equal(p.partyList(base).mean,null);
console.log('PASS #596 official Daejeon appointment source, separate 2025 observations, nationwide school-scope isolation');
