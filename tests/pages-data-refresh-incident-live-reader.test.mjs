import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createIncidentLiveReader} from '../docs/pages-data-refresh-incident-live-reader-candidate.mjs';
import incident from '../docs/pages-data-refresh-incident-review-candidate.cjs';
const {P}=incident,url='https://github.com/'+P.repo+'/actions/runs/'+P.run;
function fixture(){
 const f={calls:[],counts:{},edit:(k,r)=>r,dir:'fixture-directory'};
 f.rows={'/git/ref/heads/main':{object:{type:'commit',sha:P.controller}},'/pages':{cname:'baeguindex.com',build_type:'workflow'},['/pages/deployments/'+P.controller]:{status:''},'/deployments':[{id:1,sha:P.controller,environment:'github-pages',task:'deploy'}],'/deployments/1/statuses':[{id:3,state:'failure',log_url:url,target_url:url+'/job/'+P.runnerJob},{id:2,state:'in_progress',log_url:url,target_url:url}]};
 f.make=()=>createIncidentLiveReader({token:'fixture-only',nonce:()=>String(f.calls.length),fetcher:async(u,o)=>{
  const p=new URL(u);assert.equal(o.method,'GET');assert.equal(o.redirect,'error');assert.equal(o.cache,'no-store');f.calls.push(p.href);
  if(p.hostname==='baeguindex.com'){
   assert.equal(o.headers.Authorization,undefined);
   return f.edit(p.pathname,new Response(p.pathname==='/release-info.json'?JSON.stringify({schema:1,environment:'production',commit:P.production,version:P.version}):f.dir));
  }
  assert.equal(p.hostname,'api.github.com');assert.equal(o.headers.Authorization,'Bearer fixture-only');
  const k=p.pathname.replace('/repos/'+P.repo,'');f.counts[k]=(f.counts[k]||0)+1;assert(Object.hasOwn(f.rows,k));
  return f.edit(k,new Response(JSON.stringify(f.rows[k])));
 }});
 return f;
}
test('two real HTTP-shaped GET rounds, no public auth, exact provider ownership and byte-derived blob',async()=>{
 const f=fixture(),o=await f.make().gather();
 assert.equal(f.calls.length,14);assert.equal(o.provider.generic[0].run_id,P.run);assert.equal(o.provider.pagesReads.length,2);assert.equal(o.publicReads.length,2);
 const b=createHash('sha1').update('blob '+Buffer.byteLength(f.dir)+'\0'+f.dir).digest('hex');assert(o.publicReads.every(r=>r.blob===b));
});
for(const [n,mut] of [
 ['main changed',f=>f.rows['/git/ref/heads/main'].object.sha=P.production],
 ['site wrong',f=>f.rows['/pages'].cname='wrong.example'],
 ['pages used',f=>f.rows['/pages/deployments/'+P.controller].status='succeed'],
 ['duplicate deployment',f=>f.rows['/deployments'].push({...f.rows['/deployments'][0],id:9})],
 ['foreign run URL',f=>f.rows['/deployments/1/statuses'][0].log_url=url+'1'],
 ['foreign job URL',f=>f.rows['/deployments/1/statuses'][0].target_url=url+'/job/9'],
 ['prior success',f=>f.rows['/deployments/1/statuses'][1].state='success'],
 ['nonterminal',f=>f.rows['/deployments/1/statuses'][0].state='in_progress'],
 ['pagination',f=>f.edit=(k,r)=>k==='/deployments'?new Response(JSON.stringify(f.rows[k]),{headers:{Link:'next'}}):r],
 ['404 not proof',f=>f.edit=(k,r)=>k==='/pages/deployments/'+P.controller?new Response('',{status:404}):r],
 ['second round changed',f=>f.edit=(k,r)=>k==='/deployments/1/statuses'&&f.counts[k]===2?new Response(JSON.stringify([{...f.rows[k][0],id:99},f.rows[k][1]])):r],
 ['network unavailable',f=>f.edit=(k,r)=>{if(k==='/pages')throw Error('private body');return r;}]
])test(n,async()=>{const f=fixture();mut(f);const o=await f.make().gather();assert.equal(o.provider,undefined);assert.equal(o.publicReads.length,2);});
test('public failure is absent, not old blob evidence',async()=>{const f=fixture();f.edit=(k,r)=>k==='/release-info.json'?new Response('',{status:403}):r;const o=await f.make().gather();assert.equal(o.publicReads,undefined);assert(o.provider);});
