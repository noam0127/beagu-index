/* Shared per-page snapshot reader. No counts or personal data. */
(function(root){
 'use strict';
 function rankMeta(row,verified){
  if(row?.is_new===true)return {kind:'new',text:'NEW',label:'신규 순위권 진입'};
  const d=row?.rank_shift;
  if(verified&&Number.isInteger(d)&&d!==0&&Math.abs(d)<=9)return {kind:d>0?'up':'down',text:(d>0?'▲ ':'▼ ')+Math.abs(d),label:'순위 '+Math.abs(d)+'계단 '+(d>0?'상승':'하락')};
  return null;
 }
 function sanitize(payload,verified){
  if(!payload||!Array.isArray(payload.schools)||!Array.isArray(payload.regions))throw Error('INVALID_RANKING');
  const meta=r=>({is_new:r.is_new===true,...(verified&&Number.isInteger(r.rank_shift)&&Math.abs(r.rank_shift)<=9?{rank_shift:r.rank_shift}:{})});
  const schools=payload.schools.filter(r=>r&&/^\d{7}$/.test(String(r.school_id))&&typeof r.school_name==='string'&&r.school_name.length>0&&r.school_name.length<=120).slice(0,10).map(r=>({school_id:String(r.school_id),school_name:r.school_name,region:typeof r.region==='string'?r.region.slice(0,60):'',...meta(r)}));
  const regions=payload.regions.filter(r=>r&&typeof r.region==='string'&&r.region.length>0&&r.region.length<=24&&typeof r.office==='string'&&r.office.length>0&&r.office.length<=120).slice(0,10).map(r=>({region:r.region,office:r.office,...meta(r)}));
  return {schools,regions};
 }
 // Korean civil dates, independent of browser locale and UTC day boundaries.
 const DAY_MS=86400000,KST_MS=32400000;
 const dayKey=ms=>Math.floor((ms+KST_MS)/DAY_MS);
 function scheduleDayReset(onReset){
  let timer;
  const arm=()=>{const now=Date.now();timer=setTimeout(()=>{try{onReset();}finally{arm();}},Math.max(1,(dayKey(now)+1)*DAY_MS-KST_MS-now));};
  arm();return ()=>clearTimeout(timer);
 }
 function createReader(request,clock=Date.now){
  let cached=null,pending=null;
  return async function read(token=''){
   const day=dayKey(clock());
   if(cached?.token===token&&cached.day===day&&clock()-cached.at<2699000)return cached.value;
   if(pending?.token===token&&pending.day===day)return pending.promise;
   cached=null;
   const entry={token,day,promise:null};
   pending=entry;
   entry.promise=(async()=>{
    try{
     let res=await request(token),verified=!!token;
     if(token&&(res.status===401||res.status===403)){res=await request('');verified=false;}
     let value=null;
     if(res.status!==404){
      if(!res.ok)throw Error('RANKING_UNAVAILABLE');
      value=sanitize(await res.json(),verified);
     }
     if(dayKey(clock())!==day)throw Error('RANKING_DAY_CHANGED');
     if(pending===entry)cached={token,day,at:clock(),value};
     return value;
    }finally{if(pending===entry)pending=null;}
   })();
   return entry.promise;
  };
 }
 const api={rankMeta,sanitize,createReader,dayKey,scheduleDayReset};
 if(typeof module==='object'&&module.exports){module.exports=api;return;}
 const read=createReader(async token=>{
  const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),9000);
  try{const headers={'Content-Type':'application/json'};if(token)headers['X-Beagu-Session']=token;
   return await fetch('https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-ranking-snapshot-v2',{method:'POST',cache:'no-store',headers,body:'{}',signal:controller.signal});
  }finally{clearTimeout(timeout);}
 });
 root.BeaguRankingSnapshot={read,rankMeta,dayKey,scheduleDayReset};
})(typeof window!=='undefined'?window:globalThis);
