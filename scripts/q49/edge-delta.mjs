// Apply only to existing operator-held bundles after central review. No network or deployment.
import { createHash } from 'node:crypto';
const sha=s=>createHash('sha256').update(s).digest('hex');
function once(text,from,to){
 if(text.split(from).length!==2)throw Error('Source drift');
 return text.replace(from,()=>to);
}
export const ownerAdd=`  if(input.action==="q49_owner"){
    const step=input.step;
    if(typeof step!=="string"||!["preview","register","approve","retract"].includes(step)||
       Object.keys(input).some(k=>!["action","step","digest"].includes(k))||
       (step==="preview"?input.digest!==undefined:typeof input.digest!=="string"||!/^[a-f0-9]{64}$/.test(input.digest)))
      return send(origin,400,{error:"invalid_request"});
    const {data,error}=await db.rpc("beagu_q49_owner",{p_actor:actor,p_session:claims.session_id,
      p_action:step,p_digest:step==="preview"?null:input.digest});
    if(error||!data)return send(origin,409,{error:"q49_review_unavailable"});
    if(step==="preview"&&data.state==="EMPTY")return send(origin,200,{state:"EMPTY"});
    if(!["READY","PENDING","APPROVED","RETRACTED"].includes(data.state)||!Number.isSafeInteger(data.items)||
       !Number.isSafeInteger(data.schools)||data.schools<1||data.schools>1188||data.items<data.schools||
       data.items>2*data.schools||typeof data.digest!=="string"||!/^[a-f0-9]{64}$/.test(data.digest)||
       (step!=="preview"&&data.digest!==input.digest))return send(origin,409,{error:"invalid_receipt"});
    return send(origin,200,{state:data.state,items:data.items,schools:data.schools,digest:data.digest});
  }
`;
export const memberAdd=`    if (scope === 'latest' && body.q49Scope === 'school-2026-v1' && level === 2 && finalRow && presentedDigest && edited.data.active === true) {
      try {
        const {data:r,error}=await admin.rpc('beagu_q49_member_read',{p_school:id,p_token_hash:presentedDigest,p_level:level});
        if(!error && r?.status==='APPROVED' && r.id===id && r.scope==='school' && r.year===2026 && r.level===2 && r.edition==='2026:3847:1188'){
          const score=(v)=>Number.isFinite(v)&&v>=1&&v<=5?v:null;
          const satisfaction=score(r.satisfaction),stay=score(r.stay);
          const both=satisfaction!==null&&stay!==null?(satisfaction+stay)/2:null;
          const total=both!==null&&score(r.total)!==null&&Math.abs(both-r.total)<1e-10?both:null;
          if(satisfaction!==null||stay!==null)Object.assign(history,{editedEdition:r.edition,
            q49Rating:{year:2026,level:2,scope:'school',id,edition:r.edition,status:'APPROVED',satisfaction,stay,total}});
        }
      } catch { /* Unavailable means stay absent. Final session check still runs. */ }
    }
`;
const pins={
 'beagu-level-api':[98,'a91025e17eeb5cef157e7ef560d9b73737de2252add1d1bc6b05ad4403ece05e','05ce6ded99be269b7f3f9550927c7a3697cfa09f6205334a1443171c4d6cca5f'],
 'beagu-2026-review-admin':[44,'14c1d655d3680298bb74a904294f64d0b4a2db483d09e9a37d8841f31d0a4268','38d7e45b5a2d03f10599fcc80dd1afc2ae663b7e55051e94116cbf31f92e0b7f']
};
const gate='    // An authorization revoked while the registered edition is in flight cannot';
const owner='  if(input.action==="domain50_owner"){';
export function overlay(bundle){
 const p=pins[bundle.slug];
 const entries=bundle.files.filter(f=>f.name===bundle.slug+'/index.ts'||f.name.endsWith('/'+bundle.slug+'/index.ts'));
 if(!p||entries.length!==1||bundle.status!=='ACTIVE'||bundle.verify_jwt!==false||
   bundle.version!==p[0]||bundle.ezbr_sha256!==p[1]||sha(entries[0].content)!==p[2])throw Error('Baseline drift');
 const target=entries[0],src=target.content,admin=bundle.slug==='beagu-2026-review-admin';
 let next=src;
 if(admin){
   next=once(next,'if(!["domain50_owner",','if(!["q49_owner","domain50_owner",');
   next=once(next,owner,ownerAdd+owner);
   const check=next.indexOf('if(account.role!=="owner")',next.indexOf('// Review decisions'));
   if(check<0||check>=next.indexOf(ownerAdd))throw Error('Missing owner check');
 }else{
   next=once(next,gate,memberAdd+gate);
   if(next.indexOf('const finalSession = await check(req);',next.indexOf(memberAdd))<0)throw Error('Missing session check');
 }
 let reverse=once(next,admin?ownerAdd:memberAdd,'');
 if(admin)reverse=once(reverse,'if(!["q49_owner","domain50_owner",','if(!["domain50_owner",');
 const targetHash=admin?'d780a341fad7ad03322b22b2398d2774ec8d5372e911b1487ae7e43bd447ff15':'df6eb6642cc6a8ea3bede9628c48b4f90f4c46c3f00dcdbdf69cd6e35b6a47c8';
 if(sha(next)!==targetHash)throw Error('Unreviewed output');
 if(reverse!==src)throw Error('Non-reversible change');
 return bundle.files.map(f=>f===target?{...f,content:next}:f);
}
