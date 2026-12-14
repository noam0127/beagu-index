// DEV-0713: fetch-style route candidate only. No Deno.serve, live mount,
// credentials, provider, or operating database configuration.
import {createVerifiedBedubaseHost} from './bedubase-connection.mjs';

export const INTELLIGENCE_PATH='/v3/intelligence';
export const BEDUBASE_WATCH_PATH='/v3/bedubase/watch';
const exactOrigin=value=>{
 try{return typeof value==='string'&&value.startsWith('https://')&&new URL(value).origin===value}catch{return false}
};
const empty=status=>new Response(null,{status,headers:{
 'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff','Vary':'Origin'
}});
// Construct one verified host for both paths. No unchecked host injection.
// The platform adapter must forward the canonical request URL and signal,
// preserve response streaming (no buffering), and enforce TLS.
export async function createBedubaseRouteCandidate({endpointOrigin,...options}={}){
 if(!exactOrigin(endpointOrigin))throw Error('invalid route origin');
 const host=await createVerifiedBedubaseHost(options);
 let closed=false;
 async function handle(req){
  if(!(req instanceof Request))return empty(400);
  const url=new URL(req.url);
  if(url.origin!==endpointOrigin||url.search||url.hash||req.url.includes('?')||req.url.includes('#'))return empty(404);
  if(url.pathname!==INTELLIGENCE_PATH&&url.pathname!==BEDUBASE_WATCH_PATH)return empty(404);
  if(closed)return empty(503);
  try{
   const response=await (url.pathname===INTELLIGENCE_PATH?host.intelligence(req):host.watch(req));
   if(closed){void response.body?.cancel().catch(()=>{});return empty(503)}
   return response;
  }catch{return empty(503)}
 }
 function close(){if(!closed){closed=true;host.close()}}
 return Object.freeze({handle,close});
}
