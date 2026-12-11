// Development-only, not wired to report generation. No network or private inputs.
export function reconcileLinkedObservation(catalog,a,b,review){
 const hold=reason=>({status:"withheld",reason,independentEvidenceCount:0,observationCount:0,value:null});
 const str=x=>typeof x==="string"&&x.trim().length>0;
 const field=catalog?.fields?.find(f=>f.id===a?.fieldId);
 if(!field||!field.unit||!review||review.approval!=="public-approved"||review.withdrawn!==false||review.publicationSafe!==true||review.independentReview!==true||review.sameDefinitionVerified!==true||review.sameSchoolScopeVerified!==true||review.revisionsAligned!==true||!str(review.sourceRef)||!str(review.version))return hold("review-or-mapping-unverified");
 const valid=x=>x&&x.approval==="public-approved"&&x.withdrawn===false&&x.publicationSafe===true&&x.privacyReviewed===true&&x.year===2026&&x.round==="H1"&&x.scope==="domestic-elementary"&&/^[A-Z0-9]{7}$/.test(x.schoolCode??"")&&x.fieldId===field.id&&x.officialCode===field.code&&x.unit===field.unit&&["education-statistics","school-disclosure"].includes(x.sourceFamily)&&x.valueStatus==="observed"&&typeof x.value==="number"&&Number.isFinite(x.value)&&x.value>=0&&(field.unit==="시수"||Number.isSafeInteger(x.value))&&["definitionId","referenceDate","coverageId","sourceRef","sourceVersion","lineageId"].every(k=>str(x[k]))&&/^\d{4}-\d{2}-\d{2}$/.test(x.referenceDate)&&!Number.isNaN(Date.parse(x.referenceDate))&&new Date(x.referenceDate).toISOString().slice(0,10)===x.referenceDate&&x.referenceDate.startsWith("2026-");
 if(!valid(a)||!valid(b))return hold("missing-excluded-unapproved-or-invalid");
 if(a.sourceFamily===b.sourceFamily)return hold("same-source-family");
 if(["schoolCode","fieldId","officialCode","unit","definitionId","referenceDate","coverageId","lineageId"].some(k=>a[k]!==b[k]))return hold("identity-scope-or-lineage-mismatch");
 if(review.schoolCode!==a.schoolCode||review.fieldId!==a.fieldId||review.lineageId!==a.lineageId||review.definitionId!==a.definitionId||review.coverageId!==a.coverageId||review.referenceDate!==a.referenceDate||review.sourceVersions?.[a.sourceFamily]!==a.sourceVersion||review.sourceVersions?.[b.sourceFamily]!==b.sourceVersion)return hold("review-not-bound-to-observations");
 if(a.value!==b.value)return hold("linked-source-disagreement-check-correction");
 return {status:"linked-consistency-only",reason:null,independentEvidenceCount:1,observationCount:1,value:a.value,unit:a.unit,sourceRefs:[a.sourceRef,b.sourceRef,review.sourceRef],sourceVersions:[a.sourceVersion,b.sourceVersion,review.version],note:"일치 확인은 독립 재현이나 학교문화 측정이 아님"};
}
