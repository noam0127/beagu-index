'use strict';
// DEV-0719 exact candidate contract. This verifies reviewed bytes and does not authorize deployment.
const fs=require('node:fs'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const files=new Map([
 ['supabase/sql/culture_chat_publish_v1_install.sql','6db03eeb8d4642e89dc87c959b029076620bf885'],
 ['supabase/sql/culture_cms_engagement_v1_install.sql','9bdce94ec04f00de61b79311afd2f1c7461695e0'],
 ['supabase/functions/beagu-culture-cms-engagement-v1/index.ts','58313dccad3dbe9c4a976e71da42523f34454a93'],
 ['supabase/sql/tests/culture_chat_publish_v1_regression.sql','b2b761a635f1c7463038d35d0f112de0347ffd5e'],
 ['supabase/sql/tests/culture_cms_engagement_v1_regression.sql','64bae253878d91282a76975234fce3d14d917bc9']
]);
const active=fs.existsSync('supabase/sql/culture_chat_publish_v1_install.sql');
function verify(){
 if(!active)return new Set();
 for(const [p,expected] of files){
  assert.equal(execFileSync('git',['hash-object',p],{encoding:'utf8'}).trim(),expected,p+' reviewed candidate bytes');
 }
 execFileSync('node',['tests/culture-chat-cms-v1.cjs'],{stdio:'inherit'});
 execFileSync('node',['tests/culture-stat-notes-v1.cjs'],{stdio:'inherit'});
 return new Set(files.keys());
}
function expectedDiscovery(path,old){
 if(!active)return old;
 if(path==='robots.txt')return old.replaceAll('Allow: /culture-reports.html$\n','Allow: /culture-reports.html$\nAllow: /culture-reports.html?issue=\nAllow: /culture-reports.html?archive=1\nAllow: /culture-reports.html?article=\n');
 if(path==='sitemap.xml')return old.replace('</urlset>','<url><loc>https://baeguindex.com/culture-reports.html?archive=1</loc></url>\n</urlset>');
 return old;
}
module.exports={verify,expectedDiscovery};
