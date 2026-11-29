import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseEditedSheetUrl,validateEditedSnapshot} from '../scripts/beagu-2026-edited-snapshot-v1.mjs';
const src=fs.readFileSync(new URL('../js/2026-questionnaire-options-v1.2.js',import.meta.url),'utf8');
const cat=JSON.parse(src.slice(src.indexOf('Object.freeze(')+14,src.lastIndexOf(');')));
const qids=Array.from({length:50},(_,i)=>'Q'+String(i+1).padStart(2,'0'));
const header=['school_id','sido','support_office','school_name','establishment','address','student_count_2026','teacher_total_2026','male_teacher_ratio_pct','junior_teacher_ratio_pct','matched_response_count','vi13_observation_count','vi13_sum_units','vi13_respect_mean','vertical_percentile','mbti','mbti_complete_count','q14_valid_count','q15_valid_count','q16_valid_count','q17_valid_count','q14_score_sum','q15_score_sum','q16_score_sum','q17_score_sum','type_conflict_count','unknown_option_cells',...qids,'duplicate_suspect_count','mandatory_missing_count'];
const basics=new Map([['TEST001',['TEST001',100,10,3,2]],['TEST002',['TEST002',80,8,4,1]]]);
function row(id,n,high){
 const [_,students,teachers,male,junior]=basics.get(id);
 const values=qids.map((k,i)=>{
  if(k==='Q31')return null;
  const c=cat[k],opts=c.kind==='grid'?c.columns:c.options;
  return JSON.stringify(Array.from({length:c.kind==='grid'?c.rows.length:1},()=>{
   if(c.kind==='time')return {n:0,sum:0};
   let cnt=opts.map(()=>0),selected=-1;
   if(i<11){const positive=[0,5,6,8,9,10].includes(i);selected=high===positive?4:0;}
   else if(i<13)selected=high?0:3;
   else if(i<17)selected=high?4:0;
   if(selected>=0)cnt[selected]=n;
   return {n:selected>=0?n:0,c:cnt};
  }));
 });
 return [id,'가상시도','가상지원청','가상학교','공립','가상주소',students,teachers,male*100/teachers,junior*100/teachers,n,n,high?36036000*n:0,high?100:0,high?0:100,high?'ESTP':null,n,n,n,n,n,...Array(4).fill(high?2*n:-2*n),0,0,...values,0,0];
}
const matrix=[header,row('TEST001',5,true),row('TEST002',1,false)];
const meta=[['key','value'],...Object.entries({schema_version:'BEAGU_2026_EDITED_V1',survey_year:2026,vi13_method:'VERTICAL_EXACT_VI13_MIN9_A4_P2_R1_V1',status:'PRIVATE_VALIDATION_ONLY',publication:'NOT_REGISTERED',schools:2,matched:6,eligible:2,viObs:6,invalid:0,mbti:1,typeConflict:0,unknown_option_cells:0,duplicate_suspect_rows:0,mandatory_missing_rows:0,schools_needing_row_or_choice_review:0,submitted:7,pre:1,official:6,unmatched:0,source_end_row:8})];
assert.equal(validateEditedSnapshot(matrix,meta,cat,basics).publicationAuthorized,false);
for(const [pos,value] of [[0,'BAD'],[6,99],[14,50],[15,'INTJ'],[57,'비공개 원문'],[27,'[{"n":5,"c":[0,0,0,0,0,6]}]']]){
 const bad=structuredClone(matrix);bad[1][pos]=value;
 assert.throws(()=>validateEditedSnapshot(bad,meta,cat,basics),/EDITED_SNAPSHOT_/);
}
const duplicated=structuredClone(matrix);duplicated[2][0]='TEST001';assert.throws(()=>validateEditedSnapshot(duplicated,meta,cat,basics),/SCHOOL_ID/);
const changed=structuredClone(meta);changed.find(r=>r[0]==='matched')[1]=5;assert.throws(()=>validateEditedSnapshot(matrix,changed,cat,basics),/TOTAL_matched/);
assert.equal(parseEditedSheetUrl('https://docs.google.com/spreadsheets/d/abcdefghijklmnopqrst/edit?gid=0'),'abcdefghijklmnopqrst');
for(const x of ['http://docs.google.com/spreadsheets/d/abcdefghijklmnopqrst/edit','https://docs.google.com.evil.test/spreadsheets/d/abcdefghijklmnopqrst/edit','https://docs.google.com/forms/d/abcdefghijklmnopqrst/edit'])assert.throws(()=>parseEditedSheetUrl(x),/INVALID_SHEET_URL/);
console.log('v1.12.09 edited snapshot synthetic contract PASS; no authorization or environment writes');

import {projectEditedSnapshot} from '../supabase/functions/_shared/edited-snapshot-projection-v1.mjs';
const projected=projectEditedSnapshot(matrix,meta,cat,basics);
assert.equal(projected.rows.length,2);
assert.equal(projected.rows[0].percentile,0);
assert.equal(projected.rows[1].percentile,100);
assert.ok(projected.rows.every(r=>Object.keys(r).sort().join(',')==='percentile,questions,school_id'));
assert.ok(projected.rows[0].questions.some(q=>q.questionId==='Q01'&&q.values.includes('매우 그렇다')));
assert.ok(projected.rows.every(r=>r.questions.every(q=>!['Q31','Q50','Q51'].includes(q.questionId)&&!q.values.includes('기타'))));

// Q19/Q20: retain private minute sums, publish only normalized school averages.
const timeMatrix=structuredClone(matrix);
timeMatrix[1][27+18]=JSON.stringify([{n:5,sum:5*503}]);
timeMatrix[1][27+19]=JSON.stringify([{n:5,sum:5*1047}]);
const before=JSON.stringify(timeMatrix);
const timeProjection=projectEditedSnapshot(timeMatrix,meta,cat,basics);
assert.deepEqual(timeProjection.rows[0].questions.filter(q=>['Q19','Q20'].includes(q.questionId)),[
 {questionId:'Q19',row:-1,values:['오전 8시 23분']},{questionId:'Q20',row:-1,values:['오후 5시 27분']}
]);
assert.equal(JSON.stringify(timeMatrix),before);
assert.ok(!timeProjection.rows[1].questions.some(q=>['Q19','Q20'].includes(q.questionId)));
assert.doesNotMatch(JSON.stringify(timeProjection.rows),/08:23|17:27/);
console.log('PASS Q19/Q20 private minute sums unchanged, normalized school averages, unanswered omitted');

const privacyMatrix=structuredClone(matrix);
function selected(q,counts,rowIndex=0){
 const m=cat[q],i=27+Number(q.slice(1))-1,groups=JSON.parse(privacyMatrix[1][i]);
 const opts=m.kind==='grid'?m.columns:m.options;
 groups[rowIndex]={n:5,c:opts.map(v=>counts[v]||0)};
 privacyMatrix[1][i]=JSON.stringify(groups);
}
selected('Q23',{'담임교사가 아니다':4,'22시간':1});
selected('Q39',{'자동차로 출근하지 않는다':5});
selected('Q27',{'잘 모르겠다':5},0);
selected('Q27',{'없다':5},1);
const unchanged=JSON.stringify(privacyMatrix);
const privacy=projectEditedSnapshot(privacyMatrix,meta,cat,basics);
assert.equal(JSON.stringify(privacyMatrix),unchanged);
assert.equal(privacy.rows[0].percentile,projected.rows[0].percentile);
assert.ok(!privacy.rows[0].questions.some(q=>['Q23','Q39'].includes(q.questionId)));
assert.deepEqual(privacy.rows[0].questions.filter(q=>q.questionId==='Q27'),[{questionId:'Q27',row:1,values:['없다']}]);
console.log('PASS unknown modal does not promote runner-up, private source preserved, grid rows independently filtered');
