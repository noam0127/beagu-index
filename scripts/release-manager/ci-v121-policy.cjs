'use strict';
const WORKFLOWS=[
  {
    "id": "release-integrity",
    "name": "Clean release code-only validation",
    "path": ".github/workflows/clean-release-validation.yml",
    "mandatory": true
  },
  {
    "id": "authorization-privacy",
    "name": "v1.21 authorization-privacy validation",
    "path": ".github/workflows/v121-authorization-privacy.yml",
    "mandatory": true
  },
  {
    "id": "school-data",
    "name": "v1.21 school-data validation",
    "path": ".github/workflows/v121-school-data.yml",
    "mandatory": false
  },
  {
    "id": "browser-ui",
    "name": "v1.21 browser-ui validation",
    "path": ".github/workflows/v121-browser-ui.yml",
    "mandatory": false
  },
  {
    "id": "ai-mcp-publication",
    "name": "v1.21 ai-mcp-publication validation",
    "path": ".github/workflows/v121-ai-mcp-publication.yml",
    "mandatory": false
  },
  {
    "id": "games-challenge",
    "name": "v1.21 games-challenge validation",
    "path": ".github/workflows/v121-games-challenge.yml",
    "mandatory": false
  }
];
const REPO='noam0127/beagu-index';
const SHA=/^[a-f0-9]{40}$/;
const ISOLATED_TEST_OWNERS=Object.freeze({
 'tests/school-facilities-browser-v11126.mjs':'school-data',
 'tests/school-facts-browser-v112011.mjs':'school-data',
 'tests/v11406-communication-browser.cjs':'ai-mcp-publication',
 'tests/v11500-harmonious-browser.cjs':'browser-ui'
});
function select(paths){
 const all=WORKFLOWS.map(x=>x.id),required=WORKFLOWS.filter(x=>x.mandatory).map(x=>x.id),chosen=new Set(required),reasons=[];
 if(!Array.isArray(paths)||!paths.length)return {groups:all,full:true,reasons:['empty-or-unknown-change-set']};
 const releaseMeta=new Set(['release-info.json','release-candidate.json','development-roadmap.json','scripts/release-manager/candidate-source.json']);
 let substantive=0;
 for(const p of paths){
  if(typeof p!=='string'||!p||p.includes('..')||p.startsWith('/'))return {groups:all,full:true,reasons:['invalid-path']};
  if(releaseMeta.has(p))continue;
  substantive++;
  if(/^docs\/releases\/[^/]+\.md$/.test(p)){reasons.push('internal-doc:'+p);continue}
  if(/^(?:agents\/|ai\/|llms\.txt$)/.test(p)){chosen.add('ai-mcp-publication');reasons.push('AI:'+p);continue}
  if(/^js\/arcade-[a-zA-Z0-9._-]+\.js$/.test(p)){for(const g of ['games-challenge','school-data','browser-ui'])chosen.add(g);reasons.push('game:'+p);continue}
  if(Object.hasOwn(ISOLATED_TEST_OWNERS,p)){const owner=ISOLATED_TEST_OWNERS[p];chosen.add(owner);reasons.push('isolated-test:'+owner+':'+p);continue}
  // Shared UI, data, authentication, shared test and workflow changes cannot be narrowed safely.
  return {groups:all,full:true,reasons:['shared-or-unknown:'+p]};
 }
 if(!substantive)return {groups:all,full:true,reasons:['metadata-only']};
 return {groups:all.filter(x=>chosen.has(x)),full:chosen.size===all.length,reasons};
}
function evaluate(data,sha,{selfId}={}){
 if(!SHA.test(sha)||!Array.isArray(data?.workflow_runs)||!Number.isSafeInteger(data.total_count)||data.total_count!==data.workflow_runs.length)throw Error('incomplete CI result');
 const latest=new Map(),expected=new Map(WORKFLOWS.map(x=>[x.path,x]));
 for(const r of data.workflow_runs){
  if(r.head_sha!==sha||r.head_repository?.full_name!==REPO||r.event!=='pull_request')continue;
  const row=expected.get(r.path);
  if(!row||r.name!==row.name||!Number.isSafeInteger(r.id)||r.id<=0||!Number.isSafeInteger(r.run_attempt)||r.run_attempt<=0)throw Error('unexpected or mismatched CI identity');
  const prev=latest.get(r.path);
  if(!prev||r.id>prev.id||r.id===prev.id&&r.run_attempt>prev.run_attempt)latest.set(r.path,r);
 }
 const rows=WORKFLOWS.map(w=>{
  const r=latest.get(w.path);
  const state=!r?'missing':w.id==='release-integrity'&&selfId&&r.id===selfId&&r.status==='in_progress'?'self_pending':r.status!=='completed'?'pending':r.conclusion==='success'?'success':'failed';
  return {...w,state,id:r?.id??null,attempt:r?.run_attempt??null,conclusion:r?.conclusion??null};
 });
 return {rows,ready:rows.every(r=>r.state==='success'),upstreamReady:rows[0].state==='self_pending'&&rows.slice(1).every(r=>r.state==='success'),failed:rows.some(r=>r.state==='failed')};
}
module.exports={WORKFLOWS,REPO,SHA,select,evaluate,ISOLATED_TEST_OWNERS};
