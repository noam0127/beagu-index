// DEV-0757: isolated execution of the actual copy handler, not a browser or live authentication test.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../js/challenge.js',import.meta.url),'utf8');
const start=src.indexOf("  byId('copyChallengeLoginCode')?.addEventListener"),end=src.indexOf("  copyIdentityCode.addEventListener",start);
assert(start>=0&&end>start);
const create=new Function("fixture","let activeSession='session',epoch=1;const byId=fixture.byId,loggedCode=fixture.loggedCode,currentSession=fixture.currentSession,navigator=fixture.navigator;"+src.slice(start,end)+";return {invalidate(){epoch++;activeSession='other'}}");
for(const mode of ["success","hidden","missing","protected","expired","rejected","late"]){
 let click,writes=[],release;
 const feedback={textContent:""},panel={hidden:mode==="hidden"},protectedArea={hidden:mode==="protected"};
 const code=mode==="missing"?"":"fixture-code";let current="session";
 const nodes={copyChallengeLoginCode:{addEventListener:(type,fn)=>{click=fn}},challengeLoginCodePanel:panel,challengeLoginCodeCopyFeedback:feedback,challengeProtected:protectedArea};
 const fixture={byId:id=>nodes[id],loggedCode:()=>current==="session"?code:"",currentSession:()=>current,navigator:{clipboard:{writeText:async x=>{writes.push(x);if(mode==="rejected")throw Error("no");if(mode==="late")await new Promise(r=>release=r)}}}};
 const instance=create(fixture);if(mode==="expired")current="other";
 const pending=click();if(mode==="late"){instance.invalidate();current="other";release();}await pending;
 const valid=mode==="success"?writes.length===1&&feedback.textContent.includes("복사했습니다"):mode==="rejected"?writes.length===1&&feedback.textContent.includes("지원되지"):mode==="late"?writes.length===1&&feedback.textContent==="":writes.length===0&&feedback.textContent==="";
 assert(valid,mode);
}
console.log('PASS 7 synthetic member login copy scenarios');
