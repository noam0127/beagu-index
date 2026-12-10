// DEV-0713: unmounted service composition. Never register this handler in production yet.
import {createLevelAuthorizer} from './level-authorizer.mjs';
import {createResearchBroker} from './server-contract.mjs';
import {createResearchTransport} from './research-transport.mjs';
const selectAll=async ({ids})=>({ids}); // Deterministic; no external provider.
export function createResearchService({origins,checkSession,readPublic,reserveQuota,selectDouble=selectAll,maxIngress=32,bodyDeadlineMs=1000,deadlineMs=2500,maxConcurrent=8,globalLimit=60,subjectLimit=6}={}) {
  // reserveQuota MUST atomically reserve global + subject units across instances in the eventual server.
  // false = denied; true = committed reservation; unknown/error = fail closed. No refunds on timeout.
  // An in-memory test adapter is not production-ready. Never send subject or token to the selector.
  if(![checkSession,readPublic,reserveQuota,selectDouble].every(f=>typeof f==='function')||!Number.isSafeInteger(maxIngress)||maxIngress<1||maxIngress>128)throw Error('invalid service configuration');
  const allow=Array.isArray(origins)?[...origins]:origins;
  const {open,authorize}=createLevelAuthorizer({checkSession});
  const handle=createResearchBroker({authorize,readPublic,reserveQuota,selectDouble,deadlineMs,maxConcurrent,globalLimit,subjectLimit});
  const transport=createResearchTransport({open,handle,origins:allow,bodyDeadlineMs});
  const allowed=new Set(allow);
  let active=0;
  return async function service(req){
    const origin=req.headers.get('origin');
    // Reject excess POSTs before reading even a slow body. Preflight and invalid origins use the existing gate.
    if(req.method!=='POST'||!allowed.has(origin))return transport(req);
    if(active>=maxIngress)return new Response(JSON.stringify({ok:false,code:'busy'}),{status:503,headers:{'Cache-Control':'private, no-store, max-age=0','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Access-Control-Allow-Origin':origin,'Vary':'Origin'}});
    active++;
    try{return await transport(req)}finally{active--}
  };
}
