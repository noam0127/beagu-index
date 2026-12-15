'use strict';
const assert=require('node:assert/strict'),{createHash}=require('node:crypto'),{execFileSync}=require('node:child_process');
const sources=new Map([
  [
    "supabase/functions/beagu-level-api/index.ts",
    "f87b5be1b2e0049aa538c6efaa5f758cfb716117b22f112aaf984861c688c941"
  ],
  [
    "supabase/functions/_shared/participation-auth-v2.mjs",
    "3ee742b671c02d53001a2951511048d22f0ad6ed68e6d6ff92c4d413d2577f45"
  ],
  [
    "supabase/migrations/20261216002000_member_login_v2.sql",
    "ac59fd7186e23eaad5bce650862ef2191b27fbcf98d8fe31f1d9f09b6eb1f3d6"
  ]
]);
function approved(read){
 for(const [p,h] of sources)assert.equal(createHash('sha256').update(read(p).replace(/\r\n/g,'\n')).digest('hex'),h,p+' exact reviewed stage-2 source');
 return new Set(sources.keys());
}
function beforeUnified(read){
 approved(read);
 const entry='supabase/functions/beagu-level-api/index.ts';
 const before=execFileSync('git',['show','e1db5e479ce636942db922b931979eaaed5370aa:'+entry],{encoding:'utf8',maxBuffer:4*1024*1024});
 let current=read(entry).replace(/\r\n/g,'\n');
 for(const added of ["import {createParticipationAuth} from '../_shared/participation-auth-v2.mjs';\n",'// Lv3 personal codes are exercised only by isolated tests, never enabled here.\nconst participationAuth=createParticipationAuth({admin,allowLevel3:false});\n']){
  assert.equal(current.split(added).length,2);current=current.replace(added,'');
 }
 const part=(s,a,b)=>{const start=s.indexOf(a),end=s.indexOf(b,start);assert.ok(start>=0&&end>start);return s.slice(start,end);};
 for(const [a,b] of [["  if(body.action==='login'){",'  // Optional celebration claim'],["  if(body.action==='logout'","  if(body.action==='honor_hall'){"]])current=current.replace(part(current,a,b),part(before,a,b));
 assert.equal(current,before,'only the reviewed login/verify/logout delegation differs from the actual v2.00.30 API; every protected read is byte-identical');
 return current;
}
function beforeAuthCache(path,html){
 if(!path.endsWith('.html')||!html.includes('member20261216login'))return html;
 const baseline=execFileSync('git',['show','e1db5e479ce636942db922b931979eaaed5370aa:'+path],{encoding:'utf8',maxBuffer:4*1024*1024});
 const tags=/<script(?: defer)? src="(js\/(?:beagu-level-state-v1|beagu-participation-auth-v2|beagu-member-stage1-v1|challenge-access-v1)\.js)\?v=member20261216login"><\/script>/g;
 return html.replace(tags,(tag,asset)=>{
  const matches=[...baseline.matchAll(/<script(?: defer)? src="(js\/[^"?]+)\?v=([\w-]+)"><\/script>/g)].filter(x=>x[1]===asset);
  assert.equal(matches.length,1,path+' unique previous authentication asset');
  assert.equal(tag,matches[0][0].replace('?v='+matches[0][2],'?v=member20261216login'),'only the cache key may change');
  return matches[0][0];
 });
}
module.exports={approved,beforeUnified,beforeAuthCache};
