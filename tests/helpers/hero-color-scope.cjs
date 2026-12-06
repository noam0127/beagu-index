'use strict';
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const ASSET='styles/beagu-aligned-heroes-v1290900.css';
const PAGES=Object.freeze(['games.html','search-lv1.html','search.html','statistics.html']);
const REVIEWED='88f8987c7aa5d3353fba60253addffe112147366';
const META=new Set(['release-info.json','release-candidate.json','development-roadmap.json','scripts/release-manager/candidate-source.json']);
const same=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
function isHeroColorPaths(paths){
 return Array.isArray(paths)&&new Set(paths).size===paths.length&&paths.includes(ASSET)&&PAGES.every(p=>paths.includes(p))&&paths.every(p=>typeof p==='string'&&(p===ASSET||PAGES.includes(p)||META.has(p)||/^docs\/releases\/[A-Za-z0-9._-]+\.md$/.test(p)));
}
// Both trees must retain the reviewed stylesheet skeleton. Only opaque
// six-digit literal color declarations may differ.
const canon=s=>s.replace(/([;{]\s*(?:color|background-color|border-color)\s*:\s*)#[0-9a-fA-F]{6}(?=\s*(?:!important\s*)?[;}])/g,'$1#000000');
function cssColorOnly(reviewed,before,after){
 return [reviewed,before,after].every(x=>typeof x==='string'&&x.length>0)&&before!==after&&canon(reviewed)===canon(before)&&canon(before)===canon(after);
}
function linkOnly(before,after){
 if(typeof before!=='string'||typeof after!=='string')return false;
 const link=/<link rel="stylesheet" href="styles\/beagu-aligned-heroes-v1290900\.css\?v=([A-Za-z0-9][A-Za-z0-9._-]*)">/g;
 const b=[...before.matchAll(link)],a=[...after.matchAll(link)];
 return b.length===1&&a.length===1&&b[0][1]!==a[0][1]&&before.replace(link,'<REVIEWED_CACHE_KEY>')===after.replace(link,'<REVIEWED_CACHE_KEY>');
}
function prove(paths,reviewed,before,after,refsBefore,refsAfter,readPage){
 if(!isHeroColorPaths(paths)||!Array.isArray(refsBefore)||!Array.isArray(refsAfter)||!same(refsBefore,PAGES)||!same(refsAfter,PAGES)||!cssColorOnly(reviewed,before,after))return false;
 return PAGES.every(p=>{const pair=readPage(p);return Array.isArray(pair)&&pair.length===2&&linkOnly(pair[0],pair[1]);});
}
function proveGitColor(root,paths,reviewed){
 if(!isHeroColorPaths(paths))return false;
 try{
  const record=JSON.parse(fs.readFileSync(root+'/scripts/release-manager/candidate-source.json','utf8'));
  const base=record.baseline.sha,git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',timeout:15000,maxBuffer:16*1024*1024}),head=git('rev-parse','HEAD').trim();
  if(!/^[a-f0-9]{40}$/.test(base)||!/^[a-f0-9]{40}$/.test(head)||(process.env.CANDIDATE_SHA&&process.env.CANDIDATE_SHA!==head))return false;
  git('merge-base','--is-ancestor',base,head);
  if(git('status','--porcelain','--untracked-files=no').trim()||git('diff','--no-renames','--summary',base,head).trim())return false;
  if(!same(paths,git('diff','--no-renames','--name-only','-z',base,head).split('\0').filter(Boolean)))return false;
  const get=(rev,p)=>git('show',rev+':'+p);
  // Only reviewed public pages and non-runtime test/release/CI records
  // may refer to the stylesheet. Additional references fall back to full.
  const refs=rev=>git('grep','-I','-l','-z','-F','-e',ASSET.split('/').at(-1),rev,'--').split('\0').filter(Boolean).map(x=>{
   if(!x.startsWith(rev+':'))throw Error('unknown grep reference');
   return x.slice(rev.length+1);
  }).filter(p=>!p.startsWith('tests/')&&!p.startsWith('docs/releases/')&&!p.startsWith('.github/')&&!META.has(p));
  return prove(paths,get(reviewed,ASSET),get(base,ASSET),get(head,ASSET),refs(base),refs(head),p=>[get(base,p),get(head,p)]);
 }catch{return false;}
}
function reviewedColorOnly(root,paths){return proveGitColor(root,paths,REVIEWED);}
module.exports={ASSET,PAGES,isHeroColorPaths,cssColorOnly,linkOnly,prove,reviewedColorOnly,proveGitColor};
