import assert from 'node:assert/strict';
import {planSurpriseResponse} from '../preview/native-survey/surprise-response-plan.mjs';
const base={"level":1,"activeRestriction":false,"poll":{"canonicalId":"demo-2026-001","status":"published","opensAt":10,"closesAt":100},"now":50,"choice":"yes","qualityDecision":"accepted","dedupeVerified":true,"identityKind":"member","verifiedOwner":true,"ownerId":"synthetic-member-0001","receiptState":"new_saved","receiptVerified":true,"acceptedAt":40,"rewardStatus":"uncredited"};
function tests(check){
 const plan=patch=>planSurpriseResponse({...base,...patch});
 for(const level of [0,1,2,3])check('all levels '+level,plan({level}).state==='accepted');
 for(const choice of ['yes','no','unknown'])check('same reward '+choice,JSON.stringify(plan({choice}).rewardCandidate)===JSON.stringify(plan({}).rewardCandidate));
 check('first event',plan({}).rewardCandidate.eventId==='surprise-survey:demo-2026-001');
 check('no code issue',plan({}).codeAction==='none');
 check('no numerical amount',!Object.hasOwn(plan({}).rewardCandidate,'points'));
 check('guest participation',plan({level:0,identityKind:'guest',verifiedOwner:false,ownerId:null}).state==='accepted_guest');
 check('guest no reward',plan({level:0,identityKind:'guest',verifiedOwner:false,ownerId:null}).rewardCandidate===null);
 check('guest provisional only',plan({level:0,identityKind:'guest',verifiedOwner:false,ownerId:null}).sample==='provisional_guest');
 check('guest cannot assert owner',plan({identityKind:'guest'}).state==='held');
 check('invalid choice',plan({choice:'other'}).state==='correction');
 check('skip is no answer',plan({choice:null}).state==='correction');
 check('missing receipt',plan({receiptVerified:false}).state==='held');
 check('ready to save not reward',plan({receiptState:'not_saved'}).answerAction==='save_once'&&plan({receiptState:'not_saved'}).rewardCandidate===null);
 check('closed no new save',plan({receiptState:'not_saved',now:100}).state==='unavailable');
 check('closed accepted receipt retry',plan({receiptState:'same_saved',now:200}).rewardCandidate.eventId===plan({}).rewardCandidate.eventId);
 check('already credited',plan({receiptState:'same_saved',rewardStatus:'credited'}).rewardCandidate===null);
 check('same event retry',JSON.stringify(plan({receiptState:'same_saved'}).rewardCandidate)===JSON.stringify(plan({}).rewardCandidate));
 check('conflicting repeat',plan({receiptState:'conflict'}).state==='correction');
 check('unknown reward state',plan({rewardStatus:'unknown'}).state==='held');
 check('future receipt',plan({acceptedAt:51}).state==='held');
 check('out of window receipt',plan({acceptedAt:100,now:100}).state==='held');
 check('draft poll',plan({poll:{...base.poll,status:'draft'}}).state==='unavailable');
 check('invalid poll id',plan({poll:{...base.poll,canonicalId:'x:y'}}).state==='unavailable');
 check('bad level',plan({level:4}).state==='unavailable');
 check('unknown restriction',plan({activeRestriction:undefined}).state==='unavailable');
 check('no dedupe',plan({dedupeVerified:false}).state==='held');
 check('shared code not owner',plan({verifiedOwner:false}).state==='held');
 for(const patch of [{activeRestriction:true},{qualityDecision:'confirmed_abuse'},{qualityDecision:'review'},{qualityDecision:'invalid'},{receiptState:'not_saved'},{receiptState:'conflict'},{receiptVerified:false},{rewardStatus:'unknown'},{verifiedOwner:false},{dedupeVerified:false}]){
  const r=plan(patch);check('no credit or code '+JSON.stringify(patch),r.rewardCandidate===null&&r.codeAction==='none');
 }
}
let n=0;tests((label,ok)=>{assert.ok(ok,label);n++;});console.log('PASS '+n+' surprise response assertions');
