'use strict';
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const REVIEWED='7d382d62d3ad92d6507f2c95dd22705321d78edd',PAGE='about.html';
const META=new Set(['release-info.json','release-candidate.json','development-roadmap.json','scripts/release-manager/candidate-source.json']);
function isIntroPaths(paths){return Array.isArray(paths)&&new Set(paths).size===paths.length&&paths.includes(PAGE)&&paths.every(p=>typeof p==='string'&&(p===PAGE||META.has(p)||/^docs\/releases\/[A-Za-z0-9._-]+\.md$/.test(p)));}
const slot=/<section><h2>왜 이름이 배구지수인가요\?<\/h2><p>([^<>]+)<\/p><\/section>/g;
function skeleton(html){
 if(typeof html!=='string')return null;
 const found=[...html.matchAll(slot)];
 if(found.length!==1)return null;
 const text=found[0][1];
 if(text.length<20||text.length>250||!/^[가-힣A-Za-z0-9 ,.?!·()]+$/.test(text))return null;
 return html.replace(slot,'<REVIEWED_NAME_ORIGIN_PARAGRAPH>');
}
function proveCopy(paths,reviewed,before,after){
 const original=skeleton(reviewed),b=skeleton(before),a=skeleton(after);
 return isIntroPaths(paths)&&before!==after&&original!==null&&original===b&&b===a;
}
function reviewedIntroOnly(root,paths){
 if(!isIntroPaths(paths))return false;
 try{
 const record=JSON.parse(fs.readFileSync(root+'/scripts/release-manager/candidate-source.json','utf8')),base=record.baseline.sha;
 const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',timeout:15000,maxBuffer:16*1024*1024});
 const head=git('rev-parse','HEAD').trim();
 if(!/^[a-f0-9]{40}$/.test(base)||!/^[a-f0-9]{40}$/.test(head)||(process.env.CANDIDATE_SHA&&process.env.CANDIDATE_SHA!==head))return false;
 git('merge-base','--is-ancestor',base,head);
 if(git('status','--porcelain','--untracked-files=no').trim()||git('diff','--no-renames','--summary',base,head).trim())return false;
 const actual=git('diff','--no-renames','--name-only','-z',base,head).split('\0').filter(Boolean);
 if(JSON.stringify([...actual].sort())!==JSON.stringify([...paths].sort()))return false;
 return proveCopy(paths,git('show',REVIEWED+':'+PAGE),git('show',base+':'+PAGE),git('show',head+':'+PAGE));
 }catch{return false;}
}
module.exports={PAGE,isIntroPaths,proveCopy,reviewedIntroOnly};
