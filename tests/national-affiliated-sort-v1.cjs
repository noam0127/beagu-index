'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const vm=require('node:vm');
const M=require('../js/region-personal-feed-v1.js');
const schools=Array.from({length:43},(_,i)=>({id:String(7100000+i),name:'학교 '+String(i).padStart(2,'0'),region:'강원',office:'강릉교육지원청'}));
const basics=new Map(schools.map((s,i)=>[s.id,{student_count:i,male_teacher_ratio:i,second_grade_teacher_ratio:100-i}]));
basics.set(schools[1].id,{student_count:null,male_teacher_ratio:null,second_grade_teacher_ratio:null});
basics.set(schools[42].id,{student_count:900,male_teacher_ratio:100,second_grade_teacher_ratio:0});
const history=new Map(schools.map((s,i)=>[s.id,{percentiles:[i,null,100]}]));
const rank=(key,direction='desc',tier=1)=>M.aggregateSortRows(schools,basics,history,tier,key,direction);

test('same thirteen school criteria, with the established national access boundary',()=>{
 const defs=[...M.AGGREGATE_SORTS,...M.NATIONAL_REMOTE_SORTS];
 assert.deepEqual(defs.map(d=>d[0]).sort(),['address','school_name','beagu_percentile_2026','beagu_percentile_mean','student_count','housing_price_won','junior_teacher_ratio','male_teacher_ratio','september_participation_rate','promotion_designation','game_points','view_count','like_count'].sort());
 // v2.02.45(석담님 2027-01-01 22:50 지시): 승진 가산점 정렬은 Lv.2부터 — Lv.0 공개 정렬은 주소·학교명·좋아요 수뿐이다.
 assert.deepEqual(defs.filter(d=>d[2]===0).map(d=>d[0]).sort(),['school_name','address','like_count'].sort());
 assert.equal(defs.find(d=>d[0]==='promotion_designation')[2],2);
 assert.equal(defs.find(d=>d[0]==='beagu_percentile_2026')[2],2);
});

test('sort all schools before paging, retain zero and keep unknown values last in both directions',()=>{
 const desc=rank('student_count');
 assert.equal(desc.rows[0].school.id,schools[42].id,'largest value starts on original third page');
 assert.equal(desc.rows.slice(20,40)[0].value,22);
 assert.equal(desc.rows.at(-2).value,0);
 assert.equal(desc.rows.at(-1).school.id,schools[1].id);
 const asc=rank('student_count','asc');
 assert.equal(asc.rows[0].value,0);
 assert.equal(asc.rows.at(-2).value,900);
 assert.equal(asc.rows.at(-1).value,null);
 assert.equal(asc.valid,42);
 assert.equal(new Set(desc.rows.map(r=>r.school.id)).size,43);
});

test('equal values and equal school names keep an ID tie-break independent of direction',()=>{
 const rows=[{id:'7100002',name:'동명초',region:'부산',office:''},{id:'7100001',name:'동명초',region:'강원',office:''}];
 const index=new Map(rows.map(s=>[s.id,{student_count:0}]));
 for(const direction of ['asc','desc'])assert.deepEqual(M.aggregateSortRows(rows,index,new Map(),1,'student_count',direction).rows.map(r=>r.school.id),['7100001','7100002']);
 assert.deepEqual(rows.map(r=>r.id),['7100002','7100001'],'source is not mutated');
});

test('teacher ratio uses the certified 2nd-grade field and historical mean excludes missing years',()=>{
 assert.equal(rank('junior_teacher_ratio','asc').rows[0].school.id,schools[42].id);
 assert.equal(rank('junior_teacher_ratio','asc').rows[0].value,0);
 assert.equal(rank('beagu_percentile_mean','asc').rows[0].value,50);
 assert.equal(rank('beagu_percentile_mean','desc').rows[0].value,71);
});

test('locked or unknown static criteria cannot reveal metric values',()=>{
 for(const key of ['student_count','beagu_percentile_mean','male_teacher_ratio','junior_teacher_ratio','unexpected']){
  const result=rank(key,'asc',0);
  assert.equal(result.def[0],'school_name');
  assert.ok(result.rows.every(r=>r.value===r.school.name));
 }
});

test('nonfinite, out-of-range and nonnumeric static facts stay missing',()=>{
 const rows=schools.slice(0,5),index=new Map(rows.map((s,i)=>[s.id,{male_teacher_ratio:[-1,101,Infinity,NaN,'20'][i]}]));
 const result=M.aggregateSortRows(rows,index,new Map(),1,'male_teacher_ratio','desc');
 assert.equal(result.valid,0);assert.ok(result.rows.every(r=>r.value===null));
});

function response(key='like_count',patch={}){
 return {scope:'national',sort:key,direction:'desc',page:0,total:2,valid:2,schools:schools.slice(0,2).map((s,i)=>({...s,value:2-i})),...patch};
}
const def=key=>M.NATIONAL_REMOTE_SORTS.find(d=>d[0]===key);
test('remote page validator checks complete page and exact request metadata',()=>{
 assert.equal(M.validateNationalRank(response(),def('like_count'),0,'desc').rows.length,2);
 for(const patch of [{scope:'office'},{sort:'view_count'},{direction:'asc'},{page:1},{total:21},{valid:3},{total:-1},{total:15001},{valid:null}])assert.throws(()=>M.validateNationalRank(response('like_count',patch),def('like_count'),0,'desc'));
 assert.equal(M.validateNationalRank(response('like_count',{page:1,total:20,valid:20,schools:[]}),def('like_count'),1,'desc').rows.length,0,'shrunken total permits client page clamping');
});

test('invalid remote identifiers, scope or numeric values cannot enter the DOM projection',()=>{
 const good=response();
 for(const patch of [{id:7100000},{id:'../../x'},{region:'재외한국학교'},{name:''},{office:null},{value:-1},{value:0.5},{value:Infinity},{value:'2'}]){
  const bad={...good,schools:[{...good.schools[0],...patch},good.schools[1]]};
  assert.throws(()=>M.validateNationalRank(bad,def('like_count'),0,'desc'));
 }
 assert.throws(()=>M.validateNationalRank({...good,schools:[good.schools[0],good.schools[0]]},def('like_count'),0,'desc'));
 const safe=M.validateNationalRank({...good,schools:good.schools.map(s=>({...s,value:0,private_extra:'discard'}))},def('like_count'),0,'desc');
 assert.deepEqual(Object.keys(safe.rows[0]),['school','value']);assert.equal(safe.rows[0].value,0);
 assert.equal(safe.rows[0].school.private_extra,undefined);
});

test('designation admits only confirmed 1 or missing; address is text or missing',()=>{
 for(const value of [1,null])assert.doesNotThrow(()=>M.validateNationalRank(response('promotion_designation',{schools:[{...schools[0],value}],total:1,valid:value===null?0:1}),def('promotion_designation'),0,'desc'));
 assert.throws(()=>M.validateNationalRank(response('promotion_designation',{schools:[{...schools[0],value:0}],total:1,valid:1}),def('promotion_designation'),0,'desc'));
 for(const value of ['강원특별자치도 강릉시',null])assert.doesNotThrow(()=>M.validateNationalRank(response('address',{schools:[{...schools[0],value}],total:1,valid:value===null?0:1}),def('address'),0,'desc'));
 assert.throws(()=>M.validateNationalRank(response('address',{schools:[{...schools[0],value:''}],total:1,valid:1}),def('address'),0,'desc'));
});

function reader(tier=2){
 const source=fs.readFileSync(require.resolve('../js/level-search.js'),'utf8');
 const fragment=source.slice(source.indexOf('  const NATIONAL_SORT_LEVELS='),source.indexOf('  function verifiedOptions('));
 const state={token:'a'.repeat(64),resolve:null};
 const context=vm.createContext({window:{},URLSearchParams,location:{hash:'#region-detail=national'},localStorage:{getItem:()=>state.token},requests:[],
  api:async(action,payload)=>{context.requests.push({action,payload});return new Promise(resolve=>{state.resolve=resolve;});}});
 vm.runInContext(`let session='${state.token}',key='beagu-level-session-v1',memberKey='beagu-member-login-session-v2',storedToken=()=>localStorage.getItem(key)||localStorage.getItem(memberKey)||'',authGeneration=0,viewerTier=${tier};\n`+fragment,context);
 return {context,state,read:context.window.BeaguNationalRank.read};
}

test('national reader sends a bounded request through the authenticated API',async()=>{
 const r=reader();const pending=r.read('view_count','asc',749);
 assert.equal(r.context.requests[0].action,'ranked_schools');
 assert.deepEqual(JSON.parse(JSON.stringify(r.context.requests[0].payload)),{scope:'national',sort:'view_count',direction:'asc',page:749,summary:false});
 r.state.resolve('ok');assert.equal(await pending,'ok');
});

test('national reader rejects unauthorized criteria, pages, direction and route before sending',async()=>{
 const r=reader(1);
 for(const [sort,direction,page] of [['beagu_percentile_2026','desc',0],['housing_price_won','desc',0],['september_participation_rate','desc',0],['unexpected','desc',0],['view_count','invalid',0],['view_count','desc',-1],['view_count','desc',750],['view_count','desc',0.5]])await assert.rejects(r.read(sort,direction,page));
 r.context.location.hash='#region-detail=강원';await assert.rejects(r.read('view_count','desc',0));
 r.context.location.hash='#region-detail=national';r.state.token='';await assert.rejects(r.read('view_count','desc',0));
 assert.equal(r.context.requests.length,0);
});

test('late signed results are rejected after token, auth-generation, level or route changes',async()=>{
 for(const alter of [r=>{r.state.token='b'.repeat(64);},r=>vm.runInContext('authGeneration++',r.context),r=>vm.runInContext('viewerTier=1',r.context),r=>{r.context.location.hash='#region-detail=강원';}]){
  const r=reader(),pending=r.read('view_count','desc',0);
  alter(r);r.state.resolve('must not render');await assert.rejects(pending,/STALE_NATIONAL/);
 }
});
