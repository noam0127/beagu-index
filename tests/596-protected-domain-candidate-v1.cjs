'use strict';
const assert=require('node:assert/strict');
const {buildProtectedDomainCandidate,domains}=require('../scripts/596-protected-domain-candidate-v1.cjs');
const id=n=>String(n).padStart(7,'0');
const evidence={historical_scope:true,independent_population:true,school_visibility:true,small_school_policy:true,fixed_edition:true,prior_release_audit:true,server_auth_revocation:true};
const school=(n,province,office,state='RELEASABLE')=>({id:id(n),province,office,state,individually_releasable:state==='RELEASABLE',small_school_clear:true});
const schools=[...Array.from({length:10},(_,i)=>school(i+1,'A','X')),school(11,'A','Y'),school(12,'B','X','MISSING')];
const values=[...Array.from({length:10},(_,i)=>[id(i+1),i===0?'0점':'10.1점']),[id(11),'100.0점']];
const plan={year:2025,edition:'fixture',metric:domains[0],audience:1,required_level:1,min_valid_schools:10,evidence,schools};
const copy=x=>JSON.parse(JSON.stringify(x));
const candidate=(manifest=plan,v=values,review={manifest:copy(manifest),values:copy(v)})=>buildProtectedDomainCandidate({manifest,values:v,review});
for(const metric of domains){
 const api=candidate({...plan,metric});const n=api.list(),a=api.list({level:'office',province:'A'}),x=api.list({level:'school',province:'A',office:'X'}),y=api.list({level:'school',province:'A',office:'Y'}),b=api.list({level:'office',province:'B'});
 assert.equal(n.metric,metric);assert.equal(n.comparison_enabled,false);assert.equal(n.publication_status,'INTERNAL_REHEARSAL_ONLY');assert.equal(n.summary.total,12);assert.equal(n.summary.valid,11);assert.equal(n.summary.without_value,1);assert.equal(n.summary.mean,1909/11/10);
 assert.equal(a.summary.mean,n.summary.mean);assert.equal(x.summary.mean,9.09);assert.equal(x.rows.find(r=>r.key===id(1)).mean,0);
 for(const s of [y.summary,b.summary,a.rows.find(r=>r.key==='Y')]){assert.equal(s.status,'SUPPRESSED');for(const k of ['mean','total','valid','without_value'])assert.equal(s[k],null);}
 assert.equal(y.rows[0].mean,100);assert.equal(api.list({level:'school',province:'B',office:'X'}).rows[0].mean,null);
}
for(const patch of [{year:2024},{metric:'Q31'},{required_level:2,audience:2},{min_valid_schools:9}])assert.throws(()=>candidate({...plan,...patch}),/UNSUPPORTED_DOMAIN_PLAN/);
for(const patch of [{evidence:{...evidence,prior_release_audit:false}},{schools:schools.map(s=>s.id===id(12)?{...s,state:'WITHHELD'}:s)},{schools:schools.map(s=>s.id===id(12)?{...s,small_school_clear:false}:s)},{schools:schools.map(s=>s.id===id(1)?{...s,individually_releasable:false}:s)}])assert.throws(()=>candidate({...plan,...patch}),/PROTECTED_DOMAIN_PLAN_BLOCKED/);
for(const bad of [null,'',0,'0','100.1점','-1점','9.99점','NaN점','1점 ', '1e1점','00점','01.1점'])assert.throws(()=>candidate(plan,[[id(1),bad],...values.slice(1)]),/DOMAIN_VALUE_MISMATCH/);
for(const bad of [values.slice(1),[...values.slice(1),values[1]],[...values.slice(1),[id(12),'0점']]])assert.throws(()=>candidate(plan,bad),/DOMAIN_VALUE_MISMATCH/);
assert.throws(()=>candidate(plan,values,{manifest:{...copy(plan),edition:'other'},values}),/DOMAIN_REVIEW_MISMATCH/);
assert.throws(()=>candidate(plan,values,{manifest:{...copy(plan),schools:schools.map(s=>s.id===id(1)?{...s,office:'Y'}:s)},values}),/DOMAIN_REVIEW_MISMATCH/);
assert.throws(()=>candidate(plan,values,{manifest:copy(plan),values:[[id(1),'1점'],...values.slice(1)]}),/DOMAIN_REVIEW_MISMATCH/);
assert.throws(()=>candidate().list({level:'school',province:'B',office:'Y'}),/INVALID_DOMAIN_SCOPE/);
const m=copy(plan),v=copy(values),api=candidate(m,v);m.edition='changed';v[0][1]='100점';assert.equal(api.list().edition,'fixture');assert.equal(api.list({level:'school',province:'A',office:'X'}).rows[0].mean,0);
console.log('PASS #596 2025 eight-domain rehearsal: same-edition review, exact scores, equal school weight, no hidden contributors, suppressed small aggregates');
