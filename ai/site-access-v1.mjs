// First-party capability hint only; existing server remains the authorization authority.
// Automated capability flags remain public-only; never automatically serialize credentials or protected survey data.
// Separate manual clipboard policy permits personal analysis of user-authorized projections, not automated access.
export async function resolveSiteAccess({readToken,verify,now=Date.now}){
 const closed=(status)=>({status,level:0,siteHistorical:false,site2026:false,externalScope:"public",externalSurvey:false});
 let token;
 try{token=readToken()}catch{return closed("UNAVAILABLE")}
 if(!token)return closed("ANONYMOUS");
 if(typeof token!=="string"||!/^[a-f0-9]{64}$/.test(token)||typeof verify!=="function")return closed("DENIED");
 try{
  const response=await verify(token);
  if(readToken()!==token)return closed("CHANGED");
  if(response.status===401||response.status===403)return closed("DENIED");
  if(!response.ok)return closed("UNAVAILABLE");
  const data=await response.json();
  if(readToken()!==token)return closed("CHANGED");
  if(![1,2].includes(data?.level)||typeof data.provisional!=="boolean"||!Number.isFinite(Date.parse(data.expires_at))||Date.parse(data.expires_at)<=now())return closed("DENIED");
  return {status:"VERIFIED",level:data.level,siteHistorical:true,site2026:data.level===2&&!data.provisional,externalScope:"public",externalSurvey:false};
 }catch{return closed("UNAVAILABLE")}
}
