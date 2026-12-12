'use strict';
const assert=require('node:assert/strict');
const {audit}=require('../scripts/596-committee-corroboration-v1.cjs');
const {sources}=require('../docs/596-committee-corroboration-run100.json');
let n=0;function eq(a,b){assert.deepEqual(a,b);n++;}function bad(fn,re){assert.throws(fn,re);n++;}
const result=audit(sources);eq(result.sourceCount,3);eq(result.unionCount,16);eq(result.intersectionCount,16);eq(result.disagreementCount,0);eq(result.roleAgreementCount,1);eq(result.roleConflictCount,0);eq(result.officialCurrentCount,null);eq(result.officialVacancies,null);eq(result.officialVerifiedPeople,null);eq(result.publicationAuthorized,false);
const patch=(i,p)=>sources.map((s,j)=>j===i?{...s,...p}:s);
bad(()=>audit([sources[0]]),/BAD_INPUT/);bad(()=>audit(patch(1,{url:sources[0].url})),/BAD_SOURCE/);bad(()=>audit(patch(1,{kind:'official'})),/BAD_SOURCE/);bad(()=>audit(patch(1,{date:'2026-12-13'})),/BAD_SOURCE/);bad(()=>audit(patch(1,{names:[...sources[1].names.slice(1),sources[1].names[1]]})),/BAD_NAMES/);bad(()=>audit(patch(1,{roles:{'미확인':'chair'}})),/BAD_ROLES/);bad(()=>audit(patch(1,{roles:{'김희정':'chair','고민정':'chair'}})),/BAD_ROLES/);
const different=audit(patch(1,{names:sources[1].names.slice(1)}));eq(different.intersectionCount,15);eq(different.disagreementCount,1);eq(different.publicationAuthorized,false);
const conflicted=audit(patch(1,{roles:{'김희정':'secretary'}}));eq(conflicted.roleConflictCount,1);eq(conflicted.roleAgreementCount,0);eq(conflicted.publicationAuthorized,false);
console.log('committee corroboration: '+n+' assertions');
