// DEV-0713: bounded reads of fixed public artifacts only. No credentials or user query.
export const PUBLIC_ARTIFACTS=Object.freeze({
 directory:Object.freeze({url:'../../data/public-compare-school-directory-v1.json',maxBytes:2097152}),
 research:Object.freeze({url:'../../data/research-stories-v1.json',maxBytes:262144})
});
export async function readPublicJson(kind,fetcher=fetch,signal){
 if(!Object.hasOwn(PUBLIC_ARTIFACTS,kind)||typeof fetcher!=='function')throw Error('public artifact');
 if(signal?.aborted)throw Error('cancelled');
 const {url,maxBytes}=PUBLIC_ARTIFACTS[kind];
 const res=await fetcher(url,{credentials:'omit',cache:'no-cache',redirect:'error',signal});
 if(signal?.aborted){void res?.body?.cancel().catch(()=>{});throw Error('cancelled');}
 if(!res?.ok){void res?.body?.cancel().catch(()=>{});throw Error('HTTP');}
 const type=res.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
 const length=res.headers.get('content-length');
 if(type!=='application/json'||(length!==null&&(!/^\d+$/.test(length)||Number(length)>maxBytes))||!res.body){
  void res.body?.cancel().catch(()=>{});throw Error('public artifact headers');
 }
 const reader=res.body.getReader();let size=0,done=false,listener;
 const bytes=new Uint8Array(maxBytes);
 try{
  if(signal){
   listener=()=>{void reader.cancel().catch(()=>{});};
   signal.addEventListener('abort',listener,{once:true});if(signal.aborted)listener();
  }
  while(true){
   const item=await reader.read();
   if(signal?.aborted)throw Error('cancelled');
   if(item.done){done=true;break;}
   if(item.value.byteLength>maxBytes-size)throw Error('public artifact size');
   bytes.set(item.value,size);size+=item.value.byteLength;
  }
  return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,size)));
 }finally{
  if(listener)signal.removeEventListener('abort',listener);
  if(!done)void reader.cancel().catch(()=>{});
  reader.releaseLock();
 }
}
