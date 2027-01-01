'use strict';
// v2.02.43(2027-01-01): 석담님 지시로 「지역 알아보기」 카드(학교 규모 비교·닮은 지역·지역 비교·지역 분석)를 삭제했다.
// 이 모듈에는 선택 지역의 「학교 평균」을 계산하는 build/key 만 남는다. 삭제된 카드 전용이던
// 거리(distance/similar/comparable/sufficient)와 규모 분포(bin/labels/shares/bins) 계약은 함께 걷어냈다.
const assert=require('node:assert/strict');
const {build,key}=require('../js/beagu-region-discovery-v1.js');
const fixture={schema_version:2,count:10,rows:[
 ['1000001','A','강원','강원특별자치도강릉교육지원청','공립'],['1000002','B','강원','강원특별자치도강릉교육지원청','공립'],['1000003','C','강원','강원특별자치도강릉교육지원청','공립'],
 ['1000004','D','충북','충청북도청주교육지원청','공립'],['1000005','E','충북','충청북도청주교육지원청','공립'],['1000006','F','충북','충청북도청주교육지원청','공립'],
 ['1000007','G','경남','경상남도진주교육지원청','공립'],['1000008','H','경남','경상남도진주교육지원청','공립'],['1000009','I','경남','경상남도진주교육지원청','공립'],
 ['1000010','J','재외한국학교','일본','공립']]};
const facts=new Map(fixture.rows.slice(0,7).map((r,i)=>[r[0],{student_count:[0,60,600,0,60,600,100][i],teacher_total:5}]));
const model=build(fixture,facts),a=model.profiles.get(key('강원')),o=model.profiles.get(key('강원','강원특별자치도강릉교육지원청')),c=model.profiles.get(key('경남'));
assert.equal(a.count,3);assert.equal(a.n,3);assert.equal(a.meanStudents,220);assert.equal(a.teacherN,3);assert.equal(a.meanTeachers,5);
assert.equal(o.kind,'office');assert.equal(c.count,3);assert.equal(c.n,1);assert.equal(c.meanStudents,100);
assert.deepEqual(Object.keys(a).sort(),['count','id','kind','label','meanStudents','meanTeachers','n','office','province','students','teacherN','teachers'].sort(),
  '지역 알아보기 카드 전용 필드(bins/shares/coverage)는 남아 있지 않다');
assert.equal(model.profiles.has(key('재외한국학교')),false);
assert.equal(typeof model.asOf,'string');
assert.throws(()=>build({...fixture,count:0},facts));assert.throws(()=>build({...fixture,rows:[...fixture.rows.slice(0,-1),fixture.rows[0]]},facts));
console.log('Region averages: build checks passed (지역 알아보기 카드 삭제 후 계약)');
