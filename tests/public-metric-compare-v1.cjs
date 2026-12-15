'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const create=require('../js/public-metric-drilldown-v1.js');
const {initial,child,rowsFor,valid,comparisonPage,comparisonOverview,addressOverview}=require('../js/public-metric-compare-v1.js');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const i=create(read('data/public-compare-school-directory-v1.json'),read('data/public-school-basics-2026-v1.json'),read('data/public-lv0-percentiles-v1.2.json'));
const id='7832070',school=i.school(id),scope=initial(school),data=rowsFor(i,'student_count',2026,scope,'desc');
assert.equal(scope.level,'school');assert.equal(data.total,37);assert.equal(data.valid,37);assert.ok(Math.abs(data.mean-204.16216216216216)<1e-9);assert.equal(data.rows.find(r=>r.key===id).mean,901);
assert.equal(rowsFor(i,'student_count',2026,scope,'name','유천').rows.length,1);
assert.equal(rowsFor(i,'student_count',2025,scope),null);assert.throws(()=>rowsFor(i,'private_answers',2026,scope));
assert.equal(valid('student_count',0),true);assert.equal(valid('male_teacher_ratio',101),false);
assert.equal(child({level:'province'},null),null);assert.deepEqual(child({level:'province'},school.province),{level:'office',province:school.province});assert.deepEqual(child({level:'office',province:school.province},school.office),scope);
for(const p of ['search.html','search-lv1.html'])assert.match(fs.readFileSync(p,'utf8'),/public-metric-compare-v1\.js\?v=20261216-together-r1"/);
assert.match(fs.readFileSync('school-report.html','utf8'),/public-metric-compare-v1\.js\?v=20261216-together-r1"/);
console.log('PASS: #596 public basics drilldown, school scope, year/metric fail-closed, route wiring');

assert.equal(rowsFor(i,'student_count',2026,{kind:'admin',level:'province'}),null);
const client=fs.readFileSync('js/public-metric-compare-v1.js','utf8');
assert.match(client,/public-school-address-groups-v1\.json/);
assert.match(client,/\['admin','행정구역'\]/);
assert.match(client,/행정구역은 2026년 확인된 주소 시범 자료만 포함/);
const address=read('data/public-school-address-groups-v1.json');
const ai=create(read('data/public-compare-school-directory-v1.json'),read('data/public-school-basics-2026-v1.json'),read('data/public-lv0-percentiles-v1.2.json'),address);
const admin=initial(ai.school(id),'admin');
assert.deepEqual(admin,{kind:'admin',level:'school',province:'강원특별자치도',district:'강릉시'});
const gangneung=rowsFor(ai,'student_count',2026,admin,'desc');
assert.equal(gangneung.total,37);assert.equal(gangneung.valid,37);assert.ok(Math.abs(gangneung.mean-204.16216216216216)<1e-9);
assert.equal(gangneung.rows.find(r=>r.key===id).mean,901);
const all=rowsFor(ai,'student_count',2026,{kind:'admin',level:'province'});
assert.equal(all.address_mapped,6330);assert.equal(all.address_excluded,39);assert.equal(all.valid,6276);assert.equal(all.address_scope,'PILOT_PARTIAL');
assert.equal(rowsFor(ai,'student_count',2025,admin),null);
assert.equal(addressOverview(i,id,'student_count',2026),null);
assert.equal(addressOverview(ai,id,'student_count',2025),null);
assert.equal(addressOverview(ai,id,'private_answers',2026),null);
assert.equal(addressOverview(ai,'9900003','student_count',2026),null);
assert.equal(addressOverview(ai,'9300025','student_count',2026).rows[1].mean,null,'Sejong has no district');
assert.equal(comparisonOverview(ai,'7003849','student_count',2026).rows[1].mean,null,'no local education office');
const adminOverview=addressOverview(ai,id,'student_count',2026);
assert.deepEqual(adminOverview.rows.map(r=>r.scope),['school','office','province','national']);
assert.equal(adminOverview.rows[1].mean,gangneung.mean);
assert.equal(adminOverview.rows[3].mean,all.mean);
assert.notEqual(adminOverview.rows[3].mean,comparisonOverview(ai,id,'student_count',2026).rows[3].mean);
assert.equal(adminOverview.rows[3].total,all.address_mapped);
assert.throws(()=>rowsFor(ai,'private_answers',2026,admin));
assert.throws(()=>create(read('data/public-compare-school-directory-v1.json'),read('data/public-school-basics-2026-v1.json'),read('data/public-lv0-percentiles-v1.2.json'),{...address,directory_generated_at:'mismatch'}));
assert.equal(rowsFor(ai,'student_count',2026,{kind:'admin',level:'school',province:'강원특별자치도',district:'속초시'}).total,12);
assert.equal(rowsFor(ai,'student_count',2026,{kind:'admin',level:'school',province:'강원특별자치도',district:'양양군'}).total,15);
assert.deepEqual(child({kind:'admin',level:'province'},'세종특별자치시'),{kind:'admin',level:'school',province:'세종특별자치시',district:'기초자치단체 없음 · 전체 학교'});

// Independent arithmetic audit: compare the existing engine with raw public count columns.
const directory=read('data/public-compare-school-directory-v1.json'),basics=read('data/public-school-basics-2026-v1.json');
const addressIds=new Map(address.groups.flatMap(([p,d,ids])=>ids.map(id=>[id,[p,d]])));
const rawById=new Map(basics.rows.map(row=>[row[0],row]));
const metricKeys=['student_count','teacher_total','male_teacher_ratio','second_grade_teacher_ratio'];
const schoolRaw=(row,key)=>{if(!row)return null;const [,n,t,m,s]=row;return key==='student_count'?n:key==='teacher_total'?t:Math.round((key==='male_teacher_ratio'?m:s)*10000/t)/100;};
const arithmeticMean=vs=>vs.length?vs.reduce((a,b)=>a+b,0)/vs.length:null;
for(const key of metricKeys){
 const def=ai.definition(key,2026);
 assert.ok(Object.isFrozen(def));assert.equal(def.source_year,2026);assert.equal(def.source_as_of,null);
 assert.equal(def.source,'학교알리미 2026');
 assert.equal(def.school_denominator,key.endsWith('_ratio')?'해당 학교의 초등 정교사 수':null);
 assert.equal(ai.definition(key,2025),null);
 for(const kind of ['edu','admin']){
  const home=initial(ai.school(id),kind);
  const scopes=kind==='edu'?[{level:'province'},{level:'office',province:home.province},home]:[{kind,level:'province'},{kind,level:'district',province:home.province},home];
  for(const scope of scopes){
   const roster=directory.rows.filter(([sid,,p,o])=>{
    if(kind==='admin'){const loc=addressIds.get(sid);return !!loc&&(!scope.province||loc[0]===scope.province)&&(!scope.district||loc[1]===scope.district);}
    return (!scope.province||p===scope.province)&&(!scope.office||o===scope.office);
   });
   const values=roster.map(row=>schoolRaw(rawById.get(row[0]),key)).filter(v=>v!==null);
   const result=rowsFor(ai,key,2026,scope);
   assert.equal(result.total,roster.length);assert.equal(result.valid,values.length);
   assert.equal(result.without_value,roster.length-values.length);
   assert.equal(result.definition,def);assert.equal(result.unit,def.unit);
   assert.ok(Math.abs(result.mean-arithmeticMean(values))<1e-8);
  }
 }
 assert.equal(ai.value(id,key,2026),schoolRaw(rawById.get(id),key));
}
assert.equal(ai.definition('beagu_percentile',2025),null);
assert.throws(()=>ai.definition('private_answers',2026));
const directoryIds=new Set(directory.rows.map(d=>d[0]));
const allRaw=basics.rows.filter(row=>directoryIds.has(row[0]));
for(const [key,column] of [['male_teacher_ratio',3],['second_grade_teacher_ratio',4]]){
 const pooled=allRaw.reduce((sum,row)=>sum+row[column],0)/allRaw.reduce((sum,row)=>sum+row[2],0)*100;
 const schoolMean=rowsFor(ai,key,2026,{level:'province'}).mean;
 assert.ok(Math.abs(schoolMean-pooled)>0.01,'school mean must not be pooled teacher percentage');
}
console.log('PASS: #596 public formula metadata and independent raw arithmetic, 4 metrics x 2 hierarchies x 3 scopes');
assert.doesNotMatch(client,/public-office-jurisdiction|syncPeople|partyRowsFor/);
assert.ok(!fs.existsSync('data/public-office-jurisdiction-pilot-v1.json'));
assert.ok(!fs.existsSync('js/public-office-jurisdiction-v1.js'));
assert.doesNotMatch(fs.readFileSync('school-report.html','utf8'),/reportEducationPeople/);
assert.deepEqual(comparisonPage([{key:'A'},{key:id}],1,id,{level:'school'}),{visible:[{key:'A'}],pinned:{key:id}});
assert.equal(comparisonPage([{key:id}],1,id,{level:'school'}).pinned,null);
assert.equal(comparisonPage([{key:'A'}],1,id,{level:'school'}).pinned,null);
assert.throws(()=>ai.list({metric:'beagu_percentile',year:2025,level:'province'}));
console.log('PASS independent address-only publication contract');
