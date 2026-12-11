/* Code-only reader: never substitutes old record lists for the official snapshot. */
(function(root){
"use strict";
async function read(maxRank){
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),6000);
 try{
  const response=await fetch("https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/arcade-leaderboard?school_rank_snapshot="+(maxRank===100?"100":"1"),{cache:"no-store",credentials:"omit",signal:abort.signal,headers:{Accept:"application/json"}});
  if(!response.ok)throw Error("RANK_UNAVAILABLE");
  const data=await response.json();
  if(data?.scope!=="verified_complete"||data?.basis!=="retained_official_records")throw Error("RANK_SCOPE_INVALID");
  if(maxRank===100&&data.maxRank!==100)throw Error("EXTENDED_RANK_SCOPE_INVALID");
  return data;
 }finally{clearTimeout(timer);}
}
root.BeaguOfficialSchoolRankReader=()=>read(10);
root.BeaguOfficialSchoolRankExtendedReader=()=>read(100);
})(window);
