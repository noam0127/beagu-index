// DEV-0766: isolated server-side policy candidate; not wired into production.
export function evaluateCodeGuard(s) {
  // This is a restriction overlay, never an entitlement grant.
  // All fields must come from server-verified state, not a browser request.
  const all=["new_device_login","existing_session","protected_read","personal_mutation","point_mutation","code_mutation"];
  const personal=["personal_mutation","point_mutation","code_mutation"];
  const decision=(state,reason,denied,requiresProof=false)=>({state,reason,denied:[...new Set(denied)],requiresProof});
  if(!s||typeof s!=="object"||!["observe","enforce"].includes(s.mode)||!["personal_earned","personal_issued","shared","unknown"].includes(s.kind)||!["active","revoked","manual_hold"].includes(s.credentialState)) return decision("unavailable","AUTHORITY_INVALID",all);
  // Confirmed revoked credential wins even if telemetry is missing.
  if(s.credentialState==="revoked")return decision("revoked","CREDENTIAL_REVOKED",all);
  if(s.credentialState==="manual_hold")return decision("manual_hold","ADMIN_REVIEW_HOLD",all);
  if(s.confirmedLeak===true)return decision("revoked","VERIFIED_LEAK",all);
  if(s.confirmedLeak!==false)return decision("unavailable","AUTHORITY_INVALID",all);
  if(s.kind==="unknown")return decision("unavailable","CODE_KIND_UNKNOWN",all);
  // Explicitly known shared or unearned credentials may never acquire individual assets via this guard.
  // Existing reading entitlements are still decided by the existing server authorization.
  if(s.kind!=="personal_earned")return decision("normal","NON_EARNED_CREDENTIAL",personal);
  if(!["trusted","candidate"].includes(s.device)||typeof s.freshIndependentProof!=="boolean"||typeof s.overlapRisk!=="boolean"||
    ![s.registered,s.new24h,s.new7d].every(n=>Number.isSafeInteger(n)&&n>=0)||s.new24h>s.new7d)
      return decision("unavailable","TELEMETRY_INVALID",all);
  const review=s.new7d>=10;
  const limited=s.new24h>=6;
  const monitor=s.registered>=4||s.overlapRisk;
  if(review||limited){
    const state=review?"review":"limited",reason=review?"NEW_DEVICE_7D":"NEW_DEVICE_24H";
    if(s.mode==="observe")return decision(state,reason,[]);
    // Counts include unique candidate admission attempts, not merely successful logins.
    // A leaked code must not let attackers evict already trusted devices.
    const denied=["new_device_login"];
    if(s.device==="candidate")denied.push("existing_session","protected_read",...personal);
    else if(!s.freshIndependentProof)denied.push(...personal);
    return decision(state,reason,denied,true);
  }
  if(monitor)return decision("monitor",s.overlapRisk?"OVERLAP_RISK":"REGISTERED_DEVICE_COUNT",[]);
  return decision("normal","NO_RISK_SIGNAL",[]);
}

export function evaluateRotation(s) {
  // The caller must verify ownership independently, consume proof atomically,
  // create the replacement credential, revoke old sessions, and preserve visitor ID.
  // A positive result is eligibility only; never a successful rotation.
  if(!s||typeof s!=="object"||s.kind!=="personal_earned"||s.sameVisitor!==true||s.proofConsumed!==false||
     s.proofExpired!==false||!["trusted_device_secret","one_time_recovery"].includes(s.proofType)||
     s.proofVerified!==true||s.reviewHold!==false)return {eligible:false,reason:"INDEPENDENT_PROOF_REQUIRED"};
  return {eligible:true,reason:"ROTATION_ELIGIBLE"};
}
