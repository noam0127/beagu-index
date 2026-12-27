'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{Pool}=require('pg');
const {initialize,migration,lv1Migration,adapter,hash}=require('./member-stage2-db.cjs');
async function startPreview(connectionString,{port=0,initializeDatabase=true}={}){
 const target=new URL(connectionString);if(!['127.0.0.1','localhost'].includes(target.hostname)||!['/beagu_member_login_browser_fixture','/beagu_member_browser_fixture'].includes(target.pathname))throw Error('disposable localhost fixture only');
 const pool=new Pool({connectionString,max:12});
 if(initializeDatabase){await initialize(pool);await pool.query(fs.readFileSync(migration,'utf8'));await pool.query(fs.readFileSync(lv1Migration,'utf8'));
  await pool.query("insert into beagu_private.members_v1(member_id,participation_code,credential_hash) values('44444444-4444-4444-8444-444444444444','M0-'||repeat('E',32),$1)",[hash('lv3-fixture-capability')]);
  await pool.query("insert into beagu_private.member_short_codes_v2(member_id,participation_code,code_hash,account_level) values('44444444-4444-4444-8444-444444444444','ZZZZZZZZZ3',$1,3)",[hash('ZZZZZZZZZ3')]);
  await pool.query(fs.readFileSync('supabase/migrations/20261227100100_member_issue_lv0_v1.sql','utf8'));
 }
 const admin=adapter(pool),{createParticipationAuth}=await import('../../supabase/functions/_shared/participation-auth-v2.mjs');
 const auth=createParticipationAuth({admin,allowLevel3:true}); // Isolated fixture only. Production entrypoint is false.
 const {createMemberHandler}=await import('../../supabase/functions/_shared/member-stage1-handler.mjs');
 let origin,member;const requests=[];
 const server=http.createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,origin);
   if(u.pathname.startsWith('/functions/v1/')){
    const chunks=[];for await(const part of req)chunks.push(part);const raw=Buffer.concat(chunks);
    let response,action='';
    if(u.pathname==='/functions/v1/beagu-member-v1')response=await member(new Request(u,{method:req.method,headers:req.headers,body:raw}));
    else {
     const body=JSON.parse(raw.toString()||'{}');action=body.action;const credential=req.headers['x-beagu-session']||'';
     if(u.pathname==='/functions/v1/beagu-level-api'&&['login','verify','logout'].includes(action)){
      const result=await auth(body,credential);response=Response.json(result.body,{status:result.status,headers:{'Cache-Control':'no-store'}});
     }else if(u.pathname==='/functions/v1/beagu-level-api'&&action==='issue_lv0'&&Object.keys(body).every(k=>k==='action')){
      // v2.02.28n: Lv.0 회원번호 즉시 발급 — 운영 RPC(beagu_member_issue_lv0_v1)를 그대로 부른다.
      const token=Array.from(crypto.randomBytes(32)).map(b=>b.toString(16).padStart(2,'0')).join('');
      const {data}=await pool.query('select public.beagu_member_issue_lv0_v1($1) data',[hash(token)]).then(r=>({data:r.rows[0]?.data})).catch(()=>({data:{error:'RATE_LIMITED'}}));
      if(!data||data.error)response=Response.json({error:data?.error==='RATE_LIMITED'?'RATE_LIMITED':'MEMBER_ISSUE_UNAVAILABLE'},{status:data?.error==='RATE_LIMITED'?429:503});
      else response=Response.json({token,member_number:data.member_number,memberId:data.memberId,level:0,accountLevel:0,authKind:'personal',expires_at:data.expires_at},{status:200});
     }else if(u.pathname==='/functions/v1/beagu-level-api'&&action==='points_summary'){
      const v=await auth({action:'verify'},credential);
      // v2.02.29: 시험 전용 Lv.3(account_level 3)은 운영에서 verify 자체가 거절되므로(isolated allowLevel3 로그인만 통과)
      // 회원증 데이터 요약도 주지 않는다 — 「fixture Lv3 cannot activate existing protected services」.
      if(v.status!==200||!v.body?.memberId||Number(v.body.accountLevel)===3)response=Response.json({error:'AUTH_REQUIRED'},{status:401});
      else{const r=await pool.query('select participation_code from beagu_private.member_short_codes_v2 where member_id=$1 and not disabled',[v.body.memberId]);const code=r.rows[0]?.participation_code||null;
       response=Response.json({ok:true,personal_code:code,total_points:0,earned_points:0,level:Number(v.body.level)||0,effective_level:Number(v.body.level)||0,ledger:[],referrals:{code:null,valid_count:0,unlimited:true,points_per_valid:100}});}
     }else if(u.pathname==='/functions/v1/beagu-level-api'&&action==='store_summary'){
      response=Response.json({ok:true,total_points:0,earned_points:0,level:0,equipped_item_id:null,equipped_bolly_skin:'bolly_base',items:[]});
     }else if(u.pathname==='/functions/v1/beagu-level-api'&&['referral_code','site_invite'].includes(action)){
      response=Response.json({ok:false,error:'LV1_REQUIRED'},{status:403});
     }else if(action==='claim_level2_welcome')response=Response.json({firstLevelUp:false});
     else if(u.pathname==='/functions/v1/beagu-challenge-identity'){
      const r=credential?(await pool.query('select public.beagu_member_legacy_v1($1,null,null) data',[hash(credential)])).rows[0].data:{error:'AUTH_REQUIRED'};
      response=Response.json(r.available?{identityCode:r.identityCode,participantNo:r.participantNo,visitorId:r.visitorId,lv1Code:r.level===1,lv2Access:r.lv2Access}:{error:'AUTH_REQUIRED'},{status:r.available?200:401});
     }else response=Response.json({error:'AUTH_REQUIRED'},{status:401});
    }
    requests.push({path:u.pathname,action,status:response.status});res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));return;
   }
   if(u.pathname==='/'||u.pathname==='/member-card.html'){
    // v2.01.59: 회원증·회원번호 만들기 화면은 member-card.html이다.
    let html=fs.readFileSync('member-card.html','utf8').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'');
    html=html.replace('<main id="main-content">','<main id="main-content"><p role="note">격리 개발 미리보기 · 합성 회원과 기록 · 운영 연결 없음 · Lv.3은 시험 전용</p><details><summary>시험용 참여코드</summary><p>Lv.1: K7M9Q2X4T8 · Lv.2: BG26-ABCDEF-GHJKLM · 공통 Lv.1: SharedLv1Fixture · 시험 Lv.3: ZZZZZZZZZ3</p></details>');
    html=html.replace('</body>',`<script>window.SUPABASE_URL=location.origin;window.turnstile={render:(target,options)=>{queueMicrotask(()=>options.callback('fixture-'+options.cData));return 1;},remove:()=>{}};</script><script src="/js/beagu-level-state-v1.js"></script><script src="/js/beagu-participation-auth-v2.js"></script><script src="/js/beagu-member-card-v1.js"></script><script src="/js/beagu-member-stage1-v1.js"></script></body>`);
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; connect-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; frame-src 'none'"});res.end(html);return;
   }
   const file=path.resolve('.'+decodeURIComponent(u.pathname));
   if(!file.startsWith(process.cwd()+path.sep)||!/^\/(js|styles|assets)\//.test(u.pathname)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return;}
   const type=file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'application/octet-stream';
   let bytes=fs.readFileSync(file);if(file.endsWith('.js'))bytes=Buffer.from(bytes.toString().replaceAll('https://snvzwrexuqavnfvzgxqj.supabase.co',origin));
   res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(bytes);
  }catch(e){res.writeHead(503);res.end(JSON.stringify({error:'FIXTURE_UNAVAILABLE'}));}
 });
 await new Promise(resolve=>server.listen(port,'127.0.0.1',resolve));origin='http://127.0.0.1:'+server.address().port;
 member=createMemberHandler({admin,enabled:true,siteKey:'fixture-site-key-not-production',secretKey:'fixture-secret-not-production',origins:[origin],fetchImpl:async(_u,o)=>{const {response}=JSON.parse(o.body);return Response.json({success:response.startsWith('fixture-'),hostname:'127.0.0.1',action:'member_create',cdata:response.slice(8)});}});
 return {origin,pool,requests,close:async()=>{await new Promise(resolve=>server.close(resolve));await pool.end();}};
}
module.exports={startPreview};
if(require.main===module)startPreview(process.env.BEAGU_MEMBER_LOGIN_DATABASE_URL,{port:8002,initializeDatabase:process.env.BEAGU_MEMBER_PREVIEW_EXISTING!=='true'}).then(x=>console.log('Isolated member login preview: '+x.origin+'/member-card.html')).catch(e=>{console.error(e.message);process.exitCode=1;});
