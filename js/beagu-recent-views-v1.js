/* Actual-detail-only device-local history; no user or visitor identifier. */
(function(root){'use strict';const C=(function model(){
 const KEY='beagu-recent-views-v1',TTL=30*86400000,MAX=100,regions=new Set('서울 부산 대구 인천 광주 대전 울산 세종 경기 강원 충북 충남 전북 전남 경북 경남 제주 재외한국학교'.split(' '));
 const valid=(kind,id)=>typeof id==='string'&&(kind==='school'?/^[A-Z0-9]{7}$/.test(id):kind==='region'&&(id==='national'||(()=>{const p=id.split('\u001f');return p.length===2&&regions.has(p[0])&&(!p[1]||p[1].length<=120&&p[1].endsWith('교육지원청')&&!/[\x00-\x1f\x7f]/.test(p[1]));})()));
 function normalize(raw,now=Date.now()){const m=new Map();if(raw?.schema===1&&Array.isArray(raw.rows))for(const x of raw.rows.slice(0,500)){if(!x||!valid(x.kind,x.id)||!Number.isFinite(x.at)||x.at<now-TTL||x.at>now+1000)continue;const k=x.kind+'|'+x.id;if(!m.has(k)||m.get(k).at<x.at)m.set(k,{kind:x.kind,id:x.id,at:x.at});}return {schema:1,paused:raw?.schema===1&&raw.paused===true,rows:[...m.values()].sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id)).slice(0,MAX)};}
 function add(raw,kind,id,now=Date.now()){const h=normalize(raw,now);return h.paused||!valid(kind,id)?h:normalize({...h,rows:[{kind,id,at:now},...h.rows.filter(x=>x.kind!==kind||x.id!==id)]},now);}
 function remove(raw,kind,id,now=Date.now()){const h=normalize(raw,now);return {...h,rows:h.rows.filter(x=>x.kind!==kind||x.id!==id)};}
 const day=at=>new Date(at+32400000).toISOString().slice(0,10);
 const group=(at,now=Date.now())=>day(at)===day(now)?'오늘':day(at)===day(now-86400000)?'어제':day(at);
 function resolve(rows,directory){const rr=new Map([['national',{name:'대한민국',sub:'전국',color:'national'}]]);for(const s of directory.values()){if(!regions.has(s.region)||s.region==='재외한국학교')continue;const o=['창원교육지원청(마산센터)','창원교육지원청(진해센터)'].includes(s.office)?'창원교육지원청':s.office,k=s.region+'\u001f';rr.set(k,{name:s.region+' 전체',sub:'교육청',color:'province'});if(o&&valid('region',k+o))rr.set(k+o,{name:o,sub:s.region+' · 교육지원청',color:'office'});}return rows.flatMap(x=>{const s=directory.get(x.id),info=x.kind==='school'?(s?{name:s.name,sub:[s.region,s.office].filter(Boolean).join(' · '),color:'school'}:null):rr.get(x.id);return info?[{...x,...info,href:x.kind==='school'?'school-report.html?school_id='+encodeURIComponent(x.id):'search.html#region-detail='+encodeURIComponent(x.id)}]:[];});}
 return Object.freeze({KEY,TTL,MAX,valid,normalize,add,remove,group,resolve});
})();if(typeof module==='object'&&module.exports)module.exports=C;if(!root||!root.document||root.BeaguRecentViews)return;
function read(){try{const v=root.localStorage.getItem(C.KEY);return C.normalize(v?JSON.parse(v):null);}catch{return C.normalize(null);}}
function write(h){try{root.localStorage.setItem(C.KEY,JSON.stringify(C.normalize(h)));root.dispatchEvent(new Event('beagu:recent-views'));return true;}catch{return false;}}
function available(){try{root.localStorage.getItem(C.KEY);return true;}catch{return false;}}
function record(kind,id){if(!C.valid(kind,id)||root.document.visibilityState==='hidden')return false;const h=read();if(h.paused)return false;const top=h.rows[0];if(top?.kind===kind&&top.id===id&&Date.now()-top.at<1000)return true;return write(C.add(h,kind,id));}
root.BeaguRecentViews=Object.freeze({core:C,read,available,record,remove:(kind,id)=>write(C.remove(read(),kind,id)),clear:()=>write({...read(),rows:[]}),setPaused:paused=>write({...read(),paused:paused===true})});
})(typeof window!=='undefined'?window:null);
