import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {questionSections,validateAnswer,validateClosedAnswers,surpriseAvailability,surpriseAnswer} from '../preview/native-survey/survey-core.mjs';
const source=readFileSync(new URL('../js/2026-questionnaire-options-v1.2.js',import.meta.url),'utf8');
const catalog=JSON.parse(source.slice(source.indexOf('Object.freeze(')+14,source.lastIndexOf(');')));
const tests=[];
function check(name,condition){assert.ok(condition,name);tests.push(name);}

let s=questionSections(catalog);check('all 50 required flags unknown',s.unverified.length===50&&s.required.length===0&&s.optional.length===0);
s=questionSections(catalog,{Q01:true,Q02:false});check('separate verified flags',s.required.join()==='Q01'&&s.optional.join()==='Q02'&&s.unverified.length===48);
for(const [id,q] of Object.entries(catalog)){
 const v=q.kind==='choice'?q.options[0]:q.kind==='multi'?[q.options[0]]:q.kind==='time'?'08:30':q.rows.map(()=>q.columns[0]);
 check(id+' accepts exact documented option',validateAnswer(q,v,true)===null);
 check(id+' absent optional valid',validateAnswer(q,undefined,false)===null);
 check(id+' absent required rejected',validateAnswer(q,undefined,true)==='missing');
}
check('unrecognised choice',validateAnswer(catalog.Q01,'fake')==='invalid_choice');
check('time bound',validateAnswer(catalog.Q19,'24:00')==='invalid_time');
check('duplicate multi',validateAnswer(catalog.Q26,[catalog.Q26.options[0],catalog.Q26.options[0]])==='invalid_choices');
check('partial grid allowed only when optional',validateAnswer(catalog.Q49,[catalog.Q49.columns[0],null],false)===null&&validateAnswer(catalog.Q49,[catalog.Q49.columns[0],null],true)==='missing_grid_row');
check('unknown question denied',validateClosedAnswers(catalog,{Q51:'text'}).form==='unknown_question');
check('all optional empty',Object.keys(validateClosedAnswers(catalog,{})).length===0);
check('required missing',validateClosedAnswers(catalog,{}, {Q01:true}).Q01==='missing');
const poll={status:'published',opensAt:100,closesAt:200,options:[{id:'yes',label:'그렇다'},{id:'no',label:'아니다'}]};
for(const level of [0,1,2]){check('surprise access '+level,surpriseAvailability(poll,level,100)==='available');check('surprise response '+level,surpriseAnswer(poll,'yes',level,150)===null);}
check('closed at deadline',surpriseAvailability(poll,1,200)==='unavailable');
check('draft hidden',surpriseAvailability({...poll,status:'draft'},0,150)==='unavailable');
check('invalid level',surpriseAvailability(poll,3,150)==='invalid_level');
check('invalid option',surpriseAnswer(poll,'unknown',2,150)==='invalid_choice');
check('duplicate option ids',surpriseAnswer({...poll,options:[poll.options[0],poll.options[0]]},'yes',0,150)==='invalid_poll');
console.log('PASS '+tests.length+' assertions (closed catalogue and surprise availability only)');
