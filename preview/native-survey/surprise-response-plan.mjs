/* DEV-0747: non-operational server-side contract candidate; canonical poll ID shared with #751 and #762. Never trust client assertion of any identity, receipt, quality or restriction state. No persistence or ledger side effects. */
export function planSurpriseResponse(ctx){
 // Server-owned identity, quality, clock, poll registry, restriction and receipt state.
 const stop=(state,reason)=>({state,reason,answerAction:'none',sample:null,codeAction:'none',rewardCandidate:null});
 if(!ctx||typeof ctx!=='object'||![0,1,2,3].includes(ctx.level))return stop('unavailable','invalid_context');
 if(ctx.activeRestriction===true)return stop('restricted','active_restriction');
 if(ctx.activeRestriction!==false)return stop('unavailable','restriction_unknown');
 const p=ctx.poll;
 if(!p||typeof p.canonicalId!=='string'||!/^[-A-Za-z0-9_]{1,80}$/.test(p.canonicalId)||p.status!=='published'||!Number.isSafeInteger(p.opensAt)||!Number.isSafeInteger(p.closesAt)||p.opensAt>=p.closesAt||!Number.isSafeInteger(ctx.now))return stop('unavailable','poll_unverified');
 if(!['yes','no','unknown'].includes(ctx.choice))return stop('correction','invalid_choice');
 if(ctx.qualityDecision==='confirmed_abuse')return stop('restricted','confirmed_abuse');
 if(ctx.qualityDecision==='invalid')return stop('correction','invalid_response');
 if(ctx.qualityDecision!=='accepted')return stop('held','quality_unverified');
 if(ctx.dedupeVerified!==true)return stop('held','dedupe_unverified');
 if(ctx.identityKind!=='member'&&ctx.identityKind!=='guest')return stop('held','identity_unverified');
 if(ctx.identityKind==='member'&&(ctx.verifiedOwner!==true||typeof ctx.ownerId!=='string'||!/^[-A-Za-z0-9_]{16,128}$/.test(ctx.ownerId)))return stop('held','owner_unverified');
 if(ctx.identityKind==='guest'&&(ctx.verifiedOwner===true||ctx.ownerId!=null))return stop('held','inconsistent_identity');
 const sample=ctx.identityKind==='member'?'verified_member':'provisional_guest';
 if(ctx.receiptState==='conflict')return stop('correction','already_answered');
 if(ctx.receiptState==='not_saved'){
  if(ctx.now<p.opensAt||ctx.now>=p.closesAt)return stop('unavailable','poll_closed');
  return {state:'ready_to_save',reason:null,answerAction:'save_once',sample,codeAction:'none',rewardCandidate:null};
 }
 // The server receipt must bind canonical poll, exact choice and verified actor; same_saved supports an idempotent outbox retry.
 if(!['new_saved','same_saved'].includes(ctx.receiptState)||ctx.receiptVerified!==true||!Number.isSafeInteger(ctx.acceptedAt)||ctx.acceptedAt<p.opensAt||ctx.acceptedAt>=p.closesAt||ctx.acceptedAt>ctx.now)return stop('held','receipt_unverified');
 if(sample==='provisional_guest')return {state:'accepted_guest',reason:null,answerAction:'receipt_only',sample,codeAction:'none',rewardCandidate:null};
 if(!['uncredited','credited'].includes(ctx.rewardStatus))return stop('held','reward_state_unknown');
 return {state:'accepted',reason:null,answerAction:'receipt_only',sample,codeAction:'none',rewardCandidate:ctx.rewardStatus==='credited'?null:{kind:'surprise_survey_answer',ownerId:ctx.ownerId,eventId:'surprise-survey:'+p.canonicalId}};
}
