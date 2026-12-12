/* DEV-0723 R5: staged type-list model. Server authorization remains mandatory. */
function plain(v){return v!==null&&typeof v==='object'&&!Array.isArray(v)}

function exact(v,ks){return plain(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k))}

function validType(v){return typeof v==='string'&&/^[EI][SN][TF][JP]$/.test(v)}

function validId(v){return typeof v==='string'&&/^[A-Z0-9]{7}$/.test(v)}

function validPage(v){return Number.isInteger(v)&&v>=1&&v<=750}

export function readContext(v){
 // A provider-owned verified access snapshot, never derived from a DOM label,
 // local level override, or a user-supplied request parameter.
 if(!exact(v,['verified','allowed','generation','baseLevel','mbtiEntitled'])||v.verified!==true||typeof v.allowed!=='boolean'||!Number.isSafeInteger(v.generation)||v.generation<0||![0,1,2,3].includes(v.baseLevel)||typeof v.mbtiEntitled!=='boolean')return null;
 if(v.allowed!==(v.baseLevel>=2||v.mbtiEntitled))return null;
 return Object.freeze({verified:true,allowed:v.allowed,generation:v.generation,baseLevel:v.baseLevel,mbtiEntitled:v.mbtiEntitled});
}

export function displayLevel(v){
 const c=readContext(v);return c?c.baseLevel<2&&c.mbtiEntitled?c.baseLevel+.5:c.baseLevel:null;
}

export function parseTypePage(body,requested,directory){
 if(!validType(requested?.type)||!validPage(requested?.page)||!(directory instanceof Map)||!exact(body,['status','type','page','total','rows'])||body.status!=='ready'||body.type!==requested.type||body.page!==requested.page||!Number.isInteger(body.total)||body.total<0||body.total>15000||!Array.isArray(body.rows)||body.rows.length!==Math.min(20,Math.max(0,body.total-(body.page-1)*20)))return null;
 const seen=new Set(),rows=[];
 for(const row of body.rows){
  if(!exact(row,['schoolId','type'])||!validId(row.schoolId)||row.type!==body.type||seen.has(row.schoolId))return null;
  const school=directory.get(row.schoolId);
  if(!school||school.id!==row.schoolId||typeof school.name!=='string'||!school.name.trim()||typeof school.region!=='string')return null;
  seen.add(row.schoolId);rows.push({id:row.schoolId,name:school.name,region:school.region,type:row.type});
 }
 const last=Math.max(1,Math.ceil(body.total/20));
 return {status:'ready',type:body.type,page:body.page,total:body.total,last,rows,previous:body.page>1,next:body.page<last};
}

export function createTypeListController({readPage,getAccess,getDirectory,render,makeAbort,schedule,cancelSchedule,ttlMs=60000}={}){
 if(![readPage,getAccess,getDirectory,render,makeAbort,schedule,cancelSchedule].every(f=>typeof f==='function')||!Number.isInteger(ttlMs)||ttlMs<1000||ttlMs>60000)throw Error('TYPE_LIST_DEPENDENCIES');
 let serial=0,active=null,timer=null;
 function reset(status='idle'){
  serial++;if(active){active.abort();active=null}if(timer!==null){cancelSchedule(timer);timer=null}
  render({status});
 }
 function context(){try{return readContext(getAccess())}catch{return null}}
 function same(a,b){return a&&b&&b.allowed===true&&a.generation===b.generation&&a.baseLevel===b.baseLevel&&a.mbtiEntitled===b.mbtiEntitled}
 async function load(type,page=1){
  reset();
  if(!validType(type)||!validPage(page)){render({status:'unavailable'});return}
  const start=context();if(!start?.allowed){render({status:'locked',level:displayLevel(start)});return}
  const seq=serial;
  let ac;
  try{ac=makeAbort();if(!ac||typeof ac.abort!=='function')throw Error('ABORT_REQUIRED');active=ac;
   render({status:'loading',type,page,level:displayLevel(start)});
   const result=await readPage({type,page,signal:ac.signal});
   if(seq!==serial)return;
   if(!same(start,context())){reset('locked');return}
   if(result?.status==='capability_required'||result?.status==='denied'){reset('locked');return}
   const data=parseTypePage(result,{type,page},getDirectory());
   if(!data){reset('unavailable');return}
   active=null;render({...data,level:displayLevel(start)});
   timer=schedule(()=>{if(serial===seq)reset('expired')},ttlMs);
  }catch{if(seq===serial)reset('unavailable')}
 }
 return Object.freeze({load,reset});
}
