'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const create=require('../js/public-metric-drilldown-v1.js');
const {initial,rowsFor,comparisonPage}=require('../js/public-metric-compare-v1.js');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const d=read('data/public-compare-school-directory-v1.json'),b=read('data/public-school-basics-2026-v1.json'),h=read('data/public-lv0-percentiles-v1.2.json'),a=read('data/public-school-address-groups-v1.json');
const index=create(d,b,h,a),id='7832070',school=index.school(id);
const metrics=['student_count','teacher_total','male_teacher_ratio','second_grade_teacher_ratio'];
for(const metric of metrics)for(const kind of ['edu','admin']){
 const home=initial(school,kind);
 const scopes=[kind==='admin'?{kind,level:'province'}:{level:'province'},kind==='admin'?{kind,level:'district',province:home.province}:{level:'office',province:home.province},home];
 for(const scope of scopes){
  const x=rowsFor(index,metric,2026,scope);
  assert.equal(x.without_value,x.total-x.valid);
  assert.equal(x.rows.reduce((s,r)=>s+r.total,0),x.total);
  assert.equal(x.rows.reduce((s,r)=>s+r.without_value,0),x.without_value);
  assert.equal(x.rows.reduce((s,r)=>s+r.valid,0),x.valid);
  assert.ok(x.rows.every(r=>r.without_value===r.total-r.valid));
  assert.equal(x.metric_source_year,2026);
  assert.equal(x.metric_source_as_of,null);
  assert.equal(x.directory_at,d.generated_at);
  if(x.valid)assert.ok(Math.abs(x.rows.reduce((s,r)=>s+(r.mean??0)*r.valid,0)/x.valid-x.mean)<1e-8);
 }
 const x=rowsFor(index,metric,2026,home);
 assert.equal(x.rows.find(r=>r.key===id).mean,index.value(id,metric,2026));
 assert.equal(rowsFor(index,metric,2025,home),null);
}
assert.equal(index.value(id,'student_count',2026),901);
assert.equal(index.value(id,'teacher_total',2026),59);
assert.throws(()=>create(d,b,h,{...a,directory_generated_at:'2020-01-01T00:00:00Z'}),/INVALID_ADMIN_SNAPSHOT/);
assert.throws(()=>create(d,b,h,{...a,retrieved_at:'unknown'}),/INVALID_ADMIN_SNAPSHOT/);
assert.throws(()=>create(d,b,h,{...a,groups:[...a.groups,['X','Y',['ZZZZZZZ']]]}),/INVALID_ADMIN_ORPHAN_ID/);
const stale=create(d,b,h);assert.equal(rowsFor(stale,'student_count',2026,initial(school,'admin')),null);
assert.equal(rowsFor(stale,'student_count',2026,initial(school)).total,37);
assert.throws(()=>index.list({metric:'beagu_percentile',year:2025}),/UNVERIFIED_METRIC_SCOPE/);
assert.throws(()=>index.list({metric:'private_answers',year:2026}),/UNSUPPORTED_PUBLIC_METRIC_YEAR/);
const small=create({schema_version:2,source:'public.schools',count:2,rows:[['0000001','A','P','O','공립'],['0000002','B','P','O','공립']]},{...b,rows:[['0000001',0,1,0,0]]},{...h,rows:[]});
const z=small.list({metric:'student_count',year:2026});assert.equal(z.mean,0);assert.equal(z.valid,1);assert.equal(z.without_value,1);
const src=fs.readFileSync('js/public-metric-compare-v1.js','utf8');
assert.match(src,/자료 없음 '\+data.without_value/);
assert.match(src,/정확한 공시 기준일/);
// Real Ucheon data: the selected school can fall outside the initial 25 rows.
for(const metric of metrics)for(const kind of ['edu','admin'])for(const sort of ['name','asc','desc']){
 const scope=initial(school,kind),data=rowsFor(index,metric,2026,scope,sort),pos=data.rows.findIndex(r=>r.key===id);
 assert.ok(pos>=0);
 const first=comparisonPage(data.rows,25,id,scope);
 assert.deepEqual(first.visible,data.rows.slice(0,25));
 assert.equal(first.pinned?.key??null,pos>=25?id:null);
 assert.equal(first.visible.filter(r=>r.key===id).length+(first.pinned?1:0),1);
 const expanded=comparisonPage(data.rows,50,id,scope);
 assert.deepEqual(expanded.visible,data.rows);
 assert.equal(expanded.pinned,null);
 const filtered=rowsFor(index,metric,2026,scope,sort,'유천').rows;
 assert.equal(comparisonPage(filtered,25,id,scope).pinned,null);
 assert.equal(comparisonPage([],25,id,scope).pinned,null);
 assert.equal(comparisonPage(data.rows,25,id,{level:'province'}).pinned,null);
}
assert.equal(rowsFor(index,'student_count',2026,initial(school),'name').rows.findIndex(r=>r.key===id),28);
assert.match(src,/선택 학교 · 현재 표시 범위 밖/);
assert.match(src,/aria-label','선택 학교'/);
console.log('PASS #596 public coverage, edition binding and selected-school visibility');
