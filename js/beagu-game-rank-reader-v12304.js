/* Code-only reader: never substitutes old record lists for the official snapshot. */
(function(root){
"use strict";
root.BeaguOfficialSchoolRankReader=async function(){
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),6000);
 try{
  const response=await fetch("https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/arcade-leaderboard?school_rank_snapshot=1",{cache:"no-store",credentials:"omit",signal:abort.signal,headers:{Accept:"application/json"}});
  if(!response.ok)throw Error("RANK_UNAVAILABLE");
  const data=await response.json();
  if(data?.scope!=="verified_complete"||data?.basis!=="retained_official_records")throw Error("RANK_SCOPE_INVALID");
  return data;
 }finally{clearTimeout(timer);}
};
})(window);
