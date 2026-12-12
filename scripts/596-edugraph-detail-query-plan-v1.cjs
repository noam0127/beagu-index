"use strict";
// DEV-0596: logical consumer plan, not a new EduGraph data store or published API.
function planPeopleQueries(input) {
  // Consumer-side logical query plan only. EduGraph owns resolution and verification.
  const matrix={
    nation:[["president","nation"],["education_minister","nation"],["national_education_member","nation"],["assembly_education_member","nation"]],
    province:[["province_head","province"],["superintendent","province"],["province_education_committee_member","province"]],
    education_office:[["district_head","municipality"],["education_office_head","education_office"],["superintendent","province"],["district_education_committee_member","municipality"]],
    school:[["national_member","assembly_constituency"],["education_office_head","education_office"]]
  };
  const exact=(o,keys)=>o!==null&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
  const id=s=>typeof s==="string"&&/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(s);
  const date=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
  const error=()=>{throw Error("INVALID_EDUGRAPH_CONSUMER_CONTEXT");};
  if(!exact(input,["unit","entityId","asOf","bindings"])||!Object.hasOwn(matrix,input.unit)||!id(input.entityId)||!date(input.asOf)||!Array.isArray(input.bindings))error();
  const wanted=matrix[input.unit],kinds=new Set(wanted.map(x=>x[1])),bindings=new Map();
  for(const b of input.bindings){
    if(!exact(b,["kind","entityId","asOf","status","ids"])||!kinds.has(b.kind)||bindings.has(b.kind)||b.entityId!==input.entityId||b.asOf!==input.asOf||!["VERIFIED_COMPLETE","UNCONFIRMED","NOT_APPLICABLE"].includes(b.status)||!Array.isArray(b.ids)||b.ids.some(x=>!id(x))||new Set(b.ids).size!==b.ids.length)error();
    // Empty verified results are not proof of no jurisdiction. Provider must say not applicable.
    if(b.status==="VERIFIED_COMPLETE"?(b.ids.length===0||b.kind!=="municipality"&&b.ids.length!==1):b.ids.length!==0)error();
    bindings.set(b.kind,b);
  }
  const groups=wanted.map(([role,kind])=>{
    const b=bindings.get(kind);
    return {role,kind,status:b?.status??"UNCONFIRMED",queries:b?.status==="VERIFIED_COMPLETE"?[...b.ids].sort().map(jurisdictionId=>({role,jurisdictionId,asOf:input.asOf,verification:"OFFICIAL_ONLY",...(role==="national_member"?{representation:"DISTRICT_ONLY"}:{})})):[]};
  });
  return {contract:"DEV-0596_EDUGRAPH_LOGICAL_QUERY_PLAN_V1",unit:input.unit,entityId:input.entityId,asOf:input.asOf,groups,scopeResolutionComplete:groups.every(g=>g.status!=="UNCONFIRMED"),publishable:false};
}
module.exports={planPeopleQueries};
