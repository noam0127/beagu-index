import {newEvidence,summarizeTypeEvidence,assertEvidenceHeader} from "../lib/school-worldcup-type-evidence-v1.mjs";
let n=0;const eq=(a,b,l)=>{if(JSON.stringify(a)!==JSON.stringify(b))throw Error("ASSERT "+l+" "+JSON.stringify(a)+" != "+JSON.stringify(b));n++};
const fail=(f,msg)=>{let x=false;try{f()}catch(e){x=e.message===msg}eq(x,true,msg)};
function school({mention=false,clean=false,selected=0,not=0,comment=true,improve=false,code="studyroom_massage_chair"}={}){
 const e=newEvidence();e.comments.additional=comment?1:0;
 if(mention)e.mentions.additional.add(code);if(clean)e.unflagged.add(code);
 if(improve){e.comments.improvement++;e.mentions.improvement.add(code)}
 if(e.objective[code]){e.objective[code].selected=selected;e.objective[code].not_selected=not}
 return {evidence:e};
}
const a=[school({mention:true,clean:true,selected:2}),school({mention:true,clean:true,selected:1}),school(),school(),school({improve:true})];
const b=[school({mention:true,clean:true,selected:2,code:"individual_dual_monitor"}),school({mention:true,clean:true,selected:2,code:"individual_dual_monitor"}),school(),school(),school()];
const r=summarizeTypeEvidence([a,b]);
eq(r.groups,2,"groups");eq(r.schools,10,"schools");eq(r.groupsWithFiveCommentSchools,2,"comment denominator");eq(r.lexicalCodesObserved,2,"distinct codes");eq(r.groupsWithAnyRepeatedUnflaggedCandidate,2,"repeated");eq(r.groupsWithAnyOneRowCrosscheck,2,"crosscheck");eq(r.groupsWithAnyTwoRowCrosscheck,1,"two rows");eq(r.groupsWithAnyNonInputCrosscheck,1,"separate model-input crosscheck");eq(r.improvementCodes,1,"improvement separate");eq(r.approvedTradeoffs,null,"not approved");
const mixed=[school({mention:true,clean:true,selected:3,not:1}),...a.slice(1)];eq(summarizeTypeEvidence([mixed]).groupsWithAnyOneRowCrosscheck,0,"mixed held");
eq(summarizeTypeEvidence([a.slice(0,4)]).groupsWithAnyRepeatedUnflaggedCandidate,0,"small comment denominator");
const caution=[school({mention:true,selected:3}),...a.slice(1)];eq(summarizeTypeEvidence([caution]).groupsWithAnyRepeatedUnflaggedCandidate,0,"caution not unflagged");
const separated=[a.slice(0,1).concat([school(),school(),school(),school()]),a.slice(1,2).concat([school(),school(),school(),school()])];eq(summarizeTypeEvidence(separated).groupsWithAnyRepeatedUnflaggedCandidate,0,"no cross-group pooling");
eq(r.independentContextReview,false,"no context approval");eq(r.approvedMembership,null,"no membership");eq(r.lexicalVocabulary,93,"full vocabulary");eq(r.directVocabulary,9,"direct");fail(()=>summarizeTypeEvidence([]),"INVALID_EVIDENCE_GROUPS");fail(()=>assertEvidenceHeader([]),"UNVERIFIED_EVIDENCE_HEADER");
console.log("School World Cup type evidence: "+n+" assertions passed");
