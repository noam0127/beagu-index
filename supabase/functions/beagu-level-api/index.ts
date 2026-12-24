import {createSchoolSubscription,isSchoolSubscriptionAction} from '../_shared/school-subscription-v1.mjs';
import {createHonorRpcReader} from '../_shared/honor-rpc-reader-v12311.mjs';
import {approvedHonorMembership} from '../_shared/honor-approved-membership-v12311.mjs';
import {regions as geographyRegions2026,safeGeography2026} from '../_shared/edited-geography-2026-v1.mjs';
import {buildDomainComparison} from '../_shared/domain-rank-v1.mjs';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import {createParticipationAuth} from '../_shared/participation-auth-v2.mjs';
import {createReadAdmission,isLevelReadAction,isProtectedLevelReadAction,createActorOccupancy} from '../_shared/read-admission-v12602.mjs';
import {createReferenceInflight} from '../_shared/read-reference-inflight-v12602.mjs';
import {createOfficeDirectoryInflight} from '../_shared/office-directory-inflight-v12602.mjs';
import {selectSearchHousingIds,readSearchHousingPrices} from '../_shared/search-housing-batch-v12602.mjs';
import {historicalChoice,historicalOptionOrder,filterEdited2026Results} from '../_shared/closed-choice-privacy.mjs';
import {validPatternScope,patternMatches} from '../_shared/discovery-pattern-v1.mjs';
import {readDomains26} from '../_shared/reviewed-domain26.mjs';
import { releaseMetrics, legacyRows } from '../_shared/release-policy.mjs';
import {projectOfficialProfiles2026,projectPublicSchoolBasics2026} from '../_shared/official-school-profile-2026.mjs';
import {projectRemoteSchoolDesignations2026,approvedRemoteSchoolIds2026} from '../_shared/remote-school-designations-2026.mjs';
import {createPublicHomeFeedMeanAction,HOME_FEED_MEAN_ACTION} from '../_shared/home-feed-percentile-mean-v1.mjs';
import {validPassword,normalizeUsername,usernameLookup,createUsernameCredential,verifyCredential} from '../_shared/level3-credential-v1.mjs';
import {createPointsHandler,isPointsAction,resolveSessionEffectiveLevel,createCouponRedeemer} from '../_shared/points-system-v1.mjs';
const lv3Enabled=()=>Deno.env.get('BEAGU_LEVEL3_ENABLED')==='true';
const url=Deno.env.get('SUPABASE_URL')!;
const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
// Lv3 personal codes are exercised only by isolated tests, never enabled here.
const participationAuth=createParticipationAuth({admin,allowLevel3:false});
// Limited rollout: keep the hall disabled regardless of pre-existing environment settings.
const readHonorHall=createHonorRpcReader({admin,enabled:()=>false});
const allowed=new Set(['https://baeguindex.com','https://www.baeguindex.com','https://noam0127.github.io','http://localhost:8000','http://127.0.0.1:8000']);
const bytes=new TextEncoder();
const hex=(buf:Uint8Array)=>Array.from(buf,b=>b.toString(16).padStart(2,'0')).join('');
const hash=async(s:string)=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes.encode(s))));
const subscriptions=createSchoolSubscription({admin,hash});
const token=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const cors=(origin:string)=>({'Access-Control-Allow-Origin':allowed.has(origin)?origin:'https://baeguindex.com','Access-Control-Allow-Headers':'content-type, x-beagu-session, x-beagu-survey-token, apikey, authorization','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Max-Age':'86400','Vary':'Origin'});
const send=(body:unknown,status:number,origin:string)=>{
 if(status===503&&body&&typeof body==='object'&&'error' in body){
  const reason=String(body.error);if(/^[A-Z_]{1,64}$/.test(reason))console.warn('beagu-level-api unavailable',reason);
 }
 return new Response(JSON.stringify(body),{status,headers:{...cors(origin),'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...(status===503&&body&&typeof body==='object'&&'error' in body&&body.error==='READ_BUSY'?{'Retry-After':'2'}:{})}});
};
async function check(req:Request){
 const v=(req.headers.get('X-Beagu-Session')||'').trim();
 if(!/^[a-f0-9]{64}$/.test(v))return null;
 const digest=await hash(v);
 const {data,error}=await admin.from('beagu_level_sessions').select(lv3Enabled()?'access_level,expires_at,identity_visitor_id,identity_campaign,level3_account_id,member_id':'access_level,expires_at,identity_visitor_id,identity_campaign,member_id').eq('token_sha256',digest).maybeSingle();
 if(error)throw Error('AUTH_CHECK_UNAVAILABLE');
 if(!data||(!Number.isFinite(Date.parse(data.expires_at))||Date.parse(data.expires_at)<=Date.now()))return null;
 let pointLevel=0;
 let pointMemberId=data.member_id||null;
 if(!pointMemberId){
   // 레거시 Lv.1 세션(identity_visitor_id·like_actor_id)도 포인트 소유 회원을 해석한다.
   const {data:mId,error:mErr}=await admin.rpc('beagu_member_for_level_session_v1',{p_token_hash:digest});
   if(!mErr&&mId)pointMemberId=mId;
 }
 if(pointMemberId){
   const {data:pLvl,error:pErr}=await admin.rpc('beagu_member_level_v1',{p_member:pointMemberId});
   if(!pErr&&Number.isFinite(Number(pLvl)))pointLevel=Number(pLvl);
 }
 // Re-check earned Lv2 authorization on every protected request. Disabling a
 // referral profile immediately revokes its ability to read protected content unless pointLevel >= 2.
 let hasEarnedChallenge=true;
 if(data.identity_campaign==='2026'&&data.identity_visitor_id&&Number(data.access_level)>=2){
   const {data:earned,error:earnedError}=await admin.rpc('beagu_has_earned_challenge_visitor',{
     p_visitor:data.identity_visitor_id
   });
   if(earnedError)throw Error('AUTH_CHECK_UNAVAILABLE');
   hasEarnedChallenge=earned===true;
 }
 return resolveSessionEffectiveLevel({session:data,pointLevel,hasEarnedChallenge});
}
// Bound work per instance; no cumulative read quota. Authentication remains authoritative.
const readAdmission=createReadAdmission();
const readHomeFeedMeans=createPublicHomeFeedMeanAction({admin,readAdmission});
const actorOccupancy=createActorOccupancy();
// A presented token is not an authenticated identity. Only bound its in-flight work.
const tokenOccupancy=createActorOccupancy();
const references=createReferenceInflight();
const officeDirectory=createOfficeDirectoryInflight(admin);
const handlePointsAction=createPointsHandler({admin,check});
// v2.01.59 쿠폰번호(구 공통참여코드) 등록: 회원 확보·배구공 100개 보충·세션 결속.
const redeemCoupon=createCouponRedeemer({admin});
Deno.serve(async(req:Request)=>{
 const origin=req.headers.get('Origin')||'';
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors(origin)});
 if(req.method!=='POST')return send({error:'METHOD_NOT_ALLOWED'},405,origin);
 if(origin&&!allowed.has(origin))return send({error:'ORIGIN_NOT_ALLOWED'},403,origin);
 if((Number(req.headers.get('Content-Length'))||0)>1024)return send({error:'TOO_LARGE'},413,origin);
 let body:Record<string,unknown>;
 try{const reader=req.body?.getReader();if(!reader)throw Error();let size=0,raw='';const decoder=new TextDecoder();while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>1024){await reader.cancel();return send({error:'TOO_LARGE'},413,origin);}raw+=decoder.decode(part.value,{stream:true});}body=JSON.parse(raw+decoder.decode());}catch{return send({error:'INVALID_JSON'},400,origin);}
 if(!body||typeof body!=='object'||Array.isArray(body))return send({error:'INVALID_BODY'},400,origin);
 let releaseRead:(()=>void)|null=null;
 let releaseActor:(()=>void)|null=null;
 let releaseToken:(()=>void)|null=null;
 let presentedDigest:string|undefined;
 try{
  if(isSchoolSubscriptionAction(body.action)){
   const result=await subscriptions(body,(req.headers.get('X-Beagu-Session')||'').trim());
   return send(result.body,result.status,origin);
  }
  if(isPointsAction(body.action)){
   const result=await handlePointsAction(req,body);
   return send(result.body,result.status,origin);
  }
  if(isProtectedLevelReadAction(body.action)){
   const raw=(req.headers.get('X-Beagu-Session')||'').trim();
   if(!/^[a-f0-9]{64}$/.test(raw))return send({error:'AUTH_REQUIRED'},401,origin);
   presentedDigest=await hash(raw);
   releaseToken=tokenOccupancy.acquire(presentedDigest);
   if(!releaseToken)return send({error:'READ_BUSY',retryAfterSeconds:2},503,origin);
  }
  // Session verification already has its own authorization checks and does not consume the read budget.
  // Do not let heavy school reads queue or reject verification requests.
  if(isLevelReadAction(body.action)){
   releaseRead=await readAdmission.acquire(req.signal);
   if(!releaseRead)return send({error:'READ_BUSY',retryAfterSeconds:2},503,origin);
  }
  // Home-only common mean: bounded public projection, independent of session level.
  // Its own shared helper acquires/releases the same read budget after scope validation.
  if(body.action===HOME_FEED_MEAN_ACTION){
   const result=await readHomeFeedMeans(body,req.signal);
   return send(result.body,result.status,origin);
  }
  // DEV-0760: public aggregate counts; writes remain server-verified and independent of schools.
  if(['region_engagement_state','region_engagement_like','region_engagement_view','region_heart_set'].includes(String(body.action))){
   const action=String(body.action),state=action==='region_engagement_state',view=action==='region_engagement_view';
   const set=action==='region_heart_set';
   if(set&&(typeof body.liked!=='boolean'||typeof body.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(body.day)))return send({error:'INVALID_LIKE'},400,origin);
   const ids=state?body.regionIds:[body.regionId];
   if(!Array.isArray(ids)||ids.length<1||ids.length>6||ids.some(id=>typeof id!=='string'||id.length>150||!id.length)||new Set(ids).size!==ids.length)return send({error:'INVALID_REGIONS'},400,origin);
   const visitor=view?body.visitor:null;
   if(view&&(typeof visitor!=='string'||!(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i).test(visitor)))return send({error:'INVALID_VISITOR'},400,origin);
   if(!releaseRead){releaseRead=await readAdmission.acquire(req.signal);if(!releaseRead)return send({error:'READ_BUSY'},503,origin);}
   const raw=(req.headers.get('X-Beagu-Session')||'').trim(),digest=/^[a-f0-9]{64}$/.test(raw)?await hash(raw):'';
   const {data,error}=set?await admin.rpc('beagu_region_heart_set_v1',{p_id:ids[0],p_digest:digest,p_liked:body.liked,p_day:body.day}):
    await admin.rpc('beagu_region_engagement_v1',{p_action:state?'state':view?'view':'like',p_ids:ids,p_digest:digest,p_visitor:visitor});
   if(error)return send({error:'REGION_ENGAGEMENT_UNAVAILABLE'},503,origin);
   if(data?.error)return send({error:data.error},data.error==='LV1_REQUIRED'?403:data.error==='REFRESH_DAY'?409:400,origin);
   return send(data,200,origin);
  }
  if(body.action==='school_like_state'||body.action==='school_like_add'||body.action==='school_like_set'){
   const set=body.action==='school_like_set';
   if(set&&(typeof body.liked!=='boolean'||typeof body.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(body.day)))return send({error:'INVALID_LIKE'},400,origin);
   const ids=body.action==='school_like_state'?body.schoolIds:[body.schoolId];
   if(!Array.isArray(ids)||ids.length<1||ids.length>20||ids.some(id=>typeof id!=='string'||!/^[A-Z0-9]{7}$/.test(id))||new Set(ids).size!==ids.length)return send({error:'INVALID_SCHOOLS'},400,origin);
   const raw=(req.headers.get('X-Beagu-Session')||'').trim();
   const digest=/^[a-f0-9]{64}$/.test(raw)?await hash(raw):'';
   const {data,error}=set?await admin.rpc('beagu_school_like_set_v1',{p_school_id:ids[0],p_digest:digest,p_liked:body.liked,p_day:body.day}):
    body.action==='school_like_add'?await admin.rpc('beagu_school_like_add_v1',{p_school_id:ids[0],p_digest:digest}):await admin.rpc('beagu_school_like_state_v1',{p_school_ids:ids,p_digest:digest});
   if(error)return send({error:'SCHOOL_LIKES_UNAVAILABLE'},503,origin);
   if(data?.error)return send({error:data.error},data.error==='REFRESH_DAY'?409:data.error==='INVALID_SCHOOL'?400:403,origin);
   return send(data,200,origin);
  }
  // National detail uses an explicit scope, not an empty ordinary school search.
  // Rank the whole domestic directory in one service-only read, then return one bounded page.
  const nationalRank=async(tier:number)=>{
   const sort=body.sort,direction=sort==='promotion_designation'?'desc':body.direction,page=body.page;
   const allowedSorts=['address','like_count',...(tier>=1?['view_count','game_points']:[]),...(tier===2?['beagu_percentile_2026','housing_price_won','september_participation_rate','promotion_designation']:[])];
   if(![0,1,2].includes(tier)||Object.keys(body).some(k=>!['action','scope','sort','direction','page','summary'].includes(k))||typeof sort!=='string'||!allowedSorts.includes(sort)||typeof body.direction!=='string'||!['asc','desc'].includes(body.direction)||typeof page!=='number'||!Number.isSafeInteger(page)||page<0||page>749||(body.summary!==undefined&&body.summary!==false))return send({error:'INVALID_NATIONAL_FILTER'},400,origin);
   const {data,error}=await admin.rpc('beagu_national_rank_v1',{p_sort:sort,p_direction:direction,p_page:page,p_level:tier,p_designated:tier===2&&sort==='promotion_designation'?approvedRemoteSchoolIds2026(tier):[],p_summary:false});
   if(error||!data||data.scope!=='national'||data.sort!==sort||data.direction!==direction||!Number.isSafeInteger(data.total)||data.total<0||data.total>15000||data.page!==page||!Number.isSafeInteger(data.valid)||data.valid<0||data.valid>data.total||!Array.isArray(data.schools)||data.schools.length!==Math.max(0,Math.min(20,data.total-page*20)))return send({error:'NATIONAL_RANK_UNAVAILABLE'},503,origin);
   if(tier>0){const current=await check(req);if(!current||Number(current.access_level)!==tier)return send({error:'ACCESS_DENIED'},403,origin);}
   const maximum=sort==='promotion_designation'?1:['beagu_percentile_2026','september_participation_rate'].includes(sort)?100:1e15;
   const countSort=['view_count','like_count','game_points'].includes(sort),ids=new Set<string>(),schools=[];
   for(const row of data.schools){
    if(!row||typeof row.id!=='string'||!(/^[A-Z0-9]{7}$/).test(row.id)||ids.has(row.id)||typeof row.name!=='string'||!row.name.trim()||typeof row.region!=='string'||!geographyRegions2026.includes(row.region)||typeof row.office!=='string'||!(row.value===null||(sort==='address'?typeof row.value==='string'&&row.value.length<=500:typeof row.value==='number'&&Number.isFinite(row.value)&&row.value>=0&&row.value<=maximum&&(!countSort||Number.isSafeInteger(row.value))&&(sort!=='promotion_designation'||row.value===1))))return send({error:'NATIONAL_RANK_UNAVAILABLE'},503,origin);
    ids.add(row.id);schools.push({id:row.id,name:row.name,region:row.region,office:row.office,value:row.value});
   }
   return send({scope:'national',sort,direction,total:data.total,valid:data.valid,page,schools},200,origin);
  };
  if(body.action==='public_school_like_search'){
   if(body.scope==='national')return await nationalRank(0);
   // Public aggregate ranking uses the shared bounded read budget; no session required.
   const q=typeof body.searchText==='string'?body.searchText.trim():'',region=typeof body.region==='string'?body.region.trim():'',office=typeof body.office==='string'?body.office.trim():'',direction=body.direction,page=body.page;
   if(q.length>80||region.length>24||office.length>100||/[\x00-\x1f]/.test(q+region+office)||(!q&&!region)||(!region&&office)||!['asc','desc'].includes(String(direction))||typeof page!=='number'||!Number.isInteger(page)||page<0||page>500)return send({error:'INVALID_SEARCH_FILTER'},400,origin);
   const {data,error}=await admin.rpc('beagu_school_like_search_v1',{p_keyword:q,p_region:region,p_office:office,p_direction:direction,p_page:page});
   return error?send({error:'SCHOOL_LIKES_UNAVAILABLE'},503,origin):send(data,200,origin);
  }
  // No survey fields or protected prices are available through this public action.
  if(body.action==='public_school_basics_2026'){
   const ids=body.schoolIds;
   if(!Array.isArray(ids)||ids.length<1||ids.length>20||ids.some(id=>typeof id!=='string'||!/^[A-Z0-9]{7}$/.test(id))||new Set(ids).size!==ids.length)return send({error:'INVALID_SCHOOLS'},400,origin);
   const {data:profiles,error}=await admin.from('beagu_2026_official_school_profiles').select('school_id,disclosure_code,source_year,teacher_total,profile').in('school_id',ids).eq('source_year',2026).limit(20);
   if(error)return send({error:'OFFICIAL_BASICS_UNAVAILABLE'},503,origin);
   return send({official2026:projectPublicSchoolBasics2026(profiles,ids)},200,origin);
  }
  if(body.action==='level3_register'||body.action==='level3_login'){
   const secret=Deno.env.get('BEAGU_LEVEL3_PASSWORD_KEY')||'';
   if(!lv3Enabled()||! /^[a-f0-9]{64}$/i.test(secret))return send({error:'ACCOUNT_UNAVAILABLE'},503,origin);
   const registering=body.action==='level3_register';
   const allowedFields=registering?['action','username','password','confirmation','acknowledged']:['action','username','password'];
   if(Object.keys(body).some(k=>!allowedFields.includes(k)))return send({error:'INVALID_BODY'},400,origin);
   if(!normalizeUsername(body.username))return send({error:'INVALID_USERNAME'},400,origin);
   if(!validPassword(body.password))return send({error:'INVALID_PASSWORD'},400,origin);
   if(registering&&(body.password!==body.confirmation||body.acknowledged!==true))
     return send({error:'INVALID_CONFIRMATION'},400,origin);
   const {data:permitted,error:limitError}=await admin.rpc('beagu_consume_login_budget');
   if(limitError)return send({error:'AUTH_UNAVAILABLE'},503,origin);
   if(!permitted)return send({error:'RATE_LIMITED'},429,origin);
   const v=token(),expiry=new Date(Date.now()+6*60*60*1000).toISOString(),newDigest=await hash(v);
   if(registering){
     const current=await check(req);
     if(!current||Number(current.access_level)!==2||!current.identity_visitor_id||current.identity_campaign!=='2026'||current.level3_account_id)
       return send({error:'PERSONAL_LEVEL2_REQUIRED'},403,origin);
     const credential=await createUsernameCredential(body.username,body.password,body.confirmation,secret);
     const {data,error}=await admin.rpc('beagu_lv3_register_v1',{
       p_session:await hash((req.headers.get('X-Beagu-Session')||'').trim()),
       p_lookup:credential.lookup,p_salt:credential.salt,p_verifier:credential.verifier,
       p_new_session:newDigest,p_expiry:expiry
     });
     if(error?.code==='23505')return send({error:'REGISTRATION_CONFLICT'},409,origin);
     if(error?.code==='28000')return send({error:'PERSONAL_LEVEL2_REQUIRED'},403,origin);
     if(error||!data)return send({error:'ACCOUNT_UNAVAILABLE'},503,origin);
   }else{
     const lookup=await usernameLookup(body.username,secret);
     const {data:account,error}=await admin.from('beagu_lv3_accounts')
       .select('account_id,visitor_id,salt,verifier,version').eq('lookup',lookup).maybeSingle();
     if(error)return send({error:'ACCOUNT_UNAVAILABLE'},503,origin);
     // Equal-cost verification for misses; never reveal whether a lookup exists.
     const matched=await verifyCredential(body.password,secret,account||{version:1,salt:'0'.repeat(64),verifier:'0'.repeat(64)});
     if(!account||!matched)return send({error:'INVALID_PASSWORD'},401,origin);
     const {data:earned,error:earnedError}=await admin.rpc('beagu_has_earned_challenge_visitor',{p_visitor:account.visitor_id});
     if(earnedError)return send({error:'ACCOUNT_UNAVAILABLE'},503,origin);
     if(earned!==true)return send({error:'INVALID_PASSWORD'},401,origin);
     const {error:writeError}=await admin.from('beagu_level_sessions').insert({
       token_sha256:newDigest,access_level:2,expires_at:expiry,identity_campaign:'2026',
       identity_visitor_id:account.visitor_id,level3_account_id:account.account_id
     });
     if(writeError)return send({error:'SESSION_UNAVAILABLE'},503,origin);
   }
   return send({token:v,level:2,accountLevel:3,expires_at:expiry},200,origin);
  }
  if(body.action==='login'){
   // v2.01.59: 활성 공용코드는 쿠폰번호로 동작한다(최대 배구공 100개 보충, 1인 1회).
   // 쿠폰번호가 아니면 기존 참여코드(회원번호·레거시) 로그인으로 이어진다.
   const redeemed=await redeemCoupon({code:body.code,sessionToken:(req.headers.get('X-Beagu-Session')||'').trim(),surveyToken:(req.headers.get('X-Beagu-Survey-Token')||'').trim()});
   if(redeemed.handled){
     if(redeemed.unavailable)return send({error:'AUTH_UNAVAILABLE'},503,origin);
     return send(redeemed.body,redeemed.status,origin);
   }
   const result=await participationAuth(body);return send(result.body,result.status,origin);
  }
  // Optional celebration claim runs only after the client has verified and stored its session.
  // No claim during ordinary verify/restore, legacy login, or protected school reads.
  if(body.action==='claim_level2_welcome'){
   let firstLevelUp=false;
   if(body.welcomeVersion===1&&Deno.env.get('BEAGU_LEVEL2_WELCOME_ENABLED')==='true'){
     const raw=(req.headers.get('X-Beagu-Session')||'').trim();
     if(/^[a-f0-9]{64}$/.test(raw)){
       let timer:ReturnType<typeof setTimeout>|undefined;
       try{
         const claim=admin.rpc('beagu_claim_level2_welcome_v1',{p_session:await hash(raw)});
         const deadline=new Promise<false>(resolve=>{timer=setTimeout(()=>resolve(false),900);});
         firstLevelUp=await Promise.race([Promise.resolve(claim).then(({data,error})=>!error&&data===true),deadline])===true;
       }catch(_){/* Optional welcome must never interfere with authentication. */}
       finally{if(timer!==undefined)clearTimeout(timer);}
     }
   }
   return send({firstLevelUp},200,origin);
  }
  if(body.action==='home_ranking_2026'){
   // 2026 survey results are Lv2-only. Public ranking must not expose them.
   return send({day:null,rows:[]},200,origin);
  }
  if(body.action!=='verify'&&body.action!=='school'&&body.action!=='logout'&&body.action!=='percentiles'&&body.action!=='offices'&&body.action!=='ranked_schools'&&body.action!=='survey_comparisons'&&body.action!=='honor_hall'&&body.action!=='similar-pattern')return send({error:'UNKNOWN_ACTION'},400,origin);
  if(body.action==='logout'||body.action==='verify'){
   const result=await participationAuth(body,(req.headers.get('X-Beagu-Session')||'').trim());
   return send(result.body,result.status,origin);
  }
  const session=await check(req);
  if(!session)return send({error:'AUTH_REQUIRED'},401,origin);
  if(body.action==='honor_hall'){
   if(Number(session.access_level)!==2||!session.identity_visitor_id||session.identity_campaign!=='2026')return send({error:'ACCESS_DENIED'},403,origin);
   if(Object.keys(body).some(k=>!['action','schoolId'].includes(k))||(body.schoolId!==null&&body.schoolId!==undefined&&(typeof body.schoolId!=='string'||!/^[A-Z0-9]{7}$/.test(body.schoolId))))return send({error:'INVALID_BODY'},400,origin);
  }
  // Only currently executing reads occupy a slot. No charge survives request completion.
  const actor=session.identity_visitor_id?'visitor:'+session.identity_visitor_id:'session:'+(presentedDigest||await hash((req.headers.get('X-Beagu-Session')||'').trim()));
  releaseActor=actorOccupancy.acquire(actor);
  if(!releaseActor)return send({error:'READ_BUSY',retryAfterSeconds:2},503,origin);
  if(body.action==='honor_hall'){
   const schoolId=typeof body.schoolId==='string'?body.schoolId:null;
   const snapshot=await readHonorHall({verifiedLevel:Number(session.access_level),identityVerified:!!session.identity_visitor_id,schoolId});
   if(!snapshot)return send({error:'HONOR_UNAVAILABLE'},503,origin);
   // Recheck expiry, logout and earned access after the DB read, before releasing the response.
   const current=await check(req);
   if(!current||Number(current.access_level)!==2||current.identity_campaign!=='2026'||current.identity_visitor_id!==session.identity_visitor_id)return send({error:'ACCESS_DENIED'},403,origin);
   return send(snapshot,200,origin);
  }
  if(body.action==='similar-pattern'){
   if(Number(session.access_level)!==2||!session.identity_visitor_id||session.identity_campaign!=='2026')return send({error:'ACCESS_DENIED'},403,origin);
   if(!validPatternScope(body))return send({error:'INVALID_SCOPE'},400,origin);
   const ids=[body.schoolId,...(body.candidateIds as string[])];
   const edited=await admin.rpc('beagu_2026_edited_read_v1',{p_ids:ids,p_level:2});
   if(edited.error||!edited.data)return send({error:'EDITED_DATA_UNAVAILABLE'},503,origin);
   const matches=patternMatches(body,edited.data);
   const current=await check(req);
   if(!current||Number(current.access_level)!==2||current.identity_visitor_id!==session.identity_visitor_id||current.identity_campaign!=='2026')return send({error:'ACCESS_DENIED'},403,origin);
   return send({status:'ready',level:2,schoolId:body.schoolId,year:2026,scope:'bounded_shortlist',matches},200,origin);
  }
  // Reuse exactly the existing school percentile projection, including edited-data precedence,
  // tier approval, current hold and privacy checks. No profile data is needed for ranking.
  async function readPercentileProjection(ids:string[],tier:number,sendSchoolProfiles:(values:Record<string,number>,common2026?:Record<string,number>,honor?:unknown)=>Promise<Response>){
   if(![1,2].includes(tier))return await sendSchoolProfiles({},{});
   const edited=await admin.rpc('beagu_2026_edited_read_v1',{p_ids:ids,p_level:tier});
   if(edited.error||!edited.data)return send({error:'EDITED_DATA_UNAVAILABLE'},503,origin);
   const values:Record<string,number>={};
   if(edited.data.active===true)for(const id of ids){const p=edited.data.schools?.[id]?.percentile;if(typeof p==='number'&&Number.isFinite(p)&&p>=0&&p<=100)values[id]=p;}
   const honor=approvedHonorMembership({verifiedLevel:Number(session.access_level),viewLevel:tier,identityVerified:!!session.identity_visitor_id,ids,edited:edited.data});
   return await sendSchoolProfiles(values,{},honor);
  }
  if(body.action==='percentiles'){
   // Batch only a vetted 2026 percentile, never raw survey rows, counts or metadata.
   const ids=body.schoolIds;
   if(!Array.isArray(ids)||ids.length<1||ids.length>20||
     ids.some(id=>typeof id!=='string'||!/^[A-Z0-9]{7}$/.test(id))||
     new Set(ids).size!==ids.length)return send({error:'INVALID_SCHOOLS'},400,origin);
   const verifiedTier=Number(session.access_level);
   const tier=body.viewLevel===undefined?verifiedTier:body.viewLevel;
   if(typeof tier!=='number'||tier>verifiedTier)return send({error:'ACCESS_DENIED'},403,origin);
   if(![1,2].includes(tier))return send({error:'ACCESS_DENIED'},403,origin);
   const housing=selectSearchHousingIds(body.housingSchoolIds,ids,tier);
   if(housing.error)return send({error:housing.error===403?'ACCESS_DENIED':'INVALID_SCHOOLS'},housing.error,origin);
   const housingIds=housing.ids||[];
   const includeSeptember=body.includeSeptemberParticipation2023===true;
   if(includeSeptember&&tier!==2)return send({error:'ACCESS_DENIED'},403,origin);
   const sendSchoolProfiles=async(values:Record<string,number>,common2026:Record<string,number>={},honor?:unknown)=>{
     const honorField=honor?{honorParticipation2026:honor}:{};
     const remoteField=projectRemoteSchoolDesignations2026(ids,tier);
     const [{data:profiles,error:profileError},housingField,septemberResult]=await Promise.all([
       admin.from('beagu_2026_official_school_profiles')
         .select('school_id,disclosure_code,source_year,teacher_total,profile')
         .in('school_id',ids).eq('source_year',2026).limit(20),
       housingIds.length?readSearchHousingPrices(admin,housingIds):Promise.resolve({}),
       includeSeptember?admin.from('beagu_school_report_official_facts')
         .select('school_id,fact_value').in('school_id',ids).eq('fact_key','september_participation_rate')
         .eq('survey_year',2025).eq('source_year',2023).eq('unit','%').eq('review_status','APPROVED').limit(40):Promise.resolve({data:[],error:null})
     ]);
     const septemberField:Record<string,unknown>={};
     if(includeSeptember){
       const rates:Record<string,number>=Object.create(null),seen=new Set<string>(),duplicates=new Set<string>();
       if(!septemberResult.error)for(const row of septemberResult.data||[]){
         const schoolId=String(row.school_id);
         if(!ids.includes(schoolId))continue;
         if(seen.has(schoolId)){duplicates.add(schoolId);delete rates[schoolId];continue;}
         seen.add(schoolId);
         if(row.fact_value===null||row.fact_value===undefined||row.fact_value==='')continue;
         const rate=Number(row.fact_value);
         if(Number.isFinite(rate)&&rate>=0&&rate<=100&&!duplicates.has(schoolId))rates[schoolId]=rate;
       }
       septemberField.septemberParticipationRate2023=rates;
       septemberField.septemberParticipationStatus=septemberResult.error?'UNAVAILABLE':'OK';
     }
     if(housingIds.length||includeSeptember){
       // Never release a protected batch after logout, expiry or downgrade.
       const current=await check(req);
       if(!current||Number(current.access_level)!==2)return send({error:'ACCESS_DENIED'},403,origin);
     }
     if(profileError){
       console.error('official_school_profiles_2026_unavailable',profileError.code||'unknown');
       return send({values,common2026,...honorField,...housingField,...remoteField,...septemberField,official2026_status:'UNAVAILABLE'},200,origin);
     }
     return send({values,common2026,...honorField,...housingField,...remoteField,...septemberField,official2026:projectOfficialProfiles2026(profiles,ids,tier),official2026_status:'OK'},200,origin);
   };
   return await readPercentileProjection(ids,tier,sendSchoolProfiles);

  }



  if(body.action==='survey_comparisons'){
    if(Number(session.access_level)<1)return send({error:'ACCESS_DENIED'},403,origin);
    const year=Number(body.year);
    const region=typeof body.region==='string'?body.region.trim():'';
    if(year===2026){
      if(Number(session.access_level)<2)return send({error:'ACCESS_DENIED'},403,origin);
      if(!geographyRegions2026.includes(region))return send({error:'INVALID_COMPARISON'},400,origin);
      const {data,error}=await admin.rpc('beagu_2026_geography_read_v1',{p_region:region});
      if(error||!Array.isArray(data))return send({error:'COMPARISONS_UNAVAILABLE'},503,origin);
      const items2026=safeGeography2026(data,region);
      let sizeBand2026:string|null=null;
      const schoolId2026=typeof body.schoolId==='string'&&/^[A-Z0-9]{7}$/.test(body.schoolId)?body.schoolId:null;
      if(schoolId2026){
        // Eight-band school-size comparison for the same approved edition (optional).
        const sizeRead=await Promise.resolve(admin.rpc('beagu_2026_size_geography_read_v1',{p_school_id:schoolId2026})).catch(()=>null);
        const sz=(sizeRead as any)?.data;
        if(sz&&typeof sz.sizeBand==='string'&&Array.isArray(sz.comparisons)){
          try{
            const szItems=safeGeography2026(sz.comparisons,sz.sizeBand);
            for(const [q,it] of Object.entries(szItems)){
              const reg=(it as any)?.regional;
              if(reg)(items2026 as any)[q]={...((items2026 as any)[q]||{}),similarSize:{...reg,sizeBand:sz.sizeBand}};
            }
            sizeBand2026=sz.sizeBand;
          }catch(_){/* size comparison is optional; the edition and region rows remain */}
        }
      }
      return send({year,region,source:'registered-edition-comparisons',fullPopulationVerified:false,items:items2026,...(sizeBand2026?{sizeBand:sizeBand2026}:{})},200,origin);
    }
    if(![2023,2024,2025].includes(year)||!/^[가-힣A-Za-z·\s]{2,24}$/.test(region))
      return send({error:'INVALID_COMPARISON'},400,origin);
    const fields='question_id,scope,mode_option,mean_option,comparison_kind';
    const [nation,prov]=await Promise.all([
      admin.from('beagu_survey_geography_comparisons_v1').select(fields)
       .eq('survey_year',year).eq('scope','national').eq('region','').eq('review_status','SOURCE_CHECKED').limit(60),
      admin.from('beagu_survey_geography_comparisons_v1').select(fields)
       .eq('survey_year',year).eq('scope','regional').eq('region',region).eq('review_status','SOURCE_CHECKED').limit(60)
    ]);
    if(nation.error||prov.error)return send({error:'COMPARISONS_UNAVAILABLE'},503,origin);
    const items:Record<string,{national?:unknown;regional?:unknown}>={};
    for(const row of nation.data||[]){
      const k=String(row.question_id);
      if(!/^Q\d{2}$/.test(k))continue;
      items[k]={national:{mean:historicalChoice(year,k,row.mean_option),mode:historicalChoice(year,k,row.mode_option),kind:row.comparison_kind}};
    }
    for(const row of prov.data||[]){
      const k=String(row.question_id);
      if(!/^Q\d{2}$/.test(k))continue;
      items[k]={...(items[k]||{}),regional:{mean:historicalChoice(year,k,row.mean_option),mode:historicalChoice(year,k,row.mode_option),kind:row.comparison_kind}};
    }
    // 2025년 복수선택(중복선택) 문항은 범위마다 상위 5개 보기만 공개한다.
    // 2026-12-21 확정 규칙: 보기별 선택 학교 비율이 높은 순서로 최대 5개, 동률은
    // 원래 보기 순서로 확정하며 6위 이하 보기의 이름·개수·비율은 반환하지 않는다.
    const multi2025=new Set(['Q03','Q04','Q30']);
    const schoolId=typeof body.schoolId==='string'&&/^[A-Z0-9]{7}$/.test(body.schoolId)?body.schoolId:null;
    let sizeBandInfo:string|null=null,sizeBandKey:string|null=null,officeKey:string|null=null;
    if(schoolId){
      const {data:pos}=await admin.rpc('beagu_official_position',{p_school_id:schoolId,p_fact_key:'students'});
      const sb=(pos as any)?.size_band,ofc=(pos as any)?.office;
      sizeBandKey=typeof sb==='string'&&sb?sb:null;
      officeKey=typeof ofc==='string'&&ofc?ofc:null;
      sizeBandInfo=sizeBandKey;
    }
    const top5Of2025=(qid:string,rows:any[]):string[]=>{
      const order=historicalOptionOrder(2025,qid);
      const best=new Map<string,{label:string;pct:number;idx:number}>();
      for(const r of rows||[]){
        if(!r||typeof r.label!=='string')continue;
        const label=historicalChoice(2025,qid,r.label);
        const idx=label?order.indexOf(label):-1;
        if(!label||idx<0)continue;
        const pct=Number(r.avg_pct);
        if(!Number.isFinite(pct)||pct<0)continue;
        const prev=best.get(label);
        if(!prev||pct>prev.pct)best.set(label,{label,pct,idx});
      }
      return [...best.values()].sort((a,b)=>b.pct-a.pct||a.idx-b.idx).slice(0,5).map(x=>x.label);
    };
    const top5ByQuestion=(rows:any[])=>{
      const m=new Map<string,any[]>();
      for(const r of rows||[]){
        const k=String(r?.question_id);
        if(!multi2025.has(k))continue;
        const list=m.get(k);
        if(list)list.push(r);else m.set(k,[r]);
      }
      const out=new Map<string,string[]>();
      for(const [q,rs] of m){const list=top5Of2025(q,rs);if(list.length)out.set(q,list);}
      return out;
    };
    // 2025 복수선택 상위 5개 + 학교규모·지원청 대표값을 한 번의 beagu_q_compare 읽기로 채운다.
    const applyMultiTop5=(rows:any[])=>{
      const pick=(type:string,key:string)=>top5ByQuestion(rows.filter(r=>r&&r.group_type===type&&r.group_key===key));
      const firstN=(q:string,type:string,key:string)=>{const r=rows.find(x=>x&&x.question_id===q&&x.group_type===type&&x.group_key===key);return r?Number(r.n_schools)||0:0;};
      for(const [q,list] of pick('all','전국')){
        const base=(items[q] as any)?.national||{};
        (items[q] as any)={...(items[q]||{}),national:{...base,mean:null,mode:list[0],kind:'most_frequent',topLabels:list}};
      }
      for(const [q,list] of pick('sido',region)){
        const base=(items[q] as any)?.regional||{};
        (items[q] as any)={...(items[q]||{}),regional:{...base,mean:null,mode:list[0],kind:'most_frequent',topLabels:list}};
      }
      if(sizeBandKey)for(const [q,list] of pick('size_band',sizeBandKey)){
        (items[q] as any)={...(items[q]||{}),similarSize:{mode:list[0],n:firstN(q,'size_band',sizeBandKey),sizeBand:sizeBandKey,kind:'most_frequent',topLabels:list}};
      }
      if(officeKey)for(const [q,list] of pick('office',officeKey)){
        (items[q] as any)={...(items[q]||{}),office:{mode:list[0],n:firstN(q,'office',officeKey),office:officeKey,kind:'most_frequent',topLabels:list}};
      }
    };
    // 복수선택이 아닌 문항은 기존처럼 보기별 선택 학교 비율 상위 1개만 대표값(kind 'mode')으로 둔다.
    const applySingleTop=(rows:any[],scope:'similarSize'|'office',key:string)=>{
      const m=new Map<string,{mode:string;n:number}>();
      for(const r of [...rows].sort((a,b)=>Number(b.avg_pct)-Number(a.avg_pct))){
        const k=String(r.question_id);
        if(!/^Q\d{2}$/.test(k)||m.has(k)||!r.label)continue;
        m.set(k,{mode:String(r.label),n:Number(r.n_schools)||0});
      }
      for(const [k,v] of m.entries()){
        if(scope==='similarSize')(items[k] as any)={...(items[k]||{}),similarSize:{mode:v.mode,n:v.n,sizeBand:key,kind:'mode'}};
        else (items[k] as any)={...(items[k]||{}),office:{mode:v.mode,n:v.n,office:key,kind:'mode'}};
      }
    };
    if(year===2025){
      // PostgREST는 요청당 1,000행까지만 돌려주므로 두 묶음으로 나눠 읽는다.
      // ① 학교규모·지원청: 모든 문항의 대표값(1위)과 복수선택 상위 5개  ② 전국·지역: 복수선택 상위 5개만
      const sizeOfficeKeys=[...(schoolId&&sizeBandKey?[sizeBandKey]:[]),...(schoolId&&officeKey?[officeKey]:[])].filter(Boolean) as string[];
      const [soRes,mnRes]=await Promise.all([
        sizeOfficeKeys.length?admin.from('beagu_q_compare').select('question_id,group_type,group_key,label,avg_pct,n_schools')
          .eq('survey_year',2025).in('group_type',['size_band','office']).in('group_key',sizeOfficeKeys).limit(1000)
          :Promise.resolve({data:[] as any[],error:null as any}),
        admin.from('beagu_q_compare').select('question_id,group_type,group_key,label,avg_pct,n_schools')
          .eq('survey_year',2025).in('group_type',['all','sido']).in('group_key',['전국',region]).in('question_id',[...multi2025]).limit(200),
      ]);
      const soRows=(soRes as any).error?[]:(((soRes as any).data as any[])||[]);
      const mnRows=(mnRes as any).error?[]:(((mnRes as any).data as any[])||[]);
      if(!(soRes as any).error){
        if(schoolId&&sizeBandKey)applySingleTop(soRows.filter(r=>r&&r.group_type==='size_band'&&r.group_key===sizeBandKey),'similarSize',sizeBandKey);
        if(schoolId&&officeKey)applySingleTop(soRows.filter(r=>r&&r.group_type==='office'&&r.group_key===officeKey),'office',officeKey);
      }
      if(!(mnRes as any).error||!(soRes as any).error)applyMultiTop5([...mnRows,...soRows]);
    } else if(schoolId){
      const [szRows,ofcRows]=await Promise.all([
        sizeBandKey?admin.from('beagu_q_compare').select('question_id,label,avg_pct,n_schools').eq('survey_year',year).eq('group_type','size_band').eq('group_key',sizeBandKey).order('avg_pct',{ascending:false}).limit(400):Promise.resolve({data:null}),
        officeKey?admin.from('beagu_q_compare').select('question_id,label,avg_pct,n_schools').eq('survey_year',year).eq('group_type','office').eq('group_key',officeKey).order('avg_pct',{ascending:false}).limit(400):Promise.resolve({data:null}),
      ]);
      if(sizeBandKey)applySingleTop(((szRows.data as any[])||[]),'similarSize',sizeBandKey);
      if(officeKey)applySingleTop(((ofcRows.data as any[])||[]),'office',officeKey);
    }
    return send({year,region,source:'historical-source-workbook-sample',fullPopulationVerified:false,items,...(sizeBandInfo?{sizeBand:sizeBandInfo}:{})},200,origin);
  }

  if(body.action==='offices'){
   if(Number(session.access_level)<1)return send({error:'ACCESS_DENIED'},403,origin);
   const region=typeof body.region==='string'?body.region.trim():'';
   if(!/^[가-힣A-Za-z·\s]{2,24}$/.test(region))return send({error:'INVALID_REGION'},400,origin);
   try{return send({offices:await officeDirectory.read(region)},200,origin);}
   catch{return send({error:'OFFICE_UNAVAILABLE'},503,origin);}
  }
  if(body.action==='ranked_schools'){
   if(Number(session.access_level)<1)return send({error:'ACCESS_DENIED'},403,origin);
   if(body.scope==='national')return await nationalRank(Number(session.access_level));
   const searchText=typeof body.searchText==='string'?body.searchText.trim():'';
   const region=typeof body.region==='string'?body.region.trim():'';
   const office=typeof body.office==='string'?body.office.trim():'';
   const sort=typeof body.sort==='string'?body.sort:'school_name';
   const direction=typeof body.direction==='string'?body.direction:(sort==='school_name'||sort==='address'?'asc':'desc');
   const pagination=Number(body.page);
   const sorts=new Set(['school_name','address','beagu_percentile_2025','beagu_percentile_mean','beagu_percentile_2026','student_count','junior_teacher_ratio','male_teacher_ratio','housing_price_won','view_count','like_count','september_participation_rate','promotion_designation']);
   if(!sorts.has(sort)||!['asc','desc'].includes(direction)||!Number.isSafeInteger(pagination)||pagination<0||pagination>500||
      searchText.length>80||region.length>24||office.length>100||
      !/^[가-힣A-Za-z·\s]*$/.test(region)||/[\x00-\x1f]/.test(searchText+office)||
      (!searchText&&!region)||(!region&&office))
      return send({error:'INVALID_SEARCH_FILTER'},400,origin);
   // Property price metadata is available only to verified Lv2 sessions.
   if(sort==='housing_price_won'&&Number(session.access_level)<2)
     return send({error:'LEVEL2_REQUIRED'},403,origin);

   // Protected sorts never expose an ordering to lower levels; paginate only after ranking.
   if(sort==='september_participation_rate'||sort==='promotion_designation'){
    if(Number(session.access_level)!==2)return send({error:'LEVEL2_REQUIRED'},403,origin);
    const fields='school_id,school_name,sido,sido_standard,support_office,address,establishment,school_kind,status,beagu_percentile_2025,student_count,student_reference_year,junior_teacher_ratio,male_teacher_ratio,view_count,housing_price_won';
    const readDirectory=async(table:string)=>{
     const rows:any[]=[],seen=new Set<string>();let total:number|null=null;const size=500;
     for(let from=0;from===0||from<(total??0);from+=size){
      let q=admin.from(table).select('school_id,school_name',{count:'exact'});
      if(searchText)q=q.ilike('school_name','%'+searchText.replace(/[%_\\]/g,'')+'%');
      if(region)q=q.eq('sido_standard',region);if(office)q=q.eq('support_office',office);
      const result=await q.order('school_id',{ascending:true}).range(from,from+size-1);
      if(result.error||!Array.isArray(result.data)||!Number.isSafeInteger(result.count)||result.count<0||result.count>10000||(total!==null&&result.count!==total)||result.data.length!==Math.max(0,Math.min(size,result.count-from)))throw Error('DIRECTORY_UNAVAILABLE');
      total=result.count;
      for(const row of result.data){if(!/^[A-Z0-9]{7}$/.test(row.school_id)||seen.has(row.school_id))throw Error('DIRECTORY_CHANGED');seen.add(row.school_id);rows.push(row);}
     }return {rows,total:total??0,table};
    };
    const directory=async()=>{try{return await readDirectory('beagu_lv1_school_sort_cache_v1');}catch{return await readDirectory('beagu_lv1_school_sort_index');}};
    const readRates=async()=>{
     const rates=new Map<string,number>(),seen=new Set<string>();let total:number|null=null;const size=500;
     for(let from=0;from===0||from<(total??0);from+=size){
      const r=await admin.from('beagu_school_report_official_facts').select('school_id,fact_value',{count:'exact'}).eq('fact_key','september_participation_rate').eq('survey_year',2025).eq('source_year',2023).eq('unit','%').eq('review_status','APPROVED').order('school_id',{ascending:true}).range(from,from+size-1);
      if(r.error||!Array.isArray(r.data)||!Number.isSafeInteger(r.count)||r.count<0||r.count>10000||(total!==null&&r.count!==total)||r.data.length!==Math.max(0,Math.min(size,r.count-from)))throw Error('PARTICIPATION_UNAVAILABLE');
      total=r.count;
      for(const row of r.data){const id=String(row.school_id),v=row.fact_value;if(seen.has(id)){rates.delete(id);continue;}seen.add(id);if(/^[A-Z0-9]{7}$/.test(id)&&v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=0&&Number(v)<=100)rates.set(id,Number(v));}
     }return rates;
    };
    try{
     const [d,rates]=await Promise.all([directory(),sort==='september_participation_rate'?readRates():Promise.resolve(new Map<string,number>())]);
     const marks=sort==='promotion_designation'?projectRemoteSchoolDesignations2026(d.rows.map(r=>r.school_id),2).remoteSchoolDesignations2026??{}:{};
     const value=(r:any)=>sort==='promotion_designation'?(Object.hasOwn(marks,r.school_id)?1:null):(rates.get(r.school_id)??null);
     d.rows.sort((a,b)=>{const av=value(a),bv=value(b);if(av===null&&bv!==null)return 1;if(bv===null&&av!==null)return -1;if(av!==null&&bv!==null&&av!==bv)return (av-bv)*(direction==='asc'&&sort!=='promotion_designation'?1:-1);return String(a.school_name).localeCompare(String(b.school_name),'ko')||a.school_id.localeCompare(b.school_id);});
     const ids=d.rows.slice(pagination*20,pagination*20+20).map(r=>r.school_id);
     const hydrated=ids.length?await admin.from(d.table).select(fields).in('school_id',ids):{data:[],error:null};
     if(hydrated.error||!Array.isArray(hydrated.data)||hydrated.data.length!==ids.length)throw Error('DIRECTORY_CHANGED');
     const byId=new Map(hydrated.data.map((r:any)=>[r.school_id,r]));
     if(ids.some(id=>!byId.has(id)))throw Error('DIRECTORY_CHANGED');
     const current=await check(req);
     if(!current||Number(current.access_level)!==2)return send({error:'ACCESS_DENIED'},403,origin);
     return send({schools:ids.map(id=>byId.get(id)),total:d.total,page:pagination,sort,direction:sort==='promotion_designation'?'desc':direction,nulls:'last'},200,origin);
    }catch(e){console.warn('protected_rank_unavailable');return send({error:'RANKED_SEARCH_UNAVAILABLE'},503,origin);}
   }

   // Level access is checked above, before any cached school record is fetched.
   // The RLS-protected cache contains only fields from the approved public sort view.
   // On cache read errors, preserve the original verified query as the fallback.
   if(sort==='beagu_percentile_mean'||sort==='beagu_percentile_2026'){
    const tier=Number(session.access_level);
    const {data:ranked,error}=await admin.rpc('beagu_school_percentile_rank_v12306',{p_keyword:searchText,p_region:region,p_office:office,p_sort:sort,p_direction:direction,p_page:pagination,p_level:tier});
    if(error||!ranked||!Array.isArray(ranked.schools)||!Number.isSafeInteger(ranked.total)||ranked.total<0||ranked.schools.length!==Math.max(0,Math.min(20,ranked.total-pagination*20)))return send({error:'RANKED_SEARCH_UNAVAILABLE'},503,origin);
    const ids=new Set<string>();
    for(const r of ranked.schools){
     if(!r||typeof r.school_id!=='string'||!(/^[A-Z0-9]{7}$/.test(r.school_id))||ids.has(r.school_id)||!Object.hasOwn(r,sort)||(r[sort]!==null&&(typeof r[sort]!=='number'||!Number.isFinite(r[sort])||r[sort]<0||r[sort]>100))||(sort==='beagu_percentile_mean'&&(!Number.isInteger(r.mean_year_count)||r.mean_year_count<0||r.mean_year_count>3||((r[sort]===null)!==(r.mean_year_count===0)))))return send({error:'RANKED_SEARCH_UNAVAILABLE'},503,origin);
     ids.add(r.school_id);
    }
    const fields=['school_id','school_name','sido','sido_standard','support_office','address','establishment','school_kind','status','beagu_percentile_2025','student_count','student_reference_year','junior_teacher_ratio','male_teacher_ratio','view_count',sort,...(sort==='beagu_percentile_mean'?['mean_year_count']:[]),...(tier===2?['housing_price_won']:[])];
    const schools=ranked.schools.map((r:any)=>Object.fromEntries(fields.filter(k=>Object.hasOwn(r,k)).map(k=>[k,r[k]])));
    return send({schools,total:ranked.total,page:pagination,sort,direction,nulls:'last'},200,origin);
   }
   if(sort==='like_count'){
    const {data:ranked,error:rankError}=await admin.rpc('beagu_school_like_search_v1',{p_keyword:searchText,p_region:region,p_office:office,p_direction:direction,p_page:pagination});
    if(rankError||!Array.isArray(ranked?.schools))return send({error:'RANKED_SEARCH_UNAVAILABLE'},503,origin);
    const ids=ranked.schools.map((r:any)=>r.school_id);
    if(!ids.length)return send({schools:[],total:ranked.total,page:pagination,sort,direction},200,origin);
    const hydrate=(table:string)=>admin.from(table).select('school_id,school_kind,beagu_percentile_2025,student_count,student_reference_year,junior_teacher_ratio,male_teacher_ratio,view_count'+(Number(session.access_level)>=2?',housing_price_won':'')).in('school_id',ids);
    let result=await hydrate('beagu_lv1_school_sort_cache_v1');
    if(result.error)result=await hydrate('beagu_lv1_school_sort_index');
    if(result.error)return send({error:'RANKED_SEARCH_UNAVAILABLE'},503,origin);
    const map=new Map((result.data||[]).map((r:any)=>[r.school_id,r]));
    return send({schools:ranked.schools.map((r:any)=>({...r,...(map.get(r.school_id)||{})})),total:ranked.total,page:pagination,sort,direction},200,origin);
   }
   const rankedQuery=(table:string)=>{
     let query=admin.from(table)
       .select('school_id,school_name,sido,sido_standard,support_office,address,establishment,school_kind,status,beagu_percentile_2025,student_count,student_reference_year,junior_teacher_ratio,male_teacher_ratio,view_count'+(Number(session.access_level)>=2?',housing_price_won':''),{count:'exact'});
     if(searchText)query=query.ilike('school_name','%'+searchText.replace(/[%_\\]/g,'')+'%');
     if(region)query=query.eq('sido_standard',region);
     if(office)query=query.eq('support_office',office);
     const ascending=direction==='asc';
     let sorted=query.order(sort,{ascending,nullsFirst:false});
     if(sort!=='school_name')sorted=sorted.order('school_name',{ascending:true,nullsFirst:false});
     return sorted.order('school_id',{ascending:true}).range(pagination*20,pagination*20+19);
   };
   let {data,count,error}=await rankedQuery('beagu_lv1_school_sort_cache_v1');
   if(error){
     console.warn('lv1_school_sort_cache_unavailable',error.code||'read_failed');
     ({data,count,error}=await rankedQuery('beagu_lv1_school_sort_index'));
   }
   if(error)return send({error:'RANKED_SEARCH_UNAVAILABLE'},503,origin);
   return send({schools:data||[],total:count||0,page:pagination,sort,direction,nulls:'last'},200,origin);
  }

  const id=String(body.schoolId||'');
  if(!/^[A-Z0-9]{7}$/.test(id))return send({error:'INVALID_SCHOOL'},400,origin);
  const verifiedLevel=Number(session.access_level);
  const level=body.viewLevel===undefined?verifiedLevel:body.viewLevel;
  if(typeof level!=='number'||![1,2].includes(level)||level>verifiedLevel)return send({error:'ACCESS_DENIED'},403,origin);
  const scope=body.scope===undefined?'full':body.scope;
  if(typeof scope!=='string'||!['full','latest','history'].includes(scope))return send({error:'INVALID_SCHOOL_SCOPE'},400,origin);
  // The existing endpoint and session gates serve each section independently.
  // A latest read never enters the historical query path; history never reads 2026.
  const readHistory=async()=>{
  const [legacy,metrics,catalog,curated2025]=await Promise.all([
   level===2?admin.from('beagu_level_data').select('survey_year,access_level,summary,release_status').eq('school_id',id).eq('release_status','approved').lt('survey_year',2026).order('survey_year').limit(20):Promise.resolve({data:[],error:null}),
   admin.from('beagu_release_metrics_v2').select('survey_year,question_id,access_level,value,release_version,approval_status,privacy_status,identity_reviewed,question_reviewed,small_cell_reviewed,differencing_reviewed,approved_at,approved_by,approval_evidence').eq('school_id',id).eq('approval_status','APPROVED').lt('survey_year',2026).lte('access_level',level).order('release_version',{ascending:false}).limit(1000),
   references.read('verified-catalog',()=>admin.from('beagu_metric_catalog').select('*').eq('verified',true).limit(1000)),
   admin.from('beagu_level_data').select('survey_year,access_level,respondents,summary,release_status')
     .eq('school_id',id).eq('survey_year',2025).eq('access_level',1)
     .eq('release_status','approved').limit(1)
  ]);
  if(legacy.error||metrics.error||catalog.error||curated2025.error)return send({error:'DATA_UNAVAILABLE'},503,origin);
  const rows=legacyRows(legacy.data||[],level);
  const safe=releaseMetrics(metrics.data||[],catalog.data||[],level,false)
    .filter((m:any)=>m.year!==2026&&
      !(level===1&&m.year<2025&&m.key==='percentile'));
  // School facts are independently reviewed, not teacher survey observations.
  // Return only per-tier, per-year allowlisted facts from the server after validating session.
  const [officialNumbers, officialCategories]=await Promise.all([
    admin.from('beagu_school_report_official_facts')
      .select('survey_year,fact_key,label,fact_value,unit,source_year')
      .eq('school_id',id).eq('review_status','APPROVED').limit(100),
    admin.from('beagu_school_report_official_categories')
      .select('survey_year,fact_key,label,fact_value,reference_year')
      .eq('school_id',id).eq('review_status','APPROVED').limit(30)
  ]);
  if(officialNumbers.error||officialCategories.error)return send({error:'DATA_UNAVAILABLE'},503,origin);

  // These are pre-aggregated APPROVED official school facts only. The view is
  // service-role restricted: never query teacher responses or raw files.
  const historyErrors:Record<string,string>={};
  const comparison=async(name:string,read:()=>PromiseLike<any>)=>{
    try{
      const result=await read();
      if(!result.error)return result;
    }catch(_){/* Optional comparison transport failures are section-local. */}
    historyErrors[name]='COMPARISON_DATA_UNAVAILABLE';
    return {data:null,error:true};
  };
  const [schoolRegion,nationalRegionalNumbers,nationalRegionalCategories,domainReferences]=await Promise.all([
    comparison('region',()=>admin.from('schools').select('sido_standard').eq('school_id',id).maybeSingle()),
    comparison('officialNumbers',()=>references.read('official-number-comparisons',()=>admin.from('beagu_official_numeric_comparisons')
      .select('survey_year,source_year,fact_key,scope,region,average_value')
      .in('survey_year',[2024,2025]).limit(1000))),
    comparison('officialCategories',()=>references.read('official-category-comparisons',()=>admin.from('beagu_official_category_comparisons')
      .select('survey_year,reference_year,fact_key,scope,region,mode_value')
      .in('survey_year',[2024,2025]).limit(600))),
    comparison('domains',()=>references.read('domain-comparisons-2025',()=>admin.from('beagu_2025_domain_comparisons_v1')
      .select('domain_label,scope,region,average_value').limit(160)))
  ]);
  const schoolSido=String(schoolRegion.data?.sido_standard||'');
  const domainIndex=new Map<string,{national?:string;regional?:string}>();
  for(const row of domainReferences.data||[]){
    const label=String(row.domain_label||''),scope=String(row.scope||'');
    const region=String(row.region||''),value=Number(row.average_value);
    if(!label||!Number.isFinite(value)||value<0||value>100||
       !(scope==='national'||(scope==='regional'&&schoolSido&&region===schoolSido)))continue;
    const item=domainIndex.get(label)||{};
    const score=value.toLocaleString('ko-KR',{maximumFractionDigits:2})+'점';
    if(scope==='national')item.national=score;
    else item.regional=score;
    domainIndex.set(label,item);
  }
  const index=new Map<string,{national?:unknown;regional?:unknown}>();
  const put=(y:number,year:number,k:string,scope:string,region:string,v:unknown)=>{
    if(scope!=='national'&&!(scope==='regional'&&schoolSido&&region===schoolSido))return;
    const key=[y,year,k].join(':');
    const found=index.get(key)||{};
    if(scope==='national')found.national=v;
    else found.regional=v;
    index.set(key,found);
  };
  for(const m of nationalRegionalNumbers.data||[])
    put(Number(m.survey_year),Number(m.source_year),String(m.fact_key),String(m.scope),String(m.region),m.average_value);
  for(const m of nationalRegionalCategories.data||[])
    put(Number(m.survey_year),Number(m.reference_year),String(m.fact_key),String(m.scope),String(m.region),m.mode_value);
  const presentNumber=(v:unknown,unit:string)=>{
    const n=Number(v);
    return v!==null&&v!==undefined&&Number.isFinite(n)
      ?n.toLocaleString('ko-KR',{maximumFractionDigits:2})+unit:null;
  };
  const presentCategory=(key:string,v:unknown)=>{
    if(typeof v!=='string')return null;
    if(key==='milk_lunch')return v==='O'||v==='X'?v:null;
    if(key==='meal_place')return v==='식당+교실'?'식당·교실 병행':v;
    return v;
  };

  const basicKeys=new Set(['students','teachers','classes','students_per_class','establishment_type']);
  const detailedKeys=new Set([
    'vice_principals','lead_teachers','classrooms','gym_spaces','cafeterias',
    'teacher_support_spaces','land_area','playground_area','admin_employees',
    'school_employees','meal_place','milk_lunch','junior_teacher_ratio','male_teacher_ratio'
  ]);
  const vettedCategories:Record<string,Set<string>>={
    establishment_type:new Set(['국립','공립','사립']),
    meal_place:new Set(['식당','교실','식당+교실']),
    milk_lunch:new Set(['O','X'])
  };
  const officialPosRpc=await admin.rpc('beagu_official_position',{p_school_id:id});
  const officialPosMap=new Map<string,{officeAvg:unknown;sizeAvg:unknown;sizeBand:string|null}>();
  for(const it of ((officialPosRpc.data as any)?.items||[])){
    if(it?.fact_key)officialPosMap.set(String(it.fact_key),{officeAvg:it.office_avg,sizeAvg:it.size_avg,sizeBand:it.size_band||null});
  }
  const facts:Array<{year:number;access_level:number;summary:{metrics:Array<{label:string;value:string;group:string;factKey:string;schoolOnly:boolean;nationalAverage?:string|null;regionalAverage?:string|null;officeAverage?:string|null;similarAverage?:string|null;sizeBand?:string|null;comparisonKind?:string;referenceYear?:number}>}}>= [];
  const addFact=(year:number,fact_key:string,label:string,value:string,sourceYear:number,unit:string,category:boolean)=>{
    if(![2024,2025].includes(year)||!/^.{1,60}$/.test(label)||!/^.{1,60}$/.test(value)||/[<>\r\n]/.test(label+value))return;
    // Unified Lv.1: approved official school facts only, never raw teacher surveys.
    const required=['district_housing_price_mean','september_participation_rate'].includes(fact_key)?2:(basicKeys.has(fact_key)||detailedKeys.has(fact_key))?1:99;
    if(required>level)return;
    let bucket=facts.find(x=>x.year===year&&x.access_level===required);
    if(!bucket){bucket={year,access_level:required,summary:{metrics:[]}};facts.push(bucket)}
    const compare=index.get([year,sourceYear,fact_key].join(':'))||{};
    const fmt=category?(v:unknown)=>presentCategory(fact_key,v):(v:unknown)=>presentNumber(v,unit);
    // These are school-level facts, not meaningful nationwide/regional comparisons.
    const schoolOnly=new Set(['establishment_type','vice_principals','lead_teachers','meal_place','milk_lunch']).has(fact_key);
    bucket.summary.metrics.push({
      label,value,group:'편집본 공식 학교정보',factKey:fact_key,schoolOnly,
      nationalAverage:schoolOnly?null:fmt(compare.national),regionalAverage:schoolOnly?null:fmt(compare.regional),
      officeAverage:schoolOnly||category?null:fmt(officialPosMap.get(fact_key)?.officeAvg),
      similarAverage:schoolOnly||category?null:fmt(officialPosMap.get(fact_key)?.sizeAvg),
      sizeBand:officialPosMap.get(fact_key)?.sizeBand||null,
      comparisonKind:schoolOnly?undefined:(category?'mode':'average'),referenceYear:sourceYear
    });
  };
  for(const fact of officialNumbers.data||[]){
    const n=Number(fact.fact_value),y=Number(fact.survey_year);
    const cap=String(fact.fact_key)==='district_housing_price_mean'?10000000000:10000000;
    if(!Number.isFinite(n)||n<0||n>cap)continue;
    const unit=typeof fact.unit==='string'&&fact.unit.length<=5?fact.unit:'';
    const k=String(fact.fact_key);
    if(k==='september_participation_rate'&&(level!==2||y!==2025||Number(fact.source_year)!==2023||unit!=='%'||fact.fact_value==null||n>100))continue;
    // Missing values are never treated as X.
    if(k==='vice_principals'){
      if(Number.isInteger(n))addFact(y,k,'교감 2인 이상',n>=2?'O':'X',Number(fact.source_year),'',false);
    }else if(k==='lead_teachers'){
      if(Number.isInteger(n))addFact(y,k,'수석교사 유무',n>=1?'O':'X',Number(fact.source_year),'',false);
    }else{
      addFact(y,k,String(fact.label),n.toLocaleString('ko-KR',{maximumFractionDigits:2})+unit,Number(fact.source_year),unit,false);
    }
  }
  for(const fact of officialCategories.data||[]){
    const key=String(fact.fact_key),value=String(fact.fact_value);
    if(!vettedCategories[key]?.has(value))continue;
    const normalized=presentCategory(key,value);
    if(normalized!==null)addFact(Number(fact.survey_year),key,String(fact.label),normalized,Number(fact.reference_year),'',true);
  }
  // Return only the reviewed most-frequently-selected option for each school
  // and question, never the option distribution, percentages, sample size, raw
  // answers, or respondent metadata. Lv.1 session verification is required.
  const {data:verifiedSchoolModes,error:modeError}=await admin
    .from('beagu_verified_school_question_distributions_v1')
    .select('survey_year,question_id,mode_option,review_policy')
    .eq('school_id',id).eq('release_status','APPROVED_AGGREGATE_ONLY')
    .in('survey_year',[2023,2024]).limit(100);
  if(modeError)return send({error:'SCHOOL_MODES_UNAVAILABLE'},503,origin);
  const modeIndex=new Map<string,{year:number,questionId:string,modeOption:string}>();
  const safeMode=(value:unknown):value is string =>
    typeof value==='string'&&value.trim().length>0&&value.length<=180&&
    !/[<>\r\n]/.test(value)&&!/@|https?:\/\/|(?:^|\D)01[016789]-?\d{3,4}-?\d{4}(?:\D|$)/i.test(value);
  for(const record of verifiedSchoolModes||[]){
    const year=Number(record.survey_year),qid=String(record.question_id||'');
    if(![2023,2024].includes(year)||!/^Q\d{2}$/.test(qid)||
       record.review_policy!=='N10_CELL3_PATTERNS5_STRICT_MATCH'||
       !safeMode(record.mode_option)||!historicalChoice(year,qid,record.mode_option))continue;
    modeIndex.set(year+':'+qid,{year,questionId:qid,modeOption:historicalChoice(year,qid,record.mode_option)!});
  }

  // Owner-authorized 1+ historical closed-choice aggregates. Keep the
  // distributions inside the DB and return only an approved mode label.
  const {data:ownerHistory,error:ownerHistoryError}=await admin
    .from('beagu_school_question_aggregates_v2')
    .select('survey_year,questions,review_status')
    .eq('school_id',id).eq('review_status','OWNER_AUTHORIZED_CLOSED_CHOICE')
    .in('survey_year',[2023,2024,2025]).limit(3);
  if(ownerHistoryError)return send({error:'SCHOOL_HISTORY_UNAVAILABLE'},503,origin);
  for(const record of ownerHistory||[]){
    const year=Number(record.survey_year);
    if(![2023,2024,2025].includes(year)||record.review_status!=='OWNER_AUTHORIZED_CLOSED_CHOICE'||
       !Array.isArray(record.questions)||record.questions.length>50)continue;
    for(const question of record.questions){
      const qid=String(question?.questionId||'');
      const mode=question?.modeOption;
      if(!/^Q\d{2}$/.test(qid)||!safeMode(mode)||!historicalChoice(year,qid,mode)||
         !Number.isInteger(question?.validRows)||question.validRows<1)continue;
      modeIndex.set(year+':'+qid,{year,questionId:qid,modeOption:historicalChoice(year,qid,mode)!});
    }
  }
  // A 2025 checkbox question receives a school mode only when every included
  // source choice was matched and one choice alone has the highest frequency.
  // Unverified options and ties remain excluded. Require the already reviewed
  // owner-authorized 2025 school/year as an independent release gate.
  if(ownerHistory?.some(row=>row.survey_year===2025&&
       row.review_status==='OWNER_AUTHORIZED_CLOSED_CHOICE')){
    const {data:supplement,error:supplementError}=await admin
      .from('beagu_school_question_modes_supplement_v1')
      .select('survey_year,question_id,mode_option,review_status')
      .eq('school_id',id).eq('survey_year',2025)
      .eq('review_status','SOURCE_VERIFIED_UNIQUE_MODE').limit(3);
    if(supplementError)return send({error:'SCHOOL_MODES_UNAVAILABLE'},503,origin);
    for(const row of supplement||[]){
      const qid=String(row.question_id||'');
      if(!['Q03','Q04','Q30'].includes(qid)||!safeMode(row.mode_option)||!historicalChoice(2025,qid,row.mode_option))continue;
      if(!modeIndex.has('2025:'+qid))
        modeIndex.set('2025:'+qid,{year:2025,questionId:qid,modeOption:historicalChoice(2025,qid,row.mode_option)!});
    }
  }
  const schoolQuestionModes=[...modeIndex.values()].sort((a,b)=>
    a.year-b.year||a.questionId.localeCompare(b.questionId));

  // School-level union of checked options, with an owner-authorized 2025 parent
  // gate. No raw response combinations, counts, free text or distributions.
  const schoolQuestionSelections:{year:number;questionId:string;selectedOptions:string[]}[]=[];
  if(ownerHistory?.some(row=>row.survey_year===2025&&
       row.review_status==='OWNER_AUTHORIZED_CLOSED_CHOICE')){
  const checkboxAllowed:Record<string,Set<string>>={
    Q03:new Set(["강사 채용 및 강사 급여 관리","교과서 구입","기초생활수급자 통신비 지원","물품 구입(컴퓨터 부속품, 프린터 토너 등)","민방위훈련","방과후 자유수강권 관리","안함","업무 메신저 및 학교 홈페이지 관리","예산 품의","유무선네트워크 및 전산실 관리","잘 모름","잘모름","정보공시","정보기기(태블릿, PC, TV) 관리(불용처리 포함)","평생교육","하드디스크 파기 작업","학운위 운영","CCTV 관리"]),
    Q04:new Set(["교장선생님 훈화말씀이 있는 전교생 아침조회(교실방송)","교장선생님 훈화말씀이 있는 전교생 아침조회(운동장 또는 강당/체육관)","그 밖의 학부모 초청 행사","바자회","수련회","수학여행","안함","운동회","축제","학부모 공개수업","학생회선거","학예회"])
  };
    const {data:checked,error:checkboxError}=await admin
      .from('beagu_school_checkbox_choices_v1')
      .select('survey_year,question_id,selected_options,review_status')
      .eq('school_id',id).eq('survey_year',2025)
      .eq('review_status','SOURCE_VERIFIED_MULTI_SELECTION').limit(2);
    if(checkboxError)return send({error:'SCHOOL_CHECKBOX_UNAVAILABLE'},503,origin);
    for(const record of checked||[]){
      const questionId=String(record.question_id||'');
      if(record.survey_year!==2025||!checkboxAllowed[questionId]||
         !Array.isArray(record.selected_options)||
         record.selected_options.length<1||record.selected_options.length>24)continue;
      const selected=record.selected_options;
      const safeSelected=[...new Set(selected.filter((v:unknown)=>safeMode(v)&&checkboxAllowed[questionId].has(v as string)).map((v:string)=>historicalChoice(2025,questionId,v)).filter((v:unknown)=>typeof v==='string'))] as string[];
      if(safeSelected.length)schoolQuestionSelections.push({year:2025,questionId,selectedOptions:safeSelected});
    }
  }


  // 2025 legacy public-release whitelist explicitly authorizes curated domain
  // scores for >=1 source observation. This is NOT permission to expose the
  // teacher's raw choices, free text, counts, or sensitive survey columns.
  // Owner authorization alone is not proof of every respondent's specific
  // publication consent. Review rights and reidentification risk separately.
  const approvedDomainLabels=new Set([
    '학생·학부모 문화','교직원 문화','조직운영','업무부하',
    '교직관행','체험학습 관행','복무관행','학교환경'
  ]);
  const curatedRows:(Record<string,unknown>)[]=[];
  // Server-held 2025 five-band percentile (BURDEN-RANK-2, 2025-CURATED). Optional.
  const rank2025Read=await Promise.resolve(admin.rpc('beagu_domain2025_rank_read_v1',{p_school_id:id})).catch(()=>null);
  const rank2025Items=(rank2025Read as any)?.data?.school_id===id&&(rank2025Read as any)?.data?.items&&typeof (rank2025Read as any).data.items==='object'&&!Array.isArray((rank2025Read as any).data.items)?(rank2025Read as any).data.items:null;
  for(const item of curated2025.data||[]){
    const r=item as Record<string,any>;
    const quality=r.summary?.quality?.release_gate_20261027;
    const release=r.summary?.public_release_v1;
    if(r.survey_year!==2025||r.access_level!==1||r.release_status!=='approved'||
       !Number.isInteger(r.respondents)||r.respondents<1||
       quality?.status!=='APPROVED_SANITIZED_LEGACY_VIEW'||
       quality?.approved_for_public_api!==true||
       quality?.public_approval_scope!=='ONLY_PUBLIC_RELEASE_V1_WHITELIST'||
       quality?.privacy_restriction!=='NO_RAW_QUESTION_VALUES_NO_FREE_TEXT_NO_PERSONAL_IDENTIFIERS'||
       !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(quality?.owner_authorized_on||''))||
       release?.release_format!=='DOMAIN_AGGREGATES_ONLY'||
       !Array.isArray(release.metrics))continue;
    const emitted=new Set<string>();
    const metrics=[];
    for(const source of release.metrics){
      const label=source?.label,value=source?.value;
      if(typeof label!=='string'||!approvedDomainLabels.has(label)||emitted.has(label)||
         typeof value!=='string'||!/^(?:100(?:\.0)?|[1-9]?\d(?:\.\d)?|0(?:\.0)?)점$/.test(value))continue;
      const numeric=Number(value.slice(0,-1));
      if(!Number.isFinite(numeric)||numeric<0||numeric>100)continue;
      emitted.add(label);
      const compare=domainIndex.get(label)||{};
      const rank=rank2025Items?.[label];
      const comparison=rank?buildDomainComparison({year:2025,edition:'2025-CURATED',school:id,label,value:numeric,level:1,sizeYear:2024,rank}):null;
      metrics.push({label,value,group:'2025년 조사 영역별 점수 · 응답 표본 참고',...(comparison?{comparison}:{}),
        regionalAverage:compare.regional||null,nationalAverage:compare.national||null,
        comparisonKind:'average',referenceYear:2025});
    }
    if(metrics.length)curatedRows.push({year:2025,access_level:1,summary:{metrics}});
  }
  rows.push(...curatedRows);

  // A single verified participation record can mark a school-year as "participated".
  // Never return the response count, the teacher's choice, or any unrestricted metric.
  // The legacy 2023/2024 summaries do not contain verified respondent counts.
  const {data:participationRows,error:participationError}=await admin
    .from('beagu_level_data')
    .select('survey_year')
    .eq('school_id',id)
    .eq('release_status','approved')
    .eq('survey_year',2025)
    .gte('respondents',1)
    .limit(4);
  if(participationError)return send({error:'PARTICIPATION_STATUS_UNAVAILABLE'},503,origin);
  const participationYears=[...new Set((participationRows||[])
    .map((r:any)=>Number(r.survey_year)).filter((y:number)=>y===2025))];
  rows.push(...facts);
  for(const year of [...new Set(safe.map((m:any)=>m.year))]){
   rows.push({year,access_level:year===2026?1:2,summary:{metrics:safe.filter((m:any)=>m.year===year)}});
  }
  return {rows,schoolQuestionModes,schoolQuestionSelections,participationYears,
    historyStatus:Object.keys(historyErrors).length?'PARTIAL':'OK',historyErrors};
  };
  let history:Record<string,unknown>={};
  if(scope!=='latest'){
    // There are no session or registered-edition reads inside readHistory.
    // Keep transport failures in that section; authorization failures stay fatal.
    const result=await readHistory().catch(()=>send({error:'DATA_UNAVAILABLE'},503,origin));
    // Preserve the legacy full-school failure contract for core history reads.
    // Only optional comparison failures are partial; latest reads skip both.
    if(result instanceof Response)return result;
    history=result;
  }
  // Recheck the session after historical work. Read the registered 2026
  // edition last so slow historical lookups cannot prolong an old snapshot.
  const latestSession=await check(req);
  if(!latestSession)return send({error:'AUTH_REQUIRED'},401,origin);
  if(Number(latestSession.access_level)<level||latestSession.identity_visitor_id!==session.identity_visitor_id||latestSession.identity_campaign!==session.identity_campaign)return send({error:'ACCESS_DENIED'},403,origin);
  if(scope==='history')return send({school_id:id,level,scope,...history},200,origin);
  // No automatic survey fallback: the registered manual edition is the sole 2026 survey source.
  let edited=level===2?await admin.rpc('beagu_2026_school_geography_read_v1',{p_school_id:id}):await admin.rpc('beagu_2026_edited_read_v1',{p_ids:[id],p_level:level});
  if(level===2&&edited.error?.code==='PGRST202')edited=await admin.rpc('beagu_2026_edited_read_v1',{p_ids:[id],p_level:2});
  if(edited.error||!edited.data)return send({error:'EDITED_DATA_UNAVAILABLE'},503,origin);
  if(typeof edited.data.active!=='boolean'||!edited.data.schools||typeof edited.data.schools!=='object'||Array.isArray(edited.data.schools)||Object.keys(edited.data.schools).some(schoolId=>schoolId!==id))return send({error:'EDITED_DATA_UNAVAILABLE'},503,origin);
  const finalRow=edited.data.active===true?edited.data.schools?.[id]:null;
  const schoolQuestionResults2026=filterEdited2026Results(finalRow?.questions).filter(q=>!['Q31','Q50','Q51'].includes(q.questionId));
  const schoolGeography2026:any=level===2&&geographyRegions2026.includes(edited.data.geographyRegion)&&Array.isArray(edited.data.geography)?{year:2026,region:edited.data.geographyRegion,items:safeGeography2026(edited.data.geography,edited.data.geographyRegion)}:null;
  if(schoolGeography2026){
    // Eight-band school-size comparison for the school's own size band (optional).
    const sizeRead=await Promise.resolve(admin.rpc('beagu_2026_size_geography_read_v1',{p_school_id:id})).catch(()=>null);
    const sz=(sizeRead as any)?.data;
    if(sz&&typeof sz.sizeBand==='string'&&Array.isArray(sz.comparisons)){
      try{
        const szItems=safeGeography2026(sz.comparisons,sz.sizeBand);
        for(const [q,it] of Object.entries(szItems)){
          const reg=(it as any)?.regional;
          if(reg)schoolGeography2026.items[q]={...(schoolGeography2026.items[q]||{}),similarSize:{...reg,sizeBand:sz.sizeBand}};
        }
        schoolGeography2026.sizeBand=sz.sizeBand;
      }catch(_){/* size comparison is optional; national and regional rows remain */}
    }
  }
  if(scope==='latest'&&body.domainFormula==='2026-DOMAIN-Q50-BURDEN-R4'&&presentedDigest&&finalRow&&
     (schoolQuestionResults2026.length>0||Number.isFinite(finalRow.percentile))){
   const domains26=await readDomains26(admin,id,level,presentedDigest).catch(()=>null);
   if(domains26)history.domains26=domains26;
  }
  // An authorization revoked while the registered edition is in flight cannot
  // publish its response, even when the earlier session check succeeded.
  const finalSession=await check(req);
  if(!finalSession)return send({error:'AUTH_REQUIRED'},401,origin);
  if(Number(finalSession.access_level)<level||finalSession.identity_visitor_id!==session.identity_visitor_id||finalSession.identity_campaign!==session.identity_campaign)return send({error:'ACCESS_DENIED'},403,origin);
  return send({school_id:id,level,scope,...history,schoolQuestionResults2026,schoolGeography2026,edited2026:edited.data.active===true,editedPercentile:finalRow?.percentile??null},200,origin);
 }catch(err){if(err instanceof Error&&err.message==='AUTH_CHECK_UNAVAILABLE')return send({error:'AUTH_CHECK_UNAVAILABLE'},503,origin);console.error('beagu-level-api error',err instanceof Error?err.name:'Error');return send({error:'INTERNAL_ERROR'},500,origin);}
 finally{releaseActor?.();releaseRead?.();releaseToken?.();}
});

