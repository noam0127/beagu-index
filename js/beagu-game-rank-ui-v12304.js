/* v1.23.04: no request until an approved official reader is installed. */
(function(root){
"use strict";
const api=root.BeaguGameRankSnapshot,placement=root.BeaguGameMedalPlacement;
if(!api||!placement)return;
const loader=api.createLoader(()=>{
 if(typeof root.BeaguOfficialSchoolRankReader!=="function")throw Error("OFFICIAL_RANK_NOT_ENABLED");
 return root.BeaguOfficialSchoolRankReader();
});
const requests=new WeakMap();
let accessEpoch=0;
function revoke(){accessEpoch++;loader.clear();}
root.addEventListener('beagu:participation-logged-out',revoke);
root.addEventListener('beagu:level-state-change',revoke);
root.addEventListener('pagehide',revoke);
const allowed=level=>level===1||level===2;
const validId=id=>typeof id==="string"&&/^[A-Z0-9]{7}$/.test(id);
function card(node){
 if(!node)return;
 const key=node.dataset.schoolId,level=Number(node.dataset.accessLevel);
 const token={key,level,epoch:accessEpoch};requests.set(node,token);
 placement.card(node,null);
 if(!allowed(level)||!validId(key)||typeof root.BeaguOfficialSchoolRankReader!=="function")return;
 loader.load().then(snapshot=>{
  if(token.epoch===accessEpoch&&requests.get(node)===token&&node.isConnected&&node.dataset.schoolId===key&&Number(node.dataset.accessLevel)===level)placement.card(node,snapshot);
 }).catch(()=>{if(token.epoch===accessEpoch&&requests.get(node)===token)placement.card(node,null);});
}
function detail(node,options={}){
 if(!node)return;
 const key=options.schoolId,level=options.level,demo=Boolean(options.demo),prior=requests.get(node);
 const same=prior?.key===key&&prior.level===level&&prior.demo===demo;
 const token={key,level,demo,epoch:accessEpoch};requests.set(node,token);
 if(!same||!allowed(level)||demo)placement.detail(node,{schoolId:key,level,demo,snapshot:null});
 if(!allowed(level)||!validId(key)||demo||typeof root.BeaguOfficialSchoolRankReader!=="function"){
  placement.detail(node,{schoolId:key,level,demo,snapshot:null});return;
 }
 loader.load().then(async snapshot=>{
  if(token.epoch!==accessEpoch||requests.get(node)!==token||!node.isConnected)return;
  const medals=root.BeaguGameMedals?.select(snapshot,key)||[];
  if(!medals.length){placement.detail(node,{schoolId:key,level,demo,snapshot:null});return;}
  let points=snapshot.categories.total.find(r=>r.schoolId===key)?.value??null;
  if(points===null&&root.BeaguSchoolGamePoints){
   try{const totals=await root.BeaguSchoolGamePoints.readTotals([key]);points=totals.get(key)??null;}catch{/* No fabricated points on failure. */}
  }
  if(token.epoch===accessEpoch&&requests.get(node)===token&&node.isConnected)placement.detail(node,{schoolId:key,level,demo,snapshot,points});
 }).catch(()=>{if(token.epoch===accessEpoch&&requests.get(node)===token)placement.detail(node,{schoolId:key,level,demo,snapshot:null});});
}
root.BeaguGameRankUI=Object.freeze({card,detail,loader});
})(window);
