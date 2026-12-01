import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { createSchoolSearch } from './public-school-search-v1.mjs';
import { createHttpHandler } from './public-school-http-v1.mjs';

const directory = JSON.parse(readFileSync(new URL('../data/public-compare-school-directory-v1.json', import.meta.url),'utf8'));
const handle = createHttpHandler(createSchoolSearch(directory));
const port = Number(process.env.BEAGU_AI_PORT || 8787);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('INVALID_PORT');
const server = createServer({maxHeaderSize:4096,requestTimeout:5000,headersTimeout:5000},(req,res)=>{
  if (req.headers['transfer-encoding'] || (req.headers['content-length'] && req.headers['content-length'] !== '0')) {
    res.writeHead(400,{'content-type':'application/json','connection':'close','cache-control':'no-store'});
    res.end('{"error":"BODY_NOT_ACCEPTED"}');return;
  }
  const out = handle({method:req.method,url:req.url,headers:req.headers});
  res.writeHead(out.status,out.headers);
  res.end(JSON.stringify(out.body));
});
server.listen(port,'127.0.0.1',()=>console.log('Local candidate public search API on loopback only.'));
