import {validResearchEdition} from './research-edition.mjs';
// Candidate wire boundary: only fixed preference commands and public research references.
import {validPreferenceCommand,validPreferenceState} from './preference-contract.mjs';
import {validWithdrawalCommand,validatedWithdrawalReply} from './withdrawal-protocol.mjs';
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const revision=n=>Number.isSafeInteger(n)&&n>=0;
const year=y=>[2023,2024,2025,2026,'change'].includes(y);
const ids=a=>Array.isArray(a)&&a.length>=1&&a.length<=12&&new Set(a).size===a.length&&a.every(id=>typeof id==='string'&&/^[a-z0-9-]{1,90}$/.test(id));
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const entry=e=>exact(e,['year','asOf','ids','edition'])&&year(e.year)&&date(e.asOf)&&ids(e.ids)&&validResearchEdition(e.edition);
export function validHistoryCommand(c){
 if(c?.action==='historyList')return exact(c,['action']);
 if(c?.action==='historyDelete')return exact(c,['action','expectedRevision','index'])&&revision(c.expectedRevision)&&Number.isSafeInteger(c.index)&&c.index>=0&&c.index<20;
 if(c?.action==='recordResearch')return exact(c,['action','expectedRevision','year','ids','edition'])&&revision(c.expectedRevision)&&year(c.year)&&ids(c.ids)&&validResearchEdition(c.edition);
 return ['historyEnable','historyReset','historyWithdraw'].includes(c?.action)&&exact(c,['action','expectedRevision'])&&revision(c.expectedRevision);
}
export function memoryServiceCommand(c){
 if(validPreferenceCommand(c)||validWithdrawalCommand(c))return {action:'preference',command:JSON.parse(JSON.stringify(c))};
 return validHistoryCommand(c)?JSON.parse(JSON.stringify(c)):null;
}
export function validatedMemoryReply(c,result){
 if(validWithdrawalCommand(c))return validatedWithdrawalReply(c,result);
 if(validPreferenceCommand(c)){
  if(!exact(result,['ok','state'])||result.ok!==true||!validPreferenceState(result.state))return null;
  const s=result.state;
  if(c.action!=='get'&&(s.revision!==c.expectedRevision+1||s.enabled!==(c.action!=='withdraw')||JSON.stringify(s.selected)!==JSON.stringify(c.action==='setTopics'?c.selected:[])))return null;
  return {ok:true,state:{enabled:s.enabled,revision:s.revision,selected:[...s.selected]}};
 }
 if(!validHistoryCommand(c)||!exact(result,['ok','history'])||result.ok!==true)return null;
 const h=result.history;
 if(!exact(h,['enabled','revision','entries'])||typeof h.enabled!=='boolean'||!revision(h.revision)||!Array.isArray(h.entries)||h.entries.length>20||!h.entries.every(entry)||(!h.enabled&&h.entries.length))return null;
 if(c.action!=='historyList'){
  if(h.revision!==c.expectedRevision+1||h.enabled!==(c.action!=='historyWithdraw'))return null;
  if(c.action==='recordResearch'){
   const last=h.entries.at(-1);
   if(!last||last.year!==c.year||last.edition!==c.edition||JSON.stringify(last.ids)!==JSON.stringify(c.ids))return null;
  }else if(c.action!=='historyDelete'&&h.entries.length)return null;
 }
 return {ok:true,history:{enabled:h.enabled,revision:h.revision,entries:h.entries.map(e=>({year:e.year,asOf:e.asOf,ids:[...e.ids],edition:e.edition}))}};
}
