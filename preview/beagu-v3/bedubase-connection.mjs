// DEV-0713 review-only runtime connection contract; not a production mount.
// The host owns two exclusive, autocommit, primary-routed physical sessions.
// No connection strings, credentials, driver creation or database mutations.
import {createBedubaseHost} from './bedubase-host.mjs';

export const CONNECTION_AUDIT_SQL=`SELECT session_user::text AS "login",
 current_user::text AS "role", current_database()::text AS "database",
 pg_catalog.pg_backend_pid() AS "pid",
 (NOT pg_catalog.pg_is_in_recovery()
  AND pg_catalog.current_setting('transaction_isolation') = 'read committed'
  AND pg_catalog.current_setting('transaction_read_only') = 'off'
  AND r.rolcanlogin AND NOT r.rolsuper AND NOT r.rolinherit
  AND NOT r.rolcreaterole AND NOT r.rolcreatedb AND NOT r.rolreplication AND NOT r.rolbypassrls
  AND NOT EXISTS (SELECT 1 FROM pg_catalog.pg_auth_members m WHERE m.member=r.oid)
  AND c.relowner<>r.oid AND n.nspowner<>r.oid AND d.datdba<>r.oid
  AND pg_catalog.row_security_active(c.oid)
  AND pg_catalog.has_schema_privilege(n.oid,'USAGE')
  AND NOT pg_catalog.has_schema_privilege(n.oid,'CREATE')
  AND NOT pg_catalog.has_database_privilege(d.oid,'CREATE')
  AND NOT pg_catalog.has_table_privilege(c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
  AND NOT pg_catalog.has_any_column_privilege(c.oid,'INSERT,UPDATE,REFERENCES,SELECT WITH GRANT OPTION')
  AND pg_catalog.has_column_privilege(c.oid,'slot','SELECT')
  AND pg_catalog.has_column_privilege(c.oid,'revision','SELECT')
  AND pg_catalog.has_column_privilege(c.oid,'digest','SELECT')
  AND pg_catalog.has_column_privilege(c.oid,'checked_at','SELECT')
 ) AS "safe",
 pg_catalog.has_column_privilege(c.oid,'approved_export','SELECT') AS "canReadExport"
 FROM pg_catalog.pg_roles r
 JOIN pg_catalog.pg_class c ON c.relname='approved_head' AND c.relkind='r'
 JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace AND n.nspname='bedubase_private'
 JOIN pg_catalog.pg_database d ON d.datname=current_database()
 WHERE r.rolname=current_user`;
const HEAD='SELECT revision::text AS revision, digest, checked_at AS "checkedAt" FROM bedubase_private.approved_head WHERE slot = 1';
const EXPORT='SELECT revision::text AS revision, digest, approved_export AS "approvedExport" FROM bedubase_private.approved_head WHERE slot = 1';
const LISTEN='LISTEN bedubase_approval_changed';
const identifier=v=>typeof v==='string'&&v.length>0&&v.length<=63&&!/[\u0000-\u001f\u007f]/.test(v);
const fail=()=>Error('bedubase connection contract failed');

export function createBedubaseCheckedConnection({client,role,database,kind,deadlineMs=750}={}){
 if(!client||typeof client.query!=='function'||typeof client.on!=='function'||!identifier(role)||!identifier(database)||!['search','watch'].includes(kind)||!Number.isSafeInteger(deadlineMs)||deadlineMs<1||deadlineMs>2000)throw fail();
 let poisoned=false,pid=null;
 // A physical session is single-flight: do not interleave another operation
 // between its pre-audit, read and post-audit. Bound admitted work, not just SQL.
 const maxPending=16;
 let pending=0,tail=Promise.resolve();
 function schedule(work,signal){
  if(poisoned||pending>=maxPending)return Promise.reject(fail());
  if(signal?.aborted)return Promise.reject(Error('cancelled'));
  const admitted=performance.now();pending++;
  const result=tail.then(()=>{
   if(poisoned||performance.now()-admitted>=deadlineMs)throw fail();
   if(signal?.aborted)throw Error('cancelled');
   return work();
  });
  const finished=result.finally(()=>{pending--});
  tail=finished.catch(()=>{});
  return finished;
 }
 const poison=()=>{poisoned=true};
 for(const event of ['error','end','close'])client.on(event,poison);
 async function bounded(sql,values=[]){
  if(poisoned)throw fail();
  let timer;
  try{
   const result=await Promise.race([Promise.resolve().then(()=>client.query(sql,values)),new Promise((_,reject)=>{timer=setTimeout(()=>reject(fail()),deadlineMs)})]);
   if(poisoned)throw fail();
   return result;
  }catch{poison();throw fail()}finally{clearTimeout(timer)}
 }
 async function audit(){
  try{
   const rows=(await bounded(CONNECTION_AUDIT_SQL))?.rows;
   const row=Array.isArray(rows)&&rows.length===1?rows[0]:null;
   if(!row||row.login!==role||row.role!==role||row.database!==database||row.safe!==true||row.canReadExport!==(kind==='search')||!Number.isSafeInteger(row.pid)||row.pid<1||(pid!==null&&pid!==row.pid))throw fail();
   pid=row.pid;
   return pid;
  }catch{poison();throw fail()}
 }
 async function query(sql,values=[],signal){
  if(signal?.aborted)throw Error('cancelled');
  if(!Array.isArray(values)||values.length||!(sql===HEAD||(kind==='search'?sql===EXPORT:sql===LISTEN)))throw fail();
  return schedule(async()=>{
   await audit();
   if(signal?.aborted)throw Error('cancelled');
   const result=await bounded(sql,values);
   // A role, privilege or backend change during a query must not yield content.
   await audit();
   if(signal?.aborted)throw Error('cancelled');
   return result;
  },signal);
 }
 return Object.freeze({verify:()=>schedule(audit),query,on:(event,fn)=>client.on(event,fn),close:poison});
}

// Only this explicit entrypoint is the checked-host candidate. The old host
// remains a synthetic test composition, not proof of production configuration.
// Same database name + stable PIDs do not attest cluster identity, TLS or
// exclusive connection ownership; deployment must separately review those.
export async function createVerifiedBedubaseHost({searchClient,notificationClient,searchRole,watchRole,database,connectionDeadlineMs=750,...options}={}){
 if(!searchClient||!notificationClient||searchClient===notificationClient||searchRole===watchRole||Object.hasOwn(options,'execute'))throw fail();
 const search=createBedubaseCheckedConnection({client:searchClient,role:searchRole,database,kind:'search',deadlineMs:connectionDeadlineMs});
 const watch=createBedubaseCheckedConnection({client:notificationClient,role:watchRole,database,kind:'watch',deadlineMs:connectionDeadlineMs});
 try{
  const [s,w]=await Promise.all([search.verify(),watch.verify()]);
  if(s===w)throw fail();
  const host=await createBedubaseHost({...options,notificationClient:watch,
   execute:async ({text,values,signal})=>(await search.query(text,values,signal))?.rows});
  return Object.freeze({...host,close:()=>{host.close();search.close();watch.close()}});
 }catch{search.close();watch.close();throw fail()}
}
