import assert from 'node:assert/strict';
import {compare,sizeOf,rankGrade} from '../scripts/domain50/comparisons.mjs';
const base=[0,10,10,50,75,90,100].map((value,i)=>({school:String(i),year:2025,eligible:true,withdrawn:false,region:i<5?'경기':'전남',size:0,label:'업무부하',value}));
const rows=compare([...base,{...base[1],school:'8',withdrawn:true},{...base[1],school:'9',value:null},{...base[1],school:'10',eligible:false}],2025);
assert.equal(rows.length,7);
assert.deepEqual(rows.map(x=>x.national.p),[0,25,25,50,66.7,83.3,100]);
assert.equal(rows[3].national.label,'중간');
assert.equal(rows[3].regional,'높음');
assert.equal(rows[5].regional,null);
assert.equal(rows[6].similar,'매우 높음');
assert.deepEqual([-1,null,'',NaN,0,19.9,20,39.9,40,59.9,60,79.9,80,100,100.1,Infinity].map(rankGrade),
 [null,null,null,null,'매우 낮음','매우 낮음','낮음','낮음','중간','중간','높음','높음','매우 높음','매우 높음',null,null]);
for (const year of [2025,2026]){
 const bands=compare([0,20,40,60,80,100].map((value,i)=>({...base[0],year,school:String(i),value})),year);
 assert.deepEqual(bands.map(b=>b.national.p),[0,20,40,60,80,100]);
 for(const r of bands)assert.deepEqual([r.regional,r.similar,r.national.label],Array(3).fill(rankGrade(r.national.p)));
}
assert.ok(compare(base.map(r=>({...r,value:0})),2025).every(x=>x.national.p===50&&x.national.label==='중간'));
assert.throws(()=>compare(base,2026));
assert.throws(()=>compare([...base,base[0]],2025));
assert.deepEqual([null,0,60,61,299,300,599,600].map(sizeOf),[null,null,0,1,1,2,2,3]);
console.log('PASS same-year percentile, ties, all-equal, sparse peers, size, held and missing schools');
