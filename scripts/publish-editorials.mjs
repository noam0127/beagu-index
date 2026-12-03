// Prepare public versioned files locally. No network, DB, credentials or deployment.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const SITE='https://baeguindex.com/',dirs={human:'publications/human',agent:'agents/editorials'};
const cats=new Set(['report','qa','history','analysis2026','research','column']);
const slugOK=v=>typeof v==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(v)&&v!=='index';
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
const iso=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
const pii=/[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:\+?82[-.\s]?)?(?:0?1[016789]|0[2-6][1-5]?)[-.\s]?\d{3,4}[-.\s]?\d{4}|\d{6}[-\s]?\d{7}|(?:sb_secret_|service_role\s*[:=])/i;
const serialize=v=>JSON.stringify(v,null,2)+'\n';
const canonical=(a,slug,category)=>SITE+(a==='agent'?dirs.agent+'/'+slug+'.json':(category==='qa'?'faq.html':'culture-reports.html')+'?article='+encodeURIComponent(slug));
function fields(v){
 if(!exact(v,['title','body','source','limitations']))throw Error('Invalid content fields');
 const out={};
 for(const [k,n] of [['title',150],['body',30000],['source',2000],['limitations',2000]]){
  if(typeof v[k]!=='string'||!v[k].trim()||v[k].trim().length>n||pii.test(v[k]))throw Error('Invalid or sensitive field: '+k);
  out[k]=v[k].trim();
 }
 return out;
}
function document(a,slug,category,v,published,updated){
 if(!slugOK(slug)||!cats.has(category)||!iso(published)||!iso(updated)||published>updated)throw Error('Invalid identity or date');
 return {schema:'beagu.editorial.v1',audience:a,slug,category,publisher:'배구지수',language:'ko-KR',visibility:'public',...fields(v),published_at:published,updated_at:updated,canonical_url:canonical(a,slug,category),interpretation_policy:SITE+'ai-guide.html'};
}
function summary(d){return {slug:d.slug,audience:d.audience,category:d.category,title:d.title,published_at:d.published_at,updated_at:d.updated_at,url:d.canonical_url};}
function idx(a,docs){return {schema:'beagu.editorial-index.v1',audience:a,publisher:'배구지수',items:[...docs.values()].sort((x,y)=>y.published_at.localeCompare(x.published_at)||x.slug.localeCompare(y.slug)).map(summary)};}
function readState(root,a){
 const dir=path.join(root,dirs[a]),state=new Map();
 for(const e of fs.readdirSync(dir,{withFileTypes:true})){
  if(a==='human'&&e.isDirectory()&&e.name==='guide-sources'){
   const files=fs.readdirSync(path.join(dir,e.name),{withFileTypes:true});
   if(files.length!==2||files.some(f=>!f.isFile()||!['faq.html','culture-reports.html'].includes(f.name)))throw Error('Unexpected archived guide source');
   for(const f of files){const html=fs.readFileSync(path.join(dir,e.name,f.name),'utf8');if(!html.includes('<main')||html.includes('data-editorial-paused="true"'))throw Error('Invalid archived guide source');}
   continue;
  }
  if(!e.isFile()||!e.name.endsWith('.json'))throw Error('Unexpected publication file: '+e.name);
  if(e.name==='index.json')continue;
  const slug=e.name.slice(0,-5),raw=JSON.parse(fs.readFileSync(path.join(dir,e.name),'utf8'));
  const d=document(a,slug,raw.category,{title:raw.title,body:raw.body,source:raw.source,limitations:raw.limitations},raw.published_at,raw.updated_at);
  if(serialize(raw)!==serialize(d))throw Error('Invalid publication file '+e.name);
  state.set(slug,d);
 }
 const index=fs.readFileSync(path.join(dir,'index.json'),'utf8');
 if(index!==serialize(idx(a,state)))throw Error('Index out of sync: '+a);
 return state;
}
export function plan(root,rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>500)throw Error('Expected 1–500 operations');
 const states={human:readState(root,'human'),agent:readState(root,'agent')},seen=new Set(),changes=[];
 for(const [i,r] of rows.entries()){
  if(!exact(r,['operation','slug','category','audience','human','agent','date'])||!slugOK(r.slug)||!['human','agent','both'].includes(r.audience)||!['upsert','delete'].includes(r.operation)||!iso(r.date))throw Error('Invalid operation '+(i+1));
  const as=r.audience==='both'?['human','agent']:[r.audience];
  for(const a of Object.keys(dirs))if(!as.includes(a)&&Object.hasOwn(r,a))throw Error('Audience mismatch');
  if(r.operation==='delete'&&(Object.hasOwn(r,'human')||Object.hasOwn(r,'agent')||Object.hasOwn(r,'category')))throw Error('Delete accepts no content');
  for(const a of as){
   const key=a+'/'+r.slug;if(seen.has(key))throw Error('Duplicate operation: '+key);seen.add(key);
   const state=states[a],prev=state.get(r.slug),file=dirs[a]+'/'+r.slug+'.json';
   if(r.operation==='delete'){
    if(!prev)throw Error('Unknown article: '+key);state.delete(r.slug);changes.push({path:file,content:null});
   }else{
    if(prev&&r.date<prev.updated_at)throw Error('Backdated revision');
    const d=document(a,r.slug,r.category,r[a],prev?.published_at||r.date,r.date);state.set(r.slug,d);changes.push({path:file,content:serialize(d)});
   }
  }
 }
 for(const a of Object.keys(dirs))changes.push({path:dirs[a]+'/index.json',content:serialize(idx(a,states[a]))});
 return changes;
}
export function verify(root){for(const a of Object.keys(dirs))readState(root,a);}
export function apply(root,changes){for(const c of changes){const p=path.join(root,c.path);if(c.content===null)fs.unlinkSync(p);else fs.writeFileSync(p,c.content,'utf8');}}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const root=process.cwd();
 if(process.argv[2]==='--check'){verify(root);console.log('PASS: separate publication files and indexes');}
 else {
  const input=process.argv[2];if(!input)throw Error('Usage: node scripts/publish-editorials.mjs INPUT.json [--apply] or --check');
  if(fs.statSync(input).size>32*1024*1024)throw Error('Input too large');
  const changes=plan(root,JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,'')));
  if(process.argv.includes('--apply')){apply(root,changes);verify(root);console.log('Prepared '+changes.length+' file changes; commit together under the version release.');}
  else console.log(JSON.stringify(changes));
 }
}
