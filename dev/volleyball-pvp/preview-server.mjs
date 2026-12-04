// Local preview only. Never deploy.
import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createLobby} from './lobby.mjs';
const lobby=createLobby(), sessions=new Map();
const port=Number(process.env.PORT||8765), origin='http://127.0.0.1:'+port;
const html=readFileSync(new URL('./preview.html',import.meta.url));
createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('Referrer-Policy','no-referrer');
  const send=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(data));};
  if(req.headers.host!==new URL(origin).host)return send(403,{ok:false,code:'host_denied'});
  if(req.method==='GET'&&req.url==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});return res.end(html);}
  if(req.method!=='POST'||req.url!=='/lobby')return send(404,{ok:false,code:'not_found'});
  if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')return send(403,{ok:false,code:'origin_denied'});
  try{
    let body='';for await(const chunk of req){body+=chunk;if(body.length>2048)return send(413,{ok:false,code:'too_large'});}
    const b=JSON.parse(body);if(!b||typeof b!=='object'||Array.isArray(b))return send(400,{ok:false,code:'bad_request'});
    if(b.action==='session'){if(sessions.size>=100)return send(429,{ok:false,code:'capacity'});const token=randomBytes(32).toString('hex');sessions.set(token,{actor:randomBytes(24).toString('hex'),expires:Date.now()+1800000});return send(200,{ok:true,token});}
    const s=sessions.get((req.headers.authorization||'').replace(/^Bearer /,''));if(!s||s.expires<=Date.now())return send(401,{ok:false,code:'invalid_session'});
    const a=s.actor;let result;
    switch(b.action){case 'create':result=lobby.create(a);break;case 'join':result=lobby.join(a,b.invite);break;case 'status':result=lobby.status(a,b.roomId);break;case 'ready':result=lobby.ready(a,b.roomId,b.value);break;case 'cancel':result=lobby.cancel(a,b.roomId);break;default:return send(400,{ok:false,code:'bad_action'});}
    return send(result.ok?200:409,result);
  }catch{return send(400,{ok:false,code:'bad_request'});}
}).listen(port,'127.0.0.1');
setInterval(()=>{lobby.sweep();for(const [k,s] of sessions)if(s.expires<=Date.now())sessions.delete(k);},60000).unref();
