// DEV-0713 server-only, unmounted four-intelligence policy. No data fetch, provider, DB or HTTP.
// The authoritative adapters MUST validate sessions and earned Lv3 live; no client badge.
// Existing access_level remains 0..2. Never use this plan alone to authorize source data.
export function createIntelligenceGate({authorize,verifyLevel3=async()=>null,clock=Date.now,availableSources=['guide','publicDirectory','publicIndex','publicResearch']}={}){
 const exact=(o,keys)=>o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
 const revision=n=>Number.isSafeInteger(n)&&n>=0;
 const fail=code=>({ok:false,code});
 const sourceLevels=Object.freeze({guide:0,publicDirectory:0,publicIndex:0,publicResearch:0,educationReferences:0,bedubaseApproved:0,schoolAnnual:1,schoolDetail2026:1,schoolBasicStats:1,schoolExtended:2,researchDeep:2,interestProfile:3,schoolTypes64:3,surveyAggregates:3,communityApproved:3});
 const limits=Object.freeze([2,4,6,8]); // Provisional distinct-source planning limits, NOT API quotas.
 const depth=Object.freeze(['guide','explore','research','personalize']);
 const known=s=>typeof s==='string'&&Object.hasOwn(sourceLevels,s);
 if(![authorize,verifyLevel3,clock].every(f=>typeof f==='function')||!Array.isArray(availableSources)||!availableSources.every(known)||new Set(availableSources).size!==availableSources.length)throw Error('invalid intelligence configuration');
 const ready=new Set(availableSources),leases=new WeakMap();
 const modeValid=m=>Number.isInteger(m)&&m>=0&&m<=3;
 const validBase=a=>exact(a,['subject','level','revision','expiresAt'])&&typeof a.subject==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(a.subject)&&[0,1,2].includes(a.level)&&revision(a.revision)&&Number.isSafeInteger(a.expiresAt)&&a.expiresAt>clock();
 const sameBase=(a,b)=>a.subject===b.subject&&a.level===b.level&&a.revision===b.revision&&a.expiresAt===b.expiresAt;
 const validThree=(g,a)=>exact(g,['subject','baseRevision','epoch','expiresAt','eligible','consent'])&&a.level===2&&a.subject!=='anonymous_public'&&g.subject===a.subject&&g.baseRevision===a.revision&&revision(g.epoch)&&Number.isSafeInteger(g.expiresAt)&&g.expiresAt>clock()&&g.expiresAt<=a.expiresAt&&g.eligible===true&&g.consent===true;
 const sameThree=(a,b)=>a===null?b===null:b!==null&&a.subject===b.subject&&a.baseRevision===b.baseRevision&&a.epoch===b.epoch&&a.expiresAt===b.expiresAt;
 async function live(context,mode,signal){
  if(signal?.aborted)return fail('cancelled');
  const a=await authorize(context,signal);
  if(signal?.aborted)return fail('cancelled');
  if(!validBase(a))return fail('unauthorized');
  const base={...a};
  if(mode<=base.level)return {ok:true,base,three:null};
  if(mode!==3||base.level!==2||base.subject==='anonymous_public')return fail('level_locked');
  // Must be a live server lookup bound to the exact base session. Never derive from UI,
  // a submitted profile, a client badge or access_level=3. The adapter verifies earned
  // Lv2 + #757 visit/consent/member eligibility, and supplies a monotonic epoch.
  const raw=await verifyLevel3(context,Object.freeze({...base}),signal);
  if(signal?.aborted)return fail('cancelled');
  if(!validThree(raw,base))return fail('level_locked');
  const three={...raw};
  const again=await authorize(context,signal);
  if(signal?.aborted)return fail('cancelled');
  if(!validBase(again)||!sameBase(base,again)||!validThree(three,base))return fail('authorization_changed');
  return {ok:true,base,three};
 }
 async function begin(request,context,signal){
  if(signal?.aborted)return fail('cancelled');
  if(!exact(request,['mode','sources'])||!modeValid(request.mode)||!Array.isArray(request.sources)||request.sources.length<1||request.sources.length>limits[request.mode]||!request.sources.every(known)||new Set(request.sources).size!==request.sources.length)return fail('unsupported');
  const mode=request.mode,sources=[...request.sources];
  if(sources.some(s=>sourceLevels[s]>mode))return fail('source_locked');
  try{
   const grant=await live(context,mode,signal);
   if(!grant.ok)return grant;
   if(sources.some(s=>!ready.has(s)))return fail('source_unavailable');
   const lease=Object.freeze({});
   const plan=Object.freeze({mode,depth:depth[mode],sources:Object.freeze(sources),maxDistinctSources:limits[mode],serverOnlySources:Object.freeze(sources.filter(s=>s==='interestProfile'||s==='communityApproved'))});
   leases.set(lease,{context,mode,base:grant.base,three:grant.three});
   // Internal lease. Never serialize it, identities, epochs, or context to the client/AI.
   // A caller MUST recheck immediately before each read and before returning results.
   // Source-specific projection/authorization, shared quota and deadlines remain mandatory.
   return {ok:true,plan,lease};
  }catch{return fail(signal?.aborted?'cancelled':'unavailable')}
 }
 async function recheck(lease,signal){
  const original=leases.get(lease);
  if(!original)return fail('authorization_changed');
  const reject=code=>{leases.delete(lease);return fail(code)};
  if(signal?.aborted)return reject('cancelled');
  try{
   const grant=await live(original.context,original.mode,signal);
   if(!grant.ok)return reject(grant.code==='cancelled'?'cancelled':grant.code==='unavailable'?'unavailable':'authorization_changed');
   if(leases.get(lease)!==original||!sameBase(original.base,grant.base)||!sameThree(original.three,grant.three))return reject('authorization_changed');
   return {ok:true};
  }catch{return reject(signal?.aborted?'cancelled':'unavailable')}
 }
 // Shared quota is a trusted server callback; never expose the subject or lease.
 // An attempted reservation cannot be retried, even on an ambiguous outcome.
 async function reserve(lease,reserveQuota,signal){
  const state=leases.get(lease);
  if(!state||state.reservationStarted||typeof reserveQuota!=='function')return fail('unavailable');
  state.reservationStarted=true;
  const before=await recheck(lease,signal);if(!before.ok)return before;
  try{
   const accepted=await reserveQuota({subject:state.base.subject,units:1},signal);
   const after=await recheck(lease,signal);if(!after.ok)return after;
   return accepted===true?{ok:true}:fail(accepted===false?'rate_limited':'unavailable');
  }catch{return fail(signal?.aborted?'cancelled':'unavailable')}
 }
 function finish(lease){return leases.delete(lease)}
 return Object.freeze({begin,recheck,reserve,finish});
}
