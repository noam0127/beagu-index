'use strict';
const {execFileSync}=require('node:child_process');
const fs=require('node:fs');
const {isHeroColorPaths,reviewedColorOnly}=require('./hero-color-scope.cjs');
const {PAGE,isIntroPaths,reviewedIntroOnly}=require('./intro-copy-scope.cjs');
const main=['index.html','search.html','statistics.html','school-report.html','games.html','challenge.html','search-lv1.html'];
const compact=[
 {robot:false,width:1280,pages:main,interactive:true},
 {robot:false,width:390,pages:[...main,'release-policy.html'],interactive:true},
 {robot:false,width:320,pages:['index.html','search.html'],interactive:false},
 {robot:false,width:768,pages:['index.html','statistics.html'],interactive:false},
 {robot:true,width:1280,pages:['index.html','methodology.html','school-culture.html'],interactive:false},
 {robot:true,width:375,pages:['index.html','school-report.html'],interactive:false}
];
const retired=require('./retired-test-paths-v122.json');
const safe=new Set([...retired,'tests/site-release-packaging.py','tests/helpers/retired-test-paths-v122.json','tests/v122-retired-test-dependencies.cjs','scripts/test-school-first-landing.cjs','scripts/test-participation-browser.cjs','.github/workflows/v121-authorization-privacy.yml','release-info.json','release-candidate.json','development-roadmap.json','scripts/release-manager/candidate-source.json','tests/v11500-harmonious-browser.cjs','tests/helpers/browser-matrix-v122.cjs','tests/v122-browser-matrix.cjs','.github/workflows/v121-browser-ui.yml']);
function isCompact(paths){return Array.isArray(paths)&&paths.length>0&&paths.every(p=>safe.has(p)||/^docs\/releases\/[^/]+\.md$/.test(p));}
function plan(pages,paths,{reviewedColor=false,reviewedIntro=false}={}){
 const full=[false,true].flatMap(robot=>(robot?[1280,375]:[1280,320,360,375,390,430,768]).map(width=>({robot,width,pages:[...pages],interactive:!robot})));
 // Keep every page at desktop/mobile and both robot widths, plus all
 // primary pages at every existing human width. Landing and WebKit unchanged.
 if(reviewedColor&&isHeroColorPaths(paths)&&main.every(p=>pages.includes(p)))return {mode:'reviewed-hero-color',cases:full.map(c=>c.robot||c.width===1280||c.width===390?c:{...c,pages:[...main]})};
 if(reviewedIntro&&isIntroPaths(paths)&&[...main,PAGE].every(p=>pages.includes(p)))return {mode:'reviewed-intro-copy',cases:full.map(c=>c.robot||c.width===1280||c.width===390?c:{...c,pages:[...main,PAGE]})};
 if(!isCompact(paths))return {mode:'full',cases:full};
 if(!compact.every(c=>c.pages.every(p=>pages.includes(p))))throw Error('compact page set not covered');
 return {mode:'compact',cases:compact.map(c=>({...c,pages:[...c.pages]}))};
}
function changed(root){
 try{
  const r=JSON.parse(fs.readFileSync(root+'/scripts/release-manager/candidate-source.json','utf8'));
  const base=r.baseline.sha;
  if(!/^[a-f0-9]{40}$/.test(base))return null;
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:8*1024*1024});
  const head=git('rev-parse','HEAD').trim();
  if(process.env.CANDIDATE_SHA&&process.env.CANDIDATE_SHA!==head)return null;
  git('merge-base','--is-ancestor',base,head);
  if(git('status','--porcelain','--untracked-files=no').trim())return null;
  return git('diff','--no-renames','--name-only','-z',base,head).split('\0').filter(Boolean);
 }catch{return null;}
}
function landingPlan(paths,webkit=false){
 if(webkit)return {home:[[390,'light']],static:[[390,'light']],guides:[]};
 if(!isCompact(paths))return {home:[320,360,375,390,430,768,1024,1365].flatMap(w=>['light','dark'].map(c=>[w,c])),static:[320,390,768,1365].flatMap(w=>['light','dark'].map(c=>[w,c])),guides:[[320,'light'],[320,'dark'],[1365,'light'],[1365,'dark']]};
 return {home:[[320,'light'],[390,'dark'],[768,'light'],[1365,'dark']],static:[[390,'dark'],[1365,'light']],guides:[[390,'dark']]};
}
module.exports={plan,changed,isCompact,landingPlan,reviewedColorOnly,reviewedIntroOnly};
