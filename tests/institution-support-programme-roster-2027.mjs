// Synthetic fixtures only; no survey data.
import {auditSupportProgrammeRoster,supportProgrammeReferenceIds,appendSupportProgrammeReferences} from "../scripts/build-institution-reports.mjs";
function checks(){
 let n=0;const check=(ok,label)=>{if(!ok)throw Error("FAIL "+label);n++};
 const rule={region:"경북",office:"관할교육지원청",type:"공립",sourceRef:"FIXTURE",publishedCount:2,names:["가초등학교","나초등학교"]};
 const rows=[["AAAAAAA","가초등학교",rule.region,rule.office,rule.type],["BBBBBBB","다초등학교",rule.region,rule.office,rule.type],["CCCCCCC","나초등학교","전북","다른교육지원청","공립"],["EEEEEEE","재외학교","재외한국학교","일본",null]];
 const run=(r=rows,rr=rule)=>auditSupportProgrammeRoster({schema_version:2,source:"public.schools",count:r.length,rows:r},rr);
 const a=run();check(a.status==="reconciliation-required"&&a.officialCount===2&&a.directoryCount===2&&a.exactNameMatches===1&&a.officialOnly===1&&a.directoryOnly===1,"equal counts not identity");
 check(a.actualEligibility===null,"no eligibility inference");
 const matched=run(rows.map((r,i)=>i===1?[r[0],"나초등학교",...r.slice(2)]:r));check(matched.status==="name-match-only"&&matched.actualEligibility===null,"exact names not verified eligibility");
 check(run([...rows,rows[0]]).reason==="invalid-directory","duplicate code");
 check(run([...rows,["DDDDDDD","가초등학교",rule.region,rule.office,rule.type]]).reason==="ambiguous-name-in-jurisdiction","duplicate name");
 check(run(rows,{...rule,publishedCount:3}).reason==="unverified-roster","count discrepancy");
 check(run(rows,{...rule,names:["가초등학교","가초등학교"]}).reason==="unverified-roster","duplicate official name");
 check(run(rows.map((r,i)=>i===1?[r[0],"나초등학교",r[2],r[3],"사립"]:r)).directoryCount===1,"type boundary");
 check(run(rows.map((r,i)=>i===1?[...r.slice(0,4),null]:r)).reason==="invalid-directory","missing domestic type");
 check(JSON.stringify(run([...rows].reverse()))===JSON.stringify(a),"order invariant");
 const ul={region:"경북",office:"경상북도울진교육지원청"},gun={region:"전북",office:"전북특별자치도군산교육지원청"};
 check(supportProgrammeReferenceIds(ul).join()==="DD9"&&supportProgrammeReferenceIds(gun).join()==="DD10","scoped sources");
 check(supportProgrammeReferenceIds({...ul,region:"전북"}).length===0&&supportProgrammeReferenceIds({region:"재외한국학교",office:ul.office}).length===0,"cross-region blocked");
 const base=()=>({entries:[],sourceRefs:[],followup:{entries:[],sourceRefs:[]}});
 const p=appendSupportProgrammeReferences(base(),["DD9","DD9"],a);
 check(p.entries.length===1&&p.followup.entries.length===1&&p.sourceRefs.includes("D")&&p.sourceRefs.includes("DD9")&&p.entries[0].text.includes("확정을 보류"),"deduplicated held proposal");
 const q=appendSupportProgrammeReferences(base(),["DD10","DD9"],a);check(q.entries.length===2&&q.entries.every(e=>e.kind==="proposal")&&q.sourceRefs.includes("DD10"),"upper union");
 check(appendSupportProgrammeReferences(base(),[],a).entries.length===0,"unrelated no entry");
 for(const f of [()=>appendSupportProgrammeReferences(base(),["BAD"],a),()=>appendSupportProgrammeReferences(p,["DD9"],a)]){let failed=false;try{f()}catch{failed=true}check(failed,"fail closed");}
 return n;
}
console.log("support programme roster: "+checks()+" cases passed");
