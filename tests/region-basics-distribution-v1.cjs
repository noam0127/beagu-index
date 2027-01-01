'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {summarize}=require('../js/region-basics-distribution-v1.js');
// v2.02.43(2027-01-01): 「지역 알아보기」 카드 삭제로 bin/labels 는 이 계약 테스트 안에서만 쓴다.
const labels=['60명 이하','61~299명','300~599명','600명 이상'];
const bin=n=>n<=60?0:n<=299?1:n<=599?2:3;
const {directoryIndex,regionKey}=require('../js/personal-discovery-v1.js');
const {model,scopedSchools,annualRegionEntries}=require('../js/region-personal-feed-v1.js');
const sizes=[0,60,61,299,300,599,600];
const schools=Array.from({length:9},(_,i)=>({id:String(7100000+i),establishment:i<8?'공립':''}));
const facts=new Map(schools.slice(0,8).map(({id},i)=>[id,{
 source_year:i===7?2025:2026,student_count:sizes[i]??80,teacher_total:12,male_teacher_ratio:0,second_grade_teacher_ratio:null
}]));
const args={schools,basics:facts,asOf:'2026-11-22',total:9,level:2};
const result=summarize(args),[size,types,students,teachers,male,second]=result.distributions;
assert.deepEqual(size.rows.map(r=>r.label),labels);
assert.deepEqual(size.rows.map(r=>r.count),labels.map((_,i)=>sizes.filter(n=>bin(n)===i).length));
assert.equal(size.unknown.count,2);
assert.equal(size.rows[0].share,2/9);
assert.equal(types.unknown.count,1);
assert.equal(students.rows[0].label,'0명');
assert.equal(teachers.rows[0].count,7);
assert.deepEqual(male.rows,[{label:'0%',count:7,share:7/9}]);
assert.equal(second.rows.length,0);
assert.equal(second.unknown.share,1);
assert.equal(summarize({...args,schools:[],total:0}).distributions[0].unknown.share,null);
for(const invalid of [{level:1},{level:0},{asOf:'2025-11-22'},{total:8},{schools:[...schools.slice(1),schools[2]]}])
 assert.equal(summarize({...args,...invalid}),null);

// Use the same public sources and region scope as the existing analysis cards.
const raw=require('../data/public-compare-school-directory-v1.json');
const ctx={window:{},Map};
vm.runInNewContext(fs.readFileSync(require.resolve('../js/public-school-basics-2026-v1.js'),'utf8'),ctx);
const basics=ctx.window.BeaguPublicSchoolBasics2026.parseIndex(require('../data/public-school-basics-2026-v1.json'));
const roster=require('../js/beagu-office-roster-v1.js');
const history=require('../data/public-lv0-percentiles-v1.2.json');
assert.deepEqual(history.years,[2023,2024,2025]);
const approved={};
vm.runInNewContext(fs.readFileSync(require.resolve('../js/master-percentiles-v1.2.js'),'utf8'),approved);
const historyIndex=approved.BeaguPublic.buildIndex(history);
const data=model({directory:directoryIndex(raw),basics,roster,historyIndex,level:2});
assert.equal(roster.provinceCode('광주'),roster.provinceCode('전남'));
for(const [province,office,count] of [['경남','',524],['경남','창원교육지원청',113],
 ['광주','',158],['전남','',457],['광주',roster.byRegion('광주')[0].office,58]]){
 const region=data.profiles.get(regionKey(province,office)),list=scopedSchools(data.directory,region);
 assert.equal(region.count,count);
 assert.equal(list.length,count);
 assert.ok(list.every(s=>s.region===province&&(!office||s.officeCode===roster.lookup(province,office).officeCode)));
 const entries=annualRegionEntries(region,2);
 for(const [i,year] of history.years.entries()){
  const vals=list.map(s=>historyIndex.get(s.id)?.percentiles[i]).filter(Number.isFinite);
  assert.equal(entries[i].year,year);
  assert.equal(entries[i].n,vals.length>=5?vals.length:undefined);
  assert.equal(entries[i].value,vals.length>=5?vals.reduce((sum,val)=>sum+val,0)/vals.length:null);
 }
 assert.equal(entries[3].value,null);
 const stats=summarize({level:2,total:region.count,schools:list,asOf:raw.generated_at.slice(0,10),basics});
 for(const field of stats.distributions){
  assert.equal(field.rows.reduce((n,r)=>n+r.count,field.unknown.count),region.count);
  const fact=region.facts[field.key];
  if(fact)assert.equal(region.count-field.unknown.count,fact.n);
 }
 console.log(region.name,region.count,'schools, unknown enrolment',stats.distributions[0].unknown.count);
}
