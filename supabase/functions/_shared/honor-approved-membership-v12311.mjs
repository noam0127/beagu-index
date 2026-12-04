// Policy approved by operator: only current approved, visible edited-edition membership earns a 2026 participation medal.
// Called exclusively after server-side session verification and existing read-shield checks.
// This is a request-scoped projection, NOT a certified full-population edition or a response count.
const idOK=id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id);
const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
export function approvedHonorMembership({verifiedLevel,viewLevel,identityVerified,ids,edited}={}){
 if(verifiedLevel!==2||viewLevel!==2||identityVerified!==true||!Array.isArray(ids)||ids.length<1||ids.length>20||ids.some(id=>!idOK(id))||new Set(ids).size!==ids.length)return null;
 if(!object(edited)||edited.active!==true||!object(edited.schools))return null;
 const keys=Object.keys(edited.schools);
 if(keys.some(id=>!ids.includes(id)||!object(edited.schools[id])))return null;
 return {scope:"approved_registered_edition_membership_v1",basis:"current_approved_visible_edition",level:2,year:2026,status:"complete_batch",schools:ids.map(schoolId=>({schoolId,participated:Object.prototype.hasOwnProperty.call(edited.schools,schoolId)}))};
}
