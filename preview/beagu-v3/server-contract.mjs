// DEV-0713 isolated server contract; no endpoint, keys, persistent history or live provider.
import {researchCards} from "./research.mjs";
const exact=(o,ks)=>o&&typeof o==="object"&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const fail=code=>({ok:false,code});
const valid=(a,n)=>exact(a,["subject","level","revision","expiresAt"])&&typeof a.subject==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(a.subject)&&[0,1,2].includes(a.level)&&Number.isSafeInteger(a.revision)&&a.revision>=0&&Number.isSafeInteger(a.expiresAt)&&a.expiresAt>n;
const same=(a,b)=>a.subject===b.subject&&a.level===b.level&&a.revision===b.revision&&a.expiresAt===b.expiresAt;
export function createResearchBroker({authorize,readPublic,selectDouble,reserveQuota=async()=>true,clock=Date.now,deadlineMs=2500,windowMs=60000,globalLimit=60,subjectLimit=6,maxConcurrent=8,maxSubjects=1000}={}){
 if(![authorize,readPublic,selectDouble,reserveQuota,clock].every(f=>typeof f==="function")||![deadlineMs,windowMs,globalLimit,subjectLimit,maxConcurrent,maxSubjects].every(n=>Number.isSafeInteger(n)&&n>0))throw Error("invalid configuration");
 let active=0,start=null,used=0;const subjects=new Map();
 function debit(subject){
  const now=clock();if(start===null||now-start>=windowMs){start=now;used=0;subjects.clear()}
  if(now<start||used>=globalLimit||(!subjects.has(subject)&&subjects.size>=maxSubjects)||(subjects.get(subject)||0)>=subjectLimit)return false;
  used++;subjects.set(subject,(subjects.get(subject)||0)+1);return true;
 }
 return async function handle(req,serverContext,cancelSignal){
  // Only a trusted transport adapter may provide this cancellation signal.
  if(cancelSignal?.aborted)return fail("cancelled");
  // Trusted adapter must verify credentials; client cannot supply identity or level.
  if(!exact(req,["action","year"])||req.action!=="publicResearch"||![2023,2024,2025,2026,"change"].includes(req.year))return fail("unsupported");
  const year=req.year;if(active>=maxConcurrent)return fail("busy");active++;
  const controller=new AbortController();let timer;
  const work=Promise.resolve().then(async()=>{
   if(controller.signal.aborted)return fail("cancelled");
   const live=async()=>{const a=await authorize(serverContext,controller.signal);return !controller.signal.aborted&&valid(a,clock())?{...a}:null};
   const initial=await live();if(!initial)return fail("unauthorized");
   if(!debit(initial.subject))return fail("rate_limited");
   // The mounted service requires an atomic shared quota adapter; the default is for isolated legacy tests only.
   const reserved=await reserveQuota({subject:initial.subject,units:1},controller.signal);
   if(controller.signal.aborted)return fail("timeout");
   if(reserved===false)return fail("rate_limited");
   if(reserved!==true)return fail("unavailable");
   const snapshot=await readPublic(controller.signal);if(controller.signal.aborted)return fail("timeout");
   const result=researchCards(snapshot,year);
   const before=await live();if(!before||!same(initial,before))return fail("authorization_changed");
   const ids=result.cards.map(c=>c.id);
   // Only public card IDs and fixed action/year; no question, identity or private fields.
   const selected=await selectDouble({action:"publicResearch",year,ids:[...ids]},controller.signal);
   if(controller.signal.aborted)return fail("timeout");
   const after=await live();if(!after||!same(initial,after))return fail("authorization_changed");
   if(!exact(selected,["ids"])||!Array.isArray(selected.ids)||selected.ids.length<1||selected.ids.length>ids.length||new Set(selected.ids).size!==selected.ids.length||!selected.ids.every(id=>typeof id==="string"&&ids.includes(id)))return fail("invalid_selection");
   return {ok:true,source:"public_teacher_research_stories_v1",year,asOf:result.asOf,scope:result.scope,cards:result.cards.filter(c=>selected.ids.includes(c.id))};
  }).catch(()=>fail("unavailable")).finally(()=>{active--;clearTimeout(timer)});
  // Retain concurrency slot until adapter settles, even after timeout.
  const timeout=new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(fail("timeout"))},deadlineMs)});
  let onCancel;
  const cancelled=new Promise(resolve=>{
   if(!cancelSignal)return;
   onCancel=()=>{resolve(fail("cancelled"));controller.abort()};
   cancelSignal.addEventListener("abort",onCancel,{once:true});
   if(cancelSignal.aborted)onCancel();
  });
  try{return await Promise.race([work,timeout,cancelled])}
  finally{if(onCancel)cancelSignal.removeEventListener("abort",onCancel)}
 };
}
