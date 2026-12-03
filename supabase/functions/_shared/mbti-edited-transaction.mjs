// Server-only integration adapter. No network unless caller injects real RPC.
import {prepareEditedRegistration} from './mbti-edited-source.mjs';
const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
export async function registerEditedWithMbti({actor,session,input,comparisons=null,rpc}={}){
 if(!uuid(actor)||!uuid(session)||typeof rpc!=='function')throw Error('MBTI_REGISTRATION_AUTH');
 // Scope is from validated server matrix, not user-supplied eligibility. Aggregates remain OFF until separate approval.
 const projected=prepareEditedRegistration({...input,eligibleSchoolIds:input.matrix.slice(1).map(r=>r[0]),policy:{aggregateEnabled:false}});
 const {data,error}=await rpc('beagu_2026_edited_publish_mbti_r6e',{p_actor:actor,p_session:session,p_rows:projected.rows,p_comparisons:comparisons,p_draft:projected.mbtiDraft});
 if(error||data?.ok!==true||data.schools!==projected.verification.schools||!/^2026:[1-9]\d*:[1-9]\d*$/.test(data.edition)||Number(data.edition.split(':')[2])!==data.schools)throw Error('MBTI_REGISTRATION_REJECTED');
 return {ok:true,schools:data.schools,eligible:projected.verification.eligible,edition:data.edition};
}
export async function getEditedMbti({tokenHash,schoolIds,rpc}={}){
 if(typeof tokenHash!=='string'||!/^[a-f0-9]{64}$/.test(tokenHash)||!Array.isArray(schoolIds)||schoolIds.length<1||schoolIds.length>20||new Set(schoolIds).size!==schoolIds.length||schoolIds.some(x=>typeof x!=='string'||!/^[A-Z0-9]{7}$/.test(x))||typeof rpc!=='function')return null;
 const {data,error}=await rpc('beagu_2026_edited_mbti_read_r6e',{p_token_sha256:tokenHash,p_ids:schoolIds});
 if(error||!data||!['ready','not_registered'].includes(data.status))return null;
 // No browser-controlled level; only the SQL session gate can authorize the result.
 if(data.status==='not_registered')return {status:'not_registered'};
 if(![1,2].includes(data.level)||typeof data.edition!=='string'||!/^2026:[1-9]\d*:[1-9]\d*$/.test(data.edition)||!data.values||typeof data.values!=='object')return null;
 const values=Object.create(null);
 for(const id of schoolIds){
  const r=Object.hasOwn(data.values,id)?data.values[id]:null;
  if(r?.status!=='published'||r.schoolId!==id||r.year!==2026||r.edition!==data.edition||typeof r.type!=='string'||!/^[EI][SN][TF][JP]$/.test(r.type)||typeof r.asOf!=='string'||!/^2026-\d{2}-\d{2}$/.test(r.asOf)){values[id]={status:'not_published'};continue;}
  const safe={status:'published',type:r.type,schoolId:id,year:2026,edition:data.edition,asOf:r.asOf};
  if(data.level===2){
   if(!Array.isArray(r.axes)||r.axes.length!==4||!r.axes.every((a,i)=>a?.key===`Q${14+i}`&&Number.isFinite(a.value)&&Math.abs(a.value)>=.5&&Math.abs(a.value)<=2)){values[id]={status:'not_published'};continue;}
   const a=r.axes.map(x=>x.value);if(r.type!==(a[0]>0?'E':'I')+(a[2]>0?'S':'N')+(a[1]>0?'T':'F')+(a[3]>0?'P':'J')){values[id]={status:'not_published'};continue;}
   safe.axes=r.axes.map(a=>({key:a.key,value:a.value}));
  }
  values[id]=safe;
 }
 return {status:'ready',level:data.level,edition:data.edition,values};
}
