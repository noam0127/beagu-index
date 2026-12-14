import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildHomeCandidate,ENTRY,HOME_BLOB} from '../preview/beagu-v3/home-integration.mjs';
const ANCHOR="</div></section>\n<style>#homeSchoolResults";
function cases(assert,html,blob){
 const after=buildHomeCandidate(html,blob);
 assert(after!==html,"candidate changed");
 assert(after.replace(ENTRY,"\n")===html,"exact reversible addition");
 assert(after.split('id="beaguV3Entry"').length===2,"one entry");
 assert(after.includes('href="preview/beagu-v3/index.html"'),"fixed relative entry");
 assert(ENTRY.includes('min-height:44px'),"touch target declaration");
 assert(ENTRY.includes('referrerpolicy="no-referrer"'),"no search URL referrer");
 assert(ENTRY.includes('개발 미리보기'),"not represented as a released AI");
 assert(!/[?&]|\b(?:script|iframe|onclick|onload|token|session)\b/i.test(ENTRY),"no state/query/script transfer");
 assert(after.indexOf('id="homeSchoolSearch"')<after.indexOf('id="beaguV3Entry"'),"existing search first");
 assert(after.indexOf('id="beaguV3Entry"')<after.indexOf('id="beaguUnifiedDiscovery"'),"entry before existing feed");
 for(const marker of ['id="homeSchoolSearch"','id="beaguUnifiedToolbar"','id="beaguUnifiedDiscovery"','id="beagu-primary-nav"','id="beaguLevelState"'])assert(after.split(marker).length===2,"existing marker "+marker);
 const rejects=(text,sha)=>{try{buildHomeCandidate(text,sha);return false}catch{return true}};
 assert(rejects(html,'wrong'),"stale baseline rejected");
 assert(rejects(after,blob),"duplicate insertion rejected");
 assert(rejects(html.replace('id="homeSchoolSearch"','id="changedSearch"'),blob),"missing search rejected");
 assert(rejects(html+ANCHOR,blob),"ambiguous insertion rejected");
 assert(rejects(html.replace(ANCHOR,'changed'),blob),"changed anchor rejected");
 assert(rejects(html+'<div id="beaguLevelState"></div>',blob),"duplicate ID rejected");
 return after;
}
const path=process.argv[2];
const html=path?readFileSync(path,'utf8'):'<nav id="beagu-primary-nav"></nav><div id="beaguLevelState"></div><section><input id="homeSchoolSearch"><div id="beaguUnifiedToolbar">'+ANCHOR+'{}</style><div id="beaguUnifiedDiscovery"></div>';
if(path){const bytes=readFileSync(path);assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),HOME_BLOB);}
let count=0;
const candidate=cases((ok,msg)=>{assert.ok(ok,msg);count++},html,HOME_BLOB);
if(process.argv[3]){assert.ok(path,"exact blob required for browser candidate");writeFileSync(process.argv[3],candidate,{encoding:"utf8",flag:"wx"});}
console.log('PASS '+count+' home integration assertions ('+(path?'exact reviewed Git blob':'synthetic structure')+')');
