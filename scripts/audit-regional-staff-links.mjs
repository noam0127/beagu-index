// Development-only. Input normalized public aggregates and reviewed identity crosswalk; no network.
export function reconcileStaffRows(roster,bridges,rows){
 const hold=reason=>({status:"withheld",reason,value:null,independentSources:null});
 const nonblank=x=>typeof x==="string"&&x.trim().length>0;
 const date=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
 const approved=x=>x?.publicApproved===true&&x.withdrawn===false&&x.independentReview===true;
 if(!Array.isArray(roster)||!Array.isArray(bridges)||!Array.isArray(rows)||!rows.length)return hold("missing-input");
 const directory=new Map();for(const r of roster){if(!Array.isArray(r)||!nonblank(r[0])||directory.has(r[0]))return hold("roster-duplicate");directory.set(r[0],r);}
 const official=new Map(),local=new Set();
 for(const x of bridges){const s=directory.get(x?.schoolCode);if(!s||s[2]==="재외한국학교"||x.region!==s[2]||!/^S\d{9}$/.test(x.officialCode??"")||!approved(x)||x.identityVerified!==true||!nonblank(x.sourceRef)||!nonblank(x.sourceVersion)||!date(x.validFrom)||!date(x.validTo)||x.validFrom>x.validTo||official.has(x.officialCode)||local.has(x.schoolCode))return hold("unverified-or-ambiguous-code-bridge");official.set(x.officialCode,x);local.add(x.schoolCode);}
 let key=null;const providers=new Set();let value=null;const provenance=[];
 for(const x of rows){
  const m=official.get(x?.officialCode);
  if(!m||x.region!==m.region||x.level!=="elementary"||!["6-가","15-바"].includes(x.indicator)||x.excluded!==false||!approved(x)||x.latestEditionVerified!==true||x.definitionVerified!==true||x.scopeVerified!==true||x.publicationSafe!==true||x.origin!=="schoolinfo"||!nonblank(x.sourceRef)||!nonblank(x.sourceVersion)||!nonblank(x.originEdition)||!nonblank(x.definitionId)||!nonblank(x.denominatorDefinition)||x.cellScopeVerified!==true||!nonblank(x.cellDefinitionRef)||!["total","category"].includes(x.cellKind)||!nonblank(x.cellId)||(x.cellKind==="total"&&x.cellId!=="all")||(x.cellKind==="category"&&x.cellId==="all")||x.unit!=="명"||!date(x.referenceDate)||!Number.isSafeInteger(x.year)||!x.referenceDate.startsWith(String(x.year)+"-")||x.referenceDate<m.validFrom||x.referenceDate>m.validTo||!Number.isSafeInteger(x.value)||x.value<0)return hold("ineligible-observation");
  const k=JSON.stringify([m.schoolCode,x.indicator,x.year,x.referenceDate,x.originEdition,x.definitionId,x.denominatorDefinition,x.cellKind,x.cellId,x.cellDefinitionRef,x.unit]);
  if(key!==null&&k!==key)return hold("different-definition-scope-or-edition");key=k;
  if(value!==null&&value!==x.value)return hold("conflicting-republications");value=x.value;
  const id=JSON.stringify([x.sourceRef,x.sourceVersion]);if(providers.has(id))return hold("duplicate-republication");providers.add(id);
  provenance.push({sourceRef:x.sourceRef,sourceVersion:x.sourceVersion,originEdition:x.originEdition,bridgeSourceRef:m.sourceRef,bridgeSourceVersion:m.sourceVersion});
 }
 return {status:"descriptive-candidate",reason:null,schoolCode:JSON.parse(key)[0],indicator:JSON.parse(key)[1],year:JSON.parse(key)[2],referenceDate:JSON.parse(key)[3],originEdition:JSON.parse(key)[4],definitionId:JSON.parse(key)[5],denominatorDefinition:JSON.parse(key)[6],cellKind:JSON.parse(key)[7],cellId:JSON.parse(key)[8],cellDefinitionRef:JSON.parse(key)[9],unit:JSON.parse(key)[10],value,independentSources:1,provenance,causalEffect:null};
}
