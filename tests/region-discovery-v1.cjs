'use strict';
const assert=require('node:assert/strict');
const {build,key,bin,sufficient,distance,similar}=require('../js/beagu-region-discovery-v1.js');
const fixture={schema_version:2,count:10,rows:[
 ['1000001','A','강원','강원특별자치도강릉교육지원청','공립'],['1000002','B','강원','강원특별자치도강릉교육지원청','공립'],['1000003','C','강원','강원특별자치도강릉교육지원청','공립'],
 ['1000004','D','충북','충청북도청주교육지원청','공립'],['1000005','E','충북','충청북도청주교육지원청','공립'],['1000006','F','충북','충청북도청주교육지원청','공립'],
 ['1000007','G','경남','경상남도진주교육지원청','공립'],['1000008','H','경남','경상남도진주교육지원청','공립'],['1000009','I','경남','경상남도진주교육지원청','공립'],
 ['1000010','J','재외한국학교','일본','공립']]};
const facts=new Map(fixture.rows.slice(0,7).map((r,i)=>[r[0],{student_count:[0,60,600,0,60,600,100][i],teacher_total:5}]));
const model=build(fixture,facts),a=model.profiles.get(key('강원')),b=model.profiles.get(key('충북')),c=model.profiles.get(key('경남')),o=model.profiles.get(key('강원','강원특별자치도강릉교육지원청'));
assert.equal(a.count,3);assert.equal(a.n,3);assert.equal(a.meanStudents,220);assert.equal(a.meanTeachers,5);assert.deepEqual(a.bins,[2,0,0,1]);
assert.equal(distance(a,b),0);assert.equal(distance(a,o),null);assert.equal(distance(a,a),null);
assert.equal(c.n,1);assert.equal(sufficient(c),false);assert.equal(distance(a,c),null);
assert.deepEqual(similar(model,a).map(r=>r.id),[b.id]);assert.equal(model.profiles.has(key('재외한국학교')),false);
assert.deepEqual([0,60,61,299,300,599,600].map(bin),[0,0,1,1,2,2,3]);
assert.throws(()=>build({...fixture,count:0},facts));assert.throws(()=>build({...fixture,rows:[...fixture.rows.slice(0,-1),fixture.rows[0]]},facts));
console.log('Region discovery: 16 checks passed');
