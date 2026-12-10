'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const create=require('../js/public-metric-drilldown-v1.js');
const {initial,child,rowsFor,valid,comparisonPage}=require('../js/public-metric-compare-v1.js');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const i=create(read('data/public-compare-school-directory-v1.json'),read('data/public-school-basics-2026-v1.json'),read('data/public-lv0-percentiles-v1.2.json'));
const id='7832070',school=i.school(id),scope=initial(school),data=rowsFor(i,'student_count',2026,scope,'desc');
assert.equal(scope.level,'school');assert.equal(data.total,37);assert.equal(data.valid,37);assert.ok(Math.abs(data.mean-204.16216216216216)<1e-9);assert.equal(data.rows.find(r=>r.key===id).mean,901);
assert.equal(rowsFor(i,'student_count',2026,scope,'name','유천').rows.length,1);
assert.equal(rowsFor(i,'student_count',2025,scope),null);assert.throws(()=>rowsFor(i,'private_answers',2026,scope));
assert.equal(valid('student_count',0),true);assert.equal(valid('male_teacher_ratio',101),false);
assert.equal(child({level:'province'},null),null);assert.deepEqual(child({level:'province'},school.province),{level:'office',province:school.province});assert.deepEqual(child({level:'office',province:school.province},school.office),scope);
for(const p of ['search.html','search-lv1.html','school-report.html'])assert.match(fs.readFileSync(p,'utf8'),/public-metric-compare-v1\.js\?v=596-public-fix1/);
console.log('PASS: #596 public basics drilldown, school scope, year/metric fail-closed, route wiring');

assert.equal(rowsFor(i,'student_count',2026,{kind:'admin',level:'province'}),null);
const client=fs.readFileSync('js/public-metric-compare-v1.js','utf8');
assert.doesNotMatch(client,/public-school-address-groups-v1\.json/);
assert.doesNotMatch(client,/\['admin','행정구역'\]/);
assert.match(client,/주소 기반 행정구역은 자료 검증 후 별도로 제공/);

// Reconcile already-reviewed #596 stages 37–38 into actual operating education-only UI.
for(const metric of ['student_count','teacher_total','male_teacher_ratio','second_grade_teacher_ratio']){
 for(const scope of [{level:'province'},{level:'office',province:school.province},initial(school)]){
  const result=rowsFor(i,metric,2026,scope);
  assert.equal(result.without_value,result.total-result.valid);
  assert.equal(result.metric_source_year,2026);
  assert.equal(result.metric_source_as_of,null);
  assert.equal(result.rows.reduce((n,r)=>n+r.without_value,0),result.without_value);
  assert.equal(result.rows.reduce((n,r)=>n+r.total,0),result.total);
  assert.ok(result.rows.every(r=>r.without_value===r.total-r.valid));
 }
 for(const sort of ['name','asc','desc']){
  const result=rowsFor(i,metric,2026,initial(school),sort),pos=result.rows.findIndex(r=>r.key===id);
  assert.ok(pos>=0);
  const first=comparisonPage(result.rows,25,id,initial(school));
  assert.deepEqual(first.visible,result.rows.slice(0,25));
  assert.equal(first.pinned?.key??null,pos>=25?id:null);
  assert.equal(first.visible.filter(r=>r.key===id).length+(first.pinned?1:0),1);
  assert.equal(comparisonPage(result.rows,50,id,initial(school)).pinned,null);
  assert.equal(comparisonPage([],25,id,initial(school)).pinned,null);
  assert.equal(comparisonPage(rowsFor(i,metric,2026,initial(school),sort,'유천').rows,25,id,initial(school)).pinned,null);
 }
}
assert.throws(()=>i.list({metric:'beagu_percentile',year:2025}),/UNVERIFIED_METRIC_SCOPE/);
assert.throws(()=>i.list({metric:'student_count',year:2025}),/UNVERIFIED_METRIC_SCOPE/);
assert.throws(()=>i.list({metric:'beagu_percentile',year:2026}),/UNVERIFIED_METRIC_SCOPE/);
assert.match(client,/자료 없음 '\+data.without_value/);
assert.match(client,/정확한 공시 기준일/);
assert.match(client,/aria-label','선택 학교'/);
assert.doesNotMatch(client,/public-office-jurisdiction|public-school-address-groups-v1\.json/);
for(const p of ['search.html','search-lv1.html','school-report.html'])assert.match(fs.readFileSync(p,'utf8'),/public-metric-drilldown-v1\.js\?v=596-public-fix1/);
console.log('PASS #596 production-base selected school, missing counts, date caveat and public-only scope');
