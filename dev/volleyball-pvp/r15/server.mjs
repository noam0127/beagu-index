// Loopback only, no external network, local test fixtures. Run from repository root: node dev/volleyball-pvp/r15/server.mjs
import http from 'node:http';
import {randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,sep} from 'node:path';
import {localLobby} from '../r14/local-lobby.mjs';
const port=8766,origin='http://127.0.0.1:'+port,root=fileURLToPath(new URL('../',import.meta.url));
const handle=localLobby({token:n=>randomBytes(n).toString('hex'),schools:new Map([['a','가람초등학교 (가상)'],['b','푸른초등학교 (가상)'],['c','한빛초등학교 (가상)']])});
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'};
http.createServer(async(req,res)=>{
 function json(status,x){res.writeHead(status,{...headers,'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(x));}
 try{
 if(req.headers.host!=='127.0.0.1:'+port)return json(403,{ok:false,code:'request_denied'});
 const path=new URL(req.url,origin).pathname;
 if(path==='/lobby'){
  if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')return json(403,{ok:false,code:'request_denied'});
  let body='';for await(const chunk of req){body+=chunk;if(body.length>75000)return json(413,{ok:false,code:'bad_request'});}
  const j=JSON.parse(body),k=/^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization||'')?.[1];
  return json(200,handle(j.action,j.body,k));
 }
 if(req.method!=='GET')return json(405,{ok:false});
 const rel=path==='/'?'r15/preview.html':path.slice(1);
 if(!/^(r[0-9]+b?)\/[A-Za-z0-9-]+\.(mjs|html)$/.test(rel))return json(404,{ok:false});
 const f=resolve(root,rel);if(!f.startsWith(root.endsWith(sep)?root:root+sep))return json(404,{ok:false});
 const data=await readFile(f);res.writeHead(200,{...headers,'Content-Type':rel.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8'});res.end(data);
 }catch{return json(400,{ok:false,code:'unavailable'});}
}).listen(port,'127.0.0.1',()=>console.log(origin+'/r15/preview.html'));
