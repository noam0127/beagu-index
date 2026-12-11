/* DEV-0723: school-level official rankings only. Individual match history is preserved on the server. */
(function(){
 "use strict";
 const host=document.getElementById("schoolRankList"),scope=document.getElementById("schoolRankScope");
 if(!host||!scope||!window.BeaguGameRankPanel)return;
 const params=new URLSearchParams(location.search);
 // Old links from game pages remain functional, without reloading individual records.
 const initial=params.get("rank")||(params.get("game")==="teacher_run_retirement"?"runScore":"total");
 window.BeaguGameRankPanel.mount({host,scope,initial,readExtended:()=>window.BeaguOfficialSchoolRankExtendedReader(),read:async()=>{
   if(typeof window.BeaguOfficialSchoolRankReader!=="function")throw Error("OFFICIAL_RANK_NOT_ENABLED");
   return window.BeaguOfficialSchoolRankReader();
 },onChange:key=>{const u=new URL(location.href);u.searchParams.set("rank",key);u.searchParams.delete("game");u.searchParams.delete("difficulty");u.searchParams.delete("page");history.replaceState(null,"",u);}});
})();
