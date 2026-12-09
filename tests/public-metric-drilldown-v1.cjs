'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const create=require('../js/public-metric-drilldown-v1.js');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const directory=read('data/public-compare-school-directory-v1.json'),basics=read('data/public-school-basics-2026-v1.json'),history=read('data/public-lv0-percentiles-v1.2.json');
const index=create(directory,basics,history),id='7832070',school=index.school(id);
assert.equal(index.value(id,'student_count',2026),901);
assert.equal(index.value(id,'teacher_total',2026),59);
assert.deepEqual([2023,2024,2025].map(y=>index.value(id,'beagu_percentile',y)),[2.8,18.7,6.25]);
assert.equal(index.value(id,'beagu_percentile',2026),null);
assert.equal(index.value(id,'student_count',2025),null);
assert.throws(()=>index.list({metric:'private_answers',year:2026}));
const national=index.list({metric:'student_count',year:2026});
assert.equal(national.total,directory.count);
assert.equal(national.rows.reduce((n,r)=>n+r.valid,0),national.valid);
assert.ok(national.valid<=basics.rows.length);
assert.equal(index.list({metric:'student_count',year:2026,province:school.province,office:school.office,level:'school'}).rows.find(r=>r.key===id).mean,901);
const fixture=create({schema_version:2,source:'public.schools',count:3,rows:[['0000001','가','A','X','공립'],['0000002','나','A','X','공립'],['0000003','다','A','X','공립']]},{...basics,rows:[['0000001',0,1,0,0],['0000002',10,1,1,0]]},{...history,rows:[{school_id:'0000001',percentiles:[0,50,null],statuses:['EXISTING_PUBLIC_VALUE_PRESERVED','UNPUBLISHED','NO_PUBLISHED_VALUE']}]});
assert.equal(fixture.list({metric:'student_count',year:2026}).mean,5);
assert.equal(fixture.value('0000001','beagu_percentile',2024),null);
assert.equal(fixture.value('0000001','beagu_percentile',2023),0);
console.log('PASS public metric drilldown');

// #596 stage26: historical value lookup is preserved; historical/2026 protected comparisons fail closed at the data layer.
for(const year of [2023,2024,2025])for(const metric of ['student_count','teacher_total','male_teacher_ratio','second_grade_teacher_ratio','beagu_percentile'])assert.throws(()=>index.list({metric,year}),/UNVERIFIED_METRIC_SCOPE/);
assert.throws(()=>index.list({metric:'beagu_percentile',year:2026}),/UNVERIFIED_METRIC_SCOPE/);
assert.equal(index.value(id,'beagu_percentile',2025),6.25);
