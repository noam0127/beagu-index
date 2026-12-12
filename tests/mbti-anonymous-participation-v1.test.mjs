import {parseSubmission,submitAnonymous,redeemAnonymous,effectiveDisplayLevel,readTypeList} from '../docs/mbti-anonymous-participation-v1.candidate.mjs';
async function exercise(){
 const valid={action:"submit",schoolId:"1000000",questionVersion:"2026-q14-q17-v1.2",answers:[0,1,2,5],admissionProof:"A".repeat(64),blindedRequest:"B".repeat(64)};
 const currentSeason=2026,isolatedTransport=true;
 let assertions=0;const check=(v,l)=>{if(!v)throw Error("FAIL "+l);assertions++};
 const used=new Set();let counter=0;
 const opts={body:valid,currentSeason,isolatedTransport,verifyAdmission:async()=>({valid:true,nullifier:"a".repeat(64),season:2026}),blindSign:async()=>"C".repeat(64),commitAggregate:async x=>{
 check(Object.keys(x).sort().join(",")==="admissionNullifier,answers,questionVersion,schoolId,season","submission data minimization");if(used.has(x.admissionNullifier))return "used";used.add(x.admissionNullifier);counter++;return "accepted"}};
 check(parseSubmission(valid)?.answers.length===4,"valid");
 for(const patch of [{participantCode:"secret"},{userId:"id"},{level:2},{answers:[0,1,2]},{answers:[0,1,2,6]},{answers:[0,1,2,"5"]},{schoolId:"bad"},{questionVersion:"other"},{admissionProof:"short"}])check(parseSubmission({...valid,...patch})===null,"reject");
 check((await submitAnonymous({...opts,isolatedTransport:false})).httpStatus===503&&counter===0,"transport");
 check((await submitAnonymous({...opts,verifyAdmission:async()=>({valid:true,nullifier:"a".repeat(64),season:2025})})).httpStatus===403&&counter===0,"wrong season");
 check((await submitAnonymous({...opts,blindSign:async()=>null})).httpStatus===503&&counter===0,"sign failure");
 check((await submitAnonymous({...opts,commitAggregate:async()=>"not_open"})).body.status==="school_not_open","school gate");
 check((await submitAnonymous({...opts,commitAggregate:async()=>{throw Error("db")}})).httpStatus===503,"db failure");
 const race=await Promise.all([submitAnonymous(opts),submitAnonymous(opts)]);
 check(race.filter(r=>r.httpStatus===200).length===1&&counter===1,"atomic admission fixture");
 check(race.find(r=>r.httpStatus===409)?.body.blindSignature===undefined,"no signature for rejected");
 check(Object.keys(race.find(r=>r.httpStatus===200).body).sort().join(",")==="blindSignature,status","minimal receipt");
 const redeemUsed=new Set();let granted=0;
 const ro={body:{action:"redeem",proof:"D".repeat(64)},currentSeason,isolatedTransport,verifyUnblindedProof:async()=>({valid:true,nullifier:"b".repeat(64),season:2026}),mintCapability:async()=>({token:"E".repeat(64),digest:"c".repeat(64)}),commitRedemption:async x=>{check(Object.keys(x).sort().join(",")==="capabilityDigest,proofNullifier,scope,season","redemption fields");if(redeemUsed.has(x.proofNullifier))return "used";redeemUsed.add(x.proofNullifier);granted++;return "accepted"}};
 check((await redeemAnonymous({...ro,body:{...ro.body,schoolId:"1000000"}})).httpStatus===400,"reject school link");
 check((await redeemAnonymous({...ro,verifyUnblindedProof:async()=>({valid:false,nullifier:"b".repeat(64),season:2026})})).httpStatus===403,"bad proof");
 const rr=await Promise.all([redeemAnonymous(ro),redeemAnonymous(ro)]);check(rr.filter(r=>r.httpStatus===200).length===1&&granted===1,"redeem once fixture");
 check(rr.find(r=>r.httpStatus===409).body.capability===undefined,"no duplicate grant");
 check(rr.find(r=>r.httpStatus===200).body.scope==="mbti:explore","scope");
 for(const [b,e,v] of [[0,true,.5],[1,true,1.5],[2,true,2],[3,true,3],[0,false,0],[1,false,1],[1.5,true,null],[1,"true",1]])check(effectiveDisplayLevel(b,e)===v,"display only");
 const row={schoolId:"1000000",type:"ENFJ",current:true,listApproved:true,revoked:false,held:false,privateAnswers:[0,1,2,5]},ready={status:"ready",current:true,authorized:true,season:2026,type:"ENFJ",page:1,total:1,rows:[row]},lo={body:{action:"list",type:"ENFJ",page:1},capability:"E".repeat(64),currentSeason,isolatedTransport,readAuthorizedPage:async()=>ready};
 check((await readTypeList(lo)).httpStatus===200,"list allowed");
 check(JSON.stringify((await readTypeList(lo)).body.rows)==='[{"schoolId":"1000000","type":"ENFJ"}]',"list minimization");
 check((await readTypeList({...lo,capability:""})).httpStatus===403,"no capability");
 check((await readTypeList({...lo,body:{...lo.body,level:2}})).httpStatus===400,"no base override");
 for(const p of [{revoked:true},{held:true},{current:false},{listApproved:false},{type:"INTJ"}])check((await readTypeList({...lo,readAuthorizedPage:async()=>({...ready,rows:[{...row,...p}]})})).httpStatus===503,"list gate");
 check((await readTypeList({...lo,readAuthorizedPage:async()=>({...ready,authorized:false})})).httpStatus===503,"auth unavailable");
 check((await readTypeList({...lo,readAuthorizedPage:async()=>({status:"denied"})})).httpStatus===403,"revoked capability");
 check((await readTypeList({...lo,readAuthorizedPage:async()=>({...ready,total:2})})).httpStatus===503,"incomplete page");
 check((await readTypeList({...lo,readAuthorizedPage:async()=>({...ready,total:2,rows:[row,row]})})).httpStatus===503,"duplicate");
 return {assertions,counter,granted}
}
console.log('DEV-0723 R3 mock adapters PASS',await exercise());
