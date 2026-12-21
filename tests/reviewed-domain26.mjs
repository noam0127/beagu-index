import assert from 'node:assert/strict';
import {readDomains26,approved26} from '../supabase/functions/_shared/reviewed-domain26.mjs';
import {catalogRows,calculate,distribution,dependent27,locations,scored} from '../scripts/domain50/calculate.mjs';
import {formula,questions,parts} from '../scripts/domain50/catalog.mjs';
const id='Z000001',matrix='f'.repeat(64);
const defs=catalogRows(matrix,'2026:3847:1188').map(d=>({...d,verified:true,verification_evidence:'fixture'}));
const catalog=defs[0];
const row={school_id:id,survey_year:2026,access_level:2,release_version:'2026:3847:1188',label:'교직관행',question_id:'D26R4_01',
 value:'0.0',source_ref:formula+':'+matrix,topic:'교육활동',teacher_count:12,n_valid:3,
 approval_status:'APPROVED',privacy_status:'PASSED',quality_status:'REVIEWED',identity_reviewed:true,question_reviewed:true,
 small_cell_reviewed:true,differencing_reviewed:true,approved_by:'fixture',approval_evidence:'fixture',approved_at:new Date(Date.now()-86401000).toISOString()};
const finalRow={percentile:53};
function read({level=2,scope='latest',metric={},def={},current=finalRow,start=3847,visible=true}={}){
 const admin={from(t){
  const result=t==='beagu_release_metrics_v2'?{data:[{...row,...metric}]}:t==='beagu_metric_catalog'?{data:[{...catalog,...def}]}:{data:[{source_row:start}],count:1188};
  for(const k of ['select','eq','in','limit','order'])result[k]=()=>result;
  return result;
 },rpc:async()=>({data:{active:true,schools:{[id]:current}}})};
 return readDomains26(admin,id,level,scope,finalRow,visible);
}
assert.deepEqual((await read()).items,[{key:'D26R4_01',value:0,status:'APPROVED'}]);
for(const args of [{level:1},{scope:'history'},{scope:'full'},{current:null},{visible:false},{start:3848},{def:{verified:false}},
 {def:{scoring:{}}},{metric:{approval_status:'PENDING'}},{metric:{privacy_status:'NEEDS_REVIEW'}},
 {metric:{differencing_reviewed:false}},{metric:{source_ref:'other'}},{metric:{release_version:'stale'}},
 {metric:{school_id:'Z000002'}},{metric:{approved_at:new Date().toISOString()}}])assert.equal(await read(args),null);
const items=defs.map((d,j)=>({...row,question_id:d.question_id,label:d.label,topic:['교육활동','조직문화','복무','업무','조직문화','교육활동','시설','교육활동'][j]}));
assert.deepEqual(approved26(items,defs,id).map(x=>x.key),scored.map(x=>x.key));
for(const bad of [{question_id:'D26R1_01'},{question_id:'D26R2_01'},{teacher_count:9},{n_valid:0},{quality_status:null},{value:null},
 {small_cell_reviewed:false},{identity_reviewed:false},{question_reviewed:false},{access_level:1}])assert.equal(await read({metric:bad}),null);
assert.equal(await read({def:{scoring:{...catalog.scoring,formula:'2026-DOMAIN-REFERENCE-01'}}}),null);
assert.equal(await read({def:{scoring:{...catalog.scoring,scale:[]}}}),null);
assert.equal(approved26([row,row],defs,id).length,0);
assert.equal(approved26(items,defs.map((d,i)=>i===2?{...d,scoring:{...d.scoring,q22_rows:[1,2]}}:d),id).length,7);
const yes=[0,0,0,0,1,0],no=[1,0,0,0,0,0],unknown=[0,0,0,0,0,1];
const cells=Array(13).fill(no);
const burdened=cells.map((_,j)=>[2,3,4,5,8].includes(j+1)?yes:no);
const supported=cells.map((_,j)=>[2,3,4,5,8].includes(j+1)?no:yes);
burdened[11]=burdened[12]=[0,0,0,1,0,0];
supported[11]=supported[12]=no;
assert.deepEqual(calculate(1,burdened,[unknown,no,no]).filter(p=>p.value!==null).map(p=>p.value),[100,100,100,100,100]);
assert.deepEqual(calculate(1,supported,[unknown,yes,yes]).filter(p=>p.value!==null).map(p=>p.value),[0,0,0,0,0]);
assert.equal(await read({def:{scoring:{...catalog.scoring,formula:'2026-DOMAIN-Q50-R2'}}}),null);
const points=calculate(1,cells,[unknown,yes,no]);
assert.deepEqual(points.filter(p=>p.value!==null).map(x=>x.value),[0,100/3,12.5,75,100]);
assert.deepEqual(calculate(1,cells,[yes,yes,no]),points);
assert.equal(calculate(1,cells,[no,yes,unknown])[2].value,null);
assert.ok(calculate(1,Array(13).fill(unknown),[yes,no,no]).every(x=>x.value===null));
assert.equal(calculate(2,cells,[yes,no,no])[2].joint,null);
assert.equal(distribution(1,34,[no])[0].denominator,1);
assert.equal(distribution(1,23,[unknown])[0],null);
assert.equal(dependent27('없다','없다'),null);
assert.equal(dependent27('있다','없다'),'없다');
assert.deepEqual(locations(45,[2,1,2]),[2,1]);
assert.deepEqual(locations(45,[5]),[]);
assert.equal(locations(45,[6,2]),null);
for(const q of [43,44])assert.equal(locations(q,[]),null);
assert.equal(questions.filter(q=>q.n===35).length,1);
assert.equal(parts.filter(p=>p.ref).length,5);
assert.equal(scored.filter(g=>g.scored.includes(35)).length,1);
assert.ok(!scored.flatMap(g=>g.all).some(q=>q>=14&&q<=17));
const extra={21:[yes],23:[burdened[11]],24:[burdened[11]],38:[[0,1,0,0,0,0]],34:[burdened[11]],35:[1,Array.from({length:25},(_,i)=>+(i>=6&&i<=10))],39:[[0,0,1,0,0,0]],40:Array(5).fill([1,0,0]),41:Array(4).fill([0,0,1,0]),42:Array(15).fill([0,0,0,1,0])};
const run=()=>calculate(1,burdened,[unknown,no,no],extra);
assert.deepEqual(run().map(p=>p.value),Array(8).fill(100));
extra[40][0]=[0,1,0];assert.equal(run()[6].value,87.5);
extra[40][1]=[0,1,0];assert.equal(run()[6].value,75);
extra[40][1]=[0,0,1];assert.equal(run()[6].value,null);
extra[35][1][7]=0;assert.equal(run()[5].value,90);
extra[35][1][9]=0;assert.equal(run()[5].value,80);
extra[35][1]=Array(24).fill(0).concat(1);assert.equal(run()[5].value,null);
console.log('PASS Q50-BURDEN-R4 · 50 unique questions, 150 details, 8 projections, approval/withdrawal and denominator guards');
