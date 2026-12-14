// DEV-0713: unmounted authoritative revision/CAS boundary for public reference metadata.
// Adapter MUST provide strongly consistent reads and atomic compare-and-swap.
// No DB installation, scheduling, credentials, raw documents or browser write endpoint.
import {createReferenceIndex} from './education-reference-ledger.mjs';
const exact=(o,ks)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===ks.length&&ks.every(k=>Object.hasOwn(o,k));
const clone=x=>JSON.parse(JSON.stringify(x));
const revision=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const result=status=>({status});
function snapshot(v){
 if(!exact(v,['revision','history'])||!revision(v.revision))throw Error('invalid snapshot');
 const index=createReferenceIndex(v.history);
 return {revision:v.revision,history:clone(v.history),index};
}
function same(a,b){return JSON.stringify(a)===JSON.stringify(b)}
export function createReferenceStore({readSnapshot,compareAndSwap,authorizeChange}={}){
 if(![readSnapshot,compareAndSwap,authorizeChange].every(f=>typeof f==='function'))throw Error('invalid store configuration');
 async function read(signal){
  if(signal?.aborted)throw Error('cancelled');
  const s=snapshot(await readSnapshot(signal));
  if(signal?.aborted)throw Error('cancelled');
  return s;
 }
 async function readReferences(signal){
  const s=await read(signal);
  return {revision:s.revision,history:s.history};
 }
 // Only an internal reviewed change can reach this method. Approval is verified
 // against the exact current version and full proposed row by trusted adapter.
 // Never auto-retry an ambiguous write. A later read must resolve its outcome.
 async function append({expectedRevision,row,approval}={},context,signal){
  if(signal?.aborted)return result('cancelled');
  if(!revision(expectedRevision)||!row||typeof row!=='object'||Array.isArray(row)||typeof approval!=='string'||approval.length<1||approval.length>128)return result('invalid_change');
  let proposed;
  try{proposed=clone(row);createReferenceIndex([proposed])}catch{return result('invalid_change')}
  try{
   const s=await read(signal);
   if(s.revision!==expectedRevision)return result('conflict');
   const prior=s.history.filter(x=>x.url===proposed.url).at(-1);
   // An explicit withdrawal may remove a previously visible record, never add
   // one. A rollback is not a metadata refresh.
   if(proposed.status==='withdrawn'&&!prior)return result('invalid_change');
   if(prior&&proposed.status!=='withdrawn'&&((prior.sourceUpdatedOn!==null&&(proposed.sourceUpdatedOn===null||proposed.sourceUpdatedOn<prior.sourceUpdatedOn))||proposed.publishedOn!==prior.publishedOn))return result('review_required');
   const next=[...s.history,proposed];
   try{createReferenceIndex(next)}catch{return result('review_required')}
   const authorized=await authorizeChange(context,{approval,expectedRevision,row:clone(proposed)},signal);
   if(signal?.aborted)return result('cancelled');
   if(authorized!==true)return result('approval_required');
   const latest=await read(signal);
   if(latest.revision!==s.revision||!same(latest.history,s.history))return result('conflict');
   if(signal?.aborted)return result('cancelled');
   let written;
   try{written=await compareAndSwap({expectedRevision:s.revision,nextRevision:s.revision+1,history:clone(next)},signal)}
   catch{return result('outcome_unknown')}
   // Cancellation after an attempted CAS does not mean the write failed.
   if(signal?.aborted||typeof written!=='boolean')return result('outcome_unknown');
   if(!written)return result('conflict');
   return {status:'committed',revision:s.revision+1};
  }catch{return result(signal?.aborted?'cancelled':'unavailable')}
 }
 return Object.freeze({readReferences,append});
}
