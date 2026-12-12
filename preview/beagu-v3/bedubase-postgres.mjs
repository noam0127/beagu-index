// DEV-0713: unmounted PostgreSQL candidate, no DB credentials or network calls.
// execute({text,values,signal}) must use the primary, a separate role per
// reader/publisher, bound parameters and return a plain array of result rows.
// No auto-bootstrap, stale replica, retry after ambiguous commit, or source fetch.
import {bedubaseExportProof,createBedubasePublisher,createBedubaseAuthorityCheck} from './bedubase-approved.mjs';
const EXPORT_SQL='SELECT revision::text AS revision, digest, approved_export AS "approvedExport" FROM bedubase_private.approved_head WHERE slot = 1';
const HEAD_SQL='SELECT revision::text AS revision, digest, approved_export->>\'checkedAt\' AS "checkedAt" FROM bedubase_private.approved_head WHERE slot = 1';
const CAS_SQL='UPDATE bedubase_private.approved_head SET revision = $3::bigint, digest = $4::text, approved_export = $5::jsonb WHERE slot = 1 AND revision = $1::bigint AND digest = $2::text AND $3::bigint = revision + 1 RETURNING revision::text AS revision, digest';
const exact=(v,ks)=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const decimal=v=>typeof v==='string'&&/^(0|[1-9][0-9]{0,15})$/.test(v)&&Number.isSafeInteger(Number(v));
const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const same=(a,b)=>a.revision===b.revision&&a.digest===b.digest;
const one=(rows,keys)=>Array.isArray(rows)&&rows.length===1&&exact(rows[0],keys)?rows[0]:null;
function proof(row){
 if(!row||!decimal(row.revision)||!hash(row.digest))throw Error('invalid committed head');
 return {revision:Number(row.revision),digest:row.digest};
}
function fresh(s,now){
 return decimal(s)&&Number.isSafeInteger(now)&&Number(s)<=now&&now-Number(s)<=60000;
}
function config(execute,clock){
 if(typeof execute!=='function'||typeof clock!=='function')throw Error('invalid postgres adapter');
}
async function query(execute,text,values,signal){
 if(signal?.aborted)throw Error('cancelled');
 const rows=await execute({text,values,signal});
 if(signal?.aborted)throw Error('cancelled');
 return rows;
}
// Only export and head reads. No publication method is exposed to a reader.
export function createBedubasePostgresReader({execute,clock=Date.now}={}){
 config(execute,clock);
 const readCommittedHead=async signal=>{
  const row=one(await query(execute,HEAD_SQL,[],signal),['revision','digest','checkedAt']);
  if(!row||!fresh(row.checkedAt,clock()))throw Error('expired or missing committed head');
  return proof(row);
 };
 const readBedubase=async signal=>{
  const row=one(await query(execute,EXPORT_SQL,[],signal),['revision','digest','approvedExport']);
  const head=proof(row);
  // The persisted approval observation timestamp is not refreshed by reads.
  const actual=await bedubaseExportProof(row.approvedExport,clock());
  if(signal?.aborted||!same(head,actual)||!fresh(String(row.approvedExport.checkedAt),clock()))throw Error('invalid committed export');
  return row.approvedExport;
 };
 return Object.freeze({readBedubase,checkBedubaseRevision:createBedubaseAuthorityCheck({readCommittedHead})});
}
// The approved publisher is a separate capability. Never give its execute
// function to the request worker. Upstream explicit approvals remain required.
export function createBedubasePostgresPublisher({execute,clock=Date.now}={}){
 config(execute,clock);
 return createBedubasePublisher({clock,commitApprovedExport:async ({expected,next,approvedExport},signal)=>{
  // Single conditional UPDATE atomically replaces both proof and projection.
  // Zero rows is conflict; wrong/ambiguous response must not report success.
  const values=[String(expected.revision),expected.digest,String(next.revision),next.digest,JSON.stringify(approvedExport)];
  const row=one(await query(execute,CAS_SQL,values,signal),['revision','digest']);
  return row!==null&&same(proof(row),next);
 }});
}
