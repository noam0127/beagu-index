'use strict';
const assert=require('node:assert/strict');
const {buildViCandidate,definition,qids}=require('../scripts/596-vi-score-candidate-v1.cjs');
const {buildProtectedDomainCandidate}=require('../scripts/596-protected-domain-candidate-v1.cjs');
const clone=x=>JSON.parse(JSON.stringify(x)),id=n=>String(n).padStart(7,'0');
const evidence=Object.fromEntries(['historical_scope','independent_population','school_visibility','small_school_policy','fixed_edition','prior_release_audit','server_auth_revocation'].map(k=>[k,true]));
const schools=Array.from({length:12},(_,i)=>({id:id(i+1),province:'A',office:i<10?'X':'Y',state:i===11?'MISSING':'RELEASABLE',individually_releasable:i!==11,small_school_clear:true}));
const values=Array.from({length:11},(_,i)=>[id(i+1),i===0?'0점':i===10?'100점':'10.1점']);
const plan=q=>({year:2026,edition:'fixture',metric:'vi_score:'+q,audience:1,required_level:1,min_valid_schools:10,evidence,schools});
const meta=q=>({definition:definition(q),as_of:'2026-12-10',release_version:'fixture',source_kind:'SYNTHETIC_APPROVED_SCORE_FIXTURE',score_basis:'SCHOOL_VALID_SCORED_RESPONSES_MEAN'});
const run=(m=plan('Q01'),v=values,md=meta('Q01'),review={manifest:clone(m),values:clone(v),metadata:clone(md)})=>buildViCandidate({manifest:m,values:v,metadata:md,review});
for(const q of qids){
 const d=definition(q),m=plan(q),api=run(m,values,meta(q)),n=api.list(),x=api.list({level:'school',province:'A',office:'X'}),y=api.list({level:'school',province:'A',office:'Y'});
 const expected=q==='Q12'?[100,100,50,0,null]:q==='Q13'?[100,100,25,0,null]:['Q02','Q03','Q04','Q05','Q08'].includes(q)?[100,75,50,25,0,null]:[0,25,50,75,100,null];
 assert.deepEqual(d.option_scores,expected);assert.equal(d.survey_year,2026);assert.equal(d.required_level,1);
 assert.equal(n.metric,m.metric);assert.equal(n.production_ready,false);assert.equal(n.comparison_enabled,false);assert.equal(n.denominator,'VALID_SCHOOLS_NOT_RESPONDENTS');assert.equal(n.summary.mean,1909/11/10);assert.equal(n.summary.total,12);assert.equal(n.summary.valid,11);assert.equal(x.summary.mean,9.09);assert.equal(x.rows[0].mean,0);assert.equal(y.summary.mean,null);assert.equal(y.summary.total,null);
 assert.throws(()=>buildProtectedDomainCandidate({manifest:m,values,review:{manifest:m,values}}),/UNSUPPORTED_DOMAIN_PLAN/);
}
for(const q of ['Q14','Q31','Q50','Q51','Q1'])assert.throws(()=>definition(q),/UNSUPPORTED_VI_DEFINITION/);
for(const m of [{...plan('Q01'),year:2025},{...plan('Q01'),metric:'Q01'},{...plan('Q01'),metric:'vi_score:Q31'}])assert.throws(()=>run(m),/UNSUPPORTED_VI_PLAN/);
for(const m of [{...meta('Q01'),as_of:'2026-02-30'},{...meta('Q01'),release_version:'other'},{...meta('Q01'),source_kind:'PRODUCTION'},{...meta('Q01'),score_basis:'ALL_RESPONDENTS'}])assert.throws(()=>run(plan('Q01'),values,m),/INVALID_VI_METADATA/);
for(const d of [{...definition('Q01'),direction:'역방향'},{...definition('Q01'),option_scores:[0,25,50,75,100,0]},definition('Q02')])assert.throws(()=>run(plan('Q01'),values,{...meta('Q01'),definition:d}),/VI_DEFINITION_MISMATCH/);
assert.throws(()=>run(plan('Q01'),values,meta('Q01'),{manifest:plan('Q01'),values,metadata:{...meta('Q01'),as_of:'2026-12-09'}}),/VI_REVIEW_MISMATCH/);
assert.throws(()=>run({...plan('Q01'),schools:schools.map((s,i)=>i===0?{...s,state:'WITHHELD',individually_releasable:false}:s)}),/PROTECTED_DOMAIN_PLAN_BLOCKED/);
assert.throws(()=>run({...plan('Q01'),evidence:{...evidence,server_auth_revocation:false}}),/PROTECTED_DOMAIN_PLAN_BLOCKED/);
for(const bad of [null,0,'④ 그렇다','판단하기 어렵다','10.11점','100.1점'])assert.throws(()=>run(plan('Q01'),[[id(1),bad],...values.slice(1)]),/DOMAIN_VALUE_MISMATCH/);
const m=meta('Q01'),api=run(plan('Q01'),values,m);m.as_of='2027-01-01';api.list().definition.option_scores[0]=99;assert.equal(api.list().as_of,'2026-12-10');assert.equal(api.list().definition.option_scores[0],0);
console.log('PASS #596 VI13: exact catalog definitions, no category coercion, fixed metadata, school-weighted synthetic scores only');
