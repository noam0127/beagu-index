/* Home-only, common across levels. No session token, local historic fallback or
 * synthetic production value. The server publishes only mean + coverage.
 */
(function(root){
 'use strict';
 const ENDPOINT='https://snvzwrexuqavnfvzgxqj.supabase.co/functions/v1/beagu-level-api';
 const ACTION='public_home_feed_means',METHOD='available-year-mean-then-school-mean';
 const provinces=new Set(['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주']);
 const schoolId=id=>typeof id==='string'&&/^[A-Z0-9]{7}$/.test(id);
 function regionId(id){
  if(id==='national')return true;
  if(typeof id!=='string')return false;
  const p=id.split('\u001f'),office=p[1];
  return p.length===2&&provinces.has(p[0])&&typeof office==='string'&&office.length<=120&&office.trim()===office&&!/[\u0000-\u001f\u007f]/.test(office)&&(!office||office.endsWith('교육지원청'));
 }
 const ownKeys=(value,keys)=>!!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k));
 function failure(code,status){const error=new Error(code);error.code=code;if(status)error.status=status;return error;}
 function abortError(){const error=failure('ABORT_ERR');error.name='AbortError';return error;}
 function parseRows(rows,ids,schools){
  if(!Array.isArray(rows)||rows.length!==ids.length)throw failure('INVALID_HOME_FEED_MEANS');
  const allowed=new Set(ids),out=new Map();
  for(const row of rows){
   if(!ownKeys(row,['id','mean','years','schoolCount','status'])||!allowed.has(row.id)||out.has(row.id)||!Array.isArray(row.years)||row.years.length>4||row.years.some((year,i)=>!Number.isInteger(year)||year<2023||year>2026||(i>0&&year<=row.years[i-1]))||!Number.isSafeInteger(row.schoolCount)||row.schoolCount<0||row.schoolCount>100000)throw failure('INVALID_HOME_FEED_MEANS');
   if(row.status==='missing'){
    if(row.mean!==null||row.years.length||row.schoolCount!==0)throw failure('INVALID_HOME_FEED_MEANS');
   }else if(row.status==='ready'){
    if(typeof row.mean!=='number'||!Number.isFinite(row.mean)||row.mean<0||row.mean>100||!row.years.length||row.schoolCount<1||(schools&&row.schoolCount!==1))throw failure('INVALID_HOME_FEED_MEANS');
   }else throw failure('INVALID_HOME_FEED_MEANS');
   out.set(row.id,Object.freeze({mean:row.mean,years:Object.freeze([...row.years]),schoolCount:row.schoolCount,status:row.status}));
  }
  return out;
 }
 function parseResponse(data,schoolIds,regionIds){
  if(!ownKeys(data,['schema','period','method','schools','regions'])||data.schema!==1||!Array.isArray(data.period)||data.period.length!==2||data.period[0]!==2023||data.period[1]!==2026||data.method!==METHOD)throw failure('INVALID_HOME_FEED_MEANS');
  return {schools:parseRows(data.schools,schoolIds,true),regions:parseRows(data.regions,regionIds,false)};
 }
 function consumer(promise,signal){
  if(!signal)return promise;
  if(signal.aborted)return Promise.reject(abortError());
  return new Promise((resolve,reject)=>{
   const abort=()=>{signal.removeEventListener('abort',abort);reject(abortError());};
   signal.addEventListener('abort',abort,{once:true});
   promise.then(value=>{signal.removeEventListener('abort',abort);resolve(value);},error=>{signal.removeEventListener('abort',abort);reject(error);});
  });
 }
 function createHomeFeedMeanLoader({fetchImpl=(...args)=>root.fetch(...args),endpoint=ENDPOINT,now=()=>Date.now(),ttl=30000,timeoutMs=12000}={}){
  if(typeof fetchImpl!=='function'||typeof endpoint!=='string'||!Number.isFinite(ttl)||ttl<0||ttl>30000||!Number.isFinite(timeoutMs)||timeoutMs<1)throw failure('INVALID_HOME_FEED_LOADER');
  const states={schools:{cache:new Map(),current:new Map(),pending:new Map(),epoch:0},regions:{cache:new Map(),current:new Map(),pending:new Map(),epoch:0}};
  const jobs=[],encoder=new TextEncoder();let scheduled=false,active=0;
  const body=(kind,ids)=>({action:ACTION,schoolIds:kind==='schools'?ids:[],regionIds:kind==='regions'?ids:[]});
  function settle(kind,records,values,error){
   const state=states[kind];
   for(const record of records){
    const value=values?.get(record.id);
    // A forced refresh or cache reset can overtake an older response. Only the
    // current request is allowed to populate the shared cache.
    if(state.current.get(record.id)===record){
     state.current.delete(record.id);
     if(!error&&state.epoch===record.epoch){
      state.cache.delete(record.id);state.cache.set(record.id,{value,expires:now()+ttl});
      while(state.cache.size>1000)state.cache.delete(state.cache.keys().next().value);
     }
    }
    if(error)record.reject(error);else record.resolve(value);
   }
  }
  async function run(job){
   const {kind,records}=job,ids=records.map(r=>r.id),args=body(kind,ids),controller=new AbortController();
   let timedOut=false;
   const timer=setTimeout(()=>{timedOut=true;controller.abort();},timeoutMs);
   try{
    const response=await fetchImpl(endpoint,{method:'POST',cache:'no-store',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify(args),signal:controller.signal});
    if(!response.ok)throw failure('HOME_FEED_MEANS_UNAVAILABLE',response.status);
    const data=parseResponse(await response.json(),args.schoolIds,args.regionIds);
    settle(kind,records,data[kind],null);
   }catch(error){
    settle(kind,records,null,timedOut?failure('HOME_FEED_MEANS_TIMEOUT'):error?.code==='INVALID_HOME_FEED_MEANS'?error:failure('HOME_FEED_MEANS_UNAVAILABLE',error?.status));
   }finally{clearTimeout(timer);active--;pump();}
  }
  function pump(){while(active<2&&jobs.length){active++;void run(jobs.shift());}}
  function flush(){
   scheduled=false;
   for(const kind of ['schools','regions']){
    const state=states[kind],records=[...state.pending.values()];state.pending.clear();
    const limit=kind==='schools'?20:6;let chunk=[];
    for(const record of records){
     const next=[...chunk,record];
     if(chunk.length&&(next.length>limit||encoder.encode(JSON.stringify(body(kind,next.map(r=>r.id)))).length>900)){
      jobs.push({kind,records:chunk});chunk=[];
     }
     chunk.push(record);
    }
    if(chunk.length)jobs.push({kind,records:chunk});
   }
   pump();
  }
  function one(kind,id,force){
   const state=states[kind],cached=state.cache.get(id);
   if(!force&&cached&&cached.expires>now())return Promise.resolve(cached.value);
   state.cache.delete(id);
   if(!force&&state.current.has(id))return state.current.get(id).promise;
   const record={id,epoch:state.epoch,promise:null,resolve:null,reject:null};
   record.promise=new Promise((resolve,reject)=>{record.resolve=resolve;record.reject=reject;});
   // Before dispatch, force replaces the pending read. Existing consumers share
   // the replacement; after dispatch, older consumers retain their own result.
   const previous=state.pending.get(id);if(previous)previous.resolve(record.promise);
   state.current.set(id,record);state.pending.set(id,record);
   if(!scheduled){scheduled=true;queueMicrotask(flush);}
   return record.promise;
  }
  function load(kind,ids,{signal,force=false}={}){
   const valid=kind==='schools'?schoolId:regionId;
   if(!Array.isArray(ids)||ids.length>500||ids.some(id=>!valid(id)))return Promise.reject(failure('INVALID_HOME_FEED_SCOPE'));
   if(signal?.aborted)return Promise.reject(abortError());
   const unique=[...new Set(ids)];
   if(!unique.length)return consumer(Promise.resolve(new Map()),signal);
   return consumer(Promise.all(unique.map(id=>one(kind,id,force===true))).then(values=>new Map(unique.map((id,i)=>[id,values[i]]))),signal);
  }
  function clearCache(){
   for(const state of Object.values(states)){state.epoch++;state.cache.clear();state.current.clear();}
  }
  return Object.freeze({loadSchools:(ids,options)=>load('schools',ids,options),loadRegions:(ids,options)=>load('regions',ids,options),clearCache});
 }
 if(typeof module==='object'&&module.exports)module.exports={createHomeFeedMeanLoader,parseResponse,schoolId,regionId};
 if(root?.document)root.BeaguHomeFeedMeans=createHomeFeedMeanLoader();
})(typeof window==='object'?window:globalThis);
