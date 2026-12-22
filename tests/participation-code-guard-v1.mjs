import { evaluateCodeGuard, evaluateRotation } from '../supabase/functions/_shared/participation-code-guard-v1.mjs';

function runGuardTests(evaluate,rotate) {
 const baseline={mode:"enforce",kind:"personal_earned",credentialState:"active",confirmedLeak:false,device:"trusted",freshIndependentProof:false,overlapRisk:false,registered:3,new24h:1,new7d:3};
 const checks=[];
 function check(name,pass){checks.push({name,pass:pass===true});}
 function e(p){return evaluate({...baseline,...p});}
 function blocked(r,k){return r.denied.includes(k);}
 check("normal 3 devices",e({}).state==="normal"&&e({}).denied.length===0);
 check("4 devices monitor only",e({registered:4}).state==="monitor"&&e({registered:4}).denied.length===0);
 check("5 devices monitor only",e({registered:5}).denied.length===0);
 check("many registered without burst monitor only",e({registered:20}).state==="monitor"&&e({registered:20}).denied.length===0);
 check("overlap alone does not restrict",e({overlapRisk:true}).state==="monitor"&&e({overlapRisk:true}).denied.length===0);
 check("5 in 24h below limit",!blocked(e({new24h:5,new7d:5}),"new_device_login"));
 check("6 in 24h limit",e({new24h:6,new7d:6}).state==="limited"&&blocked(e({new24h:6,new7d:6}),"new_device_login"));
 check("9 in 7d below review",e({new7d:9}).state==="normal");
 check("10 in 7d review",e({new7d:10}).state==="review"&&blocked(e({new7d:10}),"new_device_login"));
 check("review takes precedence over limit",e({new24h:6,new7d:10}).state==="review");
 check("trusted existing read survives attempt flood",!blocked(e({new24h:80,new7d:100}),"protected_read")&&!blocked(e({new24h:80,new7d:100}),"existing_session"));
 check("trusted risky mutation requires proof",blocked(e({new24h:6,new7d:6}),"point_mutation")&&e({new24h:6,new7d:6}).requiresProof);
 check("trusted fresh independent proof permits existing mutation",!blocked(e({new24h:6,new7d:6,freshIndependentProof:true}),"point_mutation"));
 check("proof does not bypass new admission restriction",blocked(e({new24h:6,new7d:6,freshIndependentProof:true}),"new_device_login"));
 check("candidate cannot bypass using proof flag",blocked(e({device:"candidate",freshIndependentProof:true,new24h:6,new7d:6}),"protected_read"));
 check("observe limit not enforced",e({mode:"observe",new24h:6,new7d:6}).denied.length===0);
 check("observe review not enforced",e({mode:"observe",new7d:10}).denied.length===0);
 check("confirmed leak blocks even observe",e({mode:"observe",confirmedLeak:true}).denied.length===6);
 check("revoked beats absent telemetry",e({credentialState:"revoked",new24h:undefined}).state==="revoked");
 check("manual hold beats proof",e({credentialState:"manual_hold",freshIndependentProof:true}).denied.length===6);
 check("shared cannot use personal assets",blocked(e({kind:"shared"}),"point_mutation")&&!blocked(e({kind:"shared"}),"protected_read"));
 check("issued cannot use earned assets",blocked(e({kind:"personal_issued"}),"personal_mutation"));
 check("shared revoked is blocked",e({kind:"shared",credentialState:"revoked"}).denied.length===6);
 check("unknown code kind unavailable",e({kind:"unknown"}).state==="unavailable");
 check("invalid counters unavailable",e({new24h:-1}).state==="unavailable");
 check("fractional counters unavailable",e({new24h:1.2}).state==="unavailable");
 check("inconsistent windows unavailable",e({new24h:4,new7d:3}).state==="unavailable");
 check("string count unavailable",e({registered:"3"}).state==="unavailable");
 check("NaN unavailable",e({new7d:NaN}).state==="unavailable");
 check("missing independent proof flag unavailable",e({freshIndependentProof:undefined}).state==="unavailable");
 check("untrusted device classification unavailable",e({device:"arbitrary"}).state==="unavailable");
 check("unknown enforcement mode unavailable",e({mode:"off"}).state==="unavailable");
 check("missing leak authority unavailable",e({confirmedLeak:undefined}).state==="unavailable");
 check("null snapshot unavailable",evaluate(null).state==="unavailable");
 check("unavailable never mislabeled leak",e({new7d:undefined}).state!=="revoked");
 check("public read never restricted by overlay",!e({confirmedLeak:true}).denied.includes("public_read"));
 const proof={kind:"personal_earned",sameVisitor:true,proofConsumed:false,proofExpired:false,proofType:"trusted_device_secret",proofVerified:true,reviewHold:false};
 const r=p=>rotate({...proof,...p});
 check("trusted independent proof eligible",r({}).eligible);
 check("one-time recovery eligible",r({proofType:"one_time_recovery"}).eligible);
 check("leaked code alone rejected",!r({proofType:"participation_code"}).eligible);
 check("other visitor rejected",!r({sameVisitor:false}).eligible);
 check("replayed proof rejected",!r({proofConsumed:true}).eligible);
 check("expired proof rejected",!r({proofExpired:true}).eligible);
 check("unverified proof rejected",!r({proofVerified:false}).eligible);
 check("shared rotation rejected",!r({kind:"shared"}).eligible);
 check("review hold rejected",!r({reviewHold:true}).eligible);
 check("missing proof rejected",!rotate(null).eligible);
 return checks;
}

const results=runGuardTests(evaluateCodeGuard,evaluateRotation);
for (const r of results) console.log(`${r.pass?'PASS':'FAIL'} ${r.name}`);
if(results.some(r=>!r.pass)) throw new Error('Participation code guard policy failed');
console.log(`${results.length}/${results.length} PASS`);
