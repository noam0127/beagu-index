/* Existing public school-total RPC; no new endpoint or fabricated points. */
(function(){
'use strict';
const ID=/^[A-Z0-9]{7}$/;
const hostRequests=new WeakMap(),pendingTotals=new Map();
async function readTotals(schoolIds){
 const ids=[...new Set(schoolIds.map(String).filter(id=>ID.test(id)))];
 const client=typeof supabaseClient!=='undefined'?supabaseClient:window.supabaseClient;
 // Honor hall can reuse the existing public RPC without loading the full SDK.
 const readBatch=async batch=>{
  if(client)return client.rpc('beagu_school_game_points',{p_school_ids:batch});
  if(typeof SUPABASE_URL!=='string'||typeof SUPABASE_PUBLISHABLE_KEY!=='string')throw Error('POINTS_UNAVAILABLE');
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6000);
  try{
   const res=await fetch(SUPABASE_URL+'/rest/v1/rpc/beagu_school_game_points',{method:'POST',credentials:'omit',cache:'no-store',headers:{apikey:SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({p_school_ids:batch}),signal:ctrl.signal});
   if(!res.ok)throw Error('POINTS_UNAVAILABLE');
   return {data:await res.json(),error:null};
  }finally{clearTimeout(timer);}
 };
 const key=JSON.stringify([...ids].sort());
 if(pendingTotals.has(key))return pendingTotals.get(key);
 const task=(async()=>{
 const totals=new Map();
 const batches=[];for(let i=0;i<ids.length;i+=40)batches.push(ids.slice(i,i+40));
 for(let i=0;i<batches.length;i+=4){
  await Promise.all(batches.slice(i,i+4).map(async batch=>{
   const {data,error}=await readBatch(batch);
   if(error||!Array.isArray(data))throw Error('POINTS_UNAVAILABLE');
   for(const r of data){if(r&&batch.includes(r.school_id)&&r.points!==null&&r.points!==undefined&&r.points!==''&&Number.isSafeInteger(Number(r.points))&&Number(r.points)>=0)totals.set(r.school_id,Number(r.points));}
  }));
 }
 return totals;
 })();
 pendingTotals.set(key,task);const release=()=>{if(pendingTotals.get(key)===task)pendingTotals.delete(key);};void task.then(release,release);return task;
}
function rank(rows,totals,direction){
 if(!['asc','desc'].includes(direction))throw Error('INVALID_SORT');
 return rows.map(s=>({...s,game_points:totals.get(String(s.school_id))??null,staticFactsOnly:true})).sort((a,b)=>{
  const x=a.game_points,y=b.game_points;
  if(x===null&&y!==null)return 1;if(y===null&&x!==null)return -1;
  if(x!==null&&y!==null&&x!==y)return direction==='asc'?x-y:y-x;
  return String(a.school_name).localeCompare(String(b.school_name),'ko')||String(a.school_id).localeCompare(String(b.school_id));
 });
}
async function refreshCards(host){
 if(!host||!host.querySelectorAll)return;
 const nodes=[...host.querySelectorAll('[data-school-game-points]')];
 if(!nodes.length)return;
 const prior=hostRequests.get(host);
 if(prior&&prior.nodes.length===nodes.length&&prior.nodes.every((n,i)=>n===nodes[i]))return;
 const request={nodes};hostRequests.set(host,request);
 try{
  const totals=await readTotals(nodes.map(n=>n.dataset.schoolGamePoints));
  if(hostRequests.get(host)!==request)return;
  for(const n of nodes){
   if(!n.isConnected||!host.contains(n)||![0,1,2].includes(Number(n.closest('.school-card')?.dataset.accessLevel)))continue;
   const v=totals.get(n.dataset.schoolGamePoints);
   n.textContent=v===undefined?'자료 없음':v.toLocaleString('ko-KR')+' P';
   n.title='보존된 과거 점수와 집계 시작 이후 검증된 점수의 합계 · 삭제된 과거 기록 제외';
   n.setAttribute('aria-label',n.textContent+' · '+n.title);
  }
 }catch(_){if(hostRequests.get(host)===request)for(const n of nodes)if(n.isConnected&&host.contains(n)&&[0,1,2].includes(Number(n.closest('.school-card')?.dataset.accessLevel))&&n.textContent==='—')n.textContent='불러오기 실패';}finally{if(hostRequests.get(host)===request)hostRequests.delete(host);}
}
window.BeaguSchoolGamePoints=Object.freeze({readTotals,rank,refreshCards});
})();
