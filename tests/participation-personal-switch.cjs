'use strict';
// node --test tests/participation-personal-switch.cjs
// Isolated UI + real badge listeners. No network access, real codes, or image files.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync, existsSync} = require('node:fs');
const {join} = require('node:path');
const vm = require('node:vm');
const source = file => new vm.Script(readFileSync(join(__dirname,'../js',file),'utf8'),{filename:file});
const badgeScript = source('beagu-level-state-v1.js');
const authScript = source('beagu-participation-auth-v2.js');
const key = 'beagu-level-session-v1', memberKey = 'beagu-member-login-session-v2';
const shared = 'a'.repeat(64), issued = 'b'.repeat(64);
const sharedIssued='c'.repeat(64), personalIssued='d'.repeat(64), credential='e'.repeat(64);
const lv1Issued='9'.repeat(64), lv1Start='1'.repeat(64), lv0Start='2'.repeat(64);
const issuedLv1Code='M4K7Q2X9T8';
const commonCode='COMMONCODE1', identityCode='K7M9Q2X4T9';
const personal = {level:1, accountLevel:1, provisional:false, authKind:'personal', memberId:'00000000-0000-4000-8000-000000000001'};
const fixtureCode = 'K7M9Q2X4T8';
const settle = () => new Promise(resolve=>setImmediate(resolve));
function storage(){
  const data = new Map();
  return {getItem:k=>data.get(k)??null, setItem:(k,v)=>data.set(k,String(v)), removeItem:k=>data.delete(k),
    values:()=>Array.from(data.values())};
}
function element(){
  const handlers = {}, attrs = {}, classes = new Set();
  return {value:'', textContent:'', hidden:false, disabled:false, style:{}, dataset:{},
    classList:{add:k=>classes.add(k), remove:k=>classes.delete(k), contains:k=>classes.has(k),
      toggle:(k,v)=>v?classes.add(k):classes.delete(k)},
    addEventListener:(k,fn)=>(handlers[k]??=[]).push(fn),
    dispatchEvent:e=>Promise.all((handlers[e.type]||[]).map(fn=>fn(e))),
    setAttribute:(k,v)=>attrs[k]=String(v), getAttribute:k=>attrs[k]??null, removeAttribute:k=>delete attrs[k],
    focus(){}, append(){}, before(){}, replaceChildren(){}, closest:()=>null, matches:()=>false,
    querySelector:()=>null, querySelectorAll:()=>[]};
}
async function openPage({oldLevel=1, next=personal, local=storage(), session=storage(), reload=false,
                         verifyStatus=200, loginStatus=200, beforeVerify, canvas,
                         deviceProof=false, memberCredential=false, identityAvailable=true,
                         start='shared', issueAvailable=true, promoted=false}={}){
  const requests=[], grants=[], nodes=new Map(), badge=element(), body=element(), win=element();
  if(!reload){
    if(start==='shared')local.setItem(key,shared);
    else if(start==='personal1')local.setItem(key,lv1Start);
    else if(start==='personal0')local.setItem(memberKey,lv0Start);
  }
  if(deviceProof){local.setItem('beagu-visitor-v1','00000000-0000-4000-8000-000000000002');local.setItem('beagu-referral-device-secret-v1','f'.repeat(64));}
  if(memberCredential)local.setItem('beagu-member-card-credential-v1',credential);
  win.self=win.top=win;
  win.location={reload(){win.reloaded=true;},href:'https://test.invalid/'};
  const node=id=>nodes.get('#beaguParticipation'+id);
  body.append=modal=>nodes.set('#'+modal.id,modal);
  const document={...element(),body,documentElement:element(),
    getElementById:id=>id==='beaguLevelState'?badge:nodes.get('#'+id)||null,
    createElement:tag=>{
      if(tag==='canvas'&&canvas)return canvas.createCanvas(1,1);
      const el=element();
      Object.defineProperty(el,'innerHTML',{set(html){
        for(const [,id] of html.matchAll(/id="([^"]+)"/g))nodes.set('#'+id,element());
        for(const k of ['[data-beagu-close]','[role="dialog"]'])nodes.set(k,element());
      }});
      el.querySelector=k=>nodes.get(k)||null;
      return el;
    }
  };
  win.addEventListener('beagu:participation-authenticated',e=>grants.push(e.detail));
  win.fetch=async (url,{body,headers})=>{
    const parsed=JSON.parse(body),{action}=parsed,token=headers['X-Beagu-Session'];
    requests.push({action,token,url,body,headers});
    if(String(url).includes('beagu-member-v1')){
      if(action!=='issue_lv1')throw Error('unexpected member operation');
      return issueAvailable?Response.json({available:true,level:1,code:issuedLv1Code,promoted,created:!promoted,token:lv1Issued,memberId:personal.memberId})
        :Response.json({error:'ISSUE_UNAVAILABLE'},{status:503});
    }
    if(String(url).includes('beagu-challenge-identity')){
      if(action!=='issue')throw Error('unexpected identity operation');
      return identityAvailable?Response.json({participantNo:1,identityCode,visitorId:'00000000-0000-4000-8000-000000000002',personalCode:true,level:1,lv2Access:false})
        :Response.json({error:'PERSONAL_PROOF_REQUIRED'},{status:403});
    }
    if(action==='login'){
      if(parsed.code===commonCode)return Response.json({level:oldLevel,authKind:'shared',memberId:null,provisional:false,token:sharedIssued},{status:loginStatus});
      if(parsed.code===identityCode)return Response.json({...personal,token:personalIssued},{status:loginStatus});
      return Response.json({...personal,token:issued},{status:loginStatus});
    }
    if(action==='logout')return Response.json({ok:true});
    if(action!=='verify')throw Error('unexpected operation');
    if(beforeVerify)await beforeVerify(token);
    if(token===shared||token===sharedIssued)return Response.json({level:oldLevel,authKind:'shared',memberId:null,provisional:false});
    if(token===personalIssued)return Response.json(personal);
    if(token===credential)return Response.json({...personal,level:0,accountLevel:0});
    if(token===lv1Issued||token===lv1Start)return Response.json(personal);
    if(token===lv0Start)return Response.json({...personal,level:0,accountLevel:0});
    return Response.json(next,{status:verifyStatus});
  };
  if(canvas)win.createImageBitmap=async file=>canvas.loadImage(Buffer.from(await file.arrayBuffer()));
  const context=vm.createContext({window:win,document,localStorage:local,sessionStorage:session,
    location:win.location,fetch:win.fetch,createImageBitmap:win.createImageBitmap,AbortController,
    crypto:require('node:crypto').webcrypto,
    setTimeout,clearTimeout,Event,CustomEvent,URL,Blob,File});
  badgeScript.runInContext(context);
  authScript.runInContext(context);
  await settle();
  const show=async detail=>{
    if(detail)await win.dispatchEvent(new CustomEvent('beagu:participation-open',{detail}));
    else await badge.dispatchEvent(new Event('click'));
    await settle();
    assert.equal(node('Overlay').hidden,false);
  };
  const submit=async (code=fixtureCode)=>{
    assert.equal(node('Form').hidden,false,'The user must be able to enter a code');
    node('Code').value=code;
    await node('Form').dispatchEvent(new Event('submit'));
    await settle();
  };
  const upload=async file=>{
    const input=node('CardUpload');
    assert.ok(input,'The upload input is part of the real dialog');
    input.files=[file];
    await input.dispatchEvent({type:'change',target:input,currentTarget:input});
    await settle();
  };
  return {local,session,node,win,badge,requests,grants,show,submit,upload,document};
}
async function assertSwitched(page,next,code=fixtureCode){
  const {local,session,requests,node,grants,badge}=page;
  assert.equal(local.getItem(next.level===0?memberKey:key),issued);
  assert.equal(local.getItem(next.level===0?key:memberKey),null);
  assert.equal(node('Overlay').hidden,true);
  assert.equal(node('Code').value,'');
  assert.equal(badge.dataset.authKind,'personal');
  assert.equal(badge.textContent,next.accountLevel>=1?'Lv.'+next.accountLevel+' 개인코드':'Lv.'+next.accountLevel);
  assert.equal(grants.length,1);
  assert.equal(grants[0].token,issued);
  assert.equal(requests.filter(r=>r.action==='login').length,1);
  assert.deepEqual(requests.filter(r=>r.action==='logout').map(r=>r.token),[shared]);
  const verified=requests.findIndex(r=>r.action==='verify'&&r.token===issued);
  assert.ok(verified>=0&&verified<requests.findIndex(r=>r.action==='logout'));
  assert.ok(![...local.values(),...session.values()].some(v=>v.includes(code)));
  assert.ok(requests.every(r=>!r.url.includes(code)&&!r.url.includes(issued)&&!r.body.includes('data:image')));
  const fresh=await openPage({reload:true,local,session,next});
  await fresh.show();
  assert.match(fresh.node('Tier').textContent,/개인/);
  assert.doesNotMatch(fresh.node('Tier').textContent,/공통/);
  assert.equal(fresh.badge.dataset.authKind,'personal');
  assert.ok(fresh.requests.length>0&&fresh.requests.every(r=>r.action==='verify'&&r.token===issued));
}
for(const [oldLevel,level] of [[1,1],[1,0],[1,2],[2,2],[2,1]]){
  test('공통 Lv.'+oldLevel+' → 개인 Lv.'+level+' 전환 후 새로고침 및 인증 재검사',async()=>{
    const next={...personal,level,accountLevel:level};
    const page=await openPage({oldLevel,next});
    await page.show();
    assert.match(page.node('Tier').textContent,/공통/);
    await page.submit();
    await assertSwitched(page,next);
    if(level<oldLevel){
      assert.equal(page.win.reloaded,true);
      assert.equal(page.document.documentElement.style.visibility,'hidden');
    }
  });
}
for(const [label,options] of [
  ['로그인 거부',{loginStatus:401}],['발급된 세션 검증 실패',{verifyStatus:403}],
  ['개인 회원 식별값 누락',{next:{...personal,memberId:null}}],
  ['승급 전용 화면에서 조건 미충족',{targetLevel:2}]
]){
  test(label+' 시 기존 세션과 권한을 유지',async()=>{
    const page=await openPage(options);
    await page.show(options.targetLevel?{targetLevel:2}:undefined);
    await page.submit();
    assert.equal(page.local.getItem(key),shared);
    assert.equal(page.local.getItem(memberKey),null);
    assert.equal(page.grants.length,0);
    assert.equal(page.node('Overlay').hidden,false);
    assert.ok(page.node('Message').textContent);
    assert.deepEqual(page.requests.filter(r=>r.action==='logout').map(r=>r.token),options.loginStatus?[]:[issued]);
  });
}
test('전환 도중 다른 탭에서 로그아웃하면 늦은 인증 결과 폐기',async()=>{
  let release;
  const page=await openPage({beforeVerify:token=>token===issued?new Promise(done=>{release=done}):undefined});
  await page.show();
  const pending=page.submit();
  await settle();
  assert.ok(release);
  page.local.removeItem(key);
  await page.win.dispatchEvent({type:'storage',storageArea:page.local,key,oldValue:shared,newValue:null});
  release();
  await pending;
  assert.equal(page.local.getItem(key),null);
  assert.equal(page.grants.length,0);
  assert.ok(page.requests.some(r=>r.action==='logout'&&r.token===issued));
});
test('늦게 도착한 공통 세션 재검증이 개인 계정을 덮어쓰지 않음',async()=>{
  let release,delay=false;
  const page=await openPage({beforeVerify:token=>token===shared&&delay?new Promise(done=>{release=done}):undefined});
  delay=true;
  await page.show();
  assert.ok(release);
  try{await page.submit();}finally{release();}
  await settle();
  await assertSwitched(page,personal);
});
test('잘못된 회원증은 서버로 전송하지 않으며 직접 입력은 계속 가능',async()=>{
  const page=await openPage();
  await page.show();
  const count=page.requests.length;
  await page.upload(new File(['invalid content'],'card.png',{type:'image/png'}));
  assert.equal(page.requests.length,count);
  assert.equal(page.node('Code').value,'');
  assert.ok(page.node('Message').textContent);
  assert.equal(page.local.getItem(key),shared);
  await page.submit();
  await assertSwitched(page,personal);
});

test('통일 인증란에 공통코드 + 기기 개인 자격(챌린지 기기 증명) → 개인으로 자동 입장, 발급 없음',async()=>{
  const page=await openPage({deviceProof:true});
  await page.show({personalOnly:true}); // legacy dispatch opens the same unified field
  assert.equal(page.node('CodeLabel').textContent,'참여코드');
  await page.submit(commonCode);
  assert.equal(page.local.getItem(key),personalIssued);
  assert.equal(page.badge.dataset.authKind,'personal');
  assert.equal(page.node('Overlay').hidden,true);
  assert.equal(page.grants.length,1);
  assert.equal(page.grants[0].authKind,'personal');
  assert.ok(!page.requests.some(r=>r.action==='issue_lv1'));
  assert.deepEqual(page.requests.filter(r=>r.action==='logout').map(r=>r.token).sort(),[shared,sharedIssued].sort());
  assert.ok(![...page.local.values(),...page.session.values()].some(v=>v.includes(identityCode)||v.includes(commonCode)));
});
test('공통코드 + 저장된 Lv.0 회원 자격 → 기존 코드 승급 발급, 개인 Lv.1 입장',async()=>{
  const page=await openPage({memberCredential:true,identityAvailable:false,promoted:true});
  await page.show();
  await page.submit(commonCode);
  assert.equal(page.local.getItem(key),lv1Issued);
  assert.equal(page.local.getItem(memberKey),null);
  assert.equal(page.badge.dataset.authKind,'personal');
  assert.equal(page.badge.textContent,'Lv.1 개인코드');
  assert.equal(page.grants.length,1);
  assert.equal(page.grants[0].level,1);
  const issue=page.requests.find(r=>r.action==='issue_lv1');
  assert.equal(issue.headers['X-Beagu-Session'],sharedIssued);
  assert.equal(issue.headers['X-Beagu-Member'],credential);
  assert.ok(!page.requests.some(r=>r.action==='logout'&&r.token===credential));
  assert.ok(![...page.local.values(),...page.session.values()].some(v=>v.includes(commonCode)||v.includes(issuedLv1Code)));
});
test('Lv.0 로그인 상태 + 공통코드 → 승급 발급 (회원 증명은 현재 세션)',async()=>{
  const page=await openPage({start:'personal0',promoted:true});
  await page.show();
  await page.submit(commonCode);
  assert.equal(page.local.getItem(key),lv1Issued);
  assert.equal(page.local.getItem(memberKey),null);
  assert.equal(page.badge.textContent,'Lv.1 개인코드');
  const issue=page.requests.find(r=>r.action==='issue_lv1');
  assert.equal(issue.headers['X-Beagu-Member'],lv0Start);
  assert.ok(page.requests.some(r=>r.action==='logout'&&r.token===lv0Start));
});
test('비회원 + 공통코드 → 새 Lv.1 개인코드 발급, 기기 자격 저장으로 재시도 동일 회원',async()=>{
  const page=await openPage({start:'guest'});
  await page.show();
  await page.submit(commonCode);
  assert.equal(page.local.getItem(key),lv1Issued);
  assert.equal(page.badge.dataset.authKind,'personal');
  assert.equal(page.badge.textContent,'Lv.1 개인코드');
  assert.equal(page.grants[0].authKind,'personal');
  const issue=page.requests.find(r=>r.action==='issue_lv1');
  assert.match(issue.headers['X-Beagu-Member'],/^[a-f0-9]{64}$/);
  assert.equal(page.local.getItem('beagu-member-card-credential-v1'),issue.headers['X-Beagu-Member']);
  assert.ok(page.requests.some(r=>r.action==='logout'&&r.token===sharedIssued));
  assert.ok(![...page.local.values(),...page.session.values()].some(v=>v.includes(commonCode)||v.includes(issuedLv1Code)));
});
test('공통 Lv.1 세션 + 공통코드 재입력 + 기기 자격 없음 → 발급으로 개인 전환',async()=>{
  const page=await openPage();
  await page.show();
  await page.submit(commonCode);
  assert.equal(page.local.getItem(key),lv1Issued);
  assert.equal(page.badge.dataset.authKind,'personal');
  assert.equal(page.grants.length,1);
  assert.equal(page.grants[0].authKind,'personal');
});
test('발급 서버 불가 시 가짜 코드 없이 공통 입장과 안내로 물러섬',async()=>{
  const page=await openPage({start:'guest',issueAvailable:false});
  await page.show();
  await page.submit(commonCode);
  assert.equal(page.local.getItem(key),sharedIssued);
  assert.equal(page.badge.dataset.authKind,'shared');
  assert.equal(page.node('Overlay').hidden,false,'guide stays visible until dismissed');
  assert.match(page.node('Message').textContent,/발급할 수 없어 공통참여코드로 들어왔어요/);
  assert.match(page.node('Message').textContent,/개인참여코드가 있으면 이 창에 입력/);
  assert.ok(![...page.local.values(),...page.session.values()].some(v=>v.includes(commonCode)));
});
test('개인 Lv.1 + 공통코드 재입력 → 세션 유지, 개인코드 입력과 Lv.2 승급 안내',async()=>{
  const page=await openPage({start:'personal1'});
  await page.show();
  await page.submit(commonCode);
  assert.equal(page.local.getItem(key),lv1Start);
  assert.equal(page.badge.dataset.authKind,'personal');
  assert.equal(page.grants.length,0);
  assert.equal(page.node('Overlay').hidden,false);
  assert.match(page.node('Message').textContent,/개인참여코드를 입력해 주세요/);
  assert.match(page.node('Message').textContent,/Lv\.2 승급/);
  assert.ok(!page.requests.some(r=>r.action==='issue_lv1'));
  assert.ok(page.requests.some(r=>r.action==='logout'&&r.token===sharedIssued));
});
test('개인 Lv.1 + Lv.2 미승급 개인코드 → 세션 유지, Lv.2 승급 안내',async()=>{
  const page=await openPage({start:'personal1'});
  await page.show();
  await page.submit(fixtureCode);
  assert.equal(page.local.getItem(key),lv1Start);
  assert.equal(page.grants.length,0);
  assert.equal(page.node('Overlay').hidden,false);
  assert.match(page.node('Message').textContent,/아직 Lv\.2로 승급되지 않았어요/);
  assert.match(page.node('Message').textContent,/챌린지/);
  assert.ok(page.requests.some(r=>r.action==='logout'&&r.token===issued));
});
test('Lv.2 잠금에서 Lv.2 미승급 개인코드 → 승급 안내, 기존 인증 유지',async()=>{
  const page=await openPage({start:'guest'});
  await page.show({targetLevel:2});
  await page.submit(fixtureCode);
  assert.equal(page.local.getItem(key),null);
  assert.equal(page.grants.length,0);
  assert.match(page.node('Message').textContent,/아직 Lv\.2로 승급되지 않았어요/);
});

// Optional local PNG round trip. Use the shipped card generator with synthetic data.
let canvas;
try{canvas=require('@napi-rs/canvas');}catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;}
if(canvas){
  const font='/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf';
  if(existsSync(font))canvas.GlobalFonts.registerFromPath(font,'monospace');
}
async function renderCard(code){
  const win=element(),document={getElementById:()=>element(),
    createElement:tag=>tag==='canvas'?canvas.createCanvas(1,1):element()};
  source('challenge.js').runInNewContext({window:win,document,SUPABASE_URL:'https://test.invalid',queueMicrotask});
  const image=await win.BeaguMemberCardImage({code,level:1,medals:['테스트']});
  return new File([image],'card.png',{type:'image/png'});
}
const imageTest={skip:!canvas&&'Install @napi-rs/canvas for the PNG round trip'};
test('원본 회원증 PNG에서 로컬로 읽은 뒤 사용자가 제출할 때만 개인 인증',imageTest,async()=>{
  const page=await openPage({canvas});
  await page.show();
  const count=page.requests.length;
  await page.upload(await renderCard(fixtureCode));
  assert.equal(page.requests.length,count);
  assert.equal(page.local.getItem(key),shared);
  assert.equal(page.node('Code').value,fixtureCode,page.node('Message').textContent);
  await page.submit(page.node('Code').value);
  await assertSwitched(page,personal);
});
test('코드 없는 원본 카드의 레벨 표시만으로는 로그인 불가',imageTest,async()=>{
  const page=await openPage({canvas});
  await page.show();
  const count=page.requests.length;
  await page.upload(await renderCard(''));
  assert.equal(page.requests.length,count);
  assert.equal(page.node('Code').value,'');
  assert.ok(page.node('Message').textContent);
  assert.equal(page.local.getItem(key),shared);
});
test('회원증 코드가 서버 재검증을 통과하지 못하면 이전 인증 보전',imageTest,async()=>{
  const page=await openPage({canvas,verifyStatus:403});
  await page.show();
  await page.upload(await renderCard(fixtureCode));
  assert.equal(page.node('Code').value,fixtureCode);
  await page.submit(page.node('Code').value);
  assert.equal(page.grants.length,0);
  assert.equal(page.local.getItem(key),shared);
  assert.deepEqual(page.requests.filter(r=>r.action==='logout').map(r=>r.token),[issued]);
});
test('회원증 판독 중 직접 입력하면 판독 결과가 사용자의 입력을 덮어쓰지 않음',imageTest,async()=>{
  let done;
  const delayed={...canvas,loadImage:async bytes=>{
    await new Promise(resolve=>{done=resolve});
    return canvas.loadImage(bytes);
  }};
  const page=await openPage({canvas:delayed});
  await page.show();
  const pending=page.upload(await renderCard(fixtureCode));
  await settle();
  assert.ok(done);
  page.node('Code').value='DIRECTINPUT';
  await page.node('Code').dispatchEvent(new Event('input'));
  done();
  await pending;
  assert.equal(page.node('Code').value,'DIRECTINPUT');
  assert.equal(page.local.getItem(key),shared);
  assert.equal(page.grants.length,0);
});
test('한 줄과 두 줄로 저장한 기존 회원증에서 개인코드 추출',imageTest,async()=>{
  const page=await openPage({canvas});
  await page.show();
  const count=page.requests.length;
  for(const code of ['BG26-ABCDEF-GHJKLM','BG26-ABCD-BCDE-CDEF-1234-5678','M0-1234567890ABCDEF1234567890ABCDEF']){
    await page.upload(await renderCard(code));
    assert.equal(page.node('Code').value,code,page.node('Message').textContent);
  }
  assert.equal(page.requests.length,count);
  assert.equal(page.local.getItem(key),shared);
});
