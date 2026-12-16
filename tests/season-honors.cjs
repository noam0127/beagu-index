'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {recommendationRows}=require('../js/school-discovery-v1.js');
const context=vm.createContext({document:{},Map,Set});
context.window=context;
for(const name of ['beagu-honor-core-v12310','beagu-first-participation-v1']){
 vm.runInContext(fs.readFileSync('js/'+name+'.js','utf8'),context);
}
const honors=context.BeaguHonorCore,first=context.BeaguFirstParticipation.schools;
const directory=new Map(require('../data/public-compare-school-directory-v1.json').rows.map(([id,name,region,office,schoolType])=>[id,{id,name,region,office,schoolType}]));
const history=require('../data/public-2023-2025-school-records-v2.json').schoolIdsByYear;
const id='7441058';
assert.equal(first.find(row=>row.schoolId===id).kind,'first-ever');
assert.equal(directory.get(id).name,'대전대흥초등학교');
assert.deepEqual(Object.keys(history).filter(y=>history[y].includes(id)),['2023','2024']);
const order=honors.ordered([{key:'total',rank:4},{family:'participation',grade:2},{kind:'first-year'},{key:'runScore',rank:1},{kind:'first-ever'},{family:'participation',grade:4}]);
assert.equal(order.map(a=>a.kind||a.grade||a.key).join(','),'first-ever,first-year,4,2,runScore,total');
const ids=Array.from(directory.keys()).slice(0,40);
const snapshot={scope:'verified_complete',categories:{total:ids.slice(0,4).map((schoolId,i)=>({schoolId,rank:i+1})),runScore:[],volleyScore:[],volleyFastest:[]}};
const projection=new Map(ids.map((school,i)=>[school,{complete:true,count:i<6?4:2,years:i<6?[2023,2024,2025,2026]:[2023,2024]}]));
projection.set(id,{complete:true,count:2,years:[2023,2024]});
projection.set(ids[39],{complete:false,count:3,years:[2023,2024,2025]});
const index=honors.honorIndex(directory,k=>projection.get(k),first,snapshot);
assert.equal(index.byId.has(ids[39]),false);
assert.ok(index.similarity(ids[0],ids[1])>index.similarity(ids[0],ids[4]),'matching game category boosts comparable participation');
assert.equal(index.similarity(id,id),0);
const plans=new Map();
for(let seed=0;seed<4;seed++)for(const p of honors.honorTopics([...directory.values()],index,seed)){
 assert.ok(p.entries.length>=3);plans.set(p.id,p.entries);
}
assert.equal(plans.size,4);
assert.equal(plans.has('honor-first'),false,'first-participation topic removed from feed');
assert.equal(plans.has('honor-seasons'),false,'first-season topic removed from feed');
assert.ok(plans.get('honor-gold').every(r=>index.byId.get(r.id).years.length===4));
assert.ok(plans.get('honor-variety').every(r=>index.byId.get(r.id).groups>=2));
assert.equal(honors.honorTopics([...directory.values()].slice(0,2),index).length,0);
const rec=recommendationRows(id,directory,new Map(),new Map(),0,{},index);
assert.equal(rec.length,directory.size-1);
assert.ok(!rec.some(r=>r.id===id));
assert.equal(new Set(rec.map(r=>r.id)).size,rec.length);
assert.ok(rec.some(r=>r.kind==='honor'));
assert.ok(!rec.some(r=>Object.hasOwn(r,'score')));
console.log('PASS school honor ordering, public history, four rotating topics without first-participation feed topics, missing values and related schools');
