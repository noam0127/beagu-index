'use strict';
// node --test tests/lv1-issue-window.cjs
// Lv.1 issuance window + member handler + migration contracts.
// No network, no real codes: fixture values only.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const read = f => readFileSync(join(__dirname,'..',f),'utf8');

test('발급 창: Lv.2 승급 연출 재사용, 코드 표시·복사·설명·닫기',()=>{
  const auth=read('js/beagu-participation-auth-v2.js');
  assert.match(auth,/function showLevel1Issued\(issuedCode,promoted\)/);
  assert.match(auth,/radial-gradient\(ellipse at center,#695126 0%,#20375b 47%,#142747 80%\)/);
  assert.match(auth,/LEVEL UP!/);
  assert.match(auth,/Lv\.0에서 Lv\.1로 승급했어요/);
  assert.match(auth,/Lv\.1 회원번호가 발급됐어요/);
  assert.match(auth,/코드 복사/);
  assert.match(auth,/navigator\.clipboard\.writeText\(issuedCode\)/);
  assert.match(auth,/앞으로는 이 회원번호로 로그인해 주세요/);
  assert.match(auth,/회원번호로 시작하기/);
  // The displayed code only ever comes from the server response.
  assert.match(auth,/action:'issue_lv1'/);
  assert.match(auth,/data\?\.available===true&&data\.level===1/);
  assert.match(auth,/showLevel1Issued\(issuedLv1\.code,issuedLv1\.promoted\)/);
  // Unified field: no personal-only entry remains.
  assert.doesNotMatch(auth,/개인참여코드 인증|label\.textContent='개인참여코드'/);
});

test('볼리 코드카드: 별도 입력란 없이 기존 인증란을 연다',()=>{
  for(const page of ['index.html','school-qa.html']){
    const html=read(page);
    assert.doesNotMatch(html,/code-card-input|codeCardInput|personalOnly/,page);
    assert.match(html,/id="code-card-submit">회원번호 입력하기/,page);
    assert.match(html,/dispatchEvent\(new CustomEvent\("beagu:participation-open"\)\)/,page);
    // v2.02.18: 「개인회원으로 시작하기」 설명을 짧고 선명한 두 문장으로 정리(백로그 19·qa 1163).
    assert.match(html,/회원번호나 적립코드를 입력하면 배구공이 채워져 Lv\.1·Lv\.2가 열려요/,page);
    // Bolly header: no back button, lock first at left, Bolly centered by grid.
    assert.doesNotMatch(html,/홈으로 돌아가기/,page);
    assert.match(html,/grid-template-columns: 1fr auto 1fr/,page);
    assert.ok(html.indexOf('id="history-toggle"')<html.indexOf('class="bolly-center"'),page);
  }
});

test('마이그레이션: 승급·발급 RPC와 개인 Lv.1 세션, 권한 회수',()=>{
  const sql=read('supabase/migrations/20261223010000_member_lv1_issue_v1.sql');
  assert.match(sql,/account_level in \(0,1,3\)/);
  assert.match(sql,/add column if not exists member_id uuid/);
  assert.match(sql,/create or replace function public\.beagu_member_issue_lv1_v1/);
  assert.match(sql,/beagu_consume_login_budget/);
  assert.match(sql,/update beagu_private\.member_short_codes_v2 set account_level=1/);
  assert.match(sql,/'promoted',existed,'created',not existed/);
  assert.match(sql,/revoke all on function public\.beagu_member_issue_lv1_v1\(text,text,text\)\s*\n from public,anon,authenticated/);
  assert.match(sql,/grant execute on function public\.beagu_member_issue_lv1_v1\(text,text,text\)\s*\n to service_role/);
  // Shared proof must be a live shared Lv.1 session, never a personal one.
  assert.match(sql,/s\.access_level<>1 or s\.identity_visitor_id is not null\s*\n  or s\.member_id is not null/);
  // Personal Lv.1 login enters the protected session table.
  assert.match(sql,/if account=1 then[\s\S]*insert into public\.beagu_level_sessions/);
});

test('회원 핸들러 issue_lv1: 공통 세션+회원 증명 필수, 해시만 RPC로',async()=>{
  const {createMemberHandler,memberHash}=await import('../supabase/functions/_shared/member-stage1-handler.mjs');
  const calls=[];
  const admin={rpc:async(name,args)=>{
    calls.push({name,args});
    return {data:{available:true,level:1,code:'M4K7Q2X9T8',promoted:false,created:true,
      memberId:'00000000-0000-4000-8000-000000000001'},error:null};
  }};
  const handler=createMemberHandler({admin,origins:['https://baeguindex.com']});
  const shared='a'.repeat(64),member='e'.repeat(64);
  const request=(headers)=>new Request('https://example.invalid/beagu-member-v1',{
    method:'POST',headers:{Origin:'https://baeguindex.com','Content-Type':'application/json',...headers},
    body:JSON.stringify({action:'issue_lv1'})});
  const missing=await handler(request({'X-Beagu-Session':shared}));
  assert.equal(missing.status,401);
  assert.equal(calls.length,0);
  const ok=await handler(request({'X-Beagu-Session':shared,'X-Beagu-Member':member}));
  assert.equal(ok.status,200);
  const body=await ok.json();
  assert.equal(body.level,1);
  assert.match(body.token,/^[a-f0-9]{64}$/);
  assert.equal(calls.length,1);
  assert.equal(calls[0].name,'beagu_member_issue_lv1_v1');
  assert.equal(calls[0].args.p_shared_digest,await memberHash(shared));
  assert.equal(calls[0].args.p_member_hash,await memberHash(member));
  assert.equal(calls[0].args.p_new_session_hash,await memberHash(body.token));
  assert.ok(!JSON.stringify(calls[0].args).includes(shared));
});

test('회원 핸들러 issue_lv1: 서버 오류는 코드 없이 상태만 전달',async()=>{
  const {createMemberHandler}=await import('../supabase/functions/_shared/member-stage1-handler.mjs');
  const admin={rpc:async()=>({data:{error:'MEMBER_AUTH_EXPIRED'},error:null})};
  const handler=createMemberHandler({admin,origins:['https://baeguindex.com']});
  const res=await handler(new Request('https://example.invalid/beagu-member-v1',{
    method:'POST',
    headers:{Origin:'https://baeguindex.com','Content-Type':'application/json',
      'X-Beagu-Session':'a'.repeat(64),'X-Beagu-Member':'e'.repeat(64)},
    body:JSON.stringify({action:'issue_lv1'})}));
  assert.equal(res.status,401);
  const body=await res.json();
  assert.equal(body.error,'MEMBER_AUTH_EXPIRED');
  assert.equal(body.code,undefined);
  assert.equal(body.token,undefined);
});
