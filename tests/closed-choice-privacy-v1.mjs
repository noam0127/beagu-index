import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {historicalChoice,filterEdited2026Results,storySignalChoice,isNonAnswer2026} from '../supabase/functions/_shared/closed-choice-privacy.mjs';
import {catalog} from '../supabase/functions/_shared/questionnaire-2026.mjs';
const canary='SYNTHETIC_PRIVATE_OTHER_TEXT';
const context=vm.createContext({window:{}});
for(const f of ['historical-questionnaire-choices','2025-observed-choices','2026-questionnaire-options-v1.2','2026-approved-question-results'])vm.runInContext(fs.readFileSync('js/'+f+'.js','utf8'),context);
for(const year of [2023,2024,2025]){
 for(const [id,choices] of Object.entries(context.window.BeaguHistoricalQuestionnaire[year])){
  for(const v of choices){assert.equal(historicalChoice(year,id,v),v);assert.equal(context.window.BeaguHistoricalClosedChoice(year,id,v),v);}
  assert.equal(historicalChoice(year,id,canary),null);
  assert.equal(context.window.BeaguHistoricalClosedChoice(year,id,canary),null);
 }
}
assert.equal(historicalChoice(2025,'Q03',canary),null);
assert.equal(Object.keys(context.window.Beagu2025ObservedChoices).length,0);
const input=[{questionId:'Q01',row:-1,values:[catalog.Q01.options[0],canary],extra:canary},{questionId:'Q31',row:-1,values:[canary]},{questionId:'Q51',row:-1,values:[canary]}];
const output=filterEdited2026Results(input);
assert.deepEqual(output,[{questionId:'Q01',row:-1,values:[catalog.Q01.options[0]]}]);
assert.equal(JSON.stringify(context.window.Beagu2026ApprovedResults.summary(input)).includes(canary),false);
assert.equal(JSON.stringify(context.window.Beagu2026ApprovedResults.summary(input)).includes(catalog.Q01.options[0]),true);
for(const f of ['js/level-search.js','js/statistics-compare.js','school-report.html'])assert.match(fs.readFileSync(f,'utf8'),/BeaguHistoricalClosedChoice/);
console.log('PASS closed-choice allowlist, synthetic other, Q31/Q51, server/browser parity');

assert.equal(historicalChoice(2025,'Q01','1 그런 일이 존재한다는 게 믿을 수 없다'),'① 그런 일이 존재한다는 게 믿을 수 없다');
assert.equal(historicalChoice(2025,'Q01','① SYNTHETIC_PRIVATE_OTHER_TEXT'),null);
assert.equal(historicalChoice(2025,'Q01','①'),null);

// Independently documented checkbox calculations (2025 source workbook, rows 2 and 21).
assert.equal(context.window.BeaguHistoricalQuestionnaire['2025'].Q03.length,16);
assert.equal(context.window.BeaguHistoricalQuestionnaire['2025'].Q04.length,9);
assert.equal(historicalChoice(2025,'Q03','교과서 구입'),'교과서 구입');
assert.equal(historicalChoice(2025,'Q04','운동회'),'운동회');
assert.equal(historicalChoice(2025,'Q04','운동회, SYNTHETIC_PRIVATE_OTHER_TEXT'),null);

// Final 2025 questionnaire PDF, not the response-derived catalogue.
const final25=context.window.BeaguHistoricalQuestionnaire['2025'];
assert.equal(Object.keys(final25).length,50);
assert.equal(Object.entries(final25).filter(([id])=>Number(id.slice(1))<=30).flatMap(([,v])=>v).length,170);
for(const v of ['1학년','2학년','3학년','4학년','5학년','6학년','모른다','기피하는 학년이 없다.']) assert.equal(historicalChoice(2025,'Q30',v),v);
assert.equal(historicalChoice(2025,"Q03","잘 모름"),null);
assert.equal(historicalChoice(2025,"Q03","잘모름"),null);
assert.equal(historicalChoice(2025,"Q04","수학여행"),null);
assert.equal(historicalChoice(2025,"Q04","축제"),null);
assert.equal(historicalChoice(2025,"Q04","학부모 공개수업"),null);

// Source-verified historical numeric codes, not arbitrary strings.
for(const [year,ids] of [[2023,['Q11','Q12','Q13','Q14']],[2024,['Q03']]])for(const id of ids){for(let n=1;n<=6;n++){const v=historicalChoice(year,id,String(n));assert.equal(v,context.window.BeaguHistoricalQuestionnaire[year][id][n-1]);assert.equal(context.window.BeaguHistoricalClosedChoice(year,id,String(n)),v);}assert.equal(historicalChoice(year,id,'7'),null);assert.equal(historicalChoice(year,id,'1: SYNTHETIC_PRIVATE_OTHER_TEXT'),null);}
assert.equal(historicalChoice(2024,'Q03','2'),'2점');
assert.equal(Object.keys(context.window.BeaguHistoricalQuestionnaire['2023']).length,14);
assert.equal(Object.keys(context.window.BeaguHistoricalQuestionnaire['2024']).length,14);

assert.equal(historicalChoice(2024,'Q12','3점: 원본 선택지 설명 미확인'),'3점');
for(const label of final25.Q14){const bare=label.replace(/^[①②③④⑤]\s*/,'');assert.equal(historicalChoice(2025,'Q14',bare),label);assert.equal(context.window.BeaguHistoricalClosedChoice(2025,'Q14',bare),label);assert.equal(historicalChoice(2025,'Q14',bare+' '+canary),null);}
assert.equal(historicalChoice(2025,'Q27','1 대부 바르게 인사한다'),final25.Q27[0]);
const mixedOther=[{questionId:'Q12',row:-1,values:[catalog.Q12.options[0],'기타',canary]}];
assert.deepEqual(filterEdited2026Results(mixedOther),[{questionId:'Q12',row:-1,values:[catalog.Q12.options[0]]}]);
assert.equal(context.window.Beagu2026ApprovedResults.summary(mixedOther).Q12,catalog.Q12.options[0]);

// Story signal path must never return raw unregistered labels.
for(const year of [2023,2024,2025]){
 for(const [id,choices] of Object.entries(context.window.BeaguHistoricalQuestionnaire[year])){
  for(const v of choices)assert.equal(storySignalChoice(year,id,v),historicalChoice(year,id,v));
  assert.equal(storySignalChoice(year,id,canary),null);
 }
}
for(const [id,m] of Object.entries(catalog)){
 const opts=m.kind==='grid'?m.columns:m.options;
 for(const v of opts)assert.equal(storySignalChoice(2026,id,v),id==='Q31'||id==='Q51'||v==='기타'||isNonAnswer2026(v)?null:v);
 assert.equal(storySignalChoice(2026,id,canary),null);
}
assert.equal(storySignalChoice(2026,'Q19','08:30'),'08:30');
assert.equal(storySignalChoice(2026,'Q19','08:30 '+canary),null);
assert.equal(storySignalChoice(2026,'Q51',canary),null);
assert.equal(storySignalChoice(2024,'Q11',canary),null);
const storyApi=fs.readFileSync('supabase/functions/class-diary-story-signals-v1/index.ts','utf8');
assert.match(storyApi,/const modeOption=storySignalChoice\(year,questionId,row\.mode_option\)/);
assert.doesNotMatch(storyApi,/modeOption=safeString\(row\.mode_option/);
// In the current source form every literal Other option belongs to a single-choice item.
// A flattened comma string is not evidence of independent selections.
const sourceCore=fs.readFileSync('scripts/beagu-2026-results-core.js','utf8');
const sourceVM=vm.createContext({});
vm.runInContext(sourceCore,sourceVM);
for(const [id,m] of Object.entries(catalog)){
 if(!m.options.includes('기타'))continue;
 assert.equal(m.kind,'choice',id);
 const fixed=m.options.find(v=>v!=='기타');
 assert.equal(sourceVM.beagu26Selections(fixed+', '+canary,m.options,false),null);
 assert.equal(sourceVM.beagu26Selections(fixed+', 기타',m.options,false),null);
 assert.ok(sourceVM.beagu26Selections(fixed,m.options,false)!==null);
}
assert.equal(sourceVM.beagu26Selections('A, '+canary+', B',['A','B'],true),null);
assert.deepEqual(Array.from(sourceVM.beagu26Selections('A, B',['A','B'],true)),[0,1]);

// School-level verified aggregate only; old label-only editions are not invented.
for(const [id,label,clock,shown,wrongHalf] of [
 ['Q19','오전','08:23','오전 8시 23분','20:23'],['Q20','오후','17:27','오후 5시 27분','05:27']
]){
 for(const [values,expected] of [[[label],label],[[clock],shown],[[wrongHalf],shown],[[shown],shown]]){
  const input=[{questionId:id,row:-1,values}];
  assert.deepEqual(filterEdited2026Results(input),[{questionId:id,row:-1,values:[expected]}]);
  assert.equal(context.window.Beagu2026ApprovedResults.summary(input)[id],expected);
 }
 for(const row of [{questionId:id,row:0,values:[label]},{questionId:id,row:-1,values:[canary]},{questionId:id,row:-1,values:[]},{questionId:id,row:-1,values:[clock,label,canary]}]){
  assert.deepEqual(filterEdited2026Results([row]),[]);
  assert.equal(context.window.Beagu2026ApprovedResults.summary([row])[id],undefined);
 }
}
console.log('PASS Q19/Q20 approved school aggregate, normalization and server/browser parity');

const nonanswers=new Set(['잘 모르겠다','판단하기 어렵다','해당하지 않거나 판단하기 어렵다','잘 모르거나 당시 참여하지 않았다','담임교사가 아니다','동료교사들의 사용 현황을 잘 모르겠다','경험이 없거나 판단하기 어렵다','대상 학생이 없다','자동차로 출근하지 않는다','미정·잘 모르겠다','해당 없음']);
let count=0;
for(const [id,m] of Object.entries(catalog)){
 if(id==='Q31'||id==='Q51'||id==='Q50')continue;
 const opts=m.kind==='grid'?m.columns:m.options;
 for(const v of opts){
  const row=m.kind==='grid'?0:-1;
  const input=[{questionId:id,row,values:[v]}];
  const omit=nonanswers.has(v)||v==='기타';
  assert.equal(isNonAnswer2026(v),nonanswers.has(v),id+' '+v);
  const expected=omit?[]:input;
  assert.deepEqual(filterEdited2026Results(input),expected,id+' '+v);
  assert.deepEqual(JSON.parse(JSON.stringify(context.window.Beagu2026ApprovedResults.filterResults(input))),expected,id+' browser '+v);
  if(nonanswers.has(v))count++;
 }
}
assert.ok(count>=40);
assert.equal(isNonAnswer2026('잘모르겠다'),true);
assert.equal(isNonAnswer2026('자동차로 출근하지 않는다.'),true);
assert.equal(isNonAnswer2026('학교에서 공식 소통수단으로 지정하여 사용하고 있다(개인별 자율성은 판단하기 어렵다)'),false);
const mixed=[{questionId:'Q27',row:0,values:['잘 모르겠다']},{questionId:'Q27',row:1,values:['없다']},{questionId:'Q26',row:-1,values:['잘 모르겠다','교과서 구입']}];
assert.deepEqual(filterEdited2026Results(mixed),[{questionId:'Q27',row:1,values:['없다']},{questionId:'Q26',row:-1,values:['교과서 구입']}]);
const admin=fs.readFileSync('admin.html','utf8');
for(const id of ['adminSchoolRanking','adminReferralFunnelRows','adminMembersRows','adminGameScores']){
 const at=admin.indexOf('id="'+id+'"');assert.ok(at>=0);
 const before=admin.slice(0,at);assert.ok(before.lastIndexOf('<details')>before.lastIndexOf('</details>'),id);
 assert.doesNotMatch(before.slice(before.lastIndexOf('<details'),before.lastIndexOf('<details')+120),/\sopen(?:\s|>)/);
}
const report=fs.readFileSync('school-report.html','utf8');
assert.match(report,/typeof data\?\.display==='string'\?data\.display:verifiedModalOption/);
assert.match(report,/Beagu2026ApprovedResults\?\.filterResults/);
console.log('PASS all 2026 questionnaire nonanswers, normal options, mixed rows, closed admin lists and common school result UI');

// Public payload and UI must be indistinguishable for equivalent single/tied modes.
const reader=context.window.Beagu2026ApprovedResults;
for(const [id,m] of Object.entries(catalog)){
 if(['Q19','Q20','Q31','Q50','Q51'].includes(id))continue;
 const row=m.kind==='grid'?0:-1, opts=(m.kind==='grid'?m.columns:m.options).filter(v=>v!=='기타'&&!isNonAnswer2026(v));
 for(let i=0;i<opts.length;i++)for(let j=i+1;j<opts.length;j++){
  const original={questionId:id,row,values:[opts[i],opts[j]],respondents:2,tie:true};
  const input=[original],out=filterEdited2026Results(input);
  assert.deepEqual(JSON.parse(JSON.stringify(reader.filterResults(input))),out,id+' parity');
  assert.deepEqual(filterEdited2026Results(out),out,id+' idempotent');
  assert.deepEqual(filterEdited2026Results([{...original,values:[opts[j],opts[i]]}]).map(x=>({...x,values:[...x.values].sort()})),out.map(x=>({...x,values:[...x.values].sort()})),id+' order');
  assert.deepEqual(Object.keys(out[0]).sort(),['questionId','row','values']);
  if(m.kind==='multi'||id==='Q45'){
   const absent={Q26:'위 업무 중 교사가 담당하는 업무가 없다',Q35:'위 항목에 해당하는 행사·활동이 없다',Q36:'위 항목에 해당하는 행사·활동이 없다',Q37:'교직원 스포츠활동을 운영하지 않는다',Q45:'이용 가능한 비품·통신시설 없음'}[id];
   assert.deepEqual(out[0].values,original.values.filter(v=>v!==absent&&v!=='하나도 없음'));
  }
  else {assert.equal(out[0].values.length,1);assert.deepEqual(out,filterEdited2026Results([{questionId:id,row,values:out[0].values,respondents:1}]));}
  assert.equal(original.values.length,2);
 }
}
const opts13=catalog.Q13.options;
assert.deepEqual(filterEdited2026Results([{questionId:'Q13',row:-1,values:[opts13[0],opts13[2]]}]),[{questionId:'Q13',row:-1,values:[opts13[1]]}]);
assert.deepEqual(filterEdited2026Results([{questionId:'Q50',row:-1,values:[catalog.Q50.options[0]]}]),[]);
assert.equal(reader.summary([{questionId:'Q50',row:-1,values:[catalog.Q50.options[0]]}]).Q50,undefined);
console.log('PASS uniform representative payload, exhaustive option pairs, browser parity, no count or tie fields, multi preserved');
