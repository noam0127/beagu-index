/* Home-only public aggregate. This deliberately has no session or access-level input.
 * An exact multi-year mean plus already public old values can reveal the new value;
 * the mean is a publication decision, not a secrecy boundary. Approved home release.
 */
export const HOME_FEED_MEAN_ACTION='public_home_feed_means';
export const HOME_FEED_MEAN_METHOD='available-year-mean-then-school-mean';
const provinces=new Set(['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주']);
const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const keys=(x,wanted)=>object(x)&&Object.keys(x).length===wanted.length&&wanted.every(k=>Object.hasOwn(x,k));
export const validHomeSchoolId=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
export function validHomeRegionId(id){
 if(id==='national')return true;
 if(typeof id!=='string')return false;
 const p=id.split('\u001f'),office=p[1];
 return p.length===2&&provinces.has(p[0])&&typeof office==='string'&&office.length<=120&&office.trim()===office&&!/[\u0000-\u001f\u007f]/.test(office)&&(!office||office.endsWith('교육지원청'));
}
export function parseHomeFeedMeanRequest(body){
 if(!object(body)||body.action!==HOME_FEED_MEAN_ACTION||Object.keys(body).some(k=>!['action','schoolIds','regionIds'].includes(k)))return null;
 const schoolIds=Object.hasOwn(body,'schoolIds')?body.schoolIds:[],regionIds=Object.hasOwn(body,'regionIds')?body.regionIds:[];
 if(!Array.isArray(schoolIds)||!Array.isArray(regionIds)||schoolIds.length>20||regionIds.length>6||schoolIds.length+regionIds.length<1||schoolIds.some(id=>!validHomeSchoolId(id))||regionIds.some(id=>!validHomeRegionId(id))||new Set(schoolIds).size!==schoolIds.length||new Set(regionIds).size!==regionIds.length)return null;
 return Object.freeze({schoolIds:Object.freeze([...schoolIds]),regionIds:Object.freeze([...regionIds])});
}
function projectRows(rows,ids,school){
 if(!Array.isArray(rows)||rows.length!==ids.length)return null;
 const allowed=new Set(ids),seen=new Set(),out=new Map();
 for(const row of rows){
  if(!keys(row,['id','mean','years','schoolCount','status'])||!allowed.has(row.id)||seen.has(row.id)||!Array.isArray(row.years)||row.years.length>4||row.years.some((year,i)=>!Number.isInteger(year)||year<2023||year>2026||(i>0&&year<=row.years[i-1]))||!Number.isSafeInteger(row.schoolCount)||row.schoolCount<0||row.schoolCount>100000)return null;
  if(row.status==='missing'){
   if(row.mean!==null||row.years.length!==0||row.schoolCount!==0)return null;
  }else if(row.status==='ready'){
   if(typeof row.mean!=='number'||!Number.isFinite(row.mean)||row.mean<0||row.mean>100||row.years.length===0||row.schoolCount<1||(school&&row.schoolCount!==1))return null;
  }else return null;
  seen.add(row.id);
  out.set(row.id,Object.freeze({id:row.id,mean:row.mean,years:Object.freeze([...row.years]),schoolCount:row.schoolCount,status:row.status}));
 }
 return ids.map(id=>out.get(id));
}
export function projectHomeFeedMeans(data,scope){
 if(!keys(data,['schema','period','method','schools','regions'])||data.schema!==1||!Array.isArray(data.period)||data.period.length!==2||data.period[0]!==2023||data.period[1]!==2026||data.method!==HOME_FEED_MEAN_METHOD)return null;
 const schools=projectRows(data.schools,scope.schoolIds,true),regions=projectRows(data.regions,scope.regionIds,false);
 return schools&&regions?Object.freeze({schema:1,period:Object.freeze([2023,2026]),method:HOME_FEED_MEAN_METHOD,schools:Object.freeze(schools),regions:Object.freeze(regions)}):null;
}
// This is the actual public action, extracted so request validation, admission,
// RPC arguments and the returned projection can be tested without a live database.
export function createPublicHomeFeedMeanAction({admin,readAdmission}){
 return async function read(body,signal){
  const scope=parseHomeFeedMeanRequest(body);
  if(!scope)return {status:400,body:{error:'INVALID_HOME_FEED_SCOPE'}};
  const release=await readAdmission.acquire(signal);
  if(!release)return {status:503,body:{error:'READ_BUSY',retryAfterSeconds:2}};
  try{
   const {data,error}=await admin.rpc('beagu_home_feed_means_v1',{p_school_ids:scope.schoolIds,p_region_ids:scope.regionIds});
   const projection=error?null:projectHomeFeedMeans(data,scope);
   return projection?{status:200,body:projection}:{status:503,body:{error:'HOME_FEED_MEANS_UNAVAILABLE'}};
  }catch{
   return {status:503,body:{error:'HOME_FEED_MEANS_UNAVAILABLE'}};
  }finally{release();}
 };
}
