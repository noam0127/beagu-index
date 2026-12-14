import {createPreferencePanel} from '../preview/beagu-v3/preference-panel.mjs';
import {transitionPreference} from '../preview/beagu-v3/preference-contract.mjs';
let count=0;function check(ok,label){if(!ok)throw Error(label);count++}
const node=()=>({disabled:false,children:[],attrs:{},textContent:'',append(b){this.children.push(b)},setAttribute(k,v){this.attrs[k]=v}});
const controls=Object.fromEntries(['Status','Refresh','Enable','Reset','Withdraw','Topics'].map(k=>['accountInterest'+k,node()]));
const root={ownerDocument:{createElement:node},querySelector:k=>controls[k.slice(1)]};
const get=k=>controls['accountInterest'+k];
const A=Object.freeze({fixture:'A'}),B=Object.freeze({fixture:'B'});
let stored=null,late=null,hold=false,fail=false;const calls=[],views=[];
const panel=createPreferencePanel({root,topics:{school:'학교',culture:'문화'},onChange:s=>views.push(s),request:async(cmd,lease,signal)=>{
 calls.push({cmd,lease,signal});
 const perform=()=>{const r=transitionPreference(stored,cmd);if(r.ok&&cmd.action!=='get')stored=r.state;return r};
 if(hold){hold=false;return new Promise(resolve=>{late=()=>resolve(perform())})}
 if(fail){fail=false;return {ok:false,code:'timeout'}}
 return perform();
}});
const click=k=>get(k).onclick();
check(get('Enable').disabled&&get('Refresh').disabled,'detached defaults');
panel.attach(A);check(!get('Refresh').disabled&&get('Enable').disabled,'no enable before read');
await click('Refresh');check(!get('Enable').disabled&&get('Withdraw').disabled,'read disabled');
hold=true;const pending=click('Enable');
check(!get('Withdraw').disabled&&get('Enable').disabled,'withdraw available during enable');
await click('Withdraw');check(panel.snapshot().withdrawPending&&calls.at(-1).signal.aborted,'cancel delayed enable');
await click('Refresh');check(panel.snapshot().withdrawPending&&panel.snapshot().canWithdraw&&!panel.snapshot().enabled,'disabled read not proof');
check(get('Enable').disabled&&!get('Withdraw').disabled&&get('Status').textContent.includes('삭제 미확인'),'pending controls');
await click('Withdraw');check(stored.revision===1&&!stored.enabled&&!panel.snapshot().withdrawPending,'CAS tombstone even when disabled');
check(get('Status').textContent.includes('응답 확인'),'confirmed withdrawal status');
late();await pending;check(stored.revision===1&&!stored.enabled,'delayed enable rejected');
await click('Enable');check(panel.snapshot().enabled,'explicit new opt-in');
await get('Topics').children[0].onclick();check(panel.snapshot().selected[0]==='school'&&get('Topics').children[0].attrs['aria-pressed']==='true','topic button');
fail=true;await click('Withdraw');check(panel.snapshot().withdrawPending&&!panel.snapshot().enabled&&get('Status').textContent.includes('삭제 미확인'),'unknown delete hides');
await click('Refresh');check(!get('Withdraw').disabled&&get('Enable').disabled,'explicit retry');
await click('Withdraw');check(!stored.enabled&&stored.selected.length===0,'retry erases');
await click('Enable');await get('Topics').children[1].onclick();await click('Reset');check(panel.snapshot().enabled&&!panel.snapshot().selected.length,'reset');
hold=true;const old=click('Refresh');panel.detach();late();await old;check(!panel.snapshot().enabled&&get('Refresh').disabled,'detach ignores late response');
panel.attach(B);check(get('Enable').disabled,'new lease requires read');
check(views.filter(v=>v.withdrawPending).every(v=>!v.enabled&&!v.selected.length),'no pending feed disclosure');
check(calls.every(c=>Object.keys(c.cmd).every(k=>['action','expectedRevision','selected'].includes(k))),'allowlisted payload');
console.log('PASS '+count+' preference panel checks');
