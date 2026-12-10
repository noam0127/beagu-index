// Unmounted Fetch API adapter. No provider, DB, or endpoint registration.
const allowedYears = new Set([2023, 2024, 2025, 2026, 'change']);
const errors = Object.freeze({unsupported:400, unauthorized:401, authorization_changed:403, rate_limited:429, busy:503, timeout:504, cancelled:408, unavailable:503, invalid_selection:502});
const failure = code => ({ok:false, code});
export function createResearchTransport({open, handle, origins, maxBytes=512, bodyDeadlineMs=1000}={}) {
  if (typeof open !== 'function' || typeof handle !== 'function' || !Array.isArray(origins) || !origins.length || origins.some(o=>typeof o!=='string'||!/^https:\/\/[^/]+$/.test(o)||new URL(o).origin!==o) || !Number.isSafeInteger(maxBytes) || maxBytes<1 || maxBytes>4096 || !Number.isSafeInteger(bodyDeadlineMs) || bodyDeadlineMs<1 || bodyDeadlineMs>5000) throw Error('invalid transport configuration');
  const allowed = new Set(origins);
  return async function transport(req) {
    const origin = req.headers.get('origin');
    const headers = {'Cache-Control':'private, no-store, max-age=0','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff','Vary':'Origin'};
    if (allowed.has(origin)) headers['Access-Control-Allow-Origin']=origin;
    const reply = (status, value) => new Response(JSON.stringify(value), {status, headers});
    if (!allowed.has(origin)) return reply(403,failure('origin_denied'));
    if (req.method==='OPTIONS') {
      const names=(req.headers.get('access-control-request-headers')||'').toLowerCase().split(',').map(x=>x.trim()).filter(Boolean);
      if(req.headers.get('access-control-request-method')!=='POST'||names.some(x=>!['content-type','x-beagu-session'].includes(x))) return reply(403,failure('preflight_denied'));
      return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type, X-Beagu-Session','Vary':'Origin, Access-Control-Request-Method, Access-Control-Request-Headers'}});
    }
    if(req.method!=='POST') return reply(405,failure('method_denied'));
    if(req.signal.aborted) return reply(408,failure('cancelled'));
    if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json') return reply(415,failure('content_type'));
    const length=req.headers.get('content-length');
    if(length!==null&&(!/^\d+$/.test(length)||Number(length)>maxBytes)) return reply(413,failure('body_too_large'));
    const token=req.headers.get('x-beagu-session');
    if(token!==null&&!/^[a-f0-9]{64}$/.test(token)) return reply(401,failure('unauthorized'));
    let reader, data, timer, onAbort, timedOut=false;
    try {
      if(!req.body) return reply(400,failure('unsupported'));
      reader=req.body.getReader();
      const cancelRead=()=>{void reader.cancel().catch(()=>{});};
      timer=setTimeout(()=>{timedOut=true;cancelRead();},bodyDeadlineMs);
      onAbort=cancelRead;req.signal.addEventListener('abort',onAbort,{once:true});
      if(req.signal.aborted)cancelRead();
      let size=0, chunks=[];
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        size+=value.byteLength;
        if(size>maxBytes){void reader.cancel().catch(()=>{});return reply(413,failure('body_too_large'));}
        chunks.push(value);
      }
      if(timedOut)return reply(408,failure('timeout'));
      if(req.signal.aborted)return reply(408,failure('cancelled'));
      const bytes=new Uint8Array(size);let offset=0;
      for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
      data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    } catch { return timedOut?reply(408,failure('timeout')):req.signal.aborted?reply(408,failure('cancelled')):reply(400,failure('unsupported')); }
    finally {clearTimeout(timer);if(onAbort)req.signal.removeEventListener('abort',onAbort);reader?.releaseLock();}
    if(req.signal.aborted)return reply(408,failure('cancelled'));
    if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).length!==2||data.action!=='publicResearch'||!allowedYears.has(data.year))return reply(400,failure('unsupported'));
    try {
      const result=await handle({action:'publicResearch',year:data.year},open(token),req.signal);
      if(req.signal.aborted)return reply(408,failure('cancelled'));
      if(result?.ok===true)return reply(200,result);
      const code=Object.hasOwn(errors,result?.code)?result.code:'unavailable';
      return reply(errors[code],failure(code));
    } catch {return reply(503,failure('unavailable'));}
  };
}
