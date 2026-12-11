/* Shared official school rank contract. No automatic requests, no local rank estimation. */
(function install(root){
"use strict";
const categories=Object.freeze([
 Object.freeze({key:"total",label:"누적포인트",color:"navy",unit:"P"}),
 Object.freeze({key:"volleyFastest",label:"배구 최단시간",color:"slate",unit:"tenths"}),
 Object.freeze({key:"volleyScore",label:"배구 최고포인트",color:"gold",unit:"P"}),
 Object.freeze({key:"runScore",label:"교직생활 최고포인트",color:"green",unit:"P"})
]);
const idOK=v=>typeof v==="string"&&/^[A-Z0-9]{7}$/.test(v);
function normalizeWithLimit(input,limit){
 if(!input||input.scope!=="verified_complete"||!input.categories||typeof input.categories!=="object")throw Error("UNVERIFIED_RANK_SCOPE");
 const out={};
 for(const k of categories){
  const rows=input.categories[k.key];
  if(!Array.isArray(rows)||rows.length>limit)throw Error("INVALID_RANK_CATEGORY");
  let prior=null;const ids=new Set();
  out[k.key]=Object.freeze(rows.map((row,i)=>{
   if(!row||!idOK(row.schoolId)||ids.has(row.schoolId)||row.rank!==i+1||typeof row.schoolName!=="string"||!row.schoolName.trim()||row.schoolName.length>100||!Number.isSafeInteger(row.value)||row.value<(k.unit==="tenths"?1:0))throw Error("INVALID_RANK_ROW");
   if(prior&&(k.unit==="tenths"?row.value<prior.value:row.value>prior.value))throw Error("INVALID_RANK_ORDER");
   ids.add(row.schoolId);prior=row;
   return Object.freeze({schoolId:row.schoolId,schoolName:row.schoolName.trim(),rank:row.rank,value:row.value});
  }));
 }
 return Object.freeze({scope:"verified_complete",categories:Object.freeze(out)});
}
function normalize(input){return normalizeWithLimit(input,10);}
function normalizeExtended(input){
 if(input?.maxRank!==100||input?.basis!=="retained_official_records")throw Error("UNVERIFIED_EXTENDED_RANK_SCOPE");
 return normalizeWithLimit(input,100);
}
function createLoader(read,{ttlMs=45000,now=()=>Date.now(),extended=false}={}){
 if(typeof read!=="function")throw Error("MISSING_RANK_READER");
 let pending=null,cache=null,expires=0,revision=0;
 function load(){
  if(cache&&now()<expires)return Promise.resolve(cache);
  if(pending)return pending;
  cache=null;const token=revision;
  const p=Promise.resolve().then(read).then(extended?normalizeExtended:normalize).then(data=>{
   if(token!==revision)throw Error("STALE_RANK_REQUEST");
   cache=data;expires=now()+Math.max(0,ttlMs);return data;
  }).finally(()=>{if(pending===p)pending=null;});
  pending=p;return p;
 }
 function clear(){revision++;cache=null;expires=0;pending=null;}
 return Object.freeze({load,clear});
}
function format(key,value){
 const k=categories.find(c=>c.key===key);
 if(!k||!Number.isSafeInteger(value)||value<(k.unit==="tenths"?1:0))return "—";
 if(k.unit==="tenths")return Math.floor(value/600)+":"+String(Math.floor(value%600/10)).padStart(2,"0")+"."+(value%10);
 return value.toLocaleString("ko-KR")+" P";
}
root.BeaguGameRankSnapshot=Object.freeze({categories,normalize,normalizeExtended,createLoader,format});
})(window);
