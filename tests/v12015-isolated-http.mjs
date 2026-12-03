import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
const blocked=()=>{throw Error('network or database access forbidden in isolated HTTP contract')};
function handler(path,admin=false){
 let serve;
 const raw=readFileSync(path,'utf8');
 const source=admin?raw.replace(/^import \{ createClient \} from "[^"]+";$/m,''):raw;
 const js=stripTypeScriptTypes(source,{mode:'strip'});
 runInNewContext(js,{Deno:{env:{get:()=> 'fixture-only'},serve:fn=>{serve=fn}},createClient:()=>({auth:{getUser:blocked},from:blocked,rpc:blocked}),fetch:blocked,Request,Response,Headers,TextEncoder,TextDecoder,AbortSignal,crypto,console});
 assert.equal(typeof serve,'function');
 return serve;
}
const gateway=handler('supabase/functions/beagu-telemetry-v2/index.ts');
const req=(body,origin='https://baeguindex.com')=>new Request('https://fixture.invalid',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
let r=await gateway(new Request('https://fixture.invalid'));assert.equal(r.status,200);assert.equal((await r.json()).status,'ready');
r=await gateway(req({action:'ping',visitor:'not-a-uuid',page:'index'}));assert.equal(r.status,400);
r=await gateway(req({},'https://invalid.example'));assert.equal(r.status,403);
const admin=handler('supabase/functions/beagu-admin-dashboard-v1/index.ts',true);
r=await admin(req({action:'live_traffic',period:'today'}));assert.equal(r.status,401);assert.equal((await r.json()).error,'authentication_required');
r=await admin(req({action:'live_traffic',period:'today'},'https://untrusted.example'));assert.equal(r.status,403);assert.equal((await r.json()).error,'origin_not_allowed');
console.log('PASS five actual server-source HTTP contracts, all network/DB access blocked');
