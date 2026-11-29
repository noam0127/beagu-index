import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {catalog} from '../supabase/functions/_shared/questionnaire-2026.mjs';
import {filterEdited2026Results} from '../supabase/functions/_shared/closed-choice-privacy.mjs';
const window={Beagu2026Questionnaire:catalog};
vm.runInNewContext(fs.readFileSync('js/2026-approved-question-results.js','utf8'),{window});
const browser=window.Beagu2026ApprovedResults.filterResults;
const fixtures=[
 ['Q26',-1,'위 업무 중 교사가 담당하는 업무가 없다'],
 ['Q35',-1,'위 항목에 해당하는 행사·활동이 없다'],
 ['Q36',-1,'위 항목에 해당하는 행사·활동이 없다'],
 ['Q37',-1,'교직원 스포츠활동을 운영하지 않는다'],
 ['Q45',0,'이용 가능한 비품·통신시설 없음']
];
for(const [questionId,row,none] of fixtures){
 const m=catalog[questionId],options=m.kind==='grid'?m.columns:m.options;
 const [a,b]=options;
 for(const [values,expected] of [
   [[none],[none]],[[none,a],[a]],[[b,none,a],[b,a]],
   [[none,'잘 모르겠다'],[none]],[[a,b],[a,b]], [['잘 모르겠다'],[]]
 ]){
   const input=[{questionId,row,values}];
   for(const project of [filterEdited2026Results,browser]){
     const result=project(input);
     assert.deepEqual(JSON.parse(JSON.stringify(result)),expected.length?[{questionId,row,values:expected}]:[]);
     assert.deepEqual(input[0].values,values);
   }
 }
}
for(const project of [filterEdited2026Results,browser]){
 const row0={questionId:'Q45',row:0,values:['이용 가능한 비품·통신시설 없음']};
 const row1={questionId:'Q45',row:1,values:['교실']};
 assert.deepEqual(JSON.parse(JSON.stringify(project([row0,row1]))),[row0,row1]);
 assert.deepEqual(JSON.parse(JSON.stringify(project([{questionId:'Q19',row:-1,values:['08:30']},{questionId:'Q20',row:-1,values:['16:30']}]))),[{questionId:'Q19',row:-1,values:['오전 8시 30분']},{questionId:'Q20',row:-1,values:['오후 4시 30분']}]);
}
console.log('PASS: mutually exclusive absence, Q45 row isolation, original inputs and school-level time normalization preserved');
