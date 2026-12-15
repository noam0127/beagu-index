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
const detailTotals=new WeakMap();
function revoke(){accessEpoch++;loader.clear();const node=document.getElementById('reportSchoolBasics');if(node){detailTotals.delete(node);const value=node.querySelector('#reportGamePoints');if(value)value.textContent='—';placement.detail(node,{level:0,snapshot:null});}}
root.addEventListener('beagu:participation-logged-out',revoke);
root.addEventListener('beagu:level-state-change',revoke);
root.addEventListener('pagehide',revoke);
const allowed=level=>level===0||level===1||level===2;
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
 const key=options.schoolId,level=options.level,demo=Boolean(options.demo);
 const row=node.querySelector("#reportGameRow"),value=node.querySelector("#reportGamePoints");
 const permitted=allowed(level)&&validId(key)&&!demo;
 if(row)row.hidden=demo||!validId(key);
 let total=detailTotals.get(node);
 if(!permitted){
  detailTotals.delete(node);
  if(value)value.textContent="—";
 }else{
  if(!total||total.key!==key||total.epoch!==accessEpoch){
   total={key,epoch:accessEpoch,expires:0,pending:null,text:"조회 중"};
   detailTotals.set(node,total);
  }
  if(!total.pending&&Date.now()>=total.expires){
   const current=total;
   current.pending=Promise.resolve().then(()=>{
    if(!root.BeaguSchoolGamePoints)throw Error("POINTS_UNAVAILABLE");
    return root.BeaguSchoolGamePoints.readTotals([key]);
   }).then(totals=>{
    const points=totals.get(key);
    return Number.isSafeInteger(points)&&points>=0?points.toLocaleString("ko-KR")+" P":"미집계";
   }).catch(()=>"조회 실패").then(text=>{
    if(detailTotals.get(node)!==current||current.epoch!==accessEpoch)return;
    current.text=text;current.expires=Date.now()+45000;
    if(value&&node.isConnected)value.textContent=text;
   }).finally(()=>{current.pending=null;});
  }
  if(value)value.textContent=total.text;
 }
 const prior=requests.get(node),same=prior?.key===key&&prior.level===level&&prior.demo===demo&&prior.epoch===accessEpoch;
 if(same&&permitted&&(prior.pending||Date.now()<prior.expires))return;
 const token={key,level,demo,epoch:accessEpoch,pending:true,expires:0};requests.set(node,token);
 if(!same||!permitted)placement.detail(node,{schoolId:key,level,demo,snapshot:null});
 if(!permitted||typeof root.BeaguOfficialSchoolRankReader!=="function"){token.pending=false;return;}
 loader.load().then(snapshot=>{
  if(token.epoch===accessEpoch&&requests.get(node)===token&&node.isConnected){placement.detail(node,{schoolId:key,level,demo,snapshot});token.expires=Date.now()+45000;}
 }).catch(()=>{if(token.epoch===accessEpoch&&requests.get(node)===token){placement.detail(node,{schoolId:key,level,demo,snapshot:null});token.expires=Date.now()+15000;}}).finally(()=>{token.pending=false;});
}
root.BeaguGameRankUI=Object.freeze({card,detail,loader});
})(window);
