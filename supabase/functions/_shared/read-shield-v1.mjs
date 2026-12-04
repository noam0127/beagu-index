// Shared durable read guard. A failed budget lookup must never release protected data.
export function readCost(action,schoolIds){
 if(action==='school')return 5;
 if(action==='ranked_schools'||action==='public_school_like_search'||action==='honor_hall')return 20;
 if(action==='survey_comparisons')return 10;
 if(['percentiles','public_school_basics_2026','school_like_state','culture_batch'].includes(action))
  return Array.isArray(schoolIds)?Math.max(1,Math.min(20,schoolIds.length)):1;
 return 1;
}
export async function readShield(admin,subject,cost){
 if(typeof subject!=='string'||!(/^(public|[a-f0-9]{64})$/).test(subject)||!Number.isInteger(cost)||cost<1||cost>20)return 503;
 try{
  const {data,error}=await admin.rpc('beagu_consume_read_budget_v1',{p_subject:subject,p_cost:cost});
  if(error||typeof data!=='boolean')return 503;
  return data?200:429;
 }catch{return 503;}
}
