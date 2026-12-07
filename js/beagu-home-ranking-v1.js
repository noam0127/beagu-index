/* Manual 2026 TOP10 snapshot; provisional, no ranking API calls. Existing detail routes unchanged. */
(function(){
 'use strict';
 const SEOUL=9*3600000, DAY=86400000;
 function koreaDay(now){return new Date(now+SEOUL).toISOString().slice(0,10);}
 function nextMidnight(now){return (Math.floor((now+SEOUL)/DAY)+1)*DAY-SEOUL;}
 function detailHref(id,level){return (level===1||level===2?'search-lv1.html':'school-report.html')+'?school_id='+encodeURIComponent(id);}
 function validPayload(data){
  if(!data||!Array.isArray(data.rows)||data.rows.length>10)return false;
  if(data.day===null)return data.rows.length===0;
  if(typeof data.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(data.day)||data.day>koreaDay(Date.now()))return false;
  const ids=new Set();let prev=null;
  return data.rows.every((r,i)=>{
   if(!r||typeof r.school_id!=='string'||!/^[A-Z0-9]{7}$/.test(r.school_id)||ids.has(r.school_id)||
     typeof r.school_name!=='string'||!r.school_name.trim()||r.school_name.length>120||
     typeof r.region!=='string'||r.region.length>100||typeof r.percentile!=='number'||!Number.isFinite(r.percentile)||r.percentile<0||r.percentile>100||
     !Number.isInteger(r.rank)||r.rank<1||r.rank>10)return false;
   const expected=prev&&prev.percentile===r.percentile?prev.rank:i+1;
   if(r.rank!==expected||(prev&&prev.percentile<r.percentile))return false;
   ids.add(r.school_id);prev=r;return true;
  });
 }
 if(typeof module==='object'&&module.exports){module.exports={koreaDay,nextMidnight,validPayload,detailHref};return;}
 // The public home displays aggregate search activity. A school percentile rank requires a verified Lv.2 response.
 const root=document.getElementById('beagu2026Ranking');
 if(root)root.hidden=true;
})();
