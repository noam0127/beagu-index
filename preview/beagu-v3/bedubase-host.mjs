// DEV-0713 isolated composition; not mounted, no credentials or live calls.
// Host must provide primary-only read executor and dedicated notification
// connection, both independently reviewed. No publisher capability is used.
import {createBedubaseDurableInvalidation} from './bedubase-invalidation.mjs';
import {createBedubasePostgresReader} from './bedubase-postgres.mjs';
import {createBedubaseDurableWatchTransport} from './bedubase-watch.mjs';
import {createIntelligenceService} from './intelligence-service.mjs';
import {createLevelAuthorizer} from './level-authorizer.mjs';

export async function createBedubaseHost({
 notificationClient,execute,origins,checkSession,readPublic,readReferences,
 reserveQuota,reserveWatch,callSchoolApi,digestToken,clock=Date.now,
 probeDeadlineMs=500,watchMaxConcurrent=128,watchLeaseMs=24000,
 watchStartupMs=1500,watchRecheckMs=5000
}={}){
 if(typeof reserveWatch!=='function')throw Error('watch quota required');
 const guard=createBedubaseDurableInvalidation({client:notificationClient,clock,probeDeadlineMs});
 try{
  const reader=createBedubasePostgresReader({execute,clock});
  const intelligence=createIntelligenceService({
   origins,checkSession,readPublic,readReferences,reserveQuota,callSchoolApi,digestToken,clock,
   ...reader,bedubaseInvalidation:guard
  });
  const authorizer=createLevelAuthorizer({checkSession,digestToken,clock});
  const watch=createBedubaseDurableWatchTransport({
   guard,origins,reserve:reserveWatch,clock,maxConcurrent:watchMaxConcurrent,
   leaseMs:watchLeaseMs,startupMs:watchStartupMs,recheckMs:watchRecheckMs,
   // A single server-local context per stream, not per recheck or raw token map.
   // This preserves revision increments when identity changes at the same level.
   openAuthorization(token){
    const context=authorizer.open(token);
    return signal=>authorizer.authorize(context,signal);
   }
  });
  if(!await guard.start())throw Error('approval guard unavailable');
  // The caller owns disposal of the dedicated DB connection. Closing this
  // guard invalidates every watch and approved search; public guide remains.
  return Object.freeze({intelligence,watch,close:()=>guard.close()});
 }catch(e){guard.close();throw e}
}
