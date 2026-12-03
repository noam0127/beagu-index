/* Return state: current history entry only, no tokens, scores, answers or persistent browser storage. */
(function(root){
"use strict";
const KEY="beaguHonorReturnV1";
let capture=null;
function sanitize(v){
 if(!v||!["home","search","protected"].includes(v.surface)||!["school","region"].includes(v.mode))return null;
 const str=(x,n)=>typeof x==="string"?x.slice(0,n):"";
 return {surface:v.surface,mode:v.mode,q:str(v.q,80),region:str(v.region,40),office:str(v.office,100),sort:str(v.sort,50),direction:v.direction==="desc"?"desc":"asc",page:Number.isSafeInteger(v.page)&&v.page>=0&&v.page<=1000?v.page:0,scrollY:Number.isFinite(v.scrollY)?Math.max(0,Math.min(1000000,v.scrollY)):0};
}
function remember(){
 if(!capture)return false;
 try{const v=sanitize({...capture(),scrollY:root.scrollY});if(!v)return false;const old=root.history.state;root.history.replaceState({...((old&&typeof old==="object")?old:{}),[KEY]:v},"");return true;}catch{return false;}
}
function read(surface){
 try{const v=sanitize(root.history.state?.[KEY]);if(!v||v.surface!==surface)return null;return v;}catch{return null;}
}
function consume(surface){
 const v=read(surface);if(!v)return null;
 try{const state={...root.history.state};delete state[KEY];root.history.replaceState(state,"");}catch{}
 return v;
}
function restoreScroll(v){
 if(!v)return;
 root.requestAnimationFrame(()=>root.requestAnimationFrame(()=>root.scrollTo({top:v.scrollY,behavior:"instant"})));
}
function bind(fn){if(typeof fn==="function")capture=fn;}
root.document.addEventListener("click",e=>{
 const a=e.target?.closest?.("a.beagu-honor-medal,a.beagu-game-medal");
 if(!a||!a.getAttribute("href")?.startsWith("honor-hall.html?")||e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
 remember();
 if(root.parent!==root){try{root.parent.BeaguHonorReturn?.remember();a.target="_top";}catch{}}
},true);
root.addEventListener("pageshow",e=>{if(e.persisted&&capture){const v=consume(capture()?.surface);restoreScroll(v);}});
root.BeaguHonorReturn=Object.freeze({sanitize,bind,remember,read,consume,restoreScroll});
})(window);
