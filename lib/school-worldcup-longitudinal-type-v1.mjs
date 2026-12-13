// Offline longitudinal description audit. Historical tuple candidates are not
// verified historical identities; repeated keywords are not facts or prevalence.
import {tradeoffVocabulary} from "./school-worldcup-tradeoffs-v1.mjs";
const codes=new Set(Object.values(tradeoffVocabulary).flatMap(x=>Object.keys(x)));
function validList(xs){return Array.isArray(xs)&&new Set(xs).size===xs.length&&xs.every(x=>codes.has(x))}
function validateYear(e){
 if(e===null)return;
 if(!e||!validList(e.codes)||!validList(e.clean)||e.clean.some(x=>!e.codes.includes(x)))throw Error("INVALID_HISTORICAL_EVIDENCE");
}
function intersect(...sets){return sets.length?[...sets[0]].filter(k=>sets.slice(1).every(s=>s.has(k))):[]}
function summarizeLongitudinal(bins){
 if(!Array.isArray(bins)||!bins.length||bins.some(b=>!Array.isArray(b)||!b.length))throw Error("INVALID_LONGITUDINAL_GROUPS");
 const seen=new Set(),allCodes=new Set(),allClean=new Set(),repeatCodes=new Set(),repeatClean=new Set();
 let schools=0,historySchools=0,bothHistory=0,allYears=0,repeatAny=0,repeatAnyClean=0,threeAny=0,threeClean=0,groupsWithHistory=0,groupsWithFiveHistory=0,groupsWithThreeYearMention=0,groupsWithRepeatAcrossSchools=0,groupsWithRepeatedCleanAcrossSchools=0;
 for(const group of bins){
  let hist=0,groupThree=false;const supports=new Map(),cleanSupports=new Map();
  for(const p of group){
   if(!p||seen.has(p)||!p.historical||!p.evidence||!Number.isSafeInteger(p.evidence.comments?.additional)||p.evidence.comments.additional<0||!(p.evidence.mentions?.additional instanceof Set)||!(p.evidence.unflagged instanceof Set))throw Error("INVALID_LONGITUDINAL_PROFILE");
   seen.add(p);schools++;
   const a=p.historical[2024],b=p.historical[2025],e=p.evidence;
   validateYear(a);validateYear(b);
   const c=e.mentions.additional,u=e.unflagged;
   if([...c].some(k=>!codes.has(k))||[...u].some(k=>!c.has(k))||(!e.comments.additional&&c.size))throw Error("INVALID_CURRENT_EVIDENCE");
   if(a||b){hist++;historySchools++}
   if(a&&b)bothHistory++;
   if(a&&b&&e.comments.additional>0)allYears++;
   const ac=new Set(a?.codes??[]),bc=new Set(b?.codes??[]),au=new Set(a?.clean??[]),bu=new Set(b?.clean??[]);
   const old=intersect(ac,bc),oldClean=intersect(au,bu),three=intersect(ac,bc,c),threeU=intersect(au,bu,u);
   if(old.length){repeatAny++;old.forEach(k=>allCodes.add(k))}
   if(oldClean.length){repeatAnyClean++;oldClean.forEach(k=>allClean.add(k))}
   if(three.length){threeAny++;groupThree=true;three.forEach(k=>repeatCodes.add(k))}
   if(threeU.length){threeClean++;threeU.forEach(k=>repeatClean.add(k))}
   // Separate current+at least one past year. Count a school at most once per code.
   const either=new Set([...ac,...bc]),eitherClean=new Set([...au,...bu]);
   for(const k of intersect(c,either))supports.set(k,(supports.get(k)??0)+1);
   for(const k of intersect(u,eitherClean))cleanSupports.set(k,(cleanSupports.get(k)??0)+1);
  }
  if(hist)groupsWithHistory++;
  if(hist>=5){groupsWithFiveHistory++;if([...supports.values()].some(n=>n>=2))groupsWithRepeatAcrossSchools++;if([...cleanSupports.values()].some(n=>n>=2))groupsWithRepeatedCleanAcrossSchools++}
  if(groupThree)groupsWithThreeYearMention++;
 }
 return Object.freeze({groups:bins.length,schools,historySchools,bothHistory,allYears,repeatAny,repeatAnyClean,threeAny,threeClean,distinctPastRepeatCodes:allCodes.size,distinctPastUnflaggedRepeatCodes:allClean.size,distinctThreeYearCodes:repeatCodes.size,distinctThreeYearUnflaggedCodes:repeatClean.size,groupsWithHistory,groupsWithFiveHistory,groupsWithThreeYearMention,groupsWithRepeatAcrossSchools,groupsWithRepeatedCleanAcrossSchools,minimumHistoricalCommentSchools:5,minimumRepeatingSchools:2,historicalIdentityVerified:false,independentContextReview:false,usedForTypeAssignment:false,approvedMembership:null,approvedTradeoffs:null,status:"historical_review_only"});
}
export {summarizeLongitudinal};
