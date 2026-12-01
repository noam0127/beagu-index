/* v1.16.0: permanent, allowlisted links. No personal data or auth tokens. */
(function(root){
 "use strict";
 const HOME="https://baeguindex.com/";
 const FORM="https://forms.gle/TPyCakK6Sj2zchRy7";
 const keys=["home","survey","game","game-end","archive","legacy"];
 const defaults={"home":"home","survey":"survey","game":"game","game-end":"survey","archive":"home","legacy":"home"};
 const modes=["individual","survey-open","home","survey-closed"];
 function routeFromPath(path){
   const m=/^\/go\/(?:(survey|game|game-end|archive|legacy)\/)?(?:index\.html)?$/.exec(path);
   return m?(m[1]||"home"):null;
 }
 function validSurvey(raw){
   if(typeof raw!=="string")return false;
   try{const u=new URL(raw);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.search&&!u.hash&&
    ((u.hostname==="forms.gle"&&/^\/[A-Za-z0-9_-]+$/.test(u.pathname))||
    (u.hostname==="docs.google.com"&&/^\/forms\/d\/e\/[A-Za-z0-9_-]+\/viewform$/.test(u.pathname)));}catch{return false;}
 }
 function resolve(route,cfg){
   if(!keys.includes(route)||!cfg||cfg.schema!==1||!modes.includes(cfg.mode)||!validSurvey(cfg.surveyUrl))return HOME;
   const choices=["home","survey","game"];
   if(!cfg.routes||keys.some(k=>!Object.prototype.hasOwnProperty.call(cfg.routes,k)||!choices.includes(cfg.routes[k])))return HOME;
   let dest=cfg.routes[route];
   if(route==="home")dest="home";
   else if(route==="game")dest="game";
   else if(cfg.mode==="home"||cfg.mode==="survey-closed")dest="home";
   else if(cfg.mode==="survey-open"&&(route==="survey"||route==="game-end"))dest="survey";
   return dest==="survey"?cfg.surveyUrl:dest==="game"?HOME+"teacher-volleyball.html":HOME;
 }
 const api={HOME,FORM,keys,defaults,routeFromPath,validSurvey,resolve};
 if(typeof module==="object"&&module.exports)module.exports=api;
 if(!root||!root.document)return;
 const route=routeFromPath(root.location.pathname);
 if(!route)return;
 const status=root.document.getElementById("route-status");
 const fallback=root.document.getElementById("route-fallback");
 const timer=new AbortController();
 const timeout=root.setTimeout(()=>timer.abort(),2500);
 const finish=(url)=>{
   fallback.href=url;
   status.textContent="연결 페이지로 이동합니다.";
   root.location.replace(url);
 };
 root.fetch("/data/link-routing-v1.json",{cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:timer.signal})
 .then(r=>{if(!r.ok)throw Error("CONFIG");return r.json();})
 .then(c=>finish(resolve(route,c))).catch(()=>finish(HOME)).finally(()=>root.clearTimeout(timeout));
})(typeof window==="object"?window:null);
