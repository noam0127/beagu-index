// DEV-0713: unmounted service composition for Lv0-Lv2 intelligence.
// Live adapters and shared atomic quota MUST be installed and independently reviewed before use.
// No provider calls, API key, operating DB access or endpoint registration.
import {createLevelAuthorizer} from './level-authorizer.mjs';
import {createIntelligenceReader} from './intelligence-reader.mjs';
import {createIntelligenceTransport} from './intelligence-transport.mjs';
import {guardBedubaseRequests,isBedubaseDurableInvalidation} from './bedubase-invalidation.mjs';
export function createIntelligenceService({origins,checkSession,readPublic,readReferences,readBedubase=null,checkBedubaseRevision=null,bedubaseInvalidation=null,reserveQuota,callSchoolApi,digestToken,clock=Date.now,maxIngress=16,maxConcurrent=8,bodyDeadlineMs=1000,deadlineMs=5000,operationDeadlineMs=7000}={}){
 if(![checkSession,readPublic,readReferences,reserveQuota,callSchoolApi,clock].every(f=>typeof f==='function')||!Number.isSafeInteger(operationDeadlineMs)||operationDeadlineMs<=deadlineMs)throw Error('invalid service configuration');
 // The isolated reader may use a local-only fence for tests. A composed server
 // must not enable Bedubase without an independent authoritative head check.
 if(readBedubase!==null&&typeof checkBedubaseRevision!=='function')throw Error('approved revision authority required');
 if(readBedubase!==null&&!isBedubaseDurableInvalidation(bedubaseInvalidation))throw Error('durable approval guard required');
 if(readBedubase===null&&(bedubaseInvalidation!==null||checkBedubaseRevision!==null))throw Error('orphan approval authority');
 const authorizer=createLevelAuthorizer({checkSession,callSchoolApi,digestToken,clock});
 // Lv3 remains locked until #757 provides an independently verified entitlement adapter.
 // No static reference fallback in this composed server; each request reads the live approved ledger.
 const reader=createIntelligenceReader({authorize:authorizer.authorize,readLevelApi:authorizer.readLevelApi,readPublic,readReferences,readBedubase,checkBedubaseRevision,reserveQuota,clock,maxConcurrent,deadlineMs});
 const handle=bedubaseInvalidation===null?reader:guardBedubaseRequests(reader,bedubaseInvalidation);
 return createIntelligenceTransport({open:authorizer.open,handle,origins,maxConcurrent:maxIngress,bodyDeadlineMs,operationDeadlineMs});
}
