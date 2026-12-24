'use strict';
// Isolated synthetic preview/test host. Never loads a production API or real credentials.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{Pool}=require('pg');
const {initialize,migration}=require('./member-stage1-db.cjs');
async function startPreview(connectionString,{port=0,initializeDatabase=true}={}){
 const target=new URL(connectionString);if(!['localhost','127.0.0.1'].includes(target.hostname)||target.pathname!=='/beagu_member_browser_fixture')throw Error('localhost fixture only');
 const pool=new Pool({connectionString,max:10});
 if(initializeDatabase){await initialize(pool);await pool.query(fs.readFileSync(migration,'utf8'));}
 const {createMemberHandler}=await import('../../supabase/functions/_shared/member-stage1-handler.mjs');
 let handler,origin;const requests=[];
 const server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,origin);
   if(url.pathname==='/functions/v1/beagu-member-v1'){
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const request=new Request(url,{method:req.method,headers:req.headers,...(req.method==='POST'?{body:Buffer.concat(chunks)}:{})});
    const response=await handler(request);requests.push({method:req.method,status:response.status});
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
   }
   if(url.pathname==='/member-card.html'||url.pathname==='/'){
    // v2.01.59: 회원증(회원번호 만들기 포함)은 member-card.html로 옮겼다.
    let html=fs.readFileSync('member-card.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
    html=html.replace('<main id="main-content">','<main id="main-content"><p role="note">격리 개발 미리보기 · 합성자료 사용 · 운영 서버 연결 없음</p>');
    html=html.replace('</body>',`<script>window.SUPABASE_URL=location.origin;window.turnstile={render:(target,options)=>{queueMicrotask(()=>options.callback('fixture-'+options.cData));return 1;},remove:()=>{}};</script><script src="/js/beagu-level-state-v1.js"></script><script src="/js/beagu-member-card-v1.js"></script><script src="/js/beagu-member-stage1-v1.js"></script></body>`);
    // The preview substitutes only the external bot service. Production handler,
    // RPC SQL and browser code are the candidate files.
    html=html.replace('<head>','<head><meta name="referrer" content="no-referrer">');
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
     'Content-Security-Policy':"default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com; connect-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; frame-src 'none'"});res.end(html);return;
   }
   const file=path.resolve('.'+decodeURIComponent(url.pathname));
   if(!file.startsWith(process.cwd()+path.sep)||!/^\/(js|styles|assets)\//.test(url.pathname)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
   const type=file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'application/octet-stream';
   res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);
  }catch{res.writeHead(503);res.end('Fixture unavailable');}
 });
 await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;
 const admin={rpc:async(name,args)=>{
  if(name!=='beagu_member_v1')throw Error('unexpected RPC');
  const values=['p_action','p_credential_hash','p_digest','p_visitor','p_device_hash','p_challenge_hash'].map(k=>args[k]);
  try{return {data:(await pool.query('select public.beagu_member_v1($1,$2,$3,$4,$5,$6) data',values)).rows[0].data,error:null};}
  catch{return {data:null,error:{code:'FIXTURE_ERROR'}};}
 }};
 handler=createMemberHandler({admin,enabled:true,siteKey:'fixture-site-key-not-production',secretKey:'fixture-secret-not-production',origins:[origin],
  fetchImpl:async(_url,options)=>{const {response}=JSON.parse(options.body);return Response.json({success:response.startsWith('fixture-'),hostname:'127.0.0.1',action:'member_create',cdata:response.slice(8)});}});
 return {origin,pool,requests,close:async()=>{await new Promise(resolve=>server.close(resolve));await pool.end();}};
}
module.exports={startPreview};
if(require.main===module)startPreview(process.env.BEAGU_MEMBER_TEST_DATABASE_URL,{port:8000,initializeDatabase:process.env.BEAGU_MEMBER_PREVIEW_EXISTING!=='true'})
 .then(({origin})=>console.log('Isolated development preview: '+origin+'/member-card.html')).catch(e=>{console.error(e.message);process.exitCode=1;});
