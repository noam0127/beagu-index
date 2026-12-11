import assert from 'node:assert/strict';
import {planSurveyCredit} from '../preview/native-survey/survey-credit-plan.mjs';
const base={"activeRestriction":false,"qualityDecision":"accepted","saved":true,"sourceRulesVerified":true,"requiredComplete":true,"year":2026,"eligibleQuestionIds":["Q01","Q02","Q03"],"validQuestionIds":["Q01","Q02","Q02"],"priorCreditedQuestionIds":[],"verifiedOwner":true,"ownerId":"synthetic-owner-00001","hasExistingCode":false};
function tests(check){
 const result=planSurveyCredit(base);
 check('accepted new code via existing issuer',result.state==='accepted'&&result.codeAction==='request_existing_issuer');
 check('one event per distinct question',result.rewardCandidates.length===2);
 check('stable event keys',result.rewardCandidates.map(x=>x.eventId).join(',')==='annual-survey:2026:Q01,annual-survey:2026:Q02');
 check('optional answer adds one event',planSurveyCredit({...base,hasExistingCode:true,validQuestionIds:['Q01','Q02','Q03'],priorCreditedQuestionIds:['Q01','Q02']}).rewardCandidates.map(x=>x.questionId).join()==='Q03');
 check('repeat yields zero',planSurveyCredit({...base,hasExistingCode:true,priorCreditedQuestionIds:['Q01','Q02']}).rewardCandidates.length===0);
 check('reuse code no new code',planSurveyCredit({...base,hasExistingCode:true}).codeAction==='reuse');
 check('missing required no first code',planSurveyCredit({...base,requiredComplete:false}).state==='incomplete');
 check('existing code does not bypass required core',planSurveyCredit({...base,requiredComplete:false,hasExistingCode:true}).rewardCandidates.length===0&&planSurveyCredit({...base,requiredComplete:false,hasExistingCode:true}).state==='incomplete');
 check('unverified rules hold',planSurveyCredit({...base,sourceRulesVerified:false}).state==='held');
 check('unsaved hold',planSurveyCredit({...base,saved:false}).state==='held');
 check('suspected response hold',planSurveyCredit({...base,qualityDecision:'review'}).state==='held');
 check('invalid correct',planSurveyCredit({...base,qualityDecision:'invalid'}).state==='correction');
 check('confirmed abuse restrict',planSurveyCredit({...base,qualityDecision:'confirmed_abuse'}).state==='restricted');
 check('active restriction overrides acceptance',planSurveyCredit({...base,activeRestriction:true}).state==='restricted');
 check('unknown restriction not accepted',planSurveyCredit({...base,activeRestriction:undefined}).state==='unavailable');
 check('unverified owner held',planSurveyCredit({...base,verifiedOwner:false}).state==='held');
 check('shared code never owner',planSurveyCredit({...base,verifiedOwner:false,hasExistingCode:true}).codeAction==='none');
 check('unknown eligibility no invented reward',planSurveyCredit({...base,eligibleQuestionIds:['Q01']}).rewardCandidates.length===1);
 check('invalid id held',planSurveyCredit({...base,validQuestionIds:['Q999']}).state==='held');
 check('no numeric points issued',!Object.hasOwn(result.rewardCandidates[0],'points'));
 for(const x of [{activeRestriction:true},{qualityDecision:'review'},{qualityDecision:'confirmed_abuse'},{qualityDecision:'invalid'},{saved:false},{sourceRulesVerified:false},{requiredComplete:false},{verifiedOwner:false},{hasExistingCode:undefined},{qualityDecision:undefined}]){
  const r=planSurveyCredit({...base,...x});check('blocked both '+JSON.stringify(x),r.codeAction==='none'&&r.rewardCandidates.length===0);
 }
}
let n=0;tests((label,ok)=>{assert.ok(ok,label);n++;});console.log('PASS '+n+' annual survey eligibility assertions');
