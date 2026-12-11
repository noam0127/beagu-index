/* DEV-0747: development-only annual-survey eligibility planner. Inputs must come from authoritative server state. No database, reward balance, issuer, restriction writes or real submission. Integrate with #762 and #755; never expose this planner as a trusted browser decision. */
export function planSurveyCredit(ctx){
 // Only server-owned inputs may reach this planner. It has no persistence or authorization effects.
 const blocked=(state,reason,action='none')=>({state,reason,submissionAction:action,codeAction:'none',rewardCandidates:[]});
 if(!ctx||typeof ctx!=='object')return blocked('unavailable','context_unverified');
 if(ctx.activeRestriction===true)return blocked('restricted','active_restriction');
 if(ctx.activeRestriction!==false)return blocked('unavailable','restriction_state_unknown');
 if(ctx.qualityDecision==='confirmed_abuse')return blocked('restricted','confirmed_abuse','refer_restriction');
 if(ctx.qualityDecision==='review')return blocked('held','quality_review','hold');
 if(ctx.qualityDecision==='invalid')return blocked('correction','invalid_submission','correct');
 if(ctx.qualityDecision!=='accepted')return blocked('held','quality_unverified','hold');
 if(ctx.saved!==true)return blocked('held','durable_save_unconfirmed');
 if(ctx.sourceRulesVerified!==true||typeof ctx.requiredComplete!=='boolean')return blocked('held','source_rules_unverified');
 if(!Number.isSafeInteger(ctx.year)||ctx.year<2026||ctx.year>2100)return blocked('unavailable','invalid_year');
 if(!Array.isArray(ctx.eligibleQuestionIds)||!Array.isArray(ctx.validQuestionIds)||!Array.isArray(ctx.priorCreditedQuestionIds))return blocked('held','question_state_unverified');
 const safeId=id=>typeof id==='string'&&/^Q[0-9]{2}$/.test(id)&&id!=='Q00';
 if([...ctx.eligibleQuestionIds,...ctx.validQuestionIds,...ctx.priorCreditedQuestionIds].some(id=>!safeId(id)))return blocked('held','question_state_unverified');
 const eligible=new Set(ctx.eligibleQuestionIds),credited=new Set(ctx.priorCreditedQuestionIds);
 // A verified membership owner is a server-resolved pseudonymous principal, never the raw participation code.
 const owner=ctx.verifiedOwner===true&&typeof ctx.ownerId==='string'&&/^[A-Za-z0-9_-]{16,128}$/.test(ctx.ownerId);
 if(ctx.hasExistingCode!==true&&ctx.hasExistingCode!==false)return blocked('held','code_state_unverified');
 // requiredComplete is cumulative verified core completion for this survey year; an old code cannot bypass it.
 if(!ctx.requiredComplete)return blocked('incomplete','required_incomplete','continue');
 if(!owner)return blocked('held','member_identity_unverified','hold');
 const ids=[...new Set(ctx.validQuestionIds)].filter(id=>eligible.has(id)&&!credited.has(id)).sort();
 return {state:'accepted',reason:null,submissionAction:'eligible',codeAction:ctx.hasExistingCode?'reuse':ctx.requiredComplete?'request_existing_issuer':'none',
  rewardCandidates:ids.map(questionId=>({kind:'annual_survey_question',surveyYear:ctx.year,questionId,ownerId:ctx.ownerId,eventId:'annual-survey:'+ctx.year+':'+questionId}))};
}
