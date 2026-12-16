const statuses={INVALID_REQUEST:400,AUTH_REQUIRED:401,PERSONAL_LEVEL_REQUIRED:403,SCHOOL_NOT_FOUND:404,SUBSCRIPTION_LIMIT:409};
const actions={school_subscription_list:'list',school_subscription_add:'add',school_subscription_remove:'remove'};
export const isSchoolSubscriptionAction=action=>typeof action==='string'&&Object.hasOwn(actions,action);
export function createSchoolSubscription({admin,hash}){
 return async(body,token)=>{
  const fail=(error,status)=>({body:{error},status});
  if(!isSchoolSubscriptionAction(body?.action))return fail('INVALID_REQUEST',400);
  const action=actions[body.action],isList=action==='list';
  if(Object.keys(body).some(k=>k!=='action'&&(isList||k!=='schoolId'))||
   (!isList&&(typeof body.schoolId!=='string'||!/^[A-Z0-9]{7}$/.test(body.schoolId))))return fail('INVALID_REQUEST',400);
  if(!/^[a-f0-9]{64}$/.test(token||''))return fail('AUTH_REQUIRED',401);
  const {data,error}=await admin.rpc('beagu_school_subscription_v1',{
   p_action:action,p_token_hash:await hash(token),p_school_id:isList?null:body.schoolId
  });
  if(error||!data)return fail('SUBSCRIPTIONS_UNAVAILABLE',503);
  if(data.error)return Object.hasOwn(statuses,data.error)?fail(data.error,statuses[data.error]):fail('SUBSCRIPTIONS_UNAVAILABLE',503);
  if(!Array.isArray(data.schools))return fail('SUBSCRIPTIONS_UNAVAILABLE',503);
  return {body:{schools:data.schools.map(({id,name})=>({id,name}))},status:200};
 };
}
