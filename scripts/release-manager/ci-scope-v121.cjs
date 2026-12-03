'use strict';
// Conservative selection plan. This preview cannot authorize a release or skip an actual required check.
const all=Object.freeze(['release-admin','privacy','school-ui','ai-mcp','games-challenge','readiness']);
function select(paths){
 if(!Array.isArray(paths)||!paths.length||paths.some(p=>typeof p!=='string'||!p||p.includes('..')||p.startsWith('/')))return [...all];
 const out=new Set(['release-admin','privacy','readiness']);
 for(const p of paths){
  if(/^tests\/v12100-/.test(p))return [...all];
  if(/^docs\/releases\/[^/]+\.md$/.test(p))continue;
  if(/^ai\/(?:public-school-search-v1|public-school-http-v1|public-school-mcp-v1|local-mcp-server-v1|local-server-v1)\.mjs$/.test(p)){out.add('ai-mcp');out.add('school-ui');continue;}
  if(/^styles\/(?:beagu-report-navigation-v12012|postit-entry-links-v1)\.css$/.test(p)){out.add('school-ui');continue;}
  return [...all];
 }
 return all.filter(g=>out.has(g));
}
module.exports={all,select};
