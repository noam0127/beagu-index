import {createSubmissionAdapter,createRedemptionAdapter} from '../docs/mbti-isolated-db-adapters-v1.candidate.mjs';
async function exercise(createSubmissionAdapter,createRedemptionAdapter){
 let assertions=0;const check=(x,l)=>{if(!x)throw Error('FAIL '+l);assertions++};
 const callsA=[],callsB=[];let statusA='accepted',statusB='accepted';
 const a=createSubmissionAdapter(async(sql,args)=>{callsA.push({sql,args});return {rows:[{result:statusA}]}});
 const b=createRedemptionAdapter(async(sql,args)=>{callsB.push({sql,args});return {rows:[{result:statusB}]}});
 const input={schoolId:'1000000',questionVersion:'2026-q14-q17-v1.2',answers:[0,2,4,5],season:2026,admissionNullifier:'a'.repeat(64)};
 check(await a(input)==='accepted','accepted');
 check(callsA[0].args.length===5&&callsA[0].args[1]==='1000000'&&callsA[0].sql.includes('$4::smallint[]'),'bound args');
 for(const patch of [{participantCode:'x'},{proofNullifier:'b'.repeat(64)},{capabilityDigest:'c'.repeat(64)},{season:2025},{answers:[0,1,2,6]},{answers:[0,1,2,'3']},{schoolId:"a'--"},{admissionNullifier:'short'}])check(await a({...input,...patch})==='unavailable','reject input');
 check(callsA.length===1,'no db on invalid');
 statusA='used';check(await a(input)==='used','used');statusA='not_open';check(await a(input)==='not_open','not open');statusA='fake';check(await a(input)==='unavailable','unknown result');
 const data={season:2026,proofNullifier:'b'.repeat(64),capabilityDigest:'c'.repeat(64),scope:'mbti:explore'};
 check(await b.commitRedemption(data)==='accepted','redeem');
 check(callsB[0].args.length===4&&callsB[0].args[1]===data.proofNullifier&&!JSON.stringify(callsB).includes(input.schoolId),'distinct args');
 for(const patch of [{schoolId:input.schoolId},{answers:input.answers},{participantCode:'secret'},{scope:'lv2'},{capabilityDigest:data.proofNullifier},{season:2025}])check(await b.commitRedemption({...data,...patch})==='unavailable','reject redemption');
 check(callsB.length===1,'no invalid redeem query');
 statusB='used';check(await b.commitRedemption(data)==='used','replay');
 const cap={season:2026,capabilityDigest:data.capabilityDigest,scope:'mbti:explore'};
 statusB=true;check(await b.checkCapability(cap)===true,'allow');statusB=false;check(await b.checkCapability(cap)===false,'deny');
 statusB='true';check(await b.checkCapability(cap)===false,'strict boolean');
 check(await b.checkCapability({...cap,scope:'lv2'})===false,'scope deny');
 const broken=createRedemptionAdapter(async()=>{throw Error('db')});check(await broken.commitRedemption(data)==='unavailable'&&await broken.checkCapability(cap)===false,'db fail closed');
 const malformed=createSubmissionAdapter(async()=>({rows:[{result:'accepted',extra:'x'}]}));check(await malformed(input)==='unavailable','extra data deny');
 const duplicate=createSubmissionAdapter(async()=>({rows:[{result:'accepted'},{result:'accepted'}]}));check(await duplicate(input)==='unavailable','duplicate row');
 return assertions;
}
console.log('DEV-0723 R4 adapter assertions PASS',await exercise(createSubmissionAdapter,createRedemptionAdapter));
