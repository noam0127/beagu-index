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
   return typeof raw==="string"&&raw.length<=256&&!/\s/.test(raw)&&/^https:\/\/(forms[.]gle\/[A-Za-z0-9_-]+|docs[.]google[.]com\/forms\/d\/e\/[A-Za-z0-9_-]+\/viewform)$/.test(raw);
 }
 function resolve(route,cfg){
   if(!keys.includes(route)||!validConfig(cfg))return HOME;
   const choices=["home","survey","game"];
   if(!cfg.routes||keys.some(k=>!Object.prototype.hasOwnProperty.call(cfg.routes,k)||!choices.includes(cfg.routes[k])))return HOME;
   let dest=cfg.routes[route];
   if(route==="home")dest="home";
   else if(route==="game")dest="game";
   else if(cfg.mode==="home"||cfg.mode==="survey-closed")dest="home";
   else if(cfg.mode==="survey-open"&&(route==="survey"||route==="game-end"))dest="survey";
   return dest==="survey"?cfg.surveyUrl:dest==="game"?HOME+"teacher-volleyball.html":HOME;
 }
 function validConfig(cfg){
   return !!cfg&&typeof cfg==="object"&&Object.keys(cfg).length===4&&cfg.schema===1&&modes.includes(cfg.mode)&&validSurvey(cfg.surveyUrl)&&!!cfg.routes&&
     Object.keys(cfg.routes).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(cfg.routes,k)&&["home","survey","game"].includes(cfg.routes[k]))&&cfg.routes.home==="home"&&cfg.routes.game==="game";
 }
 const sourcePattern=/^(?:d(?:00[1-9]|0[1-5][0-9]|06[0-9])|game-volley|game-run|game-other|ext-run09|ext-run10|ext-game|other)$/;
 function sourceFromQuery(search){
   if(search==="")return "other";
   if(typeof search!=="string"||!search.startsWith("?src=")||/\s/.test(search))return null;
   const value=search.slice(5);return sourcePattern.test(value)?value:null;
 }
 function clickEvent(search,route,url,env){
   const source=sourceFromQuery(search);if(!source||!keys.includes(route))return null;
   const destination=url===HOME?"home":url===HOME+"teacher-volleyball.html"?"game":validSurvey(url)?"survey":null;
   if(!destination||typeof env?.uuid!=="function")return null;
   try{
     const key="beagu-inflow-v1:"+source+":"+route+":"+destination;
     const now=env.now();const prev=Number(env.storage?.getItem(key)||0);
     if(prev>0&&now>=prev&&now-prev<30000)return null;
     const event=env.uuid();if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(event))return null;
     env.storage?.setItem(key,String(now));
     return {action:"click",source,route,destination,event};
   }catch{return null;}
 }
 const api={HOME,FORM,keys,defaults,modes,routeFromPath,validSurvey,validConfig,resolve,sourceFromQuery,clickEvent};
 if(typeof module==="object"&&module.exports)module.exports=api;
 if(!root||!root.document)return;
 root.BeaguLinkPolicy=Object.freeze(api);
 const route=routeFromPath(root.location.pathname);
 if(!route)return;
 // Only allowlisted source codes are consumed; no arbitrary query or referral proof is forwarded.
 // The existing signed referral flow remains at /participate.html (old /survey.html?ref= redirects there).
 const status=root.document.getElementById("route-status");
 const fallback=root.document.getElementById("route-fallback");
 const timer=new AbortController();
 let finished=false;
 const finish=(url)=>{
   if(finished)return;finished=true;
   fallback.href=url;
   status.textContent="연결 페이지로 이동합니다.";
   try{
     const event=clickEvent(root.location.search,route,url,{storage:root.sessionStorage,now:()=>Date.now(),uuid:()=>root.crypto.randomUUID()});
     if(event)root.fetch("https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-link-inflow-v1",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(event),keepalive:true,credentials:"omit",referrerPolicy:"no-referrer",cache:"no-store"}).catch(()=>{});
   }catch{}
   root.location.replace(url);
 };
 const timeout=root.setTimeout(()=>{timer.abort();finish(HOME);},2500);
 root.fetch("https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-link-routing-v1",{method:"GET",cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:timer.signal})
 .then(r=>{if(!r.ok)throw Error("CONFIG");return r.json();})
 .then(c=>finish(validConfig(c)?resolve(route,c):HOME)).catch(()=>finish(HOME)).finally(()=>root.clearTimeout(timeout));
})(typeof window==="object"?window:null);
