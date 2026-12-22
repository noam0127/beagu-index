// Lv3 v2.xx → v3.xx selection contract. Pure validation; never grants authentication.
// Only a server-loaded, authoritative classification catalog is accepted by callers.
export const FIELDS=Object.freeze(["region","support_office","school_size","school_mbti","school_type64","beagu_grade"]);
export const SCHEMA_VERSION=1;
export function validateLv3Profile(input,catalog,consentVersion){
 const fail=code=>({ok:false,error:code});
 const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
 const exact=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(x,k));
 const version=x=>typeof x==="string"&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/.test(x);
 const label=x=>typeof x==="string"&&x.length>0&&x.length<=80&&x.trim()===x&&!/[\u0000-\u001f\u007f]/.test(x);
 if(!obj(catalog)||!version(catalog.version)||!version(consentVersion)||!obj(catalog.values)||!obj(catalog.officesByRegion))return fail("CATALOG_UNAVAILABLE");
 if(!exact(input,["schema_version","catalog_version","consent_version","consent","selection_method","profile"]))return fail("INVALID_REQUEST");
 if(input.schema_version!==SCHEMA_VERSION||input.catalog_version!==catalog.version)return fail("CATALOG_CHANGED");
 if(input.consent!==true||input.consent_version!==consentVersion)return fail("CONSENT_REQUIRED");
 if(!["confirmed_prediction","manual"].includes(input.selection_method))return fail("INVALID_SELECTION_METHOD");
 if(!exact(input.profile,FIELDS))return fail("INVALID_FIELDS");
 const clean={};
 for(const field of FIELDS){
  const value=input.profile[field];
  if(value===null){clean[field]=null;continue;}
  if(!label(value))return fail("INVALID_VALUE");
  if(field==="support_office"){
   if(!label(input.profile.region)||!Object.prototype.hasOwnProperty.call(catalog.officesByRegion,input.profile.region))return fail("REGION_OFFICE_MISMATCH");
   const offices=catalog.officesByRegion[input.profile.region];
   if(!Array.isArray(offices)||!offices.includes(value))return fail("REGION_OFFICE_MISMATCH");
  }else{
   if(!Object.prototype.hasOwnProperty.call(catalog.values,field)||!Array.isArray(catalog.values[field])||!catalog.values[field].includes(value))return fail("UNSUPPORTED_VALUE");
  }
  clean[field]=value;
 }
 if(FIELDS.every(k=>clean[k]===null))return fail("PROFILE_EMPTY");
 // This result validates selections only. Authorization, subject, visit count,
 // prediction provenance and timestamps must be established on the server.
 return {ok:true,profile:clean,schema_version:SCHEMA_VERSION,catalog_version:catalog.version,consent_version:consentVersion,selection_method:input.selection_method};
}
